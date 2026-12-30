// nitro/h3, not bare h3: Nuxt flags modules importing bare h3 as Nitro v2 code
import { defineHandler } from "nitro/h3";
// @ts-expect-error virtual module provided by ../index.ts
import { routes, config } from "#nitro-openapi-schemas";
import { toOpenAPIDocument, type RouteEntry } from "./generator.ts";

let cached: Promise<Record<string, any>> | undefined;

export default defineHandler((event) => {
  // Without a configured servers list, the first request's origin is used at
  // runtime. A prerendered spec leaves it out: its origin is the build's
  // throwaway server, and OpenAPI then resolves paths against the spec's URL.
  const servers =
    config.servers ??
    ((import.meta as any).prerender ? undefined : [{ url: new URL(event.req.url).origin }]);
  return (cached ??= toOpenAPIDocument(routes as RouteEntry[], { info: config.info, servers }));
});
