import { defineEventHandler } from "h3";
// @ts-expect-error virtual module provided by ../index.ts
import { routes, config } from "#nitro-openapi-schemas";
import { toOpenAPIDocument, type RouteEntry } from "./generator.ts";

let cached: Promise<Record<string, any>> | undefined;

// No servers entry: a request-derived origin (Host header) would be cached for
// every client. OpenAPI then resolves paths against the URL the spec was
// loaded from.
export default defineEventHandler(
  () => (cached ??= toOpenAPIDocument(routes as RouteEntry[], { info: config.info })),
);
