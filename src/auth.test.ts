import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { ApiSession } from "./auth.js";
import type { Prompt } from "./prompt.js";

const directories: string[] = [];
afterEach(() => { for (const path of directories.splice(0)) rmSync(path, { recursive: true, force: true }); });

const AUTH = {
  type: "cookie",
  password: { first: ["{$env.PASSWORD}", "{$config.password}"] },
  login: { path: "/login", body: { username: "{$env.USER_NAME}", password: { first: ["{$env.PASSWORD}", "{$config.password}"] } } },
};

/** A session against a fake server that answers /login with a cookie, recording each body. */
function session(env: Record<string, string>, prompt?: Prompt) {
  const state = mkdtempSync(join(tmpdir(), "s2cmd-auth-"));
  directories.push(state);
  const bodies: string[] = [];
  const fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    bodies.push(String(init?.body));
    return new Response("{}", { status: 200, headers: { "content-type": "application/json", "set-cookie": "session=opaque; Path=/" } });
  }) as typeof globalThis.fetch;
  const api = new ApiSession({ endpoint: "http://device.test", source: "api", auth: AUTH, stateDirectory: state,
    scope: { input: {}, env, config: {} }, fetch, ...(prompt ? { prompt } : {}) });
  return { api, bodies, state };
}

it("asks for each login field nothing gave a value, the password without echo, and keeps only the session", async () => {
  const asked: { label: string; hidden: boolean }[] = [];
  const answers: Record<string, string> = { username: "typed", password: "typed & secret" };
  const { api, bodies, state } = session({}, async (label, { hidden }) => { asked.push({ label, hidden }); return answers[label]!; });

  expect(await api.login()).toEqual({ authenticated: true, endpoint: "http://device.test" });
  expect(asked).toEqual([{ label: "username", hidden: false }, { label: "password", hidden: true }]);
  expect(Object.fromEntries(new URLSearchParams(bodies[0]))).toEqual({ username: "typed", password: "typed & secret" });

  const saved = readdirSync(join(state, "s2cmd")).map((file) => readFileSync(join(state, "s2cmd", file), "utf8")).join("");
  expect(saved).toContain("opaque");
  expect(saved).not.toContain("typed");
});

it("asks only for what is missing", async () => {
  const asked: string[] = [];
  const { api, bodies } = session({ USER_NAME: "from env" }, async (label) => { asked.push(label); return "typed"; });
  await api.login();
  expect(asked).toEqual(["password"]);
  expect(new URLSearchParams(bodies[0]).get("username")).toBe("from env");
});

/**
 * A server that, like Controllr, refuses a request without a session with "Server busy" and hands out an
 * anonymous cookie with the refusal; /login with the right password gives a session that /data accepts.
 */
function server(env: Record<string, string>, saved?: string) {
  const state = mkdtempSync(join(tmpdir(), "s2cmd-auth-"));
  directories.push(state);
  const calls: string[] = [];
  let issued = 0;
  const fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const path = new URL(String(url)).pathname;
    const cookie = new Headers(init?.headers).get("cookie") ?? "";
    calls.push(path);
    const json = { "content-type": "application/json" };
    if (path === "/login") {
      const right = new URLSearchParams(String(init?.body)).get("password") === "right";
      issued++;
      return new Response('{"success":true}', { status: 200, headers: { ...json, "set-cookie": `session=${right ? `good${issued}` : "rejected"}; Path=/` } });
    }
    if (/session=good/u.test(cookie)) return new Response('{"success":true,"total":14}', { status: 200, headers: json });
    return new Response('{"message":"Server busy"}', { status: 401, headers: { ...json, "set-cookie": "session=anonymous; Path=/" } });
  }) as typeof globalThis.fetch;
  const api = new ApiSession({ endpoint: "http://device.test", source: "api", auth: AUTH, stateDirectory: state,
    scope: { input: {}, env, config: {} }, fetch });
  if (saved !== undefined) {
    mkdirSync(join(state, "s2cmd"), { recursive: true });
    const id = createHash("sha256").update("api\n" + new URL("http://device.test").href).digest("hex");
    writeFileSync(join(state, "s2cmd", `${id}.json`), JSON.stringify({ endpoint: "http://device.test", cookies: [
      { name: "session", value: saved, domain: "device.test", path: "/", secure: false, hostOnly: true },
    ] }));
  }
  const request = () => api.transport().request({ method: "POST", path: "/data", body: [] }, {});
  const session = () => {
    const folder = join(state, "s2cmd");
    try { return readdirSync(folder).map((file) => readFileSync(join(folder, file), "utf8")).join(""); } catch { return ""; }
  };
  return { api, calls, request, session };
}

it("logs in again with the saved credentials when the session expired, and repeats the request once", async () => {
  const { calls, request, session } = server({ USER_NAME: "operator", PASSWORD: "right" }, "expired");
  expect(await request()).toEqual({ success: true, total: 14 });
  expect(calls).toEqual(["/data", "/login", "/data"]);
  expect(session()).toContain("good1");
  expect(session()).not.toContain("expired");
});

it("logs in on the first request when no session was saved yet", async () => {
  const { calls, request } = server({ USER_NAME: "operator", PASSWORD: "right" });
  expect(await request()).toEqual({ success: true, total: 14 });
  expect(calls).toEqual(["/data", "/login", "/data"]);
});

it("shares one login among requests refused at the same time", async () => {
  const { calls, request } = server({ USER_NAME: "operator", PASSWORD: "right" }, "expired");
  await Promise.all([request(), request(), request()]);
  expect(calls.filter((path) => path === "/login")).toHaveLength(1);
});

it("never saves the anonymous cookie a refusal brings, and asks for auth login without credentials", async () => {
  const { calls, request, session } = server({});
  await expect(request()).rejects.toThrow("Server busy (HTTP 401): not logged in, or the session expired; run auth login");
  expect(calls).toEqual(["/data"]);
  expect(session()).toBe("");
});

it("stops after one new login when the server refuses the saved credentials", async () => {
  const { calls, request } = server({ USER_NAME: "operator", PASSWORD: "wrong" }, "expired");
  await expect(request()).rejects.toThrow("logged in again with the saved credentials, and the server still refused");
  expect(calls).toEqual(["/data", "/login", "/data"]);
});

it("keeps the error when nothing can ask, and refuses an empty answer", async () => {
  await expect(session({}).api.login()).rejects.toThrow("login username needs {$env.USER_NAME}");
  await expect(session({}, async () => "").api.login()).rejects.toThrow("login username was left empty");
});
