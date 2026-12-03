import { auth, sheets } from "@googleapis/sheets";
import { getConfig } from "./env.js";
import { HttpError } from "./errors.js";

/**
 * The ONLY file that talks to Google Sheets.
 * Everything else uses these few functions, so switching databases later means rewriting this file
 * (and the two repos), not the whole backend.
 */

const SCOPES = ["https://www.googleapis.com/auth/spreadsheets"];
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
const MAX_ATTEMPTS = 3;

let api = null; // reused while the serverless function stays "warm"

function getApi() {
  if (!api) {
    const { serviceAccountEmail, privateKey } = getConfig();
    const client = new auth.JWT({ email: serviceAccountEmail, key: privateKey, scopes: SCOPES });
    api = sheets({ version: "v4", auth: client });
  }
  return api;
}

/** 1 → "A", 12 → "L". Our tabs have fewer than 26 columns. */
export const columnLetter = (columnNumber) => String.fromCharCode(64 + columnNumber);

/** Every data row of a tab (row 1 is the header): e.g. "Forms!A2:L" */
export const dataRange = (sheetName, columnCount) => `${sheetName}!A2:${columnLetter(columnCount)}`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const statusOf = (err) => Number(err?.status ?? err?.response?.status) || null;

function toHttpError(err, status) {
  if (err instanceof HttpError) return err;
  console.error(`[sheets] Request failed (status ${status ?? "network error"}): ${err.message}`);
  if (status === 429) {
    return new HttpError(503, "STORAGE_BUSY", "The system is busy right now. Please try again in a minute.");
  }
  if (status === 403 || status === 404) {
    return new HttpError(500, "STORAGE_MISCONFIGURED", "The server can't reach its database. Please contact the admin.");
  }
  return new HttpError(502, "STORAGE_UNAVAILABLE", "Couldn't reach the database. Please try again.");
}

/**
 * Runs a Google request, retrying with a growing delay (≈0.5s, 1s) when it's safe to.
 * safeToRepeat=false (used for appends) only retries "429 Too Many Requests",
 * because Google guarantees nothing was written in that case.
 */
async function withRetry(operation, { safeToRepeat = true } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await operation();
    } catch (err) {
      if (err instanceof HttpError) throw err;
      const status = statusOf(err);
      const retryable = status === 429 || (safeToRepeat && (status === null || RETRYABLE_STATUS.has(status)));
      if (!retryable || attempt >= MAX_ATTEMPTS) throw toHttpError(err, status);
      await sleep(250 * 2 ** attempt + Math.random() * 250);
    }
  }
}

/** Reads several ranges in ONE request. Returns an array of row-arrays (one per range). */
export async function batchGet(ranges) {
  const client = getApi();
  const { spreadsheetId } = getConfig();
  const response = await withRetry(() => client.spreadsheets.values.batchGet({ spreadsheetId, ranges }));
  return (response.data.valueRanges ?? []).map((range) => range.values ?? []);
}

/** Adds one row at the bottom of a tab. Atomic, so simultaneous appends never overwrite each other. */
export async function appendRow(sheetName, row) {
  const client = getApi();
  const { spreadsheetId } = getConfig();
  await withRetry(
    () =>
      client.spreadsheets.values.append({
        spreadsheetId,
        range: `${sheetName}!A1`,
        valueInputOption: "RAW", // store exactly what was sent: never run formulas
        insertDataOption: "INSERT_ROWS",
        requestBody: { values: [row] },
      }),
    { safeToRepeat: false }
  );
}

/** Overwrites one existing row (rowNumber is the real sheet row, starting at 2). */
export async function updateRow(sheetName, rowNumber, row) {
  const client = getApi();
  const { spreadsheetId } = getConfig();
  await withRetry(() =>
    client.spreadsheets.values.update({
      spreadsheetId,
      range: `${sheetName}!A${rowNumber}:${columnLetter(row.length)}${rowNumber}`,
      valueInputOption: "RAW",
      requestBody: { values: [row] },
    })
  );
}