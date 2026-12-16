# s2cmd

**Write the commands in a file. Get a CLI, an HTTP API and MCP tools.**

[![npm](https://img.shields.io/npm/v/s2cmd.svg)](https://www.npmjs.com/package/s2cmd)
[![node](https://img.shields.io/node/v/s2cmd.svg)](https://www.npmjs.com/package/s2cmd)
[![license](https://img.shields.io/npm/l/s2cmd.svg)](LICENSE)

**Documentation: [softov.github.io/s2cmd](https://softov.github.io/s2cmd/)**

A YAML or JSON document declares commands: the input each takes, where each appears, and what each runs.
s2cmd reads it and gives you a command line, an HTTP API and MCP tools from it.
Nobody writes a handler, and nobody implements a surface.

## Install

Node.js 22 or later.
Run it without installing:

```sh
npx s2cmd --document pets.yaml --help
```

Or install it once:

```sh
npm install -g s2cmd
```

See [Install](https://softov.github.io/s2cmd/start/INSTALL) for wrapper scripts and Windows.

## One file, three surfaces

```yaml
# pets.yaml
name: pets
version: 1.0.0

config:
  api: http://localhost:8799

commands:
  pet.add:
    summary: Add a pet
    input:
      name: { type: string, minLength: 1 }
      age:  { type: integer, minimum: 0, default: 1 }
    surfaces:
      cli:  { pattern: [pet, add, ":name"] }
      http: { method: POST, path: /pets }
      mcp:  true
    run:
      http:
        method: POST
        endpoint: "{$config.api}/pets"
        body: { name: "{name}", age: "{age}" }
```

```sh
# a command line, with parsing, coercion, validation, --help and completion
s2cmd --document pets.yaml pet add Ada --age 9
s2cmd --document pets.yaml pet add Ada --json

# an HTTP API of its own
s2cmd --document pets.yaml serve --port 8801 &
curl -X POST localhost:8801/pets -d '{"name":"Ada","age":9}'

# the tools an agent would receive, and an MCP server over stdio
s2cmd --document pets.yaml mcp tools
s2cmd --document pets.yaml mcp serve
```

[Get started](https://softov.github.io/s2cmd/start/GET-STARTED) walks through a first document on all three.

## Processes, as argv

A step can run a process.
Arguments are a list and reach the process as one, so `;` and `$(...)` in a value arrive as literal text.

```yaml
  release.deploy:
    summary: Deploy the application
    input:
      env:   { type: string, enum: [staging, production], default: production, cli: { short: -e } }
      force: { type: boolean, default: false, cli: { short: -f } }
    surfaces:
      cli: { pattern: [release, deploy] }
    run:
      - exec: { command: ./scripts/build.sh, args: ["{env}"] }
      - exec:
          command: ./scripts/deploy.sh
          args:
            - "{env}"
            - { when: force, value: "--force" }
```

A command that runs a process is refused as an MCP tool or an HTTP route unless it also says `allowRemoteExec: true`, so serving a document never hands an agent a shell by accident.
See [Steps and executors](https://softov.github.io/s2cmd/write/EXECUTORS) and [Placeholders](https://softov.github.io/s2cmd/write/PLACEHOLDERS).

## An existing API as commands

An OpenAPI 3.0 or 3.1 specification becomes commands without writing them, with the operations an agent gets chosen by path and the credentials sent for you:

```yaml
name: shop

sources:
  shop:
    type: openapi
    path: ./openapi.yaml
    endpoint: "{$config.api}"
    mcp:
      include: ["/orders/**"]
      exclude: ["/**/delete"]
    auth:
      type: basic
      username: "{$env.SHOP_USER}"
      password: "{$env.SHOP_PASSWORD}"
```

Authentication is `none`, `basic`, `bearer` or a `cookie` login.
See [OpenAPI sources](https://softov.github.io/s2cmd/write/OPENAPI) and [Authentication](https://softov.github.io/s2cmd/write/AUTHENTICATION).

## Give it to an agent

```sh
claude mcp add pets -- npx --yes s2cmd --document /path/to/pets.yaml mcp serve
```

Or, for any client that reads an `mcpServers` configuration:

```json
{
  "mcpServers": {
    "pets": {
      "command": "npx",
      "args": ["--yes", "s2cmd", "--document", "/path/to/pets.yaml", "mcp", "serve"]
    }
  }
}
```

Only commands that declare `surfaces.mcp` are served.
See [MCP tools](https://softov.github.io/s2cmd/use/MCP).

## Documentation

| Section | Pages |
| ------- | ----- |
| Start | [Get started](https://softov.github.io/s2cmd/start/GET-STARTED), [Install](https://softov.github.io/s2cmd/start/INSTALL) |
| Write a document | [The document](https://softov.github.io/s2cmd/write/DOCUMENT), [Steps and executors](https://softov.github.io/s2cmd/write/EXECUTORS), [Placeholders](https://softov.github.io/s2cmd/write/PLACEHOLDERS), [Composing documents](https://softov.github.io/s2cmd/write/COMPOSING), [Configuration](https://softov.github.io/s2cmd/write/CONFIG), [HTTP defaults](https://softov.github.io/s2cmd/write/HTTP-DEFAULTS), [OpenAPI sources](https://softov.github.io/s2cmd/write/OPENAPI), [Authentication](https://softov.github.io/s2cmd/write/AUTHENTICATION) |
| Use what it makes | [Command line](https://softov.github.io/s2cmd/use/CLI), [HTTP API](https://softov.github.io/s2cmd/use/HTTP), [MCP tools](https://softov.github.io/s2cmd/use/MCP) |
| Examples | [depot](https://softov.github.io/s2cmd/examples/DEPOT), [gitlab](https://softov.github.io/s2cmd/examples/GITLAB), [Petstore](https://softov.github.io/s2cmd/examples/PETSTORE) |
| Reference | [Commands and options](https://softov.github.io/s2cmd/reference/REFERENCE), [Document keys](https://softov.github.io/s2cmd/reference/DOCUMENT-KEYS) |

The pages are also in [docs/](docs/README.md) in this repository.
s2cmd is a front end for [cofold](https://github.com/softov/cofold), whose manual covers what each surface does with a declared command.

## Samples

| Sample | Shows |
| ------ | ----- |
| [depot](samples/depot/depot.yaml) | Every executor, imports, environment files, all three surfaces |
| [openapi](samples/openapi/README.md) | The official Petstore specification imported, with a stub |
| [gitlab](samples/gitlab/README.md) | A real REST API as commands, with writable configuration |

## Development

```sh
npm install
npm run check

node dist/s2cmd.js --document samples/depot/depot.yaml --help
npm run dev -- --document samples/depot/depot.yaml --help

npm run docs:dev
```

## License

[MIT](LICENSE)
