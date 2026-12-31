# nitro-openapi-schemas

[![CI](https://github.com/oumarbarry/nitro-openapi-schemas/actions/workflows/ci.yml/badge.svg)](https://github.com/oumarbarry/nitro-openapi-schemas/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/nitro-openapi-schemas?color=yellow)](https://npmjs.com/package/nitro-openapi-schemas)
[![license](https://img.shields.io/npm/l/nitro-openapi-schemas?color=yellow)](https://github.com/oumarbarry/nitro-openapi-schemas/blob/main/LICENSE)

Schema-driven OpenAPI for [Nitro](https://nitro.build). The Zod, Valibot or
ArkType schema that validates a route at runtime also documents it: every
handler with `validate` schemas or `meta.openAPI` ends up in `/_openapi.json`,
with a Scalar UI at `/_scalar`. Nothing is declared twice: `nitro build`
loads the real handlers once and writes the spec as a static file.

```
Zod / Valibot / ArkType schema
  → defineValidatedHandler   validates the request
  → /_openapi.json           OpenAPI 3.1, generated from the same schemas
                             written by `nitro build`, ready for SDK codegen
```

- Nitro v3 and h3 v2, published as 3.x under the `nitro-v3` tag (also `latest`). Works in Nuxt
  when it runs Nitro v3. Nitro v2 has its own line, see
  [below](#nuxt-and-nitro-v2).
- Zod 4.2+, ArkType 2.1.28+, and Valibot through `@valibot/to-json-schema`
  1.5+, via [Standard JSON Schema](https://github.com/standard-schema/standard-schema/pull/134).
  Bring the one you use; none is installed for you.
- Named schemas become `components/schemas` entries, emitted once and
  referenced by `$ref` wherever they appear.

## Install

```sh
bun add nitro-openapi-schemas@nitro-v3   # or npm, pnpm
```

## Usage

Register the module and, optionally, the `info` block of the spec:

```ts
// nitro.config.ts
import { defineConfig } from "nitro";
import openAPISchemas from "nitro-openapi-schemas";

export default defineConfig({
  modules: [openAPISchemas],
  openAPISchemas: {
    info: { title: "Payments API", version: "1.0.0" },
    // servers: [{ url: "https://api.example.com" }],
    // route: "/_openapi.json",  // default
    // scalar: true,             // default, Scalar UI at /_scalar
    // mode: "build",            // default, see below
  },
});
```

Then write routes with `defineValidatedHandler` from `nitro/h3`. The `body`,
`query` and `headers` schemas are validated by h3 and documented by this
module. `meta.openAPI` is merged into the operation, and a `schema` on a
response is converted too:

```ts
// routes/api/payments/index.post.ts
import { defineValidatedHandler } from "nitro/h3";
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
    const body = await event.req.json(); // already validated
    // ...
  },
});
```

Start the server and open `/_scalar`, or fetch `/_openapi.json`. Path
parameters are documented from the route pattern, so a plain `defineHandler`
with `meta` is enough for a route without validation.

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

`nitro build` prerenders the spec to `.output/public/_openapi.json`, served
as a static file in production. Point any OpenAPI generator at it, for a
TypeScript, Go or Python SDK. The example copies it to `openapi.json` and runs
`openapi-typescript`:

```sh
bun run openapi   # nitro build, copy .output/public/_openapi.json to openapi.json
bun run sdk       # openapi-typescript openapi.json -o sdk.d.ts
```

Set `servers` so generated clients know the API's base URL; without it the
spec has no `servers` entry and clients resolve paths against the spec's own
URL. With `mode: "runtime"`, the server generates the spec on the first request
instead. `nitro dev` always works that way.

## Nuxt and Nitro v2

Pick the line from the Nitro your app runs, not from the Nuxt version:

| Your app                                                   | Nitro | Install                                |
| ---------------------------------------------------------- | ----- | -------------------------------------- |
| Nitro v3, Nuxt 5, Nuxt 4.7+ with `nitro` in `package.json` | v3    | `nitro-openapi-schemas@nitro-v3` (3.x) |
| Nuxt 4 (default), Nuxt 5 with `nitropack`, Nitro v2        | v2    | `nitro-openapi-schemas@nitro-v2` (2.x) |

In Nuxt, register the module under `nitro`:

```ts
// nuxt.config.ts
import openAPISchemas from "nitro-openapi-schemas";

export default defineNuxtConfig({
  nitro: {
    modules: [openAPISchemas],
    openAPISchemas: { info: { title: "My API", version: "1.0.0" } },
  },
});
```

Routes in `server/api/` are written as above, with `defineValidatedHandler`
from `nitro/h3` on Nitro v3, or from `nitro-openapi-schemas/h3` on the 2.x
line.

The 2.x line targets `nitropack` 2.x and h3 1.x. h3 1.x has no
`defineValidatedHandler`, so that line provides one at
`nitro-openapi-schemas/h3`. See the
[`nitro-v2` branch](https://github.com/oumarbarry/nitro-openapi-schemas/tree/nitro-v2) README.

## How it works

h3's `defineValidatedHandler` and `defineHandler` assign the definition,
`validate` schemas and `meta` included, onto the handler function. The module
emits a virtual module that imports every scanned route handler directly,
bypassing Nitro's lazy wrappers, and a spec route reads those live objects. It
converts each schema through `~standard.jsonSchema` (or wraps it with
`@valibot/to-json-schema` when the library does not expose that yet) and
hoists named schemas and Zod's nested `$defs` into `components/schemas`.

In build mode, only Nitro's prerenderer, a separate build that runs once during
`nitro build`, contains that spec route. It writes the spec to the public
output, so the production server keeps lazy-loaded routes and ships no
generator. In runtime mode and in dev, the server itself contains the spec
route, imports every route up front, and caches the spec after the first
request.

## Limitations

- Only routes written with h3 are documented: files in `routes/` (or
  `server/api/` in Nuxt) and `handlers` entries. A Hono, Elysia or Express app
  mounted as Nitro's server entry keeps working but is left out of the spec;
  use that framework's own OpenAPI tooling for it.
- JSON request bodies only. Cookie parameters and other content types are not
  described.
- One HTTP method per route file, as in Nitro's file routing.
- Header parameter names are emitted as written in the schema, without case
  normalization.
- In dev, the spec is cached after the first request: restart the server
  after changing a schema in a route that was already loaded.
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
bun run dev       # example app at http://localhost:3000/_scalar
bun run check     # oxlint + oxfmt
bun run build     # obuild, writes dist/
bun run openapi   # end-to-end: build the example and write its openapi.json
```

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
