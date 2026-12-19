const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadClientContexts({ fetchImpl } = {}) {
  const codeConfig = fs.readFileSync(path.join(__dirname, "../js/config.js"), "utf8");
  const codeUtils = fs.readFileSync(path.join(__dirname, "../js/utils.js"), "utf8");
  const codeSheets = fs.readFileSync(path.join(__dirname, "../js/sheets-drive-service.js"), "utf8");
  class FakeFormData {
    constructor() {
      this._entries = [];
    }
    append(k, v) {
      this._entries.push([String(k), String(v)]);
    }
    toObject() {
      const o = {};
      for (const [k, v] of this._entries) o[k] = v;
      return o;
    }
  }
  const ctx = {
    console,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    Date,
    JSON,
    RegExp,
    Error,
    Promise,
    Blob: class FakeBlob {},
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    FormData: FakeFormData,
    fetch: fetchImpl || (async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ ok: true }) })),
    window: { location: { href: "http://localhost:3000/flat.html" } },
    document: {},
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  };
  vm.createContext(ctx);
  vm.runInContext(codeConfig, ctx);
  vm.runInContext(codeUtils, ctx);
  vm.runInContext(codeSheets, ctx);
  return ctx;
}

function loadAppsScriptContextWithMockSheets() {
  const gsCode = fs.readFileSync(path.join(__dirname, "../public/assets/aistudio/Code_ec6f7155.gs"), "utf8");
  const sheetsStore = {};

  function makeSheet(name, initialHeaders = []) {
    const grid = [];
    if (initialHeaders.length > 0) grid.push([...initialHeaders]);
    const sheetObj = {
      _name: name,
      _grid: grid,
      getName: () => name,
      getLastRow: () => grid.length,
      getLastColumn: () => (grid[0] ? grid[0].length : 0),
      getMaxColumns: () => Math.max(grid[0] ? grid[0].length : 0, 20),
      getMaxRows: () => Math.max(grid.length, 50),
      insertColumnsAfter: () => {},
      deleteColumns: () => {},
      deleteRows: () => {},
      deleteRow: (rowIdx) => {
        grid.splice(rowIdx - 1, 1);
      },
      clear: () => {
        grid.length = 0;
      },
      setFrozenRows: () => {},
      autoResizeColumns: () => {},
      getRange: (r, c, numRows = 1, numCols = 1) => ({
        getValues: () => {
          const out = [];
          for (let ri = 0; ri < numRows; ri++) {
            const row = grid[r - 1 + ri] || [];
            const slice = [];
            for (let ci = 0; ci < numCols; ci++) {
              slice.push(row[c - 1 + ci] !== undefined ? row[c - 1 + ci] : "");
            }
            out.push(slice);
          }
          return out;
        },
        setValue: (val) => {
          while (grid.length < r) grid.push([]);
          grid[r - 1][c - 1] = val;
        },
        setValues: (vals) => {
          for (let ri = 0; ri < vals.length; ri++) {
            while (grid.length < r + ri) grid.push([]);
            for (let ci = 0; ci < vals[ri].length; ci++) {
              grid[r - 1 + ri][c - 1 + ci] = vals[ri][ci];
            }
          }
        },
        setBackground: function () { return this; },
        setFontColor: function () { return this; },
        setFontWeight: function () { return this; },
        setHorizontalAlignment: function () { return this; },
      }),
    };
    sheetsStore[name] = sheetObj;
    return sheetObj;
  }

  const ssMock = {
    getSheetByName: (name) => sheetsStore[name] || null,
    insertSheet: (name) => makeSheet(name),
    getSheets: () => Object.values(sheetsStore),
  };

  const ctx = {
    console,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    Date,
    JSON,
    RegExp,
    Error,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    SpreadsheetApp: { getActiveSpreadsheet: () => ssMock },
    Utilities: { formatDate: (d) => d.toISOString() },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: () => "1",
        setProperty: () => {},
      }),
    },
    Session: { getScriptTimeZone: () => "Asia/Kolkata" },
  };
  vm.createContext(ctx);
  vm.runInContext(gsCode, ctx);
  ctx.ensureAllSheetsExist_();
  return { ctx, sheetsStore };
}

test("family member CRUD helpers add, edit in-place, delete, and sync flat & active renterHistory", () => {
  const ctx = loadClientContexts();
  const initialList = [
    { id: "fm_1", name: "Neha Sharma", relation: "Spouse", age: "29", mobile: "+91 9811111111", aadhaar: "" },
    { id: "fm_2", name: "Aarav Sharma", relation: "Son", age: "8", mobile: "", aadhaar: "" },
  ];

  // Add
  const added = ctx.upsertFamilyMemberInList(initialList, {
    id: "fm_3",
    name: "Rohan Sharma",
    relation: "Father",
    age: "58",
    mobile: "+91 9822222222",
    aadhaar: "1234-5678-9012",
  });
  assert.equal(added.ok, true);
  assert.equal(added.isEdit, false);
  assert.equal(added.list.length, 3);

  // Reject empty name
  const badAdd = ctx.upsertFamilyMemberInList(added.list, { id: "fm_bad", name: "   " });
  assert.equal(badAdd.ok, false);
  assert.equal(badAdd.list.length, 3);

  // Edit in place
  const edited = ctx.upsertFamilyMemberInList(added.list, {
    id: "fm_2",
    name: "Aarav Sharma",
    relation: "Son",
    age: "9",
    mobile: "+91 9800000000",
    aadhaar: "",
  });
  assert.equal(edited.ok, true);
  assert.equal(edited.isEdit, true);
  assert.equal(edited.list.length, 3);
  assert.equal(edited.list[1].id, "fm_2");
  assert.equal(edited.list[1].age, "9");
  assert.equal(edited.list[1].mobile, "+91 9800000000");

  // Remove
  const afterDelete = ctx.removeFamilyMemberFromList(edited.list, "fm_1");
  assert.equal(afterDelete.length, 2);
  assert.equal(afterDelete.some((m) => m.id === "fm_1"), false);

  // Workspace sync
  const ws = {
    properties: [{ id: "p1", name: "Tower A" }],
    flats: [{ id: "f1", propertyId: "p1", flatName: "101", uniqueId: "115", renterName: "Amit Sharma", familyMembers: initialList, totalFamilyMembers: 3 }],
    renterHistory: [
      { id: "h_active", flatId: "f1", uniqueId: "115", renterName: "Amit Sharma", status: "Active", familyMembers: initialList, totalFamilyMembers: 3 },
      { id: "h_old", flatId: "f1", uniqueId: "101", renterName: "Old Tenant", status: "Left", familyMembers: [{ id: "fm_old", name: "Old", relation: "Spouse" }], totalFamilyMembers: 2 },
    ],
    bills: [],
    expenses: [],
    messages: [],
  };

  const wsRes = ctx.applyFamilyMembersUpdateToWorkspace({
    workspace: ws,
    flatId: "f1",
    familyMembers: afterDelete,
  });
  assert.equal(wsRes.updatedFlat.familyMembers.length, 2);
  assert.equal(wsRes.updatedFlat.totalFamilyMembers, 3);
  assert.equal(wsRes.nextWorkspace.renterHistory[0].familyMembers.length, 2);
  assert.equal(wsRes.nextWorkspace.renterHistory[0].totalFamilyMembers, 3);
  // Old left renter untouched
  assert.equal(wsRes.nextWorkspace.renterHistory[1].familyMembers.length, 1);
});

test("executeFlatShiftTransfer automatically shifts family members to target flat and clears vacated source flat", () => {
  const ctx = loadClientContexts();
  const family = [
    { id: "fm_101", name: "Priya Verma", relation: "Spouse", age: "31", mobile: "+91 9811112222", aadhaar: "1111-2222-3333" },
    { id: "fm_102", name: "Kabir Verma", relation: "Son", age: "6", mobile: "", aadhaar: "" },
  ];
  const sourceFlat = {
    id: "flat_1",
    propertyId: "prop_1",
    flatName: "Flat 101",
    renterName: "Rahul Verma",
    uniqueId: "115",
    renterId: "115",
    renterStatus: "Active",
    familyMembers: family,
    totalFamilyMembers: 3,
    rentAmount: 12000,
  };
  const targetFlat = {
    id: "flat_2",
    propertyId: "prop_1",
    flatName: "Flat 202",
    renterName: "",
    renterStatus: "Vacant",
    familyMembers: [],
    totalFamilyMembers: 0,
  };
  const prop = { id: "prop_1", name: "Green Valley" };
  const result = ctx.executeFlatShiftTransfer({
    sourceFlat,
    sourceDraft: null,
    sourceProperty: prop,
    targetFlat,
    targetProperty: prop,
    existingHistory: [{ id: "hist_old", flatId: "flat_1", uniqueId: "115", renterName: "Rahul Verma", status: "Active", familyMembers: family }],
    bills: [],
    nowMs: 1730000000000,
  });

  assert.equal(result.ok, true);
  assert.equal(result.shiftedTargetFlat.familyMembers.length, 2);
  assert.equal(result.shiftedTargetFlat.familyMembers[0].name, "Priya Verma");
  assert.equal(result.shiftedTargetFlat.familyMembers[1].name, "Kabir Verma");
  assert.equal(result.shiftedTargetFlat.totalFamilyMembers, 3);
  assert.equal(result.activeTargetHistoryRecord.familyMembers.length, 2);
  assert.equal(result.vacatedSourceFlat.familyMembers.length, 0);
  assert.equal(result.vacatedSourceFlat.totalFamilyMembers, 0);
});

test("saveFamilyMembersToAppsScript sends save_family_members JSON and falls back cleanly to FormData", async () => {
  const calls = [];
  const ctxPrimary = loadClientContexts({
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, savedToSheets: true }) };
    },
  });
  const res1 = await ctxPrimary.saveFamilyMembersToAppsScript({
    flat: { id: "flat_1", propertyId: "prop_1", flatName: "101", uniqueId: "115", renterName: "Amit" },
    prop: { id: "prop_1", name: "Skyline" },
    familyMembers: [{ id: "fm_1", name: "Neha", relation: "Spouse", age: "28", mobile: "+91 9811111111", aadhaar: "" }],
    totalFamilyMembers: 2,
  });
  assert.equal(res1.ok, true);
  assert.equal(calls.length, 1);
  const sentBody = JSON.parse(calls[0].init.body);
  assert.equal(sentBody.action, "save_family_members");
  assert.equal(sentBody.flatId, "flat_1");
  assert.equal(sentBody.familyMembers.length, 1);
  assert.equal(sentBody.familyMembers[0].name, "Neha");

  // Legacy Apps Script fallback when save_family_members returns Unsupported action
  const fallbackCalls = [];
  const ctxFallback = loadClientContexts({
    fetchImpl: async (url, init) => {
      fallbackCalls.push(init);
      if (typeof init.body === "string") {
        return { ok: true, status: 200, text: async () => JSON.stringify({ ok: false, error: "Unsupported action: save_family_members" }) };
      }
      return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true }) };
    },
  });
  const res2 = await ctxFallback.saveFamilyMembersToAppsScript({
    flat: { id: "flat_1", propertyId: "prop_1", flatName: "101", uniqueId: "115", renterName: "Amit", renterStatus: "Active" },
    prop: { id: "prop_1", name: "Skyline" },
    familyMembers: [{ id: "fm_1", name: "Neha", relation: "Spouse", age: "28", mobile: "+91 9811111111", aadhaar: "" }],
    totalFamilyMembers: 2,
  });
  assert.equal(res2.ok, true);
  assert.equal(res2.fallbackFormData, true);
  assert.equal(fallbackCalls.length, 3); // JSON + Renter FormData + Flat FormData
  assert.equal(fallbackCalls[1].body.toObject().family_count, "1");
  assert.equal(fallbackCalls[1].body.toObject().family_0_name, "Neha");
  assert.equal(fallbackCalls[2].body.toObject().family_count, "1");
});

test("Apps Script saveFamilyMembersLocked_, syncFamilyMembersFromFormFields_(0), and shiftFlatTenantById_ preserve and move FamilyMembers cleanly", () => {
  const { ctx } = loadAppsScriptContextWithMockSheets();
  ctx.upsertRowFixed_("Property", "ID", "prop_1", { ID: "prop_1", Name: "Sunrise" });
  ctx.upsertRowFixed_("Flat", "ID", "flat_src", {
    ID: "flat_src",
    Property_ID: "prop_1",
    Flat_Name: "101",
    "Unique ID": "115",
    Renter_Name: "Amit",
    Renter_Status: "Active",
    Total_Family_Members: 1,
  });
  ctx.upsertRowFixed_("Flat", "ID", "flat_dst", {
    ID: "flat_dst",
    Property_ID: "prop_1",
    Flat_Name: "202",
    Renter_Status: "Vacant",
    Total_Family_Members: 0,
  });
  ctx.upsertRowFixed_("Renter", "ID", "hist_flat_src_115", {
    ID: "hist_flat_src_115",
    "Unique ID": "115",
    Property_ID: "prop_1",
    Property_Name: "Sunrise",
    Flat_ID: "flat_src",
    Flat_Name: "101",
    Renter_Name: "Amit",
    Status: "Active",
    Total_Family_Members: 1,
  });

  // 1. Add and edit via save_family_members
  const saveRes = ctx.handleWriteActionLocked_("save_family_members", {
    flatId: "flat_src",
    familyMembers: [
      { id: "fm_1", name: "Neha", relation: "Spouse", age: "29", mobile: "+91 9811111111", aadhaar: "" },
      { id: "fm_2", name: "Aarav", relation: "Son", age: "7", mobile: "", aadhaar: "" },
    ],
    totalFamilyMembers: 3,
  });
  assert.equal(saveRes.ok, true);
  assert.equal(saveRes.familyMembers.length, 2);
  let famMap = ctx.readFamilyMembersByFlat_();
  assert.equal((famMap.flat_src || []).length, 2);

  // 2. Shift flat even when incomingTarget.familyMembers is [] (must fall back to source.familyMembers) and ensure no ID collision
  const shiftRes = ctx.shiftFlatTenantById_("flat_src", "flat_dst", {
    targetFlat: { id: "flat_dst", familyMembers: [] },
  });
  assert.equal(shiftRes.ok, true);
  famMap = ctx.readFamilyMembersByFlat_();
  assert.equal((famMap.flat_src || []).length, 0);
  assert.equal((famMap.flat_dst || []).length, 2);
  assert.equal(famMap.flat_dst[0].name, "Neha");
  assert.equal(famMap.flat_dst[1].name, "Aarav");

  // 3. Form deletion with numeric 0 must remove existing rows instead of skipping
  ctx.syncFamilyMembersFromFormFields_("flat_dst", { family_count: 0 });
  famMap = ctx.readFamilyMembersByFlat_();
  assert.equal((famMap.flat_dst || []).length, 0);
});

test("Family Member modal UI exposes Edit and always confirms Delete with Yes, Delete and Cancel", () => {
  const flatJs = fs.readFileSync(path.join(__dirname, "../js/page-flat.js"), "utf8");
  const bootstrapJs = fs.readFileSync(path.join(__dirname, "../js/app-bootstrap.js"), "utf8");

  assert.match(flatJs, /data-edit-fm="/);
  assert.match(flatJs, /data-remove-fm="/);
  assert.match(flatJs, /data-action="save-edit-family-member"/);
  assert.match(flatJs, /data-action="cancel-edit-family-member"/);
  assert.match(flatJs, /data-testid="family-members-list"/);

  assert.match(bootstrapJs, /cancelLabel:\s*"Cancel"/);
  assert.match(bootstrapJs, /confirmLabel:\s*"Yes, Delete"/);
  assert.match(bootstrapJs, /await persistProfileFamilyMembers\(/);
});

test("leaving renter preserves family members in Renter History, FormData, mergeWorkspace, and Apps Script", () => {
  const ctx = loadClientContexts();
  const family = [
    { id: "fm_1", name: "Neha Sharma", relation: "Spouse", age: "29", mobile: "+91 9811111111", aadhaar: "1234-5678-9012" },
    { id: "fm_2", name: "Aarav Sharma", relation: "Son", age: "7", mobile: "", aadhaar: "" },
  ];
  const prop = { id: "prop_1", name: "Sunrise" };
  const flat = {
    id: "flat_101",
    propertyId: "prop_1",
    flatName: "101",
    uniqueId: "115",
    renterName: "Amit Sharma",
    renterStatus: "Active",
    familyMembers: family,
    totalFamilyMembers: 3,
    rentAmount: 15000,
  };

  // 1. Archive on Left clones family members into history and clears resetFlat
  const { archivedRecord, resetFlat, nextHistory } = ctx.archiveAndResetFlatOnLeft({
    flat,
    draft: { ...flat, renterStatus: "Left", endDate: "2026-12-18" },
    property: prop,
    existingHistory: [],
    nowMs: 1734500000000,
  });
  assert.equal(archivedRecord.status, "Left");
  assert.equal(archivedRecord.totalFamilyMembers, 3);
  assert.equal(archivedRecord.familyMembers.length, 2);
  assert.equal(archivedRecord.familyMembers[0].name, "Neha Sharma");
  assert.equal(archivedRecord.familyMembers[0].aadhaar, "1234-5678-9012");
  assert.equal(resetFlat.familyMembers.length, 0);
  assert.equal(resetFlat.totalFamilyMembers, 0);

  // 2. buildRenterFormData includes familyMembersJson and archivedFamilyMembersJson
  const fdObj = ctx.buildRenterFormData({
    flat: { ...flat, ...archivedRecord, id: flat.id, renterStatus: "Left" },
    prop,
    archived: archivedRecord,
    historyOnly: true,
    recordId: archivedRecord.id,
  }).toObject();
  const parsedSent = JSON.parse(fdObj.familyMembersJson);
  const parsedArch = JSON.parse(fdObj.archivedFamilyMembersJson);
  assert.equal(parsedSent.length, 2);
  assert.equal(parsedSent[0].name, "Neha Sharma");
  assert.equal(parsedArch.length, 2);
  assert.equal(parsedArch[1].name, "Aarav Sharma");

  // 3. mergeWorkspacePreservingTransferFields preserves familyMembers when backend record omits them
  const merged = ctx.mergeWorkspacePreservingTransferFields(
    { properties: [prop], flats: [resetFlat], renterHistory: nextHistory, bills: [], expenses: [], messages: [] },
    {
      properties: [prop],
      flats: [resetFlat],
      renterHistory: [{ ...archivedRecord, familyMembers: [], totalFamilyMembers: 1 }],
      bills: [],
      expenses: [],
      messages: [],
    }
  );
  assert.equal(merged.renterHistory[0].familyMembers.length, 2);
  assert.equal(merged.renterHistory[0].familyMembers[0].name, "Neha Sharma");
  assert.equal(merged.renterHistory[0].totalFamilyMembers, 3);

  // 4. Apps Script round-trip keeps FamilyMembers history rows even after active Flat rows are wiped
  const { ctx: gs } = loadAppsScriptContextWithMockSheets();
  gs.upsertRowFixed_("Property", "ID", "prop_1", { ID: "prop_1", Name: "Sunrise" });
  gs.upsertRowFixed_("Flat", "ID", "flat_101", {
    ID: "flat_101",
    Property_ID: "prop_1",
    Flat_Name: "101",
    "Unique ID": "115",
    Renter_Name: "Amit Sharma",
    Renter_Status: "Active",
    Total_Family_Members: 3,
  });
  gs.upsertRowFixed_("Renter", "ID", archivedRecord.id, gs.renterHistoryToFields_(archivedRecord));
  gs.syncRenterHistoryFamilyMembers_(archivedRecord.id, archivedRecord.uniqueId, archivedRecord.familyMembers);
  gs.syncFamilyMembers_("flat_101", []); // simulate Vacant reset clearing active FamilyMembers sheet
  const gsHist = gs.readRenterHistory_();
  assert.equal(gsHist.length, 1);
  assert.equal(gsHist[0].status, "Left");
  assert.equal(gsHist[0].familyMembers.length, 2);
  assert.equal(gsHist[0].familyMembers[0].name, "Neha Sharma");
  assert.equal(gsHist[0].familyMembers[1].age, "7");
  assert.equal((gs.readFamilyMembersByFlat_().flat_101 || []).length, 0);
});

test("saveFamilyMembersLocked_ updates Renter sheet Family_Members JSON and shift keeps history familyMembers", () => {
  const { ctx } = loadAppsScriptContextWithMockSheets();
  ctx.upsertRowFixed_("Property", "ID", "prop_1", { ID: "prop_1", Name: "Sunrise" });
  ctx.upsertRowFixed_("Flat", "ID", "flat_src", {
    ID: "flat_src",
    Property_ID: "prop_1",
    Flat_Name: "101",
    "Unique ID": "115",
    Renter_Name: "Amit",
    Renter_Status: "Active",
    Total_Family_Members: 1,
  });
  ctx.upsertRowFixed_("Flat", "ID", "flat_dst", {
    ID: "flat_dst",
    Property_ID: "prop_1",
    Flat_Name: "202",
    Renter_Status: "Vacant",
    Total_Family_Members: 0,
  });
  ctx.upsertRowFixed_("Renter", "ID", "hist_flat_src_115", {
    ID: "hist_flat_src_115",
    "Unique ID": "115",
    Property_ID: "prop_1",
    Property_Name: "Sunrise",
    Flat_ID: "flat_src",
    Flat_Name: "101",
    Renter_Name: "Amit",
    Status: "Active",
    Total_Family_Members: 1,
  });

  ctx.handleWriteActionLocked_("save_family_members", {
    flatId: "flat_src",
    familyMembers: [{ id: "fm_1", name: "Neha", relation: "Spouse", age: "29", mobile: "+91 9811111111", aadhaar: "1111-2222-3333" }],
    totalFamilyMembers: 2,
  });

  let hist = ctx.readRenterHistory_();
  assert.equal(hist[0].familyMembers.length, 1);
  assert.equal(hist[0].familyMembers[0].name, "Neha");

  const shiftRes = ctx.shiftFlatTenantById_("flat_src", "flat_dst", { targetFlat: { id: "flat_dst" } });
  assert.equal(shiftRes.ok, true);
  hist = ctx.readRenterHistory_();
  const oldRec = hist.find((h) => h.status === "Shifted");
  const newRec = hist.find((h) => h.status === "Active");
  assert.equal(oldRec.familyMembers.length, 1);
  assert.equal(oldRec.familyMembers[0].name, "Neha");
  assert.equal(newRec.familyMembers.length, 1);
  assert.equal(newRec.familyMembers[0].name, "Neha");
});

test("Renter History profile UI renders full saved family member details for Left renter", () => {
  const flatJs = fs.readFileSync(path.join(__dirname, "../js/page-flat.js"), "utf8");
  assert.match(flatJs, /data-testid="renter-history-family-profiles"/);
  assert.match(flatJs, /data-testid="rh-family-member-/);
  assert.match(flatJs, /yrs/);
  assert.match(flatJs, /Aadhaar: \$\{fm\.aadhaar\}/);
});

