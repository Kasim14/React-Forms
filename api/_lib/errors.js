/**
 * Throw this anywhere in the backend; createHandler() turns it into a JSON response:
 *   { error: { code, message, fields? } } with the given HTTP status.
 * Any OTHER kind of error becomes a generic 500, so internal details never leak.
 */
export class HttpError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.name = "HttpError";
    this.status = status; // HTTP status, e.g. 400, 404, 409
    this.code = code; // machine-readable, e.g. "FORM_NOT_FOUND"
    this.fields = fields; // optional per-field messages, e.g. { slug: "Already taken" }
  }
}