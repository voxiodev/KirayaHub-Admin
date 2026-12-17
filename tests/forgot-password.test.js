"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const nodeCrypto = require("node:crypto");

const ROOT = path.join(__dirname, "..");

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(k) {
      return store.has(String(k)) ? store.get(String(k)) : null;
    },
    setItem(k, v) {
      store.set(String(k), String(v));
    },
    removeItem(k) {
      store.delete(String(k));
    },
    clear() {
      store.clear();
    },
  };
}

function createFakeFirestore(initialCollections = {}) {
  const collections = new Map();
  for (const [colName, docsObj] of Object.entries(initialCollections)) {
    const colMap = new Map();
    for (const [docId, data] of Object.entries(docsObj || {})) {
      colMap.set(docId, { ...data });
    }
    collections.set(colName, colMap);
  }

  function ensureCol(colName) {
    if (!collections.has(colName)) collections.set(colName, new Map());
    return collections.get(colName);
  }

  const db = {
    collection(colName) {
      return {
        __colName: colName,
        async get() {
          const colMap = ensureCol(colName);
          const docs = Array.from(colMap.entries()).map(([id, data]) => ({
            id,
            data: () => ({ ...data }),
          }));
          return {
            empty: docs.length === 0,
            docs,
            forEach(fn) {
              docs.forEach(fn);
            },
          };
        },
        doc(docId) {
          return {
            __colName: colName,
            __docId: docId,
            async get() {
              const colMap = ensureCol(colName);
              const exists = colMap.has(docId);
              const val = exists ? { ...colMap.get(docId) } : undefined;
              return {
                id: docId,
                exists: () => exists,
                data: () => val,
              };
            },
            async set(data, options) {
              const colMap = ensureCol(colName);
              if (options && options.merge && colMap.has(docId)) {
                colMap.set(docId, { ...colMap.get(docId), ...data });
              } else {
                colMap.set(docId, { ...data });
              }
            },
            async delete() {
              const colMap = ensureCol(colName);
              colMap.delete(docId);
            },
          };
        },
      };
    },
  };

  return {
    db,
    getDocData(colName, docId) {
      const col = collections.get(colName);
      return col && col.has(docId) ? { ...col.get(docId) } : null;
    },
    getAllDocs(colName) {
      const col = collections.get(colName);
      if (!col) return {};
      const out = {};
      for (const [k, v] of col.entries()) out[k] = { ...v };
      return out;
    },
  };
}

function loadRuntime() {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const windowObj = {
    localStorage,
    sessionStorage,
    location: { pathname: "/index.html", search: "", href: "http://localhost:3000/index.html" },
    matchMedia: () => ({ matches: true }),
    crypto: nodeCrypto.webcrypto,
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
    window: windowObj,
    document: { body: { getAttribute: () => "login" } },
  });
  ctx.globalThis = ctx;

  vm.runInContext(fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8"), ctx, { filename: "js/config.js" });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js", "utils.js"), "utf8"), ctx, { filename: "js/utils.js" });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js", "firebase-service.js"), "utf8"), ctx, {
    filename: "js/firebase-service.js",
  });
  vm.runInContext(
    `globalThis.FIREBASE_COLLECTIONS = FIREBASE_COLLECTIONS;
     globalThis.FORGOT_PASSWORD_APPS_SCRIPT_URL = FORGOT_PASSWORD_APPS_SCRIPT_URL;
     globalThis.FORGOT_PASSWORD_RESET_BASE_URL = FORGOT_PASSWORD_RESET_BASE_URL;`,
    ctx
  );

  return ctx;
}

test("Email verification checks both users and admins collections case-insensitively and returns exact not-found error", async () => {
  const ctx = loadRuntime();
  const fsMock = createFakeFirestore({
    users: {
      user_doc_1: { email: "Renter.One@Gmail.com", password: "secret" },
    },
    admins: {
      admin_doc_9: { email: "PrimaryAdmin@Gmail.COM", password: "secret" },
    },
  });

  const userMatch = await ctx.findRecoveryAccountByEmailInFirestore("  renter.one@gmail.com ", { db: fsMock.db });
  assert.equal(userMatch.found, true);
  assert.equal(userMatch.collectionName, "users");
  assert.equal(userMatch.docId, "user_doc_1");
  assert.equal(userMatch.email, "renter.one@gmail.com");

  const adminMatch = await ctx.findRecoveryAccountByEmailInFirestore("primaryadmin@gmail.com", { db: fsMock.db });
  assert.equal(adminMatch.found, true);
  assert.equal(adminMatch.collectionName, "admins");
  assert.equal(adminMatch.docId, "admin_doc_9");
  assert.equal(adminMatch.email, "primaryadmin@gmail.com");

  const missing = await ctx.findRecoveryAccountByEmailInFirestore("nobody@gmail.com", { db: fsMock.db });
  assert.equal(missing.found, false);
  assert.equal(missing.error, "Email not found in our records.");
});

test("Daily OTP limit enforces 5/day per Gmail independently and resets on a new YYYY-MM-DD date", async () => {
  const ctx = loadRuntime();
  const fsMock = createFakeFirestore({
    users: {
      u1: { email: "alice@gmail.com", password: "pw1" },
    },
    admins: {
      a1: { email: "bob@gmail.com", password: "pw2" },
    },
  });

  const fetchCalls = [];
  const fakeFetch = async (url, init) => {
    fetchCalls.push({ url, init, body: JSON.parse(init.body) });
    return { ok: true };
  };

  let nowMs = new Date(2026, 4, 10, 10, 0, 0).getTime(); // 2026-05-10 local
  const deps = {
    db: fsMock.db,
    fetchFn: fakeFetch,
    nowFn: () => nowMs,
    appsScriptUrl: "https://script.google.com/macros/s/test-deploy/exec",
  };

  for (let i = 1; i <= 5; i += 1) {
    const res = await ctx.requestPasswordRecoveryOtp("Alice@Gmail.com", deps);
    assert.equal(res.ok, true, `Attempt ${i} should succeed`);
    assert.equal(res.dailyCount, i);
    const limitKey = ctx.sanitizeEmailForFirestoreDocId("alice@gmail.com");
    const limitDoc = fsMock.getDocData("otp_limits", limitKey);
    assert.equal(limitDoc.date, "2026-05-10");
    assert.equal(limitDoc.count, i);
  }

  // 6th attempt on same day for alice@gmail.com must be blocked with exact error
  const blocked = await ctx.requestPasswordRecoveryOtp("alice@gmail.com", deps);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error, "Daily limit of 5 OTPs reached for this Gmail. Try again tomorrow.");
  assert.equal(fetchCalls.length, 5, "Blocked 6th attempt must not call Apps Script");

  // bob@gmail.com has its own independent 5/day limit
  const bobRes = await ctx.requestPasswordRecoveryOtp("bob@gmail.com", deps);
  assert.equal(bobRes.ok, true);
  assert.equal(bobRes.collectionName, "admins");
  assert.equal(bobRes.docId, "a1");
  assert.equal(bobRes.dailyCount, 1);

  // Next day resets alice@gmail.com count to 1
  nowMs = new Date(2026, 4, 11, 9, 0, 0).getTime(); // 2026-05-11 local
  const nextDayRes = await ctx.requestPasswordRecoveryOtp("alice@gmail.com", deps);
  assert.equal(nextDayRes.ok, true);
  assert.equal(nextDayRes.dailyCount, 1);
  const nextDayLimitDoc = fsMock.getDocData("otp_limits", ctx.sanitizeEmailForFirestoreDocId("alice@gmail.com"));
  assert.equal(nextDayLimitDoc.date, "2026-05-11");
  assert.equal(nextDayLimitDoc.count, 1);
});

test("Full OTP send -> verify -> delete OTP -> 15-min reset_tokens doc -> Apps Script link POST flow", async () => {
  const ctx = loadRuntime();
  const fsMock = createFakeFirestore({
    admins: {
      admin_42: { email: "Owner@Gmail.com", password: "old" },
    },
  });

  const fetchCalls = [];
  const fakeFetch = async (url, init) => {
    fetchCalls.push({ url, init, parsedBody: JSON.parse(init.body) });
    return { ok: true };
  };

  let nowMs = 1770000000000;
  const deps = {
    db: fsMock.db,
    fetchFn: fakeFetch,
    nowFn: () => nowMs,
    appsScriptUrl: "https://script.google.com/macros/s/mailer/exec",
  };

  // Step 1-3: Send 6-digit OTP
  const sendRes = await ctx.requestPasswordRecoveryOtp("OWNER@GMAIL.COM", deps);
  assert.equal(sendRes.ok, true);
  assert.equal(sendRes.email, "owner@gmail.com");
  assert.equal(sendRes.collectionName, "admins");
  assert.equal(sendRes.docId, "admin_42");
  assert.equal(sendRes.expiresAt, nowMs + 5 * 60 * 1000);

  const key = ctx.sanitizeEmailForFirestoreDocId("owner@gmail.com");
  const savedOtpDoc = fsMock.getDocData("password_otps", key);
  assert.ok(savedOtpDoc, "password_otps doc must exist");
  assert.match(savedOtpDoc.otp, /^\d{6}$/, "OTP must be a 6-digit string");
  assert.equal(savedOtpDoc.expiresAt, nowMs + 5 * 60 * 1000);
  assert.equal(savedOtpDoc.collectionName, "admins");
  assert.equal(savedOtpDoc.docId, "admin_42");

  // Verify Apps Script OTP POST payload and mode: 'no-cors'
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0].url, "https://script.google.com/macros/s/mailer/exec");
  assert.equal(fetchCalls[0].init.method, "POST");
  assert.equal(fetchCalls[0].init.mode, "no-cors");
  assert.deepEqual(fetchCalls[0].parsedBody, {
    type: "otp",
    email: "owner@gmail.com",
    otp: savedOtpDoc.otp,
  });

  // Wrong OTP must fail and preserve OTP record
  const wrongOtp = savedOtpDoc.otp === "123456" ? "654321" : "123456";
  const wrongRes = await ctx.verifyPasswordRecoveryOtpAndSendLink("owner@gmail.com", wrongOtp, deps);
  assert.equal(wrongRes.ok, false);
  assert.ok(fsMock.getDocData("password_otps", key), "Failed OTP attempt must not consume record prematurely");

  // Expired OTP must fail (now > expiresAt)
  const expiredRes = await ctx.verifyPasswordRecoveryOtpAndSendLink("owner@gmail.com", savedOtpDoc.otp, {
    ...deps,
    nowFn: () => nowMs + 5 * 60 * 1000 + 1,
  });
  assert.equal(expiredRes.ok, false);
  assert.equal(expiredRes.reason, "expired");

  // Valid OTP right at boundary (now === expiresAt) must succeed
  const verifyNow = nowMs + 5 * 60 * 1000;
  const verifyRes = await ctx.verifyPasswordRecoveryOtpAndSendLink("owner@gmail.com", savedOtpDoc.otp, {
    ...deps,
    nowFn: () => verifyNow,
  });
  assert.equal(verifyRes.ok, true);
  assert.equal(
    verifyRes.message,
    "OTP verified! A password reset link valid for 15 minutes has been sent to your Gmail."
  );

  // OTP record must be deleted from password_otps
  assert.equal(fsMock.getDocData("password_otps", key), null, "OTP record must be deleted after verification");

  // Token must be saved as doc ID in reset_tokens with collectionName, docId, and 15-min expiresAt
  assert.ok(verifyRes.token && verifyRes.token.length >= 32, "Reset token must be high-entropy random string");
  const tokenDoc = fsMock.getDocData("reset_tokens", verifyRes.token);
  assert.deepEqual(tokenDoc, {
    collectionName: "admins",
    docId: "admin_42",
    expiresAt: verifyNow + 15 * 60 * 1000,
  });

  // Apps Script Link POST payload and URL format
  const expectedResetLink = `https://voxiodev.github.io/KirayaHub-Forget-Password/?token=${verifyRes.token}&email=${encodeURIComponent("owner@gmail.com")}`;
  assert.equal(verifyRes.link, expectedResetLink);
  assert.equal(fetchCalls.length, 2);
  assert.equal(fetchCalls[1].init.method, "POST");
  assert.equal(fetchCalls[1].init.mode, "no-cors");
  assert.deepEqual(fetchCalls[1].parsedBody, {
    type: "link",
    email: "owner@gmail.com",
    link: expectedResetLink,
  });

  // Replay attempt with same OTP must fail since OTP was deleted
  const replayRes = await ctx.verifyPasswordRecoveryOtpAndSendLink("owner@gmail.com", savedOtpDoc.otp, {
    ...deps,
    nowFn: () => verifyNow,
  });
  assert.equal(replayRes.ok, false);
});

test("Email Firestore document key sanitization prevents path traversal and invalid segments", () => {
  const ctx = loadRuntime();
  const key = ctx.sanitizeEmailForFirestoreDocId("  User+Tag/../../evil@Gmail.com  ");
  assert.equal(key.includes("/"), false);
  assert.equal(key.includes(".."), false);
  assert.match(key, /^[a-z0-9_-]+$/);
});

test("Email lookup matches capitalized Email and emailAddress fields in Firestore", async () => {
  const ctx = loadRuntime();
  const fsMock = createFakeFirestore({
    users: { u_cap: { Email: "Cap.User@Gmail.com", password: "pw" } },
    admins: { a_addr: { emailAddress: "Admin.Addr@Gmail.com", password: "pw" } },
  });

  const u = await ctx.findRecoveryAccountByEmailInFirestore("cap.user@gmail.com", { db: fsMock.db });
  assert.equal(u.found, true);
  assert.equal(u.collectionName, "users");
  assert.equal(u.docId, "u_cap");

  const a = await ctx.findRecoveryAccountByEmailInFirestore("admin.addr@gmail.com", { db: fsMock.db });
  assert.equal(a.found, true);
  assert.equal(a.collectionName, "admins");
  assert.equal(a.docId, "a_addr");
});

test("Apps Script Code_ec6f7155.gs doPost handles type: 'otp' and type: 'link' via MailApp.sendEmail", () => {
  const sentEmails = [];
  const gsCtx = vm.createContext({
    MailApp: {
      sendEmail(opts) {
        sentEmails.push(opts);
      },
    },
    ContentService: {
      MimeType: { JSON: "application/json" },
      createTextOutput(text) {
        return {
          text,
          setMimeType() {
            return { getContent: () => text };
          },
        };
      },
    },
    JSON,
    String,
    RegExp,
    Number,
    Date,
    Math,
    Object,
    Array,
  });

  const gsSrc = fs.readFileSync(path.join(ROOT, "public", "assets", "aistudio", "Code_ec6f7155.gs"), "utf8");
  vm.runInContext(gsSrc, gsCtx, { filename: "Code_ec6f7155.gs" });

  const otpOut = gsCtx.doPost({
    postData: {
      type: "text/plain",
      contents: JSON.stringify({ type: "otp", email: "user@gmail.com", otp: "482910" }),
    },
  });
  assert.deepEqual(JSON.parse(otpOut.getContent()), { ok: true, type: "otp", email: "user@gmail.com" });
  assert.equal(sentEmails.length, 1);
  assert.equal(sentEmails[0].to, "user@gmail.com");
  assert.match(sentEmails[0].subject, /482910/);
  assert.match(sentEmails[0].htmlBody, /482910/);

  const linkUrl = "https://voxiodev.github.io/KirayaHub-Forget-Password/?token=abc123def456&email=user%40gmail.com";
  const linkOut = gsCtx.doPost({
    postData: {
      type: "text/plain",
      contents: JSON.stringify({ type: "link", email: "user@gmail.com", link: linkUrl }),
    },
  });
  assert.deepEqual(JSON.parse(linkOut.getContent()), { ok: true, type: "link", email: "user@gmail.com" });
  assert.equal(sentEmails.length, 2);
  assert.equal(sentEmails[1].to, "user@gmail.com");
  assert.match(sentEmails[1].body, /KirayaHub-Forget-Password\/\?token=abc123def456&email=user%40gmail\.com/);
  assert.match(sentEmails[1].htmlBody, /KirayaHub-Forget-Password\/\?token=abc123def456&amp;email=user%40gmail\.com/);

  // Even if caller passed bare Site 5 URL without query params, Apps Script appends ?email=<encoded>
  const bareOut = gsCtx.doPost({
    postData: {
      type: "text/plain",
      contents: JSON.stringify({
        type: "link",
        email: "Test+User@Gmail.com",
        link: "https://voxiodev.github.io/KirayaHub-Forget-Password/",
      }),
    },
  });
  assert.deepEqual(JSON.parse(bareOut.getContent()), { ok: true, type: "link", email: "test+user@gmail.com" });
  assert.equal(sentEmails.length, 3);
  assert.match(sentEmails[2].body, /KirayaHub-Forget-Password\/\?email=test%2Buser%40gmail\.com/);
});

test("buildPasswordResetLink encodes email parameter cleanly with token or bare base URL", () => {
  const ctx = loadRuntime();
  assert.equal(
    ctx.buildPasswordResetLink("tok_1", "https://voxiodev.github.io/KirayaHub-Forget-Password/", "User+1@Gmail.com"),
    "https://voxiodev.github.io/KirayaHub-Forget-Password/?token=tok_1&email=user%2B1%40gmail.com"
  );
  assert.equal(
    ctx.buildPasswordResetLink("", "https://your-site-5-url.com", "ranjanabhishek21104@gmail.com"),
    "https://your-site-5-url.com/?email=ranjanabhishek21104%40gmail.com"
  );
});

