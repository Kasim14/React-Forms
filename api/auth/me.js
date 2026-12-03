import { createHandler, sendJson } from "../_lib/http.js";
import { getSessionUser } from "../_lib/auth.js";

/** GET /api/auth/me → { user } when signed in, { user: null } when not (no 401 noise in the console) */
export default createHandler(
  {
    GET: async ({ req, res }) => {
      sendJson(res, 200, { user: getSessionUser(req) });
    },
  },
  { access: "public" }
);