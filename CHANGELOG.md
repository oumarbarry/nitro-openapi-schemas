# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/). The package major follows the Nitro
major: 3.x targets Nitro v3 (`nitro-v3` and `latest` dist-tags), 2.x targets Nitro v2 and
Nuxt 4 (`nitro-v2` dist-tag).

## [Unreleased]

## [3.2.0] - 2027-01-01

### Changed

- The Scalar UI is served in dev only by default, like Nitro's own OpenAPI
  UI: it loads an unpinned script from a CDN on the app's origin. Set
  `scalar: true` to keep it in production. The prerendered spec file is still
  served.

### Fixed

- `@valibot/to-json-schema` is only referenced when it is installed: apps
  without it no longer get an unresolved import warning on every build and
  dev rebuild, and a Valibot schema without it fails with an install hint.
  Named Valibot schemas no longer carry a stray `id` key.
- Examples spread the request body before server-set fields.
- README: the spec follows schema edits in dev, no restart needed.

## [3.1.2] - 2026-12-31

### Changed

- Published from GitHub Actions through npm trusted publishing, with a
  provenance statement linking the package to its source commit and build.

## [3.1.1] - 2026-12-31

### Changed

- ArkType `Date` fields are documented as `date-time` strings, like Zod's.
- README: how to adjust a field's JSON Schema with each library's own metadata.

## [3.1.0] - 2026-12-30

### Added

- `mode` option. `build` (the new default) prerenders the spec during
  `nitro build` to `.output/public/_openapi.json`. The production server then
  serves it as a static file: routes stay lazy-loaded and the generator is not
  bundled. `runtime` keeps the previous behavior. `nitro dev` always generates
  the spec at runtime. Thanks @sandros94 for pointing at the cost.
- `servers` option, written to the spec's `servers` list.

### Fixed

- A single field JSON Schema cannot express (`z.date()`, `z.bigint()`, Zod
  transforms, Valibot actions such as `creditCard()`) made `/_openapi.json`
  answer 500. Dates are now documented as `date-time` strings, bigints as
  `int64` integers, the rest without constraints.

### Changed

- The spec has no `servers` entry unless the option sets one. It used to take
  the origin of the first request, read from its `Host` header, and cache it
  for every client.
- The example's `openapi` script copies the prerendered spec instead of booting
  the built server.

## [3.0.4] - 2026-12-28

### Fixed

- With rolldown 1.6+ (the default in Nuxt 5), the build printed one
  `INEFFECTIVE_DYNAMIC_IMPORT` warning per route, because the spec imports
  route handlers directly. These warnings are now dropped; the trade-off is
  documented under How it works.

### Changed

- README: Nuxt setup snippet, and which `defineValidatedHandler` import to use
  on each line.

## [3.0.3] - 2026-12-28

### Fixed

- In Nuxt on Nitro v3 (Nuxt 5, or Nuxt 4.7 with `nitro` installed), the
  spec listed Nuxt's page renderer as a `/{*param1}` operation. The SSR
  renderer is now skipped.
- An app mounted as Nitro's server entry (Hono, Elysia, Express) showed up as
  a `/{*param1}` operation. It is now left out of the spec; its routes keep
  working.
- Nuxt flagged the module as Nitro v2 code (`NUXT_B9003`) because its spec
  route imported bare `h3`. It now imports from `nitro/h3`.

### Changed

- `h3` is no longer a peer dependency: the module only imports `nitro`.
- Tested against Nitro `3.0.26122300` (stable), Nuxt 4.7.1 with Nitro v3 and
  Nuxt `5.0.0-alpha.1`.

## [3.0.2] - 2026-11-15

### Fixed

- With Zod 4.6+, every named schema (`.meta({ id })`) ended up in
  `components/schemas` as a `$ref` to itself, so its fields were lost, and
  request bodies got an extra `<Name>Input` alias. Zod 4.6 now emits a named
  schema as a `$ref` into its own `$defs`, the generator unwraps it.
- `nitro dev` could not start its dev worker: the module's runtime route was
  left external, where the `#nitro-openapi-schemas` virtual module does not
  resolve. The module now asks Nitro to bundle its runtime files and the
  Scalar route. Production builds were not affected.
- npm refused to install the package next to any Nitro release after
  `3.0.260610-beta` (`ERESOLVE`): Nitro puts the date in the patch number, so
  `^3.0.260610-beta` matched none of the later betas and release candidates.
  The `nitro` peer dependency is now `*`, the only range npm matches against
  every Nitro v3 prerelease. Tested against `3.0.261103-rc`.

## [3.0.1] - 2026-09-04

### Fixed

- The README shipped in 3.0.0 pointed at a `v2` dist-tag that does not exist.
  The Nitro v2 and Nuxt 4 line is published under `nitro-v2`. No code changes.

## [3.0.0] - 2026-09-04

First release of the Nitro v3 line.

### Added

- Nitro module serving an OpenAPI 3.1 document at `/_openapi.json`, generated
  at runtime from the `validate` schemas and `meta.openAPI` of h3 handlers,
  plus Nitro's Scalar UI at `/_scalar`. Options: `route`, `scalar`, `info`.
- Schema conversion through Standard JSON Schema (`~standard.jsonSchema`) for
  Zod 4.2+ and ArkType 2.1.28+, and through `@valibot/to-json-schema` 1.5+ for
  Valibot.
- Named schemas hoisted into `components/schemas` and referenced by `$ref`,
  including Zod's nested `$defs`. Query and header schemas are flattened into
  parameters, path parameters come from the route pattern, response schemas
  from `meta.openAPI.responses[status].schema`.
- Example Nitro app with a script that boots the built server and writes
  `openapi.json` for SDK generation.

[Unreleased]: https://github.com/oumarbarry/nitro-openapi-schemas/compare/v3.2.0...HEAD
[3.2.0]: https://github.com/oumarbarry/nitro-openapi-schemas/compare/v3.1.2...v3.2.0
[3.1.2]: https://github.com/oumarbarry/nitro-openapi-schemas/compare/v3.1.1...v3.1.2
[3.1.1]: https://github.com/oumarbarry/nitro-openapi-schemas/compare/v3.1.0...v3.1.1
[3.1.0]: https://github.com/oumarbarry/nitro-openapi-schemas/compare/v3.0.4...v3.1.0
[3.0.4]: https://github.com/oumarbarry/nitro-openapi-schemas/compare/v3.0.3...v3.0.4
[3.0.3]: https://github.com/oumarbarry/nitro-openapi-schemas/compare/v3.0.2...v3.0.3
[3.0.2]: https://github.com/oumarbarry/nitro-openapi-schemas/compare/v3.0.1...v3.0.2
[3.0.1]: https://github.com/oumarbarry/nitro-openapi-schemas/compare/v3.0.0...v3.0.1
[3.0.0]: https://github.com/oumarbarry/nitro-openapi-schemas/releases/tag/v3.0.0
