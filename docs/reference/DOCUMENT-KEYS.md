# Document keys

Every key a command document may hold.
Anything else is refused when the document loads, with the place it was found.

## The document

| Key | What it is |
| --- | --- |
| `name` | The program's name: help, configuration files, the MCP server |
| `version` | What `--version` prints |
| `description` | A line under the name in help, and the MCP server's instructions |
| `imports` | Documents composed under this one; see [Composing documents](../write/COMPOSING.md) |
| `env` | Environment files loaded before anything runs |
| `config` | The document's configuration values; see [Configuration](../write/CONFIG.md) |
| `configSchema` | The settings a user may change |
| `defaults` | Defaults for steps: `defaults.http.headers`; see [HTTP defaults](../write/HTTP-DEFAULTS.md) |
| `sources` | OpenAPI specifications imported as commands; see [OpenAPI sources](../write/OPENAPI.md) |
| `commands` | The commands, by identifier |

An entry of `imports` or `env` is a path or `{ path, optional }`.

## A command

| Key | What it is |
| --- | --- |
| `summary` | One line, in help, the reference and the MCP tool |
| `description` | More text under the summary |
| `group` | The help heading, used when every command has one |
| `input` | The fields, each a JSON Schema |
| `required` | The fields that must be given |
| `surfaces` | Where the command appears |
| `allowRemoteExec` | Lets a command that runs a process be a route or a tool |
| `examples` | A list of examples, each a `command` line and its `description` |
| `hidden` | Out of help and completion |
| `run` | One step, or a list of them |

See [The document](../write/DOCUMENT.md).

## An input field

| Key | What it is |
| --- | --- |
| `type` | `string`, `number`, `integer`, `boolean`, `array` or `object` |
| `description` | Shown in help and in the tool's schema |
| `enum` | The values allowed |
| `const` | The one value allowed |
| `default` | The value when none is given |
| `minimum`, `maximum` | Numeric bounds |
| `minLength`, `maxLength` | String length bounds |
| `pattern` | A regular expression a string must match |
| `format` | A string format |
| `items` | The schema of an array's items |
| `properties` | The schemas of an object's properties |
| `required` | An object's required properties |
| `env` | An environment variable read before the default |
| `cli` | How it is typed at a terminal |

`items` and `properties` hold schemas with the same keywords, without `env` and `cli`.

| `cli` key | What it is |
| --- | --- |
| `flag` | The long option, when it is not the field's name |
| `short` | A one-letter option, such as `-b` |
| `value` | The placeholder in help; without one, the field is a flag |
| `hidden` | Parsed, but out of help and completion |

## Surfaces

| Key | What it is |
| --- | --- |
| `cli` | The command line |
| `http` | A route of `serve` |
| `mcp` | `true` to be an MCP tool |
| `docs` | `false` to leave it out of the generated reference |

| `cli` key | What it is |
| --- | --- |
| `pattern` | The words that run it; a `:name` word is a positional argument |
| `stdin` | The field piped input fills |

| `http` key | What it is |
| --- | --- |
| `method` | `GET`, `POST`, `PUT`, `PATCH` or `DELETE` |
| `path` | The route, with `{field}` segments |
| `query` | The fields the published binding sends in the query string |
| `body` | The fields it sends in the body |

## Steps

| Executor | Keys |
| --- | --- |
| `noop` | `message` |
| `internal` | `command`, `input` |
| `exec` | `command`, `args`, `cwd`, `env`, `shell` |
| `http` (or `rest`) | `method`, `endpoint`, `query`, `body`, `headers`, `inheritHeaders`, `contentType` |

See [Steps and executors](../write/EXECUTORS.md).
A value in a step may be `{ when, value }`, `{ each, value }` or `{ first }`; see [Placeholders](../write/PLACEHOLDERS.md).

## defaults

| Key | What it is |
| --- | --- |
| `http` | `{ headers }`: headers every `http` step sends |

## An OpenAPI source

| Key | What it is |
| --- | --- |
| `type` | `openapi` |
| `path` | The specification: a file or an HTTP(S) URL |
| `endpoint` | Where requests go |
| `refs` | `{ local, remote }`: whether external references are followed |
| `tags` | Only operations with these tags |
| `hints` | Per operation: `pattern`, `group`, `summary`, `contentType`, `skip` |
| `prefix` | Words before every command of the source |
| `mcp` | `true`, or `{ include, exclude }` operation patterns |
| `allowFiles` | Upload operations are tools too |
| `auth` | How requests authenticate |

| `auth` key | What it is |
| --- | --- |
| `type` | `none`, `basic`, `bearer` or `cookie` |
| `username`, `password` | Basic credentials, and usually the login's |
| `token` | The Bearer token |
| `login` | `{ path, body, contentType }`: the cookie login request |

See [OpenAPI sources](../write/OPENAPI.md) and [Authentication](../write/AUTHENTICATION.md).

## configSchema

Each setting is a schema with `type`, `description`, `enum`, `const`, `default`, `minimum`, `maximum`, `minLength`, `maxLength`, `pattern`, `format` (`uri` or `date-time`), `items`, `properties`, `required` and `writeOnly`, for a secret that is saved but never shown.
