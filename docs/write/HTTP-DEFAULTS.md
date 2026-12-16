# HTTP defaults

Headers that every `http` step sends, written once:

```yaml
defaults:
  http:
    headers:
      PRIVATE-TOKEN: "{$env.GITLAB_TOKEN}"
      Accept: application/json
      Cookie: { when: "$env.SESSION_COOKIE", value: "{$env.SESSION_COOKIE}" }

commands:
  me:
    summary: Read the authenticated user
    run:
      http:
        method: GET
        endpoint: "{$config.api}/user"
```

Header names are compared case-insensitively, and a step's own header replaces the default of the same name.
Placeholders are filled when each step runs, so a missing variable fails the command that needs it rather than the document.
A `when` leaves a header out when its value is not given; see [Placeholders](PLACEHOLDERS.md).

Imports merge defaults like everything else: a later import and the importing document win.

## A request to another service

A step that calls something else should not carry the document's credentials:

```yaml
run:
  http:
    method: GET
    endpoint: https://status.example.com/api
    inheritHeaders: false
    headers:
      Accept: application/json
```

`inheritHeaders: false` sends none of the defaults, and only the step's own headers.

## What they apply to

Defaults are headers only, and only for `http` steps.
An [OpenAPI source](OPENAPI.md) sends them as well, except to an operation the specification marks public, and its own [authentication](AUTHENTICATION.md) replaces a default `Authorization` header.
