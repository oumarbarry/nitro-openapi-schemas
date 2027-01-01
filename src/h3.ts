/**
 * h3 v1 compat shim: h3 v1 has no `defineValidatedHandler` and no Standard
 * Schema support, so this package ships its own: it validates query/headers/
 * body with the schemas' own `~standard.validate` (400 on failure) and
 * attaches `validate` + `meta` onto the handler function, where the spec
 * route reads them at runtime (same contract as h3 v2 / the main branch).
 *
 * App routes import it from `nitro-openapi-schemas/h3`, the v2 counterpart
 * of `nitro/h3` on the v3 line.
 */
import {
  createError,
  defineEventHandler,
  getQuery,
  getRequestHeader,
  getRequestHeaders,
  readBody,
} from "h3";
import type {
  H3Event,
  EventHandler,
  EventHandlerObject,
  EventHandlerRequest,
  EventHandlerResponse,
} from "h3";

interface StandardSchema {
  "~standard": {
    vendor: string;
    version: number;
    validate: (
      value: unknown,
    ) =>
      | { value: unknown; issues?: undefined }
      | { issues: readonly unknown[] }
      | Promise<{ value: unknown; issues?: undefined } | { issues: readonly unknown[] }>;
  };
}

export interface ValidateSchemas {
  body?: StandardSchema;
  query?: StandardSchema;
  headers?: StandardSchema;
}

export interface HandlerMeta {
  openAPI?: Record<string, any>;
  [key: string]: unknown;
}

export type ValidatedHandler<
  Request extends EventHandlerRequest = EventHandlerRequest,
  Response = EventHandlerResponse,
> = EventHandler<Request, Response> & { validate?: ValidateSchemas; meta?: HandlerMeta };

export function defineValidatedHandler<
  Request extends EventHandlerRequest = EventHandlerRequest,
  Response = EventHandlerResponse,
>(
  def: EventHandlerObject<Request, Response> & {
    validate?: ValidateSchemas;
    meta?: HandlerMeta;
  },
): ValidatedHandler<Request, Response> {
  const { validate, meta } = def;
  const handler = defineEventHandler<Request, any>({
    ...def,
    handler: async (event) => {
      // Each validated part is written back where h3 reads it, so handlers
      // get the schema's output (defaults, coercions, unknown keys stripped),
      // as h3 v2 does natively.
      if (validate?.query) {
        const query = await validatePart(validate.query, getQuery(event), "query");
        setQuery(event, query);
      }
      if (validate?.headers) {
        const headers = await validatePart(validate.headers, getRequestHeaders(event), "headers");
        for (const [name, value] of Object.entries((headers as object) ?? {})) {
          if (value !== undefined) event.node.req.headers[name.toLowerCase()] = String(value);
        }
      }
      if (validate?.body && PAYLOAD_METHODS.has(event.method)) {
        // JSON only, like the spec: a plain HTML form (urlencoded, multipart,
        // text/plain) needs no CORS preflight and would allow CSRF.
        if (!JSON_TYPE.test(getRequestHeader(event, "content-type") || "")) {
          throw createError({ status: 415, statusMessage: "Unsupported Media Type" });
        }
        const body = await validatePart(validate.body, await readBody(event), "body");
        const req = event.node.req as any;
        req[Symbol.for("h3ParsedBody")] = body;
        req[Symbol.for("h3RawBody")] = Promise.resolve(Buffer.from(JSON.stringify(body ?? null)));
      }
      return def.handler(event);
    },
  });
  return Object.assign(handler, { validate, meta });
}

const PAYLOAD_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const JSON_TYPE = /^application\/([\w.+-]+\+)?json\s*(;|$)/i;

function setQuery(event: H3Event, query: unknown): void {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries((query as object) ?? {})) {
    for (const item of [value].flat()) {
      if (item !== undefined) params.append(key, String(item));
    }
  }
  const search = params.toString() ? `?${params}` : "";
  const withSearch = (url: string) => url.split("?")[0] + search;
  event._path = withSearch(event.path);
  event.node.req.url = withSearch(event.node.req.url || "/");
}

async function validatePart(
  schema: StandardSchema,
  value: unknown,
  part: string,
): Promise<unknown> {
  const result = await schema["~standard"].validate(value);
  if (result.issues) {
    throw createError({
      status: 400,
      statusMessage: "Validation Error",
      message: `Invalid ${part}`,
      // Only message and path keys: some libraries (Valibot) put the whole
      // parent input in each issue, which for headers means cookies and
      // authorization would be echoed back to the client.
      data: result.issues.map((issue: any) => ({
        message: issue.message,
        path: issue.path?.map((p: any) => (typeof p === "object" && p ? p.key : p)),
      })),
    });
  }
  return result.value;
}
