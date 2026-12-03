import { createHandler, readJsonBody, sendJson } from "../_lib/http.js";
import { HttpError } from "../_lib/errors.js";
import { findAdmin, passwordVersion } from "../_lib/adminUsers.js";
import { hashPassword, verifyPassword } from "../_lib/passwords.js";
import { createSessionToken, setSessionCookie } from "../_lib/session.js";
import { getClientIp, isRateLimited, resetRateLimit } from "../_lib/rateLimit.js";

const ATTEMPT_LIMIT = 10;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

// A real hash to check against when the email is unknown, so the response takes the
// same time either way and can't reveal which emails are admins.
let dummyHash = null;
const getDummyHash = async () => (dummyHash ??= await hashPassword("not-a-real-password"));

/** POST /api/auth/login   Body: { email, password } */
export default createHandler(
  {
    POST: async ({ req, res }) => {
      const { email, password } = readJsonBody(req);
      if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
        throw new HttpError(400, "MISSING_CREDENTIALS", "Enter your email and password.");
      }
      if (email.length > 254 || password.length > 200) {
        throw new HttpError(400, "INVALID_CREDENTIALS", "Incorrect email or password.");
      }

      const attemptKey = `login:${getClientIp(req)}:${email.trim().toLowerCase()}`;
      if (isRateLimited(attemptKey, { limit: ATTEMPT_LIMIT, windowMs: ATTEMPT_WINDOW_MS })) {
        throw new HttpError(429, "TOO_MANY_ATTEMPTS", "Too many sign-in attempts. Please wait 15 minutes and try again.");
      }

      const user = findAdmin(email);
      const passwordOk = await verifyPassword(password, user?.passwordHash ?? (await getDummyHash()));
      if (!user || !passwordOk) {
        throw new HttpError(401, "INVALID_CREDENTIALS", "Incorrect email or password.");
      }

      resetRateLimit(attemptKey);
      setSessionCookie(req, res, createSessionToken(user, passwordVersion(user)));
      sendJson(res, 200, { user: { email: user.email, name: user.name, role: user.role } });
    },
  },
  { access: "public" }
);