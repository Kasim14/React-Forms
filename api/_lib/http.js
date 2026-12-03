import { HttpError } from "./errors.js";
import { requireAdmin } from "./auth.js";

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const MAX_BODY_BYTES = 100 * 1024; // 100 KB: far more than any real form or response needs

export function sendJson(res, status, data) {
  res.status(status).json(data);
}

/** The parsed JSON body as an object; a clear 400 for anything else. */
export function readJsonBody(req) {
  let body;
  try {
    body = req.body; // Vercel parses JSON automatically; it throws if the JSON is broken
  } catch {
    throw new HttpError(400, "INVALID_JSON", "The request body isn't valid JSON.");
  }

  if (body === undefined || body === null || body === "") return {};
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      throw new HttpError(400, "INVALID_JSON", "The request body isn't valid JSON.");
    }
  }
  if (typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "INVALID_BODY", "The request body must be a JSON object.");
  }
  return body;
}

/** A URL parameter like [id] or [slug]. Anything malformed is a plain 404. */
export function getRouteParam(req, name, isValid) {
  const value = req.query?.[name];
  if (typeof value !== "string" || !isValid(value)) {
    throw new HttpError(404, "NOT_FOUND", "Not found.");
  }
  return value;
}

/**
 * Blocks requests that change data when a browser says they came from ANOTHER website.
 * (Together with the SameSite=Strict cookie, this stops "cross-site request forgery".)
 * Tools like curl send no Origin header and are allowed; they still need a valid session for admin APIs.
 */
function assertSameOrigin(req) {
  if (!UNSAFE_METHODS.has(req.method)) return;

  const forbidden = () => new HttpError(403, "CROSS_SITE_REQUEST", "This request isn't allowed.");

  if (req.headers["sec-fetch-site"] === "cross-site") throw forbidden();

  const origin = req.headers.origin;
  if (!origin) return;

  let originHost;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw forbidden();
  }
  const host = String(req.headers["x-forwarded-host"] ?? req.headers.host ?? "").split(",")[0].trim();
  if (originHost !== host) throw forbidden();
}

/** Rejects oversized requests before doing any work. */
function assertBodySize(req) {
  const length = Number(req.headers["content-length"] ?? 0);
  if (length > MAX_BODY_BYTES) {
    throw new HttpError(413, "PAYLOAD_TOO_LARGE", "This request is too large.");
  }
}

/**
 * Wraps an endpoint: picks the function for the HTTP method, runs the safety checks,
 * checks access, and turns any error into a consistent JSON response.
 *
 *   export default createHandler({ GET: async ({ req, res, admin }) => {…} }, { access: "admin" });
 *
 * access defaults to "admin", so an endpoint can't become public by accident.
 */
export function createHandler(methods, { access = "admin" } = {}) {
  const allowedMethods = Object.keys(methods).join(", ");

  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store"); // endpoints can loosen this (public form GET does)
    res.setHeader("X-Content-Type-Options", "nosniff");

    try {
      const run = methods[req.method];
      if (!run) {
        res.setHeader("Allow", allowedMethods);
        throw new HttpError(405, "METHOD_NOT_ALLOWED", "Method not allowed.");
      }

      assertSameOrigin(req);
      assertBodySize(req);

      const admin = access === "admin" ? await requireAdmin(req) : null;
      await run({ req, res, admin });
    } catch (err) {
      if (err instanceof HttpError) {
        res.setHeader("Cache-Control", "no-store");
        return sendJson(res, err.status, {
          error: { code: err.code, message: err.message, ...(err.fields ? { fields: err.fields } : {}) },
        });
      }
      console.error("[api] Unexpected error:", err);
      return sendJson(res, 500, {
        error: { code: "INTERNAL_ERROR", message: "Something went wrong on our side. Please try again." },
      });
    }
  };
}