import { randomUUID } from "node:crypto";
import { FORM_COLUMNS, SHEETS } from "./sheetSchema.js";
import { appendRow, batchGet, dataRange, updateRow } from "./sheets.js";
import { HttpError } from "./errors.js";
import { createEmptyForm, FORM_STATUS } from "../../shared/formDefaults.js";
import { isValidSlug, makeUniqueSlug, slugify } from "../../shared/slug.js";
import { getPublishIssues } from "../../shared/validateForm.js";

/**
 * Forms ↔ spreadsheet rows.
 * Rows are never deleted: "deleting" sets status = "deleted", so row numbers never shift
 * and a deleted form's URL can never be reused by a new form.
 */

const DELETED = "deleted";
const MAX_CELL_CHARS = 50000; // Google Sheets' limit per cell

export const FORMS_RANGE = dataRange(SHEETS.FORMS, FORM_COLUMNS.length);
const RESPONSE_FORM_IDS_RANGE = `${SHEETS.RESPONSES}!B2:B`; // column B = form_id
const COLUMN_INDEX = Object.fromEntries(FORM_COLUMNS.map((name, index) => [name, index]));

const nowIso = () => new Date().toISOString();
const newFormId = () => `frm_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
const notFound = () => new HttpError(404, "FORM_NOT_FOUND", "This form doesn't exist or has been deleted.");

function parseJson(text, fallback, description) {
  if (!text) return fallback;
  try {
    return JSON.parse(text);
  } catch {
    console.warn(`[formsRepo] Couldn't read ${description}; it may have been edited by hand in the sheet.`);
    return fallback;
  }
}

function rowToForm(row, rowNumber) {
  const cell = (name) => String(row[COLUMN_INDEX[name]] ?? "");
  const id = cell("form_id");
  return {
    rowNumber, // internal only, never sent to the browser
    id,
    title: cell("title"),
    description: cell("description"),
    slug: cell("slug"),
    status: cell("status") || FORM_STATUS.DRAFT,
    questions: parseJson(cell("questions_json"), [], `questions of ${id}`),
    welcomeScreen: parseJson(cell("welcome_screen"), {}, `welcome screen of ${id}`),
    thankYouScreen: parseJson(cell("thank_you_screen"), {}, `thank-you screen of ${id}`),
    settings: parseJson(cell("settings_json"), {}, `settings of ${id}`),
    createdBy: cell("created_by"),
    createdAt: cell("created_at"),
    updatedAt: cell("updated_at"),
  };
}

/** Rows from FORMS_RANGE → form objects (blank rows skipped). Data starts on sheet row 2. */
export function parseFormRows(rows) {
  return rows.map((row, index) => rowToForm(row, index + 2)).filter((form) => form.id);
}

function formToRow(form) {
  const values = {
    form_id: form.id,
    title: form.title,
    description: form.description,
    slug: form.slug,
    status: form.status,
    questions_json: JSON.stringify(form.questions ?? []),
    welcome_screen: JSON.stringify(form.welcomeScreen ?? {}),
    thank_you_screen: JSON.stringify(form.thankYouScreen ?? {}),
    settings_json: JSON.stringify(form.settings ?? {}),
    created_by: form.createdBy,
    created_at: form.createdAt,
    updated_at: form.updatedAt,
  };
  const row = FORM_COLUMNS.map((name) => String(values[name] ?? ""));
  if (row.some((cell) => cell.length > MAX_CELL_CHARS)) {
    throw new HttpError(413, "FORM_TOO_LARGE", "This form is too large to save. Try shortening it or splitting it into two forms.");
  }
  return row;
}

/** What the admin API returns: no internal row number. */
function toApiForm(form, responseCount = 0) {
  return {
    id: form.id,
    title: form.title,
    description: form.description,
    slug: form.slug,
    status: form.status,
    questions: form.questions,
    welcomeScreen: form.welcomeScreen,
    thankYouScreen: form.thankYouScreen,
    settings: form.settings,
    createdBy: form.createdBy,
    createdAt: form.createdAt,
    updatedAt: form.updatedAt,
    responseCount,
  };
}

/** Only what respondents need: no ids, counts, authors or dates. */
export function toPublicForm(form) {
  return {
    slug: form.slug,
    title: form.title,
    description: form.description,
    questions: form.questions,
    welcomeScreen: form.welcomeScreen,
    thankYouScreen: form.thankYouScreen,
    settings: form.settings,
  };
}

/** ONE request to Google: every form + the form_id of every response (for counts). */
async function loadFormsAndCounts() {
  const [formRows, responseRows] = await batchGet([FORMS_RANGE, RESPONSE_FORM_IDS_RANGE]);
  const counts = new Map();
  for (const [formId] of responseRows) {
    if (formId) counts.set(formId, (counts.get(formId) ?? 0) + 1);
  }
  return { forms: parseFormRows(formRows), counts };
}

function findActiveForm(forms, id) {
  const form = forms.find((f) => f.id === id && f.status !== DELETED);
  if (!form) throw notFound();
  return form;
}

/** Writes the updated form back to its own row and returns the API version. */
async function saveForm(form, counts) {
  const saved = { ...form, updatedAt: nowIso() };
  await updateRow(SHEETS.FORMS, form.rowNumber, formToRow(saved));
  return toApiForm(saved, counts.get(form.id) ?? 0);
}

/* ------------------------------------------------------------------ */

export async function listForms() {
  const { forms, counts } = await loadFormsAndCounts();
  return forms
    .filter((form) => form.status !== DELETED)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((form) => toApiForm(form, counts.get(form.id) ?? 0));
}

export async function getForm(id) {
  const { forms, counts } = await loadFormsAndCounts();
  const form = findActiveForm(forms, id);
  return toApiForm(form, counts.get(id) ?? 0);
}

export async function createForm({ title, createdBy }) {
  const [formRows] = await batchGet([FORMS_RANGE]);
  const existing = parseFormRows(formRows);
  const base = createEmptyForm({ title: title?.trim() || "Untitled form" });
  const timestamp = nowIso();

  const form = {
    ...base,
    id: newFormId(),
    slug: makeUniqueSlug(base.title, existing.map((f) => f.slug)), // includes deleted forms' slugs
    status: FORM_STATUS.DRAFT,
    createdBy,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  await appendRow(SHEETS.FORMS, formToRow(form));
  return toApiForm(form, 0);
}

/** `changes` must already be cleaned by sanitizeFormChanges. */
export async function updateForm(id, changes) {
  const { forms, counts } = await loadFormsAndCounts();
  const form = findActiveForm(forms, id);
  const updates = { ...changes };

  if ("slug" in updates) {
    updates.slug = slugify(updates.slug);
    if (!isValidSlug(updates.slug)) {
      const message = "Use 3–60 lowercase letters, numbers or hyphens.";
      throw new HttpError(400, "INVALID_SLUG", message, { slug: message });
    }
    if (forms.some((f) => f.id !== id && f.slug === updates.slug)) {
      const message = "This URL is already used by another form.";
      throw new HttpError(409, "SLUG_TAKEN", message, { slug: message });
    }
  }

  return saveForm({ ...form, ...updates }, counts);
}

export async function setFormStatus(id, status) {
  if (status !== FORM_STATUS.DRAFT && status !== FORM_STATUS.PUBLISHED) {
    throw new HttpError(400, "INVALID_STATUS", "Unknown form status.");
  }

  const { forms, counts } = await loadFormsAndCounts();
  const form = findActiveForm(forms, id);

  if (status === FORM_STATUS.PUBLISHED) {
    const issues = getPublishIssues(form); // the same rules the builder uses
    if (issues.length > 0) throw new HttpError(400, "FORM_NOT_READY", issues[0].message);
  }

  return saveForm({ ...form, status }, counts);
}

export async function duplicateForm(id, createdBy) {
  const [formRows] = await batchGet([FORMS_RANGE]);
  const forms = parseFormRows(formRows);
  const source = findActiveForm(forms, id);
  const title = `${source.title} (Copy)`.slice(0, 120);
  const timestamp = nowIso();

  const copy = {
    ...source,
    id: newFormId(),
    title,
    slug: makeUniqueSlug(title, forms.map((f) => f.slug)),
    status: FORM_STATUS.DRAFT,
    createdBy,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  await appendRow(SHEETS.FORMS, formToRow(copy));
  return toApiForm(copy, 0);
}

/** Soft delete: the row stays, marked "deleted". Its responses stay in the Responses tab. */
export async function deleteForm(id) {
  const { forms, counts } = await loadFormsAndCounts();
  const form = findActiveForm(forms, id);
  await saveForm({ ...form, status: DELETED }, counts);
}

/** For the public page: published forms only. Drafts, deleted and unknown slugs all give 404. */
export async function getPublishedForm(slug) {
  const [formRows] = await batchGet([FORMS_RANGE]);
  const form = parseFormRows(formRows).find((f) => f.slug === slug && f.status === FORM_STATUS.PUBLISHED);
  if (!form) throw new HttpError(404, "FORM_NOT_FOUND", "This form isn't available.");
  return form;
}