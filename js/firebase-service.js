/* ============================================================================
 * KIRAYAHUB SITE 2 — FIREBASE AUTH / FIRESTORE SERVICE & REAL-TIME SYNC
 * ========================================================================== */
"use strict";

/* ============================================================================
 * STALE-WHILE-REVALIDATE SESSION STORAGE CACHE (0-SECOND PAGE NAVIGATION)
 * ========================================================================== */
const KH_SESSION_CACHE_KEYS = {
  USERS: "kh_swr_users_v1",
  THEME: "kh_swr_theme_v1",
  NOTIFICATIONS: "kh_swr_notifs_v1",
  MEDIA_GLOBAL: "kh_swr_media_global_v1",
  MEDIA_RENTERS: "kh_swr_media_renters_v1",
  MEDIA_HISTORY: "kh_swr_media_history_v1",
  MEDIA_READINGS: "kh_swr_media_readings_v1",
  UTR_FIREBASE: "kh_swr_utr_fb_v1",
  UTR_SHEET: "kh_swr_utr_sheet_v1",
  TICKETS: "kh_swr_tickets_v1",
  MAINT_EXPENSES: "kh_swr_maint_exp_v1",
  LAND_FD: "kh_swr_land_fd_v1",
};

function khSessionCacheRead(key, fallback = null) {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && "d" in parsed ? parsed.d : parsed;
  } catch {
    return fallback;
  }
}

function khSessionCacheWrite(key, value) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), d: value }));
  } catch {}
}

function khSessionCacheClearAll() {
  try {
    for (const k of Object.values(KH_SESSION_CACHE_KEYS)) {
      window.sessionStorage.removeItem(k);
    }
    window.sessionStorage.removeItem("kh_nav_state");
  } catch {}
}

function hydrateFirebaseStateFromSessionCache() {
  const status = {
    hasUsers: false,
    hasTheme: false,
    hasAdminPanel: false,
    hasLandFd: false,
  };
  if (typeof state === "undefined" || !state) return status;

  const cachedUsers = khSessionCacheRead(KH_SESSION_CACHE_KEYS.USERS, null);
  if (Array.isArray(cachedUsers) && cachedUsers.length > 0) {
    state.users = cachedUsers;
    status.hasUsers = true;
  }

  const cachedTheme = khSessionCacheRead(KH_SESSION_CACHE_KEYS.THEME, null);
  if (typeof cachedTheme === "string" && cachedTheme) {
    const normTheme =
      typeof normalizeThemePreference === "function"
        ? normalizeThemePreference(cachedTheme)
        : cachedTheme;
    if (normTheme) {
      state.activeTheme = normTheme;
      status.hasTheme = true;
    }
  } else if (state.session && typeof normalizeSessionKey === "function") {
    const localMap = loadLocalFallback(STORAGE_KEYS.USER_THEME_MAP, {});
    const sessionKey = normalizeSessionKey(resolveAccountSessionIdentity(state.session));
    const localTheme = normalizeThemePreference(localMap[sessionKey]);
    if (localTheme) {
      state.activeTheme = localTheme;
      status.hasTheme = true;
    }
  }

  if (state.adminPanel) {
    const ap = state.adminPanel;
    const cNotifs = khSessionCacheRead(KH_SESSION_CACHE_KEYS.NOTIFICATIONS, null);
    if (Array.isArray(cNotifs)) { ap.notifications = cNotifs; status.hasAdminPanel = true; }
    const cMediaGlobal = khSessionCacheRead(KH_SESSION_CACHE_KEYS.MEDIA_GLOBAL, null);
    if (cMediaGlobal && typeof cMediaGlobal === "object") { ap.mediaGlobalByMonth = cMediaGlobal; status.hasAdminPanel = true; }
    const cMediaRenters = khSessionCacheRead(KH_SESSION_CACHE_KEYS.MEDIA_RENTERS, null);
    if (Array.isArray(cMediaRenters)) { ap.mediaRenterDocs = cMediaRenters; status.hasAdminPanel = true; }
    const cMediaHistory = khSessionCacheRead(KH_SESSION_CACHE_KEYS.MEDIA_HISTORY, null);
    if (Array.isArray(cMediaHistory)) { ap.mediaHistoryPhotos = cMediaHistory; status.hasAdminPanel = true; }
    const cMediaReadings = khSessionCacheRead(KH_SESSION_CACHE_KEYS.MEDIA_READINGS, null);
    if (Array.isArray(cMediaReadings)) { ap.mediaReadingLogs = cMediaReadings; status.hasAdminPanel = true; }
    const cUtrFb = khSessionCacheRead(KH_SESSION_CACHE_KEYS.UTR_FIREBASE, null);
    const cUtrSheet = khSessionCacheRead(KH_SESSION_CACHE_KEYS.UTR_SHEET, null);
    if (Array.isArray(cUtrFb)) { ap.utrFirebaseRows = cUtrFb; status.hasAdminPanel = true; }
    if (Array.isArray(cUtrSheet)) { ap.utrSheetRows = cUtrSheet; ap.sheetLoadedOnce = true; status.hasAdminPanel = true; }
    if (Array.isArray(cUtrFb) || Array.isArray(cUtrSheet)) {
      ap.utrPayments =
        typeof mergeUtrPaymentsSources === "function"
          ? mergeUtrPaymentsSources(ap.utrSheetRows || [], ap.utrFirebaseRows || [])
          : [...(ap.utrFirebaseRows || []), ...(ap.utrSheetRows || [])];
    }
    const cTickets = khSessionCacheRead(KH_SESSION_CACHE_KEYS.TICKETS, null);
    if (Array.isArray(cTickets)) { ap.tickets = cTickets; status.hasAdminPanel = true; }
    const cMaintExp = khSessionCacheRead(KH_SESSION_CACHE_KEYS.MAINT_EXPENSES, null);
    if (Array.isArray(cMaintExp)) { ap.maintenanceExpenses = cMaintExp; status.hasAdminPanel = true; }
  }

  if (state.landFd) {
    const cLandFd = khSessionCacheRead(KH_SESSION_CACHE_KEYS.LAND_FD, null);
    if (cLandFd && typeof cLandFd === "object") {
      if (cLandFd.schemaVersion === "land_v2") {
        if (Array.isArray(cLandFd.landPlots)) state.landFd.plots = cLandFd.landPlots;
        if (Array.isArray(cLandFd.landReceipts)) state.landFd.receipts = cLandFd.landReceipts;
        if (Array.isArray(cLandFd.formerBataidars)) state.landFd.formerBataidars = cLandFd.formerBataidars;
      }
      if (Array.isArray(cLandFd.fdPortfolio)) state.landFd.fdPortfolio = cLandFd.fdPortfolio;
      state.landFd.loadedOnce = true;
      status.hasLandFd = true;
    }
  }

  return status;
}

function getApps() {
  return window.firebase && Array.isArray(window.firebase.apps) ? window.firebase.apps : [];
}

function getApp() {
  return window.firebase && typeof window.firebase.app === "function" ? window.firebase.app() : null;
}

function initializeApp(cfg) {
  if (!window.firebase || typeof window.firebase.initializeApp !== "function") return null;
  return window.firebase.initializeApp(cfg);
}

function getFirestore(app) {
  if (!window.firebase || typeof window.firebase.firestore !== "function") return null;
  return app ? window.firebase.firestore(app) : window.firebase.firestore();
}

function collection(db, colName) {
  return db.collection(colName);
}

function doc(db, colName, docId) {
  return db.collection(colName).doc(docId);
}

function where(field, op, value) {
  return { __type: "where", field, op, value };
}

function query(ref, ...constraints) {
  let q = ref;
  for (const c of constraints) {
    if (c && c.__type === "where") {
      q = q.where(c.field, c.op, c.value);
    }
  }
  return q;
}

function wrapDocSnap(rawSnap) {
  if (!rawSnap) {
    return {
      id: "",
      exists: () => false,
      data: () => ({}),
      metadata: { fromCache: false, hasPendingWrites: false },
    };
  }
  const existsVal = typeof rawSnap.exists === "function" ? rawSnap.exists() : Boolean(rawSnap.exists);
  return {
    id: rawSnap.id,
    exists: () => existsVal,
    data: () => rawSnap.data(),
    metadata: rawSnap.metadata || { fromCache: false, hasPendingWrites: false },
  };
}

function withFastFirestoreTimeout(promise, ms = 6000) {
  const effectiveMs = Math.max(Number(ms) || 6000, 5000);
  let timer = null;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Request timed out. Please try again.")), effectiveMs);
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function getDocs(qOrCol) {
  return withFastFirestoreTimeout(qOrCol.get(), 7000);
}

async function getDoc(docRef) {
  const raw = await withFastFirestoreTimeout(docRef.get(), 7000);
  return wrapDocSnap(raw);
}

async function addDoc(colRef, data) {
  return withFastFirestoreTimeout(colRef.add(data), 7000);
}

async function updateDoc(docRef, data) {
  return withFastFirestoreTimeout(docRef.update(data), 7000);
}

async function deleteDoc(docRef) {
  return withFastFirestoreTimeout(docRef.delete(), 7000);
}

async function setDoc(docRef, data, options) {
  return withFastFirestoreTimeout(options ? docRef.set(data, options) : docRef.set(data), 7000);
}

function onSnapshot(ref, onNext, onError) {
  const isDocRef = Boolean(ref && typeof ref.set === "function" && typeof ref.add !== "function");
  return ref.onSnapshot(
    (rawSnap) => {
      if (!isDocRef && rawSnap && rawSnap.metadata && rawSnap.metadata.fromCache && rawSnap.empty) {
        return;
      }
      onNext(isDocRef ? wrapDocSnap(rawSnap) : rawSnap);
    },
    onError || (() => {})
  );
}

function serverTimestamp() {
  if (window.firebase && window.firebase.firestore && window.firebase.firestore.FieldValue) {
    return window.firebase.firestore.FieldValue.serverTimestamp();
  }
  return Date.now();
}

const QRCode = {
  async toDataURL(text, opts = {}) {
    const factory = window.qrcode;
    if (typeof factory !== "function") {
      throw new Error("QRCode library unavailable");
    }
    const ecl = opts && typeof opts.errorCorrectionLevel === "string" ? opts.errorCorrectionLevel : "Q";
    const qr = factory(0, ecl);
    qr.addData(String(text || ""), "Byte");
    qr.make();
    const count = qr.getModuleCount();
    const margin = Number.isFinite(Number(opts.margin)) ? Number(opts.margin) : 4;
    const width = Number.isFinite(Number(opts.width)) ? Number(opts.width) : 320;
    const totalModules = count + margin * 2;
    const scale = Math.max(2, Math.floor(width / totalModules));
    const size = totalModules * scale;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const lightColor = opts.color && opts.color.light ? opts.color.light : "#ffffff";
    const darkColor = opts.color && opts.color.dark ? opts.color.dark : "#0f172a";
    ctx.fillStyle = lightColor;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = darkColor;
    for (let r = 0; r < count; r += 1) {
      for (let c = 0; c < count; c += 1) {
        if (qr.isDark(r, c)) {
          ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
        }
      }
    }
    return canvas.toDataURL("image/png");
  },
};

let cachedApp = null;
let cachedDb = null;
let cachedAuth = null;

function getFirebaseAppInstance() {
  try {
    if (!cachedApp) {
      cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    }
    return cachedApp;
  } catch {
    return null;
  }
}

function getFirebaseDb() {
  try {
    const app = getFirebaseAppInstance();
    if (!app) return null;
    if (!cachedDb) {
      cachedDb = getFirestore(app);
    }
    return cachedDb;
  } catch {
    return null;
  }
}

function getFirebaseAuth() {
  try {
    const app = getFirebaseAppInstance();
    if (!app || !window.firebase || typeof window.firebase.auth !== "function") return null;
    if (!cachedAuth) {
      cachedAuth = window.firebase.auth(app);
    }
    return cachedAuth;
  } catch {
    return null;
  }
}

function resolveFirebaseAuthPersistenceMode(rememberMe) {
  return Boolean(rememberMe) ? "local" : "session";
}

async function configureFirebaseSessionPersistence(rememberMe = false) {
  const auth = getFirebaseAuth();
  if (!auth || typeof auth.setPersistence !== "function") return;
  try {
    const mode = resolveFirebaseAuthPersistenceMode(rememberMe);
    const targetPersistence =
      mode === "local"
        ? window.firebase?.auth?.Auth?.Persistence?.LOCAL || "local"
        : window.firebase?.auth?.Auth?.Persistence?.SESSION || "session";
    await withFastFirestoreTimeout(auth.setPersistence(targetPersistence), 1500);
  } catch {}
}

async function reloadFirebaseAuthAndVerifyToken() {
  const auth = getFirebaseAuth();
  if (!auth || !auth.currentUser) return { hasAuthUser: false, valid: true };
  try {
    if (typeof auth.currentUser.reload === "function") {
      await withFastFirestoreTimeout(auth.currentUser.reload(), 5000);
    }
    if (!auth.currentUser) {
      return { hasAuthUser: true, valid: false, reason: "deleted" };
    }
    if (typeof auth.currentUser.getIdToken === "function") {
      await withFastFirestoreTimeout(auth.currentUser.getIdToken(true), 5000);
    }
    return { hasAuthUser: true, valid: true };
  } catch (err) {
    const code = String(err?.code || "").toLowerCase();
    const isAuthRevoked =
      code === "auth/user-not-found" ||
      code === "auth/user-disabled" ||
      code === "auth/invalid-user-token" ||
      code === "auth/user-token-expired" ||
      code === "auth/token-revoked";
    if (isAuthRevoked) {
      return { hasAuthUser: true, valid: false, reason: code };
    }
    return { hasAuthUser: true, valid: true, reason: "transient_timeout" };
  }
}

async function signOutFirebaseAuth() {
  const auth = getFirebaseAuth();
  if (!auth || typeof auth.signOut !== "function") return;
  try {
    await withFastFirestoreTimeout(auth.signOut(), 1200);
  } catch {}
}

function mapDocToManagedUser(id, data) {
  const role = resolveAccountRole(data.role);
  const rawCreated = data.createdAt;
  const createdAtMs =
    rawCreated && typeof rawCreated === "object" && typeof rawCreated.toMillis === "function"
      ? rawCreated.toMillis()
      : typeof rawCreated === "number"
      ? rawCreated
      : Date.now();
  const rawEmail =
    typeof data.email === "string" && data.email.trim()
      ? data.email.trim()
      : typeof data.Email === "string" && data.Email.trim()
      ? data.Email.trim()
      : typeof data.emailAddress === "string" && data.emailAddress.trim()
      ? data.emailAddress.trim()
      : typeof data.loginId === "string" && data.loginId.trim()
      ? data.loginId.trim()
      : "";
  const rawUniqueId =
    (typeof data.uniqueId === "string" && data.uniqueId.trim()) ||
    (typeof data.renterUniqueId === "string" && data.renterUniqueId.trim()) ||
    (typeof data.renterId === "string" && data.renterId.trim()) ||
    "";
  const rawUserId =
    (typeof data.userId === "string" && data.userId.trim()) ||
    (typeof data.user_id === "string" && data.user_id.trim()) ||
    (typeof data.UserID === "string" && data.UserID.trim()) ||
    deriveFallbackUserId(id, role);
  const rawName =
    (typeof data.name === "string" && data.name.trim()) ||
    (typeof data.fullName === "string" && data.fullName.trim()) ||
    (typeof data.displayName === "string" && data.displayName.trim()) ||
    (typeof data.renterName === "string" && data.renterName.trim()) ||
    rawEmail ||
    rawUniqueId ||
    rawUserId ||
    "";
  return {
    id,
    userId: rawUserId,
    name: rawName,
    password:
      (typeof data.password === "string" && data.password) ||
      (typeof data.Password === "string" && data.Password) ||
      "",
    role,
    isBlocked: isUserAccountBlocked(data),
    email: rawEmail,
    mobile:
      typeof data.mobile === "string" && data.mobile.trim()
        ? data.mobile.trim()
        : typeof data.phone === "string" && data.phone.trim()
        ? data.phone.trim()
        : typeof data.mobileNumber === "string" && data.mobileNumber.trim()
        ? data.mobileNumber.trim()
        : "",
    aadhaar:
      typeof data.aadhaar === "string" && data.aadhaar.trim()
        ? data.aadhaar.trim()
        : typeof data.aadhaarNumber === "string" && data.aadhaarNumber.trim()
        ? data.aadhaarNumber.trim()
        : "",
    uniqueId: rawUniqueId,
    renterId:
      typeof data.renterId === "string" && data.renterId.trim()
        ? data.renterId.trim()
        : rawUniqueId,
    assignedProperty:
      typeof data.assignedProperty === "string" && data.assignedProperty.trim()
        ? data.assignedProperty.trim()
        : typeof data.propertyName === "string" && data.propertyName.trim()
        ? data.propertyName.trim()
        : "",
    assignedFlat:
      typeof data.assignedFlat === "string" && data.assignedFlat.trim()
        ? data.assignedFlat.trim()
        : typeof data.flatName === "string" && data.flatName.trim()
        ? data.flatName.trim()
        : "",
    activeFlats: normalizeActiveFlatsList(
      data.activeFlats,
      typeof data.assignedProperty === "string" ? data.assignedProperty : "",
      typeof data.assignedFlat === "string" ? data.assignedFlat : "",
      isUserAccountBlocked(data)
    ),
    permissions:
      data.permissions && typeof data.permissions === "object" && !Array.isArray(data.permissions)
        ? { ...data.permissions }
        : undefined,
    allowedModules: Array.isArray(data.allowedModules)
      ? data.allowedModules.map((x) => String(x || "").trim()).filter(Boolean)
      : undefined,
    accessLevel: typeof data.accessLevel === "string" ? data.accessLevel : undefined,
    portalScope: typeof data.portalScope === "string" ? data.portalScope : undefined,
    themePreference: normalizeThemePreference(data.themePreference) || undefined,
    createdAtMs,
  };
}

function mergeManagedUserCollections(primaryDocs, fallbackDocs) {
  const byId = new Map();
  const seenIdentityKeys = new Set();
  const addUser = (u) => {
    if (!u || (!u.email && !u.name && !u.userId && !u.uniqueId)) return;
    if (state.deletedUserDocIds && state.deletedUserDocIds.has(u.id)) return;
    const idKey = String(u.id || "").trim();
    const emailKey = String(u.email || "").trim().toLowerCase();
    const uidKey = String(u.uniqueId || u.userId || "").trim().toUpperCase();
    if (idKey && byId.has(idKey)) return;
    if (emailKey && seenIdentityKeys.has(`e:${emailKey}`)) return;
    if (uidKey && seenIdentityKeys.has(`id:${uidKey}`)) return;
    if (idKey) byId.set(idKey, u);
    else byId.set(`anon_${byId.size}`, u);
    if (emailKey) seenIdentityKeys.add(`e:${emailKey}`);
    if (uidKey) seenIdentityKeys.add(`id:${uidKey}`);
  };
  for (const u of primaryDocs || []) addUser(u);
  for (const u of fallbackDocs || []) addUser(u);
  return Array.from(byId.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
}

function subscribeFirebaseAdmins(onUpdate) {
  const db = getFirebaseDb();
  if (!db) return null;
  let primaryList = [];
  let fallbackList = [];
  const emitMerged = () => {
    const merged = mergeManagedUserCollections(primaryList, fallbackList);
    if (merged.length > 0) {
      saveLocalFallback(STORAGE_KEYS.LOCAL_USERS, merged);
      onUpdate(merged);
    }
  };
  try {
    const unsubPrimary = onSnapshot(
      collection(db, FIREBASE_COLLECTIONS.PRIMARY_USERS),
      (snap) => {
        const next = [];
        snap.forEach((d) => {
          if (state.deletedUserDocIds && state.deletedUserDocIds.has(d.id)) return;
          const mapped = mapDocToManagedUser(d.id, d.data() || {});
          if (mapped.email || mapped.name || mapped.userId) next.push(mapped);
        });
        primaryList = next;
        emitMerged();
      },
      () => {}
    );
    const unsubFallback = onSnapshot(
      collection(db, FIREBASE_COLLECTIONS.FALLBACK_USERS),
      (snap) => {
        const next = [];
        snap.forEach((d) => {
          if (state.deletedUserDocIds && state.deletedUserDocIds.has(d.id)) return;
          const mapped = mapDocToManagedUser(d.id, d.data() || {});
          if (mapped.email || mapped.name || mapped.userId) next.push(mapped);
        });
        fallbackList = next;
        emitMerged();
      },
      () => {}
    );
    return () => {
      try { if (typeof unsubPrimary === "function") unsubPrimary(); } catch {}
      try { if (typeof unsubFallback === "function") unsubFallback(); } catch {}
    };
  } catch {
    return null;
  }
}

async function fetchFirebaseUsers(fallbackUsers) {
  const cachedFallback = loadLocalFallback(STORAGE_KEYS.LOCAL_USERS, fallbackUsers);
  const db = getFirebaseDb();
  if (!db) return cachedFallback;
  try {
    const cols = [FIREBASE_COLLECTIONS.PRIMARY_USERS, FIREBASE_COLLECTIONS.FALLBACK_USERS];
    const results = await Promise.allSettled(
      cols.map((colName) => withFastFirestoreTimeout(getDocs(collection(db, colName)), 2500))
    );
    const primaryDocs = [];
    const fallbackDocs = [];
    const primaryOk = results[0]?.status === "fulfilled" && Boolean(results[0]?.value);
    results.forEach((res, idx) => {
      if (res.status === "fulfilled" && res.value) {
        const targetArr = idx === 0 ? primaryDocs : fallbackDocs;
        res.value.forEach((d) => {
          const mapped = mapDocToManagedUser(d.id, d.data() || {});
          if (mapped.email || mapped.name || mapped.userId) targetArr.push(mapped);
        });
      }
    });
    // If primary admins collection timed out on cold mobile boot, preserve cached admins to avoid false logout
    if (!primaryOk && Array.isArray(cachedFallback) && cachedFallback.length > 0) {
      for (const u of cachedFallback) {
        if (u && (u.role === "admin" || u.role === "manager" || u.role === "viewer")) {
          primaryDocs.push(u);
        }
      }
    }
    const list = mergeManagedUserCollections(primaryDocs, fallbackDocs);
    if (list.length > 0) {
      saveLocalFallback(STORAGE_KEYS.LOCAL_USERS, list);
      khSessionCacheWrite(KH_SESSION_CACHE_KEYS.USERS, list);
      return list;
    }
    return cachedFallback;
  } catch {
    return cachedFallback;
  }
}

async function lookupFirebaseUserByEmail(rawEmail) {
  const db = getFirebaseDb();
  const trimmed = String(rawEmail || "").trim();
  const normalized = trimmed.toLowerCase();
  const upper = trimmed.toUpperCase();
  if (!db || !normalized) return [];
  const cols = [FIREBASE_COLLECTIONS.PRIMARY_USERS, FIREBASE_COLLECTIONS.FALLBACK_USERS];
  const variants = Array.from(new Set([normalized, trimmed, upper].filter(Boolean)));
  const queries = [];
  for (const colName of cols) {
    for (const v of variants) {
      queries.push(withFastFirestoreTimeout(getDocs(query(collection(db, colName), where("email", "==", v))), 900));
    }
  }
  const results = await Promise.allSettled(queries);
  const matches = [];
  const seen = new Set();
  for (const res of results) {
    if (res.status === "fulfilled" && res.value && !res.value.empty) {
      res.value.forEach((d) => {
        if (!seen.has(d.id)) {
          seen.add(d.id);
          matches.push(mapDocToManagedUser(d.id, d.data()));
        }
      });
    }
  }
  return matches;
}

async function createFirebaseUser(user) {
  const db = getFirebaseDb();
  const isBlockedFlag = Boolean(user.isBlocked);
  const assignedProperty = String(user.assignedProperty || "").trim();
  const assignedFlat = String(user.assignedFlat || "").trim();
  const activeFlats = Array.isArray(user.activeFlats)
    ? normalizeActiveFlatsList(user.activeFlats)
    : (user.role === "renter" && assignedFlat
        ? addFlatToActiveFlats([], assignedProperty, assignedFlat)
        : []);
  const payload = {
    userId: user.userId,
    name: String(user.name || "").trim(),
    password: user.password,
    role: user.role,
    isBlocked: isBlockedFlag,
    blocked: isBlockedFlag,
    status: isBlockedFlag ? "blocked" : "active",
    email: String(user.email || "").trim(),
    mobile: String(user.mobile || "").trim(),
    phone: String(user.mobile || user.phone || "").trim(),
    aadhaar: String(user.aadhaar || "").trim(),
    uniqueId: String(user.uniqueId || user.renterId || "").trim(),
    renterId: String(user.renterId || user.uniqueId || "").trim(),
    assignedProperty,
    assignedFlat,
    activeFlats,
    ...(user.role === "viewer" || user.role === "manager"
      ? buildRolePermissionsPayload(user.role, user.permissions)
      : {}),
  };
  const docId = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  if (db) {
    try {
      await withFastFirestoreTimeout(
        setDoc(doc(db, FIREBASE_COLLECTIONS.PRIMARY_USERS, docId), {
          ...payload,
          createdAt: serverTimestamp(),
        }),
        1200
      );
      return { ...payload, id: docId, createdAtMs: Date.now() };
    } catch {}
  }
  return {
    ...payload,
    id: docId,
    createdAtMs: Date.now(),
  };
}

async function updateFirebaseUser(id, updates) {
  const db = getFirebaseDb();
  if (!db) return;
  const payload = { ...updates };
  if ("isBlocked" in payload) {
    payload.blocked = Boolean(payload.isBlocked);
    payload.status = payload.isBlocked ? "blocked" : "active";
  }
  await Promise.allSettled(
    [
      FIREBASE_COLLECTIONS.PRIMARY_USERS,
      FIREBASE_COLLECTIONS.FALLBACK_USERS,
    ].map((colName) =>
      withFastFirestoreTimeout(
        updateDoc(doc(db, colName, id), {
          ...payload,
          updatedAt: serverTimestamp(),
        }),
        1200
      )
    )
  );
}

async function lookupFirebaseUsersByUniqueId(rawUniqueId) {
  const normUid = normalizeUniqueIdForAccount(rawUniqueId);
  const db = getFirebaseDb();
  if (!db || !normUid) return [];
  const cols = [FIREBASE_COLLECTIONS.PRIMARY_USERS, FIREBASE_COLLECTIONS.FALLBACK_USERS];
  const variants = Array.from(new Set([normUid, normUid.toLowerCase(), String(rawUniqueId || "").trim()].filter(Boolean)));
  const queries = [];
  for (const colName of cols) {
    for (const v of variants) {
      queries.push(withFastFirestoreTimeout(getDocs(query(collection(db, colName), where("uniqueId", "==", v))), 1000));
      queries.push(withFastFirestoreTimeout(getDocs(query(collection(db, colName), where("renterId", "==", v))), 1000));
    }
  }
  const results = await Promise.allSettled(queries);
  const byId = new Map();
  for (const res of results) {
    if (res.status === "fulfilled" && res.value && !res.value.empty) {
      res.value.forEach((d) => {
        if (state.deletedUserDocIds && state.deletedUserDocIds.has(d.id)) return;
        if (!byId.has(d.id)) byId.set(d.id, mapDocToManagedUser(d.id, d.data()));
      });
    }
  }
  return Array.from(byId.values());
}

async function buildMergedLiveUserPoolForUniqueId(rawUniqueId) {
  const normUid = normalizeUniqueIdForAccount(rawUniqueId);
  const [liveAll, directUidMatches, directEmailMatches] = await Promise.all([
    fetchFirebaseUsers(state.users).catch(() => state.users || []),
    lookupFirebaseUsersByUniqueId(normUid).catch(() => []),
    normUid ? lookupFirebaseUserByEmail(normUid).catch(() => []) : Promise.resolve([]),
  ]);
  const merged = new Map();
  for (const u of [
    ...(directUidMatches || []),
    ...(directEmailMatches || []),
    ...(liveAll || []),
    ...(state.users || []),
    ...loadLocalFallback(STORAGE_KEYS.LOCAL_USERS, []),
  ]) {
    if (!u) continue;
    if (u.id && state.deletedUserDocIds?.has(u.id)) continue;
    const key = u.id || `${u.email || ""}_${u.userId || ""}`;
    if (!merged.has(key)) merged.set(key, u);
  }
  const pool = Array.from(merged.values());
  if (pool.length > 0) {
    state.users = pool;
    saveLocalFallback(STORAGE_KEYS.LOCAL_USERS, state.users);
  }
  return pool;
}

async function fetchAutoCreatedAccountUniqueIdsFromFirestore() {
  const localSet = loadAutoCreatedAccountUniqueIds();
  const db = getFirebaseDb();
  if (!db) return localSet;
  try {
    const snap = await withFastFirestoreTimeout(
      getDoc(doc(db, FIREBASE_COLLECTIONS.APP_CONFIG, "auto_created_renter_accounts")),
      1200
    );
    if (snap && snap.exists()) {
      const data = snap.data() || {};
      const list = Array.isArray(data.createdUniqueIds) ? data.createdUniqueIds : [];
      for (const id of list) {
        const norm = normalizeUniqueIdForAccount(id);
        if (norm) localSet.add(norm);
      }
      saveAutoCreatedAccountUniqueIds(Array.from(localSet));
    }
  } catch {}
  return localSet;
}

async function saveAutoCreatedAccountUniqueIdToFirestore(rawUid) {
  const normUid = normalizeUniqueIdForAccount(rawUid);
  if (!normUid) return;
  const updatedList = markUniqueIdAutoAccountCreated(normUid);
  const db = getFirebaseDb();
  if (!db) return;
  try {
    const ref = doc(db, FIREBASE_COLLECTIONS.APP_CONFIG, "auto_created_renter_accounts");
    const existingSnap = await withFastFirestoreTimeout(getDoc(ref), 1200).catch(() => null);
    const existingList =
      existingSnap && existingSnap.exists() && Array.isArray(existingSnap.data()?.createdUniqueIds)
        ? existingSnap.data().createdUniqueIds
        : [];
    const combined = Array.from(
      new Set([...existingList, ...updatedList, normUid].map((x) => normalizeUniqueIdForAccount(x)).filter(Boolean))
    );
    await withFastFirestoreTimeout(
      setDoc(
        ref,
        {
          createdUniqueIds: combined,
          updatedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ),
      1200
    );
  } catch {}
}

function collectOtherActiveFlatsForUniqueId(uniqueId, excludeFlatId = "") {
  const normUid = normalizeUniqueIdForAccount(uniqueId);
  if (!normUid) return [];
  const propById = new Map((state.workspace?.properties || []).map((p) => [p.id, p.name || ""]));
  const list = [];
  for (const f of state.workspace?.flats || []) {
    if (!f || (excludeFlatId && f.id === excludeFlatId)) continue;
    if (String(f.renterStatus || "").trim() !== "Active") continue;
    const fUid = normalizeUniqueIdForAccount(f.uniqueId || f.renterId);
    if (fUid && fUid === normUid) {
      list.push({
        propertyName: propById.get(f.propertyId) || "",
        flatName: f.flatName || "",
      });
    }
  }
  return list;
}

async function syncRenterLifetimeFirebaseAccountOnProfileSave({
  uniqueId,
  renterName,
  mobileNumber,
  aadhaarNumber = "",
  propertyName = "",
  flatName = "",
  renterStatus = "Active",
}) {
  const normUid = normalizeUniqueIdForAccount(uniqueId);
  const cleanMobile10 = extractClean10DigitMobile(mobileNumber);
  if (!normUid || !String(renterName || "").trim() || !cleanMobile10 || renterStatus === "Left" || renterStatus === "Vacant") {
    return { status: "skipped", toastMessage: "" };
  }
  const [pool, historySet] = await Promise.all([
    buildMergedLiveUserPoolForUniqueId(normUid),
    fetchAutoCreatedAccountUniqueIdsFromFirestore(),
  ]);
  const plan = planRenterProfileAccountSync({
    uniqueId: normUid,
    renterName,
    mobileNumber,
    aadhaarNumber,
    propertyName,
    flatName,
    renterStatus,
    existingUsers: pool,
    createdUniqueIdsHistory: historySet,
  });
  if (plan.action === "create") {
    const created = await createFirebaseUser(plan.payload);
    state.users = [created, ...(state.users || []).filter((u) => u && u.id !== created.id)];
    saveLocalFallback(STORAGE_KEYS.LOCAL_USERS, state.users);
    await saveAutoCreatedAccountUniqueIdToFirestore(normUid);
    return { status: "created", userId: created.userId, user: created, toastMessage: plan.toastMessage };
  }
  return { status: "skipped", toastMessage: "" };
}

async function syncRenterLeaveToFirebaseAccount({
  uniqueId,
  propertyName = "",
  flatName = "",
  excludeFlatId = "",
}) {
  const normUid = normalizeUniqueIdForAccount(uniqueId);
  if (!normUid) return { status: "none", shouldAutoBlock: false };
  const pool = await buildMergedLiveUserPoolForUniqueId(normUid);
  const otherActive = collectOtherActiveFlatsForUniqueId(normUid, excludeFlatId);
  const plan = planRenterLeaveLifecycle({
    uniqueId: normUid,
    propertyName,
    flatName,
    existingUsers: pool,
    otherActiveFlatsForSameUid: otherActive,
  });
  if (plan.action === "update") {
    await updateFirebaseUser(plan.existingId, plan.updates);
    state.users = (state.users || []).map((u) =>
      u && u.id === plan.existingId
        ? {
            ...u,
            ...plan.updates,
            blocked: Boolean(plan.updates.isBlocked),
            status: plan.updates.isBlocked ? "blocked" : "active",
          }
        : u
    );
    saveLocalFallback(STORAGE_KEYS.LOCAL_USERS, state.users);
    return {
      status: plan.shouldAutoBlock ? "blocked" : "active_remaining",
      userId: plan.userId,
      shouldAutoBlock: plan.shouldAutoBlock,
      nextActiveFlats: plan.nextActiveFlats,
    };
  }
  return { status: "none", shouldAutoBlock: false };
}

async function syncRenterShiftToFirebaseAccount({
  uniqueId,
  renterName = "",
  sourcePropertyName = "",
  sourceFlatName = "",
  targetPropertyName = "",
  targetFlatName = "",
}) {
  const normUid = normalizeUniqueIdForAccount(uniqueId);
  if (!normUid) return { status: "none" };
  const pool = await buildMergedLiveUserPoolForUniqueId(normUid);
  const plan = planRenterShiftLifecycle({
    uniqueId: normUid,
    renterName,
    sourcePropertyName,
    sourceFlatName,
    targetPropertyName,
    targetFlatName,
    existingUsers: pool,
  });
  if (plan.action === "update") {
    await updateFirebaseUser(plan.existingId, plan.updates);
    state.users = (state.users || []).map((u) =>
      u && u.id === plan.existingId
        ? { ...u, ...plan.updates, blocked: false, status: "active" }
        : u
    );
    saveLocalFallback(STORAGE_KEYS.LOCAL_USERS, state.users);
    return { status: "shifted", userId: plan.userId };
  }
  return { status: "none" };
}

async function syncRenterReturnOrRenewalToFirebaseAccount({
  uniqueId,
  renterName = "",
  mobileNumber = "",
  aadhaarNumber = "",
  propertyName = "",
  flatName = "",
}) {
  const normUid = normalizeUniqueIdForAccount(uniqueId);
  if (!normUid) return { status: "none" };
  const pool = await buildMergedLiveUserPoolForUniqueId(normUid);
  const existing = findExistingAccountByUniqueId(pool, normUid);
  if (!existing) return { status: "none" };
  const seedActiveFlats = normalizeActiveFlatsList(
    existing.activeFlats,
    existing.assignedProperty,
    existing.assignedFlat,
    Boolean(existing.isBlocked)
  );
  const nextActiveFlats = addFlatToActiveFlats(seedActiveFlats, propertyName, flatName);
  const updates = {
    assignedProperty: String(propertyName || existing.assignedProperty || "").trim(),
    assignedFlat: String(flatName || existing.assignedFlat || "").trim(),
    activeFlats: nextActiveFlats,
    isBlocked: false,
    uniqueId: normUid,
    renterId: normUid,
  };
  await updateFirebaseUser(existing.id, updates);
  state.users = (state.users || []).map((u) =>
    u && u.id === existing.id
      ? { ...u, ...updates, blocked: false, status: "active" }
      : u
  );
  saveLocalFallback(STORAGE_KEYS.LOCAL_USERS, state.users);
  return { status: "reactivated", userId: String(existing.userId || existing.renterId || normUid).trim() };
}

async function deleteFirebaseUser(id) {
  const db = getFirebaseDb();
  if (!db) return;
  for (const colName of [
    FIREBASE_COLLECTIONS.PRIMARY_USERS,
    FIREBASE_COLLECTIONS.FALLBACK_USERS,
  ]) {
    try {
      await withFastFirestoreTimeout(deleteDoc(doc(db, colName, id)), 1200);
    } catch {}
  }
}

async function purgeFirebaseLoginLogs() {
  try {
    window.localStorage.removeItem(STORAGE_KEYS.LOCAL_LOGIN_LOGS);
  } catch {}
  const db = getFirebaseDb();
  if (!db) return [];
  try {
    const snap = await withFastFirestoreTimeout(getDocs(collection(db, FIREBASE_COLLECTIONS.LOGIN_LOGS)), 1500);
    const deletions = [];
    snap.forEach((d) => {
      deletions.push(withFastFirestoreTimeout(deleteDoc(doc(db, FIREBASE_COLLECTIONS.LOGIN_LOGS, d.id)), 1200));
    });
    if (deletions.length > 0) {
      await Promise.allSettled(deletions);
    }
  } catch {}
  return [];
}

async function appendFirebaseLoginLog() {
  return { entry: null, logs: [] };
}

async function fetchFirebaseLoginLogs() {
  return purgeFirebaseLoginLogs();
}

/* ============================================================================
 * SINGLE-DEVICE SESSION MANAGER (SOLE AUTHORITATIVE MODULE)
 * One localStorage key for sessionId, one for kickedFlag, one Firestore doc:
 *   app_config / active_session_<normalizedUserKey> -> { activeSessionId }
 * ========================================================================== */
const khSingleDeviceSession = (() => {
  let activeUnsub = null;
  let activeUserKey = "";
  let activeSessionId = "";

  function getUserKey(sessionIdentity) {
    return String(sessionIdentity || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "_");
  }

  function getSessionDocRef(db, sessionIdentity) {
    const key = getUserKey(sessionIdentity);
    if (!db || !key) return null;
    return doc(db, FIREBASE_COLLECTIONS.APP_CONFIG, `active_session_${key}`);
  }

  function extractSessionId(data) {
    if (!data || typeof data !== "object") return null;
    if ("activeSessionId" in data) {
      if (typeof data.activeSessionId === "string") {
        const trimmed = data.activeSessionId.trim();
        return trimmed.length > 0 ? trimmed : null;
      }
      return null;
    }
    return null;
  }

  function createSessionId() {
    const randomPart =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Math.random().toString(36).slice(2, 12)}_${Math.random().toString(36).slice(2, 12)}`;
    return `kh_sess_${Date.now().toString(36)}_${randomPart}`;
  }

  function readLocalSessionId() {
    try {
      const localVal = window.localStorage.getItem(STORAGE_KEYS.SESSION_ID);
      if (localVal && localVal.trim()) return localVal.trim();
      const sessionVal = window.sessionStorage.getItem(STORAGE_KEYS.SESSION_ID);
      return sessionVal && sessionVal.trim() ? sessionVal.trim() : "";
    } catch {
      return "";
    }
  }

  function saveLocalSessionId(sessionId, opts = {}) {
    const clean = String(sessionId || "").trim();
    const remember = Boolean(opts && opts.remember);
    try {
      if (clean) {
        if (remember) {
          window.localStorage.setItem(STORAGE_KEYS.SESSION_ID, clean);
          window.sessionStorage.removeItem(STORAGE_KEYS.SESSION_ID);
        } else {
          window.sessionStorage.setItem(STORAGE_KEYS.SESSION_ID, clean);
          window.localStorage.removeItem(STORAGE_KEYS.SESSION_ID);
        }
      } else {
        window.localStorage.removeItem(STORAGE_KEYS.SESSION_ID);
        window.sessionStorage.removeItem(STORAGE_KEYS.SESSION_ID);
      }
    } catch {}
    return clean;
  }

  function clearLocalSessionId() {
    try {
      window.localStorage.removeItem(STORAGE_KEYS.SESSION_ID);
    } catch {}
    try {
      window.sessionStorage.removeItem(STORAGE_KEYS.SESSION_ID);
    } catch {}
  }

  function isKicked() {
    try {
      return window.localStorage.getItem(STORAGE_KEYS.KICKED_FLAG) === "1";
    } catch {
      return false;
    }
  }

  function setKickedFlag() {
    try {
      window.localStorage.setItem(STORAGE_KEYS.KICKED_FLAG, "1");
    } catch {}
  }

  function clearKickedFlag() {
    try {
      window.localStorage.removeItem(STORAGE_KEYS.KICKED_FLAG);
    } catch {}
  }

  function unsubscribe() {
    if (typeof activeUnsub === "function") {
      try { activeUnsub(); } catch {}
    }
    activeUnsub = null;
    activeUserKey = "";
    activeSessionId = "";
  }

  function evaluateConflict(localSessionId, remoteActiveSessionId) {
    const localClean = String(localSessionId || "").trim();
    const remoteClean = String(remoteActiveSessionId || "").trim();
    if (!localClean || !remoteClean) return false;
    return localClean !== remoteClean;
  }

  async function fetchRemoteActiveSessionId(sessionIdentity) {
    const db = getFirebaseDb();
    const ref = getSessionDocRef(db, sessionIdentity);
    if (!ref) return null;
    try {
      const snap = await withFastFirestoreTimeout(getDoc(ref), 3500);
      if (snap && snap.exists()) {
        return extractSessionId(snap.data());
      }
    } catch {}
    return null;
  }

  async function writeRemoteActiveSession(sessionIdentity, sessionId, deviceId, deviceInfo) {
    const cleanId = String(sessionId || "").trim();
    const normalizedIdentity = String(sessionIdentity || "").trim().toLowerCase();
    const db = getFirebaseDb();
    const ref = getSessionDocRef(db, normalizedIdentity);
    if (!ref || !cleanId) return { ok: false };
    try {
      await setDoc(
        ref,
        {
          accountEmail: normalizedIdentity,
          activeSessionId: cleanId,
          deviceId: String(deviceId || ""),
          deviceInfo: String(deviceInfo || ""),
          updatedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  async function clearRemoteActiveSessionIfOwner(sessionIdentity, expectedSessionId) {
    const expected = String(expectedSessionId || "").trim();
    const normalizedIdentity = String(sessionIdentity || "").trim().toLowerCase();
    const db = getFirebaseDb();
    const ref = getSessionDocRef(db, normalizedIdentity);
    if (!ref || !expected) return false;
    try {
      const snap = await getDoc(ref);
      if (snap && snap.exists()) {
        const remote = extractSessionId(snap.data());
        if (remote && remote !== expected) return false;
      }
      await setDoc(
        ref,
        {
          accountEmail: normalizedIdentity,
          activeSessionId: null,
          deviceId: null,
          clearedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return true;
    } catch {
      return false;
    }
  }

  function attachListener(sessionIdentity, sessionId, onKicked) {
    const userKey = getUserKey(sessionIdentity);
    const cleanId = String(sessionId || "").trim() || readLocalSessionId();
    if (!userKey || !cleanId) return () => {};
    if (activeUnsub && activeUserKey === userKey && activeSessionId === cleanId) {
      return activeUnsub;
    }
    unsubscribe();
    const db = getFirebaseDb();
    const ref = getSessionDocRef(db, sessionIdentity);
    if (!ref) return () => {};

    activeUserKey = userKey;
    activeSessionId = cleanId;
    let kickedTriggered = false;

    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (kickedTriggered) return;
        if (!snap || !snap.exists()) return;
        // Ignore stale offline cache snapshots so a newly logged-in device never sees an old cached token
        if (snap.metadata && snap.metadata.fromCache && !snap.metadata.hasPendingWrites) return;
        const remoteId = extractSessionId(snap.data());
        if (!evaluateConflict(cleanId, remoteId)) return;
        kickedTriggered = true;
        unsubscribe();
        setKickedFlag();
        if (typeof onKicked === "function") {
          onKicked({
            email: String(sessionIdentity || "").trim(),
            localSessionId: cleanId,
            remoteSessionId: remoteId,
          });
        }
      },
      () => {}
    );

    activeUnsub = () => {
      try { unsub(); } catch {}
    };
    return activeUnsub;
  }

  function cleanupLocalOnly() {
    unsubscribe();
    clearKickedFlag();
    clearLocalSessionId();
    if (typeof persistSession === "function") persistSession(null);
    if (typeof khSessionCacheClearAll === "function") khSessionCacheClearAll();
    try { window.localStorage.removeItem(STORAGE_KEYS.SESSION); } catch {}
    try { window.sessionStorage.removeItem(STORAGE_KEYS.SESSION_BACKUP); } catch {}
    try { window.sessionStorage.removeItem(STORAGE_KEYS.WORKSPACE_CACHE); } catch {}
    try { window.sessionStorage.removeItem(STORAGE_KEYS.FLASH_TOAST); } catch {}
  }

  async function migrateSessionIdentityKey(oldIdentity, newIdentity, sessionId, deviceId, deviceInfo, onKicked) {
    const oldKey = getUserKey(oldIdentity);
    const newKey = getUserKey(newIdentity);
    const cleanId = String(sessionId || "").trim() || readLocalSessionId();
    if (!cleanId || !newKey || oldKey === newKey) return;
    unsubscribe();
    await writeRemoteActiveSession(newIdentity, cleanId, deviceId, deviceInfo);
    if (oldKey) {
      await clearRemoteActiveSessionIfOwner(oldIdentity, cleanId);
    }
    if (typeof onKicked === "function") {
      attachListener(newIdentity, cleanId, onKicked);
    }
  }

  return {
    getUserKey,
    extractSessionId,
    createSessionId,
    readLocalSessionId,
    saveLocalSessionId,
    clearLocalSessionId,
    isKicked,
    setKickedFlag,
    clearKickedFlag,
    unsubscribe,
    evaluateConflict,
    fetchRemoteActiveSessionId,
    writeRemoteActiveSession,
    clearRemoteActiveSessionIfOwner,
    attachListener,
    cleanupLocalOnly,
    migrateSessionIdentityKey,
  };
})();

async function deleteFirestoreRenterCascade({ flatIds = [], uniqueIds = [], propertyId = "" }) {
  const db = getFirebaseDb();
  if (!db) return;
  const flatIdSet = new Set((flatIds || []).filter(Boolean));
  const uidSet = new Set();
  for (const u of uniqueIds || []) {
    const clean = String(u || "").trim().toLowerCase();
    if (clean) uidSet.add(clean);
    const digits = normalizeUniqueId(clean);
    if (digits) uidSet.add(digits);
  }
  try {
    const snap = await withFastFirestoreTimeout(getDocs(collection(db, FIREBASE_COLLECTIONS.RENTER_DOCUMENTS)), 1200);
    const dels = [];
    snap.forEach((d) => {
      const data = d.data() || {};
      const docFlatId = String(data.flatId || "").trim();
      const docPropId = String(data.propertyId || "").trim();
      const docUid = String(data.uniqueId || data.renterId || "").trim().toLowerCase();
      const docUidDigits = normalizeUniqueId(docUid);
      if (
        (docFlatId && flatIdSet.has(docFlatId)) ||
        (propertyId && docPropId === propertyId) ||
        (docUid && uidSet.has(docUid)) ||
        (docUidDigits && uidSet.has(docUidDigits))
      ) {
        dels.push(withFastFirestoreTimeout(deleteDoc(doc(db, FIREBASE_COLLECTIONS.RENTER_DOCUMENTS, d.id)), 1200));
      }
    });
    if (dels.length > 0) await Promise.allSettled(dels);
  } catch {}
  for (const colName of [
    FIREBASE_COLLECTIONS.FALLBACK_USERS,
    FIREBASE_COLLECTIONS.PRIMARY_USERS,
  ]) {
    try {
      const snap = await withFastFirestoreTimeout(getDocs(collection(db, colName)), 1200);
      const dels = [];
      snap.forEach((d) => {
        const data = d.data() || {};
        const role = resolveAccountRole(data.role);
        if (role === "admin") return;
        const docUid = String(data.uniqueId || data.renterId || data.userId || "").trim().toLowerCase();
        const docUidDigits = normalizeUniqueId(docUid);
        if (
          (docUid && uidSet.has(docUid)) ||
          (docUidDigits && uidSet.has(docUidDigits))
        ) {
          dels.push(withFastFirestoreTimeout(deleteDoc(doc(db, colName, d.id)), 1200));
        }
      });
      if (dels.length > 0) await Promise.allSettled(dels);
    } catch {}
  }
}

function purgeLocalFlatCachesForIds(flatIds = []) {
  const flatIdSet = new Set((flatIds || []).filter(Boolean));
  if (flatIdSet.size === 0) return;
  for (const storageKey of [STORAGE_KEYS.RENT_SCHEDULES, STORAGE_KEYS.FLAT_RATES]) {
    try {
      const map = loadLocalFallback(storageKey, {});
      let changed = false;
      for (const k of Object.keys(map)) {
        const prefix = k.split("__")[0];
        if (flatIdSet.has(prefix)) {
          delete map[k];
          changed = true;
        }
      }
      if (changed) saveLocalFallback(storageKey, map);
    } catch {}
  }
  if (state && state.monthPrevOverrides) {
    for (const k of Object.keys(state.monthPrevOverrides)) {
      const prefix = k.split("__")[0];
      if (flatIdSet.has(prefix)) {
        delete state.monthPrevOverrides[k];
      }
    }
  }
}

// Legacy duplicate active-session helpers removed; all single-device session operations live in khSingleDeviceSession above.

function shouldAutoLogoutDeletedSession(session, liveUsersList, hadSeenUserInList = false) {
  if (!session || !hadSeenUserInList || !Array.isArray(liveUsersList)) return false;
  const matched = liveUsersList.find((u) => isSameUserAccount(session, u));
  return !matched;
}

function subscribeFirebaseUserBlockStatus(userDocId, userEmail, onBlockedChange, onAccountDeleted = null) {
  const db = getFirebaseDb();
  if (!db) return () => {};
  const normalized = String(userEmail || "").trim().toLowerCase();
  const unsubs = [];
  const cols = [FIREBASE_COLLECTIONS.PRIMARY_USERS, FIREBASE_COLLECTIONS.FALLBACK_USERS];
  const docExistsByCol = {};
  const queryCountByCol = {};
  let hasSeenDocExists = false;
  let hasSeenQueryMatch = false;
  let deletedNotified = false;
  const notifyDeletedOnce = () => {
    if (deletedNotified || typeof onAccountDeleted !== "function") return;
    deletedNotified = true;
    onAccountDeleted();
  };
  const evaluateDocDeletion = () => {
    if (!hasSeenDocExists) return;
    const anyPresent = cols.some((c) => docExistsByCol[c] === true);
    const allChecked = cols.every((c) => docExistsByCol[c] !== undefined);
    if (!anyPresent && allChecked) {
      notifyDeletedOnce();
    }
  };
  const evaluateQueryDeletion = () => {
    if (!hasSeenQueryMatch) return;
    const anyPresent = cols.some((c) => Number(queryCountByCol[c] || 0) > 0);
    const allChecked = cols.every((c) => queryCountByCol[c] !== undefined);
    if (!anyPresent && allChecked) {
      notifyDeletedOnce();
    }
  };
  if (userDocId) {
    for (const colName of cols) {
      try {
        unsubs.push(
          onSnapshot(
            doc(db, colName, userDocId),
            (snap) => {
              const exists = Boolean(snap && typeof snap.exists === "function" && snap.exists());
              docExistsByCol[colName] = exists;
              if (exists) {
                hasSeenDocExists = true;
                const data = snap.data() || {};
                onBlockedChange(isUserAccountBlocked(data));
              } else {
                evaluateDocDeletion();
              }
            },
            () => {}
          )
        );
      } catch {}
    }
  }
  if (normalized) {
    for (const colName of cols) {
      try {
        const q = query(collection(db, colName), where("email", "==", normalized));
        unsubs.push(
          onSnapshot(
            q,
            (qSnap) => {
              const count = qSnap && !qSnap.empty ? qSnap.size : 0;
              queryCountByCol[colName] = count;
              if (count > 0) {
                hasSeenQueryMatch = true;
                qSnap.forEach((d) => {
                  const data = d.data() || {};
                  if (isUserAccountBlocked(data)) {
                    onBlockedChange(true);
                  }
                });
              } else {
                evaluateQueryDeletion();
              }
            },
            () => {}
          )
        );
      } catch {}
    }
  }
  return () => {
    for (const unsub of unsubs) {
      try { unsub(); } catch {}
    }
  };
}

async function saveFirebaseUserTheme(userDocId, sessionIdentity, theme) {
  const key = normalizeSessionKey(sessionIdentity);
  const normalizedIdentity = String(sessionIdentity || "").trim().toLowerCase();
  khSessionCacheWrite(KH_SESSION_CACHE_KEYS.THEME, theme);
  try {
    const map = loadLocalFallback(STORAGE_KEYS.USER_THEME_MAP, {});
    map[key] = theme;
    saveLocalFallback(STORAGE_KEYS.USER_THEME_MAP, map);
  } catch {}
  const db = getFirebaseDb();
  if (!db) return;
  const writes = [
    withFastFirestoreTimeout(
      setDoc(
        doc(db, FIREBASE_COLLECTIONS.APP_CONFIG, `user_prefs_${key}`),
        {
          accountEmail: normalizedIdentity,
          themePreference: theme,
          updatedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ),
      1200
    ),
  ];
  if (userDocId) {
    writes.push(
      withFastFirestoreTimeout(
        updateDoc(doc(db, FIREBASE_COLLECTIONS.PRIMARY_USERS, userDocId), {
          themePreference: theme,
          updatedAt: serverTimestamp(),
        }),
        1200
      )
    );
  }
  await Promise.allSettled(writes);
}

async function fetchFirebaseUserTheme(userDocId, sessionIdentity) {
  const key = normalizeSessionKey(sessionIdentity);
  const db = getFirebaseDb();
  if (db) {
    try {
      const [prefSnap, userSnap] = await Promise.allSettled([
        withFastFirestoreTimeout(getDoc(doc(db, FIREBASE_COLLECTIONS.APP_CONFIG, `user_prefs_${key}`)), 1200),
        userDocId
          ? withFastFirestoreTimeout(getDoc(doc(db, FIREBASE_COLLECTIONS.PRIMARY_USERS, userDocId)), 1200)
          : Promise.resolve(null),
      ]);
      if (prefSnap.status === "fulfilled" && prefSnap.value && prefSnap.value.exists()) {
        const parsed = normalizeThemePreference(prefSnap.value.data().themePreference);
        if (parsed) {
          khSessionCacheWrite(KH_SESSION_CACHE_KEYS.THEME, parsed);
          return parsed;
        }
      }
      if (userSnap.status === "fulfilled" && userSnap.value && userSnap.value.exists()) {
        const parsed = normalizeThemePreference(userSnap.value.data().themePreference);
        if (parsed) {
          khSessionCacheWrite(KH_SESSION_CACHE_KEYS.THEME, parsed);
          return parsed;
        }
      }
    } catch {}
  }
  const localMap = loadLocalFallback(STORAGE_KEYS.USER_THEME_MAP, {});
  return normalizeThemePreference(localMap[key]);
}

function buildRenterDocFirestoreId(update) {
  const raw = String(update.uniqueId || update.renterId || update.flatId || "renter")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "_");
  return raw || `flat_${Date.now()}`;
}

async function syncRenterDocumentUrlsToFirestore(update, propertyName = "") {
  const docId = buildRenterDocFirestoreId(update);
  const db = getFirebaseDb();
  if (!db) return { firestoreSynced: false, docId, updatedUserDocs: 0 };
  const nowMs = Date.now();
  const nowIso = getISTIsoTimestamp(nowMs);
  const payload = {
    id: docId,
    flatId: update.flatId,
    flatName: update.flatName,
    propertyId: update.propertyId,
    propertyName,
    uniqueId: update.uniqueId,
    renterId: update.renterId || update.uniqueId,
    renterName: update.renterName,
    driveFolderId: GOOGLE_DRIVE_FOLDER_ID,
    lastSyncedAtMs: nowMs,
    updatedAt: nowIso,
    updatedAtServer: serverTimestamp(),
  };
  if ("renterPhotoUrl" in update.changes) payload.renterPhotoUrl = update.changes.renterPhotoUrl || "";
  if ("aadhaarFrontUrl" in update.changes) payload.aadhaarFrontUrl = update.changes.aadhaarFrontUrl || "";
  if ("aadhaarBackUrl" in update.changes) payload.aadhaarBackUrl = update.changes.aadhaarBackUrl || "";
  if (update.driveFileIds && Object.keys(update.driveFileIds).length > 0) {
    payload.driveFileIds = update.driveFileIds;
  }
  let firestoreSynced = false;
  try {
    await setDoc(doc(db, FIREBASE_COLLECTIONS.RENTER_DOCUMENTS, docId), payload, { merge: true });
    firestoreSynced = true;
  } catch {}
  let updatedUserDocs = 0;
  const uidTarget = String(update.uniqueId || update.renterId || "").trim().toLowerCase();
  const flatTarget = String(update.flatName || "").trim().toLowerCase();
  const nameTarget = String(update.renterName || "").trim().toLowerCase();
  for (const colName of [
    FIREBASE_COLLECTIONS.FALLBACK_USERS,
    FIREBASE_COLLECTIONS.PRIMARY_USERS,
  ]) {
    try {
      const snap = await getDocs(collection(db, colName));
      for (const d of snap.docs) {
        const data = d.data();
        const docUid = String(data.uniqueId || data.renterId || data.userId || "").trim().toLowerCase();
        const docFlat = String(data.assignedFlat || data.flatName || "").trim().toLowerCase();
        const docName = String(data.name || data.fullName || "").trim().toLowerCase();
        const matchesUid = Boolean(uidTarget && docUid && docUid === uidTarget);
        const matchesFlatAndName = Boolean(
          flatTarget &&
            docFlat === flatTarget &&
            (!nameTarget || !docName || docName === nameTarget)
        );
        if (!matchesUid && !matchesFlatAndName) continue;
        const userUpdate = { driveSyncedAtMs: nowMs, updatedAtMs: nowMs };
        if ("renterPhotoUrl" in update.changes) {
          userUpdate.renterPhotoUrl = update.changes.renterPhotoUrl || "";
          userUpdate.photoUrl = update.changes.renterPhotoUrl || "";
        }
        if ("aadhaarFrontUrl" in update.changes) userUpdate.aadhaarFrontUrl = update.changes.aadhaarFrontUrl || "";
        if ("aadhaarBackUrl" in update.changes) userUpdate.aadhaarBackUrl = update.changes.aadhaarBackUrl || "";
        await updateDoc(doc(db, colName, d.id), userUpdate);
        updatedUserDocs += 1;
        firestoreSynced = true;
      }
    } catch {}
  }
  return { firestoreSynced, docId, updatedUserDocs };
}

async function syncShiftedFlatToFirestore({ sourceFlat, shiftedTargetFlat, targetPropertyName = "" }) {
  const db = getFirebaseDb();
  if (!db || !shiftedTargetFlat) return { firestoreSynced: false };
  const nowMs = Date.now();
  const nowIso = getISTIsoTimestamp(nowMs);
  const docUpdate = {
    flatId: shiftedTargetFlat.id,
    flatName: shiftedTargetFlat.flatName,
    propertyId: shiftedTargetFlat.propertyId,
    uniqueId: shiftedTargetFlat.uniqueId || shiftedTargetFlat.renterId || "",
    renterId: shiftedTargetFlat.renterId || shiftedTargetFlat.uniqueId || "",
    renterName: shiftedTargetFlat.renterName || "",
    driveFileIds: shiftedTargetFlat.driveFileIds || {},
    changes: {
      renterPhotoUrl: shiftedTargetFlat.renterPhotoUrl || "",
      aadhaarFrontUrl: shiftedTargetFlat.aadhaarFrontUrl || "",
      aadhaarBackUrl: shiftedTargetFlat.aadhaarBackUrl || "",
    },
  };
  const docId = buildRenterDocFirestoreId(docUpdate);
  const payload = {
    id: docId,
    flatId: shiftedTargetFlat.id,
    flatName: shiftedTargetFlat.flatName,
    propertyId: shiftedTargetFlat.propertyId,
    propertyName: targetPropertyName,
    uniqueId: docUpdate.uniqueId,
    renterId: docUpdate.renterId,
    renterName: docUpdate.renterName,
    renterPhotoUrl: shiftedTargetFlat.renterPhotoUrl || "",
    aadhaarFrontUrl: shiftedTargetFlat.aadhaarFrontUrl || "",
    aadhaarBackUrl: shiftedTargetFlat.aadhaarBackUrl || "",
    kycStatus: shiftedTargetFlat.kycStatus || "0/3 Uploaded",
    shiftedFromFlatId: shiftedTargetFlat.shiftedFromFlatId || "",
    shiftedFromFlatName: shiftedTargetFlat.shiftedFromFlatName || "",
    shiftedDate: shiftedTargetFlat.shiftedDate || "",
    shiftedFromDate: shiftedTargetFlat.shiftedFromDate || "",
    carriedForwardDue: Number(shiftedTargetFlat.carriedForwardDue) || 0,
    carriedForwardAdvance: Number(shiftedTargetFlat.carriedForwardAdvance) || 0,
    carriedForwardAmount: Number(shiftedTargetFlat.carriedForwardAmount) || 0,
    carriedForwardType: shiftedTargetFlat.carriedForwardType || "",
    driveFolderId: GOOGLE_DRIVE_FOLDER_ID,
    lastSyncedAtMs: nowMs,
    updatedAt: nowIso,
    updatedAtServer: serverTimestamp(),
  };
  if (shiftedTargetFlat.driveFileIds && Object.keys(shiftedTargetFlat.driveFileIds).length > 0) {
    payload.driveFileIds = shiftedTargetFlat.driveFileIds;
  }
  let firestoreSynced = false;
  try {
    await withFastFirestoreTimeout(
      setDoc(doc(db, FIREBASE_COLLECTIONS.RENTER_DOCUMENTS, docId), payload, { merge: true }),
      1800
    );
    firestoreSynced = true;
  } catch {}
  if (sourceFlat?.id && docId !== sourceFlat.id) {
    try {
      await withFastFirestoreTimeout(
        deleteDoc(doc(db, FIREBASE_COLLECTIONS.RENTER_DOCUMENTS, String(sourceFlat.id))),
        1200
      );
    } catch {}
  }
  const uidTarget = String(docUpdate.uniqueId || docUpdate.renterId || "").trim().toLowerCase();
  const srcFlatTarget = String(sourceFlat?.flatName || "").trim().toLowerCase();
  const nameTarget = String(docUpdate.renterName || "").trim().toLowerCase();
  for (const colName of [FIREBASE_COLLECTIONS.FALLBACK_USERS, FIREBASE_COLLECTIONS.PRIMARY_USERS]) {
    try {
      const snap = await withFastFirestoreTimeout(getDocs(collection(db, colName)), 1500);
      if (!snap) continue;
      for (const d of snap.docs) {
        const data = d.data();
        const docUid = String(data.uniqueId || data.renterId || data.userId || "").trim().toLowerCase();
        const docFlat = String(data.assignedFlat || data.flatName || "").trim().toLowerCase();
        const docName = String(data.name || data.fullName || "").trim().toLowerCase();
        const matchesUid = Boolean(uidTarget && docUid && docUid === uidTarget);
        const matchesFlatAndName = Boolean(
          srcFlatTarget &&
            docFlat === srcFlatTarget &&
            (!nameTarget || !docName || docName === nameTarget)
        );
        if (!matchesUid && !matchesFlatAndName) continue;
        const existingActiveFlats = normalizeActiveFlatsList(
          data.activeFlats,
          data.assignedProperty || "",
          data.assignedFlat || data.flatName || "",
          isUserAccountBlocked(data)
        );
        const withTargetFlat = addFlatToActiveFlats(existingActiveFlats, targetPropertyName || data.assignedProperty || "", shiftedTargetFlat.flatName);
        const { nextActiveFlats } = removeFlatFromActiveFlats(withTargetFlat, sourceFlat?.propertyName || "", sourceFlat?.flatName || "");
        const userUpdate = {
          assignedFlat: shiftedTargetFlat.flatName,
          assignedProperty: targetPropertyName || data.assignedProperty || "",
          activeFlats: nextActiveFlats.length > 0 ? nextActiveFlats : addFlatToActiveFlats([], targetPropertyName || data.assignedProperty || "", shiftedTargetFlat.flatName),
          isBlocked: false,
          blocked: false,
          status: "active",
          renterPhotoUrl: shiftedTargetFlat.renterPhotoUrl || "",
          photoUrl: shiftedTargetFlat.renterPhotoUrl || "",
          aadhaarFrontUrl: shiftedTargetFlat.aadhaarFrontUrl || "",
          aadhaarBackUrl: shiftedTargetFlat.aadhaarBackUrl || "",
          driveSyncedAtMs: nowMs,
          updatedAtMs: nowMs,
        };
        await withFastFirestoreTimeout(updateDoc(doc(db, colName, d.id), userUpdate), 1500);
        firestoreSynced = true;
      }
    } catch {}
  }
  return { firestoreSynced, docId };
}

function subscribeFirestoreRenterDocuments(onUpdate) {
  const db = getFirebaseDb();
  if (!db) return null;
  try {
    return onSnapshot(
      collection(db, FIREBASE_COLLECTIONS.RENTER_DOCUMENTS),
      (snap) => {
        const records = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            flatId: String(data.flatId || ""),
            flatName: String(data.flatName || ""),
            propertyId: String(data.propertyId || ""),
            propertyName: String(data.propertyName || ""),
            uniqueId: String(data.uniqueId || data.renterId || ""),
            renterId: String(data.renterId || data.uniqueId || ""),
            renterName: String(data.renterName || ""),
            renterPhotoUrl: data.renterPhotoUrl ? String(data.renterPhotoUrl) : undefined,
            aadhaarFrontUrl: data.aadhaarFrontUrl ? String(data.aadhaarFrontUrl) : undefined,
            aadhaarBackUrl: data.aadhaarBackUrl ? String(data.aadhaarBackUrl) : undefined,
            driveFileIds:
              data.driveFileIds && typeof data.driveFileIds === "object"
                ? data.driveFileIds
                : undefined,
            lastSyncedAtMs: Number(data.lastSyncedAtMs || 0),
            updatedAt: String(data.updatedAt || ""),
          };
        });
        onUpdate(records);
      },
      () => {}
    );
  } catch {
    return null;
  }
}

function subscribeFirebaseNotifications(onUpdate) {
  const db = getFirebaseDb();
  if (!db) return null;
  try {
    return onSnapshot(
      collection(db, FIREBASE_COLLECTIONS.NOTIFICATIONS),
      (snap) => {
        const items = snap.docs
          .map((d) => {
            const data = d.data() || {};
            const targetScope = String(data.targetScope || "all_active");
            return {
              id: d.id,
              type: String(data.type || "broadcast"),
              title: String(data.title || ""),
              message: String(data.message || ""),
              targetScope,
              targetAudienceGroup: String(data.targetAudienceGroup || resolveNotificationAudienceGroup(targetScope)),
              targetLabel: String(data.targetLabel || "All Active Users (Renters, Managers & Viewers)"),
              priority: String(data.priority || "normal").toLowerCase() === "urgent" ? "urgent" : "normal",
              expireDays: Number(data.expireDays || 0),
              expiresAtMs: Number(data.expiresAtMs || 0),
              pinned: Boolean(data.pinned),
              edited: Boolean(data.edited),
              editedAtMs: Number(data.editedAtMs || 0),
              seenBy: Array.isArray(data.seenBy) ? data.seenBy : [],
              seenCount: Number(data.seenCount ?? (Array.isArray(data.seenBy) ? data.seenBy.length : 0)),
              monthKey: String(data.monthKey || ""),
              scheduleDate: String(data.scheduleDate || ""),
              createdBy: String(data.createdBy || "Admin"),
              createdAtMs: Number(data.createdAtMs || 0),
              updatedAt: String(data.updatedAt || ""),
              active: data.active !== false,
              source: String(data.source || "site2_admin"),
            };
          })
          .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        khSessionCacheWrite(KH_SESSION_CACHE_KEYS.NOTIFICATIONS, items);
        onUpdate(items);
      },
      () => {}
    );
  } catch {
    return null;
  }
}

async function createFirebaseNotification(record) {
  const db = getFirebaseDb();
  const docId = record.id || `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const nowMs = Date.now();
  const expireDays = Math.max(0, Number(record.expireDays || 0));
  const expiresAtMs = expireDays > 0 ? nowMs + expireDays * 86400000 : 0;
  const targetScope = String(record.targetScope || "all_active");
  const scheduleDate = String(record.scheduleDate || getISTDateString()).trim();
  const status = resolveNotificationRuntimeStatus({ scheduleDate, expiresAtMs }, getISTDateString(), nowMs);
  const payload = {
    id: docId,
    type: String(record.type || "broadcast"),
    title: String(record.title || "").trim(),
    message: String(record.message || "").trim(),
    targetScope,
    targetAudienceGroup: String(record.targetAudienceGroup || resolveNotificationAudienceGroup(targetScope)),
    targetLabel: String(record.targetLabel || "All Active Users (Renters, Managers & Viewers)"),
    priority: String(record.priority || "normal").toLowerCase() === "urgent" ? "urgent" : "normal",
    expireDays,
    expiresAtMs,
    pinned: Boolean(record.pinned),
    edited: Boolean(record.edited),
    editedAtMs: Number(record.editedAtMs || 0),
    seenBy: Array.isArray(record.seenBy) ? record.seenBy : [],
    seenCount: Number(record.seenCount || 0),
    status,
    monthKey: String(record.monthKey || ""),
    scheduleDate,
    createdBy: String(record.createdBy || state.session?.name || "Admin"),
    createdAtMs: nowMs,
    updatedAt: getISTIsoTimestamp(nowMs),
    active: true,
    source: "site2_admin",
  };
  if (db) {
    try {
      await setDoc(doc(db, FIREBASE_COLLECTIONS.NOTIFICATIONS, docId), {
        ...payload,
        updatedAtServer: serverTimestamp(),
      });
    } catch {}
  }
  return payload;
}

async function updateFirebaseNotification(docId, updates) {
  const db = getFirebaseDb();
  const nowMs = Date.now();
  const patch = {
    ...updates,
    updatedAt: getISTIsoTimestamp(nowMs),
  };
  if (db && docId) {
    try {
      await setDoc(doc(db, FIREBASE_COLLECTIONS.NOTIFICATIONS, String(docId)), {
        ...patch,
        updatedAtServer: serverTimestamp(),
      }, { merge: true });
    } catch {}
  }
  return patch;
}

async function deleteFirebaseNotification(docId) {
  const db = getFirebaseDb();
  if (!db || !docId) return;
  try {
    await deleteDoc(doc(db, FIREBASE_COLLECTIONS.NOTIFICATIONS, String(docId)));
  } catch {}
}

async function saveFirebaseMediaGlobalState(monthKey, active, updatedBy = "") {
  const db = getFirebaseDb();
  const nowMs = Date.now();
  const payload = {
    monthKey: String(monthKey || getISTMonthKey()),
    monthLabel: formatMediaMonthLabel(monthKey || getISTMonthKey()),
    active: Boolean(active),
    requestedAtMs: active ? nowMs : 0,
    closedAtMs: active ? 0 : nowMs,
    updatedBy: String(updatedBy || state.session?.name || "Admin"),
    updatedAt: getISTIsoTimestamp(nowMs),
  };
  if (db) {
    try {
      await setDoc(
        doc(db, FIREBASE_COLLECTIONS.MEDIA_VERIFICATION_GLOBAL, payload.monthKey),
        { ...payload, updatedAtServer: serverTimestamp() },
        { merge: true }
      );
    } catch {}
  }
  return payload;
}

async function saveFirebaseMediaRenterDoc(docRecord) {
  const db = getFirebaseDb();
  const nowMs = Date.now();
  const docId = docRecord.id || buildRenterMonthDocId(docRecord.uniqueId, docRecord.monthKey);
  const payload = {
    ...docRecord,
    id: docId,
    monthLabel: formatMediaMonthLabel(docRecord.monthKey),
    slots: normalizeMediaVerificationSlots(docRecord.slots),
    updatedAtMs: Number(docRecord.updatedAtMs || nowMs),
    updatedAt: String(docRecord.updatedAt || getISTIsoTimestamp(nowMs)),
  };
  if (db) {
    try {
      await setDoc(
        doc(db, FIREBASE_COLLECTIONS.MEDIA_VERIFICATION_RENTERS, docId),
        { ...payload, updatedAtServer: serverTimestamp() },
        { merge: true }
      );
    } catch {}
  }
  return payload;
}

async function saveFirebaseMediaHistoryEntry(entry) {
  const db = getFirebaseDb();
  if (!entry || !entry.uniqueId || !entry.category || !entry.monthKey) return entry;
  const docId = entry.id || buildHistoryDocId(entry.uniqueId, entry.category, entry.monthKey);
  const payload = {
    ...entry,
    id: docId,
    monthLabel: formatMediaMonthLabel(entry.monthKey),
    updatedAtMs: Date.now(),
  };
  if (db) {
    try {
      await setDoc(doc(db, FIREBASE_COLLECTIONS.MEDIA_VERIFICATION_HISTORY, docId), {
        ...payload,
        updatedAtServer: serverTimestamp(),
      }, { merge: true });
    } catch {}
  }
  return payload;
}

async function saveFirebaseMediaReadingLog(entry) {
  const db = getFirebaseDb();
  if (!entry || !entry.uniqueId || !entry.category || !entry.monthKey) return entry;
  const docId = buildReadingLogDocId(entry.uniqueId, entry.category, entry.monthKey);
  const nowMs = Date.now();
  const payload = {
    id: docId,
    uniqueId: String(entry.uniqueId).trim().toUpperCase(),
    renterName: String(entry.renterName || ""),
    flatName: String(entry.flatName || ""),
    propertyName: String(entry.propertyName || ""),
    category: entry.category,
    monthKey: String(entry.monthKey).trim(),
    readingValue: String(entry.readingValue ?? "").trim(),
    previousReading: entry.previousReading !== undefined && entry.previousReading !== null ? String(entry.previousReading) : "",
    consumedUnits: entry.consumedUnits ?? null,
    approvedBy: String(entry.approvedBy || state.session?.name || "Admin"),
    updatedAtMs: nowMs,
    updatedAt: getISTIsoTimestamp(nowMs),
  };
  if (db) {
    try {
      await setDoc(doc(db, FIREBASE_COLLECTIONS.MEDIA_READING_LOGS, docId), {
        ...payload,
        updatedAtServer: serverTimestamp(),
      }, { merge: true });
    } catch {}
  }
  return payload;
}

async function deleteFirebaseMediaHistoryPhoto(entry) {
  if (!entry || !entry.id) return;
  if (entry.fileId && typeof deleteMediaFileFromGoogleDriveDirect === "function") {
    await deleteMediaFileFromGoogleDriveDirect(entry.fileId).catch(() => {});
  }
  const db = getFirebaseDb();
  if (db) {
    try {
      await deleteDoc(doc(db, FIREBASE_COLLECTIONS.MEDIA_VERIFICATION_HISTORY, String(entry.id)));
    } catch {}
  }
}

function subscribeFirebaseMediaVerification({ onGlobalUpdate, onRentersUpdate, onHistoryUpdate, onReadingLogsUpdate }) {
  const db = getFirebaseDb();
  if (!db) return null;
  const unsubs = [];
  try {
    unsubs.push(
      onSnapshot(
        collection(db, FIREBASE_COLLECTIONS.MEDIA_VERIFICATION_GLOBAL),
        (snap) => {
          const map = {};
          snap.docs.forEach((d) => {
            const data = d.data() || {};
            const mk = String(data.monthKey || d.id || "").trim();
            if (!mk) return;
            map[mk] = {
              monthKey: mk,
              monthLabel: String(data.monthLabel || formatMediaMonthLabel(mk)),
              active: Boolean(data.active),
              requestedAtMs: Number(data.requestedAtMs || 0),
              closedAtMs: Number(data.closedAtMs || 0),
              updatedBy: String(data.updatedBy || "Admin"),
              updatedAt: String(data.updatedAt || ""),
            };
          });
          khSessionCacheWrite(KH_SESSION_CACHE_KEYS.MEDIA_GLOBAL, map);
          onGlobalUpdate(map);
        },
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        collection(db, FIREBASE_COLLECTIONS.MEDIA_VERIFICATION_RENTERS),
        (snap) => {
          const items = snap.docs.map((d) => {
            const data = d.data() || {};
            const mk = String(data.monthKey || getISTMonthKey());
            return {
              id: d.id,
              uniqueId: String(data.uniqueId || "").trim().toUpperCase(),
              renterName: String(data.renterName || ""),
              flatId: String(data.flatId || ""),
              flatName: String(data.flatName || ""),
              propertyId: String(data.propertyId || ""),
              propertyName: String(data.propertyName || ""),
              monthKey: mk,
              monthLabel: String(data.monthLabel || formatMediaMonthLabel(mk)),
              personalOverride: data.personalOverride === "active" || data.personalOverride === "closed" ? data.personalOverride : null,
              requestStatus: String(data.requestStatus || "idle"),
              slots: normalizeMediaVerificationSlots(data.slots),
              requestedAtMs: Number(data.requestedAtMs || 0),
              updatedAtMs: Number(data.updatedAtMs || 0),
              updatedAt: String(data.updatedAt || ""),
            };
          });
          khSessionCacheWrite(KH_SESSION_CACHE_KEYS.MEDIA_RENTERS, items);
          onRentersUpdate(items);
        },
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        collection(db, FIREBASE_COLLECTIONS.MEDIA_VERIFICATION_HISTORY),
        async (snap) => {
          const rawItems = snap.docs.map((d) => {
            const data = d.data() || {};
            const catKey = data.category === "water" || data.category === "png" ? data.category : "electricity";
            const catMeta = MEDIA_VERIFICATION_CATEGORIES.find((c) => c.key === catKey) || MEDIA_VERIFICATION_CATEGORIES[0];
            const fileId = extractGoogleDriveFileId(data.fileId) || extractGoogleDriveFileId(data.imageUrl) || String(data.fileId || "").trim();
            const mk = String(data.monthKey || getISTMonthKey());
            return {
              id: d.id,
              uniqueId: String(data.uniqueId || "").trim().toUpperCase(),
              renterName: String(data.renterName || "Renter"),
              flatId: String(data.flatId || ""),
              flatName: String(data.flatName || ""),
              propertyId: String(data.propertyId || ""),
              propertyName: String(data.propertyName || ""),
              category: catKey,
              categoryLabel: String(data.categoryLabel || catMeta.slotTitle),
              monthKey: mk,
              monthLabel: String(data.monthLabel || formatMediaMonthLabel(mk)),
              fileId,
              imageUrl: buildDriveDirectImageUrl(fileId, String(data.imageUrl || "")),
              uploadedAt: String(data.uploadedAt || ""),
              uploadedAtMs: Number(data.uploadedAtMs || 0),
              uploadedBy: String(data.uploadedBy || "Renter"),
              readingValue: data.readingValue !== undefined && data.readingValue !== null ? String(data.readingValue) : "",
              consumedUnits: data.consumedUnits ?? null,
            };
          });
          const kept = typeof runMediaThreeMonthAutoCleanup === "function"
            ? await runMediaThreeMonthAutoCleanup(rawItems)
            : rawItems;
          khSessionCacheWrite(KH_SESSION_CACHE_KEYS.MEDIA_HISTORY, kept);
          onHistoryUpdate(kept);
        },
        () => {}
      )
    );
    if (typeof onReadingLogsUpdate === "function") {
      unsubs.push(
        onSnapshot(
          collection(db, FIREBASE_COLLECTIONS.MEDIA_READING_LOGS),
          (snap) => {
            const logs = snap.docs.map((d) => {
              const data = d.data() || {};
              return {
                id: d.id,
                uniqueId: String(data.uniqueId || "").trim().toUpperCase(),
                renterName: String(data.renterName || ""),
                flatName: String(data.flatName || ""),
                propertyName: String(data.propertyName || ""),
                category: String(data.category || "electricity"),
                monthKey: String(data.monthKey || ""),
                readingValue: data.readingValue !== undefined && data.readingValue !== null ? String(data.readingValue) : "",
                previousReading: data.previousReading !== undefined && data.previousReading !== null ? String(data.previousReading) : "",
                consumedUnits: data.consumedUnits ?? null,
                approvedBy: String(data.approvedBy || ""),
                updatedAtMs: Number(data.updatedAtMs || 0),
              };
            });
            khSessionCacheWrite(KH_SESSION_CACHE_KEYS.MEDIA_READINGS, logs);
            onReadingLogsUpdate(logs);
          },
          () => {}
        )
      );
    }
  } catch {}
  return () => {
    for (const u of unsubs) {
      try { if (typeof u === "function") u(); } catch {}
    }
  };
}

function subscribeFirebaseUtrPayments(onUpdate) {
  const db = getFirebaseDb();
  if (!db) return null;
  try {
    return onSnapshot(
      collection(db, FIREBASE_COLLECTIONS.UTR_PAYMENTS),
      (snap) => {
        const items = snap.docs.map((d) => {
          const data = d.data() || {};
          return {
            id: d.id,
            uniqueId: String(data.uniqueId || "").trim().toUpperCase(),
            propertyId: String(data.propertyId || ""),
            propertyName: String(data.propertyName || ""),
            flatId: String(data.flatId || ""),
            flatName: String(data.flatName || ""),
            renterName: String(data.renterName || ""),
            amount: roundMoney(data.amount || 0),
            utrNumber: String(data.utrNumber || "").trim(),
            billingMonth: String(data.billingMonth || ""),
            receiptId: String(data.receiptId || data.billId || ""),
            targetBillId: String(data.targetBillId || ""),
            appliedBillId: String(data.appliedBillId || ""),
            appliedAmount: roundMoney(data.appliedAmount || 0),
            paymentDate: String(data.paymentDate || ""),
            paymentMode: normalizeUtrPaymentMode(data.paymentMode),
            proofUrl: String(data.proofUrl || ""),
            proofFileId: String(data.proofFileId || ""),
            status: normalizeUtrStatus(data.status),
            rejectionReason: String(data.rejectionReason || ""),
            notes: String(data.notes || ""),
            submittedBy: String(data.submittedBy || ""),
            verifiedBy: String(data.verifiedBy || ""),
            revertedBy: String(data.revertedBy || ""),
            approvedAtMs: Number(data.approvedAtMs || 0),
            revertedAtMs: Number(data.revertedAtMs || 0),
            createdAtMs: Number(data.createdAtMs || 0),
            updatedAtMs: Number(data.updatedAtMs || 0),
          };
        });
        khSessionCacheWrite(KH_SESSION_CACHE_KEYS.UTR_FIREBASE, items);
        onUpdate(items);
      },
      () => {}
    );
  } catch {
    return null;
  }
}

async function saveFirebaseUtrPayment(record) {
  const db = getFirebaseDb();
  if (!db || !record?.id) return record;
  const nowMs = Date.now();
  const payload = {
    ...record,
    paymentMode: normalizeUtrPaymentMode(record.paymentMode),
    status: normalizeUtrStatus(record.status),
    createdAtMs: Number(record.createdAtMs || nowMs),
    updatedAtMs: nowMs,
    updatedAt: getISTIsoTimestamp(nowMs),
  };
  try {
    await setDoc(doc(db, FIREBASE_COLLECTIONS.UTR_PAYMENTS, String(record.id)), {
      ...payload,
      updatedAtServer: serverTimestamp(),
    }, { merge: true });
  } catch {}
  return payload;
}

async function deleteFirebaseUtrPayment(paymentId) {
  const db = getFirebaseDb();
  if (!db || !paymentId) return;
  try {
    await deleteDoc(doc(db, FIREBASE_COLLECTIONS.UTR_PAYMENTS, String(paymentId)));
  } catch {}
}

function subscribeFirebaseMaintenanceTickets(onUpdate) {
  const db = getFirebaseDb();
  if (!db) return null;
  try {
    return onSnapshot(
      collection(db, FIREBASE_COLLECTIONS.MAINTENANCE_TICKETS),
      (snap) => {
        const items = snap.docs
          .map((d) => {
            const data = d.data() || {};
            const photoFileId = extractGoogleDriveFileId(data.photoFileId || data.photoUrl) || String(data.photoFileId || "").trim();
            return {
              id: d.id,
              uniqueId: String(data.uniqueId || "").trim().toUpperCase(),
              propertyId: String(data.propertyId || ""),
              propertyName: String(data.propertyName || ""),
              flatId: String(data.flatId || ""),
              flatName: String(data.flatName || ""),
              renterName: String(data.renterName || ""),
              category: String(data.category || "General"),
              title: String(data.title || "Maintenance Request"),
              description: String(data.description || ""),
              priority: String(data.priority || "Normal"),
              status: normalizeMaintenanceTicketStatus(data.status),
              assignedManagerId: String(data.assignedManagerId || ""),
              assignedManagerName: String(data.assignedManagerName || ""),
              photoFileId,
              photoUrl: photoFileId ? buildDriveDirectImageUrl(photoFileId, String(data.photoUrl || "")) : String(data.photoUrl || ""),
              resolutionNotes: String(data.resolutionNotes || ""),
              repairCost: roundMoney(data.repairCost || 0),
              paidBy: String(data.paidBy || "Owner"),
              expenseId: String(data.expenseId || ""),
              createdDate: String(data.createdDate || getISTDateString()),
              createdAtMs: Number(data.createdAtMs || 0),
              resolvedAt: String(data.resolvedAt || ""),
              updatedBy: String(data.updatedBy || "Admin"),
            };
          })
          .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
        khSessionCacheWrite(KH_SESSION_CACHE_KEYS.TICKETS, items);
        onUpdate(items);
      },
      () => {}
    );
  } catch {
    return null;
  }
}

function subscribeFirebaseMaintenanceExpenses(onUpdate) {
  const db = getFirebaseDb();
  if (!db) return null;
  try {
    return onSnapshot(
      collection(db, FIREBASE_COLLECTIONS.MAINTENANCE_EXPENSES),
      (snap) => {
        const items = snap.docs.map((d) => {
          const data = d.data() || {};
          return {
            id: d.id,
            ticketId: String(data.ticketId || ""),
            propertyId: String(data.propertyId || ""),
            propertyName: String(data.propertyName || ""),
            flatId: String(data.flatId || ""),
            flatName: String(data.flatName || ""),
            title: String(data.title || "Maintenance Repair"),
            category: String(data.category || "Maintenance"),
            amount: roundMoney(data.amount || 0),
            paidBy: String(data.paidBy || "Owner"),
            date: String(data.date || getISTDateString()),
            notes: String(data.notes || ""),
            createdAtMs: Number(data.createdAtMs || 0),
          };
        });
        khSessionCacheWrite(KH_SESSION_CACHE_KEYS.MAINT_EXPENSES, items);
        onUpdate(items);
      },
      () => {}
    );
  } catch {
    return null;
  }
}

async function saveFirebaseMaintenanceTicket(ticket) {
  const db = getFirebaseDb();
  const nowMs = Date.now();
  const docId = ticket.id || `tkt_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
  const payload = {
    ...ticket,
    id: docId,
    status: normalizeMaintenanceTicketStatus(ticket.status),
    createdAtMs: Number(ticket.createdAtMs || nowMs),
    updatedAtMs: nowMs,
    updatedAt: getISTIsoTimestamp(nowMs),
  };
  if (db) {
    try {
      await setDoc(doc(db, FIREBASE_COLLECTIONS.MAINTENANCE_TICKETS, docId), {
        ...payload,
        updatedAtServer: serverTimestamp(),
      }, { merge: true });
    } catch {}
  }
  return payload;
}

async function saveFirebaseMaintenanceExpense(expense) {
  const db = getFirebaseDb();
  const nowMs = Date.now();
  const docId = expense.id || `mexp_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
  const payload = {
    ...expense,
    id: docId,
    amount: roundMoney(expense.amount || 0),
    paidBy: String(expense.paidBy || "Owner"),
    createdAtMs: Number(expense.createdAtMs || nowMs),
    updatedAt: getISTIsoTimestamp(nowMs),
  };
  if (db) {
    try {
      await setDoc(doc(db, FIREBASE_COLLECTIONS.MAINTENANCE_EXPENSES, docId), {
        ...payload,
        updatedAtServer: serverTimestamp(),
      }, { merge: true });
    } catch {}
  }
  return payload;
}

async function deleteFirebaseMaintenanceTicket(ticket) {
  if (!ticket || !ticket.id) return;
  const photoFid = extractGoogleDriveFileId(ticket.photoFileId || ticket.photoUrl);
  if (photoFid && typeof deletePhotoFromGoogleDrive === "function") {
    await deletePhotoFromGoogleDrive({ fileId: photoFid, fileUrl: ticket.photoUrl || "" }).catch(() => {});
  }
  const db = getFirebaseDb();
  if (db) {
    try {
      await deleteDoc(doc(db, FIREBASE_COLLECTIONS.MAINTENANCE_TICKETS, String(ticket.id)));
      if (ticket.expenseId) {
        await deleteDoc(doc(db, FIREBASE_COLLECTIONS.MAINTENANCE_EXPENSES, String(ticket.expenseId))).catch(() => {});
      }
    } catch {}
  }
}

/* ============================================================================
 * FORGOT PASSWORD WORKFLOW (FIRESTORE OTP, DAILY LIMIT & 15-MIN RESET LINK)
 * ========================================================================== */
const FORGOT_PASSWORD_ERRORS = {
  NOT_FOUND: "Email not found in our records.",
  DAILY_LIMIT: "Daily limit of 5 OTPs reached for this Gmail. Try again tomorrow.",
  INVALID_EMAIL: "Please enter a valid email address.",
  INVALID_OTP_FORMAT: "Please enter the 6-digit OTP sent to your Gmail.",
  OTP_INVALID: "Invalid OTP. Please check the 6-digit code sent to your Gmail.",
  OTP_EXPIRED: "This OTP has expired. Please request a new 6-digit OTP.",
  DB_UNAVAILABLE: "Unable to connect to the database. Please try again.",
  SEND_FAILED: "Could not send email right now. Please check your connection and try again.",
};

const FORGOT_PASSWORD_SUCCESS_MESSAGE =
  "OTP verified! A password reset link valid for 15 minutes has been sent to your Gmail.";

function normalizeRecoveryEmail(rawEmail) {
  return String(rawEmail || "").trim().toLowerCase();
}

function isValidRecoveryEmail(rawEmail) {
  const normalized = normalizeRecoveryEmail(rawEmail);
  if (!normalized || normalized.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized);
}

function sanitizeEmailForFirestoreDocId(rawEmail) {
  const normalized = normalizeRecoveryEmail(rawEmail);
  const cleaned = normalized
    .replace(/[^a-z0-9_-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 180);
  if (!cleaned || cleaned === "." || cleaned === "..") {
    return "invalid_email_key";
  }
  return cleaned;
}

function getRecoveryDateKey(nowMs = Date.now()) {
  const d = new Date(Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function evaluateDailyOtpLimit(limitRecord, todayStr, maxPerDay = FORGOT_PASSWORD_MAX_DAILY_OTPS) {
  const limit = Number.isFinite(Number(maxPerDay)) && Number(maxPerDay) > 0 ? Number(maxPerDay) : 5;
  const sameDay = Boolean(limitRecord && String(limitRecord.date || "").trim() === String(todayStr || "").trim());
  const currentCount = sameDay ? Math.max(0, Number(limitRecord.count || 0)) : 0;
  if (sameDay && currentCount >= limit) {
    return {
      allowed: false,
      count: currentCount,
      nextCount: currentCount,
      error: FORGOT_PASSWORD_ERRORS.DAILY_LIMIT,
    };
  }
  return {
    allowed: true,
    count: currentCount,
    nextCount: currentCount + 1,
    error: null,
  };
}

function getCryptoApi(customCrypto) {
  if (customCrypto && typeof customCrypto.getRandomValues === "function") return customCrypto;
  if (typeof globalThis !== "undefined" && globalThis.crypto && typeof globalThis.crypto.getRandomValues === "function") {
    return globalThis.crypto;
  }
  if (typeof window !== "undefined" && window.crypto && typeof window.crypto.getRandomValues === "function") {
    return window.crypto;
  }
  return null;
}

function generateSixDigitOtp(customCrypto) {
  const cryptoApi = getCryptoApi(customCrypto);
  const range = 900000;
  if (cryptoApi) {
    const buf = new Uint32Array(1);
    const maxValid = Math.floor(0x100000000 / range) * range;
    let val = 0;
    do {
      cryptoApi.getRandomValues(buf);
      val = buf[0];
    } while (val >= maxValid);
    return String(100000 + (val % range));
  }
  return String(Math.floor(100000 + Math.random() * range));
}

function generatePasswordResetToken(customCrypto) {
  const cryptoApi = getCryptoApi(customCrypto);
  if (cryptoApi) {
    const bytes = new Uint8Array(32);
    cryptoApi.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  let out = "";
  while (out.length < 64) {
    out += Math.floor(Math.random() * 0xffffffff)
      .toString(16)
      .padStart(8, "0");
  }
  return out.slice(0, 64);
}

function buildPasswordResetLink(token, baseUrl = FORGOT_PASSWORD_RESET_BASE_URL, email = "") {
  const rawBase = String(baseUrl || "https://voxiodev.github.io/KirayaHub-Forget-Password/").trim();
  const cleanBase = rawBase.includes("?") ? rawBase : rawBase.replace(/\/?$/, "/");
  const cleanToken = String(token || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const params = [];
  if (cleanToken) {
    params.push(`token=${encodeURIComponent(cleanToken)}`);
  }
  if (cleanEmail) {
    params.push(`email=${encodeURIComponent(cleanEmail)}`);
  }
  if (params.length === 0) return cleanBase;
  const separator = cleanBase.includes("?") ? (/[?&]$/.test(cleanBase) ? "" : "&") : "?";
  return `${cleanBase}${separator}${params.join("&")}`;
}

function constantTimeStringEqual(a, b) {
  const strA = String(a || "");
  const strB = String(b || "");
  if (strA.length !== strB.length) return false;
  let diff = 0;
  for (let i = 0; i < strA.length; i += 1) {
    diff |= strA.charCodeAt(i) ^ strB.charCodeAt(i);
  }
  return diff === 0;
}

function validateStoredOtpRecord(record, enteredOtp, nowMs = Date.now()) {
  const cleanedOtp = String(enteredOtp || "").trim();
  if (!/^\d{6}$/.test(cleanedOtp)) {
    return {
      ok: false,
      reason: "format",
      error: FORGOT_PASSWORD_ERRORS.INVALID_OTP_FORMAT,
    };
  }
  if (!record || typeof record !== "object" || !record.otp) {
    return {
      ok: false,
      reason: "missing",
      error: FORGOT_PASSWORD_ERRORS.OTP_INVALID,
    };
  }
  const expiresAt = Number(record.expiresAt);
  if (!Number.isFinite(expiresAt) || Number(nowMs) > expiresAt) {
    return {
      ok: false,
      reason: "expired",
      error: FORGOT_PASSWORD_ERRORS.OTP_EXPIRED,
    };
  }
  const storedOtp = String(record.otp).trim();
  if (!constantTimeStringEqual(storedOtp, cleanedOtp)) {
    return {
      ok: false,
      reason: "mismatch",
      error: FORGOT_PASSWORD_ERRORS.OTP_INVALID,
    };
  }
  return {
    ok: true,
    collectionName: String(record.collectionName || "").trim(),
    docId: String(record.docId || "").trim(),
  };
}

async function findRecoveryAccountByEmailInFirestore(rawEmail, deps = {}) {
  const normalizedEmail = normalizeRecoveryEmail(rawEmail);
  if (!isValidRecoveryEmail(normalizedEmail)) {
    return { found: false, error: FORGOT_PASSWORD_ERRORS.INVALID_EMAIL };
  }
  const db = deps.db !== undefined ? deps.db : getFirebaseDb();
  if (!db) {
    return { found: false, error: FORGOT_PASSWORD_ERRORS.DB_UNAVAILABLE };
  }
  const getDocsFn = deps.getDocsFn || getDocs;
  const collectionFn = deps.collectionFn || collection;
  const colsToCheck = [FIREBASE_COLLECTIONS.FALLBACK_USERS, FIREBASE_COLLECTIONS.PRIMARY_USERS];

  const results = await Promise.allSettled(
    colsToCheck.map((colName) => getDocsFn(collectionFn(db, colName)))
  );

  let anyCollectionReadable = false;
  for (let i = 0; i < colsToCheck.length; i += 1) {
    const colName = colsToCheck[i];
    const res = results[i];
    if (res.status !== "fulfilled" || !res.value) continue;
    anyCollectionReadable = true;
    const snap = res.value;
    let matchedDocId = null;
    const inspectDoc = (d) => {
      if (matchedDocId) return;
      const data = typeof d.data === "function" ? d.data() || {} : d.data || {};
      const candidateEmail =
        (typeof data.email === "string" && data.email.trim()) ||
        (typeof data.Email === "string" && data.Email.trim()) ||
        (typeof data.emailAddress === "string" && data.emailAddress.trim()) ||
        "";
      const docEmail = normalizeRecoveryEmail(candidateEmail);
      if (docEmail && docEmail === normalizedEmail) {
        matchedDocId = String(d.id || "");
      }
    };
    if (typeof snap.forEach === "function") {
      snap.forEach(inspectDoc);
    } else if (Array.isArray(snap.docs)) {
      snap.docs.forEach(inspectDoc);
    }
    if (matchedDocId) {
      return {
        found: true,
        collectionName: colName,
        docId: matchedDocId,
        email: normalizedEmail,
      };
    }
  }

  if (!anyCollectionReadable) {
    return { found: false, error: FORGOT_PASSWORD_ERRORS.DB_UNAVAILABLE };
  }
  return { found: false, error: FORGOT_PASSWORD_ERRORS.NOT_FOUND };
}

async function sendPasswordRecoveryAppsScriptEmail(payload, deps = {}) {
  const fetchFn = deps.fetchFn || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
  const endpoint = String(
    deps.appsScriptUrl !== undefined ? deps.appsScriptUrl : FORGOT_PASSWORD_APPS_SCRIPT_URL
  ).trim();
  if (!fetchFn || !endpoint) {
    throw new Error("Service temporarily unavailable. Please try again.");
  }
  await fetchFn(endpoint, {
    method: "POST",
    mode: "no-cors",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload),
  });
}

async function requestPasswordRecoveryOtp(rawEmail, deps = {}) {
  const normalizedEmail = normalizeRecoveryEmail(rawEmail);
  if (!isValidRecoveryEmail(normalizedEmail)) {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.INVALID_EMAIL };
  }
  const db = deps.db !== undefined ? deps.db : getFirebaseDb();
  if (!db) {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.DB_UNAVAILABLE };
  }
  const docFn = deps.docFn || doc;
  const getDocFn = deps.getDocFn || getDoc;
  const setDocFn = deps.setDocFn || setDoc;
  const nowMs = typeof deps.nowFn === "function" ? Number(deps.nowFn()) : Date.now();
  const todayStr = getRecoveryDateKey(nowMs);

  // 1. Check both users and admins collections (case-insensitive)
  const accountMatch = await findRecoveryAccountByEmailInFirestore(normalizedEmail, {
    ...deps,
    db,
  });
  if (!accountMatch.found) {
    return { ok: false, error: accountMatch.error || FORGOT_PASSWORD_ERRORS.NOT_FOUND };
  }

  // 2. Enforce daily limit of 5 OTPs per Gmail in otp_limits
  const emailDocKey = sanitizeEmailForFirestoreDocId(normalizedEmail);
  const limitRef = docFn(db, FIREBASE_COLLECTIONS.OTP_LIMITS, emailDocKey);
  let limitData = null;
  try {
    const limitSnap = await getDocFn(limitRef);
    const exists = typeof limitSnap.exists === "function" ? limitSnap.exists() : Boolean(limitSnap.exists);
    if (exists) {
      limitData = typeof limitSnap.data === "function" ? limitSnap.data() || {} : limitSnap.data || {};
    }
  } catch {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.DB_UNAVAILABLE };
  }

  const limitEval = evaluateDailyOtpLimit(limitData, todayStr, FORGOT_PASSWORD_MAX_DAILY_OTPS);
  if (!limitEval.allowed) {
    return { ok: false, error: limitEval.error };
  }

  // 3. Generate 6-digit OTP (5-minute expiry), persist limit + OTP, and send via Apps Script
  const otp = typeof deps.generateOtpFn === "function" ? String(deps.generateOtpFn()) : generateSixDigitOtp(deps.crypto);
  const expiresAt = nowMs + FORGOT_PASSWORD_OTP_TTL_MS;
  const otpRef = docFn(db, FIREBASE_COLLECTIONS.PASSWORD_OTPS, emailDocKey);

  try {
    await setDocFn(limitRef, {
      date: todayStr,
      count: limitEval.nextCount,
    });
    await setDocFn(otpRef, {
      otp,
      expiresAt,
      collectionName: accountMatch.collectionName,
      docId: accountMatch.docId,
    });
  } catch {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.DB_UNAVAILABLE };
  }

  try {
    await sendPasswordRecoveryAppsScriptEmail(
      {
        type: "otp",
        email: normalizedEmail,
        otp,
      },
      deps
    );
  } catch {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.SEND_FAILED };
  }

  return {
    ok: true,
    email: normalizedEmail,
    collectionName: accountMatch.collectionName,
    docId: accountMatch.docId,
    expiresAt,
    dailyCount: limitEval.nextCount,
    message: `A 6-digit OTP has been sent to ${normalizedEmail}. It is valid for 5 minutes.`,
  };
}

async function verifyPasswordRecoveryOtpAndSendLink(rawEmail, enteredOtp, deps = {}) {
  const normalizedEmail = normalizeRecoveryEmail(rawEmail);
  if (!isValidRecoveryEmail(normalizedEmail)) {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.INVALID_EMAIL };
  }
  const cleanedOtp = String(enteredOtp || "").trim();
  if (!/^\d{6}$/.test(cleanedOtp)) {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.INVALID_OTP_FORMAT };
  }
  const db = deps.db !== undefined ? deps.db : getFirebaseDb();
  if (!db) {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.DB_UNAVAILABLE };
  }
  const docFn = deps.docFn || doc;
  const getDocFn = deps.getDocFn || getDoc;
  const setDocFn = deps.setDocFn || setDoc;
  const deleteDocFn = deps.deleteDocFn || deleteDoc;
  const nowMs = typeof deps.nowFn === "function" ? Number(deps.nowFn()) : Date.now();

  const emailDocKey = sanitizeEmailForFirestoreDocId(normalizedEmail);
  const otpRef = docFn(db, FIREBASE_COLLECTIONS.PASSWORD_OTPS, emailDocKey);

  let otpRecord = null;
  try {
    const otpSnap = await getDocFn(otpRef);
    const exists = typeof otpSnap.exists === "function" ? otpSnap.exists() : Boolean(otpSnap.exists);
    if (exists) {
      otpRecord = typeof otpSnap.data === "function" ? otpSnap.data() || {} : otpSnap.data || {};
    }
  } catch {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.DB_UNAVAILABLE };
  }

  const validation = validateStoredOtpRecord(otpRecord, cleanedOtp, nowMs);
  if (!validation.ok) {
    return { ok: false, error: validation.error, reason: validation.reason };
  }

  const token =
    typeof deps.generateTokenFn === "function"
      ? String(deps.generateTokenFn())
      : generatePasswordResetToken(deps.crypto);
  const resetExpiresAt = nowMs + FORGOT_PASSWORD_TOKEN_TTL_MS;
  const tokenRef = docFn(db, FIREBASE_COLLECTIONS.RESET_TOKENS, token);

  try {
    // Delete the consumed OTP record first to prevent replay
    await deleteDocFn(otpRef);
    // Save unique token as document ID in reset_tokens (15-minute expiry)
    await setDocFn(tokenRef, {
      collectionName: validation.collectionName,
      docId: validation.docId,
      expiresAt: resetExpiresAt,
    });
  } catch {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.DB_UNAVAILABLE };
  }

  const resetLink = buildPasswordResetLink(
    token,
    deps.resetBaseUrl || FORGOT_PASSWORD_RESET_BASE_URL,
    normalizedEmail
  );
  try {
    await sendPasswordRecoveryAppsScriptEmail(
      {
        type: "link",
        email: normalizedEmail,
        link: resetLink,
      },
      deps
    );
  } catch {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.SEND_FAILED };
  }

  return {
    ok: true,
    email: normalizedEmail,
    token,
    link: resetLink,
    expiresAt: resetExpiresAt,
    message: FORGOT_PASSWORD_SUCCESS_MESSAGE,
  };
}

async function sendProfileEmailVerificationOtp(rawEmail, meta = {}, deps = {}) {
  const normalizedEmail = normalizeRecoveryEmail(rawEmail);
  if (!isValidRecoveryEmail(normalizedEmail)) {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.INVALID_EMAIL };
  }
  const db = deps.db !== undefined ? deps.db : getFirebaseDb();
  if (!db) {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.DB_UNAVAILABLE };
  }
  const docFn = deps.docFn || doc;
  const getDocFn = deps.getDocFn || getDoc;
  const setDocFn = deps.setDocFn || setDoc;
  const nowMs = typeof deps.nowFn === "function" ? Number(deps.nowFn()) : Date.now();
  const todayStr = getRecoveryDateKey(nowMs);

  const emailDocKey = sanitizeEmailForFirestoreDocId(normalizedEmail);
  const limitRef = docFn(db, FIREBASE_COLLECTIONS.OTP_LIMITS, emailDocKey);
  let limitData = null;
  try {
    const limitSnap = await getDocFn(limitRef);
    const exists = typeof limitSnap.exists === "function" ? limitSnap.exists() : Boolean(limitSnap.exists);
    if (exists) {
      limitData = typeof limitSnap.data === "function" ? limitSnap.data() || {} : limitSnap.data || {};
    }
  } catch {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.DB_UNAVAILABLE };
  }

  const limitEval = evaluateDailyOtpLimit(limitData, todayStr, FORGOT_PASSWORD_MAX_DAILY_OTPS);
  if (!limitEval.allowed) {
    return { ok: false, error: limitEval.error };
  }

  const otp =
    typeof deps.generateOtpFn === "function" ? String(deps.generateOtpFn()) : generateSixDigitOtp(deps.crypto);
  const expiresAt = nowMs + FORGOT_PASSWORD_OTP_TTL_MS;
  const otpCol = FIREBASE_COLLECTIONS.PROFILE_EMAIL_OTPS || "profile_email_otps";
  const otpRef = docFn(db, otpCol, emailDocKey);

  try {
    await setDocFn(limitRef, {
      date: todayStr,
      count: limitEval.nextCount,
    });
    await setDocFn(otpRef, {
      otp,
      expiresAt,
      email: normalizedEmail,
      userId: String((meta && meta.userId) || "").trim(),
      purpose: "profile_email_verification",
    });
  } catch {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.DB_UNAVAILABLE };
  }

  try {
    await sendPasswordRecoveryAppsScriptEmail(
      {
        type: "otp",
        email: normalizedEmail,
        otp,
      },
      deps
    );
  } catch {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.SEND_FAILED };
  }

  return {
    ok: true,
    email: normalizedEmail,
    expiresAt,
    dailyCount: limitEval.nextCount,
    message: `A 6-digit OTP has been sent to ${normalizedEmail}. Enter it within 5 minutes to confirm and save.`,
  };
}

async function verifyProfileEmailVerificationOtp(rawEmail, enteredOtp, deps = {}) {
  const normalizedEmail = normalizeRecoveryEmail(rawEmail);
  if (!isValidRecoveryEmail(normalizedEmail)) {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.INVALID_EMAIL };
  }
  const cleanedOtp = String(enteredOtp || "").trim();
  if (!/^\d{6}$/.test(cleanedOtp)) {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.INVALID_OTP_FORMAT };
  }
  const db = deps.db !== undefined ? deps.db : getFirebaseDb();
  if (!db) {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.DB_UNAVAILABLE };
  }
  const docFn = deps.docFn || doc;
  const getDocFn = deps.getDocFn || getDoc;
  const deleteDocFn = deps.deleteDocFn || deleteDoc;
  const nowMs = typeof deps.nowFn === "function" ? Number(deps.nowFn()) : Date.now();

  const emailDocKey = sanitizeEmailForFirestoreDocId(normalizedEmail);
  const otpCol = FIREBASE_COLLECTIONS.PROFILE_EMAIL_OTPS || "profile_email_otps";
  const otpRef = docFn(db, otpCol, emailDocKey);

  let otpRecord = null;
  try {
    const otpSnap = await getDocFn(otpRef);
    const exists = typeof otpSnap.exists === "function" ? otpSnap.exists() : Boolean(otpSnap.exists);
    if (exists) {
      otpRecord = typeof otpSnap.data === "function" ? otpSnap.data() || {} : otpSnap.data || {};
    }
  } catch {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.DB_UNAVAILABLE };
  }

  const validation = validateStoredOtpRecord(otpRecord, cleanedOtp, nowMs);
  if (!validation.ok) {
    return { ok: false, error: validation.error, reason: validation.reason };
  }

  try {
    await deleteDocFn(otpRef);
  } catch {
    return { ok: false, error: FORGOT_PASSWORD_ERRORS.DB_UNAVAILABLE };
  }

  return {
    ok: true,
    email: normalizedEmail,
  };
}