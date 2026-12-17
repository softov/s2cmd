# Documentation

One file per subject.
Each says what is true today, and a reader finds a subject by its file name.

The files are in folders, one for each kind of reader, with the release notes in their own.

## start

For anyone trying s2cmd for the first time.

| File | What it covers |
| --- | --- |
| [GET-STARTED.md](start/GET-STARTED.md) | A first document, and the command line, HTTP API and MCP tools it makes |
| [INSTALL.md](start/INSTALL.md) | Node, `npx` or a global install, versions, and Windows |

## write

For a person who writes a command document.

| File | What it covers |
| --- | --- |
| [DOCUMENT.md](write/DOCUMENT.md) | The shape of a document: commands, input fields, surfaces, and the YAML it is written in |
| [EXECUTORS.md](write/EXECUTORS.md) | `run`: steps, the four executors, and why a process gets an argument list |
| [PLACEHOLDERS.md](write/PLACEHOLDERS.md) | `{field}`, `{$env.NAME}`, `{$config.key}`, and `when` and `each` |
| [COMPOSING.md](write/COMPOSING.md) | `imports` and `env`, and which file wins |
| [CONFIG.md](write/CONFIG.md) | `config`, `configSchema`, the files configuration is read from, and `config set` |
| [HTTP-DEFAULTS.md](write/HTTP-DEFAULTS.md) | Headers shared by every HTTP step |
| [OPENAPI.md](write/OPENAPI.md) | Commands from an OpenAPI specification: paths, references, hints, uploads, and choosing the tools |
| [AUTHENTICATION.md](write/AUTHENTICATION.md) | Basic, Bearer and cookie login for an OpenAPI source, and what a 401 says |

## use

For a person who runs what a document makes.

| File | What it covers |
| --- | --- |
| [CLI.md](use/CLI.md) | Help, output modes, completion, configuration commands and exit codes |
| [HTTP.md](use/HTTP.md) | `serve`: the routes, the manifest and the errors |
| [MCP.md](use/MCP.md) | `mcp tools` and `mcp serve`, what is never a tool, and adding the server to Claude Code, Claude Desktop and other clients |

## examples

The samples that ship in the repository, each runnable with nothing else checked out.

| File | What it shows |
| --- | --- |
| [DEPOT.md](examples/DEPOT.md) | Every executor, imports, environment files and all three surfaces |
| [GITLAB.md](examples/GITLAB.md) | A real REST API as commands, with shared headers and writable configuration |
| [PETSTORE.md](examples/PETSTORE.md) | The official Petstore OpenAPI specification imported, with a stub that answers it |

## reference

| File | What it covers |
| --- | --- |
| [REFERENCE.md](reference/REFERENCE.md) | Every built-in command and global option, and the exit codes |
| [DOCUMENT-KEYS.md](reference/DOCUMENT-KEYS.md) | Every key a document may hold, where it goes and what it does |

## updates

| File | What it covers |
| --- | --- |
| [v0_4.md](updates/v0_4.md) | 0.4: a login that asks, saved secrets, values with a fallback |
| [v0_3.md](updates/v0_3.md) | 0.3: Bearer authentication, choosing the MCP tools, clearer 401s |

s2cmd is a front end for [cofold](https://github.com/softov/cofold), whose manual covers what each surface does with a command once it has been declared.
