"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");

function loadUtilsAndPageFlat() {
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
    iconHtml: (name) => `<i data-icon="${name}"></i>`,
    resolveRenterAvatarUrl: (u) => u || "",
    state: {
      selectedPropertyId: "prop_1",
      selectedFlatId: "flat_1",
      flatActiveTab: "renterHistory",
      rhSearch: "",
      rhExpandedId: null,
      rhViewingProfile: null,
      rhLeaveReasonEditing: false,
      rhLeaveReasonDraft: "",
      rhLeaveReasonSaving: false,
      rhLeaveReasonError: "",
      rhReactivateModal: null,
      rhEditingDraft: null,
      landFd: {},
      adminPanel: {
        reminderDraft: { title: "", description: "", target: "all", monthKey: "2026-12", reminderDate: "2026-12-05" },
        contactDraft: { name: "", phone: "", email: "", secondaryPhone: "", address: "" },
      },
      workspace: {
        properties: [{ id: "prop_1", name: "Sunrise Apartments" }],
        flats: [],
        bills: [],
        renterHistory: [],
        expenses: [],
        messages: [],
        notifications: [],
        usedUniqueIds: ["105"],
        usedUniqueIdRecords: [],
      },
    },
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js", "utils.js"), "utf8"), ctx, { filename: "js/utils.js" });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js", "page-flat.js"), "utf8"), ctx, { filename: "js/page-flat.js" });
  return ctx;
}

test("reactivating a LEFT tenant keeps the same lifetime Unique ID, leaves old LEFT record untouched, and creates a separate Active stay card", () => {
  const ctx = loadUtilsAndPageFlat();
  const property = { id: "prop_1", name: "Sunrise Apartments" };
  const vacantFlat = {
    id: "flat_1",
    propertyId: "prop_1",
    flatName: "Flat 101",
    renterName: "",
    renterStatus: "Vacant",
    uniqueId: "",
    renterId: "",
    lastElectricityReading: 1200,
    lastPngReading: 200,
    lastWaterReading: 40,
    lastReadingMonth: "October 2026",
  };
  const oldLeftRecord = {
    id: "hist_flat_1_105",
    flatId: "flat_1",
    flatName: "Flat 101",
    propertyId: "prop_1",
    propertyName: "Sunrise Apartments",
    uniqueId: "105",
    renterId: "105",
    renterName: "Rahul Sharma",
    status: "Left",
    mobileNumber: "+919876543210",
    aadhaarNumber: "1234-5678-9012",
    address: "Old Address",
    joinDate: "2024-01-01",
    endDate: "2025-12-31",
    rentAmount: 10000,
    leaveReason: "Moved out for job",
    familyMembers: [{ id: "fm_1", name: "Pooja", relation: "Spouse" }],
    totalFamilyMembers: 2,
    archivedAtMs: 1767139200000,
  };
  const snapshotBefore = JSON.stringify(oldLeftRecord);

  const res = ctx.executeRenterReactivation({
    record: oldLeftRecord,
    targetFlat: vacantFlat,
    targetProperty: property,
    flats: [vacantFlat],
    existingHistory: [oldLeftRecord],
    joinDate: "2026-12-01",
    nowMs: 1796083200000,
  });

  assert.equal(res.ok, true);
  // 1. Same lifetime Unique ID
  assert.equal(res.reactivatedFlat.uniqueId, "105");
  assert.equal(res.reactivatedFlat.renterId, "105");
  assert.equal(res.newActiveHistoryRecord.uniqueId, "105");
  assert.equal(res.newActiveHistoryRecord.renterId, "105");
  // 2. Old LEFT record untouched
  assert.equal(JSON.stringify(oldLeftRecord), snapshotBefore);
  const keptOld = res.nextHistory.find((h) => h.id === "hist_flat_1_105");
  assert.ok(keptOld);
  assert.equal(JSON.stringify(keptOld), snapshotBefore);
  // 3. Brand new separate Active stay record with distinct ID
  assert.notEqual(res.newActiveHistoryRecord.id, oldLeftRecord.id);
  assert.equal(res.reactivatedFlat.activeHistoryId, res.newActiveHistoryRecord.id);
  assert.equal(res.newActiveHistoryRecord.status, "Active");
  assert.equal(res.newActiveHistoryRecord.joinDate, "2026-12-01");
  assert.equal(res.nextHistory.length, 2);

  // Renter History UI shows BOTH cards (Active on top, old LEFT below)
  const ordered = ctx.buildOrderedRenterHistoryEntries(property, res.reactivatedFlat, res.nextHistory);
  assert.equal(ordered.length, 2);
  assert.equal(ordered[0].id, res.newActiveHistoryRecord.id);
  assert.equal(ordered[0].status, "Active");
  assert.equal(ordered[0].uniqueId, "105");
  assert.equal(ordered[1].id, oldLeftRecord.id);
  assert.equal(ordered[1].status, "Left");
  assert.equal(ordered[1].uniqueId, "105");

  ctx.state.workspace.flats = [res.reactivatedFlat];
  ctx.state.workspace.renterHistory = res.nextHistory;
  const html = ctx.renderTabRenterHistory(property, res.reactivatedFlat);
  assert.match(html, new RegExp(`data-testid="rh-card-${res.newActiveHistoryRecord.id}"`));
  assert.match(html, /data-testid="rh-card-hist_flat_1_105"/);
  assert.match(html, /Showing 2 tenant\(s\)/);
});

test("leaving a second stay archives ONLY the Active stay and never overwrites the first LEFT record", () => {
  const ctx = loadUtilsAndPageFlat();
  const property = { id: "prop_1", name: "Sunrise Apartments" };
  const oldLeft = {
    id: "hist_flat_1_105",
    flatId: "flat_1",
    flatName: "Flat 101",
    propertyId: "prop_1",
    propertyName: "Sunrise Apartments",
    uniqueId: "105",
    renterId: "105",
    renterName: "Rahul Sharma",
    status: "Left",
    joinDate: "2024-01-01",
    endDate: "2025-12-31",
    rentAmount: 10000,
    address: "Old Stay Address",
    leaveReason: "First stay reason",
  };
  const newActive = {
    id: "hist_flat_1_105_1796083200000",
    flatId: "flat_1",
    flatName: "Flat 101",
    propertyId: "prop_1",
    propertyName: "Sunrise Apartments",
    uniqueId: "105",
    renterId: "105",
    renterName: "Rahul Sharma",
    status: "Active",
    joinDate: "2026-12-01",
    endDate: "",
    rentAmount: 14500,
    address: "Second Stay Address",
    leaveReason: "",
    assignedAtMs: 1796083200000,
    createdAtMs: 1796083200000,
  };
  const activeFlat = {
    id: "flat_1",
    propertyId: "prop_1",
    flatName: "Flat 101",
    uniqueId: "105",
    renterId: "105",
    activeHistoryId: newActive.id,
    renterName: "Rahul Sharma",
    renterStatus: "Active",
    joinDate: "2026-12-01",
    rentAmount: 14500,
    address: "Second Stay Address",
  };

  const resolvedId = ctx.resolveActiveHistoryRecordIdForFlat([newActive, oldLeft], activeFlat, 1800000000000);
  assert.equal(resolvedId, newActive.id);

  const archived = ctx.archiveAndResetFlatOnLeft({
    flat: activeFlat,
    draft: { ...activeFlat, endDate: "2027-06-30", leaveReason: "Second stay reason" },
    property,
    existingHistory: [newActive, oldLeft],
    nowMs: 1814313600000,
  });

  assert.equal(archived.nextHistory.length, 2);
  const stay1 = archived.nextHistory.find((h) => h.id === oldLeft.id);
  const stay2 = archived.nextHistory.find((h) => h.id === newActive.id);
  assert.equal(stay1.status, "Left");
  assert.equal(stay1.rentAmount, 10000);
  assert.equal(stay1.address, "Old Stay Address");
  assert.equal(stay1.leaveReason, "First stay reason");
  assert.equal(stay1.endDate, "2025-12-31");

  assert.equal(stay2.status, "Left");
  assert.equal(stay2.rentAmount, 14500);
  assert.equal(stay2.address, "Second Stay Address");
  assert.equal(stay2.leaveReason, "Second stay reason");
  assert.equal(stay2.endDate, "2027-06-30");
  assert.equal(stay1.uniqueId, "105");
  assert.equal(stay2.uniqueId, "105");
});

test("editing leave reason, family members, or viewing profile strictly isolates old LEFT stay and new Active stay", () => {
  const ctx = loadUtilsAndPageFlat();
  const oldLeft = {
    id: "hist_flat_1_105",
    flatId: "flat_1",
    uniqueId: "105",
    renterId: "105",
    renterName: "Rahul Sharma",
    status: "Left",
    leaveReason: "Original old reason",
    familyMembers: [{ id: "fm_old", name: "Old Member", relation: "Parent" }],
    totalFamilyMembers: 2,
  };
  const newActive = {
    id: "hist_flat_1_105_1796083200000",
    flatId: "flat_1",
    uniqueId: "105",
    renterId: "105",
    renterName: "Rahul Sharma",
    status: "Active",
    leaveReason: "",
    familyMembers: [],
    totalFamilyMembers: 1,
  };
  const activeFlat = {
    id: "flat_1",
    propertyId: "prop_1",
    flatName: "Flat 101",
    uniqueId: "105",
    renterId: "105",
    activeHistoryId: newActive.id,
    renterName: "Rahul Sharma",
    renterStatus: "Active",
    leaveReason: "",
    familyMembers: [],
    totalFamilyMembers: 1,
  };
  const baseWs = {
    properties: [{ id: "prop_1", name: "Sunrise Apartments" }],
    flats: [activeFlat],
    bills: [],
    renterHistory: [newActive, oldLeft],
  };

  // Editing old LEFT leaveReason must NOT touch newActive or activeFlat
  const editOld = ctx.updateRenterLeaveReasonInWorkspace({
    workspace: baseWs,
    record: oldLeft,
    leaveReason: "Updated old reason",
  });
  assert.equal(editOld.nextWorkspace.renterHistory.find((h) => h.id === oldLeft.id).leaveReason, "Updated old reason");
  assert.equal(editOld.nextWorkspace.renterHistory.find((h) => h.id === newActive.id).leaveReason, "");
  assert.equal(editOld.nextWorkspace.flats[0].leaveReason, "");

  // Editing new Active leaveReason must NOT touch oldLeft
  const editNew = ctx.updateRenterLeaveReasonInWorkspace({
    workspace: editOld.nextWorkspace,
    record: newActive,
    leaveReason: "Planning move next year",
  });
  assert.equal(editNew.nextWorkspace.renterHistory.find((h) => h.id === newActive.id).leaveReason, "Planning move next year");
  assert.equal(editNew.nextWorkspace.renterHistory.find((h) => h.id === oldLeft.id).leaveReason, "Updated old reason");
  assert.equal(editNew.nextWorkspace.flats[0].leaveReason, "Planning move next year");

  // Updating family members on Active flat must NOT touch oldLeft
  const famUpdate = ctx.applyFamilyMembersUpdateToWorkspace({
    workspace: editNew.nextWorkspace,
    flatId: "flat_1",
    familyMembers: [{ id: "fm_new", name: "New Member", relation: "Spouse" }],
    totalFamilyMembers: 2,
  });
  assert.equal(famUpdate.nextWorkspace.renterHistory.find((h) => h.id === newActive.id).familyMembers[0].name, "New Member");
  assert.equal(famUpdate.nextWorkspace.renterHistory.find((h) => h.id === oldLeft.id).familyMembers[0].name, "Old Member");

  // resolveViewingRenterProfile on live_<flatId> returns Active stay data, never oldLeft
  const resolvedLive = ctx.resolveViewingRenterProfile({ id: "live_flat_1", flatId: "flat_1", uniqueId: "105", status: "Active" }, famUpdate.nextWorkspace);
  assert.equal(resolvedLive.leaveReason, "Planning move next year");
  const resolvedOld = ctx.resolveViewingRenterProfile(oldLeft, famUpdate.nextWorkspace);
  assert.equal(resolvedOld.leaveReason, "Updated old reason");
});

test("mergeWorkspacePreservingTransferFields and buildRenterFinancialSummary isolate separate stays with same Unique ID", () => {
  const ctx = loadUtilsAndPageFlat();
  const prevWs = {
    properties: [{ id: "prop_1", name: "Sunrise" }],
    flats: [],
    bills: [],
    renterHistory: [
      {
        id: "hist_flat_1_105",
        flatId: "flat_1",
        uniqueId: "105",
        renterId: "105",
        renterName: "Rahul",
        status: "Left",
        familyMembers: [{ id: "fm_old", name: "Old", relation: "Parent" }],
        totalFamilyMembers: 2,
        archivedAtMs: 1767139200000,
      },
    ],
  };
  const nextWs = {
    properties: [{ id: "prop_1", name: "Sunrise" }],
    flats: [],
    bills: [],
    renterHistory: [
      {
        id: "hist_flat_1_105_1796083200000",
        flatId: "flat_1",
        uniqueId: "105",
        renterId: "105",
        renterName: "Rahul",
        status: "Active",
        familyMembers: [],
        totalFamilyMembers: 1,
        assignedAtMs: 1796083200000,
      },
      {
        id: "hist_flat_1_105",
        flatId: "flat_1",
        uniqueId: "105",
        renterId: "105",
        renterName: "Rahul",
        status: "Left",
        familyMembers: [],
        totalFamilyMembers: 1,
        archivedAtMs: 1767139200000,
      },
    ],
  };
  const merged = ctx.mergeWorkspacePreservingTransferFields(prevWs, nextWs);
  const newActive = merged.renterHistory.find((h) => h.id === "hist_flat_1_105_1796083200000");
  const oldLeft = merged.renterHistory.find((h) => h.id === "hist_flat_1_105");
  // Old LEFT family member must NOT bleed into the new Active stay
  assert.equal(newActive.familyMembers.length, 0);
  assert.equal(oldLeft.familyMembers.length, 1);

  // Bills from stay 1 must NOT bleed into stay 2 (and vice versa)
  const bills = [
    { id: "b1", flatId: "flat_1", uniqueId: "105", renterId: "105", renterName: "Rahul", grandTotalBilled: 10000, totalAmountPaid: 10000, baseRent: 10000, createdAtMs: 1750000000000 },
    { id: "b2", flatId: "flat_1", uniqueId: "105", renterId: "105", renterName: "Rahul", grandTotalBilled: 14500, totalAmountPaid: 5000, baseRent: 14500, createdAtMs: 1796500000000 },
  ];
  const oldSummary = ctx.buildRenterFinancialSummary("105", bills, "Left", "flat_1", oldLeft);
  const newSummary = ctx.buildRenterFinancialSummary("105", bills, "Active", "flat_1", newActive);
  assert.equal(oldSummary.billCount, 1);
  assert.equal(oldSummary.totalRent, 10000);
  assert.equal(newSummary.billCount, 1);
  assert.equal(newSummary.totalRent, 14500);
});

test("Apps Script and client services enforce exact stay ID isolation for returning tenants", () => {
  const gsSrc = fs.readFileSync(path.join(ROOT, "public", "assets", "aistudio", "Code_ec6f7155.gs"), "utf8");
  const svcSrc = fs.readFileSync(path.join(ROOT, "js", "sheets-drive-service.js"), "utf8");
  const bootSrc = fs.readFileSync(path.join(ROOT, "js", "app-bootstrap.js"), "utf8");

  assert.match(gsSrc, /function resolveHistoryRowIdForActiveFlat_\(flat, uid, explicitHistId\)/);
  assert.match(gsSrc, /if \(rowSt === "left" \|\| rowSt === "shifted"\) continue;/);
  assert.match(gsSrc, /var exactIdOnly = Boolean\(src\.exactIdOnly === true \|\| \(recordId && !isLiveSyntheticReq\)\);/);
  assert.match(gsSrc, /var canTouchFlat = Boolean\(flatId && \(isLiveSyntheticReq \|\| src\.updateFlat === true \|\| targetStatusLower === "active"\)\);/);
  assert.match(svcSrc, /appendFormField\(fd, "activeHistoryId"/);
  assert.match(svcSrc, /exactIdOnly: Boolean\(recordId && !isLiveSynthetic\)/);
  assert.match(bootSrc, /activeHistoryId: proposedStayId/);
  assert.match(bootSrc, /resolveActiveHistoryRecordIdForFlat\(state\.workspace\.renterHistory/);
});

test("returning tenant with same Unique ID after Left displays Reactive badge while Left, fresh Active, and Shifted stay unchanged", () => {
  const ctx = loadUtilsAndPageFlat();
  const prop = { id: "prop_1", name: "Main Building" };
  const flat = {
    id: "flat_1",
    propertyId: "prop_1",
    flatName: "Flat 101",
    renterStatus: "Active",
    uniqueId: "105",
    renterId: "105",
    renterName: "Rahul",
    joinDate: "2026-10-01",
    activeHistoryId: "hist_stay_2",
  };
  const history = [
    {
      id: "hist_stay_2",
      flatId: "flat_1",
      propertyId: "prop_1",
      uniqueId: "105",
      renterId: "105",
      renterName: "Rahul",
      status: "Active",
      joinDate: "2026-10-01",
      endDate: "",
      assignedAtMs: 1790812800000,
    },
    {
      id: "hist_stay_1",
      flatId: "flat_1",
      propertyId: "prop_1",
      uniqueId: "105",
      renterId: "105",
      renterName: "Rahul",
      status: "Left",
      joinDate: "2025-01-01",
      endDate: "2025-12-31",
      assignedAtMs: 1735689600000,
    },
    {
      id: "hist_fresh",
      flatId: "flat_2",
      propertyId: "prop_1",
      uniqueId: "202",
      renterId: "202",
      renterName: "Suman",
      status: "Active",
      joinDate: "2026-02-01",
      assignedAtMs: 1769904000000,
    },
    {
      id: "hist_shifted_old",
      flatId: "flat_3",
      propertyId: "prop_1",
      uniqueId: "303",
      renterId: "303",
      renterName: "Karan",
      status: "Shifted",
      joinDate: "2025-01-01",
      endDate: "2026-01-10",
      assignedAtMs: 1735689600000,
    },
    {
      id: "hist_shifted_new",
      flatId: "flat_4",
      propertyId: "prop_1",
      uniqueId: "303",
      renterId: "303",
      renterName: "Karan",
      status: "Active",
      joinDate: "2026-01-10",
      assignedAtMs: 1768003200000,
    },
  ];

  // Without reactivatedFromHistoryId (simulating reload from Sheets)
  assert.equal(ctx.isReturningReactivatedRenterRecord(history[0], history), true);
  // Old LEFT stay must stay false
  assert.equal(ctx.isReturningReactivatedRenterRecord(history[1], history), false);
  // Fresh Active tenant must stay false
  assert.equal(ctx.isReturningReactivatedRenterRecord(history[2], history), false);
  // Shifted tenant's new Active stay must stay false
  assert.equal(ctx.isReturningReactivatedRenterRecord(history[4], history), false);
  // With explicit reactivatedFromHistoryId
  assert.equal(ctx.isReturningReactivatedRenterRecord({ id: "h_new", status: "Active", reactivatedFromHistoryId: "h_old" }, []), true);

  // Verify rendered HTML badges in Renter History tab
  ctx.state.workspace.properties = [prop];
  ctx.state.workspace.flats = [flat];
  ctx.state.workspace.bills = [];
  ctx.state.workspace.renterHistory = history;
  const html = ctx.renderTabRenterHistory(prop, flat);
  const badge2 = html.match(/data-testid="rh-status-badge-hist_stay_2"[^>]*>([^<]+)</)?.[1];
  const badge1 = html.match(/data-testid="rh-status-badge-hist_stay_1"[^>]*>([^<]+)</)?.[1];
  assert.equal(badge2, "Reactive");
  assert.equal(badge1, "Left");
  assert.match(html, /kh-rh-reactive-badge/);
});

