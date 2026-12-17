import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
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

it("keeps the error when nothing can ask, and refuses an empty answer", async () => {
  await expect(session({}).api.login()).rejects.toThrow("login username needs {$env.USER_NAME}");
  await expect(session({}, async () => "").api.login()).rejects.toThrow("login username was left empty");
});
