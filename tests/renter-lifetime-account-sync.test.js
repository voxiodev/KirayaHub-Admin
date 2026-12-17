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

function loadRuntime(extraState = {}, extraCtx = {}) {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const windowObj = {
    localStorage,
    sessionStorage,
    location: { pathname: "/flat.html", search: "", href: "http://localhost:3000/flat.html" },
    matchMedia: () => ({ matches: true }),
    addEventListener: () => {},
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
    Promise,
    setTimeout,
    clearTimeout,
    Intl,
    crypto: { randomUUID: () => "test-uuid-0001" },
    window: windowObj,
    document: {
      body: { getAttribute: () => "flat" },
      getElementById: () => null,
      addEventListener: () => {},
    },
    esc: (v) =>
      String(v ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;"),
    iconHtml: (name) => `<svg data-icon="${name}"></svg>`,
    getResolvedTheme: () => "dark",
    getWorkspaceProps: () => [],
    getWorkspaceFlats: () => [],
    sortPropertiesByName: (arr) => arr || [],
    SITE4_PERMISSION_MODULES: [],
    ...extraCtx,
  });
  ctx.globalThis = ctx;

  vm.runInContext(fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8"), ctx, { filename: "js/config.js" });
  vm.runInContext("globalThis.state = state;", ctx);
  Object.assign(ctx.state, extraState);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js", "utils.js"), "utf8"), ctx, { filename: "js/utils.js" });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js", "firebase-service.js"), "utf8"), ctx, {
    filename: "js/firebase-service.js",
  });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js", "page-profile.js"), "utf8"), ctx, {
    filename: "js/page-profile.js",
  });
  return { ctx, localStorage, sessionStorage };
}

test("Rule 1 & 2: planRenterProfileAccountSync creates account ONCE with Unique ID->Email, Renter Name->Full Name, Mobile->Password, and NO username", () => {
  const { ctx } = loadRuntime();

  const plan = ctx.planRenterProfileAccountSync({
    uniqueId: "115",
    renterName: "Ramesh Kumar",
    mobileNumber: "+91 9876543210",
    aadhaarNumber: "123456789012",
    propertyName: "Sunrise Residency",
    flatName: "Flat 101",
    existingUsers: [],
    createdUniqueIdsHistory: [],
  });

  assert.equal(plan.action, "create");
  assert.equal(plan.payload.email, "115");
  assert.equal(plan.payload.name, "Ramesh Kumar");
  assert.equal(plan.payload.password, "9876543210");
  assert.equal(plan.payload.uniqueId, "115");
  assert.equal(plan.payload.role, "renter");
  assert.equal("username" in plan.payload, false);
});

test("Rule 1 & 4: Once created, editing Renter Profile NEVER duplicates or overwrites the User Account (even after deletion)", () => {
  const { ctx } = loadRuntime();

  // Case A: Account currently exists -> must skip, never overwrite name/mobile/email/password
  const existingAccount = {
    id: "doc_115",
    userId: "RNT-1001",
    uniqueId: "115",
    renterId: "115",
    email: "manual.email@gmail.com",
    name: "Manual Edited Name",
    password: "CustomPassword99",
    role: "renter",
  };
  const planWhenExists = ctx.planRenterProfileAccountSync({
    uniqueId: "115",
    renterName: "Profile Changed Name",
    mobileNumber: "9998887776",
    existingUsers: [existingAccount],
    createdUniqueIdsHistory: [],
  });
  assert.equal(planWhenExists.action, "skip");
  assert.equal(planWhenExists.reason, "already_exists");

  // Case B: Account was created in the past and later deleted -> lifetime ledger blocks re-creation forever
  const planWhenCreatedBefore = ctx.planRenterProfileAccountSync({
    uniqueId: "115",
    renterName: "Ramesh Kumar",
    mobileNumber: "9876543210",
    existingUsers: [],
    createdUniqueIdsHistory: ["115"],
  });
  assert.equal(planWhenCreatedBefore.action, "skip");
  assert.equal(planWhenCreatedBefore.reason, "already_created_previously");

  // Case C: Lifetime ledger stored in DELETED_USER_RECORDS archival storage also blocks re-creation
  ctx.markUniqueIdAutoAccountCreated("116");
  const planFromLocalLedger = ctx.planRenterProfileAccountSync({
    uniqueId: "116",
    renterName: "Suresh Verma",
    mobileNumber: "9123456789",
    existingUsers: [],
  });
  assert.equal(planFromLocalLedger.action, "skip");
  assert.equal(planFromLocalLedger.reason, "already_created_previously");
});

test("Rule 4: syncRenterReturnOrRenewalToFirebaseAccount does NOT overwrite mobile, name, email, or password", async () => {
  const { ctx } = loadRuntime();
  let updatePayload = null;
  ctx.fetchFirebaseUsers = async () => [
    {
      id: "doc_115",
      userId: "RNT-1001",
      uniqueId: "115",
      renterId: "115",
      name: "Manual Account Name",
      email: "115",
      mobile: "9876543210",
      password: "ManuallyChangedPass",
      role: "renter",
    },
  ];
  ctx.updateFirebaseUser = async (_id, updates) => {
    updatePayload = updates;
    return true;
  };

  await ctx.syncRenterReturnOrRenewalToFirebaseAccount({
    uniqueId: "115",
    name: "New Profile Name",
    mobile: "7776665554",
    aadhaar: "999988887777",
    propertyName: "Tower B",
    flatName: "202",
  });

  assert.ok(updatePayload, "Expected property/flat scope update");
  assert.equal("name" in updatePayload, false);
  assert.equal("email" in updatePayload, false);
  assert.equal("password" in updatePayload, false);
  assert.equal("mobile" in updatePayload, false);
  assert.equal("phone" in updatePayload, false);
  assert.equal("aadhaar" in updatePayload, false);
});

test("Rule 2 & 3: Create User ID lookup auto-fills Unique ID -> Email ID, Name -> Full Name, Mobile -> Password and accepts non-@ IDs", () => {
  const els = new Map();
  const makeEl = (id, value = "") => {
    const obj = { id, value };
    els.set(id, obj);
    return obj;
  };
  makeEl("kh-cu-uniqueid", "115");
  makeEl("kh-cu-name", "");
  makeEl("kh-cu-user", "");
  makeEl("kh-cu-pass", "");
  makeEl("kh-cu-prop", "");
  makeEl("kh-cu-flat", "");
  makeEl("kh-cu-error", "").innerHTML = "";
  const statusEl = { id: "kh-cu-uniqueid-status", innerHTML: "" };
  els.set("kh-cu-uniqueid-status", statusEl);

  const { ctx } = loadRuntime(
    {
      users: [],
      createUserRole: "renter",
      workspace: {
        properties: [{ id: "prop_1", name: "Oak Residency" }],
        flats: [
          {
            id: "flat_1",
            propertyId: "prop_1",
            flatName: "101",
            uniqueId: "115",
            renterId: "115",
            renterName: "Kiran Patel",
            mobile: "+91 9822011223",
            renterStatus: "Active",
          },
        ],
        renterHistory: [],
      },
    },
    {
      document: {
        body: { getAttribute: () => "profile" },
        getElementById: (id) => els.get(id) || null,
        addEventListener: () => {},
      },
    }
  );

  ctx.applyCreateUserUniqueIdLookup("115");

  assert.equal(els.get("kh-cu-user").value, "115");
  assert.equal(els.get("kh-cu-name").value, "Kiran Patel");
  assert.equal(els.get("kh-cu-pass").value, "9822011223");
  assert.equal(els.get("kh-cu-prop").value, "Oak Residency");
  assert.equal(els.get("kh-cu-flat").value, "101");

  const validation = ctx.validateCreateUserInput({
    name: els.get("kh-cu-name").value,
    email: els.get("kh-cu-user").value,
    password: els.get("kh-cu-pass").value,
    role: "renter",
  });
  assert.equal(validation.valid, true);
});

test("Rule 6: Active HTML, CSS, and JS codebase contains zero remaining username references", () => {
  const dirs = ["css", "js"];
  const htmlFiles = fs.readdirSync(ROOT).filter((f) => f.endsWith(".html"));
  const files = [
    ...htmlFiles.map((f) => path.join(ROOT, f)),
    ...dirs.flatMap((d) =>
      fs
        .readdirSync(path.join(ROOT, d))
        .filter((f) => /\.(css|js)$/.test(f))
        .map((f) => path.join(ROOT, d, f))
    ),
  ];

  const leftovers = [];
  for (const filePath of files) {
    const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (/delete parsed\.username;/i.test(line)) return; // legacy localStorage cleanup only
      if (/username/i.test(line)) {
        leftovers.push(`${path.relative(ROOT, filePath)}:${idx + 1}: ${line.trim()}`);
      }
    });
  }

  assert.deepEqual(leftovers, []);
});
