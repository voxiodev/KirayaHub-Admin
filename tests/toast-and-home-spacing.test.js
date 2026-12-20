"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function makeFakeTimerEnv() {
  let nextId = 1;
  const timers = new Map();
  return {
    timers,
    setTimeout(fn, ms) {
      const id = nextId++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
  };
}

test("renderPropertyAndFlatView reduces top padding so property cards sit tightly under the header", () => {
  const pageHomeSrc = fs.readFileSync(path.join(__dirname, "..", "js", "page-home.js"), "utf8");
  const ctx = vm.createContext({
    console,
    window: {},
    document: { addEventListener: () => {} },
    sortPropertiesByName: (arr) => arr,
    getFlatStatusSummary: () => ({ isDue: false, visualStatus: "vacant", isOccupied: false, latestReceiptMonth: "-" }),
    esc: (v) => String(v ?? ""),
    iconHtml: () => "",
    state: {
      searchQuery: "",
      selectedPropertyId: null,
      workspace: {
        properties: [
          { id: "p1", name: "Barbigha", address: "Barbigha", upiId: "a@upi" },
          { id: "p2", name: "Patna", address: "Patna", upiId: "b@upi" },
        ],
        flats: [],
        bills: [],
        renterHistory: [],
      },
    },
  });
  vm.runInContext(pageHomeSrc, ctx);
  const html = ctx.renderPropertyAndFlatView();
  assert.match(html, /class="mx-auto max-w-\[1440px\] px-4 sm:px-6 pt-1 pb-6/);
  assert.doesNotMatch(html, /py-6 space-y-7/);
});

test("showToast renders top-right floating card, fades out before 3s, and clears at 3000ms", () => {
  const layoutSrc = fs.readFileSync(path.join(__dirname, "..", "js", "layout-shared.js"), "utf8");
  const timerEnv = makeFakeTimerEnv();
  const toastEl = {
    attrs: { "data-toast-id": "1" },
    classes: new Set(),
    getAttribute(k) { return this.attrs[k] || null; },
    classList: {
      add(c) { toastEl.classes.add(c); },
      toggle(c, on) { if (on) toastEl.classes.add(c); else toastEl.classes.delete(c); },
    },
  };
  const hostEl = {
    innerHTML: "",
    querySelector() {
      return hostEl.innerHTML ? toastEl : null;
    },
  };
  const ctx = vm.createContext({
    console,
    Math,
    Number,
    String,
    Boolean,
    setTimeout: timerEnv.setTimeout,
    clearTimeout: timerEnv.clearTimeout,
    window: {},
    document: {
      getElementById: (id) => (id === "kh-toast-host" ? hostEl : null),
      querySelector: (sel) => (sel.includes("side-toast") && hostEl.innerHTML ? toastEl : null),
    },
    esc: (v) => String(v ?? ""),
    iconHtml: () => "<svg></svg>",
    refreshIcons: () => {},
    state: { toast: null, toastLeaving: false, toastTimer: null, toastFadeTimer: null, toastId: 0 },
  });
  vm.runInContext(layoutSrc, ctx);

  ctx.showToast("Saved successfully");
  assert.match(hostEl.innerHTML, /data-testid="side-toast"/);
  assert.match(hostEl.innerHTML, /class="kh-floating-toast\s*"/);
  assert.doesNotMatch(hostEl.innerHTML, /\bbottom-/);

  const scheduled = Array.from(timerEnv.timers.values());
  assert.equal(scheduled.length, 2);
  const fadeJob = scheduled.find((j) => j.ms < 3000);
  const clearJob = scheduled.find((j) => j.ms === 3000);
  assert.ok(fadeJob, "expected smooth fade-out timer before 3000ms");
  assert.ok(clearJob, "expected auto-dismiss timer at exactly 3000ms");

  fadeJob.fn();
  assert.equal(ctx.state.toastLeaving, true);
  assert.equal(toastEl.classes.has("is-leaving"), true);

  clearJob.fn();
  assert.equal(ctx.state.toast, null);
  assert.equal(hostEl.innerHTML, "");
});

test("showLoginToast renders top-right floating card with 3s fade-out and removal", () => {
  const loginSrc = fs.readFileSync(path.join(__dirname, "..", "js", "page-login.js"), "utf8").split("async function bootstrapLogin")[0];
  const timerEnv = makeFakeTimerEnv();
  const toastEl = { classes: new Set(), classList: { add(c) { toastEl.classes.add(c); } } };
  const hostEl = { innerHTML: "" };
  const ctx = vm.createContext({
    console,
    setTimeout: timerEnv.setTimeout,
    clearTimeout: timerEnv.clearTimeout,
    window: {},
    document: {
      addEventListener: () => {},
      getElementById: (id) => (id === "kh-toast-host" ? hostEl : null),
      querySelector: (sel) => (sel.includes("login-toast") && hostEl.innerHTML ? toastEl : null),
    },
    esc: (v) => String(v ?? ""),
    iconHtml: () => "<svg></svg>",
    refreshIcons: () => {},
  });
  vm.runInContext(loginSrc, ctx);

  ctx.showLoginToast("Password reset sent");
  assert.match(hostEl.innerHTML, /data-testid="login-toast"/);
  assert.match(hostEl.innerHTML, /class="kh-floating-toast"/);
  assert.doesNotMatch(hostEl.innerHTML, /\bbottom-/);

  const scheduled = Array.from(timerEnv.timers.values());
  const fadeJob = scheduled.find((j) => j.ms < 3000);
  const clearJob = scheduled.find((j) => j.ms === 3000);
  assert.ok(fadeJob);
  assert.ok(clearJob);

  fadeJob.fn();
  assert.equal(toastEl.classes.has("is-leaving"), true);

  clearJob.fn();
  assert.equal(hostEl.innerHTML, "");
});

test("styles.css configures top-right suspended toast card and tight home header gap", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "css", "styles.css"), "utf8");
  assert.match(css, /\.kh-floating-toast\s*\{[\s\S]*?position:\s*fixed;[\s\S]*?top:\s*calc\(14px \+ env\(safe-area-inset-top\)\);[\s\S]*?right:\s*14px;[\s\S]*?bottom:\s*auto !important;[\s\S]*?border-radius:\s*16px;/);
  assert.match(css, /\.kh-floating-toast\.is-leaving\s*\{[\s\S]*?opacity:\s*0 !important;/);
  assert.match(css, /\.kh-home-shell\s+\.kh-floating-header-wrap\s*\{[\s\S]*?padding-bottom:\s*2px;/);
  assert.match(css, /\.kh-home-shell\s*>\s*main#kh-main-content\s*\{[\s\S]*?padding-top:\s*2px;/);
});

test("header global search dropdown stays hidden when search text is empty and opens only when text is entered", () => {
  const layoutSrc = fs.readFileSync(path.join(__dirname, "..", "js", "layout-shared.js"), "utf8");
  const bootSrc = fs.readFileSync(path.join(__dirname, "..", "js", "app-bootstrap.js"), "utf8");
  const ctx = vm.createContext({
    console,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    window: {},
    document: {},
    esc: (v) => String(v ?? ""),
    iconHtml: () => "",
    formatINR: (n) => String(n ?? 0),
    getPrivateChatTotalUnread: () => 0,
    getCurrentPageName: () => "home",
    KIRAYAHUB_DESKTOP_NAV_ITEMS: [],
    buildGlobalSearchDirectory: () => [{ key: "k1", status: "Active", renterName: "Ravi", phone: "9999999999", propertyName: "Sunrise", flatName: "101", balance: 0 }],
    filterGlobalSearchDirectory: (entries, q) => entries.filter((e) => e.renterName.toLowerCase().includes(String(q || "").toLowerCase())),
    state: {
      currentPage: "home",
      searchOpen: true,
      searchQuery: "",
      adminPanel: {},
      workspace: { properties: [], flats: [], renterHistory: [], bills: [] },
    },
  });
  vm.runInContext(layoutSrc, ctx);

  // 1. Search opened with empty text -> dropdown slot must stay empty
  const emptyHeaderHtml = ctx.renderTopHeader({ profit: 0, loss: 0 });
  assert.match(emptyHeaderHtml, /id="kh-global-search-dropdown-slot"><\/div>/);
  assert.equal(ctx.renderGlobalSearchDropdownHtml(), "");

  // 2. Typing text into searchQuery -> dropdown renders results
  ctx.state.searchQuery = "Ravi";
  const filledHeaderHtml = ctx.renderTopHeader({ profit: 0, loss: 0 });
  assert.match(filledHeaderHtml, /id="kh-global-search-dropdown"/);
  assert.match(filledHeaderHtml, /Search Results \(1\)/);

  // 3. Typing handler in app-bootstrap also clears dropdown slot when query becomes blank
  assert.match(bootSrc, /dropSlot\.innerHTML = String\(state\.searchQuery \|\| ""\)\.trim\(\) \? renderGlobalSearchDropdownHtml\(\) : ""/);
});

