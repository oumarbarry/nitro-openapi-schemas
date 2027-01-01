import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { runtimeDir } from "nitro/meta";
import type { Nitro, NitroModule } from "nitro/types";

export interface NitroOpenAPISchemasOptions {
  /** Route serving the generated spec. Default: `/_openapi.json` */
  route?: string;
  /**
   * Mount Nitro's Scalar UI at `/_scalar` on top of the spec. Default: dev
   * only, like Nitro's own OpenAPI UI. `true` also serves it in production.
   */
  scalar?: boolean;
  /** OpenAPI info object (title, version, description). */
  info?: { title?: string; version?: string; description?: string };
  /** OpenAPI servers list, e.g. `[{ url: "https://api.example.com" }]`. */
  servers?: { url: string; description?: string }[];
  /**
   * When the spec is generated. `build` (default): `nitro build` prerenders it
   * to `.output/public/_openapi.json`, and the server bundle keeps neither the
   * generator nor eager route imports. `runtime`: the server generates it on
   * the first request. `nitro dev` always generates it at runtime.
   */
  mode?: "build" | "runtime";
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

    const virtualModule = () => {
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
        `export const config = ${JSON.stringify({ info: options.info, servers: options.servers })};`,
        `export const loadValibot = ${hasPackage("@valibot/to-json-schema") ? '() => import("@valibot/to-json-schema")' : "undefined"};`,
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
    nitro.options.virtual["#nitro-openapi-schemas"] = virtualModule;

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

    // Build mode: the prerenderer, a separate Nitro instance built from the
    // same config, serves the spec once and writes it as a static file. This
    // instance's bundle then has no spec handler at all.
    const prerenderer = nitro.options.preset === "nitro-prerender";
    if (options.mode !== "runtime" && !nitro.options.dev && !prerenderer) {
      (nitro.options.prerender.routes ||= []).push(specRoute);
      // Same route list as this app, whatever the prerenderer scanned.
      nitro.hooks.hook("prerender:init", (p) => {
        p.options.virtual["#nitro-openapi-schemas"] = virtualModule;
      });
      nitro.hooks.hook("prerender:done", ({ failedRoutes }) => {
        const failed = failedRoutes.find((r) => r.route === specRoute);
        if (failed) {
          throw new Error(
            `[nitro-openapi-schemas] prerendering ${specRoute} failed: ${failed.error?.message}`,
          );
        }
      });
      addScalar(nitro, options);
      return;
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

    addScalar(nitro, options);
  },
};

// Resolved from this package, where the app's optional peers are reachable.
function hasPackage(name: string): boolean {
  try {
    import.meta.resolve(name);
    return true;
  } catch {
    return false;
  }
}

function addScalar(nitro: Nitro, options: NitroOpenAPISchemasOptions): void {
  if (!(options.scalar ?? nitro.options.dev)) return;
  // Reuse Nitro's own Scalar UI, it defaults to ./_openapi.json when
  // runtimeConfig has no openAPI override.
  nitro.options.handlers.push({
    route: "/_scalar",
    handler: join(runtimeDir, "internal/routes/scalar"),
  });
}

export default nitroOpenAPISchemas;
