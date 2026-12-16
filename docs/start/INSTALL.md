# Install

s2cmd needs Node.js 22 or later.
It has no dependency outside [cofold](https://github.com/softov/cofold), whose packages it is built on.

## With npx

`npx` runs the published package without installing it:

```sh
npx s2cmd --document commands.yaml --help
```

`npx` checks the registry each time it starts, which adds a few seconds to every command.
That is fine for an MCP server, which starts once per session, and slow for a command line used all day.

To keep a document on a version it was written for, name a range: `npx s2cmd@0.3` is any 0.3 release.

## Installed

```sh
npm install -g s2cmd
s2cmd --version
```

A global install starts at once, and `npm install -g s2cmd` again updates it.

## A command of its own

A document is usually run under its own name.
A small script beside the document does that, and uses an installed s2cmd when there is one:

```sh
#!/bin/sh
# pets: s2cmd with pets.yaml, which sits next to this script.
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
if command -v s2cmd >/dev/null 2>&1; then
  exec s2cmd --document "$here/pets.yaml" "$@"
fi
exec npx --yes s2cmd@0.3 --document "$here/pets.yaml" "$@"
```

On Windows, the same as `pets.cmd`:

```bat
@echo off
setlocal
where s2cmd >nul 2>nul
if %ERRORLEVEL% equ 0 (
  call s2cmd --document "%~dp0pets.yaml" %*
) else (
  call npx --yes s2cmd@0.3 --document "%~dp0pets.yaml" %*
)
exit /b %ERRORLEVEL%
```

Write the version without `^` in a `.cmd` file: `^` is the escape character of `cmd.exe`, and `0.3` already means any 0.3 release.
Keep a `.cmd` file's line endings CRLF, for example with `*.cmd text eol=crlf` in `.gitattributes`.

Configuration is read under the document's `name`, so a document named `pets` reads `~/.config/pets/config.json` wherever the script runs; see [Configuration](../write/CONFIG.md).

## Windows

npm installs a command on Windows as a `.cmd` file, so a program that starts commands itself, such as an MCP client, needs `cmd /c` in front of `s2cmd`, `npx`, or a `.cmd` script.
[MCP tools](../use/MCP.md) shows the configuration.

`shell: true` in an `exec` step runs the command line in `cmd.exe` on Windows and in `sh` elsewhere; see [Steps and executors](../write/EXECUTORS.md).

## From source

```sh
git clone https://github.com/softov/s2cmd.git
cd s2cmd
npm install
npm run check
npm link
```

`npm run check` builds, typechecks and runs the tests.
`npm link` puts the build on your `PATH` as `s2cmd`, and `npm unlink -g s2cmd` takes it away again.
