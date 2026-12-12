

/* ============================================================================
 * KIRAYAHUB SITE 2 — ADMIN CONTROL CENTER PAGE (alerts.html)
 * Notifications, Media Verification, UTR Verification, Maintenance, Contact & Apps
 * ========================================================================== */
"use strict";

function buildAdminTargetOptionsHtml(properties, flats, selectedVal = "all_active") {
  const normSel = selectedVal === "all" ? "all_active" : String(selectedVal || "all_active");
  const users = typeof state !== "undefined" && Array.isArray(state.users) ? state.users : [];
  const opts = [
    `<option value="all_active" ${normSel === "all_active" ? "selected" : ""}>All Active Users (Renters, Managers &amp; Viewers)</option>`,
    `<option value="renters_only" ${normSel === "renters_only" ? "selected" : ""}>Renters Only (Site 3)</option>`,
    `<option value="managers_viewers_only" ${normSel === "managers_viewers_only" ? "selected" : ""}>Managers &amp; Viewers Only (Site 4)</option>`,
  ];
  (properties || []).forEach((p) => {
    const val = `prop:${p.id}`;
    opts.push(`<option value="${esc(val)}" ${normSel === val ? "selected" : ""}>Property: ${esc(p.name)}</option>`);
  });
  const activeRenters = getActiveRegisteredRenterUsers(users);
  activeRenters.forEach((u) => {
    const uid = String(u.uniqueId || u.userId || "").trim().toUpperCase();
    if (!uid) return;
    const flatMatch = (flats || []).find((f) => String(f.id) === String(u.flatId || "") || String(f.uniqueId || f.renterId || "").trim().toUpperCase() === uid);
    const prop = flatMatch ? (properties || []).find((p) => p.id === flatMatch.propertyId) : (properties || []).find((p) => p.id === u.propertyId);
    const scope = [prop?.name || u.assignedProperty, flatMatch?.flatName || u.assignedFlat].filter(Boolean).join(" • ");
    const site2DisplayName = String(flatMatch?.renterName || u.name || u.username || "").trim();
    const val = `user_renter:${uid}`;
    opts.push(`<option value="${esc(val)}" ${normSel === val ? "selected" : ""}>Renter: ${esc(site2DisplayName)} (${esc(uid)}${scope ? ` · ${esc(scope)}` : ""})</option>`);
  });
  const activeStaff = (users || []).filter((u) => {
    if (!u || isUserAccountBlocked(u)) return false;
    const r = String(u.role || "").trim().toLowerCase();
    return r === "manager" || r === "viewer";
  });
  activeStaff.forEach((u) => {
    const uid = String(u.userId || u.uniqueId || u.id || "").trim().toUpperCase();
    const roleLbl = String(u.role || "").toLowerCase() === "manager" ? "Manager" : "Viewer";
    const val = `user_staff:${uid}`;
    opts.push(`<option value="${esc(val)}" ${normSel === val ? "selected" : ""}>${roleLbl}: ${esc(u.name || u.username)} (${esc(uid)})</option>`);
  });
  return opts.join("");
}

function buildActiveRegisteredRenterOptionsHtml(properties, flats, selectedUid = "") {
  const users = typeof state !== "undefined" && Array.isArray(state.users) ? state.users : [];
  const activeRenters = getActiveRegisteredRenterUsers(users);
  const opts = [`<option value="">Select Active Registered Renter *</option>`];
  activeRenters.forEach((u) => {
    const uid = String(u.uniqueId || u.userId || "").trim().toUpperCase();
    if (!uid) return;
    const flatMatch = (flats || []).find((f) => String(f.id) === String(u.flatId || "") || String(f.uniqueId || f.renterId || "").trim().toUpperCase() === uid);
    const prop = flatMatch ? (properties || []).find((p) => p.id === flatMatch.propertyId) : (properties || []).find((p) => p.id === u.propertyId);
    const scope = [prop?.name || u.assignedProperty, flatMatch?.flatName || u.assignedFlat].filter(Boolean).join(" • ");
    const site2DisplayName = String(flatMatch?.renterName || u.name || u.username || "").trim();
    opts.push(`<option value="${esc(uid)}" ${selectedUid === uid ? "selected" : ""}>${esc(site2DisplayName)} (${esc(uid)}${scope ? ` · ${esc(scope)}` : ""})</option>`);
  });
  return opts.join("");
}

function resolveAdminTargetMeta(targetVal, properties, flats) {
  const raw = String(targetVal || "all_active").trim();
  const users = typeof state !== "undefined" && Array.isArray(state.users) ? state.users : [];
  if (raw === "renters_only") {
    return {
      targetScope: "renters_only",
      targetLabel: "Renters Only (Site 3)",
      audienceGroup: "renters",
      propertyId: "",
      propertyName: "",
      flatId: "",
      flatName: "",
      renterName: "",
      targetUserId: "",
    };
  }
  if (raw === "managers_viewers_only") {
    return {
      targetScope: "managers_viewers_only",
      targetLabel: "Managers & Viewers Only (Site 4)",
      audienceGroup: "staff",
      propertyId: "",
      propertyName: "",
      flatId: "",
      flatName: "",
      renterName: "",
      targetUserId: "",
    };
  }
  if (raw.startsWith("prop:")) {
    const pid = raw.slice(5);
    const prop = (properties || []).find((p) => p.id === pid);
    return {
      targetScope: raw,
      targetLabel: prop ? `Property: ${prop.name}` : "All Active Users",
      audienceGroup: "renters",
      propertyId: prop?.id || "",
      propertyName: prop?.name || "",
      flatId: "",
      flatName: "",
      renterName: "",
      targetUserId: "",
    };
  }
  if (raw.startsWith("user_renter:")) {
    const uid = raw.slice(12).trim().toUpperCase();
    const user = getActiveRegisteredRenterUsers(users).find((u) => String(u.uniqueId || u.userId || "").trim().toUpperCase() === uid);
    const flat = (flats || []).find((f) => String(f.id) === String(user?.flatId || "") || String(f.uniqueId || f.renterId || "").trim().toUpperCase() === uid);
    const prop = flat ? (properties || []).find((p) => p.id === flat.propertyId) : (properties || []).find((p) => p.id === user?.propertyId);
    const scope = [prop?.name || user?.assignedProperty, flat?.flatName || user?.assignedFlat].filter(Boolean).join(" • ");
    const site2DisplayName = String(flat?.renterName || user?.name || user?.username || "").trim();
    return {
      targetScope: raw,
      targetLabel: user || flat ? `Renter: ${site2DisplayName} (${uid}${scope ? ` · ${scope}` : ""})` : `Renter (${uid})`,
      audienceGroup: "renters",
      propertyId: prop?.id || flat?.propertyId || user?.propertyId || "",
      propertyName: prop?.name || user?.assignedProperty || "",
      flatId: flat?.id || user?.flatId || "",
      flatName: flat?.flatName || user?.assignedFlat || "",
      renterName: String(flat?.renterName || user?.name || "").trim(),
      targetUserId: uid,
    };
  }
  if (raw.startsWith("user_staff:")) {
    const uid = raw.slice(11).trim().toUpperCase();
    const user = (users || []).find((u) => String(u.userId || u.uniqueId || u.id || "").trim().toUpperCase() === uid);
    const roleLbl = String(user?.role || "").toLowerCase() === "manager" ? "Manager" : "Viewer";
    return {
      targetScope: raw,
      targetLabel: user ? `${roleLbl}: ${user.name || user.username} (${uid})` : `${roleLbl} (${uid})`,
      audienceGroup: "staff",
      propertyId: "",
      propertyName: "",
      flatId: "",
      flatName: "",
      renterName: "",
      targetUserId: uid,
    };
  }
  if (raw.startsWith("flat:")) {
    const fid = raw.slice(5);
    const flat = (flats || []).find((f) => f.id === fid);
    const prop = flat ? (properties || []).find((p) => p.id === flat.propertyId) : null;
    return {
      targetScope: raw,
      targetLabel: flat ? `${prop?.name ? `${prop.name} · ` : ""}${flat.flatName}${flat.renterName ? ` (${flat.renterName})` : ""}` : "All Active Users",
      audienceGroup: "renters",
      propertyId: prop?.id || flat?.propertyId || "",
      propertyName: prop?.name || "",
      flatId: flat?.id || "",
      flatName: flat?.flatName || "",
      renterName: flat?.renterName || "",
      targetUserId: flat?.uniqueId || "",
    };
  }
  return {
    targetScope: "all_active",
    targetLabel: "All Active Users (Renters, Managers & Viewers)",
    audienceGroup: "all",
    propertyId: "",
    propertyName: "",
    flatId: "",
    flatName: "",
    renterName: "",
    targetUserId: "",
  };
}

function renderAdminControlOverlayPanel(properties, flats) {
  const ap = state.adminPanel;
  const activeTab = normalizeAdminPanelTab(ap.activeTab);
  ap.activeTab = activeTab;
  const isDark = getResolvedTheme() === "dark";
  const mediaMonthKeyForBadge = ap.mediaMonthKey || getISTMonthKey();
  const allMediaCardsForBadge = buildActiveRenterVerificationCards(
    flats,
    properties,
    ap.mediaRenterDocs || [],
    (ap.mediaGlobalByMonth || {})[mediaMonthKeyForBadge] || null,
    mediaMonthKeyForBadge,
    "",
    { users: state.users, statusFilter: "all" }
  );
  const activeMediaCount = allMediaCardsForBadge.length;
  const activeNotifCount = filterAndSortNotifications(ap.notifications || [], "all").length;
  const pendingUtrCount = countPendingUtrs(ap.utrPayments, state.users, flats, properties);
  const openTicketsCount = countActiveMaintenanceTickets(ap.tickets, state.users, flats, properties);
  const statusLookupByUid = new Map(
    allMediaCardsForBadge.map((c) => [c.renter.uniqueId, { badges: c.renter.accountBadges || [] }])
  );
  const historyMediaCount = (ap.mediaHistoryPhotos || []).filter((h) => statusLookupByUid.size === 0 || statusLookupByUid.has(String(h?.uniqueId || "").trim().toUpperCase())).length;
  const tabDefs = [
    { id: "notifications", label: "Notifications", icon: "bell", badgeBg: "bg-orange-500", ringCls: "ring-orange-500/30", count: activeNotifCount },
    { id: "media", label: "Media Verification", icon: "image", badgeBg: "bg-emerald-600", ringCls: "ring-emerald-600/30", count: activeMediaCount },
    { id: "utr", label: "UTR Verification", icon: "receipt-indian-rupee", badgeBg: "bg-blue-600", ringCls: "ring-blue-600/30", count: pendingUtrCount },
    { id: "tickets", label: "Maintenance", icon: "wrench", badgeBg: "bg-rose-600", ringCls: "ring-rose-600/30", count: openTicketsCount },
    { id: "contact", label: "Contact Info", icon: "phone", badgeBg: "bg-blue-900", ringCls: "ring-blue-900/30", count: null },
    { id: "apps", label: "Apps & Links", icon: "smartphone", badgeBg: "bg-sky-500", ringCls: "ring-sky-500/30", count: null },
  ];
  let tabContent = "";
  if (activeTab === "notifications") {
    const nd = ap.notifDraft || { title: "", message: "", target: "all_active", priority: "normal", expireDays: 0 };
    const rd = ap.reminderDraft || { title: "", description: "", target: "all_active", priority: "normal", expireDays: 0, monthKey: getISTMonthKey(), scheduleDate: getISTDateString() };
    const audFilter = ap.notifAudienceFilter || "all";
    const visibleNotifs = filterAndSortNotifications(ap.notifications || [], audFilter);
    tabContent = `
      <div class="space-y-5" data-testid="ap-panel-notifications">
        <div data-testid="ap-notif-forms-scroll" class="flex flex-nowrap overflow-x-auto snap-x snap-mandatory gap-3.5 pb-1 lg:grid lg:grid-cols-2 lg:gap-4 lg:overflow-visible lg:snap-none lg:pb-0">
          <form id="kh-ap-notif-form" class="kh-ap-card w-[88%] sm:w-[76%] shrink-0 snap-start lg:w-auto lg:shrink rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div class="space-y-3">
              <div class="flex items-center gap-2.5">
                <span class="h-8 w-8 rounded-xl bg-orange-500 kh-ap-solid-text flex items-center justify-center shadow-sm">${iconHtml("megaphone", "h-4 w-4")}</span>
                <div>
                  <h3 class="text-sm font-extrabold text-slate-900 leading-tight">Send Broadcast Notification</h3>
                  <p class="text-[11px] text-slate-500">Multi-portal live broadcast across Renters, Managers &amp; Viewers</p>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-1.5" data-testid="ap-notif-templates">
                <span class="text-[10px] font-extrabold uppercase tracking-wide text-slate-500 mr-1">Quick Templates:</span>
                ${NOTIFICATION_QUICK_TEMPLATES.map((tpl) => `<button type="button" data-ap-notif-template="${esc(tpl.id)}" data-testid="ap-notif-tpl-${esc(tpl.id)}" class="rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${isDark ? "bg-slate-800 border-slate-700 text-slate-200 hover:bg-orange-500/20 hover:border-orange-400" : "bg-orange-50 border-orange-200 text-orange-800 hover:bg-orange-100"}">${esc(tpl.label)}</button>`).join("")}
              </div>
              <div>
                <label for="kh-ap-notif-title" class="block text-xs font-bold text-slate-700 mb-1">Notification Title *</label>
                <input id="kh-ap-notif-title" type="text" required value="${esc(nd.title)}" placeholder="e.g. Water Supply Maintenance Notice" data-testid="ap-notif-title" class="w-full h-10 rounded-xl px-3.5 text-sm outline-none focus:ring-2 focus:ring-orange-400/50" />
              </div>
              <div>
                <label for="kh-ap-notif-msg" class="block text-xs font-bold text-slate-700 mb-1">Message *</label>
                <textarea id="kh-ap-notif-msg" rows="3" required placeholder="Write announcement details..." data-testid="ap-notif-message" class="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none resize-none focus:ring-2 focus:ring-orange-400/50">${esc(nd.message)}</textarea>
              </div>
              <div>
                <label for="kh-ap-notif-target" class="block text-xs font-bold text-slate-700 mb-1">Target Audience</label>
                <select id="kh-ap-notif-target" data-testid="ap-notif-target" class="w-full h-10 rounded-xl px-3 text-xs font-semibold outline-none focus:ring-2 focus:ring-orange-400/50">
                  ${buildAdminTargetOptionsHtml(properties, flats, nd.target || "all_active")}
                </select>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label for="kh-ap-notif-priority" class="block text-xs font-bold text-slate-700 mb-1">Priority</label>
                  <select id="kh-ap-notif-priority" data-testid="ap-notif-priority" class="w-full h-10 rounded-xl px-3 text-xs font-bold outline-none focus:ring-2 focus:ring-orange-400/50">
                    <option value="normal" ${(nd.priority || "normal") === "normal" ? "selected" : ""}>Normal Info (Blue)</option>
                    <option value="urgent" ${nd.priority === "urgent" ? "selected" : ""}>Urgent Alert (Red)</option>
                  </select>
                </div>
                <div>
                  <label for="kh-ap-notif-expire" class="block text-xs font-bold text-slate-700 mb-1">Auto-Expire After</label>
                  <select id="kh-ap-notif-expire" data-testid="ap-notif-expire" class="w-full h-10 rounded-xl px-3 text-xs font-bold outline-none focus:ring-2 focus:ring-orange-400/50">
                    <option value="0" ${Number(nd.expireDays || 0) === 0 ? "selected" : ""}>Never / Permanent</option>
                    <option value="3" ${Number(nd.expireDays) === 3 ? "selected" : ""}>3 Days</option>
                    <option value="7" ${Number(nd.expireDays) === 7 ? "selected" : ""}>7 Days</option>
                    <option value="30" ${Number(nd.expireDays) === 30 ? "selected" : ""}>30 Days</option>
                  </select>
                </div>
              </div>
            </div>
            <button type="submit" ${ap.notifPublishing ? "disabled" : ""} data-testid="ap-notif-send-btn" class="w-full h-10 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-60 kh-ap-solid-text text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md shadow-orange-500/25 transition cursor-pointer">
              ${iconHtml(ap.notifPublishing ? "loader-2" : "send", `h-4 w-4 ${ap.notifPublishing ? "animate-spin" : ""}`)}
              <span>${ap.notifPublishing ? "Publishing..." : "Send Notification"}</span>
            </button>
          </form>
          <form id="kh-ap-reminder-form" class="kh-ap-card w-[88%] sm:w-[76%] shrink-0 snap-start lg:w-auto lg:shrink rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div class="space-y-3">
              <div class="flex items-center gap-2.5">
                <span class="h-8 w-8 rounded-xl bg-emerald-600 kh-ap-solid-text flex items-center justify-center shadow-sm">${iconHtml("calendar-clock", "h-4 w-4")}</span>
                <div>
                  <h3 class="text-sm font-extrabold text-slate-900 leading-tight">Monthly Reminder &amp; Due Notice</h3>
                  <p class="text-[11px] text-slate-500">Schedule billing or inspection notice (future dates auto-flip to Live)</p>
                </div>
              </div>
              <div>
                <label for="kh-ap-rem-title" class="block text-xs font-bold text-slate-700 mb-1">Reminder Title *</label>
                <input id="kh-ap-rem-title" type="text" required value="${esc(rd.title || "")}" placeholder="e.g. Monthly Rent & Utility Due Notice" data-testid="ap-rem-title" class="w-full h-10 rounded-xl px-3.5 text-sm outline-none focus:ring-2 focus:ring-emerald-500/40" />
              </div>
              <div>
                <label for="kh-ap-rem-desc" class="block text-xs font-bold text-slate-700 mb-1">Reminder Description *</label>
                <textarea id="kh-ap-rem-desc" rows="3" required placeholder="e.g. Monthly rent and sub-meter utility bills are due by the 5th. Please upload payment UTR proof in the portal." data-testid="ap-rem-desc" class="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none resize-none focus:ring-2 focus:ring-emerald-500/40">${esc(rd.description)}</textarea>
              </div>
              <div>
                <label for="kh-ap-rem-target" class="block text-xs font-bold text-slate-700 mb-1">Target Audience</label>
                <select id="kh-ap-rem-target" data-testid="ap-rem-target" class="w-full h-10 rounded-xl px-3 text-xs font-semibold outline-none focus:ring-2 focus:ring-emerald-500/40">
                  ${buildAdminTargetOptionsHtml(properties, flats, rd.target || "all_active")}
                </select>
              </div>
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label for="kh-ap-rem-month" class="block text-[11px] font-bold text-slate-700 mb-1">Billing Month</label>
                  <input id="kh-ap-rem-month" type="month" value="${esc(rd.monthKey || getISTMonthKey())}" data-testid="ap-rem-month" class="w-full h-9 rounded-xl px-2.5 text-xs font-mono outline-none" />
                </div>
                <div>
                  <label for="kh-ap-rem-date" class="block text-[11px] font-bold text-slate-700 mb-1">Reminder Date</label>
                  <input id="kh-ap-rem-date" type="date" value="${esc(rd.scheduleDate || getISTDateString())}" data-testid="ap-rem-date" class="w-full h-9 rounded-xl px-2.5 text-xs font-mono outline-none" />
                </div>
                <div>
                  <label for="kh-ap-rem-priority" class="block text-[11px] font-bold text-slate-700 mb-1">Priority</label>
                  <select id="kh-ap-rem-priority" data-testid="ap-rem-priority" class="w-full h-9 rounded-xl px-2 text-xs font-bold outline-none">
                    <option value="normal" ${(rd.priority || "normal") === "normal" ? "selected" : ""}>Normal Info</option>
                    <option value="urgent" ${rd.priority === "urgent" ? "selected" : ""}>Urgent Alert</option>
                  </select>
                </div>
                <div>
                  <label for="kh-ap-rem-expire" class="block text-[11px] font-bold text-slate-700 mb-1">Auto-Expire</label>
                  <select id="kh-ap-rem-expire" data-testid="ap-rem-expire" class="w-full h-9 rounded-xl px-2 text-xs font-bold outline-none">
                    <option value="0" ${Number(rd.expireDays || 0) === 0 ? "selected" : ""}>Never</option>
                    <option value="3" ${Number(rd.expireDays) === 3 ? "selected" : ""}>3 Days</option>
                    <option value="7" ${Number(rd.expireDays) === 7 ? "selected" : ""}>7 Days</option>
                    <option value="30" ${Number(rd.expireDays) === 30 ? "selected" : ""}>30 Days</option>
                  </select>
                </div>
              </div>
            </div>
            <button type="submit" ${ap.reminderPublishing ? "disabled" : ""} data-testid="ap-rem-send-btn" class="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 kh-ap-solid-text text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 transition cursor-pointer">
              ${iconHtml(ap.reminderPublishing ? "loader-2" : "check-circle-2", `h-4 w-4 ${ap.reminderPublishing ? "animate-spin" : ""}`)}
              <span>${ap.reminderPublishing ? "Publishing..." : "Publish Reminder"}</span>
            </button>
          </form>
        </div>
        <div class="kh-ap-card rounded-2xl overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-2.5 px-5 py-3 border-b border-slate-200/80 bg-white/50">
            <div class="flex items-center gap-2 text-xs font-extrabold text-slate-800">
              ${iconHtml("bell-ring", "h-4 w-4 text-orange-500")}
              <span>Broadcasted Notifications</span>
              <span class="rounded-full bg-orange-500 kh-ap-solid-text px-2 py-0.5 text-[10px] font-extrabold">${visibleNotifs.length}</span>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <div class="inline-flex items-center gap-1 rounded-xl p-0.5 border ${isDark ? "bg-slate-900 border-slate-700" : "bg-slate-100 border-slate-200"}" role="tablist" aria-label="Filter notifications by audience">
                ${[
                  { id: "all", label: "All" },
                  { id: "renters", label: "Renters" },
                  { id: "staff", label: "Managers/Viewers" },
                ].map((af) => `<button type="button" data-ap-notif-audience-filter="${af.id}" data-testid="ap-notif-aud-${af.id}" class="h-7 px-2.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${audFilter === af.id ? "bg-orange-500 kh-ap-solid-text shadow-xs" : isDark ? "text-slate-300 hover:text-white" : "text-slate-600 hover:text-slate-900"}">${af.label}</button>`).join("")}
              </div>
              <span class="text-[11px] font-semibold text-emerald-600" data-testid="ap-notif-sync-label">Live Multi-Portal Sync</span>
            </div>
          </div>
          <div class="divide-y divide-slate-200/70 max-h-[420px] overflow-y-auto">
            ${
              visibleNotifs.length
                ? visibleNotifs
                    .map((n) => {
                      const runtimeStatus = resolveNotificationRuntimeStatus(n);
                      const isUrgent = String(n.priority || "normal").toLowerCase() === "urgent";
                      const seenCount = Math.max(Number(n.seenCount || 0), Array.isArray(n.seenBy) ? n.seenBy.length : 0);
                      return `
                        <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3 px-5 py-3.5 hover:bg-white/60 transition" data-testid="ap-notif-item-${esc(n.id)}">
                          <div class="min-w-0 space-y-1.5 flex-1">
                            <div class="flex flex-wrap items-center gap-1.5">
                              <span data-testid="ap-notif-status-${esc(n.id)}" class="inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${runtimeStatus === "Scheduled" ? "bg-indigo-600 kh-ap-solid-text" : "bg-emerald-600 kh-ap-solid-text"}">${runtimeStatus}</span>
                              <span class="inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${isUrgent ? "bg-rose-600 kh-ap-solid-text" : "bg-blue-600 kh-ap-solid-text"}">${isUrgent ? "Urgent Alert" : "Normal Info"}</span>
                              ${n.pinned ? `<span data-testid="ap-notif-pinned-${esc(n.id)}" class="inline-flex items-center gap-1 rounded-md bg-amber-500 kh-ap-solid-text px-2 py-0.5 text-[10px] font-extrabold uppercase">${iconHtml("pin", "h-2.5 w-2.5")}<span>Pinned</span></span>` : ""}
                              ${n.edited ? `<span class="inline-flex items-center rounded-md bg-slate-200 text-slate-700 px-1.5 py-0.5 text-[10px] font-bold">Edited</span>` : ""}
                              <span class="text-xs font-extrabold text-slate-900">${esc(n.title || "Portal Notice")}</span>
                              <span class="text-[11px] font-semibold text-slate-500">· ${esc(n.targetLabel || "All Active Users")}</span>
                            </div>
                            <p class="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">${esc(n.message)}</p>
                            <div class="flex flex-wrap items-center gap-2 text-[10px] font-mono text-slate-500">
                              <span>${esc(formatDisplayDateDDMMYYYY(n.scheduleDate || (n.updatedAt ? n.updatedAt.slice(0, 10) : getISTDateString())))}${n.monthKey ? ` · Month ${esc(n.monthKey)}` : ""}</span>
                              <span>· By ${esc(n.createdBy || "Admin")}</span>
                              <span class="inline-flex items-center gap-1 rounded-md bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-sans font-bold text-slate-700">${iconHtml("eye", "h-2.5 w-2.5")}<span>Seen by ${seenCount}</span></span>
                              ${n.expiresAtMs ? `<span class="text-amber-700 font-semibold">Expires ${esc(formatDisplayDateDDMMYYYY(getISTDateString(n.expiresAtMs)))}</span>` : ""}
                            </div>
                          </div>
                          <div class="flex items-center gap-1.5 shrink-0">
                            <button type="button" data-ap-pin-notif="${esc(n.id)}" data-testid="ap-pin-notif-${esc(n.id)}" title="${n.pinned ? "Unpin from top" : "Pin to top"}" class="h-8 px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${n.pinned ? "bg-amber-500 border-amber-500 kh-ap-solid-text" : isDark ? "bg-slate-800 border-slate-700 text-slate-200 hover:bg-amber-500/20" : "bg-white border-slate-200 text-slate-700 hover:bg-amber-50"}">${iconHtml("pin", "h-3 w-3")}<span class="hidden sm:inline">${n.pinned ? "Pinned" : "Pin"}</span></button>
                            <button type="button" data-ap-edit-notif="${esc(n.id)}" data-testid="ap-edit-notif-${esc(n.id)}" title="Edit notification" class="h-8 w-8 rounded-lg border inline-flex items-center justify-center transition cursor-pointer ${isDark ? "bg-slate-800 border-slate-700 text-sky-300 hover:bg-sky-500/20" : "bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-600 hover:text-white"}">${iconHtml("pencil", "h-3.5 w-3.5")}</button>
                            <button type="button" data-ap-resend-notif="${esc(n.id)}" data-testid="ap-resend-notif-${esc(n.id)}" title="Re-Send notification" class="h-8 w-8 rounded-lg border inline-flex items-center justify-center transition cursor-pointer ${isDark ? "bg-slate-800 border-slate-700 text-emerald-300 hover:bg-emerald-500/20" : "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-600 hover:text-white"}">${iconHtml("repeat", "h-3.5 w-3.5")}</button>
                            <button type="button" data-ap-delete-notif="${esc(n.id)}" data-testid="ap-delete-notif-${esc(n.id)}" title="Delete notification" aria-label="Delete notification" class="h-8 w-8 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 flex items-center justify-center transition cursor-pointer">${iconHtml("trash-2", "h-3.5 w-3.5")}</button>
                          </div>
                        </div>`;
                    })
                    .join("")
                : `<div class="py-8 px-4 text-center text-xs text-slate-500">No active broadcasts match this filter. Use either form above to send a notice.</div>`
            }
          </div>
        </div>
      </div>`;
  } else if (activeTab === "media") {
    const monthKey = ap.mediaMonthKey || getISTMonthKey();
    const monthLabel = formatMediaMonthLabel(monthKey);
    const [selYearStr, selMonthStr] = String(monthKey).split("-");
    const selYearNum = Number(selYearStr) || Number(getISTMonthKey().slice(0, 4));
    const yearOptions = [];
    for (let y = selYearNum - 2; y <= selYearNum + 3; y++) yearOptions.push(String(y));
    const globalMonthDoc = (ap.mediaGlobalByMonth || {})[monthKey] || null;
    const isGlobalActive = Boolean(globalMonthDoc?.active);
    const isHistoryView = ap.mediaView === "history";
    const mediaStatusFilter = ap.mediaStatusFilter || "all";
    const activeRenterCards = buildActiveRenterVerificationCards(
      flats,
      properties,
      ap.mediaRenterDocs || [],
      globalMonthDoc,
      monthKey,
      ap.mediaSearch || "",
      { users: state.users, statusFilter: mediaStatusFilter }
    );
    const historyGroups = groupHistoryByRenterAndMonth(
      ap.mediaHistoryPhotos || [],
      ap.mediaHistorySearch || "",
      ap.mediaHistoryCategory || "all",
      statusLookupByUid,
      ap.mediaReadingLogs || []
    );
    tabContent = `
      <div class="space-y-4" data-testid="ap-panel-media">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="inline-flex items-center gap-1.5 rounded-full bg-white/80 border border-slate-200/90 p-1 shadow-sm" role="tablist" aria-label="Media Verification Views">
            <button type="button" role="tab" aria-selected="${!isHistoryView}" data-ap-media-view="live" data-testid="mv-tab-live" class="h-9 px-4 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${!isHistoryView ? "bg-emerald-600 kh-ap-solid-text shadow-sm" : "text-slate-600 hover:text-slate-900 hover:bg-white/70"}">
              ${iconHtml("camera", "h-3.5 w-3.5")}
              <span>Live Photo</span>
            </button>
            <button type="button" role="tab" aria-selected="${isHistoryView}" data-ap-media-view="history" data-testid="mv-tab-history" class="h-9 px-4 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${isHistoryView ? "bg-slate-800 kh-ap-solid-text shadow-sm" : "text-slate-600 hover:text-slate-900 hover:bg-white/70"}">
              ${iconHtml("history", "h-3.5 w-3.5")}
              <span>History Photo</span>
              <span class="rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${isHistoryView ? "bg-white/20 kh-ap-solid-text" : "bg-slate-200 text-slate-700"}">${historyMediaCount}</span>
            </button>
          </div>
          ${!isHistoryView ? `<div class="inline-flex items-center gap-1.5 rounded-xl p-1 border ${isDark ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200"}" data-testid="mv-status-filter-bar">
            ${[
              { id: "all", label: "All" },
              { id: "pending_review", label: "Pending Review" },
              { id: "verified", label: "Verified" },
            ].map((sf) => `<button type="button" data-mv-status-filter="${sf.id}" data-testid="mv-filter-${sf.id}" class="h-8 px-3 rounded-lg text-xs font-extrabold transition cursor-pointer ${mediaStatusFilter === sf.id ? "bg-emerald-600 kh-ap-solid-text shadow-xs" : isDark ? "text-slate-300 hover:text-white" : "text-slate-600 hover:text-slate-900"}">${sf.label}</button>`).join("")}
          </div>` : ""}
        </div>
        ${
          !isHistoryView
            ? `
              <div class="kh-ap-card rounded-2xl p-3.5 flex flex-wrap items-center gap-2.5" data-testid="mv-global-controls">
                <div class="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 h-10 shadow-xs" aria-label="Select Month and Year">
                  ${iconHtml("calendar", "h-4 w-4 text-emerald-600 shrink-0")}
                  <select id="kh-mv-month-select" aria-label="Select Month" data-testid="mv-month-select" class="h-8 bg-transparent text-xs font-extrabold text-slate-900 outline-none cursor-pointer pr-1">
                    ${MEDIA_MONTH_NAMES.map((mName, idx) => {
                      const mVal = String(idx + 1).padStart(2, "0");
                      return `<option value="${mVal}" ${mVal === selMonthStr ? "selected" : ""}>${mName}</option>`;
                    }).join("")}
                  </select>
                  <span class="text-slate-300 font-bold">,</span>
                  <select id="kh-mv-year-select" aria-label="Select Year" data-testid="mv-year-select" class="h-8 bg-transparent text-xs font-mono font-extrabold text-slate-900 outline-none cursor-pointer">
                    ${yearOptions.map((y) => `<option value="${y}" ${y === String(selYearNum) ? "selected" : ""}>${y}</option>`).join("")}
                  </select>
                </div>
                <button type="button" ${isGlobalActive ? "disabled" : ""} data-mv-action="global-send" data-testid="mv-global-send-btn" class="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed kh-ap-solid-text text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm shadow-emerald-600/20 transition cursor-pointer">
                  ${iconHtml("send", "h-3.5 w-3.5")}
                  <span>${isGlobalActive ? "Request Active" : "Send Request"}</span>
                </button>
                <button type="button" data-mv-action="global-close" data-testid="mv-global-close-btn" class="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 kh-ap-solid-text text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm shadow-rose-600/20 transition cursor-pointer">
                  ${iconHtml("x-circle", "h-3.5 w-3.5")}
                  <span>Close</span>
                </button>
                <div class="relative flex-1 min-w-[200px]">
                  ${iconHtml("search", "pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400")}
                  <input id="kh-ap-media-search" type="text" value="${esc(ap.mediaSearch || "")}" placeholder="Search Active Registered Renters by Name, Flat, or Unique ID..." data-testid="mv-search-input" class="w-full h-10 rounded-xl pl-9 pr-3 text-xs outline-none" />
                </div>
                <button type="button" data-mv-action="refresh-media" title="Refresh live verification status" aria-label="Refresh" data-testid="mv-refresh-btn" class="h-10 px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 transition cursor-pointer">
                  ${iconHtml("refresh-cw", "h-3.5 w-3.5")}
                  <span>Refresh</span>
                </button>
              </div>
              <div data-testid="mv-status-banner" data-status="${isGlobalActive ? "active" : "inactive"}" class="rounded-2xl border px-4 py-3 flex items-start gap-3 ${isGlobalActive ? "bg-emerald-50 border-emerald-300 text-emerald-900" : "bg-amber-50 border-amber-300 text-amber-900"}">
                <span class="h-8 w-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${isGlobalActive ? "bg-emerald-600 kh-ap-solid-text" : "bg-amber-500 kh-ap-solid-text"}">
                  ${iconHtml(isGlobalActive ? "check-circle-2" : "alert-triangle", "h-4 w-4")}
                </span>
                <div class="text-xs leading-relaxed">
                  <div class="font-extrabold ${isGlobalActive ? "text-emerald-900" : "text-amber-900"}">${isGlobalActive ? `Active Live Camera Request — ${esc(monthLabel)}` : `Inactive Request — ${esc(monthLabel)}`}</div>
                  <p class="mt-0.5 font-medium ${isGlobalActive ? "text-emerald-800" : "text-amber-800"}">
                    ${
                      isGlobalActive
                        ? `Photo request is ACTIVE for ${esc(monthLabel)}. Showing strictly Registered &amp; Active Renters from Firebase (3-month automatic photo cleanup active).`
                        : `No active request for ${esc(monthLabel)}. Click Send Request to unlock Live Camera for Active Registered Renters.`
                    }
                  </p>
                </div>
              </div>
              <div class="space-y-4" data-testid="mv-renter-cards">
                ${
                  activeRenterCards.length
                    ? activeRenterCards
                        .map(({ renter, doc: rDoc, effective, progress }) => {
                          const statusPillCls = effective.isActive
                            ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                            : effective.source === "personal_closed"
                            ? "bg-rose-100 text-rose-800 border-rose-300"
                            : "bg-slate-100 text-slate-600 border-slate-300";
                          const statusPillText = effective.isActive ? "Camera Open" : effective.source === "personal_closed" ? "Closed" : "Inactive";
                          const progBadgeCls = progress.isVerified
                            ? "bg-emerald-100 border-emerald-300 text-emerald-800"
                            : "bg-amber-100 border-amber-300 text-amber-800";
                          return `
                            <div class="kh-ap-card rounded-2xl p-4 sm:p-5 space-y-4" data-testid="mv-renter-card-${esc(renter.uniqueId)}">
                              <div class="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/80 pb-3.5">
                                <div class="space-y-1.5 min-w-0">
                                  <div class="flex flex-wrap items-center gap-2">
                                    <h4 class="text-sm sm:text-base font-extrabold text-slate-900">${esc(renter.renterName)}</h4>
                                    <span class="rounded-lg bg-slate-100 border border-slate-300 px-2 py-0.5 text-[11px] font-mono font-bold text-slate-700">${esc(renter.uniqueId)}</span>
                                    <span class="rounded-lg bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] font-bold text-blue-800">${esc([renter.propertyName, renter.flatName].filter(Boolean).join(" • ") || "Assigned Flat")}</span>
                                    <span data-testid="mv-renter-status-${esc(renter.uniqueId)}" class="rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${statusPillCls}">${statusPillText}</span>
                                    <span data-testid="mv-progress-${esc(renter.uniqueId)}" class="rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${progBadgeCls}">${esc(progress.badgeText)}</span>
                                  </div>
                                  <div class="text-[11px] font-medium text-slate-500">Billing Cycle: <span class="font-bold text-slate-700">${esc(monthLabel)}</span> · Admin-Only Verification &amp; Reading Comparison</div>
                                </div>
                                <div class="flex flex-wrap items-center gap-2 shrink-0">
                                  <button type="button" ${effective.isActive ? "disabled" : ""} data-mv-personal-request="${esc(renter.uniqueId)}" data-testid="mv-personal-req-${esc(renter.uniqueId)}" class="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed kh-ap-solid-text text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer">
                                    ${iconHtml("send", "h-3.5 w-3.5")}
                                    <span>${effective.isActive ? "Active This Month" : "Request Month"}</span>
                                  </button>
                                  <button type="button" data-mv-personal-close="${esc(renter.uniqueId)}" data-testid="mv-personal-close-${esc(renter.uniqueId)}" class="h-9 px-3.5 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-300 text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer">
                                    ${iconHtml("ban", "h-3.5 w-3.5")}
                                    <span>Close Request</span>
                                  </button>
                                </div>
                              </div>
                              <div class="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                                ${MEDIA_VERIFICATION_CATEGORIES.map((cat) => {
                                  const slot = rDoc.slots[cat.key];
                                  const slotKey = `${renter.uniqueId}|${cat.key}`;
                                  const slotBusy = ap.mediaBusyKey === slotKey;
                                  const downloadFileName = `${renter.uniqueId}_${cat.shortLabel}_${monthKey}`;
                                  const zoomTitle = `${renter.renterName} (${renter.uniqueId}) — ${cat.slotTitle} · ${monthLabel}`;
                                  const watermarkText = formatMediaPhotoWatermark(renter, slot, monthKey);
                                  const fallbackUrl = buildDriveThumbnailFallbackUrl(slot.fileId);
                                  const prevRec = getPreviousMonthApprovedReading(ap.mediaReadingLogs || [], renter.uniqueId, cat.key, monthKey);
                                  const curLog = (ap.mediaReadingLogs || []).find((l) => l.id === buildReadingLogDocId(renter.uniqueId, cat.key, monthKey));
                                  const curReadingVal = ap.mediaReadingDrafts?.[slotKey] ?? slot.readingValue ?? curLog?.readingValue ?? "";
                                  const deltaInfo = computeMeterReadingDelta(prevRec?.readingValue, curReadingVal);
                                  const isSlotApproved = slot.status === "approved";
                                  const hasSlotImage = (slot.status === "uploaded" || isSlotApproved) && Boolean(slot.imageUrl);
                                  return `
                                    <div class="kh-ap-subcard rounded-2xl p-3 flex flex-col justify-between gap-2.5 border border-slate-200/90" data-testid="mv-slot-${esc(renter.uniqueId)}-${cat.key}">
                                      <div class="flex items-center justify-between gap-1.5">
                                        <div class="flex items-center gap-1.5 min-w-0">
                                          <span class="h-6 w-6 rounded-lg border flex items-center justify-center shrink-0 ${cat.accent}">${iconHtml(cat.icon, "h-3.5 w-3.5")}</span>
                                          <span class="text-xs font-extrabold text-slate-800 truncate">${esc(cat.slotTitle)}</span>
                                        </div>
                                        <div class="flex items-center gap-1 shrink-0">
                                          <button type="button" data-mv-toggle-na="${esc(slotKey)}" data-testid="mv-na-toggle-${esc(renter.uniqueId)}-${cat.key}" title="Toggle Not Applicable" class="rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold transition cursor-pointer ${slot.notApplicable ? "bg-slate-800 border-slate-700 kh-ap-solid-text" : isDark ? "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700" : "bg-white border-slate-300 text-slate-600 hover:bg-slate-100"}">N/A</button>
                                          ${
                                            slot.notApplicable
                                              ? `<span class="rounded-full bg-slate-200 text-slate-700 px-2 py-0.5 text-[10px] font-extrabold">N/A</span>`
                                              : isSlotApproved
                                              ? `<span data-testid="mv-verified-badge-${esc(renter.uniqueId)}-${cat.key}" class="rounded-full bg-emerald-600 kh-ap-solid-text px-2 py-0.5 text-[10px] font-extrabold">Verified</span>`
                                              : slot.status === "uploaded"
                                              ? `<span class="rounded-full bg-blue-100 border border-blue-300 px-2 py-0.5 text-[10px] font-extrabold text-blue-800">Uploaded</span>`
                                              : slot.status === "recapture_requested"
                                              ? `<span data-testid="mv-recapture-badge-${esc(renter.uniqueId)}-${cat.key}" class="rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">Rejected</span>`
                                              : `<span class="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-500">Pending</span>`
                                          }
                                        </div>
                                      </div>
                                      ${
                                        slot.notApplicable
                                          ? `<div data-testid="mv-na-slot-${esc(renter.uniqueId)}-${cat.key}" class="aspect-[4/3] w-full rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 flex flex-col items-center justify-center gap-1.5 text-center p-3">
                                              <span class="h-9 w-9 rounded-xl bg-slate-200 text-slate-600 flex items-center justify-center">${iconHtml("slash", "h-4.5 w-4.5")}</span>
                                              <span class="text-xs font-extrabold text-slate-700">Not Applicable (N/A)</span>
                                              <span class="text-[10px] text-slate-500">Excluded from this flat's verification requirement.</span>
                                            </div>`
                                          : hasSlotImage
                                          ? `
                                            <div class="relative aspect-[4/3] w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-900 group">
                                              <button type="button" data-mv-zoom-url="${esc(slot.imageUrl)}" data-mv-zoom-title="${esc(zoomTitle)}" data-mv-zoom-fileid="${esc(slot.fileId)}" data-mv-zoom-name="${esc(downloadFileName)}" data-mv-zoom-watermark="${esc(watermarkText)}" data-testid="mv-photo-thumb-${esc(renter.uniqueId)}-${cat.key}" aria-label="Zoom ${esc(cat.slotTitle)} for ${esc(renter.renterName)}" class="w-full h-full block cursor-pointer">
                                                <img src="${esc(slot.imageUrl)}" ${fallbackUrl ? `onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='${esc(fallbackUrl)}';}"` : ""} alt="${esc(cat.slotTitle)}" class="w-full h-full object-cover transition duration-200 group-hover:scale-[1.03]" />
                                                <span class="absolute inset-0 bg-slate-900/35 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center gap-1 transition">
                                                  ${iconHtml("zoom-in", "h-6 w-6 text-white")}
                                                  <span class="text-[11px] font-extrabold text-white">Zoom &amp; Pan</span>
                                                </span>
                                              </button>
                                              <div data-testid="mv-watermark-${esc(renter.uniqueId)}-${cat.key}" class="pointer-events-none absolute inset-x-0 bottom-0 bg-slate-950/75 px-2 py-1 text-[9px] font-mono font-bold text-white truncate">${esc(watermarkText)}</div>
                                            </div>
                                            <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-0.5">
                                              <button type="button" data-mv-approve="${esc(slotKey)}" data-testid="mv-approve-${esc(renter.uniqueId)}-${cat.key}" ${slotBusy ? "disabled" : ""} class="h-8 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-50 ${isSlotApproved ? "bg-emerald-600 kh-ap-solid-text" : "bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200"}">
                                                ${iconHtml("check", "h-3 w-3")}
                                                <span>${isSlotApproved ? "Verified" : "Approve"}</span>
                                              </button>
                                              <button type="button" data-mv-reject="${esc(slotKey)}" data-testid="mv-reject-${esc(renter.uniqueId)}-${cat.key}" ${slotBusy ? "disabled" : ""} class="h-8 rounded-lg bg-amber-50 hover:bg-amber-500 text-amber-800 hover:text-white border border-amber-300 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-50">
                                                ${iconHtml("rotate-ccw", "h-3 w-3")}
                                                <span>Reject</span>
                                              </button>
                                              <button type="button" data-mv-download-url="${esc(slot.imageUrl)}" data-mv-download-fileid="${esc(slot.fileId)}" data-mv-download-name="${esc(downloadFileName)}" data-testid="mv-download-${esc(renter.uniqueId)}-${cat.key}" title="Download Photo" class="h-8 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition cursor-pointer">
                                                ${iconHtml("download", "h-3 w-3")}
                                              </button>
                                              <button type="button" data-mv-delete-slot="${esc(slotKey)}" data-testid="mv-delete-${esc(renter.uniqueId)}-${cat.key}" ${slotBusy ? "disabled" : ""} title="Permanently delete photo from Drive & Firebase" class="h-8 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-50">
                                                ${iconHtml("trash-2", "h-3 w-3")}
                                              </button>
                                            </div>`
                                          : slot.status === "recapture_requested"
                                          ? `
                                            <div class="aspect-[4/3] w-full rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/70 flex flex-col items-center justify-center gap-1.5 text-center p-3">
                                              <span class="h-9 w-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">${iconHtml("camera", "h-5 w-5")}</span>
                                              <span class="text-xs font-extrabold text-amber-900">Rejected · Retake Requested</span>
                                              ${slot.rejectionReason ? `<span data-testid="mv-reject-reason-${esc(renter.uniqueId)}-${cat.key}" class="rounded-md bg-rose-100 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-800">${esc(slot.rejectionReason)}</span>` : ""}
                                              <span class="text-[10px] font-medium text-amber-700 leading-snug">Old photo deleted from Drive. Live Camera unlocked on Site 3.</span>
                                            </div>`
                                          : `
                                            <div data-testid="mv-empty-slot-${esc(renter.uniqueId)}-${cat.key}" class="aspect-[4/3] w-full rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/80 flex flex-col items-center justify-center gap-1.5 text-center p-3">
                                              <span class="h-9 w-9 rounded-xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center">${iconHtml("image-off", "h-4.5 w-4.5")}</span>
                                              <span class="text-xs font-extrabold text-slate-600">No Photo Uploaded</span>
                                              <span class="text-[10px] font-medium text-slate-400">${effective.isActive ? "Waiting for Live Camera capture on Site 3" : "Send request to unlock Live Camera"}</span>
                                            </div>`
                                      }
                                      ${
                                        !slot.notApplicable
                                          ? `<div class="rounded-xl border p-2 space-y-1.5 ${isDark ? "bg-slate-900/80 border-slate-700" : "bg-slate-50 border-slate-200"}" data-testid="mv-reading-box-${esc(renter.uniqueId)}-${cat.key}">
                                              <div class="flex items-center justify-between gap-1 text-[10px] font-bold">
                                                <span class="text-slate-500">Prev: <strong class="font-mono text-slate-800">${prevRec ? esc(prevRec.readingValue) : "—"}</strong></span>
                                                <span data-testid="mv-delta-${esc(renter.uniqueId)}-${cat.key}" class="font-mono ${deltaInfo.valid && deltaInfo.hasPrev && deltaInfo.consumedUnits !== null ? "text-emerald-600 font-extrabold" : deltaInfo.error ? "text-rose-600 font-bold" : "text-slate-400"}">${deltaInfo.valid && deltaInfo.hasPrev && deltaInfo.consumedUnits !== null ? `+${deltaInfo.consumedUnits} units` : deltaInfo.error ? esc(deltaInfo.error) : "Units: —"}</span>
                                              </div>
                                              <div class="flex items-center gap-1.5">
                                                <input type="number" step="any" min="0" value="${esc(curReadingVal)}" placeholder="Current Reading" data-mv-reading-input="${esc(slotKey)}" data-testid="mv-reading-input-${esc(renter.uniqueId)}-${cat.key}" class="flex-1 min-w-0 h-8 rounded-lg px-2 text-xs font-mono outline-none" />
                                                <button type="button" data-mv-save-reading="${esc(slotKey)}" data-testid="mv-reading-save-${esc(renter.uniqueId)}-${cat.key}" class="h-8 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 kh-ap-solid-text text-[10px] font-extrabold shrink-0 cursor-pointer">Save</button>
                                              </div>
                                            </div>`
                                          : ""
                                      }
                                    </div>`;
                                }).join("")}
                              </div>
                            </div>`;
                        })
                        .join("")
                    : `<div class="kh-ap-card rounded-2xl py-12 px-6 text-center space-y-2" data-testid="mv-empty-renters">
                        <div class="mx-auto h-12 w-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">${iconHtml("users", "h-6 w-6")}</div>
                        <div class="text-sm font-extrabold text-slate-900">${ap.mediaSearch || mediaStatusFilter !== "all" ? "No Matching Active Renters" : "No Active Registered Renters Found"}</div>
                        <p class="text-xs text-slate-500 max-w-md mx-auto">Only active registered renters from Firebase appear here. Blocked, deleted, or unregistered entries are automatically hidden.</p>
                      </div>`
                }
              </div>`
            : `
              <div class="space-y-4" data-testid="mv-history-panel">
                <div class="kh-ap-card rounded-2xl p-3.5 flex flex-wrap items-center gap-2.5">
                  <div class="relative flex-1 min-w-[200px]">
                    ${iconHtml("search", "pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400")}
                    <input id="kh-mv-history-search" type="text" value="${esc(ap.mediaHistorySearch || "")}" placeholder="Search Active Renter Name, Unique ID, or Month..." data-testid="mv-history-search" class="w-full h-10 rounded-xl pl-9 pr-3 text-xs outline-none" />
                  </div>
                  <select id="kh-mv-history-cat" aria-label="Filter by meter category" data-testid="mv-history-cat" class="h-10 rounded-xl px-3 text-xs font-bold outline-none">
                    <option value="all" ${(ap.mediaHistoryCategory || "all") === "all" ? "selected" : ""}>All Categories</option>
                    <option value="electricity" ${ap.mediaHistoryCategory === "electricity" ? "selected" : ""}>Photo 1 (Electricity Meter)</option>
                    <option value="water" ${ap.mediaHistoryCategory === "water" ? "selected" : ""}>Photo 2 (Water Meter / Bill)</option>
                    <option value="png" ${ap.mediaHistoryCategory === "png" ? "selected" : ""}>Photo 3 (PNG Gas Meter)</option>
                  </select>
                  <span class="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3 h-10 text-[11px] font-extrabold text-emerald-800">
                    ${iconHtml("shield-check", "h-3.5 w-3.5 text-emerald-600")}
                    <span>3-Month Rolling Limit · Readings Preserved</span>
                  </span>
                  <button type="button" data-mv-action="refresh-media" data-testid="mv-history-refresh-btn" class="h-10 px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 transition cursor-pointer">
                    ${iconHtml("refresh-cw", "h-3.5 w-3.5")}
                    <span>Refresh</span>
                  </button>
                </div>
                ${
                  historyGroups.length
                    ? historyGroups
                        .map((grp) => `
                          <div class="kh-ap-card rounded-2xl p-4 sm:p-5 space-y-4" data-testid="mv-history-renter-${esc(grp.uniqueId)}">
                            <div class="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 pb-3">
                              <div class="flex flex-wrap items-center gap-2">
                                <h4 class="text-sm sm:text-base font-extrabold text-slate-900">${esc(grp.renterName)}</h4>
                                <span class="rounded-lg bg-slate-100 border border-slate-300 px-2 py-0.5 text-[11px] font-mono font-bold text-slate-700">${esc(grp.uniqueId)}</span>
                                ${grp.flatName ? `<span class="rounded-lg bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] font-bold text-blue-800">${esc([grp.propertyName, grp.flatName].filter(Boolean).join(" • "))}</span>` : ""}
                              </div>
                              <div class="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold">
                                <span class="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-amber-800">Elec: ${grp.countsByCategory.electricity}/3</span>
                                <span class="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-sky-800">Water: ${grp.countsByCategory.water}/3</span>
                                <span class="rounded-full bg-orange-50 border border-orange-200 px-2.5 py-0.5 text-orange-800">PNG: ${grp.countsByCategory.png}/3</span>
                              </div>
                            </div>
                            <div class="space-y-4">
                              ${grp.months
                                .map((mGrp) => `
                                  <div class="space-y-2.5" data-testid="mv-history-month-${esc(grp.uniqueId)}-${esc(mGrp.monthKey)}">
                                    <div class="flex items-center gap-2">
                                      <span class="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 kh-ap-solid-text px-2.5 py-1 text-[11px] font-extrabold">${iconHtml("calendar", "h-3 w-3")}<span>${esc(mGrp.monthLabel)}</span></span>
                                      <span class="text-[11px] font-semibold text-slate-500">${mGrp.entries.length} saved photo${mGrp.entries.length === 1 ? "" : "s"}</span>
                                    </div>
                                    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                      ${mGrp.entries
                                        .map((entry) => {
                                          const catMeta = MEDIA_VERIFICATION_CATEGORIES.find((c) => c.key === entry.category) || MEDIA_VERIFICATION_CATEGORIES[0];
                                          const dlName = `${entry.uniqueId}_${catMeta.shortLabel}_${entry.monthKey}`;
                                          const zoomTitle = `${entry.renterName} (${entry.uniqueId}) — ${catMeta.slotTitle} · ${entry.monthLabel}`;
                                          const wm = formatMediaPhotoWatermark(entry, entry, entry.monthKey);
                                          const fbUrl = buildDriveThumbnailFallbackUrl(entry.fileId);
                                          return `
                                            <div class="kh-ap-subcard rounded-xl p-2.5 space-y-2 border border-slate-200/90" data-testid="mv-history-card-${esc(entry.id)}">
                                              <div class="flex items-center justify-between gap-2">
                                                <span class="text-[11px] font-extrabold text-slate-800 truncate">${esc(catMeta.slotTitle)}</span>
                                                <span class="text-[10px] font-mono text-slate-500 shrink-0">${esc(entry.monthKey)}</span>
                                              </div>
                                              <div class="relative aspect-[4/3] w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-900 group">
                                                <button type="button" data-mv-zoom-url="${esc(entry.imageUrl)}" data-mv-zoom-title="${esc(zoomTitle)}" data-mv-zoom-fileid="${esc(entry.fileId)}" data-mv-zoom-name="${esc(dlName)}" data-mv-zoom-watermark="${esc(wm)}" data-testid="mv-history-zoom-${esc(entry.id)}" aria-label="Zoom ${esc(catMeta.slotTitle)}" class="w-full h-full block cursor-pointer">
                                                  <img src="${esc(entry.imageUrl)}" ${fbUrl ? `onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='${esc(fbUrl)}';}"` : ""} alt="${esc(catMeta.slotTitle)}" class="w-full h-full object-cover transition duration-200 group-hover:scale-[1.03]" />
                                                  <span class="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">${iconHtml("zoom-in", "h-5 w-5 text-white")}</span>
                                                </button>
                                                <div class="pointer-events-none absolute inset-x-0 bottom-0 bg-slate-950/75 px-2 py-0.5 text-[9px] font-mono font-bold text-white truncate">${esc(wm)}</div>
                                              </div>
                                              ${entry.readingValue ? `<div class="rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-1 text-[10px] font-mono font-bold text-emerald-800 flex items-center justify-between"><span>Reading: ${esc(entry.readingValue)}</span>${entry.consumedUnits !== null && entry.consumedUnits !== undefined ? `<span>+${entry.consumedUnits} units</span>` : ""}</div>` : ""}
                                              <div class="grid grid-cols-2 gap-1.5">
                                                <button type="button" data-mv-download-url="${esc(entry.imageUrl)}" data-mv-download-fileid="${esc(entry.fileId)}" data-mv-download-name="${esc(dlName)}" data-testid="mv-history-download-${esc(entry.id)}" class="h-8 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition cursor-pointer">
                                                  ${iconHtml("download", "h-3 w-3")}
                                                  <span>Download</span>
                                                </button>
                                                <button type="button" data-mv-delete-history="${esc(entry.id)}" data-testid="mv-history-delete-${esc(entry.id)}" class="h-8 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition cursor-pointer">
                                                  ${iconHtml("trash-2", "h-3 w-3")}
                                                  <span>Delete</span>
                                                </button>
                                              </div>
                                            </div>`;
                                        })
                                        .join("")}
                                    </div>
                                  </div>`)
                                .join("")}
                            </div>
                          </div>`)
                        .join("")
                    : `<div class="kh-ap-card rounded-2xl py-12 px-6 text-center space-y-2" data-testid="mv-history-empty">
                        <div class="mx-auto h-12 w-12 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center">${iconHtml("history", "h-6 w-6")}</div>
                        <div class="text-sm font-extrabold text-slate-900">No History Photos Saved Yet</div>
                        <p class="text-xs text-slate-500 max-w-md mx-auto">Approved meter photos from active registered renters are archived here by Unique ID and Month (automatic 3-month rolling Drive cleanup keeps storage lean while numeric reading logs remain permanent).</p>
                      </div>`
                }
              </div>`
        }
      </div>`;
  } else if (activeTab === "utr") {
    const utrFilterRes = filterUtrPaymentsForActiveRegisteredRenters(ap.utrPayments || [], state.users, flats, properties, {
      statusFilter: ap.utrStatusFilter || "all",
      searchQuery: ap.utrSearch || "",
    });
    const payments = utrFilterRes.filtered;
    const utrStatusFilter = ap.utrStatusFilter || "all";
    tabContent = `
      <div class="space-y-4" data-testid="ap-panel-utr">
        <div class="kh-ap-card rounded-2xl px-4 py-3.5 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="h-9 w-9 rounded-xl bg-blue-600 kh-ap-solid-text flex items-center justify-center shadow-sm shrink-0">${iconHtml("receipt-indian-rupee", "h-4.5 w-4.5")}</span>
              <div class="min-w-0">
                <h3 class="text-xs sm:text-sm font-extrabold tracking-wide text-slate-900 uppercase truncate" data-testid="ap-utr-queue-title">PAYMENT &amp; PAYMENT PROOF QUEUE</h3>
                <p class="text-[11px] font-medium text-slate-500">Live Firebase + Drive UTR Verification · Active Registered Renters · ${utrFilterRes.counts.all} Total</p>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-2 shrink-0">
              <span data-testid="ap-utr-pending-badge" class="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 border border-amber-300 px-3 py-1.5 text-xs font-extrabold text-amber-800 shadow-2xs">
                ${iconHtml("clock", "h-3.5 w-3.5 text-amber-700")}
                <span>${utrFilterRes.counts.Pending} Pending</span>
              </span>
              <button type="button" data-ap-action="toggle-utr-create" data-testid="ap-utr-add-btn" class="h-9 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 kh-ap-solid-text text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer">
                ${iconHtml("plus", "h-3.5 w-3.5")}
                <span>${ap.utrCreateOpen ? "Close" : "Log UTR"}</span>
              </button>
              <button type="button" data-ap-action="refresh-utr" data-testid="ap-utr-refresh-btn" class="h-9 px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 transition cursor-pointer">
                ${iconHtml("refresh-cw", `h-3.5 w-3.5 ${ap.sheetLoading ? "animate-spin" : ""}`)}
                <span>Refresh</span>
              </button>
            </div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-200/70">
            <div class="relative flex-1 min-w-[200px]">
              ${iconHtml("search", "pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400")}
              <input id="kh-ap-utr-search" type="text" value="${esc(ap.utrSearch || "")}" placeholder="Search 12-digit UTR, Renter Name, Unique ID, or Flat..." data-testid="ap-utr-search" class="w-full h-9 rounded-xl pl-9 pr-3 text-xs outline-none" />
            </div>
            <div class="inline-flex flex-wrap items-center gap-1 rounded-xl p-1 border ${isDark ? "bg-slate-900 border-slate-700" : "bg-slate-100 border-slate-200"}" data-testid="ap-utr-status-tabs">
              ${[
                { id: "all", label: `All (${utrFilterRes.counts.all})` },
                { id: "Pending", label: `Pending (${utrFilterRes.counts.Pending})` },
                { id: "Approved", label: `Approved (${utrFilterRes.counts.Approved})` },
                { id: "Rejected", label: `Rejected (${utrFilterRes.counts.Rejected})` },
              ].map((st) => `<button type="button" data-utr-status-filter="${st.id}" data-testid="ap-utr-tab-${st.id.toLowerCase()}" class="h-7 px-2.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${utrStatusFilter === st.id ? "bg-blue-600 kh-ap-solid-text shadow-xs" : isDark ? "text-slate-300 hover:text-white" : "text-slate-600 hover:text-slate-900"}">${st.label}</button>`).join("")}
            </div>
          </div>
        </div>
        ${
          ap.utrCreateOpen
            ? `<form id="kh-ap-utr-form" class="kh-ap-card rounded-2xl p-4 space-y-3" data-testid="ap-utr-create-form">
                <div class="text-xs font-extrabold text-slate-900">Log Manual UTR / Cash / Bank Payment (Screenshot Optional)</div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select id="kh-ap-utr-renter-select" required data-testid="ap-utr-renter-select" class="h-10 rounded-xl px-3 text-xs font-semibold outline-none">${buildActiveRegisteredRenterOptionsHtml(properties, flats, "")}</select>
                  <select id="kh-ap-utr-mode" data-testid="ap-utr-mode-select" class="h-10 rounded-xl px-3 text-xs font-bold outline-none">
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash">Cash</option>
                  </select>
                  <input id="kh-ap-utr-amount" type="number" required min="1" step="any" placeholder="Amount (₹) *" data-testid="ap-utr-amount-input" class="h-10 rounded-xl px-3 text-xs font-mono outline-none" />
                  <input id="kh-ap-utr-number" type="text" required placeholder="12-Digit UTR / Ref Number *" data-testid="ap-utr-number-input" class="h-10 rounded-xl px-3 text-xs font-mono outline-none" />
                  <input id="kh-ap-utr-date" type="date" value="${getISTDateString()}" class="h-10 rounded-xl px-3 text-xs font-mono outline-none" />
                  <input id="kh-ap-utr-month" type="text" value="${esc(formatMediaMonthLabel(getISTMonthKey()).replace(",", ""))}" placeholder="For Receipt/Month (e.g. December 2026)" class="h-10 rounded-xl px-3 text-xs outline-none" />
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2.5">
                  <div class="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                    <label class="h-9 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                      ${iconHtml(ap.utrUploadBusy ? "loader-2" : "upload", `h-3.5 w-3.5 ${ap.utrUploadBusy ? "animate-spin" : ""}`)}
                      <span>${ap.utrUploadBusy ? "Uploading..." : ap.utrDraftProofName ? `Attached: ${ap.utrDraftProofName.slice(0, 18)}` : "Upload Proof (Optional)"}</span>
                      <input id="kh-ap-utr-proof-file" type="file" accept="image/*" class="hidden" />
                    </label>
                    <input id="kh-ap-utr-note" type="text" placeholder="Optional Proof URL or payment note" class="flex-1 min-w-[160px] h-9 rounded-xl px-3 text-xs outline-none" />
                  </div>
                  <div class="flex items-center gap-2">
                    <button type="button" data-ap-action="toggle-utr-create" class="h-9 px-4 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer">Cancel</button>
                    <button type="submit" ${ap.utrUploadBusy ? "disabled" : ""} data-testid="ap-utr-save-btn" class="h-9 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 kh-ap-solid-text text-xs font-extrabold cursor-pointer">Save Payment</button>
                  </div>
                </div>
              </form>`
            : ""
        }
        <div class="space-y-3">
          ${
            payments.length
              ? payments
                  .map((item) => {
                    const statusNorm = normalizeUtrStatus(item.status);
                    const isApproved = statusNorm === "Approved";
                    const isRejected = statusNorm === "Rejected";
                    const isBusy = ap.utrBusyId === item.id;
                    const proofInfo = resolveUtrProofImageUrl(item.proofFileId, item.proofUrl);
                    const line1Text = formatUtrCardPrimaryLine(item);
                    const line2Text = formatUtrCardSubtextLine(item);
                    const modeNorm = normalizeUtrPaymentMode(item.paymentMode);
                    const modeBadgeCls =
                      modeNorm === "Cash"
                        ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                        : modeNorm === "Bank Transfer"
                        ? "bg-indigo-100 text-indigo-800 border-indigo-300"
                        : "bg-sky-100 text-sky-800 border-sky-300";
                    return `
                      <div class="kh-ap-card rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4" data-testid="ap-utr-card-${esc(item.id)}">
                        <div class="space-y-1.5 min-w-0 flex-1">
                          <div class="flex flex-wrap items-center gap-2">
                            <div class="text-sm font-extrabold text-slate-900 leading-snug break-words" data-testid="ap-utr-line1-${esc(item.id)}">${esc(line1Text)}</div>
                            <span data-testid="ap-utr-mode-${esc(item.id)}" class="inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-extrabold shrink-0 ${modeBadgeCls}">${esc(modeNorm)}</span>
                            ${item.uniqueId ? `<span class="rounded-md bg-slate-100 border border-slate-300 px-2 py-0.5 text-[10px] font-mono font-bold text-slate-700 shrink-0">${esc(item.uniqueId)}</span>` : ""}
                            ${
                              isApproved
                                ? `<span data-testid="ap-utr-approved-${esc(item.id)}" class="inline-flex items-center gap-1 rounded-lg bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800 shrink-0">${iconHtml("check-circle-2", "h-3 w-3 text-emerald-700")}<span>Approved</span></span>`
                                : isRejected
                                ? `<span data-testid="ap-utr-rejected-${esc(item.id)}" class="inline-flex items-center gap-1 rounded-lg bg-rose-100 border border-rose-300 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-800 shrink-0">${iconHtml("x-circle", "h-3 w-3 text-rose-700")}<span>Rejected</span></span>`
                                : `<span class="inline-flex items-center rounded-lg bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 shrink-0">Pending</span>`
                            }
                            ${
                              item.isDuplicate
                                ? `<span data-testid="ap-utr-duplicate-${esc(item.id)}" class="inline-flex items-center gap-1 rounded-lg bg-rose-600 kh-ap-solid-text px-2.5 py-0.5 text-[10px] font-extrabold shrink-0">${iconHtml("alert-triangle", "h-3 w-3")}<span>Duplicate UTR Warning</span></span>`
                                : ""
                            }
                          </div>
                          <div class="flex flex-wrap items-center gap-2">
                            <div class="text-xs font-medium text-slate-600 font-mono leading-relaxed break-words" data-testid="ap-utr-line2-${esc(item.id)}">${esc(line2Text)}</div>
                            ${
                              item.utrNumber
                                ? `<button type="button" data-ap-copy-utr="${esc(item.utrNumber)}" data-testid="ap-utr-copy-${esc(item.id)}" title="Copy UTR number" class="h-6 px-2 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-[10px] font-extrabold text-slate-700 inline-flex items-center gap-1 cursor-pointer shrink-0">${iconHtml("copy", "h-3 w-3")}<span>Copy</span></button>`
                                : ""
                            }
                          </div>
                          ${
                            isRejected && item.rejectionReason
                              ? `<div class="inline-flex flex-wrap items-center gap-1.5 rounded-xl bg-rose-50 border border-rose-200 px-3 py-1 text-xs font-bold text-rose-700" data-testid="ap-utr-reject-reason-${esc(item.id)}">${iconHtml("alert-circle", "h-3.5 w-3.5 text-rose-600 shrink-0")}<span>Rejection Reason: ${esc(item.rejectionReason)}</span></div>`
                              : ""
                          }
                          ${item.notes ? `<p class="text-[11px] text-slate-500">${esc(item.notes)}</p>` : ""}
                        </div>
                        <div class="flex flex-wrap items-center gap-2 shrink-0">
                          ${
                            proofInfo.hasProof
                              ? `<button type="button" data-ap-view-utr-proof="${esc(item.id)}" data-testid="ap-utr-proof-${esc(item.id)}" class="h-9 px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer">${iconHtml("eye", "h-3.5 w-3.5 text-blue-600")}<span>Proof</span></button>`
                              : ""
                          }
                          ${
                            statusNorm === "Pending"
                              ? `<button type="button" ${isBusy || item.isDuplicateAlreadyApproved ? "disabled" : ""} data-ap-approve-utr="${esc(item.id)}" data-testid="ap-utr-approve-${esc(item.id)}" title="${item.isDuplicateAlreadyApproved ? "Blocked: This UTR number is already approved" : "Approve payment & credit receipt"}" class="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed kh-ap-solid-text text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer">${iconHtml(isBusy ? "loader-2" : "check", `h-3.5 w-3.5 ${isBusy ? "animate-spin" : ""}`)}<span>${isBusy ? "Processing..." : "Approve"}</span></button>
                                 <button type="button" ${isBusy ? "disabled" : ""} data-ap-reject-utr="${esc(item.id)}" data-testid="ap-utr-reject-${esc(item.id)}" class="h-9 px-3.5 rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-60 kh-ap-solid-text text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer">${iconHtml("x-circle", "h-3.5 w-3.5")}<span>Reject</span></button>`
                              : ""
                          }
                          ${
                            isApproved
                              ? `<button type="button" ${isBusy ? "disabled" : ""} data-ap-undo-utr="${esc(item.id)}" data-testid="ap-utr-undo-${esc(item.id)}" class="h-9 px-3.5 rounded-xl bg-amber-50 hover:bg-amber-500 text-amber-800 hover:text-white border border-amber-300 disabled:opacity-60 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer">${iconHtml(isBusy ? "loader-2" : "rotate-ccw", `h-3.5 w-3.5 ${isBusy ? "animate-spin" : ""}`)}<span>Undo / Revert</span></button>`
                              : ""
                          }
                          <button type="button" ${isBusy ? "disabled" : ""} data-ap-delete-utr="${esc(item.id)}" data-testid="ap-utr-delete-${esc(item.id)}" class="h-9 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 kh-ap-solid-text text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer">
                            ${iconHtml("trash-2", "h-3.5 w-3.5")}
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>`;
                  })
                  .join("")
              : `<div class="kh-ap-card rounded-2xl py-12 px-6 text-center space-y-2" data-testid="ap-utr-empty">
                  <div class="mx-auto h-12 w-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center">${iconHtml("receipt-indian-rupee", "h-6 w-6")}</div>
                  <div class="text-sm font-extrabold text-slate-900">No Matching UTR Payments</div>
                  <p class="text-xs text-slate-500 max-w-md mx-auto">UTR payment submissions from Active Registered Renters appear here in real time for one-click approval, duplicate checking, and receipt updates.</p>
                </div>`
          }
        </div>
      </div>`;
  } else if (activeTab === "tickets") {
    const statusFilter = ap.ticketStatusFilter || "all";
    const ticketFilterRes = filterMaintenanceTickets(ap.tickets || [], state.users, flats, properties, {
      statusFilter,
      searchQuery: ap.ticketSearch || "",
    });
    const visibleTickets = ticketFilterRes.filtered;
    const activeManagers = getActiveRegisteredManagers(state.users);
    tabContent = `
      <div class="kh-ap-card rounded-2xl overflow-hidden" data-testid="ap-panel-tickets">
        <div class="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200/80 bg-white/55">
          <div class="flex items-center gap-2.5">
            <span class="h-8 w-8 rounded-xl bg-rose-600 kh-ap-solid-text flex items-center justify-center shadow-sm">${iconHtml("wrench", "h-4 w-4")}</span>
            <div>
              <h3 class="text-sm font-extrabold text-slate-900 leading-tight">Maintenance Tickets</h3>
              <p class="text-[11px] font-semibold text-emerald-700" data-testid="ap-tickets-sync-label">${visibleTickets.length} ticket${visibleTickets.length === 1 ? "" : "s"} shown · Live Firebase Sync</p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <div class="relative min-w-[180px]">
              ${iconHtml("search", "pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400")}
              <input id="kh-ap-ticket-search" type="text" value="${esc(ap.ticketSearch || "")}" placeholder="Search issue, renter, flat, ID..." data-testid="ap-ticket-search" class="h-9 w-full rounded-xl pl-8 pr-3 text-xs outline-none" />
            </div>
            <select id="kh-ap-ticket-filter" data-testid="ap-ticket-filter" class="h-9 rounded-xl px-3 text-xs font-bold outline-none">
              <option value="all" ${statusFilter === "all" ? "selected" : ""}>All Statuses</option>
              <option value="Pending" ${statusFilter === "Pending" ? "selected" : ""}>Pending</option>
              <option value="In Progress" ${statusFilter === "In Progress" ? "selected" : ""}>In Progress</option>
              <option value="Resolved" ${statusFilter === "Resolved" ? "selected" : ""}>Resolved</option>
            </select>
            <button type="button" data-ap-action="toggle-ticket-create" data-testid="ap-ticket-add-btn" class="h-9 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 kh-ap-solid-text text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer">
              ${iconHtml("plus", "h-3.5 w-3.5")}
              <span>${ap.ticketCreateOpen ? "Close" : "Log Ticket"}</span>
            </button>
          </div>
        </div>
        ${
          ap.ticketCreateOpen
            ? `<form id="kh-ap-ticket-form" class="p-5 border-b border-slate-200/80 bg-white/50 space-y-3" data-testid="ap-ticket-create-form">
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input id="kh-ap-tkt-title" type="text" required placeholder="Issue Title (e.g. Tap Leakage) *" data-testid="ap-tkt-title-input" class="h-10 rounded-xl px-3 text-xs outline-none" />
                  <select id="kh-ap-tkt-renter-select" required data-testid="ap-tkt-renter-select" class="h-10 rounded-xl px-3 text-xs font-semibold outline-none">${buildActiveRegisteredRenterOptionsHtml(properties, flats, "")}</select>
                  <select id="kh-ap-tkt-cat" class="h-10 rounded-xl px-3 text-xs outline-none"><option value="Plumbing">Plumbing</option><option value="Electrical">Electrical</option><option value="Appliance">Appliance</option><option value="General">General</option></select>
                  <select id="kh-ap-tkt-prio" class="h-10 rounded-xl px-3 text-xs font-bold outline-none"><option value="Normal">Normal Priority</option><option value="High">High Priority</option><option value="Urgent">Urgent</option></select>
                  <input id="kh-ap-tkt-desc" type="text" placeholder="Issue details..." class="sm:col-span-2 h-10 rounded-xl px-3 text-xs outline-none" />
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <label class="h-9 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                    ${iconHtml(ap.ticketUploadBusy ? "loader-2" : "camera", `h-3.5 w-3.5 ${ap.ticketUploadBusy ? "animate-spin" : ""}`)}
                    <span>${ap.ticketUploadBusy ? "Uploading photo..." : ap.ticketDraftPhotoName ? `Photo: ${ap.ticketDraftPhotoName.slice(0, 20)}` : "Attach Issue Photo (Optional)"}</span>
                    <input id="kh-ap-tkt-photo-file" type="file" accept="image/*" class="hidden" />
                  </label>
                  <div class="flex items-center gap-2">
                    <button type="button" data-ap-action="toggle-ticket-create" class="h-9 px-4 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer">Cancel</button>
                    <button type="submit" ${ap.ticketUploadBusy ? "disabled" : ""} data-testid="ap-tkt-submit-btn" class="h-9 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 kh-ap-solid-text text-xs font-extrabold cursor-pointer">Create Ticket</button>
                  </div>
                </div>
              </form>`
            : ""
        }
        <div class="p-5">
          ${
            visibleTickets.length
              ? `<div class="space-y-3">
                  ${visibleTickets
                    .map((t) => {
                      const st = normalizeMaintenanceTicketStatus(t.status);
                      const prioLower = String(t.priority || "Normal").toLowerCase();
                      const prioCls =
                        prioLower === "urgent"
                          ? "bg-rose-600 kh-ap-solid-text border-rose-600"
                          : prioLower === "high"
                          ? "bg-amber-100 text-amber-800 border-amber-300"
                          : "bg-slate-100 text-slate-700 border-slate-300";
                      const statusBadgeCls =
                        st === "Resolved"
                          ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                          : st === "In Progress"
                          ? "bg-blue-100 text-blue-800 border-blue-300"
                          : "bg-amber-100 text-amber-800 border-amber-300";
                      const photoFallback = buildDriveThumbnailFallbackUrl(t.photoFileId);
                      return `
                        <div class="kh-ap-subcard rounded-xl p-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4" data-testid="ap-ticket-row-${esc(t.id)}">
                          <div class="flex items-start gap-3 min-w-0 flex-1">
                            ${
                              t.photoUrl
                                ? `<button type="button" data-ap-view-ticket-photo="${esc(t.id)}" data-testid="ap-ticket-photo-${esc(t.id)}" class="relative h-16 w-16 rounded-xl overflow-hidden border border-slate-300 bg-slate-900 shrink-0 group cursor-pointer" title="View Issue Photo">
                                    <img src="${esc(t.photoUrl)}" ${photoFallback ? `onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='${esc(photoFallback)}';}"` : ""} alt="Issue photo" class="w-full h-full object-cover" />
                                    <span class="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">${iconHtml("zoom-in", "h-4 w-4 text-white")}</span>
                                  </button>`
                                : ""
                            }
                            <div class="space-y-1.5 min-w-0 flex-1">
                              <div class="flex flex-wrap items-center gap-1.5">
                                <span class="text-sm font-extrabold text-slate-900">${esc(t.title || "Maintenance Request")}</span>
                                <span class="rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${prioCls}">${esc(t.priority || "Normal")}</span>
                                <span class="rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${statusBadgeCls}" data-testid="ap-ticket-status-badge-${esc(t.id)}">${esc(st)}</span>
                                <span class="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">${esc(t.category || "General")}</span>
                              </div>
                              <div class="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-600">
                                <span class="font-bold text-slate-800">${esc(t.renterName || "Renter")}</span>
                                ${t.uniqueId ? `<span class="rounded bg-slate-100 border border-slate-300 px-1.5 py-0.5 text-[10px] font-mono font-bold text-slate-700">${esc(t.uniqueId)}</span>` : ""}
                                <span>· ${esc([t.propertyName, t.flatName].filter(Boolean).join(" • ") || "Assigned Flat")}</span>
                                <span>· <span class="font-mono">${esc(formatDisplayDateDDMMYYYY(t.createdDate || ""))}</span></span>
                              </div>
                              ${t.description ? `<p class="text-xs text-slate-700 leading-relaxed">${esc(t.description)}</p>` : ""}
                              ${
                                st === "Resolved"
                                  ? `<div data-testid="ap-ticket-resolution-${esc(t.id)}" class="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] text-emerald-900 space-y-0.5">
                                      <div class="font-extrabold">Resolved · Repair Cost: ₹${formatINR(t.repairCost || 0)} · Paid By: ${esc(t.paidBy || "Owner")}</div>
                                      ${t.resolutionNotes ? `<div class="text-emerald-800">${esc(t.resolutionNotes)}</div>` : ""}
                                    </div>`
                                  : ""
                              }
                            </div>
                          </div>
                          <div class="flex flex-wrap items-center gap-2 shrink-0">
                            <select data-ap-ticket-assign="${esc(t.id)}" data-testid="ap-ticket-assign-${esc(t.id)}" aria-label="Assign manager" class="h-9 rounded-xl px-2.5 text-xs font-bold outline-none max-w-[175px]">
                              <option value="">Assign Manager...</option>
                              ${activeManagers.map((m) => `<option value="${esc(m.userId || m.id)}" ${String(t.assignedManagerId || "") === String(m.userId || m.id) ? "selected" : ""}>${esc(m.name || m.username)} (${esc(m.userId || "MGR")})</option>`).join("")}
                            </select>
                            <select data-ap-ticket-status="${esc(t.id)}" data-testid="ap-ticket-status-${esc(t.id)}" aria-label="Ticket status" class="h-9 rounded-xl px-3 text-xs font-bold outline-none">
                              <option value="Pending" ${st === "Pending" ? "selected" : ""}>Pending</option>
                              <option value="In Progress" ${st === "In Progress" ? "selected" : ""}>In Progress</option>
                              <option value="Resolved" ${st === "Resolved" ? "selected" : ""}>Resolved</option>
                            </select>
                            <button type="button" data-ap-delete-ticket="${esc(t.id)}" data-testid="ap-ticket-delete-${esc(t.id)}" title="Permanently delete ticket" aria-label="Delete ticket" class="h-9 w-9 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 flex items-center justify-center transition cursor-pointer">
                              ${iconHtml("trash-2", "h-3.5 w-3.5")}
                            </button>
                          </div>
                        </div>`;
                    })
                    .join("")}
                </div>`
              : `<div class="py-14 px-6 text-center space-y-2.5" data-testid="ap-tickets-empty">
                  <div class="mx-auto h-14 w-14 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">${iconHtml("clipboard-check", "h-7 w-7")}</div>
                  <h4 class="text-base font-extrabold text-slate-900">No Maintenance Tickets</h4>
                  <p class="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">Everything is running smoothly. Maintenance requests from Active Registered Renters sync here live from Firebase.</p>
                </div>`
          }
        </div>
      </div>`;
  } else if (activeTab === "contact") {
    const cd = ap.contactDraft || { name: "", phone: "", email: "", secondaryPhone: "", address: "" };
    tabContent = `
      <form id="kh-ap-contact-form" class="kh-ap-card rounded-2xl p-5 sm:p-6 space-y-5" data-testid="ap-panel-contact">
        <div class="flex items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
          <div class="flex items-center gap-2.5">
            <span class="h-9 w-9 rounded-xl bg-blue-900 kh-ap-solid-text flex items-center justify-center shadow-sm">${iconHtml("building-2", "h-4.5 w-4.5")}</span>
            <div>
              <h3 class="text-sm font-extrabold text-slate-900 leading-tight">Contact Info &amp; Helpdesk Settings</h3>
            </div>
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="kh-ap-contact-name" class="block text-xs font-bold text-slate-700 mb-1.5">Contact / Office Name *</label>
            <input id="kh-ap-contact-name" type="text" required value="${esc(cd.name)}" placeholder="e.g. KirayaHub Management Desk" data-testid="ap-contact-name" class="w-full h-11 rounded-xl px-3.5 text-sm outline-none focus:ring-2 focus:ring-blue-900/30" />
          </div>
          <div>
            <label for="kh-ap-contact-phone" class="block text-xs font-bold text-slate-700 mb-1.5">Primary Phone *</label>
            <input id="kh-ap-contact-phone" type="tel" inputmode="numeric" maxlength="14" autocomplete="tel" data-kh-phone-input="true" required value="${esc(formatIndianPhoneDisplay(cd.phone))}" placeholder="+91 9876543210" data-testid="ap-contact-phone" class="w-full h-11 rounded-xl px-3.5 text-sm font-mono outline-none focus:ring-2 focus:ring-blue-900/30" />
          </div>
          <div>
            <label for="kh-ap-contact-email" class="block text-xs font-bold text-slate-700 mb-1.5">Support Email</label>
            <input id="kh-ap-contact-email" type="email" value="${esc(cd.email)}" placeholder="support@kirayahub.in" data-testid="ap-contact-email" class="w-full h-11 rounded-xl px-3.5 text-sm outline-none focus:ring-2 focus:ring-blue-900/30" />
          </div>
          <div>
            <label for="kh-ap-contact-phone2" class="block text-xs font-bold text-slate-700 mb-1.5">Secondary / Emergency Phone</label>
            <input id="kh-ap-contact-phone2" type="tel" inputmode="numeric" maxlength="14" autocomplete="tel" data-kh-phone-input="true" value="${esc(formatIndianPhoneDisplay(cd.secondaryPhone))}" placeholder="+91 9123456789" data-testid="ap-contact-phone2" class="w-full h-11 rounded-xl px-3.5 text-sm font-mono outline-none focus:ring-2 focus:ring-blue-900/30" />
          </div>
          <div class="sm:col-span-2">
            <label for="kh-ap-contact-address" class="block text-xs font-bold text-slate-700 mb-1.5">Office / Property Address</label>
            <input id="kh-ap-contact-address" type="text" value="${esc(cd.address)}" placeholder="Plot No., Sector, Landmark, City, PIN" data-testid="ap-contact-address" class="w-full h-11 rounded-xl px-3.5 text-sm outline-none focus:ring-2 focus:ring-blue-900/30" />
          </div>
        </div>
        <div class="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-slate-200/80">
          <div class="flex items-center gap-2.5 sm:w-72">
            <label for="kh-ap-contact-scope" class="text-xs font-bold text-slate-600 shrink-0">Scope:</label>
            <select id="kh-ap-contact-scope" data-testid="ap-contact-scope" class="flex-1 h-10 rounded-xl px-3 text-xs font-semibold outline-none">
              <option value="all" ${ap.contactScopeKey === "all" ? "selected" : ""}>All Properties (Default)</option>
              ${properties
                .map((p) => `<option value="prop:${esc(p.id)}" ${ap.contactScopeKey === `prop:${p.id}` ? "selected" : ""}>${esc(p.name)}</option>`)
                .join("")}
            </select>
          </div>
          <button type="submit" ${ap.contactSaving ? "disabled" : ""} data-testid="ap-contact-save-btn" class="h-10 px-7 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-60 kh-ap-solid-text text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md shadow-orange-500/25 transition cursor-pointer">
            ${iconHtml("save", "h-4 w-4")}
            <span>${ap.contactSaving ? "Saving..." : "Save Contact Info"}</span>
          </button>
        </div>
      </form>`;
  } else if (activeTab === "apps") {
    const platforms = [
      {
        key: "android",
        badgeBg: "bg-emerald-100 text-emerald-700",
        btnBg: "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/25",
        btnLabel: "Open Android App Link",
        icon: "smartphone",
        data: ap.appLinks?.android || DEFAULT_APP_LINKS.android,
      },
      {
        key: "ios",
        badgeBg: "bg-sky-100 text-sky-700",
        btnBg: "bg-blue-600 hover:bg-blue-700 shadow-blue-600/25",
        btnLabel: "Open iOS / Web Portal",
        icon: "globe",
        data: ap.appLinks?.ios || DEFAULT_APP_LINKS.ios,
      },
    ];
    const pwaInfo =
      typeof window !== "undefined" &&
      window.khPwaInstall &&
      typeof window.khPwaInstall.getState === "function"
        ? window.khPwaInstall.getState()
        : { isInstalled: false, hasDeferredPrompt: false };
    const pwaInstalled = Boolean(pwaInfo.isInstalled);
    const pwaPromptReady = Boolean(pwaInfo.hasDeferredPrompt);
    tabContent = `
      <div class="space-y-5" data-testid="ap-panel-apps">
        <div class="kh-ap-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4" data-testid="ap-app-card-pwa">
          <div class="flex items-center gap-3.5 min-w-0">
            <img src="/pwa-192x192.png" alt="KirayaHub App Icon" width="48" height="48" class="h-12 w-12 rounded-2xl shrink-0 shadow-sm" />
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="text-sm font-extrabold text-slate-900">KirayaHub Admin Web App</h3>
                <span data-testid="ap-pwa-status-badge" class="rounded-md px-2 py-0.5 text-[10px] font-bold ${
                  pwaInstalled
                    ? "bg-emerald-100 text-emerald-700 border border-emerald-200"
                    : "bg-sky-100 text-sky-700 border border-sky-200"
                }">${pwaInstalled ? "Installed" : pwaPromptReady ? "One-Tap Ready" : "PWA Ready"}</span>
                <span data-testid="ap-pwa-autoupdate-badge" class="rounded-md px-2 py-0.5 text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">Auto-Updates with Site</span>
              </div>
              <p class="mt-1 text-xs text-slate-600 leading-relaxed">Install this site directly on your phone or computer — whenever you update the website, installed apps sync and update automatically.</p>
            </div>
          </div>
          ${
            pwaInstalled
              ? `<div data-testid="ap-install-pwa-installed" class="shrink-0 h-11 px-5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-extrabold inline-flex items-center justify-center gap-2">
                  ${iconHtml("check-circle-2", "h-4 w-4")}
                  <span>Installed &amp; Auto-Updating</span>
                </div>`
              : `<button type="button" data-pwa-action="install" data-testid="ap-install-pwa-btn" class="shrink-0 h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 shadow-md shadow-blue-600/25 kh-ap-solid-text text-xs font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer">
                  ${iconHtml("download", "h-4 w-4")}
                  <span>${pwaPromptReady ? "Install on Home Screen" : "Install KirayaHub App"}</span>
                </button>`
          }
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
        ${platforms
          .map((plat) => {
            const isEditing = ap.editingAppPlatform === plat.key;
            const safeUrl = normalizeAppLinkUrl(plat.data.downloadUrl);
            return `
              <div class="kh-ap-card rounded-2xl p-5 flex flex-col justify-between gap-4" data-testid="ap-app-card-${plat.key}">
                <div class="space-y-3.5">
                  <div class="flex items-start justify-between gap-3">
                    <div class="flex items-center gap-3 min-w-0">
                      <span class="h-11 w-11 rounded-2xl ${plat.badgeBg} flex items-center justify-center shrink-0 shadow-sm">${iconHtml(plat.icon, "h-5 w-5")}</span>
                      <div class="min-w-0">
                        <h3 class="text-sm font-extrabold text-slate-900 truncate">${esc(plat.data.title)}</h3>
                        <div class="flex items-center gap-2 mt-0.5">
                          <span class="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-mono font-bold text-slate-700">${esc(plat.data.version || "v1.0.0")}</span>
                          <span class="text-[11px] text-slate-500">${plat.key === "android" ? "Android Build" : "iOS & Web"}</span>
                        </div>
                      </div>
                    </div>
                    <button type="button" data-ap-edit-app="${plat.key}" data-testid="ap-edit-app-${plat.key}" title="Edit ${plat.key} app link" aria-label="Edit ${plat.key} app link" class="h-8 w-8 rounded-xl border ${isEditing ? "bg-sky-500 border-sky-500 kh-ap-solid-text" : "bg-white hover:bg-slate-100 border-slate-300 text-slate-600"} flex items-center justify-center transition cursor-pointer shrink-0">
                      ${iconHtml("pencil", "h-3.5 w-3.5")}
                    </button>
                  </div>
                  ${
                    isEditing
                      ? `<form id="kh-ap-app-form-${plat.key}" data-ap-app-form="${plat.key}" class="space-y-2.5 pt-1">
                          <div>
                            <label class="block text-[11px] font-bold text-slate-700 mb-1">App Title</label>
                            <input id="kh-ap-app-title-${plat.key}" type="text" required value="${esc(plat.data.title)}" class="w-full h-9 rounded-xl px-3 text-xs outline-none" />
                          </div>
                          <div class="grid grid-cols-2 gap-2.5">
                            <div>
                              <label class="block text-[11px] font-bold text-slate-700 mb-1">Version</label>
                              <input id="kh-ap-app-ver-${plat.key}" type="text" value="${esc(plat.data.version)}" placeholder="v1.0.0" class="w-full h-9 rounded-xl px-3 text-xs font-mono outline-none" />
                            </div>
                            <div>
                              <label class="block text-[11px] font-bold text-slate-700 mb-1">Subtitle</label>
                              <input id="kh-ap-app-sub-${plat.key}" type="text" value="${esc(plat.data.subtitle)}" class="w-full h-9 rounded-xl px-3 text-xs outline-none" />
                            </div>
                          </div>
                          <div>
                            <label class="block text-[11px] font-bold text-slate-700 mb-1">Download / Portal URL</label>
                            <input id="kh-ap-app-url-${plat.key}" type="url" value="${esc(plat.data.downloadUrl)}" placeholder="https://..." data-testid="ap-app-url-input-${plat.key}" class="w-full h-9 rounded-xl px-3 text-xs font-mono outline-none" />
                          </div>
                          <div class="flex items-center justify-end gap-2 pt-1">
                            <button type="button" data-ap-edit-app="" class="h-8 px-3.5 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer">Cancel</button>
                            <button type="submit" data-testid="ap-app-save-${plat.key}" class="h-8 px-4 rounded-xl bg-sky-500 hover:bg-sky-600 kh-ap-solid-text text-xs font-extrabold cursor-pointer">Save Link</button>
                          </div>
                        </form>`
                      : `<div class="space-y-2.5">
                          <p class="text-xs text-slate-600 leading-relaxed">${esc(plat.data.subtitle)}</p>
                          <div class="rounded-xl bg-white/75 border border-slate-200 px-3 py-2 text-[11px] font-mono text-slate-600 truncate" title="${esc(safeUrl || "No link configured yet")}">
                            ${safeUrl ? esc(safeUrl) : "No download URL configured yet — click the pencil icon to add one."}
                          </div>
                        </div>`
                  }
                </div>
                ${
                  safeUrl
                    ? `<a href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer" data-testid="ap-open-app-${plat.key}" class="w-full h-11 rounded-xl ${plat.btnBg} kh-ap-solid-text text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md transition">
                        ${iconHtml("external-link", "h-4 w-4")}
                        <span>${plat.btnLabel}</span>
                      </a>`
                    : `<button type="button" data-ap-edit-app="${plat.key}" data-testid="ap-open-app-${plat.key}" class="w-full h-11 rounded-xl ${plat.btnBg} kh-ap-solid-text text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md transition cursor-pointer">
                        ${iconHtml("link-2", "h-4 w-4")}
                        <span>Configure ${plat.key === "android" ? "Android" : "iOS / Web"} Link</span>
                      </button>`
                }
              </div>`;
          })
          .join("")}
        </div>
      </div>`;
  }
  return `
    <div role="region" aria-label="KirayaHub Admin Control Panel" data-testid="admin-control-overlay" class="kh-inline-panel-section w-full">
      <div class="kh-admin-overlay-panel kh-inline-panel-card w-full overflow-hidden">
        <div class="px-3.5 sm:px-6 py-2.5 sm:py-3 border-b border-slate-200/70 bg-white/30 shrink-0">
          <div id="kh-admin-panel-tabs-bar" class="flex items-center gap-2 overflow-x-auto pb-0.5" role="tablist" aria-label="Admin control sections">
            ${tabDefs
              .map((t) => {
                const isSel = activeTab === t.id;
                return `<button type="button" role="tab" aria-selected="${isSel}" data-ap-tab="${t.id}" data-testid="ap-tab-${t.id}" class="shrink-0 inline-flex items-center gap-1.5 rounded-2xl px-3 py-2 text-xs font-extrabold transition cursor-pointer ${isSel ? `kh-ap-tab-active ring-2 ${t.ringCls}` : "kh-ap-tab-idle"}">
                  <span class="h-6 w-6 rounded-lg ${t.badgeBg} kh-ap-solid-text flex items-center justify-center shrink-0">${iconHtml(t.icon, "h-3.5 w-3.5")}</span>
                  <span class="whitespace-nowrap">${t.label}</span>
                  ${t.count !== null ? `<span class="rounded-full ${t.badgeBg} kh-ap-solid-text px-2 py-0.5 text-[10px] font-extrabold leading-none">${t.count}</span>` : ""}
                </button>`;
              })
              .join("")}
          </div>
        </div>
        <div class="kh-inline-panel-body p-3.5 sm:p-6 pb-28 sm:pb-8">
          ${tabContent}
        </div>
      </div>
    </div>`;
}

window.renderPageMainContent = function renderAlertsPageContent() {
  const sortedProps = sortPropertiesByName(state.workspace.properties);
  return renderAdminControlOverlayPanel(sortedProps, state.workspace.flats);
};

window.onPageBootReady = function onAlertsPageBootReady() {
  loadAdminPanelSheetData("all", state.adminPanel.sheetLoadedOnce).catch(() => {});
};

window.afterPageRender = function afterAlertsPageRender() {
  const adminPanelTabsBar = document.getElementById("kh-admin-panel-tabs-bar");
  if (!adminPanelTabsBar) return;
  if (state.adminPanelTabsScrollLeft > 0) {
    adminPanelTabsBar.scrollLeft = state.adminPanelTabsScrollLeft;
  }
  let apCurrentLeft = adminPanelTabsBar.scrollLeft;
  let apTargetLeft = apCurrentLeft;
  let apRafId = null;
  const apStep = () => {
    if (!adminPanelTabsBar.isConnected) {
      apRafId = null;
      return;
    }
    const diff = apTargetLeft - apCurrentLeft;
    if (Math.abs(diff) < 0.5) {
      apCurrentLeft = apTargetLeft;
      adminPanelTabsBar.scrollLeft = apCurrentLeft;
      state.adminPanelTabsScrollLeft = adminPanelTabsBar.scrollLeft;
      apRafId = null;
      return;
    }
    apCurrentLeft += diff * 0.22;
    adminPanelTabsBar.scrollLeft = apCurrentLeft;
    state.adminPanelTabsScrollLeft = adminPanelTabsBar.scrollLeft;
    apRafId = window.requestAnimationFrame(apStep);
  };
  adminPanelTabsBar.addEventListener(
    "wheel",
    (ev) => {
      const maxScroll = adminPanelTabsBar.scrollWidth - adminPanelTabsBar.clientWidth;
      if (maxScroll <= 0) return;
      const rawDelta =
        Math.abs(ev.deltaY) >= Math.abs(ev.deltaX) && ev.deltaY !== 0
          ? ev.deltaY
          : ev.deltaX;
      if (rawDelta === 0) return;
      ev.preventDefault();
      if (apRafId === null) {
        apCurrentLeft = adminPanelTabsBar.scrollLeft;
        apTargetLeft = apCurrentLeft;
      }
      const multiplier =
        ev.deltaMode === 1 ? 32 : ev.deltaMode === 2 ? adminPanelTabsBar.clientWidth : 1;
      apTargetLeft = Math.max(0, Math.min(maxScroll, apTargetLeft + rawDelta * multiplier));
      if (apRafId === null) {
        apRafId = window.requestAnimationFrame(apStep);
      }
    },
    { passive: false }
  );
  adminPanelTabsBar.addEventListener("scroll", () => {
    if (apRafId === null) {
      apCurrentLeft = adminPanelTabsBar.scrollLeft;
      apTargetLeft = apCurrentLeft;
    }
    state.adminPanelTabsScrollLeft = adminPanelTabsBar.scrollLeft;
  });
  adminPanelTabsBar.addEventListener("pointerdown", () => {
    if (apRafId !== null) {
      window.cancelAnimationFrame(apRafId);
      apRafId = null;
    }
    apCurrentLeft = adminPanelTabsBar.scrollLeft;
    apTargetLeft = apCurrentLeft;
  });
};


