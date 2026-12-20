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
    VALID_ROLES: new Set(["admin", "renter", "manager", "viewer"]),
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
  ctx.state.adminPanel.notifications = [{ id: "n1", title: "Notice", message: "Test" }];
  const html = ctx.renderAdminControlOverlayPanel([], []);
  assert.equal(ctx.state.adminPanel.activeTab, "notifications");
  assert.match(html, /role="tab"\s+aria-selected="true"\s+data-ap-tab="notifications"/);
  assert.match(html, /data-testid="ap-panel-notifications"/);
  const notifTab = html.match(/data-testid="ap-tab-notifications"[\s\S]*?<\/button>/)?.[0] || "";
  assert.doesNotMatch(notifTab, /rounded-full/, "Notifications tab count badge must stay removed");
});

test("renderAdminControlOverlayPanel renders Notifications forms box scrollable on mobile and 2-column grid on desktop", () => {
  const ctx = createAlertsContext();
  const html = ctx.renderAdminControlOverlayPanel([], []);
  assert.match(html, /data-testid="ap-notif-forms-scroll"[^>]*overflow-x-auto/);
  assert.match(html, /data-testid="ap-notif-forms-scroll"[^>]*lg:grid-cols-2/);
  assert.match(html, /id="kh-ap-notif-form"[^>]*shrink-0[^>]*lg:w-auto/);
  assert.match(html, /id="kh-ap-reminder-form"[^>]*shrink-0[^>]*lg:w-auto/);
});

test("Media Verification tab badge stays hidden when active renters have 0 uploaded photos and appears only when uploaded photos arrive", () => {
  const ctx = createAlertsContext();
  const monthKey = ctx.getISTMonthKey();
  const users = [
    {
      id: "u1",
      role: "renter",
      status: "Active",
      uniqueId: "KH001",
      name: "Ravi Kumar",
      flatId: "f1",
      propertyId: "p1",
    },
  ];
  const properties = [{ id: "p1", name: "Sunrise" }];
  const flats = [{ id: "f1", propertyId: "p1", flatName: "101", status: "Active", renterName: "Ravi Kumar", uniqueId: "KH001" }];
  ctx.state.users = users;
  ctx.state.workspace = { properties, flats, bills: [], renterHistory: [] };
  ctx.state.adminPanel.mediaMonthKey = monthKey;

  // 1. Active renter exists, 0 uploaded photos -> Media Verification tab must NOT render a count pill
  ctx.state.adminPanel.mediaRenterDocs = [];
  const htmlNoPhotos = ctx.renderAdminControlOverlayPanel(properties, flats);
  const mediaTabNoPhotos = htmlNoPhotos.match(/data-testid="ap-tab-media"[\s\S]*?<\/button>/)?.[0] || "";
  assert.ok(mediaTabNoPhotos, "Media Verification tab must render");
  assert.doesNotMatch(mediaTabNoPhotos, /rounded-full/, "Media Verification tab badge must stay hidden when 0 photos are uploaded");

  // 2. Renter uploads 2 photos -> badge appears with 2
  ctx.state.adminPanel.mediaRenterDocs = [
    {
      id: `KH001_${monthKey}`,
      uniqueId: "KH001",
      monthKey,
      slots: {
        electricity: { status: "uploaded", imageUrl: "https://example.com/e.jpg" },
        water: { status: "uploaded", imageUrl: "https://example.com/w.jpg" },
        png: { status: "idle" },
      },
    },
  ];
  const htmlTwoPhotos = ctx.renderAdminControlOverlayPanel(properties, flats);
  const mediaTabTwoPhotos = htmlTwoPhotos.match(/data-testid="ap-tab-media"[\s\S]*?<\/button>/)?.[0] || "";
  assert.match(mediaTabTwoPhotos, /<span class="rounded-full[^"]*">2<\/span>/, "Media Verification tab badge must show incoming uploaded photo count");

  // 3. Photos verified (approved) -> badge hides again
  ctx.state.adminPanel.mediaRenterDocs[0].slots.electricity.status = "approved";
  ctx.state.adminPanel.mediaRenterDocs[0].slots.water.status = "approved";
  const htmlApproved = ctx.renderAdminControlOverlayPanel(properties, flats);
  const mediaTabApproved = htmlApproved.match(/data-testid="ap-tab-media"[\s\S]*?<\/button>/)?.[0] || "";
  assert.doesNotMatch(mediaTabApproved, /rounded-full/, "Media Verification tab badge must hide once incoming photos are verified");
});

test("UTR Verification and Maintenance tab badges stay hidden at 0 and appear only when pending UTRs or active tickets arrive", () => {
  const ctx = createAlertsContext();
  const properties = [{ id: "p1", name: "Sunrise" }];
  const flats = [{ id: "f1", propertyId: "p1", flatName: "101", status: "Active", renterName: "Ravi Kumar", uniqueId: "KH001" }];
  ctx.state.users = [
    { id: "u1", role: "renter", status: "Active", uniqueId: "KH001", name: "Ravi Kumar", flatId: "f1", propertyId: "p1" },
  ];
  ctx.state.workspace = { properties, flats, bills: [], renterHistory: [] };

  // 1. 0 pending UTRs and 0 open tickets -> both badges hidden
  ctx.state.adminPanel.utrPayments = [
    { id: "utr1", uniqueId: "KH001", status: "Approved", amount: 5000 },
  ];
  ctx.state.adminPanel.tickets = [
    { id: "t1", uniqueId: "KH001", status: "Resolved", title: "Tap fixed" },
  ];
  const htmlZero = ctx.renderAdminControlOverlayPanel(properties, flats);
  const utrTabZero = htmlZero.match(/data-testid="ap-tab-utr"[\s\S]*?<\/button>/)?.[0] || "";
  const ticketsTabZero = htmlZero.match(/data-testid="ap-tab-tickets"[\s\S]*?<\/button>/)?.[0] || "";
  assert.ok(utrTabZero && ticketsTabZero);
  assert.doesNotMatch(utrTabZero, /rounded-full/, "UTR tab badge must stay hidden when 0 pending UTRs exist");
  assert.doesNotMatch(ticketsTabZero, /rounded-full/, "Maintenance tab badge must stay hidden when 0 open tickets exist");

  // 2. Incoming pending UTR + active tickets -> badges appear with exact counts
  ctx.state.adminPanel.utrPayments.push({ id: "utr2", uniqueId: "KH001", status: "Pending", amount: 6000 });
  ctx.state.adminPanel.tickets.push(
    { id: "t2", uniqueId: "KH001", status: "Pending", title: "Leaking pipe" },
    { id: "t3", uniqueId: "KH001", status: "In Progress", title: "Fan repair" }
  );
  const htmlActive = ctx.renderAdminControlOverlayPanel(properties, flats);
  const utrTabActive = htmlActive.match(/data-testid="ap-tab-utr"[\s\S]*?<\/button>/)?.[0] || "";
  const ticketsTabActive = htmlActive.match(/data-testid="ap-tab-tickets"[\s\S]*?<\/button>/)?.[0] || "";
  assert.match(utrTabActive, /<span class="rounded-full[^"]*">1<\/span>/, "UTR tab badge must show pending count");
  assert.match(ticketsTabActive, /<span class="rounded-full[^"]*">2<\/span>/, "Maintenance tab badge must show open ticket count");
});

test("Maintenance ticket search renders clear button only when ticketSearch has text and clears in app-bootstrap", () => {
  const ctx = createAlertsContext();
  ctx.state.adminPanel.activeTab = "tickets";

  ctx.state.adminPanel.ticketSearch = "";
  const htmlEmpty = ctx.renderAdminControlOverlayPanel([], []);
  assert.doesNotMatch(htmlEmpty, /kh-ap-ticket-search-clear/);

  ctx.state.adminPanel.ticketSearch = "tap";
  const htmlWithText = ctx.renderAdminControlOverlayPanel([], []);
  assert.match(htmlWithText, /id="kh-ap-ticket-search-clear"/);
  assert.match(htmlWithText, /data-ticket-search-clear="true"/);

  const bootSrc = fs.readFileSync(path.join(__dirname, "..", "js", "app-bootstrap.js"), "utf8");
  assert.match(bootSrc, /\[data-ticket-search-clear\]/);
  assert.match(bootSrc, /state\.adminPanel\.ticketSearch = ""/);
});

test("UTR search renders clear button only when utrSearch has text and clears in app-bootstrap", () => {
  const ctx = createAlertsContext();
  ctx.state.adminPanel.activeTab = "utr";

  ctx.state.adminPanel.utrSearch = "";
  const htmlEmpty = ctx.renderAdminControlOverlayPanel([], []);
  assert.doesNotMatch(htmlEmpty, /kh-ap-utr-search-clear/);

  ctx.state.adminPanel.utrSearch = "1234";
  const htmlWithText = ctx.renderAdminControlOverlayPanel([], []);
  assert.match(htmlWithText, /id="kh-ap-utr-search-clear"/);
  assert.match(htmlWithText, /data-utr-search-clear="true"/);

  const bootSrc = fs.readFileSync(path.join(__dirname, "..", "js", "app-bootstrap.js"), "utf8");
  assert.match(bootSrc, /\[data-utr-search-clear\]/);
  assert.match(bootSrc, /state\.adminPanel\.utrSearch = ""/);
});

test("Media Verification cards, controls, inputs, buttons, and subcards have royal blue border rules in light and dark themes", () => {
  const cssSrc = fs.readFileSync(path.join(__dirname, "..", "css", "styles.css"), "utf8");
  for (const theme of ["light", "dark"]) {
    assert.match(cssSrc, new RegExp(`\\[data-theme="${theme}"\\] \\.kh-admin-overlay-panel \\[data-testid="ap-panel-media"\\] \\[role="tablist"\\]\\[aria-label="Media Verification Views"\\]`));
    assert.match(cssSrc, new RegExp(`\\[data-theme="${theme}"\\] \\.kh-admin-overlay-panel \\[data-testid="ap-panel-media"\\] \\[data-testid="mv-global-controls"\\]`));
    assert.match(cssSrc, new RegExp(`\\[data-theme="${theme}"\\] \\.kh-admin-overlay-panel \\[data-testid="ap-panel-media"\\] \\[aria-label="Select Month and Year"\\]`));
    assert.match(cssSrc, new RegExp(`\\[data-theme="${theme}"\\] \\.kh-admin-overlay-panel \\[data-testid="ap-panel-media"\\] input#kh-ap-media-search`));
    assert.match(cssSrc, new RegExp(`\\[data-theme="${theme}"\\] \\.kh-admin-overlay-panel \\[data-testid="ap-panel-media"\\] \\[data-testid="mv-refresh-btn"\\]`));
    assert.match(cssSrc, new RegExp(`\\[data-theme="${theme}"\\] \\.kh-admin-overlay-panel \\[data-testid="ap-panel-media"\\] \\[data-testid="mv-renter-cards"\\] > \\.kh-ap-card`));
    assert.match(cssSrc, new RegExp(`\\[data-theme="${theme}"\\] \\.kh-admin-overlay-panel \\[data-testid="ap-panel-media"\\] \\.kh-ap-subcard`));
    assert.match(cssSrc, new RegExp(`\\[data-theme="${theme}"\\] \\.kh-admin-overlay-panel \\[data-testid="ap-panel-media"\\] \\[data-mv-personal-close\\]`));
    assert.match(cssSrc, new RegExp(`\\[data-theme="${theme}"\\] \\.kh-admin-overlay-panel \\[data-testid="ap-panel-media"\\] \\[data-testid="mv-global-send-btn"\\]`));
    assert.match(cssSrc, new RegExp(`\\[data-theme="${theme}"\\] \\.kh-admin-overlay-panel \\[data-testid="ap-panel-media"\\] \\[data-testid="mv-global-close-btn"\\]`));
    assert.match(cssSrc, new RegExp(`\\[data-theme="${theme}"\\] \\.kh-admin-overlay-panel \\[data-testid="ap-panel-media"\\] \\[data-mv-personal-request\\]`));
  }
});
