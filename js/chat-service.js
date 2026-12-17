/* ============================================================================
 * KIRAYAHUB SITE 2 — PRIVATE LIVE CHAT (FIREBASE REAL-TIME ENGINE & WIDGET)
 * ========================================================================== */
"use strict";

function sanitizeChatKey(raw) {
  const cleaned = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || "unknown";
}

function resolveCanonicalAdminChatToken(accountOrSession, usersList = null) {
  if (!accountOrSession) return "unknown";
  const pool = Array.isArray(usersList) ? usersList : (Array.isArray(state.users) ? state.users : []);
  const matched = pool.find((u) => isSameUserAccount(accountOrSession, u));
  const src = matched || accountOrSession;
  const rawToken =
    src.uniqueId ||
    src.userId ||
    src.renterId ||
    accountOrSession.uniqueId ||
    accountOrSession.userId ||
    src.username ||
    accountOrSession.username ||
    src.id ||
    accountOrSession.id ||
    "admin";
  return sanitizeChatKey(rawToken);
}

function getAdminChatKeyAliases(accountOrSession, usersList = null) {
  if (!accountOrSession) return ["admin:unknown"];
  const pool = Array.isArray(usersList) ? usersList : (Array.isArray(state.users) ? state.users : []);
  const matched = pool.find((u) => isSameUserAccount(accountOrSession, u));
  const candidates = [
    resolveCanonicalAdminChatToken(accountOrSession, pool),
    matched?.uniqueId,
    matched?.userId,
    matched?.username,
    matched?.id,
    accountOrSession.uniqueId,
    accountOrSession.userId,
    accountOrSession.username,
    accountOrSession.id,
  ];
  const set = new Set();
  for (const c of candidates) {
    const cleaned = sanitizeChatKey(c);
    if (cleaned && cleaned !== "unknown") set.add(`admin:${cleaned}`);
  }
  if (set.size === 0) set.add("admin:unknown");
  return Array.from(set);
}

function getCurrentAdminChatKey(overrideSession = undefined, overrideUsers = null) {
  const s = overrideSession !== undefined ? overrideSession : state.session;
  if (!s) return "admin:unknown";
  return `admin:${resolveCanonicalAdminChatToken(s, overrideUsers)}`;
}

function getAdminChatParticipantKey(admin, usersList = null) {
  if (!admin) return "admin:unknown";
  return `admin:${resolveCanonicalAdminChatToken(admin, usersList)}`;
}

function isMessageFromCurrentAdmin(msg, currentAdminKey, currentSession = null, usersList = null) {
  if (!msg) return false;
  const s = currentSession || state.session;
  const aliases = new Set(getAdminChatKeyAliases(s, usersList));
  if (currentAdminKey) aliases.add(String(currentAdminKey).trim().toLowerCase());
  const msgKey = String(msg.senderKey || "").trim().toLowerCase();
  if (msgKey && aliases.has(msgKey)) return true;
  const msgSenderId = sanitizeChatKey(msg.senderId || "");
  if (msgSenderId && msgSenderId !== "unknown" && aliases.has(`admin:${msgSenderId}`)) return true;
  return false;
}

function getRenterChatParticipantKey(input) {
  const uid = String(input?.renterUniqueId || input?.uniqueId || "").trim();
  if (uid) return `renter:${sanitizeChatKey(uid)}`;
  return `renter:${sanitizeChatKey(input?.flatId || "flat")}__${sanitizeChatKey(input?.renterId || input?.renterName || "tenant")}`;
}

function buildAdminToRenterRoomId(input) {
  const uid = String(input?.renterUniqueId || input?.uniqueId || "").trim();
  if (uid) return `renter_${sanitizeChatKey(uid)}`;
  return `flat_${sanitizeChatKey(input?.flatId || "flat")}__renter_${sanitizeChatKey(input?.renterId || input?.renterName || "tenant")}`;
}

function buildAdminToAdminRoomId(adminA, adminB, usersList = null) {
  const keyA = resolveCanonicalAdminChatToken(adminA, usersList);
  const keyB = resolveCanonicalAdminChatToken(adminB, usersList);
  const [first, second] = [keyA, keyB].sort();
  return `admin_${first}__${second}`;
}

function getChatContactInitials(name) {
  const cleaned = String(name || "").trim();
  if (!cleaned) return "US";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return cleaned.slice(0, 2).toUpperCase();
}

function formatChatFlatDisplay(flatName) {
  const trimmed = String(flatName || "").trim();
  if (!trimmed) return "Flat";
  return /^flat\b/i.test(trimmed) ? trimmed : `Flat ${trimmed}`;
}

function formatChatRenterLocation(propertyName, flatName) {
  const parts = ["Renter"];
  const prop = String(propertyName || "").trim();
  const flat = String(flatName || "").trim();
  if (prop) parts.push(prop);
  if (flat) parts.push(formatChatFlatDisplay(flat));
  return parts.join(" • ");
}

function getPrivateChatRoomUnread(room, currentAdminKey, currentSession = null, usersList = null) {
  if (!room) return 0;
  const aliases = getAdminChatKeyAliases(currentSession || state.session, usersList);
  if (currentAdminKey && !aliases.includes(currentAdminKey)) aliases.unshift(currentAdminKey);
  if (room.roomType === "admin_renter") {
    for (const k of aliases) {
      const byP = room.unreadByParticipant && room.unreadByParticipant[k];
      if (typeof byP === "number" && byP >= 0) return byP;
    }
    return Math.max(0, Number(room.unreadCountByRole?.admin || 0));
  }
  for (const k of aliases) {
    const val = room.unreadByParticipant?.[k];
    if (typeof val === "number" && val > 0) return val;
  }
  return Math.max(0, Number(room.unreadByParticipant?.[currentAdminKey] || 0));
}

function formatChatDateDividerLabel(ms, nowMs = Date.now()) {
  const ts = Number(ms || 0);
  if (!ts) return "Today";
  const fmt = (t) => {
    const d = new Date(t + 5.5 * 3600000);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return { key: `${y}-${m}-${day}`, y, mIdx: d.getUTCMonth(), day };
  };
  const msgDate = fmt(ts);
  const todayDate = fmt(nowMs);
  const yestDate = fmt(nowMs - 86400000);
  if (msgDate.key === todayDate.key) return "Today";
  if (msgDate.key === yestDate.key) return "Yesterday";
  const shortMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${msgDate.day} ${shortMonths[msgDate.mIdx] || "Jan"} ${msgDate.y}`;
}

function groupChatMessagesByDate(messages, nowMs = Date.now()) {
  const groups = [];
  const byKey = new Map();
  for (const msg of messages || []) {
    const ts = Number(msg?.createdAtMs || nowMs);
    const d = new Date(ts + 5.5 * 3600000);
    const dateKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
    let grp = byKey.get(dateKey);
    if (!grp) {
      grp = { dateKey, label: formatChatDateDividerLabel(ts, nowMs), messages: [] };
      byKey.set(dateKey, grp);
      groups.push(grp);
    }
    grp.messages.push(msg);
  }
  return groups;
}

function slicePaginatedChatMessages(messages, limitCount = 40) {
  const list = Array.isArray(messages) ? messages : [];
  const safeLimit = Math.max(10, Number(limitCount) || 40);
  if (list.length <= safeLimit) {
    return { visible: list, hasMore: false, hiddenCount: 0 };
  }
  const hiddenCount = list.length - safeLimit;
  return { visible: list.slice(hiddenCount), hasMore: true, hiddenCount };
}

function isChatMessageReadByRecipient(msg, recipientKey, currentAdminKey) {
  const readBy = Array.isArray(msg?.readBy) ? msg.readBy.map((x) => String(x || "").trim().toLowerCase()).filter(Boolean) : [];
  if (!readBy.length) return false;
  const normRecip = String(recipientKey || "").trim().toLowerCase();
  const normSender = String(msg?.senderKey || currentAdminKey || "").trim().toLowerCase();
  const selfAliases = new Set(getAdminChatKeyAliases(state.session).map((x) => x.toLowerCase()));
  if (normSender) selfAliases.add(normSender);
  if (normRecip && readBy.includes(normRecip)) return true;
  return readBy.some((k) => k && !selfAliases.has(k));
}

function buildPrivateChatDirectory(overrideSources = null) {
  const flats = Array.isArray(overrideSources?.flats ?? state.workspace?.flats) ? (overrideSources?.flats ?? state.workspace?.flats) : [];
  const properties = Array.isArray(overrideSources?.properties ?? state.workspace?.properties) ? (overrideSources?.properties ?? state.workspace?.properties) : [];
  const users = Array.isArray(overrideSources?.users ?? state.users) ? (overrideSources?.users ?? state.users) : [];
  const currentAdmin = overrideSources?.session !== undefined ? overrideSources.session : state.session;
  const roomsMap = overrideSources?.roomsMap ?? state.privateChat.roomsMap ?? {};
  const propById = new Map(properties.map((p) => [p.id, p]));
  const flatById = new Map(flats.map((f) => [f.id, f]));
  const currentAdminKey = getCurrentAdminChatKey(currentAdmin, users);
  const currentAdminUsername = String(currentAdmin?.username || "").trim().toLowerCase();
  const currentAdminId = String(currentAdmin?.id || "").trim();
  const currentAdminUserId = String(currentAdmin?.userId || currentAdmin?.uniqueId || "").trim().toLowerCase();

  const contacts = [];
  const seenRoomIds = new Set();

  for (const user of users) {
    if (!user) continue;
    if (isUserAccountBlocked(user)) continue;
    const roleRaw = String(user.role || "").trim().toLowerCase();
    if (!["admin", "manager", "renter", "viewer"].includes(roleRaw)) continue;

    const uname = String(user.username || "").trim().toLowerCase();
    const uidRaw = String(user.uniqueId || user.userId || user.renterId || "").trim();
    const uidLower = uidRaw.toLowerCase();
    if (
      isSameUserAccount(currentAdmin, user) ||
      (currentAdminId && user.id === currentAdminId) ||
      (currentAdminUsername && uname && uname === currentAdminUsername) ||
      (currentAdminUserId && uidLower && uidLower === currentAdminUserId)
    ) {
      continue;
    }
    let name = String(user.name || uidRaw || "").trim();
    if (!name) continue;
    const officialUniqueId = uidRaw ? uidRaw.toUpperCase() : String(user.id || "").trim().toUpperCase();

    let roomId = "";
    let roomType = "admin_admin";
    let participantKey = "";
    let roleLabel = roleRaw === "renter" ? "Renter" : roleRaw === "manager" ? "Manager" : roleRaw === "viewer" ? "Viewer" : "Admin";
    let propertyId = String(user.propertyId || "").trim();
    let propertyName = "";
    let flatId = String(user.flatId || "").trim();
    let flatName = "";
    let scopeBadge = "";
    let locationLine = "";

    if (roleRaw === "renter") {
      let flatMatch = flatId ? flatById.get(flatId) || null : null;
      if (!flatMatch) {
        flatMatch = flats.find((f) => {
          const fUid = String(f?.uniqueId || f?.renterId || "").trim().toUpperCase();
          return fUid && fUid === officialUniqueId;
        }) || null;
      }
      if (!flatMatch) {
        flatMatch = flats.find((f) => {
          const st = String(f?.renterStatus || "Active").trim().toLowerCase();
          if (st === "vacant" || st === "left") return false;
          return normUtrStr(f?.renterName) === normUtrStr(name);
        }) || null;
      }
      if (flatMatch && String(flatMatch.renterName || "").trim()) {
        name = String(flatMatch.renterName).trim();
      }
      const firstActiveFlatTag = Array.isArray(user.activeFlats) && user.activeFlats.length > 0 ? user.activeFlats[0] : "";
      const parsedFromTag =
        firstActiveFlatTag && typeof parseScopeFromFlatTag === "function"
          ? parseScopeFromFlatTag(firstActiveFlatTag, user.assignedProperty || "", user.assignedFlat || "")
          : { assignedProperty: user.assignedProperty || "", assignedFlat: user.assignedFlat || "" };
      flatId = flatMatch?.id || flatId;
      flatName = String(flatMatch?.flatName || flatMatch?.name || user.assignedFlat || parsedFromTag.assignedFlat || "").trim();
      propertyId = flatMatch?.propertyId || propertyId;
      const propObj = propertyId ? propById.get(propertyId) : null;
      propertyName = String(propObj?.name || flatMatch?.propertyName || user.assignedProperty || parsedFromTag.assignedProperty || "").trim();
      roomType = "admin_renter";
      roomId = buildAdminToRenterRoomId({
        renterUniqueId: officialUniqueId,
        flatId,
        renterId: user.id,
        renterName: name,
      });
      const existingRenterRoom = roomsMap[roomId];
      if (!propertyName && existingRenterRoom?.propertyName) {
        propertyName = String(existingRenterRoom.propertyName).trim();
      }
      if (!flatName && existingRenterRoom?.flatName) {
        flatName = String(existingRenterRoom.flatName).trim();
      }
      if (flatName && !propertyName && /[-–]/.test(flatName) && typeof parseScopeFromFlatTag === "function") {
        const splitScope = parseScopeFromFlatTag(flatName, "", "");
        if (splitScope.assignedProperty && splitScope.assignedFlat) {
          propertyName = splitScope.assignedProperty;
          flatName = splitScope.assignedFlat;
        }
      }
      participantKey = getRenterChatParticipantKey({
        renterUniqueId: officialUniqueId,
        flatId,
        renterId: user.id,
        renterName: name,
      });
      scopeBadge = roleLabel;
      let cleanFlatName = flatName ? flatName.replace(/^flat\s+/i, "").trim() : "";
      if (propertyName && cleanFlatName) {
        const pLower = propertyName.toLowerCase();
        const fLower = cleanFlatName.toLowerCase();
        if (fLower.startsWith(`${pLower} -`) || fLower.startsWith(`${pLower} –`) || fLower.startsWith(`${pLower} `)) {
          cleanFlatName = cleanFlatName.slice(propertyName.length).replace(/^[\s\-–•]+/, "").replace(/^flat\s+/i, "").trim();
        }
      }
      locationLine = [propertyName, cleanFlatName].filter(Boolean).join(" ").trim();
    } else {
      const propObj = propertyId ? propById.get(propertyId) : null;
      propertyName = String(propObj?.name || user.assignedProperty || "").trim();
      roomType = "admin_admin";
      roomId = buildAdminToAdminRoomId(
        currentAdmin || { id: "self" },
        { ...user, userId: officialUniqueId },
        users
      );
      participantKey = getAdminChatParticipantKey({ ...user, userId: officialUniqueId }, users);
      scopeBadge = roleLabel;
      locationLine = "";
    }

    if (!roomId || seenRoomIds.has(roomId)) continue;
    seenRoomIds.add(roomId);
    const room = roomsMap[roomId];
    const hasVisibleLast = Boolean(room?.lastMessageText) && Number(room?.lastMessageAtMs || 0) > Number(room?.clearedAtMs || 0);
    const unreadCount = getPrivateChatRoomUnread(room, currentAdminKey, currentAdmin, users);

    contacts.push({
      id: `${roleRaw}_${user.id || officialUniqueId}`,
      participantKey,
      roomId,
      roomType,
      name,
      initials: getChatContactInitials(name),
      role: roleRaw,
      roleLabel,
      scopeBadge,
      uniqueId: officialUniqueId,
      statusBadges: [{ key: "active", label: "Active" }],
      statusTokens: `Active ${roleLabel} ${officialUniqueId}`,
      isLeft: false,
      isBlocked: false,
      hasUserId: true,
      propertyId,
      propertyName,
      flatId,
      flatName,
      renterId: roleRaw === "renter" ? user.id || "" : "",
      renterUniqueId: officialUniqueId,
      username: "",
      locationLine,
      previewText: hasVisibleLast ? String(room.lastMessageText) : `Tap to chat with ${name}...`,
      lastMessageAtMs: hasVisibleLast ? Number(room.lastMessageAtMs || 0) : 0,
      unreadCount,
      hasHistory: hasVisibleLast,
    });
  }

  contacts.sort((a, b) => {
    if (b.unreadCount !== a.unreadCount) return b.unreadCount - a.unreadCount;
    if (b.lastMessageAtMs !== a.lastMessageAtMs) return b.lastMessageAtMs - a.lastMessageAtMs;
    const order = { renter: 0, manager: 1, viewer: 2, admin: 3 };
    const rDiff = (order[a.role] ?? 9) - (order[b.role] ?? 9);
    if (rDiff !== 0) return rDiff;
    return a.name.localeCompare(b.name);
  });
  return contacts;
}

function filterPrivateChatContacts(contacts, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return contacts;
  return contacts.filter((c) => {
    const haystack = [c.name, c.roleLabel, c.role, c.scopeBadge || "", c.uniqueId || "", c.propertyName, c.flatName, c.locationLine, c.renterUniqueId]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

function extractChatImageUrlsFromText(rawText) {
  const text = String(rawText || "");
  if (!text) return [];
  const urlMatches = text.match(/https?:\/\/[^\s<>"')]+/gi) || [];
  const found = [];
  const seen = new Set();
  for (const match of urlMatches) {
    const clean = match.replace(/[.,;!?]+$/, "");
    if (!clean || seen.has(clean)) continue;
    const driveId = extractGoogleDriveFileId(clean);
    const looksLikeImage = /\.(?:png|jpe?g|webp|gif|bmp|avif)(?:[?#].*)?$/i.test(clean);
    if (driveId || isGoogleDriveLikeUrl(clean) || looksLikeImage) {
      seen.add(clean);
      found.push({ url: clean, fileId: driveId });
    }
  }
  return found;
}

function resolveChatMessageTimestampMs(data = {}) {
  const numFields = [data.createdAtMs, data.timestampMs, data.sentAtMs, data.updatedAtMs];
  for (const v of numFields) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
  }
  const tsFields = [data.createdAtServer, data.createdAt, data.sentAt, data.timestamp];
  for (const ts of tsFields) {
    if (!ts) continue;
    if (typeof ts === "object") {
      if (typeof ts.toMillis === "function") {
        const ms = ts.toMillis();
        if (Number.isFinite(ms) && ms > 0) return ms;
      }
      if (typeof ts.seconds === "number" && Number.isFinite(ts.seconds) && ts.seconds > 0) {
        return ts.seconds * 1000 + Math.floor((Number(ts.nanoseconds) || 0) / 1e6);
      }
    } else if (typeof ts === "number" && Number.isFinite(ts) && ts > 0) {
      return ts;
    } else if (typeof ts === "string") {
      const parsed = Date.parse(ts);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }
  const isoParsed = Date.parse(String(data.createdAtIso || ""));
  return Number.isFinite(isoParsed) && isoParsed > 0 ? isoParsed : 0;
}

function collectIncomingChatAttachments(data = {}, rawText = "") {
  const results = [];
  const seenKeys = new Set();
  const defaultName = String(
    data.attachmentName || data.fileName || data.imageName || data.photoName || ""
  ).trim();
  const defaultType = String(
    data.attachmentType || data.mimeType || data.contentType || data.fileType || ""
  ).trim();
  const driveFolder = String(data.driveFolder || "").trim();

  const addEntry = ({ rawUrl = "", fileId = "", name = "", type = "" } = {}) => {
    const trimmedUrl = String(rawUrl || "").trim();
    const cleanFid =
      extractGoogleDriveFileId(fileId) ||
      extractGoogleDriveFileId(trimmedUrl) ||
      (fileId && !/[/:.?=&\s]/.test(String(fileId).trim()) ? String(fileId).trim() : "");
    const candidates = buildDriveImageCandidateUrls(cleanFid, trimmedUrl);
    const primaryUrl = candidates[0] || trimmedUrl;
    if (!primaryUrl) return;
    const dedupeKey = cleanFid ? `drive:${cleanFid}` : `url:${primaryUrl}`;
    if (seenKeys.has(dedupeKey)) {
      const existing = results.find((r) => (cleanFid ? r.fileId === cleanFid : r.url === primaryUrl));
      if (existing && !existing.name && name) existing.name = name;
      if (existing && !existing.type && type) existing.type = type;
      return;
    }
    seenKeys.add(dedupeKey);
    results.push({
      url: primaryUrl,
      rawUrl: trimmedUrl || primaryUrl,
      fileId: cleanFid,
      fallbackUrls: candidates.slice(1),
      name: String(name || defaultName || "").trim(),
      type: String(type || defaultType || (cleanFid ? "image/*" : "")).trim(),
      driveFolder,
    });
  };

  const inspectUnknown = (val) => {
    if (!val) return;
    if (typeof val === "string") {
      const s = val.trim();
      if (s) addEntry({ rawUrl: s, fileId: extractGoogleDriveFileId(s) });
      return;
    }
    if (Array.isArray(val)) {
      for (const item of val) inspectUnknown(item);
      return;
    }
    if (typeof val === "object") {
      const objUrl =
        val.attachmentUrl ||
        val.directUrl ||
        val.imageUrl ||
        val.photoUrl ||
        val.mediaUrl ||
        val.driveLink ||
        val.driveUrl ||
        val.fileUrl ||
        val.url ||
        val.imgUrl ||
        val.thumbnailUrl ||
        "";
      const objFid =
        val.attachmentFileId ||
        val.driveFileId ||
        val.fileId ||
        val.imageFileId ||
        val.photoFileId ||
        val.id ||
        "";
      const objName = val.attachmentName || val.fileName || val.name || val.title || "";
      const objType = val.attachmentType || val.mimeType || val.contentType || val.type || "";
      if (objUrl || objFid) {
        addEntry({ rawUrl: objUrl, fileId: objFid, name: objName, type: objType });
      }
    }
  };

  const scalarUrlKeys = [
    "attachmentUrl",
    "imageUrl",
    "photoUrl",
    "mediaUrl",
    "directUrl",
    "driveUrl",
    "driveLink",
    "fileUrl",
    "imgUrl",
    "receiptUrl",
    "thumbnailUrl",
    "url",
  ];
  const scalarFileId = String(
    data.attachmentFileId ||
      data.driveFileId ||
      data.fileId ||
      data.imageFileId ||
      data.photoFileId ||
      data.mediaFileId ||
      ""
  ).trim();

  let foundScalarUrl = false;
  for (const key of scalarUrlKeys) {
    const val = String(data[key] || "").trim();
    if (val) {
      foundScalarUrl = true;
      addEntry({ rawUrl: val, fileId: scalarFileId });
    }
  }
  if (!foundScalarUrl && scalarFileId) {
    addEntry({ fileId: scalarFileId });
  }

  for (const objKey of ["attachment", "image", "photo", "media", "file"]) {
    if (data[objKey]) inspectUnknown(data[objKey]);
  }
  for (const listKey of ["attachments", "images", "imageUrls", "mediaUrls", "photos", "files"]) {
    if (Array.isArray(data[listKey])) inspectUnknown(data[listKey]);
  }

  if (results.length === 0 && rawText) {
    const embedded = extractChatImageUrlsFromText(rawText);
    for (const item of embedded) {
      addEntry({ rawUrl: item.url, fileId: item.fileId });
    }
  }
  return results;
}

function normalizePrivateChatMessage(docId, rawData = {}, fallbackRoomId = "") {
  const data = rawData && typeof rawData === "object" ? rawData : {};
  const text = String(data.text ?? data.message ?? data.body ?? data.caption ?? "");
  const attachments = collectIncomingChatAttachments(data, text);
  const primary = attachments[0] || null;
  const senderRole = String(data.senderRole || "admin").trim().toLowerCase() || "admin";
  const senderSite = String(
    data.senderSite ||
      data.sourceSite ||
      data.source ||
      data.originSite ||
      (senderRole === "renter" ? "site3_renter" : senderRole === "manager" || senderRole === "viewer" ? "site4_staff" : "site2_admin")
  ).trim();
  const attFallbackUrls = primary ? primary.fallbackUrls : [];
  return {
    id: String(docId || data.id || ""),
    roomId: String(data.roomId || fallbackRoomId || ""),
    text,
    attachmentUrl: primary ? primary.url : "",
    attachmentFileId: primary ? primary.fileId : "",
    attachmentFallbackUrls: attFallbackUrls,
    attachmentName: primary ? primary.name : String(data.attachmentName || data.fileName || "").trim(),
    attachmentType: primary ? primary.type : String(data.attachmentType || data.mimeType || "").trim(),
    attachments,
    senderId: String(data.senderId || ""),
    senderKey: String(data.senderKey || ""),
    senderName: String(data.senderName || (senderRole === "renter" ? "Renter" : "Admin")),
    senderRole,
    senderSite,
    sourceSite: senderSite,
    createdAtMs: resolveChatMessageTimestampMs(data),
    createdAtIso: String(data.createdAtIso || ""),
    readBy: Array.isArray(data.readBy) ? data.readBy : [],
    isBroadcast: Boolean(data.isBroadcast),
    ...(data._optimistic ? { _optimistic: true } : {}),
  };
}

function getVisiblePrivateChatMessages(roomId) {
  const raw = Array.isArray(state.privateChat.messagesByRoom[roomId])
    ? state.privateChat.messagesByRoom[roomId]
    : [];
  const clearedAtMs = Number(state.privateChat.roomsMap?.[roomId]?.clearedAtMs || 0);
  return raw
    .map((m) => normalizePrivateChatMessage(m?.id, m, roomId))
    .filter(
      (m) =>
        Number(m.createdAtMs || 0) > clearedAtMs &&
        (String(m.text || "").trim().length > 0 ||
          String(m.attachmentUrl || "").trim().length > 0 ||
          (Array.isArray(m.attachments) && m.attachments.length > 0))
    )
    .sort((a, b) => Number(a.createdAtMs || 0) - Number(b.createdAtMs || 0));
}

function clampPrivateChatPos(x, y, width, height) {
  const margin = 8;
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 800;
  const w = Math.min(width || 400, vw - margin * 2);
  const h = Math.min(height || 580, vh - margin * 2);
  const maxX = Math.max(margin, vw - w - margin);
  const maxY = Math.max(margin, vh - h - margin);
  return {
    x: Math.min(Math.max(margin, Math.round(x)), Math.round(maxX)),
    y: Math.min(Math.max(margin, Math.round(y)), Math.round(maxY)),
  };
}

function getPrivateChatTotalUnread() {
  const contacts = buildPrivateChatDirectory();
  return contacts.reduce((sum, c) => sum + Math.max(0, Number(c.unreadCount || 0)), 0);
}

function updateHeaderChatBadge() {
  const slots = document.querySelectorAll("[data-chat-badge-slot]");
  if (!slots.length) return;
  const unread = getPrivateChatTotalUnread();
  const html = unread > 0
    ? `<span class="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 border border-white text-[9px] font-bold text-white flex items-center justify-center shadow">${unread > 99 ? "99+" : unread}</span>`
    : "";
  slots.forEach((slot) => { slot.innerHTML = html; });
}

function persistPrivateChatLocalCache() {
  try {
    saveLocalFallback(STORAGE_KEYS.LOCAL_CHAT_ROOMS, state.privateChat.roomsMap || {});
    saveLocalFallback(STORAGE_KEYS.LOCAL_CHAT_MESSAGES, state.privateChat.messagesByRoom || {});
  } catch {}
}

function subscribeFirebasePrivateChatRooms() {
  const db = getFirebaseDb();
  if (!db) return null;
  try {
    return onSnapshot(
      collection(db, FIREBASE_COLLECTIONS.CHAT_ROOMS),
      (snap) => {
        const nextRooms = { ...(state.privateChat.roomsMap || {}) };
        snap.docs.forEach((d) => {
          const data = d.data() || {};
          const roomImgUrl = String(data.imageUrl || data.attachmentUrl || data.photoUrl || data.lastAttachmentUrl || "").trim();
          const roomFileId = String(data.driveFileId || data.attachmentFileId || extractGoogleDriveFileId(roomImgUrl) || "").trim();
          const rawLastText = String(data.lastMessageText || "");
          nextRooms[d.id] = {
            roomId: d.id,
            roomType: data.roomType === "admin_admin" ? "admin_admin" : "admin_renter",
            participants: Array.isArray(data.participants) ? data.participants : [],
            renterUniqueId: String(data.renterUniqueId || ""),
            renterId: String(data.renterId || ""),
            flatId: String(data.flatId || ""),
            flatName: String(data.flatName || ""),
            propertyId: String(data.propertyId || ""),
            propertyName: String(data.propertyName || ""),
            renterName: String(data.renterName || ""),
            lastMessageText: rawLastText || (roomImgUrl || roomFileId ? "📎 Photo" : ""),
            lastMessageSenderId: String(data.lastMessageSenderId || ""),
            lastMessageSenderKey: String(data.lastMessageSenderKey || ""),
            lastMessageSenderName: String(data.lastMessageSenderName || ""),
            lastMessageSenderRole: String(data.lastMessageSenderRole || ""),
            lastMessageAtMs: Number(data.lastMessageAtMs || 0),
            clearedAtMs: Number(data.clearedAtMs || 0),
            unreadByParticipant: data.unreadByParticipant && typeof data.unreadByParticipant === "object" ? data.unreadByParticipant : {},
            unreadCountByRole: data.unreadCountByRole && typeof data.unreadCountByRole === "object" ? data.unreadCountByRole : { admin: 0, renter: 0 },
            updatedAtMs: Number(data.updatedAtMs || 0),
            sourceSite: String(data.sourceSite || data.source || ""),
            imageUrl: roomImgUrl,
            driveFileId: roomFileId,
          };
        });
        state.privateChat.roomsMap = nextRooms;
        state.privateChat.firebaseConnected = true;
        persistPrivateChatLocalCache();
        updateHeaderChatBadge();
        if (state.privateChat.open) {
          renderPrivateChatWidget({ preserveFocus: true });
        }
      },
      () => {
        state.privateChat.firebaseConnected = false;
      }
    );
  } catch {
    return null;
  }
}

function unsubscribeActivePrivateChatMessages() {
  if (state.privateChat.unsubRoomMessages) {
    try {
      state.privateChat.unsubRoomMessages();
    } catch {}
    state.privateChat.unsubRoomMessages = null;
  }
}

function subscribeFirebasePrivateChatMessages(roomId) {
  unsubscribeActivePrivateChatMessages();
  if (!roomId) return null;
  const db = getFirebaseDb();
  if (!db) return null;
  try {
    const msgsCol = db.collection(FIREBASE_COLLECTIONS.CHAT_ROOMS).doc(roomId).collection("messages");
    state.privateChat.unsubRoomMessages = onSnapshot(
      msgsCol,
      (snap) => {
        const items = snap.docs
          .map((d) => normalizePrivateChatMessage(d.id, d.data() || {}, roomId))
          .sort((a, b) => Number(a.createdAtMs || 0) - Number(b.createdAtMs || 0));
        const existing = Array.isArray(state.privateChat.messagesByRoom[roomId]) ? state.privateChat.messagesByRoom[roomId] : [];
        const remoteIds = new Set(items.map((m) => m.id));
        const now = Date.now();
        const pendingOptimistic = existing.filter((m) => m._optimistic && !remoteIds.has(m.id) && now - Number(m.createdAtMs || 0) < 8000);
        state.privateChat.messagesByRoom[roomId] = [...items, ...pendingOptimistic].sort(
          (a, b) => Number(a.createdAtMs || 0) - Number(b.createdAtMs || 0)
        );
        state.privateChat.loadingRoom = false;
        persistPrivateChatLocalCache();
        if (state.privateChat.open && state.privateChat.activeRoomId === roomId) {
          const contact = state.privateChat.activeContactSnapshot;
          if (contact) markIncomingChatMessagesReadInFirestore(roomId, contact).catch(() => {});
          renderPrivateChatWidget({ preserveFocus: true, scrollFeedToBottom: true });
        }
      },
      () => {
        state.privateChat.loadingRoom = false;
      }
    );
    return state.privateChat.unsubRoomMessages;
  } catch {
    state.privateChat.loadingRoom = false;
    return null;
  }
}

async function markIncomingChatMessagesReadInFirestore(roomId, contact) {
  if (!roomId || !state.session) return;
  const currentAdminKey = getCurrentAdminChatKey();
  const selfAliases = new Set(getAdminChatKeyAliases(state.session));
  const msgs = Array.isArray(state.privateChat.messagesByRoom[roomId]) ? state.privateChat.messagesByRoom[roomId] : [];
  const toMark = msgs.filter((m) => {
    if (!m || !m.id || m._optimistic) return false;
    const isMine = contact?.roomType === "admin_renter"
      ? m.senderRole === "admin"
      : isMessageFromCurrentAdmin(m, currentAdminKey);
    if (isMine) return false;
    const rb = Array.isArray(m.readBy) ? m.readBy : [];
    return !rb.some((k) => selfAliases.has(String(k || "").trim().toLowerCase()));
  });
  if (!toMark.length) return;
  const db = getFirebaseDb();
  for (const m of toMark) {
    const nextReadBy = Array.from(new Set([...(Array.isArray(m.readBy) ? m.readBy : []), currentAdminKey]));
    m.readBy = nextReadBy;
    if (db) {
      setDoc(
        db.collection(FIREBASE_COLLECTIONS.CHAT_ROOMS).doc(roomId).collection("messages").doc(m.id),
        { readBy: nextReadBy, readAtMs: Date.now() },
        { merge: true }
      ).catch(() => {});
    }
  }
  persistPrivateChatLocalCache();
}

async function markPrivateChatRoomRead(contact) {
  if (!contact || !contact.roomId || !state.session) return;
  const roomId = contact.roomId;
  const currentAdminKey = getCurrentAdminChatKey();
  const selfAliases = getAdminChatKeyAliases(state.session);
  const prevRoom = state.privateChat.roomsMap[roomId] || {
    roomId,
    roomType: contact.roomType,
    unreadByParticipant: {},
    unreadCountByRole: { admin: 0, renter: 0 },
  };
  const nextUnreadByP = { ...(prevRoom.unreadByParticipant || {}), [currentAdminKey]: 0 };
  for (const aliasKey of selfAliases) {
    if (aliasKey in nextUnreadByP) nextUnreadByP[aliasKey] = 0;
  }
  const nextUnreadByRole = {
    ...(prevRoom.unreadCountByRole || { admin: 0, renter: 0 }),
    ...(contact.roomType === "admin_renter" ? { admin: 0 } : {}),
  };
  state.privateChat.roomsMap[roomId] = {
    ...prevRoom,
    unreadByParticipant: nextUnreadByP,
    unreadCountByRole: nextUnreadByRole,
  };
  await markIncomingChatMessagesReadInFirestore(roomId, contact);
  persistPrivateChatLocalCache();
  updateHeaderChatBadge();
  const db = getFirebaseDb();
  if (!db) return;
  try {
    await setDoc(
      doc(db, FIREBASE_COLLECTIONS.CHAT_ROOMS, roomId),
      {
        roomId,
        unreadByParticipant: nextUnreadByP,
        unreadCountByRole: nextUnreadByRole,
        updatedAtMs: Date.now(),
      },
      { merge: true }
    );
  } catch {}
}

async function openPrivateChatConversation(contactId) {
  const contacts = buildPrivateChatDirectory();
  const contact = contacts.find((c) => c.id === contactId);
  if (!contact) return;
  state.privateChat.activeContactId = contact.id;
  state.privateChat.activeRoomId = contact.roomId;
  state.privateChat.activeContactSnapshot = contact;
  state.privateChat.confirmClearOpen = false;
  state.privateChat.broadcastOpen = false;
  state.privateChat.messageLimit = 40;
  state.privateChat.draftText = "";
  state.privateChat.loadingRoom = !Array.isArray(state.privateChat.messagesByRoom[contact.roomId]);
  subscribeFirebasePrivateChatMessages(contact.roomId);
  markPrivateChatRoomRead(contact).catch(() => {});
  renderPrivateChatWidget({ scrollFeedToBottom: true, focusInput: true });
}

async function sendPrivateChatMessageToContact(contact, rawText, attachment = null, opts = {}) {
  const text = String(rawText || "").trim();
  if ((!text && !attachment?.url) || !state.session || !contact || !contact.roomId) return null;
  const roomId = contact.roomId;
  const nowMs = Date.now();
  const currentAdminKey = getCurrentAdminChatKey();
  const matchedSelf = (state.users || []).find((u) => isSameUserAccount(state.session, u));
  const adminName = String(matchedSelf?.name || state.session.name || state.session.username || "Admin").trim();
  const adminId = String(matchedSelf?.uniqueId || matchedSelf?.userId || state.session.userId || state.session.id || state.session.username || "admin").trim();
  const msgId = `msg_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;

  const msgPayload = {
    id: msgId,
    roomId,
    text,
    attachmentUrl: attachment?.url || "",
    attachmentFileId: attachment?.fileId || "",
    imageUrl: attachment?.url || "",
    driveFileId: attachment?.fileId || "",
    attachmentName: attachment?.fileName || "",
    attachmentType: attachment?.mimeType || "",
    senderId: adminId,
    senderKey: currentAdminKey,
    senderName: adminName,
    senderRole: "admin",
    senderSite: "site2_admin",
    recipientKey: contact.participantKey,
    recipientUniqueId: contact.uniqueId || contact.renterUniqueId || "",
    recipientName: contact.name,
    recipientRole: contact.role,
    recipientSite: contact.role === "renter" ? "site3_renter" : contact.role === "admin" ? "site2_admin" : "site4_staff",
    renterUniqueId: contact.renterUniqueId || contact.uniqueId || "",
    flatId: contact.flatId || "",
    flatName: contact.flatName || "",
    propertyId: contact.propertyId || "",
    propertyName: contact.propertyName || "",
    isBroadcast: Boolean(opts.isBroadcast),
    createdAtMs: nowMs,
    createdAtIso: getISTIsoTimestamp(nowMs),
    readBy: [currentAdminKey],
  };

  const prevMsgs = Array.isArray(state.privateChat.messagesByRoom[roomId])
    ? state.privateChat.messagesByRoom[roomId]
    : [];
  state.privateChat.messagesByRoom[roomId] = [...prevMsgs, { ...msgPayload, _optimistic: true }];

  const prevRoom = state.privateChat.roomsMap[roomId] || {};
  const prevUnreadByP = prevRoom.unreadByParticipant && typeof prevRoom.unreadByParticipant === "object"
    ? { ...prevRoom.unreadByParticipant }
    : {};
  prevUnreadByP[currentAdminKey] = 0;
  prevUnreadByP[contact.participantKey] = Number(prevUnreadByP[contact.participantKey] || 0) + 1;

  const prevUnreadByRole = prevRoom.unreadCountByRole && typeof prevRoom.unreadCountByRole === "object"
    ? { ...prevRoom.unreadCountByRole }
    : { admin: 0, renter: 0 };
  if (contact.roomType === "admin_renter") {
    prevUnreadByRole.admin = 0;
    prevUnreadByRole.renter = Number(prevUnreadByRole.renter || 0) + 1;
  }

  const previewSummary = text || (attachment?.fileName ? `📎 ${attachment.fileName}` : "📎 Photo / Receipt");
  const roomPayload = {
    roomId,
    roomType: contact.roomType,
    participants: [currentAdminKey, contact.participantKey],
    participantMeta: {
      [currentAdminKey]: {
        id: adminId,
        name: adminName,
        role: "admin",
        site: "site2_admin",
      },
      [contact.participantKey]: {
        id: contact.uniqueId || contact.renterUniqueId || contact.renterId || contact.username || contact.id,
        name: contact.name,
        role: contact.role,
        site: contact.role === "renter" ? "site3_renter" : contact.role === "admin" ? "site2_admin" : "site4_staff",
        flatId: contact.flatId || "",
        flatName: contact.flatName || "",
        propertyId: contact.propertyId || "",
        propertyName: contact.propertyName || "",
        renterUniqueId: contact.renterUniqueId || contact.uniqueId || "",
      },
    },
    renterUniqueId: contact.renterUniqueId || contact.uniqueId || "",
    renterId: contact.renterId || "",
    renterName: contact.role === "renter" ? contact.name : "",
    flatId: contact.flatId || "",
    flatName: contact.flatName || "",
    propertyId: contact.propertyId || "",
    propertyName: contact.propertyName || "",
    lastMessageText: previewSummary,
    lastMessageSenderId: adminId,
    lastMessageSenderKey: currentAdminKey,
    lastMessageSenderName: adminName,
    lastMessageSenderRole: "admin",
    lastMessageAtMs: nowMs,
    clearedAtMs: Number(prevRoom.clearedAtMs || 0),
    unreadByParticipant: prevUnreadByP,
    unreadCountByRole: prevUnreadByRole,
    updatedAt: getISTIsoTimestamp(nowMs),
    updatedAtMs: nowMs,
    source: "site2_admin",
  };

  state.privateChat.roomsMap[roomId] = roomPayload;
  persistPrivateChatLocalCache();
  updateHeaderChatBadge();

  const db = getFirebaseDb();
  if (db) {
    try {
      await Promise.all([
        setDoc(
          db.collection(FIREBASE_COLLECTIONS.CHAT_ROOMS).doc(roomId).collection("messages").doc(msgId),
          { ...msgPayload, createdAtServer: serverTimestamp() }
        ),
        setDoc(
          doc(db, FIREBASE_COLLECTIONS.CHAT_ROOMS, roomId),
          { ...roomPayload, updatedAtServer: serverTimestamp() },
          { merge: true }
        ),
      ]);
    } catch {}
  }
  return msgPayload;
}

async function sendPrivateChatMessage(rawText, attachment = null) {
  const contacts = buildPrivateChatDirectory();
  const contact =
    contacts.find((c) => c.id === state.privateChat.activeContactId) ||
    state.privateChat.activeContactSnapshot;
  if (!contact || !contact.roomId) return;
  state.privateChat.draftText = "";
  state.privateChat.confirmClearOpen = false;
  await sendPrivateChatMessageToContact(contact, rawText, attachment);
  renderPrivateChatWidget({ scrollFeedToBottom: true, focusInput: true });
}

async function deletePrivateChatMessageForEveryone(roomId, msgId) {
  if (!roomId || !msgId) return;
  const list = Array.isArray(state.privateChat.messagesByRoom[roomId]) ? state.privateChat.messagesByRoom[roomId] : [];
  const targetMsg = list.find((m) => m.id === msgId);
  const remaining = list.filter((m) => m.id !== msgId);
  state.privateChat.messagesByRoom[roomId] = remaining;
  const lastMsg = remaining[remaining.length - 1] || null;
  const prevRoom = state.privateChat.roomsMap[roomId] || { roomId };
  state.privateChat.roomsMap[roomId] = {
    ...prevRoom,
    lastMessageText: lastMsg ? (lastMsg.text || (lastMsg.attachmentName ? `📎 ${lastMsg.attachmentName}` : "📎 Photo")) : "",
    lastMessageAtMs: lastMsg ? Number(lastMsg.createdAtMs || 0) : 0,
    updatedAtMs: Date.now(),
  };
  persistPrivateChatLocalCache();
  renderPrivateChatWidget({ preserveFocus: true });
  if (targetMsg?.attachmentFileId || targetMsg?.attachmentUrl) {
    await deletePhotoFromGoogleDrive({
      fileId: targetMsg.attachmentFileId || "",
      fileUrl: targetMsg.attachmentUrl || "",
    }).catch(() => {});
  }
  const db = getFirebaseDb();
  if (db) {
    try {
      await deleteDoc(db.collection(FIREBASE_COLLECTIONS.CHAT_ROOMS).doc(roomId).collection("messages").doc(msgId));
      await setDoc(
        doc(db, FIREBASE_COLLECTIONS.CHAT_ROOMS, roomId),
        {
          lastMessageText: state.privateChat.roomsMap[roomId].lastMessageText,
          lastMessageAtMs: state.privateChat.roomsMap[roomId].lastMessageAtMs,
          updatedAtMs: Date.now(),
        },
        { merge: true }
      );
    } catch {}
  }
  if (typeof showToast === "function") showToast("Message deleted for everyone.");
}

async function broadcastPrivateChatNoticeToActiveRenters(rawText) {
  const text = String(rawText || "").trim();
  if (!text) return { count: 0 };
  const contacts = buildPrivateChatDirectory().filter((c) => c.role === "renter");
  if (!contacts.length) return { count: 0 };
  state.privateChat.broadcastSending = true;
  renderPrivateChatWidget();
  try {
    const taggedText = `📢 Broadcast Notice:\n${text}`;
    for (const renterContact of contacts) {
      await sendPrivateChatMessageToContact(renterContact, taggedText, null, { isBroadcast: true });
    }
    state.privateChat.broadcastOpen = false;
    state.privateChat.broadcastText = "";
    return { count: contacts.length };
  } finally {
    state.privateChat.broadcastSending = false;
    renderPrivateChatWidget();
  }
}

async function clearActivePrivateChatHistory() {
  const roomId = state.privateChat.activeRoomId;
  if (!roomId) return;
  const nowMs = Date.now();
  const prevRoom = state.privateChat.roomsMap[roomId] || { roomId };
  const prevMsgs = Array.isArray(state.privateChat.messagesByRoom[roomId]) ? state.privateChat.messagesByRoom[roomId] : [];
  state.privateChat.clearing = true;
  state.privateChat.confirmClearOpen = false;
  state.privateChat.messagesByRoom[roomId] = [];
  state.privateChat.roomsMap[roomId] = {
    ...prevRoom,
    lastMessageText: "",
    lastMessageAtMs: 0,
    clearedAtMs: nowMs,
    unreadByParticipant: {},
    unreadCountByRole: { admin: 0, renter: 0 },
    updatedAt: getISTIsoTimestamp(nowMs),
    updatedAtMs: nowMs,
  };
  persistPrivateChatLocalCache();
  updateHeaderChatBadge();
  renderPrivateChatWidget({ focusInput: true });

  for (const m of prevMsgs) {
    if (m?.attachmentFileId) {
      await deletePhotoFromGoogleDrive({ fileId: m.attachmentFileId, fileUrl: m.attachmentUrl || "" }).catch(() => {});
    }
  }
  const db = getFirebaseDb();
  if (db) {
    try {
      await setDoc(
        doc(db, FIREBASE_COLLECTIONS.CHAT_ROOMS, roomId),
        {
          roomId,
          lastMessageText: "",
          lastMessageAtMs: 0,
          clearedAtMs: nowMs,
          unreadByParticipant: {},
          unreadCountByRole: { admin: 0, renter: 0 },
          updatedAt: getISTIsoTimestamp(nowMs),
          updatedAtMs: nowMs,
          updatedAtServer: serverTimestamp(),
        },
        { merge: true }
      );
      const msgsSnap = await getDocs(db.collection(FIREBASE_COLLECTIONS.CHAT_ROOMS).doc(roomId).collection("messages"));
      if (msgsSnap && Array.isArray(msgsSnap.docs) && msgsSnap.docs.length > 0) {
        await Promise.allSettled(msgsSnap.docs.map((d) => deleteDoc(d.ref)));
      }
    } catch {}
  }
  state.privateChat.clearing = false;
  if (typeof showToast === "function") showToast("Private conversation cleared.");
}

function renderPrivateChatDirectoryListHtml(filteredContacts, totalCount, query) {
  if (filteredContacts.length === 0) {
    return `
      <div class="flex flex-col items-center justify-center text-center py-12 px-5">
        <div class="h-12 w-12 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 mb-3">
          ${iconHtml("users", "h-5 w-5")}
        </div>
        <p class="text-sm font-bold text-slate-800">${query ? "No matching active users" : "No active registered users"}</p>
        <p class="text-xs text-slate-500 mt-1">${query ? `No active user matches "${esc(query)}".` : "Active registered Renters, Managers, Viewers & Admins appear here."}</p>
      </div>`;
  }
  return filteredContacts
    .map((c) => {
      const isRenter = c.role === "renter";
      const isManager = c.role === "manager";
      const isViewer = c.role === "viewer";
      const avatarCls = isRenter
        ? "bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-sm"
        : isManager
        ? "bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm"
        : isViewer
        ? "bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-sm"
        : "bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm";
      const badgeCls = isRenter
        ? "bg-teal-50 text-teal-700 border border-teal-200"
        : isManager
        ? "bg-amber-50 text-amber-800 border border-amber-200"
        : isViewer
        ? "bg-violet-50 text-violet-700 border border-violet-200"
        : "bg-blue-50 text-blue-700 border border-blue-200";
      const timeLabel = c.lastMessageAtMs > 0 ? formatISTTime(c.lastMessageAtMs, false) : "";
      return `
        <button type="button" data-chat-open-contact="${esc(c.id)}" data-testid="chat-contact-${esc(c.id)}" class="kh-chat-contact-row w-full text-left rounded-xl p-3 flex items-center gap-3 transition cursor-pointer group">
          <div class="h-11 w-11 rounded-full ${avatarCls} flex items-center justify-center text-xs font-extrabold tracking-wide shrink-0">
            ${esc(c.initials)}
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                <span class="text-sm font-bold text-slate-900 truncate">${esc(c.name)}</span>
                <span data-testid="chat-scope-badge-${esc(c.id)}" class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold leading-none shrink-0 ${badgeCls}">${esc(c.roleLabel)}</span>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                ${timeLabel ? `<span class="text-[10px] font-medium text-slate-400">${esc(timeLabel)}</span>` : ""}
                ${c.unreadCount > 0 ? `<span data-testid="chat-unread-${esc(c.id)}" class="min-w-[18px] h-[18px] px-1 rounded-full bg-teal-600 text-[10px] font-bold text-white flex items-center justify-center">${c.unreadCount > 99 ? "99+" : c.unreadCount}</span>` : ""}
              </div>
            </div>
            ${isRenter && c.locationLine ? `<div data-testid="chat-location-${esc(c.id)}" class="text-[11px] font-mono font-medium text-slate-500 truncate mt-0.5">${esc(c.locationLine)}</div>` : ""}
            <div class="text-xs truncate mt-1 ${c.unreadCount > 0 ? "font-semibold text-slate-900" : c.hasHistory ? "text-slate-600" : "text-slate-400"}">${esc(c.previewText)}</div>
          </div>
          <span class="text-slate-400 group-hover:text-teal-600 transition shrink-0" aria-hidden="true">${iconHtml("chevron-right", "h-4 w-4")}</span>
        </button>`;
    })
    .join("");
}

function renderPrivateChatWidget(opts = {}) {
  const host = document.getElementById("kh-private-chat-host");
  if (!host) return;
  if (!state.session || !state.privateChat.open) {
    host.innerHTML = "";
    return;
  }

  const isDark = getResolvedTheme() === "dark";
  const activeEl = document.activeElement;
  const prevFocusId = activeEl && (activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement) ? activeEl.id : "";
  const prevSelStart = activeEl && (activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement) ? activeEl.selectionStart : null;
  const prevSelEnd = activeEl && (activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement) ? activeEl.selectionEnd : null;

  const defaultWidth = Math.min(410, Math.max(300, (window.innerWidth || 1280) - 16));
  const defaultHeight = Math.min(590, Math.max(420, (window.innerHeight || 800) - 24));
  if (!state.privateChat.pos) {
    const initX = (window.innerWidth || 1280) - defaultWidth - 20;
    const initY = 76;
    state.privateChat.pos = clampPrivateChatPos(initX, initY, defaultWidth, defaultHeight);
  } else {
    state.privateChat.pos = clampPrivateChatPos(
      state.privateChat.pos.x,
      state.privateChat.pos.y,
      defaultWidth,
      defaultHeight
    );
  }

  const pos = state.privateChat.pos;
  const allContacts = buildPrivateChatDirectory();
  const activeContact = state.privateChat.activeContactId
    ? allContacts.find((c) => c.id === state.privateChat.activeContactId) || state.privateChat.activeContactSnapshot
    : null;
  if (activeContact && activeContact.roomId) {
    state.privateChat.activeContactSnapshot = activeContact;
    if (state.privateChat.activeRoomId !== activeContact.roomId) {
      state.privateChat.activeRoomId = activeContact.roomId;
      subscribeFirebasePrivateChatMessages(activeContact.roomId);
    } else if (!state.privateChat.unsubRoomMessages) {
      subscribeFirebasePrivateChatMessages(activeContact.roomId);
    }
  }

  let screenBodyHtml = "";
  if (!activeContact) {
    const filtered = filterPrivateChatContacts(allContacts, state.privateChat.searchQuery);
    const renterCount = allContacts.filter((c) => c.role === "renter").length;
    const staffCount = allContacts.filter((c) => c.role === "manager" || c.role === "viewer").length;
    const adminCount = allContacts.filter((c) => c.role === "admin").length;
    screenBodyHtml = `
      <div class="p-3 border-b shrink-0 space-y-2.5 ${isDark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"}">
        <div class="relative flex items-center">
          <span class="absolute left-3 text-slate-400 pointer-events-none">${iconHtml("search", "h-4 w-4")}</span>
          <input id="kh-chat-search-input" data-testid="chat-search-input" type="text" value="${esc(state.privateChat.searchQuery)}" placeholder="Search by Name, Flat, or Unique ID..." aria-label="Search active users by Name, Flat, or Unique ID" autocomplete="off" class="kh-chat-search-input w-full h-10 rounded-xl pl-9 pr-8 text-xs sm:text-[13px] outline-none transition" />
          <button id="kh-chat-search-clear-btn" type="button" data-chat-action="clear-search" aria-label="Clear search" class="${state.privateChat.searchQuery ? "" : "hidden "}absolute right-2 h-6 w-6 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 flex items-center justify-center cursor-pointer">${iconHtml("x", "h-3.5 w-3.5")}</button>
        </div>
        <div class="flex items-center justify-between gap-2 px-0.5">
          <div id="kh-chat-dir-summary" class="text-[11px] font-semibold text-slate-500 truncate">
            <span>${filtered.length} Active</span> · <span>${renterCount} Renters • ${staffCount} Staff • ${adminCount} Admins</span>
          </div>
          <button type="button" data-chat-action="toggle-broadcast" data-testid="chat-broadcast-toggle-btn" class="h-7 px-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer transition">
            ${iconHtml("megaphone", "h-3 w-3")}
            <span>Broadcast Notice</span>
          </button>
        </div>
        ${
          state.privateChat.broadcastOpen
            ? `<div data-testid="chat-broadcast-composer" class="rounded-xl border p-2.5 space-y-2 ${isDark ? "bg-slate-800 border-slate-700" : "bg-orange-50 border-orange-200"}">
                <div class="flex items-center justify-between text-[11px] font-extrabold ${isDark ? "text-orange-300" : "text-orange-900"}">
                  <span>Send Announcement to All ${renterCount} Active Renters</span>
                  <button type="button" data-chat-action="toggle-broadcast" class="text-xs opacity-70 hover:opacity-100 cursor-pointer">✕</button>
                </div>
                <textarea id="kh-chat-broadcast-input" rows="2" placeholder="Write a notice to send into every active renter's chat..." data-testid="chat-broadcast-input" class="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none resize-none ${isDark ? "bg-slate-900 border-slate-700 text-slate-100" : "bg-white border-orange-200 text-slate-900"}">${esc(state.privateChat.broadcastText || "")}</textarea>
                <div class="flex justify-end">
                  <button type="button" ${state.privateChat.broadcastSending || renterCount === 0 ? "disabled" : ""} data-chat-action="send-broadcast" data-testid="chat-broadcast-send-btn" class="h-8 px-3 rounded-lg bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer">
                    ${iconHtml(state.privateChat.broadcastSending ? "loader-2" : "send", `h-3 w-3 ${state.privateChat.broadcastSending ? "animate-spin" : ""}`)}
                    <span>${state.privateChat.broadcastSending ? "Sending..." : `Send to ${renterCount} Renters`}</span>
                  </button>
                </div>
              </div>`
            : ""
        }
      </div>
      <div id="kh-chat-directory-list" data-testid="chat-directory-list" class="flex-1 overflow-y-auto p-3 space-y-2 ${isDark ? "bg-slate-950" : "bg-slate-50/80"}">
        ${renderPrivateChatDirectoryListHtml(filtered, allContacts.length, state.privateChat.searchQuery)}
      </div>`;
  } else {
    const visibleMessages = getVisiblePrivateChatMessages(activeContact.roomId);
    const paged = slicePaginatedChatMessages(visibleMessages, state.privateChat.messageLimit || 40);
    const dateGroups = groupChatMessagesByDate(paged.visible);
    const currentAdminKey = getCurrentAdminChatKey();
    const isRenterChat = activeContact.role === "renter";
    const messagesHtml =
      paged.visible.length === 0
        ? `
          <div class="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-6 py-8" data-testid="chat-empty-state">
            <div class="h-14 w-14 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600 shadow-sm mb-3.5">
              ${iconHtml("lock", "h-6 w-6")}
            </div>
            <p class="text-sm font-extrabold text-slate-900">Private 1-on-1 Conversation</p>
            <p class="text-xs text-slate-500 mt-1.5 max-w-[240px] leading-relaxed">Send a text message or attach a photo/receipt below.</p>
          </div>`
        : `${
            paged.hasMore
              ? `<div class="flex justify-center pb-2">
                  <button type="button" data-chat-action="load-older" data-testid="chat-load-older-btn" class="h-7 px-3 rounded-full border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${isDark ? "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700" : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"}">
                    ${iconHtml("chevron-up", "h-3 w-3")}
                    <span>Load older messages (${paged.hiddenCount} more)</span>
                  </button>
                </div>`
              : ""
          }${dateGroups
            .map(
              (grp) => `
                <div class="flex justify-center my-2" data-testid="chat-date-divider">
                  <span class="rounded-full px-3 py-0.5 text-[10px] font-extrabold border ${isDark ? "bg-slate-800 border-slate-700 text-slate-300" : "bg-white border-slate-200 text-slate-600"} shadow-2xs">${esc(grp.label)}</span>
                </div>
                ${grp.messages
                  .map((msg) => {
                    const isSentBySelf = isMessageFromCurrentAdmin(msg, currentAdminKey);
                    const isMine = activeContact.roomType === "admin_renter"
                      ? msg.senderRole === "admin"
                      : isSentBySelf;
                    const timeText = formatISTTime(msg.createdAtMs || Date.now(), false);
                    const senderLabel = isMine
                      ? isSentBySelf
                        ? "You"
                        : msg.senderName || "Admin"
                      : msg.senderName || activeContact.name;
                    const isRead = isMine && isChatMessageReadByRecipient(msg, activeContact.participantKey, currentAdminKey);
                    const msgAttachments = Array.isArray(msg.attachments) && msg.attachments.length > 0
                      ? msg.attachments
                      : msg.attachmentUrl
                      ? [{
                          url: msg.attachmentUrl,
                          fileId: msg.attachmentFileId || extractGoogleDriveFileId(msg.attachmentUrl) || "",
                          fallbackUrls: Array.isArray(msg.attachmentFallbackUrls) && msg.attachmentFallbackUrls.length > 0
                            ? msg.attachmentFallbackUrls
                            : buildDriveImageCandidateUrls(msg.attachmentFileId, msg.attachmentUrl).slice(1),
                          name: msg.attachmentName || "",
                        }]
                      : [];
                    const attachmentsHtml = msgAttachments
                      .map((att, attIdx) => {
                        const candidates = buildDriveImageCandidateUrls(att.fileId, att.url);
                        const primarySrc = candidates[0] || att.url || "";
                        const fallbackUrls = candidates.length > 1 ? candidates.slice(1) : (Array.isArray(att.fallbackUrls) ? att.fallbackUrls : []);
                        if (!primarySrc) return "";
                        const fbJson = esc(JSON.stringify(fallbackUrls));
                        const testId = attIdx === 0 ? `chat-att-preview-${esc(msg.id)}` : `chat-att-preview-${esc(msg.id)}-${attIdx}`;
                        return `<button type="button" data-chat-zoom-msg="${esc(msg.id)}" data-chat-zoom-idx="${attIdx}" data-testid="${testId}" class="relative block mb-1.5 rounded-xl overflow-hidden border border-black/15 bg-slate-900 max-w-[220px] min-w-[140px] cursor-pointer text-left">
                          <div data-chat-img-loading class="h-24 w-44 animate-pulse bg-slate-800/80 flex items-center justify-center text-[10px] font-medium text-slate-400 pointer-events-none">Loading image...</div>
                          <img src="${esc(primarySrc)}" referrerpolicy="no-referrer" data-fallbacks="${fbJson}" data-fb-idx="0" onload="this.classList.remove('opacity-0','h-0');this.classList.add('max-h-44');const ph=this.parentElement?.querySelector('[data-chat-img-loading]');if(ph)ph.remove();" onerror="window.__khHandleChatImgError && window.__khHandleChatImgError(this)" alt="${esc(att.name || msg.attachmentName || "Attachment")}" class="w-full object-cover opacity-0 h-0 transition-opacity duration-200" />
                          <div data-chat-img-fallback class="hidden px-3 py-3 flex items-center gap-2 text-xs text-slate-200 bg-slate-800/95">
                            <span class="shrink-0 text-teal-400">${iconHtml("image", "h-4 w-4")}</span>
                            <div class="min-w-0">
                              <div class="font-bold truncate">${esc(att.name || msg.attachmentName || "Photo Attachment")}</div>
                              <div class="text-[10px] text-slate-400">Tap to open / download</div>
                            </div>
                          </div>
                          ${att.name ? `<div class="px-2 py-1 text-[10px] font-mono text-white bg-slate-950/75 truncate">${esc(att.name)}</div>` : ""}
                        </button>`;
                      })
                      .join("");
                    return `
                      <div class="flex flex-col ${isMine ? "items-end" : "items-start"} group" data-testid="chat-msg-bubble" data-msg-id="${esc(msg.id)}">
                        <div class="${isMine ? "kh-chat-bubble-sent rounded-2xl rounded-br-sm" : "kh-chat-bubble-received rounded-2xl rounded-bl-sm"} max-w-[84%] px-3.5 py-2.5 shadow-sm">
                          ${
                            !isMine
                              ? `<div class="text-[10px] font-bold mb-0.5 ${msg.senderRole === "renter" ? "text-teal-700" : "text-blue-700"}">${esc(senderLabel)}</div>`
                              : !isSentBySelf
                              ? `<div class="text-[10px] font-bold mb-0.5 opacity-85">${esc(senderLabel)}</div>`
                              : ""
                          }
                          ${attachmentsHtml}
                          ${msg.text ? `<p class="text-[13px] leading-relaxed whitespace-pre-wrap break-words">${esc(msg.text)}</p>` : ""}
                          <div class="mt-1 flex items-center justify-between gap-2 text-[10px] ${isMine ? "opacity-90" : "text-slate-400"}">
                            <div class="flex items-center gap-1.5">
                              ${msg.text ? `<button type="button" data-chat-copy-msg="${esc(msg.id)}" data-testid="chat-copy-${esc(msg.id)}" title="Copy message" class="opacity-70 hover:opacity-100 inline-flex items-center gap-0.5 cursor-pointer">${iconHtml("copy", "h-2.5 w-2.5")}</button>` : ""}
                              <button type="button" data-chat-delete-msg="${esc(msg.id)}" data-testid="chat-delete-${esc(msg.id)}" title="Delete for Everyone" class="opacity-70 hover:opacity-100 hover:text-rose-400 inline-flex items-center gap-0.5 cursor-pointer">${iconHtml("trash-2", "h-2.5 w-2.5")}</button>
                            </div>
                            <div class="flex items-center gap-1">
                              <span>${esc(timeText)}</span>
                              ${
                                isMine
                                  ? `<span data-testid="chat-ticks-${esc(msg.id)}" data-read="${isRead ? "true" : "false"}" title="${isRead ? "Read" : "Delivered"}" class="${isRead ? "text-sky-300" : "opacity-65"}">${iconHtml("check-check", "h-3.5 w-3.5 inline-block")}</span>`
                                  : ""
                              }
                            </div>
                          </div>
                        </div>
                      </div>`;
                  })
                  .join("")}`
            )
            .join("")}`;

    screenBodyHtml = `
      <div class="kh-chat-subheader px-3 py-2.5 flex items-center justify-between gap-2 shrink-0">
        <button type="button" data-chat-action="back-to-directory" data-testid="chat-back-btn" class="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200/80 transition cursor-pointer shrink-0">
          <span>← Users</span>
        </button>
        <div class="min-w-0 flex-1 text-center px-1">
          <div class="flex flex-wrap items-center justify-center gap-1 min-w-0">
            <span class="text-xs sm:text-[13px] font-extrabold text-slate-900 truncate">${esc(activeContact.name)}</span>
            <span data-testid="chat-header-scope" class="text-[10px] font-extrabold rounded px-1.5 py-0.5 shrink-0 ${isRenterChat ? "bg-teal-100 text-teal-800" : "bg-blue-100 text-blue-800"}">${esc(activeContact.roleLabel)}</span>
          </div>
          ${isRenterChat && activeContact.locationLine ? `<div class="text-[10px] font-mono font-semibold text-slate-500 truncate">${esc(activeContact.locationLine)}</div>` : ""}
        </div>
        <button type="button" data-chat-action="prompt-clear-chat" data-testid="chat-clear-btn" aria-label="Clear chat history" class="kh-chat-clear-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer shrink-0">
          ${iconHtml("trash-2", "h-3.5 w-3.5")}
          <span>Clear</span>
        </button>
      </div>
      ${
        state.privateChat.confirmClearOpen
          ? `<div data-testid="chat-clear-confirm-bar" class="px-3 py-2 bg-rose-50 border-b border-rose-200 flex items-center justify-between gap-2 text-xs shrink-0">
              <span class="font-semibold text-rose-800">Clear chat history?</span>
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" data-chat-action="cancel-clear-chat" class="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 cursor-pointer">Cancel</button>
                <button type="button" data-chat-action="confirm-clear-chat" data-testid="chat-confirm-clear-btn" class="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold hover:bg-rose-700 cursor-pointer">Yes, Clear</button>
              </div>
            </div>`
          : ""
      }
      <div id="kh-chat-messages-feed" data-testid="chat-messages-feed" class="kh-chat-feed flex-1 overflow-y-auto px-3.5 py-4 space-y-2.5">
        ${messagesHtml}
      </div>
      <form id="kh-chat-send-form" class="border-t px-3 py-2.5 flex items-center gap-2 shrink-0 ${isDark ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-white"}">
        <input id="kh-chat-attach-input" type="file" accept="image/*,.pdf" class="hidden" />
        <button type="button" ${state.privateChat.attachmentUploading ? "disabled" : ""} data-chat-action="trigger-attach" data-testid="chat-attach-btn" title="Attach photo or receipt" aria-label="Attach photo or receipt" class="h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 transition cursor-pointer disabled:opacity-50 ${isDark ? "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700" : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"}">
          ${iconHtml(state.privateChat.attachmentUploading ? "loader-2" : "paperclip", `h-4 w-4 ${state.privateChat.attachmentUploading ? "animate-spin" : ""}`)}
        </button>
        <input id="kh-chat-message-input" data-testid="chat-message-input" type="text" value="${esc(state.privateChat.draftText)}" placeholder="Write a private message..." aria-label="Write a private message" autocomplete="off" class="kh-chat-msg-input flex-1 h-10 rounded-xl px-3.5 text-sm outline-none transition" />
        <button type="submit" data-testid="chat-send-btn" aria-label="Send private message" class="kh-chat-send-btn h-10 w-10 rounded-xl flex items-center justify-center shrink-0 shadow-sm transition cursor-pointer">
          ${iconHtml("send", "h-4 w-4")}
        </button>
      </form>`;
  }

  host.innerHTML = `
    <section id="kh-private-chat-window" data-testid="private-chat-widget" role="dialog" aria-label="Private Live Chat" class="kh-private-chat-widget fixed z-[60] rounded-2xl overflow-hidden flex flex-col" style="left:${pos.x}px;top:${pos.y}px;width:${defaultWidth}px;height:${defaultHeight}px;">
      <div id="kh-chat-drag-handle" data-testid="chat-drag-handle" class="kh-chat-header px-4 py-3 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing shrink-0">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="h-8 w-8 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
            ${iconHtml("lock", "h-4 w-4")}
          </div>
          <div class="min-w-0">
            <h2 class="text-sm font-extrabold tracking-tight leading-tight truncate">Private Live Chat</h2>
            <div class="mt-0.5 inline-flex items-center gap-1 rounded-full bg-white/15 border border-white/20 px-2 py-0.5 text-[10px] font-bold tracking-wide">
              ${iconHtml("shield-check", "h-3 w-3")}
              <span>Cross-Site • Active Users</span>
            </div>
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <span class="opacity-65 hidden sm:inline-flex items-center" title="Drag to move window" aria-hidden="true">${iconHtml("grip-horizontal", "h-4 w-4")}</span>
          <button type="button" data-chat-action="close-chat" data-testid="chat-close-btn" aria-label="Close Private Live Chat" class="h-8 w-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition cursor-pointer">
            ${iconHtml("x", "h-4 w-4")}
          </button>
        </div>
      </div>
      ${screenBodyHtml}
    </section>`;
  refreshIcons();

  const feed = document.getElementById("kh-chat-messages-feed");
  if (feed) {
    if (opts.scrollFeedToBottom) {
      feed.scrollTop = feed.scrollHeight;
    }
    feed.addEventListener("scroll", () => {
      if (feed.scrollTop <= 18 && state.privateChat.activeRoomId) {
        const totalVis = getVisiblePrivateChatMessages(state.privateChat.activeRoomId).length;
        if (totalVis > (state.privateChat.messageLimit || 40)) {
          const prevHeight = feed.scrollHeight;
          state.privateChat.messageLimit = (state.privateChat.messageLimit || 40) + 40;
          renderPrivateChatWidget({ preserveFocus: true });
          const nextFeed = document.getElementById("kh-chat-messages-feed");
          if (nextFeed) nextFeed.scrollTop = Math.max(0, nextFeed.scrollHeight - prevHeight);
        }
      }
    });
  }
  if (opts.focusInput) {
    const inp = document.getElementById("kh-chat-message-input");
    if (inp instanceof HTMLInputElement) {
      if (typeof focusElementWithoutScroll === "function") focusElementWithoutScroll(inp);
      else inp.focus();
      const len = inp.value.length;
      try { inp.setSelectionRange(len, len); } catch {}
    }
  } else if (opts.preserveFocus && (prevFocusId === "kh-chat-search-input" || prevFocusId === "kh-chat-message-input" || prevFocusId === "kh-chat-broadcast-input")) {
    const nextEl = document.getElementById(prevFocusId);
    if (nextEl instanceof HTMLInputElement || nextEl instanceof HTMLTextAreaElement) {
      if (typeof focusElementWithoutScroll === "function") focusElementWithoutScroll(nextEl);
      else nextEl.focus();
      if (prevSelStart !== null && prevSelEnd !== null) {
        try { nextEl.setSelectionRange(prevSelStart, prevSelEnd); } catch {}
      }
    }
  }
}