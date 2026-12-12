"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function createAlertsContext({ search = "", savedNav = null } = {}) {
  const sessionStore = new Map();
  if (savedNav) {
    sessionStore.set("kh_nav_state", JSON.stringify(savedNav));
  }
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
    URLSearchParams,
    STORAGE_KEYS: { LOCAL_CONTACT_SETTINGS: "kh_contact_settings" },
    loadLocalFallback: (_k, defVal) => defVal,
    NOTIFICATION_QUICK_TEMPLATES: [
      { id: "water", label: "Water Supply", title: "Water", message: "Notice", priority: "normal" },
    ],
    window: {
      location: { pathname: "/alerts.html", search },
      sessionStorage: {
        getItem: (k) => (sessionStore.has(k) ? sessionStore.get(k) : null),
        setItem: (k, v) => sessionStore.set(k, String(v)),
        removeItem: (k) => sessionStore.delete(k),
      },
      localStorage: {
        getItem: () => null,
        setItem: () => {},
        removeItem: () => {},
      },
    },
    document: {
      body: { getAttribute: () => "alerts" },
    },
    getCurrentPageName: () => "alerts",
    getUrlSearchParam: (name) => {
      const qs = new URLSearchParams(search);
      return qs.get(name) || "";
    },
    getResolvedTheme: () => "dark",
    iconHtml: () => "",
    getActiveRegisteredRenterUsers: () => [],
    isUserAccountBlocked: () => false,
    filterAndSortNotifications: () => [],
    buildActiveRenterVerificationCards: () => [],
    countPendingUtrs: () => 0,
    countActiveMaintenanceTickets: () => 0,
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
    state: {
      currentPage: "alerts",
      users: [],
      workspace: { properties: [], flats: [], bills: [], renterHistory: [] },
      adminPanel: {
        activeTab: "notifications",
        notifications: [],
        utrPayments: [],
        tickets: [],
        mediaRenterDocs: [],
        mediaGlobalByMonth: {},
        mediaHistoryPhotos: [],
        reminderDraft: {},
      },
      landFd: { activeTab: "land" },
    },
  };
  vm.createContext(ctx);
  const utilsSrc = fs.readFileSync(path.join(__dirname, "..", "js", "utils.js"), "utf8");
  const pageAlertsSrc = fs.readFileSync(path.join(__dirname, "..", "js", "page-alerts.js"), "utf8");
  vm.runInContext(utilsSrc, ctx, { filename: "js/utils.js" });
  vm.runInContext(pageAlertsSrc, ctx, { filename: "js/page-alerts.js" });
  return ctx;
}

test("normalizeAdminPanelTab accepts valid alerts tabs and falls back to notifications", () => {
  const ctx = createAlertsContext();
  assert.equal(ctx.normalizeAdminPanelTab("notifications"), "notifications");
  assert.equal(ctx.normalizeAdminPanelTab("media"), "media");
  assert.equal(ctx.normalizeAdminPanelTab("utr"), "utr");
  assert.equal(ctx.normalizeAdminPanelTab("tickets"), "tickets");
  assert.equal(ctx.normalizeAdminPanelTab("contact"), "contact");
  assert.equal(ctx.normalizeAdminPanelTab("apps"), "notifications");
  assert.equal(ctx.normalizeAdminPanelTab("calculation"), "notifications");
  assert.equal(ctx.normalizeAdminPanelTab("profile"), "notifications");
  assert.equal(ctx.normalizeAdminPanelTab(""), "notifications");
  assert.equal(ctx.normalizeAdminPanelTab(null), "notifications");
});

test("restorePersistedNavStateFromBrowser resets stale non-alerts tab to notifications", () => {
  const ctx = createAlertsContext({
    search: "",
    savedNav: { adminPanelTab: "calculation", flatActiveTab: "calculation" },
  });
  ctx.restorePersistedNavStateFromBrowser();
  assert.equal(ctx.state.adminPanel.activeTab, "notifications");
});

test("renderAdminControlOverlayPanel selects Notifications tab and renders its content even if activeTab was corrupted", () => {
  const ctx = createAlertsContext();
  ctx.state.adminPanel.activeTab = "calculation";
  const html = ctx.renderAdminControlOverlayPanel([], []);
  assert.equal(ctx.state.adminPanel.activeTab, "notifications");
  assert.match(html, /role="tab"\s+aria-selected="true"\s+data-ap-tab="notifications"/);
  assert.match(html, /data-testid="ap-panel-notifications"/);
});

test("renderAdminControlOverlayPanel renders Notifications forms box scrollable on mobile and 2-column grid on desktop", () => {
  const ctx = createAlertsContext();
  const html = ctx.renderAdminControlOverlayPanel([], []);
  assert.match(html, /data-testid="ap-notif-forms-scroll"[^>]*overflow-x-auto/);
  assert.match(html, /data-testid="ap-notif-forms-scroll"[^>]*lg:grid-cols-2/);
  assert.match(html, /id="kh-ap-notif-form"[^>]*shrink-0[^>]*lg:w-auto/);
  assert.match(html, /id="kh-ap-reminder-form"[^>]*shrink-0[^>]*lg:w-auto/);
});

