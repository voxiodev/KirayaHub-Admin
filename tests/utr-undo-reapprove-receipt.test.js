"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");

function loadUtilsContext() {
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
    state: {
      landFd: {},
      adminPanel: {
        reminderDraft: { title: "", description: "", target: "all", monthKey: "2026-12", reminderDate: "2026-12-05" },
        contactDraft: { name: "", phone: "", email: "", secondaryPhone: "", address: "" },
      },
      workspace: {
        properties: [],
        flats: [],
        bills: [],
        renterHistory: [],
      },
    },
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js/utils.js"), "utf8"), ctx, { filename: "js/utils.js" });
  return ctx;
}

function loadAppsScriptUtrHarness() {
  const bills = [];
  const installments = [];
  const utrRows = [];
  let flushCount = 0;

  const SHEET_NAMES = {
    BILLS: "Bills",
    BILL_INSTALLMENTS: "BillInstallments",
    UTR_PAYMENTS: "UTRPayments",
  };

  const gsSource = fs.readFileSync(path.join(ROOT, "public/assets/aistudio/Code_ec6f7155.gs"), "utf8");
  const ctx = {
    console,
    Math,
    Date,
    Number,
    String,
    Array,
    Object,
    RegExp,
    JSON,
    SHEET_NAMES,
    SpreadsheetApp: {
      flush() {
        flushCount += 1;
      },
    },
    istIsoTimestamp_: () => "2026-12-22T12:00:00+05:30",
    istDateString_: () => "2026-12-22",
    asString_: (v) => String(v == null ? "" : v).trim(),
    asNumber_: (v, fb = 0) => (Number.isFinite(Number(v)) ? Number(v) : fb),
    asDateString_: (v) => String(v == null ? "" : v).trim(),
    normalizeUniqueId_: (v) => String(v || "").trim().toUpperCase(),
    pickVal_: (norm, keys) => {
      for (const k of keys) {
        if (norm[k] !== undefined) return norm[k];
      }
      return "";
    },
    readRawSheetMaps_: (sheetName) => {
      if (sheetName === SHEET_NAMES.BILL_INSTALLMENTS) {
        return installments.map((r) => ({ norm: { ...r } }));
      }
      if (sheetName === SHEET_NAMES.UTR_PAYMENTS) {
        return utrRows.map((r) => ({ norm: { ...r } }));
      }
      return [];
    },
    readBills_: () =>
      bills.map((b) => ({
        ...b,
        installments: installments
          .filter((inst) => String(inst.Bill_ID) === String(b.id))
          .map((inst) => ({
            id: inst.ID,
            amount: Number(inst.Amount || 0),
            mode: inst.Mode,
            date: inst.Date,
            note: inst.Note,
          })),
      })),
    readUtrPayments_: () =>
      utrRows.map((r) => ({
        id: r.Payment_ID,
        paymentId: r.Payment_ID,
        amount: Number(r.Amount || 0),
        paymentMode: r.Payment_Mode || "UPI",
        renterName: r.Renter_Name || "",
        propertyName: r.Property_Name || "",
        flatName: r.Flat_Name || "",
        uniqueId: r.Unique_ID || "",
        billingMonth: r.Billing_Month || "",
        receiptId: r.Receipt_ID || "",
        paymentDate: r.Payment_Date || "",
        utrNumber: r.UTR_Number || "",
        status: r.Status || "Pending",
        targetBillId: r.Target_Bill_ID || "",
        verifiedBy: r.Verified_By || "",
      })),
    findUtrPaymentById_: (id) => {
      const r = utrRows.find((x) => String(x.Payment_ID) === String(id));
      if (!r) return null;
      return {
        id: r.Payment_ID,
        amount: Number(r.Amount || 0),
        paymentMode: r.Payment_Mode || "UPI",
        renterName: r.Renter_Name || "",
        propertyName: r.Property_Name || "",
        flatName: r.Flat_Name || "",
        uniqueId: r.Unique_ID || "",
        billingMonth: r.Billing_Month || "",
        receiptId: r.Receipt_ID || "",
        paymentDate: r.Payment_Date || "",
        utrNumber: r.UTR_Number || "",
        status: r.Status || "Pending",
        targetBillId: r.Target_Bill_ID || "",
      };
    },
    deleteRowsByColumnValue_: (sheetName, col, val) => {
      if (sheetName === SHEET_NAMES.BILL_INSTALLMENTS && col === "ID") {
        for (let i = installments.length - 1; i >= 0; i--) {
          if (String(installments[i].ID) === String(val)) installments.splice(i, 1);
        }
      }
    },
    upsertRowDynamic_: (sheetName, keyCol, keyVal, fields) => {
      if (sheetName === SHEET_NAMES.BILLS) {
        const b = bills.find((x) => String(x.id) === String(keyVal));
        if (b) {
          if (fields.Amount_Paid !== undefined) b.totalAmountPaid = Number(fields.Amount_Paid);
          if (fields.Closing_Balance !== undefined) b.closingBalance = Number(fields.Closing_Balance);
          if (fields.Status !== undefined) b.status = String(fields.Status);
          if (fields.Payment_Mode !== undefined) b.paymentMode = String(fields.Payment_Mode);
          if (fields.Payment_Date !== undefined) b.paymentDate = String(fields.Payment_Date);
        }
      } else if (sheetName === SHEET_NAMES.BILL_INSTALLMENTS) {
        const idx = installments.findIndex((x) => String(x.ID) === String(keyVal));
        if (idx >= 0) installments[idx] = { ...installments[idx], ...fields };
        else installments.push({ ...fields });
      } else if (sheetName === SHEET_NAMES.UTR_PAYMENTS) {
        const idx = utrRows.findIndex((x) => String(x.Payment_ID) === String(keyVal));
        if (idx >= 0) utrRows[idx] = { ...utrRows[idx], ...fields };
        else utrRows.push({ ...fields });
      }
    },
  };

  vm.createContext(ctx);
  vm.runInContext(gsSource, ctx, { filename: "public/assets/aistudio/Code_ec6f7155.gs" });
  ctx.istIsoTimestamp_ = () => "2026-12-22T12:00:00+05:30";
  ctx.istDateString_ = () => "2026-12-22";
  const toNormMap = (row) => {
    const norm = {};
    for (const [k, v] of Object.entries(row)) {
      norm[ctx.normalizeHeaderKey_(k)] = v;
    }
    return norm;
  };
  ctx.readRawSheetMaps_ = (sheetName) => {
    if (sheetName === SHEET_NAMES.BILL_INSTALLMENTS) {
      return installments.map((r) => ({ norm: toNormMap(r) }));
    }
    if (sheetName === SHEET_NAMES.UTR_PAYMENTS) {
      return utrRows.map((r) => ({ norm: toNormMap(r) }));
    }
    return [];
  };
  ctx.readBills_ = () =>
    bills.map((b) => ({
      ...b,
      installments: installments
        .filter((inst) => String(inst.Bill_ID) === String(b.id))
        .map((inst) => ({
          id: inst.ID,
          amount: Number(inst.Amount || 0),
          mode: inst.Mode,
          date: inst.Date,
          note: inst.Note,
        })),
    }));
  ctx.readUtrPayments_ = () =>
    utrRows.map((r) => ({
      id: r.Payment_ID,
      paymentId: r.Payment_ID,
      amount: Number(r.Amount || 0),
      paymentMode: r.Payment_Mode || "UPI",
      renterName: r.Renter_Name || "",
      propertyName: r.Property_Name || "",
      flatName: r.Flat_Name || "",
      uniqueId: r.Unique_ID || "",
      billingMonth: r.Billing_Month || "",
      receiptId: r.Receipt_ID || "",
      paymentDate: r.Payment_Date || "",
      utrNumber: r.UTR_Number || "",
      status: r.Status || "Pending",
      targetBillId: r.Target_Bill_ID || "",
      verifiedBy: r.Verified_By || "",
    }));
  ctx.findUtrPaymentById_ = (id) => {
    const r = utrRows.find((x) => String(x.Payment_ID) === String(id));
    if (!r) return null;
    return {
      id: r.Payment_ID,
      amount: Number(r.Amount || 0),
      paymentMode: r.Payment_Mode || "UPI",
      renterName: r.Renter_Name || "",
      propertyName: r.Property_Name || "",
      flatName: r.Flat_Name || "",
      uniqueId: r.Unique_ID || "",
      billingMonth: r.Billing_Month || "",
      receiptId: r.Receipt_ID || "",
      paymentDate: r.Payment_Date || "",
      utrNumber: r.UTR_Number || "",
      status: r.Status || "Pending",
      targetBillId: r.Target_Bill_ID || "",
    };
  };
  ctx.deleteRowsByColumnValue_ = (sheetName, col, val) => {
    if (sheetName === SHEET_NAMES.BILL_INSTALLMENTS && col === "ID") {
      for (let i = installments.length - 1; i >= 0; i--) {
        if (String(installments[i].ID) === String(val)) installments.splice(i, 1);
      }
    }
  };
  ctx.upsertRowDynamic_ = (sheetName, keyCol, keyVal, fields) => {
    if (sheetName === SHEET_NAMES.BILLS) {
      const b = bills.find((x) => String(x.id) === String(keyVal));
      if (b) {
        if (fields.Amount_Paid !== undefined) b.totalAmountPaid = Number(fields.Amount_Paid);
        if (fields.Closing_Balance !== undefined) b.closingBalance = Number(fields.Closing_Balance);
        if (fields.Status !== undefined) b.status = String(fields.Status);
        if (fields.Payment_Mode !== undefined) b.paymentMode = String(fields.Payment_Mode);
        if (fields.Payment_Date !== undefined) b.paymentDate = String(fields.Payment_Date);
      }
    } else if (sheetName === SHEET_NAMES.BILL_INSTALLMENTS) {
      const idx = installments.findIndex((x) => String(x.ID) === String(keyVal));
      if (idx >= 0) installments[idx] = { ...installments[idx], ...fields };
      else installments.push({ ...fields });
    } else if (sheetName === SHEET_NAMES.UTR_PAYMENTS) {
      const idx = utrRows.findIndex((x) => String(x.Payment_ID) === String(keyVal));
      if (idx >= 0) utrRows[idx] = { ...utrRows[idx], ...fields };
      else utrRows.push({ ...fields });
    }
  };
  return {
    ctx,
    bills,
    installments,
    utrRows,
    getFlushCount: () => flushCount,
  };
}

test("client local approve -> undo -> re-approve updates receipt totals, status, mode, and inst_utr_ installment cleanly", () => {
  const ctx = loadUtilsContext();
  const baseBills = [
    {
      id: "bill_dec_1",
      flatId: "flat_1",
      flatName: "101",
      propertyName: "Main Building",
      uniqueId: "KH101",
      renterId: "KH101",
      renterName: "Amit",
      billingMonth: "December, 2026",
      billingMonthKey: "2026-12",
      grandTotalBilled: 10000,
      totalAmountPaid: 0,
      closingBalance: 10000,
      status: "Due",
      paymentMode: "",
      paymentDate: "",
      installments: [],
      createdAtMs: 1000,
    },
  ];
  const utrItem = {
    id: "utr_pay_1",
    uniqueId: "KH101",
    flatName: "101",
    propertyName: "Main Building",
    renterName: "Amit",
    billingMonth: "December 2026", // deliberately without comma
    amount: 10000,
    utrNumber: "123456789012",
    paymentMode: "UPI",
    paymentDate: "2026-12-10",
  };

  // 1. First Approve
  const approve1 = ctx.applyUtrApprovalToBillsLocal(baseBills, utrItem, "2026-12-10");
  assert.equal(approve1.alreadyApplied, false);
  assert.equal(approve1.updatedBill.id, "bill_dec_1");
  assert.equal(approve1.updatedBill.totalAmountPaid, 10000);
  assert.equal(approve1.updatedBill.closingBalance, 0);
  assert.equal(approve1.updatedBill.status, "Paid");
  assert.equal(approve1.updatedBill.paymentMode, "UPI");
  assert.equal(approve1.updatedBill.installments.length, 1);
  assert.equal(approve1.updatedBill.installments[0].id, "inst_utr_utr_pay_1");

  // Double-approve guard
  const approveDup = ctx.applyUtrApprovalToBillsLocal(approve1.updatedBills, utrItem, "2026-12-10");
  assert.equal(approveDup.alreadyApplied, true);
  assert.equal(approveDup.updatedBill.totalAmountPaid, 10000);

  // 2. Undo / Revert
  const undo1 = ctx.revertUtrApprovalOnBillsLocal(approve1.updatedBills, {
    ...utrItem,
    appliedBillId: "bill_dec_1",
    appliedAmount: 10000,
  });
  assert.equal(undo1.revertedBill.totalAmountPaid, 0);
  assert.equal(undo1.revertedBill.closingBalance, 10000);
  assert.equal(undo1.revertedBill.status, "Due");
  assert.equal(undo1.revertedBill.paymentMode, "");
  assert.equal(undo1.revertedBill.paymentDate, "");
  assert.equal(undo1.revertedBill.installments.length, 0);

  // Double-undo guard (does not go negative)
  const undoDup = ctx.revertUtrApprovalOnBillsLocal(undo1.updatedBills, {
    ...utrItem,
    appliedBillId: "bill_dec_1",
    appliedAmount: 10000,
  });
  assert.equal(undoDup.revertedBill, null);

  // 3. Re-Approve after Undo
  const approve2 = ctx.applyUtrApprovalToBillsLocal(undo1.updatedBills, utrItem, "2026-12-11");
  assert.equal(approve2.alreadyApplied, false);
  assert.equal(approve2.updatedBill.totalAmountPaid, 10000);
  assert.equal(approve2.updatedBill.closingBalance, 0);
  assert.equal(approve2.updatedBill.status, "Paid");
  assert.equal(approve2.updatedBill.paymentDate, "2026-12-11");
  assert.equal(approve2.updatedBill.installments.length, 1);
  assert.equal(approve2.updatedBill.installments[0].id, "inst_utr_utr_pay_1");
});

test("partial UTR approve -> undo -> re-approve preserves unrelated manual installment", () => {
  const ctx = loadUtilsContext();
  const baseBills = [
    {
      id: "bill_part_1",
      flatId: "flat_2",
      uniqueId: "KH102",
      grandTotalBilled: 8000,
      totalAmountPaid: 2000,
      closingBalance: 6000,
      status: "Partially Paid",
      paymentMode: "Cash",
      paymentDate: "2026-12-01",
      installments: [
        { id: "inst_manual_1", amount: 2000, mode: "Cash", date: "2026-12-01", note: "Cash advance" },
      ],
    },
  ];
  const utrItem = {
    id: "utr_part_1",
    receiptId: "bill_part_1",
    amount: 3000,
    utrNumber: "998877665544",
    paymentMode: "Bank Transfer",
    paymentDate: "2026-12-05",
  };

  const a1 = ctx.applyUtrApprovalToBillsLocal(baseBills, utrItem, "2026-12-05");
  assert.equal(a1.updatedBill.totalAmountPaid, 5000);
  assert.equal(a1.updatedBill.closingBalance, 3000);
  assert.equal(a1.updatedBill.status, "Partially Paid");
  assert.equal(a1.updatedBill.installments.length, 2);

  const u1 = ctx.revertUtrApprovalOnBillsLocal(a1.updatedBills, { ...utrItem, appliedBillId: "bill_part_1", appliedAmount: 3000 });
  assert.equal(u1.revertedBill.totalAmountPaid, 2000);
  assert.equal(u1.revertedBill.closingBalance, 6000);
  assert.equal(u1.revertedBill.status, "Partially Paid");
  assert.equal(u1.revertedBill.paymentMode, "Cash");
  assert.equal(u1.revertedBill.installments.length, 1);
  assert.equal(u1.revertedBill.installments[0].id, "inst_manual_1");

  const a2 = ctx.applyUtrApprovalToBillsLocal(u1.updatedBills, utrItem, "2026-12-06");
  assert.equal(a2.updatedBill.totalAmountPaid, 5000);
  assert.equal(a2.updatedBill.closingBalance, 3000);
  assert.equal(a2.updatedBill.status, "Partially Paid");
  assert.equal(a2.updatedBill.installments.length, 2);
});

test("Apps Script approveUtrPaymentLocked_ and revertUtrPaymentLocked_ handle full undo -> re-approve and stale forceReapply", () => {
  const harness = loadAppsScriptUtrHarness();
  harness.bills.push({
    id: "bill_srv_1",
    flatId: "flat_1",
    flatName: "101",
    propertyName: "Main",
    renterId: "KH101",
    renterName: "Amit",
    billingMonth: "December, 2026",
    billingMonthKey: "2026-12",
    grandTotalBilled: 6000,
    totalAmountPaid: 0,
    closingBalance: 6000,
    status: "Due",
    paymentMode: "",
    paymentDate: "",
    createdAtMs: 1000,
  });
  harness.utrRows.push({
    Payment_ID: "utr_srv_1",
    Amount: 6000,
    Payment_Mode: "UPI",
    Renter_Name: "Amit",
    Property_Name: "Main",
    Flat_Name: "101",
    Unique_ID: "KH101",
    Billing_Month: "December 2026",
    Receipt_ID: "bill_srv_1",
    Payment_Date: "2026-12-10",
    UTR_Number: "112233445566",
    Status: "Pending",
    Target_Bill_ID: "",
    Verified_By: "",
  });

  // Approve #1
  const res1 = harness.ctx.approveUtrPaymentLocked_({ paymentId: "utr_srv_1", verifiedBy: "Admin" });
  assert.equal(res1.ok, true);
  assert.equal(res1.updatedBill.totalAmountPaid, 6000);
  assert.equal(res1.updatedBill.closingBalance, 0);
  assert.equal(res1.updatedBill.status, "Paid");
  assert.equal(harness.installments.length, 1);
  assert.equal(harness.utrRows[0].Status, "Approved");

  // Duplicate Approve blocked
  const resDup = harness.ctx.approveUtrPaymentLocked_({ paymentId: "utr_srv_1", verifiedBy: "Admin", forceReapply: true });
  assert.equal(resDup.alreadyApproved, true);
  assert.equal(resDup.updatedBill, null);
  assert.equal(harness.bills[0].totalAmountPaid, 6000);

  // Non-admin revert blocked
  const resBadRole = harness.ctx.revertUtrPaymentLocked_({ paymentId: "utr_srv_1", role: "renter" });
  assert.equal(resBadRole.ok, false);

  // Undo / Revert
  const rev = harness.ctx.revertUtrPaymentLocked_({ paymentId: "utr_srv_1", role: "admin", revertedBy: "Admin" });
  assert.equal(rev.ok, true);
  assert.equal(rev.revertedBill.totalAmountPaid, 0);
  assert.equal(rev.revertedBill.closingBalance, 6000);
  assert.equal(rev.revertedBill.status, "Due");
  assert.equal(harness.installments.length, 0);
  assert.equal(harness.utrRows[0].Status, "Pending");
  assert.equal(harness.utrRows[0].Target_Bill_ID, "");

  // Re-Approve #2
  const res2 = harness.ctx.approveUtrPaymentLocked_({ paymentId: "utr_srv_1", verifiedBy: "Admin" });
  assert.equal(res2.ok, true);
  assert.equal(res2.updatedBill.totalAmountPaid, 6000);
  assert.equal(res2.updatedBill.closingBalance, 0);
  assert.equal(res2.updatedBill.status, "Paid");
  assert.equal(harness.installments.length, 1);
  assert.equal(harness.utrRows[0].Status, "Approved");

  // Simulate legacy stale UTR row ("Approved") with missing installment and forceReapply=true
  harness.installments.splice(0, harness.installments.length);
  harness.bills[0].totalAmountPaid = 0;
  harness.bills[0].closingBalance = 6000;
  harness.bills[0].status = "Due";
  const resForce = harness.ctx.approveUtrPaymentLocked_({ paymentId: "utr_srv_1", verifiedBy: "Admin", forceReapply: true });
  assert.equal(resForce.ok, true);
  assert.equal(resForce.updatedBill.totalAmountPaid, 6000);
  assert.equal(resForce.updatedBill.closingBalance, 0);
  assert.equal(resForce.updatedBill.status, "Paid");
  assert.ok(harness.getFlushCount() >= 4);
});

test("app-bootstrap and firebase-service wire revert_utr_payment, forceReapply, receipt modal sync, and sheet fallback", () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, "js/app-bootstrap.js"), "utf8");
  const fbSrc = fs.readFileSync(path.join(ROOT, "js/firebase-service.js"), "utf8");
  const gsSrc = fs.readFileSync(path.join(ROOT, "public/assets/aistudio/Code_ec6f7155.gs"), "utf8");

  assert.match(bootSrc, /forceReapply:\s*Boolean\(Number\(item\.revertedAtMs \|\| 0\) > 0\)/);
  assert.match(bootSrc, /persistEditedBillToAppsScript\(localBillUpdate\.originalBill, appliedBill\)/);
  assert.match(bootSrc, /if \(appliedBill && state\.receiptBill && String\(state\.receiptBill\.id\) === String\(appliedBill\.id\)\)/);
  assert.match(bootSrc, /if \(finalRevertedBill && state\.receiptBill && String\(state\.receiptBill\.id\) === String\(finalRevertedBill\.id\)\)/);
  assert.match(bootSrc, /callAppsScript\("revert_utr_payment"/);
  assert.match(fbSrc, /revertedAtMs:\s*Number\(data\.revertedAtMs \|\| 0\)/);
  assert.match(fbSrc, /targetBillId:\s*String\(data\.targetBillId \|\| ""\)/);
  assert.match(gsSrc, /case "revert_utr_payment":/);
});
