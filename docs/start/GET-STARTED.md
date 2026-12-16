# Get started

A command document is a YAML or JSON file that declares commands: the input each takes, where each appears, and what each runs.
s2cmd reads it and gives you a command line, an HTTP API and MCP tools from it.
This page writes one document and uses all three.

You need Node.js 22 or later; [Install](INSTALL.md) has the details.
Every example runs s2cmd through `npx`, so nothing needs installing first.

## A first document

Save this as `hello.yaml`:

```yaml
name: hello
version: 1.0.0
description: A first command document.

commands:
  greet:
    summary: Greet someone
    input:
      name:
        type: string
        description: Who to greet
        minLength: 1
      times:
        type: integer
        description: How many times
        minimum: 1
        maximum: 3
        default: 1
        cli: { short: -n, value: N }
    required: [name]
    surfaces:
      cli: { pattern: [greet, ":name"] }
    run:
      exec:
        command: node
        args: ["-e", "console.log(('Hello, ' + process.argv[1] + '! ').repeat(process.argv[2]).trim())", "{name}", "{times}"]
```

`input` is a JSON Schema for each field, `surfaces.cli.pattern` is how the command is typed, and `run` is what it does: here, one process with its arguments.
`{name}` and `{times}` are the validated input, filled in when the command runs.

## The command line

```sh
npx s2cmd --document hello.yaml --help
npx s2cmd --document hello.yaml greet Ada
npx s2cmd --document hello.yaml greet Ada -n 2
```

```text
Hello, Ada!
Hello, Ada! Hello, Ada!
```

The bounds are enforced before anything runs:

```sh
npx s2cmd --document hello.yaml greet Ada -n 9
```

```text
hello: --times must be an integer between 1 and 3
```

`--json` prints the result as data, and `greet --help` shows the command's own options.
To skip `--document` on every line, set `S2CMD_DOCUMENT=hello.yaml`.

## The HTTP API and MCP tools

Add two surfaces to `greet`:

```yaml
    surfaces:
      cli: { pattern: [greet, ":name"] }
      http: { method: POST, path: /greet }
      mcp: true
```

s2cmd now refuses to load the document:

```text
s2cmd: greet runs exec and is published as an MCP tool and an HTTP route. A document must not hand a process to an agent or to the network by declaring a surface. Write allowRemoteExec: true on greet if that is what it is for.
```

A command that runs a process is only reachable from the network or by an agent when it says so.
Here that is the point, so add the line it asks for, beside `surfaces`:

```yaml
    allowRemoteExec: true
```

Commands that make HTTP calls or call other commands need no such line; [Steps and executors](../write/EXECUTORS.md) says why.

Serve the HTTP API, and call it:

```sh
npx s2cmd --document hello.yaml serve --port 8811
curl -X POST localhost:8811/greet -d '{"name":"Ada","times":2}'
```

The same schema answers there: `{"name":""}` comes back as `400` with `name must be at least 1 character`.

Print the tool an agent would receive, then serve it over stdio:

```sh
npx s2cmd --document hello.yaml mcp tools
npx s2cmd --document hello.yaml mcp serve
```

[MCP tools](../use/MCP.md) shows how to add that server to Claude Code, Claude Desktop or another client.

## Next

- [The document](../write/DOCUMENT.md): every part of a command.
- [Steps and executors](../write/EXECUTORS.md): HTTP calls, processes, and commands that call each other.
- [OpenAPI sources](../write/OPENAPI.md): an existing API as commands, without writing them.
- [Examples](../examples/DEPOT.md): the samples in the repository, each runnable on its own.
