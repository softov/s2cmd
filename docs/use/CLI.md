# Command line

Every document is a command line, named after the document's `name`.

```sh
s2cmd --document depot.yaml --help
s2cmd --document depot.yaml pet add Rex --breed corgi
```

`--document PATH` names the document, or `S2CMD_DOCUMENT` does when the option is left out.
A [script of its own](../start/INSTALL.md#a-command-of-its-own) runs a document under its name, so `depot pet add Rex` works too.

## Help

`--help` lists the commands, under the document's `group` headings when every command has one, followed by the built-in commands as "This program".
`COMMAND --help` shows one command: its summary, description, arguments, options with their defaults and allowed values, and its examples.

A mistyped option is answered with the closest one that exists (`Did you mean "--breed"?`), and an unknown command with a pointer to `--help`.

## Output

| Option | Prints |
| --- | --- |
| (none) | Text for a person: a list of records as a table, one record as a field per line, a string as itself |
| `--json` | The result as JSON, for anything that will be parsed |
| `-q`, `--quiet` | Only an identifier, for a shell script |

A process that an `exec` step runs prints its own output; `--json` prints its result instead: the command, its arguments, its exit code and what it wrote.

`--verbose` adds diagnostics on standard error.
`--no-color` turns colour off, as does a standard output that is not a terminal, or `NO_COLOR` in the environment.
`--yes` runs a command that removes something without asking first.

## Input

A pattern's `:name` words are positional arguments, and every other field is an option, `--field VALUE`, or `--field` alone for a boolean.
An array field is given by repeating its option; an object field takes JSON text.
A field with `env` reads that environment variable when the option is not given, before its default.
A command with `cli.stdin` reads that field from piped input when it is not given.

Values are checked against the field's schema before anything runs, with the same messages an HTTP request or an MCP tool call gets.

## Completion

```sh
depot completion bash > ~/.local/share/bash-completion/completions/depot
depot completion zsh
depot completion fish
```

`completion SHELL` prints the script for `bash`, `zsh` or `fish`.
The script runs the program by the document's `name`, so it completes a document run under its own name.

## Built-in commands

Beside the document's commands, every document has:

| Command | What it does |
| --- | --- |
| `config` | Each configuration value and the file it came from |
| `config keys`, `config set KEY [VALUE]` | The writable settings, and changing one; see [Configuration](../write/CONFIG.md) |
| `docs` | A Markdown reference of the document's commands |
| `serve` | The [HTTP API](HTTP.md) |
| `mcp tools`, `mcp serve` | The [MCP tools](MCP.md), printed or served |
| `sources` | The OpenAPI sources, their tools, and what could not be imported |
| `auth login`, `auth status`, `auth logout` | A source's [authentication](../write/AUTHENTICATION.md) |
| `completion SHELL` | The completion script |

[Commands and options](../reference/REFERENCE.md) lists each with its options.

## Exit codes

| Code | Means |
| --- | --- |
| `0` | It worked |
| `1` | It ran and failed: a process exited non-zero, or a server refused the request for its own reasons |
| `2` | The words typed were wrong: an unknown command, a missing argument, a value outside its schema |
| `3` | The setup is wrong: the document, the configuration, or the credentials (a `401` or `403`) |
| `4` | Something did not answer: a server error, or no answer at all |

A script can tell "fix the command" (2) from "fix the setup" (3) from "try again later" (4).
