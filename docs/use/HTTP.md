# HTTP API

`serve` answers the document's commands over HTTP:

```sh
s2cmd --document depot.yaml serve --port 8801
```

```text
depot on http://127.0.0.1:8801 (manifest at /cli-manifest)
```

It listens on `127.0.0.1` only, on port `8800` unless `--port` says otherwise.

## Routes

A command is a route when it declares `surfaces.http`:

```yaml
surfaces:
  http: { method: POST, path: /pets }
```

```sh
curl -X POST localhost:8801/pets -d '{"name":"Ada","age":3}'
curl "localhost:8801/pets?limit=5"
```

The input is read from the path's `{field}` segments, the query string and a JSON body together.
It is checked against the command's schema, so the rules are the ones the command line enforces.

| Status | When |
| --- | --- |
| `200` | The command ran; the body is its result as JSON |
| `400` | The input was wrong, with the same message the command line prints |
| `404` | No route matches the method and path |
| `500` | The command failed |

A command that runs a process is not a route unless it says `allowRemoteExec: true`, an [upload](../write/OPENAPI.md#uploads) is never one, and the built-in commands are never routes.

## The manifest

`GET /cli-manifest` describes every route: each command's identifier, words, summary, options and HTTP binding.
A [cofold](https://github.com/softov/cofold) client builds the same command line from it on another machine, without the document.
