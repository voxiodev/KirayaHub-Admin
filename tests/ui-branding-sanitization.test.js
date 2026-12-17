const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT_DIR = path.resolve(__dirname, "..");

const FORBIDDEN_UI_PATTERN =
  /\b(firebase|firestore|google\s+apps\s+script|apps\s+script|google\s+sheets?|google\s+drive|fd_portfolio|code\.gs)\b/i;

function listTargetFiles() {
  const htmlFiles = fs
    .readdirSync(ROOT_DIR)
    .filter((f) => f.endsWith(".html"))
    .map((f) => ({ rel: f, abs: path.join(ROOT_DIR, f) }));
  const jsFiles = fs
    .readdirSync(path.join(ROOT_DIR, "js"))
    .filter((f) => f.endsWith(".js"))
    .map((f) => ({ rel: path.join("js", f), abs: path.join(ROOT_DIR, "js", f) }));
  return [...htmlFiles, ...jsFiles];
}

function collectUserFacingStringsFromLine(line) {
  const found = [];
  const trimmed = line.trim();
  if (trimmed.startsWith("//") || trimmed.startsWith("*")) return found;

  // Extract string literals, template literals, and HTML >text< fragments
  const strOrHtmlRx = /(["'`])((?:\\.|(?!\1).)*)\1|>([^<>{}]+)</g;
  let m;
  while ((m = strOrHtmlRx.exec(line)) !== null) {
    const rawVal = m[2] !== undefined ? m[2] : m[3] || "";
    const val = rawVal.replace(/\$\{[^}]*\}/g, " ");
    if (!val.trim()) continue;
    // Ignore internal script paths, URLs, pure snake/kebab keys, CSS classes, or placeholder tokens
    if (/^https?:\/\//i.test(val.trim())) continue;
    if (/^[./a-z0-9_-]+\.(js|css|html|json|png|svg)$/i.test(val.trim())) continue;
    if (/^[a-z0-9_.:-]+$/i.test(val.trim())) continue;
    if (val.includes("YOUR_GOOGLE_DRIVE_")) continue;
    found.push(val);
  }
  return found;
}

test("no user-facing UI strings, toasts, modals, tooltips, or error messages expose backend service names", () => {
  const violations = [];
  for (const file of listTargetFiles()) {
    const lines = fs.readFileSync(file.abs, "utf8").split("\n");
    lines.forEach((line, idx) => {
      const snippets = collectUserFacingStringsFromLine(line);
      for (const s of snippets) {
        if (FORBIDDEN_UI_PATTERN.test(s)) {
          violations.push(`${file.rel}:${idx + 1} -> ${s.trim()}`);
        }
      }
    });
  }
  assert.deepEqual(violations, []);
});

test("index.html meta description has no backend service names", () => {
  const indexHtml = fs.readFileSync(path.join(ROOT_DIR, "index.html"), "utf8");
  assert.equal(FORBIDDEN_UI_PATTERN.test(indexHtml.replace(/<script[\s\S]*?<\/script>/gi, "")), false);
});

test("backend integrations (Firebase, Apps Script, Drive helpers) remain intact", () => {
  const fb = fs.readFileSync(path.join(ROOT_DIR, "js", "firebase-service.js"), "utf8");
  const sd = fs.readFileSync(path.join(ROOT_DIR, "js", "sheets-drive-service.js"), "utf8");
  const cfg = fs.readFileSync(path.join(ROOT_DIR, "js", "config.js"), "utf8");

  assert.match(fb, /function createFirebaseUser/);
  assert.match(sd, /async function callAppsScript/);
  assert.match(sd, /async function uploadPhotoToGoogleDrive/);
  assert.match(sd, /async function deletePhotoFromGoogleDrive/);
  assert.match(cfg, /GOOGLE_APPS_SCRIPT_URL/);
  assert.match(cfg, /FIREBASE_COLLECTIONS/);
});
