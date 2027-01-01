// nitro/h3, not bare h3: Nuxt flags modules importing bare h3 as Nitro v2 code
import { defineHandler } from "nitro/h3";
// @ts-expect-error virtual module provided by ../index.ts
import { routes, config, loadValibot } from "#nitro-openapi-schemas";
import { toOpenAPIDocument, type RouteEntry } from "./generator.ts";

let cached: Promise<Record<string, any>> | undefined;

// servers comes from config only. A request-derived origin (Host header) would
// be cached for every client. Without servers, OpenAPI resolves paths against
// the URL the spec was loaded from.
export default defineHandler(
  () => (cached ??= toOpenAPIDocument(routes as RouteEntry[], { ...config, loadValibot })),
);
