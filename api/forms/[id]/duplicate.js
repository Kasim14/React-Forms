import { createHandler, getRouteParam, sendJson } from "../../_lib/http.js";
import { duplicateForm } from "../../_lib/formsRepo.js";
import { FORM_ID_PATTERN } from "./index.js";

/** POST /api/forms/:id/duplicate → a new draft copy */
export default createHandler({
  POST: async ({ req, res, admin }) => {
    const id = getRouteParam(req, "id", (value) => FORM_ID_PATTERN.test(value));
    sendJson(res, 201, { form: await duplicateForm(id, admin.email) });
  },
});