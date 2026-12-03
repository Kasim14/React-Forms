import { ApiError } from "./apiError.js";

const DEFAULT_TIMEOUT_MS = 20000;

/** Called when an admin request comes back 401 (session expired). Set by AuthProvider. */
let onUnauthorized = null;
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

/**
 * The ONE place the frontend talks to the backend.
 * - sends and receives JSON
 * - turns every failure into an ApiError
 * - gives up after 20s instead of spinning forever
 */
export async function apiRequest(path, { method = "GET", body, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetch(path, {
      method,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: "same-origin", // sends the session cookie
      signal: controller.signal,
    });
  } catch (err) {
    const timedOut = err.name === "AbortError";
    throw new ApiError(
      timedOut
        ? "The server took too long to respond. Please try again."
        : "Can't reach the server. Check your internet connection and try again.",
      { status: 0, code: timedOut ? "TIMEOUT" : "NETWORK_ERROR" }
    );
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 204) return null; // e.g. DELETE: success, no body

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    // Session expired/revoked on an admin request → let the app redirect to login.
    // (Not for /api/auth/*: a wrong password is a normal 401 handled by the login form.)
    if (response.status === 401 && !path.startsWith("/api/auth/")) onUnauthorized?.();

    const error = data?.error;
    throw new ApiError(error?.message || `Request failed (${response.status}).`, {
      status: response.status,
      code: error?.code ?? "HTTP_ERROR",
      fields: error?.fields,
    });
  }

  // A 200 that isn't JSON usually means the request hit the frontend instead of the API
  // (e.g. the app was started with `npm run dev` instead of `npx vercel dev`).
  if (data === null) {
    console.warn(`[api] ${method} ${path} did not return JSON. Is the app running with "npx vercel dev"?`);
    throw new ApiError("Unexpected response from the server. Please try again.", { status: response.status, code: "BAD_RESPONSE" });
  }

  return data;
}