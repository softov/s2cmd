# Placeholders

A step's values are filled in when it runs, from the command's validated input, the environment and the configuration.
There is no template language: the two things a template is used for, leaving a value out and repeating one, are data instead.

## What a placeholder names

| Written | Is |
| --- | --- |
| `{name}` | The input field `name` |
| `{theme.mode}` | A path into a structured field |
| `{$env.NAME}` | The environment variable `NAME`, after the document's environment files |
| `{$config.api}` | The resolved configuration, after every configuration file |
| `{$item}`, `{$item.name}` | The current value of the surrounding `each` |

One rule, with no exception: a name with `$` is not an input field, and a name without it is.
So `{env}` is a field called `env`, which a deploy command often has, and `{$env.HOME}` is the environment.

A placeholder that names no input field is refused when the document loads.
A placeholder with nothing to fill it when the command runs, such as an unset variable, fails the command with `needs {$env.NAME}, and nothing gave it a value`.

## Whole values and text

A value that is exactly one placeholder keeps the value's type: `limit: "{limit}"` sends the number `20`, and `tags: "{tags}"` sends the list.
A placeholder inside text becomes text: `name: "released-{env}"`.
`{{` and `}}` are literal braces.

## Leaving a value out: when

```yaml
args:
  - "{env}"
  - { when: force, value: "--force" }
body:
  name: "{name}"
  age: { when: age, value: "{age}" }
```

`when` names a field, or a `$env` or `$config` path, and keeps the value only when that is given and not empty.
It is dropped when the name is unset, `null`, `false`, an empty string or an empty list; `0` counts as given.

In a list, the element is left out; in a mapping, such as a body, a query or the headers, the entry is left out entirely rather than sent as `null`.
That is the difference between "I did not say" and "I said nothing".

## Repeating a value: each

```yaml
args:
  - "{env}"
  - { each: targets, value: "--target={$item}" }
```

`each` names a list field and repeats `value` once for each of its items, as `{$item}`.
It belongs in a list, such as `args`.

## One of several: first

```yaml
auth:
  password: { first: ["{$env.API_PASSWORD}", "{$config.password}"] }
```

`first` is a list of alternatives, and the value is the first that is given, by the same reading as `when`: an unset variable, an empty string and an empty list are passed over, and `0` is given.
An alternative is a single value: text with placeholders, a number, a boolean or a fixed string, such as a default after the placeholders.
When none is given, the error names them all: `needs one of {$env.API_PASSWORD}, {$config.password}`.

Unlike `when` and `each`, `first` always makes one value, so it may stand anywhere a value goes, a lone one such as an endpoint included.

## Where they may go

Placeholders are read in every value of a step: an `exec` command, its arguments, `cwd` and `env`; an `http` endpoint, query, body and headers; an `internal` step's `input`; and the headers in [HTTP defaults](HTTP-DEFAULTS.md).
`when` may stand in a list or a mapping, and `each` only in a list: a lone value, such as an endpoint, has nothing to drop it from or repeat it in.
`first` may stand in all three.
An OpenAPI source's `auth` values take placeholders and `first` as well; see [Authentication](AUTHENTICATION.md).
