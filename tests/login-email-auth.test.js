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

test("evaluateAdminLogin authenticates admin using case-insensitive Email ID and password", () => {
  const ctx = loadAuthAndLoginContext();
  const accounts = [
    {
      id: "adm_1",
      userId: "ADM-1001",
      name: "Abhishek Ranjan",
      username: "abhishek.admin",
      email: "ranjanabhishek21104@gmail.com",
      password: "SecretPassword1",
      role: "admin",
      isBlocked: false,
    },
    {
      id: "rnt_1",
      userId: "RNT-1001",
      name: "Renter User",
      username: "renter.one",
      email: "renter@gmail.com",
      password: "SecretPassword1",
      role: "renter",
      isBlocked: false,
    },
  ];

  const okRes = ctx.evaluateAdminLogin(accounts, "  RanjanAbhishek21104@Gmail.com ", "SecretPassword1");
  assert.equal(okRes.allowed, true);
  assert.equal(okRes.account.username, "abhishek.admin");
  assert.equal(okRes.account.email, "ranjanabhishek21104@gmail.com");

  const usernameOnlyRes = ctx.evaluateAdminLogin(accounts, "abhishek.admin", "SecretPassword1");
  assert.equal(usernameOnlyRes.allowed, false);
  assert.match(usernameOnlyRes.error, /valid Email ID/i);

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

test("renderLoginScreen renders Email ID label and email input on #kh-username", () => {
  const ctx = loadAuthAndLoginContext();
  const html = ctx.renderLoginScreen();

  assert.match(html, /<label[^>]*for="kh-username"[^>]*>\s*Email ID\s*<\/label>/);
  assert.match(html, /<input[\s\S]*?id="kh-username"[\s\S]*?type="email"[\s\S]*?autocomplete="email"[\s\S]*?placeholder="Enter your email ID"/);
  assert.doesNotMatch(html, /Enter your admin username/i);
  assert.doesNotMatch(html, /<label[^>]*for="kh-username"[^>]*>\s*Username\s*<\/label>/);
});

test("handleLogin looks up user by email and blocks sign-in for non-email or wrong email", async () => {
  const ctx = loadAuthAndLoginContext();
  let queriedEmail = null;
  ctx.lookupFirebaseUserByEmail = async (email) => {
    queriedEmail = email;
    return [
      {
        id: "adm_remote",
        userId: "ADM-1002",
        name: "Remote Admin",
        username: "remote.admin",
        email: "admin@kirayahub.com",
        password: "MyPassword123",
        role: "admin",
        isBlocked: false,
      },
    ];
  };
  ctx.fetchFirebaseUsers = async () => [];

  const nonEmailRes = await ctx.handleLogin("remote.admin", "MyPassword123", false);
  assert.equal(nonEmailRes.ok, false);
  assert.match(nonEmailRes.error, /valid Email ID/i);

  const wrongPassRes = await ctx.handleLogin("admin@kirayahub.com", "wrong", false);
  assert.equal(queriedEmail, "admin@kirayahub.com");
  assert.equal(wrongPassRes.ok, false);
  assert.equal(wrongPassRes.error, "Invalid Credentials");
});
