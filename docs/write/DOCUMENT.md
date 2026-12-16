# The document

A command document is one YAML or JSON file.
Everything in it is checked when it loads: an unknown key, a schema keyword s2cmd does not enforce, or a placeholder naming no field stops the program with the place it was found, rather than misbehaving on the day somebody runs that command.

## The top level

```yaml
name: depot                # the program's name: help, configuration files, the MCP server
version: 1.0.0             # what --version prints; s2cmd's own version when left out
description: A CLI defined in YAML.

imports: [depot.defaults.yaml]   # other documents, composed under this one
env: [depot.env]                 # environment files

config: { api: http://127.0.0.1:8799 }   # values {$config.…} reads
configSchema: { … }                       # the settings a user may change
defaults: { http: { headers: { … } } }    # headers every HTTP step sends
sources: { … }                            # OpenAPI specifications, imported as commands

commands:
  pet.list: { … }
```

`name` is required in practice: the configuration files, the `--help` heading and the MCP server's name all come from it.
`imports` and `env` are in [Composing documents](COMPOSING.md), `config` and `configSchema` in [Configuration](CONFIG.md), `defaults` in [HTTP defaults](HTTP-DEFAULTS.md), and `sources` in [OpenAPI sources](OPENAPI.md).
[Document keys](../reference/DOCUMENT-KEYS.md) lists every key in one place.

## A command

```yaml
commands:
  pet.add:
    group: pets
    summary: Add a pet
    description: The bounds are stated once and enforced on every surface.
    input:
      name: { type: string, description: What it answers to, minLength: 1, maxLength: 40 }
      breed:
        type: string
        description: Which breed
        enum: [beagle, corgi, mixed]
        default: mixed
        cli: { short: -b, value: BREED }
    required: [name]
    surfaces:
      cli: { pattern: [pet, add, ":name"] }
      http: { method: POST, path: /pets }
      mcp: true
    examples:
      - command: depot pet add Rex --breed corgi
        description: A corgi called Rex
    run:
      http:
        method: POST
        endpoint: "{$config.api}/pets"
        body: { name: "{name}", breed: "{breed}" }
```

| Key | What it does |
| --- | --- |
| `summary` | One line, shown in help, in the reference and as an MCP tool's description |
| `description` | More text, shown under the summary in a command's help |
| `group` | The heading the command is listed under; used only when every command of the document has one |
| `input` | The fields the command takes, each a JSON Schema |
| `required` | The fields that must be given |
| `surfaces` | Where the command appears |
| `allowRemoteExec` | Lets a command that runs a process be an HTTP route or an MCP tool; see [Steps and executors](EXECUTORS.md#a-process-is-never-a-tool-by-accident) |
| `examples` | Lines shown in help and in the reference, each a `command` and an optional `description` |
| `hidden` | Keeps the command out of help and completion; it still runs |
| `run` | What the command does: one step or a list of them; see [Steps and executors](EXECUTORS.md) |

The command's key, such as `pet.add`, is its identifier: an `internal` step names it, and so does its MCP tool (`pet_add`).

## Input fields

Each field is a JSON Schema, with only the keywords s2cmd enforces:
`type`, `description`, `enum`, `const`, `default`, `minimum`, `maximum`, `minLength`, `maxLength`, `pattern`, `format`, `items`, `properties` and `required`.
A `type` is one of `string`, `number`, `integer`, `boolean`, `array` and `object`.
Any other keyword, such as `maxlength`, is refused: a bound that is silently ignored is worse than no bound.

The same schema is enforced on the terminal, on an HTTP request and on an MCP tool call, with the same message.

Two more keys say how a field is given:

- `env`: an environment variable read before the default, on any surface that has an environment.
- `cli`: how the field is typed at a terminal, which never changes its shape:
  - `flag`: the long option, when it is not the field's own name, such as `--target` for a field called `targets`.
  - `short`: a one-letter form, such as `-b`.
  - `value`: the placeholder shown in help, such as `BREED`. A field without one is a flag, which is how a boolean is written.
  - `hidden`: parsed, but left out of help and completion.

An `array` field is repeated at the terminal (`-t web -t api`), and an `object` field takes JSON text (`--meta '{"k":1}'`).

## Surfaces

```yaml
surfaces:
  cli: { pattern: [pet, add, ":name"], stdin: notes }
  http: { method: POST, path: /pets, query: [dry], body: [name, breed] }
  mcp: true
  docs: true
```

- `cli.pattern` is the words that run the command; a `:name` word is a positional argument filling that field, and every other field is an option.
  `cli.stdin` names the field that piped input fills when nothing else gave it.
- `http` makes the command a route of [`serve`](../use/HTTP.md): `method` is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`, and `path` may hold `{field}` segments.
  `query` and `body` name the fields the published binding sends in the query string and in the body, for a client that calls the route from its manifest, when the default placement is not the one you want.
- `mcp: true` makes the command an [MCP tool](../use/MCP.md). It is off unless a command says so.
- `docs: false` leaves the command out of the generated reference (`docs`).

Without a `surfaces` block, a command is on the command line at its identifier's words: `pet.add` is `pet add`.
A command with only `http` or `mcp` has no command line.

## Commands that only hold others

A word that groups subcommands is a command whose step is `noop`:

```yaml
  release:
    summary: The release commands
    run: noop
```

`release --help` then lists `release build`, `release deploy` and the rest.

## The YAML it is written in

s2cmd reads a documented subset of YAML through [`@cofold/yaml`](https://github.com/softov/cofold/tree/main/packages/yaml), and a syntax error names the file and the line.
The subset covers what a document is written in and refuses the rest by name: anchors, aliases, custom tags, merge keys and multiple documents in one file.
A refusal is deliberate: a reader that accepted those and read them differently from a full YAML parser would be worse.
JSON is always accepted, for a document that needs something the subset refuses.
