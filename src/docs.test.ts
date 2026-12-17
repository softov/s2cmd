/**
 * The reference pages, held to the code.
 *
 * `docs/reference/` is written by hand, so that it reads well, and checked
 * here, so that it cannot fall behind: every key a document may hold and every
 * built-in command must appear on its page. A key added to the code without a
 * line in the reference fails this test rather than going unexplained.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { AUTH_KEYS, AUTH_TYPES } from "./auth.js";
import {
  CLI_KEYS, CLI_SURFACE_KEYS, COMMAND_KEYS, COMPOSING_KEYS, DOCUMENT_KEYS, EXAMPLE_KEYS,
  HTTP_SURFACE_KEYS, SCHEMA_KEYS, SURFACE_KEYS,
} from "./document.js";
import { DEFAULTS_KEYS, HTTP_DEFAULTS_KEYS, STEP_KEYS } from "./executors.js";
import { CONFIG_SCHEMA_KEYS } from "./config.js";
import { SOURCE_KEYS } from "./openapi.js";
import { build } from "./s2cmd.js";

const page = (name: string): string => readFileSync(fileURLToPath(new URL(`../docs/reference/${name}`, import.meta.url)), "utf8");

/** The keys of `list` that `text` does not show as code. */
const missing = (text: string, list: readonly string[]): string[] => list.filter((key) => !text.includes(`\`${key}\``));

describe("docs/reference/DOCUMENT-KEYS.md", () => {
  const text = page("DOCUMENT-KEYS.md");

  it.each([
    ["the document", DOCUMENT_KEYS],
    ["composition", COMPOSING_KEYS],
    ["a command", COMMAND_KEYS],
    ["an input field", SCHEMA_KEYS],
    ["a field's cli", CLI_KEYS],
    ["surfaces", SURFACE_KEYS],
    ["surfaces.cli", CLI_SURFACE_KEYS],
    ["surfaces.http", HTTP_SURFACE_KEYS],
    ["an example", EXAMPLE_KEYS],
    ["the executors", Object.keys(STEP_KEYS)],
    ["the steps", Object.values(STEP_KEYS).flat()],
    ["defaults", DEFAULTS_KEYS],
    ["defaults.http", HTTP_DEFAULTS_KEYS],
    ["an OpenAPI source", SOURCE_KEYS],
    ["auth", AUTH_KEYS],
    ["the auth types", AUTH_TYPES],
    ["a configSchema setting", CONFIG_SCHEMA_KEYS],
  ] as const)("names every key of %s", (_, keys) => {
    expect(missing(text, keys)).toEqual([]);
  });
});

describe("docs/reference/REFERENCE.md", () => {
  const text = page("REFERENCE.md");
  const directory = mkdtempSync(join(tmpdir(), "s2cmd-docs-"));
  afterAll(() => { rmSync(directory, { recursive: true, force: true }); });

  /** A document with everything that adds a built-in command: settings, a source, and its auth. */
  const program = async () => {
    writeFileSync(join(directory, "api.json"), JSON.stringify({ openapi: "3.1.0", paths: { "/ping": { get: { operationId: "ping" } } } }));
    writeFileSync(join(directory, "every.yaml"), [
      "name: every",
      "configSchema:",
      "  api: { type: string }",
      "sources:",
      "  api:",
      "    type: openapi",
      "    path: api.json",
      "    endpoint: http://127.0.0.1:9",
      "    auth: { type: none }",
      "commands:",
      "  own: { summary: The document's own, run: noop }",
    ].join("\n"));
    return await build(["--document", join(directory, "every.yaml")]);
  };

  it("names every built-in command", async () => {
    const built = await program();
    // The document's own command, the source's operation, and the hidden command completion calls are not built-ins to document.
    const builtIn = built.commands.filter((command) => command.id !== "own" && !/^api:(?!auth\.)/u.test(command.id) && !command.hidden);
    const words = builtIn.map((command) => command.pattern.filter((word) => !word.startsWith(":")).join(" "));
    expect(words).toContain("auth login");
    expect(words.filter((one) => !text.includes(`\`${one}`))).toEqual([]);
  });

  it("names every global option", async () => {
    const built = await program();
    expect(built.globals.map((option) => option.name).filter((name) => !text.includes(`\`${name}`))).toEqual([]);
  });
});
