import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { ArgumentError, ConfigurationError } from "@cofold/commands";
import { CookieJar, HttpError, httpTransport, type HttpBinding, type Transport, type StoredCookie } from "@cofold/remote";
import type { Prompt } from "./prompt.js";
import { resolveEntry, resolveValue, type Argument, type Scope } from "./values.js";

/** The authentication modes an OpenAPI source's `auth.type` may resolve to. */
export const AUTH_TYPES: readonly string[] = ["none", "basic", "bearer", "cookie"];
/** The keys an OpenAPI source's `auth` mapping may hold. */
export const AUTH_KEYS: readonly string[] = ["type", "username", "password", "token", "login"];
/** RFC 6750 section 2.1 `b64token`. */
const BEARER_TOKEN = /^[A-Za-z0-9\-._~+/]+=*$/u;

export interface SessionOptions {
  /** The API's base URL, or how to find it when a request needs it, so help and configuration work before it is set. */
  endpoint: string | (() => string);
  source: string;
  auth?: Record<string, unknown>;
  headers?: Record<string, Argument>;
  scope: Scope;
  fetch?: typeof fetch;
  stateDirectory?: string;
  /** The words before `auth login` at the command line, when sources are prefixed. */
  commandPrefix?: readonly string[];
  /** Asks for a login field nothing gave a value, when a person is at a terminal to answer. */
  prompt?: Prompt;
}
/** Endpoint-scoped authentication; help and configuration commands need no credentials. */
export class ApiSession {
  /** The login under way after a refused request, shared by every request refused meanwhile. */
  private renewing: Promise<unknown> | undefined;
  constructor(private readonly options: SessionOptions) {}
  private get endpoint(): string { return typeof this.options.endpoint === "function" ? this.options.endpoint() : this.options.endpoint; }
  private value(raw: unknown, where: string): string {
    if (raw === undefined) throw new ConfigurationError(`Authentication requires ${where}`);
    const value = resolveValue(raw as Argument, this.options.scope, where);
    if (value === undefined || value === null || String(value) === "") throw new ConfigurationError(`Authentication requires ${where}`);
    return String(value);
  }
  private mode(): string { return this.options.auth ? this.value(this.options.auth["type"] ?? "none", "authentication type") : "none"; }
  /** The Bearer token, checked against RFC 6750's token syntax; the message never repeats it. */
  private token(): string {
    const token = this.value(this.options.auth!["token"], "token");
    if (!BEARER_TOKEN.test(token)) throw new ConfigurationError("The Bearer token has characters a token cannot have, such as spaces or line breaks");
    return token;
  }
  /** Whether Basic or Bearer has its credentials, without sending or printing them. */
  private ready(mode: string): boolean {
    try {
      if (mode === "basic") return Boolean(this.value(this.options.auth!["username"], "username") && this.value(this.options.auth!["password"], "password"));
      if (mode === "bearer") return Boolean(this.token());
      return false;
    } catch (error) {
      // A credential template with nothing to fill it is an argument fault, an empty one a configuration fault.
      if (error instanceof ConfigurationError || error instanceof ArgumentError) return false;
      throw error;
    }
  }
  private file(): string {
    const directory = this.options.stateDirectory ?? this.options.scope.env["XDG_STATE_HOME"] ?? join(homedir(), ".local", "state");
    const id = createHash("sha256").update(this.options.source + "\n" + new URL(this.endpoint).href).digest("hex");
    return join(directory, "s2cmd", `${id}.json`);
  }
  private jar(): CookieJar {
    const file = this.file();
    try {
      const data = JSON.parse(readFileSync(file, "utf8")) as { endpoint?: string; cookies?: StoredCookie[] };
      if (data.endpoint !== this.endpoint || !Array.isArray(data.cookies)) throw new Error("Invalid cookie session");
      for (const c of data.cookies) if (typeof c.name !== "string" || typeof c.value !== "string" || typeof c.domain !== "string" || typeof c.path !== "string"
        || typeof c.secure !== "boolean" || typeof c.hostOnly !== "boolean" || (c.expires !== undefined && (typeof c.expires !== "number" || !Number.isFinite(c.expires)))
        || /[\r\n;]/u.test(c.value) || !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/u.test(c.name)) throw new Error("Invalid session cookie");
      return new CookieJar(data.cookies);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return new CookieJar();
      throw new ConfigurationError("Cannot read cookie session; use auth logout to remove it");
    }
  }
  private save(jar: CookieJar): void {
    const path = this.file(); const temporary = path + "." + randomUUID() + ".tmp";
    mkdirSync(join(path, ".."), { recursive: true, mode: 0o700 });
    try { writeFileSync(temporary, JSON.stringify({ endpoint: this.endpoint, cookies: jar.snapshot() }) + "\n", { mode: 0o600, flag: "wx" }); renameSync(temporary, path); }
    finally { try { unlinkSync(temporary); } catch { /* Renamed or never created. */ } }
  }
  transport(anonymous = false): Transport {
    return { request: async (binding, input) => {
      const baseUrl = this.endpoint;
      const headers: Record<string, string> = {};
      if (!anonymous) for (const [name, argument] of Object.entries(this.options.headers ?? {})) {
        const entry = resolveEntry(argument, { ...this.options.scope, input }, `header ${name}`);
        if (entry.present) headers[name] = String(entry.value);
      }
      const mode = anonymous ? "none" : this.mode();
      if (!AUTH_TYPES.includes(mode)) throw new ConfigurationError(`Unknown authentication type ${mode}; expected one of ${AUTH_TYPES.join(", ")}`);
      if (mode === "bearer") {
        // The managed token wins over a document header, as Basic does.
        for (const name of Object.keys(headers)) if (name.toLowerCase() === "authorization") delete headers[name];
        headers["authorization"] = `Bearer ${this.token()}`;
      }
      const credentials = mode === "basic" ? {
        type: "basic" as const,
        username: this.value(this.options.auth!["username"], "username"),
        password: this.value(this.options.auth!["password"], "password"),
      } : undefined;
      const send = () => {
        const jar = mode === "cookie" ? this.jar() : undefined;
        return httpTransport({ baseUrl, headers, timeoutMs: 30_000,
          ...(this.options.fetch ? { fetch: this.options.fetch } : {}),
          // A refused request's cookies are not a session: a server may hand out an anonymous one with the refusal.
          ...(credentials ? { auth: credentials } : jar ? { auth: { type: "cookie" as const, jar }, onResponse: (response: Response) => { if (response.status !== 401) this.save(jar); } } : {}),
        }).request(binding, input);
      };
      try {
        return await send();
      } catch (error) {
        if (!(error instanceof HttpError) || error.status !== 401 || anonymous) throw error;
        // A refused request did nothing, so sending it again after a new login is safe.
        if (mode !== "cookie" || !this.canRenew()) throw new HttpError(401, `${error.message} (HTTP 401): ${this.refused(mode)}`);
        try {
          await this.renew();
        } catch (failure) {
          if (!(failure instanceof HttpError) || failure.status !== 401) throw failure;
          throw new HttpError(401, `${failure.message} (HTTP 401): the server refused the login with the saved credentials`);
        }
        try {
          return await send();
        } catch (retry) {
          if (!(retry instanceof HttpError) || retry.status !== 401) throw retry;
          throw new HttpError(401, `${retry.message} (HTTP 401): logged in again with the saved credentials, and the server still refused`);
        }
      }
    } };
  }
  /** Whether a login can run unattended: every login body field has a value without asking anyone. */
  private canRenew(): boolean {
    const fields = (this.options.auth?.["login"] as Record<string, unknown> | undefined)?.["body"] as Record<string, Argument> | undefined;
    if (!fields) return false;
    try {
      return Object.entries(fields).every(([key, template]) => {
        const value = resolveValue(template, this.options.scope, `login ${key}`);
        return value !== undefined && value !== null && String(value) !== "";
      });
    } catch {
      return false;
    }
  }
  /** One login for every request refused at the same time; a later refusal starts a new one. */
  private async renew(): Promise<void> {
    this.renewing ??= this.login(false).finally(() => { this.renewing = undefined; });
    await this.renewing;
  }
  /**
   * What to do about a 401, by mode. The server's own words come first but
   * cannot be relied on: one answers a missing login with "Server busy".
   */
  private refused(mode: string): string {
    const auth = [...this.options.commandPrefix ?? [], "auth"].join(" ");
    if (mode === "cookie") return `not logged in, or the session expired; run ${auth} login`;
    if (mode === "basic") return "the server refused the username and password";
    if (mode === "bearer") return "the server refused the token";
    if (!this.options.auth) return "the source has no auth mapping, so no credentials were sent";
    return "the authentication type is none, so no credentials were sent";
  }
  /** Logs in and saves the session; `ask` lets it ask a person at the terminal for a missing field. */
  async login(ask = true): Promise<{ authenticated: boolean; endpoint: string }> {
    if (this.mode() !== "cookie") throw new ConfigurationError("auth login requires cookie authentication; Basic and Bearer credentials are sent with each request");
    const login = this.options.auth?.["login"] as Record<string, unknown> | undefined;
    if (!login || typeof login["path"] !== "string" || !login["path"].startsWith("/")) throw new ConfigurationError("Cookie authentication needs a login.path");
    const fields = login["body"] as Record<string, Argument> | undefined;
    if (!fields) throw new ConfigurationError("Cookie authentication needs login.body");
    const body: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(fields)) body[key] = await this.loginField(key, value, ask);
    const contentType = login["contentType"] ?? "application/x-www-form-urlencoded";
    if (contentType !== "application/json" && contentType !== "application/x-www-form-urlencoded") throw new ConfigurationError("Unsupported login content type");
    const jar = new CookieJar();
    await httpTransport({ baseUrl: this.endpoint, auth: { type: "cookie", jar }, timeoutMs: 30_000,
      ...(this.options.fetch ? { fetch: this.options.fetch } : {}),
    }).request({ method: "POST", path: login["path"], body: Object.keys(body), contentType }, body);
    if (!jar.snapshot().length) throw new ConfigurationError("Login returned no usable cookies; session was not saved");
    this.save(jar);
    return { authenticated: true, endpoint: this.endpoint };
  }
  /**
   * One login body field: its template, or else what the person at the terminal
   * types. The field whose template is `auth.password`'s is read without echo.
   * Nothing typed is kept: only the session the login returns is saved.
   */
  private async loginField(key: string, template: Argument, ask: boolean): Promise<unknown> {
    try {
      return resolveValue(template, this.options.scope, `login ${key}`);
    } catch (error) {
      const prompt = ask ? this.options.prompt : undefined;
      if (!(error instanceof ArgumentError) || prompt === undefined) throw error;
      const password = this.options.auth?.["password"];
      const hidden = password !== undefined && JSON.stringify(password) === JSON.stringify(template);
      const answer = await prompt(key, { hidden });
      if (answer === "") throw new ArgumentError(`login ${key} was left empty`);
      return answer;
    }
  }
  /**
   * `session` is a saved cookie login; `credentials` is whether the mode has
   * what it sends, a saved session included. Neither prints a secret.
   */
  status(): { type: string; endpoint: string; cookies: number; session: boolean; credentials: boolean } {
    const mode = this.mode();
    const cookies = mode === "cookie" ? this.jar().snapshot().length : 0;
    return { type: mode, endpoint: this.endpoint, cookies, session: cookies > 0, credentials: mode === "cookie" ? cookies > 0 : this.ready(mode) };
  }
  logout(): { cleared: boolean } {
    try { unlinkSync(this.file()); } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
    return { cleared: true };
  }
}
