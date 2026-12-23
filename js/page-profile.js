/* ============================================================================
 * KIRAYAHUB SITE 2 — PROFILE & SETTINGS PAGE (profile.html)
 * Admin Profile Hub, User Management, Role Permissions, Theme, Property/Flat/Renter Forms
 * ========================================================================== */
"use strict";

const PROFILE_MENU_COLUMNS = [
  {
    key: "app_preferences",
    heading: "APP & PREFERENCES",
    items: [
      { key: "createUser", label: "Create User ID", icon: "user-plus", iconClass: "text-blue-400", bgClass: "bg-blue-500/15" },
      { key: "registerUser", label: "Register User", icon: "users", iconClass: "text-indigo-400", bgClass: "bg-indigo-500/15" },
      { key: "deleteCenter", label: "Delete Center", icon: "trash-2", iconClass: "text-rose-400", bgClass: "bg-rose-500/15" },
      { key: "appDownload", label: "App Download", icon: "smartphone", iconClass: "text-sky-400", bgClass: "bg-sky-500/15" },
    ],
  },
  {
    key: "account_security",
    heading: "ACCOUNT & SECURITY",
    items: [
      { key: "personalDetails", label: "Change Personal Details", icon: "user-cog", iconClass: "text-sky-400", bgClass: "bg-sky-500/15" },
      { key: "changePassword", label: "Change Password", icon: "key-round", iconClass: "text-amber-400", bgClass: "bg-amber-500/15" },
      { key: "changeTheme", label: "Change Theme", icon: "palette", iconClass: "text-cyan-400", bgClass: "bg-cyan-500/15" },
    ],
  },
];

const PROFILE_ADD_PROPERTY_SECTION = {
  key: "property_renter_management",
  heading: "PROPERTY & RENTER MANAGEMENT",
  items: [
    { key: "addProperty", label: "Add Property", icon: "building-2", iconClass: "text-blue-400", bgClass: "bg-blue-500/15" },
    { key: "addFlat", label: "Add Flat", icon: "door-open", iconClass: "text-indigo-400", bgClass: "bg-indigo-500/15" },
    { key: "addRenter", label: "Add Renters", icon: "user-plus", iconClass: "text-emerald-400", bgClass: "bg-emerald-500/15" },
    { key: "editProperty", label: "Edit Property", icon: "pencil", iconClass: "text-amber-400", bgClass: "bg-amber-500/15" },
  ],
};

const PROFILE_SUBPAGE_TITLES = {
  createUser: "Create User ID",
  registerUser: "Register User",
  deleteCenter: "Delete Center",
  appDownload: "App Download",
  personalDetails: "Change Personal Details",
  changePassword: "Change Password",
  changeTheme: "Change Theme",
  addProperty: "Add Property",
  addFlat: "Add Flat",
  addRenter: "Add Renters",
  editProperty: "Edit Property",
};

const VALID_PROFILE_SUBPAGES = new Set(Object.keys(PROFILE_SUBPAGE_TITLES));

function getProfileSubPageTitle(subPage) {
  return PROFILE_SUBPAGE_TITLES[String(subPage || "").trim()] || "Profile & Settings";
}

function buildProfileIdentitySummary(session, adminAccount) {
  const name = String(adminAccount?.name || session?.name || "Admin").trim() || "Admin";
  const userId = String(adminAccount?.userId || session?.userId || "ADM-1001").trim() || "ADM-1001";
  const roleRaw = String(adminAccount?.role || session?.role || "admin").trim();
  const roleLabel = roleRaw ? roleRaw.charAt(0).toUpperCase() + roleRaw.slice(1).toLowerCase() : "Admin";
  const email = String(adminAccount?.email || session?.email || "").trim();
  const mobile = String(adminAccount?.mobile || session?.mobile || "").trim();
  const initials =
    (name || email || "A")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "A";
  return {
    name,
    userId,
    roleLabel,
    email,
    mobile,
    initials,
    detailsPrefix: email || userId,
    statusText: "Verified Active",
  };
}

function validatePersonalDetailsInput(raw = {}) {
  const name = String(raw.name || "").trim();
  const email = String(raw.email || "").trim().toLowerCase();
  const mobileRaw = String(raw.mobile || "").trim();
  const draft = { name, email, mobile: mobileRaw };
  if (!name) {
    return { ok: false, error: "Please enter a valid display name.", draft };
  }
  if (!email) {
    return { ok: false, error: "Email ID is required. Please enter a valid Email ID.", draft };
  }
  if (/\s/.test(email)) {
    return { ok: false, error: "Please enter a valid Email ID.", draft };
  }
  let cleanedMobile = "";
  if (mobileRaw) {
    const digits = mobileRaw.replace(/\D/g, "");
    if (digits.length === 10) {
      cleanedMobile = digits;
    } else if (digits.length === 12 && digits.startsWith("91")) {
      cleanedMobile = digits.slice(2);
    } else if (digits.length === 11 && digits.startsWith("0")) {
      cleanedMobile = digits.slice(1);
    } else {
      return { ok: false, error: "Please enter a valid 10-digit Mobile Number.", draft };
    }
  }
  return {
    ok: true,
    cleaned: { name, email, mobile: cleanedMobile },
    draft: { ...draft, mobile: cleanedMobile || mobileRaw },
  };
}

function evaluateChangePasswordInput(rawPass1, rawPass2) {
  const pass1 = String(rawPass1 ?? "");
  const pass2 = String(rawPass2 ?? "");
  const lengthValid = pass1.length >= 6 && pass1.length <= 20;
  const matchValid = pass1.length > 0 && pass2.length > 0 && pass1 === pass2;
  const shouldShowLengthError =
    (pass1.length > 0 && !lengthValid) || (pass1.length === 0 && pass2.length > 0);
  const lengthError = shouldShowLengthError
    ? "Password must be between 6 and 20 characters."
    : "";
  const matchError = pass2.length > 0 && pass1 !== pass2 ? "Passwords do not match." : "";
  return {
    pass1,
    pass2,
    lengthValid,
    matchValid,
    canSave: lengthValid && matchValid,
    lengthError,
    matchError,
  };
}

function syncChangePasswordFormState() {
  const pass1El = document.getElementById("kh-prof-pass1");
  const pass2El = document.getElementById("kh-prof-pass2");
  if (!pass1El || !pass2El) return null;
  if (pass1El.value.length > 20) pass1El.value = pass1El.value.slice(0, 20);
  if (pass2El.value.length > 20) pass2El.value = pass2El.value.slice(0, 20);
  const res = evaluateChangePasswordInput(pass1El.value, pass2El.value);
  const countEl = document.getElementById("kh-prof-pass-count");
  if (countEl) countEl.textContent = `${res.pass1.length}/20`;
  const lenErrEl = document.getElementById("kh-prof-pass-length-err");
  if (lenErrEl) {
    lenErrEl.textContent = res.lengthError;
    lenErrEl.classList.toggle("hidden", !res.lengthError);
  }
  const matchErrEl = document.getElementById("kh-prof-pass-match-err");
  if (matchErrEl) {
    matchErrEl.textContent = res.matchError;
    matchErrEl.classList.toggle("hidden", !res.matchError);
  }
  const submitBtn = document.getElementById("kh-prof-pass-submit-btn");
  if (submitBtn) submitBtn.disabled = !res.canSave;
  return res;
}

function toggleChangePasswordVisibility(targetInputId, toggleBtn) {
  const inputEl = document.getElementById(String(targetInputId || ""));
  if (!inputEl) return false;
  const nextShow = inputEl.type === "password";
  inputEl.type = nextShow ? "text" : "password";
  const btn =
    toggleBtn ||
    document.querySelector(`[data-toggle-pass-vis="${String(targetInputId || "")}"]`);
  if (btn) {
    btn.setAttribute("aria-pressed", nextShow ? "true" : "false");
    btn.setAttribute("aria-label", nextShow ? "Hide password" : "Show password");
    btn.innerHTML = iconHtml(nextShow ? "eye-off" : "eye", "h-4 w-4");
  }
  if (typeof refreshIcons === "function") refreshIcons();
  return nextShow;
}

function resolveCurrentSavedProfileEmail(session, users = []) {
  const list = Array.isArray(users) ? users : [];
  const adminAccount =
    list.find((u) => u && session && u.id === session.id) ||
    list.find(
      (u) =>
        u &&
        session &&
        String(u.email || "").trim() &&
        String(u.email || "").trim().toLowerCase() === String(session.email || "").trim().toLowerCase()
    ) ||
    list.find((u) => u && session && isSameUserAccount(session, u)) ||
    null;
  return String(adminAccount?.email || session?.email || "").trim().toLowerCase();
}

function shouldRequireEmailOtpForPersonalDetails(currentSavedEmail, nextEmail) {
  const current = String(currentSavedEmail || "").trim().toLowerCase();
  const next = String(nextEmail || "").trim().toLowerCase();
  if (!next) return false;
  return current !== next;
}

function applyProfileSubPageOpen(targetState, subPage) {
  if (!targetState || typeof targetState !== "object") return targetState;
  const key = String(subPage || "").trim();
  if (!VALID_PROFILE_SUBPAGES.has(key)) return targetState;
  targetState.profileOpen = true;
  targetState.profileSubPage = key;
  targetState.profileFormError = null;
  targetState.profilePersonalDraft = null;
  targetState.profileEmailOtp = null;
  targetState.profileEmailOtpSending = false;
  if (key === "createUser") {
    targetState.createUserError = null;
  }
  if (key === "addRenter") {
    targetState.addRenterAadhaarMatched = null;
    targetState.addRenterUniqueId = computeNextSequentialUniqueId(targetState.workspace, targetState.users);
    targetState.uniqueIdStatus = "idle";
    targetState.uniqueIdFeedback = "";
  }
  if (key === "editProperty") {
    targetState.editPropSelectedId = null;
  }
  return targetState;
}

function applyProfileBackNavigation(targetState) {
  if (!targetState || typeof targetState !== "object") return targetState;
  targetState.profileOpen = true;
  targetState.profileSubPage = null;
  targetState.profileFormError = null;
  targetState.profilePersonalDraft = null;
  targetState.profileEmailOtp = null;
  targetState.profileEmailOtpSending = false;
  targetState.createUserError = null;
  return targetState;
}

function syncCreateUserRoleFieldsVisibility() {
  const roleEl = document.getElementById("kh-cu-role");
  const uniqueIdField = document.getElementById("kh-cu-uniqueid-field");
  const scopeFields = document.getElementById("kh-cu-scope-fields");
  if (!roleEl) return;
  const showRenterFields = isRenterCreateUserRole(roleEl.value);
  if (uniqueIdField) uniqueIdField.classList.toggle("hidden", !showRenterFields);
  if (scopeFields) scopeFields.classList.toggle("hidden", !showRenterFields);
}

function applyCreateUserUniqueIdLookup(rawValue) {
  const statusEl = document.getElementById("kh-cu-uniqueid-status");
  const errEl = document.getElementById("kh-cu-error");
  const nameEl = document.getElementById("kh-cu-name");
  const emailEl = document.getElementById("kh-cu-user");
  const passEl = document.getElementById("kh-cu-pass");
  const propEl = document.getElementById("kh-cu-prop");
  const flatEl = document.getElementById("kh-cu-flat");
  const normalizedId = normalizeUniqueIdForAccount(rawValue);
  if (!normalizedId) {
    state.createUserMatchedRecord = null;
    if (statusEl) statusEl.innerHTML = "";
    return;
  }
  const activePool = [...state.users, ...(state.session ? [state.session] : [])].filter(
    (u) => u && (!u.id || !state.deletedUserDocIds?.has(u.id))
  );
  const evalRes = evaluateUniqueIdForAccountCreation(normalizedId, activePool);
  const fillSource = evalRes.pastRecord || (evalRes.existingAccount ? {
    uniqueId: normalizedId,
    name: String(evalRes.existingAccount.name || "").trim(),
    propertyName: String(evalRes.existingAccount.assignedProperty || "").trim(),
    flatName: String(evalRes.existingAccount.assignedFlat || "").trim(),
    mobile: String(evalRes.existingAccount.mobile || "").trim(),
    email: String(evalRes.existingAccount.email || "").trim(),
    aadhaar: String(evalRes.existingAccount.aadhaar || "").trim(),
    source: "activeAccount",
  } : null);
  const mappedEmail = fillSource ? String(fillSource.uniqueId || normalizedId).trim() : "";
  const mappedPass = fillSource ? (extractClean10DigitMobile(fillSource.mobile) || String(fillSource.mobile || "").trim()) : "";
  if (fillSource) {
    state.createUserMatchedRecord = fillSource;
    if (emailEl && mappedEmail) emailEl.value = mappedEmail;
    if (nameEl && fillSource.name) nameEl.value = fillSource.name;
    if (passEl && mappedPass) passEl.value = mappedPass;
    if (propEl && fillSource.propertyName) propEl.value = fillSource.propertyName;
    if (flatEl && fillSource.flatName) flatEl.value = fillSource.flatName;
  } else {
    state.createUserMatchedRecord = null;
  }
  if (evalRes.isDuplicateActive) {
    if (statusEl) {
      statusEl.innerHTML = `<span class="text-rose-300 font-semibold">${esc(evalRes.errorMessage)}</span>`;
    }
  } else if (evalRes.pastRecord) {
    const filledParts = [
      mappedEmail ? "Email ID" : "",
      evalRes.pastRecord.name ? "Name" : "",
      mappedPass ? "Password" : "",
      evalRes.pastRecord.propertyName ? "Property" : "",
      evalRes.pastRecord.flatName ? "Flat" : "",
    ].filter(Boolean);
    if (statusEl) {
      statusEl.innerHTML = `<span class="text-emerald-300 font-semibold">Record found — auto-filled ${esc(filledParts.join(", ") || "saved details")}.</span>`;
    }
    if (state.createUserError && /Unique ID/i.test(state.createUserError)) {
      state.createUserError = null;
      if (errEl) errEl.innerHTML = "";
    }
  } else {
    if (statusEl) statusEl.innerHTML = "";
    if (state.createUserError && /Unique ID/i.test(state.createUserError)) {
      state.createUserError = null;
      if (errEl) errEl.innerHTML = "";
    }
  }
}

function isAddRenterFormActive() {
  return Boolean(state.currentPage === "profile" && state.profileSubPage === "addRenter");
}

function syncAddRenterFirebaseUsersBackground() {
  if (!getFirebaseDb()) return;
  fetchFirebaseUsers(state.users)
    .then((liveUsers) => {
      if (Array.isArray(liveUsers) && liveUsers.length > 0) {
        const merged = new Map();
        for (const u of [...liveUsers, ...(state.users || [])]) {
          if (u && u.id) merged.set(u.id, u);
        }
        state.users = Array.from(merged.values());
        if (isAddRenterFormActive()) {
          const aadhaarEl = document.getElementById("kh-renter-aadhaar");
          if (aadhaarEl && normalizeAadhaarDigits(aadhaarEl.value).length === 12 && !state.addRenterAadhaarMatched) {
            handleAddRenterAadhaarInput(aadhaarEl.value);
          }
        }
      }
    })
    .catch(() => {});
}

function syncAddRenterPaymentModeUI(modeVal) {
  const modeEl = document.getElementById("kh-renter-mode");
  const rawMode = String(modeVal ?? (modeEl ? modeEl.value : "Advance")).trim();
  const lowMode = rawMode.toLowerCase();
  const resolvedMode =
    lowMode === "rent in arrears" || lowMode === "postpaid" || lowMode === "arrears"
      ? "Rent in Arrears"
      : "Advance";
  if (modeEl) modeEl.value = resolvedMode;
  const modeBtns = document.querySelectorAll("[data-renter-mode-opt]");
  modeBtns.forEach((btn) => {
    const optVal = btn.getAttribute("data-renter-mode-opt");
    const isAct = optVal === resolvedMode;
    btn.classList.toggle("is-active", isAct);
    btn.setAttribute("aria-pressed", isAct ? "true" : "false");
    const chk = btn.querySelector(".kh-ar-mode-check");
    if (chk) chk.classList.toggle("hidden", !isAct);
  });
}

function updateUniqueIdUI() {
  const input = document.getElementById("renter-unique-id");
  const badge = document.getElementById("kh-uid-badge");
  const fb = document.getElementById("kh-uid-feedback-slot");
  const btn = document.getElementById("kh-add-renter-submit");
  if (!input || !badge || !fb || !btn) return;
  if (!state.addRenterAadhaarMatched && !String(state.addRenterUniqueId || "").trim()) {
    state.addRenterUniqueId = computeNextSequentialUniqueId(state.workspace, state.users);
  }
  if (state.addRenterUniqueId && input.value !== state.addRenterUniqueId) {
    input.value = state.addRenterUniqueId;
  }
  const pillValEl = document.getElementById("kh-add-renter-uid-pill-val");
  if (pillValEl && state.addRenterUniqueId) {
    pillValEl.textContent = state.addRenterUniqueId;
  }
  const st = state.uniqueIdStatus;
  input.classList.remove("kh-unique-id-taken", "border-red-500", "ring-1", "ring-red-500/40", "kh-unique-id-available", "border-emerald-500", "ring-emerald-500/40", "border-white/20");
  if (st === "taken") {
    input.classList.add("kh-unique-id-taken", "border-red-500", "ring-1", "ring-red-500/40");
    input.setAttribute("aria-invalid", "true");
    badge.innerHTML = `<span data-testid="unique-id-status-taken" aria-label="Unique ID already taken">❌</span>`;
  } else if (st === "available" || st === "matched_aadhaar") {
    input.classList.add("kh-unique-id-available", "border-emerald-500", "ring-1", "ring-emerald-500/40");
    input.setAttribute("aria-invalid", "false");
    badge.innerHTML = `<span data-testid="unique-id-status-available" aria-label="${st === "matched_aadhaar" ? "Unique ID matched by Aadhaar" : "Unique ID available"}">✅</span>`;
  } else if (st === "checking") {
    input.classList.add("border-white/20");
    input.setAttribute("aria-invalid", "false");
    badge.innerHTML = `<span data-testid="unique-id-status-checking" class="text-sky-400">⏳</span>`;
  } else {
    input.classList.add("border-white/20");
    input.setAttribute("aria-invalid", "false");
    badge.innerHTML = "";
  }
  if (state.uniqueIdFeedback) {
    const cls =
      st === "taken"
        ? "border-red-300 bg-red-50 text-red-700"
        : st === "available" || st === "matched_aadhaar"
        ? "border-emerald-300 bg-emerald-50 text-emerald-800"
        : st === "error"
        ? "border-amber-300 bg-amber-50 text-amber-800"
        : "border-sky-300 bg-sky-50 text-sky-800";
    const sym = st === "taken" ? `<span aria-hidden="true">❌</span>` : st === "available" || st === "matched_aadhaar" ? `<span aria-hidden="true">✅</span>` : "";
    fb.innerHTML = `<div data-testid="unique-id-feedback" role="${st === "taken" || st === "error" ? "alert" : "status"}" class="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${cls}">${sym}<span>${esc(state.uniqueIdFeedback)}</span></div>`;
  } else {
    fb.innerHTML = "";
  }
  btn.disabled = !canSubmitWithUniqueId({
    uniqueId: state.addRenterUniqueId,
    status: state.uniqueIdStatus,
    hasFlats: state.workspace.flats.some((f) => isFlatVacantForRenter(f)),
    isSubmitting: state.submittingRenter,
  });
}

function applyAadhaarRenterMatchToForm(match) {
  const uidInput = document.getElementById("renter-unique-id");
  const nameInput = document.getElementById("kh-renter-name");
  if (state.uniqueIdTimer) {
    clearTimeout(state.uniqueIdTimer);
    state.uniqueIdTimer = null;
  }
  state.uniqueIdReqSeq += 1;
  state.addRenterAadhaarMatched = match;
  state.addRenterUniqueId = match.uniqueId;
  if (uidInput) uidInput.value = match.uniqueId;
  const pillValEl = document.getElementById("kh-add-renter-uid-pill-val");
  if (pillValEl) pillValEl.textContent = match.uniqueId;
  if (nameInput && match.renterName) nameInput.value = match.renterName;
  state.uniqueIdStatus = "matched_aadhaar";
  const nameLabel = match.renterName || "Returning Renter";
  state.uniqueIdFeedback = match.isActiveOnFlat
    ? `Returning Renter Found (${nameLabel}${match.activeFlatName ? ` • Currently in ${match.activeFlatName}` : ""}) — Existing Unique ID (${match.uniqueId}) & Name auto-filled.`
    : `Returning Renter Found (${nameLabel}) — Existing Unique ID (${match.uniqueId}) & Name auto-filled. Ready to reactivate & assign.`;
  updateUniqueIdUI();
}

function handleAddRenterAadhaarInput(rawAadhaar) {
  const digits = normalizeAadhaarDigits(rawAadhaar);
  const uidInput = document.getElementById("renter-unique-id");
  const nameInput = document.getElementById("kh-renter-name");
  state.aadhaarLookupReqSeq = (state.aadhaarLookupReqSeq || 0) + 1;
  const lookupSeq = state.aadhaarLookupReqSeq;
  const localMatch =
    digits.length === 12
      ? findExistingRenterByAadhaar(digits, {
          properties: state.workspace.properties,
          flats: state.workspace.flats,
          renterHistory: state.workspace.renterHistory,
          usedUniqueIdRecords: state.workspace.usedUniqueIdRecords || [],
          users: state.users,
          deletedUserArchives: loadLocalFallback(STORAGE_KEYS.DELETED_USER_RECORDS, []),
          deletedUserDocIds: state.deletedUserDocIds,
        })
      : null;
  if (localMatch && localMatch.uniqueId) {
    applyAadhaarRenterMatchToForm(localMatch);
    return;
  }
  if (state.addRenterAadhaarMatched) {
    const prev = state.addRenterAadhaarMatched;
    state.addRenterAadhaarMatched = null;
    if (nameInput && nameInput.value === prev.renterName) {
      nameInput.value = "";
    }
    const nextAutoUid = computeNextSequentialUniqueId(state.workspace, state.users);
    state.addRenterUniqueId = nextAutoUid;
    if (uidInput) uidInput.value = nextAutoUid;
    state.uniqueIdStatus = "idle";
    state.uniqueIdFeedback = "";
    updateUniqueIdUI();
  }
  if (digits.length === 12) {
    if (!state.addRenterAadhaarMatched && state.uniqueIdStatus === "idle") {
      state.uniqueIdStatus = "checking";
      state.uniqueIdFeedback = "Checking Aadhaar for existing renter...";
      updateUniqueIdUI();
    }
    lookupRenterByAadhaarInSheets(digits)
      .then((res) => {
        if (state.aadhaarLookupReqSeq !== lookupSeq || !isAddRenterFormActive()) return;
        const latestEl = document.getElementById("kh-renter-aadhaar");
        if (!latestEl || normalizeAadhaarDigits(latestEl.value) !== digits) return;
        if (res.ok && res.found && res.match && res.match.uniqueId) {
          applyAadhaarRenterMatchToForm(res.match);
          return;
        }
        if (state.uniqueIdStatus === "checking" && !state.addRenterAadhaarMatched) {
          const nextAutoUid = computeNextSequentialUniqueId(state.workspace, state.users);
          state.addRenterUniqueId = nextAutoUid;
          const curInput = document.getElementById("renter-unique-id");
          if (curInput) curInput.value = nextAutoUid;
          state.uniqueIdStatus = "idle";
          state.uniqueIdFeedback = "";
          updateUniqueIdUI();
        }
      })
      .catch(() => {
        if (state.aadhaarLookupReqSeq !== lookupSeq) return;
        if (state.uniqueIdStatus === "checking" && !state.addRenterAadhaarMatched) {
          const nextAutoUid = computeNextSequentialUniqueId(state.workspace, state.users);
          state.addRenterUniqueId = nextAutoUid;
          const curInput = document.getElementById("renter-unique-id");
          if (curInput) curInput.value = nextAutoUid;
          state.uniqueIdStatus = "idle";
          state.uniqueIdFeedback = "";
          updateUniqueIdUI();
        }
      });
  } else if (state.uniqueIdStatus === "checking" && !state.addRenterAadhaarMatched) {
    const nextAutoUid = computeNextSequentialUniqueId(state.workspace, state.users);
    state.addRenterUniqueId = nextAutoUid;
    if (uidInput) uidInput.value = nextAutoUid;
    state.uniqueIdStatus = "idle";
    state.uniqueIdFeedback = "";
    updateUniqueIdUI();
  }
}

function triggerUniqueIdCheck(rawVal) {
  const cleaned = normalizeUniqueId(rawVal);
  state.addRenterUniqueId = cleaned;
  if (state.uniqueIdTimer) clearTimeout(state.uniqueIdTimer);
  state.uniqueIdReqSeq += 1;
  const seq = state.uniqueIdReqSeq;
  if (!cleaned) {
    state.uniqueIdStatus = "idle";
    state.uniqueIdFeedback = "";
    updateUniqueIdUI();
    return;
  }
  if (
    isUniqueIdTakenLocally(
      cleaned,
      state.workspace.flats,
      state.workspace.renterHistory,
      state.workspace.usedUniqueIds || []
    )
  ) {
    state.uniqueIdStatus = "taken";
    state.uniqueIdFeedback = UNIQUE_ID_TAKEN_MESSAGE;
    updateUniqueIdUI();
    return;
  }
  state.uniqueIdStatus = "checking";
  state.uniqueIdFeedback = "Checking Unique ID availability...";
  updateUniqueIdUI();
  state.uniqueIdTimer = setTimeout(async () => {
    const res = await checkUniqueIdAvailability(cleaned);
    if (state.uniqueIdReqSeq !== seq) return;
    if (!res.ok) {
      state.uniqueIdStatus = "error";
      state.uniqueIdFeedback = res.error || "Unable to check Unique ID right now. Please try again.";
    } else if (res.taken) {
      state.uniqueIdStatus = "taken";
      state.uniqueIdFeedback = UNIQUE_ID_TAKEN_MESSAGE;
    } else {
      state.uniqueIdStatus = "available";
      state.uniqueIdFeedback = UNIQUE_ID_AVAILABLE_MESSAGE;
    }
    updateUniqueIdUI();
  }, 350);
}

function renderAddManagementSubPageBody(sub) {
  const properties = sortPropertiesByName(state.workspace.properties);
  const flats = state.workspace.flats;
  if (sub === "addProperty") {
    return `
      <form id="kh-add-prop-form" autocomplete="off" class="space-y-4 text-sm" data-testid="add-property-form">
        <div id="kh-add-prop-error"></div>
        <div><label for="kh-prop-name" class="block text-xs font-semibold text-slate-300 mb-1.5">Building / Property Name *</label><input id="kh-prop-name" type="text" required autocomplete="off" placeholder="e.g. Sapphire Residency" data-testid="add-property-name-input" class="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3.5 text-white outline-none focus:border-[#007BFF]" /></div>
        <div><label for="kh-prop-addr" class="block text-xs font-semibold text-slate-300 mb-1.5">Property Location Address</label><input id="kh-prop-addr" type="text" autocomplete="off" placeholder="Plot, Sector, City" class="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3.5 text-white outline-none focus:border-[#007BFF]" /></div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><label for="kh-prop-upi" class="block text-xs font-semibold text-slate-300 mb-1.5">Property UPI ID / VPA</label><input id="kh-prop-upi" type="text" autocomplete="off" placeholder="building@okhdfcbank" data-testid="add-property-upi-input" class="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3.5 font-mono text-amber-200 outline-none focus:border-[#007BFF]" /></div>
          <div><label for="kh-prop-upiname" class="block text-xs font-semibold text-slate-300 mb-1.5">Owner UPI Name</label><input id="kh-prop-upiname" name="upiDisplayName" type="text" autocomplete="off" value="" placeholder="Owner / Estate Name" data-testid="add-property-upiname-input" class="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3.5 text-white outline-none focus:border-[#007BFF]" /></div>
        </div>
        <div><label for="kh-prop-phone" class="block text-xs font-semibold text-slate-300 mb-1.5">Owner Contact Phone (+91)</label><input id="kh-prop-phone" type="tel" inputmode="numeric" maxlength="14" autocomplete="tel" data-kh-phone-input="true" value="+91 " placeholder="+91 9876543210" class="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3.5 font-mono text-white outline-none focus:border-[#007BFF]" /></div>
        <div class="pt-4 border-t border-white/10 flex items-center justify-end gap-3">
          <button type="button" data-profile-back="true" data-testid="profile-subpage-cancel-btn" class="kh-profile-cancel-btn h-11 sm:h-10 px-4 rounded-xl text-sm font-semibold cursor-pointer">Cancel</button>
          <button type="submit" data-testid="add-property-submit-btn" class="kh-profile-primary-btn h-11 sm:h-10 px-5 rounded-xl bg-[#007BFF] hover:bg-blue-600 disabled:opacity-60 disabled:cursor-not-allowed text-sm font-bold text-white cursor-pointer">Save Property</button>
        </div>
      </form>`;
  }
  if (sub === "addFlat") {
    const defPropId = state.selectedPropertyId || properties[0]?.id || "";
    return `
      <form id="kh-add-flat-form" class="space-y-4 text-sm" data-testid="add-flat-form">
        <div id="kh-add-flat-error"></div>
        <div><label for="kh-flat-prop" class="block text-xs font-semibold text-slate-300 mb-1.5">Select Property *</label><select id="kh-flat-prop" data-testid="add-flat-property-select" class="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3.5 text-white outline-none focus:border-[#007BFF]">${properties.length > 0 ? properties.map((p) => `<option value="${esc(p.id)}" ${p.id === defPropId ? "selected" : ""}>${esc(p.name)}</option>`).join("") : `<option value="" disabled selected>No properties available</option>`}</select></div>
        <div><label for="kh-flat-name" class="block text-xs font-semibold text-slate-300 mb-1.5">Flat Name / Number *</label><input id="kh-flat-name" type="text" required placeholder="e.g. Flat 305" data-testid="add-flat-name-input" class="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3.5 text-white outline-none focus:border-[#007BFF]" /></div>
        <div class="pt-4 border-t border-white/10 flex items-center justify-end gap-3">
          <button type="button" data-profile-back="true" data-testid="profile-subpage-cancel-btn" class="kh-profile-cancel-btn h-11 sm:h-10 px-4 rounded-xl text-sm font-semibold cursor-pointer">Cancel</button>
          <button type="submit" data-testid="add-flat-submit-btn" ${properties.length === 0 ? "disabled" : ""} class="kh-profile-submit-indigo h-11 sm:h-10 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-sm font-bold text-white cursor-pointer">Save Flat Unit</button>
        </div>
      </form>`;
  }
  if (sub === "addRenter") {
    const today = getISTDateString();
    const vacantFlats = flats.filter((f) => isFlatVacantForRenter(f));
    const resolvedAddRenterUid = String(
      state.addRenterUniqueId || computeNextSequentialUniqueId(state.workspace, state.users)
    ).trim();
    state.addRenterUniqueId = resolvedAddRenterUid;
    const canSub = canSubmitWithUniqueId({
      uniqueId: resolvedAddRenterUid,
      status: state.uniqueIdStatus,
      hasFlats: vacantFlats.length > 0,
      isSubmitting: state.submittingRenter,
    });
    return `
      <form id="kh-add-renter-form" class="space-y-5 text-sm" data-testid="add-renter-form">
        <input id="renter-unique-id" name="uniqueId" type="text" readonly aria-readonly="true" tabindex="-1" autocomplete="off" value="${esc(resolvedAddRenterUid)}" data-testid="add-renter-unique-id-input" class="sr-only" />
        <span id="kh-uid-badge" class="sr-only"></span>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
          <div>
            <label for="kh-renter-flat" class="kh-ar-label block text-[11px] font-bold uppercase tracking-[0.06em] mb-1.5">ASSIGN TO PROPERTY &amp; FLAT <span class="kh-ar-req">*</span></label>
            <div class="relative">
              <span class="kh-ar-icon pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center justify-center">
                ${iconHtml("building-2", "h-4 w-4")}
              </span>
              <select id="kh-renter-flat" class="kh-ar-input kh-ar-select w-full h-11 rounded-lg pl-10 pr-9 text-sm font-medium outline-none appearance-none cursor-pointer">
                ${
                  vacantFlats.length > 0
                    ? vacantFlats
                        .map((f) => {
                          const p = properties.find((pr) => pr.id === f.propertyId);
                          return `<option value="${esc(f.id)}">${p ? `${esc(p.name)} — ` : ""}${esc(f.flatName)} (Vacant)</option>`;
                        })
                        .join("")
                    : `<option value="" disabled selected>No vacant properties or flats available</option>`
                }
              </select>
              <span class="kh-ar-icon pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 flex items-center justify-center">
                ${iconHtml("chevron-down", "h-4 w-4")}
              </span>
            </div>
          </div>
          <div>
            <label for="kh-renter-name" class="kh-ar-label block text-[11px] font-bold uppercase tracking-[0.06em] mb-1.5">RENTER FULL NAME <span class="kh-ar-req">*</span></label>
            <input id="kh-renter-name" type="text" required placeholder="Amit" class="kh-ar-input w-full h-11 rounded-lg px-3.5 text-sm font-medium outline-none" />
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
          <div>
            <label for="kh-renter-aadhaar" class="kh-ar-label block text-[11px] font-bold uppercase tracking-[0.06em] mb-1.5">AADHAAR NUMBER</label>
            <div class="relative">
              <span class="kh-ar-icon pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center justify-center">
                ${iconHtml("shield", "h-4 w-4")}
              </span>
              <input id="kh-renter-aadhaar" type="text" inputmode="numeric" maxlength="14" autocomplete="off" placeholder="XXXX-XXXX-XXXX" class="kh-ar-input w-full h-11 rounded-lg pl-10 pr-3.5 font-mono text-sm outline-none" />
            </div>
          </div>
          <div>
            <label for="kh-renter-rent" class="kh-ar-label block text-[11px] font-bold uppercase tracking-[0.06em] mb-1.5">MONTHLY RENT (₹) <span class="kh-ar-req">*</span></label>
            <div class="relative">
              <span class="kh-ar-icon pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold select-none">₹</span>
              <input id="kh-renter-rent" name="rentAmount" type="number" min="1" step="any" inputmode="numeric" required placeholder="15,000" data-testid="add-renter-rent-input" class="kh-ar-input w-full h-11 rounded-lg pl-8 pr-3.5 text-sm font-medium outline-none" />
            </div>
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
          <div>
            <label for="kh-renter-join" class="kh-ar-label block text-[11px] font-bold uppercase tracking-[0.06em] mb-1.5">MOVE-IN DATE</label>
            <div class="relative">
              <span class="kh-ar-icon pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center justify-center">
                ${iconHtml("calendar", "h-4 w-4")}
              </span>
              <input id="kh-renter-join" type="date" value="${today}" class="kh-ar-input w-full h-11 rounded-lg pl-10 pr-3.5 text-sm font-medium outline-none" />
            </div>
          </div>
          <div>
            <label class="kh-ar-label block text-[11px] font-bold uppercase tracking-[0.06em] mb-1.5">RENT PAYMENT MODE</label>
            <input id="kh-renter-mode" type="hidden" value="Advance" />
            <div class="kh-ar-mode-track grid grid-cols-2 h-11 rounded-lg p-1 items-center" role="group" aria-label="Rent Payment Mode">
              <button type="button" data-renter-mode-opt="Advance" data-testid="renter-mode-advance" aria-pressed="true" class="kh-ar-mode-btn is-active h-full rounded-md inline-flex items-center justify-center gap-1.5 text-xs sm:text-[13px] font-semibold transition-all cursor-pointer">
                <span class="kh-ar-mode-check inline-flex items-center">${iconHtml("check", "h-3.5 w-3.5")}</span>
                <span>Advance</span>
              </button>
              <button type="button" data-renter-mode-opt="Rent in Arrears" data-testid="renter-mode-postpaid" aria-pressed="false" class="kh-ar-mode-btn h-full rounded-md inline-flex items-center justify-center gap-1.5 text-xs sm:text-[13px] font-semibold transition-all cursor-pointer">
                <span class="kh-ar-mode-check inline-flex items-center hidden">${iconHtml("check", "h-3.5 w-3.5")}</span>
                <span>Rent in Arrears</span>
              </button>
            </div>
          </div>
        </div>
        <div id="kh-uid-feedback-slot"></div>
        <div class="kh-ar-utility-box rounded-xl p-4 sm:p-5 space-y-3">
          <div class="kh-ar-label text-[11px] font-bold uppercase tracking-[0.06em]">UTILITY RATES</div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4" data-testid="add-renter-utility-rates">
            <div><label for="kh-renter-elec-rate" class="kh-ar-sublabel block text-xs font-semibold mb-1.5">Electricity (₹/unit) <span class="kh-ar-req">*</span></label><input id="kh-renter-elec-rate" name="electricityFixedRate" type="number" min="0.01" step="any" inputmode="decimal" required placeholder="10" data-testid="add-renter-elec-rate-input" class="kh-ar-input w-full h-10 sm:h-11 rounded-lg px-3.5 text-sm font-medium outline-none" /></div>
            <div><label for="kh-renter-png-rate" class="kh-ar-sublabel block text-xs font-semibold mb-1.5">PNG (₹/unit)</label><input id="kh-renter-png-rate" name="pngFixedRate" type="number" min="0" step="any" inputmode="decimal" placeholder="50" data-testid="add-renter-png-rate-input" class="kh-ar-input w-full h-10 sm:h-11 rounded-lg px-3.5 text-sm font-medium outline-none" /></div>
            <div><label for="kh-renter-water-rate" class="kh-ar-sublabel block text-xs font-semibold mb-1.5">Water (₹/unit)</label><input id="kh-renter-water-rate" name="waterFixedRate" type="number" min="0" step="any" inputmode="decimal" placeholder="30" data-testid="add-renter-water-rate-input" class="kh-ar-input w-full h-10 sm:h-11 rounded-lg px-3.5 text-sm font-medium outline-none" /></div>
          </div>
        </div>
        <div class="pt-2 flex items-center justify-end gap-4">
          <button type="button" data-profile-back="true" data-testid="profile-subpage-cancel-btn" class="kh-ar-cancel-btn h-10 px-4 rounded-lg text-sm font-semibold cursor-pointer transition-colors">Cancel</button>
          <button id="kh-add-renter-submit" type="submit" data-testid="add-renter-submit-btn" ${canSub ? "" : "disabled"} class="kh-ar-save-btn h-10 px-6 rounded-lg text-sm font-bold text-white cursor-pointer transition-all disabled:opacity-45 disabled:cursor-not-allowed">${state.submittingRenter ? "Saving..." : "Save Renter"}</button>
        </div>
      </form>`;
  }
  const targetProp = properties.find((p) => p.id === (state.editPropSelectedId || state.selectedPropertyId)) || properties[0];
  const savedOwnerUpiName = normalizePropertyUpiDisplayName(targetProp?.upiDisplayName);
  return `
    <form id="kh-edit-prop-form" autocomplete="off" class="space-y-4 text-sm" data-testid="edit-property-form">
      <div id="kh-edit-prop-error"></div>
      <div>
        <label for="kh-edit-prop-select" class="block text-xs font-semibold text-slate-300 mb-1.5">Select Property to Edit *</label>
        <select id="kh-edit-prop-select" class="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3.5 text-white outline-none focus:border-[#007BFF]">
          ${properties.length > 0 ? properties.map((p) => `<option value="${esc(p.id)}" ${targetProp?.id === p.id ? "selected" : ""}>${esc(p.name)}</option>`).join("") : `<option value="" disabled selected>No properties available</option>`}
        </select>
      </div>
      <div><label for="kh-edit-prop-name" class="block text-xs font-semibold text-slate-300 mb-1.5">Property Name *</label><input id="kh-edit-prop-name" type="text" required autocomplete="off" value="${esc(targetProp?.name || "")}" class="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3.5 text-white outline-none focus:border-[#007BFF]" /></div>
      <div><label for="kh-edit-prop-addr" class="block text-xs font-semibold text-slate-300 mb-1.5">Full Address</label><input id="kh-edit-prop-addr" type="text" autocomplete="off" value="${esc(targetProp?.address || "")}" class="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3.5 text-white outline-none focus:border-[#007BFF]" /></div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div><label for="kh-edit-prop-upi" class="block text-xs font-semibold text-slate-300 mb-1.5">Owner UPI ID</label><input id="kh-edit-prop-upi" type="text" autocomplete="off" value="${esc(targetProp?.upiId || "")}" class="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3.5 font-mono text-white outline-none focus:border-[#007BFF]" /></div>
        <div><label for="kh-edit-prop-upiname" class="block text-xs font-semibold text-slate-300 mb-1.5">Owner UPI Name</label><input id="kh-edit-prop-upiname" name="upiDisplayName" type="text" autocomplete="off" value="${esc(savedOwnerUpiName)}" data-testid="edit-property-upiname-input" class="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3.5 text-white outline-none focus:border-[#007BFF]" /></div>
      </div>
      <div><label for="kh-edit-prop-phone" class="block text-xs font-semibold text-slate-300 mb-1.5">Owner Phone (+91)</label><input id="kh-edit-prop-phone" type="tel" inputmode="numeric" maxlength="14" autocomplete="tel" data-kh-phone-input="true" value="${esc(formatIndianPhoneDisplay(targetProp?.ownerPhone || ""))}" placeholder="+91 9876543210" class="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3.5 font-mono text-white outline-none focus:border-[#007BFF]" /></div>
      <div class="pt-4 border-t border-white/10 flex items-center justify-end gap-3">
        <button type="button" data-profile-back="true" data-testid="profile-subpage-cancel-btn" class="kh-profile-cancel-btn h-11 sm:h-10 px-4 rounded-xl text-sm font-semibold cursor-pointer">Cancel</button>
        <button type="submit" ${properties.length === 0 ? "disabled" : ""} data-testid="edit-property-submit-btn" class="kh-profile-submit-amber h-11 sm:h-10 px-5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-sm font-bold text-white cursor-pointer">Save Property Changes</button>
      </div>
    </form>`;
}

function renderSettingsTabContent(tab, opts = {}) {
  const fromProfile = Boolean(opts.fromProfile);
  const users = state.users;
  const props = sortPropertiesByName(state.workspace.properties);
  const flats = state.workspace.flats;
  if (tab === "createUser") {
    const cuRole = state.createUserRole || "renter";
    const showCuRenterFields = isRenterCreateUserRole(cuRole);
    const isRolePermRole = cuRole === "viewer" || cuRole === "manager";
    const suggestedId = generateNextUserId(users, cuRole);
    return `
      <form id="kh-create-user-form" class="space-y-4 max-w-2xl mx-auto" novalidate>
        <div class="flex items-center justify-between gap-2"><h3 class="text-base font-bold text-white">Create User ID</h3><span class="rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200">Account Module</span></div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
          <div class="sm:col-span-2">
            <label for="kh-cu-userid" class="block text-xs text-slate-300 mb-1">Auto-Generated User ID * <span id="kh-cu-prefix-hint" class="font-mono text-sky-300">(${esc(ROLE_PREFIX_MAP[cuRole] || "RNT")}-####)</span></label>
            <div class="flex items-center gap-2">
              <input id="kh-cu-userid" data-testid="create-user-id-input" type="text" required value="${esc(suggestedId)}" placeholder="e.g. RNT-1001, ADM-1001, MGR-1001, VWR-1001" class="flex-1 h-10 rounded-xl border border-white/20 bg-slate-950 px-3 font-mono text-white outline-none focus:border-[#007BFF]" />
            </div>
          </div>
          <div><label class="block text-xs text-slate-300 mb-1">Full Name *</label><input id="kh-cu-name" type="text" required placeholder="e.g. Amit Verma" class="w-full h-10 rounded-xl border border-white/20 bg-slate-950 px-3 text-white outline-none focus:border-[#007BFF]" /></div>
          <div><label for="kh-cu-user" class="block text-xs text-slate-300 mb-1">Email ID *</label><input id="kh-cu-user" type="text" inputmode="email" required autocomplete="email" placeholder="e.g. 115 or amit.301@gmail.com" class="w-full h-10 rounded-xl border border-white/20 bg-slate-950 px-3 font-mono text-white outline-none focus:border-[#007BFF]" /></div>
          <div><label class="block text-xs text-slate-300 mb-1">Set Password *</label><input id="kh-cu-pass" type="text" required placeholder="Plain-text password (min 6 chars)" class="w-full h-10 rounded-xl border border-white/20 bg-slate-950 px-3 font-mono text-white outline-none focus:border-[#007BFF]" /></div>
          <div><label class="block text-xs text-slate-300 mb-1">Assign Role *</label><select id="kh-cu-role" data-testid="create-user-role-select" class="w-full h-10 rounded-xl border border-white/20 bg-slate-950 px-3 text-white outline-none focus:border-[#007BFF]"><option value="admin"${cuRole === "admin" ? " selected" : ""}>Admin</option><option value="renter"${cuRole === "renter" ? " selected" : ""}>Renter</option><option value="viewer"${cuRole === "viewer" ? " selected" : ""}>Viewer</option><option value="manager"${cuRole === "manager" ? " selected" : ""}>Manager</option></select></div>
          <div id="kh-cu-perm-hint" data-testid="create-user-perm-hint" class="sm:col-span-2 rounded-xl border border-sky-400/35 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-200 flex items-center gap-2 ${isRolePermRole ? "" : "hidden"}">
            ${iconHtml("shield-check", "h-4 w-4 shrink-0 text-sky-300")}
            <span>Clicking <strong>Create User ID</strong> will open the <strong>Select Access Permissions</strong> popup so you can choose exact modules for this ${cuRole === "manager" ? "Manager" : "Viewer"} (Site 4).</span>
          </div>
          <div id="kh-cu-uniqueid-field" class="${showCuRenterFields ? "" : "hidden"}"><label for="kh-cu-uniqueid" class="block text-xs text-slate-300 mb-1">Unique ID *</label><input id="kh-cu-uniqueid" data-testid="create-user-uniqueid-input" type="text" autocomplete="off" placeholder="Enter Unique ID (e.g. KH-101)" class="w-full h-10 rounded-xl border border-white/20 bg-slate-950 px-3 font-mono text-white outline-none focus:border-[#007BFF]" /><div id="kh-cu-uniqueid-status" data-testid="create-user-uniqueid-status" class="mt-1 text-[11px] leading-snug"></div></div>
          <div id="kh-cu-scope-fields" class="grid grid-cols-2 gap-2${showCuRenterFields ? "" : " hidden"}">
            <div><label class="block text-xs text-slate-300 mb-1">Property Scope</label><input id="kh-cu-prop" type="text" placeholder="Building" class="w-full h-10 rounded-xl border border-white/20 bg-slate-950 px-2.5 text-xs text-white" /></div>
            <div><label class="block text-xs text-slate-300 mb-1">Flat Scope</label><input id="kh-cu-flat" type="text" placeholder="Flat 101" class="w-full h-10 rounded-xl border border-white/20 bg-slate-950 px-2.5 text-xs text-white" /></div>
          </div>
        </div>
        <div id="kh-cu-error" data-testid="create-user-error">${state.createUserError ? `<div class="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-200">${esc(state.createUserError)}</div>` : ""}</div>
        ${
          fromProfile
            ? `<div class="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button type="button" data-profile-back="true" data-testid="profile-subpage-cancel-btn" class="kh-profile-cancel-btn h-11 sm:h-10 px-4 rounded-xl text-sm font-semibold cursor-pointer">Cancel</button>
                <button type="submit" data-testid="create-user-submit-btn" class="kh-profile-primary-btn h-11 sm:h-10 px-5 rounded-xl bg-[#007BFF] hover:bg-blue-600 font-bold text-sm text-white transition cursor-pointer">Create User ID</button>
              </div>`
            : `<button type="submit" data-testid="create-user-submit-btn" class="w-full h-11 rounded-xl bg-[#007BFF] hover:bg-blue-500 font-bold text-sm text-white transition cursor-pointer">Create User ID</button>`
        }
      </form>`;
  }
  if (tab === "registerUser") {
    const q = state.registerUserSearch.trim().toLowerCase();
    const rf = state.registerRoleFilter;
    const filtered = users.filter((u) => {
      if (rf === "blocked") { if (!u.isBlocked) return false; } else { if (u.isBlocked || u.role !== rf) return false; }
      if (!q) return true;
      return [u.name, u.userId, u.email, u.uniqueId, u.renterId, u.aadhaar, u.mobile, u.assignedFlat, u.assignedProperty, ...(Array.isArray(u.activeFlats) ? u.activeFlats : [])].some((v) => String(v || "").toLowerCase().includes(q));
    });
    return `
      <div class="space-y-4">
        <div class="relative flex-1 min-w-0">
          ${iconHtml("search", "pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400")}
          <input id="kh-reg-search" type="text" value="${esc(state.registerUserSearch)}" placeholder="Search by Name, User ID, Email ID, Unique ID, Mobile, Flat..." class="w-full h-10 rounded-xl border border-white/20 bg-slate-950 pl-10 pr-10 text-sm text-white placeholder:text-slate-400 outline-none focus:border-[#007BFF]" />
          ${
            String(state.registerUserSearch || "").length > 0
              ? `<button type="button" id="kh-reg-search-clear" data-reg-search-clear="true" data-testid="reg-search-clear-btn" aria-label="Clear search" title="Clear search" class="kh-reg-search-clear-btn absolute right-2.5 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full inline-flex items-center justify-center text-slate-300 bg-white/10 hover:text-white hover:bg-white/20 transition cursor-pointer">${iconHtml("x", "h-3.5 w-3.5")}</button>`
              : ""
          }
        </div>
        <div class="flex flex-wrap items-center gap-2">
          ${[["admin","Admin"],["renter","Renter"],["viewer","Viewer"],["manager","Manager"],["blocked","Blocked"]].map(([k, lbl]) => {
            const cnt = k === "blocked" ? users.filter((u) => u.isBlocked).length : users.filter((u) => !u.isBlocked && u.role === k).length;
            return `<button type="button" data-reg-role="${k}" data-testid="reg-role-tab-${k}" class="rounded-xl border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${rf === k ? "border-[#007BFF] bg-[#007BFF] text-white" : "border-white/15 bg-white/5 text-slate-300 hover:bg-white/15"}">${lbl} (${cnt})</button>`;
          }).join("")}
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          ${
            filtered
              .map((u) => {
                const isSelfAccount = isSameUserAccount(state.session, u);
                const badge = u.isBlocked ? "BLOCKED" : u.role === "renter" ? "RENTER (UNIQUE ID)" : u.role.toUpperCase();
                const bCls = u.isBlocked ? "bg-rose-500/25 text-rose-200 border border-rose-400/40" : u.role === "admin" ? "bg-blue-500/25 text-blue-200 border border-blue-400/40" : "bg-amber-500/25 text-amber-200 border border-amber-400/40";
                const permCount = (u.role === "viewer" || u.role === "manager")
                  ? (Array.isArray(u.allowedModules) ? u.allowedModules.length : Object.values(normalizeRolePermissions(u.role, u.permissions, u.allowedModules) || {}).filter(Boolean).length)
                  : null;
                const userActiveFlats = Array.isArray(u.activeFlats) ? u.activeFlats.filter(Boolean) : [];
                return `
                  <div class="rounded-2xl border border-white/15 bg-slate-950/75 p-4 space-y-3" data-testid="user-card-${esc(u.id)}">
                    <div class="flex items-start justify-between gap-2">
                      <div><div class="text-sm font-extrabold text-white flex flex-wrap items-center gap-1.5"><span>${esc(u.name)}</span>${u.userId ? `<span class="rounded-md bg-white/10 border border-white/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200" data-testid="user-id-badge-${esc(u.id)}">${esc(u.userId)}</span>` : ""}${isSelfAccount ? `<span class="rounded-md bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">YOU</span>` : ""}</div><div class="text-xs font-mono text-sky-300">${u.email ? esc(u.email) : ""}</div></div>
                      <span class="rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${bCls}">${badge}</span>
                    </div>
                    <div class="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] text-slate-300 flex flex-col gap-1">
                      <div class="flex flex-wrap items-center justify-between gap-1.5">
                        <span><span class="font-bold text-slate-200">Assigned Scope:</span> ${esc([u.assignedProperty || "General", u.assignedFlat || "Unit", `ID: ${u.uniqueId || u.renterId || u.userId}`].join(" - "))}</span>
                        ${permCount !== null ? `<span class="rounded-md bg-sky-500/20 border border-sky-400/35 px-2 py-0.5 text-[10px] font-bold text-sky-200" data-testid="user-perm-count-${esc(u.id)}">${permCount}/${SITE4_PERMISSION_MODULES.length} Modules</span>` : ""}
                      </div>
                      ${u.role === "renter" ? `<div class="text-[10px] text-slate-300" data-testid="user-active-flats-${esc(u.id)}"><span class="font-bold text-slate-200">Active Flats:</span> ${userActiveFlats.length > 0 ? esc(userActiveFlats.join(", ")) : `<span class="text-rose-300">None (0 Active)</span>`}</div>` : ""}
                    </div>
                    <div class="flex flex-wrap items-center gap-2 pt-1">
                      <button type="button" data-edit-user="${esc(u.id)}" data-testid="edit-user-btn-${esc(u.id)}" class="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer">${iconHtml("pencil", "h-3.5 w-3.5")}<span>Edit ID</span></button>
                      ${isSelfAccount ? "" : `<button type="button" data-toggle-block="${esc(u.id)}" data-testid="toggle-block-btn-${esc(u.id)}" class="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${u.isBlocked ? "border-emerald-400/40 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30" : "border-amber-400/40 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30"}">${iconHtml("ban", "h-3.5 w-3.5")}<span>${u.isBlocked ? "Unblock" : "Block"}</span></button>`}
                      ${isSelfAccount ? "" : `<button type="button" data-delete-user="${esc(u.id)}" data-testid="delete-user-btn-${esc(u.id)}" class="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 hover:bg-rose-500/30 px-3 py-1.5 text-xs font-semibold text-rose-200 cursor-pointer">${iconHtml("trash-2", "h-3.5 w-3.5")}<span>Delete</span></button>`}
                    </div>
                  </div>`;
              })
              .join("") || `<p class="col-span-full text-center text-sm text-slate-400 py-8">No registered users found in this filter.</p>`
          }
        </div>
        ${fromProfile ? `<div class="flex justify-end pt-3 border-t border-white/10"><button type="button" data-profile-back="true" data-testid="profile-subpage-cancel-btn" class="kh-profile-cancel-btn h-11 sm:h-10 px-4 rounded-xl text-sm font-semibold cursor-pointer">Cancel</button></div>` : ""}
      </div>`;
  }
  return `
    <div class="space-y-4">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="kh-delete-prop-card rounded-2xl border border-rose-500/40 bg-rose-950/30 p-5 space-y-4">
          <div class="flex items-center gap-2 text-rose-300 font-extrabold text-sm">${iconHtml("alert-triangle", "h-5 w-5")}<span>Option A: Delete Entire Property (Full Cascade)</span></div>
          <p class="text-xs text-rose-100/80">Permanently deletes the Property, ALL linked Flats, ALL active &amp; past Renters, ALL Bills/Expenses, Unique IDs, account records, and uploaded files.</p>
          <select id="kh-del-prop-select" class="w-full h-10 rounded-xl border border-rose-400/40 bg-slate-950 px-3 text-sm text-white">
            <option value="">Select Property to Delete...</option>
            ${props.map((p) => `<option value="${esc(p.id)}" ${state.deletePropId === p.id ? "selected" : ""}>${esc(p.name)} (${flats.filter((f) => f.propertyId === p.id).length} Flats)</option>`).join("")}
          </select>
          <button type="button" ${!state.deletePropId ? "disabled" : ""} data-action="ask-del-prop" data-testid="delete-prop-btn" class="w-full h-10 rounded-xl bg-rose-600/85 hover:bg-rose-600 disabled:opacity-40 text-xs font-bold text-white cursor-pointer">Delete Entire Property</button>
        </div>
        <div class="kh-delete-flat-card rounded-2xl border border-amber-500/40 bg-amber-950/25 p-5 space-y-4">
          <div class="flex items-center gap-2 text-amber-300 font-extrabold text-sm">${iconHtml("alert-triangle", "h-5 w-5")}<span>Option B: Delete Single Flat (Full Cascade)</span></div>
          <p class="text-xs text-amber-100/80">Permanently deletes the Flat, ALL active &amp; past Renters who lived in it, their Unique IDs, Bills, account records, and uploaded photos.</p>
          <select id="kh-del-flat-select" class="w-full h-10 rounded-xl border border-amber-400/40 bg-slate-950 px-3 text-sm text-white">
            <option value="">Select Flat to Delete...</option>
            ${flats.map((f) => { const p = props.find((pr) => pr.id === f.propertyId); return `<option value="${esc(f.id)}" ${state.deleteFlatId === f.id ? "selected" : ""}>${esc(p?.name || "")} — ${esc(f.flatName)} (${esc(f.renterName || "Vacant")})</option>`; }).join("")}
          </select>
          <button type="button" ${!state.deleteFlatId ? "disabled" : ""} data-action="ask-del-flat" data-testid="delete-flat-btn" class="w-full h-10 rounded-xl bg-amber-600/85 hover:bg-amber-600 disabled:opacity-40 text-xs font-bold text-white cursor-pointer">Delete Single Flat</button>
        </div>
      </div>
      ${fromProfile ? `<div class="flex justify-end pt-3 border-t border-white/10"><button type="button" data-profile-back="true" data-testid="profile-subpage-cancel-btn" class="kh-profile-cancel-btn h-11 sm:h-10 px-4 rounded-xl text-sm font-semibold cursor-pointer">Cancel</button></div>` : ""}
    </div>`;
}

function renderInlineProfileSection() {
  if (!state.session) return "";
  const adminAccount =
    state.users.find((u) => u.id === state.session?.id) ||
    state.users.find((u) => isSameUserAccount(state.session, u)) ||
    null;
  const info = buildProfileIdentitySummary(state.session, adminAccount);
  const pwaInfo =
    typeof window !== "undefined" &&
    window.khPwaInstall &&
    typeof window.khPwaInstall.getState === "function"
      ? window.khPwaInstall.getState()
      : { isInstalled: false, hasDeferredPrompt: false };
  const isStandaloneRuntime =
    typeof window !== "undefined" &&
    ((typeof window.matchMedia === "function" &&
      window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator?.standalone === true);
  const pwaInstalled = Boolean(pwaInfo.isInstalled) || isStandaloneRuntime;
  const pwaPromptReady = Boolean(pwaInfo.hasDeferredPrompt);
  const sub = state.profileSubPage && VALID_PROFILE_SUBPAGES.has(state.profileSubPage) ? state.profileSubPage : null;
  if (!sub) {
    return `
      <section role="region" aria-label="Profile &amp; Settings" data-testid="profile-settings-view" class="kh-inline-panel-section w-full">
        <div class="kh-inline-panel-card kh-profile-page-canvas w-full overflow-hidden">
          <div class="kh-inline-panel-body px-3.5 sm:px-6 py-5 sm:py-7 pb-28 sm:pb-10">
            <div class="mx-auto max-w-5xl space-y-6">
              <div class="kh-profile-hero-card" data-testid="profile-identity-card">
                <div class="kh-profile-banner px-5 sm:px-7 py-5 sm:py-6 flex items-center justify-between">
                  <h1 class="text-xl sm:text-2xl font-extrabold tracking-tight text-white">Profile &amp; Settings</h1>
                </div>
                <div class="kh-profile-userbar px-5 sm:px-7 py-4 sm:py-5 flex items-center gap-4">
                  <div class="relative shrink-0 mr-1">
                    <div class="kh-profile-avatar-circle h-16 w-16 rounded-2xl flex items-center justify-center font-extrabold text-[22px] tracking-tight select-none">
                      <span>${esc(info.initials)}</span>
                    </div>
                    <span title="Verified Active" aria-hidden="true" class="kh-profile-avatar-badge absolute -bottom-1.5 -right-1.5 h-7 w-7 rounded-full flex items-center justify-center">
                      ${iconHtml("shield-check", "h-4 w-4")}
                    </span>
                  </div>
                  <div class="min-w-0 flex-1">
                    <h2 class="kh-profile-userbar-name text-lg sm:text-xl font-bold tracking-tight truncate">${esc(info.name)}</h2>
                    <div class="kh-profile-userbar-meta mt-0.5 text-xs sm:text-sm font-medium flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span>${esc(info.detailsPrefix)}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5" data-testid="profile-menu-grid">
                ${PROFILE_MENU_COLUMNS.map((col) => {
                  const visibleItems = col.items.filter((item) => !(item.key === "appDownload" && pwaInstalled));
                  return `
                  <div class="kh-profile-menu-card flex flex-col" data-testid="profile-col-${esc(col.key)}">
                    <div class="kh-profile-menu-heading px-5 pt-4 pb-2.5 text-[11px] font-bold uppercase tracking-[0.09em]">${esc(col.heading)}</div>
                    <div class="kh-profile-menu-list flex flex-col">
                      ${visibleItems.map((item) => `
                        <button type="button" data-profile-subpage="${esc(item.key)}" data-testid="profile-menu-item-${esc(item.key)}" class="kh-profile-menu-row w-full min-h-[54px] px-5 py-3 flex items-center gap-3.5 text-left transition-colors cursor-pointer">
                          <span class="h-9 w-9 rounded-xl ${item.bgClass} flex items-center justify-center shrink-0">
                            ${iconHtml(item.icon, `h-[18px] w-[18px] ${item.iconClass}`)}
                          </span>
                          <span class="flex-1 text-sm font-semibold truncate">${esc(item.label)}</span>
                          ${iconHtml("chevron-right", "kh-profile-row-chevron h-4 w-4 shrink-0")}
                        </button>`).join("")}
                    </div>
                  </div>`;
                }).join("")}
              </div>
              <div class="kh-profile-menu-card flex flex-col" data-testid="profile-section-add-management">
                <div class="kh-profile-menu-heading px-5 pt-4 pb-2.5 text-[11px] font-bold uppercase tracking-[0.09em]">${esc(PROFILE_ADD_PROPERTY_SECTION.heading)}</div>
                <div class="kh-profile-add-grid grid grid-cols-1 sm:grid-cols-2">
                  ${PROFILE_ADD_PROPERTY_SECTION.items.map((item) => `
                    <button type="button" data-profile-subpage="${esc(item.key)}" data-testid="profile-menu-item-${esc(item.key)}" class="kh-profile-menu-row w-full min-h-[54px] px-5 py-3 flex items-center gap-3.5 text-left transition-colors cursor-pointer">
                      <span class="h-9 w-9 rounded-xl ${item.bgClass} flex items-center justify-center shrink-0">
                        ${iconHtml(item.icon, `h-[18px] w-[18px] ${item.iconClass}`)}
                      </span>
                      <span class="flex-1 text-sm font-semibold truncate">${esc(item.label)}</span>
                      ${iconHtml("chevron-right", "kh-profile-row-chevron h-4 w-4 shrink-0")}
                    </button>`).join("")}
                </div>
              </div>
              <div class="pt-2 flex justify-center">
                <button type="button" data-action="logout" data-testid="profile-btn-logout" class="kh-profile-logout-solid h-11 px-7 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer">
                  ${iconHtml("log-out", "h-4 w-4")}
                  <span>Log Out This Device</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>`;
  }
  const subTitle = getProfileSubPageTitle(sub);
  const wideSub = sub === "registerUser" || sub === "deleteCenter";
  let subBody = "";
  if (sub === "addProperty" || sub === "addFlat" || sub === "addRenter" || sub === "editProperty") {
    subBody = renderAddManagementSubPageBody(sub);
  } else if (sub === "personalDetails") {
    const draft = state.profilePersonalDraft || {
      name: info.name,
      email: info.email,
      mobile: info.mobile,
    };
    const otpState = state.profileEmailOtp && typeof state.profileEmailOtp === "object" ? state.profileEmailOtp : null;
    const otpSending = Boolean(state.profileEmailOtpSending);
    const otpBusy = Boolean(otpState && otpState.busy);
    const lockFields = Boolean(otpState || otpSending);
    subBody = `
      <form id="kh-prof-personal-form" class="space-y-5" novalidate>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="sm:col-span-2">
            <label for="kh-prof-name-input" class="block text-xs font-semibold text-slate-300 mb-1.5">Display Name</label>
            <input id="kh-prof-name-input" data-testid="profile-personal-name-input" type="text" required ${lockFields ? "readonly" : ""} value="${esc(draft.name)}" placeholder="Enter display name" class="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3.5 text-sm text-white outline-none focus:border-[#007BFF]" />
          </div>
          <div>
            <label for="kh-prof-email-input" class="kh-prof-important-label flex items-center justify-between gap-2 text-xs font-semibold text-slate-300 mb-1.5">
              <span>Email ID <span class="kh-prof-req-star" aria-hidden="true">*</span></span>
              <span class="kh-prof-imp-tag">Important</span>
            </label>
            <input id="kh-prof-email-input" data-testid="profile-email-input" type="text" inputmode="email" required aria-required="true" ${lockFields ? "readonly" : ""} value="${esc(draft.email)}" placeholder="Enter your Email ID (e.g. 115 or name@gmail.com)" class="kh-prof-important-input w-full h-11 rounded-xl border border-amber-400/70 bg-slate-950 px-3.5 text-sm text-white outline-none focus:border-amber-400" />
          </div>
          <div>
            <label for="kh-prof-mobile-input" class="block text-xs font-semibold text-slate-300 mb-1.5">Mobile No.</label>
            <input id="kh-prof-mobile-input" data-testid="profile-personal-mobile-input" type="tel" inputmode="numeric" ${lockFields ? "readonly" : ""} value="${esc(draft.mobile)}" placeholder="10-digit mobile number" class="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3.5 text-sm font-mono text-white outline-none focus:border-[#007BFF]" />
          </div>
        </div>
        ${!otpState && state.profileFormError ? `<p data-testid="profile-form-error" class="text-xs font-semibold text-rose-400">${esc(state.profileFormError)}</p>` : ""}
        ${
          !otpState
            ? `<div class="pt-4 border-t border-white/10 flex items-center justify-end gap-3">
                <button type="button" data-profile-back="true" data-testid="profile-subpage-cancel-btn" class="kh-profile-cancel-btn h-11 sm:h-10 px-4 rounded-xl text-sm font-semibold cursor-pointer">Cancel</button>
                <button type="submit" data-testid="profile-save-details-btn" ${otpSending ? "disabled" : ""} class="kh-profile-primary-btn h-11 sm:h-10 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-bold text-white cursor-pointer inline-flex items-center gap-2 disabled:opacity-65">
                  ${otpSending ? `${iconHtml("loader-2", "h-4 w-4 animate-spin")}<span>Sending 6-Digit OTP...</span>` : `<span>Save Details</span>`}
                </button>
              </div>`
            : ""
        }
      </form>
      ${
        otpState
          ? `<form id="kh-prof-email-otp-form" data-testid="profile-email-otp-panel" class="mt-5 pt-5 border-t border-white/10 space-y-4" novalidate>
              <div data-testid="profile-email-otp-info" role="status" class="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-300 flex items-start gap-2.5">
                <span class="shrink-0 mt-0.5">${iconHtml("mail-check", "h-4 w-4")}</span>
                <span class="leading-relaxed">${esc(otpState.info || `A 6-digit OTP has been sent to ${otpState.email}. Enter it within 5 minutes to confirm and save.`)}</span>
              </div>
              <div>
                <label for="kh-prof-email-otp-input" class="block text-xs font-semibold text-slate-300 mb-1.5">Enter 6-Digit OTP</label>
                <input id="kh-prof-email-otp-input" data-testid="profile-email-otp-input" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required ${otpBusy ? "disabled" : ""} value="${esc(otpState.otpInput || "")}" placeholder="000000" class="w-full h-12 rounded-xl border border-white/15 bg-slate-950 px-3.5 font-mono text-lg font-bold tracking-[0.35em] text-center text-white outline-none focus:border-[#007BFF]" />
              </div>
              ${state.profileFormError ? `<p data-testid="profile-form-error" class="text-xs font-semibold text-rose-400">${esc(state.profileFormError)}</p>` : ""}
              <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div class="flex items-center gap-3">
                  <button type="button" id="kh-prof-otp-back-btn" data-testid="profile-otp-back-btn" ${otpBusy ? "disabled" : ""} class="kh-profile-cancel-btn h-10 px-3.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50">Edit Details</button>
                  <button type="button" id="kh-prof-resend-otp-btn" data-testid="profile-otp-resend-btn" ${otpBusy ? "disabled" : ""} class="text-xs font-semibold text-amber-400 hover:text-amber-300 cursor-pointer disabled:opacity-50">Resend OTP</button>
                </div>
                <button type="submit" id="kh-prof-verify-otp-save-btn" data-testid="profile-verify-otp-save-btn" ${otpBusy ? "disabled" : ""} class="kh-profile-primary-btn h-10 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-bold text-white cursor-pointer inline-flex items-center gap-2 disabled:opacity-65">
                  ${otpBusy ? `${iconHtml("loader-2", "h-4 w-4 animate-spin")}<span>Verifying...</span>` : `<span>Verify OTP &amp; Save</span>`}
                </button>
              </div>
            </form>`
          : ""
      }`;
  } else if (sub === "changePassword") {
    subBody = `
      <form id="kh-prof-pass-form" class="space-y-5" novalidate>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div class="flex items-center justify-between gap-2 mb-1.5">
              <label for="kh-prof-pass1" class="kh-prof-important-label inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                <span>New Password <span class="kh-prof-req-star" aria-hidden="true">*</span></span>
              </label>
              <span id="kh-prof-pass-count" class="text-[11px] font-mono text-slate-400">0/20</span>
            </div>
            <div class="relative">
              <input id="kh-prof-pass1" data-testid="profile-pass1-input" type="password" minlength="6" maxlength="20" required aria-required="true" autocomplete="new-password" placeholder="6–20 characters" class="kh-prof-important-input w-full h-11 rounded-xl border border-amber-400/70 bg-slate-950 pl-3.5 pr-11 text-sm text-white outline-none focus:border-amber-400" />
              <button type="button" id="kh-prof-pass1-eye" data-toggle-pass-vis="kh-prof-pass1" data-testid="profile-pass1-eye-btn" aria-label="Show password" aria-pressed="false" class="kh-prof-pass-eye-btn absolute right-1.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center transition cursor-pointer">
                ${iconHtml("eye", "h-4 w-4")}
              </button>
            </div>
            <p id="kh-prof-pass-length-err" data-testid="profile-pass-length-error" class="hidden mt-1 text-xs font-semibold text-rose-400" role="alert"></p>
          </div>
          <div>
            <label for="kh-prof-pass2" class="kh-prof-important-label flex items-center justify-between gap-2 text-xs font-semibold text-slate-300 mb-1.5">
              <span>Confirm New Password <span class="kh-prof-req-star" aria-hidden="true">*</span></span>
            </label>
            <div class="relative">
              <input id="kh-prof-pass2" data-testid="profile-pass2-input" type="password" minlength="6" maxlength="20" required aria-required="true" autocomplete="new-password" placeholder="Re-enter new password" class="kh-prof-important-input w-full h-11 rounded-xl border border-amber-400/70 bg-slate-950 pl-3.5 pr-11 text-sm text-white outline-none focus:border-amber-400" />
              <button type="button" id="kh-prof-pass2-eye" data-toggle-pass-vis="kh-prof-pass2" data-testid="profile-pass2-eye-btn" aria-label="Show password" aria-pressed="false" class="kh-prof-pass-eye-btn absolute right-1.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center transition cursor-pointer">
                ${iconHtml("eye", "h-4 w-4")}
              </button>
            </div>
            <p id="kh-prof-pass-match-err" data-testid="profile-pass-match-error" class="hidden mt-1.5 text-xs font-semibold text-rose-400" role="alert"></p>
          </div>
        </div>
        <p id="kh-prof-pass-success-msg" data-testid="profile-pass-success-msg" class="hidden rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3.5 py-2.5 text-xs font-semibold text-emerald-300" role="status"></p>
        ${state.profileFormError ? `<p data-testid="profile-form-error" class="text-xs font-semibold text-rose-400">${esc(state.profileFormError)}</p>` : ""}
        <div class="pt-4 border-t border-white/10 flex items-center justify-end gap-3">
          <button type="button" data-profile-back="true" data-testid="profile-subpage-cancel-btn" class="kh-profile-cancel-btn h-11 sm:h-10 px-4 rounded-xl text-sm font-semibold cursor-pointer">Cancel</button>
          <button type="submit" id="kh-prof-pass-submit-btn" data-testid="profile-save-password-btn" disabled class="kh-profile-primary-btn h-11 sm:h-10 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-bold text-white cursor-pointer inline-flex items-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed">Save Password</button>
        </div>
      </form>`;
  } else if (sub === "changeTheme") {
    subBody = `
      <div class="space-y-5">
        <div>
          <div class="text-xs font-semibold text-slate-300 mb-3">Appearance Mode</div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            ${[
              ["dark", "Dark Mode", "moon"],
              ["light", "White Mode", "sun"],
              ["system", "System Default", "monitor"],
            ]
              .map(([id, lbl, ic]) => {
                const sel = id === state.activeTheme;
                return `<button type="button" data-theme-option="${id}" data-testid="theme-option-${id}" class="kh-profile-theme-btn relative flex items-center sm:flex-col justify-start sm:justify-center gap-3 sm:gap-2 rounded-xl border px-4 py-4 text-left sm:text-center text-sm font-semibold cursor-pointer transition-colors ${sel ? "kh-profile-theme-selected border-[#007BFF] bg-[#007BFF]/18 text-white" : "border-white/12 bg-white/[0.04] hover:bg-white/[0.09] text-slate-300"}">${iconHtml(ic, "h-5 w-5 shrink-0")}<span class="leading-tight">${lbl}</span>${sel ? iconHtml("check", "sm:absolute sm:top-2.5 sm:right-2.5 ml-auto sm:ml-0 h-4 w-4 text-sky-400") : ""}</button>`;
              })
              .join("")}
          </div>
        </div>
        <div class="pt-4 border-t border-white/10 flex items-center justify-end">
          <button type="button" data-profile-back="true" data-testid="profile-subpage-cancel-btn" class="kh-profile-cancel-btn h-11 sm:h-10 px-4 rounded-xl text-sm font-semibold cursor-pointer">Cancel</button>
        </div>
      </div>`;
  } else if (sub === "appDownload") {
    const isLight = getResolvedTheme() === "light";
    const pwaLogoSrc =
      (typeof window !== "undefined" &&
        window.khPwaInstall &&
        typeof window.khPwaInstall.getAppIconDataUrl === "function" &&
        window.khPwaInstall.getAppIconDataUrl()) ||
      "./pwa-192x192.png?v=6";
    subBody = `
      <div class="space-y-5" data-testid="profile-app-download-panel">
        ${
          pwaInstalled
            ? ""
            : `<div class="rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                isLight ? "bg-slate-50 border-slate-200" : "bg-slate-950/70 border-white/12"
              }" data-testid="ap-app-card-pwa">
                <div class="flex items-center gap-3.5 min-w-0">
                  <img src="${esc(pwaLogoSrc)}" data-kh-pwa-logo="true" alt="KirayaHub App Icon" width="52" height="52" class="h-13 w-13 rounded-2xl shrink-0 shadow-md ring-1 ${isLight ? "ring-slate-900/10" : "ring-white/15"}" />
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                      <h3 class="text-sm font-extrabold ${isLight ? "text-slate-900" : "text-white"}">KirayaHub Admin Web App</h3>
                      <span data-testid="ap-pwa-status-badge" class="rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        isLight
                          ? "bg-sky-100 text-sky-700 border border-sky-200"
                          : "bg-sky-500/20 text-sky-300 border border-sky-400/30"
                      }">${pwaPromptReady ? "One-Tap Ready" : "PWA Ready"}</span>
                      <span data-testid="ap-pwa-autoupdate-badge" class="rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        isLight
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                      }">Auto-Updates with Site</span>
                    </div>
                    <p class="mt-1 text-xs leading-relaxed ${isLight ? "text-slate-600" : "text-slate-300"}">Install KirayaHub as a full-screen app on your phone or computer — no browser address bar, and updates sync automatically.</p>
                    <p class="mt-1 text-[11px] leading-relaxed ${isLight ? "text-slate-500" : "text-slate-400"}">Already added an older shortcut? Remove it from your home screen and install once again to get the new icon and full-screen mode.</p>
                  </div>
                </div>
                <button type="button" data-pwa-action="install" data-testid="ap-install-pwa-btn" class="shrink-0 h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 shadow-md shadow-blue-600/25 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer">
                  ${iconHtml("smartphone", "h-4 w-4")}
                  <span>${pwaPromptReady ? "Install on Home Screen" : "Install KirayaHub App"}</span>
                </button>
              </div>`
        }
        <div class="pt-4 border-t border-white/10 flex items-center justify-end">
          <button type="button" data-profile-back="true" data-testid="profile-subpage-cancel-btn" class="kh-profile-cancel-btn h-11 sm:h-10 px-4 rounded-xl text-sm font-semibold cursor-pointer">Back to Profile</button>
        </div>
      </div>`;
  } else {
    subBody = renderSettingsTabContent(sub, { fromProfile: true });
  }
  const isAddRenterSub = sub === "addRenter";
  const headerTitleText = isAddRenterSub ? "Add Renter" : subTitle;
  const headerAddRenterUid = isAddRenterSub
    ? String(state.addRenterUniqueId || computeNextSequentialUniqueId(state.workspace, state.users)).trim()
    : "";
  return `
    <section role="region" aria-label="${esc(subTitle)}" data-testid="profile-subpage-view" data-profile-subpage-active="${esc(sub)}" class="kh-inline-panel-section w-full">
      <div class="kh-inline-panel-card kh-profile-page-canvas w-full overflow-hidden">
        <div class="kh-inline-panel-body px-3.5 sm:px-6 py-5 sm:py-7 pb-28 sm:pb-10">
          <div class="mx-auto ${wideSub ? "max-w-5xl" : "max-w-3xl"}">
            <div class="kh-profile-subcard ${isAddRenterSub ? "kh-add-renter-subcard" : ""}">
              <div class="kh-profile-subcard-header grid grid-cols-[auto_1fr_auto] items-center gap-1.5 sm:gap-3 px-4 sm:px-7 py-3.5 sm:py-4">
                <button type="button" data-profile-back="true" data-testid="profile-back-btn" class="${isAddRenterSub ? "kh-ar-back-btn h-8 sm:h-9 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap" : "kh-profile-back-btn min-h-[44px] sm:min-h-[38px] px-1.5 sm:px-2.5 -ml-0.5 rounded-lg inline-flex items-center gap-0.5 sm:gap-1 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"}">
                  ${iconHtml("chevron-left", "h-4 w-4 shrink-0")}
                  <span>Profile</span>
                </button>
                <h2 class="${isAddRenterSub ? "kh-ar-header-title text-lg sm:text-[21px] font-bold tracking-tight text-center whitespace-nowrap truncate" : "text-[15px] sm:text-lg font-bold tracking-tight text-white text-center whitespace-nowrap truncate"}" data-testid="profile-subpage-title">${esc(headerTitleText)}</h2>
                ${
                  isAddRenterSub
                    ? `<div id="kh-add-renter-uid-pill" data-testid="add-renter-uid-pill" class="kh-ar-uid-pill inline-flex items-center gap-1.5 h-8 sm:h-9 px-3 rounded-full text-xs sm:text-[13px] font-semibold whitespace-nowrap select-none">
                        <svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M15 8h2"/><path d="M15 12h2"/><path d="M7 16h10"/></svg>
                        <span>Unique ID: <span id="kh-add-renter-uid-pill-val" data-testid="add-renter-uid-pill-value">${esc(headerAddRenterUid)}</span></span>
                      </div>`
                    : `<div aria-hidden="true" class="w-[62px] sm:w-[84px]"></div>`
                }
              </div>
              <div class="p-5 sm:p-7">${subBody}</div>
            </div>
          </div>
        </div>
      </div>
    </section>`;
}

function renderEditUserModal() {
  const eu = state.editingUser;
  if (!eu) return "";
  const isLight = getResolvedTheme() === "light";
  const roleLower = String(eu.role || "renter").trim().toLowerCase();
  const showPerms = roleLower === "viewer" || roleLower === "manager";
  const permsMap = showPerms ? (normalizeRolePermissions(roleLower, eu.permissions, eu.allowedModules) || buildDefaultRolePermissions(roleLower)) : {};
  const selectedCount = showPerms ? SITE4_PERMISSION_MODULES.filter((m) => Boolean(permsMap[m.key])).length : 0;
  return `
    <div role="dialog" aria-modal="true" aria-label="Edit User ID" data-testid="edit-user-modal" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <div class="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border shadow-2xl ${isLight ? "bg-white border-slate-200 text-slate-900" : "bg-slate-900 border-white/15 text-white"}">
        <div class="flex items-center justify-between gap-3 border-b px-5 py-4 ${isLight ? "border-slate-200 bg-slate-50" : "border-white/15 bg-slate-950/80"}">
          <div class="min-w-0">
            <h3 class="text-base font-extrabold tracking-tight ${isLight ? "text-slate-900" : "text-white"}">Edit User ID</h3>
            <p class="text-xs truncate ${isLight ? "text-slate-500" : "text-slate-400"}">${esc(eu.userId || eu.id)}${eu.email ? ` · ${esc(eu.email)}` : ""}</p>
          </div>
          <button type="button" data-action="close-edit-user" aria-label="Close edit user popup" class="h-8 w-8 rounded-xl inline-flex items-center justify-center cursor-pointer transition ${isLight ? "bg-slate-200/80 hover:bg-slate-300 text-slate-700" : "bg-white/10 hover:bg-white/20 text-slate-200"}">${iconHtml("x", "h-4 w-4")}</button>
        </div>
        <div class="p-5 space-y-4">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
            <div>
              <label for="kh-eu-userid" class="block text-xs font-bold mb-1 ${isLight ? "text-slate-700" : "text-slate-300"}">User ID</label>
              <input id="kh-eu-userid" data-testid="edit-user-userid" type="text" readonly aria-readonly="true" value="${esc(eu.userId || "")}" class="w-full h-10 rounded-xl border px-3 font-mono text-sm outline-none cursor-not-allowed ${isLight ? "border-slate-300 bg-slate-100 text-slate-600" : "border-white/20 bg-slate-950/70 text-slate-400"}" />
            </div>
            <div>
              <label for="kh-eu-role" class="block text-xs font-bold mb-1 ${isLight ? "text-slate-700" : "text-slate-300"}">Role</label>
              <select id="kh-eu-role" data-testid="edit-user-role" class="w-full h-10 rounded-xl border px-3 text-sm font-semibold outline-none focus:border-[#007BFF] ${isLight ? "border-slate-300 bg-white text-slate-900" : "border-white/20 bg-slate-950 text-white"}">
                ${["admin", "renter", "manager", "viewer"].map((r) => `<option value="${r}" ${roleLower === r ? "selected" : ""}>${r[0].toUpperCase() + r.slice(1)}</option>`).join("")}
              </select>
            </div>
            <div>
              <label for="kh-eu-name" class="block text-xs font-bold mb-1 ${isLight ? "text-slate-700" : "text-slate-300"}">Full Name</label>
              <input id="kh-eu-name" data-testid="edit-user-name" type="text" readonly aria-readonly="true" value="${esc(eu.name || "")}" placeholder="Full Name" class="w-full h-10 rounded-xl border px-3 text-sm outline-none cursor-not-allowed ${isLight ? "border-slate-300 bg-slate-100 text-slate-600" : "border-white/20 bg-slate-950/70 text-slate-400"}" />
            </div>
            <div>
              <label for="kh-eu-email" class="block text-xs font-bold mb-1 ${isLight ? "text-slate-700" : "text-slate-300"}">Email ID</label>
              <input id="kh-eu-email" data-testid="edit-user-email" type="text" inputmode="email" readonly aria-readonly="true" value="${esc(eu.email || "")}" placeholder="e.g. 115 or user@example.com" class="w-full h-10 rounded-xl border px-3 font-mono text-sm outline-none cursor-not-allowed ${isLight ? "border-slate-300 bg-slate-100 text-slate-600" : "border-white/20 bg-slate-950/70 text-slate-400"}" />
            </div>
            <div>
              <label for="kh-eu-password" class="block text-xs font-bold mb-1 ${isLight ? "text-slate-700" : "text-slate-300"}">Password</label>
              <input id="kh-eu-password" data-testid="edit-user-password" type="text" readonly aria-readonly="true" value="${esc(eu.password || "")}" placeholder="Min 6 characters" class="w-full h-10 rounded-xl border px-3 font-mono text-sm outline-none cursor-not-allowed ${isLight ? "border-slate-300 bg-slate-100 text-slate-600" : "border-white/20 bg-slate-950/70 text-slate-400"}" />
            </div>
            <div>
              <label for="kh-eu-uniqueid" class="block text-xs font-bold mb-1 ${isLight ? "text-slate-700" : "text-slate-300"}">Unique ID</label>
              <input id="kh-eu-uniqueid" data-testid="edit-user-uniqueid" type="text" readonly aria-readonly="true" value="${esc(String(eu.uniqueId || eu.renterId || "").trim())}" placeholder="Not assigned" class="w-full h-10 rounded-xl border px-3 font-mono text-sm outline-none cursor-not-allowed ${isLight ? "border-slate-300 bg-slate-100 text-slate-600" : "border-white/20 bg-slate-950/70 text-slate-400"}" />
            </div>
          </div>
          ${
            showPerms
              ? `<div class="rounded-xl border p-3.5 space-y-2.5 ${isLight ? "border-slate-200 bg-slate-50" : "border-white/15 bg-slate-950/70"}">
                  <div class="flex items-center justify-between gap-2">
                    <div>
                      <div class="text-xs font-extrabold ${isLight ? "text-slate-900" : "text-white"}">Site 4 Access Permissions (${roleLower === "manager" ? "Manager" : "Viewer"})</div>
                      <div class="text-[11px] ${isLight ? "text-slate-500" : "text-slate-400"}"><span id="kh-eu-perm-count">${selectedCount}</span>/${SITE4_PERMISSION_MODULES.length} modules enabled</div>
                    </div>
                    <div class="flex items-center gap-1.5">
                      <button type="button" data-action="edit-perm-select-all" class="rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer ${isLight ? "border-slate-300 bg-white hover:bg-slate-100 text-slate-700" : "border-white/15 bg-white/10 hover:bg-white/20 text-slate-200"}">All</button>
                      <button type="button" data-action="edit-perm-clear-all" class="rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer ${isLight ? "border-slate-300 bg-white hover:bg-slate-100 text-slate-700" : "border-white/15 bg-white/10 hover:bg-white/20 text-slate-200"}">Clear</button>
                    </div>
                  </div>
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                    ${SITE4_PERMISSION_MODULES.map((mod) => {
                      const checked = Boolean(permsMap[mod.key]);
                      return `<label class="flex items-start gap-2 rounded-lg border p-2 text-xs cursor-pointer transition ${checked ? (isLight ? "border-blue-300 bg-blue-50/70" : "border-sky-400/40 bg-sky-500/15") : (isLight ? "border-slate-200 bg-white" : "border-white/10 bg-slate-900/70")}">
                        <input type="checkbox" data-edit-perm-module="${esc(mod.key)}" ${checked ? "checked" : ""} class="mt-0.5 h-3.5 w-3.5 rounded accent-[#007BFF]" />
                        <span class="font-semibold leading-tight ${isLight ? "text-slate-800" : "text-slate-200"}">${esc(mod.label)}</span>
                      </label>`;
                    }).join("")}
                  </div>
                </div>`
              : ""
          }
        </div>
        <div class="flex items-center justify-end gap-2.5 border-t px-5 py-3.5 ${isLight ? "border-slate-200 bg-slate-50" : "border-white/15 bg-slate-950/60"}">
          <button type="button" data-action="close-edit-user" data-testid="edit-user-cancel-btn" class="h-10 px-4 rounded-xl border text-xs font-bold cursor-pointer transition ${isLight ? "border-slate-300 bg-white hover:bg-slate-100 text-slate-700" : "border-white/20 bg-white/5 hover:bg-white/15 text-slate-200"}">Cancel</button>
          <button type="button" data-action="save-edit-user" data-testid="edit-user-save-btn" class="h-10 px-5 rounded-xl bg-[#007BFF] hover:bg-blue-600 text-xs font-extrabold text-white shadow-md shadow-blue-600/25 cursor-pointer transition">Save Changes</button>
        </div>
      </div>
    </div>`;
}

function renderRolePermissionsModal() {
  const pm = state.pendingRolePermissionsModal;
  if (!pm || !pm.draft) return "";
  const isLight = getResolvedTheme() === "light";
  const roleLower = String(pm.draft.role || "viewer").trim().toLowerCase();
  const isManager = roleLower === "manager";
  const perms = pm.permissions || buildDefaultRolePermissions(roleLower);
  const selectedCount = SITE4_PERMISSION_MODULES.filter((m) => Boolean(perms[m.key])).length;
  return `
    <div role="dialog" aria-modal="true" aria-label="Select Access Permissions" data-testid="role-permissions-modal" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div class="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${isLight ? "bg-white border-slate-200 text-slate-900" : "bg-slate-900 border-white/15 text-white"}">
        <div class="flex items-start justify-between gap-3 border-b px-5 py-4 shrink-0 ${isLight ? "border-slate-200 bg-slate-50" : "border-white/15 bg-slate-950/85"}">
          <div class="min-w-0 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-base font-extrabold tracking-tight ${isLight ? "text-slate-900" : "text-white"}">Select Access Permissions</h3>
              <span class="rounded-lg px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${isManager ? (isLight ? "bg-indigo-50 text-indigo-700 border border-indigo-300" : "bg-indigo-500/20 text-indigo-200 border border-indigo-400/40") : (isLight ? "bg-sky-50 text-sky-700 border border-sky-300" : "bg-sky-500/20 text-sky-200 border border-sky-400/40")}">${isManager ? "Manager · View &amp; Manage" : "Viewer · Read-Only"}</span>
            </div>
            <p class="text-xs ${isLight ? "text-slate-600" : "text-slate-300"}">
              Creating <span class="font-bold">${esc(pm.draft.name)}</span> (<span class="font-mono">${esc(pm.draft.userId)}</span>${pm.draft.email ? ` · ${esc(pm.draft.email)}` : ""}) for Site 4 — choose exact modules this account can access.
            </p>
          </div>
          <button type="button" data-action="close-role-permissions-modal" aria-label="Close permissions popup" class="h-8 w-8 rounded-xl inline-flex items-center justify-center cursor-pointer transition shrink-0 ${isLight ? "bg-slate-200/80 hover:bg-slate-300 text-slate-700" : "bg-white/10 hover:bg-white/20 text-slate-200"}">${iconHtml("x", "h-4 w-4")}</button>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b shrink-0 ${isLight ? "border-slate-200 bg-white" : "border-white/10 bg-slate-900"}">
          <div class="text-xs font-bold ${isLight ? "text-slate-700" : "text-slate-300"}">
            <span id="kh-perm-modal-count" data-testid="role-perm-selected-count" class="text-[#007BFF] font-extrabold">${selectedCount}</span> of ${SITE4_PERMISSION_MODULES.length} modules selected
          </div>
          <div class="flex items-center gap-2">
            <button type="button" data-action="perm-modal-select-all" data-testid="role-perm-select-all" class="h-8 px-3 rounded-lg border text-xs font-bold cursor-pointer transition ${isLight ? "border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700" : "border-white/20 bg-white/5 hover:bg-white/15 text-slate-200"}">Select All</button>
            <button type="button" data-action="perm-modal-clear-all" data-testid="role-perm-clear-all" class="h-8 px-3 rounded-lg border text-xs font-bold cursor-pointer transition ${isLight ? "border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700" : "border-white/20 bg-white/5 hover:bg-white/15 text-slate-200"}">Clear All</button>
          </div>
        </div>
        <div class="flex-1 overflow-y-auto p-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          ${SITE4_PERMISSION_MODULES.map((mod) => {
            const checked = Boolean(perms[mod.key]);
            const desc = isManager ? mod.managerDesc : mod.viewerDesc;
            return `
              <label data-testid="role-perm-card-${esc(mod.key)}" class="flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition ${checked ? (isLight ? "border-blue-400 bg-blue-50/75" : "border-sky-400/50 bg-sky-500/15") : (isLight ? "border-slate-200 bg-white hover:bg-slate-50" : "border-white/15 bg-slate-950/60 hover:bg-slate-950")}">
                <input type="checkbox" data-perm-module="${esc(mod.key)}" data-testid="role-perm-checkbox-${esc(mod.key)}" ${checked ? "checked" : ""} class="mt-0.5 h-4 w-4 rounded accent-[#007BFF] shrink-0" />
                <div class="min-w-0">
                  <div class="text-xs font-extrabold leading-snug ${isLight ? "text-slate-900" : "text-white"}">${esc(mod.label)}</div>
                  <div class="text-[11px] leading-snug mt-0.5 ${isLight ? "text-slate-600" : "text-slate-400"}">${esc(desc)}</div>
                </div>
              </label>`;
          }).join("")}
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2.5 border-t px-5 py-3.5 shrink-0 ${isLight ? "border-slate-200 bg-slate-50" : "border-white/15 bg-slate-950/80"}">
          <span class="text-[11px] font-medium ${isLight ? "text-slate-500" : "text-slate-400"}">Saved for Site 4 access control.</span>
          <div class="flex items-center gap-2 ml-auto">
            <button type="button" data-action="close-role-permissions-modal" data-testid="role-perm-cancel-btn" class="h-10 px-4 rounded-xl border text-xs font-bold cursor-pointer transition ${isLight ? "border-slate-300 bg-white hover:bg-slate-100 text-slate-700" : "border-white/20 bg-white/5 hover:bg-white/15 text-slate-200"}">Cancel</button>
            <button type="button" data-action="confirm-role-permissions-create" data-testid="confirm-role-permissions-btn" class="h-10 px-5 rounded-xl bg-[#007BFF] hover:bg-blue-600 text-xs font-extrabold text-white shadow-md shadow-blue-600/25 cursor-pointer transition">Create ${isManager ? "Manager" : "Viewer"}</button>
          </div>
        </div>
      </div>
    </div>`;
}

window.renderPageMainContent = renderInlineProfileSection;
window.renderPageExtraModals = () => `${renderEditUserModal()}${renderRolePermissionsModal()}`;

window.capturePageFormSnapshot = function captureProfileFormSnapshot() {
  const prevCuForm = document.getElementById("kh-create-user-form");
  const cuSnap = prevCuForm
    ? ["kh-cu-userid", "kh-cu-name", "kh-cu-user", "kh-cu-pass", "kh-cu-role", "kh-cu-uniqueid", "kh-cu-prop", "kh-cu-flat"].reduce((acc, id) => {
        const el = document.getElementById(id);
        if (el && "value" in el) acc[id] = el.value;
        return acc;
      }, {})
    : null;
  const prevAddRenterForm = document.getElementById("kh-add-renter-form");
  const addRenterSnap = prevAddRenterForm
    ? ["kh-renter-flat", "kh-renter-name", "kh-renter-rent", "kh-renter-aadhaar", "kh-renter-join", "kh-renter-mode", "kh-renter-elec-rate", "kh-renter-png-rate", "kh-renter-water-rate"].reduce((acc, id) => {
        const el = document.getElementById(id);
        if (el && "value" in el) acc[id] = el.value;
        return acc;
      }, {})
    : null;
  return { cuSnap, addRenterSnap };
};

window.restorePageFormSnapshot = function restoreProfileFormSnapshot(snap) {
  if (!snap) return;
  if (snap.addRenterSnap && document.getElementById("kh-add-renter-form") && isAddRenterFormActive() && !state.resetAddRenterFormOnRender) {
    for (const [id, val] of Object.entries(snap.addRenterSnap)) {
      const el = document.getElementById(id);
      if (el && "value" in el) el.value = val;
    }
    syncAddRenterPaymentModeUI(snap.addRenterSnap["kh-renter-mode"]);
  }
  if (snap.cuSnap && document.getElementById("kh-create-user-form") && !state.resetCuFormOnRender) {
    const expectedPrefix = `${ROLE_PREFIX_MAP[state.createUserRole || "renter"] || "RNT"}-`;
    for (const [id, val] of Object.entries(snap.cuSnap)) {
      if (id === "kh-cu-userid" && !String(val || "").toUpperCase().startsWith(expectedPrefix)) {
        continue;
      }
      const el = document.getElementById(id);
      if (el && "value" in el) el.value = val;
    }
  }
  syncCreateUserRoleFieldsVisibility();
  state.resetAddRenterFormOnRender = false;
  state.resetCuFormOnRender = false;
};

window.afterPageRender = function afterProfilePageRender() {
  if (isAddRenterFormActive()) updateUniqueIdUI();
};

window.onPageBootReady = function onProfilePageBootReady() {
  const sub = getUrlSearchParam("sub");
  if (sub && VALID_PROFILE_SUBPAGES.has(sub)) {
    applyProfileSubPageOpen(state, sub);
    if (sub === "addRenter") syncAddRenterFirebaseUsersBackground();
    renderApp();
  }
};