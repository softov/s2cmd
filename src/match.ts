import { ConfigurationError } from "@cofold/commands";

/** An operation as a pattern sees it: its HTTP method and its specification path. */
export interface Operation { method: string; path: string }

const METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"];

/**
 * One operation pattern: an optional HTTP method, then a path glob.
 *
 * `*` matches within one path segment and `**`, as a whole segment, matches
 * any number of them, none included. So `/support_ctl/**` is the whole of
 * support_ctl, `/client/*` every operation one level below /client, and
 * `post /client/list` that one operation by method. The path is the
 * specification's, `{id}` and all.
 */
export class OperationPattern {
  readonly text: string;
  private readonly method: string | undefined;
  private readonly path: RegExp;
  constructor(text: string, where: string) {
    this.text = text;
    const parsed = /^(?:([A-Za-z]+)\s+)?(\/\S*)$/u.exec(text.trim());
    if (!parsed) throw new ConfigurationError(`${where}: ${JSON.stringify(text)} is not an operation pattern; write a path such as /client/** or "post /client/list"`);
    const method = parsed[1]?.toLowerCase();
    if (method !== undefined && !METHODS.includes(method)) throw new ConfigurationError(`${where}: ${JSON.stringify(text)} names no HTTP method`);
    this.method = method;
    const segments = parsed[2]!.slice(1).split("/").map((segment) => {
      if (segment === "**") return "(?:/[^/]*)*";
      if (segment.includes("**")) throw new ConfigurationError(`${where}: ${JSON.stringify(text)} uses ** inside a segment; ** must stand alone between slashes`);
      return "/" + segment.split("*").map((part) => part.replace(/[\\^$.|?+()[\]{}]/gu, "\\$&")).join("[^/]*");
    });
    this.path = new RegExp(`^${segments.join("")}$`, "u");
  }
  matches(operation: Operation): boolean {
    return (this.method === undefined || this.method === operation.method.toLowerCase()) && this.path.test(operation.path);
  }
}

/** Which operations of a source become MCP tools. */
export interface ToolSelection {
  include?: readonly OperationPattern[];
  exclude: readonly OperationPattern[];
}

/**
 * The `mcp` setting of a source: `true` for every operation, or a mapping
 * whose `include` keeps only the operations it matches and whose `exclude`
 * then removes some. `false` or absent serves none.
 */
export function toolSelection(raw: unknown, where: string): ToolSelection | undefined {
  if (raw === undefined || raw === false) return undefined;
  if (raw === true) return { exclude: [] };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new ConfigurationError(`${where} must be true, false, or a mapping with include and exclude`);
  const settings = raw as Record<string, unknown>;
  for (const key of Object.keys(settings)) if (key !== "include" && key !== "exclude") throw new ConfigurationError(`${where}: unknown ${key}; expected include or exclude`);
  const patterns = (key: "include" | "exclude"): OperationPattern[] | undefined => {
    const list = settings[key];
    if (list === undefined) return undefined;
    if (!Array.isArray(list) || !list.every((one) => typeof one === "string")) throw new ConfigurationError(`${where}.${key} must be a list of operation patterns`);
    return list.map((one: string) => new OperationPattern(one, `${where}.${key}`));
  };
  const include = patterns("include");
  if (include?.length === 0) throw new ConfigurationError(`${where}.include is empty, so no operation would be a tool; leave mcp out instead`);
  return { ...(include ? { include } : {}), exclude: patterns("exclude") ?? [] };
}

export function selects(selection: ToolSelection | undefined, operation: Operation): boolean {
  if (!selection) return false;
  if (selection.include && !selection.include.some((pattern) => pattern.matches(operation))) return false;
  return !selection.exclude.some((pattern) => pattern.matches(operation));
}

/**
 * The patterns that match none of a source's operations. A pattern that
 * selects nothing is a typo or a stale path, and the only sign of either
 * would otherwise be a tool that quietly is not there.
 */
export function unmatched(selection: ToolSelection | undefined, operations: readonly Operation[]): string[] {
  if (!selection) return [];
  return [...selection.include ?? [], ...selection.exclude]
    .filter((pattern) => !operations.some((operation) => pattern.matches(operation)))
    .map((pattern) => pattern.text);
}
