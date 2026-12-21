# Authentication

An [OpenAPI source](OPENAPI.md) authenticates its requests with an `auth` mapping.
Credentials come from placeholders, such as environment variables or saved settings, and are read only when a request is made: help, `sources` and the configuration commands never need them.

```yaml
sources:
  api:
    type: openapi
    path: ./openapi.yaml
    endpoint: "{$config.api}"
    auth:
      type: "{$config.auth}"
      username: { first: ["{$env.API_USERNAME}", "{$config.username}"] }
      password: { first: ["{$env.API_PASSWORD}", "{$config.password}"] }
      token: "{$env.API_KEY}"
      login:
        path: /login
        contentType: application/x-www-form-urlencoded
        body:
          username: { first: ["{$env.API_USERNAME}", "{$config.username}"] }
          password: { first: ["{$env.API_PASSWORD}", "{$config.password}"] }

configSchema:
  auth:
    type: string
    enum: [cookie, basic, bearer, none]
    default: cookie
  username:
    type: string
  password:
    type: string
    writeOnly: true
```

`{ first: [...] }` takes the environment variable when it is set and the saved setting otherwise; see [Placeholders](PLACEHOLDERS.md#one-of-several-first).

`type` is `none`, `basic`, `bearer` or `cookie`.
Written out, it is checked when the document loads; read from configuration, as above, the user chooses it with `config set auth basic`.
An unknown key in `auth`, such as a misspelt `tokne`, also fails at load rather than as a `401` from the server.

## basic

Sends `username` and `password` as `Authorization: Basic` on each request.
There is nothing to log in to.

To keep a password for Basic, declare it as a `writeOnly` setting, as above, and save it:

```sh
shop config set auth basic
shop config set username agent
shop config set password
```

`config set password` with no value asks for it at the terminal without echo, so it stays out of the shell's history.
It is saved in plain text in the user's configuration file, and `config` shows it as `********`; see [Configuration](CONFIG.md#secrets-writeonly).
The file is read wherever the command runs, so an MCP server started by an agent finds it too.

## bearer

Sends `token` as `Authorization: Bearer` on each request, for an API key or an access token.
The token must have the syntax a Bearer token has (RFC 6750), so one with a space or a line break is refused before anything is sent, and the error never repeats the token.

Basic and Bearer both replace an `Authorization` header from [HTTP defaults](HTTP-DEFAULTS.md).

## cookie

Logs in once and keeps the session:

```sh
shop auth login
shop auth status
shop order list
shop auth logout
```

`auth login` posts the `login.body` fields to `login.path`, form-encoded unless `login.contentType` is `application/json`.

At a terminal, `auth login` asks for any field nothing gave a value:

```text
$ shop auth login
username: agent
password:
```

The field whose template is the same as `auth.password` is read without echo.
What is typed is sent once and not kept.
Outside a terminal, under a script or a pipe, nothing is asked and a missing field is an error that names the placeholder.
The session is kept in a file readable by its owner alone, below `$XDG_STATE_HOME/s2cmd`, or `~/.local/state/s2cmd` when that is not set.
The session belongs to the source and the complete endpoint, so changing `endpoint` or the configuration it reads selects another session.
`auth logout` removes the saved session without calling the server.

A `Cookie` header from HTTP defaults wins over the saved session, which is a way to use a session copied from a browser.

When the server refuses a request with `401` and every `login.body` field has a value without asking, from the environment or a saved setting, s2cmd logs in again, saves the new session and sends the request once more.
That covers a session that expired and the first request with no session saved yet.
Requests refused at the same moment, as an MCP server's can be, share that one login.
A refused request is not repeated again after that, and when a field has no value the refusal ends with `run auth login`, as before.
Cookies that come with a `401` are never saved, because a server may hand out an anonymous one with its refusal.

## none

Sends no credentials; headers from HTTP defaults still apply.

## auth status

```text
type:        basic
endpoint:    https://shop.example.com/api
cookies:     0
session:     false
credentials: false
```

`session` is whether a cookie login is saved, and `credentials` is whether the current type has what it sends: a saved session, a username and password, or a token.
Neither prints a secret.

`auth login`, `auth status` and `auth logout` exist for a source with an `auth` mapping, prefixed with the source's name when the document has several.
They are command-line commands only: an agent cannot log in.

## When the server says 401

A `401` keeps the server's message and adds what to do for the type in use:

```text
shop: Server busy (HTTP 401): not logged in, or the session expired; run auth login
```

With a cookie login that can run by itself, the `401` that remains names what was tried:

```text
shop: Server busy (HTTP 401): the server refused the login with the saved credentials
shop: Server busy (HTTP 401): logged in again with the saved credentials, and the server still refused
```

The server's own words come first but cannot always be trusted, as the example shows.
A `403` is the server's to explain and keeps its message alone, and so does a public operation, which sent no credentials to blame.
Both exit with code 3.
