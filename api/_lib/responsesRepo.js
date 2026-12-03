import { RESPONSE_COLUMNS, SHEETS } from "./sheetSchema.js";
import { appendRow, batchGet, dataRange } from "./sheets.js";
import { HttpError } from "./errors.js";

/** Responses ↔ spreadsheet rows. Responses are only ever appended, never changed. */

export const RESPONSE_IDS_RANGE = `${SHEETS.RESPONSES}!A2:A`; // column A = response_id
const RESPONSES_RANGE = dataRange(SHEETS.RESPONSES, RESPONSE_COLUMNS.length);
const COLUMN_INDEX = Object.fromEntries(RESPONSE_COLUMNS.map((name, index) => [name, index]));
const MAX_CELL_CHARS = 50000;

function parseJson(text, fallback) {
  try {
    return text ? JSON.parse(text) : fallback;
  } catch {
    return fallback;
  }
}

function rowToResponse(row) {
  const cell = (name) => String(row[COLUMN_INDEX[name]] ?? "");
  return {
    id: cell("response_id"),
    formId: cell("form_id"),
    formTitle: cell("form_title"),
    submittedAt: cell("submitted_at"),
    respondentEmail: cell("respondent_email"),
    answers: parseJson(cell("answers_json"), {}),
    meta: parseJson(cell("meta_json"), {}),
  };
}

export async function saveResponse(response) {
  const values = {
    response_id: response.id,
    form_id: response.formId,
    form_title: response.formTitle,
    submitted_at: response.submittedAt,
    respondent_email: response.respondentEmail,
    answers_json: JSON.stringify(response.answers),
    meta_json: JSON.stringify(response.meta ?? {}),
  };
  const row = RESPONSE_COLUMNS.map((name) => String(values[name] ?? ""));
  if (row.some((cell) => cell.length > MAX_CELL_CHARS)) {
    throw new HttpError(413, "RESPONSE_TOO_LARGE", "Your answers are too long to save. Please shorten them and try again.");
  }
  await appendRow(SHEETS.RESPONSES, row);
}

/** All responses for one form, newest first. */
export async function listResponsesForForm(formId) {
  const [rows] = await batchGet([RESPONSES_RANGE]);
  return rows
    .map(rowToResponse)
    .filter((response) => response.id && response.formId === formId)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}