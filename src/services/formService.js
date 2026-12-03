
import { apiRequest } from "./api.js";

const enc = encodeURIComponent;

/* ------------------------------------------------------------------ */
/* Admin                                                               */
/* ------------------------------------------------------------------ */

export async function listForms() {
  const { forms } = await apiRequest("/api/forms");
  return forms;
}

export async function getForm(id) {
  const { form } = await apiRequest(`/api/forms/${enc(id)}`);
  return form;
}

export async function createForm(input = {}) {
  const { form } = await apiRequest("/api/forms", {
    method: "POST",
    body: input,
  });
  return form;
}

export async function updateForm(id, changes) {
  const { form } = await apiRequest(`/api/forms/${enc(id)}`, {
    method: "PUT",
    body: changes,
  });
  return form;
}

export async function setFormStatus(id, status) {
  const { form } = await apiRequest(`/api/forms/${enc(id)}/status`, {
    method: "POST",
    body: { status },
  });
  return form;
}

export async function duplicateForm(id) {
  const { form } = await apiRequest(`/api/forms/${enc(id)}/duplicate`, {
    method: "POST",
  });
  return form;
}

export async function deleteForm(id) {
  await apiRequest(`/api/forms/${enc(id)}`, {
    method: "DELETE",
  });
}

export async function listResponses(formId) {
  const { responses } = await apiRequest(
    `/api/forms/${enc(formId)}/responses`
  );
  return responses;
}

/* ------------------------------------------------------------------ */
/* Public                                                              */
/* ------------------------------------------------------------------ */

export async function getPublicForm(slug) {
  const { form } = await apiRequest(`/api/public/forms/${enc(slug)}`);
  return form;
}

export async function submitResponse(
  slug,
  { submissionId, answers, durationSec }
) {
  return apiRequest(`/api/public/forms/${enc(slug)}/submit`, {
    method: "POST",
    body: { submissionId, answers, durationSec },
  });
}
