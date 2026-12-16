"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadPageFlatAndUtilsContext(overrides = {}) {
  const defaultState = {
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
      flats: [
        {
          id: "flat_1",
          propertyId: "prop_1",
          flatName: "Flat 101",
          renterName: "",
          renterStatus: "Vacant",
        },
      ],
      bills: [],
      renterHistory: [
        {
          id: "hist_flat_1_RNT-007",
          propertyId: "prop_1",
          propertyName: "Sunrise Apartments",
          flatId: "flat_1",
          flatName: "Flat 101",
          uniqueId: "RNT-007",
          renterId: "RNT-007",
          renterName: "Vikram Mehta",
          status: "Left",
          mobileNumber: "+919876543210",
          aadhaarNumber: "1234 5678 9012",
          joinDate: "2024-01-01",
          endDate: "2025-11-30",
          rentAmount: 15000,
          leaveReason: "",
        },
      ],
      expenses: [],
      messages: [],
      notifications: [],
      usedUniqueIds: ["RNT-007"],
      usedUniqueIdRecords: [],
    },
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
    STORAGE_KEYS: { LOCAL_CONTACT_SETTINGS: "kh_contact_settings" },
    loadLocalFallback: (_k, defVal) => defVal,
    iconHtml: (name) => `<i data-icon="${name}"></i>`,
    resolveRenterAvatarUrl: (u) => u || "",
    state: { ...defaultState, ...overrides },
  };
  vm.createContext(ctx);
  const utilsSrc = fs.readFileSync(path.join(__dirname, "..", "js", "utils.js"), "utf8");
  const pageFlatSrc = fs.readFileSync(path.join(__dirname, "..", "js", "page-flat.js"), "utf8");
  vm.runInContext(utilsSrc, ctx, { filename: "js/utils.js" });
  vm.runInContext(pageFlatSrc, ctx, { filename: "js/page-flat.js" });
  return ctx;
}

test("updateRenterLeaveReasonInWorkspace saves, edits, and deletes leaveReason linked to Unique ID", () => {
  const ctx = loadPageFlatAndUtilsContext();
  const baseWs = {
    ...ctx.state.workspace,
    renterHistory: [
      {
        id: "hist_flat_1_RNT-007",
        flatId: "flat_1",
        uniqueId: "RNT-007",
        renterId: "RNT-007",
        renterName: "Vikram Mehta",
        status: "Left",
        leaveReason: "",
      },
      {
        id: "hist_flat_1_RNT-008",
        flatId: "flat_1",
        uniqueId: "RNT-008",
        renterId: "RNT-008",
        renterName: "Other Tenant",
        status: "Left",
        leaveReason: "Purchased own home",
      },
    ],
  };

  const saved = ctx.updateRenterLeaveReasonInWorkspace({
    workspace: baseWs,
    record: baseWs.renterHistory[0],
    leaveReason: "  Transferred to Bengaluru office  ",
  });
  assert.equal(saved.ok, true);
  assert.equal(saved.updatedRecord.leaveReason, "Transferred to Bengaluru office");
  assert.equal(saved.nextWorkspace.renterHistory[0].leaveReason, "Transferred to Bengaluru office");
  assert.equal(saved.nextWorkspace.renterHistory[1].leaveReason, "Purchased own home");

  const edited = ctx.updateRenterLeaveReasonInWorkspace({
    workspace: saved.nextWorkspace,
    record: saved.updatedRecord,
    leaveReason: "Job relocation to Bengaluru",
  });
  assert.equal(edited.nextWorkspace.renterHistory[0].leaveReason, "Job relocation to Bengaluru");

  const deleted = ctx.updateRenterLeaveReasonInWorkspace({
    workspace: edited.nextWorkspace,
    record: edited.updatedRecord,
    leaveReason: "",
  });
  assert.equal(deleted.nextWorkspace.renterHistory[0].leaveReason, "");
  assert.equal(deleted.updatedRecord.leaveReason, "");
  assert.equal(deleted.nextWorkspace.renterHistory[1].leaveReason, "Purchased own home");
});

test("archiveAndResetFlatOnLeft preserves leaveReason on archived record and clears resetFlat.leaveReason", () => {
  const ctx = loadPageFlatAndUtilsContext();
  const flat = {
    id: "flat_1",
    propertyId: "prop_1",
    flatName: "Flat 101",
    renterName: "Vikram Mehta",
    uniqueId: "RNT-007",
    renterId: "RNT-007",
    renterStatus: "Active",
    leaveReason: "Lease completed cleanly",
  };
  const { archivedRecord, resetFlat } = ctx.archiveAndResetFlatOnLeft({
    flat,
    draft: { ...flat, endDate: "2026-12-10" },
    property: { id: "prop_1", name: "Sunrise Apartments" },
    existingHistory: [],
    nowMs: 1700000000000,
  });
  assert.equal(archivedRecord.leaveReason, "Lease completed cleanly");
  assert.equal(resetFlat.leaveReason, "");
});

test("Renter Details modal renders Reason for Leaving below header and above Personal Details / Rent columns in all 3 states", () => {
  const ctx = loadPageFlatAndUtilsContext();
  const prop = ctx.state.workspace.properties[0];
  const flat = ctx.state.workspace.flats[0];
  const prof = ctx.state.workspace.renterHistory[0];

  // State 1: Empty -> '+ Add Reason' button visible, positioned before Personal Details grid
  ctx.state.rhViewingProfile = prof;
  ctx.state.rhLeaveReasonEditing = false;
  const htmlEmpty = ctx.renderTabRenterHistory(prop, flat);
  const modalStart = htmlEmpty.indexOf('data-testid="rh-view-profile-modal"');
  const reasonIdx = htmlEmpty.indexOf('data-testid="rh-leave-reason-section"', modalStart);
  const gridIdx = htmlEmpty.indexOf('<div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">', modalStart);
  const personalIdx = htmlEmpty.indexOf("Personal Details", modalStart);
  const rentStayIdx = htmlEmpty.indexOf("Rent, Utility Rates &amp; Stay", modalStart);
  assert.ok(modalStart > -1 && reasonIdx > modalStart, "Reason for Leaving section renders inside modal");
  assert.ok(reasonIdx < gridIdx && gridIdx < personalIdx && personalIdx < rentStayIdx, "Reason for Leaving appears directly above Personal Details and Rent, Utility Rates & Stay columns");
  assert.match(htmlEmpty, /data-testid="rh-leave-reason-add-btn"[^>]*>\+ Add Reason<\/button>/);
  assert.doesNotMatch(htmlEmpty, /data-testid="rh-leave-reason-display"/);

  // State 2: Editing -> input box with Save and Cancel buttons
  ctx.state.rhLeaveReasonEditing = true;
  ctx.state.rhLeaveReasonDraft = "Moving to bigger flat";
  const htmlEdit = ctx.renderTabRenterHistory(prop, flat);
  assert.match(htmlEdit, /data-testid="rh-leave-reason-input"/);
  assert.match(htmlEdit, /value="Moving to bigger flat"/);
  assert.match(htmlEdit, /data-testid="rh-leave-reason-save-btn"/);
  assert.match(htmlEdit, /data-testid="rh-leave-reason-cancel-btn"/);

  // State 3: Saved -> subtle bordered box displaying reason along with Edit and Delete buttons
  ctx.state.rhLeaveReasonEditing = false;
  ctx.state.workspace.renterHistory[0].leaveReason = "Relocated for work";
  const htmlSaved = ctx.renderTabRenterHistory(prop, flat);
  assert.match(htmlSaved, /data-testid="rh-leave-reason-display"/);
  assert.match(htmlSaved, /data-testid="rh-leave-reason-text"[^>]*>Relocated for work<\/p>/);
  assert.match(htmlSaved, /data-testid="rh-leave-reason-edit-btn"/);
  assert.match(htmlSaved, /data-testid="rh-leave-reason-delete-btn"/);
  assert.doesNotMatch(htmlSaved, /data-testid="rh-leave-reason-add-btn"/);
});

test("Google Apps Script and FormData service support Leave_Reason persistence and save_renter_leave_reason endpoint", () => {
  const gsSrc = fs.readFileSync(path.join(__dirname, "..", "public", "assets", "aistudio", "Code_ec6f7155.gs"), "utf8");
  const svcSrc = fs.readFileSync(path.join(__dirname, "..", "js", "sheets-drive-service.js"), "utf8");

  assert.match(gsSrc, /"Leave_Reason"/);
  assert.match(gsSrc, /case "save_renter_leave_reason":/);
  assert.match(gsSrc, /function saveRenterLeaveReasonLocked_\(body\)/);
  assert.match(gsSrc, /leaveReason:\s*asString_\(pickVal_\(n,\s*\["Leave_Reason",\s*"leaveReason"\]\)\)/);

  assert.match(svcSrc, /async function saveRenterLeaveReasonToAppsScript/);
  assert.match(svcSrc, /callAppsScript\("save_renter_leave_reason"/);
  assert.match(svcSrc, /appendFormField\(fd,\s*"leaveReason"/);
});

test("Reason for Leaving Delete button opens confirmation popup with Yes, Delete and Cancel before deleting", () => {
  const bootSrc = fs.readFileSync(path.join(__dirname, "..", "js", "app-bootstrap.js"), "utf8");
  const delBlock = bootSrc.match(/action === "rh-leave-reason-delete"[\s\S]*?openDeleteConfirmModal\(\{[\s\S]*?\}\);/);
  assert.ok(delBlock, "rh-leave-reason-delete handler should call openDeleteConfirmModal");
  assert.match(delBlock[0], /kind:\s*"rh_leave_reason"/);
  assert.match(delBlock[0], /cancelLabel:\s*"Cancel"/);
  assert.match(delBlock[0], /confirmLabel:\s*"Yes, Delete"/);

  const confirmBlock = bootSrc.match(/req\.kind === "rh_leave_reason"[\s\S]*?executeSaveOrDeleteRenterLeaveReason\(\{\s*record:\s*targetRec,\s*leaveReason:\s*""\s*\}\)/);
  assert.ok(confirmBlock || /req\.kind === "rh_leave_reason"[\s\S]*?executeSaveOrDeleteRenterLeaveReason\(\{\s*record:\s*targetRec,\s*leaveReason:\s*""/.test(bootSrc), "confirm-delete-bill should handle rh_leave_reason");
});

test("Global Search directory preserves leaveReason and Profile Details modal renders Reason for Leaving above Personal & Flat Details", () => {
  const ctx = loadPageFlatAndUtilsContext({
    globalSearchProfileKey: null,
    globalSearchProfileFallback: null,
    gsLeaveReasonEditing: false,
    gsLeaveReasonDraft: "",
    gsLeaveReasonSaving: false,
    gsLeaveReasonError: "",
  });
  const layoutSrc = fs.readFileSync(path.join(__dirname, "..", "js", "layout-shared.js"), "utf8");
  vm.runInContext(layoutSrc, ctx, { filename: "js/layout-shared.js" });

  ctx.state.workspace.renterHistory[0].leaveReason = "Relocated to Mumbai for work";
  ctx.state.workspace.flats.push({
    id: "flat_2",
    propertyId: "prop_1",
    flatName: "Flat 102",
    renterName: "Ananya Sharma",
    renterStatus: "Active",
    uniqueId: "RNT-010",
    renterId: "RNT-010",
    leaveReason: "Planned move next quarter",
  });

  const dirItems = ctx.getGlobalSearchDirectoryItems();
  const leftEntry = dirItems.find((e) => e.uniqueId === "RNT-007");
  const activeEntry = dirItems.find((e) => e.uniqueId === "RNT-010");
  assert.ok(leftEntry && activeEntry, "Both left and active entries exist in global search directory");
  assert.equal(leftEntry.leaveReason, "Relocated to Mumbai for work");
  assert.equal(activeEntry.leaveReason, "Planned move next quarter");

  // Saved state in Global Search profile modal
  ctx.state.globalSearchProfileKey = leftEntry.key;
  ctx.state.globalSearchProfileFallback = leftEntry;
  const htmlSaved = ctx.renderGlobalSearchProfileModal();
  const reasonIdx = htmlSaved.indexOf('data-testid="gs-leave-reason-section"');
  const personalIdx = htmlSaved.indexOf("Personal &amp; Flat Details");
  assert.ok(reasonIdx > -1 && personalIdx > -1 && reasonIdx < personalIdx, "Reason for Leaving appears above Personal & Flat Details");
  assert.match(htmlSaved, /data-testid="gs-leave-reason-display"/);
  assert.match(htmlSaved, /data-testid="gs-leave-reason-text"[^>]*>Relocated to Mumbai for work<\/p>/);
  assert.match(htmlSaved, /data-testid="gs-leave-reason-edit-btn"/);
  assert.match(htmlSaved, /data-testid="gs-leave-reason-delete-btn"/);

  // Editing state in Global Search profile modal
  ctx.state.gsLeaveReasonEditing = true;
  ctx.state.gsLeaveReasonDraft = "Updated office location";
  const htmlEdit = ctx.renderGlobalSearchProfileModal();
  assert.match(htmlEdit, /data-testid="gs-leave-reason-input"/);
  assert.match(htmlEdit, /value="Updated office location"/);
  assert.match(htmlEdit, /data-testid="gs-leave-reason-save-btn"/);
  assert.match(htmlEdit, /data-testid="gs-leave-reason-cancel-btn"/);

  // Empty state in Global Search profile modal
  ctx.state.gsLeaveReasonEditing = false;
  ctx.state.workspace.renterHistory[0].leaveReason = "";
  const htmlEmpty = ctx.renderGlobalSearchProfileModal();
  assert.match(htmlEmpty, /data-testid="gs-leave-reason-add-btn"[^>]*>\+ Add Reason<\/button>/);
  assert.match(htmlEmpty, /data-testid="gs-leave-reason-empty"/);

  // Delete confirmation wiring in app-bootstrap.js
  const bootSrc = fs.readFileSync(path.join(__dirname, "..", "js", "app-bootstrap.js"), "utf8");
  const gsDelBlock = bootSrc.match(/action === "gs-leave-reason-delete"[\s\S]*?openDeleteConfirmModal\(\{[\s\S]*?\}\);/);
  assert.ok(gsDelBlock, "gs-leave-reason-delete handler should call openDeleteConfirmModal");
  assert.match(gsDelBlock[0], /kind:\s*"gs_leave_reason"/);
  assert.match(gsDelBlock[0], /cancelLabel:\s*"Cancel"/);
  assert.match(gsDelBlock[0], /confirmLabel:\s*"Yes, Delete"/);
  assert.match(bootSrc, /req\.kind === "gs_leave_reason"[\s\S]*?executeSaveOrDeleteRenterLeaveReason\(\{\s*record:\s*targetRec,\s*leaveReason:\s*"",\s*source:\s*"gs"\s*\}\)/);
});


