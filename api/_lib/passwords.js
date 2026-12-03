import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

/**
 * Password hashing with Node's built-in scrypt (slow on purpose, so guessing is expensive).
 * Stored format: "scrypt$<salt>$<hash>". The original password can't be recovered from it.
 */
const scrypt = promisify(scryptCallback);
const KEY_LENGTH = 64;
const PREFIX = "scrypt";

export async function hashPassword(password) {
  const salt = randomBytes(16); // unique per password: identical passwords get different hashes
  const hash = await scrypt(String(password), salt, KEY_LENGTH);
  return `${PREFIX}$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

export async function verifyPassword(password, stored) {
  const [prefix, saltText, hashText] = String(stored ?? "").split("$");
  if (prefix !== PREFIX || !saltText || !hashText) return false;

  const expected = Buffer.from(hashText, "base64url");
  const actual = await scrypt(String(password), Buffer.from(saltText, "base64url"), expected.length);
  // timingSafeEqual: comparison time doesn't reveal how many characters matched
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}