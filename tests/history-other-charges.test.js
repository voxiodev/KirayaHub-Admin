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
      historyPage: 1,
      calcDraft: null,
      editingBill: null,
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

const ctx = loadPageFlatContext();

function makeBaseBill(overrides = {}) {
  return {
    id: "bill_1",
    flatId: "flat_101",
    billingMonthKey: "2026-12",
    billingMonth: "December 2026",
    billingDate: "2026-12-01",
    renterName: "Amit Sharma",
    baseRent: 15000,
    electricity: { prevReading: 100, currentReading: 150, units: 50, ratePerUnit: 10, additionalCharge: 0, charge: 500 },
    pngGas: { prevReading: 10, currentReading: 15, units: 5, ratePerUnit: 40, additionalCharge: 0, charge: 200 },
    water: { prevReading: 20, currentReading: 25, units: 5, ratePerUnit: 20, additionalCharge: 0, charge: 100 },
    customChargeName: "",
    customChargeType: "add",
    customChargeAmount: 0,
    lateFeeAmount: 0,
    netAdditional: 0,
    carryForwardType: "pending_due",
    carryForwardAmount: 0,
    grandTotalBilled: 15800,
    totalAmountPaid: 15800,
    closingBalance: 0,
    status: "Paid",
    paymentMode: "UPI",
    paymentDate: "2026-12-02",
    ...overrides,
  };
}

test("renderTabHistory places Additional Charge & Late Fee right of Water and before Other Charges and Grand Total", () => {
  const html = ctx.renderTabHistory([makeBaseBill()]);
  const thMatches = [...html.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) =>
    m[1].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim()
  );
  assert.deepEqual(thMatches, [
    "Month & Year",
    "Tenant Name",
    "Rent",
    "Electricity",
    "Gas",
    "Water",
    "Additional Charge & Late Fee",
    "Other Charges",
    "Grand Total",
    "Paid",
    "Status",
    "Action",
  ]);
  const waterIdx = html.indexOf('data-testid="history-meter-cell-water"');
  const addlIdx = html.indexOf('data-testid="history-additional-late-fee-bill_1"');
  const otherIdx = html.indexOf('data-testid="history-other-charges-bill_1"');
  const grandIdx = html.indexOf('data-testid="history-grand-total-bill_1"');
  assert.ok(
    waterIdx > -1 && addlIdx > waterIdx && otherIdx > addlIdx && grandIdx > otherIdx,
    "Additional Charge & Late Fee must sit between Water and Other Charges, before Grand Total"
  );
});

test("renderTabHistory empty state uses colspan=12 to span all columns", () => {
  const html = ctx.renderTabHistory([]);
  assert.match(html, /<td colspan="12" class="kh-history-empty-cell/);
});

test("formatAdditionalLateFeeCellDetails and formatOtherChargesCellDetails render clean ₹0 when empty", () => {
  const base = makeBaseBill();
  const addl = ctx.formatAdditionalLateFeeCellDetails(base);
  const other = ctx.formatOtherChargesCellDetails(base);
  assert.equal(addl.isEmpty, true);
  assert.equal(addl.totalText, "₹0");
  assert.equal(other.isEmpty, true);
  assert.equal(other.totalText, "₹0");
  assert.match(ctx.renderHistoryAdditionalLateFeeCell(base), /data-testid="additional-late-fee-empty">₹0<\/span>/);
  assert.match(ctx.renderHistoryOtherChargesCell(base), /data-testid="other-charges-empty">₹0<\/span>/);
});

test("Additional Charge & Late Fee shows custom charge + late fee while Other Charges shows carry-forward without duplication", () => {
  const bill = makeBaseBill({
    id: "bill_combo",
    customChargeName: "Parking",
    customChargeType: "add",
    customChargeAmount: 500,
    lateFeeAmount: 150,
    netAdditional: 650,
    carryForwardType: "pending_due",
    carryForwardAmount: 1200,
    grandTotalBilled: 17650,
  });
  const addl = ctx.formatAdditionalLateFeeCellDetails(bill);
  assert.equal(addl.isEmpty, false);
  assert.equal(addl.total, 650);
  assert.equal(addl.totalText, "Total: +₹650");
  assert.equal(addl.tone, "positive");
  assert.deepEqual(
    Array.from(addl.items, (i) => i.text),
    ["Parking: +₹500", "Late Fee: +₹150"]
  );
  const addlHtml = ctx.renderHistoryAdditionalLateFeeCell(bill);
  assert.match(addlHtml, /Parking: \+₹500/);
  assert.match(addlHtml, /Late Fee: \+₹150/);
  assert.match(addlHtml, /data-testid="additional-late-fee-total">Total: \+₹650<\/span>/);

  const other = ctx.formatOtherChargesCellDetails(bill);
  assert.equal(other.isEmpty, false);
  assert.equal(other.total, 1200);
  assert.equal(other.totalText, "Total: +₹1,200");
  assert.deepEqual(
    Array.from(other.items, (i) => i.text),
    ["Prev Due: +₹1,200"]
  );
  const otherHtml = ctx.renderHistoryOtherChargesCell(bill);
  assert.match(otherHtml, /Prev Due: \+₹1,200/);
  assert.match(otherHtml, /data-testid="other-charges-total">Total: \+₹1,200<\/span>/);
  assert.doesNotMatch(otherHtml, /Parking|Late Fee/);
});

test("discounts appear in Additional Charge & Late Fee and carry-forward advance appears in Other Charges with negative tone", () => {
  const bill = makeBaseBill({
    id: "bill_disc",
    customChargeName: "Festival Waiver",
    customChargeType: "discount",
    customChargeAmount: 300,
    lateFeeAmount: 0,
    netAdditional: -300,
    carryForwardType: "advance",
    carryForwardAmount: 700,
  });
  const addl = ctx.formatAdditionalLateFeeCellDetails(bill);
  assert.equal(addl.total, -300);
  assert.equal(addl.totalText, "Total: -₹300");
  assert.equal(addl.tone, "negative");
  assert.deepEqual(
    Array.from(addl.items, (i) => i.text),
    ["Festival Waiver: -₹300"]
  );
  assert.match(ctx.renderHistoryAdditionalLateFeeCell(bill), /kh-other-line-total-neg/);

  const other = ctx.formatOtherChargesCellDetails(bill);
  assert.equal(other.total, -700);
  assert.equal(other.totalText, "Total: -₹700");
  assert.equal(other.tone, "negative");
  assert.deepEqual(
    Array.from(other.items, (i) => i.text),
    ["Prev Adv: -₹700"]
  );
  assert.match(ctx.renderHistoryOtherChargesCell(bill), /kh-other-line-total-neg/);
});

test("formatAdditionalLateFeeCellDetails supports legacy bills with only netAdditional populated and escapes HTML", () => {
  const bill = makeBaseBill({
    id: "bill_legacy",
    customChargeName: "<Society & Maintenance>",
    customChargeAmount: 0,
    lateFeeAmount: 0,
    netAdditional: 450,
  });
  const addl = ctx.formatAdditionalLateFeeCellDetails(bill);
  assert.equal(addl.isEmpty, false);
  assert.equal(addl.total, 450);
  assert.deepEqual(
    Array.from(addl.items, (i) => i.text),
    ["<Society & Maintenance>: +₹450"]
  );
  assert.equal(addl.totalText, "Total: +₹450");
  const html = ctx.renderHistoryAdditionalLateFeeCell(bill);
  assert.match(html, /&lt;Society &amp; Maintenance&gt;: \+₹450/);
  assert.doesNotMatch(html, /<Society/);
});
