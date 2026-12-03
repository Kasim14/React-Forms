import { createHandler, readJsonBody, sendJson } from "../_lib/http.js";
import { createForm, listForms } from "../_lib/formsRepo.js";
import { sanitizeTitle } from "../_lib/formValidation.js";

/** GET  /api/forms  → all forms (with response counts)
 *  POST /api/forms  → create a draft. Body (optional): { "title": "…" } */
export default createHandler({
  GET: async ({ res }) => {
    sendJson(res, 200, { forms: await listForms() });
  },

  POST: async ({ req, res, admin }) => {
    const body = readJsonBody(req);
    const form = await createForm({ title: sanitizeTitle(body.title), createdBy: admin.email });
    sendJson(res, 201, { form });
  },
});