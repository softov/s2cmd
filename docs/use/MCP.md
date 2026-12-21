# MCP tools

A document's commands can be tools for an agent.
`mcp tools` prints them, and `mcp serve` is an MCP server over stdio, which is how an agent starts a program and talks to it.

```sh
s2cmd --document depot.yaml mcp tools
s2cmd --document depot.yaml mcp serve
```

The server needs no SDK: it is [`@cofold/mcp`](https://github.com/softov/cofold/tree/main/packages/mcp)'s stdio server, written against the protocol directly.
Standard output carries protocol messages and nothing else; anything a person should read goes to standard error.

## What is a tool

A command is a tool when it says `surfaces.mcp: true`; MCP is off unless a command asks for it.
An imported OpenAPI operation is a tool when its source's `mcp` chooses it; see [Choosing the tools](../write/OPENAPI.md#choosing-the-tools).

A tool is named after its command, with `_` for `.`: `pet.add` is `pet_add`, and an imported operation is its source's name and the operation's, such as `shop_listOrders`.
Its description is the command's summary and description, and its input schema is the command's, so an agent is held to the same bounds as the terminal: a value outside them comes back as a tool error the agent can read and correct.

Some things are never tools, whatever a document says:

- A command that runs a process, unless it says `allowRemoteExec: true`; see [Steps and executors](../write/EXECUTORS.md#a-process-is-never-a-tool-by-accident).
- An upload, unless its source says `allowFiles: true`.
- The built-in commands: `config`, `auth login` and the rest. An agent cannot log in or change the configuration.

## Claude Code

```sh
claude mcp add depot --scope user -- s2cmd --document /path/to/depot.yaml mcp serve
```

Without a global install, `npx` fetches s2cmd when the server starts:

```sh
claude mcp add depot --scope user -- npx -y s2cmd@0.3 --document /path/to/depot.yaml mcp serve
```

On Windows, `npx` and an installed `s2cmd` are `.cmd` files, which need `cmd /c` in front:

```powershell
claude mcp add depot --scope user -- cmd /c npx -y s2cmd@0.3 --document D:\path\to\depot.yaml mcp serve
```

`--scope user` offers the server in every project, `local` in one project for you alone, and `project` writes it to a `.mcp.json` that others share.
Credentials a server needs go in with `-e NAME=value`, after the server's name; Claude Code keeps them in plain text in `~/.claude.json`, so never in a shared `.mcp.json`.

```sh
claude mcp get depot              # check that it starts
claude mcp list                   # every server
claude mcp remove depot           # take it away again
```

A session loads its servers when it starts: restart Claude Code after adding or removing one, and `/mcp` in a session shows what it loaded.
When the same name is in two scopes, a `local` entry wins over a `user` one.

## Claude Desktop and other clients

The same command, in the client's `mcpServers` configuration.
For Claude Desktop that file is `claude_desktop_config.json`, in `%APPDATA%\Claude` on Windows and `~/Library/Application Support/Claude` on macOS.

```json
{
  "mcpServers": {
    "depot": {
      "command": "npx",
      "args": ["-y", "s2cmd@0.3", "--document", "/path/to/depot.yaml", "mcp", "serve"],
      "env": { "DEPOT_TOKEN": "..." }
    }
  }
}
```

On Windows, `"command": "cmd"` with `"/c"` and `"npx"` first in `args`.
To remove the server, delete its entry and restart the client.

## Settings and credentials for the server

A client starts the server in a directory of its own choosing, where a project's `.NAME.json` is not found.
Settings the server needs belong in the user's configuration file, `~/.config/NAME/config.json`, or in a file named with `--config` or `NAME_CONFIG`; see [Configuration](../write/CONFIG.md).

Credentials come from the server's environment, which the client's `env` sets.
For a cookie login, save the username and password with `config set`, and the server logs in by itself whenever its session is missing or expired.
Without them, run `auth login` once at the command line with the same endpoint: the server reads the saved session, and a tool call says when it has expired.

## Many tools

Every tool's definition is sent to the agent, so a few hundred tools cost a large part of its context and make the right one harder to pick.
Some clients load tools on demand; others load them all at once.
For a large API, [choose the operations](../write/OPENAPI.md#choosing-the-tools) an agent needs; `sources --json` shows how many tools each source serves.
