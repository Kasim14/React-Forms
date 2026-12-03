/**
 * Manage admin accounts (stored in the ADMIN_USERS environment variable).
 *
 *   node --env-file=.env.local scripts/admin-users.js list
 *   node --env-file=.env.local scripts/admin-users.js add "Full Name" name@reelo.io
 *   node --env-file=.env.local scripts/admin-users.js reset name@reelo.io
 *   node --env-file=.env.local scripts/admin-users.js remove name@reelo.io
 *
 * It never edits files: it prints the new ADMIN_USERS value for you to paste into .env.local
 * (and later into Vercel). New passwords are generated randomly and shown ONCE.
 */
import { randomInt } from "node:crypto";
import { hashPassword } from "../api/_lib/passwords.js";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"; // no look-alikes: 0/O, 1/l/I
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const generatePassword = (length = 16) =>
  Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

const encode = (users) => Buffer.from(JSON.stringify(users)).toString("base64");

function readUsers() {
  const raw = process.env.ADMIN_USERS ?? "";
  if (!raw) return [];
  try {
    const users = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
    if (Array.isArray(users)) return users;
  } catch {
    // fall through to the error below
  }
  console.error("❌ The current ADMIN_USERS value in .env.local can't be read. Empty it (ADMIN_USERS=) and start again.");
  process.exit(1);
}

function printNewValue(users) {
  console.log("\nReplace the ADMIN_USERS line in .env.local with this ONE line:\n");
  console.log(`ADMIN_USERS=${encode(users)}\n`);
  console.log("Then restart `npx vercel dev`. (After deploying, update the same variable in Vercel too.)\n");
}

function fail(message) {
  console.error(`\n❌ ${message}\n`);
  process.exit(1);
}

const [command, ...args] = process.argv.slice(2);
const users = readUsers();
const findIndex = (email) => users.findIndex((u) => u.email.toLowerCase() === email.toLowerCase());

switch (command) {
  case "list": {
    if (users.length === 0) console.log("\nNo admins yet.\n");
    else console.log("\n" + users.map((u) => `• ${u.name} <${u.email}> (${u.role})`).join("\n") + "\n");
    break;
  }

  case "add": {
    const [name, emailArg] = args;
    const email = String(emailArg ?? "").trim().toLowerCase();
    if (!name?.trim() || !EMAIL_PATTERN.test(email)) fail('Usage: add "Full Name" name@reelo.io');
    if (findIndex(email) !== -1) fail(`${email} is already an admin. Use "reset" to give them a new password.`);

    const password = generatePassword();
    users.push({ name: name.trim(), email, role: "admin", passwordHash: await hashPassword(password) });
    console.log(`\n✅ Added ${name.trim()} <${email}>`);
    console.log(`   Temporary password: ${password}`);
    console.log("   Share it privately (direct message or in person, never a group channel). It is shown only once.");
    printNewValue(users);
    break;
  }

  case "reset": {
    const email = String(args[0] ?? "").trim().toLowerCase();
    const index = findIndex(email);
    if (index === -1) fail(`${email || "(no email)"} isn't an admin.`);

    const password = generatePassword();
    users[index].passwordHash = await hashPassword(password);
    console.log(`\n🔑 New password for ${users[index].name} <${email}>: ${password}`);
    console.log("   Their current sessions will stop working once the new value is in use.");
    printNewValue(users);
    break;
  }

  case "remove": {
    const email = String(args[0] ?? "").trim().toLowerCase();
    const index = findIndex(email);
    if (index === -1) fail(`${email || "(no email)"} isn't an admin.`);
    if (users.length === 1) fail("This is the last admin. Add another admin first, so nobody gets locked out.");

    const [removed] = users.splice(index, 1);
    console.log(`\n🗑️  Removed ${removed.name} <${removed.email}>. Their sessions end once the new value is in use.`);
    printNewValue(users);
    break;
  }

  default:
    console.log(`
Usage:
  node --env-file=.env.local scripts/admin-users.js list
  node --env-file=.env.local scripts/admin-users.js add "Full Name" name@reelo.io
  node --env-file=.env.local scripts/admin-users.js reset name@reelo.io
  node --env-file=.env.local scripts/admin-users.js remove name@reelo.io
`);
}