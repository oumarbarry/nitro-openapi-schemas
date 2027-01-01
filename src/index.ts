import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { runtimeDir } from "nitropack/runtime/meta";
import type { Nitro, NitroModule } from "nitropack/types";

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
   * When the spec is generated. `build` (default): the build prerenders it to
   * `.output/public/_openapi.json`, and the server bundle keeps neither the
   * generator nor eager route imports. `runtime`: the server generates it on
   * the first request. Dev always generates it at runtime.
   */
  mode?: "build" | "runtime";
}

declare module "nitropack/types" {
  interface NitroConfig {
    openAPISchemas?: NitroOpenAPISchemasOptions;
  }
  interface NitroOptions {
    openAPISchemas?: NitroOpenAPISchemasOptions;
  }
}

/**
 * Nitro v2 / Nuxt 4 line.
 *
 * Emits a virtual module that imports every scanned route handler *directly*
 * (bypassing lazy wrappers), so the spec route can read the live `validate`
 * schemas and `meta` attached to the handler function at runtime. h3 v1 has
 * no defineValidatedHandler, so this package ships its own shim (see ./h3.ts)
 * that attaches them.
 */
// Explicit annotation (not `satisfies`) so obuild's isolatedDeclarations emits
// the nominal NitroModule type for the default export instead of warning (TS9037).
const nitroOpenAPISchemas: NitroModule = {
  name: "nitro-openapi-schemas",
  setup(nitro) {
    // Nuxt 4.7+ switches to Nitro v3 when `nitro` is installed; this line only
    // knows nitropack's internals, so fail with a fix instead of a broken build.
    if ("routing" in nitro) {
      throw new Error(
        "nitro-openapi-schemas 2.x targets Nitro v2 (nitropack), but this app runs Nitro v3. Install nitro-openapi-schemas@nitro-v3.",
      );
    }
    const options = nitro.options.openAPISchemas || {};
    const specRoute = options.route || "/_openapi.json";

    const virtualModule = () => {
      // scannedHandlers = nitro's own routes/ + api/ scan; options.handlers =
      // everything registered programmatically (this is how Nuxt injects server/)
      // nitropack drops handlers whose env (`x.dev.get.ts`, preset names)
      // does not match the build; do the same so dev-only routes stay out.
      const envs = new Set([nitro.options.dev ? "dev" : "prod", nitro.options.preset]);
      const entries = [...nitro.scannedHandlers, ...nitro.options.handlers].filter(
        (h) =>
          h.route &&
          (!h.env || [h.env].flat().some((env) => envs.has(env))) &&
          !h.middleware &&
          h.route !== specRoute &&
          !h.route.startsWith("/_") &&
          !h.route.includes("**") && // Nuxt's "/**" app renderer, importing it eagerly is not an option
          typeof h.handler === "string",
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

    // Bundle runtime/ instead of leaving it external: in dev, Nitro rewrites
    // route.mjs's relative import of generator.mjs to a broken path. Same for
    // the Scalar route when this package resolves another nitropack copy than
    // the app (pnpm, bun isolated installs).
    // externals is typed as required but is undefined in a plain Nitro build.
    ((nitro.options.externals ||= {}).inline ||= []).push(
      fileURLToPath(new URL("runtime", import.meta.url)),
      runtimeDir,
    );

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
