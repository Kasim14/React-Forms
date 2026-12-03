import { createHandler } from "../_lib/http.js";
import { clearSessionCookie } from "../_lib/session.js";

/** POST /api/auth/logout → removes the session cookie */
export default createHandler(
  {
    POST: async ({ req, res }) => {
      clearSessionCookie(req, res);
      res.status(204).end();
    },
  },
  { access: "public" }
);