# Configuration

Configuration is the values a step reads as `{$config.…}`: an API's address, a timeout, a webhook.
A document ships defaults, a user or a project changes some of them, and a step reads the answer without knowing where it came from.

## config

```yaml
config:
  api: http://127.0.0.1:8799
  hooks:
    deployed: http://127.0.0.1:8799/pets
```

`config` is the document's own values, the bottom layer.
`{$config.api}` and `{$config.hooks.deployed}` read them.
Values that are only in `config` cannot be changed with `config set`; to make one writable, declare it in `configSchema`.

## configSchema

```yaml
configSchema:
  api:
    type: string
    format: uri
    pattern: "^https?://"
    description: GitLab API endpoint
    default: https://gitlab.com/api/v4
  timeout:
    type: integer
    minimum: 1
    maximum: 120
    default: 30
```

Each key is a simple top-level name, and each declares a setting a user may change.
A `type` is `string`, `number`, `integer`, `boolean`, `array` or `object`; arrays and objects are given as JSON text, and an object's properties must be declared.
Numeric bounds, string length and pattern, `enum`, `const`, and the `uri` and `date-time` formats are checked before anything is written.

A schema's `default` sits below the document's `config` values and below every configuration file.

### Secrets: writeOnly

```yaml
configSchema:
  password:
    type: string
    writeOnly: true
```

A `writeOnly` setting is saved and read like any other, and never shown: `config` prints `********` in its place when it is set, and so does `config set` when it reports what it saved.
It is still plain text in the file, which is created readable by its owner alone; prefer an environment variable or a login where one will do.
Existing configuration files are not checked against the schema after the fact; only `config set` checks what it writes.

## Which file wins

Configuration is read in layers, each over the one before.
`NAME` below is the document's `name`; `NAME_CONFIG` is that name in capitals, with anything a variable name cannot hold turned into `_`.

| Layer | Where |
| --- | --- |
| The document | `config`, over `configSchema` defaults |
| The user | `~/.config/NAME/config.yaml`, `.yml` or `.json`, the first that exists; `$XDG_CONFIG_HOME/NAME/…` when that is set |
| The project | `.NAME.json` in the current directory or the nearest directory above it |
| The environment | The file `NAME_CONFIG` names |
| Explicit | The file `--config PATH` names |

On Windows, `~` is `%USERPROFILE%`.
A file that `NAME_CONFIG` or `--config` names must exist; the user and project files are read when they are there.

The user file is read wherever the program runs, which makes it the place for settings an MCP client should see: a client starts the server in a directory of its own choosing, where a project file is not found.

## The commands

```sh
s2cmd --document gitlab.yaml config                 # each value and the file it came from
s2cmd --document gitlab.yaml config keys            # the writable settings and their schemas
s2cmd --document gitlab.yaml config set api https://git.example.com/api/v4
```

`config` is always there; `config keys` and `config set` appear when the document declares `configSchema`.
`config keys --json` prints the complete schemas.
They are command-line commands only, never routes or tools.

`config set KEY VALUE` refuses an unknown key or an invalid value before writing anything.
It writes to the highest layer already loaded: the explicit file, then the environment's, the project's, and the user's.
When none is loaded, it creates the user file, `~/.config/NAME/config.json`, so a saved setting applies wherever the program runs.
To keep settings for one project instead, create its `.NAME.json` first, containing `{}`, and `config set` writes there from then on.

`config set KEY` without a value asks for it at the terminal, without echo for a `writeOnly` setting.
Outside a terminal it is an error rather than a wait for input that will not come.

Only the key being set changes: other values are kept, and defaults are not copied into the file.
A YAML file is rewritten as YAML, without its comments or original formatting.
The file is replaced in one step, so a reader never sees half of it.
