"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadAuthAndLoginContext() {
  const ROOT = path.resolve(__dirname, "..");
  const configCode = fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8");
  const utilsCode = fs.readFileSync(path.join(ROOT, "js", "utils.js"), "utf8");
  const loginCode = fs.readFileSync(path.join(ROOT, "js", "page-login.js"), "utf8");

  const storageMock = () => {
    const map = new Map();
    return {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: (k) => map.delete(k),
      clear: () => map.clear(),
    };
  };

  const windowObj = {
    location: { pathname: "/index.html", search: "", replace: () => {} },
    localStorage: storageMock(),
    sessionStorage: storageMock(),
    innerWidth: 1440,
    matchMedia: () => ({ matches: true, addEventListener: () => {} }),
  };

  const ctx = vm.createContext({
    window: windowObj,
    document: {
      readyState: "complete",
      body: { getAttribute: () => "login", style: {} },
      getElementById: () => null,
      addEventListener: () => {},
    },
    navigator: { userAgent: "node-test" },
    Intl,
    URLSearchParams,
    crypto: { randomUUID: () => "test-uuid-1234" },
    console,
    setTimeout,
    clearTimeout,
    fetchFirebaseUsers: async (fallback) => fallback || [],
    lookupFirebaseUserByEmail: async () => [],
    configureFirebaseSessionPersistence: async () => {},
    getFirebaseAuth: () => null,
    purgeFirebaseLoginLogs: async () => {},
    reloadFirebaseAuthAndVerifyToken: async () => ({ valid: true }),
    signOutFirebaseAuth: async () => {},
    khSingleDeviceSession: {
      isKicked: () => false,
      unsubscribe: () => {},
      clearKickedFlag: () => {},
      cleanupLocalOnly: () => {},
      createSessionId: () => "sess_test_1",
      saveLocalSessionId: () => {},
      writeRemoteActiveSession: async () => {},
      attachListener: () => {},
      fetchRemoteActiveSessionId: async () => null,
    },
  });

  ctx.window.window = windowObj;
  vm.runInContext(configCode, ctx);
  vm.runInContext(utilsCode, ctx);
  vm.runInContext(loginCode, ctx);
  return ctx;
}

test("evaluateAdminLogin authenticates admin using case-insensitive Email ID or plain ID (without @) and password", () => {
  const ctx = loadAuthAndLoginContext();
  const accounts = [
    {
      id: "adm_1",
      userId: "ADM-1001",
      name: "Abhishek Ranjan",
      email: "ranjanabhishek21104@gmail.com",
      password: "SecretPassword1",
      role: "admin",
      isBlocked: false,
    },
    {
      id: "adm_plain",
      userId: "ADM-1009",
      name: "Plain Admin",
      email: "115",
      password: "SecretPassword1",
      role: "admin",
      isBlocked: false,
    },
    {
      id: "rnt_1",
      userId: "RNT-1001",
      name: "Renter User",
      email: "renter@gmail.com",
      password: "SecretPassword1",
      role: "renter",
      isBlocked: false,
    },
  ];

  const okRes = ctx.evaluateAdminLogin(accounts, "  RanjanAbhishek21104@Gmail.com ", "SecretPassword1");
  assert.equal(okRes.allowed, true);
  assert.equal(okRes.account.email, "ranjanabhishek21104@gmail.com");

  const plainIdOkRes = ctx.evaluateAdminLogin(accounts, "115", "SecretPassword1");
  assert.equal(plainIdOkRes.allowed, true);
  assert.equal(plainIdOkRes.account.id, "adm_plain");

  const spaceEmailRes = ctx.evaluateAdminLogin(accounts, "bad id", "SecretPassword1");
  assert.equal(spaceEmailRes.allowed, false);
  assert.match(spaceEmailRes.error, /Please enter a valid Email ID/i);

  const badPassRes = ctx.evaluateAdminLogin(accounts, "ranjanabhishek21104@gmail.com", "WrongPass");
  assert.equal(badPassRes.allowed, false);
  assert.equal(badPassRes.error, "Invalid Credentials");

  const renterRes = ctx.evaluateAdminLogin(accounts, "renter@gmail.com", "SecretPassword1");
  assert.equal(renterRes.allowed, false);
  assert.equal(renterRes.error, "Invalid Credentials");

  const blockedRes = ctx.evaluateAdminLogin(
    [{ ...accounts[0], isBlocked: true }],
    "ranjanabhishek21104@gmail.com",
    "SecretPassword1"
  );
  assert.equal(blockedRes.allowed, false);
  assert.equal(blockedRes.blocked, true);
  assert.equal(blockedRes.error, "Your account is blocked.");
});

test("renderLoginScreen renders Email ID label and non-@ text/email input on #kh-login-email", () => {
  const ctx = loadAuthAndLoginContext();
  const html = ctx.renderLoginScreen();

  assert.match(html, /<label[^>]*for="kh-login-email"[^>]*>\s*Email ID\s*<\/label>/);
  assert.match(html, /<input[\s\S]*?id="kh-login-email"[\s\S]*?type="text"[\s\S]*?inputmode="email"[\s\S]*?autocomplete="email"/);
  assert.doesNotMatch(html, /kh-username/i);
  assert.doesNotMatch(html, />Username<\/label>/i);
});

test("handleLogin looks up user by Email ID or plain ID without @", async () => {
  const ctx = loadAuthAndLoginContext();
  let queriedEmail = null;
  ctx.lookupFirebaseUserByEmail = async (email) => {
    queriedEmail = email;
    return [
      {
        id: "adm_remote",
        userId: "ADM-1002",
        name: "Remote Admin",
        email: "115",
        password: "MyPassword123",
        role: "admin",
        isBlocked: false,
      },
    ];
  };
  ctx.fetchFirebaseUsers = async () => [];

  const blankRes = await ctx.handleLogin("", "MyPassword123", false);
  assert.equal(blankRes.ok, false);
  assert.equal(blankRes.error, "Invalid Credentials");

  const wrongPassRes = await ctx.handleLogin("115", "wrong", false);
  assert.equal(queriedEmail, "115");
  assert.equal(wrongPassRes.ok, false);
  assert.equal(wrongPassRes.error, "Invalid Credentials");
});
