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

test("renderTabHistory places Other Charges column immediately right of Water and before Grand Total", () => {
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
    "Other Charges",
    "Grand Total",
    "Paid",
    "Status",
    "Action",
  ]);
  const waterIdx = html.indexOf('data-testid="history-meter-cell-water"');
  const otherIdx = html.indexOf('data-testid="history-other-charges-bill_1"');
  const grandIdx = html.indexOf('data-testid="history-grand-total-bill_1"');
  assert.ok(waterIdx > -1 && otherIdx > waterIdx && grandIdx > otherIdx, "Other Charges cell must sit between Water and Grand Total");
});

test("renderTabHistory empty state uses colspan=11 to span all columns including Other Charges", () => {
  const html = ctx.renderTabHistory([]);
  assert.match(html, /<td colspan="11" class="kh-history-empty-cell/);
});

test("formatOtherChargesCellDetails renders clean ₹0 when no custom charge, late fee, or carry-forward exists", () => {
  const details = ctx.formatOtherChargesCellDetails(makeBaseBill());
  assert.equal(details.isEmpty, true);
  assert.equal(details.total, 0);
  assert.equal(details.totalText, "₹0");
  const cellHtml = ctx.renderHistoryOtherChargesCell(makeBaseBill());
  assert.match(cellHtml, /data-testid="other-charges-empty">₹0<\/span>/);
});

test("formatOtherChargesCellDetails breaks down custom charge, late fee, and carry-forward pending due", () => {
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
  const details = ctx.formatOtherChargesCellDetails(bill);
  assert.equal(details.isEmpty, false);
  assert.equal(details.total, 1850);
  assert.equal(details.totalText, "Total: +₹1,850");
  assert.equal(details.tone, "positive");
  assert.deepEqual(
    Array.from(details.items, (i) => i.text),
    ["Parking: +₹500", "Late Fee: +₹150", "Prev Due: +₹1,200"]
  );
  const cellHtml = ctx.renderHistoryOtherChargesCell(bill);
  assert.match(cellHtml, /Parking: \+₹500/);
  assert.match(cellHtml, /Late Fee: \+₹150/);
  assert.match(cellHtml, /Prev Due: \+₹1,200/);
  assert.match(cellHtml, /data-testid="other-charges-total">Total: \+₹1,850<\/span>/);
});

test("formatOtherChargesCellDetails handles discounts and carry-forward advance with negative total", () => {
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
  const details = ctx.formatOtherChargesCellDetails(bill);
  assert.equal(details.total, -1000);
  assert.equal(details.totalText, "Total: -₹1,000");
  assert.equal(details.tone, "negative");
  assert.deepEqual(
    Array.from(details.items, (i) => i.text),
    ["Festival Waiver: -₹300", "Prev Adv: -₹700"]
  );
  const cellHtml = ctx.renderHistoryOtherChargesCell(bill);
  assert.match(cellHtml, /kh-other-line-total-neg/);
  assert.match(cellHtml, /Total: -₹1,000/);
});

test("formatOtherChargesCellDetails supports legacy bills with only netAdditional populated", () => {
  const bill = makeBaseBill({
    id: "bill_legacy",
    customChargeName: "Society Maintenance",
    customChargeAmount: 0,
    lateFeeAmount: 0,
    netAdditional: 450,
  });
  const details = ctx.formatOtherChargesCellDetails(bill);
  assert.equal(details.isEmpty, false);
  assert.equal(details.total, 450);
  assert.deepEqual(
    Array.from(details.items, (i) => i.text),
    ["Society Maintenance: +₹450"]
  );
  assert.equal(details.totalText, "Total: +₹450");
});

test("formatOtherChargesCellDetails handles offsetting charges and advances cleanly and escapes HTML", () => {
  const bill = makeBaseBill({
    id: "bill_offset",
    customChargeName: "<Maintenance & Repair>",
    customChargeType: "add",
    customChargeAmount: 500,
    carryForwardType: "advance",
    carryForwardAmount: 500,
  });
  const details = ctx.formatOtherChargesCellDetails(bill);
  assert.equal(details.isEmpty, false);
  assert.equal(details.total, 0);
  assert.equal(details.totalText, "Total: ₹0");
  const cellHtml = ctx.renderHistoryOtherChargesCell(bill);
  assert.match(cellHtml, /&lt;Maintenance &amp; Repair&gt;: \+₹500/);
  assert.doesNotMatch(cellHtml, /<Maintenance/);
});
