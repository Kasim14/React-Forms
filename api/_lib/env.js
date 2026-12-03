import { HttpError } from "./errors.js";

let config = null; // read once per function instance

/** Reads and checks the server's environment variables. */
export function getConfig() {
  if (config) return config;

  const { GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY, GOOGLE_SPREADSHEET_ID } = process.env;
  const missing = Object.entries({ GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY, GOOGLE_SPREADSHEET_ID })
    .filter(([, value]) => !value)
    .map(([name]) => name);

  if (missing.length > 0) {
    // Variable names go to the server log only, never to the browser.
    console.error(`[env] Missing environment variables: ${missing.join(", ")}`);
    throw new HttpError(500, "SERVER_MISCONFIGURED", "The server isn't configured correctly. Please contact the admin.");
  }

  config = {
    serviceAccountEmail: GOOGLE_SERVICE_ACCOUNT_EMAIL,
    // .env files and Vercel store the key's line breaks as "\n" text; Google needs real line breaks.
    privateKey: GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n"),
    spreadsheetId: GOOGLE_SPREADSHEET_ID,
  };
  return config;
}