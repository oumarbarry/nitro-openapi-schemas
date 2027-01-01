# nitro-openapi-schemas

[![CI](https://github.com/oumarbarry/nitro-openapi-schemas/actions/workflows/ci.yml/badge.svg?branch=nitro-v2)](https://github.com/oumarbarry/nitro-openapi-schemas/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/nitro-openapi-schemas/nitro-v2?color=yellow)](https://npmjs.com/package/nitro-openapi-schemas/v/nitro-v2)
[![license](https://img.shields.io/npm/l/nitro-openapi-schemas?color=yellow)](https://github.com/oumarbarry/nitro-openapi-schemas/blob/main/LICENSE)

Schema-driven OpenAPI for [Nitro](https://nitro.build). The Zod, Valibot or
ArkType schema that validates a route at runtime also documents it: every
handler with `validate` schemas or `meta.openAPI` ends up in `/_openapi.json`,
with a Scalar UI at `/_scalar` in dev. Nothing is declared twice: the build loads
the real handlers once and writes the spec as a static file.

```
Zod / Valibot / ArkType schema
  → defineValidatedHandler   validates the request
  → /_openapi.json           OpenAPI 3.1, generated from the same schemas
                             written by the build, ready for SDK codegen
```

- This is the Nitro v2 line: `nitropack` 2.x and h3 1.x, published as 2.x
  under the `nitro-v2` dist-tag from the branch of the same name. It covers
  Nuxt 4 by default and Nuxt 5 with `nitropack` installed. Apps on Nitro v3
  (Nuxt 5 by default, Nuxt 4.7+ with `nitro` in `package.json`) want the
  [`main` branch](https://github.com/oumarbarry/nitro-openapi-schemas/tree/main) and the `nitro-v3` tag.
- Zod 4.2+, ArkType 2.1.28+, and Valibot through `@valibot/to-json-schema`
  1.5+, via [Standard JSON Schema](https://github.com/standard-schema/standard-schema/pull/134).
  Bring the one you use; none is installed for you.
- Named schemas become `components/schemas` entries, emitted once and
  referenced by `$ref` wherever they appear.

## Install

```sh
bun add nitro-openapi-schemas@nitro-v2   # or npm, pnpm
```

## Usage

Register the module and, optionally, the `info` block of the spec:

```ts
// nitro.config.ts
import { defineNitroConfig } from "nitropack/config";
import openAPISchemas from "nitro-openapi-schemas";

export default defineNitroConfig({
  modules: [openAPISchemas],
  openAPISchemas: {
    info: { title: "Payments API", version: "1.0.0" },
    // servers: [{ url: "https://api.example.com" }],
    // route: "/_openapi.json",  // default
    // scalar: true,             // Scalar UI at /_scalar, default dev only
    // mode: "build",            // default, see below
  },
});
```

```ts
// nuxt.config.ts (Nuxt 4): same options, nested under `nitro`
import openAPISchemas from "nitro-openapi-schemas";

export default defineNuxtConfig({
  nitro: {
    modules: [openAPISchemas],
    openAPISchemas: { info: { title: "Payments API", version: "1.0.0" } },
  },
});
```

Then write routes with `defineValidatedHandler` from `nitro-openapi-schemas/h3`.
It validates `query`, `headers` and `body` through each schema's own
`~standard.validate` and documents them. On failure it answers 400 with each
issue's `message` and `path` in `data`. A body is validated on POST, PUT,
PATCH and DELETE, and must be JSON: other content types get 415, so a plain
HTML form cannot post to the route from another site. `meta.openAPI` is merged into the
operation, and a `schema` on a response is converted too:

```ts
// routes/api/payments/index.post.ts (Nuxt: server/api/payments/index.post.ts)
import { readBody } from "h3";
import { defineValidatedHandler } from "nitro-openapi-schemas/h3";
import { createPaymentSchema, paymentSchema } from "../../shared/schema.ts";

export default defineValidatedHandler({
  validate: { body: createPaymentSchema },
  meta: {
    openAPI: {
      tags: ["payments"],
      summary: "Create a payment",
      responses: { 200: { description: "Payment created", schema: paymentSchema } },
    },
  },
  handler: async (event) => {
    const body = await readBody(event); // already validated
    // ...
  },
});
```

The handler then reads the schema's output, as with h3 v2: `readBody`,
`readRawBody`, `getQuery` and `getHeader` return the validated values, with
defaults applied and unknown keys stripped. Query values are strings again,
since they go back into the URL. Start the dev server and open `/_scalar`, or
fetch `/_openapi.json`. Path parameters are
documented from the route pattern, so `defineValidatedHandler` with only `meta`
is enough for a route without validation.

### Naming components

A schema with an id is hoisted into `components/schemas` under that id and
referenced by `$ref` everywhere it appears, nested schemas included. Each
library has its own way to set it:

| Library | Named schema                                               |
| ------- | ---------------------------------------------------------- |
| Zod     | `z.object({ ... }).meta({ id: "Payment" })`                |
| ArkType | `type({ ... }).configure({ id: "Payment" })`               |
| Valibot | `v.pipe(v.object({ ... }), v.metadata({ id: "Payment" }))` |

Anonymous schemas are inlined. A query or header schema is flattened into one
parameter per property.

### Adjusting a field

Each library's own metadata is merged into the field's JSON Schema, so a field
can be documented differently right where it is declared, with no extra
config:

| Library | Override                                                                    |
| ------- | --------------------------------------------------------------------------- |
| Zod     | `z.date().meta({ type: "string", format: "date" })`                         |
| ArkType | `type("string").configure({ format: "email", description: "Work email" })`  |
| Valibot | `v.pipe(v.string(), v.creditCard(), v.metadata({ format: "credit-card" }))` |

Fields JSON Schema cannot express (`z.date()`, `z.bigint()`, transforms,
Valibot actions such as `creditCard()`) never fail the spec: dates become
`date-time` strings, bigints `int64` integers, the rest is left without
constraints unless you override it as above.

### The spec as a build artifact

The build prerenders the spec to `.output/public/_openapi.json`, served as a
static file in production. Point any OpenAPI generator at it, for a
TypeScript, Go or Python SDK. The example copies it to `openapi.json` and runs
`openapi-typescript`:

```sh
bun run openapi   # build, copy .output/public/_openapi.json to openapi.json
bun run sdk       # openapi-typescript openapi.json -o sdk.d.ts
```

Set `servers` so generated clients know the API's base URL; without it the
spec has no `servers` entry and clients resolve paths against the spec's own
URL. With `mode: "runtime"`, the server generates the spec on the first request
instead. Dev always works that way.

## Nitro v3

The `nitro-v3` dist-tag (also `latest`) targets Nitro v3 and h3 v2, where `defineValidatedHandler`
comes from `nitro/h3` itself. Install with `bun add nitro-openapi-schemas@nitro-v3` and
read the [`main` branch](https://github.com/oumarbarry/nitro-openapi-schemas) README.

## How it works

`defineValidatedHandler` from `nitro-openapi-schemas/h3` assigns the
`validate` schemas and `meta` onto the handler function, the same contract h3
v2 provides natively. The module emits a virtual module that imports every
scanned route handler directly, bypassing Nitro's lazy wrappers, and a spec
route reads those live objects. It converts each schema through
`~standard.jsonSchema` (or wraps it with `@valibot/to-json-schema` when the
library does not expose that yet) and hoists named schemas and Zod's nested
`$defs` into `components/schemas`.

In build mode, only Nitro's prerenderer, a separate build that runs once during
the build, contains that spec route. It writes the spec to the public output,
so the production server keeps lazy-loaded routes and ships no generator. In
runtime mode and in dev, the server itself contains the spec route, imports
every route up front, and caches the spec after the first request. Nuxt's
catch-all renderer (`/**`) is never imported.

## Limitations

- JSON request bodies only. Cookie parameters and other content types are not
  described.
- One HTTP method per route file, as in Nitro's file routing.
- Header parameter names are emitted as written in the schema, without case
  normalization.
- Response schemas go in `meta.openAPI.responses[status].schema`, since h3's
  `validate` has no `response` field.

## Background

This module is the implementation behind
[nitrojs/nitro#4402](https://github.com/nitrojs/nitro/discussions/4402), a
proposal to generate OpenAPI from Standard Schema validators inside Nitro
itself (see also [#2974](https://github.com/nitrojs/nitro/issues/2974) and
[#3542](https://github.com/nitrojs/nitro/issues/3542)). Until that lands, it
works as a standalone module.

## Development

```sh
bun install && bun install --force   # the second install links the built dist/ into the examples
bun run dev            # example app at http://localhost:3000/_scalar
bun run check          # oxlint + oxfmt
bun run build          # obuild, writes dist/
bun run openapi        # end-to-end: build examples/nitro and write its openapi.json
bun run openapi:nuxt4  # same for examples/nuxt4
```

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
