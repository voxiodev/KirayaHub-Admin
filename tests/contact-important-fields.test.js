"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadAlertsContext() {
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
    document: { getElementById: () => null },
    IST_TIMEZONE: "Asia/Kolkata",
    IST_OFFSET_MS: 19800000,
    MONTH_KEY_RE: /^(\d{4})-(0[1-9]|1[0-2])$/,
    DATE_RE: /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/,
    INDIAN_PHONE_PREFIX: "+91 ",
    INDIAN_PHONE_STORAGE_PREFIX: "+91",
    INDIAN_PHONE_DIGIT_LENGTH: 10,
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
    state: {
      workspace: { properties: [], flats: [], bills: [], renterHistory: [] },
      landFd: {},
      adminPanel: {
        activeTab: "contact",
        notifications: [],
        reminders: [],
        mediaRequests: [],
        utrPayments: [],
        tickets: [],
        contactSettings: [],
        contactScopeKey: "all",
        contactDraft: { name: "", phone: "", email: "", secondaryPhone: "", address: "" },
        notifDraft: { title: "", message: "", target: "all", priority: "normal", expireDays: "7" },
        reminderDraft: { title: "", description: "", target: "all", monthKey: "2026-12", reminderDate: "2026-12-05" },
      },
    },
  };
  vm.createContext(ctx);
  const utilsSrc = fs.readFileSync(path.join(__dirname, "..", "js", "utils.js"), "utf8");
  const pageAlertsSrc = fs.readFileSync(path.join(__dirname, "..", "js", "page-alerts.js"), "utf8");
  vm.runInContext(utilsSrc, ctx, { filename: "js/utils.js" });
  vm.runInContext(pageAlertsSrc, ctx, { filename: "js/page-alerts.js" });
  return ctx;
}

const ctx = loadAlertsContext();

test("Contact Info form marks Contact Name, Support Email, Secondary Phone, and Address as important and required", () => {
  const html = ctx.renderAdminControlOverlayPanel([], []);
  for (const id of [
    "kh-ap-contact-name",
    "kh-ap-contact-email",
    "kh-ap-contact-phone2",
    "kh-ap-contact-address",
  ]) {
    const labelMatch = html.match(new RegExp(`<label for="${id}"[^>]*>([\\s\\S]*?)<\\/label>`));
    assert.ok(labelMatch, `Label for ${id} should exist`);
    assert.match(labelMatch[0], /kh-contact-important-label/);
    assert.match(labelMatch[1], /kh-contact-req-star/);
    assert.match(labelMatch[1], /Important/);

    const inputMatch = html.match(new RegExp(`<input id="${id}"[^>]*>`));
    assert.ok(inputMatch, `Input ${id} should exist`);
    assert.match(inputMatch[0], /\brequired\b/);
    assert.match(inputMatch[0], /kh-contact-important-input/);
  }
});

test("app-bootstrap contact form submit handler validates required email, secondary phone, and address", () => {
  const bootSrc = fs.readFileSync(path.join(__dirname, "..", "js", "app-bootstrap.js"), "utf8");
  const blockMatch = bootSrc.match(/if \(form\.id === "kh-ap-contact-form"\) \{[\s\S]*?rowPayload/);
  assert.ok(blockMatch, "Contact form handler should exist");
  const block = blockMatch[0];
  assert.match(block, /validateIndianPhone\(phone2El\?\.value \|\| "", \{ required: true, label: "Secondary \/ Emergency Phone" \}\)/);
  assert.match(block, /if \(!email\)/);
  assert.match(block, /if \(!address\)/);
});

test("styles.css styles important contact labels and inputs for both light and dark modes", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "css", "styles.css"), "utf8");
  assert.match(css, /\[data-theme="light"\] \.kh-admin-overlay-panel input\.kh-contact-important-input/);
  assert.match(css, /\[data-theme="dark"\] \.kh-admin-overlay-panel input\.kh-contact-important-input/);
  assert.match(css, /\[data-theme="light"\] \.kh-admin-overlay-panel \.kh-contact-imp-tag/);
  assert.match(css, /\[data-theme="dark"\] \.kh-admin-overlay-panel \.kh-contact-imp-tag/);
});
