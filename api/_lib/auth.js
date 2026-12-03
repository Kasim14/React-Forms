import { HttpError } from "./errors.js";
import { findAdmin, passwordVersion } from "./adminUsers.js";
import { getCookie, readSessionToken, SESSION_COOKIE } from "./session.js";

/** { email, name, role } for a valid session, otherwise null. */
export function getSessionUser(req) {
  const session = readSessionToken(getCookie(req, SESSION_COOKIE));
  if (!session) return null;

  const user = findAdmin(session.sub);
  // Removed from ADMIN_USERS, or password reset since this login → the session no longer counts.
  if (!user || session.pv !== passwordVersion(user)) return null;

  return { email: user.email, name: user.name, role: user.role };
}

/** Used by createHandler() for every endpoint with access "admin" (the default). */
export async function requireAdmin(req) {
  const user = getSessionUser(req);
  if (!user) throw new HttpError(401, "UNAUTHORIZED", "Please sign in to continue.");
  return user;
}