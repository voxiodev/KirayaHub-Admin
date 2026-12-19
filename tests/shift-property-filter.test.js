const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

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
    loadFlatUtilityRates: () => ({ elec: 0, png: 0, water: 0 }),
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

test("Shift Renter property filter dropdown only shows properties with vacant flats", () => {
  const ctx = loadFlatRenderContext();
  const properties = [
    { id: "prop_full", name: "Occupied Heights" },
    { id: "prop_vac", name: "Vacant Residency" },
    { id: "prop_src", name: "Source Plaza" },
  ];
  const flats = [
    { id: "flat_s1", propertyId: "prop_src", flatName: "101", renterName: "Amit", renterStatus: "Active" },
    { id: "flat_f1", propertyId: "prop_full", flatName: "201", renterName: "Rohit", renterStatus: "Active" },
    { id: "flat_v1", propertyId: "prop_vac", flatName: "301", renterName: "", renterStatus: "Vacant" },
  ];
  vm.runInContext(
    `state.workspace = ${JSON.stringify({ properties, flats, bills: [], renterHistory: [], expenses: [], messages: [] })};
     state.profileShiftModalOpen = true;
     state.profileShiftPropertyFilter = "all";
     state.profileShiftTargetFlatId = "";
     state.profileDraft = null;`,
    ctx
  );

  const html = vm.runInContext(
    `renderTabProfile(${JSON.stringify(properties[2])}, ${JSON.stringify(flats[0])})`,
    ctx
  );
  const selectMatch = html.match(/<select[^>]*id="kh-shift-property-filter"[^>]*>([\s\S]*?)<\/select>/);
  assert.ok(selectMatch, "Expected #kh-shift-property-filter select element");
  const selectHtml = selectMatch[1];

  assert.match(selectHtml, /All Properties \(1 Vacant Flat\)/);
  assert.match(selectHtml, /Vacant Residency \(1 Vacant\)/);
  assert.doesNotMatch(selectHtml, /Occupied Heights/);
  assert.doesNotMatch(selectHtml, /Source Plaza/);
  assert.doesNotMatch(html, /No vacant flats available in this property/);
});

test("Shift Renter property filter shows No Vacant Flats Available when zero vacant flats exist", () => {
  const ctx = loadFlatRenderContext();
  const properties = [
    { id: "prop_1", name: "Tower A" },
    { id: "prop_2", name: "Tower B" },
  ];
  const flats = [
    { id: "flat_1", propertyId: "prop_1", flatName: "101", renterName: "Amit", renterStatus: "Active" },
    { id: "flat_2", propertyId: "prop_2", flatName: "201", renterName: "Priya", renterStatus: "Active" },
  ];
  vm.runInContext(
    `state.workspace = ${JSON.stringify({ properties, flats, bills: [], renterHistory: [], expenses: [], messages: [] })};
     state.profileShiftModalOpen = true;
     state.profileShiftPropertyFilter = "prop_2";
     state.profileDraft = null;`,
    ctx
  );

  const html = vm.runInContext(
    `renderTabProfile(${JSON.stringify(properties[0])}, ${JSON.stringify(flats[0])})`,
    ctx
  );
  const selectMatch = html.match(/<select[^>]*id="kh-shift-property-filter"[^>]*>([\s\S]*?)<\/select>/);
  assert.ok(selectMatch, "Expected #kh-shift-property-filter select element");
  const selectHtml = selectMatch[1];

  assert.match(selectHtml, /No Vacant Flats Available \(0\)/);
  assert.doesNotMatch(selectHtml, /Tower A/);
  assert.doesNotMatch(selectHtml, /Tower B/);
  assert.match(html, /No vacant flats available across your properties\./);
});
