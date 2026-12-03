import { createHandler, getRouteParam, readJsonBody, sendJson } from "../../_lib/http.js";
import { deleteForm, getForm, updateForm } from "../../_lib/formsRepo.js";
import { sanitizeFormChanges } from "../../_lib/formValidation.js";

export const FORM_ID_PATTERN = /^frm_[A-Za-z0-9_]{1,40}$/;
const isFormId = (value) => FORM_ID_PATTERN.test(value);

/** GET / PUT / DELETE  /api/forms/:id */
export default createHandler({
  GET: async ({ req, res }) => {
    const id = getRouteParam(req, "id", isFormId);
    sendJson(res, 200, { form: await getForm(id) });
  },

  PUT: async ({ req, res }) => {
    const id = getRouteParam(req, "id", isFormId);
    const changes = sanitizeFormChanges(readJsonBody(req));
    sendJson(res, 200, { form: await updateForm(id, changes) });
  },

  DELETE: async ({ req, res }) => {
    const id = getRouteParam(req, "id", isFormId);
    await deleteForm(id);
    res.status(204).end();
  },
});