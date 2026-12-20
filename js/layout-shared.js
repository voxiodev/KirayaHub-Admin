
/* ============================================================================
 * KIRAYAHUB SITE 2 — SHARED HEADER, NAV, GLOBAL SEARCH, RECEIPT & MODALS
 * ========================================================================== */
"use strict";

const KIRAYAHUB_NAV_ITEMS = [
  { key: "chat", desktopTitle: "Private Chat", mobileLabel: "Chat", icon: "message-square", iconTone: "text-sky-400" },
  { key: "land", desktopTitle: "Land Record", mobileLabel: "Land", icon: "indian-rupee", iconTone: "text-emerald-400" },
  { key: "home", desktopTitle: "Home", mobileLabel: "Home", icon: "home", iconTone: "text-sky-300", isCenterHero: true },
  { key: "alerts", desktopTitle: "Notifications", mobileLabel: "Alerts", icon: "bell", iconTone: "text-amber-400" },
  { key: "profile", desktopTitle: "Admin Profile", mobileLabel: "Profile", icon: "user-circle-2", iconTone: "text-cyan-400" },
];

const KIRAYAHUB_DESKTOP_NAV_ITEMS = [
  KIRAYAHUB_NAV_ITEMS.find((i) => i.key === "home"),
  ...KIRAYAHUB_NAV_ITEMS.filter((i) => i.key !== "home"),
].filter(Boolean);

const khActiveButtonLoaders = new Map();
const KH_SPINNER_SVG = `<svg class="kh-btn-spinner" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="3" opacity="0.28"></circle><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="3" stroke-linecap="round"></path></svg>`;

const KH_ASYNC_CLICK_ACTIONS = new Set([
  "account-blocked-ok",
  "logout",
  "confirm-shift-flat",
  "save-renter-profile",
  "save-utility-rates",
  "save-bhk",
  "save-checklist",
  "zoom-download",
  "zoom-delete-utr-photo-confirm",
  "zoom-delete-ticket-photo-confirm",
  "history-img-download",
  "confirm-delete-bill",
  "confirm-rh-reactivate",
  "save-rh-edit-profile",
  "sync-drive-now",
  "save-edit-user",
  "confirm-role-permissions-create",
  "confirm-del-prop",
  "confirm-del-flat",
  "wa-send-image",
  "receipt-download",
]);

function getStableButtonSelector(btn) {
  if (!(btn instanceof HTMLElement)) return "";
  if (btn.id) return `#${CSS.escape(btn.id)}`;
  const testId = btn.getAttribute("data-testid");
  if (testId) return `[data-testid="${CSS.escape(testId)}"]`;
  const form = btn.closest("form");
  if (form && form.id && (btn.getAttribute("type") === "submit" || btn.tagName === "BUTTON")) {
    return `#${CSS.escape(form.id)} button[type="submit"]`;
  }
  const dataAttrs = [
    "data-action",
    "data-ap-action",
    "data-ap-approve-utr",
    "data-ap-reject-utr",
    "data-lfd-action",
    "data-mv-action",
    "data-mv-personal-request",
    "data-mv-personal-close",
    "data-mv-download-url",
    "data-mv-recapture",
    "data-chat-action",
    "data-toggle-block",
    "data-doc-download",
  ];
  for (const attr of dataAttrs) {
    if (btn.hasAttribute(attr)) {
      const val = btn.getAttribute(attr) || "";
      return `[${attr}="${CSS.escape(val)}"]`;
    }
  }
  return "";
}

function inferButtonLoadingLabel(btn, customLabel) {
  if (customLabel) return customLabel;
  const rawText = ((btn && btn.textContent) || "").replace(/\s+/g, " ").trim();
  const lower = rawText.toLowerCase();
  if (!rawText) return "Processing...";
  if (lower.includes("create") || lower.includes("generate")) return "Creating...";
  if (lower.includes("save") || lower.includes("lock")) return "Saving...";
  if (lower.includes("add") || lower.includes("assign") || lower.includes("record")) return "Adding...";
  if (lower.includes("update") || lower.includes("edit") || lower.includes("apply")) return "Updating...";
  if (lower.includes("delete") || lower.includes("remove") || lower.includes("clear")) return "Deleting...";
  if (lower.includes("approve") || lower.includes("verify")) return "Approving...";
  if (lower.includes("reject")) return "Rejecting...";
  if (lower.includes("send") || lower.includes("broadcast") || lower.includes("share") || lower.includes("push")) return "Sending...";
  if (lower.includes("sync") || lower.includes("refresh")) return "Syncing...";
  if (lower.includes("sign in") || lower.includes("login") || lower.includes("unlock")) return "Signing In...";
  if (lower.includes("logout") || lower.includes("sign out")) return "Signing Out...";
  if (lower.includes("download") || lower.includes("export")) return "Downloading...";
  if (lower.includes("shift")) return "Shifting...";
  if (lower.includes("reactivate") || lower.includes("restore")) return "Reactivating...";
  if (lower.includes("block") || lower.includes("unblock")) return "Updating...";
  if (lower.includes("upload") || lower.includes("capture") || lower.includes("scan") || lower.includes("request")) return "Processing...";
  if (lower.includes("submit") || lower.includes("confirm")) return "Submitting...";
  return "Processing...";
}

function applyButtonLoaderToDom(btn, labelText) {
  if (!(btn instanceof HTMLElement)) return;
  btn.setAttribute("data-kh-loading", "true");
  btn.setAttribute("aria-busy", "true");
  if ("disabled" in btn) btn.disabled = true;
  btn.innerHTML = `<span class="inline-flex items-center justify-center gap-2">${KH_SPINNER_SVG}<span>${esc(labelText)}</span></span>`;
}

function startButtonLoading(btn, customLabel) {
  if (!(btn instanceof HTMLElement)) return () => {};
  if (btn.getAttribute("data-kh-loading") === "true") return () => {};
  const selector = getStableButtonSelector(btn);
  const origHtml = btn.innerHTML;
  const origDisabled = Boolean("disabled" in btn && btn.disabled);
  const labelText = inferButtonLoadingLabel(btn, customLabel);
  applyButtonLoaderToDom(btn, labelText);
  const key = selector || `__btn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  khActiveButtonLoaders.set(key, {
    selector,
    btnRef: btn,
    origHtml,
    origDisabled,
    labelText,
  });
  syncTopbarLoadingBar();
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    const entry = khActiveButtonLoaders.get(key);
    khActiveButtonLoaders.delete(key);
    const targets = new Set();
    if (btn && btn.isConnected) targets.add(btn);
    if (selector) {
      try {
        const found = document.querySelector(selector);
        if (found instanceof HTMLElement) targets.add(found);
      } catch {}
    }
    for (const el of targets) {
      const lockedByState = el.getAttribute("aria-disabled") === "true";
      el.removeAttribute("data-kh-loading");
      el.removeAttribute("aria-busy");
      if ("disabled" in el) el.disabled = lockedByState ? true : entry ? entry.origDisabled : false;
      if (entry && entry.origHtml) {
        el.innerHTML = entry.origHtml;
      }
    }
    if (khActiveButtonLoaders.size === 0 && typeof refreshIcons === "function") {
      refreshIcons();
    }
    syncTopbarLoadingBar();
  };
}

function isTopbarDataLoading() {
  return Boolean(
    (Number(state.networkLoadingCount) || 0) > 0 ||
    state.bootRevalidating ||
    state.initialWorkspaceLoading ||
    state.sheetsSyncInFlight ||
    state.adminPanel?.sheetLoading ||
    state.landFd?.loading ||
    state.landFd?.saving ||
    khActiveButtonLoaders.size > 0
  );
}

function syncTopbarLoadingBar() {}
window.syncTopbarLoadingBar = syncTopbarLoadingBar;

function reapplyActiveButtonLoaders() {
  if (khActiveButtonLoaders.size === 0) return;
  for (const entry of khActiveButtonLoaders.values()) {
    if (!entry.selector) continue;
    try {
      const found = document.querySelector(entry.selector);
      if (found instanceof HTMLElement) {
        applyButtonLoaderToDom(found, entry.labelText);
      }
    } catch {}
  }
}

function resolveAsyncClickActionButton(target) {
  const btn = target.closest("button");
  if (!(btn instanceof HTMLElement)) return null;
  const dataAction = btn.getAttribute("data-action") || "";
  if (KH_ASYNC_CLICK_ACTIONS.has(dataAction)) return btn;
  const apAction = btn.getAttribute("data-ap-action") || "";
  if (apAction === "refresh-all" || apAction === "refresh-utr" || apAction === "refresh-tickets" || apAction === "refresh-contact") return btn;
  if (btn.hasAttribute("data-ap-approve-utr")) return btn;
  if (btn.getAttribute("data-lfd-action") === "sync-sheets") return btn;
  const mvAction = btn.getAttribute("data-mv-action") || "";
  if (mvAction === "global-send" || mvAction === "global-close" || mvAction === "refresh-media") return btn;
  if (
    btn.hasAttribute("data-mv-personal-request") ||
    btn.hasAttribute("data-mv-personal-close") ||
    btn.hasAttribute("data-mv-download-url") ||
    btn.hasAttribute("data-mv-recapture") ||
    btn.hasAttribute("data-toggle-block") ||
    btn.hasAttribute("data-doc-download") ||
    btn.getAttribute("data-chat-action") === "confirm-clear-chat"
  ) {
    return btn;
  }
  return null;
}

const KH_TOAST_DURATION_MS = 3000;
const KH_TOAST_FADE_MS = 320;

function showToast(msg) {
  const text = String(msg || "").trim();
  if (!text) return;
  state.toast = text;
  state.toastLeaving = false;
  state.toastId = (Number(state.toastId) || 0) + 1;
  if (state.toastTimer) clearTimeout(state.toastTimer);
  if (state.toastFadeTimer) clearTimeout(state.toastFadeTimer);
  renderToast();
  state.toastFadeTimer = setTimeout(() => {
    state.toastLeaving = true;
    const el = document.querySelector('#kh-toast-host [data-testid="side-toast"]');
    if (el) el.classList.add("is-leaving");
    state.toastFadeTimer = null;
  }, KH_TOAST_DURATION_MS - KH_TOAST_FADE_MS);
  state.toastTimer = setTimeout(() => {
    state.toast = null;
    state.toastLeaving = false;
    state.toastTimer = null;
    state.toastFadeTimer = null;
    renderToast();
  }, KH_TOAST_DURATION_MS);
}

function renderToast() {
  const host = document.getElementById("kh-toast-host");
  if (!host) return;
  if (!state.toast) {
    host.innerHTML = "";
    return;
  }
  const existing = host.querySelector('[data-testid="side-toast"]');
  if (existing && existing.getAttribute("data-toast-id") === String(state.toastId || 0)) {
    existing.classList.toggle("is-leaving", Boolean(state.toastLeaving));
    return;
  }
  host.innerHTML = `
    <div role="status" aria-live="polite" data-testid="side-toast" data-toast-id="${esc(String(state.toastId || 0))}" class="kh-floating-toast ${state.toastLeaving ? "is-leaving" : ""}">
      <span class="kh-floating-toast-icon" aria-hidden="true">
        ${iconHtml("check-circle-2", "h-4 w-4")}
      </span>
      <span class="kh-floating-toast-text">${esc(state.toast)}</span>
    </div>`;
  refreshIcons();
}

function resolveActiveNavKeyForPage() {
  if (state.privateChat?.open) return "chat";
  const page = state.currentPage || getCurrentPageName();
  if (page === "alerts") return "alerts";
  if (page === "land") return "land";
  if (page === "profile") return "profile";
  return "home";
}

function getAdminAlertsBadgeCount() {
  const ap = state.adminPanel || {};
  const flats = state.workspace?.flats || [];
  const properties = state.workspace?.properties || [];
  const mediaMonthKey = ap.mediaMonthKey || (typeof getISTMonthKey === "function" ? getISTMonthKey() : "");
  const mediaPendingCount =
    typeof buildActiveRenterVerificationCards === "function"
      ? buildActiveRenterVerificationCards(
          flats,
          properties,
          ap.mediaRenterDocs || [],
          (ap.mediaGlobalByMonth || {})[mediaMonthKey] || null,
          mediaMonthKey,
          "",
          { users: state.users, statusFilter: "all" }
        ).reduce((sum, card) => sum + (Number(card?.progress?.uploadedCount) || 0), 0)
      : 0;
  const pendingUtrCount =
    typeof countPendingUtrs === "function"
      ? countPendingUtrs(ap.utrPayments, state.users, flats, properties)
      : 0;
  const openTicketsCount =
    typeof countActiveMaintenanceTickets === "function"
      ? countActiveMaintenanceTickets(ap.tickets, state.users, flats, properties)
      : 0;
  return mediaPendingCount + pendingUtrCount + openTicketsCount;
}

function renderNavBadgeHtml(itemKey, unreadMsgs, unreadNotifs) {
  if (itemKey === "chat") {
    return `<span data-chat-badge-slot>${unreadMsgs > 0 ? `<span class="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 border border-white text-[9px] font-bold text-white flex items-center justify-center shadow">${unreadMsgs > 99 ? "99+" : unreadMsgs}</span>` : ""}</span>`;
  }
  if (itemKey === "alerts" && unreadNotifs > 0) {
    return `<span data-testid="nav-alerts-badge" class="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-500 border border-white text-[9px] font-bold text-slate-950 flex items-center justify-center shadow">${unreadNotifs > 99 ? "99+" : unreadNotifs}</span>`;
  }
  return "";
}

function renderTopHeader(pnl) {
  const unreadMsgs = typeof getPrivateChatTotalUnread === "function" ? getPrivateChatTotalUnread() : 0;
  const unreadNotifs = getAdminAlertsBadgeCount();
  const isFlatFullScreen = state.currentPage === "flat" && Boolean(state.selectedFlatId);
  const activeNav = resolveActiveNavKeyForPage();
  return `
    <header class="kh-floating-header-wrap">
      <div class="kh-floating-topbar ${isFlatFullScreen ? "w-full max-w-none px-3 sm:px-5" : "mx-auto max-w-[1440px] px-3 sm:px-4"} py-2 sm:py-2.5 flex flex-nowrap items-center justify-between gap-2 sm:gap-3">
        <div data-testid="topbar-brand" class="flex items-center gap-2 sm:gap-2.5 select-none shrink-0 cursor-pointer" data-nav="home">
          <span class="kh-topbar-brand-tile h-8 w-8 sm:h-9 sm:w-9 rounded-xl flex items-center justify-center text-white shrink-0">
            ${iconHtml("building-2", "h-4 w-4 sm:h-4.5 sm:w-4.5 text-white")}
          </span>
          <span class="text-base sm:text-[22px] font-extrabold tracking-tight leading-none whitespace-nowrap">
            <span style="color:#007BFF">Kiraya</span><span style="color:#FFC107">Hub</span>
          </span>
        </div>
        <div class="order-2 flex items-center justify-center shrink-0 md:flex-1 md:max-w-[440px]">
          ${
            state.searchOpen || state.searchQuery
              ? `<div id="kh-header-search-wrap" class="max-md:absolute max-md:inset-x-2 max-md:top-1.5 max-md:z-40 md:relative w-full">
                  <div class="flex items-center w-full h-9 sm:h-10 rounded-xl border border-sky-400/45 max-md:bg-slate-950/95 bg-slate-900/80 px-3 sm:px-3.5 backdrop-blur-xl shadow-lg focus-within:border-[#007BFF] transition">
                    ${iconHtml("search", "h-4 w-4 text-sky-400 shrink-0 mr-2")}
                    <input id="kh-header-search-input" data-testid="global-search-input" type="text" autocomplete="off" value="${esc(state.searchQuery)}" placeholder="Search renter name, phone, flat, property..." aria-label="Search properties, flats, or renters" class="w-full bg-transparent text-xs sm:text-sm text-white placeholder:text-white/60 outline-none" />
                    <button type="button" data-action="close-search" aria-label="Close search" data-testid="global-search-close-btn" class="p-1 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition cursor-pointer">
                      ${iconHtml("x", "h-4 w-4")}
                    </button>
                  </div>
                  <div id="kh-global-search-dropdown-slot">${state.searchOpen && String(state.searchQuery || "").trim() ? renderGlobalSearchDropdownHtml() : ""}</div>
                </div>`
              : `<button type="button" data-action="open-search" aria-label="Search properties, flats, or renters" title="Search properties, flats, or renters" data-testid="header-search-btn" class="kh-topbar-search-box h-9 w-9 md:w-full md:max-w-[260px] lg:max-w-[320px] md:px-3.5 rounded-xl text-white flex items-center justify-center md:justify-start gap-2.5 backdrop-blur-md cursor-pointer shrink-0">
                  ${iconHtml("search", "h-4 w-4 text-sky-400 shrink-0")}
                  <span class="hidden md:inline text-xs font-medium text-slate-300 truncate">Search renters, flats, buildings...</span>
                </button>`
          }
        </div>
        <div class="order-3 flex flex-nowrap items-center justify-end gap-2 sm:gap-2.5 shrink-0 min-w-0">
          <div class="kh-topbar-pnl-box flex flex-nowrap items-center gap-1.5 sm:gap-2.5 rounded-xl px-2.5 sm:px-3.5 py-1.5 text-[10px] sm:text-xs font-bold font-mono tabular-nums whitespace-nowrap" data-testid="header-pnl-summary">
            <span class="kh-topbar-pnl-profit text-emerald-400" data-testid="header-profit">Profit: ₹${formatINR(pnl.profit)}</span>
            <span class="kh-topbar-pnl-divider inline-block w-px h-3.5 bg-white/15 shrink-0" aria-hidden="true"></span>
            <span class="kh-topbar-pnl-loss text-rose-400" data-testid="header-loss">Loss: ₹${formatINR(pnl.loss)}</span>
          </div>
          <nav aria-label="Desktop Navigation" data-testid="desktop-nav-bar" class="kh-desktop-nav-icons kh-topbar-nav-rail shrink-0">
            ${KIRAYAHUB_DESKTOP_NAV_ITEMS.map((item) => {
              const isActive = activeNav === item.key;
              return `
                <div class="kh-top-nav-item-wrap">
                  <button type="button" data-nav="${item.key}" data-testid="desktop-nav-${item.key}" aria-label="${esc(item.desktopTitle)}" aria-pressed="${isActive}" class="kh-top-nav-circle ${isActive ? "is-active" : ""}">
                    ${iconHtml(item.icon, `h-[18px] w-[18px] ${isActive ? "text-white" : item.iconTone}`)}
                    ${renderNavBadgeHtml(item.key, unreadMsgs, unreadNotifs)}
                  </button>
                  <span class="kh-top-nav-tooltip" role="tooltip">${esc(item.desktopTitle)}</span>
                </div>`;
            }).join("")}
          </nav>
        </div>
      </div>
    </header>`;
}

function renderMobileBottomNav() {
  const unreadMsgs = typeof getPrivateChatTotalUnread === "function" ? getPrivateChatTotalUnread() : 0;
  const unreadNotifs = getAdminAlertsBadgeCount();
  const activeNav = resolveActiveNavKeyForPage();
  return `
    <nav aria-label="Mobile Navigation" data-testid="mobile-bottom-nav" class="kh-mobile-bottom-nav">
      ${KIRAYAHUB_NAV_ITEMS.filter((item) => item.key !== "settings").map((item) => {
        const isActive = activeNav === item.key;
        if (item.isCenterHero) {
          return `
            <button type="button" data-nav="${item.key}" data-testid="mobile-nav-${item.key}" aria-label="${esc(item.desktopTitle)}" aria-pressed="${isActive}" class="kh-bnav-btn kh-bnav-home ${isActive ? "is-active" : ""}">
              <span class="kh-bnav-home-orb">
                ${iconHtml(item.icon, "h-5 w-5")}
              </span>
              <span class="kh-bnav-label">${esc(item.mobileLabel)}</span>
            </button>`;
        }
        return `
          <button type="button" data-nav="${item.key}" data-testid="mobile-nav-${item.key}" aria-label="${esc(item.desktopTitle)}" aria-pressed="${isActive}" class="kh-bnav-btn ${isActive ? "is-active" : ""}">
            <span class="kh-bnav-indicator" aria-hidden="true"></span>
            <span class="kh-bnav-icon-wrap">
              ${iconHtml(item.icon, `h-[18px] w-[18px] ${isActive ? item.iconTone : ""}`)}
              ${renderNavBadgeHtml(item.key, unreadMsgs, unreadNotifs)}
            </span>
            <span class="kh-bnav-label">${esc(item.mobileLabel)}</span>
          </button>`;
      }).join("")}
    </nav>`;
}

function getGlobalSearchDirectoryItems() {
  return buildGlobalSearchDirectory({
    properties: state.workspace.properties || [],
    flats: state.workspace.flats || [],
    renterHistory: state.workspace.renterHistory || [],
    bills: state.workspace.bills || [],
  });
}

function renderGlobalSearchDropdownHtml() {
  const qTrim = String(state.searchQuery || "").trim();
  if (!qTrim) return "";
  const allEntries = getGlobalSearchDirectoryItems();
  const filtered = filterGlobalSearchDirectory(allEntries, qTrim);
  return `
    <div id="kh-global-search-dropdown" data-testid="global-search-dropdown" class="kh-gs-dropdown absolute left-0 right-0 top-[calc(100%+10px)] z-50 rounded-2xl overflow-hidden">
      <div class="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 bg-slate-50 text-xs">
        <div class="font-extrabold text-slate-800 flex items-center gap-2">
          ${iconHtml("users", "h-3.5 w-3.5 text-blue-600")}
          <span>${qTrim ? `Search Results (${filtered.length})` : `All Renters — Active & Past (${filtered.length})`}</span>
        </div>
        <span class="text-[11px] font-semibold text-slate-500">Active &amp; Left / Past Tenants</span>
      </div>
      <div class="max-h-[420px] overflow-y-auto p-2.5 space-y-2">
        ${
          filtered.length === 0
            ? `<div class="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-xs font-semibold text-slate-500">
                No active or past renters matched "${esc(qTrim)}". Try searching by name, phone number, flat, or property.
              </div>`
            : filtered
                .map((r) => {
                  const isActive = r.status === "Active";
                  const badgeCls = isActive ? "kh-gs-badge-active" : "kh-gs-badge-left";
                  const balCls = r.balance > 0 ? "kh-gs-badge-due" : "kh-gs-badge-settled";
                  return `
                    <div class="kh-gs-card rounded-xl p-3 flex items-center justify-between gap-3 transition shadow-2xs" data-testid="gs-result-card-${esc(r.key)}">
                      <div class="min-w-0 flex-1 space-y-1">
                        <div class="flex flex-wrap items-center gap-2">
                          <span class="text-sm font-extrabold text-slate-900 truncate">${esc(r.renterName)}</span>
                          <span class="inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${badgeCls}">${esc(r.statusLabel)}</span>
                        </div>
                        <div class="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-600">
                          <span class="font-semibold text-slate-800">${esc(r.propertyAndFlatLabel)}</span>
                          <span aria-hidden="true" class="text-slate-300">•</span>
                          <span class="font-mono">${esc(r.mobileNumber || "No phone")}</span>
                        </div>
                        <div class="flex flex-wrap items-center gap-2 text-[11px] pt-0.5">
                          <span class="font-mono text-slate-500">${esc(r.stayDurationLabel)}</span>
                          <span class="inline-flex items-center rounded-md px-2 py-0.5 font-mono font-bold ${balCls}">${esc(r.balanceLabel)}</span>
                        </div>
                      </div>
                      <button type="button" data-gs-view-profile="${esc(r.key)}" data-testid="gs-view-profile-${esc(r.key)}" class="kh-gs-solid-btn shrink-0 h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer">
                        ${iconHtml("eye", "h-3.5 w-3.5")}
                        <span>View Profile</span>
                      </button>
                    </div>`;
                })
                .join("")
        }
      </div>
    </div>`;
}

function renderGlobalSearchProfileModal() {
  const key = state.globalSearchProfileKey;
  if (!key) return "";
  const liveMatch = getGlobalSearchDirectoryItems().find((it) => it.key === key);
  const prof = liveMatch || state.globalSearchProfileFallback;
  if (!prof) return "";
  const isActive = prof.status === "Active";
  const badgeCls = isActive ? "kh-gs-badge-active" : "kh-gs-badge-left";
  const balTextColor = prof.balance > 0 ? "text-rose-700" : prof.balance < 0 ? "text-sky-700" : "text-emerald-700";
  const savedLeaveReason = normalizeLeaveReason(prof.leaveReason);
  const profUid = resolveRenterRecordUniqueId(prof);
  const isEditingLeaveReason = Boolean(state.gsLeaveReasonEditing);
  const leaveReasonDraft = String(state.gsLeaveReasonDraft ?? "");
  const leaveReasonSaving = Boolean(state.gsLeaveReasonSaving);
  const leaveReasonError = String(state.gsLeaveReasonError || "");
  const detailFields = [
    { label: "Full Name", value: prof.renterName || "—" },
    { label: "Status", value: prof.statusLabel, isBadge: true },
    { label: "Property & Flat", value: prof.propertyAndFlatLabel },
    { label: "Mobile Number", value: prof.mobileNumber || "—", mono: true },
    { label: "Alt. Mobile Number", value: prof.altMobileNumber || "—", mono: true },
    { label: "Aadhaar / ID No.", value: [prof.aadhaarNumber, prof.uniqueId ? `ID: ${prof.uniqueId}` : ""].filter(Boolean).join(" · ") || "—", mono: true },
    { label: "Permanent Address", value: prof.address || "—" },
    { label: "Rent Payment Mode", value: prof.rentPaymentMode || "Advance" },
    { label: "Monthly Base Rent", value: `₹${formatINR(prof.rentAmount || 0)}`, mono: true },
    { label: "Total Family Members", value: String(prof.totalFamilyMembers || 1), mono: true },
    { label: "Join Date", value: prof.joinDateFormatted || "—", mono: true },
    { label: "End / Left Date", value: prof.endDateFormatted || "—", mono: true },
    {
      label: "Fixed Rates (E / P / W)",
      value: `₹${formatINR(prof.electricityFixedRate || 0)} / ₹${formatINR(prof.pngFixedRate || 0)} / ₹${formatINR(prof.waterFixedRate || 0)}`,
      mono: true,
    },
    { label: "Elec Meter No.", value: prof.electricityMeterNumber || "—", mono: true },
    {
      label: "PNG No. & Meter",
      value: [prof.pngNumber, prof.pngMeterNumber].filter(Boolean).join(" / ") || "—",
      mono: true,
    },
    {
      label: "Water No. & Meter",
      value: [prof.waterNumber, prof.waterMeterNumber].filter(Boolean).join(" / ") || "—",
      mono: true,
    },
  ];
  const docCards = [
    { label: "1. Renter Profile Photo", url: prof.renterPhotoUrl },
    { label: "2. Aadhaar Card (Front Side)", url: prof.aadhaarFrontUrl },
    { label: "3. Aadhaar Card (Back Side)", url: prof.aadhaarBackUrl },
  ];
  const formatUtilitySummaryLine = (name, m) => {
    const u = Number(m?.units) || 0;
    const r = Number(m?.ratePerUnit) || 0;
    const prev = Number(m?.prevReading) || 0;
    const curr = Number(m?.currentReading) || 0;
    return `${name}: ${prev}→${curr} (${u}u × ₹${formatINR(r)})`;
  };
  return `
    <div class="kh-gs-profile-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto" role="dialog" aria-modal="true" aria-label="Renter Profile Details" data-testid="gs-profile-modal">
      <div class="kh-gs-profile-modal relative w-full max-w-5xl max-h-[92vh] rounded-3xl overflow-hidden flex flex-col my-auto">
        <div class="kh-gs-profile-header px-5 sm:px-6 py-4 flex items-start justify-between gap-3 shrink-0">
          <div class="min-w-0 space-y-1">
            <div class="flex flex-wrap items-center gap-2.5">
              <h3 class="text-lg sm:text-xl font-extrabold truncate" data-testid="gs-profile-name">${esc(prof.renterName)}</h3>
              <span class="inline-flex items-center rounded-lg px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${badgeCls}" data-testid="gs-profile-status">${esc(prof.statusLabel)}</span>
            </div>
            <div class="kh-gs-hdr-sub flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium">
              <span>${esc(prof.propertyAndFlatLabel)}</span>
              <span aria-hidden="true">•</span>
              <span class="font-mono">${esc(prof.stayDurationLabel)}</span>
            </div>
          </div>
          <button type="button" data-action="close-gs-profile" data-testid="gs-profile-close-btn" aria-label="Close Renter Profile" class="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer transition shrink-0">
            ${iconHtml("x", "h-4.5 w-4.5 text-white")}
          </button>
        </div>

        <div class="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 bg-slate-50">
          <section class="kh-gs-leave-reason-section rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3" data-testid="gs-leave-reason-section">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div class="flex flex-wrap items-center gap-2">
                ${iconHtml("file-text", "h-4 w-4 text-rose-600")}
                <span class="text-xs font-extrabold uppercase tracking-wider text-rose-700">Reason for Leaving</span>
                ${savedLeaveReason && profUid ? `<span class="text-[11px] font-mono font-semibold text-slate-500">Unique ID: ${esc(profUid)}</span>` : ""}
              </div>
              ${
                !isEditingLeaveReason && !savedLeaveReason
                  ? `<button type="button" data-action="gs-leave-reason-add" data-testid="gs-leave-reason-add-btn" class="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 text-xs font-bold text-blue-700 cursor-pointer transition">+ Add Reason</button>`
                  : ""
              }
            </div>
            ${
              isEditingLeaveReason
                ? `<div class="space-y-2.5" data-testid="gs-leave-reason-editor">
                     <input
                       id="kh-gs-leave-reason-input"
                       data-testid="gs-leave-reason-input"
                       type="text"
                       maxlength="500"
                       value="${esc(leaveReasonDraft)}"
                       placeholder="Enter reason for leaving..."
                       ${leaveReasonSaving ? "disabled" : ""}
                       class="w-full h-10 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#007BFF]"
                     />
                     ${leaveReasonError ? `<div class="text-xs font-semibold text-rose-700" data-testid="gs-leave-reason-error">${esc(leaveReasonError)}</div>` : ""}
                     <div class="flex flex-wrap items-center justify-end gap-2">
                       <button type="button" data-action="gs-leave-reason-cancel" data-testid="gs-leave-reason-cancel-btn" ${leaveReasonSaving ? "disabled" : ""} class="h-9 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-4 text-xs font-bold text-slate-700 cursor-pointer transition disabled:opacity-50">Cancel</button>
                       <button type="button" data-action="gs-leave-reason-save" data-testid="gs-leave-reason-save-btn" ${leaveReasonSaving ? "disabled" : ""} class="kh-gs-solid-btn h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 text-xs font-extrabold text-white cursor-pointer transition disabled:opacity-50 inline-flex items-center gap-1.5">${leaveReasonSaving ? "Saving..." : `${iconHtml("check", "h-3.5 w-3.5")}<span>Save</span>`}</button>
                     </div>
                   </div>`
                : savedLeaveReason
                ? `<div class="kh-gs-leave-reason-box flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3" data-testid="gs-leave-reason-display">
                     <p class="text-sm font-medium text-slate-900 leading-relaxed break-words flex-1 min-w-[200px]" data-testid="gs-leave-reason-text">${esc(savedLeaveReason)}</p>
                     <div class="flex items-center gap-2 shrink-0">
                       <button type="button" data-action="gs-leave-reason-edit" data-testid="gs-leave-reason-edit-btn" ${leaveReasonSaving ? "disabled" : ""} class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer transition">${iconHtml("pencil", "h-3 w-3")}<span>Edit</span></button>
                       <button type="button" data-action="gs-leave-reason-delete" data-testid="gs-leave-reason-delete-btn" ${leaveReasonSaving ? "disabled" : ""} class="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-700 cursor-pointer transition">${iconHtml("trash-2", "h-3 w-3")}<span>Delete</span></button>
                     </div>
                   </div>`
                : `<p class="text-xs font-medium text-slate-500" data-testid="gs-leave-reason-empty">No reason recorded yet.</p>`
            }
          </section>

          <section class="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3">
            <div class="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2.5">
              ${iconHtml("id-card", "h-4 w-4 text-blue-600")}
              <span>Personal &amp; Flat Details</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs" data-testid="gs-profile-details-grid">
              ${detailFields
                .map(
                  (f) => `
                <div class="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5">
                  <div class="text-[10px] font-bold uppercase tracking-wider text-slate-500">${esc(f.label)}</div>
                  ${
                    f.isBadge
                      ? `<div class="mt-1"><span class="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-extrabold ${badgeCls}">${esc(f.value)}</span></div>`
                      : `<div class="mt-1 text-xs sm:text-[13px] font-bold text-slate-900 break-words ${f.mono ? "font-mono" : ""}">${esc(f.value)}</div>`
                  }
                </div>`
                )
                .join("")}
            </div>
          </section>

          <section class="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3">
            <div class="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2.5">
              ${iconHtml("images", "h-4 w-4 text-emerald-600")}
              <span>Documents &amp; Identity Verification</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5" data-testid="gs-profile-docs-grid">
              ${docCards
                .map((doc) => {
                  const imgUrl = doc.url ? resolveRenterAvatarUrl(doc.url) || doc.url : "";
                  return `
                  <div class="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 space-y-2.5">
                    <div class="text-xs font-extrabold text-slate-800">${esc(doc.label)}</div>
                    ${
                      imgUrl
                        ? `<div class="relative rounded-xl overflow-hidden border border-slate-200 bg-white group">
                            <img src="${esc(imgUrl)}" alt="${esc(doc.label)}" class="w-full h-36 object-cover" />
                            <button type="button" data-zoom-url="${esc(imgUrl)}" data-zoom-title="${esc(doc.label)} — ${esc(prof.renterName)}" data-testid="gs-doc-zoom-${esc(doc.label.slice(0, 1))}" class="kh-gs-solid-btn absolute inset-0 bg-slate-950/45 opacity-90 sm:opacity-0 group-hover:opacity-100 flex items-center justify-center transition cursor-pointer">
                              <span class="inline-flex items-center gap-1.5 rounded-xl bg-slate-900/90 border border-white/25 px-3 py-1.5 text-xs font-extrabold text-white shadow">${iconHtml("zoom-in", "h-3.5 w-3.5")}<span>Click to Zoom</span></span>
                            </button>
                          </div>
                          <button type="button" data-zoom-url="${esc(imgUrl)}" data-zoom-title="${esc(doc.label)} — ${esc(prof.renterName)}" class="w-full h-8 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[11px] font-bold text-blue-700 inline-flex items-center justify-center gap-1.5 cursor-pointer transition">
                            ${iconHtml("zoom-in", "h-3.5 w-3.5")}<span>Click to Zoom</span>
                          </button>`
                        : `<div class="h-36 rounded-xl border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center gap-1 text-xs text-slate-400">
                            ${iconHtml("image-off", "h-5 w-5 text-slate-300")}
                            <span>Not Uploaded</span>
                          </div>`
                    }
                  </div>`;
                })
                .join("")}
            </div>
          </section>

          <section class="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono tabular-nums" data-testid="gs-profile-financial-bar">
            <div class="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div class="font-sans text-[10px] font-extrabold uppercase tracking-wider text-slate-500">TOTAL BILLED</div>
              <div class="mt-1 text-base sm:text-lg font-extrabold text-slate-900">₹${formatINR(prof.totalBilled)}</div>
            </div>
            <div class="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 shadow-2xs">
              <div class="font-sans text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">TOTAL PAID</div>
              <div class="mt-1 text-base sm:text-lg font-extrabold text-emerald-800">₹${formatINR(prof.totalPaid)}</div>
            </div>
            <div class="rounded-2xl border border-blue-200 bg-blue-50/60 p-3.5 shadow-2xs">
              <div class="font-sans text-[10px] font-extrabold uppercase tracking-wider text-blue-700">TOTAL RENT</div>
              <div class="mt-1 text-base sm:text-lg font-extrabold text-blue-900">₹${formatINR(prof.totalRent)}</div>
            </div>
            <div class="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 shadow-2xs">
              <div class="font-sans text-[10px] font-extrabold uppercase tracking-wider text-amber-800">TOTAL UTILITY</div>
              <div class="mt-1 text-base sm:text-lg font-extrabold text-amber-900">₹${formatINR(prof.totalUtility)}</div>
            </div>
            <div class="col-span-2 sm:col-span-1 rounded-2xl border ${prof.balance > 0 ? "border-rose-200 bg-rose-50/80" : "border-emerald-200 bg-emerald-50/80"} p-3.5 shadow-2xs">
              <div class="font-sans text-[10px] font-extrabold uppercase tracking-wider text-slate-600">FINAL BALANCE</div>
              <div class="mt-1 text-sm sm:text-base font-extrabold ${balTextColor}" data-testid="gs-profile-final-balance">${esc(prof.balanceLabel)}</div>
            </div>
          </section>

          <section class="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs" data-testid="gs-profile-bills-list">
            <div class="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-800">
                ${iconHtml("receipt", "h-4 w-4 text-blue-600")}
                <span>Monthly Bills &amp; Invoices (${prof.bills.length})</span>
              </div>
              <span class="text-[11px] font-semibold text-slate-500">Click Receipt for full itemized statement</span>
            </div>
            <div class="divide-y divide-slate-200">
              ${
                prof.bills.length === 0
                  ? `<div class="p-8 text-center text-xs font-semibold text-slate-500">No monthly bills recorded yet for this renter.</div>`
                  : prof.bills
                      .map((b) => {
                        const bal = Number(b.closingBalance) || 0;
                        const isDue = bal > 0;
                        const statusText = isDue ? `Due ₹${formatINR(bal)}` : "Fully Paid";
                        const statusBadge = isDue ? "kh-gs-badge-due" : "kh-gs-badge-active";
                        return `
                          <div class="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/80 transition" data-testid="gs-bill-row-${esc(b.id)}">
                            <div class="min-w-0 flex-1 space-y-1.5">
                              <div class="flex flex-wrap items-center gap-2">
                                <span class="text-sm font-extrabold text-slate-900">${esc(b.billingMonth || b.billingMonthKey || "Monthly Bill")}</span>
                                <span class="inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${statusBadge}">${esc(statusText)}</span>
                                ${b.billingDate ? `<span class="text-[11px] font-mono font-semibold text-slate-500">Issued ${esc(formatDisplayDateDDMMYYYY(b.billingDate))}</span>` : ""}
                              </div>
                              <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-slate-700">
                                <span>Rent: <strong>₹${formatINR(b.baseRent || 0)}</strong></span>
                                <span class="text-slate-300">•</span>
                                <span>Total Billed: <strong>₹${formatINR(b.grandTotalBilled || 0)}</strong></span>
                                <span class="text-slate-300">•</span>
                                <span class="text-emerald-700">Paid: <strong>₹${formatINR(b.totalAmountPaid || 0)}</strong>${b.paymentMode ? ` (${esc(b.paymentMode)})` : ""}</span>
                              </div>
                              <div class="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono text-slate-500">
                                <span>${esc(formatUtilitySummaryLine("Elec", b.electricity))}</span>
                                <span class="text-slate-300">|</span>
                                <span>${esc(formatUtilitySummaryLine("PNG", b.pngGas))}</span>
                                <span class="text-slate-300">|</span>
                                <span>${esc(formatUtilitySummaryLine("Water", b.water))}</span>
                              </div>
                            </div>
                            <button type="button" data-open-receipt="${esc(b.id)}" data-testid="gs-bill-receipt-${esc(b.id)}" class="kh-gs-solid-btn shrink-0 h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer">
                              ${iconHtml("receipt", "h-3.5 w-3.5")}
                              <span>Receipt</span>
                            </button>
                          </div>`;
                      })
                      .join("")
              }
            </div>
          </section>
        </div>
      </div>
    </div>`;
}

function buildReceiptWhatsAppItems(b) {
  const closingBal = roundMoney(Number(b.closingBalance) || 0);
  const isPaidInFull = closingBal === 0;
  const hasUpi = hasConfiguredUpiId(b);
  const statusShort =
    closingBal > 0 ? "Balance Due" : closingBal < 0 ? "Advance Paid" : "Paid in Full";
  const statusText =
    closingBal > 0
      ? `Pending ₹${formatINR(closingBal)}`
      : closingBal < 0
      ? `Advance ₹${formatINR(Math.abs(closingBal))}`
      : "Fully Paid (₹0 Due)";
  const payableAmt = closingBal > 0 ? closingBal : roundMoney(Number(b.grandTotalBilled) || 0);
  const upiPayUri = !isPaidInFull && hasUpi
    ? buildUpiPaymentUri({
        upiId: b.upiId || "",
        upiName: b.upiDisplayName || b.propertyName || "Rent Payment",
        amount: payableAmt > 0 ? payableAmt : 0,
        note: `Rent ${b.flatName || ""} ${b.billingMonth || ""}`.trim(),
      })
    : "";
  const items = [
    {
      key: "header",
      label: "Receipt Header & Month",
      preview: b.billingMonth || "",
      line: `*Rent Receipt — ${b.billingMonth}*`,
    },
    {
      key: "billingDate",
      label: "Billing Date",
      preview: formatDisplayDateDDMMYYYY(b.billingDate) || "—",
      line: `Issued Date: ${formatDisplayDateDDMMYYYY(b.billingDate) || "—"}`,
    },
    {
      key: "propertyFlat",
      label: "Property & Flat",
      preview: `${b.propertyName} · ${b.flatName}`,
      line: `Property: ${b.propertyName} (${b.flatName})`,
    },
    {
      key: "tenant",
      label: "Tenant Name",
      preview: b.renterName || "—",
      line: `Tenant: ${b.renterName}`,
    },
    {
      key: "accountStatus",
      label: "Account Status",
      preview: statusShort,
      line: `Account Status: ${statusShort}`,
    },
    {
      key: "paymentMode",
      label: "Payment Mode",
      preview: b.paymentMode || "—",
      line: `Payment Mode: ${b.paymentMode || "—"}`,
    },
    {
      key: "baseRent",
      label: "Base Monthly Rent",
      preview: `₹${formatINR(b.baseRent)}`,
      line: `Base Rent: ₹${formatINR(b.baseRent)}`,
    },
    {
      key: "electricity",
      label: "Electricity",
      preview: `₹${formatINR(b.electricity?.charge)} (${b.electricity?.units || 0} u)`,
      line: `Electricity: ₹${formatINR(b.electricity?.charge)} (${b.electricity?.prevReading || 0} → ${b.electricity?.currentReading || 0}, ${b.electricity?.units || 0} u × ₹${formatINR(b.electricity?.ratePerUnit || 0)})`,
    },
    {
      key: "pngGas",
      label: "PNG Gas",
      preview: `₹${formatINR(b.pngGas?.charge)} (${b.pngGas?.units || 0} u)`,
      line: `PNG Gas: ₹${formatINR(b.pngGas?.charge)} (${b.pngGas?.prevReading || 0} → ${b.pngGas?.currentReading || 0}, ${b.pngGas?.units || 0} u × ₹${formatINR(b.pngGas?.ratePerUnit || 0)})`,
    },
    {
      key: "water",
      label: "Water",
      preview: `₹${formatINR(b.water?.charge)} (${b.water?.units || 0} u)`,
      line: `Water: ₹${formatINR(b.water?.charge)} (${b.water?.prevReading || 0} → ${b.water?.currentReading || 0}, ${b.water?.units || 0} u × ₹${formatINR(b.water?.ratePerUnit || 0)})`,
    },
  ];
  if (Number(b.netAdditional)) {
    const addSign = b.netAdditional >= 0 ? "" : "-";
    items.push({
      key: "additional",
      label: b.customChargeName || "Additional / Late Fee",
      preview: `${addSign}₹${formatINR(Math.abs(b.netAdditional))}`,
      line: `${b.customChargeName || "Additional / Late Fee"}: ${addSign}₹${formatINR(Math.abs(b.netAdditional))}`,
    });
  }
  if (Number(b.carryForwardAmount)) {
    const cfSign = b.carryForwardType === "advance" ? "-" : "+";
    const cfLabel = `Previous ${b.carryForwardType === "advance" ? "Advance" : "Pending Due"}`;
    items.push({
      key: "carryForward",
      label: cfLabel,
      preview: `${cfSign}₹${formatINR(b.carryForwardAmount)}`,
      line: `${cfLabel}: ${cfSign}₹${formatINR(b.carryForwardAmount)}`,
    });
  }
  items.push(
    {
      key: "grandTotal",
      label: "Grand Total Billed",
      preview: `₹${formatINR(b.grandTotalBilled)}`,
      line: `Grand Total: ₹${formatINR(b.grandTotalBilled)}`,
    },
    {
      key: "amountPaid",
      label: "Amount Paid",
      preview: `₹${formatINR(b.totalAmountPaid)}`,
      line: `Paid: ₹${formatINR(b.totalAmountPaid)}`,
    },
    {
      key: "closingBalance",
      label: "Amount Payable / Balance",
      preview: statusText,
      line: `Balance: ${statusText}`,
    },
    {
      key: "upiDetails",
      label: "UPI ID & Payee Name",
      preview: b.upiId || "Not configured",
      line: `Pay via UPI: ${b.upiId || "—"} (${b.upiDisplayName || b.propertyName})`,
    }
  );
  if (!isPaidInFull) {
    items.push({
      key: "upiQr",
      label: hasUpi ? "UPI QR Code" : "UPI QR Status",
      preview: hasUpi ? "Scan to Pay QR" : "UPI ID Not Configured",
      line: hasUpi ? `Pay via UPI Link: ${upiPayUri}` : "UPI QR: Not configured",
    });
  } else {
    items.push({
      key: "paidBadge",
      label: "PAID Settlement Badge",
      preview: "Paid in Full · ₹0 Due",
      line: "Settlement: PAID (Paid in Full · ₹0 Due)",
    });
  }
  if (String(b.ownerPhone || "").trim()) {
    items.push({
      key: "ownerPhone",
      label: "Owner Contact",
      preview: b.ownerPhone,
      line: `Contact: ${b.ownerPhone}`,
    });
  }
  if (String(b.notes || "").trim()) {
    items.push({
      key: "notes",
      label: "Important Notes",
      preview: b.notes,
      line: `Notes: ${b.notes}`,
    });
  }
  return items;
}

function buildSelectedWhatsAppMessage(b, selectedMap) {
  const items = buildReceiptWhatsAppItems(b);
  return items
    .filter((item) => selectedMap[item.key] !== false)
    .map((item) => item.line)
    .join("\n");
}

function wrapCanvasLines(ctx, text, maxWidth) {
  const raw = String(text || "").trim();
  if (!raw) return [""];
  const words = raw.split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function loadImageFromDataUrl(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function buildReceiptBreakdownPillText(bill) {
  const b = bill || {};
  const closing = roundMoney(Number(b.closingBalance) || 0);
  const grand = roundMoney(Number(b.grandTotalBilled) || 0);
  const paid = roundMoney(Number(b.totalAmountPaid) || 0);
  const cfAmt = roundMoney(Number(b.carryForwardAmount) || 0);
  const isAdvanceCf = b.carryForwardType === "advance";
  if (closing === 0) {
    return `₹${formatINR(paid || grand)} Paid · ₹0 Remaining`;
  }
  if (closing < 0) {
    return `₹${formatINR(grand)} Billed · ₹${formatINR(Math.abs(closing))} Advance`;
  }
  if (paid > 0) {
    return `₹${formatINR(grand)} Billed − ₹${formatINR(paid)} Paid`;
  }
  if (cfAmt > 0) {
    const currentPart = roundMoney(Math.max(0, grand - (isAdvanceCf ? -cfAmt : cfAmt)));
    return `₹${formatINR(currentPart)} Current ${isAdvanceCf ? "−" : "+"} ₹${formatINR(cfAmt)} Carried Forward`;
  }
  return `₹${formatINR(grand)} Current Month Charges`;
}

function renderReceiptBuildingSvg() {
  return `
    <svg viewBox="0 0 118 96" class="h-[82px] w-[100px] sm:h-[88px] sm:w-[108px] shrink-0" aria-hidden="true">
      <ellipse cx="59" cy="88" rx="52" ry="4" fill="#06282e" opacity="0.45"/>
      <rect x="12" y="24" width="26" height="62" rx="2" fill="#f39c7e" stroke="#08363c" stroke-width="2.2"/>
      <rect x="9" y="20" width="30" height="5" rx="1.5" fill="#d97757" stroke="#08363c" stroke-width="2"/>
      <g fill="#fef3c7" stroke="#08363c" stroke-width="1.6">
        <rect x="17" y="30" width="14" height="6" rx="1"/>
        <rect x="17" y="40" width="14" height="6" rx="1"/>
        <rect x="17" y="50" width="14" height="6" rx="1"/>
        <rect x="17" y="60" width="14" height="6" rx="1"/>
        <rect x="17" y="70" width="14" height="6" rx="1"/>
      </g>
      <rect x="78" y="31" width="24" height="55" rx="2" fill="#f8d8a8" stroke="#08363c" stroke-width="2.2"/>
      <rect x="76" y="27" width="28" height="5" rx="1.5" fill="#e5b56d" stroke="#08363c" stroke-width="2"/>
      <g fill="#e0f7fa" stroke="#08363c" stroke-width="1.6">
        <rect x="85" y="36" width="10" height="7" rx="1"/>
        <rect x="85" y="47" width="10" height="7" rx="1"/>
        <rect x="85" y="58" width="10" height="7" rx="1"/>
        <rect x="85" y="69" width="10" height="7" rx="1"/>
      </g>
      <rect x="34" y="13" width="46" height="73" rx="2.5" fill="#ffffff" stroke="#08363c" stroke-width="2.4"/>
      <rect x="30" y="9" width="54" height="6" rx="2" fill="#5eead4" stroke="#08363c" stroke-width="2.2"/>
      <g fill="#bae6fd" stroke="#08363c" stroke-width="1.7">
        <rect x="41" y="21" width="10" height="8" rx="1"/>
        <rect x="55" y="21" width="10" height="8" rx="1"/>
        <rect x="68" y="21" width="6" height="8" rx="1"/>
        <rect x="41" y="34" width="10" height="8" rx="1"/>
        <rect x="55" y="34" width="10" height="8" rx="1"/>
        <rect x="68" y="34" width="6" height="8" rx="1"/>
        <rect x="41" y="47" width="10" height="8" rx="1"/>
        <rect x="55" y="47" width="10" height="8" rx="1"/>
        <rect x="68" y="47" width="6" height="8" rx="1"/>
        <rect x="41" y="60" width="10" height="7" rx="1"/>
        <rect x="55" y="60" width="10" height="7" rx="1"/>
        <rect x="68" y="60" width="6" height="7" rx="1"/>
      </g>
      <rect x="42" y="70" width="30" height="4" rx="1" fill="#2dd4bf" stroke="#08363c" stroke-width="1.6"/>
      <rect x="46" y="74" width="22" height="12" fill="#a7f3d0" stroke="#08363c" stroke-width="1.8"/>
      <line x1="57" y1="74" x2="57" y2="86" stroke="#08363c" stroke-width="1.6"/>
      <circle cx="11" cy="79" r="7" fill="#34d399" stroke="#08363c" stroke-width="2"/>
      <circle cx="19" cy="82" r="5" fill="#10b981" stroke="#08363c" stroke-width="1.8"/>
      <circle cx="106" cy="79" r="7" fill="#34d399" stroke="#08363c" stroke-width="2"/>
      <circle cx="99" cy="82" r="5" fill="#10b981" stroke="#08363c" stroke-width="1.8"/>
      <line x1="4" y1="86" x2="114" y2="86" stroke="#99f6e4" stroke-width="2.2" stroke-linecap="round"/>
    </svg>
  `;
}

function renderUpiWordmarkSvg(heightClass = "h-7") {
  return `
    <svg viewBox="0 0 112 34" class="${heightClass} w-auto inline-block" aria-label="UPI">
      <text x="6" y="27" font-family="system-ui, -apple-system, sans-serif" font-size="27" font-weight="900" font-style="italic" fill="#52525b" letter-spacing="1">UPI</text>
      <polygon points="75,6 87,17 75,28 80,17" fill="#f97316"/>
      <polygon points="84,6 96,17 84,28 89,17" fill="#16a34a"/>
    </svg>
  `;
}

function drawReceiptBuildingOnCanvas(ctx, ox, oy, scale = 1) {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);

  ctx.fillStyle = "#f39c7e";
  ctx.strokeStyle = "#08363c";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(12, 24, 26, 62, 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#d97757";
  ctx.beginPath();
  ctx.roundRect(9, 20, 30, 5, 1.5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fef3c7";
  ctx.lineWidth = 1.5;
  for (let wy = 30; wy <= 70; wy += 10) {
    ctx.beginPath();
    ctx.roundRect(17, wy, 14, 6, 1);
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = "#f8d8a8";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(78, 31, 24, 55, 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#e5b56d";
  ctx.beginPath();
  ctx.roundRect(76, 27, 28, 5, 1.5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#e0f7fa";
  ctx.lineWidth = 1.5;
  for (let wy = 36; wy <= 69; wy += 11) {
    ctx.beginPath();
    ctx.roundRect(85, wy, 10, 7, 1);
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = "#ffffff";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(34, 13, 46, 73, 2.5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#5eead4";
  ctx.beginPath();
  ctx.roundRect(30, 9, 54, 6, 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#bae6fd";
  ctx.lineWidth = 1.6;
  const rows = [21, 34, 47, 60];
  rows.forEach((wy, idx) => {
    const h = idx === 3 ? 7 : 8;
    [
      [41, 10],
      [55, 10],
      [68, 6],
    ].forEach(([wx, ww]) => {
      ctx.beginPath();
      ctx.roundRect(wx, wy, ww, h, 1);
      ctx.fill();
      ctx.stroke();
    });
  });

  ctx.fillStyle = "#2dd4bf";
  ctx.beginPath();
  ctx.roundRect(42, 70, 30, 4, 1);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#a7f3d0";
  ctx.lineWidth = 1.8;
  ctx.fillRect(46, 74, 22, 12);
  ctx.strokeRect(46, 74, 22, 12);
  ctx.beginPath();
  ctx.moveTo(57, 74);
  ctx.lineTo(57, 86);
  ctx.stroke();

  const bushes = [
    [11, 79, 7, "#34d399"],
    [19, 82, 5, "#10b981"],
    [106, 79, 7, "#34d399"],
    [99, 82, 5, "#10b981"],
  ];
  bushes.forEach(([bx, by, br, col]) => {
    ctx.fillStyle = col;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  ctx.strokeStyle = "#99f6e4";
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(4, 86);
  ctx.lineTo(114, 86);
  ctx.stroke();
  ctx.restore();
}

function drawChargeBadgeIconOnCanvas(ctx, x, y, size, type) {
  const cx = x + size / 2;
  const cy = y + size / 2;
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (type === "rent") {
    ctx.beginPath();
    ctx.moveTo(cx, y + 8);
    ctx.lineTo(x + size - 8, cy);
    ctx.lineTo(x + size - 10, cy);
    ctx.lineTo(x + size - 10, y + size - 8);
    ctx.lineTo(cx + 3, y + size - 8);
    ctx.lineTo(cx + 3, cy + 3);
    ctx.lineTo(cx - 3, cy + 3);
    ctx.lineTo(cx - 3, y + size - 8);
    ctx.lineTo(x + 10, y + size - 8);
    ctx.lineTo(x + 10, cy);
    ctx.lineTo(x + 8, cy);
    ctx.closePath();
    ctx.fill();
  } else if (type === "elec") {
    ctx.beginPath();
    ctx.moveTo(cx + 2, y + 7);
    ctx.lineTo(x + 10, cy + 1);
    ctx.lineTo(cx, cy + 1);
    ctx.lineTo(cx - 2, y + size - 7);
    ctx.lineTo(x + size - 10, cy - 1);
    ctx.lineTo(cx, cy - 1);
    ctx.closePath();
    ctx.fill();
  } else if (type === "gas") {
    ctx.beginPath();
    ctx.moveTo(cx, y + 7);
    ctx.bezierCurveTo(cx + 8, cy - 2, cx + 8, y + size - 8, cx, y + size - 8);
    ctx.bezierCurveTo(cx - 8, y + size - 8, cx - 8, cy - 2, cx, y + 7);
    ctx.fill();
  } else if (type === "water") {
    ctx.beginPath();
    ctx.moveTo(cx, y + 7);
    ctx.quadraticCurveTo(x + size - 8, cy + 2, cx, y + size - 8);
    ctx.quadraticCurveTo(x + 8, cy + 2, cx, y + 7);
    ctx.fill();
  } else if (type === "add") {
    ctx.beginPath();
    ctx.arc(cx, cy, 8.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - 4.5);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + 4, cy + 2);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(cx + 6, cy + 4);
    ctx.quadraticCurveTo(cx + 6, cy - 4, cx - 4, cy - 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 1, cy - 8);
    ctx.lineTo(cx - 6, cy - 4);
    ctx.lineTo(cx - 1, cy);
    ctx.stroke();
  }
  ctx.restore();
}

async function renderVisualReceiptCanvas(rawBill, qrDataUrl = "", opts = {}) {
  const b = getImmutableReceiptData(rawBill);
  const selectedKeys = opts && opts.selectedKeys instanceof Set ? opts.selectedKeys : null;
  const isFiltered = Boolean(selectedKeys);
  const allowKey = (k) => !selectedKeys || selectedKeys.has(k);

  const payable = b.closingBalance > 0 ? b.closingBalance : b.grandTotalBilled;
  const itemizedTotal = computeReceiptItemizedTotal(b);
  const receiptNo = buildUniqueReceiptNumber(b);
  const isPaidInFull = roundMoney(Number(b.closingBalance) || 0) === 0;
  const hasUpi = hasConfiguredUpiId(b);
  const showHeaderBrand = allowKey("header");
  const showBillingDate = allowKey("billingDate");
  const showPropertyFlat = allowKey("propertyFlat");
  const showHeaderSection = showHeaderBrand || showBillingDate || showPropertyFlat;

  const showTenantCol = allowKey("tenant");
  const showStatusCol = allowKey("accountStatus");
  const showPayModeCol = allowKey("paymentMode");
  const summaryCols = [];
  if (showTenantCol) summaryCols.push("tenant");
  if (showStatusCol) summaryCols.push("status");
  if (showPayModeCol) summaryCols.push("paymentMode");
  const showSummarySection = summaryCols.length > 0;

  const showRibbonSection = allowKey("closingBalance");
  const showGrandTotal = allowKey("grandTotal");
  const showAmountPaid = allowKey("amountPaid");
  const showUpiSection = allowKey("upiDetails");
  const showUpiQrBox = !isPaidInFull && allowKey("upiQr");
  const showOwnerPhone = allowKey("ownerPhone") && (!isFiltered || Boolean(String(b.ownerPhone || "").trim()));
  const showPaidBadge = isPaidInFull && allowKey("paidBadge");
  const showNotesLine = allowKey("notes") && (!isFiltered || Boolean(String(b.notes || "").trim()));
  const showUpiQr = showUpiQrBox && hasUpi;
  const qrImg = showUpiQr && qrDataUrl ? await loadImageFromDataUrl(qrDataUrl) : null;
  const profileQrDataUrl = opts && typeof opts.profileQrUrl === "string" ? opts.profileQrUrl : "";
  const profileQrImg = profileQrDataUrl ? await loadImageFromDataUrl(profileQrDataUrl) : null;
  const issuedDate = b.billingDate
    ? formatDisplayDateDDMMYYYY(b.billingDate)
    : b.createdAtMs
    ? formatDisplayDateDDMMYYYY(Number(b.createdAtMs))
    : "—";
  const statusShort =
    b.closingBalance > 0 ? "Balance Due" : b.closingBalance < 0 ? "Advance Paid" : "Paid in Full";
  const statusBadgeBg = b.closingBalance > 0 ? "#ef4444" : b.closingBalance < 0 ? "#0284c7" : "#10b981";
  const statusIcoBg = b.closingBalance > 0 ? "#fee2e2" : b.closingBalance < 0 ? "#e0f2fe" : "#dcfce7";
  const statusIcoFg = b.closingBalance > 0 ? "#ef4444" : b.closingBalance < 0 ? "#0284c7" : "#16a34a";

  let breakdownPill = "";
  if (!isFiltered || (showGrandTotal && showAmountPaid)) {
    breakdownPill = buildReceiptBreakdownPillText(b);
  } else if (showGrandTotal) {
    breakdownPill = `₹${formatINR(roundMoney(Number(b.grandTotalBilled) || 0))} Billed`;
  } else if (showAmountPaid) {
    breakdownPill = `₹${formatINR(roundMoney(Number(b.totalAmountPaid) || 0))} Paid`;
  }

  const fmtMeter = (m) => {
    const prev = Number(m?.prevReading) || 0;
    const curr = Number(m?.currentReading) || 0;
    const units = Number(m?.units) || 0;
    const rate = Number(m?.ratePerUnit) || 0;
    const add = Number(m?.additionalCharge) || 0;
    const readingPart = prev > 0 || curr > 0 ? `${prev} → ${curr}` : "0 → 0";
    const unitPart = `${units} U × ₹${formatINR(rate)}`;
    return add > 0 ? `${readingPart} · ${unitPart} (+₹${formatINR(add)} Addl.)` : `${readingPart} · ${unitPart}`;
  };

  const allChargeRows = [
    {
      key: "baseRent",
      type: "rent",
      icoBg: "#f97316",
      title: "Base Monthly Rent",
      sub: `Fixed flat rent for ${b.billingMonth || "Current Month"}`,
      amount: `₹${formatINR(b.baseRent)}`,
      amtColor: "#0f172a",
    },
    {
      key: "electricity",
      type: "elec",
      icoBg: "#eab308",
      title: "Electricity",
      sub: fmtMeter(b.electricity),
      amount: `₹${formatINR(b.electricity?.charge)}`,
      amtColor: "#0f172a",
    },
    {
      key: "pngGas",
      type: "gas",
      icoBg: "#2563eb",
      title: "PNG Gas",
      sub: fmtMeter(b.pngGas),
      amount: `₹${formatINR(b.pngGas?.charge)}`,
      amtColor: "#0f172a",
    },
    {
      key: "water",
      type: "water",
      icoBg: "#0ea5e9",
      title: "Water",
      sub: fmtMeter(b.water),
      amount: `₹${formatINR(b.water?.charge)}`,
      amtColor: "#0f172a",
    },
    {
      key: "additional",
      type: "add",
      icoBg: "#8b5cf6",
      title: String(b.customChargeName || "Additional Charge / Late Fee"),
      sub: "Monthly adjustment",
      amount:
        roundMoney(Number(b.netAdditional) || 0) !== 0
          ? `${b.netAdditional > 0 ? "+" : "-"}₹${formatINR(Math.abs(b.netAdditional))}`
          : "₹0",
      amtColor: "#0f172a",
    },
    {
      key: "carryForward",
      type: "cf",
      icoBg: b.carryForwardType === "advance" ? "#0284c7" : "#ef4444",
      title: b.carryForwardAmount
        ? `Carry-Forward Balance (${b.carryForwardType === "advance" ? "Advance" : "Pending Due"})`
        : "Carry-Forward Balance",
      sub: "Carried forward from prior month",
      amount: b.carryForwardAmount
        ? `${b.carryForwardType === "advance" ? "-" : "+"}₹${formatINR(b.carryForwardAmount)}`
        : "₹0",
      amtColor: b.carryForwardAmount
        ? b.carryForwardType === "advance"
          ? "#0284c7"
          : "#dc2626"
        : "#0f172a",
    },
  ].filter((r) => allowKey(r.key));

  const W = 820;
  const SCALE = 2;
  const OUTER_PAD = 22;
  const INNER_W = W - OUTER_PAD * 2;
  const HEADER_H = showHeaderSection ? 166 : 0;
  const SUMMARY_H = showSummarySection ? 76 : 0;
  const RIBBON_H = showRibbonSection ? 104 : 0;
  const ROW_H = 56;
  const ROW_GAP = 9;

  const hasPaidAmt = roundMoney(Number(b.totalAmountPaid) || 0) > 0;
  const showTotalAmountBox = showGrandTotal;
  const showGrandTotalMini = !isFiltered ? hasPaidAmt : showGrandTotal && showAmountPaid && hasPaidAmt;
  const showAmountPaidMini = !isFiltered ? hasPaidAmt : showAmountPaid;
  const showPaidSummaryLine = showGrandTotalMini || showAmountPaidMini;
  const showLeftCol = allChargeRows.length > 0 || showTotalAmountBox || showPaidSummaryLine;
  const showRightCol = showPaidBadge || showUpiQrBox || showUpiSection || showOwnerPhone;
  const showTicketSection = showLeftCol || showRightCol;

  const LEFT_COL_W =
    showLeftCol && showRightCol
      ? Math.round(INNER_W * 0.585)
      : showLeftCol
      ? INNER_W
      : 0;
  const RIGHT_COL_W =
    showLeftCol && showRightCol
      ? INNER_W - LEFT_COL_W
      : showRightCol
      ? INNER_W
      : 0;

  const leftHeadingH = allChargeRows.length > 0 || showTotalAmountBox ? 26 : 6;
  const leftContentH = showLeftCol
    ? 18 +
      leftHeadingH +
      allChargeRows.length * (ROW_H + ROW_GAP) +
      (showTotalAmountBox ? 52 : 0) +
      (showPaidSummaryLine ? 24 : 0) +
      18
    : 0;

  let rightBodyH = 0;
  if (showPaidBadge) rightBodyH = 202;
  else if (showUpiQrBox && hasUpi) rightBodyH = 280;
  else if (showUpiQrBox && !hasUpi) rightBodyH = 176;
  else rightBodyH = 4;
  const rightMetaCount = (showUpiSection ? 2 : 0) + (showOwnerPhone ? 1 : 0);
  const rightMetaH = rightMetaCount * 20 + (rightMetaCount > 0 ? 12 : 0);
  const rightBottomH = showUpiSection ? 68 : 34;
  const rightContentH = showRightCol ? Math.max(180, 32 + rightBodyH + rightMetaH + rightBottomH) : 0;

  const TICKET_H = showTicketSection ? Math.max(leftContentH, rightContentH) : 0;
  const FOOTER_H = 88;
  let H = 0;
  if (showHeaderSection) H += HEADER_H;
  if (showSummarySection) H += (H > 0 ? 16 : OUTER_PAD) + SUMMARY_H;
  if (showRibbonSection) H += (H > 0 ? 16 : OUTER_PAD) + RIBBON_H;
  if (showTicketSection) H += (H > 0 ? 16 : OUTER_PAD) + TICKET_H;
  H += (H > 0 ? 14 : 20) + FOOTER_H;

  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);

  ctx.fillStyle = "#edf4f5";
  ctx.fillRect(0, 0, W, H);

  let y = 0;

  // 1. Deep Forest Teal -> Vibrant Emerald Teal Header Banner
  if (showHeaderSection) {
    const headGrad = ctx.createLinearGradient(0, 0, W, HEADER_H);
    headGrad.addColorStop(0, "#07333a");
    headGrad.addColorStop(0.5, "#0d545a");
    headGrad.addColorStop(1, "#16827d");
    ctx.fillStyle = headGrad;
    ctx.fillRect(0, 0, W, HEADER_H);

    const glow = ctx.createRadialGradient(W * 0.2, 10, 10, W * 0.2, 10, 220);
    glow.addColorStop(0, "rgba(45, 212, 191, 0.22)");
    glow.addColorStop(1, "rgba(45, 212, 191, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, HEADER_H);

    ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
    for (let gx = W - 180; gx < W - 14; gx += 14) {
      for (let gy = 14; gy < HEADER_H - 12; gy += 14) {
        ctx.beginPath();
        ctx.arc(gx, gy, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (showHeaderBrand) {
      drawReceiptBuildingOnCanvas(ctx, 22, 34, 1.12);
      const titleX = 176;
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 30px system-ui, -apple-system, sans-serif";
      ctx.fillText("MONTHLY RENT", titleX, 62);
      ctx.fillText("STATEMENT", titleX, 95);

      const pillTxt = `Receipt: #${receiptNo}`;
      ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, monospace";
      const pillW = Math.ceil(ctx.measureText(pillTxt).width) + 32;
      ctx.fillStyle = "rgba(15, 118, 110, 0.52)";
      ctx.strokeStyle = "rgba(153, 246, 228, 0.36)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(titleX, 110, pillW, 30, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#f0fdfa";
      ctx.fillRect(titleX + 10, 119, 9, 12);
      ctx.fillStyle = "#0d545a";
      ctx.fillRect(titleX + 12, 122, 5, 1.5);
      ctx.fillRect(titleX + 12, 125, 5, 1.5);
      ctx.fillRect(titleX + 12, 128, 3.5, 1.5);

      ctx.fillStyle = "#f0fdfa";
      ctx.fillText(pillTxt, titleX + 24, 129);

      const monthLabel = String(b.billingMonth || "RENT STATEMENT").toUpperCase();
      ctx.font = "900 13.5px system-ui, -apple-system, sans-serif";
      const monthW = Math.max(150, Math.ceil(ctx.measureText(monthLabel).width) + 38);
      const monthX = W - OUTER_PAD - monthW;
      const monthGrad = ctx.createLinearGradient(monthX, 34, monthX, 64);
      monthGrad.addColorStop(0, "#fbbf24");
      monthGrad.addColorStop(1, "#f59e0b");
      ctx.fillStyle = monthGrad;
      ctx.beginPath();
      ctx.roundRect(monthX, 34, monthW, 30, 8);
      ctx.fill();

      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 1.6;
      ctx.strokeRect(monthX + 11, 43, 12, 11);
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(monthX + 11, 43, 12, 3.5);
      ctx.textAlign = "right";
      ctx.fillText(monthLabel, W - OUTER_PAD - 12, 54);
    }

    ctx.textAlign = "right";
    let rightHeaderY = showHeaderBrand ? 86 : 56;
    if (showBillingDate) {
      ctx.fillStyle = "#d5f3ef";
      ctx.font = "600 13px system-ui, -apple-system, sans-serif";
      ctx.fillText(`Issued Date: ${issuedDate}`, W - OUTER_PAD, rightHeaderY);
      rightHeaderY += 26;
    }

    if (showPropertyFlat) {
      const uidText = typeof resolveReceiptUniqueId === "function" ? resolveReceiptUniqueId(b) : String(b.uniqueId || b.renterId || "").trim();
      const uidValStr = uidText || "—";
      ctx.font = "700 12px ui-monospace, SFMono-Regular, Menlo, monospace";
      const uidValW = ctx.measureText(uidValStr).width;
      ctx.fillStyle = "#ff4d4d";
      ctx.fillText(uidValStr, W - OUTER_PAD, rightHeaderY);
      ctx.fillStyle = "#99f6e4";
      ctx.font = "600 12px system-ui, -apple-system, sans-serif";
      ctx.fillText("Unique ID: ", W - OUTER_PAD - uidValW, rightHeaderY);

      ctx.fillStyle = "#ffffff";
      ctx.font = "800 14.5px system-ui, -apple-system, sans-serif";
      let unitTxt = `${b.propertyName || "Property"} - ${b.flatName || "Flat"}`;
      while (unitTxt.length > 6 && ctx.measureText(unitTxt).width > 240) {
        unitTxt = `${unitTxt.slice(0, -2)}…`;
      }
      ctx.fillText(unitTxt, W - OUTER_PAD, rightHeaderY + 20);
    }
    ctx.textAlign = "left";
    y = HEADER_H;
  }

  // 2. Floating Summary Card (rendered only for checked columns)
  if (showSummarySection) {
    y += y > 0 ? 16 : OUTER_PAD;
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#dfecee";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(OUTER_PAD, y, INNER_W, SUMMARY_H, 16);
    ctx.fill();
    ctx.stroke();

    const colW = INNER_W / summaryCols.length;
    ctx.strokeStyle = "#e5eef0";
    ctx.lineWidth = 1;
    for (let ci = 1; ci < summaryCols.length; ci += 1) {
      const dx = OUTER_PAD + colW * ci;
      ctx.beginPath();
      ctx.moveTo(dx, y + 14);
      ctx.lineTo(dx, y + SUMMARY_H - 14);
      ctx.stroke();
    }

    summaryCols.forEach((colKind, idx) => {
      const cx = OUTER_PAD + colW * idx + 16;
      if (colKind === "tenant") {
        ctx.fillStyle = "#e6f4f4";
        ctx.beginPath();
        ctx.arc(cx + 20, y + SUMMARY_H / 2, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#0d6e73";
        ctx.beginPath();
        ctx.arc(cx + 20, y + SUMMARY_H / 2 - 5, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx + 20, y + SUMMARY_H / 2 + 12, 11, Math.PI * 1.15, Math.PI * 1.85);
        ctx.fill();

        ctx.fillStyle = "#64748b";
        ctx.font = "600 11px system-ui, -apple-system, sans-serif";
        ctx.fillText("TENANT:", cx + 50, y + 30);
        ctx.fillStyle = "#0f172a";
        ctx.font = "800 16px system-ui, -apple-system, sans-serif";
        let renterTxt = String(b.renterName || "—");
        while (renterTxt.length > 4 && ctx.measureText(renterTxt).width > colW - 76) {
          renterTxt = `${renterTxt.slice(0, -2)}…`;
        }
        ctx.fillText(renterTxt, cx + 50, y + 52);
      } else if (colKind === "status") {
        ctx.fillStyle = statusIcoBg;
        ctx.beginPath();
        ctx.roundRect(cx, y + 18, 40, 40, 11);
        ctx.fill();
        ctx.fillStyle = statusIcoFg;
        ctx.beginPath();
        ctx.arc(cx + 20, y + 38, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.font = "900 13px system-ui, -apple-system, sans-serif";
        ctx.fillText(b.closingBalance > 0 ? "!" : "✓", cx + 20, y + 43);
        ctx.textAlign = "left";

        ctx.fillStyle = "#64748b";
        ctx.font = "600 11px system-ui, -apple-system, sans-serif";
        ctx.fillText("Account Status:", cx + 50, y + 29);

        ctx.font = "800 12.5px system-ui, -apple-system, sans-serif";
        const stW = Math.ceil(ctx.measureText(statusShort).width) + 22;
        ctx.fillStyle = statusBadgeBg;
        ctx.beginPath();
        ctx.roundRect(cx + 50, y + 36, stW, 24, 6);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.fillText(statusShort, cx + 61, y + 52);
      } else if (colKind === "paymentMode") {
        ctx.fillStyle = "#e0f2f1";
        ctx.beginPath();
        ctx.roundRect(cx, y + 18, 40, 40, 11);
        ctx.fill();
        ctx.fillStyle = "#0f766e";
        ctx.beginPath();
        ctx.roundRect(cx + 10, y + 29, 20, 16, 3);
        ctx.fill();
        ctx.fillStyle = "#e0f2f1";
        ctx.fillRect(cx + 23, y + 35, 6, 4);

        ctx.fillStyle = "#64748b";
        ctx.font = "600 11px system-ui, -apple-system, sans-serif";
        ctx.fillText("Payment Mode:", cx + 50, y + 30);
        ctx.fillStyle = "#0f172a";
        ctx.font = "800 16px system-ui, -apple-system, sans-serif";
        ctx.fillText(String(b.paymentMode || "—"), cx + 50, y + 52);
      }
    });
    y += SUMMARY_H;
  }

  // 3. Signature AMOUNT PAYABLE NOW Ribbon Hero Card
  if (showRibbonSection) {
    y += y > 0 ? 16 : OUTER_PAD;
    ctx.fillStyle = "#0f766e";
    ctx.beginPath();
    ctx.moveTo(OUTER_PAD - 8, y + 16);
    ctx.lineTo(OUTER_PAD + 14, y + 16);
    ctx.lineTo(OUTER_PAD + 14, y + RIBBON_H - 16);
    ctx.lineTo(OUTER_PAD - 8, y + RIBBON_H - 16);
    ctx.lineTo(OUTER_PAD + 2, y + RIBBON_H / 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.moveTo(W - OUTER_PAD + 8, y + 16);
    ctx.lineTo(W - OUTER_PAD - 14, y + 16);
    ctx.lineTo(W - OUTER_PAD - 14, y + RIBBON_H - 16);
    ctx.lineTo(W - OUTER_PAD + 8, y + RIBBON_H - 16);
    ctx.lineTo(W - OUTER_PAD - 2, y + RIBBON_H / 2);
    ctx.closePath();
    ctx.fill();

    const ribX = OUTER_PAD + 8;
    const ribW = INNER_W - 16;
    const ribGrad = ctx.createLinearGradient(ribX, y, ribX + ribW, y);
    ribGrad.addColorStop(0, "#0d9488");
    ribGrad.addColorStop(0.28, "#14b8a6");
    ribGrad.addColorStop(0.62, "#fb7185");
    ribGrad.addColorStop(1, "#f59e0b");
    ctx.fillStyle = ribGrad;
    ctx.beginPath();
    ctx.roundRect(ribX, y, ribW, RIBBON_H, 16);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(ribX + 3, y + 3, ribW - 6, RIBBON_H - 6, 13);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = "#0d9488";
    ctx.beginPath();
    ctx.moveTo(ribX + 3, y + 3);
    ctx.lineTo(ribX + 68, y + 3);
    ctx.lineTo(ribX + 3, y + 46);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.moveTo(ribX + ribW - 3, y + RIBBON_H - 3);
    ctx.lineTo(ribX + ribW - 58, y + RIBBON_H - 3);
    ctx.lineTo(ribX + ribW - 3, y + RIBBON_H - 42);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = "#0e4f56";
    ctx.font = "900 22px system-ui, -apple-system, sans-serif";
    ctx.fillText("AMOUNT", ribX + 26, y + 46);
    ctx.fillText(isPaidInFull ? "SETTLED" : "PAYABLE NOW", ribX + 26, y + 74);

    ctx.textAlign = "right";
    ctx.fillStyle = "#111827";
    ctx.font = "900 42px system-ui, -apple-system, sans-serif";
    ctx.fillText(`₹${formatINR(isPaidInFull ? 0 : payable)}`, ribX + ribW - 26, breakdownPill ? y + 54 : y + 66);

    if (breakdownPill) {
      ctx.font = "700 12px system-ui, -apple-system, sans-serif";
      const bpW = Math.ceil(ctx.measureText(breakdownPill).width) + 24;
      ctx.fillStyle = "#edf5f6";
      ctx.strokeStyle = "#d7e7ea";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(ribX + ribW - 26 - bpW, y + 66, bpW, 24, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#334155";
      ctx.fillText(breakdownPill, ribX + ribW - 38, y + 82);
    }
    ctx.textAlign = "left";
    y += RIBBON_H;
  }

  // 4. Perforated Ticket Card (left / right columns rendered only when they have checked items)
  if (showTicketSection) {
    y += y > 0 ? 16 : OUTER_PAD;
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#dfecee";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(OUTER_PAD, y, INNER_W, TICKET_H, 18);
    ctx.fill();
    ctx.stroke();

    const splitX = OUTER_PAD + LEFT_COL_W;
    if (showLeftCol && showRightCol) {
      ctx.save();
      ctx.strokeStyle = "#cbd8dc";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(splitX, y + 14);
      ctx.lineTo(splitX, y + TICKET_H - 14);
      ctx.stroke();
      ctx.restore();

      [y, y + TICKET_H].forEach((ny) => {
        ctx.fillStyle = "#edf4f5";
        ctx.beginPath();
        ctx.arc(splitX, ny, 9, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Left Column: ITEMIZED CHARGES & TOTALS
    if (showLeftCol) {
      let ly = y + 20;
      const leftPad = OUTER_PAD + 18;
      const rowW = LEFT_COL_W - 36;
      if (allChargeRows.length > 0 || showTotalAmountBox) {
        ctx.fillStyle = "#0f172a";
        ctx.font = "900 14px system-ui, -apple-system, sans-serif";
        ctx.fillText(allChargeRows.length > 0 ? "ITEMIZED CHARGES" : "BILL SUMMARY", leftPad, ly + 12);
        ly += 24;
      }

      allChargeRows.forEach((row) => {
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#e4eef0";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(leftPad, ly, rowW, ROW_H, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = row.icoBg;
        ctx.beginPath();
        ctx.roundRect(leftPad + 10, ly + 10, 36, 36, 9);
        ctx.fill();
        drawChargeBadgeIconOnCanvas(ctx, leftPad + 10, ly + 10, 36, row.type);

        ctx.fillStyle = "#0f172a";
        ctx.font = "800 13.5px system-ui, -apple-system, sans-serif";
        let tStr = row.title;
        while (tStr.length > 6 && ctx.measureText(tStr).width > rowW - 148) {
          tStr = `${tStr.slice(0, -2)}…`;
        }
        ctx.fillText(tStr, leftPad + 56, ly + 25);

        ctx.fillStyle = "#64748b";
        ctx.font = "500 11.5px system-ui, -apple-system, sans-serif";
        let sStr = row.sub;
        while (sStr.length > 6 && ctx.measureText(sStr).width > rowW - 148) {
          sStr = `${sStr.slice(0, -2)}…`;
        }
        ctx.fillText(sStr, leftPad + 56, ly + 42);

        ctx.textAlign = "right";
        ctx.fillStyle = row.amtColor;
        ctx.font = "800 15px system-ui, -apple-system, sans-serif";
        ctx.fillText(row.amount, leftPad + rowW - 14, ly + 33);
        ctx.textAlign = "left";

        ly += ROW_H + ROW_GAP;
      });

      if (showTotalAmountBox) {
        const displayTotal = isFiltered ? roundMoney(Number(b.grandTotalBilled) || 0) : itemizedTotal;
        const displayLabel = isFiltered ? "Grand Total" : "Total Amount";
        ctx.fillStyle = "#edf7f6";
        ctx.strokeStyle = "#99d5cf";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(leftPad, ly + 2, rowW, 44, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#0e4f56";
        ctx.font = "900 14px system-ui, -apple-system, sans-serif";
        ctx.fillText(displayLabel, leftPad + 14, ly + 29);

        ctx.textAlign = "right";
        ctx.fillStyle = "#0f172a";
        ctx.font = "900 16px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillText(`${displayTotal < 0 ? "-" : ""}₹${formatINR(Math.abs(displayTotal))}`, leftPad + rowW - 14, ly + 29);
        ctx.textAlign = "left";
        ly += 52;
      }

      if (showPaidSummaryLine) {
        if (showGrandTotalMini) {
          ctx.fillStyle = "#475569";
          ctx.font = "700 11.5px system-ui, -apple-system, sans-serif";
          ctx.fillText(`Grand Total Billed: ₹${formatINR(b.grandTotalBilled)}`, leftPad + 6, ly + 14);
        }
        if (showAmountPaidMini) {
          ctx.font = "700 11.5px system-ui, -apple-system, sans-serif";
          ctx.fillStyle = "#15803d";
          const paidStr = `Amount Paid: ₹${formatINR(b.totalAmountPaid)}${showPayModeCol && isFiltered && b.paymentMode ? ` (${b.paymentMode})` : ""}`;
          if (showGrandTotalMini) {
            ctx.textAlign = "right";
            ctx.fillText(paidStr, leftPad + rowW - 6, ly + 14);
            ctx.textAlign = "left";
          } else {
            ctx.fillText(paidStr, leftPad + 6, ly + 14);
          }
        }
      }
    }

    // Right Column: PAID badge / UPI QR / Payee / Contact
    if (showRightCol) {
      const rColStartX = showLeftCol ? splitX : OUTER_PAD;
      const rCenterX = rColStartX + RIGHT_COL_W / 2;
      let ry = y + 32;
      ctx.textAlign = "center";

      if (showPaidBadge) {
        ctx.fillStyle = "#15803d";
        ctx.font = "900 14px system-ui, -apple-system, sans-serif";
        ctx.fillText("PAYMENT SETTLED", rCenterX, ry);
        ctx.fillStyle = "#64748b";
        ctx.font = "600 11.5px system-ui, -apple-system, sans-serif";
        ctx.fillText("No further payment required", rCenterX, ry + 20);

        const bw = 200;
        const bh = 138;
        const bx = rCenterX - bw / 2;
        const by = ry + 42;
        ctx.fillStyle = "#f0fdf4";
        ctx.strokeStyle = "#16a34a";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 16);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#16a34a";
        ctx.beginPath();
        ctx.arc(rCenterX, by + 40, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 3.2;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(rCenterX - 8, by + 40);
        ctx.lineTo(rCenterX - 2, by + 46);
        ctx.lineTo(rCenterX + 10, by + 33);
        ctx.stroke();

        ctx.fillStyle = "#15803d";
        ctx.font = "900 30px system-ui, -apple-system, sans-serif";
        ctx.fillText("PAID", rCenterX, by + 96);
        ctx.fillStyle = "#166534";
        ctx.font = "700 12px system-ui, -apple-system, sans-serif";
        ctx.fillText("Paid in Full · ₹0 Due", rCenterX, by + 118);
        ry = by + bh + 22;
      } else if (showUpiQrBox && hasUpi) {
        ctx.fillStyle = "#0f172a";
        ctx.font = "900 14.5px system-ui, -apple-system, sans-serif";
        ctx.fillText("SCAN TO PAY", rCenterX, ry);
        ctx.fillText("INSTANTLY VIA", rCenterX, ry + 19);

        ctx.font = "italic 900 28px system-ui, -apple-system, sans-serif";
        ctx.fillStyle = "#52525b";
        ctx.fillText("UPI", rCenterX - 12, ry + 54);
        ctx.fillStyle = "#f97316";
        ctx.beginPath();
        ctx.moveTo(rCenterX + 20, ry + 32);
        ctx.lineTo(rCenterX + 31, ry + 43);
        ctx.lineTo(rCenterX + 20, ry + 54);
        ctx.lineTo(rCenterX + 25, ry + 43);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#16a34a";
        ctx.beginPath();
        ctx.moveTo(rCenterX + 28, ry + 32);
        ctx.lineTo(rCenterX + 39, ry + 43);
        ctx.lineTo(rCenterX + 28, ry + 54);
        ctx.lineTo(rCenterX + 33, ry + 43);
        ctx.closePath();
        ctx.fill();

        const qrFrameS = 192;
        const qrX = rCenterX - qrFrameS / 2;
        const qrY = ry + 68;
        const arm = 24;
        ctx.strokeStyle = "#475569";
        ctx.lineWidth = 3.2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(qrX, qrY + arm);
        ctx.lineTo(qrX, qrY + 8);
        ctx.quadraticCurveTo(qrX, qrY, qrX + 8, qrY);
        ctx.lineTo(qrX + arm, qrY);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(qrX + qrFrameS - arm, qrY);
        ctx.lineTo(qrX + qrFrameS - 8, qrY);
        ctx.quadraticCurveTo(qrX + qrFrameS, qrY, qrX + qrFrameS, qrY + 8);
        ctx.lineTo(qrX + qrFrameS, qrY + arm);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(qrX, qrY + qrFrameS - arm);
        ctx.lineTo(qrX, qrY + qrFrameS - 8);
        ctx.quadraticCurveTo(qrX, qrY + qrFrameS, qrX + 8, qrY + qrFrameS);
        ctx.lineTo(qrX + arm, qrY + qrFrameS);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(qrX + qrFrameS - arm, qrY + qrFrameS);
        ctx.lineTo(qrX + qrFrameS - 8, qrY + qrFrameS);
        ctx.quadraticCurveTo(qrX + qrFrameS, qrY + qrFrameS, qrX + qrFrameS, qrY + qrFrameS - 8);
        ctx.lineTo(qrX + qrFrameS, qrY + qrFrameS - arm);
        ctx.stroke();

        if (qrImg) {
          ctx.save();
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(qrX + 8, qrY + 8, qrFrameS - 16, qrFrameS - 16);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(qrImg, qrX + 10, qrY + 10, qrFrameS - 20, qrFrameS - 20);
          ctx.restore();
        } else {
          ctx.fillStyle = "#f8fafc";
          ctx.fillRect(qrX + 14, qrY + 14, qrFrameS - 28, qrFrameS - 28);
          ctx.fillStyle = "#64748b";
          ctx.font = "600 12px system-ui, -apple-system, sans-serif";
          ctx.fillText("UPI QR Ready", rCenterX, qrY + qrFrameS / 2);
        }
        ry = qrY + qrFrameS + 20;
      } else if (showUpiQrBox && !hasUpi) {
        ctx.fillStyle = "#475569";
        ctx.font = "800 13.5px system-ui, -apple-system, sans-serif";
        ctx.fillText("UPI QR UNAVAILABLE", rCenterX, ry + 10);

        const bw = 220;
        const bh = 120;
        const bx = rCenterX - bw / 2;
        const by = ry + 34;
        ctx.save();
        ctx.fillStyle = "#f8fafc";
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 14);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = "#334155";
        ctx.font = "800 13px system-ui, -apple-system, sans-serif";
        ctx.fillText("UPI ID Not Configured", rCenterX, by + 48);
        ctx.fillStyle = "#64748b";
        ctx.font = "500 11px system-ui, -apple-system, sans-serif";
        ctx.fillText("Add UPI ID in Property Settings", rCenterX, by + 70);
        ctx.fillText("to enable instant QR payment.", rCenterX, by + 87);
        ry = by + bh + 22;
      } else {
        ry = y + 38;
      }

      const metaLeft = rColStartX + (showLeftCol ? 24 : Math.max(24, (RIGHT_COL_W - 260) / 2));
      ctx.textAlign = "left";
      const drawRightMeta = (label, val, yPos, dotColor) => {
        ctx.fillStyle = dotColor;
        ctx.beginPath();
        ctx.arc(metaLeft + 5, yPos - 4, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#475569";
        ctx.font = "600 12px system-ui, -apple-system, sans-serif";
        ctx.fillText(`${label}: `, metaLeft + 16, yPos);
        const lblW = ctx.measureText(`${label}: `).width;

        ctx.fillStyle = "#0f172a";
        ctx.font = "800 12px system-ui, -apple-system, sans-serif";
        let vStr = String(val || "—");
        const maxV = RIGHT_COL_W - 44 - 16 - lblW;
        while (vStr.length > 4 && ctx.measureText(vStr).width > maxV) {
          vStr = `${vStr.slice(0, -2)}…`;
        }
        ctx.fillText(vStr, metaLeft + 16 + lblW, yPos);
      };

      if (showUpiSection) {
        drawRightMeta("Payee", b.upiDisplayName || b.propertyName || "—", ry, "#475569");
        drawRightMeta("UPI ID", hasUpi ? b.upiId : "Not configured", ry + 20, "#f97316");
        ry += 40;
      }
      if (showOwnerPhone) {
        drawRightMeta("Contact", b.ownerPhone || "—", ry, "#0f766e");
        ry += 24;
      }

      const appsY = y + TICKET_H - (showUpiSection ? 58 : 34);
      if (showUpiSection) {
        const appLabels = [
          { txt: "GPay", col: "#1d4ed8" },
          { txt: "PhonePe", col: "#6d28d9" },
          { txt: "Paytm", col: "#0284c7" },
          { txt: "BHIM", col: "#15803d" },
        ];
        const chipGap = 6;
        const chipW = 58;
        const stripTotalW = appLabels.length * chipW + (appLabels.length - 1) * chipGap;
        let ax = rCenterX - stripTotalW / 2;
        ctx.textAlign = "center";
        appLabels.forEach((ap) => {
          ctx.fillStyle = "#f8fafc";
          ctx.strokeStyle = "#e2e8f0";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(ax, appsY, chipW, 22, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = ap.col;
          ctx.font = "800 10.5px system-ui, -apple-system, sans-serif";
          ctx.fillText(ap.txt, ax + chipW / 2, appsY + 15);
          ax += chipW + chipGap;
        });
      }

      const genY = showUpiSection ? appsY + 42 : y + TICKET_H - 16;
      ctx.font = "700 11.5px system-ui, -apple-system, sans-serif";
      const genLabel = "Receipt Generated by KirayaHub";
      const genW = ctx.measureText(genLabel).width;
      const starGap = 6;
      const totalBadgeW = 12 + starGap + genW;
      const badgeStartX = rCenterX - totalBadgeW / 2;
      ctx.textAlign = "left";
      ctx.fillStyle = "#f59e0b";
      ctx.font = "800 12px system-ui, -apple-system, sans-serif";
      ctx.fillText("★", badgeStartX, genY);
      ctx.fillStyle = "#334155";
      ctx.font = "700 11.5px system-ui, -apple-system, sans-serif";
      ctx.fillText(genLabel, badgeStartX + 12 + starGap, genY);
    }
    y += TICKET_H;
  }

  // 5. Bottom Note + Disclaimer (left) + Small "See your profile" QR (right)
  const footTopY = y + (y > 0 ? 12 : 10);
  const profileQrBoxSize = 56;
  const profileQrCenterX = W - OUTER_PAD - 44;
  const profileQrBoxX = profileQrCenterX - profileQrBoxSize / 2;
  const profileQrBoxY = footTopY;
  const leftFootX = OUTER_PAD + 4;
  const leftFootMaxW = profileQrBoxX - leftFootX - 18;

  ctx.textAlign = "left";
  ctx.font = "500 10.5px system-ui, -apple-system, sans-serif";
  const discLines = wrapCanvasLines(
    ctx,
    "Disclaimer: This receipt is for personal use only and is not valid for government or official purposes.",
    leftFootMaxW
  ).slice(0, 2);

  let noteLines = [];
  if (showNotesLine) {
    const noteStr = String(b.notes || "").trim()
      ? `Note: ${String(b.notes).trim()}`
      : "Note: Payment is required on time to avoid any late fee.";
    ctx.font = "600 11.5px system-ui, -apple-system, sans-serif";
    noteLines = wrapCanvasLines(ctx, noteStr.slice(0, 140), leftFootMaxW).slice(0, 2);
  }

  const totalTextBlockH = noteLines.length * 16 + discLines.length * 14 + (noteLines.length > 0 ? 4 : 0);
  let textCurY = footTopY + Math.max(14, Math.round((FOOTER_H - 16 - totalTextBlockH) / 2)) + 10;

  if (noteLines.length > 0) {
    ctx.fillStyle = "#b91c1c";
    ctx.font = "600 11.5px system-ui, -apple-system, sans-serif";
    noteLines.forEach((line) => {
      ctx.fillText(line, leftFootX, textCurY);
      textCurY += 16;
    });
    textCurY += 4;
  }

  ctx.fillStyle = "#64748b";
  ctx.font = "500 10.5px system-ui, -apple-system, sans-serif";
  discLines.forEach((line) => {
    ctx.fillText(line, leftFootX, textCurY);
    textCurY += 14;
  });

  // Right-side "See your profile" small QR card
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(profileQrBoxX, profileQrBoxY, profileQrBoxSize, profileQrBoxSize, 8);
  ctx.fill();
  ctx.stroke();

  if (profileQrImg) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(profileQrImg, profileQrBoxX + 4, profileQrBoxY + 4, profileQrBoxSize - 8, profileQrBoxSize - 8);
    ctx.restore();
  } else {
    ctx.fillStyle = "#64748b";
    ctx.font = "700 10px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("QR", profileQrCenterX, profileQrBoxY + profileQrBoxSize / 2 + 3);
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "#0f172a";
  ctx.font = "800 10px system-ui, -apple-system, sans-serif";
  ctx.fillText("See your profile", profileQrCenterX, profileQrBoxY + profileQrBoxSize + 13);
  ctx.textAlign = "left";

  return canvas;
}

async function renderSelectedReceiptImageFile(b, selectedMap, qrDataUrl) {
  const allItems = buildReceiptWhatsAppItems(b);
  const hasExplicitDeselection =
    Boolean(selectedMap) && allItems.some((item) => selectedMap[item.key] === false);
  const selectedKeys = hasExplicitDeselection
    ? new Set(allItems.filter((item) => selectedMap[item.key] !== false).map((item) => item.key))
    : null;
  const resolvedQr =
    !selectedKeys || selectedKeys.has("upiQr")
      ? (await ensureReceiptQrDataUrl(b)) || qrDataUrl || ""
      : "";
  const profileQrUrl = await ensureProfilePortalQrDataUrl();
  const canvas = await renderVisualReceiptCanvas(b, resolvedQr, { selectedKeys, profileQrUrl });

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Failed to generate receipt image.");
  const safeFlat = String(b.flatName || "Flat").replace(/[^a-zA-Z0-9_-]+/g, "_");
  const safeMonth = String(b.billingMonthKey || "Receipt").replace(/[^a-zA-Z0-9_-]+/g, "_");
  const fileName = `Rent_Receipt_${safeFlat}_${safeMonth}.png`;
  const file = new File([blob], fileName, { type: "image/png" });
  return {
    file,
    blob,
    fileName,
    includedKeys: selectedKeys ? Array.from(selectedKeys) : allItems.map((item) => item.key),
  };
}

function renderReceiptModal() {
  const rawBill = state.receiptBill;
  if (!rawBill) return "";
  const bill = getImmutableReceiptData(rawBill);
  const payable = bill.closingBalance > 0 ? bill.closingBalance : bill.grandTotalBilled;
  const receiptNo = buildUniqueReceiptNumber(bill);
  const itemizedTotal = computeReceiptItemizedTotal(bill);
  const statusMeta =
    bill.closingBalance > 0
      ? { label: `Pending Due · ₹${formatINR(bill.closingBalance)}`, short: "Balance Due" }
      : bill.closingBalance < 0
      ? { label: `Advance Credit · ₹${formatINR(Math.abs(bill.closingBalance))}`, short: "Advance Paid" }
      : { label: "Paid in Full (₹0 Due)", short: "Paid in Full" };
  const isPaidInFull = statusMeta.short === "Paid in Full";
  const hasUpi = hasConfiguredUpiId(bill);
  const formatMeterDetail = (m) => {
    const prev = Number(m?.prevReading) || 0;
    const curr = Number(m?.currentReading) || 0;
    const units = Number(m?.units) || 0;
    const rate = Number(m?.ratePerUnit) || 0;
    const add = Number(m?.additionalCharge) || 0;
    const readingPart = prev > 0 || curr > 0 ? `${prev} → ${curr}` : "—";
    const unitPart = `${units} u × ₹${formatINR(rate)}`;
    return add > 0 ? `${readingPart} · ${unitPart} + ₹${formatINR(add)}` : `${readingPart} · ${unitPart}`;
  };
  const formatBillAmtCell = (val, signed = false) => {
    const num = roundMoney(Number(val) || 0);
    if (signed && num !== 0) {
      return `${num > 0 ? "+" : "-"}₹${formatINR(Math.abs(num))}`;
    }
    return `₹${formatINR(Math.abs(num))}`;
  };
  const issuedDateStr = bill.billingDate
    ? formatDisplayDateDDMMYYYY(bill.billingDate)
    : bill.createdAtMs
    ? formatDisplayDateDDMMYYYY(Number(bill.createdAtMs))
    : "—";
  const breakdownPillText = buildReceiptBreakdownPillText(bill);
  const statusIconClass =
    bill.closingBalance > 0
      ? "kh-rv-status-ico-due"
      : bill.closingBalance < 0
      ? "kh-rv-status-ico-adv"
      : "kh-rv-status-ico-paid";
  const statusBadgeClass =
    bill.closingBalance > 0
      ? "kh-rv-status-badge-due"
      : bill.closingBalance < 0
      ? "kh-rv-status-badge-adv"
      : "kh-rv-status-badge-paid";
  const formatMeterShort = (m) => {
    const prev = Number(m?.prevReading) || 0;
    const curr = Number(m?.currentReading) || 0;
    const units = Number(m?.units) || 0;
    const rate = Number(m?.ratePerUnit) || 0;
    const add = Number(m?.additionalCharge) || 0;
    const readingPart = prev > 0 || curr > 0 ? `${prev} → ${curr}` : "0 → 0";
    const unitPart = `${units} U × ₹${formatINR(rate)}`;
    return add > 0 ? `${readingPart} · ${unitPart} (+₹${formatINR(add)} Addl.)` : `${readingPart} · ${unitPart}`;
  };
  const waFilterActive = Boolean(state.receiptWhatsAppMenuOpen);
  const waItemsList = waFilterActive ? buildReceiptWhatsAppItems(bill) : [];
  const waHasExplicitDeselection =
    waFilterActive && waItemsList.some((it) => state.receiptWhatsAppSelected[it.key] === false);
  const waAllow = (k) => {
    if (!waHasExplicitDeselection) return true;
    if (k === "additional" && !Number(bill.netAdditional)) return false;
    if (k === "carryForward" && !Number(bill.carryForwardAmount)) return false;
    if (k === "notes" && !String(bill.notes || "").trim()) return false;
    if (k === "ownerPhone" && !String(bill.ownerPhone || "").trim()) return false;
    return state.receiptWhatsAppSelected[k] !== false;
  };
  const showModalHeaderAny = waAllow("header") || waAllow("billingDate") || waAllow("propertyFlat");
  const modalSummaryColsCount =
    (waAllow("tenant") ? 1 : 0) + (waAllow("accountStatus") ? 1 : 0) + (waAllow("paymentMode") ? 1 : 0);
  const showModalSummaryAny = modalSummaryColsCount > 0;
  const modalSummaryColsClass =
    modalSummaryColsCount === 1 ? " kh-wa-cols-1" : modalSummaryColsCount === 2 ? " kh-wa-cols-2" : "";
  const showModalLeftAny =
    waAllow("baseRent") ||
    waAllow("electricity") ||
    waAllow("pngGas") ||
    waAllow("water") ||
    waAllow("additional") ||
    waAllow("carryForward") ||
    waAllow("grandTotal") ||
    (waAllow("amountPaid") && roundMoney(Number(bill.totalAmountPaid) || 0) > 0);
  const showModalRightAny =
    (isPaidInFull && waAllow("paidBadge")) ||
    (!isPaidInFull && waAllow("upiQr")) ||
    waAllow("upiDetails") ||
    waAllow("ownerPhone");
  const modalBreakdownText =
    !waHasExplicitDeselection || (waAllow("grandTotal") && waAllow("amountPaid"))
      ? breakdownPillText
      : waAllow("grandTotal")
      ? `₹${formatINR(roundMoney(Number(bill.grandTotalBilled) || 0))} Billed`
      : waAllow("amountPaid")
      ? `₹${formatINR(roundMoney(Number(bill.totalAmountPaid) || 0))} Paid`
      : "";
  const waHideStyle = (k) => (waAllow(k) ? "" : ' style="display:none;"');
  return `
    <div class="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto" role="dialog" aria-modal="true" aria-label="UPI QR Rent Receipt" data-testid="receipt-modal">
      <div class="kh-receipt-sheet ${waAllow("notes") ? "" : "kh-wa-hide-notes"} relative w-full max-w-3xl overflow-hidden my-auto">
        <div class="kh-receipt-masthead kh-rv-header" data-testid="receipt-masthead"${showModalHeaderAny ? "" : ' style="display:none;"'}>
          <button type="button" data-action="close-receipt" aria-label="Close receipt" class="kh-rm-close kh-rv-close-btn kh-receipt-no-print">${iconHtml("x", "h-4 w-4")}</button>
          <div class="relative z-10 flex flex-wrap items-center justify-between gap-4 pr-7">
            <div class="flex items-center gap-4 min-w-0"${waHideStyle("header")}>
              ${renderReceiptBuildingSvg()}
              <div class="min-w-0">
                <div class="kh-rv-title text-xl sm:text-2xl uppercase">
                  Monthly Rent<br/>Statement
                </div>
                <div class="mt-2.5">
                  <span class="kh-rv-receipt-pill" data-testid="receipt-no">
                    ${iconHtml("file-text", "h-3.5 w-3.5")}
                    <span>Receipt: #${esc(receiptNo)}</span>
                  </span>
                </div>
              </div>
            </div>
            <div class="text-left sm:text-right shrink-0 space-y-1.5">
              <div${waHideStyle("header")}>
                <span class="kh-rv-month-badge">
                  ${iconHtml("calendar", "h-3.5 w-3.5")}
                  <span>${esc(String(bill.billingMonth || "").toUpperCase())}</span>
                </span>
              </div>
              <div class="kh-rv-header-sub text-xs font-semibold" data-testid="receipt-date"${waHideStyle("billingDate")}>Issued Date: ${esc(issuedDateStr)}</div>
              <div class="pt-0.5"${waHideStyle("propertyFlat")}>
                <div class="kh-rv-header-sub text-[11px] font-medium opacity-90" data-testid="receipt-unique-id">${(() => {
                  const uidText = typeof resolveReceiptUniqueId === "function" ? resolveReceiptUniqueId(bill) : String(bill.uniqueId || bill.renterId || "").trim();
                  return uidText ? `Unique ID: <span class="kh-rv-unique-id-val font-mono font-bold text-red-500">${esc(uidText)}</span>` : "Unique ID: —";
                })()}</div>
                <div class="kh-rv-header-unit text-sm font-extrabold leading-tight">${esc(bill.propertyName)} - ${esc(bill.flatName)}</div>
              </div>
            </div>
          </div>
        </div>

        <div class="kh-receipt-scroll-body max-h-[68vh] overflow-y-auto">
          <div class="kh-rv-body-wrap">
            <!-- Floating 3-Column Tenant / Status / Payment Mode Card -->
            <div class="kh-rv-summary-card${modalSummaryColsClass}"${showModalSummaryAny ? "" : ' style="display:none;"'}>
              <div class="kh-rv-summary-cell"${waHideStyle("tenant")}>
                <div class="kh-rv-avatar-ico">${iconHtml("user", "h-5 w-5")}</div>
                <div class="min-w-0">
                  <div class="kh-rv-lbl uppercase tracking-wide">Tenant:</div>
                  <div class="kh-rv-val truncate" data-testid="receipt-tenant-name">${esc(bill.renterName)}</div>
                </div>
              </div>
              <div class="kh-rv-summary-cell"${waHideStyle("accountStatus")}>
                <div class="${statusIconClass}">${iconHtml(bill.closingBalance > 0 ? "alert-circle" : "check-circle-2", "h-5 w-5")}</div>
                <div class="min-w-0">
                  <div class="kh-rv-lbl">Account Status:</div>
                  <div><span class="${statusBadgeClass}" data-testid="receipt-account-status">${esc(statusMeta.short)}</span></div>
                </div>
              </div>
              <div class="kh-rv-summary-cell"${waHideStyle("paymentMode")}>
                <div class="kh-rv-wallet-ico">${iconHtml("wallet", "h-5 w-5")}</div>
                <div class="min-w-0">
                  <div class="kh-rv-lbl">Payment Mode:</div>
                  <div class="kh-rv-val truncate">${esc(bill.paymentMode || "—")}</div>
                </div>
              </div>
            </div>

            <!-- Signature Amount Payable Now Ribbon Banner -->
            <div class="kh-rv-ribbon-stage"${waHideStyle("closingBalance")}>
              <div class="kh-rv-ribbon-tail-left" aria-hidden="true"></div>
              <div class="kh-rv-ribbon-tail-right" aria-hidden="true"></div>
              <div class="kh-rv-ribbon-border">
                <div class="kh-rv-ribbon-inner">
                  <div class="kh-rv-payable-title uppercase">
                    ${isPaidInFull ? "Amount<br/>Settled" : "Amount<br/>Payable Now"}
                  </div>
                  <div class="text-right">
                    <div class="kh-rv-payable-amount" data-testid="receipt-balance">₹${formatINR(isPaidInFull ? 0 : payable)}</div>
                    ${modalBreakdownText ? `<div class="kh-rv-payable-pill" data-testid="receipt-grand-total">${esc(modalBreakdownText)}</div>` : ""}
                  </div>
                </div>
              </div>
            </div>

            <!-- Perforated Two-Column Ticket Card -->
            <div class="kh-rv-ticket"${showModalLeftAny || showModalRightAny ? "" : ' style="display:none;"'}>
              <div class="kh-receipt-body-grid kh-rv-ticket-grid${showModalLeftAny && showModalRightAny ? "" : " kh-wa-single-col"}">
                <div class="kh-receipt-left-col kh-rv-left-col${showModalRightAny ? "" : " kh-wa-no-divider"}"${showModalLeftAny ? "" : ' style="display:none;"'}>
                  <div class="kh-rv-sec-heading"${
                    waAllow("baseRent") ||
                    waAllow("electricity") ||
                    waAllow("pngGas") ||
                    waAllow("water") ||
                    waAllow("additional") ||
                    waAllow("carryForward") ||
                    waAllow("grandTotal")
                      ? ""
                      : ' style="display:none;"'
                  }>${
                    waAllow("baseRent") ||
                    waAllow("electricity") ||
                    waAllow("pngGas") ||
                    waAllow("water") ||
                    waAllow("additional") ||
                    waAllow("carryForward")
                      ? "Itemized Charges"
                      : "Bill Summary"
                  }</div>
                  <div class="kh-rv-charge-list">
                    <div class="kh-rv-charge-row"${waHideStyle("baseRent")}>
                      <div class="flex items-center gap-3 min-w-0">
                        <div class="kh-rv-charge-ico kh-rv-ico-rent">${iconHtml("home", "h-4 w-4")}</div>
                        <div class="min-w-0">
                          <div class="kh-rv-charge-title">Base Monthly Rent</div>
                          <div class="kh-rv-charge-sub truncate">Fixed flat rent for ${esc(bill.billingMonth)}</div>
                        </div>
                      </div>
                      <div class="kh-rv-charge-amt" data-testid="receipt-base-rent">₹${formatINR(bill.baseRent)}</div>
                    </div>

                    <div class="kh-rv-charge-row"${waHideStyle("electricity")}>
                      <div class="flex items-center gap-3 min-w-0">
                        <div class="kh-rv-charge-ico kh-rv-ico-elec">${iconHtml("zap", "h-4 w-4")}</div>
                        <div class="min-w-0">
                          <div class="kh-rv-charge-title">Electricity</div>
                          <div class="kh-rv-charge-sub font-mono truncate">${esc(formatMeterShort(bill.electricity))}</div>
                        </div>
                      </div>
                      <div class="kh-rv-charge-amt">₹${formatINR(bill.electricity?.charge)}</div>
                    </div>

                    <div class="kh-rv-charge-row"${waHideStyle("pngGas")}>
                      <div class="flex items-center gap-3 min-w-0">
                        <div class="kh-rv-charge-ico kh-rv-ico-gas">${iconHtml("flame", "h-4 w-4")}</div>
                        <div class="min-w-0">
                          <div class="kh-rv-charge-title">PNG Gas</div>
                          <div class="kh-rv-charge-sub font-mono truncate">${esc(formatMeterShort(bill.pngGas))}</div>
                        </div>
                      </div>
                      <div class="kh-rv-charge-amt">₹${formatINR(bill.pngGas?.charge)}</div>
                    </div>

                    <div class="kh-rv-charge-row"${waHideStyle("water")}>
                      <div class="flex items-center gap-3 min-w-0">
                        <div class="kh-rv-charge-ico kh-rv-ico-water">${iconHtml("droplets", "h-4 w-4")}</div>
                        <div class="min-w-0">
                          <div class="kh-rv-charge-title">Water</div>
                          <div class="kh-rv-charge-sub font-mono truncate">${esc(formatMeterShort(bill.water))}</div>
                        </div>
                      </div>
                      <div class="kh-rv-charge-amt">₹${formatINR(bill.water?.charge)}</div>
                    </div>

                    <div class="kh-rv-charge-row"${waHideStyle("additional")}>
                      <div class="flex items-center gap-3 min-w-0">
                        <div class="kh-rv-charge-ico kh-rv-ico-add">${iconHtml("clock", "h-4 w-4")}</div>
                        <div class="min-w-0">
                          <div class="kh-rv-charge-title truncate">${esc(bill.customChargeName || "Additional Charge / Late Fee")}</div>
                          <div class="kh-rv-charge-sub">Monthly adjustment</div>
                        </div>
                      </div>
                      <div class="kh-rv-charge-amt" data-testid="receipt-additional-charge">${formatBillAmtCell(bill.netAdditional, true)}</div>
                    </div>

                    <div class="kh-rv-charge-row"${waHideStyle("carryForward")}>
                      <div class="flex items-center gap-3 min-w-0">
                        <div class="kh-rv-charge-ico ${bill.carryForwardType === "advance" ? "kh-rv-ico-cf-adv" : "kh-rv-ico-cf-due"}">${iconHtml("undo-2", "h-4 w-4")}</div>
                        <div class="min-w-0">
                          <div class="kh-rv-charge-title">${bill.carryForwardAmount ? `Carry-Forward Balance (${bill.carryForwardType === "advance" ? "Advance" : "Pending Due"})` : "Carry-Forward Balance"}</div>
                          <div class="kh-rv-charge-sub">Carried forward from prior month</div>
                        </div>
                      </div>
                      <div class="kh-rv-charge-amt ${bill.carryForwardAmount ? (bill.carryForwardType === "advance" ? "kh-rv-charge-amt-adv" : "kh-rv-charge-amt-due") : ""}" data-testid="receipt-carry-forward">${bill.carryForwardAmount ? `${bill.carryForwardType === "advance" ? "-" : "+"}₹${formatINR(bill.carryForwardAmount)}` : "₹0"}</div>
                    </div>

                    <div class="kh-rv-total-row" data-testid="receipt-total-amount-row"${waHideStyle("grandTotal")}>
                      <div class="kh-rv-total-lbl">${waHasExplicitDeselection ? "Grand Total" : "Total Amount"}</div>
                      <div class="kh-rv-total-val font-mono" data-testid="receipt-total-amount">${waHasExplicitDeselection ? `₹${formatINR(bill.grandTotalBilled)}` : `${itemizedTotal < 0 ? "-" : ""}₹${formatINR(Math.abs(itemizedTotal))}`}</div>
                    </div>
                  </div>
                  ${
                    roundMoney(Number(bill.totalAmountPaid) || 0) > 0 && waAllow("amountPaid")
                      ? `<div class="kh-rv-mini-summary">
                          <span${waHideStyle("grandTotal")}>Grand Total: ₹${formatINR(bill.grandTotalBilled)}</span>
                          <span style="color:#15803d !important;">Paid: ₹${formatINR(bill.totalAmountPaid)}</span>
                        </div>`
                      : ""
                  }
                </div>

                <div class="kh-receipt-right-col kh-rv-right-col"${showModalRightAny ? "" : ' style="display:none;"'}>
                  ${
                    isPaidInFull
                      ? `
                        <div class="space-y-1 pt-1"${waHideStyle("paidBadge")}>
                          <div class="text-xs font-extrabold uppercase tracking-wider" style="color:#15803d !important;">Payment Settled</div>
                          <div class="text-[11px]" style="color:#64748b !important;">No further payment required</div>
                        </div>
                        <div class="kh-receipt-paid-badge flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-emerald-600 bg-emerald-50 px-7 py-6 my-2" style="${waAllow("paidBadge") ? "background:#f0fdf4 !important;border-color:#16a34a !important;color:#15803d !important;" : "display:none !important;"}" data-testid="receipt-paid-badge">
                          <div class="inline-flex h-11 w-11 items-center justify-center rounded-full text-white" style="background:#16a34a !important;">
                            ${iconHtml("check", "h-6 w-6")}
                          </div>
                          <div class="text-3xl font-extrabold tracking-[0.18em] leading-none" style="color:#15803d !important;">PAID</div>
                          <div class="text-[11px] font-semibold" style="color:#166534 !important;">Paid in Full · ₹0 Due</div>
                        </div>
                      `
                      : hasUpi
                      ? `
                        <div class="space-y-1"${waHideStyle("upiQr")}>
                          <div class="text-xs font-black uppercase tracking-wide leading-snug" style="color:#0f172a !important;">Scan to Pay<br/>Instantly Via</div>
                          <div class="pt-0.5">${renderUpiWordmarkSvg("h-7")}</div>
                        </div>
                        <div class="kh-rv-qr-frame my-1"${waHideStyle("upiQr")}>
                          <span class="kh-rv-qr-corner kh-rv-qr-tl"></span>
                          <span class="kh-rv-qr-corner kh-rv-qr-tr"></span>
                          <span class="kh-rv-qr-corner kh-rv-qr-bl"></span>
                          <span class="kh-rv-qr-corner kh-rv-qr-br"></span>
                          <div id="kh-receipt-qr-box" style="background:#ffffff !important;">
                            ${
                              state.receiptQrUrl
                                ? `<img src="${state.receiptQrUrl}" alt="UPI QR Code" class="h-40 w-40 object-contain block" style="image-rendering:pixelated;" data-testid="receipt-qr-img" />`
                                : `<div class="h-40 w-40 flex items-center justify-center text-xs" style="color:#64748b !important;">Generating QR...</div>`
                            }
                          </div>
                        </div>
                      `
                      : `
                        <div class="space-y-1 pt-1"${waHideStyle("upiQr")}>
                          <div class="text-xs font-extrabold uppercase tracking-wide" style="color:#475569 !important;">UPI QR Unavailable</div>
                          <div class="text-[11px]" style="color:#64748b !important;">No UPI ID set for this property</div>
                        </div>
                        <div class="w-full rounded-xl border border-dashed px-4 py-5 text-center space-y-1.5 my-2" style="${waAllow("upiQr") ? "background:#f8fafc !important;border-color:#cbd5e1 !important;" : "display:none !important;"}" data-testid="receipt-upi-not-configured">
                          <div class="inline-flex h-9 w-9 items-center justify-center rounded-full mx-auto" style="background:#e2e8f0 !important;color:#475569 !important;">
                            ${iconHtml("qr-code", "h-4 w-4")}
                          </div>
                          <div class="text-xs font-bold" style="color:#334155 !important;">UPI ID Not Configured</div>
                          <div class="text-[11px] leading-relaxed" style="color:#64748b !important;">Add a UPI ID in Property Settings to show a scannable payment QR code.</div>
                        </div>
                      `
                  }

                  <div class="kh-rv-payee-meta">
                    <div class="kh-rv-payee-row"${waHideStyle("upiDetails")}>
                      ${iconHtml("user", "h-3.5 w-3.5 shrink-0")}
                      <span class="truncate">Payee: <strong style="color:#0f172a !important;">${esc(bill.upiDisplayName || bill.propertyName)}</strong></span>
                    </div>
                    <div class="kh-rv-payee-row"${waHideStyle("upiDetails")}>
                      ${iconHtml("send", "h-3.5 w-3.5 shrink-0")}
                      <span class="truncate">UPI ID: <strong class="font-mono" style="color:#0f172a !important;">${esc(hasUpi ? bill.upiId : "Not configured")}</strong></span>
                    </div>
                    <div class="kh-rv-payee-row"${waHideStyle("ownerPhone")}>
                      ${iconHtml("phone", "h-3.5 w-3.5 shrink-0")}
                      <span class="truncate">Contact: <strong class="font-mono" style="color:#0f172a !important;">${esc(bill.ownerPhone || "—")}</strong></span>
                    </div>
                  </div>

                  <div class="kh-rv-apps-strip"${waHideStyle("upiDetails")}>
                    <span class="kh-rv-app-chip" style="color:#1d4ed8 !important;">GPay</span>
                    <span class="kh-rv-app-chip" style="color:#6d28d9 !important;">PhonePe</span>
                    <span class="kh-rv-app-chip" style="color:#0284c7 !important;">Paytm</span>
                    <span class="kh-rv-app-chip" style="color:#15803d !important;">BHIM</span>
                  </div>

                  <div class="kh-rv-generated-by">
                    <span style="color:#f59e0b !important;">★</span>
                    <span>Receipt Generated by KirayaHub</span>
                  </div>
                </div>
              </div>
            </div>

            <div class="kh-rv-note-bar">
              <div>${bill.notes ? `Note: ${esc(bill.notes)}` : "Note: Payment is required on time to avoid any late fee."}</div>
              <div>Disclaimer: This receipt is for personal use only and is not valid for government or official purposes.</div>
              <div class="kh-rv-profile-qr-wrap" data-testid="receipt-profile-qr-box">
                <div id="kh-receipt-profile-qr-box" class="kh-rv-profile-qr-frame" title="Scan to open ${esc(typeof RENTER_PROFILE_PORTAL_URL !== "undefined" ? RENTER_PROFILE_PORTAL_URL : "https://voxiodev.github.io/KirayaHub-Renter/")}">
                  ${
                    state.receiptProfileQrUrl
                      ? `<img src="${state.receiptProfileQrUrl}" alt="See your profile QR code" class="h-12 w-12 object-contain block" style="image-rendering:pixelated;" data-testid="receipt-profile-qr-img" />`
                      : `<div class="h-12 w-12 flex items-center justify-center text-[9px] font-bold text-slate-400">QR</div>`
                  }
                </div>
                <span class="kh-rv-profile-qr-label">See your profile</span>
              </div>
            </div>
          </div>
        </div>

        <div class="kh-receipt-footer kh-receipt-no-print">
          <button type="button" data-action="receipt-whatsapp" data-testid="receipt-whatsapp-btn" class="kh-rv-act-btn kh-rv-act-wa">${iconHtml("message-circle", "h-4 w-4")}<span>WhatsApp</span></button>
          <button type="button" data-action="receipt-download" data-testid="receipt-download-btn" class="kh-rv-act-btn kh-rv-act-dl">${iconHtml("download", "h-4 w-4")}<span>Download</span></button>
          <button type="button" data-action="receipt-print" data-testid="receipt-print-btn" class="kh-rv-act-btn kh-rv-act-print">${iconHtml("printer", "h-4 w-4")}<span>Print</span></button>
        </div>
        ${
          state.receiptWhatsAppMenuOpen
            ? (() => {
                const waItems = buildReceiptWhatsAppItems(bill);
                const selectedCount = waItems.filter((it) => state.receiptWhatsAppSelected[it.key] !== false).length;
                const previewMsg = buildSelectedWhatsAppMessage(bill, state.receiptWhatsAppSelected);
                const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(previewMsg)}`;
                return `
                  <div class="kh-receipt-no-print fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-5" data-testid="whatsapp-share-menu">
                    <div class="w-full max-w-xl rounded-2xl bg-white border border-slate-300 text-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
                      <div class="flex items-center justify-between gap-3 px-5 py-4 bg-slate-900 text-white border-b border-slate-800">
                        <div>
                          <h3 class="text-sm font-bold flex items-center gap-2 text-white">${iconHtml("share-2", "h-4 w-4 text-emerald-400")}<span>Select Receipt Details for WhatsApp</span></h3>
                          <p class="text-[11px] mt-0.5 text-slate-300">Tick only the items you want included in text or image sharing (${selectedCount}/${waItems.length} selected).</p>
                        </div>
                        <button type="button" data-action="close-whatsapp-menu" aria-label="Close WhatsApp selector" class="h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer transition shrink-0 bg-white/10 hover:bg-white/20 text-white">${iconHtml("x", "h-4 w-4")}</button>
                      </div>
                      <div class="px-5 py-3 flex items-center justify-between gap-2 bg-slate-50 border-b border-slate-200">
                        <span class="text-xs font-semibold text-slate-700">Receipt Items &amp; Details</span>
                        <div class="flex items-center gap-2">
                          <button type="button" data-action="wa-select-all" data-testid="wa-select-all-btn" class="rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer transition bg-sky-100 text-sky-800 border border-sky-200">Select All</button>
                          <button type="button" data-action="wa-clear-all" data-testid="wa-clear-all-btn" class="rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer transition bg-slate-100 text-slate-700 border border-slate-300">Clear All</button>
                        </div>
                      </div>
                      <div class="p-4 sm:p-5 overflow-y-auto space-y-4">
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          ${waItems
                            .map((item) => {
                              const checked = state.receiptWhatsAppSelected[item.key] !== false;
                              return `
                              <label class="flex items-start gap-2.5 rounded-xl p-2.5 cursor-pointer transition select-none border ${checked ? "border-emerald-500 bg-emerald-50" : "border-slate-200 bg-white"}">
                                <input type="checkbox" data-wa-field="${esc(item.key)}" data-testid="wa-check-${esc(item.key)}" ${checked ? "checked" : ""} class="mt-0.5 h-4 w-4 rounded accent-emerald-600 cursor-pointer shrink-0" />
                                <span class="min-w-0 flex-1">
                                  <span class="block text-xs font-bold leading-tight text-slate-900">${esc(item.label)}</span>
                                  <span class="block text-[11px] font-mono truncate mt-0.5 text-slate-700">${esc(item.preview)}</span>
                                </span>
                              </label>`;
                            })
                            .join("")}
                        </div>
                        <div class="rounded-xl p-3 space-y-1.5 bg-slate-50 border border-slate-200">
                          <div class="text-[11px] font-bold uppercase tracking-wider text-slate-700">Selected Text Preview (Highlight any portion to send only that part)</div>
                          <pre data-testid="whatsapp-message-preview" class="whitespace-pre-wrap font-mono text-[11px] leading-relaxed m-0 max-h-36 overflow-y-auto select-text text-slate-900">${esc(previewMsg || "No items selected. Tick at least one detail above.")}</pre>
                        </div>
                      </div>
                      <div class="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-slate-50 border-t border-slate-200">
                        <button type="button" data-action="close-whatsapp-menu" class="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-800 cursor-pointer transition">Cancel</button>
                        <div class="flex flex-wrap items-center gap-2">
                          <button type="button" data-action="wa-send-text" data-testid="wa-send-text-btn" data-wa-url="${esc(waUrl)}" onmousedown="event.preventDefault()" ${selectedCount === 0 ? "disabled" : ""} class="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed px-4 py-2 text-xs font-bold text-white cursor-pointer transition whitespace-nowrap">${iconHtml("send", "h-3.5 w-3.5")}<span>Send Text</span></button>
                          <button type="button" data-action="wa-send-image" data-testid="wa-send-image-btn" ${selectedCount === 0 ? "disabled" : ""} class="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-45 disabled:cursor-not-allowed px-4 py-2 text-xs font-bold text-white cursor-pointer transition whitespace-nowrap">${iconHtml("image", "h-3.5 w-3.5")}<span>Send Image</span></button>
                        </div>
                      </div>
                    </div>
                  </div>`;
              })()
            : ""
        }
      </div>
    </div>`;
}

async function openReceiptModal(rawBill) {
  const prop = (state.workspace.properties || []).find(
    (p) => p.id === rawBill?.propertyId || String(p.name || "").trim() === String(rawBill?.propertyName || "").trim()
  );
  const flat = (state.workspace.flats || []).find((f) => f.id === rawBill?.flatId);
  const rawUid = typeof resolveReceiptUniqueId === "function" ? resolveReceiptUniqueId(rawBill) : String(rawBill?.uniqueId || rawBill?.renterId || "").trim();
  const billRenterLower = String(rawBill?.renterName || "").trim().toLowerCase();
  const flatMatchesTenant =
    !rawUid &&
    flat &&
    (!billRenterLower || String(flat.renterName || "").trim().toLowerCase() === billRenterLower);
  const histMatch =
    !rawUid && !flatMatchesTenant
      ? (state.workspace.renterHistory || []).find(
          (h) =>
            h &&
            h.flatId === rawBill?.flatId &&
            String(h.renterName || "").trim().toLowerCase() === billRenterLower &&
            (typeof resolveReceiptUniqueId === "function" ? resolveReceiptUniqueId(h) : String(h.uniqueId || h.renterId || "").trim())
        )
      : null;
  const resolvedUid =
    rawUid ||
    (flatMatchesTenant && typeof resolveReceiptUniqueId === "function" ? resolveReceiptUniqueId(flat) : "") ||
    (histMatch && typeof resolveReceiptUniqueId === "function" ? resolveReceiptUniqueId(histMatch) : "");
  const enrichedRaw = {
    ...rawBill,
    propertyName: rawBill?.propertyName || prop?.name || "",
    flatName: rawBill?.flatName || flat?.flatName || "",
    uniqueId: resolvedUid,
    renterId: rawUid || resolvedUid || rawBill?.renterId || "",
    upiId: prop?.upiId || rawBill?.upiId || "",
    upiDisplayName: prop?.upiDisplayName || rawBill?.upiDisplayName || prop?.name || "",
    ownerPhone: prop?.ownerPhone || rawBill?.ownerPhone || "",
  };
  const bill = getImmutableReceiptData(enrichedRaw);
  state.receiptBill = bill;
  state.receiptQrUrl = "";
  state.receiptQrUri = "";
  state.receiptWhatsAppMenuOpen = false;
  state.receiptWhatsAppSelected = {};
  renderApp();
  const [url, profileUrl] = await Promise.all([
    ensureReceiptQrDataUrl(bill),
    ensureProfilePortalQrDataUrl(),
  ]);
  if (url && state.receiptBill && state.receiptBill.id === bill.id) {
    state.receiptQrUrl = url;
    const box = document.getElementById("kh-receipt-qr-box");
    if (box) {
      box.innerHTML = `<img src="${url}" alt="UPI QR Code" class="h-40 w-40 object-contain block" style="image-rendering:pixelated;" data-testid="receipt-qr-img" />`;
    }
  }
  if (profileUrl && state.receiptBill && state.receiptBill.id === bill.id) {
    state.receiptProfileQrUrl = profileUrl;
    const pBox = document.getElementById("kh-receipt-profile-qr-box");
    if (pBox) {
      pBox.innerHTML = `<img src="${profileUrl}" alt="See your profile QR code" class="h-12 w-12 object-contain block" style="image-rendering:pixelated;" data-testid="receipt-profile-qr-img" />`;
    }
  }
}

async function ensureProfilePortalQrDataUrl() {
  if (state.receiptProfileQrUrl) return state.receiptProfileQrUrl;
  const targetUrl =
    typeof RENTER_PROFILE_PORTAL_URL !== "undefined" && RENTER_PROFILE_PORTAL_URL
      ? RENTER_PROFILE_PORTAL_URL
      : "https://voxiodev.github.io/KirayaHub-Renter/";
  const qrLib = typeof QRCode !== "undefined" && QRCode && typeof QRCode.toDataURL === "function"
    ? QRCode
    : typeof window !== "undefined"
    ? window.QRCode
    : null;
  if (!qrLib || typeof qrLib.toDataURL !== "function") return "";
  try {
    const url = await qrLib.toDataURL(targetUrl, {
      width: 160,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#0f172a", light: "#ffffff" },
    });
    if (url) state.receiptProfileQrUrl = url;
    return url || "";
  } catch {
    return "";
  }
}

async function ensureReceiptQrDataUrl(rawBill) {
  const bill = getImmutableReceiptData(rawBill);
  if (!hasConfiguredUpiId(bill) || roundMoney(Number(bill.closingBalance) || 0) === 0) {
    return "";
  }
  const payable = bill.closingBalance > 0 ? bill.closingBalance : bill.grandTotalBilled;
  const uri = buildUpiPaymentUri({
    upiId: bill.upiId || "",
    upiName: bill.upiDisplayName || bill.propertyName,
    amount: payable,
  });
  if (!uri) return "";
  if (
    state.receiptBill &&
    state.receiptBill.id === bill.id &&
    state.receiptQrUrl &&
    state.receiptQrUri === uri
  ) {
    return state.receiptQrUrl;
  }
  const qrLib = typeof QRCode !== "undefined" && QRCode && typeof QRCode.toDataURL === "function"
    ? QRCode
    : window.QRCode;
  if (!qrLib || typeof qrLib.toDataURL !== "function") return "";
  try {
    const url = await qrLib.toDataURL(uri, {
      width: 360,
      margin: 4,
      errorCorrectionLevel: "Q",
      color: { dark: "#000000", light: "#ffffff" },
    });
    if (url && state.receiptBill && state.receiptBill.id === bill.id) {
      state.receiptQrUrl = url;
      state.receiptQrUri = uri;
    }
    return url || "";
  } catch {
    return "";
  }
}

function downloadReceiptHtmlFile(rawBill, qrUrl = "") {
  const b = getImmutableReceiptData(rawBill);
  const html = buildStandaloneReceiptHtml(b, qrUrl || state.receiptQrUrl || "");
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const safeFlat = String(b.flatName || "Flat").replace(/[^a-zA-Z0-9_-]+/g, "_");
  const safeMonth = String(b.billingMonthKey || b.billingMonth || "Receipt").replace(/[^a-zA-Z0-9_-]+/g, "_");
  const a = document.createElement("a");
  a.href = url;
  a.download = `Rent_Receipt_${safeFlat}_${safeMonth}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function renderReceiptPdfCanvas(rawBill, qrUrl = "", opts = {}) {
  return await renderVisualReceiptCanvas(rawBill, qrUrl, opts);
}

async function downloadReceiptPdfFile(rawBill, qrUrl = "") {
  if (!rawBill) {
    if (typeof showToast === "function") showToast("No receipt is open to download.");
    return { ok: false };
  }
  const b = getImmutableReceiptData(rawBill);
  const [resolvedQr, profileQrUrl] = await Promise.all([
    ensureReceiptQrDataUrl(b),
    ensureProfilePortalQrDataUrl(),
  ]);
  const canvas = await renderReceiptPdfCanvas(b, resolvedQr || qrUrl || "", { profileQrUrl });
  const jpegDataUrl = canvas.toDataURL("image/jpeg", 0.96);
  const jpegBytes = decodeBase64ToUint8Array(jpegDataUrl);
  const pdfBytes = buildSinglePagePdfFromJpeg(jpegBytes, canvas.width, canvas.height);
  const fileName = buildReceiptPdfFileName(b);

  const blob = new Blob([pdfBytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
  if (typeof showToast === "function") {
    showToast(`Downloaded ${fileName}`);
  }
  return { ok: true, fileName, byteLength: pdfBytes.length };
}

async function printReceiptDocument(rawBill) {
  if (!rawBill) {
    if (typeof showToast === "function") showToast("No receipt is open to print.");
    return { ok: false, mode: "none" };
  }
  const bill = getImmutableReceiptData(rawBill);
  const qrUrl = await ensureReceiptQrDataUrl(bill);
  const html = buildStandaloneReceiptHtml(bill, qrUrl);

  const prevFrame = document.getElementById("kh-receipt-print-frame");
  if (prevFrame) prevFrame.remove();

  const iframe = document.createElement("iframe");
  iframe.id = "kh-receipt-print-frame";
  iframe.setAttribute("aria-hidden", "true");
  iframe.setAttribute("tabindex", "-1");
  iframe.style.position = "fixed";
  iframe.style.left = "-9999px";
  iframe.style.top = "0";
  iframe.style.width = "820px";
  iframe.style.height = "1120px";
  iframe.style.border = "0";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";
  document.body.appendChild(iframe);

  let cleanedUp = false;
  let fallbackTimer = null;
  const cleanupFrame = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    if (fallbackTimer) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    try {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    } catch {}
  };

  try {
    await new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const loadTimeout = setTimeout(done, 1500);
      iframe.onload = () => {
        clearTimeout(loadTimeout);
        done();
      };
      if ("srcdoc" in iframe) {
        iframe.srcdoc = html;
      } else if (iframe.contentDocument) {
        iframe.contentDocument.open();
        iframe.contentDocument.write(html);
        iframe.contentDocument.close();
        clearTimeout(loadTimeout);
        done();
      } else {
        clearTimeout(loadTimeout);
        done();
      }
    });

    const frameWin = iframe.contentWindow;
    const frameDoc = iframe.contentDocument;
    if (!frameWin || !frameDoc) {
      throw new Error("Print frame unavailable");
    }

    const imgs = Array.from(frameDoc.querySelectorAll("img"));
    if (imgs.length > 0) {
      await Promise.race([
        Promise.all(
          imgs.map((img) =>
            img.complete
              ? Promise.resolve()
              : new Promise((res) => {
                  img.addEventListener("load", res, { once: true });
                  img.addEventListener("error", res, { once: true });
                })
          )
        ),
        new Promise((res) => setTimeout(res, 1200)),
      ]);
    }

    let beforePrintFired = false;
    frameWin.addEventListener("beforeprint", () => {
      beforePrintFired = true;
    }, { once: true });
    frameWin.addEventListener("afterprint", () => {
      setTimeout(cleanupFrame, 300);
    }, { once: true });
    fallbackTimer = setTimeout(cleanupFrame, 300000);

    const startMs = Date.now();
    frameWin.focus();
    frameWin.print();
    const elapsedMs = Date.now() - startMs;

    let inEmbeddedFrame = false;
    try {
      inEmbeddedFrame = window.self !== window.top;
    } catch {
      inEmbeddedFrame = true;
    }
    if (!beforePrintFired && elapsedMs < 25 && inEmbeddedFrame) {
      cleanupFrame();
      downloadReceiptHtmlFile(bill, qrUrl);
      if (typeof showToast === "function") {
        showToast("Print popup is blocked in preview mode — downloaded printable receipt file instead.");
      }
      return { ok: true, mode: "download-fallback" };
    }
    return { ok: true, mode: "iframe-print" };
  } catch {
    cleanupFrame();
    try {
      window.print();
      return { ok: true, mode: "window-print" };
    } catch {
      downloadReceiptHtmlFile(bill, qrUrl);
      if (typeof showToast === "function") {
        showToast("Direct printing unavailable — downloaded printable receipt file instead.");
      }
      return { ok: true, mode: "download-fallback" };
    }
  }
}

function renderSessionConflictModal() {
  if (!state.sessionConflict) return "";
  return `
    <div role="alertdialog" aria-modal="true" aria-labelledby="session-conflict-title" aria-describedby="session-conflict-desc" data-testid="session-conflict-modal" class="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/90 backdrop-blur-lg p-4 select-none">
      <div class="w-full max-w-md rounded-3xl border border-amber-400/40 bg-slate-900/98 text-white shadow-[0_28px_80px_rgba(0,0,0,0.85)] overflow-hidden">
        <div class="flex items-center gap-3 border-b border-white/15 bg-amber-500/15 px-6 py-4">
          <div class="h-10 w-10 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">${iconHtml("alert-triangle", "h-5 w-5 text-amber-300")}</div>
          <div>
            <h2 id="session-conflict-title" class="text-base font-extrabold text-white">Logged In Elsewhere</h2>
            <p class="text-[11px] font-mono text-amber-200">Single-Device Security Alert · ${esc(state.sessionConflict.email || state.sessionConflict.userId || "")}</p>
          </div>
        </div>
        <div class="px-6 py-5 space-y-5">
          <p id="session-conflict-desc" class="text-sm leading-relaxed text-slate-200">You have been logged out because your account was logged into from another device.</p>
          <button type="button" data-action="conflict-ok" data-testid="session-conflict-ok-btn" class="w-full h-11 rounded-xl bg-[#007BFF] hover:bg-blue-500 text-sm font-bold text-white shadow-lg shadow-blue-600/30 cursor-pointer transition">OK</button>
        </div>
      </div>
    </div>`;
}

function renderAccountBlockedModal() {
  if (!state.accountBlockedModal) return "";
  return `
    <div role="alertdialog" aria-modal="true" aria-labelledby="account-blocked-title" aria-describedby="account-blocked-desc" data-testid="account-blocked-modal" class="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/90 backdrop-blur-lg p-4 select-none">
      <div class="w-full max-w-md rounded-3xl border border-rose-500/50 bg-slate-900 text-white shadow-[0_28px_90px_rgba(0,0,0,0.9)] overflow-hidden">
        <div class="flex items-center gap-3 border-b border-white/15 bg-rose-500/20 px-6 py-4">
          <div class="h-11 w-11 rounded-2xl bg-rose-500/25 border border-rose-400/40 flex items-center justify-center shrink-0">${iconHtml("ban", "h-5 w-5 text-rose-300")}</div>
          <div>
            <h2 id="account-blocked-title" class="text-lg font-extrabold text-white">Account Blocked</h2>
            <p class="text-[11px] font-mono text-rose-200">Security Enforcement · ${esc(state.accountBlockedModal.email || state.accountBlockedModal.userId || "")}</p>
          </div>
        </div>
        <div class="px-6 py-5 space-y-5">
          <p id="account-blocked-desc" class="text-sm leading-relaxed text-slate-200">Your account has been blocked by an administrator. Click OK to sign out.</p>
          <button type="button" data-action="account-blocked-ok" data-testid="account-blocked-ok-btn" class="w-full h-11 rounded-xl bg-rose-600 hover:bg-rose-500 text-sm font-bold text-white shadow-lg shadow-rose-600/30 cursor-pointer transition">OK</button>
        </div>
      </div>
    </div>`;
}

function renderPhotoZoomModal() {
  if (!state.profileZoomPhoto) return "";
  const z = state.profileZoomPhoto;
  const isDark = getResolvedTheme() === "dark";
  const zoomScale = Math.max(0.5, Math.min(4, Number(z.scale) || 1));
  const panX = Number(z.panX || 0);
  const panY = Number(z.panY || 0);
  const zoomPct = Math.round(zoomScale * 100);
  const hasUtrDeleteOnly = Boolean(z.utrPaymentId);
  const hasTicketDeleteOnly = Boolean(z.ticketPhotoId);
  const hasAnyDelete = hasUtrDeleteOnly || hasTicketDeleteOnly;
  const zoomCandidates = buildDriveImageCandidateUrls(z.fileId, z.url);
  const primaryZoomUrl = zoomCandidates[0] || z.url || "";
  const zoomFallbacksJson = esc(JSON.stringify(zoomCandidates.slice(1)));
  return `
    <div data-action="close-zoom" data-zoom-backdrop="true" data-testid="photo-zoom-modal" role="dialog" aria-modal="true" class="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-3 sm:p-6">
      <div data-zoom-card="true" class="relative max-w-4xl w-full rounded-2xl border p-4 shadow-2xl space-y-3 ${isDark ? "border-slate-700 bg-slate-900 text-slate-100" : "border-slate-200 bg-white text-slate-900"}">
        <div class="flex flex-wrap items-center justify-between gap-2.5 border-b pb-3 ${isDark ? "border-slate-800" : "border-slate-100"}">
          <div class="min-w-0">
            <span class="block text-sm font-extrabold truncate max-w-[420px] ${isDark ? "text-white" : "text-slate-900"}" data-testid="photo-zoom-title">${esc(z.title || "Photo Preview")}</span>
            ${z.subtitle ? `<span class="block text-[11px] font-medium truncate max-w-[420px] ${isDark ? "text-slate-400" : "text-slate-500"}">${esc(z.subtitle)}</span>` : ""}
          </div>
          <div class="flex flex-wrap items-center gap-1.5 shrink-0">
            <button type="button" data-action="zoom-out" data-testid="photo-zoom-out-btn" aria-label="Zoom out" title="Zoom Out" class="h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer transition ${isDark ? "bg-slate-800 hover:bg-slate-700 text-slate-100" : "bg-slate-100 hover:bg-slate-200 text-slate-800"}">${iconHtml("zoom-out", "h-4 w-4")}</button>
            <button type="button" data-action="zoom-reset" data-testid="photo-zoom-level" title="Reset zoom & pan" class="h-8 px-2.5 rounded-lg text-xs font-mono font-bold cursor-pointer transition ${isDark ? "bg-slate-800 hover:bg-slate-700 text-slate-100" : "bg-slate-100 hover:bg-slate-200 text-slate-800"}">${zoomPct}%</button>
            <button type="button" data-action="zoom-in" data-testid="photo-zoom-in-btn" aria-label="Zoom in" title="Zoom In" class="h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer transition ${isDark ? "bg-slate-800 hover:bg-slate-700 text-slate-100" : "bg-slate-100 hover:bg-slate-200 text-slate-800"}">${iconHtml("zoom-in", "h-4 w-4")}</button>
            <button type="button" data-action="zoom-download" data-testid="photo-zoom-download-btn" aria-label="Download photo" title="Download Photo" class="h-8 px-3 rounded-lg bg-[#007BFF] hover:bg-blue-600 kh-ap-solid-text text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition">${iconHtml("download", "h-3.5 w-3.5")}<span>Download</span></button>
            ${
              hasAnyDelete
                ? `<button type="button" ${z.deletingPhotoOnly ? "disabled" : ""} data-action="zoom-delete-utr-photo-prompt" data-testid="utr-proof-delete-photo-only-btn" class="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 kh-ap-solid-text text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition">${iconHtml("trash-2", "h-3.5 w-3.5")}<span>Delete Photo Only</span></button>`
                : ""
            }
            <button type="button" data-action="close-zoom" data-testid="photo-zoom-close-btn" aria-label="Close Zoom Preview" class="h-8 w-8 rounded-full flex items-center justify-center cursor-pointer transition ${isDark ? "bg-slate-800 hover:bg-slate-700 text-slate-200" : "bg-slate-100 hover:bg-slate-200 text-slate-700"}">${iconHtml("x", "h-4 w-4")}</button>
          </div>
        </div>
        ${
          hasAnyDelete && z.confirmDeletePhotoOnly
            ? `<div data-testid="utr-proof-delete-confirm-bar" class="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${isDark ? "border-rose-500/40 bg-rose-950/60" : "border-rose-200 bg-rose-50"}">
                <span class="text-xs font-semibold ${isDark ? "text-rose-200" : "text-rose-900"}">Permanently delete this image &amp; clear its link without deleting the record?</span>
                <div class="flex items-center gap-2 shrink-0">
                  <button type="button" ${z.deletingPhotoOnly ? "disabled" : ""} data-action="zoom-delete-utr-photo-cancel" data-testid="utr-proof-delete-cancel-btn" class="h-8 px-3 rounded-lg border text-xs font-bold cursor-pointer ${isDark ? "bg-slate-800 border-slate-700 text-slate-200" : "bg-white border-slate-300 text-slate-700"}">Cancel</button>
                  <button type="button" ${z.deletingPhotoOnly ? "disabled" : ""} data-action="${hasTicketDeleteOnly ? "zoom-delete-ticket-photo-confirm" : "zoom-delete-utr-photo-confirm"}" data-testid="utr-proof-delete-confirm-btn" class="h-8 px-3.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 kh-ap-solid-text text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer">${iconHtml(z.deletingPhotoOnly ? "loader-2" : "trash-2", `h-3.5 w-3.5 ${z.deletingPhotoOnly ? "animate-spin" : ""}`)}<span>${z.deletingPhotoOnly ? "Deleting..." : "Confirm Delete Photo"}</span></button>
                </div>
              </div>`
            : ""
        }
        <div id="kh-zoom-viewport" data-testid="photo-zoom-viewport" class="relative rounded-xl bg-slate-950 overflow-hidden h-[66vh] min-h-[300px] flex items-center justify-center select-none touch-none cursor-grab active:cursor-grabbing">
          <img id="kh-zoom-img" src="${esc(primaryZoomUrl)}" referrerpolicy="no-referrer" data-fallbacks="${zoomFallbacksJson}" data-fb-idx="0" onerror="window.__khHandleChatImgError && window.__khHandleChatImgError(this)" draggable="false" alt="${esc(z.title || "Photo Preview")}" data-testid="photo-zoom-img" data-zoom-scale="${zoomScale}" style="transform: translate(${panX}px, ${panY}px) scale(${zoomScale}); transform-origin: center center;" class="max-h-[62vh] max-w-full object-contain rounded-lg pointer-events-none" />
          <div data-zoom-img-fallback class="hidden flex flex-col items-center justify-center text-center px-6 py-8 text-slate-300 space-y-2">
            <div class="h-12 w-12 rounded-2xl bg-slate-800 flex items-center justify-center text-teal-400">${iconHtml("image", "h-6 w-6")}</div>
            <p class="text-sm font-bold text-white">Preview Unavailable</p>
            <p class="text-xs text-slate-400 max-w-xs">This image could not be previewed directly. Click Download above to save or open it.</p>
          </div>
          ${z.watermark ? `<div data-testid="photo-zoom-watermark" class="pointer-events-none absolute bottom-3 left-3 right-3 text-center"><span class="inline-block rounded-lg bg-slate-950/80 border border-white/15 px-3 py-1 text-[11px] font-mono font-bold text-white shadow">${esc(z.watermark)}</span></div>` : ""}
          <span class="pointer-events-none absolute top-2.5 right-3 rounded-md bg-slate-900/75 px-2 py-0.5 text-[10px] font-semibold text-slate-300">Drag to pan • +/- to zoom</span>
        </div>
      </div>
    </div>`;
}

function renderHistoryImagePreviewModal() {
  const p = state.historyImagePreview;
  if (!p) return "";
  const subLine = [p.flatName, p.renterName].filter(Boolean).join(" · ");
  const titleText = p.billingMonth ? `${p.slotLabel} — ${p.billingMonth}` : p.slotLabel;
  return `
    <div data-action="close-history-image-preview" data-history-img-backdrop="true" data-testid="history-image-preview-modal" role="dialog" aria-modal="true" aria-labelledby="kh-history-img-modal-title" class="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4 sm:p-6">
      <div data-history-img-card="true" class="relative max-w-3xl w-full rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl overflow-hidden">
        <div class="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="h-9 w-9 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">${iconHtml("image", "h-4.5 w-4.5")}</div>
            <div class="min-w-0">
              <h3 id="kh-history-img-modal-title" class="text-sm sm:text-base font-extrabold text-slate-900 truncate" data-testid="history-image-preview-title">${esc(titleText)}</h3>
              ${subLine ? `<p class="text-xs font-medium text-slate-500 truncate">${esc(subLine)}</p>` : ""}
            </div>
          </div>
          <button type="button" data-action="close-history-image-preview" data-testid="history-image-preview-close-btn" aria-label="Close Image Preview" class="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer transition shrink-0">${iconHtml("x", "h-4 w-4")}</button>
        </div>
        <div class="p-4 sm:p-5 bg-slate-50">
          <div class="rounded-xl border border-slate-200 bg-white overflow-hidden flex items-center justify-center min-h-[220px]">
            <img src="${esc(p.displayUrl)}" alt="${esc(titleText)}" data-testid="history-image-preview-img" class="max-h-[66vh] w-full object-contain" />
          </div>
        </div>
        <div class="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 bg-white px-5 py-3.5">
          <button type="button" data-action="history-img-download" data-testid="history-img-download-btn" ${p.downloading || p.deleting ? "disabled" : ""} class="kh-gs-solid-btn inline-flex items-center gap-2 h-10 rounded-xl bg-[#007BFF] hover:bg-blue-600 px-4 text-xs sm:text-sm font-bold text-white shadow-sm shadow-blue-600/25 cursor-pointer transition disabled:opacity-60">
            ${iconHtml(p.downloading ? "loader-2" : "download", `h-4 w-4 ${p.downloading ? "animate-spin" : ""}`)}
            <span>${p.downloading ? "Downloading..." : "Download"}</span>
          </button>
          <button type="button" data-action="history-img-delete" data-testid="history-img-delete-btn" ${p.deleting || p.downloading ? "disabled" : ""} class="kh-gs-solid-btn inline-flex items-center gap-2 h-10 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 text-xs sm:text-sm font-bold text-white shadow-sm shadow-rose-600/25 cursor-pointer transition disabled:opacity-60">
            ${iconHtml(p.deleting ? "loader-2" : "trash-2", `h-4 w-4 ${p.deleting ? "animate-spin" : ""}`)}
            <span>${p.deleting ? "Deleting..." : "Delete"}</span>
          </button>
        </div>
      </div>
    </div>`;
}

function openDeleteConfirmModal(config) {
  state.confirmDeleteAction = config;
  state.confirmDeleteBill = config && config.kind === "bill" ? config.bill : null;
  renderApp();
}

function renderDeleteBillConfirmModal() {
  const activeReq =
    state.confirmDeleteAction ||
    (state.confirmDeleteBill
      ? {
          kind: "bill",
          title: "Delete This Bill?",
          bill: state.confirmDeleteBill,
        }
      : null);
  if (!activeReq) return "";
  const bill = activeReq.bill || null;
  const flat = bill && bill.flatId ? state.workspace.flats.find((f) => f.id === bill.flatId) : null;
  const flatLabel = bill ? bill.flatName || flat?.flatName || "" : "";
  const monthLabel = bill ? bill.billingMonth || bill.billingMonthKey || "" : "";
  const renterLabel = bill ? bill.renterName || flat?.renterName || "" : "";
  const amountLabel =
    bill && Number.isFinite(Number(bill.grandTotalBilled))
      ? `₹${formatINR(bill.grandTotalBilled)}`
      : "";
  const modalTitle = activeReq.title || "Confirm Deletion";
  const summaryRows = Array.isArray(activeReq.summaryRows)
    ? activeReq.summaryRows.filter((r) => r && r.value)
    : [
        monthLabel ? { label: "Billing Month", value: monthLabel } : null,
        flatLabel || renterLabel
          ? { label: "Flat / Renter", value: [flatLabel, renterLabel].filter(Boolean).join(" — ") }
          : null,
        amountLabel ? { label: "Grand Total", value: amountLabel, highlight: true } : null,
      ].filter(Boolean);
  return `
    <div data-action="cancel-delete-bill" data-delete-bill-backdrop="true" data-testid="delete-bill-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="kh-del-bill-title" aria-describedby="kh-del-bill-desc" class="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
      <div data-delete-bill-card="true" class="w-full max-w-md rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl overflow-hidden">
        <div class="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div class="flex items-center gap-3">
            <div class="h-10 w-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">${iconHtml("alert-triangle", "h-5 w-5")}</div>
            <div>
              <h3 id="kh-del-bill-title" class="text-base font-extrabold text-slate-900">${esc(modalTitle)}</h3>
              <p class="text-xs font-medium text-slate-500">Confirmation required before deleting</p>
            </div>
          </div>
          <button type="button" data-action="cancel-delete-bill" data-testid="delete-bill-close-btn" aria-label="Close confirmation dialog" class="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer transition">${iconHtml("x", "h-4 w-4")}</button>
        </div>
        <div class="px-5 py-4 space-y-3">
          <p id="kh-del-bill-desc" class="text-sm font-semibold text-slate-800 leading-relaxed">Are you sure you want to delete this?</p>
          ${activeReq.detail ? `<p class="text-xs text-slate-600 leading-relaxed">${esc(activeReq.detail)}</p>` : ""}
          ${summaryRows.length > 0 ? `
            <div class="rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5 text-xs space-y-1">
              ${summaryRows.map((row) => `<div class="flex items-center justify-between gap-2"><span class="text-slate-600 font-medium">${esc(row.label)}</span><span class="${row.highlight ? "font-extrabold text-rose-700" : "font-bold text-slate-900"} truncate">${esc(row.value)}</span></div>`).join("")}
            </div>` : ""}
        </div>
        <div class="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50 px-5 py-3.5">
          <button type="button" data-action="cancel-delete-bill" data-testid="cancel-delete-bill-btn" class="h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-4 text-xs sm:text-sm font-bold text-slate-700 cursor-pointer transition">${esc(activeReq.cancelLabel || "Cancel")}</button>
          <button type="button" data-action="confirm-delete-bill" data-testid="confirm-delete-bill-btn" class="inline-flex items-center gap-1.5 h-10 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 text-xs sm:text-sm font-bold text-white shadow-sm shadow-rose-600/25 cursor-pointer transition">${iconHtml("trash-2", "h-4 w-4")}<span>${esc(activeReq.confirmLabel || "Yes, Delete")}</span></button>
        </div>
      </div>
    </div>`;
}

function renderUtrRejectModal() {
  const rm = state.adminPanel?.utrRejectModal;
  if (!rm) return "";
  const presets = ["Invalid UTR", "Amount mismatch", "Blurry / unclear proof", "Duplicate submission"];
  return `
    <div data-action="close-utr-reject-modal" data-utr-reject-backdrop="true" data-testid="utr-reject-modal" role="dialog" aria-modal="true" aria-labelledby="kh-utr-reject-title" class="fixed inset-0 z-[92] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
      <div data-utr-reject-card="true" class="w-full max-w-md rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl overflow-hidden">
        <div class="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div class="flex items-center gap-3">
            <div class="h-10 w-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">${iconHtml("x-circle", "h-5 w-5")}</div>
            <div>
              <h3 id="kh-utr-reject-title" class="text-base font-extrabold text-slate-900">Reject UTR Payment</h3>
              <p class="text-xs font-medium text-slate-500">${esc(rm.renterName || "Tenant")} · UTR ${esc(rm.utrNumber || "—")} · ₹${formatINR(rm.amount || 0)}</p>
            </div>
          </div>
          <button type="button" data-action="close-utr-reject-modal" data-testid="utr-reject-close-btn" aria-label="Close reject modal" class="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer transition">${iconHtml("x", "h-4 w-4")}</button>
        </div>
        <form id="kh-ap-utr-reject-form" novalidate class="px-5 py-4 space-y-3.5">
          <div class="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
            Rejecting this UTR saves the rejection reason in Google Sheets for both Site 2 &amp; Site 3 and will NOT modify any receipt or due balance.
          </div>
          <div>
            <label for="kh-ap-utr-reject-reason" class="block text-xs font-bold text-slate-700 mb-1.5">Rejection Reason *</label>
            <div class="flex flex-wrap gap-1.5 mb-2">
              ${presets.map((p) => `<button type="button" data-utr-reject-preset="${esc(p)}" class="rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 cursor-pointer transition">${esc(p)}</button>`).join("")}
            </div>
            <textarea id="kh-ap-utr-reject-reason" rows="3" required placeholder="e.g. Invalid UTR or Amount mismatch..." data-testid="utr-reject-reason-input" class="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-rose-500/35 resize-none">${esc(rm.reason || "")}</textarea>
            ${rm.error ? `<p data-testid="utr-reject-error" class="mt-1.5 text-xs font-bold text-rose-600">${esc(rm.error)}</p>` : ""}
          </div>
          <div class="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button type="button" ${rm.submitting ? "disabled" : ""} data-action="close-utr-reject-modal" data-testid="utr-reject-cancel-btn" class="h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-4 text-xs font-bold text-slate-700 cursor-pointer transition">Cancel</button>
            <button type="submit" ${rm.submitting ? "disabled" : ""} data-testid="utr-reject-submit-btn" class="inline-flex items-center gap-1.5 h-10 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 px-4 text-xs font-extrabold text-white shadow-sm cursor-pointer transition">${iconHtml(rm.submitting ? "loader-2" : "x-circle", `h-4 w-4 ${rm.submitting ? "animate-spin" : ""}`)}<span>${rm.submitting ? "Saving..." : "Confirm Reject"}</span></button>
          </div>
        </form>
      </div>
    </div>`;
}

function renderMediaRejectModal() {
  const rm = state.adminPanel?.mediaRejectModal;
  if (!rm) return "";
  const isDark = getResolvedTheme() === "dark";
  const presets = ["Blur photo, retake", "Meter digits not readable", "Wrong meter photo", "Dark / glare on meter"];
  return `
    <div data-action="close-mv-reject-modal" data-mv-reject-backdrop="true" data-testid="mv-reject-modal" role="dialog" aria-modal="true" class="fixed inset-0 z-[92] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
      <div data-mv-reject-card="true" class="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${isDark ? "border-slate-700 bg-slate-900 text-slate-100" : "border-slate-200 bg-white text-slate-900"}">
        <div class="flex items-start justify-between gap-3 border-b px-5 py-4 ${isDark ? "border-slate-800" : "border-slate-100"}">
          <div>
            <h3 class="text-base font-extrabold">Reject &amp; Request Retake</h3>
            <p class="text-xs ${isDark ? "text-slate-400" : "text-slate-500"}">${esc(rm.renterName)} (${esc(rm.uniqueId)}) · ${esc(rm.slotTitle)}</p>
          </div>
          <button type="button" data-action="close-mv-reject-modal" class="p-1.5 rounded-full cursor-pointer ${isDark ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-600"}">${iconHtml("x", "h-4 w-4")}</button>
        </div>
        <form id="kh-mv-reject-form" novalidate class="px-5 py-4 space-y-3.5">
          <div class="flex flex-wrap gap-1.5">
            ${presets.map((p) => `<button type="button" data-mv-reject-preset="${esc(p)}" class="rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${isDark ? "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700" : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"}">${esc(p)}</button>`).join("")}
          </div>
          <div>
            <label for="kh-mv-reject-reason" class="block text-xs font-bold mb-1">Rejection Reason *</label>
            <textarea id="kh-mv-reject-reason" rows="3" required placeholder="e.g. Blur photo, retake" data-testid="mv-reject-reason-input" class="w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none resize-none ${isDark ? "border-slate-700 bg-slate-950 text-white" : "border-slate-300 bg-white text-slate-900"}">${esc(rm.reason || "")}</textarea>
            ${rm.error ? `<p class="mt-1 text-xs font-bold text-rose-500">${esc(rm.error)}</p>` : ""}
          </div>
          <div class="flex items-center justify-end gap-2 pt-2 border-t ${isDark ? "border-slate-800" : "border-slate-100"}">
            <button type="button" ${rm.submitting ? "disabled" : ""} data-action="close-mv-reject-modal" class="h-9 px-4 rounded-xl border text-xs font-bold cursor-pointer ${isDark ? "border-slate-700 bg-slate-800 text-slate-200" : "border-slate-300 bg-white text-slate-700"}">Cancel</button>
            <button type="submit" ${rm.submitting ? "disabled" : ""} data-testid="mv-reject-submit-btn" class="h-9 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer">${iconHtml(rm.submitting ? "loader-2" : "rotate-ccw", `h-3.5 w-3.5 ${rm.submitting ? "animate-spin" : ""}`)}<span>${rm.submitting ? "Deleting & Resetting..." : "Reject & Unlock Retake"}</span></button>
          </div>
        </form>
      </div>
    </div>`;
}

function renderNotifEditModal(properties, flats) {
  const em = state.adminPanel?.notifEditModal;
  if (!em) return "";
  const isDark = getResolvedTheme() === "dark";
  const targetOptsHtml = typeof buildAdminTargetOptionsHtml === "function"
    ? buildAdminTargetOptionsHtml(properties, flats, em.targetScope || "all_active")
    : `<option value="all_active">All Active Users</option>`;
  return `
    <div data-action="close-notif-edit-modal" data-notif-edit-backdrop="true" data-testid="notif-edit-modal" role="dialog" aria-modal="true" class="fixed inset-0 z-[92] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
      <div data-notif-edit-card="true" class="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${isDark ? "border-slate-700 bg-slate-900 text-slate-100" : "border-slate-200 bg-white text-slate-900"}">
        <div class="flex items-start justify-between gap-3 border-b px-5 py-4 ${isDark ? "border-slate-800" : "border-slate-100"}">
          <h3 class="text-base font-extrabold">Edit Notification</h3>
          <button type="button" data-action="close-notif-edit-modal" class="p-1.5 rounded-full cursor-pointer ${isDark ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-600"}">${iconHtml("x", "h-4 w-4")}</button>
        </div>
        <form id="kh-ap-notif-edit-form" class="px-5 py-4 space-y-3">
          <div>
            <label for="kh-ap-edit-notif-title" class="block text-xs font-bold mb-1">Title *</label>
            <input id="kh-ap-edit-notif-title" type="text" required value="${esc(em.title || "")}" data-testid="notif-edit-title-input" class="w-full h-10 rounded-xl border px-3 text-sm outline-none ${isDark ? "border-slate-700 bg-slate-950 text-white" : "border-slate-300 bg-white text-slate-900"}" />
          </div>
          <div>
            <label for="kh-ap-edit-notif-msg" class="block text-xs font-bold mb-1">Message *</label>
            <textarea id="kh-ap-edit-notif-msg" rows="3" required data-testid="notif-edit-msg-input" class="w-full rounded-xl border px-3 py-2 text-sm outline-none resize-none ${isDark ? "border-slate-700 bg-slate-950 text-white" : "border-slate-300 bg-white text-slate-900"}">${esc(em.message || "")}</textarea>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label for="kh-ap-edit-notif-target" class="block text-xs font-bold mb-1">Target Audience</label>
              <select id="kh-ap-edit-notif-target" class="w-full h-10 rounded-xl border px-2.5 text-xs font-semibold outline-none ${isDark ? "border-slate-700 bg-slate-950 text-white" : "border-slate-300 bg-white text-slate-900"}">${targetOptsHtml}</select>
            </div>
            <div>
              <label for="kh-ap-edit-notif-priority" class="block text-xs font-bold mb-1">Priority</label>
              <select id="kh-ap-edit-notif-priority" class="w-full h-10 rounded-xl border px-2.5 text-xs font-bold outline-none ${isDark ? "border-slate-700 bg-slate-950 text-white" : "border-slate-300 bg-white text-slate-900"}">
                <option value="normal" ${(em.priority || "normal") === "normal" ? "selected" : ""}>Normal Info</option>
                <option value="urgent" ${em.priority === "urgent" ? "selected" : ""}>Urgent Alert</option>
              </select>
            </div>
          </div>
          <div class="flex items-center justify-end gap-2 pt-2 border-t ${isDark ? "border-slate-800" : "border-slate-100"}">
            <button type="button" data-action="close-notif-edit-modal" class="h-9 px-4 rounded-xl border text-xs font-bold cursor-pointer ${isDark ? "border-slate-700 bg-slate-800 text-slate-200" : "border-slate-300 bg-white text-slate-700"}">Cancel</button>
            <button type="submit" ${em.submitting ? "disabled" : ""} data-testid="notif-edit-save-btn" class="h-9 px-4 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer">${em.submitting ? "Saving..." : "Save Changes"}</button>
          </div>
        </form>
      </div>
    </div>`;
}

function renderTicketResolveModal() {
  const rm = state.adminPanel?.ticketResolveModal;
  if (!rm) return "";
  const isDark = getResolvedTheme() === "dark";
  return `
    <div data-action="close-ticket-resolve-modal" data-ticket-resolve-backdrop="true" data-testid="ticket-resolve-modal" role="dialog" aria-modal="true" class="fixed inset-0 z-[92] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
      <div data-ticket-resolve-card="true" class="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${isDark ? "border-slate-700 bg-slate-900 text-slate-100" : "border-slate-200 bg-white text-slate-900"}">
        <div class="flex items-start justify-between gap-3 border-b px-5 py-4 ${isDark ? "border-slate-800" : "border-slate-100"}">
          <div>
            <h3 class="text-base font-extrabold">Resolve Maintenance Ticket</h3>
            <p class="text-xs ${isDark ? "text-slate-400" : "text-slate-500"}">${esc(rm.title)} · ${esc(rm.renterName || "Renter")}</p>
          </div>
          <button type="button" data-action="close-ticket-resolve-modal" class="p-1.5 rounded-full cursor-pointer ${isDark ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-600"}">${iconHtml("x", "h-4 w-4")}</button>
        </div>
        <form id="kh-ap-ticket-resolve-form" class="px-5 py-4 space-y-3.5">
          <div>
            <label for="kh-ap-tkt-res-notes" class="block text-xs font-bold mb-1">Resolution Notes *</label>
            <textarea id="kh-ap-tkt-res-notes" rows="3" required placeholder="Describe work completed, parts replaced..." data-testid="ticket-resolve-notes-input" class="w-full rounded-xl border px-3 py-2 text-sm outline-none resize-none ${isDark ? "border-slate-700 bg-slate-950 text-white" : "border-slate-300 bg-white text-slate-900"}">${esc(rm.resolutionNotes || "")}</textarea>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label for="kh-ap-tkt-res-cost" class="block text-xs font-bold mb-1">Repair Cost (₹)</label>
              <input id="kh-ap-tkt-res-cost" type="number" min="0" step="any" value="${esc(String(rm.repairCost ?? 0))}" data-testid="ticket-resolve-cost-input" class="w-full h-10 rounded-xl border px-3 text-sm font-mono outline-none ${isDark ? "border-slate-700 bg-slate-950 text-white" : "border-slate-300 bg-white text-slate-900"}" />
            </div>
            <div>
              <label for="kh-ap-tkt-res-paidby" class="block text-xs font-bold mb-1">Paid By</label>
              <select id="kh-ap-tkt-res-paidby" data-testid="ticket-resolve-paidby-select" class="w-full h-10 rounded-xl border px-3 text-xs font-bold outline-none ${isDark ? "border-slate-700 bg-slate-950 text-white" : "border-slate-300 bg-white text-slate-900"}">
                <option value="Owner" ${(rm.paidBy || "Owner") === "Owner" ? "selected" : ""}>Owner (Adds to Loss)</option>
                <option value="Tenant" ${rm.paidBy === "Tenant" ? "selected" : ""}>Tenant (No Loss Impact)</option>
              </select>
            </div>
          </div>
          <div class="rounded-xl border px-3 py-2 text-[11px] font-semibold ${isDark ? "border-emerald-500/30 bg-emerald-950/40 text-emerald-200" : "border-emerald-200 bg-emerald-50 text-emerald-900"}">
            If <strong>Owner</strong> pays, the repair cost is automatically logged in Expenses and reflected in the top header <strong>Loss</strong> counter in real time.
          </div>
          <div class="flex items-center justify-end gap-2 pt-2 border-t ${isDark ? "border-slate-800" : "border-slate-100"}">
            <button type="button" data-action="close-ticket-resolve-modal" class="h-9 px-4 rounded-xl border text-xs font-bold cursor-pointer ${isDark ? "border-slate-700 bg-slate-800 text-slate-200" : "border-slate-300 bg-white text-slate-700"}">Cancel</button>
            <button type="submit" ${rm.submitting ? "disabled" : ""} data-testid="ticket-resolve-submit-btn" class="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer">${iconHtml(rm.submitting ? "loader-2" : "check-circle-2", `h-3.5 w-3.5 ${rm.submitting ? "animate-spin" : ""}`)}<span>${rm.submitting ? "Saving..." : "Mark Resolved"}</span></button>
          </div>
        </form>
      </div>
    </div>`;
}

function renderInitialBootSkeleton(page, isDark) {
  const cardBg = isDark
    ? "bg-slate-900/75 border-white/10"
    : "bg-white/90 border-slate-200 shadow-sm";
  const barBg = isDark ? "bg-slate-800/90" : "bg-slate-200/90";
  const subBarBg = isDark ? "bg-slate-800/60" : "bg-slate-100";
  const pageTitle =
    page === "alerts"
      ? "Loading Control Center..."
      : page === "land"
      ? "Loading Land & FD Records..."
      : page === "profile"
      ? "Loading Admin Profile..."
      : page === "flat"
      ? "Loading Flat Workspace..."
      : "Loading Properties & Flats...";

  return `
    <div data-testid="kh-initial-loading-skeleton" class="mx-auto max-w-[1440px] px-4 sm:px-6 py-6 space-y-6 animate-pulse">
      <div class="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${cardBg}">
        <div class="flex items-center gap-3">
          <span class="h-8 w-8 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-500">
            ${iconHtml("loader-2", "h-4 w-4 animate-spin")}
          </span>
          <div>
            <div class="text-sm font-extrabold ${isDark ? "text-white" : "text-slate-900"}">${pageTitle}</div>
            <div class="text-[11px] font-medium ${isDark ? "text-slate-400" : "text-slate-500"}">Syncing live workspace data...</div>
          </div>
        </div>
        <span class="rounded-full bg-blue-500/15 border border-blue-500/30 px-2.5 py-1 text-[10px] font-bold text-blue-400">First Sync</span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        ${[1, 2, 3]
          .map(
            () => `
          <div class="rounded-2xl border p-5 space-y-4 ${cardBg}">
            <div class="flex items-center justify-between gap-3">
              <div class="h-5 w-36 rounded-lg ${barBg}"></div>
              <div class="h-5 w-16 rounded-full ${subBarBg}"></div>
            </div>
            <div class="space-y-2">
              <div class="h-3.5 w-full rounded-md ${subBarBg}"></div>
              <div class="h-3.5 w-2/3 rounded-md ${subBarBg}"></div>
            </div>
            <div class="pt-3 border-t ${isDark ? "border-white/10" : "border-slate-100"} flex items-center justify-between">
              <div class="h-4 w-24 rounded-md ${barBg}"></div>
              <div class="h-4 w-20 rounded-md ${subBarBg}"></div>
            </div>
          </div>`
          )
          .join("")}
      </div>
    </div>`;
}

function renderHomeBackgroundLayer() {
  return `
    <div class="kh-home-bg-layer" data-testid="home-bg-layer" aria-hidden="true">
      <div class="kh-home-bg-aura kh-home-bg-aura-primary"></div>
      <div class="kh-home-bg-aura kh-home-bg-aura-warm"></div>
      <div class="kh-home-bg-grid"></div>
      <svg class="kh-home-bg-art" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" focusable="false">
        <defs>
          <linearGradient id="khBgRibbonA" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="var(--kh-bg-ribbon-a-start)" />
            <stop offset="52%" stop-color="var(--kh-bg-ribbon-a-mid)" />
            <stop offset="100%" stop-color="var(--kh-bg-ribbon-a-end)" />
          </linearGradient>
          <linearGradient id="khBgRibbonB" x1="0%" y1="80%" x2="100%" y2="10%">
            <stop offset="0%" stop-color="var(--kh-bg-ribbon-b-start)" />
            <stop offset="55%" stop-color="var(--kh-bg-ribbon-b-mid)" />
            <stop offset="100%" stop-color="var(--kh-bg-ribbon-b-end)" />
          </linearGradient>
          <linearGradient id="khBgRibbonEdge" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="var(--kh-bg-ribbon-edge-start)" />
            <stop offset="50%" stop-color="var(--kh-bg-ribbon-edge-mid)" />
            <stop offset="100%" stop-color="var(--kh-bg-ribbon-edge-end)" />
          </linearGradient>
          <linearGradient id="khBldgLeft" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="var(--kh-bg-bldg-left-top)" />
            <stop offset="100%" stop-color="var(--kh-bg-bldg-left-bot)" />
          </linearGradient>
          <linearGradient id="khBldgRight" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="var(--kh-bg-bldg-right-top)" />
            <stop offset="100%" stop-color="var(--kh-bg-bldg-right-bot)" />
          </linearGradient>
          <linearGradient id="khBldgTop" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="var(--kh-bg-bldg-top-a)" />
            <stop offset="100%" stop-color="var(--kh-bg-bldg-top-b)" />
          </linearGradient>
          <linearGradient id="khPlazaGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="var(--kh-bg-plaza-a)" />
            <stop offset="100%" stop-color="var(--kh-bg-plaza-b)" />
          </linearGradient>
        </defs>

        <!-- Sculpted Architectural Glass Ribbons -->
        <g class="kh-bg-ribbons">
          <path d="M-120 770 C 210 690, 490 560, 770 390 C 1020 238, 1245 148, 1560 72 L 1560 220 C 1270 292, 1055 385, 810 532 C 520 706, 225 832, -120 895 Z" fill="url(#khBgRibbonA)" />
          <path d="M-120 770 C 210 690, 490 560, 770 390 C 1020 238, 1245 148, 1560 72" fill="none" stroke="url(#khBgRibbonEdge)" stroke-width="1.35" />
          <path d="M-90 880 C 260 810, 560 675, 860 500 C 1110 355, 1300 265, 1560 205 L 1560 300 C 1315 360, 1130 448, 888 588 C 585 764, 275 896, -90 950 Z" fill="url(#khBgRibbonB)" />
          <path d="M-90 880 C 260 810, 560 675, 860 500 C 1110 355, 1300 265, 1560 205" fill="none" stroke="var(--kh-bg-warm-stroke)" stroke-width="1.05" />
        </g>

        <!-- Upper-Left Architectural Compass & Elevation Arcs -->
        <g class="kh-bg-drafting" fill="none">
          <circle cx="96" cy="112" r="148" stroke="var(--kh-bg-line-soft)" stroke-width="1" />
          <circle cx="96" cy="112" r="244" stroke="var(--kh-bg-line-faint)" stroke-width="1" stroke-dasharray="4 7" />
          <circle cx="96" cy="112" r="352" stroke="var(--kh-bg-line-faint)" stroke-width="0.9" />
          <line x1="96" y1="112" x2="468" y2="326" stroke="var(--kh-bg-line-faint)" stroke-width="0.9" />
          <line x1="96" y1="112" x2="540" y2="112" stroke="var(--kh-bg-line-faint)" stroke-width="0.9" stroke-dasharray="2 6" />
          <!-- Registration Datum Crosshairs -->
          <g stroke="var(--kh-bg-line-accent)" stroke-width="1.15" stroke-linecap="round">
            <path d="M332 238 v12 M326 244 h12" />
            <path d="M684 188 v10 M679 193 h10" />
            <path d="M1274 166 v12 M1268 172 h12" />
            <path d="M582 778 v12 M576 784 h12" />
          </g>
        </g>

        <!-- Bottom-Left Isometric Floor-Plan Blueprint Echo -->
        <g class="kh-bg-floorplan" fill="none" stroke="var(--kh-bg-line-soft)" stroke-width="1">
          <polygon points="48,798 188,718 358,816 218,896" fill="var(--kh-bg-floor-fill)" stroke="var(--kh-bg-line-soft)" />
          <line x1="118" y1="758" x2="288" y2="856" stroke="var(--kh-bg-line-faint)" />
          <line x1="132" y1="846" x2="272" y2="766" stroke="var(--kh-bg-line-faint)" />
          <path d="M188 718 L 244 686 L 392 772 L 358 816" stroke="var(--kh-bg-line-faint)" stroke-dasharray="4 5" />
          <!-- Architectural door-swing arcs -->
          <path d="M168 790 A 30 30 0 0 1 196 774" stroke="var(--kh-bg-line-accent)" stroke-width="1.1" />
          <path d="M254 812 A 26 26 0 0 0 280 826" stroke="var(--kh-bg-line-accent)" stroke-width="1.1" />
          <!-- Subtle concentric site contour arcs -->
          <path d="M-30 715 Q 115 665, 224 720 T 454 862" stroke="var(--kh-bg-warm-stroke)" stroke-width="1" />
          <path d="M-30 742 Q 105 696, 208 748 T 418 892" stroke="var(--kh-bg-line-faint)" stroke-width="0.9" />
        </g>

        <!-- Bottom-Right Hero Motif: Isometric Modern Residential Estate Skyline -->
        <g class="kh-bg-skyline">
          <!-- Terraced Estate Podium & Isometric Site Grid -->
          <polygon points="1170,928 824,728 1170,528 1516,728" fill="url(#khPlazaGrad)" stroke="var(--kh-bg-line-soft)" stroke-width="1" />
          <g stroke="var(--kh-bg-line-faint)" stroke-width="0.85">
            <line x1="910" y1="678" x2="1256" y2="878" />
            <line x1="996" y1="628" x2="1342" y2="828" />
            <line x1="1084" y1="578" x2="1430" y2="778" />
            <line x1="910" y1="778" x2="1256" y2="578" />
            <line x1="996" y1="828" x2="1342" y2="628" />
            <line x1="1084" y1="878" x2="1430" y2="678" />
          </g>

          <!-- Elevation Dimension Guide Lines (Drafting Studio Polish) -->
          <g stroke="var(--kh-bg-line-accent)" stroke-width="0.95" stroke-dasharray="3 5" fill="none">
            <line x1="1192" y1="364" x2="1192" y2="416" />
            <line x1="1010" y1="510" x2="1010" y2="556" />
            <line x1="1364" y1="448" x2="1364" y2="494" />
          </g>
          <g stroke="var(--kh-bg-line-accent)" stroke-width="1.1" fill="none">
            <path d="M1186 376 h12 M1004 522 h12 M1358 460 h12" />
            <circle cx="1192" cy="364" r="3" fill="var(--kh-bg-node-fill)" />
            <circle cx="1010" cy="510" r="2.5" fill="var(--kh-bg-node-fill)" />
            <circle cx="1364" cy="448" r="2.5" fill="var(--kh-bg-node-fill)" />
          </g>

          <!-- Tower C (Far Right High-Rise Wing) -->
          <g>
            <!-- Left Face -->
            <polygon points="1276,544 1364,595 1364,845 1276,794" fill="url(#khBldgLeft)" stroke="var(--kh-bg-bldg-stroke)" stroke-width="1.1" />
            <!-- Right Face -->
            <polygon points="1364,595 1452,544 1452,794 1364,845" fill="url(#khBldgRight)" stroke="var(--kh-bg-bldg-stroke)" stroke-width="1.1" />
            <!-- Roof Plane -->
            <polygon points="1364,494 1452,544 1364,595 1276,544" fill="url(#khBldgTop)" stroke="var(--kh-bg-bldg-stroke-hi)" stroke-width="1.15" />
            <!-- Rooftop Setback Crown -->
            <polygon points="1322,520 1364,544 1364,568 1322,544" fill="url(#khBldgLeft)" stroke="var(--kh-bg-bldg-stroke)" stroke-width="0.95" />
            <polygon points="1364,544 1406,520 1406,544 1364,568" fill="url(#khBldgRight)" stroke="var(--kh-bg-bldg-stroke)" stroke-width="0.95" />
            <polygon points="1364,496 1406,520 1364,544 1322,520" fill="url(#khBldgTop)" stroke="var(--kh-bg-bldg-stroke-hi)" stroke-width="1" />
            <!-- Isometric Balcony Floor Slabs -->
            <g stroke="var(--kh-bg-bldg-floor)" stroke-width="0.9" fill="none">
              <polyline points="1276,584 1364,635 1452,584" />
              <polyline points="1276,624 1364,675 1452,624" />
              <polyline points="1276,664 1364,715 1452,664" />
              <polyline points="1276,704 1364,755 1452,704" />
              <polyline points="1276,744 1364,795 1452,744" />
            </g>
            <!-- Curated Luminous Window Strips -->
            <polygon points="1290,602 1350,636 1350,650 1290,616" fill="var(--kh-bg-win-cool)" />
            <polygon points="1378,656 1436,622 1436,636 1378,670" fill="var(--kh-bg-win-warm)" />
            <polygon points="1290,682 1350,716 1350,730 1290,696" fill="var(--kh-bg-win-warm)" />
            <polygon points="1378,736 1436,702 1436,716 1378,750" fill="var(--kh-bg-win-cool)" />
          </g>

          <!-- Tower A (Signature Tall Central Modern Residence) -->
          <g>
            <!-- Main Tower Body -->
            <polygon points="1096,472 1192,528 1192,832 1096,776" fill="url(#khBldgLeft)" stroke="var(--kh-bg-bldg-stroke)" stroke-width="1.2" />
            <polygon points="1192,528 1288,472 1288,776 1192,832" fill="url(#khBldgRight)" stroke="var(--kh-bg-bldg-stroke)" stroke-width="1.2" />
            <polygon points="1192,416 1288,472 1192,528 1096,472" fill="url(#khBldgTop)" stroke="var(--kh-bg-bldg-stroke-hi)" stroke-width="1.25" />
            <!-- Stepped Penthouse Crown -->
            <polygon points="1136,448 1192,480 1192,510 1136,478" fill="url(#khBldgLeft)" stroke="var(--kh-bg-bldg-stroke)" stroke-width="1" />
            <polygon points="1192,480 1248,448 1248,478 1192,510" fill="url(#khBldgRight)" stroke="var(--kh-bg-bldg-stroke)" stroke-width="1" />
            <polygon points="1192,416 1248,448 1192,480 1136,448" fill="url(#khBldgTop)" stroke="var(--kh-bg-bldg-stroke-hi)" stroke-width="1.1" />
            <!-- Vertical Architectural Mullions -->
            <g stroke="var(--kh-bg-bldg-floor)" stroke-width="0.85">
              <line x1="1128" y1="491" x2="1128" y2="795" />
              <line x1="1160" y1="509" x2="1160" y2="813" />
              <line x1="1224" y1="509" x2="1224" y2="813" />
              <line x1="1256" y1="491" x2="1256" y2="795" />
            </g>
            <!-- Horizontal Cantilevered Floor Plates -->
            <g stroke="var(--kh-bg-bldg-stroke-hi)" stroke-width="0.95" fill="none" opacity="0.72">
              <polyline points="1096,514 1192,570 1288,514" />
              <polyline points="1096,556 1192,612 1288,556" />
              <polyline points="1096,598 1192,654 1288,598" />
              <polyline points="1096,640 1192,696 1288,640" />
              <polyline points="1096,682 1192,738 1288,682" />
              <polyline points="1096,724 1192,780 1288,724" />
            </g>
            <!-- Illuminated Residential Suite Windows -->
            <polygon points="1108,532 1178,572 1178,588 1108,548" fill="var(--kh-bg-win-cool)" />
            <polygon points="1206,574 1276,534 1276,550 1206,590" fill="var(--kh-bg-win-warm)" />
            <polygon points="1108,616 1152,642 1152,658 1108,632" fill="var(--kh-bg-win-warm)" />
            <polygon points="1206,658 1276,618 1276,634 1206,674" fill="var(--kh-bg-win-cool)" />
            <polygon points="1136,718 1178,742 1178,758 1136,734" fill="var(--kh-bg-win-cool)" />
            <polygon points="1206,742 1248,718 1248,734 1206,758" fill="var(--kh-bg-win-warm)" />
          </g>

          <!-- Tower B (Mid-Height Left Terraced Apartment Block) -->
          <g>
            <polygon points="928,604 1010,652 1010,858 928,810" fill="url(#khBldgLeft)" stroke="var(--kh-bg-bldg-stroke)" stroke-width="1.15" />
            <polygon points="1010,652 1092,604 1092,810 1010,858" fill="url(#khBldgRight)" stroke="var(--kh-bg-bldg-stroke)" stroke-width="1.15" />
            <polygon points="1010,556 1092,604 1010,652 928,604" fill="url(#khBldgTop)" stroke="var(--kh-bg-bldg-stroke-hi)" stroke-width="1.2" />
            <!-- Rooftop Terrace Parapet Inset -->
            <polygon points="1010,570 1068,604 1010,638 952,604" fill="none" stroke="var(--kh-bg-line-accent)" stroke-width="0.9" />
            <!-- Floor Plates -->
            <g stroke="var(--kh-bg-bldg-floor)" stroke-width="0.9" fill="none">
              <polyline points="928,644 1010,692 1092,644" />
              <polyline points="928,684 1010,732 1092,684" />
              <polyline points="928,724 1010,772 1092,724" />
              <polyline points="928,764 1010,812 1092,764" />
            </g>
            <!-- Suite Glass Bands -->
            <polygon points="942,662 996,694 996,708 942,676" fill="var(--kh-bg-win-warm)" />
            <polygon points="1024,694 1078,662 1078,676 1024,708" fill="var(--kh-bg-win-cool)" />
            <polygon points="942,742 996,774 996,788 942,756" fill="var(--kh-bg-win-cool)" />
          </g>

          <!-- Foreground Low-Rise Glass Courtyard Pavilion -->
          <g>
            <polygon points="1044,792 1126,840 1126,906 1044,858" fill="url(#khBldgLeft)" stroke="var(--kh-bg-bldg-stroke)" stroke-width="1.1" />
            <polygon points="1126,840 1208,792 1208,858 1126,906" fill="url(#khBldgRight)" stroke="var(--kh-bg-bldg-stroke)" stroke-width="1.1" />
            <polygon points="1126,744 1208,792 1126,840 1044,792" fill="url(#khBldgTop)" stroke="var(--kh-bg-bldg-stroke-hi)" stroke-width="1.2" />
            <polygon points="1058,814 1114,846 1114,864 1058,832" fill="var(--kh-bg-win-cool)" />
            <polygon points="1138,846 1194,814 1194,832 1138,864" fill="var(--kh-bg-win-warm)" />
          </g>
        </g>
      </svg>
      <div class="kh-home-bg-grain"></div>
    </div>`;
}

let khActiveScrollLockCleanup = null;
let khScrollLockSeq = 0;

function cancelActivePostRenderScrollLock() {
  if (typeof khActiveScrollLockCleanup === "function") {
    const fn = khActiveScrollLockCleanup;
    khActiveScrollLockCleanup = null;
    try {
      fn();
    } catch {}
  }
}

function getCurrentWindowScroll() {
  const x =
    typeof window.scrollX === "number"
      ? window.scrollX
      : typeof window.pageXOffset === "number"
      ? window.pageXOffset
      : document.documentElement?.scrollLeft || 0;
  const y =
    typeof window.scrollY === "number"
      ? window.scrollY
      : typeof window.pageYOffset === "number"
      ? window.pageYOffset
      : document.documentElement?.scrollTop || 0;
  return { x: Math.max(0, x), y: Math.max(0, y) };
}

function setWindowScrollInstant(left, top) {
  const docEl = document.documentElement;
  const prevBehavior = docEl && docEl.style ? docEl.style.scrollBehavior : "";
  if (docEl && docEl.style) docEl.style.scrollBehavior = "auto";
  const targetX = Math.max(0, Number(left) || 0);
  const targetY = Math.max(0, Number(top) || 0);
  try {
    window.scrollTo({ left: targetX, top: targetY, behavior: "instant" });
  } catch {
    try {
      window.scrollTo(targetX, targetY);
    } catch {}
  }
  if (docEl && Math.abs((docEl.scrollTop || 0) - targetY) > 1) {
    docEl.scrollTop = targetY;
  }
  if (docEl && docEl.style) docEl.style.scrollBehavior = prevBehavior;
}

function setElementScrollInstant(el, left, top) {
  if (!el) return;
  const prevBehavior = el.style ? el.style.scrollBehavior : "";
  if (el.style) el.style.scrollBehavior = "auto";
  if (typeof top === "number" && Number.isFinite(top)) {
    el.scrollTop = Math.max(0, top);
  }
  if (typeof left === "number" && Number.isFinite(left)) {
    el.scrollLeft = Math.max(0, left);
  }
  if (el.style) el.style.scrollBehavior = prevBehavior;
}

function startPostRenderScrollLock({
  root,
  inlineViewMode,
  savedWindowX,
  savedWindowY,
  savedPanelTop,
  savedPanelLeft,
  nestedScrollSnap,
  hadPinnedMinHeight,
}) {
  cancelActivePostRenderScrollLock();
  const lockId = ++khScrollLockSeq;
  let canceled = false;
  const timers = [];
  const rafIds = [];
  const imgBindings = [];

  const releaseMinHeight = () => {
    if (hadPinnedMinHeight && root && root.style && root.style.minHeight) {
      root.style.minHeight = "";
    }
  };

  const applyLock = (shouldReleaseMinHeight = false) => {
    if (canceled || lockId !== khScrollLockSeq) return;
    if (shouldReleaseMinHeight) {
      releaseMinHeight();
    }
    if (inlineViewMode) {
      const nextMain = document.getElementById("kh-main-content");
      const nextPanel = nextMain ? nextMain.querySelector(".kh-inline-panel-body") : null;
      if (nextPanel) {
        const maxTop = Math.max(0, (nextPanel.scrollHeight || 0) - (nextPanel.clientHeight || 0));
        const targetTop = computeLockedScrollTarget({ savedTop: savedPanelTop, maxScroll: maxTop });
        const maxLeft = Math.max(0, (nextPanel.scrollWidth || 0) - (nextPanel.clientWidth || 0));
        const targetLeft = computeLockedScrollTarget({ savedTop: savedPanelLeft, maxScroll: maxLeft });
        if (Math.abs((nextPanel.scrollTop || 0) - targetTop) > 0.5 || Math.abs((nextPanel.scrollLeft || 0) - targetLeft) > 0.5) {
          setElementScrollInstant(nextPanel, targetLeft, targetTop);
        }
      }
    } else if (savedWindowY > 0 || savedWindowX > 0) {
      const docEl = document.documentElement;
      const maxWinY = Math.max(0, (docEl ? docEl.scrollHeight : 0) - (window.innerHeight || 0));
      const targetY = computeLockedScrollTarget({ savedTop: savedWindowY, maxScroll: maxWinY });
      const cur = getCurrentWindowScroll();
      if (Math.abs(cur.y - targetY) > 0.5 || Math.abs(cur.x - savedWindowX) > 0.5) {
        setWindowScrollInstant(savedWindowX, targetY);
      }
    }
    if (nestedScrollSnap && Object.keys(nestedScrollSnap).length > 0 && typeof restoreNestedScrollPositions === "function") {
      restoreNestedScrollPositions(root, nestedScrollSnap);
    }
  };

  const onUserScrollIntent = (ev) => {
    if (ev && ev.type === "keydown") {
      const scrollKeys = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "];
      if (!scrollKeys.includes(ev.key)) return;
    }
    cleanup();
  };

  const cleanup = () => {
    if (canceled) return;
    canceled = true;
    releaseMinHeight();
    for (const id of rafIds) {
      try { cancelAnimationFrame(id); } catch {}
    }
    for (const id of timers) {
      try { clearTimeout(id); } catch {}
    }
    for (const binding of imgBindings) {
      try {
        binding.img.removeEventListener("load", binding.handler);
        binding.img.removeEventListener("error", binding.handler);
      } catch {}
    }
    window.removeEventListener("wheel", onUserScrollIntent, true);
    window.removeEventListener("touchstart", onUserScrollIntent, true);
    window.removeEventListener("touchmove", onUserScrollIntent, true);
    window.removeEventListener("pointerdown", onUserScrollIntent, true);
    window.removeEventListener("keydown", onUserScrollIntent, true);
    if (khActiveScrollLockCleanup === cleanup) {
      khActiveScrollLockCleanup = null;
    }
  };

  khActiveScrollLockCleanup = cleanup;

  window.addEventListener("wheel", onUserScrollIntent, { passive: true, capture: true });
  window.addEventListener("touchstart", onUserScrollIntent, { passive: true, capture: true });
  window.addEventListener("touchmove", onUserScrollIntent, { passive: true, capture: true });
  window.addEventListener("pointerdown", onUserScrollIntent, { passive: true, capture: true });
  window.addEventListener("keydown", onUserScrollIntent, { passive: true, capture: true });

  if (root && typeof root.querySelectorAll === "function") {
    const imgs = root.querySelectorAll("img");
    for (const img of imgs) {
      if (img.complete) continue;
      const handler = () => applyLock(false);
      img.addEventListener("load", handler, { once: true });
      img.addEventListener("error", handler, { once: true });
      imgBindings.push({ img, handler });
    }
  }

  if (typeof requestAnimationFrame === "function") {
    const r1 = requestAnimationFrame(() => {
      applyLock(false);
      const r2 = requestAnimationFrame(() => {
        applyLock(true);
      });
      rafIds.push(r2);
    });
    rafIds.push(r1);
  } else {
    releaseMinHeight();
  }

  timers.push(setTimeout(() => applyLock(true), 60));
  timers.push(setTimeout(() => applyLock(true), 160));
  timers.push(setTimeout(() => applyLock(true), 320));
  timers.push(setTimeout(() => cleanup(), 420));
}

function renderApp() {
  const root = document.getElementById("root");
  if (!root) return;
  cancelActivePostRenderScrollLock();
  const resolvedTheme = getResolvedTheme();
  const isDark = resolvedTheme === "dark";
  document.documentElement.dataset.theme = resolvedTheme;
  const page = state.currentPage || getCurrentPageName();

  if (page === "login" || !state.session) {
    if (typeof window.renderLoginViewHtml === "function") {
      document.body.style.backgroundColor = "#020617";
      root.innerHTML = `${window.renderLoginViewHtml()}<div id="kh-toast-host"></div>`;
      renderToast();
      refreshIcons();
      reapplyActiveButtonLoaders();
      return;
    }
    if (state.loginVerifying || state.pendingBootSession) {
      const isHomeBoot = page === "home";
      document.body.style.backgroundColor = isHomeBoot ? (isDark ? "#070d19" : "#f3f6fb") : (isDark ? "#020617" : "#f8fafc");
      root.innerHTML = `<div class="kh-app-shell ${isHomeBoot ? "kh-home-shell" : ""} relative min-h-screen w-full ${isDark ? "bg-slate-950 text-white" : "bg-slate-50 text-slate-900"}" data-theme="${resolvedTheme}">${isHomeBoot ? renderHomeBackgroundLayer() : ""}<div class="relative z-10">${renderInitialBootSkeleton(page, isDark)}</div><div id="kh-toast-host"></div></div>`;
      refreshIcons();
    }
    return;
  }

  const allSortedProps = sortPropertiesByName(state.workspace.properties);
  if (state.selectedPropertyId && !allSortedProps.some((p) => p.id === state.selectedPropertyId)) {
    state.selectedPropertyId = null;
  }
  const pnl = computePortfolioPnL(
    state.workspace.bills,
    state.workspace.expenses,
    state.workspace.flats,
    state.selectedPropertyId,
    state.adminPanel.maintenanceExpenses || []
  );

  const isFlatPage = page === "flat";
  const activeFlat = isFlatPage && state.selectedFlatId
    ? state.workspace.flats.find((f) => f.id === state.selectedFlatId) || null
    : null;
  const activeProp = activeFlat
    ? state.workspace.properties.find((p) => p.id === activeFlat.propertyId) || null
    : null;
  const isFlatFullScreen = Boolean(isFlatPage && activeFlat && activeProp);
  const inlineViewMode = isFlatFullScreen
    ? null
    : page === "alerts"
    ? "alerts"
    : page === "land"
    ? "land"
    : page === "profile"
    ? "profile"
    : null;

  const inlineViewKey = inlineViewMode === "profile" ? `profile:${state.profileSubPage || "main"}` : (inlineViewMode || "");
  const renderViewKey = typeof buildRenderViewKey === "function"
    ? buildRenderViewKey({
        page,
        inlineViewMode,
        selectedFlatId: state.selectedFlatId || "",
        flatActiveTab: state.flatActiveTab || "",
        alertsTab: state.adminPanel?.activeTab || "",
        alertsMediaSubTab: state.adminPanel?.mediaView || "",
        landTab: state.landFd?.activeTab || "",
        landSubTab:
          state.landFd?.activeTab === "fd"
            ? state.landFd?.fdSubTab || ""
            : state.landFd?.landView === "detail"
            ? `detail:${state.landFd?.selectedPlotId || ""}`
            : state.landFd?.landView || "dashboard",
        profileSubPage: state.profileSubPage || "main",
      })
    : (inlineViewKey || page);

  const prevMainEl = document.getElementById("kh-main-content");
  const prevRenderViewKey = prevMainEl
    ? prevMainEl.getAttribute("data-render-view-key") ||
      prevMainEl.getAttribute("data-inline-view-key") ||
      prevMainEl.getAttribute("data-inline-view-mode") ||
      ""
    : "";
  const prevPanelBodyEl = prevMainEl ? prevMainEl.querySelector(".kh-inline-panel-body") : null;
  const prevWinScroll = getCurrentWindowScroll();
  const prevPanelTop = prevPanelBodyEl ? prevPanelBodyEl.scrollTop || 0 : 0;
  const prevPanelLeft = prevPanelBodyEl ? prevPanelBodyEl.scrollLeft || 0 : 0;

  const preserveScroll = typeof shouldPreserveScrollForRender === "function"
    ? shouldPreserveScrollForRender(prevRenderViewKey, renderViewKey, {
        currentScrollY: prevWinScroll.y,
        currentPanelScrollTop: prevPanelTop,
      })
    : prevRenderViewKey === renderViewKey;

  const preserveMainScrollTop = Boolean(inlineViewMode) && preserveScroll && prevPanelBodyEl ? prevPanelTop : 0;
  const preserveMainScrollLeft = Boolean(inlineViewMode) && preserveScroll && prevPanelBodyEl ? prevPanelLeft : 0;
  const preserveWinX = !inlineViewMode && preserveScroll ? prevWinScroll.x : 0;
  const preserveWinY = !inlineViewMode && preserveScroll ? prevWinScroll.y : 0;
  const nestedScrollSnap = preserveScroll && typeof captureNestedScrollPositions === "function"
    ? captureNestedScrollPositions(root)
    : {};

  const isHomePage = page === "home";
  document.body.style.backgroundColor = isHomePage ? (isDark ? "#070d19" : "#f3f6fb") : (resolvedTheme === "light" ? "#ffffff" : "#020617");

  const prevApTabsBar = document.getElementById("kh-admin-panel-tabs-bar");
  if (prevApTabsBar) state.adminPanelTabsScrollLeft = prevApTabsBar.scrollLeft;

  const pageContentSnap = typeof window.capturePageFormSnapshot === "function" ? window.capturePageFormSnapshot() : null;
  const shouldShowFirstLoadSkeleton =
    Boolean(state.initialWorkspaceLoading) &&
    (page === "home" || (page === "flat" && !activeFlat)) &&
    state.workspace.properties.length === 0 &&
    state.workspace.flats.length === 0;
  const mainHtml = shouldShowFirstLoadSkeleton
    ? renderInitialBootSkeleton(page, isDark)
    : typeof window.renderPageMainContent === "function"
    ? window.renderPageMainContent()
    : "";

  const isHardLocked = Boolean(state.accountBlockedModal || state.sessionConflict);
  document.body.style.overflow = isHardLocked || inlineViewMode ? "hidden" : "";

  const extraPageModalsHtml = typeof window.renderPageExtraModals === "function" ? window.renderPageExtraModals() : "";

  let pinnedMinHeight = false;
  if (!inlineViewMode && preserveScroll && preserveWinY > 0) {
    const prevRootHeight = root.offsetHeight || 0;
    const minLockHeight = Math.max(prevRootHeight, Math.ceil(preserveWinY + (window.innerHeight || 0)));
    if (minLockHeight > 0) {
      root.style.minHeight = `${minLockHeight}px`;
      pinnedMinHeight = true;
    }
  } else if (root.style && root.style.minHeight) {
    root.style.minHeight = "";
  }

  if (typeof document !== "undefined") {
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    const targetThemeColor = resolvedTheme === "light" ? "#ffffff" : "#070d19";
    if (themeColorMeta && themeColorMeta.getAttribute("content") !== targetThemeColor) {
      themeColorMeta.setAttribute("content", targetThemeColor);
    }
  }
  root.innerHTML = `
    <div class="kh-app-shell relative min-h-screen w-full ${isHomePage ? "kh-home-shell" : ""} ${inlineViewMode ? "kh-inline-view-shell" : ""} ${isFlatFullScreen ? "kh-flat-shell" : ""} overflow-x-clip ${resolvedTheme === "light" ? "theme-light bg-white text-slate-900" : "theme-dark bg-slate-950 text-white"}" data-theme="${resolvedTheme}" data-theme-preference="${state.activeTheme}"${isHardLocked ? ' data-hard-locked="true"' : ""}>
      ${isHomePage ? renderHomeBackgroundLayer() : ""}
      ${isFlatFullScreen ? "" : renderTopHeader(pnl)}
      <main id="kh-main-content" data-render-view-key="${esc(renderViewKey)}" ${inlineViewMode ? `data-inline-view-mode="${inlineViewMode}" data-inline-view-key="${esc(inlineViewKey)}"` : ""} class="${isFlatFullScreen ? `w-full max-w-none min-h-screen p-0 m-0 ${resolvedTheme === "light" ? "bg-white text-slate-900" : "bg-slate-950 text-white"}` : inlineViewMode ? "kh-dashboard-main-pad kh-inline-bounded-main w-full max-w-none" : `kh-dashboard-main-pad mx-auto max-w-[1440px] px-4 sm:px-6 ${isHomePage ? "pt-1" : "pt-5"} pb-28`} ${isHardLocked ? "pointer-events-none select-none" : ""}">${mainHtml}</main>
      ${isFlatFullScreen ? "" : renderMobileBottomNav()}
      ${extraPageModalsHtml}
      ${renderGlobalSearchProfileModal()}
      ${renderReceiptModal()}
      ${renderPhotoZoomModal()}
      ${renderUtrRejectModal()}
      ${renderMediaRejectModal()}
      ${renderNotifEditModal(allSortedProps, state.workspace.flats)}
      ${renderTicketResolveModal()}
      ${renderHistoryImagePreviewModal()}
      ${renderDeleteBillConfirmModal()}
      ${renderSessionConflictModal()}
      ${renderAccountBlockedModal()}
      <div id="kh-private-chat-host"></div>
      <div id="kh-toast-host"></div>
    </div>`;

  if (isHardLocked) {
    const shell = root.firstElementChild;
    if (shell) {
      shell.querySelectorAll(":scope > header, :scope > main, :scope > .kh-mobile-bottom-nav, :scope > #kh-private-chat-host").forEach((el) => {
        el.setAttribute("inert", "");
        el.classList.add("pointer-events-none", "select-none");
      });
    }
  }

  if (typeof window.restorePageFormSnapshot === "function") {
    window.restorePageFormSnapshot(pageContentSnap);
  }
  renderToast();
  if (typeof renderPrivateChatWidget === "function") {
    renderPrivateChatWidget({ preserveFocus: true });
  }
  refreshIcons();

  const nextMainEl = document.getElementById("kh-main-content");
  const nextPanelBodyEl = nextMainEl ? nextMainEl.querySelector(".kh-inline-panel-body") : null;
  if (nextPanelBodyEl && inlineViewMode) {
    setElementScrollInstant(nextPanelBodyEl, preserveMainScrollLeft, preserveMainScrollTop);
  }
  if (!inlineViewMode && preserveScroll && (preserveWinY > 0 || preserveWinX > 0)) {
    setWindowScrollInstant(preserveWinX, preserveWinY);
  }
  if (preserveScroll && typeof restoreNestedScrollPositions === "function") {
    restoreNestedScrollPositions(root, nestedScrollSnap);
  }

  if (typeof window.afterPageRender === "function") {
    window.afterPageRender();
  }
  if (window.khPwaInstall && typeof window.khPwaInstall.refreshUi === "function") {
    window.khPwaInstall.refreshUi();
  }
  reapplyActiveButtonLoaders();
  syncTopbarLoadingBar();

  if (
    preserveScroll &&
    (preserveWinY > 0 ||
      preserveWinX > 0 ||
      preserveMainScrollTop > 0 ||
      preserveMainScrollLeft > 0 ||
      Object.keys(nestedScrollSnap).length > 0)
  ) {
    startPostRenderScrollLock({
      root,
      inlineViewMode,
      savedWindowX: preserveWinX,
      savedWindowY: preserveWinY,
      savedPanelTop: preserveMainScrollTop,
      savedPanelLeft: preserveMainScrollLeft,
      nestedScrollSnap,
      hadPinnedMinHeight: pinnedMinHeight,
    });
  } else if (pinnedMinHeight && root.style) {
    root.style.minHeight = "";
  }
}


