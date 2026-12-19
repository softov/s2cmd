import { resolve } from "node:path";
import { ConfigurationError, output, type Command, type Registry } from "@cofold/commands";
import { commandsFrom, manifestFromOpenApi, type OpenApiDocument, type OpenApiOptions, type ProgramManifest } from "@cofold/remote";
import { loadYaml } from "@cofold/yaml";
import { resolveValue, type Argument, type Scope } from "./values.js";
import { ApiSession, AUTH_KEYS, AUTH_TYPES } from "./auth.js";
import { selects, toolSelection, unmatched, type ToolSelection } from "./match.js";
import { terminalPrompt, type Prompt } from "./prompt.js";

/** The keys an OpenAPI source may hold. */
export const SOURCE_KEYS = ["type", "path", "endpoint", "tags", "hints", "prefix", "mcp", "allowFiles", "auth", "refs"] as const;

export interface OpenApiSource {
  name: string; settings: Record<string, unknown>; spec: Record<string, unknown>; manifest: ProgramManifest;
  /** The operations `mcp` makes tools; undefined when it makes none. */
  tools: ToolSelection | undefined;
  files: string[]; diagnostics: { reference: string; message: string }[]; issues: { id: string; method: string; path: string; reason: string }[];
}
function map(raw: unknown, label: string): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new ConfigurationError(`${label} must be a mapping`);
  return raw as Record<string, unknown>;
}
/**
 * The `auth` mapping's keys, and its type when it is written out rather than
 * read from configuration, are checked at load, so a misspelt `tokne` fails
 * here instead of as a 401 from the server.
 */
function checkAuth(raw: unknown, where: string): void {
  for (const key of Object.keys(map(raw, where))) if (!AUTH_KEYS.includes(key)) throw new ConfigurationError(`${where}: unknown ${key}; expected ${AUTH_KEYS.join(", ")}`);
  const type = (raw as Record<string, unknown>)["type"];
  if (typeof type === "string" && !type.includes("{") && !AUTH_TYPES.includes(type)) throw new ConfigurationError(`${where}.type: unknown ${type}; expected one of ${AUTH_TYPES.join(", ")}`);
}
export async function loadSources(raw: unknown, directory: string): Promise<OpenApiSource[]> {
  if (raw === undefined) return [];
  const sources: OpenApiSource[] = [];
  for (const [name, value] of Object.entries(map(raw, "sources"))) {
    const settings = map(value, `sources.${name}`);
    for (const key of Object.keys(settings)) if (!(SOURCE_KEYS as readonly string[]).includes(key)) throw new ConfigurationError(`sources.${name}: unknown ${key}`);
    if (settings["type"] !== "openapi" || typeof settings["path"] !== "string") throw new ConfigurationError(`${name} requires type: openapi and a path`);
    for (const key of ["tags", "prefix"]) if (settings[key] !== undefined
      && (!Array.isArray(settings[key]) || !(settings[key] as unknown[]).every((one) => typeof one === "string"))) {
      throw new ConfigurationError(`${name}.${key} must be a list of strings`);
    }
    const tools = toolSelection(settings["mcp"], `${name}.mcp`);
    if (settings["allowFiles"] !== undefined && typeof settings["allowFiles"] !== "boolean") throw new ConfigurationError(`${name}.allowFiles must be boolean`);
    if (settings["allowFiles"] === true && !tools) throw new ConfigurationError(`${name}.allowFiles needs mcp: true or an mcp mapping`);
    if (settings["auth"] !== undefined) checkAuth(settings["auth"], `${name}.auth`);
    const path = /^https?:/u.test(settings["path"]) ? settings["path"] : resolve(directory, settings["path"]);
    const refs = settings["refs"] === undefined ? {} : map(settings["refs"], "refs");
    for (const [key, value] of Object.entries(refs)) if (!["local", "remote"].includes(key) || typeof value !== "boolean") {
      throw new ConfigurationError(`${name}.refs accepts boolean local and remote options`);
    }
    const loaded = await loadYaml(path, { refs: { local: refs["local"] !== false, remote: refs["remote"] !== false, circular: "preserve", unresolved: "preserve" } });
    const spec = map(loaded.data, path);
    if (typeof spec["openapi"] !== "string" || !/^3\.[01]\./u.test(spec["openapi"])) throw new ConfigurationError(`${path}: expected OpenAPI 3.0 or 3.1`);
    const issues: OpenApiSource["issues"] = [];
    const manifest = manifestFromOpenApi(spec as OpenApiDocument, {
      program: { name, version: String((spec["info"] as Record<string, unknown> | undefined)?.["version"] ?? "0.0.0") },
      ...(settings["tags"] ? { tags: settings["tags"] as string[] } : {}),
      ...(settings["hints"] ? { hints: settings["hints"] as OpenApiOptions["hints"] & {} } : {}),
      onUnsupported: (issue) => issues.push(issue),
    });
    if (manifest.commands.length === 0) throw new ConfigurationError(`${name}: no supported operations; ${issues.map((one) => one.reason).join("; ")}`);
    // Unsupported operations count, so a pattern does not read as a typo because its operation was omitted.
    const missing = unmatched(tools, [...manifest.commands.map((command) => command.http), ...issues]);
    if (missing.length) throw new ConfigurationError(`${name}.mcp: ${missing.map((one) => JSON.stringify(one)).join(", ")} match${missing.length === 1 ? "es" : ""} no operation`);
    sources.push({ name, settings, spec, manifest, tools, files: loaded.sources, diagnostics: loaded.diagnostics, issues });
  }
  return sources;
}
export function serverOf(source: OpenApiSource): string {
  const servers = source.spec["servers"] as { url?: string; variables?: Record<string, { default?: string }> }[] | undefined;
  const server = servers?.[0];
  if (!server?.url) throw new ConfigurationError(`${source.name}: set an endpoint; the specification has no server URL`);
  const url = server.url.replace(/\{([^}]+)\}/gu, (_, key: string) => {
    const value = server.variables?.[key]?.default;
    if (value === undefined) throw new ConfigurationError(`${source.name}: server variable ${key} has no default`);
    return value;
  });
  if (!/^https?:/u.test(url)) throw new ConfigurationError(`${source.name}: relative server URLs require an explicit endpoint`);
  return url;
}
export function sourceCommands(sources: OpenApiSource[]): Command[] {
  return sources.flatMap((source) => commandsFrom(source.manifest, {
    capability: `source_${source.name}`,
    prefix: source.settings["prefix"] as string[] | undefined ?? (sources.length > 1 ? [source.name] : []),
    expose: (command) => selects(source.tools, command.http),
  }).map((command) => ({ ...command, id: `${source.name}:${command.id}`, group: command.group ?? source.name })));
}
/**
 * Whether an MCP tool may take a path to a file: only a command from a source
 * that says `allowFiles: true`, because the agent can then upload any file
 * that the user who runs s2cmd can read.
 */
export function mayTakeFiles(sources: OpenApiSource[]): (command: Command) => boolean {
  const allowed = new Set(sources.filter((source) => source.settings["allowFiles"] === true)
    .flatMap((source) => source.manifest.commands.map((command) => `${source.name}:${command.id}`)));
  return (command) => allowed.has(command.id);
}
export function connectSources(registry: Registry<object>, sources: OpenApiSource[], scope: Scope, headers: Record<string, Argument>,
  prompt: Prompt | undefined = terminalPrompt()): void {
  for (const source of sources) {
    // Found when a request needs it: help, sources and the configuration commands must work before it is set.
    const endpoint = (): string => {
      const url = source.settings["endpoint"] === undefined ? serverOf(source)
        : String(resolveValue(source.settings["endpoint"] as Argument, scope, "OpenAPI endpoint"));
      if (!URL.canParse(url) || !/^https?:/u.test(url)) throw new ConfigurationError(`${source.name}: endpoint must be an absolute HTTP(S) URL`);
      return url;
    };
    const prefix = sources.length > 1 ? [source.name] : [];
    const session = new ApiSession({ endpoint, source: source.name, scope, headers, commandPrefix: prefix,
      ...(prompt ? { prompt } : {}),
      ...(source.settings["auth"] ? { auth: map(source.settings["auth"], "auth") } : {}),
    });
    const paths = source.spec["paths"] as Record<string, Record<string, Record<string, unknown>>>;
    registry.provide(`source_${source.name}`, { description: `HTTP for ${source.name}`, resolve: () => ({
      request: (binding: Parameters<ReturnType<ApiSession["transport"]>["request"]>[0], input: Record<string, unknown>) => {
        const operation = paths[binding.path]?.[binding.method.toLowerCase()];
        const security = operation?.["security"] ?? source.spec["security"];
        const anonymous = Array.isArray(security) && (security.length === 0 || security.some((one) => one !== null && typeof one === "object" && Object.keys(one).length === 0));
        return session.transport(anonymous).request(binding, input);
      },
    }) });
    if (source.settings["auth"]) {
      for (const verb of ["login", "status", "logout"] as const) registry.action({
        id: `${source.name}:auth.${verb}`, ...(registry.groups.length ? { group: "meta" } : {}), summary: `${verb} authentication for ${source.name}`,
        surfaces: { cli: { pattern: [...prefix, "auth", verb] } },
        run: async () => output(await session[verb]()),
      });
    }
  }
}
