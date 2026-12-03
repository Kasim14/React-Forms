import { createHmac, timingSafeEqual } from "node:crypto";
import { HttpError } from "./errors.js";

/**
 * Session token = base64url(JSON payload) + "." + HMAC signature.
 * Anyone can READ the payload (it holds no secrets), but nobody can CHANGE it
 * without SESSION_SECRET: any edit breaks the signature.
 */

export const SESSION_COOKIE = "rf_session";
export const SESSION_MAX_AGE_SEC = 12 * 60 * 60; // 12 hours

function getSecret() {
  const secret = process.env.SESSION_SECRET ?? "";
  if (secret.length < 32) {
    console.error("[auth] SESSION_SECRET is missing or shorter than 32 characters.");
    throw new HttpError(500, "SERVER_MISCONFIGURED", "Sign-in isn't set up yet. Please contact the admin.");
  }
  return secret;
}

const sign = (data) => createHmac("sha256", getSecret()).update(data).digest("base64url");
const nowSec = () => Math.floor(Date.now() / 1000);

export function createSessionToken(user, passwordVersion) {
  const issuedAt = nowSec();
  const payload = Buffer.from(
    JSON.stringify({ sub: user.email, pv: passwordVersion, iat: issuedAt, exp: issuedAt + SESSION_MAX_AGE_SEC })
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** The payload if the token is genuine and not expired, otherwise null. */
export function readSessionToken(token) {
  if (typeof token !== "string" || token.length > 2000) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;

  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return typeof data.exp === "number" && data.exp > nowSec() ? data : null;
  } catch {
    return null;
  }
}

export function getCookie(req, name) {
  for (const part of String(req.headers?.cookie ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index !== -1 && part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

// "Secure" (HTTPS-only) on Vercel; left off for http://localhost so local login works.
const isHttps = (req) => String(req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim() === "https";

function writeCookie(req, res, value, maxAge) {
  const parts = [`${SESSION_COOKIE}=${value}`, "HttpOnly", "SameSite=Strict", "Path=/", `Max-Age=${maxAge}`];
  if (isHttps(req)) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

export const setSessionCookie = (req, res, token) => writeCookie(req, res, token, SESSION_MAX_AGE_SEC);
export const clearSessionCookie = (req, res) => writeCookie(req, res, "", 0);