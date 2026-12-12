const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadUtilsContext() {
  const utilsPath = path.join(__dirname, "..", "js", "utils.js");
  const src = fs.readFileSync(utilsPath, "utf8");
  const context = {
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
    RegExp,
    Error,
    Intl,
    URL,
    IST_OFFSET_MS: 5.5 * 60 * 60 * 1000,
    IST_TIMEZONE: "Asia/Kolkata",
    CSS: { escape: (s) => String(s) },
  };
  vm.createContext(context);
  vm.runInContext(src, context, { filename: "js/utils.js" });
  return context;
}

test("buildRenderViewKey builds deterministic keys per page and active tab", () => {
  const ctx = loadUtilsContext();
  assert.equal(ctx.buildRenderViewKey({ page: "home" }), "home");
  assert.equal(
    ctx.buildRenderViewKey({ page: "flat", selectedFlatId: "f1", flatActiveTab: "renterHistory" }),
    "flat:f1:renterHistory"
  );
  assert.equal(
    ctx.buildRenderViewKey({ page: "alerts", inlineViewMode: "alerts", alertsTab: "utr" }),
    "alerts:utr"
  );
  assert.equal(
    ctx.buildRenderViewKey({
      page: "alerts",
      inlineViewMode: "alerts",
      alertsTab: "media",
      alertsMediaSubTab: "history",
    }),
    "alerts:media:history"
  );
  assert.equal(
    ctx.buildRenderViewKey({
      page: "land",
      inlineViewMode: "land",
      landTab: "land",
      landSubTab: "partner",
    }),
    "land:land:partner"
  );
  assert.equal(
    ctx.buildRenderViewKey({
      page: "profile",
      inlineViewMode: "profile",
      profileSubPage: "registerUser",
    }),
    "profile:registerUser"
  );
});

test("shouldPreserveScrollForRender preserves same-view updates and scrolled initial hydrations", () => {
  const ctx = loadUtilsContext();
  assert.equal(ctx.shouldPreserveScrollForRender("flat:f1:renterHistory", "flat:f1:renterHistory"), true);
  assert.equal(ctx.shouldPreserveScrollForRender("alerts:utr", "alerts:utr"), true);
  assert.equal(ctx.shouldPreserveScrollForRender("flat:f1:renterHistory", "flat:f1:history"), false);
  assert.equal(ctx.shouldPreserveScrollForRender("alerts:utr", "alerts:tickets"), false);
  assert.equal(
    ctx.shouldPreserveScrollForRender("", "home", { currentScrollY: 840, currentPanelScrollTop: 0 }),
    true
  );
  assert.equal(
    ctx.shouldPreserveScrollForRender("", "alerts:utr", { currentScrollY: 0, currentPanelScrollTop: 420 }),
    true
  );
  assert.equal(
    ctx.shouldPreserveScrollForRender("", "home", { currentScrollY: 0, currentPanelScrollTop: 0 }),
    false
  );
});

test("computeLockedScrollTarget locks exact scroll position at bottom and across content changes", () => {
  const ctx = loadUtilsContext();
  // Exact lock when page height stays the same
  assert.equal(ctx.computeLockedScrollTarget({ savedTop: 1450, maxScroll: 1450 }), 1450);
  // Exact lock when new data grows page below viewport (does not yank up or down)
  assert.equal(ctx.computeLockedScrollTarget({ savedTop: 1450, maxScroll: 2100 }), 1450);
  // Smooth clamp to new bottom when content shrinks (never jumps to 0)
  assert.equal(ctx.computeLockedScrollTarget({ savedTop: 1450, maxScroll: 1120 }), 1120);
  // Safe bounds on invalid/negative inputs
  assert.equal(ctx.computeLockedScrollTarget({ savedTop: -20, maxScroll: 800 }), 0);
  assert.equal(ctx.computeLockedScrollTarget({ savedTop: 300, maxScroll: -10 }), 0);
});

test("captureNestedScrollPositions and restoreNestedScrollPositions preserve nested scrollers", () => {
  const ctx = loadUtilsContext();
  const makeEl = ({ id = "", testId = "", scrollTop = 0, scrollLeft = 0, scrollHeight = 1000, clientHeight = 300, scrollWidth = 900, clientWidth = 400 }) => ({
    id,
    scrollTop,
    scrollLeft,
    scrollHeight,
    clientHeight,
    scrollWidth,
    clientWidth,
    style: { scrollBehavior: "smooth" },
    classList: { contains: () => false },
    getAttribute(attr) {
      if (attr === "data-testid") return testId || null;
      if (attr === "data-scroll-preserve-key") return null;
      return null;
    },
  });

  const beforePropBar = makeEl({ id: "kh-property-scroll-bar", scrollLeft: 260 });
  const beforeModalList = makeEl({ testId: "shift-vacant-list", scrollTop: 380 });
  const beforeRoot = {
    querySelectorAll: () => [beforePropBar, beforeModalList],
  };

  const snap = ctx.captureNestedScrollPositions(beforeRoot);
  assert.deepEqual(JSON.parse(JSON.stringify(snap)), {
    "id:kh-property-scroll-bar": { scrollTop: 0, scrollLeft: 260 },
    "testid:shift-vacant-list": { scrollTop: 380, scrollLeft: 0 },
  });

  const afterPropBar = makeEl({ id: "kh-property-scroll-bar", scrollLeft: 0 });
  const afterModalList = makeEl({ testId: "shift-vacant-list", scrollTop: 0 });
  ctx.document = {
    getElementById: (id) => (id === "kh-property-scroll-bar" ? afterPropBar : null),
  };
  const afterRoot = {
    querySelector: (sel) => (sel === '[data-testid="shift-vacant-list"]' ? afterModalList : null),
  };

  ctx.restoreNestedScrollPositions(afterRoot, snap);
  assert.equal(afterPropBar.scrollLeft, 260);
  assert.equal(afterModalList.scrollTop, 380);
});

test("hasSerializedDataChanged prevents redundant re-renders when background payloads are identical", () => {
  const ctx = loadUtilsContext();
  const initial = { properties: [{ id: "p1", name: "Alpha" }], flats: [{ id: "f1", rent: 10000 }] };
  const snap = ctx.serializeForChangeCheck(initial);
  assert.equal(
    ctx.hasSerializedDataChanged(snap, { properties: [{ id: "p1", name: "Alpha" }], flats: [{ id: "f1", rent: 10000 }] }),
    false
  );
  assert.equal(
    ctx.hasSerializedDataChanged(snap, { properties: [{ id: "p1", name: "Alpha" }], flats: [{ id: "f1", rent: 12000 }] }),
    true
  );
});

test("focusElementWithoutScroll passes preventScroll: true", () => {
  const ctx = loadUtilsContext();
  let receivedOpts = null;
  ctx.focusElementWithoutScroll({
    focus(opts) {
      receivedOpts = opts;
    },
  });
  assert.deepEqual(JSON.parse(JSON.stringify(receivedOpts)), { preventScroll: true });
});

test("styles.css and layout-shared.js enforce instant scroll-lock without scroll-anchoring drift", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "css", "styles.css"), "utf8");
  assert.match(css, /html\s*\{[^}]*scroll-behavior:\s*auto;[^}]*overflow-anchor:\s*none;/s);
  assert.match(css, /\.kh-inline-panel-body\s*\{[^}]*scroll-behavior:\s*auto;[^}]*overflow-anchor:\s*none;/s);

  const layoutJs = fs.readFileSync(path.join(__dirname, "..", "js", "layout-shared.js"), "utf8");
  assert.match(layoutJs, /function startPostRenderScrollLock/);
  assert.match(layoutJs, /root\.style\.minHeight\s*=\s*`\$\{minLockHeight\}px`/);
  assert.match(layoutJs, /behavior:\s*"instant"/);
  assert.match(layoutJs, /addEventListener\("wheel",\s*onUserScrollIntent/);
});

test("kh-property-scroll-bar smoothly maps vertical mouse wheel up/down to horizontal left/right scrolling without scroll-snap interference", () => {
  const pageHomeSrc = fs.readFileSync(path.join(__dirname, "..", "js", "page-home.js"), "utf8");
  const listeners = new Map();
  let rafQueue = [];
  let nextRafId = 1;
  const propBar = {
    id: "kh-property-scroll-bar",
    isConnected: true,
    dataset: {},
    scrollLeft: 0,
    scrollWidth: 1400,
    clientWidth: 600,
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
  };
  const win = {
    requestAnimationFrame(fn) {
      const id = nextRafId++;
      rafQueue.push({ id, fn });
      return id;
    },
    cancelAnimationFrame(id) {
      rafQueue = rafQueue.filter((item) => item.id !== id);
    },
  };
  const ctx = vm.createContext({
    console,
    Math,
    window: win,
    document: {
      addEventListener: () => {},
      getElementById: (id) => (id === "kh-property-scroll-bar" ? propBar : null),
    },
    sortPropertiesByName: (arr) => arr,
    getFlatStatusSummary: () => ({ isDue: false, visualStatus: "vacant", isOccupied: false, latestReceiptMonth: "-" }),
    esc: (v) => String(v ?? ""),
    iconHtml: () => "",
    state: {
      searchQuery: "",
      selectedPropertyId: null,
      workspace: {
        properties: [
          { id: "p1", name: "A", address: "Addr 1", upiId: "a@upi" },
          { id: "p2", name: "B", address: "Addr 2", upiId: "b@upi" },
        ],
        flats: [],
        bills: [],
        renterHistory: [],
      },
    },
  });
  vm.runInContext(pageHomeSrc, ctx);

  // Markup must omit snap-x / snap-start so smooth wheel glide is never jerked by scroll snapping
  const html = ctx.renderPropertyAndFlatView();
  assert.match(html, /id="kh-property-scroll-bar"[^>]*overflow-x-auto/);
  assert.doesNotMatch(html, /id="kh-property-scroll-bar"[^>]*snap-x/);

  // Pure target helper tests (pixel mode, line mode, clamping, horizontal pass-through)
  assert.deepEqual(
    JSON.parse(JSON.stringify(ctx.computePropertyBarWheelTarget({ currentTarget: 0, maxScroll: 800, deltaY: 100, deltaX: 0, deltaMode: 0 }))),
    { shouldHandle: true, nextTarget: 115 }
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(ctx.computePropertyBarWheelTarget({ currentTarget: 200, maxScroll: 800, deltaY: -3, deltaX: 0, deltaMode: 1 }))),
    { shouldHandle: true, nextTarget: 89.6 }
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(ctx.computePropertyBarWheelTarget({ currentTarget: 50, maxScroll: 800, deltaY: 0, deltaX: 80, deltaMode: 0 }))),
    { shouldHandle: false, nextTarget: 50 }
  );

  // Attach smooth wheel handler and verify wheel down moves right smoothly across frames, wheel up moves left smoothly
  win.afterPageRender();
  const onWheel = listeners.get("wheel");
  assert.equal(typeof onWheel, "function");

  let prevented = false;
  onWheel({ deltaY: 200, deltaX: 0, deltaMode: 0, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(propBar.scrollLeft, 0, "Should ease smoothly across animation frames instead of jumping immediately");

  // Step 1 frame (16.67ms): moves partially toward target (230)
  const firstFrame = rafQueue.shift();
  assert.ok(firstFrame);
  firstFrame.fn(16.667);
  assert.ok(propBar.scrollLeft > 0 && propBar.scrollLeft < 230, `Expected intermediate smooth position, got ${propBar.scrollLeft}`);

  // Run remaining animation frames to settle at 230
  let ts = 33.334;
  for (let i = 0; i < 80 && rafQueue.length > 0; i += 1) {
    const job = rafQueue.shift();
    job.fn(ts);
    ts += 16.667;
  }
  assert.equal(Math.round(propBar.scrollLeft), 230);

  // Scroll wheel UP (negative deltaY) -> glides smoothly LEFT back toward 0
  let preventedUp = false;
  onWheel({ deltaY: -200, deltaX: 0, deltaMode: 0, preventDefault() { preventedUp = true; } });
  assert.equal(preventedUp, true);
  const upFrame1 = rafQueue.shift();
  assert.ok(upFrame1);
  upFrame1.fn(ts);
  assert.ok(propBar.scrollLeft < 230 && propBar.scrollLeft > 0, `Expected smooth leftward step, got ${propBar.scrollLeft}`);
  for (let i = 0; i < 80 && rafQueue.length > 0; i += 1) {
    ts += 16.667;
    const job = rafQueue.shift();
    job.fn(ts);
  }
  assert.equal(Math.round(propBar.scrollLeft), 0);
});

