"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadLandContext(landFdOverrides = {}) {
  const defaultLandFd = {
    activeTab: "land",
    landView: "dashboard",
    selectedPlotId: "",
    plotEditMode: false,
    plotEditDraft: null,
    bataidarFormOpen: false,
    bataidarEditMode: false,
    editingReceiptId: "",
    receiptEditDraft: null,
    expandedFormerIds: [],
    loading: false,
    saving: false,
    error: "",
    plots: [],
    receipts: [],
    formerBataidars: [],
    fdPortfolio: [],
    fdSubTab: "calculator",
    historyPlaceFilter: "all",
    historyCategoryFilter: "all",
    showAllPlaces: false,
    tdsThreshold: 40000,
    tdsRatePercent: 10,
    editingFdId: "",
  };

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
    STORAGE_KEYS: {
      LAND_RECORDS_V2: "kirayahub_land_records_v2",
      LOCAL_CONTACT_SETTINGS: "kh_contact_settings",
    },
    loadLocalFallback: (_k, defVal) => defVal,
    saveLocalFallback: () => {},
    iconHtml: (name) => `<i data-icon="${name}"></i>`,
    state: {
      landFd: { ...defaultLandFd, ...landFdOverrides },
      adminPanel: {
        reminderDraft: { title: "", description: "", target: "all", monthKey: "2026-12", reminderDate: "2026-12-05" },
        contactDraft: { name: "", phone: "", email: "", secondaryPhone: "", address: "" },
      },
      workspace: { properties: [], flats: [], bills: [], renterHistory: [] },
    },
  };

  vm.createContext(ctx);
  const utilsSrc = fs.readFileSync(path.join(__dirname, "..", "js", "utils.js"), "utf8");
  const pageLandSrc = fs.readFileSync(path.join(__dirname, "..", "js", "page-land.js"), "utf8");
  vm.runInContext(utilsSrc, ctx, { filename: "js/utils.js" });
  vm.runInContext(pageLandSrc, ctx, { filename: "js/page-land.js" });
  Object.assign(ctx.state.landFd, landFdOverrides);
  return ctx;
}

test("validateBataidarMobile10Digit strictly enforces 10-digit mobile numbers", () => {
  const ctx = loadLandContext();

  assert.equal(ctx.validateBataidarMobile10Digit("").valid, false);
  assert.equal(ctx.validateBataidarMobile10Digit("987654321").valid, false);
  assert.equal(ctx.validateBataidarMobile10Digit("98765432101").valid, false);
  assert.equal(ctx.validateBataidarMobile10Digit("98765abcde").valid, false);

  const ok = ctx.validateBataidarMobile10Digit("9876543210");
  assert.equal(ok.valid, true);
  assert.equal(ok.digits, "9876543210");
});

test("computeLandReceiptSnapshot calculates total bill and Paid/Due/Advance balances", () => {
  const ctx = loadLandContext();

  const paid = ctx.computeLandReceiptSnapshot({
    areaDecimal: 40,
    ratePerDecimal: 300,
    amountPaid: 12000,
    paymentStatus: "Paid",
  });
  assert.equal(paid.totalBillAmount, 12000);
  assert.equal(paid.balanceType, "Paid");
  assert.equal(paid.dueAmount, 0);
  assert.equal(paid.advanceAmount, 0);
  assert.equal(paid.paymentStatus, "Paid");

  const due = ctx.computeLandReceiptSnapshot({
    areaDecimal: 42.5,
    ratePerDecimal: 400,
    amountPaid: 10000,
    paymentStatus: "Partial",
  });
  assert.equal(due.totalBillAmount, 17000);
  assert.equal(due.balanceType, "Due");
  assert.equal(due.dueAmount, 7000);
  assert.equal(due.advanceAmount, 0);
  assert.equal(due.paymentStatus, "Partial");

  const adv = ctx.computeLandReceiptSnapshot({
    areaDecimal: 20,
    ratePerDecimal: 500,
    amountPaid: 12500,
    paymentStatus: "Paid",
  });
  assert.equal(adv.totalBillAmount, 10000);
  assert.equal(adv.balanceType, "Advance");
  assert.equal(adv.advanceAmount, 2500);
  assert.equal(adv.dueAmount, 0);
  assert.equal(adv.paymentStatus, "Paid");
});

test("Historical Data Lock preserves locked plot area, rate, and total bill across future edits", () => {
  const ctx = loadLandContext();
  const originalReceipt = {
    id: "LRCP_1",
    plotId: "PLT_1",
    bataidarSessionId: "BAT_1",
    bataidarNameSnapshot: "Ramesh Yadav",
    periodLabel: "2024-2025",
    paymentDate: "2025-03-10",
    paymentMode: "Cash",
    plotAreaDecimalSnapshot: 40,
    ratePerDecimalSnapshot: 300,
    totalBillAmount: 12000,
    amountPaid: 8000,
    dueAmount: 4000,
    advanceAmount: 0,
    balanceType: "Due",
    paymentStatus: "Partial",
  };

  // Even if plot area later changes to 50 and rate increases to 500, editing the old receipt keeps 40 Dec x 300 = 12000 locked
  const updated = ctx.updateLockedLandReceiptSnapshot(originalReceipt, {
    periodLabel: "2024-2025",
    paymentDate: "2025-03-15",
    paymentMode: "UPI",
    paymentStatus: "Paid",
    amountPaid: 13000,
  });

  assert.equal(updated.plotAreaDecimalSnapshot, 40);
  assert.equal(updated.ratePerDecimalSnapshot, 300);
  assert.equal(updated.totalBillAmount, 12000);
  assert.equal(updated.amountPaid, 13000);
  assert.equal(updated.balanceType, "Advance");
  assert.equal(updated.advanceAmount, 1000);
  assert.equal(updated.paymentMode, "UPI");
});

test("computePlotCardPaymentSummary isolates Bataidar sessions and reports Due/Advance/Paid/Not Assigned", () => {
  const ctx = loadLandContext();

  const unassigned = ctx.computePlotCardPaymentSummary({ id: "PLT_1", areaDecimal: 25, currentBataidar: null }, []);
  assert.equal(unassigned.hasBataidar, false);
  assert.equal(unassigned.bataidarName, "Not Assigned");
  assert.equal(unassigned.badgeText, "Not Assigned");

  const plotWithBat = {
    id: "PLT_1",
    areaDecimal: 25,
    currentBataidar: { bataidarSessionId: "BAT_NEW", name: "Suresh Kumar", ratePerDecimal: 400 },
  };
  const receipts = [
    // Old removed Bataidar's receipt should NOT affect BAT_NEW's summary
    {
      id: "LRCP_OLD",
      plotId: "PLT_1",
      bataidarSessionId: "BAT_OLD",
      bataidarNameSnapshot: "Old Farmer",
      periodLabel: "2023-2024",
      totalBillAmount: 9000,
      amountPaid: 2000,
      createdAtMs: 1000,
    },
  ];
  const noReceiptYet = ctx.computePlotCardPaymentSummary(plotWithBat, receipts);
  assert.equal(noReceiptYet.statusType, "No Receipt");
  assert.equal(noReceiptYet.badgeText, "No Receipt Yet");

  receipts.push({
    id: "LRCP_NEW1",
    plotId: "PLT_1",
    bataidarSessionId: "BAT_NEW",
    bataidarNameSnapshot: "Suresh Kumar",
    periodLabel: "2025-2026",
    totalBillAmount: 10000,
    amountPaid: 6500,
    createdAtMs: 2000,
  });
  const dueSummary = ctx.computePlotCardPaymentSummary(plotWithBat, receipts);
  assert.equal(dueSummary.statusType, "Due");
  assert.match(dueSummary.badgeText, /Due/);
  assert.equal(dueSummary.dueOrAdvanceAmount, 3500);
  assert.equal(dueSummary.latestPeriod, "2025-2026");
});

test("archiveAndRemoveBataidarFromPlot removes active Bataidar and preserves full profile, rate history & balance", () => {
  const ctx = loadLandContext();
  const plot = {
    id: "PLT_10",
    ownerName: "Ajay Singh",
    location: "Rampur",
    locationNickname: "Nahar Wala Khet",
    areaDecimal: 40,
    currentBataidar: {
      bataidarSessionId: "BAT_77",
      name: "Mahesh Mahto",
      aadhaar: "1234 5678 9012",
      mobile: "9876543210",
      address: "Ward 4, Rampur",
      ratePerDecimal: 350,
      notes: "Kharif & Rabi",
      assignedAt: "2024-06-01",
      rateHistory: [
        { ratePerDecimal: 300, changedAt: "2024-06-01" },
        { ratePerDecimal: 350, changedAt: "2025-06-01" },
      ],
    },
  };
  const receipts = [
    {
      id: "LRCP_A",
      plotId: "PLT_10",
      bataidarSessionId: "BAT_77",
      bataidarNameSnapshot: "Mahesh Mahto",
      ratePerDecimalSnapshot: 300,
      totalBillAmount: 12000,
      amountPaid: 12000,
      paymentDate: "2025-02-01",
    },
    {
      id: "LRCP_B",
      plotId: "PLT_10",
      bataidarSessionId: "BAT_77",
      bataidarNameSnapshot: "Mahesh Mahto",
      ratePerDecimalSnapshot: 350,
      totalBillAmount: 14000,
      amountPaid: 10000,
      paymentDate: "2026-02-01",
    },
  ];

  const out = ctx.archiveAndRemoveBataidarFromPlot({ plot, receipts, nowMs: 1700000005000 });
  assert.equal(out.ok, true);
  assert.equal(out.updatedPlot.currentBataidar, null);
  assert.equal(out.archiveRecord.name, "Mahesh Mahto");
  assert.equal(out.archiveRecord.mobile, "9876543210");
  assert.equal(out.archiveRecord.areaDecimal, 40);
  assert.equal(out.archiveRecord.rateHistory.length, 2);
  assert.equal(out.archiveRecord.totalBilled, 26000);
  assert.equal(out.archiveRecord.totalPaid, 22000);
  assert.equal(out.archiveRecord.balanceType, "Due");
  assert.equal(out.archiveRecord.dueAmount, 4000);
});

test("Land Record UI renders all 4 screens accurately while keeping Fixed Deposit tab intact", () => {
  const samplePlot = {
    id: "PLT_1",
    ownerName: "Rajeshwar Prasad",
    location: "Bikram",
    locationNickname: "Bada Bagicha Khet",
    areaDecimal: 52.5,
    oldKhataNo: "101",
    oldKhesraNo: "554",
    newKhataNo: "202",
    newKhesraNo: "889",
    currentBataidar: {
      bataidarSessionId: "BAT_1",
      name: "Dinesh Sao",
      aadhaar: "4455 6677 8899",
      mobile: "9123456789",
      address: "Bikram Bazaar",
      ratePerDecimal: 300,
      notes: "Annual cycle",
      assignedAt: "2025-04-01",
      rateHistory: [{ ratePerDecimal: 300, changedAt: "2025-04-01" }],
    },
  };
  const sampleReceipt = {
    id: "LRCP_1",
    plotId: "PLT_1",
    bataidarSessionId: "BAT_1",
    bataidarNameSnapshot: "Dinesh Sao",
    periodLabel: "2025-2026",
    paymentDate: "2026-03-01",
    paymentMode: "UPI",
    plotAreaDecimalSnapshot: 52.5,
    ratePerDecimalSnapshot: 300,
    totalBillAmount: 15750,
    amountPaid: 10000,
    dueAmount: 5750,
    advanceAmount: 0,
    balanceType: "Due",
    paymentStatus: "Partial",
  };
  const sampleFormer = {
    id: "FBAT_1",
    plotId: "PLT_1",
    plotOwnerName: "Rajeshwar Prasad",
    plotNickname: "Old Canal Plot",
    areaDecimal: 30,
    name: "Kishan Yadav",
    mobile: "9988776655",
    aadhaar: "1111 2222 3333",
    lastRatePerDecimal: 250,
    rateHistory: [{ ratePerDecimal: 250, changedAt: "2024-01-01" }],
    totalBilled: 7500,
    totalPaid: 7500,
    balanceType: "Settled",
    dueAmount: 0,
    advanceAmount: 0,
    removedAt: "2025-01-15",
  };

  // 1. Dashboard view + Top Tabs
  const ctxDash = loadLandContext({
    landView: "dashboard",
    plots: [samplePlot],
    receipts: [sampleReceipt],
    formerBataidars: [sampleFormer],
  });
  const shellHtml = ctxDash.renderLandAndFdModal([], []);
  assert.match(shellHtml, /data-testid="lfd-tab-land"[\s\S]*?Land Record/);
  assert.match(shellHtml, /data-testid="lfd-tab-fd"[\s\S]*?Fixed Deposit \(FD\)/);
  const fdCtx = loadLandContext({ activeTab: "fd" });
  const fdShellHtml = fdCtx.renderLandAndFdModal([], []);
  assert.match(fdShellHtml, /data-testid="lfd-panel-fd"/);
  assert.match(shellHtml, /data-testid="land-btn-create-plot"[\s\S]*?Create New Plot/);
  assert.match(shellHtml, /data-testid="land-btn-former-bataidars"[\s\S]*?Former Bataidars/);
  assert.match(shellHtml, /Rajeshwar Prasad/);
  assert.match(shellHtml, /Dinesh Sao/);
  assert.match(shellHtml, /52\.5 Decimal/);
  assert.match(shellHtml, /data-testid="land-card-status-PLT_1"[^>]*>\s*Due · ₹5,750\s*<\/span>/);
  assert.match(shellHtml, /data-testid="land-card-period-PLT_1"[^>]*>2025-2026<\/span>/);
  assert.match(shellHtml, /data-testid="land-card-nickname-PLT_1"[\s\S]*?Bada Bagicha Khet/);

  // 2. Create Plot view (all 8 fields)
  const ctxCreate = loadLandContext({ landView: "create" });
  const createHtml = ctxCreate.renderLandRecordsTabHtml();
  for (const fieldId of [
    "kh-land-c-owner",
    "kh-land-c-location",
    "kh-land-c-nickname",
    "kh-land-c-area",
    "kh-land-c-old-khata",
    "kh-land-c-old-khesra",
    "kh-land-c-new-khata",
    "kh-land-c-new-khesra",
  ]) {
    assert.ok(createHtml.includes(`id="${fieldId}"`), `Missing ${fieldId} in Create Plot form`);
  }

  // 3. Plot Details view (Sections A, B, C, D)
  const ctxDetail = loadLandContext({
    landView: "detail",
    selectedPlotId: "PLT_1",
    plots: [samplePlot],
    receipts: [sampleReceipt],
  });
  const detailHtml = ctxDetail.renderLandRecordsTabHtml();
  assert.match(detailHtml, /data-testid="land-section-plot-details"/);
  assert.match(detailHtml, /data-testid="land-btn-edit-plot"/);
  assert.match(detailHtml, /data-testid="land-section-bataidar"/);
  assert.match(detailHtml, /data-testid="land-btn-edit-bataidar"/);
  assert.match(detailHtml, /data-testid="land-section-billing"/);
  assert.match(detailHtml, /data-testid="land-bill-auto-total"[^>]*>₹15,750<\/div>/);
  assert.match(detailHtml, /data-testid="land-section-receipts"/);
  assert.match(detailHtml, /52\.5 Dec × ₹300\/Dec/);
  assert.match(detailHtml, /data-testid="land-btn-edit-receipt-LRCP_1"/);

  // 4. Former Bataidars Archive (collapsed by default, expandable)
  const ctxArch = loadLandContext({
    landView: "archive",
    formerBataidars: [sampleFormer],
    expandedFormerIds: [],
  });
  const archCollapsedHtml = ctxArch.renderLandRecordsTabHtml();
  assert.match(archCollapsedHtml, /aria-expanded="false" data-lfd-toggle-former="FBAT_1"/);
  assert.doesNotMatch(archCollapsedHtml, /data-testid="land-former-details-FBAT_1"/);

  ctxArch.state.landFd.expandedFormerIds = ["FBAT_1"];
  const archExpandedHtml = ctxArch.renderLandRecordsTabHtml();
  assert.match(archExpandedHtml, /aria-expanded="true" data-lfd-toggle-former="FBAT_1"/);
  assert.match(archExpandedHtml, /data-testid="land-former-details-FBAT_1"/);
  assert.match(archExpandedHtml, /9988776655/);
  assert.match(archExpandedHtml, /₹7,500/);
});

test("Apps Script backend and app-bootstrap include v2 Land endpoints and validation", () => {
  const gsSrc = fs.readFileSync(path.join(__dirname, "..", "public", "assets", "aistudio", "Code_ec6f7155.gs"), "utf8");
  const bootSrc = fs.readFileSync(path.join(__dirname, "..", "js", "app-bootstrap.js"), "utf8");

  assert.match(gsSrc, /case "save_land_plot_v2":/);
  assert.match(gsSrc, /case "delete_land_plot_v2":/);
  assert.match(gsSrc, /case "save_land_receipt_v2":/);
  assert.match(gsSrc, /case "archive_former_bataidar_v2":/);
  assert.match(gsSrc, /FORMER_BATAIDARS:\s*"Former_Bataidars"/);

  assert.match(bootSrc, /form\.id === "kh-land-create-plot-form"/);
  assert.match(bootSrc, /form\.id === "kh-land-edit-plot-form"/);
  assert.match(bootSrc, /form\.id === "kh-land-bataidar-form"/);
  assert.match(bootSrc, /form\.id === "kh-land-bill-form"/);
  assert.match(bootSrc, /form\.id === "kh-land-receipt-edit-form"/);
  assert.match(bootSrc, /validateBataidarMobile10Digit/);
  assert.match(bootSrc, /updateLockedLandReceiptSnapshot/);
  assert.match(bootSrc, /archiveAndRemoveBataidarFromPlot/);
});
