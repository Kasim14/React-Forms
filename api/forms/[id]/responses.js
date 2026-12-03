import { createHandler, getRouteParam, sendJson } from "../../_lib/http.js";
import { getForm } from "../../_lib/formsRepo.js";
import { listResponsesForForm } from "../../_lib/responsesRepo.js";
import { FORM_ID_PATTERN } from "./index.js";

/** GET /api/forms/:id/responses → newest first */
export default createHandler({
  GET: async ({ req, res }) => {
    const id = getRouteParam(req, "id", (value) => FORM_ID_PATTERN.test(value));
    await getForm(id); // 404 if the form doesn't exist or was deleted
    sendJson(res, 200, { responses: await listResponsesForForm(id) });
  },
});