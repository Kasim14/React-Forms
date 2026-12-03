import { createHandler, getRouteParam, sendJson } from "../../../_lib/http.js";
import { getPublishedForm, toPublicForm } from "../../../_lib/formsRepo.js";
import { isValidSlug } from "../../../../shared/slug.js";

/** GET /api/public/forms/:slug → a PUBLISHED form, for respondents. No login. */
export default createHandler(
  {
    GET: async ({ req, res }) => {
      const slug = getRouteParam(req, "slug", isValidSlug);
      const form = await getPublishedForm(slug);

      // Vercel's CDN may serve this for 15s (then refresh in the background) → fewer Sheets reads.
      // After unpublishing, the form can stay visible for a few seconds, but submit always re-checks.
      res.setHeader("Cache-Control", "public, s-maxage=15, stale-while-revalidate=30");
      sendJson(res, 200, { form: toPublicForm(form) });
    },
  },
  { access: "public" }
);