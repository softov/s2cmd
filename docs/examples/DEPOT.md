# depot

[`samples/depot`](../../samples/depot) is one document that uses every executor, imports, environment files and all three surfaces.
Its `pet` commands call a stub service that ships beside it, so it runs end to end with nothing else.

From a clone of the repository:

```sh
node samples/depot/petshop.mjs &
npx s2cmd --document samples/depot/depot.yaml --help
```

The stub listens on port 8799, keeps its pets in memory, and goes away with the process.

## The files

| File | What it holds |
| --- | --- |
| [`depot.yaml`](../../samples/depot/depot.yaml) | The commands |
| [`depot.defaults.yaml`](../../samples/depot/depot.defaults.yaml) | Imported: the shared `config`, such as the API's address |
| [`depot.env`](../../samples/depot/depot.env) | Loaded: `RELEASE_CHANNEL`, which the deploy script receives |
| `depot.local.yaml`, `depot.local.env` | Optional overrides that are not committed; missing is not an error |
| [`scripts/`](../../samples/depot/scripts) | The build and deploy scripts the `release` commands run |

## Pets: HTTP steps on three surfaces

```sh
npx s2cmd --document samples/depot/depot.yaml pet add Rex --breed corgi --age 3
npx s2cmd --document samples/depot/depot.yaml pet list --json
npx s2cmd --document samples/depot/depot.yaml pet add Rex --breed poodle
```

The last one is refused before anything is sent: `breed` is one of `beagle`, `corgi` and `mixed`.
`pet add` leaves `age` out of the request when it is not given, with `{ when: age, value: "{age}" }`.

Both commands declare `http` and `mcp`, so they are routes of `serve` and the tools `pet_list` and `pet_add`:

```sh
npx s2cmd --document samples/depot/depot.yaml mcp tools
```

The repository's [`.mcp.json`](../../.mcp.json) serves them to an MCP client opened in the repository, once `npm install` and `npm run build` have made `dist/`.

## Release: processes and commands that call commands

`release` holds the others, with `run: noop`.

- `release build` runs `scripts/build.sh` with the environment and one argument per `--target`, using `each`.
- `release deploy` runs the build, then `scripts/deploy.sh` with `RELEASE_CHANNEL` from `depot.env` and `--force` only when it was given, then posts to a webhook from `config`.
- `release ship` runs `release build` and `release deploy` through `internal` steps, each with its own schema and defaults.

```sh
npx s2cmd --document samples/depot/depot.yaml release build -t web -t api
npx s2cmd --document samples/depot/depot.yaml release ship --env staging
```

The scripts are `sh` scripts, so these run on Linux and macOS.
None of the `release` commands is a route or a tool: they run processes and do not say `allowRemoteExec: true`.
