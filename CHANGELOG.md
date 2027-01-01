# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/). The package major follows the Nitro
major: 3.x targets Nitro v3 (`nitro-v3` and `latest` dist-tags), 2.x targets Nitro v2 and
Nuxt 4 (`nitro-v2` dist-tag).

## [Unreleased]

## [2.2.0] - 2027-01-01

### Security

- `defineValidatedHandler` (`nitro-openapi-schemas/h3`): handlers now read the
  validated values, as with h3 v2. `readBody`, `readRawBody`, `getQuery` and
  `getHeader` return the schema's output, with defaults applied and unknown
  keys stripped. Before, the raw request went through, so a key the schema
  should strip (such as `admin`) reached the handler.
- Validated bodies must be JSON, other content types get 415: a plain HTML
  form needs no CORS preflight and could post to the route from another site.
- Validation errors only return each issue's `message` and `path`. Valibot
  puts the whole parent input in its issues, which for a headers schema sent
  the request's cookies and authorization header back to the client.
- Handlers scoped to another environment (`x.get.dev.ts`) stay out of the
  spec and of the production bundle.

### Changed

- The Scalar UI is served in dev only by default, like Nitro's own OpenAPI
  UI. Set `scalar: true` to keep it in production. The prerendered spec file
  is still served.
- Bodies are validated on POST, PUT, PATCH and DELETE only, so CORS preflight
  requests on a validated route work.

### Fixed

- `@valibot/to-json-schema` is only referenced when it is installed: apps
  without it no longer get an unresolved import, and a Valibot schema without
  it fails with an install hint. Named Valibot schemas no longer carry a
  stray `id` key.
- README: the spec follows schema edits in dev, no restart needed.

## [2.1.1] - 2026-12-31

### Changed

- Published from GitHub Actions through npm trusted publishing, with a
  provenance statement linking the package to its source commit and build.

## [2.1.0] - 2026-12-31

### Added

- `mode` option. `build` (the new default) prerenders the spec during the build
  to `.output/public/_openapi.json`, in Nitro and in Nuxt. The production
  server then serves it as a static file: routes stay lazy-loaded and the
  generator is not bundled. `runtime` keeps the previous behavior. Dev always
  generates the spec at runtime.
- `servers` option, written to the spec's `servers` list.
- README: how to adjust a field's JSON Schema with each library's own metadata.

### Changed

- ArkType `Date` fields are documented as `date-time` strings, like Zod's.
- The examples' `openapi` scripts copy the prerendered spec instead of booting
  the built server.

## [2.0.3] - 2026-12-30

### Fixed

- A single field JSON Schema cannot express (`z.date()`, `z.bigint()`, Zod
  transforms, Valibot actions such as `creditCard()`) made `/_openapi.json`
  answer 500. Dates are now documented as `date-time` strings, bigints as
  `int64` integers, the rest without constraints.
- The spec no longer has a `servers` entry. It used to take the origin of the
  first request, read from its `Host` header, and cache it for every client.

## [2.0.2] - 2026-12-28

### Fixed

- In a Nuxt 4.7+ app with `nitro` installed (Nitro v3), the build broke with
  an unrelated `#nitro-internal-virtual` error. The module now stops with a
  message pointing to the 3.x line (`nitro-v3` dist-tag).

### Changed

- Tested against Nuxt 4.7.1, nitropack 2.14.0 and Nuxt `5.0.0-alpha.1` with
  `nitropack`.

## [2.0.1] - 2026-11-15

### Fixed

- With Zod 4.6+, every named schema (`.meta({ id })`) ended up in
  `components/schemas` as a `$ref` to itself, so its fields were lost, and
  request bodies got an extra `<Name>Input` alias. Zod 4.6 now emits a named
  schema as a `$ref` into its own `$defs`, the generator unwraps it.
- `nitro dev` and `nuxt dev` answered 500 on every route: Nitro's dev bundle
  rewrote the import of `runtime/generator.mjs` to a path that does not exist.
  The module now asks Nitro to bundle its runtime files and the Scalar route.
  Production builds were not affected.

### Changed

- Tested against Nuxt 4.6.4 (`nitropack` 2.13.6, h3 1.15.11), including the
  `future.compatibilityVersion: 5` flags. Routes written with the new
  `nuxt/server` helpers are listed in the document without schemas, use
  `defineValidatedHandler` for the routes you want documented.

## [2.0.0] - 2026-09-04

First release of the Nitro v2 and Nuxt 4 line (`nitropack` 2.x, h3 1.x).

### Added

- Nitro module serving an OpenAPI 3.1 document at `/_openapi.json`, generated
  at runtime from the `validate` schemas and `meta.openAPI` of h3 handlers,
  plus Nitro's Scalar UI at `/_scalar`. Options: `route`, `scalar`, `info`.
- `defineValidatedHandler` at `nitro-openapi-schemas/h3`, since h3 1.x has
  none: validates `query`, `headers` and `body` through each schema's
  `~standard.validate`, answers 400 with the issues on failure, and attaches
  `validate` and `meta` to the handler for the generator.
- Schema conversion through Standard JSON Schema (`~standard.jsonSchema`) for
  Zod 4.2+ and ArkType 2.1.28+, and through `@valibot/to-json-schema` 1.5+ for
  Valibot.
- Named schemas hoisted into `components/schemas` and referenced by `$ref`,
  including Zod's nested `$defs`. Query and header schemas are flattened into
  parameters, path parameters come from the route pattern, response schemas
  from `meta.openAPI.responses[status].schema`.
- Example Nitro app and example Nuxt 4 app, each with a script that boots the
  built server and writes `openapi.json` for SDK generation.

[Unreleased]: https://github.com/oumarbarry/nitro-openapi-schemas/compare/v2.2.0...nitro-v2
[2.2.0]: https://github.com/oumarbarry/nitro-openapi-schemas/compare/v2.1.1...v2.2.0
[2.1.1]: https://github.com/oumarbarry/nitro-openapi-schemas/compare/v2.1.0...v2.1.1
[2.1.0]: https://github.com/oumarbarry/nitro-openapi-schemas/compare/v2.0.3...v2.1.0
[2.0.3]: https://github.com/oumarbarry/nitro-openapi-schemas/compare/v2.0.2...v2.0.3
[2.0.2]: https://github.com/oumarbarry/nitro-openapi-schemas/compare/v2.0.1...v2.0.2
[2.0.1]: https://github.com/oumarbarry/nitro-openapi-schemas/compare/v2.0.0...v2.0.1
[2.0.0]: https://github.com/oumarbarry/nitro-openapi-schemas/releases/tag/v2.0.0
