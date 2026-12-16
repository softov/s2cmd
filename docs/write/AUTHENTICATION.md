# Authentication

An [OpenAPI source](OPENAPI.md) authenticates its requests with an `auth` mapping.
Credentials come from placeholders, usually environment variables, and are read only when a request is made: help, `sources` and the configuration commands never need them.

```yaml
sources:
  api:
    type: openapi
    path: ./openapi.yaml
    endpoint: "{$config.api}"
    auth:
      type: "{$config.auth}"
      username: "{$env.API_USERNAME}"
      password: "{$env.API_PASSWORD}"
      token: "{$env.API_KEY}"
      login:
        path: /login
        contentType: application/x-www-form-urlencoded
        body:
          username: "{$env.API_USERNAME}"
          password: "{$env.API_PASSWORD}"

configSchema:
  auth:
    type: string
    enum: [cookie, basic, bearer, none]
    default: cookie
```

`type` is `none`, `basic`, `bearer` or `cookie`.
Written out, it is checked when the document loads; read from configuration, as above, the user chooses it with `config set auth basic`.
An unknown key in `auth`, such as a misspelt `tokne`, also fails at load rather than as a `401` from the server.

## basic

Sends `username` and `password` as `Authorization: Basic` on each request.
There is nothing to log in to.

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
Only the cookies of a successful login are kept, in a file readable by its owner alone, below `$XDG_STATE_HOME/s2cmd`, or `~/.local/state/s2cmd` when that is not set.
The session belongs to the source and the complete endpoint, so changing `endpoint` or the configuration it reads selects another session.
`auth logout` removes the saved session without calling the server.

A `Cookie` header from HTTP defaults wins over the saved session, which is a way to use a session copied from a browser.

There is no automatic login, and a failed request is not retried.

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

The server's own words come first but cannot always be trusted, as the example shows.
A `403` is the server's to explain and keeps its message alone, and so does a public operation, which sent no credentials to blame.
Both exit with code 3.
