import { createHandler, getRouteParam, readJsonBody, sendJson } from "../../_lib/http.js";
import { setFormStatus } from "../../_lib/formsRepo.js";
import { FORM_ID_PATTERN } from "./index.js";

/** POST /api/forms/:id/status   Body: { "status": "published" | "draft" } */
export default createHandler({
  POST: async ({ req, res }) => {
    const id = getRouteParam(req, "id", (value) => FORM_ID_PATTERN.test(value));
    const { status } = readJsonBody(req);
    sendJson(res, 200, { form: await setFormStatus(id, status) });
  },
});