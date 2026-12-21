const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadUtilsContext() {
  const codeConfig = fs.readFileSync(path.join(__dirname, "../js/config.js"), "utf8");
  const codeUtils = fs.readFileSync(path.join(__dirname, "../js/utils.js"), "utf8");
  const ctx = {
    console,
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    Date,
    JSON,
    RegExp,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    window: { location: { href: "http://localhost:3000/flat.html" } },
    document: {},
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  };
  vm.createContext(ctx);
  vm.runInContext(codeConfig, ctx);
  vm.runInContext(codeUtils, ctx);
  return ctx;
}

test("getRenterProfileAccessState enables fields and shows only Active/Left when flat is Active", () => {
  const ctx = loadUtilsContext();
  const activeFlat = {
    id: "flat_101",
    flatName: "Flat 101",
    renterName: "Amit Sharma",
    renterStatus: "Active",
  };
  const access = ctx.getRenterProfileAccessState(activeFlat);
  assert.equal(access.isVacant, false);
  assert.equal(access.isActive, true);
  assert.equal(access.fieldsDisabled, false);
  assert.equal(access.statusLocked, false);
  assert.equal(access.canSaveRenterProfile, true);
  assert.deepEqual(Array.from(access.statusOptions), ["Active", "Left"]);
  assert.equal(access.statusOptions.includes("Vacant"), false);
});

test("getRenterProfileAccessState disables fields and locks status to Vacant when flat is Vacant", () => {
  const ctx = loadUtilsContext();
  const vacantFlat = {
    id: "flat_101",
    flatName: "Flat 101",
    renterName: "",
    renterStatus: "Vacant",
  };
  const access = ctx.getRenterProfileAccessState(vacantFlat);
  assert.equal(access.isVacant, true);
  assert.equal(access.isActive, false);
  assert.equal(access.fieldsDisabled, true);
  assert.equal(access.statusLocked, true);
  assert.equal(access.canSaveRenterProfile, false);
  assert.deepEqual(Array.from(access.statusOptions), ["Vacant"]);

  const namelessActive = {
    id: "flat_102",
    flatName: "Flat 102",
    renterName: "   ",
    renterStatus: "Active",
  };
  const accessNameless = ctx.getRenterProfileAccessState(namelessActive);
  assert.equal(accessNameless.isVacant, true);
  assert.equal(accessNameless.fieldsDisabled, true);
  assert.equal(accessNameless.statusLocked, true);
  assert.deepEqual(Array.from(accessNameless.statusOptions), ["Vacant"]);
});

test("Active -> Left archival moves complete renter record to Renter History, resets all fields, and locks flat as Vacant", () => {
  const ctx = loadUtilsContext();
  const flat = {
    id: "flat_101",
    propertyId: "prop_1",
    flatName: "Flat 101",
    uniqueId: "KH-9001",
    renterId: "KH-9001",
    renterName: "Amit Sharma",
    aadhaarNumber: "1234-5678-9012",
    mobileNumber: "+91 9876543210",
    altMobileNumber: "+91 9123456789",
    address: "12 MG Road, Delhi",
    rentPaymentMode: "Advance",
    totalFamilyMembers: 3,
    familyMembers: [{ id: "fm_1", name: "Neha Sharma", relation: "Spouse", age: "29", mobile: "+91 9811111111", aadhaar: "" }],
    renterStatus: "Active",
    joinDate: "2025-02-01",
    endDate: "",
    renterPhotoUrl: "https://example.com/photo.jpg",
    aadhaarFrontUrl: "https://example.com/front.jpg",
    aadhaarBackUrl: "https://example.com/back.jpg",
    rentAmount: 15000,
    electricityFixedRate: 8,
    pngFixedRate: 45,
    waterFixedRate: 25,
    lastElectricityReading: 320,
    lastPngReading: 90,
    lastWaterReading: 45,
  };
  const draft = {
    ...flat,
    renterStatus: "Left",
    endDate: "2026-12-11",
  };
  const property = { id: "prop_1", name: "Sunrise Residency" };

  const { archivedRecord, resetFlat, nextHistory } = ctx.archiveAndResetFlatOnLeft({
    flat,
    draft,
    property,
    existingHistory: [],
    nowMs: Date.UTC(2026, 11, 11, 10, 0, 0),
  });

  // 1. Complete record archived to Renter History with status Left
  assert.equal(nextHistory.length, 1);
  assert.equal(archivedRecord.status, "Left");
  assert.equal(archivedRecord.renterName, "Amit Sharma");
  assert.equal(archivedRecord.aadhaarNumber, "1234-5678-9012");
  assert.equal(archivedRecord.mobileNumber, "+91 9876543210");
  assert.equal(archivedRecord.altMobileNumber, "+91 9123456789");
  assert.equal(archivedRecord.address, "12 MG Road, Delhi");
  assert.equal(archivedRecord.joinDate, "2025-02-01");
  assert.equal(archivedRecord.endDate, "2026-12-11");
  assert.equal(archivedRecord.totalFamilyMembers, 3);
  assert.equal(archivedRecord.familyMembers.length, 1);
  assert.equal(archivedRecord.renterPhotoUrl, "https://example.com/photo.jpg");

  // 2. All renter fields cleared and flat automatically changed to Vacant
  assert.equal(resetFlat.renterStatus, "Vacant");
  assert.equal(resetFlat.status, "Vacant");
  assert.equal(resetFlat.renterName, "");
  assert.equal(resetFlat.aadhaarNumber, "");
  assert.equal(resetFlat.mobileNumber, "");
  assert.equal(resetFlat.altMobileNumber, "");
  assert.equal(resetFlat.address, "");
  assert.equal(resetFlat.totalFamilyMembers, 0);
  assert.equal(resetFlat.familyMembers.length, 0);
  assert.equal(resetFlat.joinDate, "");
  assert.equal(resetFlat.endDate, "");
  assert.equal(resetFlat.uniqueId, "");
  assert.equal(resetFlat.renterPhotoUrl, "");

  // 3. Resulting Vacant flat locks all renter profile fields and status dropdown
  const postAccess = ctx.getRenterProfileAccessState(resetFlat);
  assert.equal(postAccess.isVacant, true);
  assert.equal(postAccess.fieldsDisabled, true);
  assert.equal(postAccess.statusLocked, true);
  assert.deepEqual(Array.from(postAccess.statusOptions), ["Vacant"]);
});

function loadFlatRenderContext() {
  const codeConfig = fs.readFileSync(path.join(__dirname, "../js/config.js"), "utf8");
  const codeUtils = fs.readFileSync(path.join(__dirname, "../js/utils.js"), "utf8");
  const codePageFlat = fs.readFileSync(path.join(__dirname, "../js/page-flat.js"), "utf8");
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
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    iconHtml: () => "",
    resolveRenterAvatarUrl: (u) => u || "",
    loadFlatUtilityRates: () => ({ elec: 8, png: 45, water: 25 }),
    getProfileFixedUtilityRates: (_flat, r) => r,
    window: { location: { href: "http://localhost:3000/flat.html" } },
    document: {},
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  };
  vm.createContext(ctx);
  vm.runInContext(codeConfig, ctx);
  vm.runInContext(codeUtils, ctx);
  vm.runInContext(codePageFlat, ctx);
  return ctx;
}

function getTagByAttr(html, tagName, attrNeedle) {
  const re = new RegExp(`<${tagName}\\b[^>]*${attrNeedle}[^>]*>`, "g");
  return html.match(re) || [];
}

function hasDisabledAttr(tag) {
  const withoutClass = tag.replace(/\bclass="[^"]*"/g, "");
  return /(?:^|\s)disabled(?:\s|=|\/?>|$)/i.test(withoutClass);
}

function hasReadonlyAttr(tag) {
  const withoutClass = tag.replace(/\bclass="[^"]*"/g, "");
  return /(?:^|\s)readonly(?:\s|=|\/?>|$)/i.test(withoutClass);
}

test("renderTabProfile disables all profile cards and interactive controls when flat is Vacant", () => {
  const ctx = loadFlatRenderContext();
  const property = { id: "prop_1", name: "Sunrise Residency" };
  const vacantFlat = {
    id: "flat_vac",
    propertyId: "prop_1",
    flatName: "Flat 102",
    renterName: "",
    renterStatus: "Vacant",
    renterPhotoUrl: "https://example.com/photo.jpg",
    aadhaarFrontUrl: "",
    aadhaarBackUrl: "",
    rentAmount: 12000,
    electricityFixedRate: 8,
    pngFixedRate: 45,
    waterFixedRate: 25,
    bhkDetails: { flatLocation: "1st Floor", rooms: 2, halls: 1, kitchens: 1, bathrooms: 1, balconies: 1, acs: 1, fans: 3 },
    checklist: { ceilingFans: 3, ledBulbs: 4, doorKeys: 2, geysers: 1, sealStatus: "Intact", paintStatus: "Good", remarks: "" },
  };
  vm.runInContext(
    `state.workspace = ${JSON.stringify({ properties: [property], flats: [vacantFlat], bills: [], renterHistory: [], expenses: [], messages: [] })};
     state.profileShiftModalOpen = false;
     state.driveMonitorScanning = false;
     state.profileDraft = null;`,
    ctx
  );

  const html = vm.runInContext(
    `renderTabProfile(${JSON.stringify(property)}, ${JSON.stringify(vacantFlat)})`,
    ctx
  );

  // All 4 secondary cards carry data-vacant-locked="true"
  for (const testId of ["profile-docs-card", "profile-utility-card", "profile-bhk-card", "profile-checklist-card"]) {
    const tags = getTagByAttr(html, "div", `data-testid="${testId}"`);
    assert.equal(tags.length, 1, `Expected card ${testId}`);
    assert.match(tags[0], /data-vacant-locked="true"/, `${testId} should be vacant-locked`);
  }

  // Status select and action buttons are disabled
  for (const testId of ["profile-renter-status-select", "profile-sync-drive-btn", "save-utility-rates-btn", "save-bhk-btn", "save-checklist-btn"]) {
    const matches = html.match(new RegExp(`<(?:button|select)\\b[^>]*data-testid="${testId}"[^>]*>`));
    assert.ok(matches, `Expected control ${testId}`);
    assert.equal(hasDisabledAttr(matches[0]), true, `${testId} should be disabled when flat is vacant`);
  }

  // Doc upload/download/delete/zoom controls are disabled
  const docUploads = getTagByAttr(html, "input", 'data-doc-upload="');
  assert.ok(docUploads.length >= 3, "Expected document file inputs");
  for (const tag of docUploads) {
    assert.equal(hasDisabledAttr(tag), true, `Doc upload input should be disabled: ${tag}`);
  }
  for (const tag of getTagByAttr(html, "button", 'data-doc-download="')) {
    assert.equal(hasDisabledAttr(tag), true, `Doc download button should be disabled: ${tag}`);
  }
  for (const tag of getTagByAttr(html, "button", 'data-doc-delete="')) {
    assert.equal(hasDisabledAttr(tag), true, `Doc delete button should be disabled: ${tag}`);
  }
  for (const tag of getTagByAttr(html, "button", 'data-zoom-url="')) {
    assert.equal(hasDisabledAttr(tag), true, `Doc zoom button should be disabled: ${tag}`);
  }

  // BHK location input and stepper buttons are disabled
  for (const tag of getTagByAttr(html, "input", 'data-bhk-field="')) {
    assert.equal(hasDisabledAttr(tag), true, `BHK input should be disabled: ${tag}`);
  }
  const bhkSteps = getTagByAttr(html, "button", 'data-bhk-step="');
  assert.ok(bhkSteps.length > 0, "Expected BHK stepper buttons");
  for (const tag of bhkSteps) {
    assert.equal(hasDisabledAttr(tag), true, `BHK stepper should be disabled: ${tag}`);
  }

  // Checklist inputs and selects are disabled
  const chkControls = [
    ...getTagByAttr(html, "input", 'data-chk-field="'),
    ...getTagByAttr(html, "select", 'data-chk-field="'),
  ];
  assert.ok(chkControls.length >= 7, "Expected checklist inputs and selects");
  for (const tag of chkControls) {
    assert.equal(hasDisabledAttr(tag), true, `Checklist control should be disabled: ${tag}`);
  }

  // All editable utility/profile inputs are disabled (readonly property-level fields stay readonly)
  const profInputs = [
    ...getTagByAttr(html, "input", 'data-prof-field="'),
    ...getTagByAttr(html, "select", 'data-prof-field="'),
  ];
  assert.ok(profInputs.length > 0, "Expected profile/utility inputs");
  for (const tag of profInputs) {
    assert.equal(
      hasDisabledAttr(tag) || hasReadonlyAttr(tag),
      true,
      `Profile/utility control should be disabled or readonly when vacant: ${tag}`
    );
  }
});

test("renderTabProfile keeps Cards 2-5 enabled when flat is Active", () => {
  const ctx = loadFlatRenderContext();
  const property = { id: "prop_1", name: "Sunrise Residency" };
  const activeFlat = {
    id: "flat_act",
    propertyId: "prop_1",
    flatName: "Flat 101",
    renterName: "Amit Sharma",
    renterStatus: "Active",
    renterPhotoUrl: "https://example.com/photo.jpg",
    aadhaarFrontUrl: "",
    aadhaarBackUrl: "",
    rentAmount: 15000,
    electricityFixedRate: 8,
    pngFixedRate: 45,
    waterFixedRate: 25,
    bhkDetails: { flatLocation: "Ground Floor", rooms: 2, halls: 1, kitchens: 1, bathrooms: 1, balconies: 1, acs: 1, fans: 3 },
    checklist: { ceilingFans: 3, ledBulbs: 4, doorKeys: 2, geysers: 1, sealStatus: "Intact", paintStatus: "Good", remarks: "" },
  };
  vm.runInContext(
    `state.workspace = ${JSON.stringify({ properties: [property], flats: [activeFlat], bills: [], renterHistory: [], expenses: [], messages: [] })};
     state.profileShiftModalOpen = false;
     state.driveMonitorScanning = false;
     state.profileDraft = null;`,
    ctx
  );

  const html = vm.runInContext(
    `renderTabProfile(${JSON.stringify(property)}, ${JSON.stringify(activeFlat)})`,
    ctx
  );

  for (const testId of ["profile-docs-card", "profile-utility-card", "profile-bhk-card", "profile-checklist-card"]) {
    const tags = getTagByAttr(html, "div", `data-testid="${testId}"`);
    assert.equal(tags.length, 1, `Expected card ${testId}`);
    assert.match(tags[0], /data-vacant-locked="false"/, `${testId} should be unlocked when active`);
  }

  for (const testId of ["profile-renter-status-select", "profile-sync-drive-btn", "save-utility-rates-btn", "save-bhk-btn", "save-checklist-btn"]) {
    const matches = html.match(new RegExp(`<(?:button|select)\\b[^>]*data-testid="${testId}"[^>]*>`));
    assert.ok(matches, `Expected control ${testId}`);
    assert.equal(hasDisabledAttr(matches[0]), false, `${testId} should be enabled when flat is active`);
  }

  for (const tag of getTagByAttr(html, "input", 'data-doc-upload="')) {
    assert.equal(hasDisabledAttr(tag), false, `Doc upload input should be enabled when active: ${tag}`);
  }
  for (const tag of getTagByAttr(html, "button", 'data-bhk-step="')) {
    assert.equal(hasDisabledAttr(tag), false, `BHK stepper should be enabled when active: ${tag}`);
  }
  for (const tag of [...getTagByAttr(html, "input", 'data-chk-field="'), ...getTagByAttr(html, "select", 'data-chk-field="')]) {
    assert.equal(hasDisabledAttr(tag), false, `Checklist control should be enabled when active: ${tag}`);
  }
});

test("renderTabProfile top 3 cards always use 3-column left/middle/right desktop grid and stack cleanly on mobile", () => {
  const ctx = loadFlatRenderContext();
  const property = { id: "prop_1", name: "Sunrise Residency" };
  const activeFlat = {
    id: "flat_act",
    propertyId: "prop_1",
    flatName: "Flat 101",
    renterName: "Amit Sharma",
    renterStatus: "Active",
    rentAmount: 15000,
    bhkDetails: { flatLocation: "Ground Floor", rooms: 2, halls: 1, kitchens: 1, bathrooms: 1, balconies: 1, acs: 1, fans: 3 },
    checklist: { ceilingFans: 3, ledBulbs: 4, doorKeys: 2, geysers: 1, sealStatus: "Intact", paintStatus: "Good", remarks: "" },
  };
  vm.runInContext(
    `state.workspace = ${JSON.stringify({ properties: [property], flats: [activeFlat], bills: [], renterHistory: [], expenses: [], messages: [] })};
     state.profileShiftModalOpen = false;
     state.driveMonitorScanning = false;
     state.profileDraft = null;`,
    ctx
  );

  const html = vm.runInContext(
    `renderTabProfile(${JSON.stringify(property)}, ${JSON.stringify(activeFlat)})`,
    ctx
  );

  assert.match(html, /class="kh-profile-cards-top-grid grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch" data-testid="profile-top-cards-grid"/);
  const cssSrc = fs.readFileSync(path.join(__dirname, "..", "css", "styles.css"), "utf8");
  assert.match(cssSrc, /\.kh-flat-fullscreen-page \.kh-profile-cards-top-grid\s*\{[\s\S]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*!important;/);
  assert.match(cssSrc, /@media\s*\(min-width:\s*768px\)\s*\{[\s\S]*\.kh-flat-fullscreen-page \.kh-profile-cards-top-grid\s*\{[\s\S]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)\s*!important;/);
});
