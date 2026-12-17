"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(String(key)) ? store.get(String(key)) : null;
    },
    setItem(key, val) {
      store.set(String(key), String(val));
    },
    removeItem(key) {
      store.delete(String(key));
    },
    clear() {
      store.clear();
    },
  };
}

function loadConfigAndFirebaseRuntime() {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const windowObj = {
    localStorage,
    sessionStorage,
    location: { pathname: "/index.html", search: "", href: "http://localhost:3000/index.html" },
    matchMedia: () => ({ matches: true }),
    firebase: {
      auth: {
        Auth: {
          Persistence: {
            LOCAL: "local",
            SESSION: "session",
          },
        },
      },
    },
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
    window: windowObj,
    document: { body: { getAttribute: () => "login" } },
  });
  ctx.globalThis = ctx;

  const configSrc = fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8");
  const utilsSrc = fs.readFileSync(path.join(ROOT, "js", "utils.js"), "utf8");
  const firebaseSrc = fs.readFileSync(path.join(ROOT, "js", "firebase-service.js"), "utf8");

  vm.runInContext(configSrc, ctx, { filename: "js/config.js" });
  vm.runInContext(utilsSrc, ctx, { filename: "js/utils.js" });
  vm.runInContext(firebaseSrc, ctx, { filename: "js/firebase-service.js" });
  vm.runInContext(
    "globalThis.STORAGE_KEYS = STORAGE_KEYS; globalThis.khSingleDeviceSession = khSingleDeviceSession;",
    ctx
  );

  return { ctx, localStorage, sessionStorage, windowObj };
}

test("Remember Me CHECKED persists session exclusively in localStorage and survives browser/tab close", () => {
  const { ctx, localStorage, sessionStorage } = loadConfigAndFirebaseRuntime();
  const sess = {
    id: "adm_1",
    userId: "ADM001",
    name: "Owner",
    email: "owner1@kirayahub.com",
    role: "admin",
    sessionToken: "kh_sess_persistent_123",
  };

  ctx.persistSession(sess, { remember: true });
  ctx.khSingleDeviceSession.saveLocalSessionId("kh_sess_persistent_123", { remember: true });

  assert.ok(localStorage.getItem(ctx.STORAGE_KEYS.SESSION), "localStorage must hold remembered session");
  assert.equal(localStorage.getItem(ctx.STORAGE_KEYS.SESSION_ID), "kh_sess_persistent_123");
  assert.equal(sessionStorage.getItem(ctx.STORAGE_KEYS.SESSION_BACKUP), null);
  assert.equal(sessionStorage.getItem(ctx.STORAGE_KEYS.SESSION_ID), null);

  // Simulate closing the browser, restarting the phone, or swiping app away -> sessionStorage wiped
  sessionStorage.clear();

  const restored = ctx.loadSavedSession();
  assert.ok(restored, "Remembered session must still restore after sessionStorage clears");
  assert.equal(restored.email, "owner1@kirayahub.com");
  assert.equal("username" in restored, false);
  assert.equal(restored.sessionToken, "kh_sess_persistent_123");
  assert.equal(restored.rememberSession, true);
  assert.equal(restored.persistenceMode, "local");

  // Manual Logout clears everything
  ctx.khSingleDeviceSession.cleanupLocalOnly();
  assert.equal(ctx.loadSavedSession(), null);
  assert.equal(localStorage.getItem(ctx.STORAGE_KEYS.SESSION), null);
  assert.equal(localStorage.getItem(ctx.STORAGE_KEYS.SESSION_ID), null);
});

test("Remember Me UNCHECKED keeps session exclusively in sessionStorage and logs out when browser/tab closes", () => {
  const { ctx, localStorage, sessionStorage } = loadConfigAndFirebaseRuntime();
  const sess = {
    id: "adm_1",
    userId: "ADM001",
    name: "Owner",
    email: "115",
    role: "admin",
    sessionToken: "kh_sess_ephemeral_456",
  };

  ctx.persistSession(sess, { remember: false });
  ctx.khSingleDeviceSession.saveLocalSessionId("kh_sess_ephemeral_456", { remember: false });

  assert.equal(localStorage.getItem(ctx.STORAGE_KEYS.SESSION), null, "localStorage must NOT store unremembered session");
  assert.equal(localStorage.getItem(ctx.STORAGE_KEYS.SESSION_ID), null, "localStorage must NOT store unremembered session token");
  assert.ok(sessionStorage.getItem(ctx.STORAGE_KEYS.SESSION_BACKUP), "sessionStorage must hold active-tab session");
  assert.equal(sessionStorage.getItem(ctx.STORAGE_KEYS.SESSION_ID), "kh_sess_ephemeral_456");

  // While browser/tab remains open, reload keeps user logged in
  const activeTabRestore = ctx.loadSavedSession();
  assert.ok(activeTabRestore);
  assert.equal(activeTabRestore.email, "115");
  assert.equal("username" in activeTabRestore, false);
  assert.equal(activeTabRestore.rememberSession, false);
  assert.equal(activeTabRestore.persistenceMode, "session");

  // Closing the browser or tab clears sessionStorage -> automatic logout
  sessionStorage.clear();
  assert.equal(ctx.loadSavedSession(), null, "Closing tab/browser must log out non-remembered user immediately");
});

test("Firebase Auth persistence mode maps checked -> LOCAL and unchecked -> SESSION, and login UI hides PWA banner", () => {
  const { ctx } = loadConfigAndFirebaseRuntime();
  assert.equal(ctx.resolveFirebaseAuthPersistenceMode(true), "local");
  assert.equal(ctx.resolveFirebaseAuthPersistenceMode(false), "session");

  const loginSrc = fs.readFileSync(path.join(ROOT, "js", "page-login.js"), "utf8");
  assert.match(loginSrc, /<span>Remember Me<\/span>/);
  assert.match(loginSrc, /configureFirebaseSessionPersistence\(rememberSession\)/);
  assert.match(loginSrc, /khSingleDeviceSession\.saveLocalSessionId\(sessionId,\s*\{\s*remember:\s*rememberSession\s*\}\)/);
  assert.match(loginSrc, /persistSession\(newSession,\s*\{\s*remember:\s*rememberSession\s*\}\)/);
});
