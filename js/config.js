/* ============================================================================
 * KIRAYAHUB SITE 2 — CONFIGURATION, CONSTANTS, STORAGE & SHARED STATE
 * ========================================================================== */
"use strict";

const firebaseConfig = {
  apiKey: "AIzaSyDBIXE4m7J7DjfHzzC1Ch3bBW43r4JrZ_s",
  authDomain: "kirayahub-3ad7c.firebaseapp.com",
  projectId: "kirayahub-3ad7c",
  storageBucket: "kirayahub-3ad7c.firebasestorage.app",
  messagingSenderId: "141520570952",
  appId: "1:141520570952:web:eaa82d621469bca45ee67d",
  measurementId: "G-T50BX6X44G",
};

const GOOGLE_APPS_SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbxdP-IGfc06RaGbc42RFCAOmjqk2jp35woL_wR50ij5EPBdMNnOI_q7Rw2zMrNBJYZw1A/exec";

// Google Apps Script Web App URL for Forgot Password OTP & Reset Link emails
const FORGOT_PASSWORD_APPS_SCRIPT_URL = GOOGLE_APPS_SCRIPT_URL;
const FORGOT_PASSWORD_RESET_BASE_URL = "https://voxiodev.github.io/KirayaHub-Forget-Password/";
const FORGOT_PASSWORD_MAX_DAILY_OTPS = 5;
const FORGOT_PASSWORD_OTP_TTL_MS = 5 * 60 * 1000;
const FORGOT_PASSWORD_TOKEN_TTL_MS = 15 * 60 * 1000;

const GOOGLE_DRIVE_FOLDER_ID = "17gWKZoBMIt4EeHqzjOLJHpRAoRLqlBWF";
const GOOGLE_DRIVE_FOLDER_URL =
  "https://drive.google.com/drive/folders/17gWKZoBMIt4EeHqzjOLJHpRAoRLqlBWF?usp=drive_link";

// Direct Google Drive REST API v3 configuration for Media Verification
const MEDIA_DRIVE_CONFIG = {
  apiKey: "YOUR_GOOGLE_DRIVE_API_KEY",
  clientId: "YOUR_GOOGLE_DRIVE_OAUTH_CLIENT_ID.apps.googleusercontent.com",
  accessToken: "",
  folderId: GOOGLE_DRIVE_FOLDER_ID,
  directImageBaseUrl: "https://lh3.googleusercontent.com/d/",
};

const FIREBASE_COLLECTIONS = {
  PRIMARY_USERS: "admins",
  FALLBACK_USERS: "users",
  LOGIN_LOGS: "login_logs",
  APP_CONFIG: "app_config",
  RENTER_DOCUMENTS: "renter_documents",
  NOTIFICATIONS: "notifications",
  MEDIA_REQUESTS: "media_requests",
  MEDIA_VERIFICATION_GLOBAL: "media_verification_global",
  MEDIA_VERIFICATION_RENTERS: "media_verification_renters",
  MEDIA_VERIFICATION_HISTORY: "media_verification_history",
  MEDIA_READING_LOGS: "media_reading_logs",
  UTR_PAYMENTS: "utr_payments",
  MAINTENANCE_TICKETS: "maintenanceTickets",
  MAINTENANCE_EXPENSES: "maintenanceExpenses",
  CHAT_ROOMS: "private_chat_rooms",
  OTP_LIMITS: "otp_limits",
  PASSWORD_OTPS: "password_otps",
  PROFILE_EMAIL_OTPS: "profile_email_otps",
  RESET_TOKENS: "reset_tokens",
};

const STORAGE_KEYS = {
  SESSION: "kirayahub_site2_session_v2",
  SESSION_BACKUP: "kirayahub_site2_session_backup_v2",
  SESSION_ID: "kh_active_session_id_v1",
  KICKED_FLAG: "kh_session_kicked_v1",
  DEVICE_ID: "kirayahub_device_id_v1",
  USER_THEME_MAP: "kirayahub_user_theme_map_v1",
  DRIVE_MONITOR_PREFS: "kirayahub_drive_monitor_prefs_v1",
  LOCAL_USERS: "kirayahub_part_a_users_cache_v3",
  DELETED_USER_RECORDS: "kirayahub_deleted_user_records_v1",
  AUTO_CREATED_RENTER_UIDS: "kirayahub_auto_created_renter_uids_v1",
  LOCAL_LOGIN_LOGS: "kirayahub_part_a_login_logs_v3",
  RENT_SCHEDULES: "kirayahub_rent_schedules_v1",
  FLAT_RATES: "kirayahub_flat_rates_v1",
  LOCAL_CHAT_ROOMS: "kirayahub_private_chat_rooms_cache_v1",
  LOCAL_CHAT_MESSAGES: "kirayahub_private_chat_messages_cache_v1",
  LOCAL_CONTACT_SETTINGS: "kirayahub_contact_settings_cache_v1",
  NAV_STATE: "kirayahub_nav_state_v1",
  SELECTED_PROPERTY_ID: "kirayahub_selected_property_id_v1",
  SELECTED_FLAT_ID: "kirayahub_selected_flat_id_v1",
  WORKSPACE_CACHE: "kirayahub_workspace_session_cache_v1",
  FLASH_TOAST: "kirayahub_flash_toast_v1",
  LAND_RECORDS_V2: "kirayahub_land_records_v2",
};

const PAGE_ROUTES = {
  login: "index.html",
  home: "home.html",
  flat: "flat.html",
  alerts: "alerts.html",
  land: "land.html",
  profile: "profile.html",
};

const IST_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const RENTER_PROFILE_PORTAL_URL = "https://voxiodev.github.io/KirayaHub-Renter/";

const MAX_LOGIN_LOG_RECORDS = 50;
const LOGIN_LOG_CLEANUP_BATCH_SIZE = 2;

const UNIQUE_ID_HELPER_NOTE =
  "A user can create only one account in a lifetime using a single Unique ID.";
const UNIQUE_ID_TAKEN_MESSAGE =
  "This Unique ID is already taken. Only one account is allowed per lifetime.";
const UNIQUE_ID_AVAILABLE_MESSAGE = "This Unique ID is available.";
const DUPLICATE_PROPERTY_ERROR =
  "A property with this name already exists. Please enter a unique property name.";
const DUPLICATE_FLAT_ERROR =
  "A flat with this name already exists in this property. Please enter a unique flat name.";
const LOCKED_BILL_ERROR =
  "Saved receipts and bills are permanently locked and cannot be edited.";
const INVALID_CREDENTIALS_MESSAGE = "Invalid Credentials";
const ACCOUNT_BLOCKED_MESSAGE = "Your account is blocked.";
const DUPLICATE_USER_ID_MESSAGE =
  "This User ID already exists, please choose or generate a unique ID";

const VALID_ROLES = new Set(["admin", "renter", "manager", "viewer"]);
const ROLE_PREFIX_MAP = { admin: "ADM", renter: "RNT", manager: "MGR", viewer: "VWR" };

const INDIAN_PHONE_PREFIX = "+91 ";
const INDIAN_PHONE_STORAGE_PREFIX = "+91";
const INDIAN_PHONE_DIGIT_LENGTH = 10;

const MONTH_KEY_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE_RE = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const SITE4_PERMISSION_MODULES = [
  {
    key: "dashboard_overview",
    label: "Properties & Dashboard Overview",
    category: "Core Workspace",
    viewerDesc: "View properties, flat status cards & revenue overview (read-only)",
    managerDesc: "View & monitor property overview and flat occupancy status",
    defaultViewer: true,
    defaultManager: true,
  },
  {
    key: "properties_flats",
    label: "Properties & Flats Management",
    category: "Core Workspace",
    viewerDesc: "View property details, flat rooms, BHK & checklists",
    managerDesc: "Add/edit properties, flat details, BHK configuration & checklists",
    defaultViewer: true,
    defaultManager: true,
  },
  {
    key: "renters_profiles",
    label: "Renter Profiles, KYC & Shifting",
    category: "Core Workspace",
    viewerDesc: "View renter profiles, Aadhaar/KYC & family details",
    managerDesc: "Add/edit renters, upload KYC documents & shift flats",
    defaultViewer: false,
    defaultManager: true,
  },
  {
    key: "rent_calculation",
    label: "Monthly Rent Calculation & Meters",
    category: "Billing & Finance",
    viewerDesc: "View monthly rent breakdown & meter calculations",
    managerDesc: "Enter meter readings, calculate & save monthly bills",
    defaultViewer: false,
    defaultManager: true,
  },
  {
    key: "billing_history",
    label: "Billing History & Receipts",
    category: "Billing & Finance",
    viewerDesc: "View billing history & download payment receipts",
    managerDesc: "View, download, share & manage tenant billing history",
    defaultViewer: true,
    defaultManager: true,
  },
  {
    key: "renter_history",
    label: "Renter History & Past Archives",
    category: "Core Workspace",
    viewerDesc: "View past/shifted tenant records & stay history",
    managerDesc: "Edit past tenant records & reactivate archived renters",
    defaultViewer: true,
    defaultManager: true,
  },
  {
    key: "global_search",
    label: "Global Search Directory",
    category: "Core Workspace",
    viewerDesc: "Search across properties, flats & renter profiles",
    managerDesc: "Full search access across properties, flats & renter records",
    defaultViewer: true,
    defaultManager: true,
  },
  {
    key: "private_chat",
    label: "Private Live Chat",
    category: "Communication",
    viewerDesc: "View renter & staff chat threads (read-only)",
    managerDesc: "Reply to renters & manage private live chat threads",
    defaultViewer: false,
    defaultManager: true,
  },
  {
    key: "control_notifications",
    label: "Control Center: Broadcast Notifications",
    category: "Control Center",
    viewerDesc: "View broadcast notices & rent reminders",
    managerDesc: "Send, schedule & delete tenant broadcast notifications",
    defaultViewer: false,
    defaultManager: true,
  },
  {
    key: "control_media",
    label: "Control Center: Media Verification",
    category: "Control Center",
    viewerDesc: "View electricity, water & PNG meter photo uploads",
    managerDesc: "Send camera requests, verify & recapture meter photos",
    defaultViewer: false,
    defaultManager: true,
  },
  {
    key: "control_utr",
    label: "Control Center: UTR Payment Verification",
    category: "Control Center",
    viewerDesc: "View tenant UTR payment proofs & statuses",
    managerDesc: "Approve, reject & record tenant UTR payment proofs",
    defaultViewer: false,
    defaultManager: true,
  },
  {
    key: "control_tickets",
    label: "Control Center: Maintenance Tickets",
    category: "Control Center",
    viewerDesc: "View tenant maintenance & repair tickets",
    managerDesc: "Create, update status & resolve maintenance tickets",
    defaultViewer: false,
    defaultManager: true,
  },
  {
    key: "control_contact",
    label: "Control Center: Contact Info & Helpdesk",
    category: "Control Center",
    viewerDesc: "View helpdesk & office contact directory",
    managerDesc: "Update helpdesk & property contact information",
    defaultViewer: false,
    defaultManager: false,
  },
  {
    key: "control_apps",
    label: "Control Center: App Links",
    category: "Control Center",
    viewerDesc: "View tenant portal Android & iOS download links",
    managerDesc: "Edit & publish tenant app download links",
    defaultViewer: false,
    defaultManager: false,
  },
  {
    key: "expenses_land_fd",
    label: "Expenses, Land Records & Fixed Deposits",
    category: "Billing & Finance",
    viewerDesc: "View expenses, land plots & FD portfolio (read-only)",
    managerDesc: "Add & manage expenses, land records & FD entries",
    defaultViewer: false,
    defaultManager: false,
  },
];

const ADMIN_THEMES = [
  { id: "dark", label: "Dark Mode" },
  { id: "light", label: "White Mode" },
  { id: "system", label: "System Mode" },
];

const EMPTY_WORKSPACE = {
  properties: [],
  flats: [],
  bills: [],
  renterHistory: [],
  expenses: [],
  messages: [],
  notifications: [],
  usedUniqueIds: [],
  usedUniqueIdRecords: [],
};

const EMPTY_RESET_CHECKLIST = {
  ceilingFans: 0,
  ledBulbsTubes: 0,
  geyserExhaust: 0,
  doorKeysHanded: 0,
  subMeterSealStatus: "Not Applicable",
  wallPaintAndTaps: "Fresh / Good Condition",
  remarks: "",
};

const DEFAULT_MEDIA_SLOT_LABELS = [
  "Meter / Front Photo",
  "Unit / Interior Photo",
  "Receipt / Proof Photo",
];

const NOTIFICATION_QUICK_TEMPLATES = [
  {
    id: "rent_due",
    key: "rent_due",
    label: "Rent Due Reminder",
    priority: "normal",
    target: "renters_only",
    title: "Monthly Rent Due Reminder",
    message:
      "Friendly reminder: Your monthly rent and sub-meter utility bill are due by the 5th. Please submit your payment UTR proof on the portal once paid.",
  },
  {
    id: "water_power",
    key: "water_power",
    label: "Water/Power Maintenance",
    priority: "urgent",
    target: "all_active",
    title: "Scheduled Water & Power Maintenance",
    message:
      "Urgent Notice: Scheduled water tank and electrical line maintenance will take place tomorrow from 10:00 AM to 1:00 PM. Please store water in advance.",
  },
  {
    id: "meter_reading",
    key: "meter_reading",
    label: "Meter Reading Notice",
    priority: "normal",
    target: "renters_only",
    title: "Monthly Meter Photo Reading Notice",
    message:
      "Please capture and upload clear Live Camera photos of your Electricity, Water, and PNG Gas meters in the Media Verification section before month-end.",
  },
];

const MEDIA_VERIFICATION_CATEGORIES = [
  {
    key: "electricity",
    slotTitle: "Photo 1 (Electricity Meter)",
    shortLabel: "Electricity",
    icon: "zap",
    accent: "text-amber-600 bg-amber-50 border-amber-200",
  },
  {
    key: "water",
    slotTitle: "Photo 2 (Water Meter / Bill)",
    shortLabel: "Water",
    icon: "droplets",
    accent: "text-sky-600 bg-sky-50 border-sky-200",
  },
  {
    key: "png",
    slotTitle: "Photo 3 (PNG Gas Meter)",
    shortLabel: "PNG Gas",
    icon: "flame",
    accent: "text-orange-600 bg-orange-50 border-orange-200",
  },
];

const MEDIA_HISTORY_MAX_PER_CATEGORY = 3;
const MEDIA_MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function loadLocalFallback(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function saveLocalFallback(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function generateDeviceId() {
  const randomPart =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Math.random().toString(36).slice(2, 12)}_${Date.now().toString(36)}`;
  return `kh_dev_${randomPart}`;
}

function getOrCreateDeviceId() {
  try {
    const existing = window.localStorage.getItem(STORAGE_KEYS.DEVICE_ID);
    if (existing && existing.trim()) return existing.trim();
    const created = generateDeviceId();
    window.localStorage.setItem(STORAGE_KEYS.DEVICE_ID, created);
    return created;
  } catch {
    return generateDeviceId();
  }
}

function resolveRememberSessionFlag(sess, opts = {}) {
  if (opts && typeof opts.remember === "boolean") return opts.remember;
  if (sess && typeof sess.rememberSession === "boolean") return sess.rememberSession;
  if (sess && sess.persistenceMode === "local") return true;
  if (sess && sess.persistenceMode === "session") return false;
  return false;
}

function hasValidSessionIdentity(parsed) {
  if (!parsed || typeof parsed !== "object") return false;
  return Boolean(
    (typeof parsed.email === "string" && parsed.email.trim()) ||
    (typeof parsed.id === "string" && parsed.id.trim()) ||
    (typeof parsed.userId === "string" && parsed.userId.trim())
  );
}

function loadSavedSession() {
  try {
    if (window.localStorage.getItem(STORAGE_KEYS.KICKED_FLAG) === "1") {
      return null;
    }

    // 1. Persistent device login (Remember Me checked -> localStorage)
    const localRaw = window.localStorage.getItem(STORAGE_KEYS.SESSION);
    if (localRaw) {
      const parsed = JSON.parse(localRaw);
      if (hasValidSessionIdentity(parsed)) {
        if (parsed.rememberSession === false || parsed.persistenceMode === "session") {
          window.localStorage.removeItem(STORAGE_KEYS.SESSION);
          window.localStorage.removeItem(STORAGE_KEYS.SESSION_ID);
        } else {
          const storedLocalSessionId = String(window.localStorage.getItem(STORAGE_KEYS.SESSION_ID) || "").trim();
          const resolvedLocalId = storedLocalSessionId || String(parsed.sessionToken || "").trim();
          if (resolvedLocalId) {
            delete parsed.username;
            parsed.sessionToken = resolvedLocalId;
            parsed.rememberSession = true;
            parsed.persistenceMode = "local";
            return parsed;
          }
        }
      }
    }

    // 2. Active-tab session login (Remember Me unchecked -> sessionStorage only)
    const sessionRaw = window.sessionStorage.getItem(STORAGE_KEYS.SESSION_BACKUP);
    if (sessionRaw) {
      const parsed = JSON.parse(sessionRaw);
      if (hasValidSessionIdentity(parsed)) {
        const storedTabSessionId = String(window.sessionStorage.getItem(STORAGE_KEYS.SESSION_ID) || "").trim();
        const resolvedTabId = storedTabSessionId || String(parsed.sessionToken || "").trim();
        if (resolvedTabId) {
          delete parsed.username;
          parsed.sessionToken = resolvedTabId;
          parsed.rememberSession = false;
          parsed.persistenceMode = "session";
          return parsed;
        }
      }
    }

    return null;
  } catch {
    return null;
  }
}

function persistSession(sess, opts = {}) {
  try {
    if (sess) {
      const remember = resolveRememberSessionFlag(sess, opts);
      const token = String(sess.sessionToken || "").trim();
      const normalizedSess = {
        ...sess,
        rememberSession: remember,
        persistenceMode: remember ? "local" : "session",
      };
      const str = JSON.stringify(normalizedSess);
      if (remember) {
        window.localStorage.setItem(STORAGE_KEYS.SESSION, str);
        if (token) window.localStorage.setItem(STORAGE_KEYS.SESSION_ID, token);
        else window.localStorage.removeItem(STORAGE_KEYS.SESSION_ID);
        window.sessionStorage.removeItem(STORAGE_KEYS.SESSION_BACKUP);
        window.sessionStorage.removeItem(STORAGE_KEYS.SESSION_ID);
      } else {
        window.localStorage.removeItem(STORAGE_KEYS.SESSION);
        window.localStorage.removeItem(STORAGE_KEYS.SESSION_ID);
        window.sessionStorage.setItem(STORAGE_KEYS.SESSION_BACKUP, str);
        if (token) window.sessionStorage.setItem(STORAGE_KEYS.SESSION_ID, token);
        else window.sessionStorage.removeItem(STORAGE_KEYS.SESSION_ID);
      }
    } else {
      window.localStorage.removeItem(STORAGE_KEYS.SESSION);
      window.localStorage.removeItem(STORAGE_KEYS.SESSION_ID);
      window.sessionStorage.removeItem(STORAGE_KEYS.SESSION_BACKUP);
      window.sessionStorage.removeItem(STORAGE_KEYS.SESSION_ID);
    }
  } catch {}
}

function getCurrentPageName() {
  const attr = document.body ? document.body.getAttribute("data-page") : "";
  if (attr) return attr;
  const p = String(window.location.pathname || "").toLowerCase();
  if (p.includes("home")) return "home";
  if (p.includes("flat")) return "flat";
  if (p.includes("alerts")) return "alerts";
  if (p.includes("land")) return "land";
  if (p.includes("profile")) return "profile";
  return "login";
}

function getUrlSearchParam(name) {
  try {
    const params = new URLSearchParams(window.location.search || "");
    return params.get(name) || "";
  } catch {
    return "";
  }
}

function saveWorkspaceSessionCache(ws) {
  try {
    if (ws && typeof ws === "object") {
      window.sessionStorage.setItem(STORAGE_KEYS.WORKSPACE_CACHE, JSON.stringify(ws));
    }
  } catch {}
}

function loadWorkspaceSessionCache() {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEYS.WORKSPACE_CACHE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

const savedDrivePrefs = loadLocalFallback(STORAGE_KEYS.DRIVE_MONITOR_PREFS, {
  enabled: true,
  intervalSec: 30,
});

const initialPersistedSession = loadSavedSession();
const initialWorkspaceCache = loadWorkspaceSessionCache();

const state = {
  currentPage: getCurrentPageName(),
  session: null,
  pendingBootSession: initialPersistedSession,
  sessionConflict: null,
  sessionReady: false,
  users: loadLocalFallback(STORAGE_KEYS.LOCAL_USERS, []),
  loginLogs: loadLocalFallback(STORAGE_KEYS.LOCAL_LOGIN_LOGS, []),
  workspace: initialWorkspaceCache ? { ...EMPTY_WORKSPACE, ...initialWorkspaceCache } : { ...EMPTY_WORKSPACE },
  lastSheetSyncMs: 0,
  sheetsSyncInFlight: false,
  networkLoadingCount: 0,
  bootRevalidating: false,
  activeTheme: "dark",
  systemDark:
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : true,
  searchQuery: "",
  searchOpen: false,
  globalSearchProfileKey: null,
  globalSearchProfileFallback: null,
  plusMenuOpen: false,
  profilePopoverOpen: false,
  selectedPropertyId: getUrlSearchParam("propertyId") || loadLocalFallback(STORAGE_KEYS.SELECTED_PROPERTY_ID, null),
  selectedFlatId: getUrlSearchParam("flatId") || loadLocalFallback(STORAGE_KEYS.SELECTED_FLAT_ID, null),
  flatActiveTab: getUrlSearchParam("tab") || "calculation",
  historyPage: 1,
  editingBill: null,
  editingBillOriginTab: null,
  receiptBill: null,
  receiptQrUrl: "",
  receiptQrUri: "",
  receiptProfileQrUrl: "",
  receiptWhatsAppMenuOpen: false,
  receiptWhatsAppSelected: {},
  headerModal: null,
  profileOpen: false,
  profileSubPage: getUrlSearchParam("sub") || null,
  profilePanel: null,
  profileFormError: null,
  profileNameDraft: null,
  profilePersonalDraft: null,
  profileEmailOtp: null,
  profileEmailOtpSending: false,
  settingsOpen: false,
  createUserMatchedRecord: null,
  deletedUserDocIds: new Set(),
  autoCreatedAccountUids: new Set(),
  settingsTab: "createUser",
  createUserRole: "renter",
  registerRoleFilter: "admin",
  registerUserSearch: "",
  editingUser: null,
  pendingRolePermissionsModal: null,
  billSearch: "",
  deletePropId: "",
  deleteFlatId: "",
  confirmDeleteType: null,
  confirmDeleteBill: null,
  confirmDeleteAction: null,
  accountBlockedModal: null,
  settingsTabsScrollLeft: 0,
  adminPanelTabsScrollLeft: 0,
  calcDraft: null,
  calcSplitModalOpen: false,
  calcEditingBaseRent: false,
  calcBeforeEditBaseRent: null,
  calcElecRateEditable: false,
  calcPngRateEditable: false,
  calcWaterRateEditable: false,
  calcBeforeEditRates: { elec: 0, png: 0, water: 0 },
  monthCalcOverrides: {},
  calcElecPrevEditable: false,
  calcPngPrevEditable: false,
  calcWaterPrevEditable: false,
  calcPendingPrev: { elec: 0, png: 0, water: 0 },
  monthPrevOverrides: {},
  profileDraft: null,
  profileSaving: false,
  profileFamilyModalOpen: false,
  profileFamilyEditId: "",
  profileFamilySaving: false,
  profileFamilyFormDraft: { name: "", relation: "", age: "", mobile: "+91 ", aadhaar: "" },
  profileShiftModalOpen: false,
  profileShiftPropertyFilter: "all",
  profileShiftTargetFlatId: "",
  profileShiftSubmitting: false,
  profileZoomPhoto: null,
  historyImagePreview: null,
  rhSearch: "",
  rhExpandedId: null,
  rhViewingProfile: null,
  rhLeaveReasonEditing: false,
  rhLeaveReasonDraft: "",
  rhLeaveReasonSaving: false,
  rhLeaveReasonError: "",
  gsLeaveReasonEditing: false,
  gsLeaveReasonDraft: "",
  gsLeaveReasonSaving: false,
  gsLeaveReasonError: "",
  rhReactivateModal: null,
  rhEditingDraft: null,
  rhDocUploadingSlot: "",
  rhZoomImage: null,
  deletedRenterHistoryIds: new Set(),
  deletedBillIds: new Set(),
  deletedUniqueIds: new Set(),
  graphMode: "breakdown",
  graphYear: "latest",
  graphSelectedId: null,
  addRenterUniqueId: "",
  addRenterAadhaarMatched: null,
  aadhaarLookupReqSeq: 0,
  uniqueIdStatus: "idle",
  uniqueIdFeedback: "",
  uniqueIdReqSeq: 0,
  uniqueIdTimer: null,
  submittingRenter: false,
  resetAddRenterFormOnRender: false,
  resetCuFormOnRender: false,
  createUserError: null,
  editPropSelectedId: null,
  driveMonitorEnabled: Boolean(savedDrivePrefs.enabled ?? true),
  driveMonitorIntervalSec:
    savedDrivePrefs.intervalSec === 15 || savedDrivePrefs.intervalSec === 60
      ? savedDrivePrefs.intervalSec
      : 30,
  driveMonitorScanning: false,
  driveMonitorLastScanMs: null,
  driveMonitorSyncedCount: 0,
  driveMonitorError: null,
  processedDriveFileIds: new Set(),
  loginEmail: "",
  loginPassword: "",
  loginShowPassword: false,
  loginRememberSession: false,
  loginForgotOpen: false,
  loginForgotStep: "email",
  loginForgotEmail: "",
  loginForgotOtp: "",
  loginForgotBusy: false,
  loginForgotError: null,
  loginForgotInfo: null,
  loginForgotSuccessMessage: null,
  loginForgotMatch: null,
  loginForgotReqSeq: 0,
  loginVerifying: Boolean(initialPersistedSession),
  loginError: null,
  toast: null,
  toastLeaving: false,
  toastTimer: null,
  toastFadeTimer: null,
  toastId: 0,
  adminPanel: {
    activeTab:
      getCurrentPageName() === "alerts" &&
      ["notifications", "media", "utr", "tickets", "contact"].includes(
        String(getUrlSearchParam("tab") || "").trim().toLowerCase()
      )
        ? String(getUrlSearchParam("tab") || "").trim().toLowerCase()
        : "notifications",
    sheetLoading: false,
    sheetLoadedOnce: false,
    sheetError: "",
    notifications: [],
    notifAudienceFilter: "all",
    notifPublishing: false,
    reminderPublishing: false,
    notifEditModal: null,
    notifDraft: { title: "", message: "", target: "all_active", priority: "normal", expireDays: 0 },
    reminderDraft: { title: "", description: "", target: "all_active", priority: "normal", expireDays: 0, monthKey: "", scheduleDate: "" },
    mediaView: "live",
    mediaMonthKey: "",
    mediaStatusFilter: "all",
    mediaSearch: "",
    mediaHistorySearch: "",
    mediaHistoryCategory: "all",
    mediaGlobalByMonth: {},
    mediaRenterDocs: [],
    mediaHistoryPhotos: [],
    mediaReadingLogs: [],
    mediaReadingDrafts: {},
    mediaRejectModal: null,
    mediaBusyKey: "",
    utrPayments: [],
    utrSheetRows: [],
    utrFirebaseRows: [],
    utrStatusFilter: "all",
    utrSearch: "",
    utrCreateOpen: false,
    utrRejectModal: null,
    utrBusyId: "",
    utrUploadBusy: false,
    utrDraftProofUrl: "",
    utrDraftProofFileId: "",
    utrDraftProofName: "",
    tickets: [],
    maintenanceExpenses: [],
    ticketStatusFilter: "all",
    ticketSearch: "",
    ticketCreateOpen: false,
    ticketResolveModal: null,
    ticketUploadBusy: false,
    ticketDraftPhotoUrl: "",
    ticketDraftPhotoFileId: "",
    ticketDraftPhotoName: "",
    contactSettings: [],
    contactScopeKey: "all",
    contactDraft: { name: "", phone: "", email: "", secondaryPhone: "", address: "" },
    contactSaving: false,
  },
  landFd: {
    activeTab: getUrlSearchParam("tab") === "fd" ? "fd" : "land",
    loading: false,
    loadedOnce: false,
    saving: false,
    error: "",
    plots: [],
    receipts: [],
    formerBataidars: [],
    landView: "dashboard",
    selectedPlotId: "",
    plotEditMode: false,
    bataidarFormOpen: false,
    bataidarEditMode: false,
    editingReceiptId: "",
    expandedFormerIds: [],
    createPlotDraft: null,
    plotEditDraft: null,
    bataidarDraft: null,
    billDraft: null,
    receiptEditDraft: null,
    fdPortfolio: [],
    fdSubTab: "calculator",
    showAllPlaces: false,
    editingFdId: "",
    fdDraft: null,
    historyCategoryFilter: "all",
    historyPlaceFilter: "all",
    tdsRatePercent: 10,
    tdsThreshold: 40000,
  },
  privateChat: {
    open: false,
    pos: null,
    searchQuery: "",
    activeContactId: null,
    activeRoomId: null,
    activeContactSnapshot: null,
    roomsMap: loadLocalFallback(STORAGE_KEYS.LOCAL_CHAT_ROOMS, {}),
    messagesByRoom: loadLocalFallback(STORAGE_KEYS.LOCAL_CHAT_MESSAGES, {}),
    messageLimit: 40,
    draftText: "",
    broadcastOpen: false,
    broadcastText: "",
    broadcastSending: false,
    attachmentUploading: false,
    confirmClearOpen: false,
    clearing: false,
    loadingRoom: false,
    firebaseConnected: false,
    unsubChatRooms: null,
    unsubRoomMessages: null,
  },
  sessionSeenInLiveUsers: false,
  unsubSession: null,
  unsubUserBlock: null,
  unsubRenterDocs: null,
  unsubBackground: null,
  unsubAdminNotifs: null,
  unsubAdminMedia: null,
  unsubAdminUtr: null,
  unsubAdminTickets: null,
  unsubAdminMaintExpenses: null,
  driveIntervalHandle: null,
};