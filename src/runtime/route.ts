// nitro/h3, not bare h3: Nuxt flags modules importing bare h3 as Nitro v2 code
import { defineHandler } from "nitro/h3";
// @ts-expect-error virtual module provided by ../index.ts
import { routes, config } from "#nitro-openapi-schemas";
import { toOpenAPIDocument, type RouteEntry } from "./generator.ts";

let cached: Promise<Record<string, any>> | undefined;

export default defineHandler((event) => {
  // The first request's origin becomes the servers[] entry, the document is cached after that.
  const origin = new URL(event.req.url).origin;
  return (cached ??= toOpenAPIDocument(routes as RouteEntry[], {
    info: config.info,
    servers: [{ url: origin }],
  }));
});
