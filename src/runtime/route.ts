import { defineEventHandler } from "h3";
// @ts-expect-error virtual module provided by ../index.ts
import { routes, config, loadValibot } from "#nitro-openapi-schemas";
import { toOpenAPIDocument, type RouteEntry } from "./generator.ts";

let cached: Promise<Record<string, any>> | undefined;

// servers comes from config only. A request-derived origin (Host header) would
// be cached for every client. Without servers, OpenAPI resolves paths against
// the URL the spec was loaded from.
export default defineEventHandler(
  () => (cached ??= toOpenAPIDocument(routes as RouteEntry[], { ...config, loadValibot })),
);
