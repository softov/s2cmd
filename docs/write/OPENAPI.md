# OpenAPI sources

An existing API becomes commands without writing them: `sources` imports the operations of an OpenAPI 3.0 or 3.1 specification, beside any commands the document writes itself.

```yaml
name: shop

sources:
  shop:
    type: openapi
    path: ./openapi.yaml
    endpoint: "{$config.api}"
    tags: [Orders]
    hints:
      listOrders: { pattern: [order, list] }
    mcp:
      include: ["/orders/**"]
      exclude: ["/**/delete"]
    auth:
      type: basic
      username: "{$env.SHOP_USER}"
      password: "{$env.SHOP_PASSWORD}"

configSchema:
  api: { type: string, format: uri, default: https://shop.example.com/api }
```

| Key | What it does |
| --- | --- |
| `type` | `openapi`, the only kind of source |
| `path` | The specification: a local YAML or JSON file, relative to the document that declares it, or an HTTP(S) URL |
| `endpoint` | Where requests go; the specification's first server when left out |
| `refs` | `{ local: false, remote: false }` stops external references from being followed |
| `tags` | Only the operations with these tags |
| `hints` | Per operation: its command words, group, summary, content type, or `skip` |
| `prefix` | Words put before every command of this source |
| `mcp` | Which operations are MCP tools; see [Choosing the tools](#choosing-the-tools) |
| `allowFiles` | Upload operations are tools too |
| `auth` | How requests authenticate; see [Authentication](AUTHENTICATION.md) |

No API call is made while the specification loads, nor by help, `sources`, or the configuration commands.
An `endpoint` read from configuration is needed only when a request is made, so `config set api URL` works before anything else is set.

## The specification

References are resolved relative to the file or URL that holds them.
A remote specification cannot reference a local file, and fetching one sends no credentials and follows no redirect.
`refs: { local: false, remote: false }` keeps only references inside the same file.

Without `endpoint`, the first entry of the specification's `servers` is used, with its variables at their defaults.
A relative server URL needs an explicit `endpoint`.
`endpoint` includes the server's base path, if it has one, and never a documentation path.

## Commands from operations

A command's words follow the API path: `POST /shop_api/payment/list` is `shop-api payment list`.
Tags are headings in help and nothing more, even when translated; the HTTP method stays in the request.
With several sources and no `prefix`, each source's commands start with its name.

Two operations that would get the same words, such as `GET` and `PUT` on one path, are reported as a collision rather than one being picked.
A hint names them apart:

```yaml
hints:
  getPetById: { pattern: [pet, get, ":petId"] }
  updatePet: { pattern: [pet, update] }
  post.shop.order.list: { skip: true }
```

A hint is keyed by `operationId`, or, for an operation without one, by its method and dotted path, such as `post.shop.order.list`.
`pattern` replaces the whole command, path parameters included, so a parameter the operation needs must be in it as a `:name` word.
`group` and `summary` change how it is listed, `contentType` chooses one request body type when the operation declares several, and `skip: true` leaves the operation out.
An `x-cli` extension on the operation in the specification takes the same hints.

## Input

Path and query parameters, and the properties of a JSON, `application/x-www-form-urlencoded` or `multipart/form-data` object body, become the command's input.
An array or object value is given as JSON text at the command line.

Some operations cannot be mapped, and they are reported and left out rather than flattened into something else: unresolved references in the input, `oneOf`, `anyOf` and `allOf` schemas, header and cookie parameters, a body of another media type or one that is not an object, and two inputs with the same name in different places.
`sources --json` lists them with their reasons, along with the files loaded and any reference problems; at the start of every run, a line on standard error counts them.
An operation you never want can be skipped with a hint, which also silences that line.

## Uploads

A `multipart/form-data` property with `format: binary` or a `contentMediaType` is a file, typed as `--file PATH`.
The path is checked before anything is sent: it must be a regular file of at most 10 MB.
The file goes as one part of the body, with the part's declared media type.

```sh
shop catalog import-csv --file ./products.csv
```

An upload always works at the command line.
As an MCP tool it is offered only when the source says `allowFiles: true`, because its `file` argument is a path on the machine that runs the server: an agent could send any file that user can read.
`serve` gives an upload no HTTP route.

## Choosing the tools

`mcp: true` makes every imported operation an MCP tool.
A large API gives an agent hundreds of them, which costs context on every request and makes the right one harder to pick.
`mcp` can instead be a mapping that chooses:

```yaml
mcp:
  include: ["/support_ctl/**", "post /client/list"]
  exclude: ["/**/delete*", "/**/list_combo"]
```

An operation is a tool when it matches an `include` pattern, or any operation when there is no `include`, and matches no `exclude` pattern.

A pattern is the specification's path, `{id}` and all, after an optional HTTP method:

| Pattern | Matches |
| --- | --- |
| `/client/list` | That path, with any method |
| `post /client/list` | That path, with `POST` only |
| `/client/*` | Every operation one segment below `/client` |
| `/client/import_*` | `/client/import_csv`, `/client/import_xml`, … |
| `/support_ctl/**` | `/support_ctl` and everything below it |
| `/**/delete` | Every path whose last segment is `delete` |

`*` matches within one segment and never across a `/`; `**`, alone between slashes, matches any number of segments, none included.
A pattern that matches no operation of its source is an error, because it is a typo or a path that no longer exists, and otherwise the only sign would be a tool that is quietly not there.

`mcp` chooses tools only: every operation stays a command.
`allowFiles` still decides whether the uploads among the chosen operations are tools.
`sources --json` reports each source's `operations` and the `tools` that `mcp serve` offers from it.

## Public operations

An operation whose `security` is `[]`, or lists an empty requirement, is public: it is sent without the source's credentials and without the document's default headers.
