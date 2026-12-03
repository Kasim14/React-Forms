import { HttpError } from "./errors.js";
import { MAX_OPTION_LENGTH, MAX_OPTIONS, QUESTION_TYPES } from "../../shared/questionTypes.js";

/**
 * Admin input is checked too: a buggy client or a hand-crafted request must never
 * be able to save a form the public survey can't display.
 * Unknown fields are dropped; wrong types/lengths are rejected with a clear message.
 */

const MAX_QUESTIONS = 200;
const ID_PATTERN = /^[a-z]{1,3}_[A-Za-z0-9_]{1,40}$/; // q_3f9a1c0b2e, o_ab12cd34ef, q_name

const invalid = (message) => new HttpError(400, "INVALID_FORM", message);

function text(value, field, maxLength) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw invalid(`${field} must be text.`);
  if (value.length > maxLength) throw invalid(`${field} is too long (maximum ${maxLength} characters).`);
  // eslint-disable-next-line no-control-regex
    return value.replace(/\u0000/g, "");
}

function plainObject(value, field) {
  if (value === undefined || value === null) return {};
  if (typeof value !== "object" || Array.isArray(value)) throw invalid(`${field} is invalid.`);
  return value;
}

const bool = (value, fallback) => (typeof value === "boolean" ? value : fallback);

function sanitizeOptions(options, label) {
  if (!Array.isArray(options)) throw invalid(`${label} options are invalid.`);
  if (options.length > MAX_OPTIONS) throw invalid(`${label} has more than ${MAX_OPTIONS} options.`);
  const seen = new Set();
  return options.map((option) => {
    if (!option || typeof option.id !== "string" || !ID_PATTERN.test(option.id) || seen.has(option.id)) {
      throw invalid(`${label} has an invalid option.`);
    }
    seen.add(option.id);
    return { id: option.id, label: text(option.label, `${label} option`, MAX_OPTION_LENGTH) };
  });
}

/** Keeps only the settings this question type has; values must be a number, short text or null. */
function sanitizeSettings(settings, definition, label) {
  const defaults = definition.defaultSettings ?? {};
  const source = plainObject(settings, `${label} settings`);
  const result = {};
  for (const key of Object.keys(defaults)) {
    if (!Object.hasOwn(source, key)) {
      result[key] = defaults[key];
      continue;
    }
    const value = source[key];
    const ok =
      value === null ||
      (typeof value === "number" && Number.isFinite(value)) ||
      (typeof value === "string" && value.length <= 40);
    if (!ok) throw invalid(`${label} has an invalid "${key}" setting.`);
    result[key] = value;
  }
  return result;
}

function sanitizeQuestions(questions) {
  if (!Array.isArray(questions)) throw invalid("Questions must be a list.");
  if (questions.length > MAX_QUESTIONS) throw invalid(`A form can have at most ${MAX_QUESTIONS} questions.`);

  const seen = new Set();
  return questions.map((question, index) => {
    const label = `Question ${index + 1}`;
    if (!question || typeof question !== "object") throw invalid(`${label} is invalid.`);
    if (typeof question.id !== "string" || !ID_PATTERN.test(question.id) || seen.has(question.id)) {
      throw invalid(`${label} has an invalid id.`);
    }
    seen.add(question.id);

    const definition = QUESTION_TYPES[question.type];
    if (!definition) throw invalid(`${label} has an unknown type.`);

    return {
      id: question.id,
      type: question.type,
      title: text(question.title, `${label} title`, 300),
      description: text(question.description, `${label} description`, 500),
      required: question.required === true,
      placeholder: text(question.placeholder, `${label} placeholder`, 100),
      options: definition.hasOptions ? sanitizeOptions(question.options ?? [], label) : [],
      settings: sanitizeSettings(question.settings, definition, label),
    };
  });
}

export const sanitizeTitle = (value) => text(value, "Title", 120);

/** For PUT /api/forms/:id. Returns only the allowed, cleaned fields that were sent. */
export function sanitizeFormChanges(input) {
  const changes = {};

  if ("title" in input) changes.title = sanitizeTitle(input.title);
  if ("description" in input) changes.description = text(input.description, "Description", 1000);
  if ("slug" in input) changes.slug = text(input.slug, "URL", 100); // format + uniqueness checked in formsRepo
  if ("questions" in input) changes.questions = sanitizeQuestions(input.questions);

  if ("welcomeScreen" in input) {
    const welcome = plainObject(input.welcomeScreen, "Welcome screen");
    changes.welcomeScreen = {
      enabled: bool(welcome.enabled, true),
      title: text(welcome.title, "Welcome title", 150),
      description: text(welcome.description, "Welcome description", 1000),
      buttonText: text(welcome.buttonText, "Button text", 30),
    };
  }

  if ("thankYouScreen" in input) {
    const thankYou = plainObject(input.thankYouScreen, "Thank-you screen");
    changes.thankYouScreen = {
      title: text(thankYou.title, "Thank-you title", 150),
      description: text(thankYou.description, "Thank-you message", 1000),
    };
  }

  if ("settings" in input) {
    const settings = plainObject(input.settings, "Settings");
    changes.settings = {
      showProgress: bool(settings.showProgress, true),
      showQuestionNumbers: bool(settings.showQuestionNumbers, true),
    };
  }

  if (Object.keys(changes).length === 0) throw invalid("Nothing to update.");
  return changes;
}