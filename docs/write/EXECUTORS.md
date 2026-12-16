# Steps and executors

A file cannot hold a function, so a command says what it does as data: `run` is a list of steps, and each step names an executor.

```yaml
run:
  - exec: { command: ./scripts/build.sh, args: ["{env}"] }
  - http:
      method: POST
      endpoint: "{$config.hooks.deployed}"
      body: { name: "released-{env}" }
```

Steps run in order and stop at the first failure.
A single step may be written without the list (`run: { http: … }`), and an executor with nothing to configure may be written as its bare name (`run: noop`).

A command with one step returns what that step returns; with several, it returns a list of each step's result, and its text output is theirs in order.

Everything that can be wrong with a step is found when the document loads: an executor the document does not name, a key a step does not take, a placeholder that names no field, an `internal` step calling a command the document does not declare, and two commands calling each other.

| Executor | What it does | Can be a route or a tool |
| --- | --- | --- |
| `noop` | Nothing: the word that only holds subcommands | Yes |
| `internal` | Another command of the same document | Yes, unless that command runs a process |
| `exec` | One process, given its arguments as a list | Only with `allowRemoteExec: true` |
| `http` | One HTTP call | Yes |

## noop

```yaml
run: noop
run: { noop: { message: Nothing to do here } }
```

`message`, if given, is what the command prints and returns.

## internal

```yaml
run:
  - internal:
      command: release.build
      input: { env: "{env}" }
  - internal:
      command: release.deploy
      input: { env: "{env}" }
```

`command` is another command's identifier, and `input` is what it is given.
It runs through the same front door as anything else: the target's own schema, defaults and checks apply, so a command called from a document is not a command with the checks turned off.

## exec

```yaml
run:
  exec:
    command: ./scripts/deploy.sh
    args:
      - "{env}"
      - "{$env.RELEASE_CHANNEL}"
      - { when: force, value: "--force" }
    cwd: "{$config.workspace}"
    env: { DEPLOY_ACTOR: "{$env.USER}" }
```

| Key | What it is |
| --- | --- |
| `command` | The program to run, found on `PATH` or, as a relative path, from `cwd` |
| `args` | Its arguments, as a list |
| `cwd` | Where it runs; the document's folder when left out |
| `env` | Variables added to the environment it inherits |
| `shell` | `true` to run `command` as one command line through the platform's shell |

The command's standard output is what it prints, its standard error goes to standard error, and its result as data is `command`, `args`, `code`, `stdout` and `stderr`.
A non-zero exit fails the step with exit code 1.

**Arguments are a list, never a shell string.**
Putting a value into a shell string is command injection the moment that value comes from anyone but the author, and here it comes from whoever typed the command.
`args` reaches the process as a list, so `;` and `$(...)` in a value arrive as literal text.

`shell: true` is how to ask for the other behaviour:

```yaml
run:
  exec: { command: "git log --oneline | head -n {count}", shell: true }
```

A shell step is one command line, so it takes no `args`.
It runs in `sh` on Linux and macOS and in `cmd.exe` on Windows, so `$(...)` and other `sh` syntax do not work there.

## http

```yaml
run:
  http:
    method: GET
    endpoint: "{$config.api}/projects/{project}/issues"
    query:
      state: "{state}"
      labels: { when: labels, value: "{labels}" }
    headers:
      Accept: application/json
```

| Key | What it is |
| --- | --- |
| `method` | `GET`, `POST`, `PUT`, `PATCH` or `DELETE` |
| `endpoint` | An absolute HTTP(S) URL; a URL with no placeholder is checked when the document loads |
| `query` | Query parameters, added to any in the endpoint |
| `body` | Body fields, sent as JSON unless `contentType` says otherwise |
| `contentType` | `application/json` (the default) or `application/x-www-form-urlencoded` |
| `headers` | Headers for this step, over the document's [HTTP defaults](HTTP-DEFAULTS.md) |
| `inheritHeaders` | `false` to send none of the document's default headers |

A field may not be both a query parameter and a body field.
`rest` is an older name for this executor and still works.

The response's JSON is the command's result.
A `401` or `403` exits with code 3, a server error or no answer with code 4, and any other error status with code 1; each prints the server's own message when it sent one.
A request gives up after 30 seconds.

## A process is never a tool by accident

If declaring a surface were enough, one line in a YAML file would hand an agent a shell.
So a command holding an `exec` step is refused as an MCP tool or an HTTP route unless it says so, beside its `surfaces`:

```yaml
    allowRemoteExec: true
```

It is a separate key, not part of `surfaces`, and a document that forgets it fails to load rather than quietly dropping the surface.
The rule travels through `internal` steps: a command whose step calls another command that runs a process is a command that runs a process.
`noop`, `internal` and `http` steps need no such key.
