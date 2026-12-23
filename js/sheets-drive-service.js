/* ============================================================================
 * KIRAYAHUB SITE 2 — GOOGLE APPS SCRIPT (SHEETS) & GOOGLE DRIVE SERVICE
 * ========================================================================== */
"use strict";

const METER_OR_BILL_EXCLUSION_PATTERN =
  /(^|[\s._-])(electricity|elec|png|gas|water|submeter|meter|receipt|invoice|bill)([\s._-]|$)/i;
const AADHAAR_BACK_PATTERNS = [
  /aadha?a?r[\s._-]*back/i,
  /adhar[\s._-]*back/i,
  /kyc[\s._-]*back/i,
  /id[\s._-]*back/i,
  /(^|[\s._-])back([\s._-]|$)/i,
];
const AADHAAR_FRONT_PATTERNS = [
  /aadha?a?r[\s._-]*front/i,
  /adhar[\s._-]*front/i,
  /kyc[\s._-]*front/i,
  /id[\s._-]*front/i,
  /(^|[\s._-])front([\s._-]|$)/i,
  /aadha?a?r/i,
  /adhar/i,
];
const RENTER_PHOTO_PATTERNS = [
  /renter[\s._-]*photo/i,
  /tenant[\s._-]*photo/i,
  /profile[\s._-]*(pic|photo|img)?/i,
  /(^|[\s._-])(photo|selfie|avatar|portrait|passport|headshot|face)([\s._-]|$)/i,
];

const utrCleanupInFlight = new Set();
const mediaCleanupInFlight = new Set();

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
}

async function fileToBase64Payload(file, options = {}) {
  const rawDataUrl = await readFileAsDataUrl(file);
  let finalDataUrl = rawDataUrl;
  let finalMimeType = file.type || "image/jpeg";
  const rawName = String(file.name || "photo.jpg").trim() || "photo.jpg";
  let finalFileName = rawName;
  const skipCompression = Boolean(options.skipCompression);
  if (!skipCompression && file.size > 1200000 && /^image\/(jpeg|jpg|png|webp)$/i.test(finalMimeType)) {
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = rawDataUrl;
      });
      const maxDim = 1800;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round((img.width || 1) * scale));
      canvas.height = Math.max(1, Math.round((img.height || 1) * scale));
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL("image/jpeg", 0.84);
        if (compressed && compressed.length < rawDataUrl.length) {
          finalDataUrl = compressed;
          finalMimeType = "image/jpeg";
          finalFileName = rawName.replace(/\.[^.]+$/, "") + ".jpg";
        }
      }
    } catch {}
  }
  const commaIdx = finalDataUrl.indexOf(",");
  const fileBase64 = commaIdx >= 0 ? finalDataUrl.slice(commaIdx + 1) : finalDataUrl;
  if (!fileBase64) throw new Error("Unable to encode image to Base64.");
  return { fileBase64, mimeType: finalMimeType, fileName: finalFileName };
}

async function callAppsScript(action, payload = {}) {
  state.networkLoadingCount = (Number(state.networkLoadingCount) || 0) + 1;
  if (typeof window.syncTopbarLoadingBar === "function") window.syncTopbarLoadingBar();
  try {
    const res = await fetch(GOOGLE_APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      redirect: "follow",
      body: JSON.stringify({ action, ...payload }),
    });
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      return {
        ok: false,
        error: `Unexpected server response (HTTP ${res.status}). Please try again.`,
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        code: (json && json.code) || String(res.status),
        error: (json && json.error) || `Request failed (HTTP ${res.status}). Please try again.`,
      };
    }
    if (!json || typeof json !== "object" || json.ok === false) {
      return { ok: false, code: (json && json.code) || "", error: (json && json.error) || "Something went wrong. Please try again." };
    }
    return { ok: true, data: json.data ?? json, raw: json };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to connect to the server. Please try again.",
    };
  } finally {
    state.networkLoadingCount = Math.max(0, (Number(state.networkLoadingCount) || 0) - 1);
    if (typeof window.syncTopbarLoadingBar === "function") window.syncTopbarLoadingBar();
  }
}

async function uploadPhotoToGoogleDrive({ file, category = "general", label = "", skipCompression = false }) {
  const skipResize = Boolean(skipCompression);
  const encoded = await fileToBase64Payload(file, { skipCompression: skipResize });
  const safeLabel = String(label || category || "photo")
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  const extMatch = /\.([a-zA-Z0-9]+)$/.exec(encoded.fileName);
  const ext = extMatch ? extMatch[1].toLowerCase() : "jpg";
  const stampedName = `${safeLabel || "photo"}_${getISTDateString()}_${Date.now()}.${ext}`;
  const res = await callAppsScript("upload_drive_file", {
    folderId: GOOGLE_DRIVE_FOLDER_ID,
    fileBase64: encoded.fileBase64,
    fileName: stampedName,
    mimeType: encoded.mimeType,
    category,
    label: label || stampedName,
    fullResolution: skipResize,
  });
  if (!res.ok) {
    return { ok: false, error: res.error || "Photo upload failed. Please try again." };
  }
  const data = res.data || {};
  const fileId = String(data.fileId || "").trim();
  const fileUrl = String(data.fileUrl || (fileId ? `https://drive.google.com/file/d/${fileId}/view?usp=sharing` : "")).trim();
  const defaultDirect = fileId
    ? `https://lh3.googleusercontent.com/d/${fileId}`
    : fileUrl;
  const directUrl = String(data.directUrl || defaultDirect).trim();
  if (!directUrl && !fileUrl) {
    return { ok: false, error: "Upload failed to return a valid image link." };
  }
  return {
    ok: true,
    fileId,
    fileUrl: fileUrl || directUrl,
    directUrl: directUrl || fileUrl,
    fileName: String(data.fileName || stampedName),
  };
}

async function deletePhotoFromGoogleDrive({ fileId = "", fileUrl = "", driveLink = "" }) {
  const resolvedId =
    extractGoogleDriveFileId(fileId) ||
    extractGoogleDriveFileId(driveLink) ||
    extractGoogleDriveFileId(fileUrl);
  if (!resolvedId) {
    return { ok: true, skippedDrive: true, message: "Removed local photo reference." };
  }
  const res = await callAppsScript("delete_drive_file", {
    fileId: resolvedId,
    fileUrl: driveLink || fileUrl || "",
    permanent: true,
  });
  if (!res.ok) {
    return {
      ok: false,
      fileId: resolvedId,
      error: res.error || "Unable to delete photo. Please try again.",
    };
  }
  return {
    ok: true,
    fileId: resolvedId,
    data: res.data || {},
  };
}

function isNonEmptyRecord(rec, primaryKeys) {
  if (!rec || typeof rec !== "object") return false;
  if (Array.isArray(primaryKeys) && primaryKeys.length > 0) {
    return primaryKeys.some((k) => {
      const v = rec[k];
      return v !== undefined && v !== null && String(v).trim() !== "";
    });
  }
  return Object.values(rec).some((v) => v !== undefined && v !== null && String(v).trim() !== "");
}

function sanitizeWorkspaceRows(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    properties: (Array.isArray(src.properties) ? src.properties : [])
      .filter((p) => isNonEmptyRecord(p, ["id", "name"]))
      .map((p) => ({
        ...p,
        upiDisplayName: normalizePropertyUpiDisplayName(p.upiDisplayName),
      })),
    flats: (Array.isArray(src.flats) ? src.flats : []).filter((f) =>
      isNonEmptyRecord(f, ["id", "flatName"])
    ),
    bills: (Array.isArray(src.bills) ? src.bills : [])
      .filter((b) => isNonEmptyRecord(b, ["id", "flatId"]))
      .map((b) => {
        const normalizedKey = resolveBillMonthKey(b) || String(b.billingMonthKey || "");
        const normalizedLabel = formatReceiptMonthYear(b);
        return createImmutableBillSnapshot({
          ...b,
          billingMonthKey: normalizedKey,
          billingMonth: normalizedLabel !== "No Receipt Yet" ? normalizedLabel : String(b.billingMonth || ""),
          locked: true,
        });
      }),
    renterHistory: (Array.isArray(src.renterHistory) ? src.renterHistory : []).filter((h) =>
      isNonEmptyRecord(h, ["id", "renterName"])
    ),
    expenses: (Array.isArray(src.expenses) ? src.expenses : []).filter((e) =>
      isNonEmptyRecord(e, ["id", "title"])
    ),
    messages: (Array.isArray(src.messages) ? src.messages : []).filter((m) =>
      isNonEmptyRecord(m, ["id", "text"])
    ),
    notifications: Array.isArray(src.notifications) ? src.notifications : [],
    usedUniqueIds: (Array.isArray(src.usedUniqueIds) ? src.usedUniqueIds : [])
      .map((u) => normalizeUniqueId(u))
      .filter(Boolean),
    usedUniqueIdRecords: (Array.isArray(src.usedUniqueIdRecords) ? src.usedUniqueIdRecords : [])
      .filter((r) => r && String(r.uniqueId || "").trim())
      .map((r) => ({
        uniqueId: String(r.uniqueId || "").trim(),
        renterName: String(r.renterName || "").trim(),
        aadhaarNumber: formatAadhaarNumber(r.aadhaarNumber || ""),
        propertyName: String(r.propertyName || "").trim(),
        flatName: String(r.flatName || "").trim(),
        registeredAt: String(r.registeredAt || "").trim(),
      })),
  };
}

async function fetchAppsScriptWorkspace() {
  const res = await callAppsScript("get_workspace");
  if (
    res.ok &&
    res.data &&
    typeof res.data === "object" &&
    (Array.isArray(res.data.properties) || Array.isArray(res.data.flats))
  ) {
    return { ok: true, data: sanitizeWorkspaceRows(res.data) };
  }
  return {
    ok: false,
    data: { ...EMPTY_WORKSPACE },
    error: res.error || "Unable to load live workspace data. Please try again.",
  };
}

async function checkUniqueIdAvailability(uniqueId) {
  const cleaned = normalizeUniqueId(uniqueId);
  if (!cleaned) return { ok: true, available: false, taken: false };
  const res = await callAppsScript("check_unique_id", { uniqueId: cleaned });
  if (!res.ok) {
    return {
      ok: false,
      available: false,
      taken: false,
      error: res.error || "Unable to verify Unique ID right now. Please try again.",
    };
  }
  const taken = Boolean(res.data?.taken) || res.data?.available === false;
  return { ok: true, available: !taken, taken, message: res.data?.message };
}

async function lookupRenterByAadhaarInSheets(aadhaarRaw) {
  const digits = normalizeAadhaarDigits(aadhaarRaw);
  if (digits.length !== 12) return { ok: true, found: false };
  const formatted = formatAadhaarNumber(digits);
  const res = await callAppsScript("lookup_aadhaar", { aadhaarNumber: formatted, aadhaar: digits });
  if (!res.ok) {
    return { ok: false, found: false, error: res.error || "Unable to search Aadhaar right now. Please try again." };
  }
  const payload = res.data || res.raw || {};
  if (payload.found && String(payload.uniqueId || "").trim()) {
    return {
      ok: true,
      found: true,
      match: {
        aadhaarDigits: digits,
        aadhaarFormatted: formatted,
        uniqueId: String(payload.uniqueId || "").trim(),
        renterName: String(payload.renterName || "").trim(),
        source: payload.source || "googleSheet",
        isActiveOnFlat: Boolean(payload.isActiveOnFlat),
        activeFlatName: String(payload.activeFlatName || "").trim(),
        activePropertyName: String(payload.activePropertyName || "").trim(),
        mobileNumber: String(payload.mobileNumber || "").trim(),
        altMobileNumber: String(payload.altMobileNumber || "").trim(),
        address: String(payload.address || "").trim(),
        renterPhotoUrl: String(payload.renterPhotoUrl || "").trim(),
        aadhaarFrontUrl: String(payload.aadhaarFrontUrl || "").trim(),
        aadhaarBackUrl: String(payload.aadhaarBackUrl || "").trim(),
      },
    };
  }
  return { ok: true, found: false };
}

function safeRemoteUrl(url) {
  const s = String(url || "").trim();
  if (!s || s.startsWith("blob:") || s.startsWith("data:")) return "";
  return s;
}

function appendFormField(fd, key, value) {
  if (value === undefined || value === null) return;
  fd.append(key, String(value));
}

function appendFormFileBlob(fd, fieldName, file) {
  if (file instanceof Blob) {
    fd.append(fieldName, file, file.name || `${fieldName}.jpg`);
  }
}

async function submitFormDataToAppsScript(formData) {
  await fetch(GOOGLE_APPS_SCRIPT_URL, {
    method: "POST",
    mode: "no-cors",
    body: formData,
  });
}

function buildPropertyFormData(prop) {
  const fd = new FormData();
  appendFormField(fd, "formType", "Property");
  appendFormField(fd, "folderId", GOOGLE_DRIVE_FOLDER_ID);
  appendFormField(fd, "id", prop.id);
  appendFormField(fd, "name", prop.name);
  appendFormField(fd, "address", prop.address || "");
  appendFormField(fd, "upiId", prop.upiId || "");
  appendFormField(fd, "upiDisplayName", normalizePropertyUpiDisplayName(prop.upiDisplayName));
  appendFormField(fd, "ownerPhone", formatIndianPhoneForStorage(prop.ownerPhone || ""));
  appendFormField(fd, "createdAt", prop.createdAt || getISTDateString());
  appendFormField(fd, "createdAtMs", prop.createdAtMs || Date.now());
  return fd;
}

function buildFlatFormData(flat, files = {}) {
  const fd = new FormData();
  appendFormField(fd, "formType", "Flat");
  appendFormField(fd, "folderId", GOOGLE_DRIVE_FOLDER_ID);
  appendFormField(fd, "id", flat.id);
  appendFormField(fd, "propertyId", flat.propertyId || "");
  appendFormField(fd, "flatName", flat.flatName || "");
  appendFormField(fd, "rentAmount", flat.rentAmount === "" || flat.rentAmount == null ? "" : (Number(flat.rentAmount) || 0));
  appendFormField(fd, "renterName", flat.renterName || "");
  appendFormField(fd, "uniqueId", flat.uniqueId || flat.renterId || "");
  appendFormField(fd, "renterId", flat.renterId || flat.uniqueId || "");
  if (flat.activeHistoryId || flat.historyRecordId) {
    appendFormField(fd, "activeHistoryId", String(flat.activeHistoryId || flat.historyRecordId).trim());
  }
  appendFormField(fd, "aadhaarNumber", flat.aadhaarNumber || "");
  appendFormField(fd, "mobileNumber", formatIndianPhoneForStorage(flat.mobileNumber || ""));
  appendFormField(fd, "altMobileNumber", formatIndianPhoneForStorage(flat.altMobileNumber || ""));
  appendFormField(fd, "address", flat.address || "");
  appendFormField(fd, "rentPaymentMode", flat.rentPaymentMode || "Advance");
  appendFormField(fd, "totalFamilyMembers", Number(flat.totalFamilyMembers) || 0);
  appendFormField(fd, "renterStatus", flat.renterStatus || (flat.renterName ? "Active" : "Vacant"));
  appendFormField(fd, "joinDate", flat.joinDate || "");
  appendFormField(fd, "endDate", flat.endDate || "");
  appendFormField(fd, "electricityMeterNumber", flat.electricityMeterNumber || "");
  appendFormField(fd, "electricityFixedRate", flat.electricityFixedRate === "" || flat.electricityFixedRate == null ? "" : (Number(flat.electricityFixedRate) || 0));
  appendFormField(fd, "lastElectricityReading", flat.lastElectricityReading === "" || flat.lastElectricityReading == null ? "" : (Number(flat.lastElectricityReading) || 0));
  appendFormField(fd, "pngNumber", flat.pngNumber || "");
  appendFormField(fd, "pngMeterNumber", flat.pngMeterNumber || "");
  appendFormField(fd, "pngFixedRate", flat.pngFixedRate === "" || flat.pngFixedRate == null ? "" : (Number(flat.pngFixedRate) || 0));
  appendFormField(fd, "lastPngReading", flat.lastPngReading === "" || flat.lastPngReading == null ? "" : (Number(flat.lastPngReading) || 0));
  appendFormField(fd, "waterNumber", flat.waterNumber || "");
  appendFormField(fd, "waterMeterNumber", flat.waterMeterNumber || "");
  appendFormField(fd, "waterFixedRate", flat.waterFixedRate === "" || flat.waterFixedRate == null ? "" : (Number(flat.waterFixedRate) || 0));
  appendFormField(fd, "lastWaterReading", flat.lastWaterReading === "" || flat.lastWaterReading == null ? "" : (Number(flat.lastWaterReading) || 0));
  appendFormField(fd, "lastReadingMonth", flat.lastReadingMonth || "");
  appendFormField(fd, "assignedAtMs", Number(flat.assignedAtMs) || 0);
  appendFormField(fd, "balanceResetAtMs", Number(flat.balanceResetAtMs) || 0);
  appendFormField(fd, "shiftText", flat.shiftText || "");
  appendFormField(fd, "openingDue", Number(flat.openingDue ?? flat.carriedForwardDue) || 0);
  appendFormField(fd, "openingAdvance", Number(flat.openingAdvance ?? flat.carriedForwardAdvance) || 0);
  appendFormField(fd, "shiftedFromFlatId", flat.shiftedFromFlatId || "");
  appendFormField(fd, "shiftedFromFlatName", flat.shiftedFromFlatName || "");
  appendFormField(fd, "shiftedFromPropertyName", flat.shiftedFromPropertyName || "");
  appendFormField(fd, "shiftedToFlatId", flat.shiftedToFlatId || "");
  appendFormField(fd, "shiftedToFlatName", flat.shiftedToFlatName || "");
  appendFormField(fd, "shiftedToPropertyName", flat.shiftedToPropertyName || "");
  appendFormField(fd, "shiftedDate", flat.shiftedDate || "");
  appendFormField(fd, "shiftedFromDate", flat.shiftedFromDate || "");
  appendFormField(fd, "carriedForwardDue", Number(flat.openingDue ?? flat.carriedForwardDue) || 0);
  appendFormField(fd, "carriedForwardAdvance", Number(flat.openingAdvance ?? flat.carriedForwardAdvance) || 0);
  appendFormField(fd, "carriedForwardAmount", Number(flat.carriedForwardAmount) || 0);
  appendFormField(fd, "carriedForwardType", flat.carriedForwardType || "");
  if (flat.leaveReason !== undefined) {
    appendFormField(fd, "leaveReason", String(flat.leaveReason || "").trim());
  }
  const bhk = flat.bhk || {};
  appendFormField(fd, "bhkFlatLocation", bhk.flatLocation || "");
  appendFormField(fd, "bhkRooms", Number(bhk.rooms) || 0);
  appendFormField(fd, "bhkKitchen", Number(bhk.kitchen) || 0);
  appendFormField(fd, "bhkBathroom", Number(bhk.bathroom) || 0);
  appendFormField(fd, "bhkHall", Number(bhk.hall) || 0);
  const chk = flat.checklist || {};
  appendFormField(fd, "checklistCeilingFans", Number(chk.ceilingFans) || 0);
  appendFormField(fd, "checklistLedBulbs", Number(chk.ledBulbsTubes) || 0);
  appendFormField(fd, "checklistGeyserExhaust", Number(chk.geyserExhaust) || 0);
  appendFormField(fd, "checklistDoorKeys", Number(chk.doorKeysHanded) || 0);
  appendFormField(fd, "checklistSubMeterSeal", chk.subMeterSealStatus || "Not Applicable");
  appendFormField(fd, "checklistWallPaintAndTaps", chk.wallPaintAndTaps || "Fresh / Good Condition");
  appendFormField(fd, "checklistRemarks", chk.remarks || "");
  appendFormField(fd, "renterPhotoUrl", safeRemoteUrl(flat.renterPhotoUrl));
  appendFormField(fd, "aadhaarFrontUrl", safeRemoteUrl(flat.aadhaarFrontUrl));
  appendFormField(fd, "aadhaarBackUrl", safeRemoteUrl(flat.aadhaarBackUrl));
  const family = Array.isArray(flat.familyMembers) ? flat.familyMembers : [];
  appendFormField(fd, "family_count", family.length);
  family.forEach((fm, idx) => {
    appendFormField(fd, `family_${idx}_id`, fm.id || `fm_${flat.id}_${idx}`);
    appendFormField(fd, `family_${idx}_name`, fm.name || "");
    appendFormField(fd, `family_${idx}_relation`, fm.relation || "Family");
    appendFormField(fd, `family_${idx}_age`, fm.age || "");
    appendFormField(fd, `family_${idx}_mobile`, fm.mobile || "");
    appendFormField(fd, `family_${idx}_aadhaar`, fm.aadhaar || "");
  });
  appendFormFileBlob(fd, "renterPhoto", files.renterPhoto);
  appendFormFileBlob(fd, "aadhaarFront", files.aadhaarFront);
  appendFormFileBlob(fd, "aadhaarBack", files.aadhaarBack);
  return fd;
}

async function saveRenterLeaveReasonToAppsScript({ record, leaveReason, prop = null }) {
  const rec = record && typeof record === "object" ? record : {};
  const cleanReason = String(leaveReason || "").trim();
  const uid = String(rec.uniqueId || rec.renterId || "").trim();
  const flatId = String(rec.flatId || "").trim();
  const recordId = String(rec.id || "").trim();
  const isLiveSynthetic = recordId.startsWith("live_") || recordId.startsWith("active_");
  const isActiveRecord = isLiveSynthetic || String(rec.status || "").trim().toLowerCase() === "active";
  const persistedId =
    recordId && !isLiveSynthetic
      ? recordId
      : flatId && uid
      ? `hist_${flatId}_${uid}`
      : recordId || `hist_${Date.now()}`;

  const res = await callAppsScript("save_renter_leave_reason", {
    id: persistedId,
    recordId: persistedId,
    exactIdOnly: Boolean(recordId && !isLiveSynthetic),
    targetStatus: String(rec.status || ""),
    uniqueId: uid,
    renterId: uid,
    flatId,
    leaveReason: cleanReason,
    reason: cleanReason,
    updateFlat: isActiveRecord,
    record: {
      ...rec,
      id: persistedId,
      uniqueId: uid,
      renterId: uid,
      leaveReason: cleanReason,
    },
  });

  if (res.ok) return res;

  try {
    const fd = buildRenterFormData({
      flat: {
        ...rec,
        id: flatId || rec.id || "",
        renterStatus: rec.status || rec.renterStatus || "Left",
        leaveReason: cleanReason,
      },
      prop: prop || (rec.propertyName ? { id: rec.propertyId || "", name: rec.propertyName } : null),
      isNewAssignment: false,
      historyOnly: !(isLiveSynthetic || String(rec.status || "") === "Active"),
      recordId: persistedId,
    });
    await submitFormDataToAppsScript(fd);
    return { ok: true, fallbackFormData: true, error: res.error || "" };
  } catch {
    return res;
  }
}

async function saveFamilyMembersToAppsScript({ flat, prop = null, familyMembers = [], totalFamilyMembers = 1 }) {
  const f = flat && typeof flat === "object" ? flat : {};
  const flatId = String(f.id || "").trim();
  if (!flatId) {
    return { ok: false, error: "Missing flat ID for saving family members." };
  }
  const normalizedMembers = (Array.isArray(familyMembers) ? familyMembers : [])
    .filter((item) => item && String(item.name || "").trim() !== "")
    .map((item, idx) =>
      typeof normalizeFamilyMemberItem === "function"
        ? normalizeFamilyMemberItem(item, `fm_${flatId}_${idx}`)
        : {
            id: String(item.id || `fm_${flatId}_${idx}`),
            name: String(item.name || "").trim(),
            relation: String(item.relation || "").trim() || "Family",
            age: String(item.age || "").trim(),
            mobile: String(item.mobile || "").trim(),
            aadhaar: String(item.aadhaar || "").trim(),
          }
    );
  const resolvedTotal = Math.max(
    normalizedMembers.length + 1,
    Number(totalFamilyMembers) || 0,
    1
  );
  const uid = String(f.uniqueId || f.renterId || "").trim();

  const res = await callAppsScript("save_family_members", {
    flatId,
    uniqueId: uid,
    renterId: uid,
    renterName: String(f.renterName || "").trim(),
    familyMembers: normalizedMembers,
    totalFamilyMembers: resolvedTotal,
  });
  if (res.ok) return res;

  try {
    const nextFlatPayload = {
      ...f,
      id: flatId,
      familyMembers: normalizedMembers,
      totalFamilyMembers: resolvedTotal,
    };
    const renterFd = buildRenterFormData({
      flat: nextFlatPayload,
      prop: prop || (f.propertyName ? { id: f.propertyId || "", name: f.propertyName } : null),
      isNewAssignment: false,
    });
    await submitFormDataToAppsScript(renterFd);
    const flatFd = buildFlatFormData(nextFlatPayload);
    await submitFormDataToAppsScript(flatFd);
    return { ok: true, fallbackFormData: true, error: res.error || "" };
  } catch {
    return res;
  }
}

function buildRenterFormData({ flat, prop, archived = null, isNewAssignment = false, allowExistingUniqueId = false, syncAadhaarByUniqueId = false, historyOnly = false, recordId = "", files = {} }) {
  const fd = new FormData();
  const rawUid = String(flat.uniqueId || flat.renterId || "").trim();
  const uid = normalizeUniqueId(rawUid) || rawUid;
  appendFormField(fd, "formType", "Renter");
  appendFormField(fd, "folderId", GOOGLE_DRIVE_FOLDER_ID);
  appendFormField(fd, "isNewAssignment", isNewAssignment ? "true" : "false");
  if (allowExistingUniqueId) {
    appendFormField(fd, "allowExistingUniqueId", "true");
    appendFormField(fd, "isReactivation", "true");
  }
  if (syncAadhaarByUniqueId) {
    appendFormField(fd, "syncAadhaarByUniqueId", "true");
  }
  if (historyOnly) appendFormField(fd, "historyOnly", "true");
  const resolvedStayId = recordId || String(flat.activeHistoryId || flat.historyRecordId || "").trim();
  appendFormField(fd, "id", resolvedStayId || (uid ? `hist_${flat.id}_${uid}` : `renter_${flat.id}`));
  appendFormField(fd, "flatId", flat.id || "");
  appendFormField(fd, "flatName", flat.flatName || "");
  appendFormField(fd, "propertyId", flat.propertyId || prop?.id || "");
  appendFormField(fd, "propertyName", prop?.name || "");
  appendFormField(fd, "renterName", flat.renterName || "");
  appendFormField(fd, "uniqueId", uid);
  appendFormField(fd, "renterId", uid);
  appendFormField(fd, "mobileNumber", formatIndianPhoneForStorage(flat.mobileNumber || ""));
  appendFormField(fd, "altMobileNumber", formatIndianPhoneForStorage(flat.altMobileNumber || ""));
  appendFormField(fd, "aadhaarNumber", formatAadhaarNumber(flat.aadhaarNumber || ""));
  appendFormField(fd, "address", flat.address || "");
  appendFormField(fd, "joinDate", flat.joinDate || "");
  appendFormField(fd, "endDate", flat.endDate || "");
  appendFormField(fd, "shiftText", flat.shiftText || "");
  appendFormField(fd, "openingDue", Number(flat.openingDue ?? flat.carriedForwardDue) || 0);
  appendFormField(fd, "openingAdvance", Number(flat.openingAdvance ?? flat.carriedForwardAdvance) || 0);
  appendFormField(fd, "due", Number(flat.due ?? flat.openingDue ?? flat.carriedForwardDue) || 0);
  appendFormField(fd, "advance", Number(flat.advance ?? flat.openingAdvance ?? flat.carriedForwardAdvance) || 0);
  appendFormField(fd, "shiftedFromFlatId", flat.shiftedFromFlatId || "");
  appendFormField(fd, "shiftedFromFlatName", flat.shiftedFromFlatName || "");
  appendFormField(fd, "shiftedFromPropertyName", flat.shiftedFromPropertyName || "");
  appendFormField(fd, "shiftedToFlatId", flat.shiftedToFlatId || "");
  appendFormField(fd, "shiftedToFlatName", flat.shiftedToFlatName || "");
  appendFormField(fd, "shiftedToPropertyName", flat.shiftedToPropertyName || "");
  appendFormField(fd, "shiftedDate", flat.shiftedDate || "");
  appendFormField(fd, "shiftedFromDate", flat.shiftedFromDate || "");
  appendFormField(fd, "carriedForwardDue", Number(flat.openingDue ?? flat.carriedForwardDue) || 0);
  appendFormField(fd, "carriedForwardAdvance", Number(flat.openingAdvance ?? flat.carriedForwardAdvance) || 0);
  appendFormField(fd, "carriedForwardAmount", Number(flat.carriedForwardAmount) || 0);
  appendFormField(fd, "carriedForwardType", flat.carriedForwardType || "");
  appendFormField(fd, "rentPaymentMode", flat.rentPaymentMode || "Advance");
  appendFormField(fd, "totalFamilyMembers", Number(flat.totalFamilyMembers) || 1);
  appendFormField(fd, "renterStatus", flat.status || flat.renterStatus || "Active");
  appendFormField(fd, "status", flat.status || flat.renterStatus || "Active");
  appendFormField(fd, "rentAmount", flat.rentAmount === "" || flat.rentAmount == null ? "" : (Number(flat.rentAmount) || 0));
  appendFormField(fd, "electricityFixedRate", flat.electricityFixedRate === "" || flat.electricityFixedRate == null ? "" : (Number(flat.electricityFixedRate) || 0));
  appendFormField(fd, "pngFixedRate", flat.pngFixedRate === "" || flat.pngFixedRate == null ? "" : (Number(flat.pngFixedRate) || 0));
  appendFormField(fd, "waterFixedRate", flat.waterFixedRate === "" || flat.waterFixedRate == null ? "" : (Number(flat.waterFixedRate) || 0));
  appendFormField(fd, "electricityMeterNumber", flat.electricityMeterNumber || "");
  appendFormField(fd, "pngMeterNumber", flat.pngMeterNumber || "");
  appendFormField(fd, "waterMeterNumber", flat.waterMeterNumber || "");
  if (flat.leaveReason !== undefined) {
    appendFormField(fd, "leaveReason", String(flat.leaveReason || "").trim());
  }
  appendFormField(fd, "renterPhotoUrl", safeRemoteUrl(flat.renterPhotoUrl));
  appendFormField(fd, "aadhaarFrontUrl", safeRemoteUrl(flat.aadhaarFrontUrl));
  appendFormField(fd, "aadhaarBackUrl", safeRemoteUrl(flat.aadhaarBackUrl));
  const family = Array.isArray(flat.familyMembers) ? flat.familyMembers : [];
  appendFormField(fd, "family_count", family.length);
  appendFormField(fd, "familyMembersJson", JSON.stringify(family.map((fm, idx) => ({
    id: fm.id || `fm_${flat.id}_${idx}`,
    name: fm.name || "",
    relation: fm.relation || "Family",
    age: fm.age || "",
    mobile: formatIndianPhoneForStorage(fm.mobile || ""),
    aadhaar: fm.aadhaar || "",
  }))));
  family.forEach((fm, idx) => {
    appendFormField(fd, `family_${idx}_id`, fm.id || `fm_${flat.id}_${idx}`);
    appendFormField(fd, `family_${idx}_name`, fm.name || "");
    appendFormField(fd, `family_${idx}_relation`, fm.relation || "Family");
    appendFormField(fd, `family_${idx}_age`, fm.age || "");
    appendFormField(fd, `family_${idx}_mobile`, formatIndianPhoneForStorage(fm.mobile || ""));
    appendFormField(fd, `family_${idx}_aadhaar`, fm.aadhaar || "");
  });
  if (archived && archived.renterName) {
    appendFormField(fd, "archivedId", archived.id || `hist_${Date.now()}`);
    appendFormField(fd, "archivedUniqueId", archived.uniqueId || archived.renterId || "");
    appendFormField(fd, "archivedRenterName", archived.renterName || "");
    appendFormField(fd, "archivedMobileNumber", formatIndianPhoneForStorage(archived.mobileNumber || ""));
    appendFormField(fd, "archivedAltMobileNumber", formatIndianPhoneForStorage(archived.altMobileNumber || ""));
    appendFormField(fd, "archivedAadhaarNumber", archived.aadhaarNumber || "");
    appendFormField(fd, "archivedAddress", archived.address || "");
    appendFormField(fd, "archivedJoinDate", archived.joinDate || "");
    appendFormField(fd, "archivedEndDate", archived.endDate || getISTDateString());
    appendFormField(fd, "archivedRentPaymentMode", archived.rentPaymentMode || "Advance");
    appendFormField(fd, "archivedTotalFamilyMembers", Number(archived.totalFamilyMembers) || 1);
    const archFamily = Array.isArray(archived.familyMembers) ? archived.familyMembers : [];
    appendFormField(fd, "archivedFamilyMembersJson", JSON.stringify(archFamily.map((fm, idx) => ({
      id: fm.id || `fm_arch_${idx}`,
      name: fm.name || "",
      relation: fm.relation || "Family",
      age: fm.age || "",
      mobile: formatIndianPhoneForStorage(fm.mobile || ""),
      aadhaar: fm.aadhaar || "",
    }))));
    appendFormField(fd, "archivedRentAmount", Number(archived.rentAmount) || 0);
    appendFormField(fd, "archivedRenterPhotoUrl", safeRemoteUrl(archived.renterPhotoUrl));
    appendFormField(fd, "archivedAadhaarFrontUrl", safeRemoteUrl(archived.aadhaarFrontUrl));
    appendFormField(fd, "archivedAadhaarBackUrl", safeRemoteUrl(archived.aadhaarBackUrl));
    if (archived.leaveReason !== undefined) {
      appendFormField(fd, "archivedLeaveReason", String(archived.leaveReason || "").trim());
    }
  }
  return fd;
}

function buildBillFormData({ bill, flat = null, files = {}, isEdit = false, changedFields = null, installmentsChanged = false }) {
  const fd = new FormData();
  appendFormField(fd, "formType", "Bills");
  appendFormField(fd, "folderId", GOOGLE_DRIVE_FOLDER_ID);
  if (isEdit) {
    appendFormField(fd, "allowEdit", "true");
    appendFormField(fd, "isEdit", "true");
    appendFormField(fd, "directRowUpdate", "true");
  }
  appendFormField(fd, "id", sanitizeBillScalarForSheet(bill.id));
  appendFormField(fd, "flatId", sanitizeBillScalarForSheet(bill.flatId || ""));
  if (isEdit && changedFields && typeof changedFields === "object") {
    for (const [colKey, colVal] of Object.entries(changedFields)) {
      if (isForbiddenSnapshotOrJsonKey(colKey)) continue;
      const normKey = String(colKey).toLowerCase().replace(/[^a-z0-9]/g, "");
      if (normKey === "id" || normKey === "locked" || normKey === "updatedat") continue;
      const cleanScalar = sanitizeBillScalarForSheet(colVal);
      appendFormField(fd, colKey, cleanScalar);
    }
    if (installmentsChanged) {
      appendFormField(fd, "installmentsChanged", "true");
      const insts = Array.isArray(bill.installments) ? bill.installments : [];
      appendFormField(fd, "installment_count", insts.length);
      insts.forEach((inst, idx) => {
        appendFormField(fd, `installment_${idx}_id`, sanitizeBillScalarForSheet(inst.id || `inst_${bill.id}_${idx}`));
        appendFormField(fd, `installment_${idx}_amount`, Number(inst.amount) || 0);
        appendFormField(fd, `installment_${idx}_mode`, sanitizeBillScalarForSheet(inst.mode || "UPI"));
        appendFormField(fd, `installment_${idx}_date`, sanitizeBillScalarForSheet(inst.date || ""));
        appendFormField(fd, `installment_${idx}_note`, sanitizeBillScalarForSheet(inst.note || ""));
      });
    }
    return fd;
  }
  appendFormField(fd, "propertyId", sanitizeBillScalarForSheet(bill.propertyId || ""));
  appendFormField(fd, "propertyName", sanitizeBillScalarForSheet(bill.propertyName || ""));
  appendFormField(fd, "flatName", sanitizeBillScalarForSheet(bill.flatName || ""));
  appendFormField(fd, "renterId", sanitizeBillScalarForSheet(bill.renterId || ""));
  appendFormField(fd, "renterName", sanitizeBillScalarForSheet(bill.renterName || ""));
  appendFormField(fd, "billingMonth", sanitizeBillScalarForSheet(bill.billingMonth || ""));
  appendFormField(fd, "billingMonthKey", sanitizeBillScalarForSheet(bill.billingMonthKey || ""));
  appendFormField(fd, "billingDate", sanitizeBillScalarForSheet(bill.billingDate || ""));
  appendFormField(fd, "baseRent", Number(bill.baseRent) || 0);
  const elec = bill.electricity || {};
  appendFormField(fd, "elecPrev", Number(elec.prevReading) || 0);
  appendFormField(fd, "elecCurr", Number(elec.currentReading) || 0);
  appendFormField(fd, "elecUnits", Number(elec.units) || 0);
  appendFormField(fd, "elecRate", Number(elec.ratePerUnit) || 0);
  appendFormField(fd, "elecAdd", Number(elec.additionalCharge) || 0);
  appendFormField(fd, "elecCharge", Number(elec.charge) || 0);
  appendFormField(fd, "elecPhotoUrl", safeRemoteUrl(elec.photoUrl));
  appendFormField(fd, "elecPhotoDriveLink", safeRemoteUrl(elec.driveLink || elec.photoUrl));
  const png = bill.pngGas || {};
  appendFormField(fd, "pngPrev", Number(png.prevReading) || 0);
  appendFormField(fd, "pngCurr", Number(png.currentReading) || 0);
  appendFormField(fd, "pngUnits", Number(png.units) || 0);
  appendFormField(fd, "pngRate", Number(png.ratePerUnit) || 0);
  appendFormField(fd, "pngAdd", Number(png.additionalCharge) || 0);
  appendFormField(fd, "pngCharge", Number(png.charge) || 0);
  appendFormField(fd, "pngPhotoUrl", safeRemoteUrl(png.photoUrl));
  appendFormField(fd, "pngPhotoDriveLink", safeRemoteUrl(png.driveLink || png.photoUrl));
  const water = bill.water || {};
  appendFormField(fd, "waterPrev", Number(water.prevReading) || 0);
  appendFormField(fd, "waterCurr", Number(water.currentReading) || 0);
  appendFormField(fd, "waterUnits", Number(water.units) || 0);
  appendFormField(fd, "waterRate", Number(water.ratePerUnit) || 0);
  appendFormField(fd, "waterAdd", Number(water.additionalCharge) || 0);
  appendFormField(fd, "waterCharge", Number(water.charge) || 0);
  appendFormField(fd, "waterPhotoUrl", safeRemoteUrl(water.photoUrl));
  appendFormField(fd, "waterPhotoDriveLink", safeRemoteUrl(water.driveLink || water.photoUrl));
  appendFormField(fd, "paymentProofUrl", safeRemoteUrl(bill.paymentProofUrl));
  appendFormField(fd, "paymentProofDriveLink", safeRemoteUrl(bill.paymentProofDriveLink || bill.paymentProofUrl));
  appendFormField(fd, "customChargeName", sanitizeBillScalarForSheet(bill.customChargeName || ""));
  appendFormField(fd, "customChargeType", sanitizeBillScalarForSheet(bill.customChargeType || "add"));
  appendFormField(fd, "customChargeAmount", Number(bill.customChargeAmount) || 0);
  appendFormField(fd, "lateFeeAmount", Number(bill.lateFeeAmount) || 0);
  appendFormField(fd, "netAdditional", Number(bill.netAdditional) || 0);
  appendFormField(fd, "carryForwardType", sanitizeBillScalarForSheet(bill.carryForwardType || "pending_due"));
  appendFormField(fd, "carryForwardAmount", Number(bill.carryForwardAmount) || 0);
  appendFormField(fd, "grandTotalBilled", Number(bill.grandTotalBilled) || 0);
  appendFormField(fd, "totalAmountPaid", Number(bill.totalAmountPaid) || 0);
  appendFormField(fd, "closingBalance", Number(bill.closingBalance) || 0);
  appendFormField(fd, "status", sanitizeBillScalarForSheet(bill.status || "Due"));
  appendFormField(fd, "paymentMode", sanitizeBillScalarForSheet(bill.paymentMode || ""));
  appendFormField(fd, "paymentDate", sanitizeBillScalarForSheet(bill.paymentDate || ""));
  appendFormField(fd, "notes", sanitizeBillScalarForSheet(bill.notes || ""));
  appendFormField(fd, "upiId", sanitizeBillScalarForSheet(bill.upiId || ""));
  appendFormField(fd, "upiDisplayName", sanitizeBillScalarForSheet(bill.upiDisplayName || ""));
  appendFormField(fd, "ownerPhone", sanitizeBillScalarForSheet(bill.ownerPhone || ""));
  appendFormField(fd, "createdAtMs", Number(bill.createdAtMs) || Date.now());
  appendFormField(fd, "locked", "true");
  if (!isEdit) {
    appendFormField(fd, "electricityFixedRate", Number(flat?.electricityFixedRate ?? elec.ratePerUnit) || 0);
    appendFormField(fd, "pngFixedRate", Number(flat?.pngFixedRate ?? png.ratePerUnit) || 0);
    appendFormField(fd, "waterFixedRate", Number(flat?.waterFixedRate ?? water.ratePerUnit) || 0);
  }
  const insts = Array.isArray(bill.installments) ? bill.installments : [];
  appendFormField(fd, "installment_count", insts.length);
  insts.forEach((inst, idx) => {
    appendFormField(fd, `installment_${idx}_id`, sanitizeBillScalarForSheet(inst.id || `inst_${bill.id}_${idx}`));
    appendFormField(fd, `installment_${idx}_amount`, Number(inst.amount) || 0);
    appendFormField(fd, `installment_${idx}_mode`, sanitizeBillScalarForSheet(inst.mode || "UPI"));
    appendFormField(fd, `installment_${idx}_date`, sanitizeBillScalarForSheet(inst.date || ""));
    appendFormField(fd, `installment_${idx}_note`, sanitizeBillScalarForSheet(inst.note || ""));
  });
  return fd;
}

function extractBillSheetColumnsMap(bill) {
  const b = stripBillSnapshotFields(bill || {});
  const elec = b.electricity || {};
  const png = b.pngGas || {};
  const water = b.water || {};
  const cols = {
    Property_ID: sanitizeBillScalarForSheet(b.propertyId || ""),
    Property_Name: sanitizeBillScalarForSheet(b.propertyName || ""),
    Flat_ID: sanitizeBillScalarForSheet(b.flatId || ""),
    Flat_Name: sanitizeBillScalarForSheet(b.flatName || ""),
    "Unique ID": sanitizeBillScalarForSheet(b.renterId || b.uniqueId || ""),
    Renter_Name: sanitizeBillScalarForSheet(b.renterName || ""),
    Billing_Month: sanitizeBillScalarForSheet(b.billingMonth || ""),
    Month_Key: sanitizeBillScalarForSheet(b.billingMonthKey || ""),
    Billing_Date: sanitizeBillScalarForSheet(b.billingDate || ""),
    Base_Rent: Number(b.baseRent) || 0,
    Elec_Prev_Reading: Number(elec.prevReading) || 0,
    Elec_Current_Reading: Number(elec.currentReading) || 0,
    Elec_Units: Number(elec.units) || 0,
    Elec_Rate: Number(elec.ratePerUnit) || 0,
    Elec_Additional: Number(elec.additionalCharge) || 0,
    Elec_Charge: Number(elec.charge) || 0,
    Elec_Photo_URL: safeRemoteUrl(elec.photoUrl),
    Elec_Photo_Drive_Link: safeRemoteUrl(elec.driveLink || elec.photoUrl),
    PNG_Prev_Reading: Number(png.prevReading) || 0,
    PNG_Current_Reading: Number(png.currentReading) || 0,
    PNG_Units: Number(png.units) || 0,
    PNG_Rate: Number(png.ratePerUnit) || 0,
    PNG_Additional: Number(png.additionalCharge) || 0,
    PNG_Charge: Number(png.charge) || 0,
    PNG_Photo_URL: safeRemoteUrl(png.photoUrl),
    PNG_Photo_Drive_Link: safeRemoteUrl(png.driveLink || png.photoUrl),
    Water_Prev_Reading: Number(water.prevReading) || 0,
    Water_Current_Reading: Number(water.currentReading) || 0,
    Water_Units: Number(water.units) || 0,
    Water_Rate: Number(water.ratePerUnit) || 0,
    Water_Additional: Number(water.additionalCharge) || 0,
    Water_Charge: Number(water.charge) || 0,
    Water_Photo_URL: safeRemoteUrl(water.photoUrl),
    Water_Photo_Drive_Link: safeRemoteUrl(water.driveLink || water.photoUrl),
    Custom_Charge_Name: sanitizeBillScalarForSheet(b.customChargeName || ""),
    Custom_Charge_Type: sanitizeBillScalarForSheet(b.customChargeType || "add"),
    Custom_Charge_Amount: Number(b.customChargeAmount) || 0,
    Late_Fee_Amount: Number(b.lateFeeAmount) || 0,
    Net_Additional: Number(b.netAdditional) || 0,
    Carry_Forward_Type: sanitizeBillScalarForSheet(b.carryForwardType || "pending_due"),
    Carry_Forward_Amount: Number(b.carryForwardAmount) || 0,
    Grand_Total: Number(b.grandTotalBilled) || 0,
    Amount_Paid: Number(b.totalAmountPaid) || 0,
    Closing_Balance: Number(b.closingBalance) || 0,
    Status: sanitizeBillScalarForSheet(b.status || "Due"),
    Payment_Mode: sanitizeBillScalarForSheet(b.paymentMode || ""),
    Payment_Date: sanitizeBillScalarForSheet(b.paymentDate || ""),
    Payment_Proof_URL: safeRemoteUrl(b.paymentProofUrl),
    Payment_Proof_Drive_Link: safeRemoteUrl(b.paymentProofDriveLink || b.paymentProofUrl),
    Notes: sanitizeBillScalarForSheet(b.notes || ""),
    UPI_ID: sanitizeBillScalarForSheet(b.upiId || ""),
    UPI_Display_Name: sanitizeBillScalarForSheet(b.upiDisplayName || ""),
    Owner_Phone: sanitizeBillScalarForSheet(b.ownerPhone || ""),
    Created_At_Ms: Number(b.createdAtMs) || 0,
  };
  if (b.electricityFixedRate !== undefined && b.electricityFixedRate !== null && b.electricityFixedRate !== "") {
    cols.electricityFixedRate = Number(b.electricityFixedRate) || 0;
  }
  if (b.pngFixedRate !== undefined && b.pngFixedRate !== null && b.pngFixedRate !== "") {
    cols.pngFixedRate = Number(b.pngFixedRate) || 0;
  }
  if (b.waterFixedRate !== undefined && b.waterFixedRate !== null && b.waterFixedRate !== "") {
    cols.waterFixedRate = Number(b.waterFixedRate) || 0;
  }
  return cols;
}

function areBillInstallmentsEqual(prevInsts, nextInsts) {
  const a = Array.isArray(prevInsts) ? prevInsts : [];
  const b = Array.isArray(nextInsts) ? nextInsts : [];
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] || {};
    const y = b[i] || {};
    if (
      String(x.id || "") !== String(y.id || "") ||
      (Number(x.amount) || 0) !== (Number(y.amount) || 0) ||
      String(x.mode || "UPI") !== String(y.mode || "UPI") ||
      String(x.date || "") !== String(y.date || "") ||
      String(x.note || "") !== String(y.note || "")
    ) {
      return false;
    }
  }
  return true;
}

function buildBillColumnPatch(originalBill, updatedBill) {
  const origCols = extractBillSheetColumnsMap(originalBill);
  const nextCols = extractBillSheetColumnsMap(updatedBill);
  const changedFields = {};
  const changedColumns = [];
  for (const colName of Object.keys(nextCols)) {
    if (isForbiddenSnapshotOrJsonKey(colName)) continue;
    const prevVal = origCols[colName];
    const nextVal = sanitizeBillScalarForSheet(nextCols[colName]);
    const same =
      typeof prevVal === "number" && typeof nextVal === "number"
        ? Math.abs(prevVal - nextVal) < 1e-9
        : String(prevVal ?? "").trim() === String(nextVal ?? "").trim();
    if (!same) {
      changedFields[colName] = nextVal;
      changedColumns.push(colName);
    }
  }
  const installmentsChanged = !areBillInstallmentsEqual(originalBill?.installments, updatedBill?.installments);
  return { changedFields, changedColumns, installmentsChanged };
}

async function persistEditedBillToAppsScript(originalBill, mergedBillRaw) {
  const cleanOrig = getImmutableReceiptData(originalBill);
  const cleanUpdated = createImmutableBillSnapshot({ ...mergedBillRaw, id: originalBill.id, locked: true });
  const patch = buildBillColumnPatch(cleanOrig, cleanUpdated);
  const payload = {
    id: String(originalBill.id),
    billId: String(originalBill.id),
    allowEdit: true,
    isEdit: true,
    directRowUpdate: true,
    flatId: cleanUpdated.flatId || "",
    changedFields: patch.changedFields,
    changedColumns: patch.changedColumns,
    installmentsChanged: patch.installmentsChanged,
    bill: cleanUpdated,
  };
  if (patch.installmentsChanged) {
    payload.installments = Array.isArray(cleanUpdated.installments) ? cleanUpdated.installments : [];
  }
  const directRes = await callAppsScript("save_bill", payload);
  if (directRes.ok) {
    return {
      ok: true,
      bill: cleanUpdated,
      mode: directRes.mode || "direct_row_update",
      updatedColumns: Array.isArray(directRes.updatedColumns) ? directRes.updatedColumns : patch.changedColumns,
    };
  }
  await submitFormDataToAppsScript(
    buildBillFormData({
      bill: cleanUpdated,
      isEdit: true,
      changedFields: patch.changedFields,
      installmentsChanged: patch.installmentsChanged,
    })
  );
  return {
    ok: true,
    bill: cleanUpdated,
    mode: "form_fallback",
    updatedColumns: patch.changedColumns,
  };
}

function stripExtension(name) {
  return String(name || "").replace(/\.[a-z0-9]{2,5}$/i, "");
}

function normalizeTokenText(raw) {
  return stripExtension(raw).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function digitsOnly(raw) {
  return String(raw || "").replace(/\D/g, "");
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasDelimitedPhrase(haystack, needle) {
  const cleanNeedle = normalizeTokenText(needle);
  if (!cleanNeedle) return false;
  const cleanHaystack = normalizeTokenText(haystack);
  if (!cleanHaystack) return false;
  const rx = new RegExp(`(^|\\s)${escapeRegExp(cleanNeedle)}(\\s|$)`, "i");
  return rx.test(cleanHaystack);
}

function classifyRenterDocumentSlot(file) {
  const explicitCategory = String(file.category || "").trim().toLowerCase();
  if (explicitCategory === "aadhaarfront" || explicitCategory === "aadhaar_front") return "aadhaarFront";
  if (explicitCategory === "aadhaarback" || explicitCategory === "aadhaar_back") return "aadhaarBack";
  if (explicitCategory === "renterphoto" || explicitCategory === "renter_photo") return "renterPhoto";
  const combined = [file.category, file.label, file.folderName, stripExtension(file.fileName)]
    .filter(Boolean)
    .join(" ");
  if (METER_OR_BILL_EXCLUSION_PATTERN.test(combined)) return null;
  for (const rx of AADHAAR_BACK_PATTERNS) if (rx.test(combined)) return "aadhaarBack";
  for (const rx of AADHAAR_FRONT_PATTERNS) if (rx.test(combined)) return "aadhaarFront";
  for (const rx of RENTER_PHOTO_PATTERNS) if (rx.test(combined)) return "renterPhoto";
  return null;
}

function isSupportedDocumentFile(file) {
  const url = String(file.directUrl || file.fileUrl || "").trim();
  if (!url) return false;
  const mime = String(file.mimeType || "").toLowerCase();
  if (!mime) return true;
  if (mime.startsWith("image/") || mime === "application/pdf") return true;
  return /\.(jpg|jpeg|png|webp|gif|heic|pdf)$/i.test(file.fileName || "");
}

function matchDriveFileToFlat(file, flats, renterHistory = []) {
  if (!flats.length) return null;
  const explicitFlatId = String(file.flatId || "").trim();
  if (explicitFlatId) {
    const byId = flats.find((f) => f.id === explicitFlatId);
    if (byId) return byId;
  }
  const searchText = [file.label, file.folderName, stripExtension(file.fileName)]
    .filter(Boolean)
    .join(" ");
  const normalizedSearch = normalizeTokenText(searchText);
  const searchTokens = new Set(normalizedSearch.split(/\s+/).filter(Boolean));
  const searchDigits = digitsOnly(searchText);
  for (const flat of flats) {
    const candidates = [flat.uniqueId, flat.renterId].map((v) => String(v || "").trim()).filter(Boolean);
    for (const idCandidate of candidates) {
      const normId = normalizeTokenText(idCandidate);
      const digitId = digitsOnly(idCandidate);
      if (normId && (searchTokens.has(normId) || hasDelimitedPhrase(searchText, idCandidate))) return flat;
      if (digitId && digitId.length >= 3 && searchTokens.has(digitId)) return flat;
    }
  }
  for (const hist of renterHistory) {
    const candidates = [hist.uniqueId, hist.renterId].map((v) => String(v || "").trim()).filter(Boolean);
    for (const idCandidate of candidates) {
      const normId = normalizeTokenText(idCandidate);
      const digitId = digitsOnly(idCandidate);
      const matched =
        (normId && (searchTokens.has(normId) || hasDelimitedPhrase(searchText, idCandidate))) ||
        (digitId && digitId.length >= 3 && searchTokens.has(digitId));
      if (matched) {
        const flat = flats.find((f) => f.id === hist.flatId);
        if (flat) return flat;
      }
    }
  }
  if (searchDigits.length >= 12) {
    for (const flat of flats) {
      const aadhaarDigits = digitsOnly(flat.aadhaarNumber);
      if (aadhaarDigits.length === 12 && searchDigits.includes(aadhaarDigits)) return flat;
    }
  }
  const flatsBySpecificity = [...flats].sort(
    (a, b) => normalizeTokenText(b.flatName).length - normalizeTokenText(a.flatName).length
  );
  for (const flat of flatsBySpecificity) {
    const flatLabel = String(flat.flatName || "").trim();
    if (!flatLabel) continue;
    if (hasDelimitedPhrase(searchText, flatLabel)) return flat;
    const stripped = normalizeTokenText(flatLabel).replace(/^flat\s+/, "").trim();
    if (stripped && stripped.length >= 2 && searchTokens.has(stripped)) return flat;
  }
  for (const flat of flats) {
    const renterName = String(flat.renterName || "").trim();
    if (renterName.length >= 3 && hasDelimitedPhrase(searchText, renterName)) return flat;
  }
  return null;
}

function slotToFlatUrlField(slot) {
  if (slot === "aadhaarFront") return "aadhaarFrontUrl";
  if (slot === "aadhaarBack") return "aadhaarBackUrl";
  return "renterPhotoUrl";
}

function computeRenterDocumentUpdates(files, flats, renterHistory = [], processedFileIds) {
  const ordered = [...files]
    .filter(isSupportedDocumentFile)
    .sort(
      (a, b) =>
        Math.max(a.updatedTimeMs || 0, a.createdTimeMs || 0) -
        Math.max(b.updatedTimeMs || 0, b.createdTimeMs || 0)
    );
  const latestPerFlat = new Map();
  let unmatchedCount = 0;
  for (const file of ordered) {
    if (processedFileIds && processedFileIds.has(file.fileId)) continue;
    const slot = classifyRenterDocumentSlot(file);
    if (!slot) {
      unmatchedCount += 1;
      continue;
    }
    const flat = matchDriveFileToFlat(file, flats, renterHistory);
    if (!flat) {
      unmatchedCount += 1;
      continue;
    }
    let entry = latestPerFlat.get(flat.id);
    if (!entry) {
      entry = { flat, slots: new Map() };
      latestPerFlat.set(flat.id, entry);
    }
    entry.slots.set(slot, file);
  }
  const updates = [];
  const matchedFileIds = [];
  for (const { flat, slots } of latestPerFlat.values()) {
    const changes = {};
    const driveFileIds = {};
    const matchedSlots = [];
    const matchedFiles = [];
    for (const [slot, file] of slots.entries()) {
      const targetUrl = String(file.directUrl || file.fileUrl || "").trim();
      if (!targetUrl) continue;
      const field = slotToFlatUrlField(slot);
      matchedFileIds.push(file.fileId);
      if (flat[field] !== targetUrl) {
        changes[field] = targetUrl;
        driveFileIds[slot] = file.fileId;
        matchedSlots.push(slot);
        matchedFiles.push(file);
      }
    }
    if (matchedSlots.length > 0) {
      const uid = String(flat.uniqueId || flat.renterId || "").trim();
      updates.push({
        flatId: flat.id,
        flatName: flat.flatName,
        propertyId: flat.propertyId,
        uniqueId: uid,
        renterId: flat.renterId || uid,
        renterName: flat.renterName || "",
        changes,
        driveFileIds,
        matchedSlots,
        matchedFiles,
      });
    }
  }
  return { updates, matchedFileIds, unmatchedCount };
}

function mergeFirestoreRenterDocsIntoFlats(flats, docs) {
  if (!flats.length || !docs.length) return { flats, changed: false };
  const byFlatId = new Map();
  const byUniqueId = new Map();
  for (const d of docs) {
    const uid = String(d.uniqueId || d.renterId || "").trim();
    if (uid) byUniqueId.set(uid, d);
    if (d.flatId) byFlatId.set(d.flatId, d);
  }
  let changed = false;
  const nextFlats = flats.map((flat) => {
    const cleanName = String(flat.renterName || "").trim();
    if (!cleanName || flat.renterStatus === "Left" || flat.renterStatus === "Vacant") {
      return flat;
    }
    const uid = String(flat.uniqueId || flat.renterId || "").trim();
    let matched = uid ? byUniqueId.get(uid) : undefined;
    if (!matched) {
      const byFlat = byFlatId.get(flat.id);
      if (byFlat) {
        const docUid = String(byFlat.uniqueId || byFlat.renterId || "").trim();
        const docName = String(byFlat.renterName || "").trim().toLowerCase();
        const uidOk = !uid || !docUid || docUid === uid;
        const nameOk = !docName || docName === cleanName.toLowerCase();
        if (uidOk && nameOk) matched = byFlat;
      }
    }
    if (!matched) return flat;
    const nextRenterPhoto = matched.renterPhotoUrl || flat.renterPhotoUrl;
    const nextFront = matched.aadhaarFrontUrl || flat.aadhaarFrontUrl;
    const nextBack = matched.aadhaarBackUrl || flat.aadhaarBackUrl;
    if (
      nextRenterPhoto === flat.renterPhotoUrl &&
      nextFront === flat.aadhaarFrontUrl &&
      nextBack === flat.aadhaarBackUrl
    ) {
      return flat;
    }
    changed = true;
    return {
      ...flat,
      renterPhotoUrl: nextRenterPhoto,
      aadhaarFrontUrl: nextFront,
      aadhaarBackUrl: nextBack,
    };
  });
  return { flats: changed ? nextFlats : flats, changed };
}

function mergeFirestoreRenterDocsIntoHistory(history, docs) {
  if (!history.length || !docs.length) return { history, changed: false };
  const byUniqueId = new Map();
  for (const d of docs) {
    const uid = String(d.uniqueId || d.renterId || "").trim();
    if (uid) byUniqueId.set(uid, d);
  }
  let changed = false;
  const nextHistory = history.map((h) => {
    const uid = String(h.uniqueId || h.renterId || "").trim();
    const matched = uid ? byUniqueId.get(uid) : undefined;
    if (!matched) return h;
    const nextRenterPhoto = matched.renterPhotoUrl || h.renterPhotoUrl || "";
    const nextFront = matched.aadhaarFrontUrl || h.aadhaarFrontUrl || "";
    const nextBack = matched.aadhaarBackUrl || h.aadhaarBackUrl || "";
    if (
      nextRenterPhoto === (h.renterPhotoUrl || "") &&
      nextFront === (h.aadhaarFrontUrl || "") &&
      nextBack === (h.aadhaarBackUrl || "")
    ) {
      return h;
    }
    changed = true;
    return {
      ...h,
      renterPhotoUrl: nextRenterPhoto,
      aadhaarFrontUrl: nextFront,
      aadhaarBackUrl: nextBack,
    };
  });
  return { history: changed ? nextHistory : history, changed };
}

async function listDriveFolderFiles(sinceMs = 0) {
  const res = await callAppsScript("list_drive_files", {
    folderId: GOOGLE_DRIVE_FOLDER_ID,
    sinceMs,
  });
  if (!res.ok) {
    return {
      ok: false,
      files: [],
      scannedAtMs: Date.now(),
      folderId: GOOGLE_DRIVE_FOLDER_ID,
      error: res.error || "Unable to scan linked documents right now.",
    };
  }
  const files = Array.isArray(res.data?.files) ? res.data.files : [];
  return {
    ok: true,
    files,
    scannedAtMs: Number(res.data?.scannedAtMs || Date.now()),
    folderId: String(res.data?.folderId || GOOGLE_DRIVE_FOLDER_ID),
  };
}

async function runDriveMonitorScan(manual = false) {
  if (state.driveMonitorScanning || !state.session) return;
  state.driveMonitorScanning = true;
  state.driveMonitorError = null;
  let shouldRender = Boolean(manual);
  if (manual && typeof renderApp === "function") renderApp();
  try {
    const scan = await listDriveFolderFiles(0);
    state.driveMonitorLastScanMs = scan.scannedAtMs;
    if (!scan.ok) {
      state.driveMonitorError = scan.error || "Document scan failed.";
      if (manual && typeof showToast === "function") showToast(state.driveMonitorError);
      if (state.settingsOpen && state.settingsTab === "driveMonitor") shouldRender = true;
      return;
    }
    const { updates, matchedFileIds } = computeRenterDocumentUpdates(
      scan.files,
      state.workspace.flats,
      state.workspace.renterHistory,
      state.processedDriveFileIds
    );
    for (const fid of matchedFileIds) state.processedDriveFileIds.add(fid);
    if (updates.length === 0) {
      if (manual && typeof showToast === "function") showToast("Documents checked — all renter documents are up to date.");
      if (state.settingsOpen && state.settingsTab === "driveMonitor") shouldRender = true;
      return;
    }
    let syncedSlotsTotal = 0;
    const updateMap = new Map(updates.map((u) => [u.flatId, u]));
    state.workspace = {
      ...state.workspace,
      flats: state.workspace.flats.map((f) => {
        const u = updateMap.get(f.id);
        return u ? { ...f, ...u.changes } : f;
      }),
      renterHistory: state.workspace.renterHistory.map((h) => {
        const u = updateMap.get(h.flatId);
        if (!u) return h;
        if (h.uniqueId && u.uniqueId && h.uniqueId !== u.uniqueId) return h;
        return { ...h, ...u.changes };
      }),
    };
    saveWorkspaceSessionCache(state.workspace);
    for (const u of updates) {
      syncedSlotsTotal += u.matchedSlots.length;
      const propName =
        state.workspace.properties.find((p) => p.id === u.propertyId)?.name || "";
      await syncRenterDocumentUrlsToFirestore(u, propName);
      const updatedFlat = state.workspace.flats.find((f) => f.id === u.flatId);
      if (updatedFlat) {
        callAppsScript("save_flat", { flat: updatedFlat });
      }
    }
    state.driveMonitorSyncedCount += syncedSlotsTotal;
    if (syncedSlotsTotal > 0) shouldRender = true;
    if (typeof showToast === "function") {
      showToast(
        `Auto-synced ${syncedSlotsTotal} document${syncedSlotsTotal === 1 ? "" : "s"} successfully.`
      );
    }
  } finally {
    state.driveMonitorScanning = false;
    if ((shouldRender || (state.settingsOpen && state.settingsTab === "driveMonitor")) && typeof renderApp === "function") {
      renderApp();
    }
  }
}

function getMediaDriveAccessToken() {
  const runtimeTok = typeof window !== "undefined" ? String(window.__KIRAYAHUB_DRIVE_TOKEN__ || "").trim() : "";
  if (runtimeTok) return runtimeTok;
  try {
    const stored = String(localStorage.getItem("kirayahub_drive_access_token") || "").trim();
    if (stored) return stored;
  } catch {}
  return String(MEDIA_DRIVE_CONFIG.accessToken || "").trim();
}

async function deleteMediaFileFromGoogleDriveDirect(fileId) {
  const cleanId = extractGoogleDriveFileId(fileId) || String(fileId || "").trim();
  if (!cleanId) return { ok: true, skipped: true };
  try {
    const scriptRes = await deletePhotoFromGoogleDrive({ fileId: cleanId });
    if (scriptRes.ok) return { ok: true, via: "apps_script", fileId: cleanId };
  } catch {}
  const token = getMediaDriveAccessToken();
  if (!token) {
    return { ok: true, skippedAuth: true, fileId: cleanId };
  }
  try {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(cleanId)}?supportsAllDrives=true`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    return { ok: res.ok || res.status === 404, status: res.status, fileId: cleanId };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Unable to delete photo", fileId: cleanId };
  }
}

async function downloadMediaVerificationImage(imageUrl, fileId, filenameBase = "KirayaHub_Meter_Photo") {
  const cleanUrl = String(imageUrl || "").trim() || buildDriveDirectImageUrl(fileId);
  if (!cleanUrl) {
    if (typeof showToast === "function") showToast("No image available to download.");
    return;
  }
  const safeName = String(filenameBase || "KirayaHub_Meter_Photo").replace(/[^a-zA-Z0-9_-]+/g, "_");
  const driveDownloadFallback = fileId
    ? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`
    : cleanUrl;
  try {
    let triggered = false;
    if (cleanUrl.startsWith("data:image/")) {
      const mimeMatch = /^data:image\/([a-zA-Z0-9+.-]+);/i.exec(cleanUrl);
      const rawExt = mimeMatch ? mimeMatch[1].toLowerCase() : "png";
      const ext = rawExt === "jpeg" ? "jpg" : rawExt.includes("svg") ? "svg" : rawExt;
      const a = document.createElement("a");
      a.href = cleanUrl;
      a.download = `${safeName}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      triggered = true;
    } else {
      try {
        const res = await fetch(cleanUrl, { mode: "cors" });
        if (res.ok) {
          const blob = await res.blob();
          const ext = blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg";
          const objUrl = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = objUrl;
          a.download = `${safeName}.${ext}`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
          triggered = true;
        }
      } catch {}
    }
    if (!triggered) {
      const a = document.createElement("a");
      a.href = driveDownloadFallback;
      a.download = `${safeName}.jpg`;
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    if (typeof showToast === "function") showToast("Photo download started.");
  } catch {
    if (typeof showToast === "function") showToast("Unable to download photo.");
  }
}

async function runMediaThreeMonthAutoCleanup(historyEntries) {
  const { kept, expiredToDelete } = enforceThreeMonthRetention(historyEntries, MEDIA_HISTORY_MAX_PER_CATEGORY);
  if (!expiredToDelete.length) return kept;
  const db = getFirebaseDb();
  for (const oldEntry of expiredToDelete) {
    if (!oldEntry?.id || mediaCleanupInFlight.has(oldEntry.id)) continue;
    mediaCleanupInFlight.add(oldEntry.id);
    try {
      if (oldEntry.fileId) {
        await deleteMediaFileFromGoogleDriveDirect(oldEntry.fileId).catch(() => {});
      }
      if (db) {
        await deleteDoc(doc(db, FIREBASE_COLLECTIONS.MEDIA_VERIFICATION_HISTORY, String(oldEntry.id))).catch(() => {});
      }
    } finally {
      mediaCleanupInFlight.delete(oldEntry.id);
    }
  }
  return kept;
}

async function runRenterFourMonthRollingCleanup(uniqueId, newMonthKey) {
  const ap = state.adminPanel;
  const plan = computeRenterThreeMonthDocPrune(
    uniqueId,
    newMonthKey,
    ap.mediaRenterDocs || [],
    ap.mediaHistoryPhotos || [],
    3
  );
  if (!plan.expiredMonths.length) return plan;
  const db = getFirebaseDb();
  for (const fid of plan.fileIdsToDelete) {
    await deleteMediaFileFromGoogleDriveDirect(fid).catch(() => {});
  }
  const expiredDocIds = new Set(plan.docsToClear.map((d) => d.id));
  ap.mediaRenterDocs = (ap.mediaRenterDocs || []).filter((d) => !expiredDocIds.has(d.id));
  const expiredHistIds = new Set(plan.historyToDelete.map((h) => h.id));
  ap.mediaHistoryPhotos = (ap.mediaHistoryPhotos || []).filter((h) => !expiredHistIds.has(h.id));
  if (db) {
    for (const d of plan.docsToClear) {
      await deleteDoc(doc(db, FIREBASE_COLLECTIONS.MEDIA_VERIFICATION_RENTERS, String(d.id))).catch(() => {});
    }
    for (const h of plan.historyToDelete) {
      await deleteDoc(doc(db, FIREBASE_COLLECTIONS.MEDIA_VERIFICATION_HISTORY, String(h.id))).catch(() => {});
    }
  }
  return plan;
}

async function runUtrThreeMonthProofAutoCleanup(payments) {
  const expired = findUtrProofsOlderThanThreeMonths(payments, getISTMonthKey());
  if (!expired.length) return payments;
  const clearedIds = new Set();
  for (const item of expired) {
    if (!item?.id || utrCleanupInFlight.has(item.id)) continue;
    utrCleanupInFlight.add(item.id);
    try {
      const proofInfo = resolveUtrProofImageUrl(item.proofFileId, item.proofUrl);
      if (proofInfo.fileId) {
        await deletePhotoFromGoogleDrive({ fileId: proofInfo.fileId, fileUrl: item.proofUrl || "" }).catch(() => {});
      }
      await callAppsScript("delete_utr_proof_only", {
        paymentId: item.id,
        proofFileId: proofInfo.fileId || "",
        proofUrl: item.proofUrl || "",
      }).catch(() => {});
      const cleanedItem = { ...item, proofUrl: "", proofFileId: "", proofAutoCleanedAt: getISTIsoTimestamp() };
      await saveFirebaseUtrPayment(cleanedItem).catch(() => {});
      clearedIds.add(item.id);
    } finally {
      utrCleanupInFlight.delete(item.id);
    }
  }
  if (!clearedIds.size) return payments;
  return (payments || []).map((p) => (clearedIds.has(p.id) ? { ...p, proofUrl: "", proofFileId: "" } : p));
}

async function loadAdminPanelSheetData(section = "all", silent = false) {
  const ap = state.adminPanel;
  const wasLoading = Boolean(ap.sheetLoading);
  const prevSnap =
    typeof serializeForChangeCheck === "function"
      ? serializeForChangeCheck({
          utrPayments: ap.utrPayments,
          contactSettings: ap.contactSettings,
          sheetError: ap.sheetError,
          sheetLoadedOnce: ap.sheetLoadedOnce,
        })
      : "";
  if (!silent) {
    ap.sheetLoading = true;
    if (typeof renderApp === "function") renderApp();
  }
  try {
    if (section === "all") {
      const res = await callAppsScript("get_admin_panel_data");
      if (res.ok && res.data && typeof res.data === "object") {
        const sheetUtrs = Array.isArray(res.data.utrPayments) ? res.data.utrPayments : [];
        ap.utrSheetRows = sheetUtrs;
        if (typeof khSessionCacheWrite === "function" && typeof KH_SESSION_CACHE_KEYS !== "undefined") {
          khSessionCacheWrite(KH_SESSION_CACHE_KEYS.UTR_SHEET, sheetUtrs);
        }
        ap.utrPayments = mergeUtrPaymentsSources(sheetUtrs, ap.utrFirebaseRows || []);
        runUtrThreeMonthProofAutoCleanup(ap.utrPayments).then((cleaned) => {
          if (cleaned !== ap.utrPayments) {
            ap.utrPayments = cleaned;
            if (typeof renderApp === "function") renderApp();
          }
        }).catch(() => {});
        const parsedContacts = extractContactSettingsArray(res.data);
        if (parsedContacts.length > 0 || ap.contactSettings.length === 0) {
          ap.contactSettings = parsedContacts;
          if (parsedContacts.length > 0) {
            saveLocalFallback(STORAGE_KEYS.LOCAL_CONTACT_SETTINGS, parsedContacts);
          }
        }
        ap.sheetLoadedOnce = true;
        ap.sheetError = "";
        syncContactDraftForScope(ap.contactScopeKey);
      } else if (!silent && res.error) {
        ap.sheetError = res.error;
      }
    } else if (section === "utr") {
      const res = await callAppsScript("get_utr_payments");
      if (res.ok && res.data) {
        const sheetUtrs = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data.utrPayments)
          ? res.data.utrPayments
          : [];
        ap.utrSheetRows = sheetUtrs;
        if (typeof khSessionCacheWrite === "function" && typeof KH_SESSION_CACHE_KEYS !== "undefined") {
          khSessionCacheWrite(KH_SESSION_CACHE_KEYS.UTR_SHEET, sheetUtrs);
        }
        ap.utrPayments = mergeUtrPaymentsSources(sheetUtrs, ap.utrFirebaseRows || []);
        runUtrThreeMonthProofAutoCleanup(ap.utrPayments).then((cleaned) => {
          if (cleaned !== ap.utrPayments) {
            ap.utrPayments = cleaned;
            if (typeof renderApp === "function") renderApp();
          }
        }).catch(() => {});
        ap.sheetError = "";
      } else if (res.error && typeof showToast === "function") {
        showToast(res.error);
      }
    } else if (section === "contact") {
      const res = await callAppsScript("get_contact_settings");
      if (res.ok && res.data) {
        const parsedContacts = extractContactSettingsArray(res.data);
        if (parsedContacts.length > 0 || ap.contactSettings.length === 0) {
          ap.contactSettings = parsedContacts;
          if (parsedContacts.length > 0) {
            saveLocalFallback(STORAGE_KEYS.LOCAL_CONTACT_SETTINGS, parsedContacts);
          }
        }
        syncContactDraftForScope(ap.contactScopeKey);
        ap.sheetError = "";
      } else if (!silent && res.error) {
        ap.sheetError = res.error;
      }
    }
  } finally {
    ap.sheetLoading = false;
    const changed =
      !silent ||
      wasLoading ||
      typeof hasSerializedDataChanged !== "function" ||
      hasSerializedDataChanged(prevSnap, {
        utrPayments: ap.utrPayments,
        contactSettings: ap.contactSettings,
        sheetError: ap.sheetError,
        sheetLoadedOnce: ap.sheetLoadedOnce,
      });
    if (changed && typeof renderApp === "function") renderApp();
  }
}

function applyLandFdDataToState(rawData) {
  if (!rawData || typeof rawData !== "object") return;
  const lfd = state.landFd;
  if (rawData.schemaVersion === "land_v2") {
    if (Array.isArray(rawData.landPlots)) lfd.plots = rawData.landPlots;
    if (Array.isArray(rawData.landReceipts)) lfd.receipts = rawData.landReceipts;
    if (Array.isArray(rawData.formerBataidars)) lfd.formerBataidars = rawData.formerBataidars;
    if (typeof saveLandRecordsV2Local === "function") {
      saveLandRecordsV2Local({
        plots: lfd.plots || [],
        receipts: lfd.receipts || [],
        formerBataidars: lfd.formerBataidars || [],
      });
    }
  }
  if (Array.isArray(rawData.fdPortfolio)) lfd.fdPortfolio = rawData.fdPortfolio;
  lfd.loadedOnce = true;
  lfd.error = "";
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

async function loadLandAndFdData(silent = false) {
  const lfd = state.landFd;
  const wasLoading = Boolean(lfd.loading);
  const prevSnap =
    typeof serializeForChangeCheck === "function"
      ? serializeForChangeCheck({
          plots: lfd.plots,
          receipts: lfd.receipts,
          formerBataidars: lfd.formerBataidars,
          fdPortfolio: lfd.fdPortfolio,
          loadedOnce: lfd.loadedOnce,
          error: lfd.error,
        })
      : "";
  if (!silent) {
    lfd.loading = true;
    if (typeof renderApp === "function") renderApp();
  }
  try {
    let res = await callAppsScript("get_land_fd_data");
    if ((!res.ok || !res.data) && /unsupported action/i.test(String(res.error || ""))) {
      try {
        const getRes = await fetch(`${GOOGLE_APPS_SCRIPT_URL}?action=get_land_fd_data`, { redirect: "follow" });
        const getJson = await getRes.json();
        if (getJson && getJson.ok !== false && getJson.data) {
          res = { ok: true, data: getJson.data };
        }
      } catch {}
    }
    if (res.ok && res.data && typeof res.data === "object") {
      applyLandFdDataToState(res.data);
    } else if (!silent) {
      lfd.error = res.error || "Unable to load Land & FD records. Please try again.";
    }
  } catch (err) {
    if (!silent) {
      lfd.error = err instanceof Error ? err.message : "Unable to load Land & FD records. Please try again.";
    }
  } finally {
    lfd.loading = false;
    const changed =
      !silent ||
      wasLoading ||
      typeof hasSerializedDataChanged !== "function" ||
      hasSerializedDataChanged(prevSnap, {
        plots: lfd.plots,
        receipts: lfd.receipts,
        formerBataidars: lfd.formerBataidars,
        fdPortfolio: lfd.fdPortfolio,
        loadedOnce: lfd.loadedOnce,
        error: lfd.error,
      });
    if (changed && typeof renderApp === "function") renderApp();
  }
}