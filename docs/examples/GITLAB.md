# gitlab

[`samples/gitlab`](../../samples/gitlab) declares a part of the GitLab REST API v4 as commands: identity, projects, users, labels, milestones, issues and their notes.
Every command is one `http` step over headers shared in `defaults`, with no SDK and no handler.

## Set up

Put a personal access token in `GITLAB_TOKEN`, in your environment or in an ignored `gitlab.env` beside the document.
The default endpoint is GitLab.com; for another instance, save it once:

```sh
npx s2cmd --document samples/gitlab/gitlab.yaml config keys
npx s2cmd --document samples/gitlab/gitlab.yaml config set api https://git.example.com/api/v4
```

Only `api` is writable, and it must be an absolute HTTP(S) address.
An uncommitted `gitlab.local.yaml` with a `config:` block, which the document imports when it exists, works too.

## Use

```sh
npx s2cmd --document samples/gitlab/gitlab.yaml me --json
npx s2cmd --document samples/gitlab/gitlab.yaml project list --json
npx s2cmd --document samples/gitlab/gitlab.yaml issue list --project 123 --page 1 --per_page 50 --json
npx s2cmd --document samples/gitlab/gitlab.yaml issue create --project 123 --title "Fix request validation"
npx s2cmd --document samples/gitlab/gitlab.yaml issue state --project 123 --iid 42 --state_event close --note "Fixed and verified"
```

Projects are numeric IDs from `project list`, and issues are their project-local numbers (`iid`).
Each list returns one page; ask for the next with `--page`.
Responses are GitLab's own JSON.

## What it shows

- [Shared headers](../write/HTTP-DEFAULTS.md): `PRIVATE-TOKEN` and `Accept` are in `defaults.http.headers`, so no command repeats them.
- [Writable configuration](../write/CONFIG.md): `api` is declared in `configSchema`, with a format and a pattern.
- [Optional input](../write/PLACEHOLDERS.md): an empty search, label or milestone is left out of the request with `when`, so the sample never clears a field by accident.
- Two steps in one command: `issue state` posts the reason as a note first, then changes the state; if the second request fails, the note stays and the state does not change.

`issue update --labels` replaces every label an issue has rather than adding to them, as GitLab's API does.
