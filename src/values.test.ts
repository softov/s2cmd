import { expect, it } from "vitest";
import { checkArgument, resolveEntry, resolveList, resolveValue, type Argument, type Scope } from "./values.js";

const scope = (env: Record<string, string | undefined>, config: Record<string, unknown> = {}): Scope => ({ input: { count: 0 }, env, config });
const first: Argument = { first: ["{$env.TOKEN}", "{$config.token}"] };

it("takes the first alternative that is given, passing over unset and empty ones", () => {
  expect(resolveValue(first, scope({ TOKEN: "env" }, { token: "saved" }), "token")).toBe("env");
  expect(resolveValue(first, scope({}, { token: "saved" }), "token")).toBe("saved");
  expect(resolveValue(first, scope({ TOKEN: "" }, { token: "saved" }), "token")).toBe("saved");
  expect(resolveValue({ first: ["{count}", 5] }, scope({}), "count")).toBe(0);
  expect(resolveValue({ first: ["{$env.TOKEN}", "fixed"] }, scope({}), "token")).toBe("fixed");
});

it("names every alternative when none is given", () => {
  expect(() => resolveValue(first, scope({}), "token")).toThrow("token needs one of {$env.TOKEN}, {$config.token}, and nothing gave any of them a value");
});

it("stands in a lone value, a mapping entry and a list alike", () => {
  const given = scope({ TOKEN: "t" });
  expect(() => { checkArgument(first, "endpoint", { fields: new Set() }); }).not.toThrow();
  expect(resolveEntry(first, given, "header")).toEqual({ present: true, value: "t" });
  expect(resolveList(["a", first], given, "args")).toEqual(["a", "t"]);
});

it.each([
  [{ first: [] }, "first is a nonempty list"],
  [{ first: "{$env.TOKEN}" }, "first is a nonempty list"],
  [{ first: ["{$env.TOKEN}"], value: "x" }, "has no value: first takes only a list"],
  [{ first: [{ when: "count", value: "x" }] }, "is a mapping, and an alternative is a single value"],
  [{ first: ["{nope}"] }, "is not an input field"],
])("refuses %j when the document loads", (argument, message) => {
  expect(() => { checkArgument(argument, "value", { fields: new Set(["count"]) }); }).toThrow(message);
});
