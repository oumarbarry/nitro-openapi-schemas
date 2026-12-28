import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { runtimeDir } from "nitro/meta";
import type { NitroModule } from "nitro/types";

export interface NitroOpenAPISchemasOptions {
  /** Route serving the generated spec. Default: `/_openapi.json` */
  route?: string;
  /** Mount Nitro's Scalar UI at `/_scalar` on top of the spec. Default: true */
  scalar?: boolean;
  /** OpenAPI info object (title, version, description). */
  info?: { title?: string; version?: string; description?: string };
}

declare module "nitro/types" {
  interface NitroConfig {
    openAPISchemas?: NitroOpenAPISchemasOptions;
  }
  interface NitroOptions {
    openAPISchemas?: NitroOpenAPISchemasOptions;
  }
}

/**
 * Emits a virtual module that imports every scanned route handler *directly*
 * (bypassing lazy wrappers), so the spec route can read the live `validate`
 * schemas and `meta` that h3's defineValidatedHandler/defineHandler attach to
 * the handler function at runtime.
 */
// Explicit annotation (not `satisfies`) so obuild's isolatedDeclarations emits
// the nominal NitroModule type for the default export instead of warning (TS9037).
const nitroOpenAPISchemas: NitroModule = {
  name: "nitro-openapi-schemas",
  setup(nitro) {
    const options = nitro.options.openAPISchemas || {};
    const specRoute = options.route || "/_openapi.json";

    nitro.options.virtual["#nitro-openapi-schemas"] = () => {
      // Catch-all handlers that are not API routes: the SSR renderer (Nuxt's
      // page handler) and the server entry (a Hono, Elysia or Express app,
      // documented by that framework's own OpenAPI tooling, not by h3 schemas).
      const entry = nitro.options.serverEntry;
      const skip = new Set([
        nitro.options.renderer?.handler,
        typeof entry === "object" ? entry?.handler : entry,
      ]);
      const entries = Object.values(nitro.routing.routes.routes)
        .flatMap((r) => r.data)
        .filter(
          (h) =>
            h.route &&
            h.route !== specRoute &&
            !h.route.startsWith("/_") &&
            typeof h.handler === "string" &&
            !skip.has(h.handler),
        );
      const files = [...new Set(entries.map((h) => h.handler as string))];
      return [
        ...files.map((file, i) => `import h${i} from ${JSON.stringify(file)};`),
        `export const config = ${JSON.stringify({ info: options.info })};`,
        "export const routes = [",
        ...entries.map(
          (h) =>
            `  { route: ${JSON.stringify(h.route)}, method: ${JSON.stringify(
              (h.method || "get").toLowerCase(),
            )}, handler: h${files.indexOf(h.handler as string)} },`,
        ),
        "];",
      ].join("\n");
    };

    // Bundle runtime/ instead of leaving it external: in dev, an external
    // route.mjs cannot resolve the #nitro-openapi-schemas virtual module and
    // the dev worker fails to start. Same for the Scalar route when this
    // package resolves another nitro copy than the app (pnpm, bun isolated installs).
    if (nitro.options.noExternals !== true) {
      nitro.options.noExternals = [
        ...(nitro.options.noExternals || []),
        fileURLToPath(new URL("runtime", import.meta.url)),
        runtimeDir,
      ];
    }

    // The static imports above make rolldown warn once per route that its lazy
    // import is ineffective (INEFFECTIVE_DYNAMIC_IMPORT). That is the documented
    // trade-off, so drop those warnings instead of flooding the build output.
    nitro.options.rolldownConfig ||= {};
    nitro.options.rolldownConfig.plugins = [
      ...[nitro.options.rolldownConfig.plugins || []].flat(),
      {
        name: "nitro-openapi-schemas:quiet",
        onLog: (_level, log) =>
          !(
            log.code === "INEFFECTIVE_DYNAMIC_IMPORT" &&
            log.message.includes("#nitro-openapi-schemas")
          ),
      },
    ];

    nitro.options.handlers.push({
      route: specRoute,
      // extensionless: resolves to runtime/route.ts in dev, runtime/route.mjs when built
      handler: fileURLToPath(new URL("runtime/route", import.meta.url)),
    });

    if (options.scalar !== false) {
      // Reuse Nitro's own Scalar UI, it defaults to ./_openapi.json when
      // runtimeConfig has no openAPI override.
      nitro.options.handlers.push({
        route: "/_scalar",
        handler: join(runtimeDir, "internal/routes/scalar"),
      });
    }
  },
};

export default nitroOpenAPISchemas;
