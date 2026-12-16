# Petstore

[`samples/openapi`](../../samples/openapi) imports the official [Swagger Petstore](https://github.com/swagger-api/swagger-petstore) OpenAPI 3.0 specification as commands.
A stub beside it answers the imported operations, so it runs with nothing else.

From a clone of the repository:

```sh
node samples/openapi/petstore.mjs &
npx s2cmd --document samples/openapi/s2cmd.yaml --help
```

## The document

[`s2cmd.yaml`](../../samples/openapi/s2cmd.yaml) is short: one [OpenAPI source](../write/OPENAPI.md), its endpoint from configuration, and hints.

Most Petstore paths answer more than one method: `/pet` is `POST` and `PUT`, `/pet/{petId}` is `GET` and `POST`.
One command name cannot be both, so s2cmd reports each pair as a collision rather than picking one, and the document names every operation with a hint:

```yaml
hints:
  addPet: { pattern: [pet, add] }
  updatePet: { pattern: [pet, update] }
  getPetById: { pattern: [pet, get, ":petId"] }
```

A hint replaces the whole pattern, so `getPetById` keeps its `:petId` word.

## Use

```sh
npx s2cmd --document samples/openapi/s2cmd.yaml pet list --status available
npx s2cmd --document samples/openapi/s2cmd.yaml pet add --name Zoe --photo-urls '["https://example.test/zoe.png"]'
npx s2cmd --document samples/openapi/s2cmd.yaml pet get 1
npx s2cmd --document samples/openapi/s2cmd.yaml store order place --pet-id 1 --quantity 2
npx s2cmd --document samples/openapi/s2cmd.yaml user login --username tester --password secret
```

An array value, such as `--photo-urls`, is JSON text.

## What it cannot import

Four operations are reported and left out, rather than imported as something they are not:

```sh
npx s2cmd --document samples/openapi/s2cmd.yaml sources --json
```

| Operation | Why |
| --- | --- |
| `deletePet` | It takes a header parameter |
| `uploadFile` | Its body is `application/octet-stream` |
| `createUsersWithListInput` | Its body is an array, not an object |
| `updateUser` | Two of its inputs have the same name in different places |
