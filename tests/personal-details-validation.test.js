"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadProfileHelpers(initialState = {}) {
  const code = fs.readFileSync(path.join(__dirname, "..", "js", "page-profile.js"), "utf8");
  const ctx = vm.createContext({
    window: {},
    document: { getElementById: () => null },
    state: initialState,
    esc: (v) =>
      String(v ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;"),
    iconHtml: (name, cls) => `<svg data-icon="${name}" class="${cls || ""}"></svg>`,
    getWorkspaceProps: () => [],
    getWorkspaceFlats: () => [],
    console,
  });
  vm.runInContext(code, ctx);
  return {
    validatePersonalDetailsInput: ctx.validatePersonalDetailsInput,
    resolveCurrentSavedProfileEmail: ctx.resolveCurrentSavedProfileEmail,
    shouldRequireEmailOtpForPersonalDetails: ctx.shouldRequireEmailOtpForPersonalDetails,
    renderInlineProfileSection: ctx.renderInlineProfileSection,
  };
}

test("validatePersonalDetailsInput requires a valid Email ID as an important field", () => {
  const { validatePersonalDetailsInput } = loadProfileHelpers();
  const blank = validatePersonalDetailsInput({
    name: "Abhishek",
    username: "admin",
    email: "",
    mobile: "9876543210",
  });
  assert.equal(blank.ok, false);
  assert.match(blank.error, /Email ID is required/i);

  const valid = validatePersonalDetailsInput({
    name: "Abhishek",
    username: "admin",
    email: "abhishek@gmail.com",
    mobile: "9876543210",
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.cleaned.email, "abhishek@gmail.com");
  assert.equal(valid.cleaned.name, "Abhishek");
  assert.equal(valid.cleaned.username, "admin");
  assert.equal(valid.cleaned.mobile, "9876543210");
});

test("validatePersonalDetailsInput succeeds when username is omitted from Personal Details form", () => {
  const { validatePersonalDetailsInput } = loadProfileHelpers();
  const res = validatePersonalDetailsInput({
    name: "Abhishek",
    email: "abhishek@gmail.com",
    mobile: "9876543210",
  });
  assert.equal(res.ok, true);
  assert.equal(res.cleaned.name, "Abhishek");
  assert.equal(res.cleaned.email, "abhishek@gmail.com");
  assert.equal(res.cleaned.mobile, "9876543210");
  assert.equal("username" in res.cleaned, false);
});

test("validatePersonalDetailsInput still rejects malformed non-empty Email ID and accepts valid ones", () => {
  const { validatePersonalDetailsInput } = loadProfileHelpers();
  const bad = validatePersonalDetailsInput({
    name: "Abhishek",
    username: "admin",
    email: "not-an-email",
    mobile: "",
  });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /valid Email ID/i);

  const good = validatePersonalDetailsInput({
    name: "Abhishek",
    username: "admin",
    email: "Admin@Example.com",
    mobile: "",
  });
  assert.equal(good.ok, true);
  assert.equal(good.cleaned.email, "admin@example.com");
});

test("Personal Details form marks Email ID as Important & Required and renders 6-digit OTP verification panel when triggered", () => {
  const { renderInlineProfileSection } = loadProfileHelpers({
    session: { id: "u1", username: "owner", name: "Owner", role: "admin", email: "owner@example.com", mobile: "9876543210" },
    users: [],
    profileSubPage: "personalDetails",
    profilePersonalDraft: null,
    profileEmailOtp: null,
    profileEmailOtpSending: false,
    profileFormError: null,
  });
  const formHtml = renderInlineProfileSection();
  assert.match(formHtml, /id="kh-prof-personal-form"/);
  assert.match(formHtml, /id="kh-prof-name-input"/);
  assert.match(formHtml, /id="kh-prof-email-input"/);
  assert.match(formHtml, /kh-prof-important-label/);
  assert.match(formHtml, /kh-prof-imp-tag">Important</);
  assert.match(formHtml, /id="kh-prof-email-input"[^>]*\brequired\b/);
  assert.match(formHtml, /id="kh-prof-email-input"[^>]*kh-prof-important-input/);
  assert.match(formHtml, /id="kh-prof-mobile-input"/);
  assert.doesNotMatch(formHtml, /kh-prof-personal-username-input/);
  assert.doesNotMatch(formHtml, />Username<\/label>/);

  const otpHelper = loadProfileHelpers({
    session: { id: "u1", username: "owner", name: "Owner", role: "admin", email: "owner@example.com", mobile: "9876543210" },
    users: [],
    profileSubPage: "personalDetails",
    profilePersonalDraft: { name: "Owner", email: "new@gmail.com", mobile: "9876543210" },
    profileEmailOtp: {
      email: "new@gmail.com",
      pendingPayload: { name: "Owner", email: "new@gmail.com", mobile: "9876543210" },
      otpInput: "",
      info: "A 6-digit OTP has been sent to new@gmail.com. Enter it within 5 minutes to confirm and save.",
      busy: false,
    },
    profileFormError: null,
  });
  const otpHtml = otpHelper.renderInlineProfileSection();
  assert.match(otpHtml, /id="kh-prof-email-otp-form"/);
  assert.match(otpHtml, /id="kh-prof-email-otp-input"/);
  assert.match(otpHtml, /id="kh-prof-verify-otp-save-btn"/);
  assert.match(otpHtml, /id="kh-prof-resend-otp-btn"/);

  const hubHelper = loadProfileHelpers({
    session: { id: "u1", username: "owner", name: "Owner", role: "admin" },
    users: [],
    profileSubPage: null,
  });
  const hubHtml = hubHelper.renderInlineProfileSection();
  assert.match(hubHtml, /data-testid="profile-menu-item-changeUsername"/);
});

test("sendProfileEmailVerificationOtp and verifyProfileEmailVerificationOtp store 6-digit OTP, POST to Apps Script, verify, and delete OTP", async () => {
  const nodeCrypto = require("node:crypto");
  const collections = new Map();
  const ensureCol = (c) => {
    if (!collections.has(c)) collections.set(c, new Map());
    return collections.get(c);
  };
  const db = {
    collection(colName) {
      return {
        doc(docId) {
          return {
            async get() {
              const col = ensureCol(colName);
              const exists = col.has(docId);
              return { id: docId, exists: () => exists, data: () => (exists ? { ...col.get(docId) } : undefined) };
            },
            async set(data) {
              ensureCol(colName).set(docId, { ...data });
            },
            async delete() {
              ensureCol(colName).delete(docId);
            },
          };
        },
      };
    },
  };

  const memStore = () => {
    const m = new Map();
    return {
      getItem: (k) => (m.has(String(k)) ? m.get(String(k)) : null),
      setItem: (k, v) => m.set(String(k), String(v)),
      removeItem: (k) => m.delete(String(k)),
    };
  };

  const ctx = vm.createContext({
    console,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    Set,
    Map,
    URL,
    URLSearchParams,
    Uint8Array,
    Uint32Array,
    Promise,
    setTimeout,
    clearTimeout,
    crypto: nodeCrypto.webcrypto,
    window: {
      localStorage: memStore(),
      sessionStorage: memStore(),
      location: { pathname: "/profile.html", search: "", href: "http://localhost:3000/profile.html" },
      matchMedia: () => ({ matches: true }),
      crypto: nodeCrypto.webcrypto,
    },
    document: { body: { getAttribute: () => "profile" } },
  });
  ctx.globalThis = ctx;

  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "config.js"), "utf8"), ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "utils.js"), "utf8"), ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "firebase-service.js"), "utf8"), ctx);

  const fetchCalls = [];
  let nowMs = 1770000000000;
  const deps = {
    db,
    nowFn: () => nowMs,
    appsScriptUrl: "https://script.google.com/macros/s/mailer/exec",
    fetchFn: async (url, init) => {
      fetchCalls.push({ url, init, parsedBody: JSON.parse(init.body) });
      return { ok: true };
    },
  };

  const sendRes = await ctx.sendProfileEmailVerificationOtp("Owner.New@Gmail.com", { userId: "adm_1" }, deps);
  assert.equal(sendRes.ok, true);
  assert.equal(sendRes.email, "owner.new@gmail.com");
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0].init.method, "POST");
  assert.equal(fetchCalls[0].init.mode, "no-cors");
  assert.equal(fetchCalls[0].parsedBody.type, "otp");
  assert.equal(fetchCalls[0].parsedBody.email, "owner.new@gmail.com");
  assert.match(fetchCalls[0].parsedBody.otp, /^\d{6}$/);

  const sentOtp = fetchCalls[0].parsedBody.otp;
  const wrongOtp = sentOtp === "123456" ? "654321" : "123456";
  const badVerify = await ctx.verifyProfileEmailVerificationOtp("owner.new@gmail.com", wrongOtp, deps);
  assert.equal(badVerify.ok, false);

  const expiredVerify = await ctx.verifyProfileEmailVerificationOtp("owner.new@gmail.com", sentOtp, {
    ...deps,
    nowFn: () => nowMs + 5 * 60 * 1000 + 1,
  });
  assert.equal(expiredVerify.ok, false);
  assert.equal(expiredVerify.reason, "expired");

  const goodVerify = await ctx.verifyProfileEmailVerificationOtp("owner.new@gmail.com", sentOtp, deps);
  assert.equal(goodVerify.ok, true);

  // OTP record must be deleted after verification (no replay)
  const replayVerify = await ctx.verifyProfileEmailVerificationOtp("owner.new@gmail.com", sentOtp, deps);
  assert.equal(replayVerify.ok, false);
});

test("shouldRequireEmailOtpForPersonalDetails skips OTP when email is unchanged and requires OTP only when email changes", () => {
  const { resolveCurrentSavedProfileEmail, shouldRequireEmailOtpForPersonalDetails } = loadProfileHelpers();

  const savedEmail = resolveCurrentSavedProfileEmail(
    { id: "u1", username: "owner", email: "old.session@gmail.com" },
    [{ id: "u1", username: "owner", email: "Owner@Gmail.com" }]
  );
  assert.equal(savedEmail, "owner@gmail.com");

  // Unchanged email (exact or case/whitespace equivalent) -> NO OTP
  assert.equal(shouldRequireEmailOtpForPersonalDetails("owner@gmail.com", "owner@gmail.com"), false);
  assert.equal(shouldRequireEmailOtpForPersonalDetails("Owner@Gmail.com", "  owner@gmail.com "), false);

  // Changed email or first-time email -> REQUIRE OTP
  assert.equal(shouldRequireEmailOtpForPersonalDetails("owner@gmail.com", "newowner@gmail.com"), true);
  assert.equal(shouldRequireEmailOtpForPersonalDetails("", "owner@gmail.com"), true);
});


