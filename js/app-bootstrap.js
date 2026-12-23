
/* ============================================================================
 * KIRAYAHUB SITE 2 — SHARED AUTHENTICATED BOOTSTRAP, MONITORS & GLOBAL EVENTS
 * ========================================================================== */
"use strict";

function wipeAllBrowserSessionAndCache() {
  persistSession(null);
  try { window.localStorage.clear(); } catch {}
  try { window.sessionStorage.clear(); } catch {}
}

function persistLandRecordsV2LocalAndSession() {
  const lfd = state.landFd;
  if (typeof saveLandRecordsV2Local === "function") {
    saveLandRecordsV2Local({
      plots: lfd.plots || [],
      receipts: lfd.receipts || [],
      formerBataidars: lfd.formerBataidars || [],
    });
  }
  if (typeof khSessionCacheWrite === "function" && typeof KH_SESSION_CACHE_KEYS !== "undefined") {
    khSessionCacheWrite(KH_SESSION_CACHE_KEYS.LAND_FD, {
      schemaVersion: "land_v2",
      landPlots: lfd.plots || [],
      landReceipts: lfd.receipts || [],
      formerBataidars: lfd.formerBataidars || [],
      fdPortfolio: lfd.fdPortfolio || [],
    });
  }
}

function clearCalcOverridesForFlat(flatId) {
  const prefix = flatId ? `${flatId}__` : "";
  if (prefix) {
    for (const store of [state.monthPrevOverrides, state.monthCalcOverrides]) {
      if (store && typeof store === "object") {
        for (const k of Object.keys(store)) {
          if (k.startsWith(prefix)) delete store[k];
        }
      }
    }
  }
  state.calcElecPrevEditable = false;
  state.calcPngPrevEditable = false;
  state.calcWaterPrevEditable = false;
}

function applyLiveWorkspace(ws) {
  const sanitized = sanitizeWorkspaceRows(ws);
  const clean = mergeWorkspacePreservingTransferFields(state.workspace, sanitized);
  clean.flats = clean.flats.map((f) => {
    const resolvedRates = getProfileFixedUtilityRates(f, loadFlatUtilityRates(f));
    return {
      ...f,
      electricityFixedRate: resolvedRates.elec,
      pngFixedRate: resolvedRates.png,
      waterFixedRate: resolvedRates.water,
    };
  });
  const deletedRhIds = state.deletedRenterHistoryIds;
  if (deletedRhIds && deletedRhIds.size > 0 && Array.isArray(clean.renterHistory)) {
    clean.renterHistory = clean.renterHistory.filter((h) => h && !deletedRhIds.has(String(h.id || "")));
  }
  const deletedBillIds = state.deletedBillIds;
  if (deletedBillIds && deletedBillIds.size > 0 && Array.isArray(clean.bills)) {
    clean.bills = clean.bills.filter((b) => b && !deletedBillIds.has(String(b.id || "")));
  }
  const deletedUidSet = state.deletedUniqueIds;
  if (deletedUidSet && deletedUidSet.size > 0) {
    if (Array.isArray(clean.usedUniqueIds)) {
      clean.usedUniqueIds = clean.usedUniqueIds.filter((uid) => {
        const s = String(uid || "").trim().toLowerCase();
        const d = normalizeUniqueId(uid);
        return !deletedUidSet.has(s) && (!d || !deletedUidSet.has(d));
      });
    }
    if (Array.isArray(clean.usedUniqueIdRecords)) {
      clean.usedUniqueIdRecords = clean.usedUniqueIdRecords.filter((r) => {
        const s = String(r?.uniqueId || "").trim().toLowerCase();
        const d = normalizeUniqueId(r?.uniqueId || "");
        return !deletedUidSet.has(s) && (!d || !deletedUidSet.has(d));
      });
    }
  }
  state.workspace = clean;
  saveWorkspaceSessionCache({ ...clean, _cachedAt: Date.now() });
  if (!state.addRenterAadhaarMatched) {
    state.addRenterUniqueId = computeNextSequentialUniqueId(clean, state.users);
  }
  const sortedProps = sortPropertiesByName(clean.properties);
  if (state.selectedPropertyId && !sortedProps.some((p) => p.id === state.selectedPropertyId)) {
    state.selectedPropertyId = null;
  }
  if (state.selectedFlatId && !clean.flats.some((f) => f.id === state.selectedFlatId) && state.currentPage !== "flat") {
    state.selectedFlatId = null;
    state.calcDraft = null;
    state.profileDraft = null;
  }
}

async function refreshWorkspaceFromSheets(silent = true) {
  if (state.sheetsSyncInFlight) return false;
  state.sheetsSyncInFlight = true;
  if (typeof window.syncTopbarLoadingBar === "function") window.syncTopbarLoadingBar();
  try {
    const res = await fetchAppsScriptWorkspace();
    if (res.ok) {
      state.lastSheetSyncMs = Date.now();
      const prevWsSnap = serializeForChangeCheck(state.workspace);
      applyLiveWorkspace(res.data);
      if (hasSerializedDataChanged(prevWsSnap, state.workspace)) {
        renderApp();
      }
      return true;
    }
    if (!silent && res.error) showToast(`Sync warning: ${res.error}`);
    return false;
  } finally {
    state.sheetsSyncInFlight = false;
    if (typeof window.syncTopbarLoadingBar === "function") window.syncTopbarLoadingBar();
  }
}

function commitWorkspace(updater, appsScriptAction, payload) {
  const next = updater(state.workspace);
  state.workspace = next;
  saveWorkspaceSessionCache(next);
  let syncPromise = Promise.resolve();
  if (appsScriptAction) {
    syncPromise = callAppsScript(appsScriptAction, payload || {}).then((res) => {
      if (!res.ok) {
        if (res.error) showToast(`Sync warning: ${res.error}`);
        refreshWorkspaceFromSheets(true);
      } else {
        state.lastSheetSyncMs = Date.now();
      }
      return res;
    });
  }
  renderApp();
  return syncPromise;
}

function resolveCurrentGlobalSearchProfile() {
  const key = state.globalSearchProfileKey;
  if (!key) return null;
  const liveMatch = getGlobalSearchDirectoryItems().find((it) => it.key === key);
  return liveMatch || state.globalSearchProfileFallback || null;
}

function resetGsLeaveReasonState() {
  state.gsLeaveReasonEditing = false;
  state.gsLeaveReasonDraft = "";
  state.gsLeaveReasonSaving = false;
  state.gsLeaveReasonError = "";
}

async function executeSaveOrDeleteRenterLeaveReason({ record, leaveReason, source = "rh" }) {
  const cleanReason = normalizeLeaveReason(leaveReason);
  const isDelete = cleanReason === "";
  const isGs = source === "gs";
  const prop = record?.propertyId
    ? state.workspace.properties.find((p) => p.id === record.propertyId) || null
    : null;
  if (isGs) {
    state.gsLeaveReasonSaving = true;
    state.gsLeaveReasonError = "";
  } else {
    state.rhLeaveReasonSaving = true;
    state.rhLeaveReasonError = "";
  }
  renderApp();
  try {
    const apiRes = await saveRenterLeaveReasonToAppsScript({
      record,
      leaveReason: cleanReason,
      prop,
    });
    const wsRes = updateRenterLeaveReasonInWorkspace({
      workspace: state.workspace,
      record,
      leaveReason: cleanReason,
    });
    if (wsRes.ok) {
      state.workspace = wsRes.nextWorkspace;
      saveWorkspaceSessionCache(state.workspace);
      if (state.rhViewingProfile) {
        if (!isGs) {
          state.rhViewingProfile = wsRes.updatedRecord;
        } else {
          state.rhViewingProfile = resolveViewingRenterProfile(state.rhViewingProfile, state.workspace);
        }
      }
      if (state.globalSearchProfileFallback) {
        const fb = state.globalSearchProfileFallback;
        const fbUid = resolveRenterRecordUniqueId(fb).toUpperCase();
        const recUid = resolveRenterRecordUniqueId(record).toUpperCase();
        if (isGs || (fb.id && fb.id === record?.id) || (fbUid && recUid && fbUid === recUid)) {
          state.globalSearchProfileFallback = { ...fb, leaveReason: cleanReason };
        }
      }
    }
    if (isGs) {
      resetGsLeaveReasonState();
    } else {
      state.rhLeaveReasonEditing = false;
      state.rhLeaveReasonDraft = "";
      state.rhLeaveReasonSaving = false;
      state.rhLeaveReasonError = "";
    }
    state.lastSheetSyncMs = Date.now();
    renderApp();
    if (isDelete) {
      showToast(apiRes.ok ? "Reason for leaving deleted & synced." : "Reason for leaving deleted locally.");
    } else {
      showToast(apiRes.ok ? "Reason for leaving saved successfully." : "Reason for leaving saved locally.");
    }
    return { ok: true };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Failed to save reason for leaving.";
    if (isGs) {
      state.gsLeaveReasonSaving = false;
      state.gsLeaveReasonError = errMsg;
    } else {
      state.rhLeaveReasonSaving = false;
      state.rhLeaveReasonError = errMsg;
    }
    renderApp();
    showToast(errMsg);
    return { ok: false, error: errMsg };
  }
}

function resetProfileFamilyFormDraft() {
  state.profileFamilyEditId = "";
  state.profileFamilyFormDraft = { name: "", relation: "", age: "", mobile: "+91 ", aadhaar: "" };
}

async function persistProfileFamilyMembers(nextMembers, successToast = "Family member details saved.") {
  if (!state.profileDraft || !state.profileDraft.flatId) {
    return { ok: false, error: "No flat selected." };
  }
  const flatId = state.profileDraft.flatId;
  const flat = state.workspace.flats.find((f) => f.id === flatId) || null;
  const prop = flat ? state.workspace.properties.find((p) => p.id === flat.propertyId) || null : null;
  if (!flat || getRenterProfileAccessState(flat).fieldsDisabled) {
    return { ok: false, error: "This flat is vacant." };
  }

  const nextTotal = computeUpdatedTotalFamilyMembers(nextMembers);
  const wsUpdate = applyFamilyMembersUpdateToWorkspace({
    workspace: state.workspace,
    flatId,
    familyMembers: nextMembers,
    totalFamilyMembers: nextTotal,
  });

  state.profileDraft.familyMembers = wsUpdate.familyMembers.map((m) => ({ ...m }));
  state.profileDraft.totalFamilyMembers = wsUpdate.totalFamilyMembers;
  state.workspace = wsUpdate.nextWorkspace;
  saveWorkspaceSessionCache(state.workspace);

  state.profileFamilySaving = true;
  renderApp();
  try {
    const apiRes = await saveFamilyMembersToAppsScript({
      flat: wsUpdate.updatedFlat || flat,
      prop,
      familyMembers: wsUpdate.familyMembers,
      totalFamilyMembers: wsUpdate.totalFamilyMembers,
    });
    state.profileFamilySaving = false;
    state.lastSheetSyncMs = Date.now();
    renderApp();
    if (apiRes.ok) {
      showToast(successToast);
    } else {
      showToast(`Saved locally. Sync warning: ${apiRes.error || "Please try again."}`);
    }
    return apiRes;
  } catch (err) {
    state.profileFamilySaving = false;
    renderApp();
    showToast(err instanceof Error ? `Saved locally. Sync error: ${err.message}` : "Saved locally. Sync failed.");
    return { ok: false, error: err instanceof Error ? err.message : "Sync failed." };
  }
}

function stopSessionMonitors() {
  khSingleDeviceSession.unsubscribe();
  const unsubKeys = [
    "unsubSession", "unsubUserBlock", "unsubRenterDocs", "unsubAdminNotifs",
    "unsubAdminMedia", "unsubAdminUtr", "unsubAdminTickets", "unsubAdminMaintExpenses",
  ];
  for (const k of unsubKeys) {
    if (state[k]) { try { state[k](); } catch {} state[k] = null; }
  }
  if (state.privateChat.unsubChatRooms) {
    try { state.privateChat.unsubChatRooms(); } catch {}
    state.privateChat.unsubChatRooms = null;
  }
  unsubscribeActivePrivateChatMessages();
  state.privateChat.open = false;
  state.privateChat.activeContactId = null;
  state.privateChat.activeRoomId = null;
  state.privateChat.activeContactSnapshot = null;
  if (state.driveIntervalHandle) {
    clearInterval(state.driveIntervalHandle);
    state.driveIntervalHandle = null;
  }
}

function triggerSessionConflictLockout(accountIdentity) {
  if (state.sessionConflict) return;
  const conflictUser = String(accountIdentity || state.session?.email || state.session?.userId || "Admin").trim();
  khSingleDeviceSession.unsubscribe();
  khSingleDeviceSession.setKickedFlag();
  stopSessionMonitors();
  state.sessionConflict = { email: conflictUser };
  state.confirmDeleteAction = null;
  state.confirmDeleteBill = null;
  renderApp();
}

function triggerLiveAccountBlockedLockout() {
  if (!state.session || state.accountBlockedModal) return;
  persistSession(null);
  state.accountBlockedModal = {
    email: state.session.email || "",
    userId: state.session.userId || state.session.id || "",
  };
  state.confirmDeleteAction = null;
  state.confirmDeleteBill = null;
  renderApp();
}

function checkActiveSessionBlockedAgainstUsers(usersList) {
  if (!state.session || state.sessionConflict) return false;
  const list = Array.isArray(usersList) ? usersList : [];
  const matched = list.find((u) => isSameUserAccount(state.session, u));
  if (matched) {
    state.sessionSeenInLiveUsers = true;
  } else if (shouldAutoLogoutDeletedSession(state.session, list, state.sessionSeenInLiveUsers)) {
    handleDeletedAccountAutoLogout("Your account was deleted. You have been signed out automatically.");
    return true;
  }
  if (matched && isUserAccountBlocked(matched)) {
    triggerLiveAccountBlockedLockout();
    return true;
  }
  return false;
}

const navHistoryRuntime = { skipNextHashChange: false, isRestoring: false };

async function handleLogout() {
  const current = state.session;
  stopSessionMonitors();
  if (current) {
    await khSingleDeviceSession.clearRemoteActiveSessionIfOwner(resolveAccountSessionIdentity(current), current.sessionToken);
  }
  await signOutFirebaseAuth();
  state.session = null;
  state.sessionConflict = null;
  khSingleDeviceSession.cleanupLocalOnly();
  wipeAllBrowserSessionAndCache();
  window.location.replace(PAGE_ROUTES.login);
}

async function handleConflictLogout() {
  stopSessionMonitors();
  khSingleDeviceSession.cleanupLocalOnly();
  await signOutFirebaseAuth();
  state.session = null;
  state.sessionConflict = null;
  window.location.replace(PAGE_ROUTES.login);
}

async function handleBlockedAccountLogout() {
  const current = state.session;
  stopSessionMonitors();
  if (current) {
    await khSingleDeviceSession.clearRemoteActiveSessionIfOwner(resolveAccountSessionIdentity(current), current.sessionToken);
  }
  await signOutFirebaseAuth();
  state.session = null;
  khSingleDeviceSession.cleanupLocalOnly();
  wipeAllBrowserSessionAndCache();
  try { window.sessionStorage.setItem("kirayahub_login_flash_error", ACCOUNT_BLOCKED_MESSAGE); } catch {}
  window.location.replace(PAGE_ROUTES.login);
}

async function handleDeletedAccountAutoLogout(reasonMsg = "") {
  if (!state.session) return;
  stopSessionMonitors();
  state.session = null;
  state.sessionSeenInLiveUsers = false;
  khSingleDeviceSession.cleanupLocalOnly();
  wipeAllBrowserSessionAndCache();
  try {
    window.sessionStorage.setItem("kirayahub_login_flash_error", String(reasonMsg || "Your account was deleted. You have been signed out automatically."));
  } catch {}
  try { await signOutFirebaseAuth(); } catch {}
  window.location.replace(PAGE_ROUTES.login);
}

async function handleChangeTheme(theme) {
  state.activeTheme = theme;
  renderApp();
  if (state.session) await saveFirebaseUserTheme(state.session.id, resolveAccountSessionIdentity(state.session), theme);
}

async function handleUpdateAdminProfile(updates, options = {}) {
  const { silentToast = false, skipRender = false } = options || {};
  if (!state.session) return { ok: false, error: "No active session." };
  const userRecord =
    state.users.find((u) => u.id === state.session.id) ||
    state.users.find((u) => isSameUserAccount(state.session, u));
  const targetId = userRecord?.id || state.session.id;
  const prevSessionIdentity = resolveAccountSessionIdentity(state.session);
  const normalizedUpdates = { ...updates };
  if (normalizedUpdates.email !== undefined) {
    const cleanedEmail = String(normalizedUpdates.email || "").trim().toLowerCase();
    if (cleanedEmail) {
      if (/\s/.test(cleanedEmail)) {
        return { ok: false, error: "Email ID cannot contain spaces." };
      }
      let liveUsers = [], emailMatches = [];
      try {
        [liveUsers, emailMatches] = await Promise.all([fetchFirebaseUsers(state.users), lookupFirebaseUserByEmail(cleanedEmail)]);
      } catch {}
      const pool = [...emailMatches, ...liveUsers, ...state.users, ...loadLocalFallback(STORAGE_KEYS.LOCAL_USERS, [])];
      if (isEmailTaken(pool, cleanedEmail, targetId)) {
        return { ok: false, error: "Email ID is already registered with another account." };
      }
    }
    normalizedUpdates.email = cleanedEmail;
  }
  if (normalizedUpdates.mobile !== undefined) normalizedUpdates.mobile = String(normalizedUpdates.mobile || "").trim();
  await updateFirebaseUser(targetId, normalizedUpdates);
  state.users = state.users.map((u) => (u.id === targetId ? { ...u, ...normalizedUpdates } : u));
  saveLocalFallback(STORAGE_KEYS.LOCAL_USERS, state.users);
  state.session = {
    ...state.session,
    name: normalizedUpdates.name || state.session.name,
    email: normalizedUpdates.email !== undefined ? normalizedUpdates.email : state.session.email || "",
    mobile: normalizedUpdates.mobile !== undefined ? normalizedUpdates.mobile : state.session.mobile || "",
  };
  persistSession(state.session);
  const nextSessionIdentity = resolveAccountSessionIdentity(state.session);
  if (prevSessionIdentity && nextSessionIdentity && prevSessionIdentity !== nextSessionIdentity) {
    await khSingleDeviceSession.migrateSessionIdentityKey(
      prevSessionIdentity,
      nextSessionIdentity,
      state.session.sessionToken,
      state.session.deviceId,
      navigator.userAgent.slice(0, 90),
      () => triggerSessionConflictLockout(state.session?.email || nextSessionIdentity)
    );
  }
  if (!silentToast) showToast("Admin profile updated successfully.");
  if (!skipRender) renderApp();
  return { ok: true };
}

async function startSessionMonitors() {
  stopSessionMonitors();
  const sess = state.session;
  if (!sess || state.sessionConflict) return;
  const sessionIdentity = resolveAccountSessionIdentity(sess);
  state.sessionSeenInLiveUsers = (state.users || []).some((u) => isSameUserAccount(sess, u));
  if (checkActiveSessionBlockedAgainstUsers(state.users)) return;
  state.unsubSession = khSingleDeviceSession.attachListener(
    sessionIdentity,
    sess.sessionToken,
    () => triggerSessionConflictLockout(state.session?.email || sessionIdentity)
  );
  state.unsubUserBlock = subscribeFirebaseUserBlockStatus(
    sess.id,
    sessionIdentity,
    (isBlockedNow) => { if (isBlockedNow && state.session && isSameUserAccount(state.session, sess)) triggerLiveAccountBlockedLockout(); },
    () => { if (state.session && isSameUserAccount(state.session, sess)) handleDeletedAccountAutoLogout("Your account was deleted. You have been signed out automatically."); }
  );
  const savedTheme = await fetchFirebaseUserTheme(sess.id, sessionIdentity);
  if (savedTheme && savedTheme !== state.activeTheme) { state.activeTheme = savedTheme; renderApp(); }
  if (!state.session || state.session.sessionToken !== sess.sessionToken || state.sessionConflict) return;
  state.unsubRenterDocs = subscribeFirestoreRenterDocuments((docs) => {
    const { flats, changed } = mergeFirestoreRenterDocsIntoFlats(state.workspace.flats, docs);
    const histRes = mergeFirestoreRenterDocsIntoHistory(state.workspace.renterHistory, docs);
    if (!changed && !histRes.changed) return;
    state.workspace = { ...state.workspace, flats, renterHistory: histRes.history };
    saveWorkspaceSessionCache(state.workspace);
    if (state.selectedFlatId && state.profileDraft) {
      const f = flats.find((x) => x.id === state.selectedFlatId);
      if (f && String(f.renterName || "").trim() && f.renterStatus !== "Vacant" && f.renterStatus !== "Left") {
        state.profileDraft.renterPhotoUrl = f.renterPhotoUrl;
        state.profileDraft.aadhaarFrontUrl = f.aadhaarFrontUrl;
        state.profileDraft.aadhaarBackUrl = f.aadhaarBackUrl;
      }
    }
    renderApp();
  });
  state.unsubAdminNotifs = subscribeFirebaseNotifications((items) => {
    const prevSnap = serializeForChangeCheck(state.adminPanel.notifications);
    state.adminPanel.notifications = items;
    if (state.currentPage === "alerts" && hasSerializedDataChanged(prevSnap, items)) renderApp();
  });
  state.unsubAdminMedia = subscribeFirebaseMediaVerification({
    onGlobalUpdate: (globalMap) => {
      const prevSnap = serializeForChangeCheck(state.adminPanel.mediaGlobalByMonth);
      state.adminPanel.mediaGlobalByMonth = globalMap;
      if (state.currentPage === "alerts" && hasSerializedDataChanged(prevSnap, globalMap)) renderApp();
    },
    onRentersUpdate: (renterDocs) => {
      const prevSnap = serializeForChangeCheck(state.adminPanel.mediaRenterDocs);
      state.adminPanel.mediaRenterDocs = renterDocs;
      if (state.currentPage === "alerts" && hasSerializedDataChanged(prevSnap, renterDocs)) renderApp();
    },
    onHistoryUpdate: (historyPhotos) => {
      const prevSnap = serializeForChangeCheck(state.adminPanel.mediaHistoryPhotos);
      state.adminPanel.mediaHistoryPhotos = historyPhotos;
      if (state.currentPage === "alerts" && hasSerializedDataChanged(prevSnap, historyPhotos)) renderApp();
    },
    onReadingLogsUpdate: (readingLogs) => {
      const prevSnap = serializeForChangeCheck(state.adminPanel.mediaReadingLogs);
      state.adminPanel.mediaReadingLogs = readingLogs;
      if (state.currentPage === "alerts" && hasSerializedDataChanged(prevSnap, readingLogs)) renderApp();
    },
  });
  state.unsubAdminUtr = subscribeFirebaseUtrPayments((fbRows) => {
    const prevSnap = serializeForChangeCheck(state.adminPanel.utrPayments);
    state.adminPanel.utrFirebaseRows = fbRows;
    state.adminPanel.utrPayments = mergeUtrPaymentsSources(state.adminPanel.utrSheetRows || [], fbRows || []);
    runUtrThreeMonthProofAutoCleanup(state.adminPanel.utrPayments).catch(() => {});
    if (state.currentPage === "alerts" && hasSerializedDataChanged(prevSnap, state.adminPanel.utrPayments)) renderApp();
  });
  state.unsubAdminTickets = subscribeFirebaseMaintenanceTickets((tickets) => {
    const prevSnap = serializeForChangeCheck(state.adminPanel.tickets);
    state.adminPanel.tickets = tickets;
    if (state.currentPage === "alerts" && hasSerializedDataChanged(prevSnap, tickets)) renderApp();
  });
  state.unsubAdminMaintExpenses = subscribeFirebaseMaintenanceExpenses((expenses) => {
    const prevSnap = serializeForChangeCheck(state.adminPanel.maintenanceExpenses);
    state.adminPanel.maintenanceExpenses = expenses;
    if (hasSerializedDataChanged(prevSnap, expenses)) renderApp();
  });
  window.__khHandleChatImgError = function handleChatImgError(imgEl) {
    if (!imgEl) return;
    let fallbacks = [];
    try { fallbacks = JSON.parse(imgEl.getAttribute("data-fallbacks") || "[]"); } catch {}
    const idx = Number(imgEl.getAttribute("data-fb-idx") || "0");
    if (Array.isArray(fallbacks) && idx < fallbacks.length) {
      const nextUrl = String(fallbacks[idx] || "").trim();
      imgEl.setAttribute("data-fb-idx", String(idx + 1));
      if (nextUrl && imgEl.getAttribute("src") !== nextUrl) { imgEl.setAttribute("src", nextUrl); return; }
      if (idx + 1 < fallbacks.length) { window.__khHandleChatImgError(imgEl); return; }
    }
    imgEl.style.display = "none";
    const host = imgEl.closest("[data-chat-zoom-msg], [data-testid='photo-zoom-viewport']");
    const loadEl = host ? host.querySelector("[data-chat-img-loading]") : null;
    if (loadEl) loadEl.remove();
    const fallbackBox = host ? host.querySelector("[data-chat-img-fallback], [data-zoom-img-fallback]") : null;
    if (fallbackBox) fallbackBox.classList.remove("hidden");
  };
  state.privateChat.unsubChatRooms = subscribeFirebasePrivateChatRooms();
  loadAdminPanelSheetData("all", true).catch(() => {});
  if (state.driveMonitorEnabled) {
    runDriveMonitorScan(false);
    state.driveIntervalHandle = setInterval(() => {
      if (state.session && state.driveMonitorEnabled) runDriveMonitorScan(false);
    }, state.driveMonitorIntervalSec * 1000);
  }
}

function updateCurrentPageUrlParam(key, val) {
  try {
    const url = new URL(window.location.href);
    if (val === null || val === undefined || String(val).trim() === "") url.searchParams.delete(key);
    else url.searchParams.set(key, String(val));
    window.history.replaceState(null, "", url.pathname + url.search);
  } catch {}
}

document.addEventListener("click", async (e) => {
  const rawTarget = e.target;
  if (!(rawTarget instanceof Element)) return;
  if (rawTarget.closest('[data-kh-loading="true"]')) { e.preventDefault(); e.stopPropagation(); return; }
  const asyncClickBtn = resolveAsyncClickActionButton(rawTarget);
  const target = asyncClickBtn || rawTarget;
  const stopClickLoading = asyncClickBtn ? startButtonLoading(asyncClickBtn) : () => {};
  try {
    if (state.sessionConflict) {
      if (target.closest('[data-action="conflict-ok"]')) await handleConflictLogout();
      return;
    }
    if (state.accountBlockedModal) {
      if (target.closest('[data-action="account-blocked-ok"]')) await handleBlockedAccountLogout();
      return;
    }
    if (state.searchOpen && !target.closest("#kh-header-search-wrap") && !target.closest('[data-action="open-search"]')) {
      state.searchOpen = false;
      renderApp();
      return;
    }
    const gsViewBtn = target.closest("[data-gs-view-profile]");
    if (gsViewBtn) {
      const key = gsViewBtn.getAttribute("data-gs-view-profile");
      const found = getGlobalSearchDirectoryItems().find((it) => it.key === key) || null;
      if (found) {
        state.globalSearchProfileKey = found.key;
        state.globalSearchProfileFallback = found;
        resetGsLeaveReasonState();
        state.searchOpen = false;
        renderApp();
      }
      return;
    }
    const tabBtn = target.closest("[data-flat-tab]");
    if (tabBtn) {
      const nextTab = tabBtn.getAttribute("data-flat-tab");
      if (nextTab === "graph" && state.flatActiveTab !== "graph") {
        state.graphYear = "latest";
        state.graphSelectedId = null;
      }
      state.flatActiveTab = nextTab;
      updateCurrentPageUrlParam("tab", state.flatActiveTab);
      renderApp();
      return;
    }
    const histPageBtn = target.closest("[data-history-page]");
    if (histPageBtn) {
      const dir = histPageBtn.getAttribute("data-history-page");
      state.historyPage = dir === "prev" ? Math.max(1, (Number(state.historyPage) || 1) - 1) : (Number(state.historyPage) || 1) + 1;
      renderApp();
      return;
    }
    const chatContactBtn = target.closest("[data-chat-open-contact]");
    if (chatContactBtn) {
      const cid = chatContactBtn.getAttribute("data-chat-open-contact");
      if (cid) openPrivateChatConversation(cid);
      return;
    }
    const chatCopyBtn = target.closest("[data-chat-copy-msg]");
    if (chatCopyBtn) {
      const mid = chatCopyBtn.getAttribute("data-chat-copy-msg") || "";
      const roomId = state.privateChat.activeRoomId || "";
      const msg = (state.privateChat.messagesByRoom[roomId] || []).find((m) => m.id === mid);
      if (msg?.text) {
        try {
          if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(msg.text);
          else {
            const ta = document.createElement("textarea");
            ta.value = msg.text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            ta.remove();
          }
          showToast("Message copied to clipboard.");
        } catch { showToast("Unable to copy message."); }
      }
      return;
    }
    const chatDelMsgBtn = target.closest("[data-chat-delete-msg]");
    if (chatDelMsgBtn) {
      const mid = chatDelMsgBtn.getAttribute("data-chat-delete-msg") || "";
      const roomId = state.privateChat.activeRoomId || "";
      if (roomId && mid) await deletePrivateChatMessageForEveryone(roomId, mid);
      return;
    }
    const chatZoomMsgBtn = target.closest("[data-chat-zoom-msg]");
    if (chatZoomMsgBtn) {
      const mid = chatZoomMsgBtn.getAttribute("data-chat-zoom-msg") || "";
      const idx = Number(chatZoomMsgBtn.getAttribute("data-chat-zoom-idx") || "0");
      const roomId = state.privateChat.activeRoomId || "";
      const rawMsg = (state.privateChat.messagesByRoom[roomId] || []).find((m) => m.id === mid);
      const msg = rawMsg ? normalizePrivateChatMessage(rawMsg.id, rawMsg, roomId) : null;
      const picked = msg && Array.isArray(msg.attachments) && msg.attachments[idx] ? msg.attachments[idx] : null;
      const zoomUrl = picked?.url || msg?.attachmentUrl || "";
      if (zoomUrl) {
        state.profileZoomPhoto = {
          url: zoomUrl,
          fileId: picked?.fileId || msg.attachmentFileId || extractGoogleDriveFileId(zoomUrl) || "",
          title: picked?.name || msg.attachmentName || "Chat Attachment",
          subtitle: msg.senderName ? `Sent by ${msg.senderName}` : "",
          downloadName: picked?.name || msg.attachmentName || `Chat_Attachment_${msg.id}`,
          scale: 1, panX: 0, panY: 0,
        };
        renderApp();
      }
      return;
    }
    const chatActionBtn = target.closest("[data-chat-action]");
    if (chatActionBtn) {
      const chatAct = chatActionBtn.getAttribute("data-chat-action");
      if (chatAct === "close-chat") {
        state.privateChat.open = false;
        state.privateChat.confirmClearOpen = false;
        unsubscribeActivePrivateChatMessages();
        renderApp();
      } else if (chatAct === "back-to-directory") {
        state.privateChat.activeContactId = null;
        state.privateChat.activeRoomId = null;
        state.privateChat.activeContactSnapshot = null;
        state.privateChat.confirmClearOpen = false;
        state.privateChat.draftText = "";
        state.privateChat.messageLimit = 40;
        unsubscribeActivePrivateChatMessages();
        renderPrivateChatWidget();
      } else if (chatAct === "clear-search") {
        state.privateChat.searchQuery = "";
        renderPrivateChatWidget();
        document.getElementById("kh-chat-search-input")?.focus();
      } else if (chatAct === "toggle-broadcast") {
        state.privateChat.broadcastOpen = !state.privateChat.broadcastOpen;
        renderPrivateChatWidget();
        if (state.privateChat.broadcastOpen) document.getElementById("kh-chat-broadcast-input")?.focus();
      } else if (chatAct === "send-broadcast") {
        const bInp = document.getElementById("kh-chat-broadcast-input");
        const text = String(bInp && "value" in bInp ? bInp.value : state.privateChat.broadcastText || "").trim();
        if (!text) { showToast("Please enter a notice message to broadcast."); return; }
        await broadcastPrivateChatNoticeToActiveRenters(text);
      } else if (chatAct === "trigger-attach") {
        document.getElementById("kh-chat-attach-input")?.click();
      } else if (chatAct === "load-older") {
        state.privateChat.messageLimit = (Number(state.privateChat.messageLimit) || 40) + 40;
        renderPrivateChatWidget({ scrollFeedToBottom: false });
      } else if (chatAct === "prompt-clear-chat") {
        state.privateChat.confirmClearOpen = !state.privateChat.confirmClearOpen;
        renderPrivateChatWidget({ preserveFocus: true });
      } else if (chatAct === "cancel-clear-chat") {
        state.privateChat.confirmClearOpen = false;
        renderPrivateChatWidget({ preserveFocus: true });
      } else if (chatAct === "confirm-clear-chat") {
        await clearActivePrivateChatHistory();
      }
      return;
    }
    const navBtn = target.closest("[data-nav]");
    if (navBtn) {
      const navKey = navBtn.getAttribute("data-nav");
      if (navKey === "chat") {
        state.privateChat.open = !state.privateChat.open;
        state.privateChat.confirmClearOpen = false;
        if (!state.privateChat.open) unsubscribeActivePrivateChatMessages();
        else if (state.privateChat.activeRoomId) subscribeFirebasePrivateChatMessages(state.privateChat.activeRoomId);
        renderApp();
        renderPrivateChatWidget({ scrollFeedToBottom: Boolean(state.privateChat.activeRoomId) });
      } else if (navKey === "home") {
        if (state.currentPage === "home") { state.searchQuery = ""; state.searchOpen = false; renderApp(); }
        else navigateToPage("home");
      } else if (navKey === "land") {
        if (state.currentPage !== "land") navigateToPage("land");
      } else if (navKey === "alerts") {
        if (state.adminPanel) state.adminPanel.activeTab = "notifications";
        if (typeof persistNavStateToBrowser === "function") persistNavStateToBrowser();
        if (state.currentPage !== "alerts") {
          navigateToPage("alerts", { tab: "notifications" });
        } else {
          if (typeof updateCurrentPageUrlParam === "function") updateCurrentPageUrlParam("tab", "notifications");
          renderApp();
        }
      } else if (navKey === "profile") {
        if (state.currentPage === "profile") {
          if (typeof applyProfileBackNavigation === "function") applyProfileBackNavigation(state);
          updateCurrentPageUrlParam("sub", "");
          renderApp();
        } else {
          navigateToPage("profile");
        }
      }
      return;
    }
    const lfdTabBtn = target.closest("[data-lfd-tab]");
    if (lfdTabBtn) {
      state.landFd.activeTab = lfdTabBtn.getAttribute("data-lfd-tab") === "fd" ? "fd" : "land";
      updateCurrentPageUrlParam("tab", state.landFd.activeTab);
      renderApp();
      return;
    }
    const lfdOpenPlotBtn = target.closest("[data-lfd-open-plot]");
    if (lfdOpenPlotBtn) {
      const pid = lfdOpenPlotBtn.getAttribute("data-lfd-open-plot");
      const plot = (state.landFd.plots || []).find((p) => p.id === pid);
      if (plot) {
        const bat = plot.currentBataidar && plot.currentBataidar.name ? plot.currentBataidar : null;
        const defaultBill = bat
          ? roundMoney2((Number(plot.areaDecimal) || 0) * (Number(bat.ratePerDecimal) || 0))
          : "";
        state.landFd.activeTab = "land";
        state.landFd.landView = "detail";
        state.landFd.selectedPlotId = plot.id;
        state.landFd.plotEditMode = false;
        state.landFd.plotEditDraft = null;
        state.landFd.bataidarFormOpen = false;
        state.landFd.bataidarEditMode = false;
        state.landFd.editingReceiptId = "";
        state.landFd.receiptEditDraft = null;
        state.landFd.billDraft = createDefaultLandBillDraft(defaultBill > 0 ? defaultBill : "");
        renderApp();
      }
      return;
    }
    const lfdDelPlotBtn = target.closest("[data-lfd-delete-plot]");
    if (lfdDelPlotBtn) {
      const plot = (state.landFd.plots || []).find((p) => p.id === lfdDelPlotBtn.getAttribute("data-lfd-delete-plot"));
      if (plot) {
        openDeleteConfirmModal({
          kind: "land_plot_v2",
          title: "Delete Land Plot?",
          detail: "This plot and all of its saved receipts will be permanently deleted.",
          plotId: plot.id,
          summaryRows: [
            { label: "Location Nickname", value: plot.locationNickname || "-" },
            { label: "Plot Owner", value: plot.ownerName || "-" },
            { label: "Area", value: `${roundMoney2(plot.areaDecimal)} Decimal` },
          ],
        });
      }
      return;
    }
    const lfdPeriodModeBtn = target.closest("[data-lfd-period-mode]");
    if (lfdPeriodModeBtn) {
      const nextMode = lfdPeriodModeBtn.getAttribute("data-lfd-period-mode") === "custom" ? "custom" : "year";
      if (state.landFd.billDraft) state.landFd.billDraft.periodMode = nextMode;
      renderApp();
      return;
    }
    const lfdEditReceiptBtn = target.closest("[data-lfd-edit-receipt]");
    if (lfdEditReceiptBtn) {
      const rec = (state.landFd.receipts || []).find((r) => r.id === lfdEditReceiptBtn.getAttribute("data-lfd-edit-receipt"));
      if (rec) {
        state.landFd.editingReceiptId = rec.id;
        state.landFd.receiptEditDraft = {
          periodLabel: rec.periodLabel || "",
          paymentDate: rec.paymentDate || getISTDateString(),
          paymentMode: rec.paymentMode || "Cash",
          paymentStatus: rec.paymentStatus || "Paid",
          amountPaid: String(rec.amountPaid ?? 0),
        };
        renderApp();
      }
      return;
    }
    const lfdToggleFormerBtn = target.closest("[data-lfd-toggle-former]");
    if (lfdToggleFormerBtn) {
      const fid = lfdToggleFormerBtn.getAttribute("data-lfd-toggle-former");
      if (fid) {
        const cur = Array.isArray(state.landFd.expandedFormerIds) ? state.landFd.expandedFormerIds : [];
        state.landFd.expandedFormerIds = cur.includes(fid) ? cur.filter((x) => x !== fid) : [...cur, fid];
        renderApp();
      }
      return;
    }
    const fdSubBtn = target.closest("[data-fd-subtab]");
    if (fdSubBtn) { state.landFd.fdSubTab = fdSubBtn.getAttribute("data-fd-subtab") || "calculator"; renderApp(); return; }
    const fdCatBtn = target.closest("[data-fd-filter-cat]");
    if (fdCatBtn) { state.landFd.historyCategoryFilter = fdCatBtn.getAttribute("data-fd-filter-cat") || "all"; renderApp(); return; }
    const fdPlaceBtn = target.closest("[data-fd-select-place]");
    if (fdPlaceBtn) {
      const placeName = fdPlaceBtn.getAttribute("data-fd-select-place") || "";
      if (placeName) { state.landFd.fdDraft.sourcePlace = placeName; renderApp(); }
      return;
    }
    const fdEditBtn = target.closest("[data-fd-edit-entry]");
    if (fdEditBtn) {
      const entry = (state.landFd.fdPortfolio || []).find((x) => x.id === fdEditBtn.getAttribute("data-fd-edit-entry"));
      if (entry) {
        state.landFd.activeTab = "fd"; state.landFd.fdSubTab = "calculator"; state.landFd.editingFdId = entry.id;
        state.landFd.fdDraft = {
          sourcePlace: entry.sourcePlace || "General / Combined Pool", utilizationCategory: entry.utilizationCategory || "Saving / Fixed Deposit (FD)",
          purpose: entry.purpose || "", initialAmount: String(entry.initialAmount || ""), startDate: entry.startDate || getISTDateString(),
          interestRate: String(entry.interestRate || ""), tenureYears: String(entry.tenureYears || ""), projectedMaturity: String(entry.projectedMaturity || ""), maturityManual: true, notes: entry.notes || "",
        };
        renderApp();
      }
      return;
    }
    const fdDelBtn = target.closest("[data-fd-delete-entry]");
    if (fdDelBtn) {
      const entry = (state.landFd.fdPortfolio || []).find((x) => x.id === fdDelBtn.getAttribute("data-fd-delete-entry"));
      if (entry) openDeleteConfirmModal({ kind: "fd_entry", title: "Delete FD / Portfolio Entry?", detail: "This entry will be permanently deleted from your FD & Portfolio records.", entryId: entry.id, summaryRows: [{ label: "Purpose", value: entry.purpose || "-" }, { label: "Amount", value: `₹${formatINR(entry.initialAmount)}`, highlight: true }] });
      return;
    }
    const lfdActBtn = target.closest("[data-lfd-action]");
    if (lfdActBtn) {
      const act = lfdActBtn.getAttribute("data-lfd-action");
      if (act === "sync-sheets") { await loadLandAndFdData(false); showToast("Land Records & FD Portfolio synced successfully."); }
      else if (act === "open-create-plot") {
        state.landFd.activeTab = "land";
        state.landFd.landView = "create";
        state.landFd.createPlotDraft = createDefaultCreatePlotDraft();
        renderApp();
      } else if (act === "open-archive") {
        state.landFd.activeTab = "land";
        state.landFd.landView = "archive";
        renderApp();
      } else if (act === "back-dashboard") {
        state.landFd.landView = "dashboard";
        state.landFd.selectedPlotId = "";
        state.landFd.plotEditMode = false;
        state.landFd.plotEditDraft = null;
        state.landFd.bataidarFormOpen = false;
        state.landFd.bataidarEditMode = false;
        state.landFd.editingReceiptId = "";
        state.landFd.receiptEditDraft = null;
        renderApp();
      } else if (act === "toggle-plot-edit") {
        const plot = (state.landFd.plots || []).find((p) => p.id === state.landFd.selectedPlotId);
        if (plot) {
          state.landFd.plotEditDraft = {
            ownerName: plot.ownerName || "",
            location: plot.location || "",
            locationNickname: plot.locationNickname || "",
            areaDecimal: String(plot.areaDecimal || ""),
            oldKhataNo: plot.oldKhataNo || "",
            oldKhesraNo: plot.oldKhesraNo || "",
            newKhataNo: plot.newKhataNo || "",
            newKhesraNo: plot.newKhesraNo || "",
          };
          state.landFd.plotEditMode = true;
          renderApp();
        }
      } else if (act === "cancel-plot-edit") {
        state.landFd.plotEditMode = false;
        state.landFd.plotEditDraft = null;
        renderApp();
      } else if (act === "open-add-bataidar") {
        state.landFd.bataidarFormOpen = true;
        state.landFd.bataidarEditMode = false;
        state.landFd.bataidarDraft = createDefaultBataidarDraft();
        renderApp();
      } else if (act === "cancel-add-bataidar") {
        state.landFd.bataidarFormOpen = false;
        state.landFd.bataidarDraft = createDefaultBataidarDraft();
        renderApp();
      } else if (act === "toggle-bataidar-edit") {
        const plot = (state.landFd.plots || []).find((p) => p.id === state.landFd.selectedPlotId);
        const bat = plot?.currentBataidar;
        if (bat) {
          state.landFd.bataidarDraft = {
            name: bat.name || "",
            aadhaar: bat.aadhaar || "",
            mobile: bat.mobile || "",
            address: bat.address || "",
            ratePerDecimal: String(bat.ratePerDecimal ?? ""),
            notes: bat.notes || "",
          };
          state.landFd.bataidarEditMode = true;
          renderApp();
        }
      } else if (act === "cancel-bataidar-edit") {
        state.landFd.bataidarEditMode = false;
        renderApp();
      } else if (act === "remove-bataidar") {
        const plot = (state.landFd.plots || []).find((p) => p.id === state.landFd.selectedPlotId);
        const bat = plot?.currentBataidar;
        if (plot && bat) {
          openDeleteConfirmModal({
            kind: "remove_bataidar",
            title: "Remove & Archive Current Bataidar?",
            detail: "This Bataidar's full profile, rate history, total paid, and remaining balance will be moved to Former Bataidars.",
            plotId: plot.id,
            summaryRows: [
              { label: "Bataidar", value: bat.name || "-" },
              { label: "Plot", value: plot.locationNickname || plot.location || "-" },
              { label: "Current Rate", value: `₹${formatINR(bat.ratePerDecimal || 0)} / Decimal` },
            ],
          });
        }
      } else if (act === "cancel-receipt-edit") {
        state.landFd.editingReceiptId = "";
        state.landFd.receiptEditDraft = null;
        renderApp();
      } else if (act === "reset-fd-edit") { state.landFd.editingFdId = ""; state.landFd.fdDraft = createDefaultFdDraft(); renderApp(); }
      else if (act === "toggle-show-all-places") { state.landFd.showAllPlaces = !state.landFd.showAllPlaces; renderApp(); }
      return;
    }
    const apTabBtn = target.closest("[data-ap-tab]");
    if (apTabBtn) {
      const nextTab = normalizeAdminPanelTab(apTabBtn.getAttribute("data-ap-tab"));
      state.adminPanel.activeTab = nextTab;
      updateCurrentPageUrlParam("tab", nextTab);
      if (nextTab === "contact") {
        syncContactDraftForScope(state.adminPanel.contactScopeKey);
        renderApp();
        loadAdminPanelSheetData("contact", (state.adminPanel.contactSettings || []).length > 0).catch(() => {});
      } else if (nextTab === "utr" && !state.adminPanel.sheetLoadedOnce) {
        renderApp();
        loadAdminPanelSheetData("utr", false).catch(() => {});
      } else renderApp();
      return;
    }
    const apMediaViewBtn = target.closest("[data-ap-media-view]");
    if (apMediaViewBtn) { state.adminPanel.mediaView = apMediaViewBtn.getAttribute("data-ap-media-view") === "history" ? "history" : "live"; renderApp(); return; }
    const mvStatusFilterBtn = target.closest("[data-mv-status-filter]");
    if (mvStatusFilterBtn) { state.adminPanel.mediaStatusFilter = mvStatusFilterBtn.getAttribute("data-mv-status-filter") || "all"; renderApp(); return; }
    const mvActionBtn = target.closest("[data-mv-action]");
    if (mvActionBtn) {
      const mvAct = mvActionBtn.getAttribute("data-mv-action");
      const ap = state.adminPanel;
      const monthKey = ap.mediaMonthKey || getISTMonthKey();
      const monthLabel = formatMediaMonthLabel(monthKey);
      if (mvAct === "global-send") {
        if (ap.mediaGlobalByMonth?.[monthKey]?.active) return;
        const nowMs = Date.now();
        const optimisticGlobal = { monthKey, monthLabel, active: true, requestedAtMs: nowMs, closedAtMs: 0, updatedBy: state.session?.name || "Admin", updatedAt: getISTIsoTimestamp(nowMs) };
        ap.mediaGlobalByMonth = { ...(ap.mediaGlobalByMonth || {}), [monthKey]: optimisticGlobal };
        const allCards = buildActiveRenterVerificationCards(state.workspace.flats, state.workspace.properties, ap.mediaRenterDocs || [], optimisticGlobal, monthKey, "", { users: state.users, statusFilter: "all" });
        const nextRenters = (ap.mediaRenterDocs || []).map((d) => d.monthKey === monthKey ? { ...d, personalOverride: null, requestStatus: "active", updatedAtMs: nowMs } : d);
        ap.mediaRenterDocs = nextRenters;
        renderApp();
        showToast(`Live Camera photo request activated for ${monthLabel} across all active registered renters.`);
        await saveFirebaseMediaGlobalState(monthKey, true, state.session?.name || "Admin");
        for (const rDoc of nextRenters) if (rDoc.monthKey === monthKey) await saveFirebaseMediaRenterDoc(rDoc);
        for (const card of allCards) await runRenterFourMonthRollingCleanup(card.renter.uniqueId, monthKey).catch(() => {});
      } else if (mvAct === "global-close") {
        const nowMs = Date.now();
        const optimisticGlobal = { monthKey, monthLabel, active: false, requestedAtMs: 0, closedAtMs: nowMs, updatedBy: state.session?.name || "Admin", updatedAt: getISTIsoTimestamp(nowMs) };
        ap.mediaGlobalByMonth = { ...(ap.mediaGlobalByMonth || {}), [monthKey]: optimisticGlobal };
        const nextRenters = (ap.mediaRenterDocs || []).map((d) => d.monthKey === monthKey ? { ...d, personalOverride: null, requestStatus: "closed", updatedAtMs: nowMs } : d);
        ap.mediaRenterDocs = nextRenters;
        renderApp();
        showToast(`Photo request closed for ${monthLabel} across all active renters.`);
        await saveFirebaseMediaGlobalState(monthKey, false, state.session?.name || "Admin");
        for (const rDoc of nextRenters) if (rDoc.monthKey === monthKey) await saveFirebaseMediaRenterDoc(rDoc);
      } else if (mvAct === "refresh-media") {
        ap.mediaHistoryPhotos = await runMediaThreeMonthAutoCleanup(ap.mediaHistoryPhotos || []);
        renderApp();
        showToast("Media Verification synced successfully.");
      }
      return;
    }
    const mvPersonalReqBtn = target.closest("[data-mv-personal-request]");
    if (mvPersonalReqBtn) {
      const uid = String(mvPersonalReqBtn.getAttribute("data-mv-personal-request") || "").trim().toUpperCase();
      const ap = state.adminPanel, monthKey = ap.mediaMonthKey || getISTMonthKey();
      const match = buildActiveRenterVerificationCards(state.workspace.flats, state.workspace.properties, ap.mediaRenterDocs || [], (ap.mediaGlobalByMonth || {})[monthKey], monthKey, "", { users: state.users, statusFilter: "all" }).find((c) => c.renter.uniqueId === uid);
      if (match && !match.effective.isActive) {
        const nowMs = Date.now();
        const updatedDoc = { ...match.doc, personalOverride: "active", requestStatus: "active", requestedAtMs: nowMs, updatedAtMs: nowMs, updatedAt: getISTIsoTimestamp(nowMs) };
        ap.mediaRenterDocs = [updatedDoc, ...(ap.mediaRenterDocs || []).filter((d) => d.id !== updatedDoc.id)];
        renderApp();
        await runRenterFourMonthRollingCleanup(uid, monthKey).catch(() => {});
        await saveFirebaseMediaRenterDoc(updatedDoc);
        showToast(`Sent ${formatMediaMonthLabel(monthKey)} camera request to ${match.renter.renterName} (${uid}).`);
      }
      return;
    }
    const mvPersonalCloseBtn = target.closest("[data-mv-personal-close]");
    if (mvPersonalCloseBtn) {
      const uid = String(mvPersonalCloseBtn.getAttribute("data-mv-personal-close") || "").trim().toUpperCase();
      const ap = state.adminPanel, monthKey = ap.mediaMonthKey || getISTMonthKey();
      const match = buildActiveRenterVerificationCards(state.workspace.flats, state.workspace.properties, ap.mediaRenterDocs || [], (ap.mediaGlobalByMonth || {})[monthKey], monthKey, "", { users: state.users, statusFilter: "all" }).find((c) => c.renter.uniqueId === uid);
      if (match) {
        const nowMs = Date.now();
        const updatedDoc = { ...match.doc, personalOverride: "closed", requestStatus: "closed", updatedAtMs: nowMs, updatedAt: getISTIsoTimestamp(nowMs) };
        ap.mediaRenterDocs = [updatedDoc, ...(ap.mediaRenterDocs || []).filter((d) => d.id !== updatedDoc.id)];
        renderApp();
        await saveFirebaseMediaRenterDoc(updatedDoc);
        showToast(`Closed ${formatMediaMonthLabel(monthKey)} request for ${match.renter.renterName} (${uid}).`);
      }
      return;
    }
    const mvToggleNaBtn = target.closest("[data-mv-toggle-na]");
    if (mvToggleNaBtn) {
      const [uid, category] = String(mvToggleNaBtn.getAttribute("data-mv-toggle-na") || "").split("|");
      const ap = state.adminPanel, monthKey = ap.mediaMonthKey || getISTMonthKey();
      const match = buildActiveRenterVerificationCards(state.workspace.flats, state.workspace.properties, ap.mediaRenterDocs || [], (ap.mediaGlobalByMonth || {})[monthKey], monthKey, "", { users: state.users, statusFilter: "all" }).find((c) => c.renter.uniqueId === uid);
      if (match && (category === "electricity" || category === "water" || category === "png")) {
        const curNa = Boolean(match.doc?.slots?.[category]?.notApplicable);
        const { updatedDoc } = applySlotToggleNotApplicable(match.doc, category, !curNa, Date.now());
        ap.mediaRenterDocs = [updatedDoc, ...(ap.mediaRenterDocs || []).filter((d) => d.id !== updatedDoc.id)];
        renderApp();
        await saveFirebaseMediaRenterDoc(updatedDoc);
        showToast(`${!curNa ? "Marked N/A" : "Re-enabled"} ${category.toUpperCase()} slot for ${match.renter.renterName}.`);
      }
      return;
    }
    const mvApproveBtn = target.closest("[data-mv-approve]");
    if (mvApproveBtn) {
      const rawKey = String(mvApproveBtn.getAttribute("data-mv-approve") || "");
      const [uid, category] = rawKey.split("|");
      const ap = state.adminPanel, monthKey = ap.mediaMonthKey || getISTMonthKey();
      const match = buildActiveRenterVerificationCards(state.workspace.flats, state.workspace.properties, ap.mediaRenterDocs || [], (ap.mediaGlobalByMonth || {})[monthKey], monthKey, "", { users: state.users, statusFilter: "all" }).find((c) => c.renter.uniqueId === uid);
      const catMeta = MEDIA_VERIFICATION_CATEGORIES.find((c) => c.key === category);
      if (match && catMeta) {
        ap.mediaBusyKey = rawKey;
        renderApp();
        try {
          const draftReading = String(ap.mediaReadingDrafts?.[rawKey] ?? match.doc?.slots?.[category]?.readingValue ?? "").trim();
          const { updatedDoc } = applySlotApprove(match.doc, category, state.session?.name || "Admin", draftReading, Date.now());
          ap.mediaRenterDocs = [updatedDoc, ...(ap.mediaRenterDocs || []).filter((d) => d.id !== updatedDoc.id)];
          await saveFirebaseMediaRenterDoc(updatedDoc);
          const slotData = updatedDoc.slots[category];
          if (slotData?.imageUrl) {
            const histEntry = { id: buildHistoryDocId(uid, category, monthKey), uniqueId: uid, renterName: match.renter.renterName, propertyName: match.renter.propertyName, flatName: match.renter.flatName, category, categoryLabel: catMeta.slotTitle, monthKey, monthLabel: formatMediaMonthLabel(monthKey), fileId: slotData.fileId || "", imageUrl: slotData.imageUrl, uploadedAt: slotData.uploadedAt || getISTIsoTimestamp(), uploadedAtMs: slotData.uploadedAtMs || Date.now(), approvedBy: state.session?.name || "Admin" };
            ap.mediaHistoryPhotos = [histEntry, ...(ap.mediaHistoryPhotos || []).filter((h) => h.id !== histEntry.id)];
            await saveFirebaseMediaHistoryEntry(histEntry).catch(() => {});
          }
          if (draftReading !== "") {
            const prevRec = getPreviousMonthApprovedReading(ap.mediaReadingLogs || [], uid, category, monthKey);
            const delta = computeMeterReadingDelta(prevRec?.readingValue, draftReading);
            const logEntry = await saveFirebaseMediaReadingLog({ id: buildReadingLogDocId(uid, category, monthKey), uniqueId: uid, renterName: match.renter.renterName, propertyName: match.renter.propertyName, flatName: match.renter.flatName, category, monthKey, readingValue: draftReading, previousReading: prevRec?.readingValue ?? "", consumedUnits: delta.valid && delta.hasPrev ? delta.consumedUnits : null, verifiedBy: state.session?.name || "Admin" });
            ap.mediaReadingLogs = [logEntry, ...(ap.mediaReadingLogs || []).filter((l) => l.id !== logEntry.id)];
          }
          showToast(`Verified ${catMeta.slotTitle} for ${match.renter.renterName}.`);
        } finally {
          ap.mediaBusyKey = "";
          renderApp();
        }
      }
      return;
    }
    const mvRejectBtn = target.closest("[data-mv-reject]");
    if (mvRejectBtn) {
      const [uid, category] = String(mvRejectBtn.getAttribute("data-mv-reject") || "").split("|");
      const ap = state.adminPanel, monthKey = ap.mediaMonthKey || getISTMonthKey();
      const match = buildActiveRenterVerificationCards(state.workspace.flats, state.workspace.properties, ap.mediaRenterDocs || [], (ap.mediaGlobalByMonth || {})[monthKey], monthKey, "", { users: state.users, statusFilter: "all" }).find((c) => c.renter.uniqueId === uid);
      const catMeta = MEDIA_VERIFICATION_CATEGORIES.find((c) => c.key === category);
      if (match && catMeta) {
        ap.mediaRejectModal = { uniqueId: uid, renterName: match.renter.renterName, category, slotTitle: catMeta.slotTitle, monthKey, reason: "", error: "", submitting: false };
        renderApp();
        document.getElementById("kh-mv-reject-reason")?.focus();
      }
      return;
    }
    const mvRejectPresetBtn = target.closest("[data-mv-reject-preset]");
    if (mvRejectPresetBtn && state.adminPanel.mediaRejectModal) {
      const preset = mvRejectPresetBtn.getAttribute("data-mv-reject-preset") || "";
      state.adminPanel.mediaRejectModal.reason = preset;
      state.adminPanel.mediaRejectModal.error = "";
      const inp = document.getElementById("kh-mv-reject-reason");
      if (inp instanceof HTMLTextAreaElement) { inp.value = preset; inp.focus(); }
      return;
    }
    const mvSaveReadingBtn = target.closest("[data-mv-save-reading]");
    if (mvSaveReadingBtn) {
      const rawKey = String(mvSaveReadingBtn.getAttribute("data-mv-save-reading") || "");
      const [uid, category] = rawKey.split("|");
      const ap = state.adminPanel, monthKey = ap.mediaMonthKey || getISTMonthKey();
      const inp = document.querySelector(`[data-mv-reading-input="${CSS.escape(rawKey)}"]`);
      const val = String(inp && "value" in inp ? inp.value : ap.mediaReadingDrafts?.[rawKey] || "").trim();
      if (val === "" || !Number.isFinite(Number(val)) || Number(val) < 0) { showToast("Please enter a valid non-negative meter reading."); return; }
      const match = buildActiveRenterVerificationCards(state.workspace.flats, state.workspace.properties, ap.mediaRenterDocs || [], (ap.mediaGlobalByMonth || {})[monthKey], monthKey, "", { users: state.users, statusFilter: "all" }).find((c) => c.renter.uniqueId === uid);
      if (match) {
        const prevRec = getPreviousMonthApprovedReading(ap.mediaReadingLogs || [], uid, category, monthKey);
        const delta = computeMeterReadingDelta(prevRec?.readingValue, val);
        const logEntry = await saveFirebaseMediaReadingLog({ id: buildReadingLogDocId(uid, category, monthKey), uniqueId: uid, renterName: match.renter.renterName, propertyName: match.renter.propertyName, flatName: match.renter.flatName, category, monthKey, readingValue: val, previousReading: prevRec?.readingValue ?? "", consumedUnits: delta.valid && delta.hasPrev ? delta.consumedUnits : null, verifiedBy: state.session?.name || "Admin" });
        ap.mediaReadingLogs = [logEntry, ...(ap.mediaReadingLogs || []).filter((l) => l.id !== logEntry.id)];
        const nextSlots = normalizeMediaVerificationSlots(match.doc.slots);
        nextSlots[category] = { ...nextSlots[category], readingValue: val };
        const updatedDoc = { ...match.doc, slots: nextSlots, updatedAtMs: Date.now(), updatedAt: getISTIsoTimestamp() };
        ap.mediaRenterDocs = [updatedDoc, ...(ap.mediaRenterDocs || []).filter((d) => d.id !== updatedDoc.id)];
        await saveFirebaseMediaRenterDoc(updatedDoc);
        renderApp();
        showToast(`Saved ${category.toUpperCase()} reading (${val}${delta.valid && delta.hasPrev ? ` · +${delta.consumedUnits} units` : ""}) successfully.`);
      }
      return;
    }
    const mvZoomBtn = target.closest("[data-mv-zoom-url]");
    if (mvZoomBtn) {
      state.profileZoomPhoto = {
        url: mvZoomBtn.getAttribute("data-mv-zoom-url") || "",
        title: mvZoomBtn.getAttribute("data-mv-zoom-title") || "Meter Photo Preview",
        fileId: mvZoomBtn.getAttribute("data-mv-zoom-fileid") || "",
        downloadName: mvZoomBtn.getAttribute("data-mv-zoom-name") || "KirayaHub_Meter_Photo",
        watermark: mvZoomBtn.getAttribute("data-mv-zoom-watermark") || "",
        scale: 1, panX: 0, panY: 0,
      };
      renderApp();
      return;
    }
    const mvDownloadBtn = target.closest("[data-mv-download-url]");
    if (mvDownloadBtn) {
      await downloadMediaVerificationImage(mvDownloadBtn.getAttribute("data-mv-download-url") || "", mvDownloadBtn.getAttribute("data-mv-download-fileid") || "", mvDownloadBtn.getAttribute("data-mv-download-name") || "KirayaHub_Meter_Photo");
      return;
    }
    const mvRecaptureBtn = target.closest("[data-mv-recapture]");
    if (mvRecaptureBtn) {
      const rawKey = String(mvRecaptureBtn.getAttribute("data-mv-recapture") || "");
      const [uid, category] = rawKey.split("|");
      const ap = state.adminPanel, monthKey = ap.mediaMonthKey || getISTMonthKey();
      const match = buildActiveRenterVerificationCards(state.workspace.flats, state.workspace.properties, ap.mediaRenterDocs || [], (ap.mediaGlobalByMonth || {})[monthKey], monthKey, "", { users: state.users, statusFilter: "all" }).find((c) => c.renter.uniqueId === uid);
      if (match && (category === "electricity" || category === "water" || category === "png")) {
        ap.mediaBusyKey = rawKey;
        renderApp();
        try {
          const { prevFileId, updatedDoc } = applySlotRecapture(match.doc, category, Date.now());
          if (prevFileId) await deleteMediaFileFromGoogleDriveDirect(prevFileId);
          ap.mediaRenterDocs = [updatedDoc, ...(ap.mediaRenterDocs || []).filter((d) => d.id !== updatedDoc.id)];
          await saveFirebaseMediaRenterDoc(updatedDoc);
          const histMatch = (ap.mediaHistoryPhotos || []).find((h) => h.id === buildHistoryDocId(uid, category, monthKey) || (h.fileId && h.fileId === prevFileId));
          if (histMatch) {
            ap.mediaHistoryPhotos = (ap.mediaHistoryPhotos || []).filter((h) => h.id !== histMatch.id);
            await deleteFirebaseMediaHistoryPhoto({ ...histMatch, fileId: "" });
          }
          const catMeta = MEDIA_VERIFICATION_CATEGORIES.find((c) => c.key === category);
          showToast(`Recapture requested for ${match.renter.renterName}'s ${catMeta?.shortLabel || category} photo.`);
        } finally { ap.mediaBusyKey = ""; renderApp(); }
      }
      return;
    }
    const mvDeleteSlotBtn = target.closest("[data-mv-delete-slot]");
    if (mvDeleteSlotBtn) {
      const [uid, category] = String(mvDeleteSlotBtn.getAttribute("data-mv-delete-slot") || "").split("|");
      const ap = state.adminPanel, monthKey = ap.mediaMonthKey || getISTMonthKey();
      const match = buildActiveRenterVerificationCards(state.workspace.flats, state.workspace.properties, ap.mediaRenterDocs || [], (ap.mediaGlobalByMonth || {})[monthKey], monthKey, "", { users: state.users, statusFilter: "all" }).find((c) => c.renter.uniqueId === uid);
      const catMeta = MEDIA_VERIFICATION_CATEGORIES.find((c) => c.key === category);
      if (match && catMeta) openDeleteConfirmModal({ kind: "mv_delete_slot", title: "Permanently Delete Uploaded Photo?", detail: "This will permanently delete the image, clear it from Site 2 and Site 3, and reset the slot to No Photo Uploaded.", mvUid: uid, mvCategory: category, mvMonthKey: monthKey, summaryRows: [{ label: "Renter", value: `${match.renter.renterName} (${uid})` }, { label: "Photo Slot", value: catMeta.slotTitle }, { label: "Month", value: formatMediaMonthLabel(monthKey) }] });
      return;
    }
    const mvDeleteHistBtn = target.closest("[data-mv-delete-history]");
    if (mvDeleteHistBtn) {
      const entry = (state.adminPanel.mediaHistoryPhotos || []).find((h) => h.id === String(mvDeleteHistBtn.getAttribute("data-mv-delete-history") || ""));
      if (entry) openDeleteConfirmModal({ kind: "mv_delete_history", title: "Permanently Delete History Photo?", detail: "This will permanently delete this archived photo and remove its record across Site 2 and Site 3.", mvHistoryId: entry.id, summaryRows: [{ label: "Renter", value: `${entry.renterName} (${entry.uniqueId})` }, { label: "Category", value: entry.categoryLabel }, { label: "Month", value: entry.monthLabel }] });
      return;
    }
    const apNotifTplBtn = target.closest("[data-ap-notif-template]");
    if (apNotifTplBtn) {
      const tpl = NOTIFICATION_QUICK_TEMPLATES.find((t) => t.id === (apNotifTplBtn.getAttribute("data-ap-notif-template") || ""));
      if (tpl) {
        state.adminPanel.notifDraft = { ...(state.adminPanel.notifDraft || {}), title: tpl.title, message: tpl.message, priority: tpl.priority || "normal", target: tpl.target || "all_active" };
        renderApp();
      }
      return;
    }
    const apNotifAudBtn = target.closest("[data-ap-notif-audience-filter]");
    if (apNotifAudBtn) { state.adminPanel.notifAudienceFilter = apNotifAudBtn.getAttribute("data-ap-notif-audience-filter") || "all"; renderApp(); return; }
    const apPinNotifBtn = target.closest("[data-ap-pin-notif]");
    if (apPinNotifBtn) {
      const nid = apPinNotifBtn.getAttribute("data-ap-pin-notif") || "";
      const item = (state.adminPanel.notifications || []).find((x) => x.id === nid);
      if (item) {
        const nextPinned = !item.pinned;
        state.adminPanel.notifications = (state.adminPanel.notifications || []).map((x) => x.id === nid ? { ...x, pinned: nextPinned } : x);
        renderApp();
        await updateFirebaseNotification(nid, { pinned: nextPinned });
        showToast(nextPinned ? "Notification pinned to top." : "Notification unpinned.");
      }
      return;
    }
    const apEditNotifBtn = target.closest("[data-ap-edit-notif]");
    if (apEditNotifBtn) {
      const item = (state.adminPanel.notifications || []).find((x) => x.id === (apEditNotifBtn.getAttribute("data-ap-edit-notif") || ""));
      if (item) { state.adminPanel.notifEditModal = { id: item.id, title: item.title || "", message: item.message || "", targetScope: item.targetScope || "all_active", priority: item.priority || "normal", submitting: false }; renderApp(); }
      return;
    }
    const apResendNotifBtn = target.closest("[data-ap-resend-notif]");
    if (apResendNotifBtn) {
      const item = (state.adminPanel.notifications || []).find((x) => x.id === (apResendNotifBtn.getAttribute("data-ap-resend-notif") || ""));
      if (item) {
        const saved = await createFirebaseNotification({ type: item.type || "broadcast", title: item.title || "Portal Notice", message: item.message || "", targetScope: item.targetScope || "all_active", targetLabel: item.targetLabel || "All Active Users", audienceGroup: item.audienceGroup || "all", priority: item.priority || "normal", expireDays: Number(item.expireDays || 0), monthKey: item.monthKey || "", scheduleDate: getISTDateString(), pinned: Boolean(item.pinned) });
        state.adminPanel.notifications = [saved, ...(state.adminPanel.notifications || []).filter((x) => x.id !== saved.id)];
        renderApp();
        showToast("Notification re-sent live across portals.");
      }
      return;
    }
    const apActionBtn = target.closest("[data-ap-action]");
    if (apActionBtn) {
      const act = apActionBtn.getAttribute("data-ap-action");
      const ap = state.adminPanel;
      if (act === "refresh-all") { await loadAdminPanelSheetData("all", false); showToast("Control Center synced successfully."); }
      else if (act === "toggle-utr-create") { ap.utrCreateOpen = !ap.utrCreateOpen; renderApp(); }
      else if (act === "refresh-utr") { await loadAdminPanelSheetData("utr", false); showToast("UTR payment rows synced successfully."); }
      else if (act === "toggle-ticket-create") { ap.ticketCreateOpen = !ap.ticketCreateOpen; renderApp(); }
      else if (act === "refresh-contact") { await loadAdminPanelSheetData("contact", false); showToast("Contact settings reloaded successfully."); }
      return;
    }
    const apDelNotifBtn = target.closest("[data-ap-delete-notif]");
    if (apDelNotifBtn) {
      const item = (state.adminPanel.notifications || []).find((x) => x.id === apDelNotifBtn.getAttribute("data-ap-delete-notif"));
      if (item) openDeleteConfirmModal({ kind: "admin_notification", title: "Delete Broadcast Notification?", detail: "This notification will be permanently removed and hidden across connected portals.", notifId: item.id, summaryRows: [{ label: "Title", value: item.title || "Portal Notice" }, { label: "Target", value: item.targetLabel || "All Active Users" }] });
      return;
    }
    const utrStatusTabBtn = target.closest("[data-utr-status-filter]");
    if (utrStatusTabBtn) { state.adminPanel.utrStatusFilter = utrStatusTabBtn.getAttribute("data-utr-status-filter") || "all"; renderApp(); return; }
    const apCopyUtrBtn = target.closest("[data-ap-copy-utr]");
    if (apCopyUtrBtn) {
      const utrVal = String(apCopyUtrBtn.getAttribute("data-ap-copy-utr") || "").trim();
      if (utrVal) {
        try {
          if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(utrVal);
          else { const ta = document.createElement("textarea"); ta.value = utrVal; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); }
          showToast(`UTR ${utrVal} copied to clipboard.`);
        } catch { showToast("Unable to copy UTR number."); }
      }
      return;
    }
    const apViewUtrProofBtn = target.closest("[data-ap-view-utr-proof]");
    if (apViewUtrProofBtn) {
      const item = (state.adminPanel.utrPayments || []).find((x) => x.id === apViewUtrProofBtn.getAttribute("data-ap-view-utr-proof"));
      if (item) {
        const proofInfo = resolveUtrProofImageUrl(item.proofFileId, item.proofUrl);
        if (proofInfo.hasProof) {
          state.profileZoomPhoto = { url: proofInfo.directUrl, rawUrl: item.proofUrl || "", fileId: proofInfo.fileId || "", title: `UTR Proof — ${item.utrNumber || item.renterName || "Payment"}`, subtitle: formatUtrCardPrimaryLine(item), downloadName: `UTR_Proof_${item.utrNumber || item.id}`, scale: 1, panX: 0, panY: 0, utrPaymentId: item.id, confirmDeletePhotoOnly: false, deletingPhotoOnly: false };
          renderApp();
        }
      }
      return;
    }
    const apApproveUtrBtn = target.closest("[data-ap-approve-utr]");
    if (apApproveUtrBtn) {
      const pid = apApproveUtrBtn.getAttribute("data-ap-approve-utr");
      const item = (state.adminPanel.utrPayments || []).find((x) => x.id === pid);
      if (item && normalizeUtrStatus(item.status) === "Pending" && !state.adminPanel.utrBusyId) {
        const dupInfo = detectDuplicateUtrNumbers(state.adminPanel.utrPayments || []);
        const normUtrKey = normalizeUtrNumber(item.utrNumber);
        if (normUtrKey && dupInfo.approvedUtrs.has(normUtrKey)) { showToast(`Blocked: UTR ${item.utrNumber} has already been approved.`); return; }
        const reviewer = state.session?.name || "Admin";
        state.adminPanel.utrBusyId = pid;
        renderApp();
        try {
          const localBillUpdate = applyUtrApprovalToBillsLocal(state.workspace.bills, item, item.paymentDate);
          const targetHintBillId = String(localBillUpdate.updatedBill?.id || item.appliedBillId || item.targetBillId || item.receiptId || item.billId || "").trim();
          const res = await callAppsScript("approve_utr_payment", {
            paymentId: pid,
            verifiedBy: reviewer,
            reviewedBy: reviewer,
            amount: item.amount,
            paymentMode: normalizeUtrPaymentMode(item.paymentMode),
            renterName: item.renterName || "",
            propertyName: item.propertyName || "",
            flatName: item.flatName || "",
            uniqueId: item.uniqueId || "",
            billingMonth: item.billingMonth || "",
            receiptId: item.receiptId || item.billId || targetHintBillId,
            appliedBillId: targetHintBillId,
            paymentDate: item.paymentDate || getISTDateString(),
            utrNumber: item.utrNumber || "",
            forceReapply: Boolean(Number(item.revertedAtMs || 0) > 0),
          });
          const srvUpdatedBill = res.ok ? (res.raw?.updatedBill || res.data?.updatedBill) : null;
          let appliedBill = null;
          if (srvUpdatedBill?.id) {
            appliedBill = createImmutableBillSnapshot({
              ...srvUpdatedBill,
              uniqueId: srvUpdatedBill.uniqueId || localBillUpdate.originalBill?.uniqueId || "",
              locked: true,
            });
            state.workspace.bills = upsertEditedBillInList(state.workspace.bills, appliedBill.id, appliedBill);
          } else if (localBillUpdate.updatedBill) {
            appliedBill = localBillUpdate.updatedBill;
            state.workspace.bills = localBillUpdate.updatedBills;
            if (localBillUpdate.originalBill && !localBillUpdate.alreadyApplied) {
              await persistEditedBillToAppsScript(localBillUpdate.originalBill, appliedBill).catch(() => {});
            }
          }
          if (appliedBill && state.receiptBill && String(state.receiptBill.id) === String(appliedBill.id)) {
            state.receiptBill = appliedBill;
          }
          saveWorkspaceSessionCache(state.workspace);
          const approvedBillId = appliedBill?.id || targetHintBillId || "";
          const approvedPayload = {
            ...item,
            status: "Approved",
            verifiedBy: reviewer,
            rejectionReason: "",
            targetBillId: approvedBillId,
            appliedBillId: approvedBillId,
            appliedAmount: roundMoney(item.amount || 0),
            approvedAtMs: Date.now(),
            revertedBy: "",
            revertedAtMs: 0,
          };
          if (res.ok && Array.isArray(res.data)) {
            state.adminPanel.utrSheetRows = res.data.map((row) =>
              String(row?.id || row?.paymentId || "") === pid
                ? { ...row, status: "Approved", verifiedBy: reviewer, targetBillId: approvedBillId || row.targetBillId || "" }
                : row
            );
          } else {
            state.adminPanel.utrSheetRows = (state.adminPanel.utrSheetRows || []).map((row) =>
              String(row?.id || row?.paymentId || "") === pid
                ? { ...row, status: "Approved", verifiedBy: reviewer, targetBillId: approvedBillId || row.targetBillId || "" }
                : row
            );
          }
          if (typeof khSessionCacheWrite === "function" && typeof KH_SESSION_CACHE_KEYS !== "undefined") {
            khSessionCacheWrite(KH_SESSION_CACHE_KEYS.UTR_SHEET, state.adminPanel.utrSheetRows);
          }
          await saveFirebaseUtrPayment(approvedPayload);
          state.adminPanel.utrFirebaseRows = [approvedPayload, ...(state.adminPanel.utrFirebaseRows || []).filter((x) => x.id !== pid)];
          state.adminPanel.utrPayments = (state.adminPanel.utrPayments || []).map((x) => x.id === pid ? approvedPayload : x);
          showToast(appliedBill ? `UTR ${item.utrNumber || pid} approved! Receipt updated to ${appliedBill.status} (Remaining Due: ₹${formatINR(appliedBill.closingBalance)}).` : `UTR ${item.utrNumber || pid} approved & synced.`);
        } finally { state.adminPanel.utrBusyId = ""; renderApp(); }
      }
      return;
    }
    const apUndoUtrBtn = target.closest("[data-ap-undo-utr]");
    if (apUndoUtrBtn) {
      const pid = apUndoUtrBtn.getAttribute("data-ap-undo-utr");
      const item = (state.adminPanel.utrPayments || []).find((x) => x.id === pid);
      if (item && normalizeUtrStatus(item.status) === "Approved" && !state.adminPanel.utrBusyId) {
        const actorRole = resolveAccountRole(state.session?.role);
        if (actorRole !== "admin") {
          showToast("Only Admin can revert an approved UTR payment.");
          return;
        }
        const reviewer = state.session?.name || "Admin";
        state.adminPanel.utrBusyId = pid;
        renderApp();
        try {
          const resolvedBillId = String(item.appliedBillId || item.targetBillId || item.receiptId || item.billId || "").trim();
          const revRes = revertUtrApprovalOnBillsLocal(
            state.workspace.bills,
            resolvedBillId && !item.appliedBillId ? { ...item, appliedBillId: resolvedBillId } : item
          );
          const revertBillId = String(revRes.revertedBill?.id || revRes.originalBill?.id || resolvedBillId || "").trim();
          const revertAmt = revRes.revertedAmount || roundMoney(item.appliedAmount || item.amount || 0);
          const utrSheetRes = await callAppsScript("revert_utr_payment", {
            paymentId: pid,
            role: actorRole,
            revertedBy: reviewer,
            verifiedBy: reviewer,
            reviewedBy: reviewer,
            appliedBillId: revertBillId,
            targetBillId: revertBillId,
            receiptId: item.receiptId || item.billId || "",
            appliedAmount: revertAmt,
          }).catch(() => null);
          const srvRevertedBill = utrSheetRes?.ok ? (utrSheetRes.raw?.revertedBill || utrSheetRes.data?.revertedBill) : null;
          let finalRevertedBill = null;
          if (srvRevertedBill?.id) {
            finalRevertedBill = createImmutableBillSnapshot({
              ...srvRevertedBill,
              uniqueId: srvRevertedBill.uniqueId || revRes.originalBill?.uniqueId || "",
              locked: true,
            });
            state.workspace.bills = upsertEditedBillInList(state.workspace.bills, finalRevertedBill.id, finalRevertedBill);
          } else if (revRes.revertedBill) {
            finalRevertedBill = revRes.revertedBill;
            state.workspace.bills = revRes.updatedBills;
            if (revRes.originalBill) {
              await persistEditedBillToAppsScript(revRes.originalBill, finalRevertedBill).catch(() => {});
            }
          }
          if (finalRevertedBill && state.receiptBill && String(state.receiptBill.id) === String(finalRevertedBill.id)) {
            state.receiptBill = finalRevertedBill;
          }
          if (finalRevertedBill) {
            saveWorkspaceSessionCache(state.workspace);
          }
          if (utrSheetRes?.ok && Array.isArray(utrSheetRes.data)) {
            state.adminPanel.utrSheetRows = utrSheetRes.data;
          } else {
            state.adminPanel.utrSheetRows = (state.adminPanel.utrSheetRows || []).map((row) =>
              String(row?.id || row?.paymentId || "") === pid
                ? { ...row, status: "Pending", verifiedBy: "", targetBillId: "" }
                : row
            );
          }
          if (typeof khSessionCacheWrite === "function" && typeof KH_SESSION_CACHE_KEYS !== "undefined") {
            khSessionCacheWrite(KH_SESSION_CACHE_KEYS.UTR_SHEET, state.adminPanel.utrSheetRows);
          }
          const revertedPayload = {
            ...item,
            status: "Pending",
            verifiedBy: "",
            targetBillId: "",
            appliedBillId: "",
            appliedAmount: 0,
            revertedBy: reviewer,
            revertedAtMs: Date.now(),
          };
          await saveFirebaseUtrPayment(revertedPayload);
          state.adminPanel.utrFirebaseRows = [revertedPayload, ...(state.adminPanel.utrFirebaseRows || []).filter((x) => x.id !== pid)];
          state.adminPanel.utrPayments = (state.adminPanel.utrPayments || []).map((x) => x.id === pid ? revertedPayload : x);
          showToast(finalRevertedBill ? `UTR ${item.utrNumber || pid} reverted to Pending. Receipt balance restored to ₹${formatINR(finalRevertedBill.closingBalance)}.` : `UTR ${item.utrNumber || pid} reverted to Pending.`);
        } finally { state.adminPanel.utrBusyId = ""; renderApp(); }
      }
      return;
    }
    const apRejectUtrBtn = target.closest("[data-ap-reject-utr]");
    if (apRejectUtrBtn) {
      const item = (state.adminPanel.utrPayments || []).find((x) => x.id === apRejectUtrBtn.getAttribute("data-ap-reject-utr"));
      if (item && normalizeUtrStatus(item.status) === "Pending") {
        state.adminPanel.utrRejectModal = { paymentId: item.id, renterName: item.renterName || "Tenant", utrNumber: item.utrNumber || "—", amount: item.amount || 0, reason: "", error: "", submitting: false };
        renderApp();
        document.getElementById("kh-ap-utr-reject-reason")?.focus();
      }
      return;
    }
    const utrPresetBtn = target.closest("[data-utr-reject-preset]");
    if (utrPresetBtn && state.adminPanel.utrRejectModal) {
      const preset = utrPresetBtn.getAttribute("data-utr-reject-preset") || "";
      state.adminPanel.utrRejectModal.reason = preset;
      state.adminPanel.utrRejectModal.error = "";
      const inp = document.getElementById("kh-ap-utr-reject-reason");
      if (inp instanceof HTMLTextAreaElement) { inp.value = preset; inp.focus(); }
      return;
    }
    const apDelUtrBtn = target.closest("[data-ap-delete-utr]");
    if (apDelUtrBtn) {
      const item = (state.adminPanel.utrPayments || []).find((x) => x.id === apDelUtrBtn.getAttribute("data-ap-delete-utr"));
      if (item) openDeleteConfirmModal({ kind: "admin_utr_payment", title: "Delete UTR Payment Entry?", detail: "This will permanently delete the UTR payment row and remove any attached payment proof image.", paymentId: item.id, proofFileId: item.proofFileId || "", proofUrl: item.proofUrl || "", summaryRows: [{ label: "Tenant", value: item.renterName || "Tenant" }, { label: "UTR & Amount", value: `${item.utrNumber || "—"} · ₹${formatINR(item.amount)}`, highlight: true }] });
      return;
    }
    const apViewTicketPhotoBtn = target.closest("[data-ap-view-ticket-photo]");
    if (apViewTicketPhotoBtn) {
      const t = (state.adminPanel.tickets || []).find((x) => x.id === apViewTicketPhotoBtn.getAttribute("data-ap-view-ticket-photo"));
      if (t && t.photoUrl) {
        state.profileZoomPhoto = { url: t.photoUrl, rawUrl: t.photoUrl, fileId: t.photoFileId || extractGoogleDriveFileId(t.photoUrl) || "", title: `${t.title || "Maintenance Ticket"} — Issue Photo`, subtitle: [t.renterName, t.uniqueId, t.flatName].filter(Boolean).join(" · "), downloadName: `Ticket_Issue_${t.id}`, scale: 1, panX: 0, panY: 0, ticketPhotoId: t.id, confirmDeletePhotoOnly: false, deletingPhotoOnly: false };
        renderApp();
      }
      return;
    }
    const apDelTicketBtn = target.closest("[data-ap-delete-ticket]");
    if (apDelTicketBtn) {
      const ticket = (state.adminPanel.tickets || []).find((x) => x.id === apDelTicketBtn.getAttribute("data-ap-delete-ticket"));
      if (ticket) openDeleteConfirmModal({ kind: "admin_ticket", title: "Permanently Delete Maintenance Ticket?", detail: "This will permanently remove the ticket, its linked repair expense (if any), and its uploaded issue photo.", ticketId: ticket.id, ticket, summaryRows: [{ label: "Issue", value: ticket.title || "Maintenance Request" }, { label: "Unit / Tenant", value: [ticket.propertyName, ticket.flatName, ticket.renterName].filter(Boolean).join(" · ") || "General" }] });
      return;
    }
    const histEditBtn = target.closest("[data-history-edit-bill]");
    if (histEditBtn) {
      const bill = state.workspace.bills.find((b) => String(b.id) === String(histEditBtn.getAttribute("data-history-edit-bill")));
      if (bill) {
        const frozenBill = getImmutableReceiptData(bill);
        if (frozenBill.propertyId) state.selectedPropertyId = frozenBill.propertyId;
        if (frozenBill.flatId) state.selectedFlatId = frozenBill.flatId;
        state.editingBill = frozenBill;
        state.editingBillOriginTab = "history";
        state.flatActiveTab = "calculation";
        state.calcDraft = null;
        updateCurrentPageUrlParam("tab", "calculation");
        renderApp();
        showToast(`Editing ${frozenBill.billingMonth} bill. Update details and click Update & Regenerate Bill.`);
      }
      return;
    }
    const rowDelBillBtn = target.closest("[data-delete-bill]");
    if (rowDelBillBtn) {
      const bid = rowDelBillBtn.getAttribute("data-delete-bill");
      const bill = state.workspace.bills.find((b) => b.id === bid);
      openDeleteConfirmModal({ kind: "bill", title: "Delete This Bill?", detail: "This will permanently remove the bill from the billing history and ledger.", bill: bill || { id: bid } });
      return;
    }
    const recBtn = target.closest("[data-open-receipt]");
    if (recBtn) {
      const bill = state.workspace.bills.find((b) => b.id === recBtn.getAttribute("data-open-receipt"));
      if (bill) openReceiptModal(bill);
      return;
    }
    const prevBtn = target.closest("[data-toggle-prev]");
    if (prevBtn && state.calcDraft && !isCalcDraftReadOnlyLocked()) {
      const which = prevBtn.getAttribute("data-toggle-prev");
      const flagKey = which === "elec" ? "calcElecPrevEditable" : which === "png" ? "calcPngPrevEditable" : which === "water" ? "calcWaterPrevEditable" : null;
      if (flagKey) {
        const nextEditable = !state[flagKey];
        state[flagKey] = nextEditable;
        if (nextEditable) state.calcPendingPrev[which] = state.calcDraft[`${which}Prev`];
        renderApp();
        if (nextEditable) { const inp = document.querySelector(`[data-prev-input="${which}"]`); if (inp instanceof HTMLInputElement) { inp.focus(); inp.select(); } }
      }
      return;
    }
    const savePrevBtn = target.closest("[data-save-prev]");
    if (savePrevBtn && state.calcDraft && !isCalcDraftReadOnlyLocked()) {
      const which = savePrevBtn.getAttribute("data-save-prev");
      const flagKey = which === "elec" ? "calcElecPrevEditable" : which === "png" ? "calcPngPrevEditable" : which === "water" ? "calcWaterPrevEditable" : null;
      if (!flagKey || !state[flagKey]) return;
      const inputEl = document.querySelector(`[data-prev-input="${which}"]`);
      const parsedPrev = Math.max(0, Number(inputEl instanceof HTMLInputElement ? inputEl.value : state.calcPendingPrev[which]) || 0);
      const overrideKey = `${state.calcDraft.flatId}__${state.calcDraft.billingMonthKey}`;
      state.calcDraft[`${which}Prev`] = parsedPrev;
      markCalcFieldTouched(`${which}Prev`);
      state.calcPendingPrev[which] = parsedPrev;
      if (!state.editingBill) state.monthPrevOverrides[overrideKey] = { ...(state.monthPrevOverrides[overrideKey] || {}), [which]: parsedPrev };
      state[flagKey] = false;
      renderApp();
      const meterName = which === "elec" ? "Electricity" : which === "png" ? "PNG Gas" : "Water";
      showToast(state.editingBill ? `${meterName} Prev Reading staged for this receipt. Click Update & Regenerate Bill to save.` : `${meterName} Prev Reading saved for ${state.calcDraft.billingMonth || formatMonthLabel(state.calcDraft.billingMonthKey)} only.`);
      return;
    }
    const toggleRateBtn = target.closest("[data-toggle-rate]");
    if (toggleRateBtn && state.calcDraft && !isCalcDraftReadOnlyLocked()) {
      const which = toggleRateBtn.getAttribute("data-toggle-rate");
      const flagKey = which === "elec" ? "calcElecRateEditable" : which === "png" ? "calcPngRateEditable" : which === "water" ? "calcWaterRateEditable" : null;
      if (flagKey) {
        const nextEditable = !state[flagKey];
        if (nextEditable) state.calcBeforeEditRates[which] = state.calcDraft[`${which}Rate`];
        else if (state.calcBeforeEditRates && state.calcBeforeEditRates[which] !== undefined) state.calcDraft[`${which}Rate`] = state.calcBeforeEditRates[which];
        state[flagKey] = nextEditable;
        renderApp();
        if (nextEditable) { const inp = document.querySelector(`[data-testid="calc-rate-input-${which}"]`); if (inp instanceof HTMLInputElement) { inp.focus(); inp.select(); } }
      }
      return;
    }
    const saveRateBtn = target.closest("[data-save-rate]");
    if (saveRateBtn && state.calcDraft && !isCalcDraftReadOnlyLocked()) {
      const which = saveRateBtn.getAttribute("data-save-rate");
      const flagKey = which === "elec" ? "calcElecRateEditable" : which === "png" ? "calcPngRateEditable" : which === "water" ? "calcWaterRateEditable" : null;
      if (!flagKey || !state[flagKey]) return;
      const inputEl = document.querySelector(`[data-testid="calc-rate-input-${which}"]`);
      const parsedRate = Math.max(0, roundMoney(Number(inputEl instanceof HTMLInputElement ? inputEl.value : state.calcDraft[`${which}Rate`]) || 0));
      const overrideKey = `${state.calcDraft.flatId}__${state.calcDraft.billingMonthKey}`;
      state.calcDraft[`${which}Rate`] = parsedRate;
      markCalcFieldTouched(`${which}Rate`);
      state.calcBeforeEditRates[which] = parsedRate;
      if (!state.editingBill) state.monthCalcOverrides[overrideKey] = { ...(state.monthCalcOverrides[overrideKey] || {}), [`${which}Rate`]: parsedRate };
      state[flagKey] = false;
      renderApp();
      showToast(`${which === "elec" ? "Electricity" : which === "png" ? "PNG Gas" : "Water"} rate saved for ${state.calcDraft.billingMonth || formatMonthLabel(state.calcDraft.billingMonthKey)} only.`);
      return;
    }
    const remInst = target.closest("[data-remove-inst]");
    if (remInst && state.calcDraft && !isCalcDraftReadOnlyLocked()) {
      const id = remInst.getAttribute("data-remove-inst");
      const inst = (state.calcDraft.installments || []).find((i) => i.id === id);
      openDeleteConfirmModal({ kind: "installment", title: "Delete Split Installment?", detail: "This installment will be removed from the split payment list.", installmentId: id, summaryRows: inst ? [{ label: "Amount", value: `₹${formatINR(inst.amount)}`, highlight: true }, { label: "Mode / Date", value: `${inst.mode || "UPI"} · ${formatDisplayDateDDMMYYYY(inst.date) || inst.date || ""}` }] : [] });
      return;
    }
    const profMode = target.closest("[data-prof-mode]");
    if (profMode && state.profileDraft) {
      const currentFlat = state.workspace.flats.find((f) => f.id === state.profileDraft.flatId);
      if (getRenterProfileAccessState(currentFlat).fieldsDisabled) return;
      state.profileDraft.rentPaymentMode = profMode.getAttribute("data-prof-mode");
      renderApp();
      return;
    }
    const bhkStep = target.closest("[data-bhk-step]");
    if (bhkStep && state.profileDraft) {
      const currentFlat = state.workspace.flats.find((f) => f.id === state.profileDraft.flatId);
      if (getRenterProfileAccessState(currentFlat).fieldsDisabled) return;
      const [key, deltaStr] = bhkStep.getAttribute("data-bhk-step").split(":");
      state.profileDraft.bhk[key] = Math.max(0, Number(state.profileDraft.bhk[key] || 0) + Number(deltaStr));
      renderApp();
      return;
    }
    const editFm = target.closest("[data-edit-fm]");
    if (editFm && state.profileDraft) {
      if (state.profileFamilySaving) return;
      const id = String(editFm.getAttribute("data-edit-fm") || "");
      const fm = (state.profileDraft.familyMembers || []).find((m) => String(m.id || "") === id);
      if (fm) {
        state.profileFamilyEditId = String(fm.id || "");
        state.profileFamilyFormDraft = {
          name: String(fm.name || ""),
          relation: String(fm.relation || ""),
          age: String(fm.age || ""),
          mobile: fm.mobile ? formatIndianPhoneDisplay(fm.mobile) : "+91 ",
          aadhaar: fm.aadhaar ? formatAadhaarNumber(fm.aadhaar) : "",
        };
        renderApp();
        const nameInput = document.getElementById("kh-fm-name");
        if (nameInput) {
          focusElementWithoutScroll(nameInput);
          try { nameInput.setSelectionRange(nameInput.value.length, nameInput.value.length); } catch {}
        }
      }
      return;
    }
    const remFm = target.closest("[data-remove-fm]");
    if (remFm && state.profileDraft) {
      if (state.profileFamilySaving) return;
      const id = String(remFm.getAttribute("data-remove-fm") || "");
      const fm = (state.profileDraft.familyMembers || []).find((m) => String(m.id || "") === id);
      openDeleteConfirmModal({
        kind: "family_member",
        title: "Delete Family Member?",
        detail: "This family member entry will be permanently deleted from the tenant profile and saved records.",
        cancelLabel: "Cancel",
        confirmLabel: "Yes, Delete",
        familyMemberId: id,
        summaryRows: fm
          ? [
              { label: "Member Name", value: fm.name || "" },
              { label: "Relation", value: fm.relation || "Family" },
              ...(fm.age ? [{ label: "Age", value: `${fm.age} yrs` }] : []),
              ...(fm.mobile ? [{ label: "Mobile", value: fm.mobile }] : []),
            ]
          : [],
      });
      return;
    }
    const historyImgBtn = target.closest("[data-history-img-bill][data-history-img-slot]");
    if (historyImgBtn) {
      const targetBill = state.workspace.bills.find((b) => b.id === (historyImgBtn.getAttribute("data-history-img-bill") || ""));
      const slot = historyImgBtn.getAttribute("data-history-img-slot") || "";
      if (targetBill && (slot === "electricity" || slot === "gas" || slot === "water" || slot === "paid")) {
        const img = resolveBillCellImage(targetBill, slot);
        if (img.hasImage) {
          state.historyImagePreview = { billId: targetBill.id, slot, slotLabel: img.slotLabel, billingMonth: targetBill.billingMonth || targetBill.billingMonthKey || "", flatName: targetBill.flatName || "", renterName: targetBill.renterName || "", displayUrl: img.displayUrl, rawUrl: img.rawUrl, driveLink: img.driveLink, downloadName: img.downloadName, downloading: false, deleting: false };
          renderApp();
        }
      }
      return;
    }
    const zoomBtn = target.closest("[data-zoom-url]");
    if (zoomBtn) { state.profileZoomPhoto = { url: zoomBtn.getAttribute("data-zoom-url"), title: zoomBtn.getAttribute("data-zoom-title") || "Document" }; renderApp(); return; }
    const rhSearchClear = target.closest("[data-rh-search-clear]");
    if (rhSearchClear) {
      state.rhSearch = "";
      renderApp();
      const nextSearchEl = document.getElementById("kh-rh-search");
      if (nextSearchEl) focusElementWithoutScroll(nextSearchEl);
      return;
    }
    const regSearchClear = target.closest("[data-reg-search-clear]");
    if (regSearchClear) {
      state.registerUserSearch = "";
      renderApp();
      const nextSearchEl = document.getElementById("kh-reg-search");
      if (nextSearchEl) focusElementWithoutScroll(nextSearchEl);
      return;
    }
    const mvSearchClear = target.closest("[data-mv-search-clear]");
    if (mvSearchClear) {
      state.adminPanel.mediaSearch = "";
      renderApp();
      const nextSearchEl = document.getElementById("kh-ap-media-search");
      if (nextSearchEl) focusElementWithoutScroll(nextSearchEl);
      return;
    }
    const ticketSearchClear = target.closest("[data-ticket-search-clear]");
    if (ticketSearchClear) {
      state.adminPanel.ticketSearch = "";
      renderApp();
      const nextSearchEl = document.getElementById("kh-ap-ticket-search");
      if (nextSearchEl) focusElementWithoutScroll(nextSearchEl);
      return;
    }
    const utrSearchClear = target.closest("[data-utr-search-clear]");
    if (utrSearchClear) {
      state.adminPanel.utrSearch = "";
      renderApp();
      const nextSearchEl = document.getElementById("kh-ap-utr-search");
      if (nextSearchEl) focusElementWithoutScroll(nextSearchEl);
      return;
    }
    const rhExp = target.closest("[data-rh-expand]");
    if (rhExp) { const id = rhExp.getAttribute("data-rh-expand"); state.rhExpandedId = state.rhExpandedId === id ? null : id; renderApp(); return; }
    const rhView = target.closest("[data-rh-view]");
    if (rhView) {
      const id = rhView.getAttribute("data-rh-view");
      const flat = state.workspace.flats.find((f) => f.id === state.selectedFlatId);
      const prop = flat ? state.workspace.properties.find((p) => p.id === flat.propertyId) : null;
      state.rhViewingProfile = flat && (id === `live_${flat.id}` || id === `active_${flat.id}`)
        ? { id, flatId: flat.id, flatName: flat.flatName, propertyName: prop?.name || "", status: "Active", ...flat }
        : state.workspace.renterHistory.find((h) => h.id === id) || null;
      state.rhLeaveReasonEditing = false;
      state.rhLeaveReasonDraft = "";
      state.rhLeaveReasonSaving = false;
      state.rhLeaveReasonError = "";
      renderApp();
      return;
    }
    const rhEdit = target.closest("[data-rh-edit]");
    if (rhEdit) {
      const id = rhEdit.getAttribute("data-rh-edit");
      const flat = state.workspace.flats.find((f) => f.id === state.selectedFlatId);
      const prop = flat ? state.workspace.properties.find((p) => p.id === flat.propertyId) : null;
      let rec = null;
      if (flat && (id === `live_${flat.id}` || id === `active_${flat.id}`)) {
        rec = { id, isLiveSynthetic: true, flatId: flat.id, flatName: flat.flatName, propertyId: flat.propertyId, propertyName: prop?.name || "", renterId: flat.renterId || flat.uniqueId || "", uniqueId: flat.uniqueId || flat.renterId || "", status: flat.renterStatus || "Active", shiftText: flat.shiftText || "", openingDue: Number(flat.openingDue ?? flat.carriedForwardDue) || 0, openingAdvance: Number(flat.openingAdvance ?? flat.carriedForwardAdvance) || 0, renterName: flat.renterName || "", mobileNumber: flat.mobileNumber || "", altMobileNumber: flat.altMobileNumber || "", aadhaarNumber: flat.aadhaarNumber || "", address: flat.address || "", joinDate: flat.joinDate || "", endDate: flat.endDate || "", shiftedFromFlatId: flat.shiftedFromFlatId || "", shiftedFromFlatName: flat.shiftedFromFlatName || "", shiftedFromPropertyName: flat.shiftedFromPropertyName || "", shiftedDate: flat.shiftedDate || "", shiftedFromDate: flat.shiftedFromDate || flat.shiftedDate || "", shiftedToFlatId: flat.shiftedToFlatId || "", shiftedToFlatName: flat.shiftedToFlatName || "", shiftedToPropertyName: flat.shiftedToPropertyName || "", carriedForwardDue: Number(flat.openingDue ?? flat.carriedForwardDue) || 0, carriedForwardAdvance: Number(flat.openingAdvance ?? flat.carriedForwardAdvance) || 0, carriedForwardAmount: Number(flat.carriedForwardAmount) || 0, carriedForwardType: flat.carriedForwardType || "", rentPaymentMode: flat.rentPaymentMode || "Advance", totalFamilyMembers: flat.totalFamilyMembers || 1, familyMembers: Array.isArray(flat.familyMembers) ? [...flat.familyMembers] : [], rentAmount: Number(flat.rentAmount) || 0, electricityFixedRate: Number(flat.electricityFixedRate) || 0, pngFixedRate: Number(flat.pngFixedRate) || 0, waterFixedRate: Number(flat.waterFixedRate) || 0, electricityMeterNumber: flat.electricityMeterNumber || "", pngMeterNumber: flat.pngMeterNumber || "", waterMeterNumber: flat.waterMeterNumber || "", renterPhotoUrl: flat.renterPhotoUrl || "", aadhaarFrontUrl: flat.aadhaarFrontUrl || "", aadhaarBackUrl: flat.aadhaarBackUrl || "" };
      } else {
        const found = state.workspace.renterHistory.find((h) => h.id === id);
        if (found) rec = { ...found, isLiveSynthetic: false, renterName: found.renterName || "", mobileNumber: found.mobileNumber || "", altMobileNumber: found.altMobileNumber || "", aadhaarNumber: found.aadhaarNumber || "", address: found.address || "", joinDate: found.joinDate || "", endDate: found.endDate || "", rentPaymentMode: found.rentPaymentMode || "Advance", totalFamilyMembers: Number(found.totalFamilyMembers) || 1, familyMembers: Array.isArray(found.familyMembers) ? [...found.familyMembers] : [], rentAmount: Number(found.rentAmount) || 0, electricityFixedRate: Number(found.electricityFixedRate) || 0, pngFixedRate: Number(found.pngFixedRate) || 0, waterFixedRate: Number(found.waterFixedRate) || 0, renterPhotoUrl: found.renterPhotoUrl || "", aadhaarFrontUrl: found.aadhaarFrontUrl || "", aadhaarBackUrl: found.aadhaarBackUrl || "" };
      }
      if (rec) { state.rhEditingDraft = rec; state.rhDocUploadingSlot = ""; renderApp(); }
      return;
    }
    const rhDel = target.closest("[data-rh-delete]");
    if (rhDel) {
      const id = String(rhDel.getAttribute("data-rh-delete") || "").trim();
      const flat = state.workspace.flats.find((f) => f.id === state.selectedFlatId);
      const prop = flat ? state.workspace.properties.find((p) => p.id === flat.propertyId) : null;
      const isLiveSynth = Boolean(flat && (id === `live_${flat.id}` || id === `active_${flat.id}`));
      const rec = isLiveSynth
        ? { id, flatId: flat.id, flatName: flat.flatName, propertyName: prop?.name || "", uniqueId: flat.uniqueId || flat.renterId || "", renterId: flat.renterId || flat.uniqueId || "", renterName: flat.renterName || "Active Tenant", status: flat.renterStatus || "Active" }
        : state.workspace.renterHistory.find((h) => h.id === id) || null;
      if (rec) {
        const recStatus = String(rec.status || "Left").trim() || "Left";
        const recUid = String(rec.uniqueId || rec.renterId || "").trim();
        const flatMatch = state.workspace.flats.find((f) => f.id === (rec.flatId || flat?.id));
        const flatMatchProp = flatMatch ? state.workspace.properties.find((p) => p.id === flatMatch.propertyId) : prop;
        const flatHasOccupant = Boolean(flatMatch && String(flatMatch.renterName || "").trim() && flatMatch.renterStatus !== "Vacant" && flatMatch.renterStatus !== "Left");
        const flatUidNorm = normalizeUniqueId(flatMatch?.uniqueId || flatMatch?.renterId || "");
        const recUidNorm = normalizeUniqueId(recUid);
        const isActiveCard = Boolean(
          flatHasOccupant &&
            (isLiveSynth ||
              (recStatus === "Active" &&
                ((recUidNorm && flatUidNorm && recUidNorm === flatUidNorm) ||
                  (!recUidNorm && String(rec.renterName || "").trim().toLowerCase() === String(flatMatch.renterName || "").trim().toLowerCase()))))
        );
        const unitLabel = [rec.propertyName || flatMatchProp?.name, rec.flatName || flatMatch?.flatName].filter(Boolean).join(" — ");
        const previewDel = deleteRenterHistoryRecordFromWorkspace({ workspace: state.workspace, recordId: id, flatId: rec.flatId || flatMatch?.id || "" });
        const delBillsCount = previewDel.deletedBillIds ? previewDel.deletedBillIds.length : 0;
        openDeleteConfirmModal({
          kind: "renter_history",
          title: isActiveCard ? "Delete Active Renter, Bills & Unique ID?" : "Delete Renter, Bills & Unique ID?",
          detail: isActiveCard
            ? `This will permanently delete this active renter, ${delBillsCount} bill(s), and their Unique ID from the flat, Renter History, and uploaded files, and reset the flat to Vacant.`
            : `This will permanently delete this renter, ${delBillsCount} bill(s), and their Unique ID from Renter History and uploaded files.`,
          cancelLabel: "No, Cancel",
          confirmLabel: "Yes, Delete",
          recordId: id,
          flatId: rec.flatId || flatMatch?.id || "",
          summaryRows: [
            { label: "Renter Name", value: rec.renterName || "Tenant", highlight: true },
            { label: "Status", value: recStatus },
            recUid ? { label: "Unique ID", value: `${recUid}${previewDel.shouldDeleteFirebaseRenter ? " (Will be permanently deleted)" : " (Kept for other active flat)"}` } : null,
            { label: "Renter Bills", value: `${delBillsCount} ${delBillsCount === 1 ? "bill" : "bills"} will be deleted`, highlight: delBillsCount > 0 },
            unitLabel ? { label: "Flat / Unit", value: unitLabel } : null,
          ].filter(Boolean),
        });
      }
      return;
    }
    const rhDocDel = target.closest("[data-rh-doc-delete]");
    if (rhDocDel && state.rhEditingDraft) {
      const slot = rhDocDel.getAttribute("data-rh-doc-delete");
      const urlField = slot === "aadhaarFront" ? "aadhaarFrontUrl" : slot === "aadhaarBack" ? "aadhaarBackUrl" : "renterPhotoUrl";
      const prevUrl = state.rhEditingDraft[urlField];
      state.rhEditingDraft[urlField] = "";
      if (prevUrl) { const prevFid = extractGoogleDriveFileId(prevUrl); if (prevFid) deletePhotoFromGoogleDrive({ fileId: prevFid, fileUrl: prevUrl }).catch(() => {}); }
      renderApp();
      showToast("Document removed from draft. Click Save Changes to persist.");
      return;
    }
    const gm = target.closest("[data-graph-mode]");
    if (gm) { state.graphMode = gm.getAttribute("data-graph-mode"); renderApp(); return; }
    const gb = target.closest("[data-graph-bill]");
    if (gb) { state.graphSelectedId = gb.getAttribute("data-graph-bill"); renderApp(); return; }
    const renterModeBtn = target.closest("[data-renter-mode-opt]");
    if (renterModeBtn) { if (typeof syncAddRenterPaymentModeUI === "function") syncAddRenterPaymentModeUI(renterModeBtn.getAttribute("data-renter-mode-opt") || "Advance"); return; }
    const profSubBtn = target.closest("[data-profile-subpage]");
    if (profSubBtn) {
      const nextSub = profSubBtn.getAttribute("data-profile-subpage") || "";
      if (typeof applyProfileSubPageOpen === "function") applyProfileSubPageOpen(state, nextSub);
      if (nextSub === "addRenter" && typeof syncAddRenterFirebaseUsersBackground === "function") syncAddRenterFirebaseUsersBackground();
      updateCurrentPageUrlParam("sub", nextSub);
      renderApp();
      return;
    }
    const profBackBtn = target.closest("[data-profile-back]");
    if (profBackBtn) {
      if (typeof applyProfileBackNavigation === "function") applyProfileBackNavigation(state);
      updateCurrentPageUrlParam("sub", "");
      renderApp();
      return;
    }
    const passEyeBtn = target.closest("[data-toggle-pass-vis]");
    if (passEyeBtn) {
      const targetId = passEyeBtn.getAttribute("data-toggle-pass-vis") || "";
      if (typeof toggleChangePasswordVisibility === "function") {
        toggleChangePasswordVisibility(targetId, passEyeBtn);
      }
      return;
    }
    if (target.closest("#kh-prof-otp-back-btn")) {
      if (state.profileEmailOtp && state.profileEmailOtp.busy) return;
      state.profileEmailOtp = null;
      state.profileFormError = null;
      renderApp();
      document.getElementById("kh-prof-email-input")?.focus();
      return;
    }
    if (target.closest("#kh-prof-resend-otp-btn")) {
      const otpState = state.profileEmailOtp;
      if (!otpState || otpState.busy) return;
      otpState.busy = true;
      state.profileFormError = null;
      renderApp();
      try {
        const resendRes = await sendProfileEmailVerificationOtp(otpState.email, {
          userId: state.session?.id || state.session?.userId || "",
        });
        if (!state.profileEmailOtp) return;
        state.profileEmailOtp.busy = false;
        if (!resendRes.ok) {
          state.profileFormError = resendRes.error;
        } else {
          state.profileEmailOtp.otpInput = "";
          state.profileEmailOtp.expiresAt = resendRes.expiresAt;
          state.profileEmailOtp.info = `A new 6-digit OTP has been sent to ${resendRes.email}. Enter it within 5 minutes to confirm and save.`;
          showToast(`6-digit OTP resent to ${resendRes.email}.`);
        }
      } catch {
        if (state.profileEmailOtp) state.profileEmailOtp.busy = false;
        state.profileFormError = "Unable to resend OTP right now. Please try again.";
      }
      renderApp();
      document.getElementById("kh-prof-email-otp-input")?.focus();
      return;
    }
    const themeBtn = target.closest("[data-theme-option]");
    if (themeBtn) { handleChangeTheme(themeBtn.getAttribute("data-theme-option")); return; }
    const rfBtn = target.closest("[data-reg-role]");
    if (rfBtn) { state.registerRoleFilter = rfBtn.getAttribute("data-reg-role"); renderApp(); return; }
    const euBtn = target.closest("[data-edit-user]");
    if (euBtn) {
      const u = state.users.find((x) => x.id === euBtn.getAttribute("data-edit-user"));
      state.editingUser = u ? { ...u, permissions: (u.role === "viewer" || u.role === "manager") ? normalizeRolePermissions(u.role, u.permissions, u.allowedModules) : undefined } : null;
      renderApp();
      return;
    }
    const tbBtn = target.closest("[data-toggle-block]");
    if (tbBtn) {
      const uid = tbBtn.getAttribute("data-toggle-block");
      const u = state.users.find((x) => x.id === uid);
      if (u) {
        if (isSameUserAccount(state.session, u)) { showToast("You cannot block your own currently logged-in account."); return; }
        const nextBlocked = !u.isBlocked;
        state.users = state.users.map((x) => (x.id === uid ? { ...x, isBlocked: nextBlocked } : x));
        saveLocalFallback(STORAGE_KEYS.LOCAL_USERS, state.users);
        await updateFirebaseUser(uid, { isBlocked: nextBlocked });
        showToast(nextBlocked ? "User blocked successfully." : "User unblocked successfully.");
        renderApp();
      }
      return;
    }
    const duBtn = target.closest("[data-delete-user]");
    if (duBtn) {
      const uid = duBtn.getAttribute("data-delete-user");
      const u = state.users.find((x) => x.id === uid);
      if (u && isSameUserAccount(state.session, u)) { showToast("You cannot delete your own currently logged-in account."); return; }
      openDeleteConfirmModal({ kind: "user", title: "Delete User Account?", detail: "This user ID will be permanently deleted.", userId: uid, summaryRows: u ? [{ label: "Full Name", value: u.name || "" }, { label: "Email ID / Role", value: `${u.email || u.userId || ""} (${String(u.role || "").toUpperCase()})` }] : [] });
      return;
    }
    const docDownloadBtn = target.closest("[data-doc-download]");
    if (docDownloadBtn && state.profileDraft) {
      const key = docDownloadBtn.getAttribute("data-doc-download");
      const urlField = key === "aadhaarFront" ? "aadhaarFrontUrl" : key === "aadhaarBack" ? "aadhaarBackUrl" : "renterPhotoUrl";
      const rawUrl = String(state.profileDraft[urlField] || "").trim();
      if (!rawUrl) { showToast("No uploaded photo found to download."); return; }
      const flat = state.workspace.flats.find((f) => f.id === state.selectedFlatId);
      const safeBase = `${String(normalizeUniqueId(flat?.uniqueId || flat?.renterId || "") || flat?.flatName || "Renter").replace(/[^a-zA-Z0-9_-]+/g, "_")}_${key}`;
      const imgUrl = resolveRenterAvatarUrl(rawUrl) || rawUrl;
      const driveIdMatch = /\/d\/([a-zA-Z0-9_-]+)/.exec(imgUrl) || /[?&]id=([a-zA-Z0-9_-]+)/.exec(rawUrl);
      const directDownloadFallback = driveIdMatch?.[1] ? `https://drive.google.com/uc?export=download&id=${driveIdMatch[1]}` : imgUrl;
      docDownloadBtn.disabled = true;
      try {
        let triggered = false;
        try {
          const res = await fetch(imgUrl, { mode: "cors" });
          if (res.ok) {
            const blob = await res.blob(), ext = blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg", objUrl = URL.createObjectURL(blob);
            const a = document.createElement("a"); a.href = objUrl; a.download = `${safeBase}.${ext}`; document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
            triggered = true;
          }
        } catch {}
        if (!triggered) { const a = document.createElement("a"); a.href = directDownloadFallback; a.download = `${safeBase}.jpg`; a.target = "_blank"; a.rel = "noopener noreferrer"; document.body.appendChild(a); a.click(); a.remove(); }
        showToast("Downloading document image...");
      } finally { docDownloadBtn.disabled = false; }
      return;
    }
    const docDeleteBtn = target.closest("[data-doc-delete]");
    if (docDeleteBtn && state.profileDraft) {
      const flat = state.workspace.flats.find((f) => f.id === state.selectedFlatId);
      if (getRenterProfileAccessState(flat).fieldsDisabled) return;
      const key = docDeleteBtn.getAttribute("data-doc-delete");
      const docLabel = key === "aadhaarFront" ? "Aadhaar Front" : key === "aadhaarBack" ? "Aadhaar Back" : "Renter Photo";
      openDeleteConfirmModal({ kind: "kyc_photo", title: `Delete ${docLabel}?`, detail: "This will permanently delete the uploaded photo.", docKey: key, docLabel, summaryRows: [{ label: "Document", value: docLabel }, flat ? { label: "Flat / Renter", value: [flat.flatName, flat.renterName].filter(Boolean).join(" — ") } : null].filter(Boolean) });
      return;
    }
    const calcPhotoDeleteBtn = target.closest("[data-calc-photo-delete]");
    if (calcPhotoDeleteBtn && state.calcDraft && !isCalcDraftReadOnlyLocked()) {
      const slot = calcPhotoDeleteBtn.getAttribute("data-calc-photo-delete");
      const d = state.calcDraft, isPaymentProof = slot === "paymentProof";
      const rawUrl = String(d[isPaymentProof ? "paymentProofUrl" : `${slot}Photo`] || "").trim();
      const driveLink = String(d[isPaymentProof ? "paymentProofDriveLink" : `${slot}PhotoDriveLink`] || rawUrl).trim();
      const storedFileId = String(d[isPaymentProof ? "paymentProofFileId" : `${slot}PhotoFileId`] || "").trim();
      if (!rawUrl && !driveLink && !storedFileId) return;
      const slotLabel = isPaymentProof ? "Payment Proof Photo" : slot === "elec" ? "Electricity Sub-Meter Photo" : slot === "png" ? "PNG Gas Sub-Meter Photo" : "Water Sub-Meter Photo";
      openDeleteConfirmModal({ kind: "calc_photo", title: `Delete ${slotLabel}?`, detail: "This will permanently remove the photo from this bill.", slot, slotLabel, summaryRows: [{ label: "Photo Type", value: slotLabel }] });
      return;
    }
    const shiftSelectEl = target.closest("[data-shift-select-flat]");
    if (shiftSelectEl && !state.profileShiftSubmitting) {
      const chosenId = shiftSelectEl.getAttribute("data-shift-select-flat") || "";
      if (chosenId) { state.profileShiftTargetFlatId = chosenId; renderApp(); }
      return;
    }
    const actionEl = target.closest("[data-action]");
    if (!actionEl) return;
    const action = actionEl.getAttribute("data-action");
    if (action === "back-to-flats") navigateToPage("home");
    else if (action === "open-search") { state.searchOpen = true; renderApp(); setTimeout(() => document.getElementById("kh-header-search-input")?.focus(), 20); }
    else if (action === "close-search") { state.searchOpen = false; state.searchQuery = ""; renderApp(); }
    else if (action === "close-gs-profile") { state.globalSearchProfileKey = null; state.globalSearchProfileFallback = null; resetGsLeaveReasonState(); renderApp(); }
    else if (action === "close-receipt") { state.receiptBill = null; state.receiptWhatsAppMenuOpen = false; renderApp(); }
    else if (action === "logout") await handleLogout();
    else if (action === "conflict-ok") await handleConflictLogout();
    else if (action === "account-blocked-ok") await handleBlockedAccountLogout();
    else if (action === "unlock-saved-bill-edit" && state.calcDraft) {
      const flat = state.workspace.flats.find((f) => f.id === state.calcDraft.flatId);
      const existingBill = flat ? findSavedBillForMonth(flat, state.workspace.bills.filter((b) => b.flatId === flat.id), state.calcDraft.billingMonthKey) : null;
      if (flat && existingBill) {
        const frozenBill = getImmutableReceiptData(existingBill);
        state.editingBill = frozenBill;
        state.editingBillOriginTab = "calculation";
        initCalcDraft(flat, frozenBill);
        renderApp();
        showToast(`Unlocked ${frozenBill.billingMonth || formatMonthLabel(state.calcDraft.billingMonthKey)} receipt for editing.`);
      }
    } else if (action === "cancel-edit-bill") {
      const prevEditing = state.editingBill, prevOrigin = state.editingBillOriginTab;
      const flat = state.workspace.flats.find((f) => f.id === (state.calcDraft?.flatId || prevEditing?.flatId || state.selectedFlatId));
      const restoreKey = prevEditing ? (resolveBillMonthKey(prevEditing) || prevEditing.billingMonthKey) : state.calcDraft?.billingMonthKey;
      state.editingBill = null; state.editingBillOriginTab = null;
      if (prevOrigin === "history") { state.calcDraft = null; state.flatActiveTab = "history"; }
      else if (flat && restoreKey) applyCalcMonthSelection(flat, restoreKey);
      else state.calcDraft = null;
      renderApp();
    } else if (action === "toggle-edit-rent" && !isCalcDraftReadOnlyLocked()) {
      if (!state.calcEditingBaseRent) {
        state.calcBeforeEditBaseRent = state.calcDraft ? state.calcDraft.baseRent : 0;
        state.calcEditingBaseRent = true;
        renderApp();
        const rentInp = document.querySelector('[data-testid="calc-base-rent-input"]');
        if (rentInp instanceof HTMLInputElement) { rentInp.focus(); rentInp.select(); }
      } else {
        if (state.calcDraft && state.calcBeforeEditBaseRent !== null && state.calcBeforeEditBaseRent !== undefined) state.calcDraft.baseRent = state.calcBeforeEditBaseRent;
        state.calcBeforeEditBaseRent = null; state.calcEditingBaseRent = false; renderApp();
      }
    } else if (action === "save-edit-rent" && state.calcDraft && !isCalcDraftReadOnlyLocked()) {
      const rentInp = document.querySelector('[data-testid="calc-base-rent-input"]');
      const parsedRent = Math.max(0, roundMoney(Number(rentInp instanceof HTMLInputElement ? rentInp.value : state.calcDraft.baseRent) || 0));
      const overrideKey = `${state.calcDraft.flatId}__${state.calcDraft.billingMonthKey}`;
      state.calcDraft.baseRent = parsedRent;
      markCalcFieldTouched("baseRent");
      if (!state.editingBill) state.monthCalcOverrides[overrideKey] = { ...(state.monthCalcOverrides[overrideKey] || {}), baseRent: parsedRent };
      state.calcBeforeEditBaseRent = null; state.calcEditingBaseRent = false; renderApp();
      showToast(`Base Rent saved for ${state.calcDraft.billingMonth || formatMonthLabel(state.calcDraft.billingMonthKey)} only.`);
    } else if (action === "auto-late-fee" && state.calcDraft && !isCalcDraftReadOnlyLocked()) {
      const res = calculateAutoLateFee(state.calcDraft.billingDate, 5, 100, Number(state.calcDraft.baseRent) || 0);
      state.calcDraft.lateFeeAmount = res.fee;
      markCalcFieldTouched("lateFeeAmount");
      showToast(res.daysLate > 0 ? `Auto Late Fee applied: ₹${formatINR(res.fee)} (${res.daysLate} days late).` : "No late fee — billing date is within grace period.");
      renderApp();
    } else if (action === "open-split-modal" && !isCalcDraftReadOnlyLocked()) { state.calcSplitModalOpen = true; renderApp(); }
    else if (action === "close-split-modal") { state.calcSplitModalOpen = false; renderApp(); }
    else if (action === "add-installment" && state.calcDraft && !isCalcDraftReadOnlyLocked()) {
      const amt = Number(document.getElementById("kh-inst-amt")?.value || 0);
      if (amt > 0) {
        state.calcDraft.installments.push({ id: `inst_${Date.now()}`, amount: amt, mode: document.getElementById("kh-inst-mode")?.value || "UPI", date: document.getElementById("kh-inst-date")?.value || getISTDateString(), note: (document.getElementById("kh-inst-note")?.value || "").trim() });
        state.calcDraft.totalPaid = sumSplitInstallments(state.calcDraft.installments);
        state.calcDraft.paymentMode = "Split";
        markCalcFieldTouched("installments"); markCalcFieldTouched("totalPaid"); markCalcFieldTouched("paymentMode");
        renderApp();
      }
    } else if (action === "open-family-modal") {
      const currentFlat = state.workspace.flats.find((f) => f.id === (state.profileDraft?.flatId || state.selectedFlatId));
      if (getRenterProfileAccessState(currentFlat).fieldsDisabled) return;
      resetProfileFamilyFormDraft();
      state.profileFamilySaving = false;
      state.profileFamilyModalOpen = true;
      renderApp();
    } else if (action === "close-family-modal") {
      if (state.profileFamilySaving) return;
      resetProfileFamilyFormDraft();
      state.profileFamilyModalOpen = false;
      renderApp();
    } else if (action === "cancel-edit-family-member") {
      if (state.profileFamilySaving) return;
      resetProfileFamilyFormDraft();
      renderApp();
    } else if ((action === "add-family-member" || action === "save-edit-family-member") && state.profileDraft) {
      if (state.profileFamilySaving) return;
      const currentFlat = state.workspace.flats.find((f) => f.id === state.profileDraft.flatId);
      if (getRenterProfileAccessState(currentFlat).fieldsDisabled) return;
      const nameEl = document.getElementById("kh-fm-name");
      const relEl = document.getElementById("kh-fm-rel");
      const ageEl = document.getElementById("kh-fm-age");
      const fmMobEl = document.getElementById("kh-fm-mob");
      const fmAadhaarEl = document.getElementById("kh-fm-aadhaar");
      const draft = state.profileFamilyFormDraft || {};
      const name = String(nameEl ? nameEl.value : draft.name || "").trim();
      if (!name) {
        showToast("Please enter the family member's name.");
        if (nameEl) nameEl.focus();
        return;
      }
      const rawMob = String(fmMobEl ? fmMobEl.value : draft.mobile || "");
      const fmPhoneCheck = validateIndianPhone(rawMob, { required: false, label: "Family Member Mobile" });
      if (!fmPhoneCheck.valid) {
        if (fmMobEl) fmMobEl.focus();
        showToast(fmPhoneCheck.error);
        return;
      }
      const rawAadhaar = String(fmAadhaarEl ? fmAadhaarEl.value : draft.aadhaar || "");
      const fmAadhaarCheck = validateOptionalAadhaar(rawAadhaar);
      if (!fmAadhaarCheck.valid) {
        if (fmAadhaarEl) fmAadhaarEl.focus();
        showToast(fmAadhaarCheck.error);
        return;
      }
      const isEditAction = action === "save-edit-family-member" && Boolean(state.profileFamilyEditId);
      const targetMemberId = isEditAction ? String(state.profileFamilyEditId) : `fm_${Date.now()}`;
      const memberPayload = {
        id: targetMemberId,
        name,
        relation: String(relEl ? relEl.value : draft.relation || "").trim() || "Family",
        age: String(ageEl ? ageEl.value : draft.age || "").trim(),
        mobile: fmPhoneCheck.formattedStorage,
        aadhaar: fmAadhaarCheck.formatted,
      };
      const upserted = upsertFamilyMemberInList(state.profileDraft.familyMembers || [], memberPayload);
      if (!upserted.ok) {
        showToast(upserted.error || "Unable to save family member.");
        return;
      }
      resetProfileFamilyFormDraft();
      await persistProfileFamilyMembers(
        upserted.list,
        upserted.isEdit ? "Family member updated & saved." : "Family member added & saved."
      );
    } else if (action === "open-shift-modal") {
      const currentFlat = state.workspace.flats.find((f) => f.id === state.selectedFlatId);
      const effectiveName = String((state.profileDraft && state.profileDraft.flatId === state.selectedFlatId ? state.profileDraft.renterName : currentFlat?.renterName) || "").trim();
      const effectiveStatus = String((state.profileDraft && state.profileDraft.flatId === state.selectedFlatId ? state.profileDraft.renterStatus : currentFlat?.renterStatus) || "").trim();
      if (!currentFlat || !effectiveName || effectiveStatus === "Vacant") { showToast("This flat is currently vacant. Assign an active renter before shifting."); return; }
      state.profileShiftPropertyFilter = "all"; state.profileShiftTargetFlatId = ""; state.profileShiftSubmitting = false; state.profileShiftModalOpen = true; renderApp();
    } else if (action === "close-shift-modal") {
      if (state.profileShiftSubmitting) return;
      state.profileShiftModalOpen = false; state.profileShiftPropertyFilter = "all"; state.profileShiftTargetFlatId = ""; renderApp();
    } else if (action === "confirm-shift-flat" && state.selectedFlatId) {
      if (state.profileShiftSubmitting) return;
      const targetId = String(state.profileShiftTargetFlatId || "").trim();
      const src = state.workspace.flats.find((f) => f.id === state.selectedFlatId);
      const dst = state.workspace.flats.find((f) => f.id === targetId);
      const srcProp = src ? state.workspace.properties.find((p) => p.id === src.propertyId) || null : null;
      const dstProp = dst ? state.workspace.properties.find((p) => p.id === dst.propertyId) || null : null;
      if (!src || !dst) { showToast("Please select a vacant destination flat."); return; }
      const shiftResult = executeFlatShiftTransfer({ sourceFlat: src, sourceDraft: state.profileDraft && state.profileDraft.flatId === src.id ? state.profileDraft : null, sourceProperty: srcProp, targetFlat: dst, targetProperty: dstProp, existingHistory: state.workspace.renterHistory, bills: state.workspace.bills, nowMs: Date.now() });
      if (!shiftResult.ok || !shiftResult.shiftedTargetFlat || !shiftResult.vacatedSourceFlat) { showToast(shiftResult.error || "Unable to shift renter."); return; }
      const { shiftedTargetFlat, vacatedSourceFlat, archivedShiftedRecord, activeTargetHistoryRecord, nextHistory } = shiftResult;
      state.profileShiftSubmitting = true;
      renderApp();
      try {
        const shiftApiRes = await callAppsScript("shift_flat", { sourceFlatId: src.id, targetFlatId: dst.id, sourceFlat: vacatedSourceFlat, targetFlat: shiftedTargetFlat, archivedRecord: archivedShiftedRecord || null, activeTargetHistoryRecord: activeTargetHistoryRecord || null }).catch(() => null);
        let finalTargetFlat = shiftedTargetFlat;
        const finalSourceFlat = { ...vacatedSourceFlat, familyMembers: [], totalFamilyMembers: 0, renterStatus: "Vacant", status: "Vacant", shiftText: "", openingDue: 0, openingAdvance: 0, due: 0, advance: 0, carriedForwardDue: 0, carriedForwardAdvance: 0, carriedForwardAmount: 0, carriedForwardType: "" };
        let finalArchivedRecord = archivedShiftedRecord, finalActiveTargetHistory = activeTargetHistoryRecord, finalNextHistory = nextHistory;
        const shiftServerData = shiftApiRes && shiftApiRes.ok ? (shiftApiRes.data && typeof shiftApiRes.data === "object" ? shiftApiRes.data : shiftApiRes.raw || shiftApiRes) : null;
        if (shiftServerData && (Number.isFinite(Number(shiftServerData.netBalance)) || Number.isFinite(Number(shiftServerData.openingDue)) || Number.isFinite(Number(shiftServerData.dueAmount)) || Number.isFinite(Number(shiftServerData.openingAdvance)) || Number.isFinite(Number(shiftServerData.advanceAmount)))) {
          const srvDue = Number.isFinite(Number(shiftServerData.openingDue ?? shiftServerData.dueAmount)) ? Math.max(0, roundMoney(Number(shiftServerData.openingDue ?? shiftServerData.dueAmount))) : (Number(shiftServerData.netBalance) < 0 ? roundMoney(Math.abs(Number(shiftServerData.netBalance))) : 0);
          const srvAdv = Number.isFinite(Number(shiftServerData.openingAdvance ?? shiftServerData.advanceAmount)) ? Math.max(0, roundMoney(Number(shiftServerData.openingAdvance ?? shiftServerData.advanceAmount))) : (Number(shiftServerData.netBalance) > 0 ? roundMoney(Number(shiftServerData.netBalance)) : 0);
          const srvCfAmt = srvDue > 0 ? srvDue : srvAdv > 0 ? srvAdv : 0;
          const srvCfType = srvDue > 0 ? "pending_due" : srvAdv > 0 ? "advance" : "";
          const srvNewShiftText = String(shiftServerData.shiftText || shiftedTargetFlat.shiftText || "").trim();
          const srvOldShiftText = String(shiftServerData.oldShiftText || archivedShiftedRecord?.shiftText || "").trim();
          const srvRemBal = srvDue > 0 ? srvDue : srvAdv > 0 ? -srvAdv : 0;
          const srvFamily =
            Array.isArray(shiftServerData.targetFlat?.familyMembers) && shiftServerData.targetFlat.familyMembers.length > 0
              ? shiftServerData.targetFlat.familyMembers
              : shiftedTargetFlat.familyMembers;
          const srvTotalFamily = Math.max(
            Array.isArray(srvFamily) && srvFamily.length > 0 ? srvFamily.length + 1 : 1,
            Number(shiftServerData.targetFlat?.totalFamilyMembers ?? shiftedTargetFlat.totalFamilyMembers) || 0
          );
          finalTargetFlat = { ...shiftedTargetFlat, familyMembers: srvFamily, totalFamilyMembers: srvTotalFamily, status: "Active", renterStatus: "Active", shiftText: srvNewShiftText, openingDue: srvDue, openingAdvance: srvAdv, due: srvDue, advance: srvAdv, remainingBalance: srvRemBal, carriedForwardDue: srvDue, carriedForwardAdvance: srvAdv, carriedForwardAmount: srvCfAmt, carriedForwardType: srvCfType };
          if (archivedShiftedRecord) {
            const srvArchivedId = String(shiftServerData.archivedRecord?.id || archivedShiftedRecord.id);
            finalArchivedRecord = { ...archivedShiftedRecord, id: srvArchivedId, status: "Shifted", shiftText: srvOldShiftText, openingDue: 0, openingAdvance: 0, due: 0, advance: 0, remainingBalance: 0, carriedForwardDue: 0, carriedForwardAdvance: 0, carriedForwardAmount: 0, carriedForwardType: "" };
          }
          if (activeTargetHistoryRecord) {
            const srvActiveId = String(shiftServerData.activeTargetHistoryRecord?.id || activeTargetHistoryRecord.id);
            finalActiveTargetHistory = { ...activeTargetHistoryRecord, familyMembers: srvFamily.map((fm) => ({ ...fm })), totalFamilyMembers: srvTotalFamily, id: srvActiveId, status: "Active", shiftText: srvNewShiftText, openingDue: srvDue, openingAdvance: srvAdv, due: srvDue, advance: srvAdv, remainingBalance: srvRemBal, carriedForwardDue: srvDue, carriedForwardAdvance: srvAdv, carriedForwardAmount: srvCfAmt, carriedForwardType: srvCfType };
          }
          if (Array.isArray(nextHistory)) finalNextHistory = nextHistory.map((item) => activeTargetHistoryRecord && item.id === activeTargetHistoryRecord.id ? finalActiveTargetHistory : archivedShiftedRecord && item.id === archivedShiftedRecord.id ? finalArchivedRecord : item);
        } else {
          await submitFormDataToAppsScript(buildFlatFormData(finalTargetFlat)).catch(() => {});
          await submitFormDataToAppsScript(buildRenterFormData({ flat: finalTargetFlat, prop: dstProp, isNewAssignment: false, recordId: finalActiveTargetHistory?.id || "" })).catch(() => {});
          if (finalArchivedRecord) await submitFormDataToAppsScript(buildRenterFormData({ flat: { ...src, ...finalArchivedRecord, id: src.id, status: "Shifted", renterStatus: "Shifted" }, prop: srcProp, isNewAssignment: false, historyOnly: true, recordId: finalArchivedRecord.id })).catch(() => {});
          await submitFormDataToAppsScript(buildFlatFormData(finalSourceFlat)).catch(() => {});
        }
        await syncShiftedFlatToFirestore({ sourceFlat: src, shiftedTargetFlat: finalTargetFlat, targetPropertyName: dstProp?.name || "" }).catch(() => {});
        saveFlatUtilityRates(finalTargetFlat, { elec: finalTargetFlat.electricityFixedRate, png: finalTargetFlat.pngFixedRate, water: finalTargetFlat.waterFixedRate }, true);
        saveFlatRentSchedule(finalTargetFlat, finalTargetFlat.rentHistory || []);
        saveFlatUtilityRates(src, { elec: 0, png: 0, water: 0 }, true); saveFlatUtilityRates(finalSourceFlat, { elec: 0, png: 0, water: 0 }, true);
        saveFlatRentSchedule(src, []); saveFlatRentSchedule(finalSourceFlat, []);
        await syncRenterShiftToFirebaseAccount({ uniqueId: finalTargetFlat.uniqueId || finalTargetFlat.renterId || "", renterName: finalTargetFlat.renterName || "", sourcePropertyName: srcProp?.name || "", sourceFlatName: src.flatName || "", targetPropertyName: dstProp?.name || "", targetFlatName: finalTargetFlat.flatName || "" }).catch(() => {});
        state.workspace = { ...state.workspace, flats: state.workspace.flats.map((f) => f.id === src.id ? finalSourceFlat : f.id === dst.id ? finalTargetFlat : f), renterHistory: finalNextHistory || state.workspace.renterHistory };
        saveWorkspaceSessionCache(state.workspace);
        state.profileFamilyModalOpen = false; resetProfileFamilyFormDraft(); state.profileFamilySaving = false;
        state.profileShiftModalOpen = false; state.profileShiftPropertyFilter = "all"; state.profileShiftTargetFlatId = ""; state.profileShiftSubmitting = false;
        clearCalcOverridesForFlat(src.id); clearCalcOverridesForFlat(dst.id);
        state.selectedPropertyId = dst.propertyId; state.selectedFlatId = dst.id; state.flatActiveTab = "profile"; state.profileDraft = null; state.calcDraft = null; state.lastSheetSyncMs = Date.now();
        updateCurrentPageUrlParam("flatId", dst.id); updateCurrentPageUrlParam("tab", "profile");
        renderApp();
        showToast(`Shifted ${finalTargetFlat.renterName} from ${src.flatName} to ${dstProp?.name ? `${dstProp.name} – ` : ""}${dst.flatName}.`);
      } catch (err) { state.profileShiftSubmitting = false; renderApp(); showToast(err instanceof Error ? err.message : "Failed to shift renter."); }
    } else if (action === "save-renter-profile" || action === "save-utility-rates" || action === "save-bhk" || action === "save-checklist") {
      const flat = state.workspace.flats.find((f) => f.id === state.selectedFlatId);
      const prop = flat ? state.workspace.properties.find((p) => p.id === flat.propertyId) : null;
      if (flat && state.profileDraft) {
        const d = state.profileDraft;
        const nextFlatName = (d.flatName || flat.flatName || "").trim() || flat.flatName;
        if (action === "save-utility-rates" && hasDuplicateFlatName(state.workspace.flats, flat.propertyId, nextFlatName, flat.id)) { showToast(DUPLICATE_FLAT_ERROR); return; }
        const profileAccess = getRenterProfileAccessState(flat);
        if (profileAccess.fieldsDisabled) {
          showToast("This flat is currently Vacant. Add a new renter from the Add Renter section.");
          return;
        }
        if (action === "save-renter-profile") {
          if (state.profileSaving) return;
          if (!profileAccess.canSaveRenterProfile) {
            showToast("This flat is currently Vacant. Add a new renter from the Add Renter section.");
            return;
          }
          if (d.renterStatus !== "Left" && !String(d.renterName || "").trim()) {
            showToast("Renter Name is required for an Active renter.");
            return;
          }
          const profAadhaarCheck = validateOptionalAadhaar(d.aadhaarNumber);
          if (!profAadhaarCheck.valid) { showToast(profAadhaarCheck.error); return; }
          d.aadhaarNumber = profAadhaarCheck.formatted;
          const mobCheck = validateIndianPhone(d.mobileNumber, { required: false, label: "Mobile Number" });
          if (!mobCheck.valid) { showToast(mobCheck.error); return; }
          const altMobCheck = validateIndianPhone(d.altMobileNumber, { required: false, label: "Alternative Mobile" });
          if (!altMobCheck.valid) { showToast(altMobCheck.error); return; }
          d.mobileNumber = mobCheck.formattedStorage; d.altMobileNumber = altMobCheck.formattedStorage;
        }
        if (action === "save-utility-rates") {
          const propPhoneCheck = validateIndianPhone(d.propPhone, { required: false, label: "Owner Contact Phone" });
          if (!propPhoneCheck.valid) { showToast(propPhoneCheck.error); return; }
          d.propPhone = propPhoneCheck.formattedStorage;
        }
        const nowSaveMs = Date.now();
        const isArchivingOnLeft = action === "save-renter-profile" && !profileAccess.isVacant && d.renterStatus === "Left";
        const updatedProp = prop ? { ...prop, address: d.propAddress, upiId: d.propUpiId, upiDisplayName: d.propUpiName, ownerPhone: formatIndianPhoneForStorage(d.propPhone) } : null;
        if (isArchivingOnLeft) {
          const { archivedRecord, resetFlat, nextHistory } = archiveAndResetFlatOnLeft({ flat, draft: d, property: updatedProp || prop, existingHistory: state.workspace.renterHistory, nowMs: nowSaveMs });
          saveFlatRentSchedule(resetFlat, []); saveFlatUtilityRates(resetFlat, { elec: 0, png: 0, water: 0 }, true);
          state.profileFamilyModalOpen = false; state.profileShiftModalOpen = false;
          state.calcDraft = null; state.profileSaving = true; actionEl.disabled = true; renderApp();
          try {
            await submitFormDataToAppsScript(buildRenterFormData({ flat: { ...flat, ...archivedRecord, id: flat.id, renterStatus: "Left" }, prop: updatedProp || prop, isNewAssignment: false, historyOnly: true, recordId: archivedRecord.id, files: { renterPhoto: d.renterPhotoFile, aadhaarFront: d.aadhaarFrontFile, aadhaarBack: d.aadhaarBackFile } }));
            await submitFormDataToAppsScript(buildFlatFormData(resetFlat));
            state.workspace = { ...state.workspace, flats: state.workspace.flats.map((f) => (f.id === flat.id ? resetFlat : f)), properties: updatedProp ? state.workspace.properties.map((p) => (p.id === updatedProp.id ? updatedProp : p)) : state.workspace.properties, renterHistory: nextHistory };
            saveWorkspaceSessionCache(state.workspace);
            await syncRenterLeaveToFirebaseAccount({ uniqueId: archivedRecord.uniqueId || archivedRecord.renterId || flat.uniqueId || flat.renterId || "", propertyName: (updatedProp || prop)?.name || "", flatName: archivedRecord.flatName || flat.flatName || "", excludeFlatId: flat.id }).catch(() => {});
            clearCalcOverridesForFlat(flat.id);
            state.profileDraft = null; state.calcDraft = null; state.profileSaving = false; state.lastSheetSyncMs = Date.now(); renderApp();
            showToast("Renter moved to Renter History & flat status changed to Vacant.");
          } catch (err) { state.profileSaving = false; renderApp(); showToast(err instanceof Error ? err.message : "Failed to archive renter."); }
          finally { state.profileSaving = false; const latestFlat = state.workspace.flats.find((f) => f.id === flat.id); if (!getRenterProfileAccessState(latestFlat).isVacant) actionEl.disabled = false; }
        } else {
          const preserveVacant = profileAccess.isVacant;
          const resolvedRenterStatus = preserveVacant ? "Vacant" : d.renterStatus === "Left" ? "Left" : "Active";
          const isMarkingLeft = resolvedRenterStatus === "Left" && flat.renterStatus !== "Left";
          const isReactivating = resolvedRenterStatus === "Active" && (flat.renterStatus === "Left" || flat.renterStatus === "Vacant");
          const baseUpdatedFlat = { ...flat, renterName: preserveVacant ? "" : d.renterName, mobileNumber: preserveVacant ? "" : d.mobileNumber, altMobileNumber: preserveVacant ? "" : d.altMobileNumber, aadhaarNumber: preserveVacant ? "" : formatAadhaarNumber(d.aadhaarNumber), address: preserveVacant ? "" : d.address, rentPaymentMode: preserveVacant ? "Advance" : d.rentPaymentMode || "Advance", totalFamilyMembers: preserveVacant ? 0 : Number(d.totalFamilyMembers) || 0, familyMembers: preserveVacant ? [] : d.familyMembers, renterStatus: resolvedRenterStatus, status: preserveVacant ? "Vacant" : flat.status, joinDate: preserveVacant ? "" : d.joinDate, endDate: preserveVacant ? "" : d.endDate, renterPhotoUrl: preserveVacant ? "" : d.renterPhotoUrl, aadhaarFrontUrl: preserveVacant ? "" : d.aadhaarFrontUrl, aadhaarBackUrl: preserveVacant ? "" : d.aadhaarBackUrl, rentAmount: Number(d.rentAmount) || 0, flatName: nextFlatName, pngNumber: d.pngNumber, pngMeterNumber: d.pngMeterNumber, pngFixedRate: Number(d.pngFixedRate) || 0, waterNumber: d.waterNumber, waterMeterNumber: d.waterMeterNumber, waterFixedRate: Number(d.waterFixedRate) || 0, electricityMeterNumber: d.electricityMeterNumber, electricityFixedRate: Number(d.electricityFixedRate) || 0, bhk: d.bhk, checklist: d.checklist, lastElectricityReading: Number(flat.lastElectricityReading) || 0, lastPngReading: Number(flat.lastPngReading) || 0, lastWaterReading: Number(flat.lastWaterReading) || 0, lastReadingMonth: flat.lastReadingMonth || "", assignedAtMs: isReactivating ? nowSaveMs : Number(flat.assignedAtMs) || 0, balanceResetAtMs: isMarkingLeft || isReactivating ? nowSaveMs : Number(flat.balanceResetAtMs) || 0, freshFinancialReset: false };
          const prevSchedule = getFlatRentSchedule(flat), nextRentVal = Math.max(0, Number(d.rentAmount) || 0), prevRentVal = Math.max(0, Number(flat.rentAmount) || 0);
          const rentEffDate = String(d.rentEffectiveDate || d.joinDate || getISTDateString(nowSaveMs)).trim();
          const nextRentSchedule = (nextRentVal !== prevRentVal || prevSchedule.length === 0) ? recordForwardRentChange(prevSchedule, flat, nextRentVal, nextRentVal !== prevRentVal ? rentEffDate : (d.joinDate || rentEffDate), nowSaveMs) : prevSchedule;
          const updatedFlat = { ...(d.renterStatus === "Left" ? markTenantLeftPreservingMeters(baseUpdatedFlat, d.endDate || flat.endDate || getISTDateString(nowSaveMs), Number(baseUpdatedFlat.balanceResetAtMs) || nowSaveMs) : baseUpdatedFlat), rentHistory: nextRentSchedule };
          saveFlatRentSchedule(updatedFlat, nextRentSchedule);
          saveFlatUtilityRates(updatedFlat, { elec: updatedFlat.electricityFixedRate, png: updatedFlat.pngFixedRate, water: updatedFlat.waterFixedRate }, true);
          if (isMarkingLeft || isReactivating) clearCalcOverridesForFlat(flat.id);
          state.calcDraft = null;
          if (action === "save-renter-profile") { state.profileSaving = true; renderApp(); }
          actionEl.disabled = true;
          try {
            const activeHistRecordId = action === "save-renter-profile" && !preserveVacant
              ? resolveActiveHistoryRecordIdForFlat(state.workspace.renterHistory, updatedFlat, nowSaveMs)
              : "";
            const flatWithStayId = activeHistRecordId ? { ...updatedFlat, activeHistoryId: activeHistRecordId } : updatedFlat;
            if (action === "save-renter-profile") await submitFormDataToAppsScript(buildRenterFormData({ flat: flatWithStayId, prop: updatedProp || prop, isNewAssignment: false, recordId: activeHistRecordId, files: { renterPhoto: d.renterPhotoFile, aadhaarFront: d.aadhaarFrontFile, aadhaarBack: d.aadhaarBackFile } }));
            else {
              await submitFormDataToAppsScript(buildFlatFormData(flatWithStayId));
              if (action === "save-utility-rates" && updatedProp) await submitFormDataToAppsScript(buildPropertyFormData(updatedProp));
            }
            const nextHistoryAfterSave = (() => {
              if (action !== "save-renter-profile" || !activeHistRecordId) return state.workspace.renterHistory;
              const list = Array.isArray(state.workspace.renterHistory) ? state.workspace.renterHistory : [];
              const exists = list.some((h) => h && h.id === activeHistRecordId);
              if (!exists) return list;
              return list.map((h) =>
                h && h.id === activeHistRecordId
                  ? {
                      ...h,
                      renterName: updatedFlat.renterName,
                      mobileNumber: updatedFlat.mobileNumber,
                      altMobileNumber: updatedFlat.altMobileNumber,
                      aadhaarNumber: updatedFlat.aadhaarNumber,
                      address: updatedFlat.address,
                      rentPaymentMode: updatedFlat.rentPaymentMode,
                      totalFamilyMembers: updatedFlat.totalFamilyMembers,
                      familyMembers: Array.isArray(updatedFlat.familyMembers) ? updatedFlat.familyMembers.map((fm) => ({ ...fm })) : h.familyMembers,
                      joinDate: updatedFlat.joinDate,
                      endDate: updatedFlat.endDate,
                      rentAmount: updatedFlat.rentAmount,
                      electricityFixedRate: updatedFlat.electricityFixedRate,
                      pngFixedRate: updatedFlat.pngFixedRate,
                      waterFixedRate: updatedFlat.waterFixedRate,
                      renterPhotoUrl: updatedFlat.renterPhotoUrl,
                      aadhaarFrontUrl: updatedFlat.aadhaarFrontUrl,
                      aadhaarBackUrl: updatedFlat.aadhaarBackUrl,
                    }
                  : h
              );
            })();
            state.workspace = { ...state.workspace, flats: state.workspace.flats.map((f) => (f.id === flat.id ? flatWithStayId : f)), properties: updatedProp ? state.workspace.properties.map((p) => (p.id === updatedProp.id ? updatedProp : p)) : state.workspace.properties, renterHistory: nextHistoryAfterSave };
            saveWorkspaceSessionCache(state.workspace);
            let accSync = null;
            if (action === "save-renter-profile" && updatedFlat.renterStatus !== "Vacant") {
              accSync = await syncRenterLifetimeFirebaseAccountOnProfileSave({ uniqueId: updatedFlat.uniqueId || updatedFlat.renterId || "", renterName: updatedFlat.renterName || "", mobileNumber: updatedFlat.mobileNumber || "", aadhaarNumber: updatedFlat.aadhaarNumber || "", propertyName: (updatedProp || prop)?.name || "", flatName: updatedFlat.flatName || "", renterStatus: updatedFlat.renterStatus || "Active" }).catch(() => null);
            }
            state.profileDraft = null; state.profileSaving = false; state.lastSheetSyncMs = Date.now(); renderApp();
            showToast(accSync?.toastMessage || "Saved successfully.");
          } catch (err) { state.profileSaving = false; renderApp(); showToast(err instanceof Error ? err.message : "Save failed."); }
          finally { state.profileSaving = false; actionEl.disabled = false; }
        }
      }
    } else if (action === "close-zoom") {
      if (actionEl.hasAttribute("data-zoom-backdrop") && target.closest("[data-zoom-card]")) return;
      if (!state.profileZoomPhoto?.deletingPhotoOnly) { state.profileZoomPhoto = null; renderApp(); }
    } else if (action === "zoom-in" && state.profileZoomPhoto) { state.profileZoomPhoto.scale = Math.min(3, Math.round(((Number(state.profileZoomPhoto.scale) || 1) + 0.25) * 100) / 100); renderApp(); }
    else if (action === "zoom-out" && state.profileZoomPhoto) { state.profileZoomPhoto.scale = Math.max(0.5, Math.round(((Number(state.profileZoomPhoto.scale) || 1) - 0.25) * 100) / 100); renderApp(); }
    else if (action === "zoom-reset" && state.profileZoomPhoto) { state.profileZoomPhoto.scale = 1; state.profileZoomPhoto.panX = 0; state.profileZoomPhoto.panY = 0; renderApp(); }
    else if (action === "zoom-download" && state.profileZoomPhoto) await downloadMediaVerificationImage(state.profileZoomPhoto.url, state.profileZoomPhoto.fileId || "", state.profileZoomPhoto.downloadName || state.profileZoomPhoto.title || "KirayaHub_Photo");
    else if (action === "zoom-delete-utr-photo-prompt" && (state.profileZoomPhoto?.utrPaymentId || state.profileZoomPhoto?.ticketPhotoId)) { state.profileZoomPhoto.confirmDeletePhotoOnly = true; renderApp(); }
    else if (action === "zoom-delete-utr-photo-cancel" && state.profileZoomPhoto) { state.profileZoomPhoto.confirmDeletePhotoOnly = false; renderApp(); }
    else if (action === "zoom-delete-utr-photo-confirm" && state.profileZoomPhoto?.utrPaymentId) {
      const z = state.profileZoomPhoto;
      z.deletingPhotoOnly = true; renderApp();
      try {
        await deletePhotoFromGoogleDrive({ fileId: z.fileId || "", fileUrl: z.rawUrl || z.url || "" }).catch(() => {});
        await callAppsScript("delete_utr_proof_only", { paymentId: z.utrPaymentId, proofFileId: z.fileId || "", proofUrl: z.rawUrl || z.url || "" }).catch(() => {});
        const curUtr = (state.adminPanel.utrPayments || []).find((x) => x.id === z.utrPaymentId);
        if (curUtr) { const cleanedUtr = { ...curUtr, proofUrl: "", proofFileId: "" }; await saveFirebaseUtrPayment(cleanedUtr); state.adminPanel.utrFirebaseRows = [cleanedUtr, ...(state.adminPanel.utrFirebaseRows || []).filter((x) => x.id !== z.utrPaymentId)]; }
        state.adminPanel.utrPayments = (state.adminPanel.utrPayments || []).map((x) => x.id === z.utrPaymentId ? { ...x, proofUrl: "", proofFileId: "" } : x);
        state.profileZoomPhoto = null; showToast("Proof image deleted successfully.");
      } finally { if (state.profileZoomPhoto) state.profileZoomPhoto.deletingPhotoOnly = false; renderApp(); }
    } else if (action === "zoom-delete-ticket-photo-confirm" && state.profileZoomPhoto?.ticketPhotoId) {
      const z = state.profileZoomPhoto;
      z.deletingPhotoOnly = true; renderApp();
      try {
        await deletePhotoFromGoogleDrive({ fileId: z.fileId || "", fileUrl: z.rawUrl || z.url || "" }).catch(() => {});
        const curTicket = (state.adminPanel.tickets || []).find((x) => x.id === z.ticketPhotoId);
        if (curTicket) { const updatedTicket = { ...curTicket, photoUrl: "", photoFileId: "" }; await saveFirebaseMaintenanceTicket(updatedTicket); state.adminPanel.tickets = (state.adminPanel.tickets || []).map((x) => x.id === z.ticketPhotoId ? updatedTicket : x); }
        state.profileZoomPhoto = null; showToast("Issue photo deleted successfully.");
      } finally { if (state.profileZoomPhoto) state.profileZoomPhoto.deletingPhotoOnly = false; renderApp(); }
    } else if (action === "close-utr-reject-modal") { if (!(actionEl.hasAttribute("data-utr-reject-backdrop") && target.closest("[data-utr-reject-card]")) && !state.adminPanel.utrRejectModal?.submitting) { state.adminPanel.utrRejectModal = null; renderApp(); } }
    else if (action === "close-mv-reject-modal") { if (!(actionEl.hasAttribute("data-mv-reject-backdrop") && target.closest("[data-mv-reject-card]")) && !state.adminPanel.mediaRejectModal?.submitting) { state.adminPanel.mediaRejectModal = null; renderApp(); } }
    else if (action === "close-notif-edit-modal") { if (!(actionEl.hasAttribute("data-notif-edit-backdrop") && target.closest("[data-notif-edit-card]")) && !state.adminPanel.notifEditModal?.submitting) { state.adminPanel.notifEditModal = null; renderApp(); } }
    else if (action === "close-ticket-resolve-modal") { if (!(actionEl.hasAttribute("data-ticket-resolve-backdrop") && target.closest("[data-ticket-resolve-card]")) && !state.adminPanel.ticketResolveModal?.submitting) { state.adminPanel.ticketResolveModal = null; renderApp(); } }
    else if (action === "close-history-image-preview") { if (!(actionEl.hasAttribute("data-history-img-backdrop") && target.closest("[data-history-img-card]")) && !state.historyImagePreview?.deleting) { state.historyImagePreview = null; renderApp(); } }
    else if (action === "history-img-download" && state.historyImagePreview) {
      const p = state.historyImagePreview, rawUrl = String(p.rawUrl || p.displayUrl || "").trim(), imgUrl = String(p.displayUrl || rawUrl).trim();
      if (!imgUrl) { showToast("No image found to download."); return; }
      p.downloading = true; renderApp();
      try { await downloadMediaVerificationImage(imgUrl, extractGoogleDriveFileId(p.driveLink || rawUrl), p.downloadName || "History_Image"); }
      finally { if (state.historyImagePreview) state.historyImagePreview.downloading = false; renderApp(); }
    } else if (action === "history-img-delete" && state.historyImagePreview) {
      const p = state.historyImagePreview;
      openDeleteConfirmModal({ kind: "history_bill_photo", title: `Delete ${p.slotLabel}?`, detail: "This will permanently delete the uploaded image from this month's record.", billId: p.billId, slot: p.slot, slotLabel: p.slotLabel, rawUrl: p.rawUrl, driveLink: p.driveLink, summaryRows: [{ label: "Image Type", value: p.slotLabel }, p.billingMonth ? { label: "Billing Month", value: p.billingMonth } : null].filter(Boolean) });
    } else if (action === "cancel-delete-bill") {
      if (actionEl.hasAttribute("data-delete-bill-backdrop") && target.closest("[data-delete-bill-card]")) return;
      state.confirmDeleteBill = null; state.confirmDeleteAction = null; renderApp();
    } else if (action === "confirm-delete-bill") {
      const req = state.confirmDeleteAction || (state.confirmDeleteBill ? { kind: "bill", bill: state.confirmDeleteBill } : null);
      if (!req) { state.confirmDeleteBill = null; state.confirmDeleteAction = null; renderApp(); return; }
      try {
        if (req.kind === "bill" && req.bill?.id) {
          const bid = req.bill.id, targetBill = state.workspace.bills.find((b) => b.id === bid) || req.bill;
          for (const fid of Array.from(new Set([targetBill?.electricity?.photoUrl, targetBill?.electricity?.driveLink, targetBill?.pngGas?.photoUrl, targetBill?.pngGas?.driveLink, targetBill?.water?.photoUrl, targetBill?.water?.driveLink, targetBill?.paymentProofUrl, targetBill?.paymentProofDriveLink].map((u) => extractGoogleDriveFileId(u)).filter(Boolean)))) deletePhotoFromGoogleDrive({ fileId: fid }).catch(() => {});
          if (state.editingBill?.id === bid) { state.editingBill = null; state.calcDraft = null; }
          if (state.receiptBill?.id === bid) state.receiptBill = null;
          await commitWorkspace((prev) => ({ ...prev, bills: prev.bills.filter((b) => b.id !== bid) }), "delete_bill", { billId: bid });
          showToast("Bill deleted successfully.");
        } else if (req.kind === "kyc_photo" && state.profileDraft) {
          const key = req.docKey, urlField = key === "aadhaarFront" ? "aadhaarFrontUrl" : key === "aadhaarBack" ? "aadhaarBackUrl" : "renterPhotoUrl";
          const flat = state.workspace.flats.find((f) => f.id === state.selectedFlatId), prop = flat ? state.workspace.properties.find((p) => p.id === flat.propertyId) : null;
          const previousUrl = String(state.profileDraft[urlField] || flat?.[urlField] || "").trim();
          state.profileDraft[urlField] = "";
          if (flat) {
            const updatedFlat = { ...flat, [urlField]: "" };
            const kycActiveHistId = resolveActiveHistoryRecordIdForFlat(state.workspace.renterHistory, updatedFlat, Date.now());
            const updatedFlatWithStay = { ...updatedFlat, activeHistoryId: kycActiveHistId };
            const nextHistKyc = (state.workspace.renterHistory || []).map((h) => (h && h.id === kycActiveHistId ? { ...h, [urlField]: "" } : h));
            state.workspace = { ...state.workspace, flats: state.workspace.flats.map((f) => (f.id === flat.id ? updatedFlatWithStay : f)), renterHistory: nextHistKyc };
            saveWorkspaceSessionCache(state.workspace);
            submitFormDataToAppsScript(buildRenterFormData({ flat: updatedFlatWithStay, prop, isNewAssignment: false, recordId: kycActiveHistId })).catch(() => {});
            submitFormDataToAppsScript(buildFlatFormData(updatedFlatWithStay)).catch(() => {});
            syncRenterDocumentUrlsToFirestore({ flatId: updatedFlat.id, flatName: updatedFlat.flatName, propertyId: updatedFlat.propertyId, uniqueId: updatedFlat.uniqueId || updatedFlat.renterId || "", renterId: updatedFlat.renterId || updatedFlat.uniqueId || "", renterName: updatedFlat.renterName || "", changes: { [urlField]: "" }, driveFileIds: { [urlField]: "" } }, prop?.name || "").catch(() => {});
          }
          renderApp();
          if (previousUrl) await deletePhotoFromGoogleDrive({ fileUrl: previousUrl, driveLink: previousUrl }).catch(() => {});
          showToast(`${req.docLabel || "Photo"} deleted.`);
        } else if (req.kind === "calc_photo" && state.calcDraft) {
          const slot = req.slot, d = state.calcDraft, isPay = slot === "paymentProof";
          const rawUrl = String(d[isPay ? "paymentProofUrl" : `${slot}Photo`] || "").trim();
          const driveLink = String(d[isPay ? "paymentProofDriveLink" : `${slot}PhotoDriveLink`] || rawUrl).trim();
          const storedFileId = String(d[isPay ? "paymentProofFileId" : `${slot}PhotoFileId`] || "").trim();
          await deletePhotoFromGoogleDrive({ fileId: storedFileId, fileUrl: rawUrl, driveLink }).catch(() => {});
          d[isPay ? "paymentProofUrl" : `${slot}Photo`] = ""; d[isPay ? "paymentProofDriveLink" : `${slot}PhotoDriveLink`] = ""; d[isPay ? "paymentProofFileId" : `${slot}PhotoFileId`] = "";
          markCalcFieldTouched(isPay ? "paymentProofUrl" : `${slot}Photo`);
          showToast("Photo deleted.");
        } else if (req.kind === "history_bill_photo" && req.billId && req.slot) {
          const origBill = state.workspace.bills.find((b) => b.id === req.billId);
          if (origBill) {
            await deletePhotoFromGoogleDrive({ fileId: extractGoogleDriveFileId(req.driveLink || req.rawUrl), fileUrl: req.rawUrl || "", driveLink: req.driveLink || req.rawUrl || "" }).catch(() => {});
            const frozenOrig = getImmutableReceiptData(origBill), updatedRaw = clearBillSlotImage(frozenOrig, req.slot), immediateBill = createImmutableBillSnapshot(updatedRaw);
            state.workspace = { ...state.workspace, bills: upsertEditedBillInList(state.workspace.bills, origBill.id, immediateBill) };
            saveWorkspaceSessionCache(state.workspace);
            state.historyImagePreview = null; renderApp();
            await persistEditedBillToAppsScript(frozenOrig, updatedRaw).catch(() => null);
            showToast(`${req.slotLabel} deleted.`);
          }
        } else if (req.kind === "user" && req.userId) {
          const uid = req.userId, targetUser = state.users.find((x) => x.id === uid);
          if (targetUser) saveLocalFallback(STORAGE_KEYS.DELETED_USER_RECORDS, [{ ...targetUser, deletedAtMs: Date.now() }, ...loadLocalFallback(STORAGE_KEYS.DELETED_USER_RECORDS, [])].slice(0, 200));
          state.deletedUserDocIds?.add(uid);
          state.users = state.users.filter((x) => x.id !== uid);
          saveLocalFallback(STORAGE_KEYS.LOCAL_USERS, state.users);
          await deleteFirebaseUser(uid);
          showToast("User permanently deleted.");
        } else if (req.kind === "land_plot_v2" && req.plotId) {
          state.landFd.plots = (state.landFd.plots || []).filter((p) => p.id !== req.plotId);
          state.landFd.receipts = (state.landFd.receipts || []).filter((r) => r.plotId !== req.plotId);
          if (state.landFd.selectedPlotId === req.plotId) {
            state.landFd.selectedPlotId = "";
            state.landFd.landView = "dashboard";
          }
          persistLandRecordsV2LocalAndSession();
          const res = await callAppsScript("delete_land_plot_v2", { plotId: req.plotId });
          if (res.ok && res.data && res.data.schemaVersion === "land_v2") applyLandFdDataToState(res.data);
          showToast("Land plot deleted.");
        } else if (req.kind === "remove_bataidar" && req.plotId) {
          const targetPlot = (state.landFd.plots || []).find((p) => p.id === req.plotId);
          const archResult = archiveAndRemoveBataidarFromPlot({
            plot: targetPlot,
            receipts: state.landFd.receipts || [],
          });
          if (archResult.ok) {
            state.landFd.plots = (state.landFd.plots || []).map((p) =>
              p.id === req.plotId ? archResult.updatedPlot : p
            );
            state.landFd.formerBataidars = [archResult.archiveRecord, ...(state.landFd.formerBataidars || [])];
            state.landFd.bataidarEditMode = false;
            state.landFd.bataidarFormOpen = false;
            state.landFd.bataidarDraft = createDefaultBataidarDraft();
            persistLandRecordsV2LocalAndSession();
            const res = await callAppsScript("archive_former_bataidar_v2", {
              plotId: req.plotId,
              archiveRecord: archResult.archiveRecord,
            });
            if (res.ok && res.data && res.data.schemaVersion === "land_v2") applyLandFdDataToState(res.data);
            showToast(`${archResult.archiveRecord.name} removed and archived to Former Bataidars.`);
          }
        } else if (req.kind === "fd_entry" && req.entryId) {
          const res = await callAppsScript("delete_fd_entry", { entryId: req.entryId });
          if (res.ok && res.data) applyLandFdDataToState(res.data); else state.landFd.fdPortfolio = state.landFd.fdPortfolio.filter((e) => e.id !== req.entryId);
          showToast("FD entry deleted.");
        } else if (req.kind === "installment" && state.calcDraft && req.installmentId) {
          state.calcDraft.installments = state.calcDraft.installments.filter((i) => i.id !== req.installmentId);
          state.calcDraft.totalPaid = sumSplitInstallments(state.calcDraft.installments);
          markCalcFieldTouched("installments"); markCalcFieldTouched("totalPaid");
          showToast("Split installment deleted.");
        } else if (req.kind === "family_member" && state.profileDraft && req.familyMemberId) {
          const nextMembers = removeFamilyMemberFromList(state.profileDraft.familyMembers || [], req.familyMemberId);
          if (String(state.profileFamilyEditId || "") === String(req.familyMemberId)) {
            resetProfileFamilyFormDraft();
          }
          state.confirmDeleteBill = null;
          state.confirmDeleteAction = null;
          await persistProfileFamilyMembers(nextMembers, "Family member deleted & saved.");
        } else if (req.kind === "property" && req.propertyId) {
          const pid = req.propertyId, propObj = state.workspace.properties.find((p) => p.id === pid);
          const cascade = collectCascadingDeleteArtifacts({ kind: "property", targetId: pid, flats: state.workspace.flats, renterHistory: state.workspace.renterHistory, bills: state.workspace.bills, expenses: state.workspace.expenses, messages: state.workspace.messages });
          state.deletePropId = "";
          if (state.selectedPropertyId === pid) { state.selectedPropertyId = null; saveLocalFallback(STORAGE_KEYS.SELECTED_PROPERTY_ID, null); }
          if (state.selectedFlatId && cascade.deletedFlatIds.includes(state.selectedFlatId)) { state.selectedFlatId = null; saveLocalFallback(STORAGE_KEYS.SELECTED_FLAT_ID, null); }
          purgeLocalFlatCachesForIds(cascade.deletedFlatIds);
          for (const fid of cascade.driveFileIds) deletePhotoFromGoogleDrive({ fileId: fid }).catch(() => {});
          deleteFirestoreRenterCascade({ propertyId: pid, propertyName: propObj?.name || "", flatIds: cascade.deletedFlatIds, uniqueIds: cascade.deletedUniqueIds }).catch(() => {});
          const deletedUidSet = new Set(cascade.deletedUniqueIds.map((u) => normalizeUniqueId(u))), deletedFlatIdSet = new Set(cascade.deletedFlatIds);
          await commitWorkspace((prev) => ({ ...prev, properties: prev.properties.filter((p) => p.id !== pid), flats: prev.flats.filter((f) => f.propertyId !== pid && !deletedFlatIdSet.has(f.id)), renterHistory: prev.renterHistory.filter((h) => h.propertyId !== pid && !deletedFlatIdSet.has(h.flatId) && !deletedUidSet.has(normalizeUniqueId(h.uniqueId || h.renterId || ""))), bills: prev.bills.filter((b) => b.propertyId !== pid && !deletedFlatIdSet.has(b.flatId)), expenses: prev.expenses.filter((x) => x.propertyId !== pid && !deletedFlatIdSet.has(x.flatId)), messages: prev.messages.filter((m) => m.propertyId !== pid && !deletedFlatIdSet.has(m.flatId)), usedUniqueIds: (prev.usedUniqueIds || []).filter((uid) => !deletedUidSet.has(normalizeUniqueId(uid))) }), "delete_property", { propertyId: pid, propertyName: propObj?.name || "", deletedFlatIds: cascade.deletedFlatIds, deletedUniqueIds: cascade.deletedUniqueIds, driveFileIds: cascade.driveFileIds });
          showToast("Property permanently deleted.");
        } else if (req.kind === "flat" && req.flatId) {
          const fid = req.flatId, flatObj = state.workspace.flats.find((f) => f.id === fid);
          const cascade = collectCascadingDeleteArtifacts({ kind: "flat", targetId: fid, flats: state.workspace.flats, renterHistory: state.workspace.renterHistory, bills: state.workspace.bills, expenses: state.workspace.expenses, messages: state.workspace.messages });
          state.deleteFlatId = "";
          if (state.selectedFlatId === fid) { state.selectedFlatId = null; saveLocalFallback(STORAGE_KEYS.SELECTED_FLAT_ID, null); }
          purgeLocalFlatCachesForIds(cascade.deletedFlatIds);
          for (const dfid of cascade.driveFileIds) deletePhotoFromGoogleDrive({ fileId: dfid }).catch(() => {});
          deleteFirestoreRenterCascade({ propertyId: "", flatIds: cascade.deletedFlatIds, flatNames: flatObj?.flatName ? [flatObj.flatName] : [], uniqueIds: cascade.deletedUniqueIds }).catch(() => {});
          const deletedUidSet = new Set(cascade.deletedUniqueIds.map((u) => normalizeUniqueId(u)));
          await commitWorkspace((prev) => ({ ...prev, flats: prev.flats.filter((f) => f.id !== fid), renterHistory: prev.renterHistory.filter((h) => h.flatId !== fid && !deletedUidSet.has(normalizeUniqueId(h.uniqueId || h.renterId || ""))), bills: prev.bills.filter((b) => b.flatId !== fid), expenses: prev.expenses.filter((x) => x.flatId !== fid), messages: prev.messages.filter((m) => m.flatId !== fid), usedUniqueIds: (prev.usedUniqueIds || []).filter((uid) => !deletedUidSet.has(normalizeUniqueId(uid))) }), "delete_flat", { flatId: fid, flatName: flatObj?.flatName || "", propertyId: flatObj?.propertyId || "", deletedUniqueIds: cascade.deletedUniqueIds, driveFileIds: cascade.driveFileIds });
          showToast("Flat permanently deleted.");
        } else if (req.kind === "admin_notification" && req.notifId) {
          state.adminPanel.notifications = (state.adminPanel.notifications || []).filter((x) => x.id !== req.notifId);
          await deleteFirebaseNotification(req.notifId);
          showToast("Notification deleted successfully.");
        } else if (req.kind === "mv_delete_slot" && req.mvUid && req.mvCategory && req.mvMonthKey) {
          const ap = state.adminPanel, match = buildActiveRenterVerificationCards(state.workspace.flats, state.workspace.properties, ap.mediaRenterDocs || [], (ap.mediaGlobalByMonth || {})[req.mvMonthKey], req.mvMonthKey, "").find((c) => c.renter.uniqueId === req.mvUid);
          if (match) {
            const { prevFileId, updatedDoc } = applySlotAdminDelete(match.doc, req.mvCategory, Date.now());
            ap.mediaRenterDocs = [updatedDoc, ...(ap.mediaRenterDocs || []).filter((d) => d.id !== updatedDoc.id)];
            const histMatch = (ap.mediaHistoryPhotos || []).find((h) => h.id === buildHistoryDocId(req.mvUid, req.mvCategory, req.mvMonthKey) || (prevFileId && h.fileId === prevFileId));
            if (histMatch) ap.mediaHistoryPhotos = (ap.mediaHistoryPhotos || []).filter((h) => h.id !== histMatch.id);
            if (prevFileId) await deleteMediaFileFromGoogleDriveDirect(prevFileId).catch(() => {});
            await saveFirebaseMediaRenterDoc(updatedDoc);
            if (histMatch) await deleteFirebaseMediaHistoryPhoto({ ...histMatch, fileId: "" }).catch(() => {});
            showToast("Photo permanently deleted.");
          }
        } else if (req.kind === "mv_delete_history" && req.mvHistoryId) {
          const ap = state.adminPanel, entry = (ap.mediaHistoryPhotos || []).find((h) => h.id === req.mvHistoryId);
          ap.mediaHistoryPhotos = (ap.mediaHistoryPhotos || []).filter((h) => h.id !== req.mvHistoryId);
          if (entry) {
            const liveDoc = (ap.mediaRenterDocs || []).find((d) => d.id === buildRenterMonthDocId(entry.uniqueId, entry.monthKey));
            if (liveDoc && liveDoc.slots?.[entry.category]?.fileId === entry.fileId) {
              const { updatedDoc } = applySlotAdminDelete(liveDoc, entry.category, Date.now());
              ap.mediaRenterDocs = ap.mediaRenterDocs.map((d) => (d.id === updatedDoc.id ? updatedDoc : d));
              await saveFirebaseMediaRenterDoc(updatedDoc);
            }
            await deleteFirebaseMediaHistoryPhoto(entry);
            showToast("History photo permanently deleted.");
          }
        } else if (req.kind === "admin_utr_payment" && req.paymentId) {
          const pid = req.paymentId;
          state.adminPanel.utrPayments = (state.adminPanel.utrPayments || []).filter((x) => x.id !== pid);
          state.adminPanel.utrFirebaseRows = (state.adminPanel.utrFirebaseRows || []).filter((x) => x.id !== pid);
          await deleteFirebaseUtrPayment(pid);
          if (req.proofFileId || req.proofUrl) await deletePhotoFromGoogleDrive({ fileId: req.proofFileId || "", fileUrl: req.proofUrl || "" }).catch(() => {});
          await callAppsScript("delete_utr_payment", { paymentId: pid, proofFileId: req.proofFileId || "", proofUrl: req.proofUrl || "" }).catch(() => {});
          showToast("UTR payment entry deleted.");
        } else if (req.kind === "admin_ticket" && req.ticketId) {
          const tid = req.ticketId, ticketObj = req.ticket || (state.adminPanel.tickets || []).find((x) => x.id === tid) || { id: tid };
          state.adminPanel.tickets = (state.adminPanel.tickets || []).filter((x) => x.id !== tid);
          if (ticketObj.expenseId) state.adminPanel.maintenanceExpenses = (state.adminPanel.maintenanceExpenses || []).filter((e) => e.id !== ticketObj.expenseId);
          await deleteFirebaseMaintenanceTicket(ticketObj);
          showToast("Maintenance ticket deleted.");
        } else if (req.kind === "renter_history" && req.recordId) {
          const delRes = deleteRenterHistoryRecordFromWorkspace({ workspace: state.workspace, recordId: req.recordId, flatId: req.flatId || "" });
          if (!delRes.ok) {
            showToast(delRes.error || "Unable to delete renter history record.");
          } else {
            state.deletedRenterHistoryIds?.add(String(req.recordId));
            for (const bid of delRes.deletedBillIds || []) {
              state.deletedBillIds?.add(String(bid));
              if (state.editingBill?.id === bid) { state.editingBill = null; state.calcDraft = null; }
              if (state.receiptBill?.id === bid) state.receiptBill = null;
            }
            for (const duid of delRes.deletedUniqueIds || []) {
              const s = String(duid || "").trim().toLowerCase();
              const d = normalizeUniqueId(duid);
              if (s) state.deletedUniqueIds?.add(s);
              if (d) state.deletedUniqueIds?.add(d);
            }
            state.workspace = delRes.nextWorkspace;
            saveWorkspaceSessionCache(state.workspace);
            if (state.rhExpandedId === req.recordId) state.rhExpandedId = null;
            if (state.rhViewingProfile && state.rhViewingProfile.id === req.recordId) {
              state.rhViewingProfile = null;
              state.rhLeaveReasonEditing = false;
              state.rhLeaveReasonDraft = "";
              state.rhLeaveReasonSaving = false;
              state.rhLeaveReasonError = "";
            }
            if (state.rhEditingDraft && state.rhEditingDraft.id === req.recordId) { state.rhEditingDraft = null; state.rhDocUploadingSlot = ""; }
            if (delRes.isActiveOccupantOnFlat && delRes.resetFlat) {
              saveFlatRentSchedule(delRes.resetFlat, []);
              saveFlatUtilityRates(delRes.resetFlat, { elec: 0, png: 0, water: 0 }, true);
              clearCalcOverridesForFlat(delRes.resetFlat.id);
              state.profileDraft = null;
              state.calcDraft = null;
              submitFormDataToAppsScript(buildFlatFormData(delRes.resetFlat)).catch(() => {});
            }
            if (delRes.shouldDeleteFirebaseRenter && Array.isArray(delRes.deletedUniqueIds) && delRes.deletedUniqueIds.length > 0) {
              const uidTokenSet = new Set(delRes.deletedUniqueIds.map((u) => String(u || "").trim().toLowerCase()).filter(Boolean));
              state.users = (state.users || []).filter((u) => {
                if (!u || resolveAccountRole(u.role) === "admin") return true;
                const uUid = String(u.uniqueId || u.renterId || u.userId || "").trim().toLowerCase();
                const uDigits = normalizeUniqueId(uUid);
                return !uidTokenSet.has(uUid) && (!uDigits || !uidTokenSet.has(uDigits));
              });
              saveLocalFallback(STORAGE_KEYS.LOCAL_USERS, state.users);
              deleteFirestoreRenterCascade({
                flatIds: delRes.isActiveOccupantOnFlat && delRes.deletedRecord?.flatId ? [delRes.deletedRecord.flatId] : [],
                uniqueIds: delRes.deletedUniqueIds,
              }).catch(() => {});
            }
            for (const dfid of delRes.safeDriveFileIds || []) deletePhotoFromGoogleDrive({ fileId: dfid }).catch(() => {});
            const gasRes = await callAppsScript("delete_renter_history", {
              recordId: req.recordId,
              flatId: delRes.deletedRecord?.flatId || req.flatId || "",
              uniqueId: delRes.deletedRecord?.uniqueId || delRes.deletedRecord?.renterId || "",
              deletedBillIds: delRes.deletedBillIds || [],
              deletedUniqueIds: delRes.deletedUniqueIds || [],
              orphanedUniqueId: delRes.orphanedUniqueId || "",
              driveFileIds: delRes.safeDriveFileIds || [],
              resetActiveFlat: Boolean(delRes.isActiveOccupantOnFlat),
            });
            if (gasRes.ok) {
              state.lastSheetSyncMs = Date.now();
            } else if (gasRes.error && !/unsupported action/i.test(String(gasRes.error))) {
              showToast(`Sync warning: ${gasRes.error}`);
            }
            const bCnt = (delRes.deletedBillIds || []).length;
            const uidMsg = delRes.shouldDeleteFirebaseRenter && delRes.orphanedUniqueId ? ` & Unique ID ${delRes.orphanedUniqueId}` : "";
            showToast(`Permanently deleted ${delRes.deletedRecord?.renterName || "renter"}, ${bCnt} bill(s)${uidMsg}.`);
          }
        } else if (req.kind === "rh_leave_reason" && req.record) {
          const targetRec = resolveViewingRenterProfile(req.record, state.workspace) || req.record;
          state.confirmDeleteBill = null;
          state.confirmDeleteAction = null;
          await executeSaveOrDeleteRenterLeaveReason({ record: targetRec, leaveReason: "", source: "rh" });
        } else if (req.kind === "gs_leave_reason" && req.record) {
          const targetRec = resolveCurrentGlobalSearchProfile() || req.record;
          state.confirmDeleteBill = null;
          state.confirmDeleteAction = null;
          await executeSaveOrDeleteRenterLeaveReason({ record: targetRec, leaveReason: "", source: "gs" });
        }
      } finally { state.confirmDeleteBill = null; state.confirmDeleteAction = null; renderApp(); }
    } else if (action === "close-rh-view") {
      state.rhViewingProfile = null;
      state.rhReactivateModal = null;
      state.rhLeaveReasonEditing = false;
      state.rhLeaveReasonDraft = "";
      state.rhLeaveReasonSaving = false;
      state.rhLeaveReasonError = "";
      renderApp();
    } else if (action === "rh-leave-reason-add" && state.rhViewingProfile) {
      state.rhLeaveReasonEditing = true;
      state.rhLeaveReasonDraft = "";
      state.rhLeaveReasonError = "";
      renderApp();
      const inp = document.getElementById("kh-rh-leave-reason-input");
      if (inp) focusElementWithoutScroll(inp);
    } else if (action === "rh-leave-reason-edit" && state.rhViewingProfile) {
      const currentViewing = resolveViewingRenterProfile(state.rhViewingProfile, state.workspace);
      state.rhLeaveReasonEditing = true;
      state.rhLeaveReasonDraft = normalizeLeaveReason(currentViewing?.leaveReason);
      state.rhLeaveReasonError = "";
      renderApp();
      const inp = document.getElementById("kh-rh-leave-reason-input");
      if (inp) {
        focusElementWithoutScroll(inp);
        try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch {}
      }
    } else if (action === "rh-leave-reason-cancel") {
      if (state.rhLeaveReasonSaving) return;
      state.rhLeaveReasonEditing = false;
      state.rhLeaveReasonDraft = "";
      state.rhLeaveReasonError = "";
      renderApp();
    } else if (action === "rh-leave-reason-delete" && state.rhViewingProfile) {
      if (state.rhLeaveReasonSaving) return;
      const currentViewing = resolveViewingRenterProfile(state.rhViewingProfile, state.workspace);
      const savedReason = normalizeLeaveReason(currentViewing?.leaveReason);
      if (!savedReason) return;
      const uid = resolveRenterRecordUniqueId(currentViewing);
      openDeleteConfirmModal({
        kind: "rh_leave_reason",
        title: "Delete Reason for Leaving?",
        detail: "This will permanently remove the saved Reason for Leaving from this renter's profile.",
        cancelLabel: "Cancel",
        confirmLabel: "Yes, Delete",
        record: currentViewing,
        summaryRows: [
          {
            label: "Renter",
            value: [currentViewing?.renterName || "Tenant", uid ? `(${uid})` : ""].filter(Boolean).join(" "),
          },
          { label: "Reason for Leaving", value: savedReason, highlight: true },
        ],
      });
    } else if (action === "rh-leave-reason-save" && state.rhViewingProfile) {
      if (state.rhLeaveReasonSaving) return;
      const rawInput = String(document.getElementById("kh-rh-leave-reason-input")?.value ?? state.rhLeaveReasonDraft ?? "");
      const cleanReason = normalizeLeaveReason(rawInput);
      if (!cleanReason) {
        state.rhLeaveReasonError = "Please enter a reason before saving.";
        renderApp();
        const inp = document.getElementById("kh-rh-leave-reason-input");
        if (inp) focusElementWithoutScroll(inp);
        return;
      }
      const currentViewing = resolveViewingRenterProfile(state.rhViewingProfile, state.workspace);
      await executeSaveOrDeleteRenterLeaveReason({ record: currentViewing, leaveReason: cleanReason, source: "rh" });
    } else if (action === "gs-leave-reason-add" && state.globalSearchProfileKey) {
      state.gsLeaveReasonEditing = true;
      state.gsLeaveReasonDraft = "";
      state.gsLeaveReasonError = "";
      renderApp();
      const inp = document.getElementById("kh-gs-leave-reason-input");
      if (inp) focusElementWithoutScroll(inp);
    } else if (action === "gs-leave-reason-edit" && state.globalSearchProfileKey) {
      const currentProf = resolveCurrentGlobalSearchProfile();
      if (!currentProf) return;
      state.gsLeaveReasonEditing = true;
      state.gsLeaveReasonDraft = normalizeLeaveReason(currentProf.leaveReason);
      state.gsLeaveReasonError = "";
      renderApp();
      const inp = document.getElementById("kh-gs-leave-reason-input");
      if (inp) {
        focusElementWithoutScroll(inp);
        try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch {}
      }
    } else if (action === "gs-leave-reason-cancel") {
      if (state.gsLeaveReasonSaving) return;
      resetGsLeaveReasonState();
      renderApp();
    } else if (action === "gs-leave-reason-delete" && state.globalSearchProfileKey) {
      if (state.gsLeaveReasonSaving) return;
      const currentProf = resolveCurrentGlobalSearchProfile();
      const savedReason = normalizeLeaveReason(currentProf?.leaveReason);
      if (!currentProf || !savedReason) return;
      const uid = resolveRenterRecordUniqueId(currentProf);
      openDeleteConfirmModal({
        kind: "gs_leave_reason",
        title: "Delete Reason for Leaving?",
        detail: "This will permanently remove the saved Reason for Leaving from this renter's profile.",
        cancelLabel: "Cancel",
        confirmLabel: "Yes, Delete",
        record: currentProf,
        summaryRows: [
          {
            label: "Renter",
            value: [currentProf.renterName || "Tenant", uid ? `(${uid})` : ""].filter(Boolean).join(" "),
          },
          { label: "Reason for Leaving", value: savedReason, highlight: true },
        ],
      });
    } else if (action === "gs-leave-reason-save" && state.globalSearchProfileKey) {
      if (state.gsLeaveReasonSaving) return;
      const rawInput = String(document.getElementById("kh-gs-leave-reason-input")?.value ?? state.gsLeaveReasonDraft ?? "");
      const cleanReason = normalizeLeaveReason(rawInput);
      if (!cleanReason) {
        state.gsLeaveReasonError = "Please enter a reason before saving.";
        renderApp();
        const inp = document.getElementById("kh-gs-leave-reason-input");
        if (inp) focusElementWithoutScroll(inp);
        return;
      }
      const currentProf = resolveCurrentGlobalSearchProfile();
      if (!currentProf) return;
      await executeSaveOrDeleteRenterLeaveReason({ record: currentProf, leaveReason: cleanReason, source: "gs" });
    } else if (action === "open-rh-reactivate" && state.rhViewingProfile) {
      const rec = state.rhViewingProfile, eligibility = checkRenterReactivationEligibility(rec, state.workspace.flats);
      if (!eligibility.canReactivate) { showToast(eligibility.error || "Only renters with a 'Left' status can be reactivated."); return; }
      const vacantData = buildVacantFlatsByProperty(state.workspace.properties, state.workspace.flats, "");
      const defaultSel = pickDefaultReactivateSelection(rec, vacantData.groups);
      state.rhReactivateModal = { record: rec, targetPropertyId: defaultSel.propertyId, targetFlatId: defaultSel.flatId, joinDate: getISTDateString(), submitting: false };
      renderApp();
    } else if (action === "close-rh-reactivate") { if (!state.rhReactivateModal?.submitting) { state.rhReactivateModal = null; renderApp(); } }
    else if (action === "confirm-rh-reactivate" && state.rhReactivateModal) {
      if (state.rhReactivateModal.submitting) return;
      const draft = state.rhReactivateModal, targetFlat = state.workspace.flats.find((f) => f.id === draft.targetFlatId), targetProp = targetFlat ? state.workspace.properties.find((p) => p.id === targetFlat.propertyId) || null : null;
      const res = executeRenterReactivation({ record: draft.record, targetFlat, targetProperty: targetProp, flats: state.workspace.flats, existingHistory: state.workspace.renterHistory, joinDate: draft.joinDate, nowMs: Date.now() });
      if (!res.ok || !res.reactivatedFlat || !res.newActiveHistoryRecord) { showToast(res.error || "Unable to reactivate renter."); return; }
      const { reactivatedFlat, newActiveHistoryRecord, nextHistory } = res;
      state.rhReactivateModal = { ...draft, submitting: true }; renderApp();
      try {
        await syncRenterDocumentUrlsToFirestore({ flatId: reactivatedFlat.id, flatName: reactivatedFlat.flatName, propertyId: reactivatedFlat.propertyId, uniqueId: reactivatedFlat.uniqueId, renterId: reactivatedFlat.renterId, renterName: reactivatedFlat.renterName, changes: { renterPhotoUrl: reactivatedFlat.renterPhotoUrl, aadhaarFrontUrl: reactivatedFlat.aadhaarFrontUrl, aadhaarBackUrl: reactivatedFlat.aadhaarBackUrl } }, targetProp?.name || "").catch(() => {});
        await submitFormDataToAppsScript(buildFlatFormData(reactivatedFlat)).catch(() => {});
        await submitFormDataToAppsScript(buildRenterFormData({ flat: reactivatedFlat, prop: targetProp, isNewAssignment: false, recordId: newActiveHistoryRecord.id })).catch(() => {});
        await syncRenterReturnOrRenewalToFirebaseAccount({ uniqueId: reactivatedFlat.uniqueId || reactivatedFlat.renterId || "", renterName: reactivatedFlat.renterName || "", mobileNumber: reactivatedFlat.mobileNumber || "", aadhaarNumber: reactivatedFlat.aadhaarNumber || "", propertyName: targetProp?.name || "", flatName: reactivatedFlat.flatName || "" }).catch(() => {});
        state.workspace = { ...state.workspace, flats: state.workspace.flats.map((f) => (f.id === reactivatedFlat.id ? reactivatedFlat : f)), renterHistory: nextHistory || state.workspace.renterHistory, usedUniqueIds: reactivatedFlat.uniqueId ? Array.from(new Set([...(state.workspace.usedUniqueIds || []), reactivatedFlat.uniqueId])) : state.workspace.usedUniqueIds };
        saveWorkspaceSessionCache(state.workspace);
        clearCalcOverridesForFlat(reactivatedFlat.id);
        state.rhReactivateModal = null; state.rhViewingProfile = null; state.selectedPropertyId = reactivatedFlat.propertyId; state.selectedFlatId = reactivatedFlat.id; state.flatActiveTab = "profile"; state.profileDraft = null; state.calcDraft = null; state.lastSheetSyncMs = Date.now();
        updateCurrentPageUrlParam("flatId", reactivatedFlat.id); updateCurrentPageUrlParam("tab", "profile");
        renderApp();
        showToast(`Reactivated ${reactivatedFlat.renterName} into ${reactivatedFlat.flatName}.`);
      } catch (err) { state.rhReactivateModal = { ...draft, submitting: false }; renderApp(); showToast(err instanceof Error ? err.message : "Failed to reactivate renter."); }
    } else if (action === "close-rh-edit") { state.rhEditingDraft = null; state.rhDocUploadingSlot = ""; renderApp(); }
    else if (action === "save-rh-edit-profile" && state.rhEditingDraft) {
      const d = state.rhEditingDraft, cleanName = String(d.renterName || "").trim();
      if (!cleanName) { showToast("Renter Name is required."); return; }
      const rhMobCheck = validateIndianPhone(d.mobileNumber, { required: false, label: "Mobile Number" });
      if (!rhMobCheck.valid) { showToast(rhMobCheck.error); return; }
      const rhAltMobCheck = validateIndianPhone(d.altMobileNumber, { required: false, label: "Alternative Mobile" });
      if (!rhAltMobCheck.valid) { showToast(rhAltMobCheck.error); return; }
      const flat = state.workspace.flats.find((f) => f.id === (d.flatId || state.selectedFlatId)), prop = flat ? state.workspace.properties.find((p) => p.id === flat.propertyId) : null;
      const cleanUid = String(d.uniqueId || d.renterId || "").trim() || `RNT-${flat?.id || "hist"}-${Date.now()}`;
      const finalRecordId = d.isLiveSynthetic
        ? resolveActiveHistoryRecordIdForFlat(state.workspace.renterHistory, flat || { id: d.flatId, uniqueId: cleanUid, renterName: cleanName }, Date.now())
        : d.id || resolveActiveHistoryRecordIdForFlat(state.workspace.renterHistory, { id: flat?.id || d.flatId, uniqueId: cleanUid, renterName: cleanName }, Date.now());
      const updatedHistRecord = { ...d, id: finalRecordId, flatId: flat?.id || d.flatId || "", flatName: flat?.flatName || d.flatName || "", propertyId: flat?.propertyId || d.propertyId || prop?.id || "", propertyName: prop?.name || d.propertyName || "", uniqueId: cleanUid, renterId: cleanUid, renterName: cleanName, status: d.status || "Left", mobileNumber: rhMobCheck.formattedStorage, altMobileNumber: rhAltMobCheck.formattedStorage, aadhaarNumber: String(d.aadhaarNumber || "").trim(), address: String(d.address || "").trim(), joinDate: String(d.joinDate || "").trim(), endDate: String(d.endDate || "").trim(), rentPaymentMode: d.rentPaymentMode || "Advance", totalFamilyMembers: Math.max(1, Number(d.totalFamilyMembers) || 1), rentAmount: Math.max(0, Number(d.rentAmount) || 0), electricityFixedRate: Math.max(0, Number(d.electricityFixedRate) || 0), pngFixedRate: Math.max(0, Number(d.pngFixedRate) || 0), waterFixedRate: Math.max(0, Number(d.waterFixedRate) || 0), renterPhotoUrl: String(d.renterPhotoUrl || "").trim(), aadhaarFrontUrl: String(d.aadhaarFrontUrl || "").trim(), aadhaarBackUrl: String(d.aadhaarBackUrl || "").trim() };
      delete updatedHistRecord.isLiveSynthetic;
      const isActiveFlatOccupant = Boolean(flat) && String(updatedHistRecord.status || "").trim().toLowerCase() === "active" && Boolean(String(flat.renterName || "").trim()) && flat.renterStatus !== "Vacant" && flat.renterStatus !== "Left" && (d.isLiveSynthetic || String(flat.activeHistoryId || "") === finalRecordId || String(flat.uniqueId || flat.renterId || "").trim() === cleanUid);
      await submitFormDataToAppsScript(buildRenterFormData({ flat: { ...(flat || {}), ...updatedHistRecord, id: flat?.id || updatedHistRecord.flatId, renterStatus: updatedHistRecord.status }, prop, isNewAssignment: false, historyOnly: !isActiveFlatOccupant, recordId: finalRecordId }));
      const existsInHistory = state.workspace.renterHistory.some((h) => h.id === finalRecordId);
      state.workspace = { ...state.workspace, renterHistory: existsInHistory ? state.workspace.renterHistory.map((h) => (h.id === finalRecordId ? updatedHistRecord : h)) : [updatedHistRecord, ...state.workspace.renterHistory] };
      saveWorkspaceSessionCache(state.workspace);
      state.rhEditingDraft = null; state.rhDocUploadingSlot = ""; renderApp();
      showToast("Renter profile updated & saved.");
    } else if (action === "sync-drive-now") {
      if (actionEl.getAttribute("data-testid") === "profile-sync-drive-btn") {
        const currentFlat = state.workspace.flats.find((f) => f.id === state.selectedFlatId);
        if (getRenterProfileAccessState(currentFlat).fieldsDisabled) return;
      }
      await runDriveMonitorScan(true);
    }
    else if (action === "close-edit-user") { state.editingUser = null; renderApp(); }
    else if (action === "edit-perm-select-all" && state.editingUser) { const allOn = {}; for (const m of SITE4_PERMISSION_MODULES) allOn[m.key] = true; state.editingUser = { ...state.editingUser, name: document.getElementById("kh-eu-name")?.value ?? state.editingUser.name, email: document.getElementById("kh-eu-email")?.value ?? state.editingUser.email, password: document.getElementById("kh-eu-password")?.value ?? state.editingUser.password, role: document.getElementById("kh-eu-role")?.value || state.editingUser.role, permissions: allOn }; renderApp(); }
    else if (action === "edit-perm-clear-all" && state.editingUser) { const allOff = {}; for (const m of SITE4_PERMISSION_MODULES) allOff[m.key] = false; state.editingUser = { ...state.editingUser, name: document.getElementById("kh-eu-name")?.value ?? state.editingUser.name, email: document.getElementById("kh-eu-email")?.value ?? state.editingUser.email, password: document.getElementById("kh-eu-password")?.value ?? state.editingUser.password, role: document.getElementById("kh-eu-role")?.value || state.editingUser.role, permissions: allOff }; renderApp(); }
    else if (action === "save-edit-user" && state.editingUser) {
      const userId = String(state.editingUser.userId || "").trim();
      const name = String(document.getElementById("kh-eu-name")?.value ?? state.editingUser.name ?? "").trim();
      const email = String(document.getElementById("kh-eu-email")?.value ?? state.editingUser.email ?? "").trim().toLowerCase();
      const password = String(document.getElementById("kh-eu-password")?.value ?? state.editingUser.password ?? "").trim();
      const role = String(document.getElementById("kh-eu-role")?.value || state.editingUser.role || "renter").trim().toLowerCase();
      if (!name) { showToast("Full Name is required."); return; }
      if (!email || /\s/.test(email)) { showToast("Please enter a valid Email ID or Unique ID (spaces are not allowed)."); return; }
      if (!password || password.length < 6) { showToast("Password must be at least 6 characters."); return; }
      const id = state.editingUser.id;
      const pool = [...state.users, ...loadLocalFallback(STORAGE_KEYS.LOCAL_USERS, [])];
      if (isEmailTaken(pool, email, id)) {
        showToast("This Email ID is already registered with another account.");
        return;
      }
      const prevRecord = state.users.find((u) => u && u.id === id) || state.editingUser;
      const prevIdentity = resolveAccountSessionIdentity(prevRecord);
      const updates = { userId, name, email, password, role };
      if (role === "viewer" || role === "manager") {
        const permMap = {}; document.querySelectorAll("[data-edit-perm-module]").forEach((cb) => { const key = cb.getAttribute("data-edit-perm-module"); if (key) permMap[key] = Boolean(cb.checked); });
        Object.assign(updates, buildRolePermissionsPayload(role, Object.keys(permMap).length > 0 ? permMap : (state.editingUser.permissions || buildDefaultRolePermissions(role))));
      }
      state.users = state.users.map((u) => (u.id === id ? { ...u, ...updates } : u));
      saveLocalFallback(STORAGE_KEYS.LOCAL_USERS, state.users);
      await updateFirebaseUser(id, updates);
      if (state.session && isSameUserAccount(state.session, prevRecord)) {
        state.session = { ...state.session, userId, name, email, role };
        persistSession(state.session);
        const nextIdentity = resolveAccountSessionIdentity(state.session);
        if (prevIdentity && nextIdentity && prevIdentity !== nextIdentity) {
          await khSingleDeviceSession.migrateSessionIdentityKey(
            prevIdentity,
            nextIdentity,
            state.session.sessionToken,
            state.session.deviceId,
            navigator.userAgent.slice(0, 90),
            () => triggerSessionConflictLockout(state.session?.email || nextIdentity)
          );
        }
      }
      state.editingUser = null; showToast("User record updated successfully."); renderApp();
    } else if (action === "close-role-permissions-modal") { state.pendingRolePermissionsModal = null; renderApp(); }
    else if (action === "perm-modal-select-all" && state.pendingRolePermissionsModal) { const allOn = {}; for (const m of SITE4_PERMISSION_MODULES) allOn[m.key] = true; state.pendingRolePermissionsModal.permissions = allOn; renderApp(); }
    else if (action === "perm-modal-clear-all" && state.pendingRolePermissionsModal) { const allOff = {}; for (const m of SITE4_PERMISSION_MODULES) allOff[m.key] = false; state.pendingRolePermissionsModal.permissions = allOff; renderApp(); }
    else if (action === "confirm-role-permissions-create" && state.pendingRolePermissionsModal) {
      const pm = state.pendingRolePermissionsModal, draft = pm.draft, permMap = { ...(pm.permissions || {}) };
      document.querySelectorAll("[data-perm-module]").forEach((cb) => { const key = cb.getAttribute("data-perm-module"); if (key) permMap[key] = Boolean(cb.checked); });
      const permPayload = buildRolePermissionsPayload(draft.role, permMap);
      if (permPayload.allowedModules.length === 0) { showToast("Please select at least one access permission module."); return; }
      const created = await createFirebaseUser({ ...draft, ...permPayload });
      if (draft.uniqueId && isRenterCreateUserRole(draft.role)) {
        markUniqueIdAutoAccountCreated(draft.uniqueId);
        saveAutoCreatedAccountUniqueIdToFirestore(draft.uniqueId).catch(() => {});
      }
      state.users = [created, ...state.users.filter((u) => u && u.id !== created.id)];
      saveLocalFallback(STORAGE_KEYS.LOCAL_USERS, state.users);
      state.pendingRolePermissionsModal = null; state.createUserMatchedRecord = null; state.resetCuFormOnRender = true;
      showToast(`${draft.role === "manager" ? "Manager" : "Viewer"} ID ${draft.userId} created successfully.`); renderApp();
    } else if (action === "ask-del-prop" && state.deletePropId) {
      const prop = state.workspace.properties.find((p) => p.id === state.deletePropId), flatCnt = state.workspace.flats.filter((f) => f.propertyId === state.deletePropId).length;
      openDeleteConfirmModal({ kind: "property", title: "Delete Entire Property?", detail: "This will permanently cascade-delete the selected property, ALL flats inside it, ALL active & past renters, ALL bills/transactions, Unique IDs, account records, and uploaded files.", propertyId: state.deletePropId, summaryRows: [{ label: "Property", value: prop?.name || state.deletePropId }, { label: "Included Units", value: `${flatCnt} Flats, All Renters, Bills & Uploaded Files`, highlight: true }] });
    } else if (action === "ask-del-flat" && state.deleteFlatId) {
      const flat = state.workspace.flats.find((f) => f.id === state.deleteFlatId), prop = flat ? state.workspace.properties.find((p) => p.id === flat.propertyId) : null;
      openDeleteConfirmModal({ kind: "flat", title: "Delete Single Flat?", detail: "This will permanently cascade-delete the selected flat unit, ALL active & past renters associated with it, their Unique IDs, bills, account records, and uploaded files.", flatId: state.deleteFlatId, summaryRows: [{ label: "Flat Unit", value: [prop?.name, flat?.flatName].filter(Boolean).join(" — ") || state.deleteFlatId }, { label: "Current Tenant", value: flat?.renterName || "Vacant" }] });
    } else if (action === "receipt-whatsapp" && state.receiptBill) {
      const b = getImmutableReceiptData(state.receiptBill), nextMap = {};
      for (const item of buildReceiptWhatsAppItems(b)) nextMap[item.key] = state.receiptWhatsAppSelected[item.key] !== false;
      state.receiptWhatsAppSelected = nextMap; state.receiptWhatsAppMenuOpen = true; renderApp();
    } else if (action === "close-whatsapp-menu") { state.receiptWhatsAppMenuOpen = false; renderApp(); }
    else if (action === "wa-select-all" && state.receiptBill) {
      const nextMap = {}; for (const item of buildReceiptWhatsAppItems(getImmutableReceiptData(state.receiptBill))) nextMap[item.key] = true;
      state.receiptWhatsAppSelected = nextMap; renderApp();
    } else if (action === "wa-clear-all" && state.receiptBill) {
      const nextMap = {}; for (const item of buildReceiptWhatsAppItems(getImmutableReceiptData(state.receiptBill))) nextMap[item.key] = false;
      state.receiptWhatsAppSelected = nextMap; renderApp();
    } else if (action === "wa-send-text" && state.receiptBill) {
      const b = getImmutableReceiptData(state.receiptBill), highlighted = String(window.getSelection ? window.getSelection().toString() : "").trim();
      const textToSend = highlighted || buildSelectedWhatsAppMessage(b, state.receiptWhatsAppSelected).trim();
      if (!textToSend) { showToast("Please select at least one receipt item to share on WhatsApp."); return; }
      const shareUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(textToSend)}`;
      const a = document.createElement("a"); a.href = shareUrl; a.target = "_blank"; a.rel = "noopener noreferrer"; a.click();
      state.receiptWhatsAppMenuOpen = false; renderApp();
    } else if (action === "wa-send-image" && state.receiptBill) {
      const b = getImmutableReceiptData(state.receiptBill);
      if (buildReceiptWhatsAppItems(b).filter((i) => state.receiptWhatsAppSelected[i.key] !== false).length === 0) { showToast("Please select at least one receipt item."); return; }
      try {
        const freshQr = await ensureReceiptQrDataUrl(b);
        const { file, blob } = await renderSelectedReceiptImageFile(b, state.receiptWhatsAppSelected, freshQr);
        if (typeof navigator !== "undefined" && typeof navigator.share === "function" && (typeof navigator.canShare !== "function" || navigator.canShare({ files: [file] }))) {
          await navigator.share({ files: [file], title: `Rent Receipt — ${b.billingMonth || ""}`.trim() });
          state.receiptWhatsAppMenuOpen = false; renderApp(); return;
        }
        if (typeof navigator !== "undefined" && navigator.clipboard?.write && typeof window.ClipboardItem === "function") {
          try { await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]); showToast("Receipt image copied to clipboard — paste it directly in WhatsApp."); return; } catch {}
        }
        showToast("Direct image sharing is not supported by this browser. Please use Send Text.");
      } catch (err) { if (err?.name !== "AbortError") showToast(`Unable to share image: ${err?.message || "Unavailable"}`); }
    } else if (action === "receipt-download" && state.receiptBill) {
      const qrUrl = await ensureReceiptQrDataUrl(state.receiptBill);
      await downloadReceiptPdfFile(state.receiptBill, qrUrl);
    } else if (action === "receipt-print" && state.receiptBill) {
      window.print();
    }
  } finally { stopClickLoading(); }
});

document.addEventListener("wheel", (ev) => {
  const targetNum = ev.target instanceof HTMLInputElement && ev.target.type === "number" ? ev.target : null;
  const activeNum = document.activeElement instanceof HTMLInputElement && document.activeElement.type === "number" ? document.activeElement : null;
  const numEl = targetNum || activeNum;
  if (numEl && document.activeElement === numEl) { ev.preventDefault(); numEl.blur(); }
}, { passive: false, capture: true });

document.addEventListener("focusin", (e) => {
  const el = e.target;
  if (el instanceof HTMLInputElement && el.hasAttribute("data-kh-phone-input")) {
    if (!el.value.startsWith(INDIAN_PHONE_PREFIX)) applyIndianPhoneMaskToInput(el);
    window.setTimeout(() => clampIndianPhoneCaret(el), 0);
  }
});

document.addEventListener("click", (e) => {
  const el = e.target;
  if (el instanceof HTMLInputElement && el.hasAttribute("data-kh-phone-input")) clampIndianPhoneCaret(el);
});

document.addEventListener("keydown", (e) => {
  const el = e.target;
  if (!(el instanceof HTMLInputElement && el.hasAttribute("data-kh-phone-input"))) return;
  if (!el.value.startsWith(INDIAN_PHONE_PREFIX)) applyIndianPhoneMaskToInput(el);
  const minPos = INDIAN_PHONE_PREFIX.length;
  const selStart = typeof el.selectionStart === "number" ? el.selectionStart : el.value.length;
  const selEnd = typeof el.selectionEnd === "number" ? el.selectionEnd : el.value.length;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "Home") { e.preventDefault(); try { el.setSelectionRange(minPos, e.shiftKey ? Math.max(minPos, selEnd) : minPos); } catch {} return; }
  if (e.key === "ArrowLeft" && selStart <= minPos && selEnd <= minPos) { e.preventDefault(); try { el.setSelectionRange(minPos, minPos); } catch {} return; }
  if (e.key === "Backspace") {
    if (selStart <= minPos && selEnd <= minPos) { e.preventDefault(); try { el.setSelectionRange(minPos, minPos); } catch {} return; }
    if (selStart < minPos && selEnd > minPos) try { el.setSelectionRange(minPos, selEnd); } catch {}
    return;
  }
  if (e.key === "Delete") {
    if (selStart < minPos && selEnd <= minPos) { e.preventDefault(); try { el.setSelectionRange(minPos, minPos); } catch {} return; }
    if (selStart < minPos && selEnd > minPos) try { el.setSelectionRange(minPos, selEnd); } catch {}
    return;
  }
  if (e.key.length === 1) {
    if (!/^[0-9]$/.test(e.key)) { e.preventDefault(); return; }
    const currentDigits = extractIndianPhoneDigits(el.value), effectiveStart = Math.max(minPos, selStart), effectiveEnd = Math.max(effectiveStart, selEnd);
    if (selStart < minPos) try { el.setSelectionRange(effectiveStart, effectiveEnd); } catch {}
    if (currentDigits.length >= INDIAN_PHONE_DIGIT_LENGTH && (effectiveEnd - effectiveStart) === 0) e.preventDefault();
  }
});

document.addEventListener("input", (e) => {
  const el = e.target;
  if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) return;
  if (el instanceof HTMLInputElement && el.hasAttribute("data-kh-phone-input")) applyIndianPhoneMaskToInput(el);
  if (el.id === "kh-cu-uniqueid") { if (typeof applyCreateUserUniqueIdLookup === "function") applyCreateUserUniqueIdLookup(el.value); return; }
  if (el.id === "kh-prof-name-input" || el.id === "kh-prof-email-input" || el.id === "kh-prof-mobile-input") {
    state.profilePersonalDraft = {
      name: String(document.getElementById("kh-prof-name-input")?.value ?? state.profilePersonalDraft?.name ?? ""),
      email: String(document.getElementById("kh-prof-email-input")?.value ?? state.profilePersonalDraft?.email ?? ""),
      mobile: String(document.getElementById("kh-prof-mobile-input")?.value ?? state.profilePersonalDraft?.mobile ?? ""),
    };
    state.profileFormError = null;
    return;
  }
  if (el.id === "kh-prof-email-otp-input") {
    const digitsOnly = String(el.value || "").replace(/\D/g, "").slice(0, 6);
    if (el.value !== digitsOnly) el.value = digitsOnly;
    if (state.profileEmailOtp) state.profileEmailOtp.otpInput = digitsOnly;
    state.profileFormError = null;
    return;
  }
  if (el.id === "kh-prof-pass1" || el.id === "kh-prof-pass2") {
    state.profileFormError = null;
    if (typeof syncChangePasswordFormState === "function") syncChangePasswordFormState();
    return;
  }
  if (el.id === "kh-ap-notif-title") { state.adminPanel.notifDraft.title = el.value; return; }
  if (el.id === "kh-ap-notif-msg") { state.adminPanel.notifDraft.message = el.value; return; }
  if (el.id === "kh-ap-rem-title") { state.adminPanel.reminderDraft.title = el.value; return; }
  if (el.id === "kh-ap-rem-desc") { state.adminPanel.reminderDraft.description = el.value; return; }
  if (el.id === "kh-ap-contact-name") { state.adminPanel.contactDraft.name = el.value; return; }
  if (el.id === "kh-ap-contact-phone") { state.adminPanel.contactDraft.phone = el.value; return; }
  if (el.id === "kh-ap-contact-email") { state.adminPanel.contactDraft.email = el.value; return; }
  if (el.id === "kh-ap-contact-phone2") { state.adminPanel.contactDraft.secondaryPhone = el.value; return; }
  if (el.id === "kh-ap-contact-address") { state.adminPanel.contactDraft.address = el.value; return; }
  if (el.id === "kh-ap-media-search" || el.id === "kh-mv-history-search" || el.id === "kh-ap-utr-search" || el.id === "kh-ap-ticket-search") {
    const pos = el.selectionStart ?? el.value.length;
    if (el.id === "kh-ap-media-search") state.adminPanel.mediaSearch = el.value;
    else if (el.id === "kh-mv-history-search") state.adminPanel.mediaHistorySearch = el.value;
    else if (el.id === "kh-ap-utr-search") state.adminPanel.utrSearch = el.value;
    else state.adminPanel.ticketSearch = el.value;
    renderApp();
    const nextEl = document.getElementById(el.id);
    if (nextEl) { focusElementWithoutScroll(nextEl); nextEl.setSelectionRange(pos, pos); }
    return;
  }
  if (el.hasAttribute("data-mv-reading-input")) {
    const slotKey = String(el.getAttribute("data-mv-reading-input") || ""), [uid, category] = slotKey.split("|");
    state.adminPanel.mediaReadingDrafts = { ...(state.adminPanel.mediaReadingDrafts || {}), [slotKey]: el.value };
    const prevRec = getPreviousMonthApprovedReading(state.adminPanel.mediaReadingLogs || [], uid, category, state.adminPanel.mediaMonthKey || getISTMonthKey());
    const deltaInfo = computeMeterReadingDelta(prevRec?.readingValue, el.value);
    const deltaEl = document.querySelector(`[data-testid="mv-delta-${CSS.escape(uid)}-${CSS.escape(category)}"]`);
    if (deltaEl) {
      deltaEl.textContent = deltaInfo.valid && deltaInfo.hasPrev && deltaInfo.consumedUnits !== null ? `+${deltaInfo.consumedUnits} units` : deltaInfo.error ? deltaInfo.error : "Units: —";
      deltaEl.className = `font-mono ${deltaInfo.valid && deltaInfo.hasPrev && deltaInfo.consumedUnits !== null ? "text-emerald-600 font-extrabold" : deltaInfo.error ? "text-rose-600 font-bold" : "text-slate-400"}`;
    }
    return;
  }
  if (el.id === "kh-chat-broadcast-input") { state.privateChat.broadcastText = el.value; return; }
  if (el.id === "kh-chat-search-input") {
    state.privateChat.searchQuery = el.value;
    document.getElementById("kh-chat-search-clear-btn")?.classList.toggle("hidden", !el.value);
    const allContacts = buildPrivateChatDirectory(), filtered = filterPrivateChatContacts(allContacts, state.privateChat.searchQuery);
    const listEl = document.getElementById("kh-chat-directory-list");
    if (listEl) { listEl.innerHTML = renderPrivateChatDirectoryListHtml(filtered, allContacts.length, state.privateChat.searchQuery); refreshIcons(); }
    const summaryEl = document.getElementById("kh-chat-dir-summary");
    if (summaryEl) summaryEl.innerHTML = `<span>${filtered.length} active</span><span>${allContacts.filter((c) => c.role === "renter").length} Renters • ${allContacts.filter((c) => c.role === "manager" || c.role === "viewer").length} Staff • ${allContacts.filter((c) => c.role === "admin").length} Admins</span>`;
    return;
  }
  if (el.id === "kh-chat-message-input") { state.privateChat.draftText = el.value; return; }
  if (el.id === "kh-header-search-input") {
    state.searchQuery = el.value; state.searchOpen = true;
    const dropSlot = document.getElementById("kh-global-search-dropdown-slot");
    if (dropSlot) dropSlot.innerHTML = String(state.searchQuery || "").trim() ? renderGlobalSearchDropdownHtml() : "";
    if (state.currentPage === "home" && typeof renderPropertyAndFlatView === "function") {
      const main = document.getElementById("kh-main-content");
      if (main) main.innerHTML = renderPropertyAndFlatView();
    }
    refreshIcons();
    return;
  }
  if (el.id === "kh-fm-name" || el.id === "kh-fm-rel" || el.id === "kh-fm-age" || el.id === "kh-fm-mob" || el.id === "kh-fm-aadhaar") {
    if (el.id === "kh-fm-aadhaar") applyAadhaarMaskToInput(el);
    const cur = state.profileFamilyFormDraft || { name: "", relation: "", age: "", mobile: "+91 ", aadhaar: "" };
    state.profileFamilyFormDraft = {
      name: String(document.getElementById("kh-fm-name")?.value ?? cur.name ?? ""),
      relation: String(document.getElementById("kh-fm-rel")?.value ?? cur.relation ?? ""),
      age: String(document.getElementById("kh-fm-age")?.value ?? cur.age ?? ""),
      mobile: String(document.getElementById("kh-fm-mob")?.value ?? cur.mobile ?? "+91 "),
      aadhaar: String(document.getElementById("kh-fm-aadhaar")?.value ?? cur.aadhaar ?? ""),
    };
    return;
  }
  if (el.id === "kh-renter-aadhaar") {
    const formatted = applyAadhaarMaskToInput(el);
    el.classList.remove("border-red-500", "ring-1", "ring-red-500/40"); el.classList.add("border-white/20"); el.setAttribute("aria-invalid", "false");
    if (typeof handleAddRenterAadhaarInput === "function") handleAddRenterAadhaarInput(formatted);
    return;
  }
  if (el.id === "renter-unique-id") {
    const lockedUid = state.addRenterAadhaarMatched ? String(state.addRenterAadhaarMatched.uniqueId || "") : "";
    if (el.value !== lockedUid) el.value = lockedUid;
    return;
  }
  if (el.id === "kh-renter-rent" && parseRequiredRentAmount(el.value).valid) { el.classList.remove("border-red-500", "ring-1", "ring-red-500/40"); el.classList.add("border-white/20"); el.setAttribute("aria-invalid", "false"); return; }
  if (el.id === "kh-renter-elec-rate" && parseRequiredElectricityRate(el.value).valid) { el.classList.remove("border-red-500", "ring-1", "ring-red-500/40"); el.classList.add("border-white/20"); el.setAttribute("aria-invalid", "false"); return; }
  if (el.id === "kh-flat-name") { const errEl = document.getElementById("kh-add-flat-error"); if (errEl) errEl.innerHTML = ""; return; }
  const prevInputKey = el.getAttribute("data-prev-input");
  if (prevInputKey && state.calcDraft && !isCalcDraftReadOnlyLocked()) { state.calcPendingPrev[prevInputKey] = el.value; return; }
  const calcField = el.getAttribute("data-calc-field");
  if (calcField && state.calcDraft) {
    if (calcField !== "billingMonthKey" && isCalcDraftReadOnlyLocked()) return;
    if (calcField === "carryAmount") return;
    if (calcField === "billingMonthKey") { applyCalcMonthSelection(state.workspace.flats.find((f) => f.id === state.calcDraft.flatId), el.value); renderApp(); return; }
    state.calcDraft[calcField] = el.value; markCalcFieldTouched(calcField); updateCalcLiveSummaryDOM(); return;
  }
  const profField = el.getAttribute("data-prof-field");
  if (profField && state.profileDraft) {
    if ("readOnly" in el && el.readOnly) return;
    if ("disabled" in el && el.disabled) return;
    const currentFlat = state.workspace.flats.find((f) => f.id === state.profileDraft.flatId);
    if (getRenterProfileAccessState(currentFlat).fieldsDisabled) return;
    if (RENTER_PROFILE_LOCKED_FIELDS.has(profField) && profField === "renterStatus" && el.value !== "Active" && el.value !== "Left") return;
    state.profileDraft[profField] = profField === "aadhaarNumber" ? applyAadhaarMaskToInput(el) : el.value;
    return;
  }
  if (el.id === "kh-rh-leave-reason-input") {
    state.rhLeaveReasonDraft = el.value;
    if (state.rhLeaveReasonError) {
      state.rhLeaveReasonError = "";
      const errEl = document.querySelector('[data-testid="rh-leave-reason-error"]');
      if (errEl) errEl.remove();
    }
    return;
  }
  if (el.id === "kh-gs-leave-reason-input") {
    state.gsLeaveReasonDraft = el.value;
    if (state.gsLeaveReasonError) {
      state.gsLeaveReasonError = "";
      const errEl = document.querySelector('[data-testid="gs-leave-reason-error"]');
      if (errEl) errEl.remove();
    }
    return;
  }
  const rhEditField = el.getAttribute("data-rh-edit-field");
  if (rhEditField && state.rhEditingDraft) { state.rhEditingDraft[rhEditField] = el.value; return; }
  const rhReactivateField = el.getAttribute("data-rh-reactivate-field");
  if (rhReactivateField && state.rhReactivateModal) { state.rhReactivateModal[rhReactivateField] = el.value; return; }
  const bhkField = el.getAttribute("data-bhk-field");
  if (bhkField && state.profileDraft) {
    const currentFlat = state.workspace.flats.find((f) => f.id === state.profileDraft.flatId);
    if (getRenterProfileAccessState(currentFlat).fieldsDisabled) return;
    state.profileDraft.bhk[bhkField] = el.value;
    return;
  }
  const chkField = el.getAttribute("data-chk-field");
  if (chkField && state.profileDraft) {
    const currentFlat = state.workspace.flats.find((f) => f.id === state.profileDraft.flatId);
    if (getRenterProfileAccessState(currentFlat).fieldsDisabled) return;
    state.profileDraft.checklist[chkField] = el.type === "number" ? Number(el.value) || 0 : el.value;
    return;
  }
  if (el.id === "kh-rh-search" || el.id === "kh-reg-search") {
    const pos = el.selectionStart;
    if (el.id === "kh-rh-search") state.rhSearch = el.value; else state.registerUserSearch = el.value;
    renderApp();
    const nextEl = document.getElementById(el.id);
    if (nextEl) { focusElementWithoutScroll(nextEl); nextEl.setSelectionRange(pos, pos); }
    return;
  }
  const createPlotFieldMap = {
    "kh-land-c-owner": "ownerName",
    "kh-land-c-location": "location",
    "kh-land-c-nickname": "locationNickname",
    "kh-land-c-area": "areaDecimal",
    "kh-land-c-old-khata": "oldKhataNo",
    "kh-land-c-old-khesra": "oldKhesraNo",
    "kh-land-c-new-khata": "newKhataNo",
    "kh-land-c-new-khesra": "newKhesraNo",
  };
  if (createPlotFieldMap[el.id]) {
    if (!state.landFd.createPlotDraft) state.landFd.createPlotDraft = createDefaultCreatePlotDraft();
    state.landFd.createPlotDraft[createPlotFieldMap[el.id]] = el.value;
    return;
  }
  const editPlotFieldMap = {
    "kh-land-e-owner": "ownerName",
    "kh-land-e-location": "location",
    "kh-land-e-nickname": "locationNickname",
    "kh-land-e-area": "areaDecimal",
    "kh-land-e-old-khata": "oldKhataNo",
    "kh-land-e-old-khesra": "oldKhesraNo",
    "kh-land-e-new-khata": "newKhataNo",
    "kh-land-e-new-khesra": "newKhesraNo",
  };
  if (editPlotFieldMap[el.id]) {
    if (!state.landFd.plotEditDraft) state.landFd.plotEditDraft = createDefaultCreatePlotDraft();
    state.landFd.plotEditDraft[editPlotFieldMap[el.id]] = el.value;
    return;
  }
  if (el.id === "kh-land-bat-mobile") {
    const digitsOnly = String(el.value || "").replace(/\D/g, "").slice(0, 10);
    if (el.value !== digitsOnly) el.value = digitsOnly;
    if (!state.landFd.bataidarDraft) state.landFd.bataidarDraft = createDefaultBataidarDraft();
    state.landFd.bataidarDraft.mobile = digitsOnly;
    const hintEl = document.getElementById("kh-land-bat-mobile-hint");
    if (hintEl) {
      if (digitsOnly.length > 0 && digitsOnly.length !== 10) {
        hintEl.className = "text-[11px] font-semibold mt-1 text-rose-700";
        hintEl.textContent = `Enter exact 10 digits (${digitsOnly.length}/10 entered).`;
      } else if (digitsOnly.length === 10) {
        hintEl.className = "text-[11px] font-semibold mt-1 text-emerald-700";
        hintEl.textContent = "Valid 10-digit mobile number.";
      } else {
        hintEl.className = "text-[11px] font-semibold mt-1 text-slate-500";
        hintEl.textContent = "Strictly 10 digits required.";
      }
    }
    return;
  }
  const batFieldMap = {
    "kh-land-bat-name": "name",
    "kh-land-bat-aadhaar": "aadhaar",
    "kh-land-bat-address": "address",
    "kh-land-bat-rate": "ratePerDecimal",
    "kh-land-bat-notes": "notes",
  };
  if (batFieldMap[el.id]) {
    if (!state.landFd.bataidarDraft) state.landFd.bataidarDraft = createDefaultBataidarDraft();
    state.landFd.bataidarDraft[batFieldMap[el.id]] = el.value;
    return;
  }
  const billFieldMap = {
    "kh-land-bill-period-year": "periodYear",
    "kh-land-bill-period-from": "periodFrom",
    "kh-land-bill-period-to": "periodTo",
    "kh-land-bill-date": "paymentDate",
    "kh-land-bill-paid": "amountPaid",
  };
  if (billFieldMap[el.id]) {
    if (!state.landFd.billDraft) state.landFd.billDraft = createDefaultLandBillDraft("");
    state.landFd.billDraft[billFieldMap[el.id]] = el.value;
    if (el.id === "kh-land-bill-paid") {
      const plot = (state.landFd.plots || []).find((p) => p.id === state.landFd.selectedPlotId);
      const bat = plot?.currentBataidar;
      const previewEl = document.getElementById("kh-land-bill-live-preview");
      if (plot && bat && previewEl && typeof renderLandLiveBillBalancePreviewHtml === "function") {
        previewEl.innerHTML = renderLandLiveBillBalancePreviewHtml(plot.areaDecimal, bat.ratePerDecimal, state.landFd.billDraft);
      }
    }
    return;
  }
  const recEditFieldMap = {
    "kh-land-re-period": "periodLabel",
    "kh-land-re-date": "paymentDate",
    "kh-land-re-paid": "amountPaid",
  };
  if (recEditFieldMap[el.id]) {
    if (!state.landFd.receiptEditDraft) state.landFd.receiptEditDraft = {};
    state.landFd.receiptEditDraft[recEditFieldMap[el.id]] = el.value;
    return;
  }
  if (["kh-fd-amount", "kh-fd-rate", "kh-fd-tenure", "kh-fd-maturity"].includes(el.id)) {
    const fdDraft = state.landFd.fdDraft;
    if (el.id === "kh-fd-amount") fdDraft.initialAmount = el.value;
    if (el.id === "kh-fd-rate") fdDraft.interestRate = el.value;
    if (el.id === "kh-fd-tenure") fdDraft.tenureYears = el.value;
    if (el.id === "kh-fd-maturity") { fdDraft.projectedMaturity = el.value; fdDraft.maturityManual = Boolean(String(el.value || "").trim()); }
    else {
      fdDraft.maturityManual = false;
      const nextMat = isSavingFdCategory(fdDraft.utilizationCategory) ? computeFdMaturityAmount(fdDraft.initialAmount, fdDraft.interestRate, fdDraft.tenureYears) : roundMoney2(fdDraft.initialAmount);
      fdDraft.projectedMaturity = nextMat > 0 ? String(nextMat) : "";
      const matEl = document.getElementById("kh-fd-maturity");
      if (matEl && "value" in matEl) matEl.value = fdDraft.projectedMaturity;
    }
    const prevEl = document.getElementById("kh-fd-live-preview");
    if (prevEl) prevEl.innerHTML = `Est. Interest Gain: <strong class="text-emerald-700">₹${formatINR(Math.max(0, (Number(fdDraft.projectedMaturity) || 0) - (Number(fdDraft.initialAmount) || 0)))}</strong> · Projected Maturity: <strong class="text-slate-900">₹${formatINR(Number(fdDraft.projectedMaturity) || 0)}</strong>`;
    return;
  }
  if (el.id === "kh-fd-purpose") state.landFd.fdDraft.purpose = el.value;
  else if (el.id === "kh-fd-start-date") state.landFd.fdDraft.startDate = el.value;
  else if (el.id === "kh-fd-notes") state.landFd.fdDraft.notes = el.value;
});

document.addEventListener("change", async (e) => {
  const el = e.target;
  if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) return;
  if (el instanceof HTMLInputElement && el.hasAttribute("data-wa-field")) {
    const waKey = el.getAttribute("data-wa-field");
    if (waKey) { state.receiptWhatsAppSelected[waKey] = el.checked; renderApp(); }
    return;
  }
  if (el.id === "kh-flat-prop") { const errEl = document.getElementById("kh-add-flat-error"); if (errEl) errEl.innerHTML = ""; return; }
  if (el.hasAttribute("data-rh-reactivate-field") && state.rhReactivateModal) {
    const field = el.getAttribute("data-rh-reactivate-field");
    if (field) {
      state.rhReactivateModal[field] = el.value;
      if (field === "targetPropertyId") {
        const propGroup = buildVacantFlatsByProperty(state.workspace.properties, state.workspace.flats, "").groups.find((g) => g.property.id === el.value);
        state.rhReactivateModal.targetFlatId = propGroup && propGroup.vacantFlats.length > 0 ? propGroup.vacantFlats[0].id : "";
      }
    }
    renderApp();
    return;
  }
  if (el.id === "kh-shift-property-filter") {
    state.profileShiftPropertyFilter = el.value || "all";
    if (state.profileShiftPropertyFilter !== "all" && state.profileShiftTargetFlatId) {
      const chosen = state.workspace.flats.find((f) => f.id === state.profileShiftTargetFlatId);
      if (!chosen || chosen.propertyId !== state.profileShiftPropertyFilter) state.profileShiftTargetFlatId = "";
    }
    renderApp();
    return;
  }
  if (el.hasAttribute("data-graph-year")) {
    state.graphYear = String(el.value || "latest").trim() || "latest";
    state.graphSelectedId = null;
    renderApp();
    return;
  }
  const profChangeField = el.getAttribute("data-prof-field");
  if (profChangeField && state.profileDraft) {
    if ("readOnly" in el && el.readOnly) return;
    if ("disabled" in el && el.disabled) return;
    const currentFlat = state.workspace.flats.find((f) => f.id === state.profileDraft.flatId);
    if (getRenterProfileAccessState(currentFlat).fieldsDisabled) return;
    if (RENTER_PROFILE_LOCKED_FIELDS.has(profChangeField) && profChangeField === "renterStatus" && el.value !== "Active" && el.value !== "Left") return;
    state.profileDraft[profChangeField] = profChangeField === "aadhaarNumber" ? applyAadhaarMaskToInput(el) : el.value;
    return;
  }
  if (el.id === "kh-ap-notif-target") { state.adminPanel.notifDraft.target = el.value; return; }
  if (el.id === "kh-ap-notif-priority") { state.adminPanel.notifDraft.priority = el.value; return; }
  if (el.id === "kh-ap-notif-expire") { state.adminPanel.notifDraft.expireDays = Number(el.value || 0); return; }
  if (el.id === "kh-ap-rem-target") { state.adminPanel.reminderDraft.target = el.value; return; }
  if (el.id === "kh-ap-rem-month") { state.adminPanel.reminderDraft.monthKey = el.value; return; }
  if (el.id === "kh-ap-rem-date") { state.adminPanel.reminderDraft.scheduleDate = el.value; return; }
  if (el.id === "kh-ap-rem-priority") { state.adminPanel.reminderDraft.priority = el.value; return; }
  if (el.id === "kh-ap-rem-expire") { state.adminPanel.reminderDraft.expireDays = Number(el.value || 0); return; }
  if (el.id === "kh-chat-attach-input" && el.files?.[0]) {
    const file = el.files[0];
    state.privateChat.attachmentUploading = true; renderPrivateChatWidget({ preserveFocus: true });
    try {
      const uploaded = await uploadPhotoToGoogleDrive({ file, category: "chat_attachment", label: file.name });
      const attUrl = uploaded.directUrl || uploaded.fileUrl || "";
      if (!attUrl) showToast(uploaded.error || "Unable to upload chat attachment.");
      else await sendPrivateChatMessage(state.privateChat.draftText || "", { url: attUrl, fileId: uploaded.fileId || extractGoogleDriveFileId(attUrl) || "", fileName: file.name, mimeType: file.type || "image/jpeg" });
    } finally { state.privateChat.attachmentUploading = false; el.value = ""; renderPrivateChatWidget({ scrollFeedToBottom: true }); }
    return;
  }
  if (el.id === "kh-ap-utr-proof-file" && el.files?.[0]) {
    const file = el.files[0]; state.adminPanel.utrUploadBusy = true; renderApp();
    try {
      const uploaded = await uploadPhotoToGoogleDrive({ file, category: "utr_proof", label: file.name });
      const proofUrl = uploaded.directUrl || uploaded.fileUrl || "";
      if (proofUrl) { state.adminPanel.utrDraftProofUrl = proofUrl; state.adminPanel.utrDraftProofFileId = uploaded.fileId || extractGoogleDriveFileId(proofUrl) || ""; state.adminPanel.utrDraftProofName = file.name; showToast("UTR proof uploaded successfully."); }
      else showToast(uploaded.error || "Unable to upload UTR proof image.");
    } finally { state.adminPanel.utrUploadBusy = false; el.value = ""; renderApp(); }
    return;
  }
  if (el.id === "kh-ap-tkt-photo-file" && el.files?.[0]) {
    const file = el.files[0]; state.adminPanel.ticketUploadBusy = true; renderApp();
    try {
      const uploaded = await uploadPhotoToGoogleDrive({ file, category: "ticket_issue", label: file.name });
      const photoUrl = uploaded.directUrl || uploaded.fileUrl || "";
      if (photoUrl) { state.adminPanel.ticketDraftPhotoUrl = photoUrl; state.adminPanel.ticketDraftPhotoFileId = uploaded.fileId || extractGoogleDriveFileId(photoUrl) || ""; state.adminPanel.ticketDraftPhotoName = file.name; showToast("Ticket issue photo uploaded successfully."); }
      else showToast(uploaded.error || "Unable to upload issue photo.");
    } finally { state.adminPanel.ticketUploadBusy = false; el.value = ""; renderApp(); }
    return;
  }
  if (el.id === "kh-mv-month-select" || el.id === "kh-mv-year-select") {
    const [curY, curM] = String(state.adminPanel.mediaMonthKey || getISTMonthKey()).split("-");
    const nextY = el.id === "kh-mv-year-select" ? String(el.value || curY) : curY;
    const nextM = el.id === "kh-mv-month-select" ? String(el.value || curM).padStart(2, "0") : curM;
    state.adminPanel.mediaMonthKey = `${nextY}-${nextM}`; renderApp(); return;
  }
  if (el.id === "kh-mv-history-cat") { state.adminPanel.mediaHistoryCategory = el.value || "all"; renderApp(); return; }
  if (el.id === "kh-ap-ticket-filter") { state.adminPanel.ticketStatusFilter = el.value; renderApp(); return; }
  if (el.id === "kh-ap-contact-scope") { syncContactDraftForScope(el.value); renderApp(); return; }
  const ticketAssignId = el.getAttribute("data-ap-ticket-assign");
  if (ticketAssignId) {
    const mgrUid = String(el.value || "").trim().toUpperCase(), mgr = getActiveRegisteredManagers(state.users).find((u) => String(u.uniqueId || u.userId || "").trim().toUpperCase() === mgrUid);
    const ticket = (state.adminPanel.tickets || []).find((t) => t.id === ticketAssignId);
    if (ticket) {
      const updated = { ...ticket, assignedManagerId: mgr ? mgrUid : "", assignedManagerName: mgr ? String(mgr.name || mgr.email || "") : "", updatedBy: state.session?.name || "Admin" };
      state.adminPanel.tickets = (state.adminPanel.tickets || []).map((t) => t.id === ticketAssignId ? updated : t);
      renderApp();
      await saveFirebaseMaintenanceTicket(updated);
      showToast(mgr ? `Assigned ticket to ${updated.assignedManagerName} (${mgrUid}).` : "Cleared manager assignment.");
    }
    return;
  }
  const ticketStatusId = el.getAttribute("data-ap-ticket-status");
  if (ticketStatusId) {
    const nextStatus = normalizeMaintenanceTicketStatus(el.value || "Pending"), ticket = (state.adminPanel.tickets || []).find((t) => t.id === ticketStatusId);
    if (!ticket) return;
    if (nextStatus === "Resolved") {
      state.adminPanel.ticketResolveModal = { ticketId: ticket.id, title: ticket.title || "Maintenance Ticket", renterName: ticket.renterName || "Renter", resolutionNotes: ticket.resolutionNotes || "", repairCost: Number(ticket.repairCost || 0), paidBy: ticket.paidBy || "Owner", submitting: false };
      renderApp(); return;
    }
    const updated = { ...ticket, status: nextStatus, updatedBy: state.session?.name || "Admin" };
    state.adminPanel.tickets = (state.adminPanel.tickets || []).map((t) => t.id === ticketStatusId ? updated : t);
    renderApp(); await saveFirebaseMaintenanceTicket(updated);
    showToast(`Ticket status updated to ${nextStatus}.`);
    return;
  }
  if (el.hasAttribute("data-calc-month-part") && state.calcDraft) {
    const part = el.getAttribute("data-calc-month-part"), [istNowY, istNowM] = getISTMonthKey().split("-"), [curY, curM] = String(state.calcDraft.billingMonthKey || `${istNowY}-${istNowM}`).split("-");
    const nextY = part === "year" ? String(el.value || istNowY).padStart(4, "0") : (/^\d{4}$/.test(curY || "") ? curY : istNowY);
    const nextM = part === "month" ? String(el.value || istNowM).padStart(2, "0") : (/^(0[1-9]|1[0-2])$/.test(curM || "") ? curM : istNowM);
    applyCalcMonthSelection(state.workspace.flats.find((f) => f.id === state.calcDraft.flatId), `${nextY}-${nextM}`);
    renderApp(); return;
  }
  if (el.hasAttribute("data-calc-field")) {
    const calcField = el.getAttribute("data-calc-field");
    if (calcField === "billingMonthKey" && state.calcDraft) { applyCalcMonthSelection(state.workspace.flats.find((f) => f.id === state.calcDraft.flatId), el.value); renderApp(); return; }
    if (isCalcDraftReadOnlyLocked() || calcField === "carryAmount") return;
    if (state.calcDraft && calcField) { state.calcDraft[calcField] = el.value; markCalcFieldTouched(calcField); }
    if (el instanceof HTMLSelectElement) renderApp(); else updateCalcLiveSummaryDOM();
    return;
  }
  if (el.id === "kh-cu-role") {
    const nextRole = el.value || "renter";
    state.createUserRole = nextRole;
    const userIdInput = document.getElementById("kh-cu-userid");
    if (userIdInput) userIdInput.value = generateNextUserId(state.users, nextRole);
    const prefixHint = document.getElementById("kh-cu-prefix-hint");
    if (prefixHint) prefixHint.textContent = `(${ROLE_PREFIX_MAP[nextRole] || "RNT"}-####)`;
    const permHint = document.getElementById("kh-cu-perm-hint");
    if (permHint) {
      const isRolePerm = nextRole === "viewer" || nextRole === "manager";
      permHint.classList.toggle("hidden", !isRolePerm);
      const spanEl = permHint.querySelector("span");
      if (isRolePerm && spanEl) spanEl.innerHTML = `Clicking <strong>Create User ID</strong> will open the <strong>Select Access Permissions</strong> popup so you can choose exact modules for this ${nextRole === "manager" ? "Manager" : "Viewer"} (Site 4).`;
    }
    if (typeof syncCreateUserRoleFieldsVisibility === "function") syncCreateUserRoleFieldsVisibility();
    return;
  }
  if (el.id === "kh-eu-role" && state.editingUser) {
    const nextRole = el.value || "renter";
    state.editingUser = { ...state.editingUser, name: document.getElementById("kh-eu-name")?.value ?? state.editingUser.name, email: document.getElementById("kh-eu-email")?.value ?? state.editingUser.email, password: document.getElementById("kh-eu-password")?.value ?? state.editingUser.password, role: nextRole, permissions: (nextRole === "viewer" || nextRole === "manager") ? normalizeRolePermissions(nextRole, state.editingUser.permissions, state.editingUser.allowedModules) : undefined };
    renderApp(); return;
  }
  const permModKey = el.getAttribute("data-perm-module");
  if (permModKey && state.pendingRolePermissionsModal) {
    state.pendingRolePermissionsModal.permissions = { ...(state.pendingRolePermissionsModal.permissions || {}), [permModKey]: Boolean(el.checked) };
    const cntEl = document.getElementById("kh-perm-modal-count");
    if (cntEl) cntEl.textContent = String(SITE4_PERMISSION_MODULES.filter((m) => Boolean(state.pendingRolePermissionsModal.permissions[m.key])).length);
    return;
  }
  const editPermModKey = el.getAttribute("data-edit-perm-module");
  if (editPermModKey && state.editingUser) {
    state.editingUser.permissions = { ...(state.editingUser.permissions || {}), [editPermModKey]: Boolean(el.checked) };
    const cntEl = document.getElementById("kh-eu-perm-count");
    if (cntEl) cntEl.textContent = String(SITE4_PERMISSION_MODULES.filter((m) => Boolean(state.editingUser.permissions[m.key])).length);
    return;
  }
  if (el.id === "kh-edit-prop-select") { state.editPropSelectedId = el.value; renderApp(); return; }
  if (el.id === "kh-del-prop-select") { state.deletePropId = el.value; state.confirmDeleteType = null; renderApp(); return; }
  if (el.id === "kh-del-flat-select") { state.deleteFlatId = el.value; state.confirmDeleteType = null; renderApp(); return; }
  const meterUpload = el.getAttribute("data-meter-upload");
  if (meterUpload && el.files?.[0] && state.calcDraft && !isCalcDraftReadOnlyLocked()) {
    const file = el.files[0], flat = state.workspace.flats.find((f) => f.id === state.selectedFlatId);
    const slotKey = meterUpload === "elec" || meterUpload === "electricity" ? "elec" : meterUpload === "png" ? "png" : "water";
    const prevFileId = String(state.calcDraft[`${slotKey}PhotoFileId`] || extractGoogleDriveFileId(state.calcDraft[`${slotKey}PhotoDriveLink`] || state.calcDraft[`${slotKey}Photo`]) || "");
    state.calcDraft.uploadingSlot = slotKey; renderApp();
    showToast(`Uploading ${slotKey.toUpperCase()} meter photo...`);
    try {
      const uploaded = await uploadPhotoToGoogleDrive({ file, category: `${slotKey}_meter_proof`, label: `${flat?.flatName || "Flat"}_${state.calcDraft.billingMonthKey || getISTMonthKey()}_${slotKey}_meter` });
      if (!uploaded.ok) { showToast(uploaded.error || "Meter photo upload failed."); return; }
      const dUrl = uploaded.directUrl || uploaded.fileUrl, fUrl = uploaded.fileUrl || dUrl, fId = uploaded.fileId || extractGoogleDriveFileId(fUrl);
      state.calcDraft[`${slotKey}Photo`] = dUrl; state.calcDraft[`${slotKey}PhotoDriveLink`] = fUrl; state.calcDraft[`${slotKey}PhotoFileId`] = fId; state.calcDraft[`${slotKey}PhotoFile`] = null;
      markCalcFieldTouched(`${slotKey}Photo`);
      if (prevFileId && prevFileId !== fId) deletePhotoFromGoogleDrive({ fileId: prevFileId }).catch(() => {});
      showToast("Sub-Meter photo uploaded successfully.");
    } catch (err) { showToast(err instanceof Error ? err.message : "Meter photo upload failed."); }
    finally { if (state.calcDraft) state.calcDraft.uploadingSlot = ""; renderApp(); }
    return;
  }
  if (el.getAttribute("data-payment-proof-upload") && el.files?.[0] && state.calcDraft && !isCalcDraftReadOnlyLocked()) {
    const file = el.files[0], flat = state.workspace.flats.find((f) => f.id === state.selectedFlatId);
    const prevProofFileId = String(state.calcDraft.paymentProofFileId || extractGoogleDriveFileId(state.calcDraft.paymentProofDriveLink || state.calcDraft.paymentProofUrl) || "");
    state.calcDraft.uploadingSlot = "paymentProof"; renderApp();
    showToast("Uploading payment proof...");
    try {
      const uploaded = await uploadPhotoToGoogleDrive({ file, category: "payment_proof", label: `${flat?.flatName || "Flat"}_${state.calcDraft.billingMonthKey || getISTMonthKey()}_payment_proof` });
      if (!uploaded.ok) { showToast(uploaded.error || "Payment proof upload failed."); return; }
      const dUrl = uploaded.directUrl || uploaded.fileUrl, fUrl = uploaded.fileUrl || dUrl, fId = uploaded.fileId || extractGoogleDriveFileId(fUrl);
      state.calcDraft.paymentProofUrl = dUrl; state.calcDraft.paymentProofDriveLink = fUrl; state.calcDraft.paymentProofFileId = fId;
      markCalcFieldTouched("paymentProofUrl");
      if (prevProofFileId && prevProofFileId !== fId) deletePhotoFromGoogleDrive({ fileId: prevProofFileId }).catch(() => {});
      showToast("Payment proof uploaded successfully.");
    } catch (err) { showToast(err instanceof Error ? err.message : "Payment proof upload failed."); }
    finally { if (state.calcDraft) state.calcDraft.uploadingSlot = ""; renderApp(); }
    return;
  }
  const docUpload = el.getAttribute("data-doc-upload");
  if (docUpload && el.files?.[0] && state.profileDraft) {
    const file = el.files[0], flat = state.workspace.flats.find((f) => f.id === state.selectedFlatId), prop = flat ? state.workspace.properties.find((p) => p.id === flat.propertyId) : null;
    if (getRenterProfileAccessState(flat).fieldsDisabled) { el.value = ""; return; }
    const urlField = docUpload === "aadhaarFront" || docUpload === "aadhaarFrontUrl" ? "aadhaarFrontUrl" : docUpload === "aadhaarBack" || docUpload === "aadhaarBackUrl" ? "aadhaarBackUrl" : "renterPhotoUrl";
    const fileField = urlField === "aadhaarFrontUrl" ? "aadhaarFrontFile" : urlField === "aadhaarBackUrl" ? "aadhaarBackFile" : "renterPhotoFile";
    const slotName = urlField === "aadhaarFrontUrl" ? "aadhaarFront" : urlField === "aadhaarBackUrl" ? "aadhaarBack" : "renterPhoto";
    showToast("Uploading KYC document...");
    try {
      const uidPart = normalizeUniqueId(flat?.uniqueId || flat?.renterId || "") || flat?.flatName || "Renter";
      const uploaded = await uploadPhotoToGoogleDrive({ file, category: slotName, label: `${uidPart}_${slotName}` });
      if (!uploaded.ok) { showToast(uploaded.error || "KYC photo upload failed."); return; }
      const driveUrl = uploaded.directUrl || uploaded.fileUrl;
      state.profileDraft[urlField] = driveUrl; state.profileDraft[fileField] = null; renderApp();
      if (flat) {
        const d = state.profileDraft;
        const updatedFlat = { ...flat, renterName: d.renterName, mobileNumber: d.mobileNumber, altMobileNumber: d.altMobileNumber, aadhaarNumber: d.aadhaarNumber, address: d.address, rentPaymentMode: d.rentPaymentMode, totalFamilyMembers: d.totalFamilyMembers, familyMembers: d.familyMembers, renterStatus: d.renterStatus, joinDate: d.joinDate, endDate: d.endDate, [urlField]: driveUrl };
        const uploadActiveHistId = resolveActiveHistoryRecordIdForFlat(state.workspace.renterHistory, updatedFlat, Date.now());
        const updatedFlatWithStay = { ...updatedFlat, activeHistoryId: uploadActiveHistId };
        await submitFormDataToAppsScript(buildRenterFormData({ flat: updatedFlatWithStay, prop, isNewAssignment: false, recordId: uploadActiveHistId }));
        await syncRenterDocumentUrlsToFirestore({ flatId: updatedFlat.id, flatName: updatedFlat.flatName, propertyId: updatedFlat.propertyId, uniqueId: updatedFlat.uniqueId || updatedFlat.renterId || "", renterId: updatedFlat.renterId || updatedFlat.uniqueId || "", renterName: updatedFlat.renterName || "", changes: { [urlField]: driveUrl }, driveFileIds: uploaded.fileId ? { [urlField]: uploaded.fileId } : {} }, prop?.name || "");
        const nextHistUpload = (state.workspace.renterHistory || []).map((h) => (h && h.id === uploadActiveHistId ? { ...h, [urlField]: driveUrl } : h));
        state.workspace = { ...state.workspace, flats: state.workspace.flats.map((f) => (f.id === flat.id ? updatedFlatWithStay : f)), renterHistory: nextHistUpload };
        saveWorkspaceSessionCache(state.workspace);
        state.lastSheetSyncMs = Date.now();
        showToast("KYC document uploaded & saved successfully."); renderApp();
      }
    } catch (err) { showToast(err instanceof Error ? err.message : "Document upload failed."); }
    return;
  }
  const rhDocUpload = el.getAttribute("data-rh-doc-upload");
  if (rhDocUpload && el.files?.[0] && state.rhEditingDraft) {
    const file = el.files[0], urlField = rhDocUpload === "aadhaarFront" ? "aadhaarFrontUrl" : rhDocUpload === "aadhaarBack" ? "aadhaarBackUrl" : "renterPhotoUrl";
    const uidPart = normalizeUniqueId(state.rhEditingDraft.uniqueId || state.rhEditingDraft.renterId || "") || state.rhEditingDraft.flatName || "RenterHistory";
    state.rhDocUploadingSlot = rhDocUpload; renderApp();
    showToast("Uploading document...");
    try {
      const uploaded = await uploadPhotoToGoogleDrive({ file, category: rhDocUpload, label: `${uidPart}_${rhDocUpload}` });
      if (!uploaded.ok) { showToast(uploaded.error || "Document upload failed."); return; }
      if (state.rhEditingDraft) state.rhEditingDraft[urlField] = uploaded.directUrl || uploaded.fileUrl;
      showToast("Document uploaded. Click Save Changes to persist.");
    } catch (err) { showToast(err instanceof Error ? err.message : "Document upload failed."); }
    finally { state.rhDocUploadingSlot = ""; renderApp(); }
    return;
  }
  if (el.id === "kh-land-bill-mode") {
    if (!state.landFd.billDraft) state.landFd.billDraft = createDefaultLandBillDraft("");
    state.landFd.billDraft.paymentMode = el.value || "Cash";
    return;
  }
  if (el.id === "kh-land-bill-status") {
    if (!state.landFd.billDraft) state.landFd.billDraft = createDefaultLandBillDraft("");
    state.landFd.billDraft.paymentStatus = el.value || "Paid";
    const plot = (state.landFd.plots || []).find((p) => p.id === state.landFd.selectedPlotId);
    const bat = plot?.currentBataidar;
    const paidInput = document.getElementById("kh-land-bill-paid");
    if (el.value === "Unpaid") {
      state.landFd.billDraft.amountPaid = "0";
      if (paidInput && "value" in paidInput) paidInput.value = "0";
    } else if (el.value === "Paid" && plot && bat && (!String(state.landFd.billDraft.amountPaid || "").trim() || Number(state.landFd.billDraft.amountPaid) === 0)) {
      const fullAmt = roundMoney2((Number(plot.areaDecimal) || 0) * (Number(bat.ratePerDecimal) || 0));
      state.landFd.billDraft.amountPaid = fullAmt > 0 ? String(fullAmt) : "0";
      if (paidInput && "value" in paidInput) paidInput.value = state.landFd.billDraft.amountPaid;
    }
    const previewEl = document.getElementById("kh-land-bill-live-preview");
    if (plot && bat && previewEl && typeof renderLandLiveBillBalancePreviewHtml === "function") {
      previewEl.innerHTML = renderLandLiveBillBalancePreviewHtml(plot.areaDecimal, bat.ratePerDecimal, state.landFd.billDraft);
    }
    return;
  }
  if (el.id === "kh-land-re-mode") {
    if (!state.landFd.receiptEditDraft) state.landFd.receiptEditDraft = {};
    state.landFd.receiptEditDraft.paymentMode = el.value || "Cash";
    return;
  }
  if (el.id === "kh-land-re-status") {
    if (!state.landFd.receiptEditDraft) state.landFd.receiptEditDraft = {};
    state.landFd.receiptEditDraft.paymentStatus = el.value || "Paid";
    if (el.value === "Unpaid") {
      state.landFd.receiptEditDraft.amountPaid = "0";
      const rePaid = document.getElementById("kh-land-re-paid");
      if (rePaid && "value" in rePaid) rePaid.value = "0";
    }
    return;
  }
  if (el.id === "kh-fd-source-place") { state.landFd.fdDraft.sourcePlace = el.value || ""; return; }
  if (el.id === "kh-fd-category") {
    const fdDraft = state.landFd.fdDraft;
    fdDraft.utilizationCategory = el.value || "Saving / Fixed Deposit (FD)"; fdDraft.maturityManual = false;
    const nextMat = isSavingFdCategory(fdDraft.utilizationCategory) ? computeFdMaturityAmount(fdDraft.initialAmount, fdDraft.interestRate, fdDraft.tenureYears) : roundMoney2(fdDraft.initialAmount);
    fdDraft.projectedMaturity = nextMat > 0 ? String(nextMat) : "";
    renderApp(); return;
  }
  if (el.id === "kh-fd-history-place") { state.landFd.historyPlaceFilter = el.value || "all"; renderApp(); return; }
  if (el.id === "kh-fd-tds-threshold") { state.landFd.tdsThreshold = Number(el.value) || 40000; renderApp(); return; }
});

document.addEventListener("submit", async (e) => {
  const form = e.target;
  if (!(form instanceof HTMLFormElement)) return;
  e.preventDefault();
  const activeSubmitBtn = e.submitter instanceof HTMLElement ? e.submitter : form.querySelector('button[type="submit"], button:not([type="button"])');
  if (activeSubmitBtn && activeSubmitBtn.getAttribute("data-kh-loading") === "true") return;
  const stopSubmitLoading = activeSubmitBtn ? startButtonLoading(activeSubmitBtn) : () => {};
  try {
    if (form.id === "kh-ap-notif-form") {
      if (state.adminPanel.notifPublishing) return;
      const title = String(document.getElementById("kh-ap-notif-title")?.value || "").trim();
      const message = String(document.getElementById("kh-ap-notif-msg")?.value || "").trim();
      const targetVal = String(document.getElementById("kh-ap-notif-target")?.value || "all_active");
      const priority = String(document.getElementById("kh-ap-notif-priority")?.value || "normal");
      const expireDays = Number(document.getElementById("kh-ap-notif-expire")?.value || 0);
      if (!title || !message) { showToast("Please enter both a notification title and message."); return; }
      state.adminPanel.notifPublishing = true; renderApp();
      try {
        const meta = resolveAdminTargetMeta(targetVal, state.workspace.properties, state.workspace.flats);
        const saved = await createFirebaseNotification({ type: "broadcast", title, message, targetScope: meta.targetScope, targetLabel: meta.targetLabel, audienceGroup: meta.audienceGroup || "all", targetUserId: meta.targetUserId || "", priority, expireDays, scheduleDate: getISTDateString() });
        state.adminPanel.notifDraft = { title: "", message: "", target: "all_active", priority: "normal", expireDays: 0 };
        state.adminPanel.notifications = [saved, ...(state.adminPanel.notifications || []).filter((x) => x.id !== saved.id)];
        showToast("Broadcast notification published successfully.");
      } finally { state.adminPanel.notifPublishing = false; renderApp(); }
      return;
    }
    if (form.id === "kh-ap-reminder-form") {
      if (state.adminPanel.reminderPublishing) return;
      const title = String(document.getElementById("kh-ap-rem-title")?.value || "").trim();
      const description = String(document.getElementById("kh-ap-rem-desc")?.value || "").trim();
      const targetVal = String(document.getElementById("kh-ap-rem-target")?.value || "all_active");
      const monthKey = String(document.getElementById("kh-ap-rem-month")?.value || getISTMonthKey()).trim();
      const scheduleDate = String(document.getElementById("kh-ap-rem-date")?.value || getISTDateString()).trim();
      const priority = String(document.getElementById("kh-ap-rem-priority")?.value || "normal");
      const expireDays = Number(document.getElementById("kh-ap-rem-expire")?.value || 0);
      if (!title || !description) { showToast("Please enter both a reminder title and description."); return; }
      state.adminPanel.reminderPublishing = true; renderApp();
      try {
        const meta = resolveAdminTargetMeta(targetVal, state.workspace.properties, state.workspace.flats);
        const saved = await createFirebaseNotification({ type: "reminder", title, message: description, targetScope: meta.targetScope, targetLabel: meta.targetLabel, audienceGroup: meta.audienceGroup || "all", targetUserId: meta.targetUserId || "", priority, expireDays, monthKey, scheduleDate });
        state.adminPanel.reminderDraft = { title: "", description: "", target: "all_active", priority: "normal", expireDays: 0, monthKey, scheduleDate };
        state.adminPanel.notifications = [saved, ...(state.adminPanel.notifications || []).filter((x) => x.id !== saved.id)];
        showToast(`Monthly reminder published (${resolveNotificationRuntimeStatus(saved)}).`);
      } finally { state.adminPanel.reminderPublishing = false; renderApp(); }
      return;
    }
    if (form.id === "kh-ap-notif-edit-form" && state.adminPanel.notifEditModal) {
      const em = state.adminPanel.notifEditModal;
      const title = String(document.getElementById("kh-ap-edit-notif-title")?.value || "").trim();
      const message = String(document.getElementById("kh-ap-edit-notif-msg")?.value || "").trim();
      const targetVal = String(document.getElementById("kh-ap-edit-notif-target")?.value || em.targetScope || "all_active");
      const priority = String(document.getElementById("kh-ap-edit-notif-priority")?.value || "normal");
      if (!title || !message) { showToast("Title and message are required."); return; }
      em.submitting = true; renderApp();
      try {
        const meta = resolveAdminTargetMeta(targetVal, state.workspace.properties, state.workspace.flats);
        const updates = { title, message, targetScope: meta.targetScope, targetLabel: meta.targetLabel, audienceGroup: meta.audienceGroup || "all", targetUserId: meta.targetUserId || "", priority, edited: true, editedAtMs: Date.now() };
        await updateFirebaseNotification(em.id, updates);
        state.adminPanel.notifications = (state.adminPanel.notifications || []).map((x) => x.id === em.id ? { ...x, ...updates } : x);
        state.adminPanel.notifEditModal = null; showToast("Notification updated successfully.");
      } finally { if (state.adminPanel.notifEditModal) state.adminPanel.notifEditModal.submitting = false; renderApp(); }
      return;
    }
    if (form.id === "kh-mv-reject-form" && state.adminPanel.mediaRejectModal) {
      const rm = state.adminPanel.mediaRejectModal, cleanReason = String(document.getElementById("kh-mv-reject-reason")?.value ?? rm.reason ?? "").trim();
      if (!cleanReason) { rm.error = "Please enter a rejection reason."; renderApp(); return; }
      rm.reason = cleanReason; rm.error = ""; rm.submitting = true; renderApp();
      try {
        const ap = state.adminPanel, match = buildActiveRenterVerificationCards(state.workspace.flats, state.workspace.properties, ap.mediaRenterDocs || [], (ap.mediaGlobalByMonth || {})[rm.monthKey], rm.monthKey, "", { users: state.users, statusFilter: "all" }).find((c) => c.renter.uniqueId === rm.uniqueId);
        if (match) {
          const { prevFileId, updatedDoc } = applySlotRejectWithReason(match.doc, rm.category, cleanReason, state.session?.name || "Admin", Date.now());
          if (prevFileId) await deleteMediaFileFromGoogleDriveDirect(prevFileId).catch(() => {});
          ap.mediaRenterDocs = [updatedDoc, ...(ap.mediaRenterDocs || []).filter((d) => d.id !== updatedDoc.id)];
          await saveFirebaseMediaRenterDoc(updatedDoc);
          const histMatch = (ap.mediaHistoryPhotos || []).find((h) => h.id === buildHistoryDocId(rm.uniqueId, rm.category, rm.monthKey) || (prevFileId && h.fileId === prevFileId));
          if (histMatch) { ap.mediaHistoryPhotos = (ap.mediaHistoryPhotos || []).filter((h) => h.id !== histMatch.id); await deleteFirebaseMediaHistoryPhoto({ ...histMatch, fileId: "" }).catch(() => {}); }
        }
        state.adminPanel.mediaRejectModal = null;
        showToast(`Photo rejected ("${cleanReason}").`);
      } finally { if (state.adminPanel.mediaRejectModal) state.adminPanel.mediaRejectModal.submitting = false; renderApp(); }
      return;
    }
    if (form.id === "kh-ap-utr-reject-form" && state.adminPanel.utrRejectModal) {
      const rm = state.adminPanel.utrRejectModal, cleanReason = String(document.getElementById("kh-ap-utr-reject-reason")?.value ?? rm.reason ?? "").trim();
      if (!cleanReason) { rm.reason = ""; rm.error = "Please enter a rejection reason."; renderApp(); document.getElementById("kh-ap-utr-reject-reason")?.focus(); return; }
      const reviewer = state.session?.name || "Admin";
      rm.reason = cleanReason; rm.error = ""; rm.submitting = true; renderApp();
      try {
        const existingItem = (state.adminPanel.utrPayments || []).find((x) => x.id === rm.paymentId);
        const rejectedPayload = { ...(existingItem || { id: rm.paymentId, renterName: rm.renterName, utrNumber: rm.utrNumber, amount: rm.amount }), status: "Rejected", rejectionReason: cleanReason, verifiedBy: reviewer, rejectedAtMs: Date.now() };
        await saveFirebaseUtrPayment(rejectedPayload);
        await callAppsScript("reject_utr_payment", { paymentId: rm.paymentId, rejectionReason: cleanReason, verifiedBy: reviewer, reviewedBy: reviewer }).catch(() => {});
        state.adminPanel.utrFirebaseRows = [rejectedPayload, ...(state.adminPanel.utrFirebaseRows || []).filter((x) => x.id !== rm.paymentId)];
        state.adminPanel.utrPayments = (state.adminPanel.utrPayments || []).map((x) => x.id === rm.paymentId ? rejectedPayload : x);
        state.adminPanel.utrRejectModal = null; showToast(`UTR ${rm.utrNumber || rm.paymentId} marked Rejected.`);
      } finally { if (state.adminPanel.utrRejectModal) state.adminPanel.utrRejectModal.submitting = false; renderApp(); }
      return;
    }
    if (form.id === "kh-ap-utr-form") {
      const selectedUid = String(document.getElementById("kh-ap-utr-renter-select")?.value || "").trim().toUpperCase();
      const paymentMode = String(document.getElementById("kh-ap-utr-mode")?.value || "UPI").trim();
      const amount = Number(document.getElementById("kh-ap-utr-amount")?.value || 0);
      const utrNumber = String(document.getElementById("kh-ap-utr-number")?.value || "").trim();
      const paymentDate = String(document.getElementById("kh-ap-utr-date")?.value || getISTDateString()).trim();
      const billingMonth = String(document.getElementById("kh-ap-utr-month")?.value || "").trim();
      const noteOrUrl = String(document.getElementById("kh-ap-utr-note")?.value || "").trim();
      if (!selectedUid || !utrNumber || amount <= 0) { showToast("Please select an active registered renter and enter UTR/Ref and amount."); return; }
      const activeUser = getActiveRegisteredRenterUsers(state.users).find((u) => String(u.uniqueId || u.userId || "").trim().toUpperCase() === selectedUid);
      const flatMatch = (state.workspace.flats || []).find((f) => String(f.id) === String(activeUser?.flatId || "") || String(f.uniqueId || f.renterId || "").trim().toUpperCase() === selectedUid);
      const propMatch = flatMatch ? (state.workspace.properties || []).find((p) => p.id === flatMatch.propertyId) : (state.workspace.properties || []).find((p) => p.id === activeUser?.propertyId);
      const isUrl = /^https?:\/\//i.test(noteOrUrl);
      const rowPayload = buildSheetRowPayloadNoJson({ id: `utr_${Date.now()}`, uniqueId: selectedUid, propertyId: propMatch?.id || activeUser?.propertyId || "", propertyName: propMatch?.name || activeUser?.assignedProperty || "General", flatId: flatMatch?.id || activeUser?.flatId || "", flatName: flatMatch?.flatName || activeUser?.assignedFlat || "Unit", renterName: String(activeUser?.name || activeUser?.email || selectedUid), amount: roundMoney(amount), utrNumber, billingMonth, paymentDate, paymentMode, proofUrl: state.adminPanel.utrDraftProofUrl || (isUrl ? noteOrUrl : ""), proofFileId: state.adminPanel.utrDraftProofFileId || (isUrl ? extractGoogleDriveFileId(noteOrUrl) : ""), status: "Pending", notes: isUrl ? "" : noteOrUrl, submittedBy: state.session?.name || "Admin", createdAtMs: Date.now() });
      const savedUtr = await saveFirebaseUtrPayment(rowPayload);
      await callAppsScript("submit_utr_payment", { payment: savedUtr }).catch(() => {});
      state.adminPanel.utrFirebaseRows = [savedUtr, ...(state.adminPanel.utrFirebaseRows || []).filter((x) => x.id !== savedUtr.id)];
      state.adminPanel.utrPayments = [savedUtr, ...(state.adminPanel.utrPayments || []).filter((x) => x.id !== savedUtr.id)];
      state.adminPanel.utrDraftProofUrl = ""; state.adminPanel.utrDraftProofFileId = ""; state.adminPanel.utrDraftProofName = ""; state.adminPanel.utrCreateOpen = false;
      renderApp(); showToast(`UTR payment logged (${paymentMode} · ₹${formatINR(amount)}) and synced live.`);
      return;
    }
    if (form.id === "kh-ap-ticket-form") {
      const title = String(document.getElementById("kh-ap-tkt-title")?.value || "").trim(), selectedUid = String(document.getElementById("kh-ap-tkt-renter-select")?.value || "").trim().toUpperCase(), category = String(document.getElementById("kh-ap-tkt-cat")?.value || "General").trim(), priority = String(document.getElementById("kh-ap-tkt-prio")?.value || "Normal").trim(), description = String(document.getElementById("kh-ap-tkt-desc")?.value || "").trim();
      if (!title || !selectedUid) { showToast("Please enter an issue title and select an active registered renter."); return; }
      const activeUser = getActiveRegisteredRenterUsers(state.users).find((u) => String(u.uniqueId || u.userId || "").trim().toUpperCase() === selectedUid);
      const flatMatch = (state.workspace.flats || []).find((f) => String(f.id) === String(activeUser?.flatId || "") || String(f.uniqueId || f.renterId || "").trim().toUpperCase() === selectedUid);
      const propMatch = flatMatch ? (state.workspace.properties || []).find((p) => p.id === flatMatch.propertyId) : (state.workspace.properties || []).find((p) => p.id === activeUser?.propertyId);
      const savedTicket = await saveFirebaseMaintenanceTicket({ id: `tkt_${Date.now()}`, uniqueId: selectedUid, propertyId: propMatch?.id || activeUser?.propertyId || "", propertyName: propMatch?.name || activeUser?.assignedProperty || "General", flatId: flatMatch?.id || activeUser?.flatId || "", flatName: flatMatch?.flatName || activeUser?.assignedFlat || "Unit", renterName: String(activeUser?.name || activeUser?.email || selectedUid), category, title, description, priority, status: "Pending", photoUrl: state.adminPanel.ticketDraftPhotoUrl || "", photoFileId: state.adminPanel.ticketDraftPhotoFileId || "", assignedManagerId: "", assignedManagerName: "", resolutionNotes: "", repairCost: 0, paidBy: "Owner", expenseId: "", createdDate: getISTDateString(), createdAtMs: Date.now(), updatedBy: state.session?.name || "Admin" });
      state.adminPanel.tickets = [savedTicket, ...(state.adminPanel.tickets || []).filter((t) => t.id !== savedTicket.id)];
      state.adminPanel.ticketDraftPhotoUrl = ""; state.adminPanel.ticketDraftPhotoFileId = ""; state.adminPanel.ticketDraftPhotoName = ""; state.adminPanel.ticketCreateOpen = false;
      renderApp(); showToast("Maintenance ticket created & synced successfully.");
      return;
    }
    if (form.id === "kh-ap-ticket-resolve-form" && state.adminPanel.ticketResolveModal) {
      const rm = state.adminPanel.ticketResolveModal, notes = String(document.getElementById("kh-ap-tkt-res-notes")?.value || "").trim(), cost = roundMoney(Number(document.getElementById("kh-ap-tkt-res-cost")?.value || 0)), paidBy = String(document.getElementById("kh-ap-tkt-res-paidby")?.value || "Owner") === "Tenant" ? "Tenant" : "Owner";
      if (!notes) { showToast("Please enter resolution notes before marking resolved."); return; }
      rm.submitting = true; renderApp();
      try {
        const ticket = (state.adminPanel.tickets || []).find((t) => t.id === rm.ticketId);
        if (ticket) {
          let expenseId = ticket.expenseId || "";
          if (paidBy === "Owner" && cost > 0) {
            const expPayload = await saveFirebaseMaintenanceExpense({ id: expenseId || `mexp_${ticket.id}`, ticketId: ticket.id, title: `Repair: ${ticket.title || "Maintenance"}`, category: ticket.category || "Maintenance", propertyId: ticket.propertyId || "", propertyName: ticket.propertyName || "", flatId: ticket.flatId || "", flatName: ticket.flatName || "", renterName: ticket.renterName || "", uniqueId: ticket.uniqueId || "", amount: cost, paidBy: "Owner", notes, date: getISTDateString(), createdBy: state.session?.name || "Admin" });
            expenseId = expPayload.id; state.adminPanel.maintenanceExpenses = [expPayload, ...(state.adminPanel.maintenanceExpenses || []).filter((e) => e.id !== expPayload.id)];
          } else if (expenseId) { state.adminPanel.maintenanceExpenses = (state.adminPanel.maintenanceExpenses || []).filter((e) => e.id !== expenseId); expenseId = ""; }
          const resolvedTicket = { ...ticket, status: "Resolved", resolutionNotes: notes, repairCost: cost, paidBy, expenseId, resolvedAt: getISTIsoTimestamp(), resolvedAtMs: Date.now(), resolvedBy: state.session?.name || "Admin", updatedBy: state.session?.name || "Admin" };
          await saveFirebaseMaintenanceTicket(resolvedTicket);
          state.adminPanel.tickets = (state.adminPanel.tickets || []).map((t) => t.id === resolvedTicket.id ? resolvedTicket : t);
          showToast(paidBy === "Owner" && cost > 0 ? `Ticket resolved! ₹${formatINR(cost)} owner repair cost logged to Expenses & Loss.` : "Ticket marked Resolved successfully.");
        }
        state.adminPanel.ticketResolveModal = null;
      } finally { if (state.adminPanel.ticketResolveModal) state.adminPanel.ticketResolveModal.submitting = false; renderApp(); }
      return;
    }
    if (form.id === "kh-ap-contact-form") {
      const scopeKey = String(document.getElementById("kh-ap-contact-scope")?.value || "all").trim() || "all";
      const nameEl = document.getElementById("kh-ap-contact-name");
      const phoneEl = document.getElementById("kh-ap-contact-phone");
      const emailEl = document.getElementById("kh-ap-contact-email");
      const phone2El = document.getElementById("kh-ap-contact-phone2");
      const addressEl = document.getElementById("kh-ap-contact-address");
      const name = String(nameEl?.value || "").trim();
      const primaryPhoneCheck = validateIndianPhone(phoneEl?.value || "", { required: true, label: "Primary Phone" });
      const secondaryPhoneCheck = validateIndianPhone(phone2El?.value || "", { required: false, label: "Secondary / Emergency Phone" });
      const email = String(emailEl?.value || "").trim();
      const address = String(addressEl?.value || "").trim();
      if (!primaryPhoneCheck.valid) { phoneEl?.focus(); showToast(primaryPhoneCheck.error); return; }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { emailEl?.focus(); showToast("Please enter a valid Support Email address."); return; }
      if (!secondaryPhoneCheck.valid) { phone2El?.focus(); showToast(secondaryPhoneCheck.error); return; }
      const propMatch = scopeKey.startsWith("prop:") ? state.workspace.properties.find((p) => p.id === scopeKey.slice(5)) : null;
      const rowPayload = buildSheetRowPayloadNoJson({ scopeKey, scopeLabel: propMatch ? propMatch.name : "All Properties", name, phone: primaryPhoneCheck.formattedStorage, email, secondaryPhone: secondaryPhoneCheck.formattedStorage, address, updatedBy: state.session?.name || "Admin" });
      state.adminPanel.contactSaving = true; renderApp();
      try {
        const idx = (state.adminPanel.contactSettings || []).findIndex((c) => String(c.scopeKey || "all").trim().toLowerCase() === scopeKey.toLowerCase());
        if (idx >= 0) state.adminPanel.contactSettings[idx] = rowPayload; else state.adminPanel.contactSettings.push(rowPayload);
        saveLocalFallback(STORAGE_KEYS.LOCAL_CONTACT_SETTINGS, state.adminPanel.contactSettings); syncContactDraftForScope(scopeKey);
        const res = await callAppsScript("save_contact_settings", { contact: rowPayload });
        if (res.ok) {
          const returnedList = extractContactSettingsArray(res.data);
          if (returnedList.length > 0) { state.adminPanel.contactSettings = returnedList; saveLocalFallback(STORAGE_KEYS.LOCAL_CONTACT_SETTINGS, returnedList); syncContactDraftForScope(scopeKey); }
          showToast("Contact information saved successfully.");
        } else showToast(res.error || "Saved locally. Please try syncing again.");
      } finally { state.adminPanel.contactSaving = false; renderApp(); }
      return;
    }
    if (form.id === "kh-calc-form" && state.calcDraft && state.selectedFlatId) {
      const flat = state.workspace.flats.find((f) => f.id === state.selectedFlatId), prop = flat ? state.workspace.properties.find((p) => p.id === flat.propertyId) : null;
      if (!flat || !prop) return;
      const isEditing = Boolean(state.editingBill);
      if (!isEditing && getRenterProfileAccessState(flat).isVacant) {
        showToast("This flat is currently Vacant. New receipts cannot be created — open History to edit an existing receipt.");
        return;
      }
      if (isCalcDraftReadOnlyLocked()) { showToast("This receipt is locked in view-only mode. Click Edit Receipt to unlock changes."); return; }
      if (state.calcDraft.uploadingSlot) { showToast("Please wait for the photo upload to finish."); return; }
      const d = state.calcDraft;
      form.querySelectorAll("[data-calc-field]").forEach((inp) => {
        if (inp.disabled || inp.readOnly) return;
        const field = inp.getAttribute("data-calc-field");
        if (!field || field === "billingMonthKey") return;
        if (String(d[field] ?? "") !== String(inp.value ?? "")) { d[field] = inp.value; markCalcFieldTouched(field); }
      });
      const originTab = state.editingBillOriginTab, submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      try {
        if (isEditing) {
          const origBill = getImmutableReceiptData(state.editingBill);
          const mergedRaw = mergeEditedBillRecord({ originalBill: origBill, draft: d, touchedFields: d.touchedFields || {} });
          const persistRes = await persistEditedBillToAppsScript(origBill, mergedRaw);
          const finalBillRecord = persistRes.bill;
          state.calcEditingBaseRent = false; state.calcBeforeEditBaseRent = null; state.calcElecRateEditable = false; state.calcPngRateEditable = false; state.calcWaterRateEditable = false;
          state.editingBill = null; state.editingBillOriginTab = null; state.calcDraft = null;
          state.workspace = { ...state.workspace, bills: upsertEditedBillInList(state.workspace.bills, origBill.id, finalBillRecord) };
          saveWorkspaceSessionCache(state.workspace);
          if (originTab === "history") state.flatActiveTab = "history";
          state.lastSheetSyncMs = Date.now(); renderApp(); showToast("Monthly bill updated & saved."); openReceiptModal(finalBillRecord);
          return;
        }
        const t = computeDraftTotals(d);
        const billRecord = createImmutableBillSnapshot({ id: `bill_${Date.now()}`, flatId: flat.id, propertyId: prop.id, propertyName: prop.name, flatName: flat.flatName, uniqueId: flat.uniqueId || flat.renterId || "", renterId: flat.renterId || flat.uniqueId || "VACANT", renterName: flat.renterName || "Vacant Unit", billingMonth: d.billingMonth || formatMonthLabel(d.billingMonthKey), billingMonthKey: d.billingMonthKey, billingDate: d.billingDate || getISTDateString(), baseRent: Number(d.baseRent) || 0, electricity: { prevReading: Number(d.elecPrev) || 0, currentReading: Number(d.elecCurr) || 0, units: t.electricity.units, ratePerUnit: Number(d.elecRate) || 0, additionalCharge: Number(d.elecAdd) || 0, charge: t.electricity.charge, photoUrl: d.elecPhoto || "", driveLink: d.elecPhotoDriveLink || d.elecPhoto || "" }, pngGas: { prevReading: Number(d.pngPrev) || 0, currentReading: Number(d.pngCurr) || 0, units: t.pngGas.units, ratePerUnit: Number(d.pngRate) || 0, additionalCharge: Number(d.pngAdd) || 0, charge: t.pngGas.charge, photoUrl: d.pngPhoto || "", driveLink: d.pngPhotoDriveLink || d.pngPhoto || "" }, water: { prevReading: Number(d.waterPrev) || 0, currentReading: Number(d.waterCurr) || 0, units: t.water.units, ratePerUnit: Number(d.waterRate) || 0, additionalCharge: Number(d.waterAdd) || 0, charge: t.water.charge, photoUrl: d.waterPhoto || "", driveLink: d.waterPhotoDriveLink || d.waterPhoto || "" }, paymentProofUrl: d.paymentProofUrl || "", paymentProofDriveLink: d.paymentProofDriveLink || d.paymentProofUrl || "", customChargeName: d.customChargeName || "", customChargeType: d.customChargeType || "add", customChargeAmount: Number(d.customChargeAmount) || 0, lateFeeAmount: Number(d.lateFeeAmount) || 0, netAdditional: t.netAdditional, carryForwardAmount: Math.abs(roundMoney(Number(d.carryAmount) || 0)), carryForwardType: d.carryType || "pending_due", grandTotalBilled: t.grandTotalBilled, totalAmountPaid: Math.max(0, roundMoney(Number(d.totalPaid) || 0)), paymentDate: String(d.paymentDate || "").trim(), paymentMode: String(d.paymentMode || "").trim(), installments: d.installments || [], closingBalance: t.closingBalance, status: t.status, notes: d.notes || "", upiId: prop.upiId, upiDisplayName: prop.upiDisplayName, ownerPhone: prop.ownerPhone, createdAtMs: Date.now(), locked: true });
        const updatedFlat = { ...flat, lastElectricityReading: Math.max(Number(flat.lastElectricityReading) || 0, billRecord.electricity.currentReading), lastPngReading: Math.max(Number(flat.lastPngReading) || 0, billRecord.pngGas.currentReading), lastWaterReading: Math.max(Number(flat.lastWaterReading) || 0, billRecord.water.currentReading), lastReadingMonth: billRecord.billingMonth };
        await submitFormDataToAppsScript(buildBillFormData({ bill: billRecord, flat: updatedFlat }));
        form.reset();
        if (state.monthPrevOverrides && billRecord.billingMonthKey) delete state.monthPrevOverrides[`${flat.id}__${billRecord.billingMonthKey}`];
        if (state.monthCalcOverrides && billRecord.billingMonthKey) delete state.monthCalcOverrides[`${flat.id}__${billRecord.billingMonthKey}`];
        state.calcEditingBaseRent = false; state.calcBeforeEditBaseRent = null; state.calcElecRateEditable = false; state.calcPngRateEditable = false; state.calcWaterRateEditable = false; state.editingBill = null; state.editingBillOriginTab = null; state.calcDraft = null;
        state.workspace = { ...state.workspace, flats: state.workspace.flats.map((f) => (f.id === flat.id ? updatedFlat : f)), bills: [billRecord, ...state.workspace.bills] };
        saveWorkspaceSessionCache(state.workspace);
        state.lastSheetSyncMs = Date.now(); renderApp(); showToast("Monthly bill saved. UPI receipt ready."); openReceiptModal(billRecord);
      } catch (err) { showToast(err instanceof Error ? err.message : "Failed to save bill."); }
      finally { if (submitBtn) submitBtn.disabled = false; }
      return;
    }
    if (form.id === "kh-add-prop-form") {
      const cleanName = (document.getElementById("kh-prop-name")?.value || "").trim().replace(/\s+/g, " ");
      if (!cleanName) return;
      if (hasDuplicatePropertyName(state.workspace.properties, cleanName)) { const err = document.getElementById("kh-add-prop-error"); if (err) err.innerHTML = `<div role="alert" data-testid="add-property-error" class="flex items-center gap-2.5 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3.5 py-2.5 text-xs font-bold text-rose-200">${esc(DUPLICATE_PROPERTY_ERROR)}</div>`; return; }
      const addPropPhoneEl = document.getElementById("kh-prop-phone"), addPropPhoneCheck = validateIndianPhone(addPropPhoneEl?.value || "", { required: false, label: "Owner Contact Phone" });
      if (!addPropPhoneCheck.valid) { addPropPhoneEl?.focus(); showToast(addPropPhoneCheck.error); return; }
      const prop = { id: `prop_${Date.now()}`, name: cleanName, address: (document.getElementById("kh-prop-addr")?.value || "").trim(), upiId: (document.getElementById("kh-prop-upi")?.value || "").trim(), upiDisplayName: normalizePropertyUpiDisplayName(document.getElementById("kh-prop-upiname")?.value), ownerPhone: addPropPhoneCheck.formattedStorage, createdAt: getISTDateString(), createdAtMs: Date.now() };
      const submitBtn = form.querySelector('button[type="submit"]'); if (submitBtn) submitBtn.disabled = true;
      try {
        await submitFormDataToAppsScript(buildPropertyFormData(prop));
        form.reset(); const errEl = document.getElementById("kh-add-prop-error"); if (errEl) errEl.innerHTML = "";
        state.selectedPropertyId = prop.id; saveLocalFallback(STORAGE_KEYS.SELECTED_PROPERTY_ID, prop.id);
        state.workspace = { ...state.workspace, properties: [...state.workspace.properties, prop] };
        saveWorkspaceSessionCache(state.workspace);
        state.lastSheetSyncMs = Date.now(); renderApp(); showToast(`Saved successfully — Property "${prop.name}" added.`);
      } catch (err) { showToast(err instanceof Error ? err.message : "Failed to save property."); }
      finally { if (submitBtn) submitBtn.disabled = false; }
      return;
    }
    if (form.id === "kh-edit-prop-form") {
      const pid = document.getElementById("kh-edit-prop-select")?.value, existing = state.workspace.properties.find((p) => p.id === pid), cleanName = (document.getElementById("kh-edit-prop-name")?.value || "").trim().replace(/\s+/g, " ");
      if (!existing || !cleanName) return;
      if (hasDuplicatePropertyName(state.workspace.properties, cleanName, existing.id)) { const err = document.getElementById("kh-edit-prop-error");
if (err) err.innerHTML = `<div role="alert" data-testid="edit-property-error" class="flex items-center gap-2.5 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3.5 py-2.5 text-xs font-bold text-rose-200">${esc(DUPLICATE_PROPERTY_ERROR)}</div>`;
return;
}
const editPropPhoneEl = document.getElementById("kh-edit-prop-phone");
const editPropPhoneCheck = validateIndianPhone(editPropPhoneEl?.value || "", { required: false, label: "Owner Phone" });
if (!editPropPhoneCheck.valid) {
if (editPropPhoneEl) editPropPhoneEl.focus();
showToast(editPropPhoneCheck.error);
return;
}
const updated = {
...existing,
name: cleanName,
address: (document.getElementById("kh-edit-prop-addr")?.value || "").trim(),
upiId: (document.getElementById("kh-edit-prop-upi")?.value || "").trim(),
upiDisplayName: normalizePropertyUpiDisplayName(document.getElementById("kh-edit-prop-upiname")?.value),
ownerPhone: editPropPhoneCheck.formattedStorage,
};
const submitBtn = form.querySelector('button[type="submit"]');
if (submitBtn) submitBtn.disabled = true;
try {
await submitFormDataToAppsScript(buildPropertyFormData(updated));
const errEl = document.getElementById("kh-edit-prop-error");
if (errEl) errEl.innerHTML = "";
state.editPropSelectedId = updated.id;
state.workspace = {
...state.workspace,
properties: state.workspace.properties.map((p) => (p.id === updated.id ? updated : p)),
};
saveWorkspaceSessionCache(state.workspace);
if (state.profileDraft) {
const draftFlat = state.workspace.flats.find((f) => f.id === state.profileDraft.flatId);
if (draftFlat && draftFlat.propertyId === updated.id) {
state.profileDraft.propAddress = updated.address || "";
state.profileDraft.propUpiId = updated.upiId || "";
state.profileDraft.propUpiName = updated.upiDisplayName || "";
state.profileDraft.propPhone = updated.ownerPhone || "";
}
}
state.lastSheetSyncMs = Date.now();
renderApp();
showToast(`Saved successfully — Property "${updated.name}" updated.`);
} catch (err) {
showToast(err instanceof Error ? err.message : "Failed to update property. Please try again.");
} finally {
if (submitBtn) submitBtn.disabled = false;
}
return;
}
// Add Flat (FormData + mode: 'no-cors')
if (form.id === "kh-add-flat-form") {
const pid = document.getElementById("kh-flat-prop")?.value;
const cleanName = (document.getElementById("kh-flat-name")?.value || "").trim().replace(/\s+/g, " ");
if (!pid || !cleanName) return;
if (hasDuplicateFlatName(state.workspace.flats, pid, cleanName)) {
const errEl = document.getElementById("kh-add-flat-error");
if (errEl) {
errEl.innerHTML = `<div role="alert" data-testid="add-flat-error" class="flex items-center gap-2.5 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3.5 py-2.5 text-xs font-bold text-rose-200">${esc(DUPLICATE_FLAT_ERROR)}</div>`;
}
showToast(DUPLICATE_FLAT_ERROR);
return;
}
const newFlat = {
id: `flat_${Date.now()}`,
propertyId: pid,
flatName: cleanName,
rentAmount: 0,
renterName: "",
renterId: "",
uniqueId: "",
aadhaarNumber: "",
mobileNumber: "",
altMobileNumber: "",
address: "",
rentPaymentMode: "Advance",
totalFamilyMembers: 0,
familyMembers: [],
renterStatus: "Vacant",
joinDate: "",
endDate: "",
renterPhotoUrl: "",
aadhaarFrontUrl: "",
aadhaarBackUrl: "",
pngNumber: "",
pngMeterNumber: "",
pngFixedRate: 0,
waterNumber: "",
waterMeterNumber: "",
waterFixedRate: 0,
electricityMeterNumber: "",
electricityFixedRate: 0,
bhk: { flatLocation: "", rooms: 0, kitchen: 0, bathroom: 0, hall: 0 },
checklist: { ceilingFans: 0, ledBulbsTubes: 0, geyserExhaust: 0, doorKeysHanded: 0, subMeterSealStatus: "Not Applicable", wallPaintAndTaps: "Fresh / Good Condition", remarks: "" },
lastElectricityReading: 0,
lastPngReading: 0,
lastWaterReading: 0,
lastReadingMonth: "",
};
const submitBtn = form.querySelector('button[type="submit"]');
if (submitBtn) submitBtn.disabled = true;
try {
await submitFormDataToAppsScript(buildFlatFormData(newFlat));
form.reset();
const errEl = document.getElementById("kh-add-flat-error");
if (errEl) errEl.innerHTML = "";
state.selectedPropertyId = pid;
state.workspace = {
...state.workspace,
flats: [...state.workspace.flats, newFlat],
};
saveWorkspaceSessionCache(state.workspace);
state.lastSheetSyncMs = Date.now();
renderApp();
showToast(`Saved successfully — Flat "${cleanName}" added.`);
} catch (err) {
showToast(err instanceof Error ? err.message : "Failed to save flat. Please try again.");
} finally {
if (submitBtn) submitBtn.disabled = false;
}
return;
}
// Add Renter (auto-generates sequential Unique ID in Code.gs on submit, or keeps Aadhaar-matched ID)
if (form.id === "kh-add-renter-form") {
const flatId = document.getElementById("kh-renter-flat")?.value;
const name = (document.getElementById("kh-renter-name")?.value || "").trim();
const rentInput = document.getElementById("kh-renter-rent");
const rentParsed = parseRequiredRentAmount(rentInput?.value);
if (!rentParsed.valid) {
if (rentInput) {
rentInput.classList.remove("border-white/20");
rentInput.classList.add("border-red-500", "ring-1", "ring-red-500/40");
rentInput.setAttribute("aria-invalid", "true");
rentInput.focus();
}
showToast(rentParsed.error);
return;
}
const elecRateInput = document.getElementById("kh-renter-elec-rate");
const elecRateParsed = parseRequiredElectricityRate(elecRateInput?.value);
if (!elecRateParsed.valid) {
if (elecRateInput) {
elecRateInput.classList.remove("border-white/20");
elecRateInput.classList.add("border-red-500", "ring-1", "ring-red-500/40");
elecRateInput.setAttribute("aria-invalid", "true");
elecRateInput.focus();
}
showToast(elecRateParsed.error);
return;
}
const aadhaarInputEl = document.getElementById("kh-renter-aadhaar");
const aadhaarValidation = validateOptionalAadhaar(aadhaarInputEl?.value || "");
if (!aadhaarValidation.valid) {
if (aadhaarInputEl) {
aadhaarInputEl.classList.remove("border-white/20");
aadhaarInputEl.classList.add("border-red-500", "ring-1", "ring-red-500/40");
aadhaarInputEl.setAttribute("aria-invalid", "true");
aadhaarInputEl.focus();
}
showToast(aadhaarValidation.error);
return;
}
const formattedAadhaar = aadhaarValidation.formatted;
if (aadhaarInputEl && aadhaarInputEl.value !== formattedAadhaar) {
aadhaarInputEl.value = formattedAadhaar;
}
const enteredUidRaw = String(document.getElementById("renter-unique-id")?.value || state.addRenterUniqueId || "").trim();
const isAadhaarMatched = Boolean(
state.uniqueIdStatus === "matched_aadhaar" &&
state.addRenterAadhaarMatched &&
aadhaarValidation.digits === state.addRenterAadhaarMatched.aadhaarDigits &&
enteredUidRaw.replace(/\s+/g, "").toUpperCase() === String(state.addRenterAadhaarMatched.uniqueId || "").trim().replace(/\s+/g, "").toUpperCase()
);
const matchedReturning = isAadhaarMatched ? state.addRenterAadhaarMatched : null;
const cleanedUid = isAadhaarMatched ? String(matchedReturning.uniqueId || "").trim() : "";
if (!flatId || !name || !canSubmitWithUniqueId({ uniqueId: cleanedUid, status: state.uniqueIdStatus, hasFlats: state.workspace.flats.some((f) => isFlatVacantForRenter(f)), isSubmitting: state.submittingRenter })) return;
state.submittingRenter = true;
updateUniqueIdUI();
try {
const targetFlat = state.workspace.flats.find((f) => f.id === flatId);
if (!targetFlat) return;
const prop = state.workspace.properties.find((p) => p.id === targetFlat.propertyId);
const archived = targetFlat.renterName
? {
id: `hist_${Date.now()}`,
flatId: targetFlat.id,
flatName: targetFlat.flatName,
propertyName: prop?.name || "",
renterId: targetFlat.renterId || targetFlat.uniqueId || "",
uniqueId: targetFlat.uniqueId || targetFlat.renterId || "",
renterName: targetFlat.renterName,
mobileNumber: targetFlat.mobileNumber,
altMobileNumber: targetFlat.altMobileNumber,
aadhaarNumber: targetFlat.aadhaarNumber,
address: targetFlat.address,
joinDate: targetFlat.joinDate,
endDate: getISTDateString(),
status: "Left",
shiftText: "",
openingDue: 0,
openingAdvance: 0,
due: 0,
advance: 0,
carriedForwardDue: 0,
carriedForwardAdvance: 0,
carriedForwardAmount: 0,
carriedForwardType: "",
rentPaymentMode: targetFlat.rentPaymentMode,
totalFamilyMembers: targetFlat.totalFamilyMembers,
renterPhotoUrl: targetFlat.renterPhotoUrl,
aadhaarFrontUrl: targetFlat.aadhaarFrontUrl,
aadhaarBackUrl: targetFlat.aadhaarBackUrl,
rentAmount: targetFlat.rentAmount,
electricityMeterNumber: targetFlat.electricityMeterNumber,
pngMeterNumber: targetFlat.pngMeterNumber,
waterMeterNumber: targetFlat.waterMeterNumber,
}
: null;
const nowAssignMs = Date.now();
const baseAssignedFlat = buildAssignedFlatWithRent(targetFlat, {
renterName: name,
uniqueId: cleanedUid,
rentAmount: rentParsed.value,
aadhaarNumber: formattedAadhaar,
address: matchedReturning?.address || "",
joinDate: document.getElementById("kh-renter-join")?.value || getISTDateString(),
rentPaymentMode: document.getElementById("kh-renter-mode")?.value || "Advance",
electricityFixedRate: elecRateParsed.value,
pngFixedRate: parseOptionalRateAmount(document.getElementById("kh-renter-png-rate")?.value),
waterFixedRate: parseOptionalRateAmount(document.getElementById("kh-renter-water-rate")?.value),
}, nowAssignMs);
const draftFlat = matchedReturning
? {
...baseAssignedFlat,
mobileNumber: matchedReturning.mobileNumber || "",
altMobileNumber: matchedReturning.altMobileNumber || "",
renterPhotoUrl: matchedReturning.renterPhotoUrl || "",
aadhaarFrontUrl: matchedReturning.aadhaarFrontUrl || "",
aadhaarBackUrl: matchedReturning.aadhaarBackUrl || "",
}
: baseAssignedFlat;
const proposedStayId = isAadhaarMatched
  ? buildUniqueHistoryRecordId(state.workspace.renterHistory, `hist_${flatId}_${cleanedUid}_${nowAssignMs}`, nowAssignMs)
  : "";
const scriptRes = await callAppsScript("add_renter", {
autoGenerateUniqueId: !isAadhaarMatched,
allowExistingUniqueId: isAadhaarMatched,
isReactivation: isAadhaarMatched,
activeHistoryId: proposedStayId,
uniqueId: cleanedUid,
aadhaarNumber: formattedAadhaar,
propertyName: prop?.name || "",
archivedHistory: archived,
flat: proposedStayId ? { ...draftFlat, activeHistoryId: proposedStayId } : draftFlat,
});
if (!scriptRes.ok) {
throw new Error(scriptRes.error || "Failed to save renter. Please try again.");
}
const rawReturnedUid = scriptRes.data?.uniqueId ?? scriptRes.raw?.uniqueId ?? cleanedUid;
const assignedUid = normalizeUniqueId(rawReturnedUid) || String(rawReturnedUid || "").trim();
if (!assignedUid) {
throw new Error("Unable to generate a Unique ID. Please try again.");
}
const newActiveHistoryId = isAadhaarMatched
  ? proposedStayId || buildUniqueHistoryRecordId(state.workspace.renterHistory, `hist_${flatId}_${assignedUid}_${nowAssignMs}`, nowAssignMs)
  : buildUniqueHistoryRecordId(state.workspace.renterHistory, `hist_${flatId}_${assignedUid}`, nowAssignMs);
const updatedFlat = {
...draftFlat,
uniqueId: assignedUid,
renterId: assignedUid,
activeHistoryId: newActiveHistoryId,
};
const initRentSchedule = recordForwardRentChange([], updatedFlat, rentParsed.value, updatedFlat.joinDate || getISTDateString(), nowAssignMs);
updatedFlat.rentHistory = initRentSchedule;
saveFlatRentSchedule(updatedFlat, initRentSchedule);
saveFlatUtilityRates(
updatedFlat,
{
elec: updatedFlat.electricityFixedRate,
png: updatedFlat.pngFixedRate,
water: updatedFlat.waterFixedRate,
},
true
);
const newActiveHistoryEntry = {
id: newActiveHistoryId,
propertyId: updatedFlat.propertyId || prop?.id || "",
propertyName: prop?.name || "",
flatId: updatedFlat.id,
flatName: updatedFlat.flatName || "",
uniqueId: assignedUid,
renterId: assignedUid,
assignedAtMs: nowAssignMs,
createdAtMs: nowAssignMs,
renterName: updatedFlat.renterName,
status: "Active",
shiftText: "",
openingDue: 0,
openingAdvance: 0,
due: 0,
advance: 0,
carriedForwardDue: 0,
carriedForwardAdvance: 0,
carriedForwardAmount: 0,
carriedForwardType: "",
mobileNumber: updatedFlat.mobileNumber || "",
altMobileNumber: updatedFlat.altMobileNumber || "",
aadhaarNumber: formattedAadhaar,
address: updatedFlat.address || "",
joinDate: updatedFlat.joinDate || "",
endDate: "",
rentPaymentMode: updatedFlat.rentPaymentMode || "Advance",
totalFamilyMembers: updatedFlat.totalFamilyMembers || 1,
rentAmount: updatedFlat.rentAmount || 0,
renterPhotoUrl: updatedFlat.renterPhotoUrl || "",
aadhaarFrontUrl: updatedFlat.aadhaarFrontUrl || "",
aadhaarBackUrl: updatedFlat.aadhaarBackUrl || "",
};
form.reset();
clearCalcOverridesForFlat(flatId);
if (state.selectedFlatId === flatId) {
state.calcDraft = null;
state.profileDraft = null;
}
const prevHist = state.workspace.renterHistory || [];
const nextHistWithNew = [
newActiveHistoryEntry,
...(archived ? [archived] : []),
...prevHist.filter((h) => h.id !== newActiveHistoryId),
];
const prevUsedRecs = Array.isArray(state.workspace.usedUniqueIdRecords) ? state.workspace.usedUniqueIdRecords : [];
const nextUsedRecs = [
...prevUsedRecs.filter((r) => String(r.uniqueId || "").trim() !== assignedUid),
{
uniqueId: assignedUid,
renterName: name,
aadhaarNumber: formattedAadhaar,
propertyName: prop?.name || "",
flatName: updatedFlat.flatName || "",
},
];
state.workspace = {
...state.workspace,
flats: state.workspace.flats.map((f) => (f.id === flatId ? updatedFlat : f)),
renterHistory: nextHistWithNew,
usedUniqueIds: Array.from(new Set([...(state.workspace.usedUniqueIds || []), assignedUid])),
usedUniqueIdRecords: nextUsedRecs,
};
const nextGeneratedUid = computeNextSequentialUniqueId(state.workspace, state.users, assignedUid);
state.addRenterUniqueId = nextGeneratedUid;
state.addRenterAadhaarMatched = null;
state.uniqueIdStatus = "idle";
state.uniqueIdFeedback = "";
state.resetAddRenterFormOnRender = true;
if (archived && (archived.uniqueId || archived.renterId)) {
await syncRenterLeaveToFirebaseAccount({
uniqueId: archived.uniqueId || archived.renterId,
propertyName: prop?.name || "",
flatName: targetFlat.flatName || "",
excludeFlatId: targetFlat.id,
}).catch(() => {});
}
const addReturnSync = await syncRenterReturnOrRenewalToFirebaseAccount({
uniqueId: assignedUid,
renterName: updatedFlat.renterName || "",
mobileNumber: updatedFlat.mobileNumber || "",
aadhaarNumber: updatedFlat.aadhaarNumber || "",
propertyName: prop?.name || "",
flatName: updatedFlat.flatName || "",
}).catch(() => ({ status: "none" }));
state.submittingRenter = false;
state.lastSheetSyncMs = Date.now();
renderApp();
const uidElAfterSave = document.getElementById("renter-unique-id");
if (uidElAfterSave) uidElAfterSave.value = nextGeneratedUid;
updateUniqueIdUI();
showToast(
addReturnSync?.userId
? `Saved successfully — Returning renter ${name} assigned & Account (${addReturnSync.userId}) synced.`
: isAadhaarMatched
? `Saved successfully — Returning renter ${name} (Unique ID: ${assignedUid}) assigned to ${updatedFlat.flatName}.`
: `Saved successfully — Renter ${name} (Unique ID: ${assignedUid}) assigned to ${updatedFlat.flatName}.`
);
} catch (err) {
showToast(err instanceof Error ? err.message : "Failed to save renter. Please try again.");
} finally {
state.submittingRenter = false;
updateUniqueIdUI();
}
return;
}
// Send Private Live Chat Message (Firebase real-time)
if (form.id === "kh-chat-send-form") {
const inp = document.getElementById("kh-chat-message-input");
const text = (inp && "value" in inp ? inp.value : state.privateChat.draftText || "").trim();
if (!text) return;
await sendPrivateChatMessage(text);
return;
}
// Create New Land Plot
if (form.id === "kh-land-create-plot-form") {
const ownerName = String(document.getElementById("kh-land-c-owner")?.value || "").trim();
const location = String(document.getElementById("kh-land-c-location")?.value || "").trim();
const locationNickname = String(document.getElementById("kh-land-c-nickname")?.value || "").trim();
const areaDecimal = Number(document.getElementById("kh-land-c-area")?.value || 0);
const oldKhataNo = String(document.getElementById("kh-land-c-old-khata")?.value || "").trim();
const oldKhesraNo = String(document.getElementById("kh-land-c-old-khesra")?.value || "").trim();
const newKhataNo = String(document.getElementById("kh-land-c-new-khata")?.value || "").trim();
const newKhesraNo = String(document.getElementById("kh-land-c-new-khesra")?.value || "").trim();
if (!ownerName || !location || !locationNickname || areaDecimal <= 0) {
showToast("Please fill Owner Name, Location, Location Nickname, and a valid Plot Area (Decimal).");
return;
}
const plotPayload = {
id: `PLT_${Date.now()}`,
ownerName,
location,
locationNickname,
areaDecimal: roundMoney2(areaDecimal),
oldKhataNo,
oldKhesraNo,
newKhataNo,
newKhesraNo,
currentBataidar: null,
createdAt: getISTIsoTimestamp(),
updatedAt: getISTIsoTimestamp(),
};
state.landFd.plots = [plotPayload, ...(state.landFd.plots || []).filter((p) => p.id !== plotPayload.id)];
state.landFd.createPlotDraft = createDefaultCreatePlotDraft();
state.landFd.landView = "dashboard";
persistLandRecordsV2LocalAndSession();
state.landFd.saving = true;
renderApp();
try {
const res = await callAppsScript("save_land_plot_v2", { plot: plotPayload });
if (res.ok && res.data && res.data.schemaVersion === "land_v2") applyLandFdDataToState(res.data);
showToast("New plot added to Land Record.");
} finally {
state.landFd.saving = false;
renderApp();
}
return;
}
// Edit Plot Details (Section A)
if (form.id === "kh-land-edit-plot-form") {
const existingPlot = (state.landFd.plots || []).find((p) => p.id === state.landFd.selectedPlotId);
if (!existingPlot) return;
const ownerName = String(document.getElementById("kh-land-e-owner")?.value || "").trim();
const location = String(document.getElementById("kh-land-e-location")?.value || "").trim();
const locationNickname = String(document.getElementById("kh-land-e-nickname")?.value || "").trim();
const areaDecimal = Number(document.getElementById("kh-land-e-area")?.value || 0);
const oldKhataNo = String(document.getElementById("kh-land-e-old-khata")?.value || "").trim();
const oldKhesraNo = String(document.getElementById("kh-land-e-old-khesra")?.value || "").trim();
const newKhataNo = String(document.getElementById("kh-land-e-new-khata")?.value || "").trim();
const newKhesraNo = String(document.getElementById("kh-land-e-new-khesra")?.value || "").trim();
if (!ownerName || !location || !locationNickname || areaDecimal <= 0) {
showToast("Please fill Owner Name, Location, Location Nickname, and a valid Plot Area (Decimal).");
return;
}
const updatedPlot = {
...existingPlot,
ownerName,
location,
locationNickname,
areaDecimal: roundMoney2(areaDecimal),
oldKhataNo,
oldKhesraNo,
newKhataNo,
newKhesraNo,
updatedAt: getISTIsoTimestamp(),
};
state.landFd.plots = (state.landFd.plots || []).map((p) => (p.id === updatedPlot.id ? updatedPlot : p));
state.landFd.plotEditMode = false;
state.landFd.plotEditDraft = null;
if (updatedPlot.currentBataidar) {
const nextDefaultTotal = roundMoney2(updatedPlot.areaDecimal * (Number(updatedPlot.currentBataidar.ratePerDecimal) || 0));
state.landFd.billDraft = createDefaultLandBillDraft(nextDefaultTotal > 0 ? nextDefaultTotal : "");
}
persistLandRecordsV2LocalAndSession();
state.landFd.saving = true;
renderApp();
try {
const res = await callAppsScript("save_land_plot_v2", { plot: updatedPlot });
if (res.ok && res.data && res.data.schemaVersion === "land_v2") applyLandFdDataToState(res.data);
showToast("Plot details updated.");
} finally {
state.landFd.saving = false;
renderApp();
}
return;
}
// Add or Edit Current Bataidar (Section B)
if (form.id === "kh-land-bataidar-form") {
const existingPlot = (state.landFd.plots || []).find((p) => p.id === state.landFd.selectedPlotId);
if (!existingPlot) return;
const name = String(document.getElementById("kh-land-bat-name")?.value || "").trim();
const aadhaar = String(document.getElementById("kh-land-bat-aadhaar")?.value || "").trim();
const mobEl = document.getElementById("kh-land-bat-mobile");
const mobCheck = validateBataidarMobile10Digit(mobEl?.value || "");
const address = String(document.getElementById("kh-land-bat-address")?.value || "").trim();
const rateRaw = document.getElementById("kh-land-bat-rate")?.value;
const ratePerDecimal = Number(rateRaw);
const notes = String(document.getElementById("kh-land-bat-notes")?.value || "").trim();
if (!name) {
showToast("Please enter Bataidar Name.");
document.getElementById("kh-land-bat-name")?.focus();
return;
}
if (!mobCheck.valid) {
showToast(mobCheck.error);
if (mobEl) mobEl.focus();
return;
}
if (!Number.isFinite(ratePerDecimal) || ratePerDecimal < 0 || String(rateRaw ?? "").trim() === "") {
showToast("Please enter a valid Rate per Decimal.");
document.getElementById("kh-land-bat-rate")?.focus();
return;
}
const cleanRate = roundMoney2(ratePerDecimal);
const prevBat = existingPlot.currentBataidar && existingPlot.currentBataidar.name ? existingPlot.currentBataidar : null;
const prevHistory = Array.isArray(prevBat?.rateHistory) && prevBat.rateHistory.length > 0
? [...prevBat.rateHistory]
: prevBat
? [{ ratePerDecimal: roundMoney2(Number(prevBat.ratePerDecimal) || 0), changedAt: prevBat.assignedAt || getISTDateString() }]
: [];
const nextHistory = !prevBat
? [{ ratePerDecimal: cleanRate, changedAt: getISTDateString() }]
: roundMoney2(Number(prevBat.ratePerDecimal) || 0) !== cleanRate
? [...prevHistory, { ratePerDecimal: cleanRate, changedAt: getISTDateString() }]
: prevHistory;
const nextBataidar = {
bataidarSessionId: prevBat?.bataidarSessionId || `BAT_${Date.now()}`,
name,
aadhaar,
mobile: mobCheck.digits,
address,
ratePerDecimal: cleanRate,
notes,
assignedAt: prevBat?.assignedAt || getISTDateString(),
rateHistory: nextHistory,
};
const updatedPlot = {
...existingPlot,
currentBataidar: nextBataidar,
updatedAt: getISTIsoTimestamp(),
};
const nextDefaultTotal = roundMoney2((Number(updatedPlot.areaDecimal) || 0) * cleanRate);
state.landFd.plots = (state.landFd.plots || []).map((p) => (p.id === updatedPlot.id ? updatedPlot : p));
state.landFd.bataidarFormOpen = false;
state.landFd.bataidarEditMode = false;
state.landFd.bataidarDraft = createDefaultBataidarDraft();
state.landFd.billDraft = createDefaultLandBillDraft(nextDefaultTotal > 0 ? nextDefaultTotal : "");
persistLandRecordsV2LocalAndSession();
state.landFd.saving = true;
renderApp();
try {
const res = await callAppsScript("save_land_plot_v2", { plot: updatedPlot });
if (res.ok && res.data && res.data.schemaVersion === "land_v2") applyLandFdDataToState(res.data);
showToast(prevBat ? "Bataidar updated (applies to future bills)." : "Bataidar assigned to plot.");
} finally {
state.landFd.saving = false;
renderApp();
}
return;
}
// Generate Bill & Record Payment -> Save to Receipts (Section C)
if (form.id === "kh-land-bill-form") {
const plot = (state.landFd.plots || []).find((p) => p.id === state.landFd.selectedPlotId);
const bat = plot?.currentBataidar;
if (!plot || !bat || !bat.name) {
showToast("Assign a Current Bataidar before generating a bill.");
return;
}
const bd = state.landFd.billDraft || createDefaultLandBillDraft("");
let periodLabel = "";
if (bd.periodMode === "custom") {
const pFrom = String(document.getElementById("kh-land-bill-period-from")?.value || "").trim();
const pTo = String(document.getElementById("kh-land-bill-period-to")?.value || "").trim();
if (!pFrom || !pTo) {
showToast("Please enter both From and To for the period.");
return;
}
periodLabel = `${pFrom} – ${pTo}`;
} else {
periodLabel = String(document.getElementById("kh-land-bill-period-year")?.value || "").trim();
if (!periodLabel) {
showToast("Please enter Period / Year.");
return;
}
}
const paymentDate = String(document.getElementById("kh-land-bill-date")?.value || getISTDateString()).trim();
const paymentMode = String(document.getElementById("kh-land-bill-mode")?.value || "Cash").trim();
const paymentStatus = String(document.getElementById("kh-land-bill-status")?.value || "Paid").trim();
const paidRaw = document.getElementById("kh-land-bill-paid")?.value;
const amountPaid = Number(paidRaw);
if (!Number.isFinite(amountPaid) || amountPaid < 0 || String(paidRaw ?? "").trim() === "") {
showToast("Please enter a valid Amount Paid (0 or higher).");
return;
}
const snap = computeLandReceiptSnapshot({
areaDecimal: plot.areaDecimal,
ratePerDecimal: bat.ratePerDecimal,
amountPaid,
paymentStatus,
});
const nowMs = Date.now();
const receiptPayload = {
id: `LRCP_${nowMs}`,
plotId: plot.id,
bataidarSessionId: bat.bataidarSessionId || "",
bataidarNameSnapshot: bat.name,
bataidarMobileSnapshot: bat.mobile || "",
periodLabel,
paymentDate,
paymentMode,
...snap,
createdAtMs: nowMs,
createdAt: getISTIsoTimestamp(),
updatedAt: getISTIsoTimestamp(),
};
state.landFd.receipts = [receiptPayload, ...(state.landFd.receipts || [])];
const resetTotal = roundMoney2((Number(plot.areaDecimal) || 0) * (Number(bat.ratePerDecimal) || 0));
state.landFd.billDraft = createDefaultLandBillDraft(resetTotal > 0 ? resetTotal : "");
persistLandRecordsV2LocalAndSession();
state.landFd.saving = true;
renderApp();
try {
const res = await callAppsScript("save_land_receipt_v2", { receipt: receiptPayload });
if (res.ok && res.data && res.data.schemaVersion === "land_v2") applyLandFdDataToState(res.data);
showToast("Receipt saved permanently to Transaction History.");
} finally {
state.landFd.saving = false;
renderApp();
}
return;
}
// Edit Existing Receipt while Preserving Historical Area & Rate Lock (Section D)
if (form.id === "kh-land-receipt-edit-form") {
const existingReceipt = (state.landFd.receipts || []).find((r) => r.id === state.landFd.editingReceiptId);
if (!existingReceipt) return;
const periodLabel = String(document.getElementById("kh-land-re-period")?.value || "").trim();
const paymentDate = String(document.getElementById("kh-land-re-date")?.value || "").trim();
const paymentMode = String(document.getElementById("kh-land-re-mode")?.value || "Cash").trim();
const paymentStatus = String(document.getElementById("kh-land-re-status")?.value || "Paid").trim();
const paidRaw = document.getElementById("kh-land-re-paid")?.value;
const amountPaid = Number(paidRaw);
if (!periodLabel || !paymentDate || !Number.isFinite(amountPaid) || amountPaid < 0) {
showToast("Please enter valid Period, Date, and Amount Paid.");
return;
}
const updatedReceipt = updateLockedLandReceiptSnapshot(existingReceipt, {
periodLabel,
paymentDate,
paymentMode,
paymentStatus,
amountPaid,
});
state.landFd.receipts = (state.landFd.receipts || []).map((r) => (r.id === updatedReceipt.id ? updatedReceipt : r));
state.landFd.editingReceiptId = "";
state.landFd.receiptEditDraft = null;
persistLandRecordsV2LocalAndSession();
state.landFd.saving = true;
renderApp();
try {
const res = await callAppsScript("save_land_receipt_v2", { receipt: updatedReceipt });
if (res.ok && res.data && res.data.schemaVersion === "land_v2") applyLandFdDataToState(res.data);
showToast("Receipt updated (historical Area & Rate remain locked).");
} finally {
state.landFd.saving = false;
renderApp();
}
return;
}
// Save FD / Portfolio Entry (Google Sheet: FD_Portfolio)
if (form.id === "kh-fd-entry-form") {
const sourcePlace = String(document.getElementById("kh-fd-source-place")?.value || "General / Combined Pool").trim();
const utilizationCategory = String(document.getElementById("kh-fd-category")?.value || "Saving / Fixed Deposit (FD)").trim();
const purpose = String(document.getElementById("kh-fd-purpose")?.value || "").trim();
const initialAmount = Number(document.getElementById("kh-fd-amount")?.value || 0);
const startDate = String(document.getElementById("kh-fd-start-date")?.value || getISTDateString()).trim();
const interestRate = Number(document.getElementById("kh-fd-rate")?.value || 0);
const tenureYears = Number(document.getElementById("kh-fd-tenure")?.value || 0);
const rawMat = Number(document.getElementById("kh-fd-maturity")?.value || 0);
if (!sourcePlace || !purpose || initialAmount <= 0) {
showToast("Please select Source Place, enter Purpose, and enter valid Amount.");
return;
}
const existingFd = state.landFd.editingFdId
? (state.landFd.fdPortfolio || []).find((e) => e.id === state.landFd.editingFdId)
: null;
const projectedMaturity = rawMat > 0
? roundMoney2(rawMat)
: isSavingFdCategory(utilizationCategory)
? computeFdMaturityAmount(initialAmount, interestRate, tenureYears)
: roundMoney2(initialAmount);
const fdPayload = {
id: existingFd ? existingFd.id : `FD_${Date.now()}`,
sourcePlace,
utilizationCategory,
purpose,
initialAmount: roundMoney2(initialAmount),
startDate,
interestRate: roundMoney2(interestRate),
tenureYears: roundMoney2(tenureYears),
projectedMaturity,
notes: String(document.getElementById("kh-fd-notes")?.value || "").trim(),
createdAt: existingFd?.createdAt || getISTIsoTimestamp(),
};
state.landFd.saving = true;
renderApp();
try {
const res = await callAppsScript("save_fd_entry", { entry: fdPayload });
if (res.ok && res.data) {
applyLandFdDataToState(res.data);
showToast("FD / Portfolio entry saved successfully.");
} else {
state.landFd.fdPortfolio = [fdPayload, ...state.landFd.fdPortfolio.filter((e) => e.id !== fdPayload.id)];
showToast(res.error || "Saved locally. Please try syncing again.");
}
state.landFd.editingFdId = "";
state.landFd.fdDraft = createDefaultFdDraft(sourcePlace);
} finally {
state.landFd.saving = false;
renderApp();
}
return;
}
// Admin Profile inline forms
if (form.id === "kh-prof-personal-form" || form.id === "kh-prof-name-form") {
if (state.profileEmailOtpSending) return;
const name = (document.getElementById("kh-prof-name-input")?.value || "").trim();
const email = (document.getElementById("kh-prof-email-input")?.value || "").trim().toLowerCase();
const mobileEl = document.getElementById("kh-prof-mobile-input");
const mobile = mobileEl ? String(mobileEl.value || "").trim() : String(state.session?.mobile || "").trim();
const validation = validatePersonalDetailsInput({
  name,
  email,
  mobile,
});
if (!validation.ok) {
state.profilePersonalDraft = validation.draft;
state.profileFormError = validation.error;
renderApp();
return;
}
const payload = {
name: validation.cleaned.name,
email: validation.cleaned.email,
...(mobileEl ? { mobile: validation.cleaned.mobile } : {}),
};
const currentSavedEmail =
  typeof resolveCurrentSavedProfileEmail === "function"
    ? resolveCurrentSavedProfileEmail(state.session, state.users)
    : String(state.session?.email || "").trim().toLowerCase();
const emailChanged =
  typeof shouldRequireEmailOtpForPersonalDetails === "function"
    ? shouldRequireEmailOtpForPersonalDetails(currentSavedEmail, validation.cleaned.email)
    : currentSavedEmail !== validation.cleaned.email;

if (!emailChanged) {
const submitBtn = form.querySelector('button[type="submit"]');
if (submitBtn) submitBtn.disabled = true;
state.profileFormError = null;
try {
const res = await handleUpdateAdminProfile(payload);
if (!res.ok) {
state.profilePersonalDraft = validation.draft;
state.profileFormError = res.error;
renderApp();
return;
}
state.profileEmailOtp = null;
if (typeof applyProfileBackNavigation === "function") applyProfileBackNavigation(state);
renderApp();
} finally {
if (submitBtn) submitBtn.disabled = false;
}
return;
}

state.profilePersonalDraft = validation.draft;
state.profileFormError = null;
state.profileEmailOtpSending = true;
renderApp();
try {
const otpRes = await sendProfileEmailVerificationOtp(validation.cleaned.email, {
  userId: state.session?.id || state.session?.userId || "",
});
state.profileEmailOtpSending = false;
if (!otpRes.ok) {
state.profileFormError = otpRes.error;
renderApp();
return;
}
state.profileEmailOtp = {
  email: otpRes.email,
  pendingPayload: payload,
  otpInput: "",
  info: otpRes.message,
  busy: false,
  expiresAt: otpRes.expiresAt,
};
showToast(`6-digit OTP sent to ${otpRes.email}.`);
renderApp();
document.getElementById("kh-prof-email-otp-input")?.focus();
} catch {
state.profileEmailOtpSending = false;
state.profileFormError = "Unable to send 6-digit OTP right now. Please try again.";
renderApp();
}
return;
}
if (form.id === "kh-prof-email-otp-form") {
const otpState = state.profileEmailOtp;
if (!otpState || otpState.busy) return;
const enteredOtp = String(document.getElementById("kh-prof-email-otp-input")?.value || otpState.otpInput || "")
  .replace(/\D/g, "")
  .slice(0, 6);
otpState.otpInput = enteredOtp;
if (enteredOtp.length !== 6) {
state.profileFormError = "Please enter the 6-digit OTP sent to your Email ID.";
renderApp();
document.getElementById("kh-prof-email-otp-input")?.focus();
return;
}
otpState.busy = true;
state.profileFormError = null;
renderApp();
try {
const verRes = await verifyProfileEmailVerificationOtp(otpState.email, enteredOtp);
if (!verRes.ok) {
if (state.profileEmailOtp) state.profileEmailOtp.busy = false;
state.profileFormError = verRes.error;
renderApp();
document.getElementById("kh-prof-email-otp-input")?.focus();
return;
}
const saveRes = await handleUpdateAdminProfile(otpState.pendingPayload);
if (!saveRes.ok) {
if (state.profileEmailOtp) state.profileEmailOtp.busy = false;
state.profileFormError = saveRes.error;
renderApp();
return;
}
state.profileEmailOtp = null;
if (typeof applyProfileBackNavigation === "function") applyProfileBackNavigation(state);
showToast("Email verified and personal details saved.");
renderApp();
} catch {
if (state.profileEmailOtp) state.profileEmailOtp.busy = false;
state.profileFormError = "Unable to verify OTP right now. Please try again.";
renderApp();
}
return;
}
if (form.id === "kh-prof-pass-form") {
const p1El = document.getElementById("kh-prof-pass1");
const p2El = document.getElementById("kh-prof-pass2");
const p1 = String(p1El?.value ?? "");
const p2 = String(p2El?.value ?? "");
const check = typeof evaluateChangePasswordInput === "function"
  ? evaluateChangePasswordInput(p1, p2)
  : {
      lengthValid: p1.length >= 6 && p1.length <= 20,
      matchValid: p1.length > 0 && p1 === p2,
      canSave: p1.length >= 6 && p1.length <= 20 && p1 === p2,
      lengthError: p1.length < 6 || p1.length > 20 ? "Password must be between 6 and 20 characters." : "",
      matchError: p1 !== p2 ? "Passwords do not match." : "",
    };
if (!check.canSave) {
  if (typeof syncChangePasswordFormState === "function") syncChangePasswordFormState();
  state.profileFormError = check.lengthError || check.matchError || "Please enter a valid matching password.";
  return;
}
const submitBtn = form.querySelector('button[type="submit"]');
const cancelBtn = form.querySelector('[data-profile-back="true"]');
const successEl = document.getElementById("kh-prof-pass-success-msg");
if (submitBtn) {
  submitBtn.disabled = true;
  submitBtn.textContent = "Updating...";
}
let loggingOut = false;
try {
  const res = await handleUpdateAdminProfile({ password: p1 }, { silentToast: true, skipRender: true });
  if (!res.ok) {
    state.profileFormError = res.error;
    renderApp();
    return;
  }
  loggingOut = true;
  const logoutMsg = "Password updated successfully. Logging out...";
  if (p1El) p1El.disabled = true;
  if (p2El) p2El.disabled = true;
  if (cancelBtn) cancelBtn.disabled = true;
  if (submitBtn) submitBtn.textContent = "Logging out...";
  if (successEl) {
    successEl.textContent = logoutMsg;
    successEl.classList.remove("hidden");
  }
  showToast(logoutMsg);
  const current = state.session;
  stopSessionMonitors();
  await Promise.all([
    new Promise((resolve) => setTimeout(resolve, 700)),
    Promise.race([
      Promise.allSettled([
        current ? khSingleDeviceSession.clearRemoteActiveSessionIfOwner(resolveAccountSessionIdentity(current), current.sessionToken) : Promise.resolve(),
        signOutFirebaseAuth(),
      ]),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]),
  ]);
  state.session = null;
  state.sessionConflict = null;
  khSingleDeviceSession.cleanupLocalOnly();
  wipeAllBrowserSessionAndCache();
  try {
    window.sessionStorage.setItem(
      STORAGE_KEYS.FLASH_TOAST,
      "Password updated successfully. Please sign in with your new password."
    );
  } catch {}
  window.location.replace(PAGE_ROUTES.login);
} finally {
  if (!loggingOut && submitBtn) {
    submitBtn.textContent = "Save Password";
    if (typeof syncChangePasswordFormState === "function") syncChangePasswordFormState();
    else submitBtn.disabled = false;
  }
}
return;
}
// Settings Create User ID (Strict Unique User ID check against Firebase before creation)
if (form.id === "kh-create-user-form") {
const rawUserId = (document.getElementById("kh-cu-userid")?.value || "").trim();
const role = document.getElementById("kh-cu-role")?.value || "renter";
const isRenterRole = isRenterCreateUserRole(role);
const rawUniqueIdInput = isRenterRole
? (document.getElementById("kh-cu-uniqueid")?.value || "").trim()
: "";
const normalizedUniqueId = isRenterRole
? normalizeUniqueIdForAccount(rawUniqueIdInput)
: "";
const name = (document.getElementById("kh-cu-name")?.value || "").trim();
const emailId = (document.getElementById("kh-cu-user")?.value || "").trim().toLowerCase();
const password = (document.getElementById("kh-cu-pass")?.value || "").trim();
const propVal = (document.getElementById("kh-cu-prop")?.value || "").trim();
const flatVal = (document.getElementById("kh-cu-flat")?.value || "").trim();
const errEl = document.getElementById("kh-cu-error");
const setCreateUserErr = (msg) => {
state.createUserError = msg;
const currentErrEl = document.getElementById("kh-cu-error") || errEl;
if (currentErrEl) {
currentErrEl.innerHTML = `<div class="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-200">${esc(msg)}</div>`;
}
};
if (!rawUserId) {
setCreateUserErr("Please enter or generate a Unique User ID.");
return;
}
if (isRenterRole && !normalizedUniqueId) {
setCreateUserErr("Please enter a Unique ID for this renter account.");
return;
}
const buildActiveAccountPool = (extraUsers = []) => {
const seen = new Map();
for (const u of [
...extraUsers,
...state.users,
...(state.session ? [state.session] : []),
...loadLocalFallback(STORAGE_KEYS.LOCAL_USERS, []),
]) {
if (!u) continue;
if (u.id && state.deletedUserDocIds?.has(u.id)) continue;
const key = u.id || `${u.email || ""}_${u.userId || ""}`;
if (!seen.has(key)) seen.set(key, u);
}
return Array.from(seen.values());
};
const initialActivePool = buildActiveAccountPool();
if (isRenterRole) {
const preEval = evaluateUniqueIdForAccountCreation(normalizedUniqueId, initialActivePool);
if (!preEval.canCreate) {
setCreateUserErr(preEval.errorMessage);
showToast(preEval.errorMessage);
return;
}
}
if (isDuplicateUserIdInFirebase(initialActivePool, rawUserId)) {
setCreateUserErr(DUPLICATE_USER_ID_MESSAGE);
showToast(DUPLICATE_USER_ID_MESSAGE);
return;
}
const submitBtn = form.querySelector('button[type="submit"]');
if (submitBtn) submitBtn.disabled = true;
try {
const [liveAllUsers, directUidMatches] = await Promise.all([
fetchFirebaseUsers(state.users).catch(() => state.users || []),
isRenterRole && normalizedUniqueId ? lookupFirebaseUsersByUniqueId(normalizedUniqueId).catch(() => []) : Promise.resolve([]),
]);
const liveUsers = [...(directUidMatches || []), ...(liveAllUsers || [])].filter(
(u) => u && (!u.id || !state.deletedUserDocIds?.has(u.id))
);
const mergedMap = new Map();
for (const u of [...liveUsers, ...state.users]) {
if (u && u.id && !state.deletedUserDocIds?.has(u.id)) mergedMap.set(u.id, u);
}
state.users = Array.from(mergedMap.values());
const fullActivePool = buildActiveAccountPool(liveUsers);
if (isRenterRole) {
const liveEval = evaluateUniqueIdForAccountCreation(normalizedUniqueId, fullActivePool);
if (!liveEval.canCreate) {
setCreateUserErr(liveEval.errorMessage);
showToast(liveEval.errorMessage);
return;
}
}
if (isDuplicateUserIdInFirebase(fullActivePool, rawUserId)) {
setCreateUserErr(DUPLICATE_USER_ID_MESSAGE);
showToast(DUPLICATE_USER_ID_MESSAGE);
return;
}
const check = validateCreateUserInput({ name, email: emailId, password, role });
if (!check.valid) {
setCreateUserErr(Object.values(check.errors)[0]);
return;
}
if (isEmailTaken(fullActivePool, emailId)) {
setCreateUserErr("This Email ID is already registered. Please enter a different Email ID.");
showToast("This Email ID is already registered.");
return;
}
state.createUserError = null;
const matched = isRenterRole
? (state.createUserMatchedRecord &&
normalizeUniqueIdForAccount(state.createUserMatchedRecord.uniqueId) === normalizedUniqueId
? state.createUserMatchedRecord
: findPastRecordByUniqueId(normalizedUniqueId))
: null;
const assignedPropResolved = isRenterRole ? (propVal || matched?.propertyName || "") : (role === "admin" ? "All Properties" : "");
const assignedFlatResolved = isRenterRole ? (flatVal || matched?.flatName || "") : (role === "admin" ? "Full Control" : "");
const draftPayload = {
userId: rawUserId,
name: name || matched?.name || "",
password,
role,
isBlocked: false,
email: emailId || matched?.email || "",
mobile: matched?.mobile || "",
aadhaar: matched?.aadhaar || "",
uniqueId: isRenterRole ? normalizedUniqueId : "",
renterId: isRenterRole ? normalizedUniqueId : `${role.toUpperCase().slice(0, 3)}-${Date.now().toString().slice(-3)}`,
assignedProperty: assignedPropResolved,
assignedFlat: assignedFlatResolved,
activeFlats: isRenterRole && assignedFlatResolved ? addFlatToActiveFlats([], assignedPropResolved, assignedFlatResolved) : [],
};
if (role === "viewer" || role === "manager") {
state.pendingRolePermissionsModal = {
draft: draftPayload,
permissions: buildDefaultRolePermissions(role),
};
renderApp();
return;
}
const created = await createFirebaseUser(draftPayload);
if (isRenterRole && normalizedUniqueId) {
markUniqueIdAutoAccountCreated(normalizedUniqueId);
saveAutoCreatedAccountUniqueIdToFirestore(normalizedUniqueId).catch(() => {});
}
state.users = [created, ...state.users.filter((u) => u && u.id !== created.id)];
saveLocalFallback(STORAGE_KEYS.LOCAL_USERS, state.users);
state.createUserMatchedRecord = null;
state.resetCuFormOnRender = true;
showToast(`User ID ${rawUserId}${normalizedUniqueId ? ` (Unique ID: ${normalizedUniqueId})` : ""} created successfully.`);
renderApp();
} finally {
if (submitBtn) submitBtn.disabled = false;
}
}
} finally {
stopSubmitLoading();
}
});
/* ============================================================================
* BOOTSTRAP APPLICATION (STALE-WHILE-REVALIDATE 0-SECOND NAVIGATION)
* ========================================================================== */
async function bootstrap() {
const page = state.currentPage || getCurrentPageName();

// 0. If this device was kicked on a previous session, auto-logout locally (never touch Firebase activeSessionId)
if (page !== "login" && khSingleDeviceSession.isKicked()) {
  khSingleDeviceSession.cleanupLocalOnly();
  window.location.replace(PAGE_ROUTES.login);
  return;
}

const cachedWorkspaceBeforeBoot = loadWorkspaceSessionCache();
const hasCachedWorkspace = Boolean(
  cachedWorkspaceBeforeBoot &&
  typeof cachedWorkspaceBeforeBoot === "object" &&
  (
    cachedWorkspaceBeforeBoot._cachedAt ||
    (Array.isArray(cachedWorkspaceBeforeBoot.properties) && cachedWorkspaceBeforeBoot.properties.length > 0) ||
    (Array.isArray(cachedWorkspaceBeforeBoot.flats) && cachedWorkspaceBeforeBoot.flats.length > 0)
  )
);

// 1. Guard unauthenticated access on inner pages immediately (zero black screen)
if (page !== "login" && !state.pendingBootSession && !state.session) {
  window.location.replace(PAGE_ROUTES.login);
  return;
}

// 2. Instant Hydration from sessionStorage (0.1s first paint)
const bootSess = state.pendingBootSession || state.session || null;
if (bootSess && page !== "login") {
  state.session = bootSess;
  state.pendingBootSession = null;
  state.loginVerifying = false;
  if (typeof hydrateFirebaseStateFromSessionCache === "function") {
    hydrateFirebaseStateFromSessionCache();
  }
  state.initialWorkspaceLoading = !hasCachedWorkspace;
  restorePersistedNavStateFromBrowser({ seedHistory: true });

  // Consume any flash toast saved right before navigation (e.g. from login)
  try {
    const flashMsg = window.sessionStorage.getItem(STORAGE_KEYS.FLASH_TOAST);
    if (flashMsg) {
      window.sessionStorage.removeItem(STORAGE_KEYS.FLASH_TOAST);
      showToast(flashMsg);
    }
  } catch {}

  renderApp();
  if (typeof window.onPageBootReady === "function") {
    try { window.onPageBootReady(); } catch {}
  }
} else {
  if (typeof hydrateFirebaseStateFromSessionCache === "function") {
    hydrateFirebaseStateFromSessionCache();
  }
  if (state.pendingBootSession) {
    state.loginVerifying = true;
  }
  renderApp();
}

// System dark/light listener
if (typeof window.matchMedia === "function") {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener?.("change", (ev) => {
    state.systemDark = ev.matches;
    if (state.activeTheme === "system") renderApp();
  });
}

// Cross-tab live block & manual-logout enforcement (single-device session is owned solely by khSingleDeviceSession)
window.addEventListener("storage", (ev) => {
  if (!state.session) return;
  if (
    state.session.rememberSession === true &&
    (ev.key === STORAGE_KEYS.SESSION || ev.key === null) &&
    !window.localStorage.getItem(STORAGE_KEYS.SESSION)
  ) {
    stopSessionMonitors();
    state.session = null;
    window.location.replace(PAGE_ROUTES.login);
    return;
  }
  if (ev.key === STORAGE_KEYS.LOCAL_USERS && ev.newValue) {
    try {
      const updatedUsers = JSON.parse(ev.newValue);
      if (Array.isArray(updatedUsers)) {
        state.users = updatedUsers;
        checkActiveSessionBlockedAgainstUsers(updatedUsers);
      }
    } catch {}
  }
});

// Purge any legacy single-cell / localStorage workspace cache
try {
  window.localStorage.removeItem("kirayahub_part_b_workspace_v3");
} catch {}

// Live Firebase Admins listener (shared with Site 1)
subscribeFirebaseAdmins((liveAdmins) => {
  const prevUsersSnap = serializeForChangeCheck(state.users);
  state.users = liveAdmins;
  const usersChanged = hasSerializedDataChanged(prevUsersSnap, liveAdmins);
  if (typeof khSessionCacheWrite === "function" && typeof KH_SESSION_CACHE_KEYS !== "undefined") {
    khSessionCacheWrite(KH_SESSION_CACHE_KEYS.USERS, liveAdmins);
  }
  if (state.session) {
    const matchedSelf = liveAdmins.find((u) => isSameUserAccount(state.session, u));
    if (matchedSelf) {
      const nextUserId = matchedSelf.userId || state.session.userId || "";
      const nextName = matchedSelf.name || state.session.name || "";
      const nextEmail = matchedSelf.email !== undefined ? matchedSelf.email : state.session.email || "";
      const nextMobile = matchedSelf.mobile !== undefined ? matchedSelf.mobile : state.session.mobile || "";
      if (
        nextUserId !== state.session.userId ||
        nextName !== state.session.name ||
        nextEmail !== (state.session.email || "") ||
        nextMobile !== (state.session.mobile || "")
      ) {
        state.session = {
          ...state.session,
          userId: nextUserId,
          name: nextName,
          email: nextEmail,
          mobile: nextMobile,
        };
        persistSession(state.session);
      }
    }
  }
  const forcedOut = checkActiveSessionBlockedAgainstUsers(liveAdmins);
  if (forcedOut) return;
  if (state.privateChat.open && usersChanged) {
    renderPrivateChatWidget({ preserveFocus: true });
  }
  updateHeaderChatBadge();
  if (
    usersChanged &&
    (state.currentPage === "alerts" ||
      state.headerModal === "notifications" ||
      (state.settingsOpen && state.settingsTab === "registerUser" && !state.editingUser) ||
      (state.profileOpen && state.profileSubPage === "registerUser" && !state.editingUser))
  ) {
    renderApp();
  }
});

// Start real-time Firebase monitors right away on authenticated pages (non-blocking)
if (state.session) {
  startSessionMonitors();
}

// 3. Background Stale-While-Revalidate Sync (Firebase + Google Sheets + Session Check)
const prevWsJson = hasCachedWorkspace ? JSON.stringify(state.workspace) : "";
const prevUsersJson = JSON.stringify(state.users || []);
const revalidateTasks = [
  fetchFirebaseUsers(state.users),
  fetchFirebaseLoginLogs(state.loginLogs),
  fetchAppsScriptWorkspace(),
];
if (bootSess) {
  revalidateTasks.push(
    reloadFirebaseAuthAndVerifyToken(),
    khSingleDeviceSession.fetchRemoteActiveSessionId(resolveAccountSessionIdentity(bootSess))
  );
}
state.bootRevalidating = true;
if (typeof window.syncTopbarLoadingBar === "function") window.syncTopbarLoadingBar();

Promise.all(revalidateTasks).then(async (results) => {
  const [users, logs, wsRes, authReloadRes, remoteActiveToken] = results;
  let shouldRerender = Boolean(state.initialWorkspaceLoading);
  state.initialWorkspaceLoading = false;
  state.bootRevalidating = false;
  if (typeof window.syncTopbarLoadingBar === "function") window.syncTopbarLoadingBar();

  if (Array.isArray(users) && users.length > 0) {
    const nextUsersJson = JSON.stringify(users);
    if (nextUsersJson !== prevUsersJson) {
      state.users = users;
      shouldRerender = true;
    }
  }
  state.loginLogs = logs;

  if (wsRes && wsRes.ok) {
    state.lastSheetSyncMs = Date.now();
    const nextWsJson = JSON.stringify({ ...EMPTY_WORKSPACE, ...wsRes.data });
    if (nextWsJson !== prevWsJson) {
      applyLiveWorkspace(wsRes.data);
      shouldRerender = true;
    } else {
      saveWorkspaceSessionCache({ ...state.workspace, _cachedAt: Date.now() });
    }
  } else if (!hasCachedWorkspace) {
    // Keep in-memory EMPTY_WORKSPACE without overwriting sessionStorage cache on transient failure
    shouldRerender = true;
  }

  if (bootSess) {
    const sessionCheck = verifySingleDeviceSessionOnLoad({
      localSession: bootSess,
      liveUsers: state.users,
      remoteActiveSessionToken: remoteActiveToken,
    });
    const authFailed = authReloadRes && !authReloadRes.valid;
    if (authFailed || !sessionCheck.valid) {
      state.pendingBootSession = null;
      state.loginVerifying = false;
      if (sessionCheck.reason === "blocked") {
        if (page === "login") {
          state.session = null;
          state.loginError = "Your account is blocked.";
          await signOutFirebaseAuth();
          if (typeof khSessionCacheClearAll === "function") khSessionCacheClearAll();
          wipeAllBrowserSessionAndCache();
          renderApp();
        } else {
          triggerLiveAccountBlockedLockout();
        }
        return;
      }
      if (sessionCheck.reason === "session_conflict" && page !== "login") {
        triggerSessionConflictLockout(resolveAccountSessionIdentity(bootSess));
        return;
      }
      state.session = null;
      khSingleDeviceSession.cleanupLocalOnly();
      await signOutFirebaseAuth();
      if (page !== "login") {
        window.location.replace(PAGE_ROUTES.login);
      } else {
        renderApp();
      }
      return;
    } else if (page === "login" && state.pendingBootSession) {
      state.session = bootSess;
      state.pendingBootSession = null;
      state.loginVerifying = false;
      window.location.replace(PAGE_ROUTES.home);
      return;
    }
  }

  if (checkActiveSessionBlockedAgainstUsers(state.users)) return;
  if (shouldRerender && state.session) {
    renderApp();
  }
}).catch((err) => {
  state.initialWorkspaceLoading = false;
  state.bootRevalidating = false;
  if (typeof window.syncTopbarLoadingBar === "function") window.syncTopbarLoadingBar();
  console.error("KirayaHub background revalidation error:", err);
  if (state.session) renderApp();
});
window.addEventListener("popstate", handleBrowserPopState);
window.addEventListener("hashchange", () => {
if (!state.session || state.loginVerifying || state.sessionConflict || state.accountBlockedModal) return;
if (navHistoryRuntime.skipNextHashChange || navHistoryRuntime.isRestoring) return;
navHistoryRuntime.isRestoring = true;
try {
restorePersistedNavStateFromBrowser({
hashOverride: window.location.hash || "#home",
seedHistory: false,
});
renderApp();
} finally {
navHistoryRuntime.isRestoring = false;
}
});
document.addEventListener("keydown", (ev) => {
if (state.accountBlockedModal || state.sessionConflict) {
const isOkBtn = ev.target instanceof Element && Boolean(ev.target.closest('[data-action="conflict-ok"], [data-action="account-blocked-ok"]'));
if (!isOkBtn || (ev.key !== "Enter" && ev.key !== " ")) {
ev.preventDefault();
ev.stopPropagation();
}
return;
}
if (ev.key === "Enter" && ev.target instanceof HTMLInputElement && ev.target.id === "kh-rh-leave-reason-input") {
ev.preventDefault();
document.querySelector('[data-testid="rh-leave-reason-save-btn"]')?.click();
return;
}
if (ev.key === "Enter" && ev.target instanceof HTMLInputElement && ev.target.id === "kh-gs-leave-reason-input") {
ev.preventDefault();
document.querySelector('[data-testid="gs-leave-reason-save-btn"]')?.click();
return;
}
if (ev.key === "Escape") {
if (state.pendingRolePermissionsModal) {
state.pendingRolePermissionsModal = null;
renderApp();
} else if (state.editingUser) {
state.editingUser = null;
renderApp();
} else if (state.confirmDeleteBill || state.confirmDeleteAction) {
state.confirmDeleteBill = null;
state.confirmDeleteAction = null;
renderApp();
} else if (state.historyImagePreview) {
if (!state.historyImagePreview.deleting) {
state.historyImagePreview = null;
renderApp();
}
} else if (state.adminPanel?.utrRejectModal) {
if (!state.adminPanel.utrRejectModal.submitting) {
state.adminPanel.utrRejectModal = null;
renderApp();
}
} else if (state.profileZoomPhoto) {
if (!state.profileZoomPhoto.deletingPhotoOnly) {
state.profileZoomPhoto = null;
renderApp();
}
} else if (state.receiptBill) {
state.receiptBill = null;
state.receiptWhatsAppMenuOpen = false;
renderApp();
} else if (state.globalSearchProfileKey) {
state.globalSearchProfileKey = null;
state.globalSearchProfileFallback = null;
resetGsLeaveReasonState();
renderApp();
} else if (state.profileOpen) {
if (state.profileSubPage) {
if (typeof applyProfileBackNavigation === "function") applyProfileBackNavigation(state);
else state.profileSubPage = null;
} else {
state.profileOpen = false;
}
renderApp();
} else if (state.settingsOpen) {
state.settingsOpen = false;
renderApp();
} else if (state.headerModal === "notifications" || state.headerModal === "expenses" || state.headerModal === "landFd") {
state.headerModal = null;
renderApp();
} else if (state.profilePopoverOpen) {
state.profilePopoverOpen = false;
renderApp();
} else if (state.searchOpen) {
state.searchOpen = false;
renderApp();
} else if (state.rhReactivateModal) {
if (!state.rhReactivateModal.submitting) {
state.rhReactivateModal = null;
renderApp();
}
} else if (state.rhLeaveReasonEditing) {
if (!state.rhLeaveReasonSaving) {
state.rhLeaveReasonEditing = false;
state.rhLeaveReasonDraft = "";
state.rhLeaveReasonError = "";
renderApp();
}
} else if (state.rhViewingProfile) {
if (!state.rhLeaveReasonSaving) {
state.rhViewingProfile = null;
renderApp();
}
} else if (state.privateChat.open) {
state.privateChat.open = false;
state.privateChat.confirmClearOpen = false;
unsubscribeActivePrivateChatMessages();
renderApp();
}
}
});
// Smooth Full-Screen Dragging for Private Live Chat Floating Window (Mouse & Touch)
const chatDrag = { active: false, startX: 0, startY: 0, origX: 0, origY: 0, width: 390, height: 560 };
document.addEventListener("pointerdown", (ev) => {
if (ev.button !== 0 && ev.pointerType === "mouse") return;
const target = ev.target;
if (!(target instanceof Element)) return;
const handle = target.closest("#kh-chat-drag-handle");
if (!handle || target.closest("button")) return;
const winEl = document.getElementById("kh-private-chat-window");
if (!winEl) return;
const rect = winEl.getBoundingClientRect();
chatDrag.active = true;
chatDrag.startX = ev.clientX;
chatDrag.startY = ev.clientY;
chatDrag.origX = rect.left;
chatDrag.origY = rect.top;
chatDrag.width = rect.width;
chatDrag.height = rect.height;
winEl.classList.add("kh-chat-dragging");
document.body.style.userSelect = "none";
});
window.addEventListener("pointermove", (ev) => {
if (!chatDrag.active) return;
const winEl = document.getElementById("kh-private-chat-window");
if (!winEl) return;
const nextPos = clampPrivateChatPos(
chatDrag.origX + (ev.clientX - chatDrag.startX),
chatDrag.origY + (ev.clientY - chatDrag.startY),
chatDrag.width,
chatDrag.height
);
state.privateChat.pos = nextPos;
winEl.style.left = `${nextPos.x}px`;
winEl.style.top = `${nextPos.y}px`;
});
const endChatDrag = () => {
if (!chatDrag.active) return;
chatDrag.active = false;
document.body.style.userSelect = "";
const winEl = document.getElementById("kh-private-chat-window");
if (winEl) winEl.classList.remove("kh-chat-dragging");
};
window.addEventListener("pointerup", endChatDrag);
window.addEventListener("pointercancel", endChatDrag);
// Lightbox Drag-to-Pan (mouse + touch via Pointer Events)
const zoomPan = { active: false, startX: 0, startY: 0, origX: 0, origY: 0 };
document.addEventListener("pointerdown", (ev) => {
const vp = ev.target instanceof Element ? ev.target.closest("#kh-zoom-viewport") : null;
if (!vp || !state.profileZoomPhoto) return;
zoomPan.active = true;
zoomPan.startX = ev.clientX;
zoomPan.startY = ev.clientY;
zoomPan.origX = Number(state.profileZoomPhoto.panX) || 0;
zoomPan.origY = Number(state.profileZoomPhoto.panY) || 0;
document.body.style.userSelect = "none";
});
window.addEventListener("pointermove", (ev) => {
if (!zoomPan.active || !state.profileZoomPhoto) return;
const nextX = Math.round(zoomPan.origX + (ev.clientX - zoomPan.startX));
const nextY = Math.round(zoomPan.origY + (ev.clientY - zoomPan.startY));
state.profileZoomPhoto.panX = nextX;
state.profileZoomPhoto.panY = nextY;
const imgEl = document.getElementById("kh-zoom-img");
if (imgEl) {
const sc = Number(state.profileZoomPhoto.scale) || 1;
imgEl.style.transform = `translate(${nextX}px, ${nextY}px) scale(${sc})`;
}
});
const endZoomPan = () => {
if (!zoomPan.active) return;
zoomPan.active = false;
document.body.style.userSelect = "";
};
window.addEventListener("pointerup", endZoomPan);
window.addEventListener("pointercancel", endZoomPan);
window.addEventListener("resize", () => {
if (typeof updateHistoryTableScrollbarThumb === "function") updateHistoryTableScrollbarThumb();
if (!state.privateChat.open || !state.privateChat.pos) return;
const winEl = document.getElementById("kh-private-chat-window");
const nextW = Math.min(410, Math.max(300, (window.innerWidth || 1280) - 16));
const nextH = Math.min(590, Math.max(420, (window.innerHeight || 800) - 24));
const clamped = clampPrivateChatPos(state.privateChat.pos.x, state.privateChat.pos.y, nextW, nextH);
state.privateChat.pos = clamped;
if (winEl) {
winEl.style.width = `${nextW}px`;
winEl.style.height = `${nextH}px`;
winEl.style.left = `${clamped.x}px`;
winEl.style.top = `${clamped.y}px`;
}
});
// Re-sync directly from Google Sheets when returning to the tab so manual sheet deletions reflect immediately
const syncOnFocus = () => {
if (!state.session || state.accountBlockedModal) return;
if (state.headerModal || state.settingsOpen || state.profileOpen || state.calcDraft || state.profileDraft || state.confirmDeleteBill || state.confirmDeleteAction) return;
if (Date.now() - state.lastSheetSyncMs < 5000) return;
refreshWorkspaceFromSheets(true);
};
window.addEventListener("focus", syncOnFocus);
document.addEventListener("visibilitychange", () => {
if (document.visibilityState === "visible") syncOnFocus();
});
}
if (document.readyState === "loading") {
document.addEventListener("DOMContentLoaded", () => {
bootstrap().catch((err) => {
console.error("KirayaHub bootstrap error:", err);
});
});
} else {
bootstrap().catch((err) => {
console.error("KirayaHub bootstrap error:", err);
});
}

