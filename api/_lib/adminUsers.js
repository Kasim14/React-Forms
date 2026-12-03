import { createHash } from "node:crypto";
import { HttpError } from "./errors.js";

/**
 * Admins live in the ADMIN_USERS environment variable: a base64-encoded JSON list of
 * { name, email, role, passwordHash }. Base64 avoids problems with "$" and quotes in env files.
 * Manage it with: node --env-file=.env.local scripts/admin-users.js
 */

let cachedRaw = null;
let cachedUsers = null;

export function getAdminUsers() {
  const raw = process.env.ADMIN_USERS ?? "";
  if (cachedUsers && cachedRaw === raw) return cachedUsers;

 let users;
    try {
    users = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
    } catch {
    // Invalid ADMIN_USERS value; validation below will handle it.
    }

  if (!Array.isArray(users) || users.length === 0) {
    console.error("[auth] ADMIN_USERS is missing or invalid. Create it with scripts/admin-users.js.");
    throw new HttpError(500, "SERVER_MISCONFIGURED", "Sign-in isn't set up yet. Please contact the admin.");
  }

  cachedRaw = raw;
  cachedUsers = users
    .filter((u) => u && typeof u.email === "string" && typeof u.passwordHash === "string")
    .map((u) => ({
      email: u.email.trim().toLowerCase(),
      name: String(u.name ?? "").trim() || u.email,
      role: u.role || "admin", // only "admin" for now; the field is ready for roles later
      passwordHash: u.passwordHash,
    }));
  return cachedUsers;
}

export function findAdmin(email) {
  const normalized = String(email ?? "").trim().toLowerCase();
  return getAdminUsers().find((user) => user.email === normalized) ?? null;
}

/** A short fingerprint of the password hash. It changes when the password is reset, ending old sessions. */
export const passwordVersion = (user) => createHash("sha256").update(user.passwordHash).digest("base64url").slice(0, 12);