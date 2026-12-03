import { createHandler, getRouteParam, readJsonBody, sendJson } from "../../../_lib/http.js";
import { HttpError } from "../../../_lib/errors.js";
import { batchGet } from "../../../_lib/sheets.js";
import { FORMS_RANGE, parseFormRows } from "../../../_lib/formsRepo.js";
import { RESPONSE_IDS_RANGE, saveResponse } from "../../../_lib/responsesRepo.js";
import { getClientIp, isRateLimited } from "../../../_lib/rateLimit.js";
import { FORM_STATUS } from "../../../../shared/formDefaults.js";
import { isValidSlug } from "../../../../shared/slug.js";
import { findRespondentEmail, validateSubmission } from "../../../../shared/validateAnswer.js";

const SUBMISSION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SUBMIT_LIMIT = 10; // per network, per form…
const SUBMIT_WINDOW_MS = 10 * 60 * 1000; // …per 10 minutes

/**
 * POST /api/public/forms/:slug/submit   No login.
 * Body: { submissionId, answers: { questionId: value }, durationSec }
 * Same submissionId twice → saved once (the second call still returns success).
 */
export default createHandler(
  {
    POST: async ({ req, res }) => {
      const slug = getRouteParam(req, "slug", isValidSlug);
      const body = readJsonBody(req);

      if (typeof body.submissionId !== "string" || !SUBMISSION_ID_PATTERN.test(body.submissionId)) {
        throw new HttpError(400, "INVALID_SUBMISSION", "This submission is invalid. Please refresh the page and try again.");
      }

      // Checked BEFORE contacting Google, so a flood of requests doesn't use up the Sheets quota.
      if (isRateLimited(`submit:${getClientIp(req)}:${slug}`, { limit: SUBMIT_LIMIT, windowMs: SUBMIT_WINDOW_MS })) {
        throw new HttpError(
          429,
          "TOO_MANY_SUBMISSIONS",
          "This form has been submitted several times from your network in a short while. Please wait a few minutes and try again."
        );
      }

      // ONE read for both: the form itself, and the ids of responses already saved.
      const [formRows, responseIdRows] = await batchGet([FORMS_RANGE, RESPONSE_IDS_RANGE]);
      const form = parseFormRows(formRows).find((f) => f.slug === slug && f.status === FORM_STATUS.PUBLISHED);
      if (!form) {
        throw new HttpError(404, "FORM_NOT_FOUND", "This form is no longer accepting responses.");
      }

      if (responseIdRows.some(([id]) => id === body.submissionId)) {
        return sendJson(res, 200, { ok: true, duplicate: true });
      }

      // The same rules the survey used in the browser, run again on the server.
      const { errors, cleaned } = validateSubmission(form, body.answers);
      if (Object.keys(errors).length > 0) {
        throw new HttpError(400, "INVALID_ANSWERS", "Some answers need your attention.", errors);
      }

      const durationSec = Number.isFinite(body.durationSec)
        ? Math.min(Math.max(Math.round(body.durationSec), 0), 86400)
        : null;

      await saveResponse({
        id: body.submissionId,
        formId: form.id,
        formTitle: form.title,
        submittedAt: new Date().toISOString(),
        respondentEmail: findRespondentEmail(form, cleaned),
        answers: cleaned,
        meta: { durationSec },
      });

      sendJson(res, 201, { ok: true, duplicate: false });
    },
  },
  { access: "public" }
);