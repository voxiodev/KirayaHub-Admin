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

test("validatePersonalDetailsInput requires a valid Email ID as an important field and omits username", () => {
  const { validatePersonalDetailsInput } = loadProfileHelpers();
  const blank = validatePersonalDetailsInput({
    name: "Abhishek",
    email: "",
    mobile: "9876543210",
  });
  assert.equal(blank.ok, false);
  assert.match(blank.error, /Email ID is required/i);

  const valid = validatePersonalDetailsInput({
    name: "Abhishek",
    email: "abhishek@gmail.com",
    mobile: "9876543210",
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.cleaned.email, "abhishek@gmail.com");
  assert.equal(valid.cleaned.name, "Abhishek");
  assert.equal("username" in valid.cleaned, false);
  assert.equal(valid.cleaned.mobile, "9876543210");
});

test("validatePersonalDetailsInput rejects spaces in Email ID and accepts plain IDs like 115", () => {
  const { validatePersonalDetailsInput } = loadProfileHelpers();
  const badSpaces = validatePersonalDetailsInput({
    name: "Abhishek",
    email: "not valid",
    mobile: "",
  });
  assert.equal(badSpaces.ok, false);
  assert.match(badSpaces.error, /Please enter a valid Email ID/i);

  const goodEmail = validatePersonalDetailsInput({
    name: "Abhishek",
    email: "Admin@Example.com",
    mobile: "",
  });
  assert.equal(goodEmail.ok, true);
  assert.equal(goodEmail.cleaned.email, "admin@example.com");

  const goodPlainId = validatePersonalDetailsInput({
    name: "Abhishek",
    email: "115",
    mobile: "",
  });
  assert.equal(goodPlainId.ok, true);
  assert.equal(goodPlainId.cleaned.email, "115");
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
    session: { id: "u1", username: "owner", name: "Owner", email: "owner@example.com", role: "admin" },
    users: [],
    profileSubPage: null,
  });
  const hubHtml = hubHelper.renderInlineProfileSection();
  assert.doesNotMatch(hubHtml, /profile-menu-item-changeUsername|Change Username/i);
  assert.doesNotMatch(hubHtml, /@owner/);
  assert.match(hubHtml, /owner@example\.com/);

  const removedSubHelper = loadProfileHelpers({
    session: { id: "u1", username: "owner", name: "Owner", email: "owner@example.com", role: "admin" },
    users: [],
    profileSubPage: "changeUsername",
  });
  const removedSubHtml = removedSubHelper.renderInlineProfileSection();
  assert.doesNotMatch(removedSubHtml, /id="kh-prof-user-form"|id="kh-prof-user-input"|Save Username/i);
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

test("Edit User ID modal renders Full Name (#kh-eu-name), Email ID (#kh-eu-email), and Password (#kh-eu-password) as read-only without username", () => {
  const code = fs.readFileSync(path.join(__dirname, "..", "js", "page-profile.js"), "utf8");
  const bootstrapCode = fs.readFileSync(path.join(__dirname, "..", "js", "app-bootstrap.js"), "utf8");
  const ctx = vm.createContext({
    window: {},
    document: { getElementById: () => null },
    state: {
      activeTheme: "dark",
      editingUser: {
        id: "u_renter_1",
        userId: "USR-002",
        name: "Rohan Das",
        email: "115",
        password: "9876543210",
        role: "renter",
      },
    },
    resolveEffectiveTheme: () => "dark",
    getResolvedTheme: () => "dark",
    esc: (v) =>
      String(v ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;"),
    iconHtml: (name, cls) => `<svg data-icon="${name}" class="${cls || ""}"></svg>`,
    getWorkspaceProps: () => [],
    getWorkspaceFlats: () => [],
    SITE4_PERMISSION_MODULES: [],
    console,
  });
  vm.runInContext(code, ctx);
  const modalHtml = ctx.renderEditUserModal();
  assert.match(modalHtml, /<input id="kh-eu-name"[^>]*\breadonly\b[^>]*aria-readonly="true"/);
  assert.match(modalHtml, /<input id="kh-eu-email"[^>]*type="text"[^>]*inputmode="email"[^>]*\breadonly\b[^>]*aria-readonly="true"/);
  assert.match(modalHtml, /<input id="kh-eu-password"[^>]*\breadonly\b[^>]*aria-readonly="true"[^>]*value="9876543210"/);
  assert.match(bootstrapCode, /document\.getElementById\("kh-eu-email"\)\?\.value/);
  assert.match(bootstrapCode, /document\.getElementById\("kh-eu-password"\)\?\.value/);
});

test("evaluateChangePasswordInput enforces 6-20 character length and exact match validation", () => {
  const code = fs.readFileSync(path.join(__dirname, "..", "js", "page-profile.js"), "utf8");
  const ctx = vm.createContext({
    window: {},
    document: { getElementById: () => null },
    state: {},
    esc: (v) => String(v ?? ""),
    iconHtml: () => "",
    getWorkspaceProps: () => [],
    getWorkspaceFlats: () => [],
    console,
  });
  vm.runInContext(code, ctx);
  const { evaluateChangePasswordInput } = ctx;

  // Empty fields -> disabled, no premature red errors
  const empty = evaluateChangePasswordInput("", "");
  assert.equal(empty.canSave, false);
  assert.equal(empty.lengthError, "");
  assert.equal(empty.matchError, "");

  // Too short (under 6 chars)
  const shortOnly = evaluateChangePasswordInput("abc12", "");
  assert.equal(shortOnly.lengthValid, false);
  assert.equal(shortOnly.canSave, false);
  assert.match(shortOnly.lengthError, /between 6 and 20 characters/i);
  assert.equal(shortOnly.matchError, "");

  // Over 20 chars -> rejected
  const tooLong = evaluateChangePasswordInput("a".repeat(21), "a".repeat(21));
  assert.equal(tooLong.lengthValid, false);
  assert.equal(tooLong.canSave, false);
  assert.match(tooLong.lengthError, /between 6 and 20 characters/i);

  // Valid length (6..20) but mismatched confirm password
  const mismatch = evaluateChangePasswordInput("secret1", "secret2");
  assert.equal(mismatch.lengthValid, true);
  assert.equal(mismatch.matchValid, false);
  assert.equal(mismatch.canSave, false);
  assert.equal(mismatch.lengthError, "");
  assert.match(mismatch.matchError, /Passwords do not match/i);

  // Boundary 6 chars matching -> enabled
  const minValid = evaluateChangePasswordInput("123456", "123456");
  assert.equal(minValid.lengthValid, true);
  assert.equal(minValid.matchValid, true);
  assert.equal(minValid.canSave, true);
  assert.equal(minValid.lengthError, "");
  assert.equal(minValid.matchError, "");

  // Boundary 20 chars matching -> enabled
  const p20 = "abcdefghij1234567890";
  const maxValid = evaluateChangePasswordInput(p20, p20);
  assert.equal(maxValid.lengthValid, true);
  assert.equal(maxValid.matchValid, true);
  assert.equal(maxValid.canSave, true);
});

test("Change Password form enforces maxlength=20, starts with disabled Save button, and triggers auto-logout on update", () => {
  const { renderInlineProfileSection } = loadProfileHelpers({
    session: { id: "u1", username: "owner", name: "Owner", role: "admin" },
    users: [],
    profileSubPage: "changePassword",
    profileFormError: null,
  });
  const html = renderInlineProfileSection();
  assert.match(html, /id="kh-prof-pass1"[^>]*maxlength="20"/);
  assert.match(html, /id="kh-prof-pass2"[^>]*maxlength="20"/);
  assert.match(html, /id="kh-prof-pass-length-err"/);
  assert.match(html, /id="kh-prof-pass-match-err"/);
  assert.match(html, /id="kh-prof-pass-submit-btn"[^>]*\bdisabled\b/);

  const bootstrapCode = fs.readFileSync(path.join(__dirname, "..", "js", "app-bootstrap.js"), "utf8");
  assert.match(bootstrapCode, /Password updated successfully\. Logging out\.\.\./);
  assert.match(bootstrapCode, /kh-prof-pass-form[\s\S]*clearRemoteActiveSessionIfOwner[\s\S]*wipeAllBrowserSessionAndCache[\s\S]*window\.location\.replace\(PAGE_ROUTES\.login\)/);
});

test("Change Password fields render eye toggle buttons and toggle between password and text", () => {
  const { renderInlineProfileSection } = loadProfileHelpers({
    session: { id: "u1", username: "owner", name: "Owner", role: "admin" },
    users: [],
    profileSubPage: "changePassword",
    profileFormError: null,
  });
  const html = renderInlineProfileSection();
  assert.match(html, /id="kh-prof-pass1-eye"[^>]*data-toggle-pass-vis="kh-prof-pass1"/);
  assert.match(html, /id="kh-prof-pass2-eye"[^>]*data-toggle-pass-vis="kh-prof-pass2"/);

  const code = fs.readFileSync(path.join(__dirname, "..", "js", "page-profile.js"), "utf8");
  const makeEl = (initialType) => {
    const attrs = { "aria-pressed": "false", "aria-label": "Show password" };
    return {
      type: initialType,
      innerHTML: "",
      setAttribute(k, v) { attrs[k] = v; },
      getAttribute(k) { return attrs[k]; },
    };
  };
  const pass1 = makeEl("password");
  const btn1 = makeEl("");
  const pass2 = makeEl("password");
  const btn2 = makeEl("");
  const els = { "kh-prof-pass1": pass1, "kh-prof-pass2": pass2 };
  let iconCalls = 0;
  const ctx = vm.createContext({
    window: {},
    document: { getElementById: (id) => els[id] || null, querySelector: () => null },
    state: {},
    esc: (v) => String(v ?? ""),
    iconHtml: (name) => `<svg data-icon="${name}"></svg>`,
    refreshIcons: () => { iconCalls += 1; },
    getWorkspaceProps: () => [],
    getWorkspaceFlats: () => [],
    console,
  });
  vm.runInContext(code, ctx);

  assert.equal(ctx.toggleChangePasswordVisibility("kh-prof-pass1", btn1), true);
  assert.equal(pass1.type, "text");
  assert.equal(btn1.getAttribute("aria-pressed"), "true");
  assert.equal(btn1.getAttribute("aria-label"), "Hide password");
  assert.match(btn1.innerHTML, /data-icon="eye-off"/);

  assert.equal(ctx.toggleChangePasswordVisibility("kh-prof-pass1", btn1), false);
  assert.equal(pass1.type, "password");
  assert.equal(btn1.getAttribute("aria-pressed"), "false");
  assert.equal(btn1.getAttribute("aria-label"), "Show password");
  assert.match(btn1.innerHTML, /data-icon="eye"/);
  assert.equal(pass2.type, "password");
  assert.equal(iconCalls, 2);

  assert.equal(ctx.toggleChangePasswordVisibility("kh-prof-pass2", btn2), true);
  assert.equal(pass2.type, "text");
  assert.match(btn2.innerHTML, /data-icon="eye-off"/);
});

test("renderEditUserModal removes Username input while keeping User ID, Role, and read-only Full Name, Email ID, and Password", () => {
  const code = fs.readFileSync(path.join(__dirname, "..", "js", "page-profile.js"), "utf8");
  const ctx = vm.createContext({
    window: {},
    document: { getElementById: () => null },
    state: {
      editingUser: {
        id: "usr_1",
        userId: "MGR-1001",
        name: "Rohan Das",
        email: "rohan@example.com",
        password: "password123",
        role: "manager",
      },
    },
    esc: (v) => String(v ?? ""),
    iconHtml: (name) => `<svg data-icon="${name}"></svg>`,
    getResolvedTheme: () => "dark",
    getWorkspaceProps: () => [],
    getWorkspaceFlats: () => [],
    normalizeRolePermissions: () => ({}),
    buildDefaultRolePermissions: () => ({}),
    SITE4_PERMISSION_MODULES: [],
    console,
  });
  vm.runInContext(code, ctx);
  const modalHtml = ctx.renderEditUserModal();
  assert.doesNotMatch(modalHtml, /kh-eu-username|edit-user-username|<label[^>]*>\s*Username\s*<\/label>/i);
  assert.match(modalHtml, /id="kh-eu-userid"/);
  assert.match(modalHtml, /id="kh-eu-role"/);
  assert.match(modalHtml, /id="kh-eu-name"/);
  assert.match(modalHtml, /id="kh-eu-email"/);
  assert.match(modalHtml, /id="kh-eu-password"/);
});

test("Register User cards display only Email ID without @username", () => {
  const code = fs.readFileSync(path.join(__dirname, "..", "js", "page-profile.js"), "utf8");
  const ctx = vm.createContext({
    window: {},
    document: { getElementById: () => null },
    state: {
      session: { id: "adm_1", username: "owner", email: "owner@example.com", role: "admin" },
      users: [
        {
          id: "adm_1",
          userId: "ADM-1001",
          name: "Owner",
          username: "owner",
          email: "owner@example.com",
          role: "admin",
          isBlocked: false,
        },
        {
          id: "adm_2",
          userId: "ADM-1002",
          name: "No Email Admin",
          username: "noemail.admin",
          email: "",
          role: "admin",
          isBlocked: false,
        },
      ],
      registerRoleFilter: "admin",
      registerUserSearch: "",
      workspace: { properties: [], flats: [] },
    },
    esc: (v) => String(v ?? ""),
    iconHtml: (name) => `<svg data-icon="${name}"></svg>`,
    isSameUserAccount: (s, u) => s && u && s.id === u.id,
    sortPropertiesByName: () => [],
    getWorkspaceProps: () => [],
    getWorkspaceFlats: () => [],
    SITE4_PERMISSION_MODULES: [],
    console,
  });
  vm.runInContext(code, ctx);
  const html = ctx.renderSettingsTabContent("registerUser", { fromProfile: true });
  assert.doesNotMatch(html, /@owner|@noemail\.admin/);
  assert.match(html, />owner@example\.com<\/div>/);
});

test("Create User form renders Email ID * (#kh-cu-user) allowing plain IDs without @", () => {
  const profileCode = fs.readFileSync(path.join(__dirname, "..", "js", "page-profile.js"), "utf8");
  const utilsCode = fs.readFileSync(path.join(__dirname, "..", "js", "utils.js"), "utf8");
  const configCode = fs.readFileSync(path.join(__dirname, "..", "js", "config.js"), "utf8");
  const bootstrapCode = fs.readFileSync(path.join(__dirname, "..", "js", "app-bootstrap.js"), "utf8");

  const loc = { pathname: "/profile.html", search: "" };
  const ctx = vm.createContext({
    window: { location: loc },
    location: loc,
    document: { getElementById: () => null },
    state: {
      users: [],
      createUserRole: "admin",
      createUserError: null,
      workspace: { properties: [], flats: [] },
    },
    esc: (v) => String(v ?? ""),
    iconHtml: (name) => `<svg data-icon="${name}"></svg>`,
    sortPropertiesByName: () => [],
    isRenterCreateUserRole: (r) => String(r || "").toLowerCase() === "renter",
    generateNextUserId: () => "ADM-1001",
    ROLE_PREFIX_MAP: { admin: "ADM", renter: "RNT", manager: "MGR", viewer: "VWR" },
    VALID_ROLES: new Set(["admin", "renter", "manager", "viewer"]),
    getWorkspaceProps: () => [],
    getWorkspaceFlats: () => [],
    SITE4_PERMISSION_MODULES: [],
    console,
  });
  vm.runInContext(configCode, ctx);
  vm.runInContext(utilsCode, ctx);
  vm.runInContext(profileCode, ctx);

  const html = ctx.renderSettingsTabContent("createUser", { fromProfile: true });
  assert.match(html, /<label[^>]*for="kh-cu-user"[^>]*>Email ID \*<\/label>/);
  assert.match(html, /<input id="kh-cu-user"[^>]*type="text"[^>]*inputmode="email"/);
  assert.doesNotMatch(html, />Username \*</);

  const plainNumericId = ctx.validateCreateUserInput({
    name: "Amit Verma",
    email: "115",
    password: "password123",
    role: "renter",
  });
  assert.equal(plainNumericId.valid, true);

  const plainTextId = ctx.validateCreateUserInput({
    name: "Amit Verma",
    email: "amit.301",
    password: "password123",
    role: "admin",
  });
  assert.equal(plainTextId.valid, true);

  const spacedId = ctx.validateCreateUserInput({
    name: "Amit Verma",
    email: "bad id",
    password: "password123",
    role: "admin",
  });
  assert.equal(spacedId.valid, false);
  assert.match(spacedId.errors.email, /spaces/i);

  const emptyEmail = ctx.validateCreateUserInput({
    name: "Amit Verma",
    email: "",
    password: "password123",
    role: "admin",
  });
  assert.equal(emptyEmail.valid, false);
  assert.match(emptyEmail.errors.email, /Email ID is required/i);

  const validEmail = ctx.validateCreateUserInput({
    name: "Amit Verma",
    email: "Amit.301@Gmail.com",
    password: "password123",
    role: "admin",
  });
  assert.equal(validEmail.valid, true);

  assert.match(bootstrapCode, /const emailId = \(document\.getElementById\("kh-cu-user"\)\?\.value \|\| ""\)\.trim\(\)\.toLowerCase\(\);/);
  assert.match(bootstrapCode, /isEmailTaken\(fullActivePool, emailId\)/);
  assert.match(bootstrapCode, /email:\s*emailId \|\| matched\?\.email \|\| ""/);
});

