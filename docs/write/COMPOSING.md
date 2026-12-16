# Composing documents

A document can be split into files: shared defaults in one, local overrides in another, and the commands in a third.

```yaml
name: depot

imports:
  - depot.defaults.yaml
  - { path: depot.local.yaml, optional: true }

env:
  - depot.env
  - { path: depot.local.env, optional: true }

commands:
  …
```

## imports

`imports` lists other documents, each a path or `{ path, optional: true }`.
Paths are relative to the document that names them.

They compose in order: a later import wins over an earlier one, and the importing document wins over everything it imported.
So an import can add one command or change one configuration value without repeating the rest:

- `commands` merge by identifier: a later command of the same name replaces the earlier one whole.
- `config` merges deeply, value by value.
- `configSchema` merges by setting: a later declaration replaces that setting's whole schema.
- `defaults` merge deeply, with header names compared case-insensitively.
- `sources` merge by source name, and each source's `path` stays relative to the file that declared it.
- `name`, `version` and `description` are the last one given.

Two documents that import each other are refused.
A file marked `optional` that is not there is skipped, which is what a local override that is not committed is for.

## env

`env` lists environment files, in the same forms.
Each is read before anything runs, over the environment s2cmd was started with, so a variable in a file wins over one already set; a later file wins over an earlier one.
The result is what `{$env.NAME}` reads and what a process started by an `exec` step inherits.

```sh
# depot.env
RELEASE_CHANNEL=stable
export REGION=eu-west-1
GREETING="hello there"
TIMEOUT=30 # seconds
```

A file holds `NAME=value` lines, optionally starting with `export`; a value with spaces is quoted, and `#` starts a comment, on its own line or after an unquoted value.
Nothing is expanded: a value that refers to another variable is a shell feature, and this is not a shell.
