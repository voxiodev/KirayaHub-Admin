"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadPageFlatContext() {
  const ctx = {
    console,
    Math,
    Date,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    RegExp,
    JSON,
    Intl,
    URL,
    window: {},
    IST_TIMEZONE: "Asia/Kolkata",
    IST_OFFSET_MS: 19800000,
    MONTH_KEY_RE: /^(\d{4})-(0[1-9]|1[0-2])$/,
    DATE_RE: /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/,
    EMPTY_WORKSPACE: {
      properties: [],
      flats: [],
      bills: [],
      renterHistory: [],
      expenses: [],
      messages: [],
      notifications: [],
      usedUniqueIds: [],
      usedUniqueIdRecords: [],
    },
    EMPTY_RESET_CHECKLIST: { fan: 0, light: 0, ac: 0, geyser: 0, keys: 0 },
    STORAGE_KEYS: { LOCAL_CONTACT_SETTINGS: "kh_contact_settings" },
    loadLocalFallback: (_k, defVal) => defVal,
    iconHtml: () => "",
    resolveRenterAvatarUrl: (u) => u || "",
    sumSplitInstallments: (arr) => (arr || []).reduce((s, i) => s + (Number(i.amount) || 0), 0),
    state: {
      workspace: { properties: [], flats: [], bills: [], renterHistory: [] },
      calcDraft: null,
      editingBill: null,
      calcEditingBaseRent: false,
      calcElecRateEditable: false,
      calcPngRateEditable: false,
      calcWaterRateEditable: false,
      calcElecPrevEditable: false,
      calcPngPrevEditable: false,
      calcWaterPrevEditable: false,
      calcPendingPrev: { elec: 0, png: 0, water: 0 },
      calcSplitModalOpen: false,
      monthPrevOverrides: {},
      monthCalcOverrides: {},
      landFd: {},
      adminPanel: { reminderDraft: {} },
    },
    loadFlatUtilityRates: () => ({ explicit: false, elec: 0, png: 0, water: 0 }),
    loadFlatRentSchedule: () => [],
  };
  vm.createContext(ctx);
  const utilsSrc = fs.readFileSync(path.join(__dirname, "..", "js", "utils.js"), "utf8");
  const pageFlatSrc = fs.readFileSync(path.join(__dirname, "..", "js", "page-flat.js"), "utf8");
  vm.runInContext(utilsSrc, ctx, { filename: "js/utils.js" });
  vm.runInContext(pageFlatSrc, ctx, { filename: "js/page-flat.js" });
  return ctx;
}

function getTagByTestId(html, testId) {
  const re = new RegExp(`<(?:input|select|textarea|button|div|form|span)\\b[^>]*data-testid="${testId}"[^>]*>`);
  const match = html.match(re);
  return match ? match[0] : "";
}

function hasDisabledAttr(tag) {
  const withoutClass = tag.replace(/\sclass="[^"]*"/g, "");
  return /\sdisabled(?:\s|=|>|\/)/i.test(withoutClass);
}

const PROPERTY = { id: "prop_1", name: "Sunrise Residency" };

const VACANT_FLAT = {
  id: "flat_vac",
  propertyId: "prop_1",
  flatName: "Flat 102",
  renterName: "",
  renterStatus: "Vacant",
  uniqueId: "",
  rentAmount: 12000,
  electricityFixedRate: 10,
  pngFixedRate: 40,
  waterFixedRate: 20,
};

const ACTIVE_FLAT = {
  id: "flat_act",
  propertyId: "prop_1",
  flatName: "Flat 101",
  renterName: "Amit Sharma",
  renterStatus: "Active",
  uniqueId: "KH-9001",
  rentAmount: 15000,
  electricityFixedRate: 10,
  pngFixedRate: 40,
  waterFixedRate: 20,
};

const OLD_BILL = {
  id: "bill_old_1",
  flatId: "flat_vac",
  propertyId: "prop_1",
  flatName: "Flat 102",
  renterName: "Former Tenant",
  uniqueId: "KH-7001",
  billingMonthKey: "2025-11",
  billingMonth: "November 2025",
  billingDate: "2025-11-05",
  baseRent: 12000,
  electricity: { prevReading: 100, currentReading: 150, units: 50, ratePerUnit: 10, additionalCharge: 0, charge: 500 },
  pngGas: { prevReading: 10, currentReading: 15, units: 5, ratePerUnit: 40, additionalCharge: 0, charge: 200 },
  water: { prevReading: 20, currentReading: 22, units: 2, ratePerUnit: 20, additionalCharge: 0, charge: 40 },
  grandTotalBilled: 12740,
  totalAmountPaid: 12740,
  closingBalance: 0,
  paymentDate: "2025-11-06",
  paymentMode: "UPI",
  notes: "Settled",
};

const ALL_CALC_CARDS = [
  "calc-billing-card",
  "calc-meter-card-elec",
  "calc-meter-card-png",
  "calc-meter-card-water",
  "calc-additional-card",
  "calc-carry-card",
  "calc-payment-card",
  "calc-grand-card",
];

const LOCKABLE_CONTROLS = [
  "calc-billing-date-input",
  "calc-curr-input-elec",
  "calc-add-input-elec",
  "calc-curr-input-png",
  "calc-add-input-png",
  "calc-curr-input-water",
  "calc-add-input-water",
  "calc-auto-late-fee-btn",
  "calc-custom-charge-name-input",
  "calc-custom-charge-type-select",
  "calc-custom-charge-amount-input",
  "calc-late-fee-input",
  "calc-open-split-btn",
  "calc-total-paid-input",
  "calc-payment-date-input",
  "calc-payment-mode-select",
  "payment-proof-upload-input",
  "calc-notes-input",
  "save-generate-bill-btn",
];

test("Vacant flat on new month locks all 8 calculation cards and prevents creating a new receipt", () => {
  const ctx = loadPageFlatContext();
  ctx.state.workspace.flats = [VACANT_FLAT];
  ctx.state.workspace.bills = [OLD_BILL];
  ctx.state.editingBill = null;
  ctx.state.calcDraft = ctx.buildFreshCalcDraftForUnbilledMonth(VACANT_FLAT, [OLD_BILL], "2026-12");

  assert.equal(ctx.isCalcDraftReadOnlyLocked(), true);

  const html = ctx.renderTabCalculation(PROPERTY, VACANT_FLAT, [OLD_BILL]);
  const formTag = getTagByTestId(html, "tab-calculation");
  assert.match(formTag, /data-calc-lock-mode="vacant_new_locked"/);
  assert.match(formTag, /data-vacant-new-locked="true"/);

  assert.ok(getTagByTestId(html, "calc-vacant-locked-banner"), "Vacant locked banner should render");
  assert.ok(getTagByTestId(html, "calc-vacant-open-history-btn"), "Open History button should render");

  for (const cardId of ALL_CALC_CARDS) {
    const cardTag = getTagByTestId(html, cardId);
    assert.ok(cardTag, `Card ${cardId} should render`);
    assert.match(cardTag, /data-vacant-locked="true"/, `Card ${cardId} should be marked vacant locked`);
    assert.match(cardTag, /opacity-65/, `Card ${cardId} should appear dimmed`);
  }

  for (const ctrlId of LOCKABLE_CONTROLS) {
    const ctrlTag = getTagByTestId(html, ctrlId);
    assert.ok(ctrlTag, `Control ${ctrlId} should render`);
    assert.equal(hasDisabledAttr(ctrlTag), true, `Control ${ctrlId} should be disabled`);
  }

  for (const key of ["elec", "png", "water"]) {
    assert.ok(getTagByTestId(html, `prev-locked-badge-${key}`), `Prev locked badge for ${key} should render`);
    assert.ok(getTagByTestId(html, `rate-locked-badge-${key}`), `Rate locked badge for ${key} should render`);
    const uploadRe = new RegExp(`<input[^>]*data-meter-upload="${key}"[^>]*>`);
    const uploadTag = (html.match(uploadRe) || [""])[0];
    assert.ok(uploadTag, `Meter upload input for ${key} should render`);
    assert.equal(hasDisabledAttr(uploadTag), true, `Meter upload input for ${key} should be disabled`);
  }

  // Month & Year selectors must stay enabled so user can jump to old saved months
  assert.equal(hasDisabledAttr(getTagByTestId(html, "calc-billing-month-select")), false);
  assert.equal(hasDisabledAttr(getTagByTestId(html, "calc-billing-year-select")), false);

  assert.match(html, /New Receipt Locked \(Vacant Flat\)/);
});

test("Vacant flat viewing an old saved month shows Edit Receipt button in view-only mode", () => {
  const ctx = loadPageFlatContext();
  ctx.state.workspace.flats = [VACANT_FLAT];
  ctx.state.workspace.bills = [OLD_BILL];
  ctx.state.editingBill = null;
  ctx.state.calcDraft = ctx.buildCalcDraftFromSavedBill(VACANT_FLAT, OLD_BILL, "2025-11", false);

  assert.equal(ctx.isCalcDraftReadOnlyLocked(), true);

  const html = ctx.renderTabCalculation(PROPERTY, VACANT_FLAT, [OLD_BILL]);
  const formTag = getTagByTestId(html, "tab-calculation");
  assert.match(formTag, /data-vacant-new-locked="false"/);
  assert.match(formTag, /data-calc-lock-mode="saved_locked"/);

  assert.ok(getTagByTestId(html, "calc-saved-locked-banner"));
  const editBtnTop = getTagByTestId(html, "calc-unlock-edit-btn");
  const editBtnBottom = getTagByTestId(html, "calc-unlock-edit-bottom-btn");
  assert.ok(editBtnTop && !hasDisabledAttr(editBtnTop), "Top Edit Receipt button should be enabled");
  assert.ok(editBtnBottom && !hasDisabledAttr(editBtnBottom), "Bottom Edit Receipt button should be enabled");
});

test("Vacant flat editing an old saved receipt unlocks all controls and allows saving updates", () => {
  const ctx = loadPageFlatContext();
  ctx.state.workspace.flats = [VACANT_FLAT];
  ctx.state.workspace.bills = [OLD_BILL];
  ctx.state.editingBill = OLD_BILL;
  ctx.state.calcDraft = ctx.buildCalcDraftFromSavedBill(VACANT_FLAT, OLD_BILL, "2025-11", true);

  assert.equal(ctx.isCalcDraftReadOnlyLocked(), false);

  const html = ctx.renderTabCalculation(PROPERTY, VACANT_FLAT, [OLD_BILL]);
  const formTag = getTagByTestId(html, "tab-calculation");
  assert.match(formTag, /data-vacant-new-locked="false"/);
  assert.match(formTag, /data-calc-lock-mode="saved_editing"/);
  assert.ok(getTagByTestId(html, "calc-editing-banner"));

  for (const cardId of ALL_CALC_CARDS) {
    assert.match(getTagByTestId(html, cardId), /data-vacant-locked="false"/);
  }

  for (const ctrlId of LOCKABLE_CONTROLS) {
    assert.equal(hasDisabledAttr(getTagByTestId(html, ctrlId)), false, `Control ${ctrlId} should be enabled while editing old bill`);
  }

  assert.match(html, /Update &amp; Regenerate Bill|Update & Regenerate Bill/);
});

test("Active flat on new month stays unlocked and allows creating a new receipt", () => {
  const ctx = loadPageFlatContext();
  ctx.state.workspace.flats = [ACTIVE_FLAT];
  ctx.state.workspace.bills = [];
  ctx.state.editingBill = null;
  ctx.state.calcDraft = ctx.buildFreshCalcDraftForUnbilledMonth(ACTIVE_FLAT, [], "2026-12");

  assert.equal(ctx.isCalcDraftReadOnlyLocked(), false);

  const html = ctx.renderTabCalculation(PROPERTY, ACTIVE_FLAT, []);
  const formTag = getTagByTestId(html, "tab-calculation");
  assert.match(formTag, /data-vacant-new-locked="false"/);
  assert.equal(getTagByTestId(html, "calc-vacant-locked-banner"), "");

  for (const cardId of ALL_CALC_CARDS) {
    assert.match(getTagByTestId(html, cardId), /data-vacant-locked="false"/);
  }

  for (const ctrlId of LOCKABLE_CONTROLS) {
    assert.equal(hasDisabledAttr(getTagByTestId(html, ctrlId)), false, `Control ${ctrlId} should be enabled for active flat`);
  }

  assert.match(html, /Save &amp; Generate Bill|Save & Generate Bill/);
});
