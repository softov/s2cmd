# Commands and options

What every document's command line has besides its own commands.
`NAME` is the document's `name`.

## Global options

Every command takes them.

| Option | What it does |
| --- | --- |
| `--document PATH` | The command document; `S2CMD_DOCUMENT` when left out |
| `--config PATH` | Read this configuration file instead of the ones found |
| `-h`, `--help` | Help for the program, or for the command it follows |
| `--version` | The document's `version`, or s2cmd's when the document has none |
| `--json` | The result as JSON |
| `-q`, `--quiet` | Only an identifier or the requested values |
| `--verbose` | Diagnostics on standard error |
| `--no-color` | No colour; also when standard output is not a terminal, or `NO_COLOR` is set |
| `--yes` | Run a command that removes something without asking |

## Built-in commands

| Command | What it does | When it exists |
| --- | --- | --- |
| `config` | Each configuration value and the file it came from | Always |
| `config keys` | The writable settings and their schemas | With `configSchema` |
| `config set <key> [value]` | Check and save one writable setting; JSON for an array or object; asks for a value left out | With `configSchema` |
| `docs` | A Markdown reference of the document's commands | Always |
| `serve [--port PORT]` | The HTTP API on `127.0.0.1`, port 8800 by default | Always |
| `mcp tools` | The MCP tools the document would serve | Always |
| `mcp serve` | An MCP server over stdio | Always |
| `sources` | Each OpenAPI source's files, reference problems, operations, tools and unsupported operations | With `sources` |
| `auth login` | Log in and save the session; cookie authentication only | For a source with `auth` |
| `auth status` | The authentication type and endpoint, and whether it has its credentials | For a source with `auth` |
| `auth logout` | Remove the saved session | For a source with `auth` |
| `completion <shell>` | The completion script for `bash`, `zsh` or `fish` | Always |

With several OpenAPI sources, each source's `auth` commands start with its name, such as `shop auth login`.
None of these is a route of `serve` or an MCP tool.

## Environment variables

| Variable | What it does |
| --- | --- |
| `S2CMD_DOCUMENT` | The document, when `--document` is not given |
| `NAME_CONFIG` | A configuration file to read; see [Configuration](../write/CONFIG.md) |
| `XDG_CONFIG_HOME` | Where the user's configuration is, instead of `~/.config` |
| `XDG_STATE_HOME` | Where cookie sessions are kept, instead of `~/.local/state` |
| `NO_COLOR` | No colour |

A document's own variables, read as `{$env.NAME}`, come on top of these.

## Exit codes

| Code | Means |
| --- | --- |
| `0` | It worked |
| `1` | It ran and failed: a process exited non-zero, or a server refused the request for its own reasons |
| `2` | The words typed were wrong: an unknown command or option, a missing argument, a value outside its schema |
| `3` | The setup is wrong: the document, the configuration, or the credentials (a `401` or `403`) |
| `4` | Something did not answer: a server error, or no answer at all |
