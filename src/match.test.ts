import { describe, expect, it } from "vitest";
import { OperationPattern, selects, toolSelection, unmatched } from "./match.js";

const op = (method: string, path: string) => ({ method, path });
const matches = (pattern: string, method: string, path: string) => new OperationPattern(pattern, "test").matches(op(method, path));

describe("an operation pattern", () => {
  it("matches a path exactly, whatever the method, unless it names one", () => {
    expect(matches("/client/list", "POST", "/client/list")).toBe(true);
    expect(matches("/client/list", "GET", "/client/list")).toBe(true);
    expect(matches("/client/list", "POST", "/client/list/all")).toBe(false);
    expect(matches("post /client/list", "POST", "/client/list")).toBe(true);
    expect(matches("POST /client/list", "post", "/client/list")).toBe(true);
    expect(matches("get /client/list", "POST", "/client/list")).toBe(false);
  });

  it("lets * stand for part or all of one segment, and nothing across a slash", () => {
    expect(matches("/client/*", "POST", "/client/list")).toBe(true);
    expect(matches("/client/*", "POST", "/client/annex/upload")).toBe(false);
    expect(matches("/client/import_*", "POST", "/client/import_csv")).toBe(true);
    expect(matches("/client/import_*", "POST", "/client/list")).toBe(false);
    expect(matches("/*/delete", "POST", "/client/delete")).toBe(true);
  });

  it("lets ** stand for any number of whole segments, none included", () => {
    expect(matches("/support_ctl/**", "POST", "/support_ctl")).toBe(true);
    expect(matches("/support_ctl/**", "POST", "/support_ctl/annex/upload")).toBe(true);
    expect(matches("/support_ctl/**", "POST", "/support_ctlx/annex")).toBe(false);
    expect(matches("/**/delete", "POST", "/delete")).toBe(true);
    expect(matches("/**/delete", "POST", "/controllrctl/client/delete")).toBe(true);
    expect(matches("/**/delete", "POST", "/controllrctl/client/delete_all")).toBe(false);
    expect(matches("/**", "GET", "/anything/at/all")).toBe(true);
  });

  it("reads regular-expression characters and path templates literally", () => {
    expect(matches("/pets/{id}", "GET", "/pets/{id}")).toBe(true);
    expect(matches("/pets/{id}", "GET", "/pets/7")).toBe(false);
    expect(matches("/a.b", "GET", "/a.b")).toBe(true);
    expect(matches("/a.b", "GET", "/axb")).toBe(false);
  });

  it("refuses what is not a pattern, naming where it was written", () => {
    expect(() => new OperationPattern("client/list", "src.mcp.include")).toThrow(/src\.mcp\.include: "client\/list" is not an operation pattern/u);
    expect(() => new OperationPattern("fetch /client", "x")).toThrow(/names no HTTP method/u);
    expect(() => new OperationPattern("/client/**list", "x")).toThrow(/\*\* must stand alone/u);
    expect(() => new OperationPattern("post  /a /b", "x")).toThrow(/is not an operation pattern/u);
  });
});

describe("the mcp setting", () => {
  it("serves nothing when absent or false, and everything when true", () => {
    expect(toolSelection(undefined, "s.mcp")).toBeUndefined();
    expect(toolSelection(false, "s.mcp")).toBeUndefined();
    expect(selects(toolSelection(undefined, "s.mcp"), op("POST", "/a"))).toBe(false);
    expect(selects(toolSelection(true, "s.mcp"), op("POST", "/a"))).toBe(true);
  });

  it("keeps what include matches, then removes what exclude matches", () => {
    const selection = toolSelection({ include: ["/support_ctl/**", "post /client/list"], exclude: ["/**/delete"] }, "s.mcp");
    expect(selects(selection, op("POST", "/support_ctl/annex/list"))).toBe(true);
    expect(selects(selection, op("POST", "/support_ctl/annex/delete"))).toBe(false);
    expect(selects(selection, op("POST", "/client/list"))).toBe(true);
    expect(selects(selection, op("POST", "/client/update"))).toBe(false);
    const allButDeletes = toolSelection({ exclude: ["/**/delete"] }, "s.mcp");
    expect(selects(allButDeletes, op("POST", "/client/update"))).toBe(true);
    expect(selects(allButDeletes, op("POST", "/client/delete"))).toBe(false);
  });

  it("refuses a setting it cannot read", () => {
    expect(() => toolSelection("yes", "s.mcp")).toThrow(/s\.mcp must be true, false, or a mapping/u);
    expect(() => toolSelection({ only: ["/a"] }, "s.mcp")).toThrow(/s\.mcp: unknown only/u);
    expect(() => toolSelection({ include: "/a" }, "s.mcp")).toThrow(/s\.mcp\.include must be a list/u);
    expect(() => toolSelection({ include: [] }, "s.mcp")).toThrow(/include is empty/u);
  });

  it("names the patterns that match no operation", () => {
    const selection = toolSelection({ include: ["/client/**", "/clinet/**"], exclude: ["/**/delete", "/**/remove"] }, "s.mcp");
    expect(unmatched(selection, [op("POST", "/client/list"), op("POST", "/client/delete")])).toEqual(["/clinet/**", "/**/remove"]);
    expect(unmatched(toolSelection(true, "s.mcp"), [])).toEqual([]);
  });
});
