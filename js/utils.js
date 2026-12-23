
/* ============================================================================
 * KIRAYAHUB SITE 2 — PURE UTILITIES, VALIDATION, BILLING MATH & FORMATTERS
 * ========================================================================== */
"use strict";

function toSafeDate(input) {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? new Date() : input;
  }
  if (typeof input === "number" && Number.isFinite(input)) {
    return new Date(input);
  }
  if (typeof input === "string" && input.trim()) {
    const parsed = new Date(input);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

function pad2(n) {
  return n < 10 ? `0${n}` : String(n);
}

function getISTDateParts(input) {
  const dt = toSafeDate(input);
  const shifted = new Date(dt.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
  };
}

function getISTDateString(input) {
  const p = getISTDateParts(input);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

function getISTMonthKey(input) {
  const p = getISTDateParts(input);
  return `${p.year}-${pad2(p.month)}`;
}

function getISTIsoTimestamp(input) {
  const p = getISTDateParts(input);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}+05:30`;
}

function formatISTMonthLabel(monthKey) {
  if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return monthKey || "";
  const [y, m] = monthKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1, 12, 0, 0));
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    month: "long",
    year: "numeric",
  }).format(dt);
}

function buildISTMonthOptions(input, monthsBack = 6, monthsForward = 6, extraKeys = []) {
  const p = getISTDateParts(input);
  const keySet = new Set();
  for (let offset = -monthsBack; offset <= monthsForward; offset += 1) {
    const dt = new Date(Date.UTC(p.year, p.month - 1 + offset, 1, 12, 0, 0));
    const key = `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}`;
    keySet.add(key);
  }
  for (const k of extraKeys) {
    if (typeof k === "string" && /^\d{4}-\d{2}$/.test(k.trim())) {
      keySet.add(k.trim());
    }
  }
  return Array.from(keySet)
    .sort((a, b) => b.localeCompare(a))
    .map((key) => ({ key, label: formatISTMonthLabel(key) }));
}

const MONTH_NAME_TO_NUM = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function formatDisplayDateDDMMYYYY(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return "";
  const dmy = /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})(?:\b.*)?$/.exec(s);
  if (dmy) {
    const ddNum = Number(dmy[1]);
    const mmNum = Number(dmy[2]);
    const yyyy = dmy[3];
    if (ddNum >= 1 && ddNum <= 31 && mmNum >= 1 && mmNum <= 12) {
      return `${pad2(ddNum)}-${pad2(mmNum)}-${yyyy}`;
    }
  }
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(s);
  if (iso) {
    const yyyy = iso[1];
    const mmNum = Number(iso[2]);
    const ddNum = Number(iso[3]);
    if (ddNum >= 1 && ddNum <= 31 && mmNum >= 1 && mmNum <= 12) {
      return `${pad2(ddNum)}-${pad2(mmNum)}-${yyyy}`;
    }
  }
  const dMonY = /^(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})$/.exec(s);
  if (dMonY) {
    const ddNum = Number(dMonY[1]);
    const moNum = MONTH_NAME_TO_NUM[dMonY[2].toLowerCase()];
    if (ddNum >= 1 && ddNum <= 31 && moNum) {
      return `${pad2(ddNum)}-${pad2(moNum)}-${dMonY[3]}`;
    }
  }
  const parsed = typeof raw === "number" ? new Date(raw) : new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const p = getISTDateParts(parsed);
    return `${pad2(p.day)}-${pad2(p.month)}-${p.year}`;
  }
  return s;
}

function formatShiftFlatLabel(propertyName, flatName) {
  const propClean = String(propertyName || "").trim();
  const flatClean = String(flatName || "").trim();
  if (propClean && flatClean) return `${propClean} - ${flatClean}`;
  return propClean || flatClean || "Flat";
}

function formatISTDateTime(input) {
  const dt = toSafeDate(input);
  const p = getISTDateParts(dt);
  const timeStr = new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(dt);
  return `${pad2(p.day)}-${pad2(p.month)}-${p.year}, ${timeStr} IST`;
}

function formatISTTime(input, includeSeconds = false) {
  const dt = toSafeDate(input);
  const formatted = new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    ...(includeSeconds ? { second: "2-digit" } : {}),
    hour12: true,
  }).format(dt);
  return `${formatted} IST`;
}

function parseISTDayOfMonth(dateStr) {
  const raw = String(dateStr || "").trim();
  const ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (ymd) {
    const d = Number(ymd[3]);
    return Number.isFinite(d) ? d : 0;
  }
  if (!raw) return 0;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return 0;
  return getISTDateParts(parsed).day;
}

function parseStringToMonthKey(raw) {
  const str = String(raw ?? "").trim();
  if (!str) return "";
  const ymMatch = /^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/.exec(str);
  if (ymMatch) {
    const y = Number(ymMatch[1]);
    const m = Number(ymMatch[2]);
    if (y >= 1970 && y <= 2100 && m >= 1 && m <= 12) {
      return `${y}-${pad2(m)}`;
    }
  }
  const mySlash = /^(\d{1,2})[/-](\d{4})$/.exec(str);
  if (mySlash) {
    const m = Number(mySlash[1]);
    const y = Number(mySlash[2]);
    if (y >= 1970 && y <= 2100 && m >= 1 && m <= 12) {
      return `${y}-${pad2(m)}`;
    }
  }
  const nameYear = /^([A-Za-z]+)\s+'?(\d{2,4})$/.exec(str);
  if (nameYear) {
    const m = MONTH_NAME_TO_NUM[nameYear[1].toLowerCase()];
    let y = Number(nameYear[2]);
    if (y < 100) y += 2000;
    if (m && y >= 1970 && y <= 2100) {
      return `${y}-${pad2(m)}`;
    }
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return getISTMonthKey(parsed);
  }
  return "";
}

function resolveBillMonthKey(bill) {
  if (!bill || typeof bill !== "object") return "";
  const candidates = [
    bill.billingMonthKey,
    bill.monthKey,
    bill.billingMonth,
    bill.monthLabel,
    bill.month,
    bill.billingDate,
  ];
  for (const c of candidates) {
    const key = parseStringToMonthKey(c);
    if (key) return key;
  }
  const ms = Number(bill.createdAtMs);
  if (Number.isFinite(ms) && ms > 0) {
    return getISTMonthKey(ms);
  }
  return "";
}

function formatReceiptMonthYear(bill) {
  if (!bill) return "No Receipt Yet";
  const key = resolveBillMonthKey(bill);
  if (key) {
    return formatISTMonthLabel(key);
  }
  const rawMonth = String(bill.billingMonth || bill.monthLabel || "").trim();
  return rawMonth || "No Receipt Yet";
}

function getMonthOptionsForBills(bills = [], extraMonthKey = "") {
  const extra = (bills || []).map((b) => b && b.billingMonthKey).filter(Boolean);
  if (extraMonthKey) extra.push(extraMonthKey);
  return buildISTMonthOptions(Date.now(), 6, 6, extra);
}

const MONTH_OPTIONS = buildISTMonthOptions();

function roundRentAmount(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function parseOptionalRateAmount(raw) {
  if (raw === null || raw === undefined) return undefined;
  const str = String(raw).replace(/,/g, "").trim();
  if (!str) return undefined;
  const num = Number(str);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return roundRentAmount(num);
}

function normalizeFlatName(name) {
  return String(name ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

function hasDuplicateFlatName(flats, propertyId, candidateName, excludeFlatId) {
  const normCandidate = normalizeFlatName(candidateName);
  const targetProp = String(propertyId || "").trim();
  if (!normCandidate || !targetProp) return false;
  return (flats || []).some(
    (f) =>
      f.id !== excludeFlatId &&
      String(f.propertyId || "").trim() === targetProp &&
      normalizeFlatName(f.flatName) === normCandidate
  );
}

function parseRequiredRentAmount(raw) {
  if (raw === null || raw === undefined) {
    return { valid: false, value: 0, error: "Rent Amount is required and must be greater than 0." };
  }
  const str = String(raw).replace(/,/g, "").trim();
  if (!str) {
    return { valid: false, value: 0, error: "Rent Amount is required and must be greater than 0." };
  }
  const num = Number(str);
  if (!Number.isFinite(num) || num <= 0) {
    return { valid: false, value: 0, error: "Rent Amount is required and must be greater than 0." };
  }
  return { valid: true, value: roundRentAmount(num), error: "" };
}

function parseRequiredElectricityRate(raw) {
  if (raw === null || raw === undefined) {
    return { valid: false, value: 0, error: "Electricity Rate / Unit is required and must be greater than 0." };
  }
  const str = String(raw).replace(/,/g, "").trim();
  if (!str) {
    return { valid: false, value: 0, error: "Electricity Rate / Unit is required and must be greater than 0." };
  }
  const num = Number(str);
  if (!Number.isFinite(num) || num <= 0) {
    return { valid: false, value: 0, error: "Electricity Rate / Unit is required and must be greater than 0." };
  }
  return { valid: true, value: roundRentAmount(num), error: "" };
}

function buildAssignedFlatWithRent(targetFlat, input, nowMs = Date.now()) {
  return {
    ...targetFlat,
    renterName: input.renterName.trim(),
    uniqueId: input.uniqueId.trim(),
    renterId: input.uniqueId.trim(),
    rentAmount: roundRentAmount(input.rentAmount),
    mobileNumber: "",
    aadhaarNumber: (input.aadhaarNumber || "").trim(),
    address: (input.address || "").trim(),
    joinDate: input.joinDate || getISTDateString(nowMs),
    rentPaymentMode: input.rentPaymentMode || "Advance",
    renterStatus: "Active",
    status: "Active",
    shiftText: "",
    openingDue: 0,
    openingAdvance: 0,
    due: 0,
    advance: 0,
    endDate: "",
    assignedAtMs: nowMs,
    shiftedFromFlatId: "",
    shiftedFromFlatName: "",
    shiftedFromPropertyName: "",
    shiftedToFlatId: "",
    shiftedToFlatName: "",
    shiftedToPropertyName: "",
    shiftedDate: "",
    shiftedFromDate: "",
    carriedForwardDue: 0,
    carriedForwardAdvance: 0,
    carriedForwardAmount: 0,
    carriedForwardType: "",
    electricityFixedRate:
      input.electricityFixedRate !== undefined
        ? roundRentAmount(input.electricityFixedRate)
        : Number(targetFlat.electricityFixedRate) || 0,
    pngFixedRate:
      input.pngFixedRate !== undefined
        ? roundRentAmount(input.pngFixedRate)
        : Number(targetFlat.pngFixedRate) || 0,
    waterFixedRate:
      input.waterFixedRate !== undefined
        ? roundRentAmount(input.waterFixedRate)
        : Number(targetFlat.waterFixedRate) || 0,
    lastElectricityReading: Number(targetFlat.lastElectricityReading) || 0,
    lastPngReading: Number(targetFlat.lastPngReading) || 0,
    lastWaterReading: Number(targetFlat.lastWaterReading) || 0,
    lastReadingMonth: targetFlat.lastReadingMonth || "",
    freshFinancialReset: false,
  };
}

function roundMoney(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

function computeMeterCharge(prevReading, currentReading, ratePerUnit, additionalCharge) {
  const safePrev = Number.isFinite(Number(prevReading)) ? Number(prevReading) : 0;
  const safeCurr = Number.isFinite(Number(currentReading)) ? Number(currentReading) : safePrev;
  const safeRate = Number.isFinite(Number(ratePerUnit)) && Number(ratePerUnit) >= 0 ? Number(ratePerUnit) : 0;
  const safeAdd = Number.isFinite(Number(additionalCharge)) ? Number(additionalCharge) : 0;
  const units = Math.max(0, roundMoney(safeCurr - safePrev));
  const charge = roundMoney(units * safeRate + safeAdd);
  return { units, charge };
}

function computeUtilityCharge(prevReading, currentReading, ratePerUnit, additionalCharge) {
  return computeMeterCharge(prevReading, currentReading, ratePerUnit, additionalCharge);
}

function computeBillTotals(input) {
  const baseRent = Math.max(0, roundMoney(Number(input.baseRent) || 0));
  const electricity = computeMeterCharge(
    input.electricityPrev,
    input.electricityCurrent,
    input.electricityRate,
    input.electricityAdditional
  );
  const pngGas = computeMeterCharge(
    input.pngPrev,
    input.pngCurrent,
    input.pngRate,
    input.pngAdditional
  );
  const water = computeMeterCharge(
    input.waterPrev,
    input.waterCurrent,
    input.waterRate,
    input.waterAdditional
  );
  const totalUtilityCharge = roundMoney(electricity.charge + pngGas.charge + water.charge);
  const customSigned =
    input.customChargeType === "discount"
      ? -Math.abs(roundMoney(Number(input.customChargeAmount) || 0))
      : Math.abs(roundMoney(Number(input.customChargeAmount) || 0));
  const lateFee = Math.max(0, roundMoney(Number(input.lateFeeAmount) || 0));
  const netAdditional = roundMoney(customSigned + lateFee);
  const currentMonthCharges = Math.max(0, roundMoney(baseRent + totalUtilityCharge + netAdditional));
  const absCarry = Math.abs(roundMoney(Number(input.carryForwardAmount) || 0));
  const signedCarryForward = input.carryForwardType === "advance" ? -absCarry : absCarry;
  const netBeforePayment = roundMoney(currentMonthCharges + signedCarryForward);
  const grandTotalBilled = Math.max(0, netBeforePayment);
  const paid = Math.max(0, roundMoney(Number(input.totalAmountPaid) || 0));
  const closingBalance = roundMoney(netBeforePayment - paid);
  const status = closingBalance > 0 ? "Due" : "Paid";
  return {
    currentMonthCharges,
    electricity,
    pngGas,
    water,
    totalUtilityCharge,
    netAdditional,
    signedCarryForward,
    netBeforePayment,
    grandTotalBilled,
    closingBalance,
    status,
  };
}

function billBelongsToActiveTenant(flat, bill) {
  if (!flat || !bill || bill.flatId !== flat.id) return false;
  const flatRenterId = String(flat.renterId || flat.uniqueId || "").trim();
  const billRenterId = String(bill.renterId || "").trim();
  if (flatRenterId && billRenterId && billRenterId !== "VACANT") {
    if (flatRenterId !== billRenterId) return false;
  } else {
    const flatName = String(flat.renterName || "").trim().toLowerCase();
    const billName = String(bill.renterName || "").trim().toLowerCase();
    if (!flatName || !billName || flatName !== billName) return false;
  }
  const resetCutoff = Math.max(Number(flat.assignedAtMs) || 0, Number(flat.balanceResetAtMs) || 0);
  const billCreatedMs = Number(bill.createdAtMs) || 0;
  if (resetCutoff > 0 && billCreatedMs > 0 && billCreatedMs <= resetCutoff) {
    return false;
  }
  return true;
}

function getPreviousCarryForwardForFlat(flat, bills, targetBillingMonthKey) {
  const cleanRenterName = String(flat?.renterName || "").trim();
  if (!flat || !cleanRenterName || flat.renterStatus === "Left") {
    return {
      carryType: "pending_due",
      carryAmount: 0,
      sourceBill: null,
      reason: "vacant_or_left",
    };
  }
  const targetKey = String(targetBillingMonthKey || "").trim();
  const prevBills = (bills || [])
    .filter((b) => {
      if (!billBelongsToActiveTenant(flat, b)) return false;
      const bKey = String(b.billingMonthKey || "").trim();
      if (!bKey) return false;
      return !targetKey || bKey < targetKey;
    })
    .sort(
      (a, b) =>
        String(b.billingMonthKey || "").localeCompare(String(a.billingMonthKey || "")) ||
        (Number(b.createdAtMs) || 0) - (Number(a.createdAtMs) || 0)
    );
  const latestPrev = prevBills[0];
  if (!latestPrev) {
    const cfDue = roundMoney(Math.max(0, Number(flat.openingDue ?? flat.carriedForwardDue) || 0));
    const cfAdv = roundMoney(Math.max(0, Number(flat.openingAdvance ?? flat.carriedForwardAdvance) || 0));
    let cfAmt = 0;
    let cfType = "pending_due";
    if (cfDue > 0) {
      cfAmt = cfDue;
      cfType = "pending_due";
    } else if (cfAdv > 0) {
      cfAmt = cfAdv;
      cfType = "advance";
    } else {
      cfAmt = roundMoney(Math.abs(Number(flat.carriedForwardAmount) || 0));
      cfType = flat.carriedForwardType === "advance" ? "advance" : "pending_due";
    }
    const anyNewFlatBills = (bills || []).some((b) => billBelongsToActiveTenant(flat, b));
    if (cfAmt > 0 && !anyNewFlatBills) {
      return {
        carryType: cfType,
        carryAmount: cfAmt,
        sourceBill: null,
        sourceFlatName: String(flat.shiftedFromFlatName || "").trim(),
        reason: "shifted_carry_forward",
      };
    }
    return {
      carryType: "pending_due",
      carryAmount: 0,
      sourceBill: null,
      reason: "none",
    };
  }
  const hasExplicitClosing =
    latestPrev.closingBalance !== undefined &&
    latestPrev.closingBalance !== null &&
    String(latestPrev.closingBalance).trim() !== "" &&
    Number.isFinite(Number(latestPrev.closingBalance));
  const bal = hasExplicitClosing
    ? roundMoney(Number(latestPrev.closingBalance))
    : roundMoney((Number(latestPrev.grandTotalBilled) || 0) - (Number(latestPrev.totalAmountPaid) || 0));
  if (bal === 0) {
    return {
      carryType: "pending_due",
      carryAmount: 0,
      sourceBill: latestPrev,
      reason: "settled",
    };
  }
  if (bal < 0) {
    return {
      carryType: "advance",
      carryAmount: Math.abs(bal),
      sourceBill: latestPrev,
      reason: "advance",
    };
  }
  return {
    carryType: "pending_due",
    carryAmount: bal,
    sourceBill: latestPrev,
    reason: "due",
  };
}

function resolveAutoCarryState(carryInfo, rawInputAmount) {
  const parsedInput =
    rawInputAmount !== undefined && rawInputAmount !== null && String(rawInputAmount).trim() !== ""
      ? Number(rawInputAmount)
      : NaN;
  if (carryInfo?.sourceBill || carryInfo?.reason === "shifted_carry_forward") {
    const srcAmt = roundMoney(Math.abs(Number(carryInfo.carryAmount) || 0));
    if (srcAmt === 0) {
      return { carryType: "pending_due", carryAmount: 0, isSettled: true };
    }
    return {
      carryType: carryInfo.carryType === "advance" ? "advance" : "pending_due",
      carryAmount: srcAmt,
      isSettled: false,
    };
  }
  if (Number.isFinite(parsedInput)) {
    const rounded = roundMoney(parsedInput);
    if (rounded < 0) {
      return { carryType: "advance", carryAmount: Math.abs(rounded), isSettled: false };
    }
    if (rounded > 0) {
      return { carryType: "pending_due", carryAmount: rounded, isSettled: false };
    }
  }
  return { carryType: "pending_due", carryAmount: 0, isSettled: true };
}

function resolveManualCarryInput(rawValue) {
  const rawStr = rawValue === undefined || rawValue === null ? "" : String(rawValue);
  const trimmed = rawStr.trim();
  if (!trimmed) {
    return { carryType: "pending_due", rawAmount: "", persistedAmount: 0 };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num === 0) {
    return { carryType: "pending_due", rawAmount: rawStr, persistedAmount: 0 };
  }
  if (num < 0) {
    return {
      carryType: "advance",
      rawAmount: rawStr,
      persistedAmount: Math.abs(roundMoney(num)),
    };
  }
  return {
    carryType: "pending_due",
    rawAmount: rawStr,
    persistedAmount: Math.abs(roundMoney(num)),
  };
}

function paginateRecords(records, requestedPage, pageSize = 6) {
  const list = Array.isArray(records) ? records : [];
  const safeSize = Math.max(1, Math.floor(Number(pageSize) || 6));
  const totalItems = list.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const rawPage = Math.floor(Number(requestedPage) || 1);
  const currentPage = Math.min(totalPages, Math.max(1, rawPage));
  const startOffset = (currentPage - 1) * safeSize;
  return {
    items: list.slice(startOffset, startOffset + safeSize),
    currentPage,
    totalPages,
    totalItems,
    pageSize: safeSize,
    hasPrev: currentPage > 1,
    hasNext: currentPage < totalPages,
  };
}

function computeScrollbarThumbGeometry({ scrollWidth, clientWidth, scrollLeft, trackWidth, minThumbWidth = 44 }) {
  const safeTrack = Math.max(0, Number(trackWidth) || 0);
  const safeClient = Math.max(0, Number(clientWidth) || 0);
  const safeScroll = Math.max(safeClient, Number(scrollWidth) || 0);
  const maxScroll = Math.max(0, safeScroll - safeClient);
  if (safeTrack <= 0 || maxScroll <= 1) {
    return { thumbWidth: safeTrack, thumbX: 0, maxScroll: 0, canScroll: false };
  }
  const proportional = Math.round((safeClient / safeScroll) * safeTrack);
  const thumbWidth = Math.min(safeTrack, Math.max(Math.min(minThumbWidth, safeTrack), proportional));
  const maxThumbX = Math.max(0, safeTrack - thumbWidth);
  const clampedScroll = Math.min(maxScroll, Math.max(0, Number(scrollLeft) || 0));
  const thumbX = Math.round((clampedScroll / maxScroll) * maxThumbX);
  return { thumbWidth, thumbX, maxScroll, canScroll: true };
}

function extractMonthKeyFromDate(dateStr) {
  const s = String(dateStr || "").trim();
  if (!s) return "";
  const mDate = s.match(DATE_RE);
  if (mDate) return `${mDate[1]}-${mDate[2]}`;
  const mKey = s.match(MONTH_KEY_RE);
  if (mKey) return `${mKey[1]}-${mKey[2]}`;
  if (s.length >= 7) {
    const prefix = s.slice(0, 7);
    if (MONTH_KEY_RE.test(prefix)) return prefix;
  }
  return "";
}

function incrementMonthKey(monthKey, deltaMonths = 1) {
  const mk = extractMonthKeyFromDate(monthKey);
  if (!mk) return "";
  const [yStr, mStr] = mk.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return "";
  const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, 1, 12, 0, 0));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}`;
}

function getNextUnbilledMonthKey(flat, bills, monthOptions, defaultKey = "2026-12") {
  const fallbackKey = extractMonthKeyFromDate(defaultKey) || "2026-12";
  if (!flat || !String(flat.renterName || "").trim() || flat.renterStatus === "Left") {
    return fallbackKey;
  }
  const activeBills = (bills || [])
    .filter((b) => billBelongsToActiveTenant(flat, b))
    .map((b) => ({
      bill: b,
      mk: extractMonthKeyFromDate(b?.billingMonthKey) || resolveBillMonthKey(b),
    }))
    .filter((x) => Boolean(x.mk))
    .sort((a, b) => b.mk.localeCompare(a.mk));
  if (activeBills.length === 0) return fallbackKey;
  const billedKeys = new Set(activeBills.map((x) => x.mk));
  const latestKey = activeBills[0].mk;
  let candidate = incrementMonthKey(latestKey, 1);
  let guard = 0;
  while (candidate && billedKeys.has(candidate) && guard < 240) {
    candidate = incrementMonthKey(candidate, 1);
    guard += 1;
  }
  return candidate || fallbackKey;
}

function deepClonePlain(val) {
  return JSON.parse(JSON.stringify(val));
}

function deepFreeze(obj) {
  if (!obj || typeof obj !== "object") return obj;
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    const child = obj[key];
    if (child && typeof child === "object" && !Object.isFrozen(child)) {
      deepFreeze(child);
    }
  }
  return obj;
}

function isForbiddenSnapshotOrJsonKey(key) {
  const raw = String(key || "").trim().toLowerCase();
  if (!raw) return true;
  const norm = raw.replace(/[^a-z0-9]/g, "");
  if (raw === "snapshot" || raw.startsWith("snapshot_") || norm === "snapshot" || norm.startsWith("snapshot")) {
    return true;
  }
  if (norm === "payloadjson") return true;
  return false;
}

function isRawJsonStringValue(value) {
  if (typeof value !== "string") return false;
  const s = value.trim();
  if (s.length < 2) return false;
  const first = s[0];
  const last = s[s.length - 1];
  if (!((first === "{" && last === "}") || (first === "[" && last === "]"))) return false;
  try {
    const parsed = JSON.parse(s);
    return parsed !== null && typeof parsed === "object";
  } catch {
    return false;
  }
}

function sanitizeBillScalarForSheet(value) {
  if (value === undefined || value === null) return "";
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "boolean") return value;
  if (typeof value === "object") return "";
  const str = String(value);
  if (isRawJsonStringValue(str)) return "";
  return str;
}

function stripBillSnapshotFields(rawBill) {
  if (!rawBill || typeof rawBill !== "object") return {};
  const core = deepClonePlain(rawBill);
  for (const key of Object.keys(core)) {
    if (isForbiddenSnapshotOrJsonKey(key)) {
      delete core[key];
    }
  }
  return core;
}

function createImmutableBillSnapshot(rawBill) {
  const core = stripBillSnapshotFields(rawBill);
  core.locked = true;
  return deepFreeze(core);
}

function getImmutableReceiptData(bill) {
  if (!bill || typeof bill !== "object") return bill;
  const source = bill.snapshot && typeof bill.snapshot === "object" ? { ...bill, ...bill.snapshot } : bill;
  const cloned = stripBillSnapshotFields(source);
  cloned.locked = true;
  return deepFreeze(cloned);
}

function resolveReceiptUniqueId(bill) {
  if (!bill || typeof bill !== "object") return "";
  const raw = String(bill.uniqueId || bill.renterUniqueId || bill.renterId || "").trim();
  if (!raw || raw.toUpperCase() === "VACANT" || raw === "—") return "";
  return raw;
}

function isBillLocked(bill) {
  if (!bill || typeof bill !== "object") return false;
  return bill.locked !== false;
}

function markTenantLeftPreservingMeters(flat, endDate, nowMs = Date.now()) {
  const today = getISTDateString(nowMs);
  return {
    ...flat,
    renterStatus: "Left",
    endDate: endDate || flat.endDate || today,
    balanceResetAtMs: nowMs,
    lastElectricityReading: Number(flat.lastElectricityReading) || 0,
    lastPngReading: Number(flat.lastPngReading) || 0,
    lastWaterReading: Number(flat.lastWaterReading) || 0,
    lastReadingMonth: flat.lastReadingMonth || "",
  };
}

function findActiveHistoryRecordForFlat(existingHistory, flat) {
  if (!flat || !flat.id) return null;
  const rawUid = String(flat.uniqueId || flat.renterId || "").trim().toLowerCase();
  const rawName = String(flat.renterName || "").trim().toLowerCase();
  const matches = (Array.isArray(existingHistory) ? existingHistory : []).filter((h) => {
    if (!h || h.flatId !== flat.id) return false;
    const st = String(h.status || "").trim().toLowerCase();
    if (st !== "active") return false;
    const hUid = String(h.uniqueId || h.renterId || "").trim().toLowerCase();
    if (rawUid && hUid) return hUid === rawUid;
    return Boolean(rawName) && String(h.renterName || "").trim().toLowerCase() === rawName;
  });
  if (matches.length === 0) return null;
  if (matches.length === 1) return matches[0];
  return [...matches].sort((a, b) => {
    const aMs = Math.max(Number(a.assignedAtMs) || 0, Number(a.createdAtMs) || 0, parseRenterHistoryDateMs(a.joinDate));
    const bMs = Math.max(Number(b.assignedAtMs) || 0, Number(b.createdAtMs) || 0, parseRenterHistoryDateMs(b.joinDate));
    return bMs - aMs;
  })[0];
}

function buildUniqueHistoryRecordId(existingHistory, baseId, nowMs = Date.now()) {
  const existingIds = new Set(
    (Array.isArray(existingHistory) ? existingHistory : []).map((h) => String(h?.id || "").trim()).filter(Boolean)
  );
  const cleanBase = String(baseId || `hist_${nowMs}`).trim();
  if (!existingIds.has(cleanBase)) return cleanBase;
  let candidate = `${cleanBase}_${nowMs}`;
  let suffix = 1;
  while (existingIds.has(candidate)) {
    candidate = `${cleanBase}_${nowMs}_${suffix++}`;
  }
  return candidate;
}

function isReturningReactivatedRenterRecord(record, allHistory = []) {
  if (!record || String(record.status || "").trim().toLowerCase() !== "active") return false;
  if (String(record.reactivatedFromHistoryId || "").trim()) return true;
  const uid = String(resolveRenterRecordUniqueId(record) || "").trim().toLowerCase();
  if (!uid) return false;
  const selfId = String(record.id || "").trim();
  const selfTime = Math.max(
    Number(record.assignedAtMs) || 0,
    Number(record.createdAtMs) || 0,
    parseRenterHistoryDateMs(record.joinDate)
  );
  return (Array.isArray(allHistory) ? allHistory : []).some((other) => {
    if (!other) return false;
    if (selfId && String(other.id || "").trim() === selfId) return false;
    if (String(other.status || "").trim().toLowerCase() !== "left") return false;
    const otherUid = String(resolveRenterRecordUniqueId(other) || "").trim().toLowerCase();
    if (!otherUid || otherUid !== uid) return false;
    const otherEndOrStart = Math.max(
      parseRenterHistoryDateMs(other.endDate),
      Number(other.assignedAtMs) || 0,
      Number(other.createdAtMs) || 0,
      parseRenterHistoryDateMs(other.joinDate)
    );
    if (selfTime > 0 && otherEndOrStart > 0 && otherEndOrStart > selfTime) return false;
    return true;
  });
}

function resolveActiveHistoryRecordIdForFlat(existingHistory, flat, nowMs = Date.now()) {
  if (!flat || !flat.id) return `hist_${nowMs}`;
  const explicitId = String(flat.activeHistoryId || flat.historyRecordId || "").trim();
  if (explicitId && !explicitId.startsWith("live_") && !explicitId.startsWith("active_")) {
    const matchById = (Array.isArray(existingHistory) ? existingHistory : []).find((h) => h && h.id === explicitId);
    if (!matchById || String(matchById.status || "Active").trim().toLowerCase() === "active") {
      return explicitId;
    }
  }
  const activeMatch = findActiveHistoryRecordForFlat(existingHistory, flat);
  if (activeMatch && activeMatch.id) return String(activeMatch.id);
  const uid = String(flat.uniqueId || flat.renterId || "").trim();
  const baseId = uid ? `hist_${flat.id}_${uid}` : `hist_${flat.id}_${nowMs}`;
  return buildUniqueHistoryRecordId(existingHistory, baseId, nowMs);
}

function archiveAndResetFlatOnLeft({ flat, draft, property, existingHistory = [], nowMs = Date.now() }) {
  const d = draft || flat || {};
  const today = getISTDateString(nowMs);
  const resolvedEndDate = String(d.endDate || flat.endDate || today).trim() || today;
  const rawUid = String(flat.uniqueId || flat.renterId || "").trim();
  const archiveUid = rawUid || `RNT-${flat.id}-${nowMs}`;
  // ONLY match an Active stay record — NEVER overwrite an older Left/Shifted stay record for the same Unique ID
  const existingMatch = findActiveHistoryRecordForFlat(existingHistory, flat);
  const nextFlatName = String(d.flatName || flat.flatName || "").trim() || flat.flatName || "";
  const resolvedArchiveId = existingMatch?.id
    ? String(existingMatch.id)
    : buildUniqueHistoryRecordId(existingHistory, `hist_${flat.id}_${archiveUid}`, nowMs);
  const archivedRecord = {
    ...(existingMatch || {}),
    id: resolvedArchiveId,
    flatId: flat.id,
    flatName: nextFlatName,
    propertyId: flat.propertyId || property?.id || "",
    propertyName: property?.name || existingMatch?.propertyName || "",
    renterId: archiveUid,
    uniqueId: archiveUid,
    renterName: String(d.renterName || flat.renterName || "Tenant").trim() || "Tenant",
    mobileNumber: String(d.mobileNumber ?? flat.mobileNumber ?? "").trim(),
    altMobileNumber: String(d.altMobileNumber ?? flat.altMobileNumber ?? "").trim(),
    aadhaarNumber: String(d.aadhaarNumber ?? flat.aadhaarNumber ?? "").trim(),
    address: String(d.address ?? flat.address ?? "").trim(),
    joinDate: String(d.joinDate ?? flat.joinDate ?? "").trim(),
    endDate: resolvedEndDate,
    status: "Left",
    shiftText: "",
    openingDue: 0,
    openingAdvance: 0,
    due: 0,
    advance: 0,
    remainingBalance: 0,
    carriedForwardDue: 0,
    carriedForwardAdvance: 0,
    carriedForwardAmount: 0,
    carriedForwardType: "",
    shiftedFromFlatId: "",
    shiftedFromFlatName: "",
    shiftedFromPropertyName: "",
    shiftedToFlatId: "",
    shiftedToFlatName: "",
    shiftedToPropertyName: "",
    shiftedDate: "",
    shiftedFromDate: "",
    rentPaymentMode: d.rentPaymentMode || flat.rentPaymentMode || "Advance",
    ...(() => {
      const sourceFamily = Array.isArray(d.familyMembers)
        ? d.familyMembers
        : Array.isArray(flat.familyMembers)
        ? flat.familyMembers
        : Array.isArray(existingMatch?.familyMembers)
        ? existingMatch.familyMembers
        : [];
      const archivedFamily = sourceFamily
        .filter((fm) => fm && String(fm.name || "").trim() !== "")
        .map((fm, idx) => ({
          id: String(fm.id || `fm_hist_${flat.id}_${idx}`).trim(),
          name: String(fm.name || "").trim(),
          relation: String(fm.relation || "Family").trim() || "Family",
          age: String(fm.age || "").trim(),
          mobile: String(fm.mobile || "").trim(),
          aadhaar: String(fm.aadhaar || "").trim(),
        }));
      const rawTotal = Number(d.totalFamilyMembers ?? flat.totalFamilyMembers) || 0;
      return {
        totalFamilyMembers: Math.max(1, rawTotal, archivedFamily.length > 0 ? archivedFamily.length + 1 : 1),
        familyMembers: archivedFamily,
      };
    })(),
    renterPhotoUrl: String(d.renterPhotoUrl ?? flat.renterPhotoUrl ?? "").trim(),
    aadhaarFrontUrl: String(d.aadhaarFrontUrl ?? flat.aadhaarFrontUrl ?? "").trim(),
    aadhaarBackUrl: String(d.aadhaarBackUrl ?? flat.aadhaarBackUrl ?? "").trim(),
    rentAmount: Math.max(0, Number(d.rentAmount ?? flat.rentAmount) || 0),
    electricityFixedRate: Math.max(0, Number(d.electricityFixedRate ?? flat.electricityFixedRate) || 0),
    pngFixedRate: Math.max(0, Number(d.pngFixedRate ?? flat.pngFixedRate) || 0),
    waterFixedRate: Math.max(0, Number(d.waterFixedRate ?? flat.waterFixedRate) || 0),
    electricityMeterNumber: String(d.electricityMeterNumber ?? flat.electricityMeterNumber ?? "").trim(),
    pngMeterNumber: String(d.pngMeterNumber ?? flat.pngMeterNumber ?? "").trim(),
    waterMeterNumber: String(d.waterMeterNumber ?? flat.waterMeterNumber ?? "").trim(),
    leaveReason: String(d.leaveReason ?? flat.leaveReason ?? existingMatch?.leaveReason ?? "").trim(),
    archivedAtMs: nowMs,
  };
  const resetFlat = {
    ...flat,
    leaveReason: "",
    flatName: nextFlatName,
    pngNumber: String(d.pngNumber ?? flat.pngNumber ?? ""),
    pngMeterNumber: String(d.pngMeterNumber ?? flat.pngMeterNumber ?? ""),
    waterNumber: String(d.waterNumber ?? flat.waterNumber ?? ""),
    waterMeterNumber: String(d.waterMeterNumber ?? flat.waterMeterNumber ?? ""),
    electricityMeterNumber: String(d.electricityMeterNumber ?? flat.electricityMeterNumber ?? ""),
    bhk: d.bhk ? { ...d.bhk } : flat.bhk ? { ...flat.bhk } : { flatLocation: "", rooms: 0, kitchen: 0, bathroom: 0, hall: 0 },
    checklist: d.checklist
      ? { ...d.checklist }
      : flat.checklist
      ? { ...flat.checklist }
      : { ...EMPTY_RESET_CHECKLIST },
    lastElectricityReading: Number(flat.lastElectricityReading) || 0,
    lastPngReading: Number(flat.lastPngReading) || 0,
    lastWaterReading: Number(flat.lastWaterReading) || 0,
    lastReadingMonth: flat.lastReadingMonth || "",
    balanceResetAtMs: nowMs,
    renterName: "",
    uniqueId: "",
    renterId: "",
    aadhaarNumber: "",
    mobileNumber: "",
    altMobileNumber: "",
    address: "",
    rentPaymentMode: "Advance",
    totalFamilyMembers: 0,
    familyMembers: [],
    renterStatus: "Vacant",
    status: "Vacant",
    shiftText: "",
    openingDue: 0,
    openingAdvance: 0,
    due: 0,
    advance: 0,
    joinDate: "",
    endDate: "",
    renterPhotoUrl: "",
    aadhaarFrontUrl: "",
    aadhaarBackUrl: "",
    rentAmount: 0,
    pngFixedRate: 0,
    waterFixedRate: 0,
    electricityFixedRate: 0,
    rentHistory: [],
    shiftedFromFlatId: "",
    shiftedFromFlatName: "",
    shiftedFromPropertyName: "",
    shiftedToFlatId: "",
    shiftedToFlatName: "",
    shiftedToPropertyName: "",
    shiftedDate: "",
    shiftedFromDate: "",
    carriedForwardDue: 0,
    carriedForwardAdvance: 0,
    carriedForwardAmount: 0,
    carriedForwardType: "",
  };
  const nextHistory = existingMatch
    ? existingHistory.map((h) => (h.id === existingMatch.id ? archivedRecord : h))
    : [archivedRecord, ...(existingHistory || [])];
  return { archivedRecord, resetFlat, nextHistory };
}

function isFlatVacantForShift(flat) {
  if (!flat) return false;
  const cleanName = String(flat.renterName || "").trim();
  const status = String(flat.renterStatus || flat.status || "").trim().toLowerCase();
  return !cleanName || status === "vacant" || status === "left" || status === "shifted";
}

const RENTER_PROFILE_LOCKED_FIELDS = new Set([
  "renterName",
  "aadhaarNumber",
  "mobileNumber",
  "altMobileNumber",
  "address",
  "totalFamilyMembers",
  "renterStatus",
  "joinDate",
  "endDate",
]);

function getRenterProfileAccessState(flat) {
  const isVacant = !flat || isFlatVacantForShift(flat);
  return {
    isVacant,
    isActive: !isVacant,
    fieldsDisabled: isVacant,
    statusLocked: isVacant,
    statusOptions: isVacant ? ["Vacant"] : ["Active", "Left"],
    canSaveRenterProfile: !isVacant,
  };
}

function buildVacantFlatsByProperty(properties, flats, currentFlatId) {
  const safeProps = Array.isArray(properties) ? properties : [];
  const safeFlats = Array.isArray(flats) ? flats : [];
  let totalVacantCount = 0;
  const groups = safeProps.map((property) => {
    const vacantFlats = safeFlats.filter(
      (f) => f && f.propertyId === property.id && f.id !== currentFlatId && isFlatVacantForShift(f)
    );
    totalVacantCount += vacantFlats.length;
    return { property, vacantFlats };
  });
  return { groups, totalVacantCount };
}

function calculateTenantNetBalanceForFlat(sourceFlat, bills = []) {
  if (!sourceFlat || !sourceFlat.id) {
    return {
      totalAdvance: 0,
      totalPaid: 0,
      totalBilled: 0,
      netBalance: 0,
      dueAmount: 0,
      advanceAmount: 0,
      carriedForwardAmount: 0,
      carriedForwardType: "",
      matchedBillCount: 0,
    };
  }
  const srcFlatId = String(sourceFlat.id || "").trim();
  const srcUid = String(sourceFlat.uniqueId || sourceFlat.renterId || "").trim().toLowerCase();
  const srcName = String(sourceFlat.renterName || "").trim().toLowerCase();
  const resetCutoff = Math.max(Number(sourceFlat.assignedAtMs) || 0, Number(sourceFlat.balanceResetAtMs) || 0);
  const matchedBills = (Array.isArray(bills) ? bills : [])
    .filter((b) => {
      if (!b || String(b.flatId || "").trim() !== srcFlatId) return false;
      const billCreatedMs = Number(b.createdAtMs) || 0;
      if (resetCutoff > 0 && billCreatedMs > 0 && billCreatedMs <= resetCutoff) return false;
      const billUid = String(b.renterId || b.uniqueId || "").trim().toLowerCase();
      const billName = String(b.renterName || "").trim().toLowerCase();
      if (srcUid && billUid && billUid !== "vacant") {
        if (srcUid !== billUid) return false;
      } else if (srcName && billName) {
        if (srcName !== billName) return false;
      }
      return true;
    })
    .sort(
      (a, b) =>
        String(a.billingMonthKey || "").localeCompare(String(b.billingMonthKey || "")) ||
        (Number(a.createdAtMs) || 0) - (Number(b.createdAtMs) || 0)
    );

  let totalAdvance = 0;
  let totalPaid = 0;
  let totalBilled = 0;

  let existingAdv = Math.max(
    0,
    roundMoney(Number(sourceFlat.openingAdvance ?? sourceFlat.carriedForwardAdvance) || 0)
  );
  let existingDue = Math.max(
    0,
    roundMoney(Number(sourceFlat.openingDue ?? sourceFlat.carriedForwardDue) || 0)
  );
  if (existingAdv === 0 && existingDue === 0) {
    const fallbackCf = Math.abs(roundMoney(Number(sourceFlat.carriedForwardAmount) || 0));
    if (fallbackCf > 0) {
      if (String(sourceFlat.carriedForwardType || "").toLowerCase() === "advance") {
        existingAdv = fallbackCf;
      } else {
        existingDue = fallbackCf;
      }
    }
  }

  if (matchedBills.length > 0) {
    const firstBill = matchedBills[0];
    const firstCarryAmt = Math.abs(roundMoney(Number(firstBill.carryForwardAmount) || 0));
    if (firstCarryAmt > 0) {
      if (String(firstBill.carryForwardType || "").toLowerCase() === "advance") {
        totalAdvance = roundMoney(totalAdvance + firstCarryAmt);
      } else {
        totalBilled = roundMoney(totalBilled + firstCarryAmt);
      }
    } else if (existingAdv > 0 || existingDue > 0) {
      totalAdvance = roundMoney(totalAdvance + existingAdv);
      totalBilled = roundMoney(totalBilled + existingDue);
    }
    for (const bill of matchedBills) {
      const paid = Math.max(0, roundMoney(Number(bill.totalAmountPaid) || 0));
      totalPaid = roundMoney(totalPaid + paid);

      const elecCharge = roundMoney(Number(bill.electricity?.charge) || 0);
      const pngCharge = roundMoney(Number(bill.pngGas?.charge) || 0);
      const waterCharge = roundMoney(Number(bill.water?.charge) || 0);
      const baseRent = Math.max(0, roundMoney(Number(bill.baseRent) || 0));
      const netAdd = roundMoney(Number(bill.netAdditional) || 0);
      const componentSum = roundMoney(baseRent + elecCharge + pngCharge + waterCharge + netAdd);

      let monthBilled = 0;
      if (componentSum > 0) {
        monthBilled = componentSum;
      } else {
        const bCarryAbs = Math.abs(roundMoney(Number(bill.carryForwardAmount) || 0));
        const signedCarry =
          String(bill.carryForwardType || "").toLowerCase() === "advance" ? -bCarryAbs : bCarryAbs;
        monthBilled = Math.max(0, roundMoney((Number(bill.grandTotalBilled) || 0) - signedCarry));
      }
      totalBilled = roundMoney(totalBilled + monthBilled);
    }
  } else {
    totalAdvance = existingAdv;
    totalBilled = existingDue;
  }

  const netBalance = roundMoney(totalAdvance + totalPaid - totalBilled);
  const dueAmount = netBalance < 0 ? roundMoney(Math.abs(netBalance)) : 0;
  const advanceAmount = netBalance > 0 ? roundMoney(netBalance) : 0;
  const carriedForwardAmount = dueAmount > 0 ? dueAmount : advanceAmount;
  const carriedForwardType = dueAmount > 0 ? "pending_due" : advanceAmount > 0 ? "advance" : "";
  return {
    totalAdvance,
    totalPaid,
    totalBilled,
    netBalance,
    dueAmount,
    advanceAmount,
    carriedForwardAmount,
    carriedForwardType,
    matchedBillCount: matchedBills.length,
  };
}

function executeFlatShiftTransfer({
  sourceFlat,
  sourceDraft = null,
  sourceProperty = null,
  targetFlat,
  targetProperty = null,
  existingHistory = [],
  bills = [],
  nowMs = Date.now(),
  serverBalanceOverride = null,
}) {
  if (!sourceFlat || !targetFlat) {
    return { ok: false, error: "Source or destination flat not found." };
  }
  if (sourceFlat.id === targetFlat.id) {
    return { ok: false, error: "Please select a different vacant flat." };
  }
  if (!isFlatVacantForShift(targetFlat)) {
    return { ok: false, error: "Selected destination flat is not vacant." };
  }
  const draftMatchesSource =
    sourceDraft && (!sourceDraft.flatId || sourceDraft.flatId === sourceFlat.id);
  const src = draftMatchesSource ? { ...sourceFlat, ...sourceDraft } : { ...sourceFlat };
  const cleanRenterName = String(src.renterName || "").trim();
  if (!cleanRenterName || String(src.renterStatus || "").trim() === "Vacant") {
    return { ok: false, error: "Current flat is vacant. Assign a renter before shifting." };
  }
  const resolvedUniqueId = String(sourceFlat.uniqueId || sourceFlat.renterId || "").trim();
  const resolvedRenterId = String(sourceFlat.renterId || sourceFlat.uniqueId || "").trim();
  const resolvedAadhaar = String(src.aadhaarNumber || "").trim();
  const resolvedMobile = String(src.mobileNumber || "").trim();
  const resolvedAltMobile = String(src.altMobileNumber || "").trim();
  const resolvedAddress = String(src.address || "").trim();
  const resolvedPaymentMode = String(src.rentPaymentMode || "Advance").trim() || "Advance";
  const rawFamilyList =
    Array.isArray(src.familyMembers) && src.familyMembers.length > 0
      ? src.familyMembers
      : Array.isArray(sourceFlat.familyMembers)
      ? sourceFlat.familyMembers
      : [];
  const clonedFamily = rawFamilyList
    .filter((fm) => fm && String(fm.name || "").trim() !== "")
    .map((fm, idx) => normalizeFamilyMemberItem(fm, `fm_${targetFlat.id}_${nowMs}_${idx}`));
  const resolvedTotalFamily = Math.max(
    clonedFamily.length > 0 ? clonedFamily.length + 1 : 1,
    Number(src.totalFamilyMembers ?? sourceFlat.totalFamilyMembers) || 0
  );
  const rawStatus = String(src.renterStatus || "Active").trim();
  const resolvedRenterStatus = rawStatus && rawStatus !== "Vacant" ? rawStatus : "Active";
  const resolvedJoinDate = String(src.joinDate || "").trim();
  const resolvedEndDate = String(src.endDate || "").trim();
  const resolvedShiftDate = getISTDateString(nowMs);
  const sourceDisplayName = formatShiftFlatLabel(sourceProperty?.name || "", sourceFlat.flatName || "");
  const targetDisplayName = formatShiftFlatLabel(targetProperty?.name || "", targetFlat.flatName || "");
  const oldShiftText = `Shifted to ${targetDisplayName}`;
  const newShiftText = `Shifted from ${sourceDisplayName} -> Present: ${targetDisplayName}`;
  const computedBalance = calculateTenantNetBalanceForFlat(sourceFlat, bills);
  let totalAdvance = computedBalance.totalAdvance;
  let totalPaid = computedBalance.totalPaid;
  let totalBilled = computedBalance.totalBilled;
  let netBalance = computedBalance.netBalance;
  let dueAmount = computedBalance.dueAmount;
  let advanceAmount = computedBalance.advanceAmount;
  if (serverBalanceOverride && typeof serverBalanceOverride === "object") {
    const hasSrvDue = Number.isFinite(Number(serverBalanceOverride.openingDue ?? serverBalanceOverride.dueAmount));
    const hasSrvAdv = Number.isFinite(Number(serverBalanceOverride.openingAdvance ?? serverBalanceOverride.advanceAmount));
    const hasSrvNet = Number.isFinite(Number(serverBalanceOverride.netBalance));
    if (hasSrvDue || hasSrvAdv || hasSrvNet) {
      totalAdvance = Number.isFinite(Number(serverBalanceOverride.totalAdvance))
        ? roundMoney(Number(serverBalanceOverride.totalAdvance))
        : totalAdvance;
      totalPaid = Number.isFinite(Number(serverBalanceOverride.totalPaid))
        ? roundMoney(Number(serverBalanceOverride.totalPaid))
        : totalPaid;
      totalBilled = Number.isFinite(Number(serverBalanceOverride.totalBilled))
        ? roundMoney(Number(serverBalanceOverride.totalBilled))
        : totalBilled;
      if (hasSrvNet) {
        netBalance = roundMoney(Number(serverBalanceOverride.netBalance));
        dueAmount = netBalance < 0 ? roundMoney(Math.abs(netBalance)) : 0;
        advanceAmount = netBalance > 0 ? roundMoney(netBalance) : 0;
      } else {
        dueAmount = hasSrvDue ? Math.max(0, roundMoney(Number(serverBalanceOverride.openingDue ?? serverBalanceOverride.dueAmount))) : 0;
        advanceAmount = hasSrvAdv ? Math.max(0, roundMoney(Number(serverBalanceOverride.openingAdvance ?? serverBalanceOverride.advanceAmount))) : 0;
        netBalance = roundMoney(advanceAmount - dueAmount);
      }
    }
  }
  const carriedForwardAmount = dueAmount > 0 ? dueAmount : advanceAmount > 0 ? advanceAmount : 0;
  const flatCarryType = dueAmount > 0 ? "pending_due" : advanceAmount > 0 ? "advance" : "";
  const carriedForwardType = dueAmount > 0 ? "pending_due" : advanceAmount > 0 ? "advance" : "settled";
  const resolvedRenterPhotoUrl = String(src.renterPhotoUrl || "").trim();
  const resolvedAadhaarFrontUrl = String(src.aadhaarFrontUrl || "").trim();
  const resolvedAadhaarBackUrl = String(src.aadhaarBackUrl || "").trim();
  const resolvedDriveFileIds =
    sourceFlat.driveFileIds && typeof sourceFlat.driveFileIds === "object"
      ? { ...sourceFlat.driveFileIds }
      : {};
  const uploadedDocCount = [resolvedRenterPhotoUrl, resolvedAadhaarFrontUrl, resolvedAadhaarBackUrl].filter(Boolean).length;
  const resolvedKycStatus = String(sourceFlat.kycStatus || "").trim() || `${uploadedDocCount}/3 Uploaded`;
  const resolvedRentAmount = Math.max(0, Number(src.rentAmount) || 0);
  const resolvedPngFixedRate = Math.max(0, Number(src.pngFixedRate) || 0);
  const resolvedWaterFixedRate = Math.max(0, Number(src.waterFixedRate) || 0);
  const resolvedElectricityFixedRate = Math.max(0, Number(src.electricityFixedRate) || 0);
  const srcChk = src.checklist && typeof src.checklist === "object" ? src.checklist : {};
  const resolvedChecklist = {
    ceilingFans: Math.max(0, Number(srcChk.ceilingFans) || 0),
    ledBulbsTubes: Math.max(0, Number(srcChk.ledBulbsTubes) || 0),
    geyserExhaust: Math.max(0, Number(srcChk.geyserExhaust) || 0),
    doorKeysHanded: Math.max(0, Number(srcChk.doorKeysHanded) || 0),
    subMeterSealStatus: String(srcChk.subMeterSealStatus || "Not Applicable"),
    wallPaintAndTaps: String(srcChk.wallPaintAndTaps || "Fresh / Good Condition"),
    remarks: String(srcChk.remarks || ""),
  };
  const targetRemainingBalance = dueAmount > 0 ? dueAmount : advanceAmount > 0 ? -advanceAmount : 0;

  // FIRST: copy old due & advance into openingDue & openingAdvance on the NEW record
  const shiftedTargetFlat = {
    ...targetFlat,
    id: targetFlat.id,
    propertyId: targetFlat.propertyId,
    flatName: targetFlat.flatName,
    pngNumber: targetFlat.pngNumber || "",
    pngMeterNumber: targetFlat.pngMeterNumber || "",
    waterNumber: targetFlat.waterNumber || "",
    waterMeterNumber: targetFlat.waterMeterNumber || "",
    electricityMeterNumber: targetFlat.electricityMeterNumber || "",
    lastElectricityReading: Number(targetFlat.lastElectricityReading) || 0,
    lastPngReading: Number(targetFlat.lastPngReading) || 0,
    lastWaterReading: Number(targetFlat.lastWaterReading) || 0,
    lastReadingMonth: targetFlat.lastReadingMonth || "",
    bhk: targetFlat.bhk ? { ...targetFlat.bhk } : { flatLocation: "", rooms: 2, kitchen: 1, bathroom: 1, hall: 1 },
    renterName: cleanRenterName,
    uniqueId: resolvedUniqueId,
    renterId: resolvedRenterId,
    aadhaarNumber: resolvedAadhaar,
    mobileNumber: resolvedMobile,
    altMobileNumber: resolvedAltMobile,
    address: resolvedAddress,
    rentPaymentMode: resolvedPaymentMode,
    totalFamilyMembers: resolvedTotalFamily,
    familyMembers: clonedFamily,
    renterStatus: "Active",
    status: "Active",
    shiftText: newShiftText,
    joinDate: resolvedJoinDate,
    endDate: "",
    assignedAtMs: nowMs,
    balanceResetAtMs: nowMs,
    openingDue: dueAmount,
    openingAdvance: advanceAmount,
    due: dueAmount,
    advance: advanceAmount,
    remainingBalance: targetRemainingBalance,
    shiftedFromFlatId: sourceFlat.id,
    shiftedFromFlatName: sourceDisplayName,
    shiftedFromPropertyName: sourceProperty?.name || "",
    shiftedDate: resolvedShiftDate,
    shiftedFromDate: resolvedShiftDate,
    shiftedToFlatId: "",
    shiftedToFlatName: "",
    shiftedToPropertyName: "",
    carriedForwardDue: dueAmount,
    carriedForwardAdvance: advanceAmount,
    carriedForwardAmount,
    carriedForwardType: flatCarryType,
    renterPhotoUrl: resolvedRenterPhotoUrl,
    aadhaarFrontUrl: resolvedAadhaarFrontUrl,
    aadhaarBackUrl: resolvedAadhaarBackUrl,
    driveFileIds: resolvedDriveFileIds,
    kycStatus: resolvedKycStatus,
    rentAmount: resolvedRentAmount,
    pngFixedRate: resolvedPngFixedRate,
    waterFixedRate: resolvedWaterFixedRate,
    electricityFixedRate: resolvedElectricityFixedRate,
    rentHistory: Array.isArray(sourceFlat.rentHistory) ? [...sourceFlat.rentHistory] : [],
    checklist: resolvedChecklist,
  };

  const srcUidLower = resolvedUniqueId.toLowerCase();
  const srcAadhaarDigits = normalizeAadhaarDigits(resolvedAadhaar);
  const srcNameLower = cleanRenterName.toLowerCase();
  const targetPropName = targetProperty?.name || sourceProperty?.name || "";
  const safeHistory = Array.isArray(existingHistory) ? existingHistory : [];
  const matchingSourceEntry = safeHistory.find((entry) => {
    if (!entry || entry.flatId !== sourceFlat.id || entry.status !== "Active") return false;
    const entryUid = String(entry.uniqueId || entry.renterId || "").trim().toLowerCase();
    const entryAadhaar = normalizeAadhaarDigits(entry.aadhaarNumber);
    const entryName = String(entry.renterName || "").trim().toLowerCase();
    return (
      (Boolean(srcUidLower) && entryUid === srcUidLower) ||
      (srcAadhaarDigits.length === 12 && entryAadhaar === srcAadhaarDigits) ||
      (Boolean(srcNameLower) && entryName === srcNameLower)
    );
  });
  const archivedRecordId = matchingSourceEntry?.id || `hist_${sourceFlat.id}_${resolvedUniqueId || resolvedRenterId || nowMs}`;
  const existingIds = new Set(safeHistory.map((h) => String(h?.id || "")));
  existingIds.add(archivedRecordId);
  let activeTargetId = `hist_${targetFlat.id}_${resolvedUniqueId || resolvedRenterId || nowMs}`;
  let idSuffix = 1;
  while (existingIds.has(activeTargetId)) {
    activeTargetId = `hist_${targetFlat.id}_${resolvedUniqueId || resolvedRenterId || nowMs}_${idSuffix++}`;
  }

  const activeTargetHistoryRecord = {
    id: activeTargetId,
    flatId: targetFlat.id,
    flatName: targetFlat.flatName,
    propertyId: targetFlat.propertyId,
    propertyName: targetPropName,
    renterId: resolvedRenterId || resolvedUniqueId,
    uniqueId: resolvedUniqueId || resolvedRenterId,
    renterName: cleanRenterName,
    aadhaarNumber: resolvedAadhaar,
    mobileNumber: resolvedMobile,
    altMobileNumber: resolvedAltMobile,
    address: resolvedAddress,
    rentPaymentMode: resolvedPaymentMode,
    totalFamilyMembers: resolvedTotalFamily || 1,
    familyMembers: clonedFamily.map((fm) => ({ ...fm })),
    status: "Active",
    shiftText: newShiftText,
    joinDate: resolvedJoinDate,
    endDate: "",
    openingDue: dueAmount,
    openingAdvance: advanceAmount,
    due: dueAmount,
    advance: advanceAmount,
    remainingBalance: targetRemainingBalance,
    shiftedFromFlatId: sourceFlat.id,
    shiftedFromFlatName: sourceDisplayName,
    shiftedFromPropertyName: sourceProperty?.name || "",
    shiftedDate: resolvedShiftDate,
    shiftedFromDate: resolvedShiftDate,
    shiftedToFlatId: "",
    shiftedToFlatName: "",
    shiftedToPropertyName: "",
    carriedForwardDue: dueAmount,
    carriedForwardAdvance: advanceAmount,
    carriedForwardAmount,
    carriedForwardType: flatCarryType,
    renterPhotoUrl: resolvedRenterPhotoUrl,
    aadhaarFrontUrl: resolvedAadhaarFrontUrl,
    aadhaarBackUrl: resolvedAadhaarBackUrl,
    rentAmount: resolvedRentAmount,
    pngFixedRate: resolvedPngFixedRate,
    waterFixedRate: resolvedWaterFixedRate,
    electricityFixedRate: resolvedElectricityFixedRate,
    electricityMeterNumber: String(targetFlat.electricityMeterNumber || ""),
    pngMeterNumber: String(targetFlat.pngMeterNumber || ""),
    waterMeterNumber: String(targetFlat.waterMeterNumber || ""),
    createdAtMs: nowMs,
  };

  // THEN: set old record status = "Shifted", shiftText = "Shifted to <New Property> - <New Flat>", due = 0, advance = 0
  const archivedShiftedRecord = {
    ...(matchingSourceEntry || {}),
    id: archivedRecordId,
    flatId: sourceFlat.id,
    flatName: sourceFlat.flatName || matchingSourceEntry?.flatName || "",
    propertyId: sourceFlat.propertyId || matchingSourceEntry?.propertyId || "",
    propertyName: sourceProperty?.name || matchingSourceEntry?.propertyName || "",
    renterId: resolvedRenterId || resolvedUniqueId || matchingSourceEntry?.renterId || "",
    uniqueId: resolvedUniqueId || resolvedRenterId || matchingSourceEntry?.uniqueId || "",
    renterName: cleanRenterName,
    mobileNumber: resolvedMobile,
    altMobileNumber: resolvedAltMobile,
    aadhaarNumber: resolvedAadhaar,
    address: resolvedAddress,
    rentPaymentMode: resolvedPaymentMode,
    totalFamilyMembers: resolvedTotalFamily || 1,
    familyMembers: clonedFamily.map((fm) => ({ ...fm })),
    status: "Shifted",
    shiftText: oldShiftText,
    joinDate: resolvedJoinDate,
    endDate: resolvedShiftDate,
    openingDue: 0,
    openingAdvance: 0,
    due: 0,
    advance: 0,
    remainingBalance: 0,
    shiftedToFlatId: targetFlat.id,
    shiftedToFlatName: targetDisplayName,
    shiftedToPropertyName: targetProperty?.name || "",
    shiftedDate: resolvedShiftDate,
    shiftedFromFlatId: sourceFlat.shiftedFromFlatId || matchingSourceEntry?.shiftedFromFlatId || "",
    shiftedFromFlatName: sourceFlat.shiftedFromFlatName || matchingSourceEntry?.shiftedFromFlatName || "",
    shiftedFromPropertyName: sourceFlat.shiftedFromPropertyName || matchingSourceEntry?.shiftedFromPropertyName || "",
    shiftedFromDate: sourceFlat.shiftedFromDate || sourceFlat.shiftedDate || matchingSourceEntry?.shiftedFromDate || "",
    carriedForwardDue: 0,
    carriedForwardAdvance: 0,
    carriedForwardAmount: 0,
    carriedForwardType: "",
    renterPhotoUrl: resolvedRenterPhotoUrl,
    aadhaarFrontUrl: resolvedAadhaarFrontUrl,
    aadhaarBackUrl: resolvedAadhaarBackUrl,
    rentAmount: resolvedRentAmount,
    pngFixedRate: resolvedPngFixedRate,
    waterFixedRate: resolvedWaterFixedRate,
    electricityFixedRate: resolvedElectricityFixedRate,
    electricityMeterNumber: String(sourceFlat.electricityMeterNumber || matchingSourceEntry?.electricityMeterNumber || ""),
    pngMeterNumber: String(sourceFlat.pngMeterNumber || matchingSourceEntry?.pngMeterNumber || ""),
    waterMeterNumber: String(sourceFlat.waterMeterNumber || matchingSourceEntry?.waterMeterNumber || ""),
    archivedAtMs: nowMs,
  };

  const vacatedSourceFlat = {
    ...sourceFlat,
    id: sourceFlat.id,
    propertyId: sourceFlat.propertyId,
    flatName: sourceFlat.flatName,
    pngNumber: sourceFlat.pngNumber || "",
    pngMeterNumber: sourceFlat.pngMeterNumber || "",
    waterNumber: sourceFlat.waterNumber || "",
    waterMeterNumber: sourceFlat.waterMeterNumber || "",
    electricityMeterNumber: sourceFlat.electricityMeterNumber || "",
    lastElectricityReading: Number(sourceFlat.lastElectricityReading) || 0,
    lastPngReading: Number(sourceFlat.lastPngReading) || 0,
    lastWaterReading: Number(sourceFlat.lastWaterReading) || 0,
    lastReadingMonth: sourceFlat.lastReadingMonth || "",
    bhk: sourceFlat.bhk ? { ...sourceFlat.bhk } : { flatLocation: "", rooms: 2, kitchen: 1, bathroom: 1, hall: 1 },
    balanceResetAtMs: nowMs,
    renterName: "",
    uniqueId: "",
    renterId: "",
    aadhaarNumber: "",
    mobileNumber: "",
    altMobileNumber: "",
    address: "",
    rentPaymentMode: "Advance",
    totalFamilyMembers: 0,
    familyMembers: [],
    renterStatus: "Vacant",
    status: "Vacant",
    shiftText: "",
    openingDue: 0,
    openingAdvance: 0,
    due: 0,
    advance: 0,
    remainingBalance: 0,
    joinDate: "",
    endDate: "",
    shiftedFromFlatId: "",
    shiftedFromFlatName: "",
    shiftedFromPropertyName: "",
    shiftedDate: "",
    shiftedFromDate: "",
    shiftedToFlatId: "",
    shiftedToFlatName: "",
    shiftedToPropertyName: "",
    carriedForwardDue: 0,
    carriedForwardAdvance: 0,
    carriedForwardAmount: 0,
    carriedForwardType: "",
    renterPhotoUrl: "",
    aadhaarFrontUrl: "",
    aadhaarBackUrl: "",
    driveFileIds: {},
    kycStatus: "0/3 Uploaded",
    rentAmount: 0,
    pngFixedRate: 0,
    waterFixedRate: 0,
    electricityFixedRate: 0,
    rentHistory: [],
    checklist: { ...EMPTY_RESET_CHECKLIST },
  };

  const updatedHistoryList = matchingSourceEntry
    ? safeHistory.map((entry) => (entry.id === matchingSourceEntry.id ? archivedShiftedRecord : entry))
    : [archivedShiftedRecord, ...safeHistory];
  const nextHistory = [activeTargetHistoryRecord, ...updatedHistoryList];
  return {
    ok: true,
    shiftedTargetFlat,
    vacatedSourceFlat,
    archivedShiftedRecord,
    activeTargetHistoryRecord,
    nextHistory,
    shiftDate: resolvedShiftDate,
    sourceDisplayName,
    targetDisplayName,
    oldShiftText,
    newShiftText,
    openingDue: dueAmount,
    openingAdvance: advanceAmount,
    totalAdvance,
    totalPaid,
    totalBilled,
    netBalance,
    dueAmount,
    advanceAmount,
    carriedForwardDue: dueAmount,
    carriedForwardAdvance: advanceAmount,
    carriedForwardAmount,
    carriedForwardType,
    transferredDocSummary: {
      renterPhotoUrl: resolvedRenterPhotoUrl,
      aadhaarFrontUrl: resolvedAadhaarFrontUrl,
      aadhaarBackUrl: resolvedAadhaarBackUrl,
      driveFileIds: resolvedDriveFileIds,
      kycStatus: resolvedKycStatus,
    },
  };
}

function isLeftStatusRecord(record) {
  if (!record) return false;
  return String(record.status || "").trim().toLowerCase() === "left";
}

function checkRenterReactivationEligibility(record, flats = []) {
  if (!record || !String(record.renterName || "").trim()) {
    return { canReactivate: false, reason: "invalid", error: "Renter record is missing a valid name." };
  }
  if (!isLeftStatusRecord(record)) {
    return { canReactivate: false, reason: "not_left", error: "Only renters with a 'Left' status can be reactivated." };
  }
  const recordUid = normalizeUniqueId(record.uniqueId || record.renterId || "");
  const recordNameLower = String(record.renterName || "").trim().toLowerCase();
  const safeFlats = Array.isArray(flats) ? flats : [];
  for (const f of safeFlats) {
    if (!f || isFlatVacantForShift(f)) continue;
    const flatUid = normalizeUniqueId(f.uniqueId || f.renterId || "");
    const flatNameLower = String(f.renterName || "").trim().toLowerCase();
    const matchesByUid = Boolean(recordUid) && Boolean(flatUid) && recordUid === flatUid;
    const matchesSameFlatByName =
      !recordUid && f.id === record.flatId && Boolean(recordNameLower) && flatNameLower === recordNameLower;
    if (matchesByUid || matchesSameFlatByName) {
      return {
        canReactivate: false,
        reason: "already_active",
        activeFlatId: f.id,
        activeFlatName: f.flatName || "another flat",
        error: `${record.renterName} is already active in ${f.flatName || "a flat"}.`,
      };
    }
  }
  return { canReactivate: true };
}

function pickDefaultReactivateSelection(record, groups = []) {
  const safeGroups = (Array.isArray(groups) ? groups : []).filter((g) => g.vacantFlats.length > 0);
  if (record?.flatId) {
    for (const g of safeGroups) {
      if (g.vacantFlats.some((f) => f.id === record.flatId)) {
        return { propertyId: g.property.id, flatId: record.flatId };
      }
    }
  }
  if (record?.propertyId) {
    for (const g of safeGroups) {
      if (g.property.id === record.propertyId && g.vacantFlats.length > 0) {
        return { propertyId: g.property.id, flatId: g.vacantFlats[0].id };
      }
    }
  }
  if (safeGroups.length > 0) {
    return { propertyId: safeGroups[0].property.id, flatId: safeGroups[0].vacantFlats[0].id };
  }
  return { propertyId: "", flatId: "" };
}

function executeRenterReactivation({
  record,
  targetFlat,
  targetProperty = null,
  flats = [],
  existingHistory = [],
  joinDate,
  nowMs = Date.now(),
}) {
  const eligibility = checkRenterReactivationEligibility(record, flats);
  if (!eligibility.canReactivate || !record) {
    return { ok: false, error: eligibility.error || "Unable to reactivate this renter." };
  }
  if (!targetFlat) {
    return { ok: false, error: "Please select a vacant flat to reactivate this renter." };
  }
  if (!isFlatVacantForShift(targetFlat)) {
    return { ok: false, error: `${targetFlat.flatName || "Selected flat"} is currently assigned to an active renter.` };
  }
  const resolvedJoinDate = String(joinDate || "").trim() || getISTDateString(nowMs);
  const resolvedUid = String(record.uniqueId || record.renterId || "").trim();
  const cleanName = String(record.renterName || "").trim();
  const cleanMobile = String(record.mobileNumber || "").trim();
  const cleanAltMobile = String(record.altMobileNumber || "").trim();
  const cleanAadhaar = String(record.aadhaarNumber || "").trim();
  const cleanAddress = String(record.address || "").trim();
  const clonedFamily = Array.isArray(record.familyMembers)
    ? record.familyMembers.map((fm) => ({
        id: String(fm?.id || ""),
        name: String(fm?.name || ""),
        relation: String(fm?.relation || "Family"),
        age: String(fm?.age || ""),
        mobile: String(fm?.mobile || ""),
        aadhaar: String(fm?.aadhaar || ""),
      }))
    : [];
  const resolvedTotalFamily = Math.max(1, clonedFamily.length + 1, Number(record.totalFamilyMembers) || 1);
  const photoUrl = String(record.renterPhotoUrl || "").trim();
  const frontUrl = String(record.aadhaarFrontUrl || "").trim();
  const backUrl = String(record.aadhaarBackUrl || "").trim();
  const docsUploaded = [photoUrl, frontUrl, backUrl].filter(Boolean).length;
  const reactivatedFlat = {
    ...targetFlat,
    id: targetFlat.id,
    propertyId: targetFlat.propertyId,
    flatName: targetFlat.flatName,
    pngNumber: targetFlat.pngNumber || "",
    pngMeterNumber: targetFlat.pngMeterNumber || "",
    waterNumber: targetFlat.waterNumber || "",
    waterMeterNumber: targetFlat.waterMeterNumber || "",
    electricityMeterNumber: targetFlat.electricityMeterNumber || "",
    bhk: targetFlat.bhk
      ? { ...targetFlat.bhk }
      : { flatLocation: "", rooms: 2, kitchen: 1, bathroom: 1, hall: 1 },
    renterName: cleanName,
    uniqueId: resolvedUid,
    renterId: resolvedUid,
    aadhaarNumber: cleanAadhaar,
    mobileNumber: cleanMobile,
    altMobileNumber: cleanAltMobile,
    address: cleanAddress,
    totalFamilyMembers: resolvedTotalFamily,
    familyMembers: clonedFamily,
    renterPhotoUrl: photoUrl,
    aadhaarFrontUrl: frontUrl,
    aadhaarBackUrl: backUrl,
    kycStatus: `${docsUploaded}/3 Uploaded`,
    renterStatus: "Active",
    joinDate: resolvedJoinDate,
    endDate: "",
    rentPaymentMode: "Advance",
    assignedAtMs: nowMs,
    balanceResetAtMs: nowMs,
    freshFinancialReset: true,
    rentAmount: "",
    electricityFixedRate: "",
    pngFixedRate: "",
    waterFixedRate: "",
    lastElectricityReading: Number(targetFlat.lastElectricityReading) || 0,
    lastPngReading: Number(targetFlat.lastPngReading) || 0,
    lastWaterReading: Number(targetFlat.lastWaterReading) || 0,
    lastReadingMonth: targetFlat.lastReadingMonth || "",
    rentHistory: [],
    shiftText: "",
    openingDue: 0,
    openingAdvance: 0,
    due: 0,
    advance: 0,
    shiftedFromFlatId: "",
    shiftedFromFlatName: "",
    shiftedFromPropertyName: "",
    shiftedToFlatId: "",
    shiftedToFlatName: "",
    shiftedToPropertyName: "",
    shiftedDate: "",
    shiftedFromDate: "",
    carriedForwardDue: 0,
    carriedForwardAdvance: 0,
    carriedForwardAmount: 0,
    carriedForwardType: "",
  };
  const newRecordId = buildUniqueHistoryRecordId(
    existingHistory,
    `hist_${targetFlat.id}_${resolvedUid || nowMs}_${nowMs}`,
    nowMs
  );
  const reactivatedFlatWithStayId = {
    ...reactivatedFlat,
    activeHistoryId: newRecordId,
  };
  const newActiveHistoryRecord = {
    id: newRecordId,
    flatId: targetFlat.id,
    flatName: targetFlat.flatName,
    propertyId: targetFlat.propertyId,
    propertyName: targetProperty?.name || "",
    renterId: resolvedUid,
    uniqueId: resolvedUid,
    renterName: cleanName,
    status: "Active",
    shiftText: "",
    openingDue: 0,
    openingAdvance: 0,
    due: 0,
    advance: 0,
    mobileNumber: cleanMobile,
    altMobileNumber: cleanAltMobile,
    aadhaarNumber: cleanAadhaar,
    address: cleanAddress,
    joinDate: resolvedJoinDate,
    endDate: "",
    rentPaymentMode: "Advance",
    totalFamilyMembers: resolvedTotalFamily,
    familyMembers: clonedFamily.map((fm) => ({ ...fm })),
    renterPhotoUrl: photoUrl,
    aadhaarFrontUrl: frontUrl,
    aadhaarBackUrl: backUrl,
    rentAmount: "",
    electricityFixedRate: "",
    pngFixedRate: "",
    waterFixedRate: "",
    electricityMeterNumber: targetFlat.electricityMeterNumber || "",
    pngMeterNumber: targetFlat.pngMeterNumber || "",
    waterMeterNumber: targetFlat.waterMeterNumber || "",
    shiftedFromFlatId: "",
    shiftedFromFlatName: "",
    shiftedFromPropertyName: "",
    shiftedToFlatId: "",
    shiftedToFlatName: "",
    shiftedToPropertyName: "",
    shiftedDate: "",
    shiftedFromDate: "",
    carriedForwardDue: 0,
    carriedForwardAdvance: 0,
    carriedForwardAmount: 0,
    carriedForwardType: "",
    reactivatedFromHistoryId: String(record.id || ""),
    assignedAtMs: nowMs,
    createdAtMs: nowMs,
  };
  const nextHistory = [
    newActiveHistoryRecord,
    ...(Array.isArray(existingHistory) ? existingHistory : []),
  ];
  return {
    ok: true,
    reactivatedFlat: reactivatedFlatWithStayId,
    newActiveHistoryRecord,
    nextHistory,
  };
}

function getResolvedFlatPrevReadings(flat, bills) {
  let elec = Number(flat?.lastElectricityReading) || 0;
  let png = Number(flat?.lastPngReading) || 0;
  let water = Number(flat?.lastWaterReading) || 0;
  if (!flat?.id) return { elec, png, water };
  for (const b of bills || []) {
    if (b.flatId !== flat.id) continue;
    elec = Math.max(elec, Number(b.electricity?.currentReading) || 0);
    png = Math.max(png, Number(b.pngGas?.currentReading) || 0);
    water = Math.max(water, Number(b.water?.currentReading) || 0);
  }
  return { elec, png, water };
}

function getResolvedFlatPrevReadingsForMonth(flat, bills, targetBillingMonthKey) {
  const flatLastElec = Number(flat?.lastElectricityReading) || 0;
  const flatLastPng = Number(flat?.lastPngReading) || 0;
  const flatLastWater = Number(flat?.lastWaterReading) || 0;
  if (!flat?.id) return { elec: flatLastElec, png: flatLastPng, water: flatLastWater };
  const targetKey = String(targetBillingMonthKey || "").trim();
  const flatBills = (bills || []).filter((b) => b && b.flatId === flat.id);
  const hasActiveTenant =
    Boolean(String(flat?.renterName || "").trim()) &&
    flat?.renterStatus !== "Left" &&
    flat?.renterStatus !== "Vacant";
  if (targetKey) {
    const exactBill = flatBills
      .filter((b) => {
        if (String(b.billingMonthKey || "").trim() !== targetKey) return false;
        return !hasActiveTenant || billBelongsToActiveTenant(flat, b);
      })
      .sort((a, b) => (Number(b.createdAtMs) || 0) - (Number(a.createdAtMs) || 0))[0];
    if (exactBill) {
      return {
        elec: Number(exactBill.electricity?.prevReading) || 0,
        png: Number(exactBill.pngGas?.prevReading) || 0,
        water: Number(exactBill.water?.prevReading) || 0,
      };
    }
  }
  const priorBills = flatBills
    .filter((b) => {
      const bKey = String(b.billingMonthKey || "").trim();
      if (!bKey) return false;
      if (!targetKey || bKey < targetKey) return true;
      return bKey === targetKey && hasActiveTenant && !billBelongsToActiveTenant(flat, b);
    })
    .sort((a, b) => {
      const mDiff = String(b.billingMonthKey || "").localeCompare(String(a.billingMonthKey || ""));
      if (mDiff !== 0) return mDiff;
      return (Number(b.createdAtMs) || 0) - (Number(a.createdAtMs) || 0);
    });
  const hasFutureBill =
    Boolean(targetKey) &&
    flatBills.some((b) => {
      const bKey = String(b.billingMonthKey || "").trim();
      if (!bKey) return false;
      if (bKey > targetKey) return true;
      return bKey === targetKey && (!hasActiveTenant || billBelongsToActiveTenant(flat, b));
    });
  const pickUtilityPrev = (getter, flatFallback) => {
    let fromPrior = 0;
    for (const b of priorBills) {
      const u = getter(b);
      const curr = Number(u?.currentReading);
      if (Number.isFinite(curr) && curr > 0) {
        fromPrior = curr;
        break;
      }
      const prev = Number(u?.prevReading);
      if (Number.isFinite(prev) && prev > 0) {
        fromPrior = prev;
        break;
      }
    }
    if (flatBills.length === 0 || !hasFutureBill) {
      return Math.max(fromPrior, flatFallback);
    }
    return fromPrior;
  };
  return {
    elec: pickUtilityPrev((b) => b.electricity, flatLastElec),
    png: pickUtilityPrev((b) => b.pngGas, flatLastPng),
    water: pickUtilityPrev((b) => b.water, flatLastWater),
  };
}

function toPositiveRate(value) {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return roundMoney(num);
}

function toNonNegativeRate(value) {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return roundMoney(num);
}

function getProfileFixedUtilityRates(flat, cachedRates) {
  const flatElec = toNonNegativeRate(flat?.electricityFixedRate ?? flat?.Elec_Rate ?? flat?.elecRate);
  const flatPng = toNonNegativeRate(flat?.pngFixedRate ?? flat?.PNG_Rate ?? flat?.pngRate);
  const flatWater = toNonNegativeRate(flat?.waterFixedRate ?? flat?.Water_Rate ?? flat?.waterRate);
  const cacheElec = cachedRates?.explicit ? toNonNegativeRate(cachedRates?.elec) : null;
  const cachePng = cachedRates?.explicit ? toNonNegativeRate(cachedRates?.png) : null;
  const cacheWater = cachedRates?.explicit ? toNonNegativeRate(cachedRates?.water) : null;
  return {
    elec: flatElec ?? cacheElec ?? 0,
    png: flatPng ?? cachePng ?? 0,
    water: flatWater ?? cacheWater ?? 0,
  };
}

function getResolvedFlatUtilityRates(flat, bills = [], cachedRates) {
  return getProfileFixedUtilityRates(flat, cachedRates);
}

function getResolvedFlatUtilityRatesForMonth(flat, targetMonthKey, flatBills = [], cachedRates) {
  const mk = extractMonthKeyFromDate(targetMonthKey);
  if (mk && Array.isArray(flatBills) && flatBills.length > 0) {
    const existingBill = flatBills.find(
      (b) => extractMonthKeyFromDate(b?.billingMonthKey) === mk && (!flat?.id || !b?.flatId || b.flatId === flat.id)
    );
    if (existingBill) {
      return {
        elec: toNonNegativeRate(existingBill.electricity?.ratePerUnit) ?? 0,
        png: toNonNegativeRate(existingBill.pngGas?.ratePerUnit) ?? 0,
        water: toNonNegativeRate(existingBill.water?.ratePerUnit) ?? 0,
        source: "locked_receipt",
      };
    }
  }
  const profileRates = getProfileFixedUtilityRates(flat, cachedRates);
  return {
    ...profileRates,
    source: "profile",
  };
}

function mergeFlatRatesAfterBill(flat) {
  return flat;
}

function isGoogleDriveLikeUrl(rawUrl) {
  const s = String(rawUrl || "").trim().toLowerCase();
  if (!s || s.startsWith("data:") || s.startsWith("blob:")) return false;
  return (
    s.includes("drive.google.com") ||
    s.includes("docs.google.com") ||
    s.includes("drive.usercontent.google.com") ||
    s.includes("lh3.googleusercontent.com") ||
    s.includes("googleusercontent.com")
  );
}

function extractGoogleDriveFileId(urlOrId) {
  const raw = String(urlOrId || "").trim();
  if (!raw || raw.startsWith("data:") || raw.startsWith("blob:")) return "";
  if (!/[/:.?=&\s]/.test(raw) && /^[a-zA-Z0-9_-]{8,}$/.test(raw)) return raw;
  const isHttp = /^https?:\/\//i.test(raw);
  if (isHttp && !isGoogleDriveLikeUrl(raw)) return "";
  let target = raw;
  if (raw.includes("%2F") || raw.includes("%3D") || raw.includes("%3F")) {
    try { target = decodeURIComponent(raw); } catch { target = raw; }
  }
  const pathMatch = /\/d\/([a-zA-Z0-9_-]{8,})/.exec(target);
  if (pathMatch?.[1] && pathMatch[1] !== "drive-viewer") return pathMatch[1];
  const queryMatch = /[?&]id=([a-zA-Z0-9_-]{8,})/.exec(target);
  if (queryMatch?.[1]) return queryMatch[1];
  return "";
}

function resolveLogTimestampMs(data) {
  if (typeof data.timestampMs === "number" && Number.isFinite(data.timestampMs)) {
    return data.timestampMs;
  }
  const createdAt = data.createdAt;
  if (createdAt && typeof createdAt === "object") {
    if (typeof createdAt.toMillis === "function") {
      const ms = createdAt.toMillis();
      if (Number.isFinite(ms)) return ms;
    }
    if (typeof createdAt.seconds === "number" && Number.isFinite(createdAt.seconds)) {
      const ns = typeof createdAt.nanoseconds === "number" && Number.isFinite(createdAt.nanoseconds) ? createdAt.nanoseconds : 0;
      return createdAt.seconds * 1000 + Math.floor(ns / 1e6);
    }
  }
  if (typeof createdAt === "number" && Number.isFinite(createdAt)) {
    return createdAt;
  }
  if (typeof createdAt === "string") {
    const parsed = Date.parse(createdAt);
    if (Number.isFinite(parsed)) return parsed;
  }
  if (typeof data.timestamp === "number" && Number.isFinite(data.timestamp)) {
    return data.timestamp;
  }
  if (typeof data.timestamp === "string") {
    const parsed = Date.parse(data.timestamp);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function planLoginLogsRetention(records, maxRecords = MAX_LOGIN_LOG_RECORDS, deleteBatchSize = LOGIN_LOG_CLEANUP_BATCH_SIZE) {
  const deduped = new Map();
  for (const rec of records) {
    if (!rec || !rec.id) continue;
    const prev = deduped.get(rec.id);
    if (!prev || rec.timestampMs >= prev.timestampMs) {
      deduped.set(rec.id, rec);
    }
  }
  const sortedAsc = Array.from(deduped.values()).sort((a, b) => {
    if (a.timestampMs !== b.timestampMs) return a.timestampMs - b.timestampMs;
    return String(a.id).localeCompare(String(b.id));
  });
  if (sortedAsc.length <= maxRecords) {
    return {
      toDelete: [],
      kept: sortedAsc.slice().reverse(),
    };
  }
  const batchSize = Math.max(1, Math.floor(deleteBatchSize));
  const excess = sortedAsc.length - maxRecords;
  const batchesToDelete = Math.ceil(excess / batchSize);
  const deleteCount = Math.min(sortedAsc.length, batchesToDelete * batchSize);
  return {
    toDelete: sortedAsc.slice(0, deleteCount),
    kept: sortedAsc.slice(deleteCount).reverse(),
  };
}

function normalizeRentSchedule(flat, persistedEntries) {
  const rawList = [
    ...(Array.isArray(flat?.rentHistory) ? flat.rentHistory : []),
    ...(Array.isArray(persistedEntries) ? persistedEntries : []),
  ];
  const joinMonthKey = extractMonthKeyFromDate(flat?.joinDate) || "0000-01";
  const joinDate = String(flat?.joinDate || "").trim();
  const byMonth = new Map();
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const amt = Number(item.amount);
    if (!Number.isFinite(amt) || amt < 0) continue;
    const mk =
      extractMonthKeyFromDate(item.effectiveMonthKey) ||
      extractMonthKeyFromDate(item.effectiveDate) ||
      joinMonthKey;
    const effDate = String(item.effectiveDate || "").trim() || (mk !== "0000-01" ? `${mk}-01` : "");
    const updatedAtMs = Number(item.updatedAtMs) || 0;
    const prev = byMonth.get(mk);
    if (!prev || updatedAtMs >= (prev.updatedAtMs || 0)) {
      byMonth.set(mk, {
        effectiveDate: effDate,
        effectiveMonthKey: mk,
        amount: Math.round(amt * 100) / 100,
        updatedAtMs,
      });
    }
  }
  const fallbackRent = Number(flat?.rentAmount) || 0;
  if (byMonth.size === 0 && fallbackRent > 0) {
    byMonth.set(joinMonthKey, {
      effectiveDate: joinDate || (joinMonthKey !== "0000-01" ? `${joinMonthKey}-01` : ""),
      effectiveMonthKey: joinMonthKey,
      amount: Math.round(fallbackRent * 100) / 100,
      updatedAtMs: 0,
    });
  }
  return Array.from(byMonth.values()).sort(
    (a, b) =>
      a.effectiveMonthKey.localeCompare(b.effectiveMonthKey) ||
      a.effectiveDate.localeCompare(b.effectiveDate) ||
      (a.updatedAtMs || 0) - (b.updatedAtMs || 0)
  );
}

function recordForwardRentChange(existingSchedule, flat, newAmount, effectiveDateOrMonth, nowMs = Date.now()) {
  const cleanAmt = Math.max(0, Math.round((Number(newAmount) || 0) * 100) / 100);
  const joinMonthKey = extractMonthKeyFromDate(flat?.joinDate) || "0000-01";
  const joinDate = String(flat?.joinDate || "").trim();
  const base = normalizeRentSchedule(flat, existingSchedule);
  const effMonthKey = extractMonthKeyFromDate(effectiveDateOrMonth) || joinMonthKey;
  const effDate = DATE_RE.test(String(effectiveDateOrMonth || "").trim())
    ? String(effectiveDateOrMonth).trim()
    : effMonthKey !== "0000-01"
    ? `${effMonthKey}-01`
    : joinDate;
  const prevFlatRent = Number(flat?.rentAmount) || 0;
  const hasEarlierThanEff = base.some((e) => e.effectiveMonthKey < effMonthKey);
  const nextList = [...base];
  if (!hasEarlierThanEff && prevFlatRent > 0 && effMonthKey > joinMonthKey && joinMonthKey !== "0000-01") {
    nextList.push({
      effectiveDate: joinDate || `${joinMonthKey}-01`,
      effectiveMonthKey: joinMonthKey,
      amount: prevFlatRent,
      updatedAtMs: 0,
    });
  }
  const filtered = nextList.filter((e) => e.effectiveMonthKey !== effMonthKey);
  filtered.push({
    effectiveDate: effDate,
    effectiveMonthKey: effMonthKey,
    amount: cleanAmt,
    updatedAtMs: nowMs,
  });
  return filtered.sort(
    (a, b) =>
      a.effectiveMonthKey.localeCompare(b.effectiveMonthKey) ||
      a.effectiveDate.localeCompare(b.effectiveDate) ||
      (a.updatedAtMs || 0) - (b.updatedAtMs || 0)
  );
}

function resolveRentForMonth(flat, targetMonthKey, flatBills = [], persistedEntries) {
  const mk = extractMonthKeyFromDate(targetMonthKey);
  if (!flat) {
    return { amount: 0, source: "vacant", effectiveFrom: "" };
  }
  if (mk && Array.isArray(flatBills) && flatBills.length > 0) {
    const existingBill = flatBills.find(
      (b) => extractMonthKeyFromDate(b?.billingMonthKey) === mk && (!flat.id || !b?.flatId || b.flatId === flat.id)
    );
    if (existingBill && Number.isFinite(Number(existingBill.baseRent))) {
      return {
        amount: Number(existingBill.baseRent) || 0,
        source: "locked_receipt",
        effectiveFrom: mk,
      };
    }
  }
  const hasRenter = Boolean(String(flat.renterName || "").trim());
  if (!hasRenter) {
    return { amount: 0, source: "vacant", effectiveFrom: "" };
  }
  const joinMonthKey = extractMonthKeyFromDate(flat.joinDate);
  const endMonthKey = extractMonthKeyFromDate(flat.endDate);
  const isLeft = String(flat.renterStatus || "").trim() === "Left";
  if (isLeft) {
    if (!endMonthKey || (mk && mk > endMonthKey)) {
      return { amount: 0, source: "after_checkout", effectiveFrom: endMonthKey };
    }
  } else if (endMonthKey && mk && mk > endMonthKey) {
    return { amount: 0, source: "after_checkout", effectiveFrom: endMonthKey };
  }
  if (joinMonthKey && mk && mk < joinMonthKey) {
    return { amount: 0, source: "before_join", effectiveFrom: joinMonthKey };
  }
  return {
    amount: Math.max(0, Number(flat.rentAmount) || 0),
    source: "profile",
    effectiveFrom: joinMonthKey,
  };
}

function isPastGeneratedReceipt(bill, flatBills = []) {
  if (!bill) return false;
  const mk = extractMonthKeyFromDate(bill.billingMonthKey);
  if (!mk) return false;
  return flatBills.some((b) => extractMonthKeyFromDate(b?.billingMonthKey) === mk);
}

function getRentScheduleKey(flat) {
  if (!flat) return "";
  const tenantTag = String(flat.uniqueId || flat.renterId || flat.renterName || "default").trim().toLowerCase();
  return `${flat.id || "flat"}__${tenantTag}`;
}

function getFlatRatesStorageKey(flat) {
  return getRentScheduleKey(flat);
}

function loadFlatUtilityRates(flat) {
  if (!flat) return null;
  const store = loadLocalFallback(STORAGE_KEYS.FLAT_RATES, {});
  const saved = store[getFlatRatesStorageKey(flat)];
  return saved && typeof saved === "object" ? saved : null;
}

function saveFlatUtilityRates(flat, rates, explicit = false) {
  if (!flat || !rates) return;
  const key = getFlatRatesStorageKey(flat);
  const store = loadLocalFallback(STORAGE_KEYS.FLAT_RATES, {});
  const prev = store[key] && typeof store[key] === "object" ? store[key] : {};
  const pick = (nextVal, prevVal) => {
    const n = Number(nextVal);
    if (explicit) return Number.isFinite(n) && n >= 0 ? roundMoney(n) : 0;
    if (Number.isFinite(n) && n > 0) return roundMoney(n);
    const p = Number(prevVal);
    return Number.isFinite(p) && p > 0 ? roundMoney(p) : 0;
  };
  store[key] = {
    elec: pick(rates.elec, prev.elec),
    png: pick(rates.png, prev.png),
    water: pick(rates.water, prev.water),
    explicit: Boolean(explicit),
    updatedAtMs: Date.now(),
  };
  saveLocalFallback(STORAGE_KEYS.FLAT_RATES, store);
}

function getFlatRentSchedule(flat) {
  if (!flat) return [];
  const store = loadLocalFallback(STORAGE_KEYS.RENT_SCHEDULES, {});
  const saved = Array.isArray(store[getRentScheduleKey(flat)]) ? store[getRentScheduleKey(flat)] : [];
  return normalizeRentSchedule(flat, saved);
}

function saveFlatRentSchedule(flat, schedule) {
  if (!flat) return;
  const store = loadLocalFallback(STORAGE_KEYS.RENT_SCHEDULES, {});
  store[getRentScheduleKey(flat)] = schedule;
  saveLocalFallback(STORAGE_KEYS.RENT_SCHEDULES, store);
}

function getResolvedFlatRentForMonth(flat, monthKey, flatBills = []) {
  return resolveRentForMonth(flat, monthKey, flatBills, getFlatRentSchedule(flat));
}

function buildDefaultRolePermissions(role = "viewer") {
  const r = String(role || "viewer").trim().toLowerCase();
  const map = {};
  for (const mod of SITE4_PERMISSION_MODULES) {
    map[mod.key] = r === "manager" ? Boolean(mod.defaultManager) : Boolean(mod.defaultViewer);
  }
  return map;
}

function normalizeRolePermissions(role, rawPermissions, rawAllowedModules) {
  const r = String(role || "").trim().toLowerCase();
  if (r !== "viewer" && r !== "manager") return null;
  const allowedSet = new Set(Array.isArray(rawAllowedModules) ? rawAllowedModules.map((x) => String(x || "").trim()) : []);
  const hasRawObj = rawPermissions && typeof rawPermissions === "object" && !Array.isArray(rawPermissions) && Object.keys(rawPermissions).length > 0;
  if (!hasRawObj && allowedSet.size === 0) {
    return buildDefaultRolePermissions(r);
  }
  const map = {};
  for (const mod of SITE4_PERMISSION_MODULES) {
    if (hasRawObj && mod.key in rawPermissions) {
      map[mod.key] = Boolean(rawPermissions[mod.key]);
    } else if (allowedSet.size > 0) {
      map[mod.key] = allowedSet.has(mod.key);
    } else {
      map[mod.key] = false;
    }
  }
  return map;
}

function buildRolePermissionsPayload(role, permissionsMap) {
  const r = String(role || "").trim().toLowerCase();
  if (r !== "viewer" && r !== "manager") {
    return {
      permissions: {},
      allowedModules: [],
      accessLevel: r === "admin" ? "full" : "renter",
      portalScope: r === "admin" ? "site2" : "site3",
    };
  }
  const normalized = normalizeRolePermissions(r, permissionsMap, null) || buildDefaultRolePermissions(r);
  const allowedModules = SITE4_PERMISSION_MODULES.filter((m) => Boolean(normalized[m.key])).map((m) => m.key);
  return {
    permissions: normalized,
    allowedModules,
    accessLevel: r === "manager" ? "manage" : "view_only",
    portalScope: "site4",
  };
}

function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function iconHtml(name, cls = "h-4 w-4") {
  return `<i data-lucide="${name}" class="${cls}"></i>`;
}

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons();
  }
}

function formatINR(amount) {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(safe));
}

function formatMonthLabel(monthKey) {
  return formatISTMonthLabel(monthKey);
}

function formatAadhaarNumber(raw) {
  const digits = String(raw || "").replace(/\D/g, "").slice(0, 12);
  if (digits.length <= 4) return digits;
  if (digits.length <= 8) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8)}`;
}

function normalizeAadhaarDigits(raw) {
  return String(raw || "").replace(/\D/g, "").slice(0, 12);
}

function formatAadhaarInputWithCursor(rawValue, selectionStart) {
  const str = String(rawValue ?? "");
  const formatted = formatAadhaarNumber(str);
  const pos =
    typeof selectionStart === "number" && Number.isFinite(selectionStart)
      ? Math.max(0, Math.min(selectionStart, str.length))
      : str.length;
  const digitsBeforeCursor = Math.min(12, str.slice(0, pos).replace(/\D/g, "").length);
  if (digitsBeforeCursor === 0) return { value: formatted, cursor: 0 };
  let seenDigits = 0;
  let newCursor = formatted.length;
  for (let i = 0; i < formatted.length; i++) {
    if (/\d/.test(formatted[i])) {
      seenDigits += 1;
      if (seenDigits === digitsBeforeCursor) {
        newCursor = i + 1;
        break;
      }
    }
  }
  return { value: formatted, cursor: newCursor };
}

function applyAadhaarMaskToInput(inputEl) {
  if (!inputEl || !("value" in inputEl)) return "";
  const { value, cursor } = formatAadhaarInputWithCursor(inputEl.value, inputEl.selectionStart);
  if (inputEl.value !== value) {
    inputEl.value = value;
    try {
      if (typeof inputEl.setSelectionRange === "function") {
        inputEl.setSelectionRange(cursor, cursor);
      }
    } catch {}
  }
  return value;
}

function validateOptionalAadhaar(raw) {
  const digits = normalizeAadhaarDigits(raw);
  const formatted = formatAadhaarNumber(digits);
  if (digits.length === 0 || digits.length === 12) {
    return { valid: true, digits, formatted, error: "" };
  }
  return {
    valid: false,
    digits,
    formatted,
    error: "Please enter a complete 12-digit Aadhaar Number (XXXX-XXXX-XXXX) or leave it blank.",
  };
}

function extractIndianPhoneDigits(raw) {
  const str = String(raw ?? "").trim();
  if (!str) return "";
  if (/^\+\s*9?1?$/.test(str)) return "";
  const plus91Match = str.match(/^\+\s*91[\s-]*(.*)$/);
  if (plus91Match) {
    return plus91Match[1].replace(/\D/g, "").slice(0, INDIAN_PHONE_DIGIT_LENGTH);
  }
  const brokenPrefixMatch = str.match(/^\+9\s+(.*)$/);
  if (brokenPrefixMatch) {
    return brokenPrefixMatch[1].replace(/\D/g, "").slice(0, INDIAN_PHONE_DIGIT_LENGTH);
  }
  const allDigits = str.replace(/\D/g, "");
  if (!allDigits) return "";
  if (allDigits.length === 12 && allDigits.startsWith("91")) {
    return allDigits.slice(2, 12);
  }
  if (allDigits.length === 11 && allDigits.startsWith("0")) {
    return allDigits.slice(1, 11);
  }
  return allDigits.slice(0, INDIAN_PHONE_DIGIT_LENGTH);
}

function formatIndianPhoneDisplay(raw) {
  return `${INDIAN_PHONE_PREFIX}${extractIndianPhoneDigits(raw)}`;
}

function formatIndianPhoneForStorage(raw) {
  const digits = extractIndianPhoneDigits(raw);
  return digits ? `${INDIAN_PHONE_STORAGE_PREFIX}${digits}` : "";
}

function formatIndianPhoneInputWithCursor(rawValue, selectionStart) {
  const raw = String(rawValue ?? "");
  const digits = extractIndianPhoneDigits(raw);
  const value = `${INDIAN_PHONE_PREFIX}${digits}`;
  if (selectionStart === null || selectionStart === undefined) {
    return { value, digits, cursorPos: value.length };
  }
  const prefixMatch = raw.match(/^\s*\+\s*91[\s-]*/);
  const subscriberStartIdx = prefixMatch ? prefixMatch[0].length : 0;
  if (selectionStart <= subscriberStartIdx) {
    return { value, digits, cursorPos: INDIAN_PHONE_PREFIX.length };
  }
  const digitsBeforeCaret = raw
    .slice(subscriberStartIdx, selectionStart)
    .replace(/\D/g, "")
    .slice(0, INDIAN_PHONE_DIGIT_LENGTH).length;
  const cursorPos = Math.min(value.length, INDIAN_PHONE_PREFIX.length + digitsBeforeCaret);
  return { value, digits, cursorPos };
}

function applyIndianPhoneMaskToInput(inputEl) {
  if (!(inputEl instanceof HTMLInputElement)) return INDIAN_PHONE_PREFIX;
  const sel = typeof inputEl.selectionStart === "number" ? inputEl.selectionStart : null;
  const { value, cursorPos } = formatIndianPhoneInputWithCursor(inputEl.value, sel);
  if (inputEl.value !== value) {
    inputEl.value = value;
  }
  try {
    if (document.activeElement === inputEl && typeof inputEl.setSelectionRange === "function") {
      inputEl.setSelectionRange(cursorPos, cursorPos);
    }
  } catch {}
  return value;
}

function clampIndianPhoneCaret(inputEl) {
  if (!(inputEl instanceof HTMLInputElement)) return;
  if (!inputEl.value.startsWith(INDIAN_PHONE_PREFIX)) {
    applyIndianPhoneMaskToInput(inputEl);
  }
  try {
    if (typeof inputEl.selectionStart === "number" && typeof inputEl.selectionEnd === "number") {
      const minPos = INDIAN_PHONE_PREFIX.length;
      if (inputEl.selectionStart < minPos || inputEl.selectionEnd < minPos) {
        const nextStart = Math.max(minPos, inputEl.selectionStart);
        const nextEnd = Math.max(nextStart, inputEl.selectionEnd);
        inputEl.setSelectionRange(nextStart, nextEnd);
      }
    }
  } catch {}
}

function validateIndianPhone(raw, options = {}) {
  const label = options.label || "Mobile Number";
  const required = Boolean(options.required);
  const digits = extractIndianPhoneDigits(raw);
  const formattedDisplay = `${INDIAN_PHONE_PREFIX}${digits}`;
  if (digits.length === 0) {
    if (required) {
      return {
        valid: false,
        digits: "",
        formattedDisplay,
        formattedStorage: "",
        error: `${label} is required (enter 10 digits after +91).`,
      };
    }
    return { valid: true, digits: "", formattedDisplay, formattedStorage: "", error: "" };
  }
  if (digits.length !== INDIAN_PHONE_DIGIT_LENGTH) {
    return {
      valid: false,
      digits,
      formattedDisplay,
      formattedStorage: "",
      error: `${label} must be exactly 10 numeric digits after +91.`,
    };
  }
  return {
    valid: true,
    digits,
    formattedDisplay,
    formattedStorage: `${INDIAN_PHONE_STORAGE_PREFIX}${digits}`,
    error: "",
  };
}

function normalizeUniqueId(raw) {
  if (raw === null || raw === undefined) return "";
  return String(raw).replace(/\D/g, "").trim();
}

function normalizePropertyName(name) {
  return String(name || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function sortPropertiesByName(properties) {
  return [...(properties || [])].sort((a, b) =>
    String(a.name || "").trim().localeCompare(String(b.name || "").trim(), undefined, {
      sensitivity: "base",
      numeric: true,
    })
  );
}

function hasDuplicatePropertyName(properties, candidateName, excludeId) {
  const norm = normalizePropertyName(candidateName);
  if (!norm) return false;
  return (properties || []).some(
    (p) => p.id !== excludeId && normalizePropertyName(p.name) === norm
  );
}

function isUniqueIdTakenLocally(rawUniqueId, flats, renterHistory, usedUniqueIds = []) {
  const target = normalizeUniqueId(rawUniqueId);
  if (!target) return false;
  for (const id of usedUniqueIds) {
    if (normalizeUniqueId(id) === target) return true;
  }
  for (const flat of flats) {
    const flatUnique = normalizeUniqueId(flat.uniqueId || flat.renterId);
    if (flatUnique && flatUnique === target) return true;
  }
  for (const entry of renterHistory) {
    const histUnique = normalizeUniqueId(entry.uniqueId || entry.renterId);
    if (histUnique && histUnique === target) return true;
  }
  return false;
}

function computeNextSequentialUniqueId(workspace = {}, users = [], extraUsedUid = "") {
  const baseNum = 100;
  let maxNum = baseNum;
  const usedSet = new Set();
  const registerUid = (raw) => {
    const clean = normalizeUniqueId(raw);
    if (!clean) return;
    usedSet.add(clean);
    const parsed = parseInt(clean, 10);
    if (Number.isFinite(parsed) && parsed > maxNum && parsed < 1000000) {
      maxNum = parsed;
    }
  };
  const ws = workspace && typeof workspace === "object" ? workspace : {};
  for (const id of Array.isArray(ws.usedUniqueIds) ? ws.usedUniqueIds : []) {
    registerUid(id);
  }
  for (const rec of Array.isArray(ws.usedUniqueIdRecords) ? ws.usedUniqueIdRecords : []) {
    if (rec) registerUid(rec.uniqueId);
  }
  for (const f of Array.isArray(ws.flats) ? ws.flats : []) {
    if (f) registerUid(f.uniqueId || f.renterId);
  }
  for (const h of Array.isArray(ws.renterHistory) ? ws.renterHistory : []) {
    if (h) registerUid(h.uniqueId || h.renterId);
  }
  for (const b of Array.isArray(ws.bills) ? ws.bills : []) {
    if (b) registerUid(b.uniqueId || b.renterId);
  }
  for (const u of Array.isArray(users) ? users : []) {
    if (u) registerUid(u.uniqueId || u.renterId);
  }
  if (extraUsedUid) registerUid(extraUsedUid);
  let nextNum = maxNum + 1;
  while (usedSet.has(String(nextNum))) {
    nextNum += 1;
  }
  return String(nextNum);
}

function isFlatVacantForRenter(flat) {
  if (!flat) return false;
  const cleanRenterName = String(flat.renterName || "").trim();
  return !cleanRenterName || flat.renterStatus === "Left";
}

function canSubmitWithUniqueId({ uniqueId, status, hasFlats, isSubmitting }) {
  const cleanRaw = String(uniqueId || "").trim();
  if (!hasFlats || isSubmitting) return false;
  if (status === "matched_aadhaar") return Boolean(cleanRaw);
  if (status === "taken" || status === "checking") return false;
  return true;
}

function calculateAutoLateFee(billingDateStr, dueDayOfMonth = 5, dailyFine = 100, baseRent = 15000) {
  const day = parseISTDayOfMonth(billingDateStr);
  if (!day) return { daysLate: 0, fee: 0 };
  const daysLate = Math.max(0, day - dueDayOfMonth);
  const rawFee = daysLate * Math.max(0, dailyFine);
  const cap = baseRent > 0 ? Math.round(baseRent * 0.25) : rawFee;
  return { daysLate, fee: Math.min(rawFee, cap) };
}

function sumSplitInstallments(installments) {
  return roundMoney(
    (installments || []).reduce(
      (acc, item) => acc + (Number.isFinite(Number(item.amount)) ? Number(item.amount) : 0),
      0
    )
  );
}

function computePortfolioPnL(bills, expenses, flats = [], selectedPropertyId = null, maintenanceExpenses = []) {
  const propFilter = typeof selectedPropertyId === "string" && selectedPropertyId.trim() ? selectedPropertyId.trim() : null;
  const scopedFlats = propFilter
    ? (flats || []).filter((f) => f && f.propertyId === propFilter)
    : (flats || []);
  const scopedFlatIdSet = new Set(scopedFlats.map((f) => f.id));
  const scopedBills = propFilter
    ? (bills || []).filter((b) => b && (b.propertyId === propFilter || scopedFlatIdSet.has(b.flatId)))
    : (bills || []);

  let totalCollected = 0;
  let totalPendingDue = 0;
  let latestReceiptCount = 0;

  if (Array.isArray(scopedFlats) && scopedFlats.length > 0) {
    for (const flat of scopedFlats) {
      const summary = getFlatStatusSummary(flat, scopedBills);
      const latest = summary.latestBill;
      if (!latest) continue;
      latestReceiptCount += 1;
      totalCollected = roundMoney(totalCollected + Math.max(0, Number(latest.totalAmountPaid) || 0));
      if (summary.pendingDue > 0) {
        totalPendingDue = roundMoney(totalPendingDue + summary.pendingDue);
      }
    }
  } else if (!propFilter) {
    const latestByFlat = new Map();
    for (const bill of scopedBills) {
      if (!bill || !bill.flatId) continue;
      const existing = latestByFlat.get(bill.flatId);
      const cmp = existing
        ? resolveBillMonthKey(bill).localeCompare(resolveBillMonthKey(existing)) ||
          (Number(bill.createdAtMs) || 0) - (Number(existing.createdAtMs) || 0)
        : 1;
      if (!existing || cmp >= 0) {
        latestByFlat.set(bill.flatId, bill);
      }
    }
    for (const latest of latestByFlat.values()) {
      latestReceiptCount += 1;
      totalCollected = roundMoney(totalCollected + Math.max(0, Number(latest.totalAmountPaid) || 0));
      const rawBal = Number.isFinite(Number(latest.closingBalance))
        ? roundMoney(Number(latest.closingBalance))
        : roundMoney((Number(latest.grandTotalBilled) || 0) - (Number(latest.totalAmountPaid) || 0));
      if (rawBal > 0) {
        totalPendingDue = roundMoney(totalPendingDue + rawBal);
      }
    }
  }

  const profit = Math.max(0, roundMoney(totalCollected));
  const loss = Math.max(0, roundMoney(totalPendingDue));
  return {
    totalCollected: profit,
    totalExpenses: 0,
    ownerMaintenanceLoss: 0,
    totalPendingDue: loss,
    latestReceiptCount,
    profit,
    loss,
    filteredPropertyId: propFilter,
  };
}

function isDuplicateUserIdInFirebase(accounts, candidateUserId, excludeDocId = "") {
  const norm = String(candidateUserId || "").trim().toLowerCase();
  if (!norm) return false;
  const digits = normalizeUniqueId(candidateUserId);
  return (accounts || []).some((acc) => {
    if (!acc || (excludeDocId && acc.id === excludeDocId)) return false;
    const uid = String(acc.userId || "").trim().toLowerCase();
    const rid = String(acc.renterId || "").trim().toLowerCase();
    const docId = String(acc.id || "").trim().toLowerCase();
    if (uid === norm || rid === norm || docId === norm) return true;
    if (digits && digits.length >= 3) {
      if (normalizeUniqueId(acc.userId) === digits || normalizeUniqueId(acc.renterId) === digits) {
        return true;
      }
    }
    return false;
  });
}

function verifySingleDeviceSessionOnLoad({
  localSession,
  liveUsers,
  users,
  remoteActiveSessionToken = null,
  remoteActiveToken = null,
}) {
  const hasIdentity = Boolean(
    localSession &&
    (String(localSession.email || "").trim() ||
      String(localSession.id || "").trim() ||
      String(localSession.userId || "").trim())
  );
  if (!hasIdentity || !String(localSession.sessionToken || "").trim()) {
    return { valid: false, reason: "missing_session" };
  }
  const userPool = Array.isArray(liveUsers) ? liveUsers : Array.isArray(users) ? users : [];
  const normEmail = String(localSession.email || "").trim().toLowerCase();
  const normUid = String(localSession.userId || "").trim().toUpperCase();
  const localToken = String(localSession.sessionToken || "").trim();
  const matchedUser = userPool.find(
    (u) =>
      u &&
      ((localSession.id && u.id === localSession.id) ||
        (normEmail && String(u.email || "").trim().toLowerCase() === normEmail) ||
        (normUid && String(u.userId || "").trim().toUpperCase() === normUid))
  );
  if (userPool.length > 0 && !matchedUser) {
    return { valid: false, reason: "deleted" };
  }
  if (matchedUser && isUserAccountBlocked(matchedUser)) {
    return { valid: false, reason: "blocked" };
  }
  const resolvedRemoteToken = remoteActiveSessionToken ?? remoteActiveToken ?? "";
  const remoteToken = resolvedRemoteToken ? String(resolvedRemoteToken).trim() : "";
  if (remoteToken && localToken && remoteToken !== localToken) {
    return { valid: false, reason: "session_conflict" };
  }
  return { valid: true, reason: "ok" };
}

function collectCascadingDeleteArtifacts(workspaceOrParams, options = {}) {
  const isSingleParam =
    workspaceOrParams &&
    typeof workspaceOrParams === "object" &&
    ("kind" in workspaceOrParams || "targetId" in workspaceOrParams);
  const ws = isSingleParam ? workspaceOrParams : workspaceOrParams || EMPTY_WORKSPACE;
  const opts = isSingleParam ? workspaceOrParams : options || {};
  const isPropertyDelete = opts.kind === "property";
  const targetPropertyId = isPropertyDelete
    ? String(opts.propertyId || opts.targetId || "").trim()
    : "";
  const targetFlatId = !isPropertyDelete
    ? String(opts.flatId || opts.targetId || "").trim()
    : "";
  const targetFlats = (ws.flats || []).filter((f) =>
    isPropertyDelete ? f.propertyId === targetPropertyId : f.id === targetFlatId
  );
  const deletedFlatIds = targetFlats.map((f) => f.id);
  if (!isPropertyDelete && targetFlatId && !deletedFlatIds.includes(targetFlatId)) {
    deletedFlatIds.push(targetFlatId);
  }
  const flatIdSet = new Set(deletedFlatIds);
  const targetProperty = isPropertyDelete
    ? (ws.properties || []).find((p) => p.id === targetPropertyId)
    : targetFlats[0]
    ? (ws.properties || []).find((p) => p.id === targetFlats[0].propertyId)
    : null;
  const targetPropNameNorm = normalizePropertyName(targetProperty?.name || "");
  const targetHistory = (ws.renterHistory || []).filter((h) => {
    if (flatIdSet.has(h.flatId)) return true;
    if (isPropertyDelete && h.propertyId && h.propertyId === targetPropertyId) return true;
    if (isPropertyDelete && targetPropNameNorm && normalizePropertyName(h.propertyName) === targetPropNameNorm) return true;
    return false;
  });
  const targetBills = (ws.bills || []).filter((b) => {
    if (flatIdSet.has(b.flatId)) return true;
    if (isPropertyDelete && b.propertyId === targetPropertyId) return true;
    return false;
  });
  const uniqueIdSet = new Set();
  const addUid = (raw) => {
    const clean = String(raw || "").trim();
    if (clean && clean.toUpperCase() !== "VACANT") uniqueIdSet.add(clean);
    const digits = normalizeUniqueId(clean);
    if (digits) uniqueIdSet.add(digits);
  };
  for (const f of targetFlats) {
    addUid(f.uniqueId);
    addUid(f.renterId);
  }
  for (const h of targetHistory) {
    addUid(h.uniqueId);
    addUid(h.renterId);
  }
  for (const b of targetBills) {
    addUid(b.renterId);
    addUid(b.uniqueId);
  }
  const driveFileIdSet = new Set();
  const addDriveUrl = (urlOrId) => {
    const fid = extractGoogleDriveFileId(urlOrId);
    if (fid) driveFileIdSet.add(fid);
  };
  for (const f of targetFlats) {
    addDriveUrl(f.renterPhotoUrl);
    addDriveUrl(f.aadhaarFrontUrl);
    addDriveUrl(f.aadhaarBackUrl);
  }
  for (const h of targetHistory) {
    addDriveUrl(h.renterPhotoUrl);
    addDriveUrl(h.aadhaarFrontUrl);
    addDriveUrl(h.aadhaarBackUrl);
  }
  for (const b of targetBills) {
    addDriveUrl(b.electricity?.photoUrl);
    addDriveUrl(b.electricity?.driveLink);
    addDriveUrl(b.pngGas?.photoUrl);
    addDriveUrl(b.pngGas?.driveLink);
    addDriveUrl(b.water?.photoUrl);
    addDriveUrl(b.water?.driveLink);
    addDriveUrl(b.paymentProofUrl);
    addDriveUrl(b.paymentProofDriveLink);
  }
  const deletedBillIds = targetBills.map((b) => b.id);
  const deletedRenterHistoryIds = targetHistory.map((h) => h.id);
  const deletedUniqueIds = Array.from(uniqueIdSet);
  const deletedDriveFileIds = Array.from(driveFileIdSet);
  const nextWorkspace = {
    ...ws,
    properties: isPropertyDelete
      ? (ws.properties || []).filter((p) => p.id !== targetPropertyId)
      : ws.properties || [],
    flats: (ws.flats || []).filter((f) => !flatIdSet.has(f.id)),
    bills: (ws.bills || []).filter((b) => !deletedBillIds.includes(b.id)),
    renterHistory: (ws.renterHistory || []).filter((h) => !deletedRenterHistoryIds.includes(h.id)),
    expenses: isPropertyDelete
      ? (ws.expenses || []).filter((e) => e.propertyId !== targetPropertyId)
      : ws.expenses || [],
    messages: (ws.messages || []).filter((m) => !flatIdSet.has(m.flatId)),
    usedUniqueIds: (ws.usedUniqueIds || []).filter((id) => {
      const clean = String(id || "").trim();
      const digits = normalizeUniqueId(clean);
      return !uniqueIdSet.has(clean) && (!digits || !uniqueIdSet.has(digits));
    }),
  };
  return {
    deletedFlatIds,
    deletedBillIds,
    deletedRenterHistoryIds,
    deletedUniqueIds,
    deletedDriveFileIds,
    driveFileIds: deletedDriveFileIds,
    nextWorkspace,
  };
}

function hasConfiguredUpiId(rawBillOrUpi) {
  const raw =
    typeof rawBillOrUpi === "string"
      ? rawBillOrUpi
      : rawBillOrUpi && typeof rawBillOrUpi === "object"
      ? rawBillOrUpi.upiId
      : "";
  const trimmed = String(raw || "").trim();
  return Boolean(trimmed && trimmed.toLowerCase() !== "not configured" && trimmed !== "—");
}

function buildUpiPaymentUri({ upiId, upiName, amount }) {
  if (!hasConfiguredUpiId(upiId)) return "";
  const pa = String(upiId || "").trim().replace(/\s+/g, "").toLowerCase();
  if (!pa || !pa.includes("@")) return "";
  const cleanName =
    String(upiName || "Landlord")
      .replace(/[^a-zA-Z0-9 ]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 50)
      .trim() || "Landlord";
  const numericAmount = Math.max(0, roundMoney(Number(amount) || 0));
  const encodedPa = encodeURIComponent(pa).replace(/%40/g, "@");
  const parts = [
    `pa=${encodedPa}`,
    `pn=${encodeURIComponent(cleanName)}`,
  ];
  if (numericAmount > 0) {
    parts.push(`am=${numericAmount.toFixed(2)}`);
  }
  parts.push("cu=INR");
  return `upi://pay?${parts.join("&")}`;
}

function checkAadhaarRenterStatus(aadhaarRaw, history, currentFlatId) {
  const digits = normalizeAadhaarDigits(aadhaarRaw);
  if (digits.length < 12) return { status: "INCOMPLETE" };
  const match = (history || []).find(
    (entry) => normalizeAadhaarDigits(entry.aadhaarNumber) === digits
  );
  if (!match) return { status: "NEW RENTER" };
  if (match.status === "Active" && currentFlatId && match.flatId !== currentFlatId) {
    return { status: "ACTIVE ON ANOTHER FLAT", matchedProfile: match };
  }
  if (match.status === "Active" && currentFlatId && match.flatId === currentFlatId) {
    return { status: "VERIFIED ACTIVE RENTER", matchedProfile: match };
  }
  return { status: "RETURNING RENTER", matchedProfile: match };
}

function findExistingRenterByAadhaar(aadhaarRaw, sources = {}) {
  const targetDigits = normalizeAadhaarDigits(aadhaarRaw);
  if (targetDigits.length !== 12) return null;
  const targetFormatted = formatAadhaarNumber(targetDigits);
  const cleanText = (v) => String(v ?? "").trim();
  const normalizeUidCompare = (v) => String(v ?? "").trim().replace(/\s+/g, "").toUpperCase();
  const extractRecordUid = (uniqueId, renterId) => {
    const u1 = cleanText(uniqueId);
    if (u1 && u1.toUpperCase() !== "VACANT") return u1;
    const u2 = cleanText(renterId);
    if (u2 && u2.toUpperCase() !== "VACANT") return u2;
    return "";
  };
  const extractUserUid = (user) => {
    if (!user) return "";
    const direct = extractRecordUid(user.uniqueId, user.renterId);
    if (direct) return direct;
    const role = cleanText(user.role).toLowerCase();
    const userId = cleanText(user.userId);
    if (role === "renter" && userId) return userId;
    return "";
  };
  const isOccupied = (flat) => Boolean(flat && cleanText(flat.renterName) && cleanText(flat.renterStatus).toLowerCase() !== "left");
  const properties = Array.isArray(sources.properties) ? sources.properties : [];
  const propNameById = new Map();
  for (const p of properties) {
    if (p && p.id && p.name) propNameById.set(String(p.id), cleanText(p.name));
  }
  const deletedSet =
    sources.deletedUserDocIds instanceof Set
      ? sources.deletedUserDocIds
      : new Set(Array.isArray(sources.deletedUserDocIds) ? sources.deletedUserDocIds : []);
  const flats = Array.isArray(sources.flats) ? sources.flats : [];
  const history = Array.isArray(sources.renterHistory) ? [...sources.renterHistory] : [];
  history.sort(
    (a, b) =>
      (Number(b?.archivedAtMs) || 0) - (Number(a?.archivedAtMs) || 0) ||
      cleanText(b?.endDate || b?.joinDate).localeCompare(cleanText(a?.endDate || a?.joinDate))
  );
  const usedIdRecords = Array.isArray(sources.usedUniqueIdRecords) ? sources.usedUniqueIdRecords : [];
  const users = Array.isArray(sources.users)
    ? sources.users.filter((u) => u && (!u.id || !deletedSet.has(String(u.id))))
    : [];
  const deletedArchives = Array.isArray(sources.deletedUserArchives)
    ? [...sources.deletedUserArchives].sort((a, b) => (Number(b?.deletedAtMs) || 0) - (Number(a?.deletedAtMs) || 0))
    : [];
  let fallbackName = "";
  for (const f of flats) {
    if (f && normalizeAadhaarDigits(f.aadhaarNumber) === targetDigits && cleanText(f.renterName)) {
      fallbackName = cleanText(f.renterName);
      break;
    }
  }
  if (!fallbackName) {
    for (const h of history) {
      if (h && normalizeAadhaarDigits(h.aadhaarNumber) === targetDigits && cleanText(h.renterName)) {
        fallbackName = cleanText(h.renterName);
        break;
      }
    }
  }
  if (!fallbackName) {
    for (const r of usedIdRecords) {
      if (r && normalizeAadhaarDigits(r.aadhaarNumber) === targetDigits && cleanText(r.renterName)) {
        fallbackName = cleanText(r.renterName);
        break;
      }
    }
  }
  if (!fallbackName) {
    for (const u of users) {
      if (u && normalizeAadhaarDigits(u.aadhaar ?? u.aadhaarNumber) === targetDigits && cleanText(u.name || u.email)) {
        fallbackName = cleanText(u.name || u.email);
        break;
      }
    }
  }
  if (!fallbackName) {
    for (const d of deletedArchives) {
      if (d && normalizeAadhaarDigits(d.aadhaar ?? d.aadhaarNumber) === targetDigits && cleanText(d.name || d.email)) {
        fallbackName = cleanText(d.name || d.email);
        break;
      }
    }
  }
  const findActiveFlat = (uid) => {
    const uidNorm = normalizeUidCompare(uid);
    return flats.find((f) => {
      if (!isOccupied(f)) return false;
      if (normalizeAadhaarDigits(f.aadhaarNumber) === targetDigits) return true;
      const fUid = normalizeUidCompare(extractRecordUid(f.uniqueId, f.renterId));
      return Boolean(uidNorm) && Boolean(fUid) && fUid === uidNorm;
    });
  };
  const activeFlatMatch = flats.find(
    (f) => isOccupied(f) && normalizeAadhaarDigits(f.aadhaarNumber) === targetDigits && Boolean(extractRecordUid(f.uniqueId, f.renterId))
  );
  if (activeFlatMatch) {
    const uid = extractRecordUid(activeFlatMatch.uniqueId, activeFlatMatch.renterId);
    return {
      aadhaarDigits: targetDigits,
      aadhaarFormatted: targetFormatted,
      uniqueId: uid,
      renterName: cleanText(activeFlatMatch.renterName) || fallbackName,
      source: "flat",
      isActiveOnFlat: true,
      activeFlatName: cleanText(activeFlatMatch.flatName),
      activePropertyName: activeFlatMatch.propertyId ? propNameById.get(String(activeFlatMatch.propertyId)) || "" : "",
      mobileNumber: cleanText(activeFlatMatch.mobileNumber),
      altMobileNumber: cleanText(activeFlatMatch.altMobileNumber),
      address: cleanText(activeFlatMatch.address),
      renterPhotoUrl: cleanText(activeFlatMatch.renterPhotoUrl),
      aadhaarFrontUrl: cleanText(activeFlatMatch.aadhaarFrontUrl),
      aadhaarBackUrl: cleanText(activeFlatMatch.aadhaarBackUrl),
    };
  }
  const histMatch = history.find(
    (h) => h && normalizeAadhaarDigits(h.aadhaarNumber) === targetDigits && Boolean(extractRecordUid(h.uniqueId, h.renterId))
  );
  if (histMatch) {
    const uid = extractRecordUid(histMatch.uniqueId, histMatch.renterId);
    const activeFlat = findActiveFlat(uid);
    return {
      aadhaarDigits: targetDigits,
      aadhaarFormatted: targetFormatted,
      uniqueId: uid,
      renterName: cleanText(histMatch.renterName) || fallbackName,
      source: "renterHistory",
      isActiveOnFlat: Boolean(activeFlat),
      activeFlatName: cleanText(activeFlat?.flatName),
      activePropertyName: activeFlat?.propertyId ? propNameById.get(String(activeFlat.propertyId)) || "" : "",
      mobileNumber: cleanText(histMatch.mobileNumber),
      altMobileNumber: cleanText(histMatch.altMobileNumber),
      address: cleanText(histMatch.address),
      renterPhotoUrl: cleanText(histMatch.renterPhotoUrl),
      aadhaarFrontUrl: cleanText(histMatch.aadhaarFrontUrl),
      aadhaarBackUrl: cleanText(histMatch.aadhaarBackUrl),
    };
  }
  const otherFlatMatch = flats.find(
    (f) => f && normalizeAadhaarDigits(f.aadhaarNumber) === targetDigits && Boolean(extractRecordUid(f.uniqueId, f.renterId))
  );
  if (otherFlatMatch) {
    const uid = extractRecordUid(otherFlatMatch.uniqueId, otherFlatMatch.renterId);
    return {
      aadhaarDigits: targetDigits,
      aadhaarFormatted: targetFormatted,
      uniqueId: uid,
      renterName: cleanText(otherFlatMatch.renterName) || fallbackName,
      source: "flat",
      isActiveOnFlat: isOccupied(otherFlatMatch),
      activeFlatName: isOccupied(otherFlatMatch) ? cleanText(otherFlatMatch.flatName) : "",
      activePropertyName: isOccupied(otherFlatMatch) && otherFlatMatch.propertyId ? propNameById.get(String(otherFlatMatch.propertyId)) || "" : "",
      mobileNumber: cleanText(otherFlatMatch.mobileNumber),
      altMobileNumber: cleanText(otherFlatMatch.altMobileNumber),
      address: cleanText(otherFlatMatch.address),
      renterPhotoUrl: cleanText(otherFlatMatch.renterPhotoUrl),
      aadhaarFrontUrl: cleanText(otherFlatMatch.aadhaarFrontUrl),
      aadhaarBackUrl: cleanText(otherFlatMatch.aadhaarBackUrl),
    };
  }
  const usedIdMatch = usedIdRecords.find(
    (r) => r && normalizeAadhaarDigits(r.aadhaarNumber) === targetDigits && Boolean(extractRecordUid(r.uniqueId))
  );
  if (usedIdMatch) {
    const uid = extractRecordUid(usedIdMatch.uniqueId);
    const activeFlat = findActiveFlat(uid);
    return {
      aadhaarDigits: targetDigits,
      aadhaarFormatted: targetFormatted,
      uniqueId: uid,
      renterName: cleanText(usedIdMatch.renterName) || fallbackName,
      source: "usedUniqueIds",
      isActiveOnFlat: Boolean(activeFlat),
      activeFlatName: cleanText(activeFlat?.flatName),
      activePropertyName: activeFlat?.propertyId ? propNameById.get(String(activeFlat.propertyId)) || "" : "",
      mobileNumber: "",
      altMobileNumber: "",
      address: "",
      renterPhotoUrl: "",
      aadhaarFrontUrl: "",
      aadhaarBackUrl: "",
    };
  }
  const userMatch = users.find(
    (u) => u && normalizeAadhaarDigits(u.aadhaar ?? u.aadhaarNumber) === targetDigits && Boolean(extractUserUid(u))
  );
  if (userMatch) {
    const uid = extractUserUid(userMatch);
    const uidNorm = normalizeUidCompare(uid);
    const activeFlat = findActiveFlat(uid);
    const anyFlatByUid = flats.find((f) => f && normalizeUidCompare(extractRecordUid(f.uniqueId, f.renterId)) === uidNorm && cleanText(f.renterName));
    const anyHistByUid = history.find((h) => h && normalizeUidCompare(extractRecordUid(h.uniqueId, h.renterId)) === uidNorm && cleanText(h.renterName));
    const anyUsedByUid = usedIdRecords.find((r) => r && normalizeUidCompare(extractRecordUid(r.uniqueId)) === uidNorm && cleanText(r.renterName));
    const site2Name = cleanText(activeFlat?.renterName || anyFlatByUid?.renterName || anyHistByUid?.renterName || anyUsedByUid?.renterName);
    return {
      aadhaarDigits: targetDigits,
      aadhaarFormatted: targetFormatted,
      uniqueId: uid,
      renterName: site2Name || cleanText(userMatch.name || userMatch.email) || fallbackName,
      source: "user",
      isActiveOnFlat: Boolean(activeFlat),
      activeFlatName: cleanText(activeFlat?.flatName),
      activePropertyName: activeFlat?.propertyId ? propNameById.get(String(activeFlat.propertyId)) || "" : "",
      mobileNumber: cleanText(activeFlat?.mobileNumber || anyFlatByUid?.mobileNumber || anyHistByUid?.mobileNumber || userMatch.mobile),
      altMobileNumber: cleanText(activeFlat?.altMobileNumber || anyFlatByUid?.altMobileNumber || anyHistByUid?.altMobileNumber),
      address: cleanText(activeFlat?.address || anyFlatByUid?.address || anyHistByUid?.address),
      renterPhotoUrl: cleanText(activeFlat?.renterPhotoUrl || anyFlatByUid?.renterPhotoUrl || anyHistByUid?.renterPhotoUrl),
      aadhaarFrontUrl: cleanText(activeFlat?.aadhaarFrontUrl || anyFlatByUid?.aadhaarFrontUrl || anyHistByUid?.aadhaarFrontUrl),
      aadhaarBackUrl: cleanText(activeFlat?.aadhaarBackUrl || anyFlatByUid?.aadhaarBackUrl || anyHistByUid?.aadhaarBackUrl),
    };
  }
  const deletedMatch = deletedArchives.find(
    (d) => d && normalizeAadhaarDigits(d.aadhaar ?? d.aadhaarNumber) === targetDigits && Boolean(extractUserUid(d))
  );
  if (deletedMatch) {
    const uid = extractUserUid(deletedMatch);
    const activeFlat = findActiveFlat(uid);
    return {
      aadhaarDigits: targetDigits,
      aadhaarFormatted: targetFormatted,
      uniqueId: uid,
      renterName: cleanText(deletedMatch.name || deletedMatch.email) || fallbackName,
      source: "deletedAccount",
      isActiveOnFlat: Boolean(activeFlat),
      activeFlatName: cleanText(activeFlat?.flatName),
      activePropertyName: activeFlat?.propertyId ? propNameById.get(String(activeFlat.propertyId)) || "" : "",
      mobileNumber: cleanText(deletedMatch.mobile),
      altMobileNumber: "",
      address: "",
      renterPhotoUrl: "",
      aadhaarFrontUrl: "",
      aadhaarBackUrl: "",
    };
  }
  return null;
}

function formatBhkSummary(bhk) {
  const safe = bhk || { rooms: 0, kitchen: 0, bathroom: 0, hall: 0 };
  const rooms = Math.max(0, Math.floor(Number(safe.rooms) || 0));
  const kitchen = Math.max(0, Math.floor(Number(safe.kitchen) || 0));
  const bathroom = Math.max(0, Math.floor(Number(safe.bathroom) || 0));
  const hall = Math.max(0, Math.floor(Number(safe.hall) || 0));
  const label = rooms > 0 ? `${rooms} BHK` : "Studio / 1 RK";
  return `${label} (${rooms} ${rooms === 1 ? "Room" : "Rooms"}, ${kitchen} Kitchen, ${bathroom} ${bathroom === 1 ? "Bathroom" : "Bathrooms"}, ${hall} Hall)`;
}

function getLatestBillForFlat(flatId, bills) {
  const flatBills = (bills || []).filter((b) => b.flatId === flatId);
  if (flatBills.length === 0) return undefined;
  return [...flatBills].sort(
    (a, b) =>
      String(b.billingMonthKey).localeCompare(String(a.billingMonthKey)) ||
      (b.createdAtMs || 0) - (a.createdAtMs || 0)
  )[0];
}

function getFlatStatusSummary(flat, bills) {
  const cleanRenterName = String(flat.renterName || "").trim();
  const isOccupied = Boolean(cleanRenterName) && flat.renterStatus !== "Left";
  if (!isOccupied) {
    return {
      latestBill: undefined,
      pendingDue: 0,
      overpaidAmount: 0,
      isDue: false,
      isOccupied: false,
      visualStatus: "vacant",
      latestReceiptMonth: "No Receipt Yet",
    };
  }
  const resetCutoff = Math.max(Number(flat.assignedAtMs) || 0, Number(flat.balanceResetAtMs) || 0);
  const flatBills = (bills || []).filter((b) => b.flatId === flat.id);
  const currentRenterBills = flatBills.filter((b) => {
    const billCreatedMs = Number(b.createdAtMs) || 0;
    if (resetCutoff > 0 && billCreatedMs > 0 && billCreatedMs <= resetCutoff) return false;
    if (flat.renterId && b.renterId) return b.renterId === flat.renterId;
    if (b.renterName && cleanRenterName) {
      return String(b.renterName).trim().toLowerCase() === cleanRenterName.toLowerCase();
    }
    return true;
  });
  const latest =
    currentRenterBills.length > 0
      ? [...currentRenterBills].sort(
          (a, b) =>
            resolveBillMonthKey(b).localeCompare(resolveBillMonthKey(a)) ||
            (Number(b.createdAtMs) || 0) - (Number(a.createdAtMs) || 0)
        )[0]
      : undefined;
  if (!latest) {
    const cfDue = roundMoney(Math.max(0, Number(flat.openingDue ?? flat.carriedForwardDue) || 0));
    const cfAdv = roundMoney(Math.max(0, Number(flat.openingAdvance ?? flat.carriedForwardAdvance) || 0));
    let cfAmt = 0;
    let isAdv = false;
    if (cfDue > 0) {
      cfAmt = cfDue;
      isAdv = false;
    } else if (cfAdv > 0) {
      cfAmt = cfAdv;
      isAdv = true;
    } else {
      cfAmt = roundMoney(Math.abs(Number(flat.carriedForwardAmount) || 0));
      isAdv = flat.carriedForwardType === "advance";
    }
    if (cfAmt > 0) {
      return {
        latestBill: undefined,
        pendingDue: isAdv ? 0 : cfAmt,
        overpaidAmount: isAdv ? cfAmt : 0,
        isDue: !isAdv,
        isOccupied: true,
        visualStatus: isAdv ? "overpaid" : "due",
        latestReceiptMonth: "Carried Forward",
      };
    }
    return {
      latestBill: undefined,
      pendingDue: 0,
      overpaidAmount: 0,
      isDue: false,
      isOccupied: true,
      visualStatus: "occupied_no_bill",
      latestReceiptMonth: "No Receipt Yet",
    };
  }
  const rawBalance = Number.isFinite(Number(latest.closingBalance))
    ? roundMoney(Number(latest.closingBalance))
    : roundMoney((Number(latest.grandTotalBilled) || 0) - (Number(latest.totalAmountPaid) || 0));
  const pendingDue = Math.max(0, rawBalance);
  const paidExcess = Math.max(
    0,
    roundMoney((Number(latest.totalAmountPaid) || 0) - (Number(latest.grandTotalBilled) || 0))
  );
  const overpaidAmount =
    pendingDue > 0 ? 0 : Math.max(paidExcess, rawBalance < 0 ? roundMoney(-rawBalance) : 0);
  const isDue = pendingDue > 0;
  const visualStatus = isDue ? "due" : overpaidAmount > 0 ? "overpaid" : "paid";
  return {
    latestBill: latest,
    pendingDue,
    overpaidAmount,
    isDue,
    isOccupied: true,
    visualStatus,
    latestReceiptMonth: formatReceiptMonthYear(latest),
  };
}

function computeBillActualCharges(b) {
  if (!b || typeof b !== "object") {
    return {
      baseRent: 0,
      elecCharge: 0,
      pngCharge: 0,
      waterCharge: 0,
      totalUtility: 0,
      netAdditional: 0,
      monthCharges: 0,
      paid: 0,
    };
  }
  const baseRent = Math.max(0, roundMoney(Number(b.baseRent) || 0));
  const resolveMeterCharge = (meterObj) => {
    if (!meterObj || typeof meterObj !== "object") return 0;
    const raw = meterObj.charge;
    if (raw !== undefined && raw !== null && String(raw).trim() !== "" && Number.isFinite(Number(raw))) {
      return Math.max(0, roundMoney(Number(raw)));
    }
    return Math.max(
      0,
      roundMoney(
        computeMeterCharge(
          meterObj.prevReading,
          meterObj.currentReading,
          meterObj.ratePerUnit,
          meterObj.additionalCharge
        ).charge
      )
    );
  };
  const elecCharge = resolveMeterCharge(b.electricity);
  const pngCharge = resolveMeterCharge(b.pngGas);
  const waterCharge = resolveMeterCharge(b.water);
  const totalUtility = roundMoney(elecCharge + pngCharge + waterCharge);
  const customSigned =
    b.customChargeType === "discount" || b.customChargeType === "deduct"
      ? -Math.abs(roundMoney(Number(b.customChargeAmount) || 0))
      : Math.abs(roundMoney(Number(b.customChargeAmount) || 0));
  const lateFee = Math.max(0, roundMoney(Number(b.lateFeeAmount) || 0));
  const computedNetAdd = roundMoney(customSigned + lateFee);
  const rawNetAdd = Number(b.netAdditional);
  const hasExplicitNetAdd =
    b.netAdditional !== undefined &&
    b.netAdditional !== null &&
    String(b.netAdditional).trim() !== "" &&
    Number.isFinite(rawNetAdd) &&
    (rawNetAdd !== 0 || computedNetAdd === 0);
  const netAdditional = hasExplicitNetAdd ? roundMoney(rawNetAdd) : computedNetAdd;
  const componentSum = roundMoney(baseRent + totalUtility + netAdditional);

  let monthCharges = 0;
  if (baseRent > 0 || totalUtility > 0 || netAdditional !== 0) {
    monthCharges = Math.max(0, componentSum);
  } else {
    const gt = Math.max(0, roundMoney(Number(b.grandTotalBilled) || 0));
    if (gt > 0) {
      const carryAbs = Math.abs(roundMoney(Number(b.carryForwardAmount) || 0));
      const signedCarry =
        String(b.carryForwardType || "").toLowerCase() === "advance" ? -carryAbs : carryAbs;
      monthCharges = Math.max(0, roundMoney(gt - signedCarry));
    }
  }
  const paid = Math.max(0, roundMoney(Number(b.totalAmountPaid) || 0));
  return {
    baseRent,
    elecCharge,
    pngCharge,
    waterCharge,
    totalUtility,
    netAdditional,
    monthCharges,
    paid,
  };
}

function computeRenterLedgerBreakdown(matchedBillsDesc, tenantStatus = "Active", openingOpts = null) {
  const uniqueBills = [];
  const seenIds = new Set();
  for (const b of matchedBillsDesc || []) {
    if (!b) continue;
    const bid = String(b.id || "").trim();
    if (bid) {
      if (seenIds.has(bid)) continue;
      seenIds.add(bid);
    }
    uniqueBills.push(b);
  }
  const billsDesc = [...uniqueBills].sort(
    (a, b) =>
      String(b.billingMonthKey || "").localeCompare(String(a.billingMonthKey || "")) ||
      (Number(b.createdAtMs) || 0) - (Number(a.createdAtMs) || 0)
  );
  const billsAsc = [...billsDesc].reverse();

  let totalRent = 0;
  let totalUtility = 0;
  let totalElectricity = 0;
  let totalPng = 0;
  let totalWater = 0;
  let totalAdditional = 0;
  let billsBilled = 0;
  let totalPaid = 0;

  for (const b of billsAsc) {
    const c = computeBillActualCharges(b);
    totalRent = roundMoney(totalRent + c.baseRent);
    totalUtility = roundMoney(totalUtility + c.totalUtility);
    totalElectricity = roundMoney(totalElectricity + c.elecCharge);
    totalPng = roundMoney(totalPng + c.pngCharge);
    totalWater = roundMoney(totalWater + c.waterCharge);
    totalAdditional = roundMoney(totalAdditional + c.netAdditional);
    billsBilled = roundMoney(billsBilled + c.monthCharges);
    totalPaid = roundMoney(totalPaid + c.paid);
  }

  const isClosed = tenantStatus === "Left" || tenantStatus === "Shifted";
  let optDue = 0;
  let optAdv = 0;
  if (!isClosed && openingOpts && typeof openingOpts === "object") {
    optDue = roundMoney(Math.max(0, Number(openingOpts.openingDue ?? openingOpts.carriedForwardDue) || 0));
    optAdv = roundMoney(Math.max(0, Number(openingOpts.openingAdvance ?? openingOpts.carriedForwardAdvance) || 0));
    if (optDue === 0 && optAdv === 0) {
      const cfAmt = roundMoney(Math.abs(Number(openingOpts.carriedForwardAmount) || 0));
      if (cfAmt > 0) {
        if (String(openingOpts.carriedForwardType || "").toLowerCase() === "advance") {
          optAdv = cfAmt;
        } else {
          optDue = cfAmt;
        }
      }
    }
  }

  const earliest = billsAsc[0];
  const firstCarryAmt = earliest ? Math.abs(roundMoney(Number(earliest.carryForwardAmount) || 0)) : 0;
  const firstCarryIsAdv = earliest ? String(earliest.carryForwardType || "").toLowerCase() === "advance" : false;

  let openDue = 0;
  let openAdv = 0;
  if (optDue > 0 || optAdv > 0) {
    openDue = optDue;
    openAdv = optAdv;
  } else if (firstCarryAmt > 0) {
    if (firstCarryIsAdv) openAdv = firstCarryAmt;
    else openDue = firstCarryAmt;
  }

  const totalBilled = roundMoney(billsBilled + openDue);
  const rawBalance = roundMoney(totalBilled - totalPaid - openAdv);
  const balance = isClosed ? 0 : rawBalance;
  const due = balance > 0 ? balance : 0;
  const advance = balance < 0 ? roundMoney(Math.abs(balance)) : 0;

  return {
    bills: billsDesc,
    billCount: billsDesc.length,
    totalBilled,
    billsBilled,
    totalPaid,
    totalRent,
    totalUtility,
    totalElectricity,
    totalPng,
    totalWater,
    totalAdditional,
    balance,
    due,
    advance,
    openingDue: openDue,
    openingAdvance: openAdv,
  };
}

function buildRenterFinancialSummary(renterId, bills, tenantStatus = "Active", flatId = "", openingOpts = null) {
  const uidSet = new Set(
    [renterId, openingOpts?.renterId, openingOpts?.uniqueId]
      .map((x) => String(x || "").trim().toLowerCase())
      .filter((x) => x && x !== "vacant")
  );
  const cleanName = String(openingOpts?.renterName || "").trim().toLowerCase();
  const targetFlatId = String(flatId || openingOpts?.flatId || "").trim();

  const optStatus = String(openingOpts?.status || tenantStatus || "").trim().toLowerCase();
  const optStayAssignedMs = Math.max(Number(openingOpts?.assignedAtMs) || 0, Number(openingOpts?.createdAtMs) || 0);
  const optStayArchivedMs = Number(openingOpts?.archivedAtMs) || 0;
  const optStayId = String(openingOpts?.id || "").trim();
  const isDistinctStayRecord = Boolean(optStayId && !optStayId.startsWith("live_") && !optStayId.startsWith("active_"));

  const matched = (bills || []).filter((b) => {
    if (!b) return false;
    const bFlatId = String(b.flatId || "").trim();
    if (targetFlatId && bFlatId && bFlatId !== targetFlatId) return false;
    const bStayId = String(b.historyRecordId || b.stayId || "").trim();
    if (isDistinctStayRecord && bStayId) {
      return bStayId === optStayId;
    }
    const bRenterId = String(b.renterId || "").trim().toLowerCase();
    const bUid = String(b.uniqueId || "").trim().toLowerCase();
    let matchesIdentity = false;
    if ((bRenterId && uidSet.has(bRenterId)) || (bUid && uidSet.has(bUid))) {
      matchesIdentity = true;
    } else if (cleanName) {
      const bName = String(b.renterName || "").trim().toLowerCase();
      if (bName && bName === cleanName && (!bRenterId || bRenterId === "vacant" || uidSet.size === 0)) {
        matchesIdentity = true;
      }
    }
    if (!matchesIdentity) return false;
    const bCreatedMs = Number(b.createdAtMs) || 0;
    if (bCreatedMs > 0) {
      // Prevent bills from a prior stay bleeding into a returning Active stay (and vice versa)
      if (optStatus === "active" && optStayAssignedMs > 0 && bCreatedMs <= optStayAssignedMs) {
        return false;
      }
      if (optStatus === "left" && optStayArchivedMs > 0 && bCreatedMs > optStayArchivedMs) {
        return false;
      }
    }
    return true;
  });

  return computeRenterLedgerBreakdown(matched, tenantStatus, openingOpts);
}

function mergeWorkspacePreservingTransferFields(prevWs, nextWs) {
  if (!nextWs || typeof nextWs !== "object") return nextWs;
  const prev = prevWs && typeof prevWs === "object" ? prevWs : null;
  if (!prev) return nextWs;

  const hasVal = (obj, k) =>
    Boolean(obj && Object.prototype.hasOwnProperty.call(obj, k) && obj[k] !== undefined && obj[k] !== null);
  const nonEmptyStr = (v) => String(v || "").trim();
  const posNum = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? roundMoney(n) : 0;
  };

  const prevFlatsById = new Map((Array.isArray(prev.flats) ? prev.flats : []).map((f) => [String(f?.id || ""), f]));
  const mergedFlats = (Array.isArray(nextWs.flats) ? nextWs.flats : []).map((nextFlat) => {
    if (!nextFlat || !nextFlat.id) return nextFlat;
    const prevFlat = prevFlatsById.get(String(nextFlat.id));
    const nextStatus = nonEmptyStr(nextFlat.renterStatus || nextFlat.status || (nonEmptyStr(nextFlat.renterName) ? "Active" : "Vacant"));
    const isNextVacantOrLeft = nextStatus === "Vacant" || nextStatus === "Left" || !nonEmptyStr(nextFlat.renterName);

    const out = { ...nextFlat, renterStatus: nextStatus, status: nextStatus };

    if (isNextVacantOrLeft) {
      out.shiftText = "";
      out.openingDue = 0;
      out.openingAdvance = 0;
      out.due = 0;
      out.advance = 0;
      out.carriedForwardDue = 0;
      out.carriedForwardAdvance = 0;
      out.carriedForwardAmount = 0;
      out.carriedForwardType = "";
      return out;
    }

    if (prevFlat) {
      const prevStatus = nonEmptyStr(prevFlat.renterStatus || prevFlat.status || "");
      const prevUid = nonEmptyStr(prevFlat.uniqueId || prevFlat.renterId).toLowerCase();
      const nextUid = nonEmptyStr(nextFlat.uniqueId || nextFlat.renterId).toLowerCase();
      const prevName = nonEmptyStr(prevFlat.renterName).toLowerCase();
      const nextName = nonEmptyStr(nextFlat.renterName).toLowerCase();
      const sameActiveStay =
        prevStatus === "Active" &&
        nextStatus === "Active" &&
        ((Boolean(prevUid) && prevUid === nextUid) || (Boolean(prevName) && prevName === nextName));

      if (sameActiveStay) {
        const nextMissingTransferCols =
          (!hasVal(nextFlat, "shiftText") || !nonEmptyStr(nextFlat.shiftText)) &&
          (!hasVal(nextFlat, "shiftedFromFlatId") || !nonEmptyStr(nextFlat.shiftedFromFlatId)) &&
          (!hasVal(nextFlat, "shiftedFromFlatName") || !nonEmptyStr(nextFlat.shiftedFromFlatName));

        const strKeys = [
          "shiftText",
          "shiftedFromFlatId",
          "shiftedFromFlatName",
          "shiftedFromPropertyName",
          "shiftedDate",
          "shiftedFromDate",
          "carriedForwardType",
        ];
        for (const k of strKeys) {
          const prevStr = nonEmptyStr(prevFlat[k]);
          if (!prevStr) continue;
          if (!hasVal(nextFlat, k) || (!nonEmptyStr(nextFlat[k]) && nextMissingTransferCols)) {
            out[k] = prevFlat[k];
          }
        }

        const numKeys = [
          "openingDue",
          "openingAdvance",
          "due",
          "advance",
          "carriedForwardDue",
          "carriedForwardAdvance",
          "carriedForwardAmount",
        ];
        const nextHasAnyOpening =
          posNum(nextFlat.openingDue) > 0 ||
          posNum(nextFlat.openingAdvance) > 0 ||
          posNum(nextFlat.carriedForwardDue) > 0 ||
          posNum(nextFlat.carriedForwardAdvance) > 0 ||
          posNum(nextFlat.carriedForwardAmount) > 0;
        for (const k of numKeys) {
          const prevN = posNum(prevFlat[k]);
          if (prevN <= 0) continue;
          if (!hasVal(nextFlat, k) || (posNum(nextFlat[k]) === 0 && !nextHasAnyOpening && nextMissingTransferCols)) {
            out[k] = prevN;
          }
        }
      }
    }

    const effOpenDue = posNum(out.openingDue) || posNum(out.carriedForwardDue) || (nonEmptyStr(out.carriedForwardType).toLowerCase() !== "advance" ? posNum(out.carriedForwardAmount) : 0);
    const effOpenAdv = posNum(out.openingAdvance) || posNum(out.carriedForwardAdvance) || (nonEmptyStr(out.carriedForwardType).toLowerCase() === "advance" ? posNum(out.carriedForwardAmount) : 0);
    out.openingDue = effOpenDue;
    out.openingAdvance = effOpenAdv;
    out.carriedForwardDue = effOpenDue;
    out.carriedForwardAdvance = effOpenAdv;
    out.due = posNum(out.due) || effOpenDue;
    out.advance = posNum(out.advance) || effOpenAdv;
    if (effOpenDue > 0) {
      out.carriedForwardAmount = effOpenDue;
      out.carriedForwardType = "pending_due";
    } else if (effOpenAdv > 0) {
      out.carriedForwardAmount = effOpenAdv;
      out.carriedForwardType = "advance";
    }
    return out;
  });

  const prevHistById = new Map((Array.isArray(prev.renterHistory) ? prev.renterHistory : []).map((h) => [String(h?.id || ""), h]));
  const prevHistByFlatUidStatus = new Map();
  (Array.isArray(prev.renterHistory) ? prev.renterHistory : []).forEach((h) => {
    if (!h) return;
    const fId = nonEmptyStr(h.flatId);
    const uid = nonEmptyStr(h.uniqueId || h.renterId).toLowerCase();
    const st = nonEmptyStr(h.status || "Active").toLowerCase();
    if (fId && uid && st) prevHistByFlatUidStatus.set(`${fId}__${uid}__${st}`, h);
  });

  const mergedHistory = (Array.isArray(nextWs.renterHistory) ? nextWs.renterHistory : []).map((nextRec) => {
    if (!nextRec) return nextRec;
    const recId = String(nextRec.id || "");
    const fId = nonEmptyStr(nextRec.flatId);
    const uid = nonEmptyStr(nextRec.uniqueId || nextRec.renterId).toLowerCase();
    let nextStatus = nonEmptyStr(nextRec.status || "Active") || "Active";
    // Match strictly by exact stay ID first. Only fall back when the incoming row has no ID
    // AND shares the same status so distinct Left and Active stays for the same Unique ID never cross-merge.
    const prevRec =
      (recId && prevHistById.get(recId)) ||
      (!recId && fId && uid ? prevHistByFlatUidStatus.get(`${fId}__${uid}__${nextStatus.toLowerCase()}`) : null);

    const out = { ...nextRec, status: nextStatus };

    if (prevRec) {
      const prevStatus = nonEmptyStr(prevRec.status);
      const nextMissingShiftCols =
        (!hasVal(nextRec, "shiftText") || !nonEmptyStr(nextRec.shiftText)) &&
        (!hasVal(nextRec, "shiftedToFlatName") || !nonEmptyStr(nextRec.shiftedToFlatName)) &&
        (!hasVal(nextRec, "shiftedFromFlatName") || !nonEmptyStr(nextRec.shiftedFromFlatName));

      if (prevStatus === "Shifted" && nextStatus === "Left" && nextMissingShiftCols && nonEmptyStr(prevRec.shiftText || prevRec.shiftedToFlatName)) {
        nextStatus = "Shifted";
        out.status = "Shifted";
      }

      if (nextStatus === "Shifted") {
        const shiftOutKeys = ["shiftText", "shiftedToFlatId", "shiftedToFlatName", "shiftedToPropertyName", "shiftedDate"];
        for (const k of shiftOutKeys) {
          const prevStr = nonEmptyStr(prevRec[k]);
          if (!prevStr) continue;
          if (!hasVal(nextRec, k) || (!nonEmptyStr(nextRec[k]) && nextMissingShiftCols)) {
            out[k] = prevRec[k];
          }
        }
        out.openingDue = 0;
        out.openingAdvance = 0;
        out.due = 0;
        out.advance = 0;
        out.remainingBalance = 0;
        out.carriedForwardDue = 0;
        out.carriedForwardAdvance = 0;
        out.carriedForwardAmount = 0;
        out.carriedForwardType = "";
      } else if (nextStatus === "Active" && prevStatus === "Active") {
        const strKeys = [
          "shiftText",
          "shiftedFromFlatId",
          "shiftedFromFlatName",
          "shiftedFromPropertyName",
          "shiftedDate",
          "shiftedFromDate",
          "carriedForwardType",
        ];
        for (const k of strKeys) {
          const prevStr = nonEmptyStr(prevRec[k]);
          if (!prevStr) continue;
          if (!hasVal(nextRec, k) || (!nonEmptyStr(nextRec[k]) && nextMissingShiftCols)) {
            out[k] = prevRec[k];
          }
        }
        const numKeys = [
          "openingDue",
          "openingAdvance",
          "due",
          "advance",
          "carriedForwardDue",
          "carriedForwardAdvance",
          "carriedForwardAmount",
        ];
        const nextHasAnyOpening =
          posNum(nextRec.openingDue) > 0 ||
          posNum(nextRec.openingAdvance) > 0 ||
          posNum(nextRec.carriedForwardDue) > 0 ||
          posNum(nextRec.carriedForwardAdvance) > 0 ||
          posNum(nextRec.carriedForwardAmount) > 0;
        for (const k of numKeys) {
          const prevN = posNum(prevRec[k]);
          if (prevN <= 0) continue;
          if (!hasVal(nextRec, k) || (posNum(nextRec[k]) === 0 && !nextHasAnyOpening && nextMissingShiftCols)) {
            out[k] = prevN;
          }
        }
      }

      if (
        (!Array.isArray(out.familyMembers) || out.familyMembers.length === 0) &&
        Array.isArray(prevRec.familyMembers) &&
        prevRec.familyMembers.length > 0
      ) {
        out.familyMembers = prevRec.familyMembers.map((fm) => ({ ...fm }));
        const prevTot = Number(prevRec.totalFamilyMembers) || 0;
        const nextTot = Number(out.totalFamilyMembers) || 0;
        if (prevTot > nextTot) {
          out.totalFamilyMembers = prevTot;
        }
      }
    }

    if (out.status === "Left") {
      out.shiftText = "";
      out.openingDue = 0;
      out.openingAdvance = 0;
      out.due = 0;
      out.advance = 0;
      out.remainingBalance = 0;
      out.carriedForwardDue = 0;
      out.carriedForwardAdvance = 0;
      out.carriedForwardAmount = 0;
      out.carriedForwardType = "";
    } else if (out.status === "Shifted") {
      out.openingDue = 0;
      out.openingAdvance = 0;
      out.due = 0;
      out.advance = 0;
      out.remainingBalance = 0;
      out.carriedForwardDue = 0;
      out.carriedForwardAdvance = 0;
      out.carriedForwardAmount = 0;
      out.carriedForwardType = "";
      if (!nonEmptyStr(out.shiftText) && nonEmptyStr(out.shiftedToFlatName)) {
        out.shiftText = `Shifted to ${nonEmptyStr(out.shiftedToFlatName)}`;
      }
    } else {
      const effOpenDue = posNum(out.openingDue) || posNum(out.carriedForwardDue) || (nonEmptyStr(out.carriedForwardType).toLowerCase() !== "advance" ? posNum(out.carriedForwardAmount) : 0);
      const effOpenAdv = posNum(out.openingAdvance) || posNum(out.carriedForwardAdvance) || (nonEmptyStr(out.carriedForwardType).toLowerCase() === "advance" ? posNum(out.carriedForwardAmount) : 0);
      out.openingDue = effOpenDue;
      out.openingAdvance = effOpenAdv;
      out.carriedForwardDue = effOpenDue;
      out.carriedForwardAdvance = effOpenAdv;
      out.due = posNum(out.due) || effOpenDue;
      out.advance = posNum(out.advance) || effOpenAdv;
      if (effOpenDue > 0) {
        out.carriedForwardAmount = effOpenDue;
        out.carriedForwardType = "pending_due";
      } else if (effOpenAdv > 0) {
        out.carriedForwardAmount = effOpenAdv;
        out.carriedForwardType = "advance";
      }
    }

    return out;
  });

  return {
    ...nextWs,
    flats: mergedFlats,
    renterHistory: mergedHistory,
  };
}

function extractGoogleDriveAvatarFileId(rawUrl) {
  const s = String(rawUrl || "").trim();
  if (!s || s.startsWith("blob:") || s.startsWith("data:")) return "";
  const fileMatch = /\/file\/d\/([a-zA-Z0-9_-]{10,})/.exec(s);
  if (fileMatch && fileMatch[1]) return fileMatch[1];
  const lh3Match = /lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,})/.exec(s);
  if (lh3Match && lh3Match[1]) return lh3Match[1];
  const queryMatch = /[?&]id=([a-zA-Z0-9_-]{10,})/.exec(s);
  if (queryMatch && queryMatch[1] && (s.includes("drive.google.com") || s.includes("googleusercontent.com"))) {
    return queryMatch[1];
  }
  if (/^[a-zA-Z0-9_-]{20,}$/.test(s) && !s.includes("/") && !s.includes(".")) return s;
  return "";
}

function resolveRenterAvatarDetails(url) {
  const s = String(url || "").trim();
  if (!s || s.startsWith("blob:")) return { directUrl: "", fallbackUrl: "", fileId: "" };
  const fileId = extractGoogleDriveAvatarFileId(s);
  if (fileId) {
    return {
      directUrl: `https://lh3.googleusercontent.com/d/${fileId}`,
      fallbackUrl: `https://drive.google.com/thumbnail?id=${fileId}&sz=w256`,
      fileId,
    };
  }
  return { directUrl: s, fallbackUrl: "", fileId: "" };
}

function resolveRenterAvatarUrl(url) {
  return resolveRenterAvatarDetails(url).directUrl;
}

function resolveFlatRenterPhotoCandidate(flat, renterHistory = []) {
  if (!flat) return "";
  const direct = String(flat.renterPhotoUrl || flat.photoUrl || flat.renterPhotoDriveLink || "").trim();
  if (direct && !direct.startsWith("blob:")) return direct;
  const uid = String(flat.uniqueId || flat.renterId || "").trim().toLowerCase();
  const flatId = String(flat.id || "").trim();
  const rName = String(flat.renterName || "").trim().toLowerCase();
  if (!Array.isArray(renterHistory) || renterHistory.length === 0) return "";
  const matched = renterHistory.find((h) => {
    if (!h) return false;
    const hPhoto = String(h.renterPhotoUrl || "").trim();
    if (!hPhoto || hPhoto.startsWith("blob:")) return false;
    const hUid = String(h.uniqueId || h.renterId || "").trim().toLowerCase();
    if (uid && hUid && hUid === uid) return true;
    if (flatId && rName && String(h.flatId || "").trim() === flatId && String(h.renterName || "").trim().toLowerCase() === rName) {
      return true;
    }
    return false;
  });
  return matched ? String(matched.renterPhotoUrl || "").trim() : "";
}

function formatSearchDateDDMMYYYY(raw) {
  return formatDisplayDateDDMMYYYY(raw);
}

function formatSearchStayDuration(joinDate, endDate, isActive = true) {
  const start = formatDisplayDateDDMMYYYY(joinDate) || "—";
  const endFmt = formatDisplayDateDDMMYYYY(endDate);
  const end = endFmt || (isActive ? "Present" : "—");
  return `Stay: ${start} to ${end}`;
}

function formatSearchBalanceLabel(balance) {
  if (balance > 0) return `Due ₹${formatINR(balance)}`;
  if (balance < 0) return `Advance ₹${formatINR(Math.abs(balance))}`;
  return "Settled (₹0)";
}

function matchBillsForSearchRenter(params, bills) {
  const uidSet = new Set(
    [params.renterId, params.uniqueId]
      .map((x) => String(x || "").trim().toLowerCase())
      .filter(Boolean)
  );
  const cleanName = String(params.renterName || "").trim().toLowerCase();
  const targetFlatId = String(params.flatId || "").trim();
  return (bills || [])
    .filter((b) => {
      if (!b) return false;
      if (targetFlatId && b.flatId && b.flatId !== targetFlatId) return false;
      const bRenterId = String(b.renterId || "").trim().toLowerCase();
      const bUid = String(b.uniqueId || "").trim().toLowerCase();
      if ((bRenterId && uidSet.has(bRenterId)) || (bUid && uidSet.has(bUid))) return true;
      if (targetFlatId && b.flatId === targetFlatId && cleanName) {
        const bName = String(b.renterName || "").trim().toLowerCase();
        if (bName && bName === cleanName && (!bRenterId || uidSet.size === 0)) return true;
      }
      return false;
    })
    .sort(
      (a, b) =>
        String(b.billingMonthKey || "").localeCompare(String(a.billingMonthKey || "")) ||
        (Number(b.createdAtMs) || 0) - (Number(a.createdAtMs) || 0)
    );
}

function buildGlobalSearchDirectory(params) {
  const properties = params.properties || [];
  const flats = params.flats || [];
  const history = params.renterHistory || [];
  const bills = params.bills || [];
  const propById = new Map();
  properties.forEach((p) => { if (p && p.id) propById.set(p.id, p); });
  const flatById = new Map();
  flats.forEach((f) => { if (f && f.id) flatById.set(f.id, f); });
  const results = [];
  const seenKeys = new Set();

  const createEntry = (raw) => {
    const isActive = raw.status === "Active";
    const matchedBills = matchBillsForSearchRenter(
      {
        flatId: raw.flatId,
        renterId: raw.renterId,
        uniqueId: raw.uniqueId,
        renterName: raw.renterName,
        isActive,
      },
      bills
    );
    const ledger = computeRenterLedgerBreakdown(
      matchedBills,
      isActive ? "Active" : raw.status === "Shifted" ? "Shifted" : "Left",
      raw
    );
    const cleanProp = raw.propertyName || "Property";
    const cleanFlat = raw.flatName || "Flat";
    const flatLabel = /^flat\b/i.test(cleanFlat) ? cleanFlat : `Flat ${cleanFlat}`;
    return {
      ...raw,
      leaveReason: normalizeLeaveReason(raw.leaveReason),
      propertyAndFlatLabel: `${cleanProp} - ${flatLabel}`,
      statusLabel: isActive ? "Active" : raw.status === "Shifted" ? "Shifted" : "Left",
      joinDateFormatted: formatSearchDateDDMMYYYY(raw.joinDate) || "—",
      endDateFormatted: formatSearchDateDDMMYYYY(raw.endDate) || (isActive ? "Present" : "—"),
      stayDurationLabel: formatSearchStayDuration(raw.joinDate, raw.endDate, isActive),
      bills: ledger.bills,
      totalBilled: ledger.totalBilled,
      totalPaid: ledger.totalPaid,
      totalRent: ledger.totalRent,
      totalUtility: ledger.totalUtility,
      totalAdditional: ledger.totalAdditional,
      openingDue: ledger.openingDue,
      openingAdvance: ledger.openingAdvance,
      balance: ledger.balance,
      balanceLabel: formatSearchBalanceLabel(ledger.balance),
    };
  };

  flats.forEach((flat) => {
    const cleanName = String(flat.renterName || "").trim();
    const isVacantOrLeft = !cleanName || flat.renterStatus === "Vacant" || flat.renterStatus === "Left";
    if (isVacantOrLeft) return;
    const prop = propById.get(flat.propertyId);
    const flatUid = String(flat.uniqueId || flat.renterId || "").trim();
    const histMatch = history.find((h) => {
      if (!h || h.flatId !== flat.id || h.status === "Left" || h.status === "Shifted") return false;
      const hUid = String(h.uniqueId || h.renterId || "").trim();
      if (flatUid && hUid) return flatUid === hUid;
      return String(h.renterName || "").trim().toLowerCase() === cleanName.toLowerCase();
    });
    const rId = flatUid || histMatch?.renterId || histMatch?.uniqueId || `RNT-${flat.flatName}`;
    const key = `active__${flat.id}__${rId}`;
    seenKeys.add(key);
    results.push(
      createEntry({
        key,
        sourceType: "active_flat",
        id: histMatch?.id || `live_${flat.id}`,
        flatId: flat.id,
        propertyId: flat.propertyId,
        propertyName: prop?.name || histMatch?.propertyName || "",
        flatName: flat.flatName || histMatch?.flatName || "",
        renterId: rId,
        uniqueId: String(flat.uniqueId || histMatch?.uniqueId || rId),
        renterName: cleanName,
        status: "Active",
        leaveReason: normalizeLeaveReason(flat.leaveReason || histMatch?.leaveReason || ""),
        shiftText: String(flat.shiftText || histMatch?.shiftText || "").trim(),
        openingDue: Number(flat.openingDue ?? flat.carriedForwardDue ?? histMatch?.openingDue ?? histMatch?.carriedForwardDue) || 0,
        openingAdvance: Number(flat.openingAdvance ?? flat.carriedForwardAdvance ?? histMatch?.openingAdvance ?? histMatch?.carriedForwardAdvance) || 0,
        mobileNumber: String(flat.mobileNumber || histMatch?.mobileNumber || "").trim(),
        altMobileNumber: String(flat.altMobileNumber || histMatch?.altMobileNumber || "").trim(),
        aadhaarNumber: String(flat.aadhaarNumber || histMatch?.aadhaarNumber || "").trim(),
        address: String(flat.address || histMatch?.address || "").trim(),
        joinDate: String(flat.joinDate || histMatch?.joinDate || "").trim(),
        endDate: String(flat.endDate || histMatch?.endDate || "").trim(),
        shiftedFromFlatId: String(flat.shiftedFromFlatId || histMatch?.shiftedFromFlatId || "").trim(),
        shiftedFromFlatName: String(flat.shiftedFromFlatName || histMatch?.shiftedFromFlatName || "").trim(),
        shiftedFromPropertyName: String(flat.shiftedFromPropertyName || histMatch?.shiftedFromPropertyName || "").trim(),
        shiftedDate: String(flat.shiftedDate || histMatch?.shiftedDate || "").trim(),
        shiftedFromDate: String(flat.shiftedFromDate || flat.shiftedDate || histMatch?.shiftedFromDate || histMatch?.shiftedDate || "").trim(),
        shiftedToFlatName: "",
        carriedForwardDue: Number(flat.openingDue ?? flat.carriedForwardDue ?? histMatch?.openingDue ?? histMatch?.carriedForwardDue) || 0,
        carriedForwardAdvance: Number(flat.openingAdvance ?? flat.carriedForwardAdvance ?? histMatch?.openingAdvance ?? histMatch?.carriedForwardAdvance) || 0,
        carriedForwardAmount: Number(flat.carriedForwardAmount ?? histMatch?.carriedForwardAmount) || 0,
        carriedForwardType: String(flat.carriedForwardType || histMatch?.carriedForwardType || "").trim(),
        rentPaymentMode: String(flat.rentPaymentMode || histMatch?.rentPaymentMode || "Advance").trim(),
        totalFamilyMembers: Number(flat.totalFamilyMembers ?? histMatch?.totalFamilyMembers) || 1,
        familyMembers: Array.isArray(flat.familyMembers)
          ? flat.familyMembers
          : Array.isArray(histMatch?.familyMembers)
          ? histMatch.familyMembers
          : [],
        renterPhotoUrl: String(flat.renterPhotoUrl || histMatch?.renterPhotoUrl || "").trim(),
        aadhaarFrontUrl: String(flat.aadhaarFrontUrl || histMatch?.aadhaarFrontUrl || "").trim(),
        aadhaarBackUrl: String(flat.aadhaarBackUrl || histMatch?.aadhaarBackUrl || "").trim(),
        rentAmount: Number(flat.rentAmount ?? histMatch?.rentAmount) || 0,
        electricityFixedRate: Number(flat.electricityFixedRate ?? histMatch?.electricityFixedRate) || 0,
        pngFixedRate: Number(flat.pngFixedRate ?? histMatch?.pngFixedRate) || 0,
        waterFixedRate: Number(flat.waterFixedRate ?? histMatch?.waterFixedRate) || 0,
        electricityMeterNumber: String(flat.electricityMeterNumber || histMatch?.electricityMeterNumber || "").trim(),
        pngNumber: String(flat.pngNumber || histMatch?.pngNumber || "").trim(),
        pngMeterNumber: String(flat.pngMeterNumber || histMatch?.pngMeterNumber || "").trim(),
        waterNumber: String(flat.waterNumber || histMatch?.waterNumber || "").trim(),
        waterMeterNumber: String(flat.waterMeterNumber || histMatch?.waterMeterNumber || "").trim(),
      })
    );
  });

  history.forEach((h) => {
    if (!h || !String(h.renterName || "").trim()) return;
    const flat = flatById.get(h.flatId);
    const prop = propById.get(h.propertyId || flat?.propertyId || "");
    const hUid = String(h.uniqueId || h.renterId || "").trim();
    const isStatusActive = h.status === "Active";
    if (isStatusActive && flat) {
      const flatCleanName = String(flat.renterName || "").trim().toLowerCase();
      const flatUid = String(flat.uniqueId || flat.renterId || "").trim();
      const sameUid = Boolean(hUid && flatUid && hUid === flatUid);
      const sameName = Boolean(flatCleanName && flatCleanName === String(h.renterName || "").trim().toLowerCase());
      if ((sameUid || sameName) && flat.renterStatus !== "Vacant" && flat.renterStatus !== "Left") {
        return;
      }
    }
    const dedupeKey = `hist__${h.id || `${h.flatId}_${hUid || h.renterName}`}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    const normalizedHistStatus = isStatusActive ? "Active" : h.status === "Shifted" ? "Shifted" : "Left";
    results.push(
      createEntry({
        key: dedupeKey,
        sourceType: "history",
        id: h.id,
        flatId: h.flatId || "",
        propertyId: h.propertyId || flat?.propertyId || "",
        propertyName: h.propertyName || prop?.name || "",
        flatName: h.flatName || flat?.flatName || "",
        renterId: h.renterId || hUid || h.id,
        uniqueId: hUid || h.renterId || "",
        renterName: String(h.renterName || "").trim(),
        status: normalizedHistStatus,
        leaveReason: normalizeLeaveReason(h.leaveReason || ""),
        shiftText: normalizedHistStatus === "Left" ? "" : String(h.shiftText || "").trim(),
        openingDue: normalizedHistStatus === "Active" ? Number(h.openingDue ?? h.carriedForwardDue) || 0 : 0,
        openingAdvance: normalizedHistStatus === "Active" ? Number(h.openingAdvance ?? h.carriedForwardAdvance) || 0 : 0,
        mobileNumber: String(h.mobileNumber || "").trim(),
        altMobileNumber: String(h.altMobileNumber || "").trim(),
        aadhaarNumber: String(h.aadhaarNumber || "").trim(),
        address: String(h.address || "").trim(),
        joinDate: String(h.joinDate || "").trim(),
        endDate: String(h.endDate || "").trim(),
        shiftedFromFlatId: String(h.shiftedFromFlatId || "").trim(),
        shiftedFromFlatName: String(h.shiftedFromFlatName || "").trim(),
        shiftedFromPropertyName: String(h.shiftedFromPropertyName || "").trim(),
        shiftedDate: String(h.shiftedDate || "").trim(),
        shiftedFromDate: String(h.shiftedFromDate || h.shiftedDate || "").trim(),
        shiftedToFlatId: String(h.shiftedToFlatId || "").trim(),
        shiftedToFlatName: String(h.shiftedToFlatName || "").trim(),
        shiftedToPropertyName: String(h.shiftedToPropertyName || "").trim(),
        carriedForwardDue: normalizedHistStatus === "Active" ? Number(h.openingDue ?? h.carriedForwardDue) || 0 : 0,
        carriedForwardAdvance: normalizedHistStatus === "Active" ? Number(h.openingAdvance ?? h.carriedForwardAdvance) || 0 : 0,
        carriedForwardAmount: normalizedHistStatus === "Active" ? Number(h.carriedForwardAmount) || 0 : 0,
        carriedForwardType: normalizedHistStatus === "Active" ? String(h.carriedForwardType || "").trim() : "",
        rentPaymentMode: String(h.rentPaymentMode || "Advance").trim(),
        totalFamilyMembers: Number(h.totalFamilyMembers) || 1,
        familyMembers: Array.isArray(h.familyMembers) ? h.familyMembers : [],
        renterPhotoUrl: String(h.renterPhotoUrl || "").trim(),
        aadhaarFrontUrl: String(h.aadhaarFrontUrl || "").trim(),
        aadhaarBackUrl: String(h.aadhaarBackUrl || "").trim(),
        rentAmount: Number(h.rentAmount) || 0,
        electricityFixedRate: Number(h.electricityFixedRate) || 0,
        pngFixedRate: Number(h.pngFixedRate) || 0,
        waterFixedRate: Number(h.waterFixedRate) || 0,
        electricityMeterNumber: String(h.electricityMeterNumber || flat?.electricityMeterNumber || "").trim(),
        pngNumber: String(h.pngNumber || flat?.pngNumber || "").trim(),
        pngMeterNumber: String(h.pngMeterNumber || flat?.pngMeterNumber || "").trim(),
        waterNumber: String(h.waterNumber || flat?.waterNumber || "").trim(),
        waterMeterNumber: String(h.waterMeterNumber || flat?.waterMeterNumber || "").trim(),
      })
    );
  });
  return results;
}

function filterGlobalSearchDirectory(entries, rawQuery) {
  const q = String(rawQuery || "").trim().toLowerCase();
  const list = Array.isArray(entries) ? entries : [];
  const filtered = !q
    ? list
    : list.filter((e) => {
        const haystack = [
          e.renterName,
          e.mobileNumber,
          e.altMobileNumber,
          e.propertyName,
          e.flatName,
          e.propertyAndFlatLabel,
          e.uniqueId,
          e.renterId,
          e.aadhaarNumber,
          e.address,
          e.statusLabel,
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      });
  return [...filtered].sort((a, b) => {
    if (a.status !== b.status) return a.status === "Active" ? -1 : 1;
    if (q) {
      const aStarts = a.renterName.toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = b.renterName.toLowerCase().startsWith(q) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
    }
    return a.renterName.localeCompare(b.renterName);
  });
}

function resolveAccountRole(rawRole) {
  if (typeof rawRole !== "string" || rawRole.trim() === "") return "admin";
  const normalized = rawRole.trim().toLowerCase();
  return VALID_ROLES.has(normalized) ? normalized : "viewer";
}

function deriveFallbackUserId(docId, role = "admin") {
  const prefix = ROLE_PREFIX_MAP[role] || "ADM";
  const clean = String(docId || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 6).toUpperCase();
  return `${prefix}-${clean || "0000"}`;
}

function isUserAccountBlocked(data) {
  if (!data || typeof data !== "object") return false;
  if (Boolean(data.isBlocked) || Boolean(data.blocked)) return true;
  const st = String(data.status || data.accountStatus || "").trim().toLowerCase();
  return st === "blocked";
}

function isSameUserAccount(sess, targetUser) {
  if (!sess || !targetUser) return false;
  const sId = String(sess.id || "").trim();
  const tId = String(targetUser.id || "").trim();
  if (sId && tId && sId === tId) return true;
  const sUid = String(sess.userId || "").trim().toUpperCase();
  const tUid = String(targetUser.userId || "").trim().toUpperCase();
  if (sUid && tUid && sUid === tUid) return true;
  const sEmail = String(sess.email || "").trim().toLowerCase();
  const tEmail = String(targetUser.email || "").trim().toLowerCase();
  if (sEmail && tEmail && sEmail === tEmail) return true;
  return false;
}

function resolveAccountSessionIdentity(accountOrSession) {
  if (!accountOrSession || typeof accountOrSession !== "object") return "";
  const rawEmail = String(accountOrSession.email || "").trim().toLowerCase();
  if (rawEmail) return rawEmail;
  const rawId = String(accountOrSession.id || "").trim().toLowerCase();
  if (rawId) return rawId;
  const rawUid = String(accountOrSession.userId || "").trim().toLowerCase();
  return rawUid;
}

function evaluateAdminLogin(accounts, rawEmail, rawPassword) {
  const normalizedEmail = String(rawEmail || "").trim().toLowerCase();
  if (!normalizedEmail || !rawPassword) {
    return { allowed: false, error: INVALID_CREDENTIALS_MESSAGE };
  }
  if (/\s/.test(normalizedEmail)) {
    return { allowed: false, error: "Please enter a valid Email ID." };
  }
  const emailMatches = (accounts || []).filter(
    (account) => String((account && account.email) || "").trim().toLowerCase() === normalizedEmail
  );
  if (emailMatches.length === 0) {
    return { allowed: false, error: INVALID_CREDENTIALS_MESSAGE };
  }
  const matched =
    emailMatches.find((account) => resolveAccountRole(account.role) === "admin") || emailMatches[0];
  if (isUserAccountBlocked(matched)) {
    return { allowed: false, blocked: true, account: matched, error: ACCOUNT_BLOCKED_MESSAGE };
  }
  if (matched.password !== rawPassword) {
    return { allowed: false, error: INVALID_CREDENTIALS_MESSAGE };
  }
  if (resolveAccountRole(matched.role) !== "admin") {
    return { allowed: false, error: INVALID_CREDENTIALS_MESSAGE };
  }
  return { allowed: true, account: { ...matched, role: "admin" } };
}

function generateNextUserId(accounts, role = "admin") {
  const prefix = ROLE_PREFIX_MAP[role] || "ADM";
  const pattern = new RegExp(`^${prefix}-(\\d+)$`, "i");
  const used = new Set();
  let maxNum = 1000;
  for (const acc of accounts || []) {
    const id = String(acc.userId || "").trim().toUpperCase();
    used.add(id);
    const match = pattern.exec(id);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  let next = maxNum + 1;
  while (used.has(`${prefix}-${next}`) || isDuplicateUserIdInFirebase(accounts, `${prefix}-${next}`)) next += 1;
  return `${prefix}-${next}`;
}

function isRenterCreateUserRole(role) {
  return String(role || "").trim().toLowerCase() === "renter";
}

function normalizeUniqueIdForAccount(raw) {
  return String(raw ?? "").trim().replace(/\s+/g, "").toUpperCase();
}

function accountMatchesUniqueId(acc, targetNorm) {
  if (!acc || !targetNorm) return false;
  return [acc.uniqueId, acc.renterId, acc.userId].some((val) => {
    const norm = normalizeUniqueIdForAccount(val);
    return norm !== "" && norm === targetNorm;
  });
}

function findExistingAccountByUniqueId(accounts, candidateUniqueId, excludeDocId = "") {
  const targetNorm = normalizeUniqueIdForAccount(candidateUniqueId);
  if (!targetNorm || !Array.isArray(accounts)) return null;
  for (const acc of accounts) {
    if (!acc) continue;
    if (excludeDocId && acc.id === excludeDocId) continue;
    if (state.deletedUserDocIds && acc.id && state.deletedUserDocIds.has(acc.id)) continue;
    if (accountMatchesUniqueId(acc, targetNorm)) return acc;
  }
  return null;
}

function findPastRecordByUniqueId(candidateUniqueId) {
  const targetNorm = normalizeUniqueIdForAccount(candidateUniqueId);
  if (!targetNorm) return null;
  const properties = Array.isArray(state.workspace?.properties) ? state.workspace.properties : [];
  const propNameById = new Map();
  for (const p of properties) {
    if (p && p.id && p.name) propNameById.set(String(p.id), String(p.name).trim());
  }
  const flats = Array.isArray(state.workspace?.flats) ? state.workspace.flats : [];
  const matchedFlat = flats.find(
    (f) =>
      f &&
      (normalizeUniqueIdForAccount(f.uniqueId) === targetNorm ||
        normalizeUniqueIdForAccount(f.renterId) === targetNorm)
  );
  if (matchedFlat) {
    return {
      uniqueId: targetNorm,
      name: String(matchedFlat.renterName || "").trim(),
      propertyName: matchedFlat.propertyId ? propNameById.get(String(matchedFlat.propertyId)) || "" : "",
      flatName: String(matchedFlat.flatName || "").trim(),
      mobile: String(matchedFlat.mobileNumber || matchedFlat.mobile || matchedFlat.altMobileNumber || "").trim(),
      email: String(matchedFlat.email || "").trim(),
      aadhaar: String(matchedFlat.aadhaarNumber || "").trim(),
      source: "flat",
    };
  }
  const history = Array.isArray(state.workspace?.renterHistory) ? [...state.workspace.renterHistory] : [];
  history.sort(
    (a, b) =>
      (Number(b?.archivedAtMs) || 0) - (Number(a?.archivedAtMs) || 0) ||
      String(b?.endDate || b?.joinDate || "").localeCompare(String(a?.endDate || a?.joinDate || ""))
  );
  const matchedHistory = history.find(
    (h) =>
      h &&
      (normalizeUniqueIdForAccount(h.uniqueId) === targetNorm ||
        normalizeUniqueIdForAccount(h.renterId) === targetNorm)
  );
  if (matchedHistory) {
    const propName =
      String(matchedHistory.propertyName || "").trim() ||
      (matchedHistory.propertyId ? propNameById.get(String(matchedHistory.propertyId)) || "" : "");
    return {
      uniqueId: targetNorm,
      name: String(matchedHistory.renterName || "").trim(),
      propertyName: propName,
      flatName: String(matchedHistory.flatName || "").trim(),
      mobile: String(matchedHistory.mobileNumber || matchedHistory.mobile || "").trim(),
      email: String(matchedHistory.email || "").trim(),
      aadhaar: String(matchedHistory.aadhaarNumber || "").trim(),
      source: "renterHistory",
    };
  }
  const deletedArchives = loadLocalFallback(STORAGE_KEYS.DELETED_USER_RECORDS, []);
  if (Array.isArray(deletedArchives) && deletedArchives.length > 0) {
    const sortedDel = [...deletedArchives].sort((a, b) => (Number(b?.deletedAtMs) || 0) - (Number(a?.deletedAtMs) || 0));
    const matchedDeleted = sortedDel.find((acc) => accountMatchesUniqueId(acc, targetNorm));
    if (matchedDeleted) {
      return {
        uniqueId: targetNorm,
        name: String(matchedDeleted.name || "").trim(),
        propertyName: String(matchedDeleted.assignedProperty || "").trim(),
        flatName: String(matchedDeleted.assignedFlat || "").trim(),
        mobile: String(matchedDeleted.mobile || "").trim(),
        email: String(matchedDeleted.email || "").trim(),
        aadhaar: String(matchedDeleted.aadhaar || "").trim(),
        source: "deletedAccount",
      };
    }
  }
  const bills = Array.isArray(state.workspace?.bills) ? [...state.workspace.bills] : [];
  bills.sort(
    (a, b) =>
      String(b?.billingMonthKey || "").localeCompare(String(a?.billingMonthKey || "")) ||
      (Number(b?.createdAtMs) || 0) - (Number(a?.createdAtMs) || 0)
  );
  const matchedBill = bills.find(
    (b) =>
      b &&
      (normalizeUniqueIdForAccount(b.uniqueId) === targetNorm ||
        normalizeUniqueIdForAccount(b.renterId) === targetNorm)
  );
  if (matchedBill) {
    const propName =
      String(matchedBill.propertyName || "").trim() ||
      (matchedBill.propertyId ? propNameById.get(String(matchedBill.propertyId)) || "" : "");
    return {
      uniqueId: targetNorm,
      name: String(matchedBill.renterName || "").trim(),
      propertyName: propName,
      flatName: String(matchedBill.flatName || "").trim(),
      mobile: "",
      email: "",
      aadhaar: "",
      source: "bill",
    };
  }
  return null;
}

function evaluateUniqueIdForAccountCreation(candidateUniqueId, activeAccounts) {
  const normalizedId = normalizeUniqueIdForAccount(candidateUniqueId);
  if (!normalizedId) {
    return {
      normalizedId: "",
      isDuplicateActive: false,
      existingAccount: null,
      pastRecord: null,
      canCreate: true,
      errorMessage: "",
    };
  }
  const existingAccount = findExistingAccountByUniqueId(activeAccounts, normalizedId);
  const pastRecord = findPastRecordByUniqueId(normalizedId);
  if (existingAccount) {
    const existingUserId = String(existingAccount.userId || existingAccount.renterId || "RNT-XXXX").trim();
    return {
      normalizedId,
      isDuplicateActive: true,
      existingAccount,
      pastRecord,
      canCreate: false,
      errorMessage: `This Unique ID already has a lifetime account (${existingUserId}).`,
    };
  }
  return {
    normalizedId,
    isDuplicateActive: false,
    existingAccount: null,
    pastRecord,
    canCreate: true,
    errorMessage: "",
  };
}

function extractClean10DigitMobile(rawMobile) {
  const digits = String(rawMobile ?? "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  if (digits.length === 10) return digits;
  return "";
}

function buildActiveFlatTag(propertyName, flatName) {
  const prop = String(propertyName || "").trim();
  const flat = String(flatName || "").trim();
  if (!prop && !flat) return "";
  if (!prop) return flat;
  if (!flat) return prop;
  const propLower = prop.toLowerCase();
  const flatLower = flat.toLowerCase();
  if (flatLower === propLower || flatLower.startsWith(`${propLower} -`) || flatLower.startsWith(`${propLower} –`)) {
    return flat;
  }
  return `${prop} - ${flat}`;
}

function normalizeActiveFlatsList(rawList, fallbackProperty = "", fallbackFlat = "", isBlocked = false) {
  if (Array.isArray(rawList)) {
    const seen = new Map();
    for (const entry of rawList) {
      const clean = String(entry ?? "").trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) seen.set(key, clean);
    }
    return Array.from(seen.values());
  }
  if (!isBlocked) {
    const fallbackTag = buildActiveFlatTag(fallbackProperty, fallbackFlat);
    if (fallbackTag) return [fallbackTag];
  }
  return [];
}

function addFlatToActiveFlats(activeFlats, propertyName, flatName) {
  const tag = buildActiveFlatTag(propertyName, flatName);
  const base = normalizeActiveFlatsList(activeFlats);
  if (!tag) return base;
  const tagLower = tag.toLowerCase();
  const flatLower = String(flatName || "").trim().toLowerCase();
  const filtered = base.filter((entry) => {
    const eLower = entry.toLowerCase();
    if (eLower === tagLower) return false;
    if (propertyName && flatLower && eLower === flatLower) return false;
    return true;
  });
  return [...filtered, tag];
}

function removeFlatFromActiveFlats(activeFlats, propertyName, flatName) {
  const base = normalizeActiveFlatsList(activeFlats);
  const tagLower = buildActiveFlatTag(propertyName, flatName).toLowerCase();
  const flatLower = String(flatName || "").trim().toLowerCase();
  const propLower = String(propertyName || "").trim().toLowerCase();
  const nextActiveFlats = base.filter((entry) => {
    const eLower = entry.toLowerCase().replace(/\s*–\s*/g, " - ");
    if (tagLower && eLower === tagLower) return false;
    if (flatLower && eLower === flatLower) return false;
    if (propLower && flatLower && eLower === `${propLower} - ${flatLower}`) return false;
    return true;
  });
  return {
    nextActiveFlats,
    shouldAutoBlock: nextActiveFlats.length === 0,
  };
}

function parseScopeFromFlatTag(tag, fallbackProperty = "", fallbackFlat = "") {
  const clean = String(tag || "").trim();
  if (!clean) {
    return {
      assignedProperty: String(fallbackProperty || "").trim(),
      assignedFlat: String(fallbackFlat || "").trim(),
    };
  }
  const parts = clean.split(/\s*[-–]\s*/);
  if (parts.length >= 2) {
    return {
      assignedProperty: parts[0].trim(),
      assignedFlat: parts.slice(1).join(" - ").trim(),
    };
  }
  return {
    assignedProperty: String(fallbackProperty || "").trim(),
    assignedFlat: clean,
  };
}

function loadAutoCreatedAccountUniqueIds() {
  const set = new Set();
  if (state && state.autoCreatedAccountUids instanceof Set) {
    for (const id of state.autoCreatedAccountUids) {
      const norm = normalizeUniqueIdForAccount(id);
      if (norm) set.add(norm);
    }
  }
  if (typeof STORAGE_KEYS !== "undefined" && STORAGE_KEYS.AUTO_CREATED_RENTER_UIDS) {
    const stored = loadLocalFallback(STORAGE_KEYS.AUTO_CREATED_RENTER_UIDS, []);
    if (Array.isArray(stored)) {
      for (const id of stored) {
        const norm = normalizeUniqueIdForAccount(id);
        if (norm) set.add(norm);
      }
    }
  }
  if (typeof STORAGE_KEYS !== "undefined" && STORAGE_KEYS.DELETED_USER_RECORDS) {
    const deletedArchives = loadLocalFallback(STORAGE_KEYS.DELETED_USER_RECORDS, []);
    if (Array.isArray(deletedArchives)) {
      for (const d of deletedArchives) {
        if (!d) continue;
        for (const cand of [d.uniqueId, d.renterId, d.email]) {
          const norm = normalizeUniqueIdForAccount(cand);
          if (norm) set.add(norm);
        }
      }
    }
  }
  return set;
}

function saveAutoCreatedAccountUniqueIds(uidList) {
  const normalized = [];
  const seen = new Set();
  for (const id of uidList || []) {
    const norm = normalizeUniqueIdForAccount(id);
    if (norm && !seen.has(norm)) {
      seen.add(norm);
      normalized.push(norm);
    }
  }
  if (state) {
    state.autoCreatedAccountUids = new Set(normalized);
  }
  if (typeof STORAGE_KEYS !== "undefined" && STORAGE_KEYS.AUTO_CREATED_RENTER_UIDS) {
    saveLocalFallback(STORAGE_KEYS.AUTO_CREATED_RENTER_UIDS, normalized);
  }
  return normalized;
}

function markUniqueIdAutoAccountCreated(rawUid) {
  const norm = normalizeUniqueIdForAccount(rawUid);
  if (!norm) return [];
  const set = loadAutoCreatedAccountUniqueIds();
  set.add(norm);
  return saveAutoCreatedAccountUniqueIds(Array.from(set));
}

function planRenterProfileAccountSync({
  uniqueId,
  renterName,
  mobileNumber,
  mobile,
  aadhaarNumber = "",
  propertyName = "",
  flatName = "",
  renterStatus = "Active",
  existingUsers = [],
  createdUniqueIdsHistory = null,
}) {
  const normUid = normalizeUniqueIdForAccount(uniqueId);
  const cleanName = String(renterName || "").trim();
  const cleanMobile10 = extractClean10DigitMobile(mobileNumber ?? mobile);
  const cleanProp = String(propertyName || "").trim();
  const cleanFlat = String(flatName || "").trim();
  const statusNorm = String(renterStatus || "Active").trim();
  if (statusNorm === "Left" || statusNorm === "Vacant") {
    return { action: "skip", reason: "inactive_status", toastMessage: "" };
  }
  if (!normUid || !cleanName || !cleanMobile10) {
    return { action: "skip", reason: "incomplete_profile", toastMessage: "" };
  }
  const existingByUid = findExistingAccountByUniqueId(existingUsers, normUid);
  const existingByEmail = (existingUsers || []).find(
    (acc) =>
      acc &&
      !(state.deletedUserDocIds && acc.id && state.deletedUserDocIds.has(acc.id)) &&
      String(acc.email || "").trim().toLowerCase() === normUid.toLowerCase()
  ) || null;
  if (existingByUid || existingByEmail) {
    return { action: "skip", reason: "already_exists", toastMessage: "" };
  }
  const historySet = loadAutoCreatedAccountUniqueIds();
  if (createdUniqueIdsHistory && typeof createdUniqueIdsHistory[Symbol.iterator] === "function") {
    for (const hUid of createdUniqueIdsHistory) {
      const hNorm = normalizeUniqueIdForAccount(hUid);
      if (hNorm) historySet.add(hNorm);
    }
  }
  if (historySet.has(normUid)) {
    return { action: "skip", reason: "already_created_previously", toastMessage: "" };
  }
  const nextUserId = generateNextUserId(existingUsers, "renter");
  const activeFlats = addFlatToActiveFlats([], cleanProp, cleanFlat);
  const formattedMobile = `+91 ${cleanMobile10}`;
  const payload = {
    userId: nextUserId,
    name: cleanName,
    password: cleanMobile10,
    role: "renter",
    isBlocked: false,
    blocked: false,
    status: "active",
    email: normUid,
    mobile: formattedMobile,
    phone: formattedMobile,
    aadhaar: String(aadhaarNumber || "").trim(),
    uniqueId: normUid,
    renterId: normUid,
    assignedProperty: cleanProp,
    assignedFlat: cleanFlat,
    activeFlats,
  };
  return {
    action: "create",
    userId: nextUserId,
    payload,
    toastMessage: `Profile Saved & New Renter Account (${nextUserId}) Created!`,
  };
}

function planRenterLeaveLifecycle({
  uniqueId,
  propertyName = "",
  flatName = "",
  existingUsers = [],
  otherActiveFlatsForSameUid = [],
}) {
  const normUid = normalizeUniqueIdForAccount(uniqueId);
  if (!normUid) return { action: "none", shouldAutoBlock: false };
  const existing = findExistingAccountByUniqueId(existingUsers, normUid);
  if (!existing) return { action: "none", shouldAutoBlock: false };
  const seedActiveFlats = normalizeActiveFlatsList(
    existing.activeFlats,
    existing.assignedProperty,
    existing.assignedFlat,
    Boolean(existing.isBlocked)
  );
  let combined = [...seedActiveFlats];
  for (const other of otherActiveFlatsForSameUid || []) {
    if (other && (other.propertyName || other.flatName)) {
      combined = addFlatToActiveFlats(combined, other.propertyName || "", other.flatName || "");
    } else if (typeof other === "string" && other.trim()) {
      combined = addFlatToActiveFlats(combined, "", other.trim());
    }
  }
  const { nextActiveFlats, shouldAutoBlock } = removeFlatFromActiveFlats(combined, propertyName, flatName);
  const updates = {
    activeFlats: nextActiveFlats,
    isBlocked: shouldAutoBlock,
  };
  if (!shouldAutoBlock && nextActiveFlats.length > 0) {
    const remainingScope = parseScopeFromFlatTag(
      nextActiveFlats[nextActiveFlats.length - 1],
      existing.assignedProperty,
      existing.assignedFlat
    );
    updates.assignedProperty = remainingScope.assignedProperty;
    updates.assignedFlat = remainingScope.assignedFlat;
  }
  return {
    action: "update",
    existingId: existing.id,
    userId: String(existing.userId || existing.renterId || normUid).trim(),
    shouldAutoBlock,
    nextActiveFlats,
    updates,
  };
}

function planRenterShiftLifecycle({
  uniqueId,
  renterName = "",
  sourcePropertyName = "",
  sourceFlatName = "",
  targetPropertyName = "",
  targetFlatName = "",
  existingUsers = [],
}) {
  const normUid = normalizeUniqueIdForAccount(uniqueId);
  if (!normUid) return { action: "none" };
  const existing = findExistingAccountByUniqueId(existingUsers, normUid);
  if (!existing) return { action: "none" };
  const seedActiveFlats = normalizeActiveFlatsList(
    existing.activeFlats,
    existing.assignedProperty,
    existing.assignedFlat,
    Boolean(existing.isBlocked)
  );
  const withTarget = addFlatToActiveFlats(seedActiveFlats, targetPropertyName, targetFlatName);
  const { nextActiveFlats } = removeFlatFromActiveFlats(withTarget, sourcePropertyName, sourceFlatName);
  const ensuredActiveFlats = nextActiveFlats.length > 0
    ? nextActiveFlats
    : addFlatToActiveFlats([], targetPropertyName, targetFlatName);
  const updates = {
    assignedProperty: String(targetPropertyName || existing.assignedProperty || "").trim(),
    assignedFlat: String(targetFlatName || existing.assignedFlat || "").trim(),
    activeFlats: ensuredActiveFlats,
    isBlocked: false,
  };
  return {
    action: "update",
    existingId: existing.id,
    userId: String(existing.userId || existing.renterId || normUid).trim(),
    updates,
  };
}

function isEmailTaken(accounts, candidate, excludeId) {
  const norm = String(candidate || "").trim().toLowerCase();
  if (!norm) return false;
  return (accounts || []).some((acc) => {
    if (!acc) return false;
    if (excludeId && acc.id === excludeId) return false;
    return String(acc.email || "").trim().toLowerCase() === norm;
  });
}

function validateCreateUserInput(input) {
  const errors = {};
  const trimmedName = String(input.name || "").trim();
  const trimmedEmail = String(input.email ?? "").trim().toLowerCase();
  if (trimmedName.length < 2) errors.name = "Full name must be at least 2 characters.";
  if (!trimmedEmail) {
    errors.email = "Email ID is required. Please enter a valid Email ID.";
  } else if (/\s/.test(trimmedEmail)) {
    errors.email = "Email ID cannot contain spaces.";
  }
  if (String(input.password || "").length < 6) {
    errors.password = "Password must be at least 6 characters.";
  }
  if (!VALID_ROLES.has(input.role)) errors.role = "Select a valid role.";
  return { valid: Object.keys(errors).length === 0, errors };
}

function normalizeSessionKey(identifier) {
  return String(identifier || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "_");
}

function normalizeThemePreference(value) {
  if (typeof value !== "string") return null;
  const cleaned = value.trim().toLowerCase();
  return cleaned === "dark" || cleaned === "light" || cleaned === "system" ? cleaned : null;
}

function normalizePropertyUpiDisplayName(rawUpiDisplayName) {
  if (rawUpiDisplayName === null || rawUpiDisplayName === undefined) return "";
  return String(rawUpiDisplayName).trim();
}

function normalizeContactSettingRow(raw) {
  if (!raw || typeof raw !== "object") return null;
  const scopeKey = String(raw.scopeKey ?? raw.Scope_Key ?? raw.scope ?? "all").trim() || "all";
  const name = String(raw.name ?? raw.Contact_Name ?? raw.officeName ?? raw.Office_Name ?? "").trim();
  const phone = String(raw.phone ?? raw.Primary_Phone ?? raw.primaryPhone ?? raw.Phone ?? "").trim();
  const email = String(raw.email ?? raw.Email ?? raw.supportEmail ?? raw.Support_Email ?? "").trim();
  const secondaryPhone = String(raw.secondaryPhone ?? raw.Secondary_Phone ?? raw.emergencyPhone ?? "").trim();
  const address = String(raw.address ?? raw.Address ?? raw.officeAddress ?? raw.Office_Address ?? "").trim();
  const scopeLabel = String(raw.scopeLabel ?? raw.Scope_Label ?? (scopeKey === "all" ? "All Properties" : scopeKey)).trim();
  if (!name && !phone && !email && !secondaryPhone && !address) return null;
  return {
    scopeKey,
    scopeLabel,
    name,
    phone,
    email,
    secondaryPhone,
    address,
    updatedBy: String(raw.updatedBy ?? raw.Updated_By ?? "").trim(),
    updatedAt: String(raw.updatedAt ?? raw.Updated_At ?? "").trim(),
  };
}

function extractContactSettingsArray(resData) {
  if (!resData) return [];
  let rawList = [];
  if (Array.isArray(resData)) {
    rawList = resData;
  } else if (Array.isArray(resData.contactSettings)) {
    rawList = resData.contactSettings;
  } else if (Array.isArray(resData.data)) {
    rawList = resData.data;
  } else if (resData.contact && typeof resData.contact === "object") {
    rawList = [resData.contact];
  } else if (typeof resData === "object" && (resData.name || resData.Contact_Name || resData.phone || resData.Primary_Phone || resData.email || resData.Email)) {
    rawList = [resData];
  }
  return rawList.map(normalizeContactSettingRow).filter(Boolean);
}

function syncContactDraftForScope(scopeKey) {
  const ap = state.adminPanel;
  const key = String(scopeKey || "all").trim() || "all";
  const keyLower = key.toLowerCase();
  ap.contactScopeKey = key;
  const list = Array.isArray(ap.contactSettings) ? ap.contactSettings : [];
  let match = list.find((c) => String(c.scopeKey || "all").trim().toLowerCase() === keyLower);
  if (!match && keyLower === "all") {
    match = list.find((c) => !String(c.scopeKey || "").trim() || String(c.scopeLabel || "").trim().toLowerCase() === "all properties");
  }
  ap.contactDraft = {
    name: String(match?.name || ""),
    phone: String(match?.phone || ""),
    email: String(match?.email || ""),
    secondaryPhone: String(match?.secondaryPhone || ""),
    address: String(match?.address || ""),
  };
}

function roundMoney2(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function validateBataidarMobile10Digit(raw) {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) {
    return { valid: false, digits: "", error: "Mobile Number is required (exact 10 digits)." };
  }
  if (!/^\d{10}$/.test(digits)) {
    return {
      valid: false,
      digits,
      error: `Mobile Number must be strictly 10 digits (got ${digits.length}).`,
    };
  }
  return { valid: true, digits, error: "" };
}

function getDefaultLandPeriodYearLabel() {
  const nowYear = Number(String(getISTDateString() || "2026-01-01").slice(0, 4)) || 2026;
  return `${nowYear}-${nowYear + 1}`;
}

function computeLandReceiptSnapshot({
  areaDecimal = 0,
  ratePerDecimal = 0,
  amountPaid = 0,
  paymentStatus = "Paid",
}) {
  const area = roundMoney2(Math.max(0, Number(areaDecimal) || 0));
  const rate = roundMoney2(Math.max(0, Number(ratePerDecimal) || 0));
  const totalBillAmount = roundMoney2(area * rate);
  const rawPaid = roundMoney2(Math.max(0, Number(amountPaid) || 0));
  const paid = String(paymentStatus || "").trim() === "Unpaid" && rawPaid === 0 ? 0 : rawPaid;
  const diff = roundMoney2(paid - totalBillAmount);
  let dueAmount = 0;
  let advanceAmount = 0;
  let balanceType = "Paid";
  let balanceAmount = 0;
  if (diff < -0.005) {
    dueAmount = roundMoney2(Math.abs(diff));
    balanceType = "Due";
    balanceAmount = dueAmount;
  } else if (diff > 0.005) {
    advanceAmount = roundMoney2(diff);
    balanceType = "Advance";
    balanceAmount = advanceAmount;
  }
  let resolvedStatus = String(paymentStatus || "").trim();
  if (balanceType === "Due") {
    resolvedStatus = paid <= 0 ? "Unpaid" : "Partial";
  } else {
    resolvedStatus = "Paid";
  }
  return {
    plotAreaDecimalSnapshot: area,
    ratePerDecimalSnapshot: rate,
    totalBillAmount,
    amountPaid: paid,
    dueAmount,
    advanceAmount,
    balanceType,
    balanceAmount,
    paymentStatus: resolvedStatus,
  };
}

function updateLockedLandReceiptSnapshot(existingReceipt, updates = {}) {
  if (!existingReceipt || typeof existingReceipt !== "object") return null;
  const lockedArea = roundMoney2(
    Math.max(0, Number(existingReceipt.plotAreaDecimalSnapshot ?? existingReceipt.areaDecimalSnapshot ?? 0) || 0)
  );
  const lockedRate = roundMoney2(
    Math.max(0, Number(existingReceipt.ratePerDecimalSnapshot ?? existingReceipt.rateApplied ?? 0) || 0)
  );
  const lockedTotal = roundMoney2(
    Number(existingReceipt.totalBillAmount) > 0
      ? Number(existingReceipt.totalBillAmount)
      : lockedArea * lockedRate
  );
  const nextStatusInput =
    updates.paymentStatus !== undefined ? String(updates.paymentStatus).trim() : existingReceipt.paymentStatus;
  const nextPaidRaw =
    updates.amountPaid !== undefined ? Number(updates.amountPaid) : Number(existingReceipt.amountPaid || 0);
  const paid = nextStatusInput === "Unpaid" && (Number(nextPaidRaw) || 0) <= 0
    ? 0
    : roundMoney2(Math.max(0, Number(nextPaidRaw) || 0));
  const diff = roundMoney2(paid - lockedTotal);
  let dueAmount = 0;
  let advanceAmount = 0;
  let balanceType = "Paid";
  let balanceAmount = 0;
  if (diff < -0.005) {
    dueAmount = roundMoney2(Math.abs(diff));
    balanceType = "Due";
    balanceAmount = dueAmount;
  } else if (diff > 0.005) {
    advanceAmount = roundMoney2(diff);
    balanceType = "Advance";
    balanceAmount = advanceAmount;
  }
  const resolvedStatus =
    balanceType === "Due" ? (paid <= 0 ? "Unpaid" : "Partial") : "Paid";
  return {
    ...existingReceipt,
    periodLabel:
      updates.periodLabel !== undefined
        ? String(updates.periodLabel || "").trim() || existingReceipt.periodLabel
        : existingReceipt.periodLabel,
    paymentDate:
      updates.paymentDate !== undefined
        ? String(updates.paymentDate || "").trim() || existingReceipt.paymentDate
        : existingReceipt.paymentDate,
    paymentMode:
      updates.paymentMode !== undefined
        ? String(updates.paymentMode || "").trim() || existingReceipt.paymentMode
        : existingReceipt.paymentMode,
    plotAreaDecimalSnapshot: lockedArea,
    ratePerDecimalSnapshot: lockedRate,
    totalBillAmount: lockedTotal,
    amountPaid: paid,
    dueAmount,
    advanceAmount,
    balanceType,
    balanceAmount,
    paymentStatus: resolvedStatus,
    updatedAt: getISTIsoTimestamp(),
  };
}

function getReceiptsForPlotSorted(plotId, receipts = []) {
  const targetId = String(plotId || "").trim();
  return (Array.isArray(receipts) ? receipts : [])
    .filter((r) => r && String(r.plotId || "").trim() === targetId)
    .sort((a, b) => {
      const ta = Number(a.createdAtMs || 0) || Date.parse(a.paymentDate || a.createdAt || "") || 0;
      const tb = Number(b.createdAtMs || 0) || Date.parse(b.paymentDate || b.createdAt || "") || 0;
      return tb - ta;
    });
}

function computePlotCardPaymentSummary(plot, receipts = []) {
  const p = plot || {};
  const bat = p.currentBataidar && p.currentBataidar.name ? p.currentBataidar : null;
  if (!bat) {
    return {
      hasBataidar: false,
      bataidarName: "Not Assigned",
      statusType: "Not Assigned",
      badgeText: "Not Assigned",
      latestPeriod: "",
      dueOrAdvanceAmount: 0,
      receiptCount: 0,
    };
  }
  const batSid = String(bat.bataidarSessionId || "").trim();
  const plotReceipts = getReceiptsForPlotSorted(p.id, receipts);
  const currentBatReceipts = batSid
    ? plotReceipts.filter(
        (r) =>
          String(r.bataidarSessionId || "").trim() === batSid ||
          (!r.bataidarSessionId &&
            String(r.bataidarNameSnapshot || "").trim().toLowerCase() ===
              String(bat.name || "").trim().toLowerCase())
      )
    : plotReceipts;
  if (currentBatReceipts.length === 0) {
    return {
      hasBataidar: true,
      bataidarName: bat.name,
      statusType: "No Receipt",
      badgeText: "No Receipt Yet",
      latestPeriod: "Awaiting Bill",
      dueOrAdvanceAmount: 0,
      receiptCount: 0,
    };
  }
  const latest = currentBatReceipts[0];
  let totalBilled = 0;
  let totalPaid = 0;
  for (const r of currentBatReceipts) {
    totalBilled = roundMoney2(totalBilled + Math.max(0, Number(r.totalBillAmount) || 0));
    totalPaid = roundMoney2(totalPaid + Math.max(0, Number(r.amountPaid) || 0));
  }
  const netDiff = roundMoney2(totalPaid - totalBilled);
  let statusType = "Paid";
  let badgeText = "Paid";
  let dueOrAdvanceAmount = 0;
  if (netDiff < -0.005) {
    statusType = "Due";
    dueOrAdvanceAmount = roundMoney2(Math.abs(netDiff));
    badgeText = `Due · ₹${formatINR(dueOrAdvanceAmount)}`;
  } else if (netDiff > 0.005) {
    statusType = "Advance";
    dueOrAdvanceAmount = roundMoney2(netDiff);
    badgeText = `Advance · ₹${formatINR(dueOrAdvanceAmount)}`;
  }
  return {
    hasBataidar: true,
    bataidarName: bat.name,
    statusType,
    badgeText,
    latestPeriod: String(latest.periodLabel || "").trim() || "-",
    dueOrAdvanceAmount,
    receiptCount: currentBatReceipts.length,
    totalBilled,
    totalPaid,
  };
}

function archiveAndRemoveBataidarFromPlot({ plot, receipts = [], nowMs = Date.now() }) {
  if (!plot || !plot.currentBataidar) {
    return { ok: false, error: "No active Bataidar assigned to this plot." };
  }
  const bat = plot.currentBataidar;
  const batSid = String(bat.bataidarSessionId || "").trim();
  const plotReceipts = getReceiptsForPlotSorted(plot.id, receipts);
  const batReceipts = batSid
    ? plotReceipts.filter(
        (r) =>
          String(r.bataidarSessionId || "").trim() === batSid ||
          (!r.bataidarSessionId &&
            String(r.bataidarNameSnapshot || "").trim().toLowerCase() ===
              String(bat.name || "").trim().toLowerCase())
      )
    : plotReceipts;

  let totalBilled = 0;
  let totalPaid = 0;
  for (const r of batReceipts) {
    totalBilled = roundMoney2(totalBilled + Math.max(0, Number(r.totalBillAmount) || 0));
    totalPaid = roundMoney2(totalPaid + Math.max(0, Number(r.amountPaid) || 0));
  }
  const netDiff = roundMoney2(totalPaid - totalBilled);
  let balanceType = "Settled";
  let dueAmount = 0;
  let advanceAmount = 0;
  if (netDiff < -0.005) {
    balanceType = "Due";
    dueAmount = roundMoney2(Math.abs(netDiff));
  } else if (netDiff > 0.005) {
    balanceType = "Advance";
    advanceAmount = roundMoney2(netDiff);
  }

  const rawRates = Array.isArray(bat.rateHistory) && bat.rateHistory.length > 0
    ? bat.rateHistory
    : [{ ratePerDecimal: roundMoney2(Number(bat.ratePerDecimal) || 0), changedAt: bat.assignedAt || getISTDateString() }];
  for (const r of batReceipts) {
    const rRate = roundMoney2(Number(r.ratePerDecimalSnapshot) || 0);
    if (rRate > 0 && !rawRates.some((x) => roundMoney2(Number(x.ratePerDecimal) || 0) === rRate)) {
      rawRates.push({ ratePerDecimal: rRate, changedAt: r.paymentDate || "" });
    }
  }

  const archiveRecord = {
    id: `FBAT_${nowMs}`,
    bataidarSessionId: batSid || `BAT_${nowMs}`,
    plotId: plot.id,
    plotOwnerName: String(plot.ownerName || "").trim(),
    plotLocation: String(plot.location || "").trim(),
    plotNickname: String(plot.locationNickname || "").trim(),
    areaDecimal: roundMoney2(Number(plot.areaDecimal) || 0),
    name: String(bat.name || "").trim(),
    aadhaar: String(bat.aadhaar || "").trim(),
    mobile: String(bat.mobile || "").trim(),
    address: String(bat.address || "").trim(),
    notes: String(bat.notes || "").trim(),
    lastRatePerDecimal: roundMoney2(Number(bat.ratePerDecimal) || 0),
    rateHistory: rawRates,
    totalBilled,
    totalPaid,
    dueAmount,
    advanceAmount,
    balanceType,
    receiptCount: batReceipts.length,
    assignedAt: String(bat.assignedAt || "").trim(),
    removedAt: getISTDateString(),
    removedAtMs: nowMs,
  };

  const updatedPlot = {
    ...plot,
    currentBataidar: null,
    updatedAt: getISTIsoTimestamp(),
  };

  return {
    ok: true,
    updatedPlot,
    archiveRecord,
  };
}

function loadLandRecordsV2Local() {
  const raw = loadLocalFallback(STORAGE_KEYS.LAND_RECORDS_V2, null);
  if (!raw || typeof raw !== "object") {
    return { plots: [], receipts: [], formerBataidars: [] };
  }
  return {
    plots: Array.isArray(raw.plots) ? raw.plots : [],
    receipts: Array.isArray(raw.receipts) ? raw.receipts : [],
    formerBataidars: Array.isArray(raw.formerBataidars) ? raw.formerBataidars : [],
  };
}

function saveLandRecordsV2Local({ plots = [], receipts = [], formerBataidars = [] } = {}) {
  saveLocalFallback(STORAGE_KEYS.LAND_RECORDS_V2, {
    schemaVersion: "land_v2",
    plots: Array.isArray(plots) ? plots : [],
    receipts: Array.isArray(receipts) ? receipts : [],
    formerBataidars: Array.isArray(formerBataidars) ? formerBataidars : [],
    savedAtMs: Date.now(),
  });
}

function isSavingFdCategory(category) {
  const norm = String(category || "").toLowerCase();
  return norm.includes("saving") || norm.includes("fixed deposit") || norm.includes("fd");
}

function computeFdMaturityAmount(principal, annualRatePercent, tenureYears, compoundingPerYear = 4) {
  const p = Math.max(0, Number(principal) || 0);
  const r = Math.max(0, Number(annualRatePercent) || 0);
  const t = Math.max(0, Number(tenureYears) || 0);
  if (p <= 0 || r <= 0 || t <= 0) return roundMoney2(p);
  const n = Math.max(1, compoundingPerYear);
  return roundMoney2(p * Math.pow(1 + r / (100 * n), n * t));
}

function computePlaceWisePortfolioSummary({ properties = [], bills = [], fdPortfolio = [] }) {
  const propMap = new Map();
  const placeTotals = new Map();
  for (const prop of properties || []) {
    const name = String(prop.name || "").trim();
    if (!name) continue;
    propMap.set(prop.id, name);
    if (!placeTotals.has(name)) {
      placeTotals.set(name, { placeName: name, collected: 0, savingFd: 0, otherUsed: 0, available: 0 });
    }
  }
  const ensurePlace = (name) => {
    const clean = String(name || "").trim() || "General";
    if (!placeTotals.has(clean)) {
      placeTotals.set(clean, { placeName: clean, collected: 0, savingFd: 0, otherUsed: 0, available: 0 });
    }
    return placeTotals.get(clean);
  };
  let totalCollected = 0;
  for (const bill of bills || []) {
    const paid = Math.max(0, Number(bill.totalAmountPaid ?? bill.paidAmount ?? bill.amountPaid ?? 0) || 0);
    totalCollected = roundMoney2(totalCollected + paid);
    const resolvedName = (bill.propertyId && propMap.get(bill.propertyId)) || bill.propertyName || "General";
    const row = ensurePlace(resolvedName);
    row.collected = roundMoney2(row.collected + paid);
  }
  let totalSavingFd = 0;
  let totalProjectedMaturity = 0;
  let totalOtherUsed = 0;
  for (const entry of fdPortfolio || []) {
    const amt = Math.max(0, Number(entry.initialAmount) || 0);
    const row = ensurePlace(entry.sourcePlace || "General");
    if (isSavingFdCategory(entry.utilizationCategory)) {
      totalSavingFd = roundMoney2(totalSavingFd + amt);
      const mat = Number(entry.projectedMaturity) > 0
        ? Number(entry.projectedMaturity)
        : computeFdMaturityAmount(amt, entry.interestRate, entry.tenureYears);
      totalProjectedMaturity = roundMoney2(totalProjectedMaturity + mat);
      row.savingFd = roundMoney2(row.savingFd + amt);
    } else {
      totalOtherUsed = roundMoney2(totalOtherUsed + amt);
      row.otherUsed = roundMoney2(row.otherUsed + amt);
    }
  }
  for (const row of placeTotals.values()) {
    row.available = roundMoney2(row.collected - row.savingFd - row.otherUsed);
  }
  const totalUsed = roundMoney2(totalSavingFd + totalOtherUsed);
  const remainingPool = roundMoney2(totalCollected - totalUsed);
  return {
    totalCollected,
    totalSavingFd,
    totalProjectedMaturity,
    totalOtherUsed,
    totalEntriesCount: (fdPortfolio || []).length,
    remainingPool,
    places: Array.from(placeTotals.values()),
  };
}

function computeFiveYearFdCashflowAndTds(fdPortfolio, tdsRatePercent = 10, tdsAnnualThreshold = 40000, startYear = 2026) {
  const activeFds = (fdPortfolio || []).filter(
    (e) => isSavingFdCategory(e.utilizationCategory) && Number(e.initialAmount) > 0
  );
  const fdStates = activeFds.map((e) => ({
    entry: e,
    corpus: Math.max(0, Number(e.initialAmount) || 0),
    rate: Math.max(0, Number(e.interestRate) || 0),
    tenureYears: Math.max(0, Number(e.tenureYears) || 0),
  }));
  const yearlyRows = [];
  let cumulativeGrossInterest = 0;
  let cumulativeTds = 0;
  let cumulativeNetInterest = 0;
  for (let yr = 1; yr <= 5; yr += 1) {
    let openingCorpus = 0;
    let grossInterest = 0;
    const yrGrossByIdx = fdStates.map(() => 0);
    for (let i = 0; i < fdStates.length; i += 1) {
      const item = fdStates[i];
      openingCorpus = roundMoney2(openingCorpus + item.corpus);
      const activeThisYear = item.tenureYears <= 0 || yr <= Math.ceil(item.tenureYears);
      if (activeThisYear && item.rate > 0) {
        const fraction =
          item.tenureYears > 0 && yr > item.tenureYears
            ? Math.max(0, item.tenureYears - (yr - 1))
            : 1;
        const grown = item.corpus * Math.pow(1 + item.rate / 400, 4 * fraction);
        const yrInterest = roundMoney2(grown - item.corpus);
        yrGrossByIdx[i] = yrInterest;
        grossInterest = roundMoney2(grossInterest + yrInterest);
      }
    }
    const tdsDeducted =
      grossInterest > tdsAnnualThreshold
        ? roundMoney2((grossInterest * Math.max(0, tdsRatePercent)) / 100)
        : 0;
    const netInterest = roundMoney2(grossInterest - tdsDeducted);
    const closingCorpus = roundMoney2(openingCorpus + netInterest);
    if (grossInterest > 0 && netInterest !== 0) {
      const lastActiveIdx = yrGrossByIdx.reduce((acc, val, idx) => (val > 0 ? idx : acc), -1);
      let allocatedNet = 0;
      for (let i = 0; i < fdStates.length; i += 1) {
        const g = yrGrossByIdx[i];
        if (g <= 0) continue;
        const share =
          i === lastActiveIdx
            ? roundMoney2(netInterest - allocatedNet)
            : roundMoney2((g / grossInterest) * netInterest);
        allocatedNet = roundMoney2(allocatedNet + share);
        fdStates[i].corpus = roundMoney2(fdStates[i].corpus + share);
      }
    }
    cumulativeGrossInterest = roundMoney2(cumulativeGrossInterest + grossInterest);
    cumulativeTds = roundMoney2(cumulativeTds + tdsDeducted);
    cumulativeNetInterest = roundMoney2(cumulativeNetInterest + netInterest);
    yearlyRows.push({
      yearIndex: yr,
      calendarYear: startYear + yr - 1,
      openingCorpus,
      grossInterest,
      tdsDeducted,
      netInterest,
      closingCorpus,
    });
  }
  const totalPrincipal = roundMoney2(activeFds.reduce((s, e) => s + Math.max(0, Number(e.initialAmount) || 0), 0));
  const finalNetCorpus = roundMoney2(totalPrincipal + cumulativeNetInterest);
  return {
    activeFdCount: activeFds.length,
    totalPrincipal,
    cumulativeGrossInterest,
    cumulativeTds,
    cumulativeNetInterest,
    finalNetCorpus,
    yearlyRows,
  };
}

function createDefaultCreatePlotDraft() {
  return {
    ownerName: "",
    location: "",
    locationNickname: "",
    areaDecimal: "",
    oldKhataNo: "",
    oldKhesraNo: "",
    newKhataNo: "",
    newKhesraNo: "",
  };
}

function createDefaultBataidarDraft() {
  return {
    name: "",
    aadhaar: "",
    mobile: "",
    address: "",
    ratePerDecimal: "",
    notes: "",
  };
}

function createDefaultLandBillDraft(defaultTotalBill = "") {
  return {
    periodMode: "year",
    periodYear: getDefaultLandPeriodYearLabel(),
    periodFrom: "",
    periodTo: "",
    paymentDate: getISTDateString(),
    paymentMode: "Cash",
    paymentStatus: "Paid",
    amountPaid: defaultTotalBill !== "" && defaultTotalBill !== null && defaultTotalBill !== undefined ? String(defaultTotalBill) : "",
  };
}

function createDefaultFdDraft(defaultPlace = "") {
  return {
    sourcePlace: defaultPlace || "General / Combined Pool",
    utilizationCategory: "Saving / Fixed Deposit (FD)",
    purpose: "",
    initialAmount: "",
    startDate: getISTDateString(),
    interestRate: "7.1",
    tenureYears: "5",
    projectedMaturity: "",
    maturityManual: false,
    notes: "",
  };
}

function initDynamicStateDefaults() {
  if (typeof state === "undefined" || !state) return;
  const cachedContacts = extractContactSettingsArray(loadLocalFallback(STORAGE_KEYS.LOCAL_CONTACT_SETTINGS, []));
  const defContact = cachedContacts.find((c) => String(c.scopeKey || "all").toLowerCase() === "all") || cachedContacts[0] || null;
  state.adminPanel.reminderDraft.monthKey = state.adminPanel.reminderDraft.monthKey || getISTMonthKey();
  state.adminPanel.reminderDraft.scheduleDate = state.adminPanel.reminderDraft.scheduleDate || getISTDateString();
  state.adminPanel.mediaMonthKey = state.adminPanel.mediaMonthKey || getISTMonthKey();
  state.adminPanel.contactSettings = cachedContacts;
  state.adminPanel.contactDraft = {
    name: String(defContact?.name || ""),
    phone: String(defContact?.phone || ""),
    email: String(defContact?.email || ""),
    secondaryPhone: String(defContact?.secondaryPhone || ""),
    address: String(defContact?.address || ""),
  };
  const localLand = loadLandRecordsV2Local();
  state.landFd.plots = localLand.plots;
  state.landFd.receipts = localLand.receipts;
  state.landFd.formerBataidars = localLand.formerBataidars;
  state.landFd.createPlotDraft = createDefaultCreatePlotDraft();
  state.landFd.plotEditDraft = createDefaultCreatePlotDraft();
  state.landFd.bataidarDraft = createDefaultBataidarDraft();
  state.landFd.billDraft = createDefaultLandBillDraft();
  state.landFd.fdDraft = createDefaultFdDraft();
}

initDynamicStateDefaults();

function getResolvedTheme(theme) {
  const rawTheme =
    theme ||
    (typeof state !== "undefined" && state ? state.activeTheme || state.theme : "") ||
    "dark";
  const t = String(rawTheme).trim().toLowerCase();
  if (t === "system" || t === "auto") {
    if (typeof state !== "undefined" && state && typeof state.systemDark === "boolean") {
      return state.systemDark ? "dark" : "light";
    }
    return typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark";
  }
  return t === "light" ? "light" : "dark";
}

const ADMIN_PANEL_VALID_TABS = new Set([
  "notifications",
  "media",
  "utr",
  "tickets",
  "contact",
]);

function normalizeAdminPanelTab(tab) {
  const clean = String(tab || "").trim().toLowerCase();
  return ADMIN_PANEL_VALID_TABS.has(clean) ? clean : "notifications";
}

function persistNavStateToBrowser() {
  try {
    if (typeof state === "undefined" || !state) return;
    const payload = {
      selectedPropertyId: state.selectedPropertyId || null,
      selectedFlatId: state.selectedFlatId || null,
      flatActiveTab: state.flatActiveTab || "calculation",
      profileSubPage: state.profileSubPage || null,
      adminPanelTab: normalizeAdminPanelTab(state.adminPanel?.activeTab),
      landFdTab: state.landFd?.activeTab || "land",
    };
    window.sessionStorage.setItem("kh_nav_state", JSON.stringify(payload));
  } catch {}
}

function restorePersistedNavStateFromBrowser(opts = {}) {
  try {
    if (typeof state === "undefined" || !state) return;
    const raw =
      window.sessionStorage.getItem("kh_nav_state") ||
      window.localStorage.getItem("kh_nav_state");
    const saved = raw ? JSON.parse(raw) : null;
    if (saved && typeof saved === "object") {
      if (!state.selectedPropertyId && saved.selectedPropertyId) {
        state.selectedPropertyId = saved.selectedPropertyId;
      }
      if (!state.selectedFlatId && saved.selectedFlatId) {
        state.selectedFlatId = saved.selectedFlatId;
      }
      if (saved.flatActiveTab && !getUrlSearchParam("tab")) {
        state.flatActiveTab = saved.flatActiveTab;
      }
      if (saved.adminPanelTab && state.adminPanel && !getUrlSearchParam("tab")) {
        state.adminPanel.activeTab = normalizeAdminPanelTab(saved.adminPanelTab);
      }
      if (saved.landFdTab && state.landFd && !getUrlSearchParam("tab")) {
        state.landFd.activeTab = saved.landFdTab;
      }
    }
    const urlProp = getUrlSearchParam("propertyId");
    const urlFlat = getUrlSearchParam("flatId");
    const urlTab = getUrlSearchParam("tab");
    const urlSub = getUrlSearchParam("sub");
    if (urlProp) state.selectedPropertyId = urlProp;
    if (urlFlat) state.selectedFlatId = urlFlat;
    if (urlTab) {
      const page = state.currentPage || getCurrentPageName();
      if (page === "flat") state.flatActiveTab = urlTab;
      else if (page === "alerts" && state.adminPanel) state.adminPanel.activeTab = normalizeAdminPanelTab(urlTab);
      else if (page === "land" && state.landFd) state.landFd.activeTab = urlTab;
    }
    if (urlSub) {
      state.profileSubPage = urlSub;
    }
    if (opts && opts.hashOverride) {
      const h = String(opts.hashOverride).replace(/^#/, "").trim();
      if (h === "home") {
        state.headerModal = null;
        state.profileOpen = false;
        state.settingsOpen = false;
      }
    }
  } catch {}
}

function navigateToPage(target, params = null) {
  if (!target) return;
  try {
    persistNavStateToBrowser();
  } catch {}
  const clean = String(target).trim();
  const map = {
    login: "index.html",
    home: "home.html",
    flat: "flat.html",
    alerts: "alerts.html",
    land: "land.html",
    profile: "profile.html",
  };
  let dest = /\.html($|\?|#)/i.test(clean)
    ? clean
    : map[clean.toLowerCase()] || `${clean}.html`;
  if (params && typeof params === "object") {
    const entries = Object.entries(params).filter(
      ([, v]) => v !== null && v !== undefined && String(v).trim() !== ""
    );
    if (entries.length > 0) {
      const qs = new URLSearchParams();
      for (const [k, v] of entries) qs.set(k, String(v));
      dest += (dest.includes("?") ? "&" : "?") + qs.toString();
    }
  }
  window.location.href = dest;
}

function handleBrowserPopState() {
  if (typeof state !== "undefined" && (state.sessionConflict || state.accountBlockedModal)) {
    return;
  }
  if (typeof restorePersistedNavStateFromBrowser === "function") {
    restorePersistedNavStateFromBrowser();
  }
  if (typeof renderApp === "function") {
    try {
      renderApp();
    } catch {}
  }
}

/* ============================================================================
 * SHARED BILL, DRIVE, MEDIA VERIFICATION, NOTIFICATIONS, UTR & TICKET HELPERS
 * ========================================================================== */

function upsertEditedBillInList(bills, originalId, updatedBill) {
  const origKey = String(originalId ?? "");
  const nextKey = String(updatedBill?.id ?? "");
  let replaced = false;
  const next = [];
  for (const b of bills || []) {
    const bKey = String(b?.id ?? "");
    if (bKey === origKey || bKey === nextKey) {
      if (!replaced) {
        next.push(updatedBill);
        replaced = true;
      }
    } else {
      next.push(b);
    }
  }
  if (!replaced && updatedBill) next.unshift(updatedBill);
  return next;
}

function buildDriveDirectImageUrl(fileId, fallbackUrl = "") {
  const cleanId =
    extractGoogleDriveFileId(fileId) ||
    extractGoogleDriveFileId(fallbackUrl) ||
    String(fileId || "").trim();
  if (cleanId) {
    return `https://lh3.googleusercontent.com/d/${encodeURIComponent(cleanId)}=w1600`;
  }
  return String(fallbackUrl || "").trim();
}

function buildDriveThumbnailFallbackUrl(fileId) {
  const cleanId = extractGoogleDriveFileId(fileId) || String(fileId || "").trim();
  if (!cleanId) return "";
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(cleanId)}&sz=w1200`;
}

function buildDriveImageCandidateUrls(fileId, rawUrl = "") {
  const cleanRaw = String(rawUrl || "").trim();
  const cleanId =
    extractGoogleDriveFileId(fileId) ||
    extractGoogleDriveFileId(cleanRaw) ||
    String(fileId || "").trim();
  const candidates = [];
  const pushUnique = (u) => {
    const s = String(u || "").trim();
    if (s && !candidates.includes(s)) candidates.push(s);
  };
  if (cleanId) {
    pushUnique(`https://lh3.googleusercontent.com/d/${encodeURIComponent(cleanId)}=s1600`);
    pushUnique(`https://drive.google.com/thumbnail?id=${encodeURIComponent(cleanId)}&sz=w1600`);
    pushUnique(`https://drive.google.com/uc?export=view&id=${encodeURIComponent(cleanId)}`);
  }
  if (cleanRaw) pushUnique(cleanRaw);
  return candidates;
}

function buildSheetRowPayloadNoJson(obj) {
  if (!obj || typeof obj !== "object") return {};
  const forbidden = new Set([
    "__json",
    "rawJson",
    "snapshotJson",
    "rawData",
    "receiptSnapshot",
    "billSnapshot",
    "fullBillJson",
  ]);
  const out = {};
  for (const [key, val] of Object.entries(obj)) {
    if (forbidden.has(key) || val === undefined) continue;
    if (val === null) {
      out[key] = "";
    } else if (typeof val === "number" || typeof val === "boolean") {
      out[key] = val;
    } else if (typeof val === "string") {
      out[key] =
        typeof sanitizeBillScalarForSheet === "function"
          ? sanitizeBillScalarForSheet(val)
          : val.trim();
    } else if (Array.isArray(val)) {
      out[key] = val.map((v) => String(v ?? "").trim()).filter(Boolean).join(", ");
    }
  }
  return out;
}

function formatMediaMonthLabel(monthKey) {
  const raw = String(monthKey || "").trim();
  const match = /^(\d{4})-(\d{1,2})/.exec(raw);
  if (!match) {
    return typeof formatISTMonthLabel === "function"
      ? formatISTMonthLabel(getISTMonthKey())
      : raw || "Current Month";
  }
  const year = match[1];
  const mIdx = Math.max(0, Math.min(11, Number(match[2]) - 1));
  const names =
    typeof MEDIA_MONTH_NAMES !== "undefined" && Array.isArray(MEDIA_MONTH_NAMES)
      ? MEDIA_MONTH_NAMES
      : [
          "January", "February", "March", "April", "May", "June",
          "July", "August", "September", "October", "November", "December",
        ];
  return `${names[mIdx]}, ${year}`;
}

function buildRenterMonthDocId(uniqueId, monthKey) {
  const uid = String(uniqueId || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "_");
  const mk = String(monthKey || getISTMonthKey()).trim().replace(/[^0-9-]/g, "");
  return `${uid}_${mk}`;
}

function buildHistoryDocId(uniqueId, category, monthKey) {
  const uid = String(uniqueId || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "_");
  const cat = String(category || "electricity").trim().toLowerCase();
  const mk = String(monthKey || getISTMonthKey()).trim().replace(/[^0-9-]/g, "");
  return `${uid}_${cat}_${mk}`;
}

function buildReadingLogDocId(uniqueId, category, monthKey) {
  const uid = String(uniqueId || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "_");
  const cat = String(category || "electricity").trim().toLowerCase();
  const mk = String(monthKey || getISTMonthKey()).trim().replace(/[^0-9-]/g, "");
  return `rdg_${uid}_${cat}_${mk}`;
}

function normalizeSingleMediaSlot(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  const rawStatus = String(s.status || "pending").trim().toLowerCase();
  const validStatus =
    rawStatus === "approved" ||
    rawStatus === "uploaded" ||
    rawStatus === "recapture_requested"
      ? rawStatus
      : "pending";
  const fileId =
    extractGoogleDriveFileId(s.fileId) ||
    extractGoogleDriveFileId(s.imageUrl) ||
    String(s.fileId || "").trim();
  const imageUrl = fileId
    ? buildDriveDirectImageUrl(fileId, String(s.imageUrl || ""))
    : String(s.imageUrl || "").trim();
  return {
    status: validStatus,
    fileId,
    imageUrl,
    uploadedAt: String(s.uploadedAt || ""),
    uploadedAtMs: Number(s.uploadedAtMs || 0),
    approvedBy: String(s.approvedBy || ""),
    approvedAtMs: Number(s.approvedAtMs || 0),
    rejectionReason: String(s.rejectionReason || ""),
    rejectedBy: String(s.rejectedBy || ""),
    rejectedAtMs: Number(s.rejectedAtMs || 0),
    readingValue: s.readingValue !== undefined && s.readingValue !== null ? String(s.readingValue).trim() : "",
    notApplicable: Boolean(s.notApplicable),
  };
}

function normalizeMediaVerificationSlots(rawSlots) {
  const src = rawSlots && typeof rawSlots === "object" ? rawSlots : {};
  return {
    electricity: normalizeSingleMediaSlot(src.electricity),
    water: normalizeSingleMediaSlot(src.water),
    png: normalizeSingleMediaSlot(src.png),
  };
}

function applySlotToggleNotApplicable(docObj, category, nextNa, nowMs = Date.now()) {
  const slots = normalizeMediaVerificationSlots(docObj?.slots);
  if (slots[category]) {
    slots[category] = {
      ...slots[category],
      notApplicable: Boolean(nextNa),
    };
  }
  const updatedDoc = {
    ...(docObj || {}),
    slots,
    updatedAtMs: nowMs,
    updatedAt: getISTIsoTimestamp(nowMs),
  };
  return { updatedDoc };
}

function applySlotApprove(docObj, category, approvedBy = "Admin", readingValue = "", nowMs = Date.now()) {
  const slots = normalizeMediaVerificationSlots(docObj?.slots);
  if (slots[category]) {
    const cleanReading = String(readingValue ?? "").trim();
    slots[category] = {
      ...slots[category],
      status: "approved",
      approvedBy: String(approvedBy || "Admin"),
      approvedAtMs: nowMs,
      rejectionReason: "",
      notApplicable: false,
      readingValue: cleanReading !== "" ? cleanReading : slots[category].readingValue,
    };
  }
  const updatedDoc = {
    ...(docObj || {}),
    slots,
    updatedAtMs: nowMs,
    updatedAt: getISTIsoTimestamp(nowMs),
  };
  return { updatedDoc };
}

function applySlotRecapture(docObj, category, nowMs = Date.now()) {
  const slots = normalizeMediaVerificationSlots(docObj?.slots);
  const prevFileId = slots[category]?.fileId || "";
  if (slots[category]) {
    slots[category] = {
      ...slots[category],
      status: "recapture_requested",
      fileId: "",
      imageUrl: "",
      approvedBy: "",
      approvedAtMs: 0,
    };
  }
  const updatedDoc = {
    ...(docObj || {}),
    slots,
    updatedAtMs: nowMs,
    updatedAt: getISTIsoTimestamp(nowMs),
  };
  return { prevFileId, updatedDoc };
}

function applySlotRejectWithReason(docObj, category, reason, rejectedBy = "Admin", nowMs = Date.now()) {
  const slots = normalizeMediaVerificationSlots(docObj?.slots);
  const prevFileId = slots[category]?.fileId || "";
  if (slots[category]) {
    slots[category] = {
      ...slots[category],
      status: "recapture_requested",
      fileId: "",
      imageUrl: "",
      approvedBy: "",
      approvedAtMs: 0,
      rejectionReason: String(reason || "").trim(),
      rejectedBy: String(rejectedBy || "Admin"),
      rejectedAtMs: nowMs,
    };
  }
  const updatedDoc = {
    ...(docObj || {}),
    slots,
    updatedAtMs: nowMs,
    updatedAt: getISTIsoTimestamp(nowMs),
  };
  return { prevFileId, updatedDoc };
}

function applySlotAdminDelete(docObj, category, nowMs = Date.now()) {
  const slots = normalizeMediaVerificationSlots(docObj?.slots);
  const prevFileId = slots[category]?.fileId || "";
  if (slots[category]) {
    slots[category] = {
      ...slots[category],
      status: "pending",
      fileId: "",
      imageUrl: "",
      uploadedAt: "",
      uploadedAtMs: 0,
      approvedBy: "",
      approvedAtMs: 0,
      rejectionReason: "",
      rejectedBy: "",
      rejectedAtMs: 0,
    };
  }
  const updatedDoc = {
    ...(docObj || {}),
    slots,
    updatedAtMs: nowMs,
    updatedAt: getISTIsoTimestamp(nowMs),
  };
  return { prevFileId, updatedDoc };
}

function formatMediaPhotoWatermark(renterOrEntry, slotOrEntry, monthKey) {
  const uid = String(renterOrEntry?.uniqueId || slotOrEntry?.uniqueId || "").trim().toUpperCase();
  const unit = [renterOrEntry?.propertyName, renterOrEntry?.flatName].filter(Boolean).join(" • ");
  const uploadedRaw = slotOrEntry?.uploadedAt || "";
  const datePart = uploadedRaw
    ? formatDisplayDateDDMMYYYY(String(uploadedRaw).slice(0, 10))
    : slotOrEntry?.uploadedAtMs
    ? formatDisplayDateDDMMYYYY(getISTDateString(slotOrEntry.uploadedAtMs))
    : "";
  const mLabel = monthKey ? formatMediaMonthLabel(monthKey).replace(",", "") : "";
  return [uid, unit, datePart, mLabel].filter(Boolean).join(" · ") || "KirayaHub Verified Photo";
}

function getPreviousMonthApprovedReading(readingLogs, uniqueId, category, monthKey) {
  const targetUid = String(uniqueId || "").trim().toUpperCase();
  const targetCat = String(category || "").trim().toLowerCase();
  const targetMk = String(monthKey || "").trim();
  if (!targetUid || !targetCat || !Array.isArray(readingLogs)) return null;
  const matches = readingLogs
    .filter((l) => {
      if (!l) return false;
      const lUid = String(l.uniqueId || "").trim().toUpperCase();
      const lCat = String(l.category || "").trim().toLowerCase();
      const lMk = String(l.monthKey || "").trim();
      const hasVal = String(l.readingValue ?? "").trim() !== "";
      return lUid === targetUid && lCat === targetCat && hasVal && (!targetMk || (lMk && lMk < targetMk));
    })
    .sort((a, b) => {
      const mkCmp = String(b.monthKey || "").localeCompare(String(a.monthKey || ""));
      if (mkCmp !== 0) return mkCmp;
      return Number(b.updatedAtMs || 0) - Number(a.updatedAtMs || 0);
    });
  return matches[0] || null;
}

function computeMeterReadingDelta(prevReading, currReading) {
  const prevRaw = prevReading !== undefined && prevReading !== null ? String(prevReading).trim() : "";
  const currRaw = currReading !== undefined && currReading !== null ? String(currReading).trim() : "";
  const prevNum = prevRaw !== "" ? Number(prevRaw) : NaN;
  const hasPrev = prevRaw !== "" && Number.isFinite(prevNum) && prevNum >= 0;
  if (currRaw === "") {
    return { valid: false, hasPrev, consumedUnits: null, error: "" };
  }
  const currNum = Number(currRaw);
  if (!Number.isFinite(currNum) || currNum < 0) {
    return { valid: false, hasPrev, consumedUnits: null, error: "Invalid reading" };
  }
  if (hasPrev && currNum < prevNum) {
    return { valid: false, hasPrev: true, consumedUnits: null, error: "Lower than prev!" };
  }
  return {
    valid: true,
    hasPrev,
    consumedUnits: hasPrev ? roundMoney(currNum - prevNum) : null,
    error: "",
  };
}

function getActiveRegisteredRenterUsers(users) {
  return (Array.isArray(users) ? users : []).filter((u) => {
    if (!u) return false;
    if (typeof isUserAccountBlocked === "function" && isUserAccountBlocked(u)) return false;
    const role = typeof resolveAccountRole === "function"
      ? resolveAccountRole(u.role)
      : String(u.role || "").trim().toLowerCase();
    return role === "renter";
  });
}

function getActiveRegisteredManagers(users) {
  return (Array.isArray(users) ? users : []).filter((u) => {
    if (!u) return false;
    if (typeof isUserAccountBlocked === "function" && isUserAccountBlocked(u)) return false;
    const role = typeof resolveAccountRole === "function"
      ? resolveAccountRole(u.role)
      : String(u.role || "").trim().toLowerCase();
    return role === "manager";
  });
}

function buildActiveRenterVerificationCards(
  flats = [],
  properties = [],
  mediaRenterDocs = [],
  globalMonthDoc = null,
  monthKey = "",
  searchQuery = "",
  options = {}
) {
  const safeFlats = Array.isArray(flats) ? flats : (state?.workspace?.flats || []);
  const safeProps = Array.isArray(properties) ? properties : (state?.workspace?.properties || []);
  const safeDocs = Array.isArray(mediaRenterDocs) ? mediaRenterDocs : [];
  const mk = String(monthKey || getISTMonthKey()).trim();
  const statusFilter = String(options?.statusFilter || "all").trim().toLowerCase();
  const allUsers = Array.isArray(options?.users) ? options.users : (typeof state !== "undefined" ? state.users || [] : []);
  const activeRenterUsers = getActiveRegisteredRenterUsers(allUsers);
  const propById = new Map(safeProps.map((p) => [p.id, p]));

  const flatByUid = new Map();
  const flatById = new Map();
  for (const f of safeFlats) {
    if (!f) continue;
    flatById.set(f.id, f);
    const fUid = String(f.uniqueId || f.renterId || "").trim().toUpperCase();
    const isActiveOcc =
      Boolean(String(f.renterName || "").trim()) &&
      f.renterStatus !== "Vacant" &&
      f.renterStatus !== "Left";
    if (fUid && isActiveOcc && !flatByUid.has(fUid)) {
      flatByUid.set(fUid, f);
    }
  }

  const rentersMap = new Map();
  if (activeRenterUsers.length > 0) {
    for (const u of activeRenterUsers) {
      const uid = String(u.uniqueId || u.renterId || u.userId || "").trim().toUpperCase();
      if (!uid || rentersMap.has(uid)) continue;
      const flatMatch =
        flatByUid.get(uid) ||
        (u.flatId ? flatById.get(u.flatId) : null) ||
        safeFlats.find(
          (f) =>
            f &&
            u.assignedFlat &&
            String(f.flatName || "").trim().toLowerCase() === String(u.assignedFlat).trim().toLowerCase()
        ) ||
        null;
      const propMatch = flatMatch
        ? propById.get(flatMatch.propertyId) || null
        : u.propertyId
        ? propById.get(u.propertyId) || null
        : null;
      rentersMap.set(uid, {
        uniqueId: uid,
        renterName: String(flatMatch?.renterName || u.name || uid).trim(),
        propertyId: propMatch?.id || flatMatch?.propertyId || u.propertyId || "",
        propertyName: propMatch?.name || u.assignedProperty || "",
        flatId: flatMatch?.id || u.flatId || "",
        flatName: flatMatch?.flatName || u.assignedFlat || "",
        accountBadges: ["Registered"],
      });
    }
  } else if (allUsers.length === 0) {
    // Fallback before Firebase users finish loading so cached workspace renters still show cleanly
    for (const [uid, f] of flatByUid.entries()) {
      const propMatch = propById.get(f.propertyId) || null;
      rentersMap.set(uid, {
        uniqueId: uid,
        renterName: String(f.renterName || uid).trim(),
        propertyId: propMatch?.id || f.propertyId || "",
        propertyName: propMatch?.name || "",
        flatId: f.id,
        flatName: f.flatName || "",
        accountBadges: [],
      });
    }
  }

  const docByKey = new Map();
  for (const d of safeDocs) {
    if (!d) continue;
    const dUid = String(d.uniqueId || "").trim().toUpperCase();
    const dMk = String(d.monthKey || "").trim();
    if (d.id) docByKey.set(d.id, d);
    if (dUid && dMk) docByKey.set(`${dUid}_${dMk}`, d);
  }

  const isGlobalActive = Boolean(globalMonthDoc?.active);
  const q = String(searchQuery || "").trim().toLowerCase();
  const cards = [];

  for (const renter of rentersMap.values()) {
    const docId = buildRenterMonthDocId(renter.uniqueId, mk);
    const existingDoc = docByKey.get(docId) || docByKey.get(`${renter.uniqueId}_${mk}`) || null;
    const rDoc = existingDoc
      ? {
          ...existingDoc,
          id: existingDoc.id || docId,
          uniqueId: renter.uniqueId,
          renterName: existingDoc.renterName || renter.renterName,
          propertyId: existingDoc.propertyId || renter.propertyId,
          propertyName: existingDoc.propertyName || renter.propertyName,
          flatId: existingDoc.flatId || renter.flatId,
          flatName: existingDoc.flatName || renter.flatName,
          monthKey: mk,
          monthLabel: existingDoc.monthLabel || formatMediaMonthLabel(mk),
          slots: normalizeMediaVerificationSlots(existingDoc.slots),
        }
      : {
          id: docId,
          uniqueId: renter.uniqueId,
          renterName: renter.renterName,
          propertyId: renter.propertyId,
          propertyName: renter.propertyName,
          flatId: renter.flatId,
          flatName: renter.flatName,
          monthKey: mk,
          monthLabel: formatMediaMonthLabel(mk),
          personalOverride: null,
          requestStatus: isGlobalActive ? "active" : "idle",
          slots: normalizeMediaVerificationSlots(null),
          requestedAtMs: 0,
          updatedAtMs: 0,
          updatedAt: "",
        };

    let effective;
    if (rDoc.personalOverride === "active") {
      effective = { isActive: true, source: "personal_active" };
    } else if (rDoc.personalOverride === "closed") {
      effective = { isActive: false, source: "personal_closed" };
    } else if (isGlobalActive) {
      effective = { isActive: true, source: "global_active" };
    } else {
      effective = { isActive: false, source: "inactive" };
    }

    const slotList = [rDoc.slots.electricity, rDoc.slots.water, rDoc.slots.png];
    const applicableSlots = slotList.filter((s) => !s.notApplicable);
    const requiredCount = applicableSlots.length;
    const approvedCount = applicableSlots.filter((s) => s.status === "approved").length;
    const uploadedCount = applicableSlots.filter((s) => s.status === "uploaded").length;
    const isVerified = requiredCount === 0 ? true : approvedCount >= requiredCount;
    const badgeText =
      requiredCount === 0
        ? "All N/A"
        : isVerified
        ? `Verified (${approvedCount}/${requiredCount})`
        : `${approvedCount}/${requiredCount} Verified`;

    const progress = {
      isVerified,
      approvedCount,
      requiredCount,
      uploadedCount,
      pendingCount: Math.max(0, requiredCount - approvedCount),
      badgeText,
    };

    if (statusFilter === "verified" && !isVerified) continue;
    if (statusFilter === "pending_review" && isVerified) continue;

    if (q) {
      const hay = `${renter.renterName} ${renter.uniqueId} ${renter.flatName} ${renter.propertyName}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }

    cards.push({ renter, doc: rDoc, effective, progress });
  }

  cards.sort((a, b) => {
    const pCmp = String(a.renter.propertyName || "").localeCompare(String(b.renter.propertyName || ""));
    if (pCmp !== 0) return pCmp;
    const fCmp = String(a.renter.flatName || "").localeCompare(String(b.renter.flatName || ""), undefined, { numeric: true });
    if (fCmp !== 0) return fCmp;
    return String(a.renter.renterName || "").localeCompare(String(b.renter.renterName || ""));
  });

  return cards;
}

// Alias for compatibility with any caller referencing Tenant instead of Renter
function buildActiveTenantVerificationCards(...args) {
  return buildActiveRenterVerificationCards(...args);
}

function enforceThreeMonthRetention(historyEntries, maxPerCategory = 3) {
  const limit = Math.max(1, Number(maxPerCategory) || 3);
  const groups = new Map();
  for (const entry of Array.isArray(historyEntries) ? historyEntries : []) {
    if (!entry) continue;
    const key = `${String(entry.uniqueId || "").trim().toUpperCase()}__${String(entry.category || "electricity").trim().toLowerCase()}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  const kept = [];
  const expiredToDelete = [];
  for (const list of groups.values()) {
    list.sort((a, b) => {
      const mkCmp = String(b.monthKey || "").localeCompare(String(a.monthKey || ""));
      if (mkCmp !== 0) return mkCmp;
      return Number(b.uploadedAtMs || 0) - Number(a.uploadedAtMs || 0);
    });
    kept.push(...list.slice(0, limit));
    expiredToDelete.push(...list.slice(limit));
  }
  kept.sort((a, b) => {
    const mkCmp = String(b.monthKey || "").localeCompare(String(a.monthKey || ""));
    if (mkCmp !== 0) return mkCmp;
    return Number(b.uploadedAtMs || 0) - Number(a.uploadedAtMs || 0);
  });
  return { kept, expiredToDelete };
}

function computeRenterThreeMonthDocPrune(uniqueId, newMonthKey, renterDocs = [], historyPhotos = [], keepCount = 3) {
  const targetUid = String(uniqueId || "").trim().toUpperCase();
  const targetNewMk = String(newMonthKey || "").trim();
  const limit = Math.max(1, Number(keepCount) || 3);
  if (!targetUid) {
    return { expiredMonths: [], docsToClear: [], historyToDelete: [], fileIdsToDelete: [] };
  }
  const monthSet = new Set();
  if (targetNewMk) monthSet.add(targetNewMk);
  const matchingDocs = (Array.isArray(renterDocs) ? renterDocs : []).filter(
    (d) => d && String(d.uniqueId || "").trim().toUpperCase() === targetUid
  );
  const matchingHist = (Array.isArray(historyPhotos) ? historyPhotos : []).filter(
    (h) => h && String(h.uniqueId || "").trim().toUpperCase() === targetUid
  );
  for (const d of matchingDocs) if (d.monthKey) monthSet.add(String(d.monthKey).trim());
  for (const h of matchingHist) if (h.monthKey) monthSet.add(String(h.monthKey).trim());

  const sortedMonths = Array.from(monthSet).sort((a, b) => b.localeCompare(a));
  const expiredMonths = sortedMonths.slice(limit);
  if (!expiredMonths.length) {
    return { expiredMonths: [], docsToClear: [], historyToDelete: [], fileIdsToDelete: [] };
  }
  const expiredSet = new Set(expiredMonths);
  const docsToClear = matchingDocs.filter((d) => expiredSet.has(String(d.monthKey || "").trim()));
  const historyToDelete = matchingHist.filter((h) => expiredSet.has(String(h.monthKey || "").trim()));
  const fileIdSet = new Set();
  for (const d of docsToClear) {
    const slots = normalizeMediaVerificationSlots(d.slots);
    for (const s of Object.values(slots)) {
      if (s.fileId) fileIdSet.add(s.fileId);
    }
  }
  for (const h of historyToDelete) {
    if (h.fileId) fileIdSet.add(h.fileId);
  }
  return {
    expiredMonths,
    docsToClear,
    historyToDelete,
    fileIdsToDelete: Array.from(fileIdSet),
  };
}

function groupHistoryByRenterAndMonth(
  historyPhotos = [],
  searchQuery = "",
  categoryFilter = "all",
  statusLookupByUid = null,
  readingLogs = []
) {
  const q = String(searchQuery || "").trim().toLowerCase();
  const catFilter = String(categoryFilter || "all").trim().toLowerCase();
  const readingByKey = new Map();
  for (const l of Array.isArray(readingLogs) ? readingLogs : []) {
    if (!l) continue;
    const key = buildReadingLogDocId(l.uniqueId, l.category, l.monthKey);
    readingByKey.set(key, l);
  }

  const byRenter = new Map();
  for (const entry of Array.isArray(historyPhotos) ? historyPhotos : []) {
    if (!entry) continue;
    const uid = String(entry.uniqueId || "").trim().toUpperCase();
    if (!uid) continue;
    if (statusLookupByUid && statusLookupByUid.size > 0 && !statusLookupByUid.has(uid)) {
      continue;
    }
    const cat = String(entry.category || "electricity").trim().toLowerCase();
    const rLog = readingByKey.get(buildReadingLogDocId(uid, cat, entry.monthKey));
    const enriched = {
      ...entry,
      uniqueId: uid,
      category: cat,
      monthLabel: entry.monthLabel || formatMediaMonthLabel(entry.monthKey),
      readingValue: entry.readingValue || rLog?.readingValue || "",
      consumedUnits:
        entry.consumedUnits !== null && entry.consumedUnits !== undefined
          ? entry.consumedUnits
          : rLog?.consumedUnits ?? null,
    };
    if (!byRenter.has(uid)) {
      byRenter.set(uid, {
        uniqueId: uid,
        renterName: enriched.renterName || uid,
        propertyName: enriched.propertyName || "",
        flatName: enriched.flatName || "",
        countsByCategory: { electricity: 0, water: 0, png: 0 },
        monthsMap: new Map(),
      });
    }
    const grp = byRenter.get(uid);
    if (grp.countsByCategory[cat] !== undefined) grp.countsByCategory[cat] += 1;

    if (catFilter !== "all" && cat !== catFilter) continue;
    if (q) {
      const hay = `${grp.renterName} ${uid} ${grp.flatName} ${grp.propertyName} ${enriched.monthKey} ${enriched.monthLabel}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    const mk = String(enriched.monthKey || "").trim() || getISTMonthKey();
    if (!grp.monthsMap.has(mk)) {
      grp.monthsMap.set(mk, {
        monthKey: mk,
        monthLabel: formatMediaMonthLabel(mk),
        entries: [],
      });
    }
    grp.monthsMap.get(mk).entries.push(enriched);
  }

  const result = [];
  for (const grp of byRenter.values()) {
    const months = Array.from(grp.monthsMap.values())
      .filter((m) => m.entries.length > 0)
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
    if (months.length === 0) continue;
    result.push({
      uniqueId: grp.uniqueId,
      renterName: grp.renterName,
      propertyName: grp.propertyName,
      flatName: grp.flatName,
      countsByCategory: grp.countsByCategory,
      months,
    });
  }
  result.sort((a, b) => String(a.renterName || "").localeCompare(String(b.renterName || "")));
  return result;
}

function resolveNotificationAudienceGroup(targetScope) {
  const scope = String(targetScope || "all_active").trim().toLowerCase();
  if (scope === "managers_viewers_only" || scope.startsWith("user_staff:")) return "staff";
  if (
    scope === "renters_only" ||
    scope.startsWith("prop:") ||
    scope.startsWith("flat:") ||
    scope.startsWith("user_renter:")
  ) {
    return "renters";
  }
  return "all";
}

function resolveNotificationRuntimeStatus(notif, todayStr = "", nowMs = Date.now()) {
  if (!notif || notif.active === false) return "Expired";
  const expiresAt = Number(notif.expiresAtMs || 0);
  if (expiresAt > 0 && nowMs > expiresAt) return "Expired";
  const today = String(todayStr || getISTDateString()).trim();
  const sched = String(notif.scheduleDate || "").trim();
  if (sched && today && sched > today) return "Scheduled";
  return "Live";
}

function filterAndSortNotifications(notifications = [], audienceFilter = "all") {
  const filter = String(audienceFilter || "all").trim().toLowerCase();
  const today = getISTDateString();
  const nowMs = Date.now();
  return (Array.isArray(notifications) ? notifications : [])
    .filter((n) => {
      if (!n || n.active === false) return false;
      if (resolveNotificationRuntimeStatus(n, today, nowMs) === "Expired") return false;
      if (filter === "all") return true;
      const group = String(n.targetAudienceGroup || resolveNotificationAudienceGroup(n.targetScope)).toLowerCase();
      return group === filter || group === "all";
    })
    .sort((a, b) => {
      const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
      if (pinDiff !== 0) return pinDiff;
      return Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0);
    });
}

function normUtrStr(val) {
  return String(val || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function normalizeUtrNumber(raw) {
  return String(raw || "").trim().replace(/[\s-]+/g, "").toUpperCase();
}

function normalizeUtrStatus(raw) {
  const s = String(raw || "Pending").trim().toLowerCase();
  if (s === "approved" || s === "verified" || s === "paid") return "Approved";
  if (s === "rejected" || s === "declined") return "Rejected";
  return "Pending";
}

function normalizeUtrPaymentMode(raw) {
  const s = String(raw || "UPI").trim().toLowerCase();
  if (s === "cash") return "Cash";
  if (s.includes("bank") || s.includes("neft") || s.includes("imps") || s.includes("rtgs") || s.includes("transfer")) {
    return "Bank Transfer";
  }
  return "UPI";
}

function resolveUtrProofImageUrl(proofFileId, proofUrl) {
  const cleanUrl = String(proofUrl || "").trim();
  const fileId =
    extractGoogleDriveFileId(proofFileId) ||
    extractGoogleDriveFileId(cleanUrl) ||
    String(proofFileId || "").trim();
  const directUrl = fileId ? buildDriveDirectImageUrl(fileId, cleanUrl) : cleanUrl;
  const fallbackUrl = fileId ? buildDriveThumbnailFallbackUrl(fileId) : cleanUrl;
  return {
    hasProof: Boolean(directUrl || fileId),
    fileId,
    directUrl,
    fallbackUrl,
  };
}

function detectDuplicateUtrNumbers(payments = []) {
  const countsByUtr = new Map();
  const approvedUtrs = new Set();
  for (const p of Array.isArray(payments) ? payments : []) {
    if (!p) continue;
    const norm = normalizeUtrNumber(p.utrNumber);
    if (!norm) continue;
    const st = normalizeUtrStatus(p.status);
    if (st !== "Rejected") {
      countsByUtr.set(norm, (countsByUtr.get(norm) || 0) + 1);
    }
    if (st === "Approved") approvedUtrs.add(norm);
  }
  const duplicateUtrs = new Set();
  for (const [k, cnt] of countsByUtr.entries()) {
    if (cnt > 1) duplicateUtrs.add(k);
  }
  return { duplicateUtrs, approvedUtrs, countsByUtr };
}

function mergeUtrPaymentsSources(sheetRows = [], firebaseRows = []) {
  const byId = new Map();
  const addRow = (row, source) => {
    if (!row || typeof row !== "object") return;
    const id = String(row.id || row.paymentId || "").trim() || `utr_${normalizeUtrNumber(row.utrNumber)}_${row.paymentDate || ""}`;
    if (!id) return;
    const normalized = {
      ...row,
      id,
      uniqueId: String(row.uniqueId || "").trim().toUpperCase(),
      amount: roundMoney(row.amount || 0),
      utrNumber: String(row.utrNumber || "").trim(),
      paymentMode: normalizeUtrPaymentMode(row.paymentMode),
      status: normalizeUtrStatus(row.status),
      createdAtMs: Number(row.createdAtMs || 0),
      updatedAtMs: Number(row.updatedAtMs || 0),
    };
    const existing = byId.get(id);
    if (!existing) {
      byId.set(id, { ...normalized, __source: source });
      return;
    }
    const existingTs = Math.max(existing.updatedAtMs || 0, existing.createdAtMs || 0);
    const nextTs = Math.max(normalized.updatedAtMs || 0, normalized.createdAtMs || 0);
    if (source === "firebase" && (nextTs >= existingTs || existing.status === "Pending")) {
      byId.set(id, {
        ...existing,
        ...normalized,
        proofUrl: normalized.proofUrl || existing.proofUrl || "",
        proofFileId: normalized.proofFileId || existing.proofFileId || "",
        __source: "firebase",
      });
    } else if (nextTs > existingTs) {
      byId.set(id, { ...existing, ...normalized });
    }
  };
  for (const r of Array.isArray(sheetRows) ? sheetRows : []) addRow(r, "sheet");
  for (const r of Array.isArray(firebaseRows) ? firebaseRows : []) addRow(r, "firebase");
  return Array.from(byId.values())
    .map(({ __source, ...rest }) => rest)
    .sort((a, b) => {
      const tsDiff = Number(b.createdAtMs || b.updatedAtMs || 0) - Number(a.createdAtMs || a.updatedAtMs || 0);
      if (tsDiff !== 0) return tsDiff;
      return String(b.paymentDate || "").localeCompare(String(a.paymentDate || ""));
    });
}

function monthKeyToIndex(mk) {
  const m = /^(\d{4})-(\d{1,2})/.exec(String(mk || "").trim());
  if (!m) return null;
  return Number(m[1]) * 12 + (Number(m[2]) - 1);
}

function findUtrProofsOlderThanThreeMonths(payments = [], currentMonthKey = "") {
  const curIdx = monthKeyToIndex(currentMonthKey || getISTMonthKey());
  if (curIdx === null) return [];
  return (Array.isArray(payments) ? payments : []).filter((p) => {
    if (!p) return false;
    const hasProof = Boolean(String(p.proofFileId || "").trim() || String(p.proofUrl || "").trim());
    if (!hasProof) return false;
    const pDateMk =
      String(p.paymentDate || "").slice(0, 7) ||
      (p.createdAtMs ? getISTMonthKey(p.createdAtMs) : "");
    const pIdx = monthKeyToIndex(pDateMk);
    return pIdx !== null && curIdx - pIdx >= 3;
  });
}

function filterUtrPaymentsForActiveRegisteredRenters(
  payments = [],
  users = [],
  flats = [],
  properties = [],
  options = {}
) {
  const activeRenters = getActiveRegisteredRenterUsers(users);
  const activeUidSet = new Set(
    activeRenters
      .map((u) => String(u.uniqueId || u.renterId || u.userId || "").trim().toUpperCase())
      .filter(Boolean)
  );
  const propById = new Map((Array.isArray(properties) ? properties : []).map((p) => [p.id, p]));
  const flatById = new Map((Array.isArray(flats) ? flats : []).map((f) => [f.id, f]));
  const flatByUid = new Map();
  for (const f of Array.isArray(flats) ? flats : []) {
    if (!f) continue;
    const u = String(f.uniqueId || f.renterId || "").trim().toUpperCase();
    if (u) flatByUid.set(u, f);
  }

  const scoped = (Array.isArray(payments) ? payments : [])
    .filter((p) => {
      if (!p) return false;
      if (activeUidSet.size === 0) return true;
      const uid = String(p.uniqueId || "").trim().toUpperCase();
      return !uid || activeUidSet.has(uid);
    })
    .map((p) => {
      const uid = String(p.uniqueId || "").trim().toUpperCase();
      const flat = (p.flatId && flatById.get(p.flatId)) || (uid && flatByUid.get(uid)) || null;
      const prop = (p.propertyId && propById.get(p.propertyId)) || (flat && propById.get(flat.propertyId)) || null;
      return {
        ...p,
        uniqueId: uid,
        status: normalizeUtrStatus(p.status),
        paymentMode: normalizeUtrPaymentMode(p.paymentMode),
        propertyName: p.propertyName || prop?.name || "",
        flatName: p.flatName || flat?.flatName || "",
        renterName: p.renterName || flat?.renterName || uid || "Tenant",
      };
    });

  const dupInfo = detectDuplicateUtrNumbers(scoped);
  const enriched = scoped.map((p) => {
    const normUtr = normalizeUtrNumber(p.utrNumber);
    const isDup = Boolean(normUtr && dupInfo.duplicateUtrs.has(normUtr));
    const isDupApproved = Boolean(
      normUtr && p.status === "Pending" && dupInfo.approvedUtrs.has(normUtr)
    );
    return {
      ...p,
      isDuplicate: isDup,
      isDuplicateAlreadyApproved: isDupApproved,
    };
  });

  const counts = { all: enriched.length, Pending: 0, Approved: 0, Rejected: 0 };
  for (const p of enriched) {
    if (counts[p.status] !== undefined) counts[p.status] += 1;
  }

  const statusFilter = String(options?.statusFilter || "all").trim();
  const q = String(options?.searchQuery || "").trim().toLowerCase();
  const filtered = enriched.filter((p) => {
    if (statusFilter !== "all" && p.status !== statusFilter) return false;
    if (q) {
      const hay = `${p.utrNumber} ${p.renterName} ${p.uniqueId} ${p.flatName} ${p.propertyName} ${p.billingMonth} ${p.amount}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return { filtered, counts };
}

function countPendingUtrs(utrPayments, users, flats, properties) {
  return filterUtrPaymentsForActiveRegisteredRenters(utrPayments, users, flats, properties).counts.Pending;
}

function formatUtrCardPrimaryLine(item) {
  if (!item) return "Payment";
  const unit = [item.propertyName, item.flatName].filter(Boolean).join(" • ");
  return `₹${formatINR(item.amount || 0)} — ${item.renterName || "Tenant"}${unit ? ` (${unit})` : ""}`;
}

function formatUtrCardSubtextLine(item) {
  if (!item) return "";
  const parts = [];
  if (item.utrNumber) parts.push(`UTR: ${item.utrNumber}`);
  if (item.paymentDate) parts.push(formatDisplayDateDDMMYYYY(item.paymentDate));
  if (item.billingMonth) parts.push(item.billingMonth);
  if (item.verifiedBy && normalizeUtrStatus(item.status) === "Approved") {
    parts.push(`Verified by ${item.verifiedBy}`);
  }
  return parts.join(" · ");
}

function normalizeUtrMonthKeyLocal(rawVal) {
  const s = String(rawVal || "").trim();
  if (!s) return "";
  const ym = /^(\d{4})-(\d{1,2})/.exec(s);
  if (ym) return `${ym[1]}-${String(ym[2]).padStart(2, "0")}`;
  const monthNames = {
    january: "01", jan: "01",
    february: "02", feb: "02",
    march: "03", mar: "03",
    april: "04", apr: "04",
    may: "05",
    june: "06", jun: "06",
    july: "07", jul: "07",
    august: "08", aug: "08",
    september: "09", sep: "09", sept: "09",
    october: "10", oct: "10",
    november: "11", nov: "11",
    december: "12", dec: "12",
  };
  const cleaned = s.replace(/,/g, " ").replace(/\s+/g, " ").trim();
  const tm = /^([A-Za-z]+)[\s-]+(\d{4})$/.exec(cleaned);
  if (tm) {
    const mm = monthNames[tm[1].toLowerCase()];
    if (mm) return `${tm[2]}-${mm}`;
  }
  return "";
}

function normUtrMonthTextLocal(rawVal) {
  return String(rawVal || "").trim().toLowerCase().replace(/[,_-]+/g, " ").replace(/\s+/g, " ");
}

function computeUtrReceiptStatus(closingBalance, totalAmountPaid) {
  const closing = roundMoney(Number(closingBalance) || 0);
  const paid = roundMoney(Number(totalAmountPaid) || 0);
  if (closing <= 0) return "Paid";
  return paid > 0 ? "Partially Paid" : "Due";
}

function findTargetBillIndexForUtr(list, utrItem, options = {}) {
  if (!Array.isArray(list) || !list.length || !utrItem) return -1;
  const utrId = String(utrItem.id || utrItem.paymentId || "").trim();
  const instId = utrId ? `inst_utr_${utrId}` : "";
  const directIds = [
    utrItem.appliedBillId,
    utrItem.targetBillId,
    utrItem.receiptId,
    utrItem.billId,
  ]
    .map((v) => String(v || "").trim())
    .filter(Boolean);

  for (const directId of directIds) {
    const directIdx = list.findIndex((b) => String(b?.id || "").trim() === directId);
    if (directIdx >= 0) return directIdx;
  }

  if (instId) {
    const instIdx = list.findIndex((b) =>
      Array.isArray(b?.installments) && b.installments.some((inst) => String(inst?.id || "").trim() === instId)
    );
    if (instIdx >= 0) return instIdx;
  }

  if (options.strictIdOrInstallmentOnly) return -1;

  const targetFlatId = String(utrItem.flatId || "").trim();
  const targetUid = String(utrItem.uniqueId || "").trim().toUpperCase();
  const targetFlatName = normUtrStr(utrItem.flatName);
  const targetPropName = normUtrStr(utrItem.propertyName);
  const targetRenterName = normUtrStr(utrItem.renterName);
  const targetMonthKey = normalizeUtrMonthKeyLocal(utrItem.billingMonth);
  const targetMonthNorm = normUtrMonthTextLocal(utrItem.billingMonth);

  const candidates = [];
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (!b) continue;
    const bUid = String(b.uniqueId || b.renterId || "").trim().toUpperCase();
    const flatMatch =
      (targetFlatId && String(b.flatId || "").trim() === targetFlatId) ||
      (targetUid && bUid && bUid === targetUid) ||
      (targetFlatName &&
        normUtrStr(b.flatName) === targetFlatName &&
        (!targetPropName || !b.propertyName || normUtrStr(b.propertyName) === targetPropName) &&
        (!targetRenterName || !b.renterName || normUtrStr(b.renterName) === targetRenterName));
    if (!flatMatch) continue;
    candidates.push({ b, idx: i });
  }
  if (!candidates.length) return -1;

  if (targetMonthKey || targetMonthNorm) {
    const monthMatches = candidates.filter(({ b }) => {
      const bKey = normalizeUtrMonthKeyLocal(b.billingMonthKey || b.billingMonth || b.billingDate);
      if (targetMonthKey && bKey && bKey === targetMonthKey) return true;
      return Boolean(targetMonthNorm && normUtrMonthTextLocal(b.billingMonth) === targetMonthNorm);
    });
    if (monthMatches.length) {
      monthMatches.sort((a, b) => Number(b.b.createdAtMs || 0) - Number(a.b.createdAtMs || 0));
      return monthMatches[0].idx;
    }
  }

  const dueMatch = candidates.find(({ b }) => Number(b.closingBalance || 0) > 0);
  if (dueMatch) return dueMatch.idx;
  candidates.sort((a, b) => Number(b.b.createdAtMs || 0) - Number(a.b.createdAtMs || 0));
  return candidates[0].idx;
}

function applyUtrApprovalToBillsLocal(bills = [], utrItem = null, paymentDate = "") {
  const list = Array.isArray(bills) ? [...bills] : [];
  if (!utrItem || !list.length) return { updatedBills: list, updatedBill: null, originalBill: null, alreadyApplied: false };
  const idx = findTargetBillIndexForUtr(list, utrItem);
  if (idx < 0) return { updatedBills: list, updatedBill: null, originalBill: null, alreadyApplied: false };

  const orig = getImmutableReceiptData(list[idx]);
  const utrId = String(utrItem.id || utrItem.paymentId || "").trim();
  const instId = utrId ? `inst_utr_${utrId}` : "";
  const existingInsts = Array.isArray(orig.installments) ? orig.installments.filter(Boolean) : [];
  if (instId && existingInsts.some((inst) => String(inst?.id || "").trim() === instId)) {
    return { updatedBills: list, updatedBill: orig, originalBill: orig, alreadyApplied: true };
  }

  const addAmount = Math.max(0, roundMoney(utrItem.amount || 0));
  const nextTotalPaid = roundMoney((Number(orig.totalAmountPaid) || 0) + addAmount);
  const grandTotal = roundMoney(orig.grandTotalBilled || 0);
  const nextClosing = roundMoney(grandTotal - nextTotalPaid);
  const nextStatus = computeUtrReceiptStatus(nextClosing, nextTotalPaid);
  const payDate = String(paymentDate || utrItem.paymentDate || orig.paymentDate || getISTDateString()).trim();
  const utrMode = normalizeUtrPaymentMode(utrItem.paymentMode || orig.paymentMode);
  const nextInstallments = addAmount > 0 && instId
    ? [
        ...existingInsts,
        {
          id: instId,
          amount: addAmount,
          mode: utrMode === "Cash" ? "Cash" : utrMode === "Bank Transfer" ? "Bank Transfer (UTR)" : "UPI (UTR)",
          date: payDate,
          note: `UTR ${utrItem.utrNumber || utrId} Approved`,
        },
      ]
    : existingInsts;

  const updatedBill = createImmutableBillSnapshot({
    ...orig,
    totalAmountPaid: nextTotalPaid,
    closingBalance: nextClosing,
    status: nextStatus,
    paymentDate: payDate,
    paymentMode: utrMode,
    utrNumber: utrItem.utrNumber || orig.utrNumber || "",
    installments: nextInstallments,
    locked: true,
  });
  const updatedBills = upsertEditedBillInList(list, orig.id, updatedBill);
  return { updatedBills, updatedBill, originalBill: orig, alreadyApplied: false };
}

function revertUtrApprovalOnBillsLocal(bills = [], utrItem = null) {
  const list = Array.isArray(bills) ? [...bills] : [];
  if (!utrItem || !list.length) return { updatedBills: list, revertedBill: null, originalBill: null, revertedAmount: 0 };
  const idx = findTargetBillIndexForUtr(list, utrItem, { strictIdOrInstallmentOnly: true });
  if (idx < 0) return { updatedBills: list, revertedBill: null, originalBill: null, revertedAmount: 0 };

  const orig = getImmutableReceiptData(list[idx]);
  const utrId = String(utrItem.id || utrItem.paymentId || "").trim();
  const instId = utrId ? `inst_utr_${utrId}` : "";
  const existingInsts = Array.isArray(orig.installments) ? orig.installments.filter(Boolean) : [];
  const matchedInst = instId
    ? existingInsts.find((inst) => String(inst?.id || "").trim() === instId) || null
    : null;
  const nextInstallments = instId
    ? existingInsts.filter((inst) => String(inst?.id || "").trim() !== instId)
    : existingInsts;

  const prevTotalPaid = Math.max(0, roundMoney(Number(orig.totalAmountPaid) || 0));
  const rawSub = matchedInst
    ? Number(matchedInst.amount) || 0
    : Number(utrItem.appliedAmount || utrItem.amount || 0);
  const subAmount = Math.max(0, roundMoney(rawSub));
  if (!matchedInst && prevTotalPaid <= 0) {
    return { updatedBills: list, revertedBill: null, originalBill: orig, revertedAmount: 0 };
  }

  const nextTotalPaid = Math.max(0, roundMoney(prevTotalPaid - subAmount));
  const grandTotal = roundMoney(orig.grandTotalBilled || 0);
  const nextClosing = roundMoney(grandTotal - nextTotalPaid);
  const nextStatus = computeUtrReceiptStatus(nextClosing, nextTotalPaid);
  const lastRemaining = nextInstallments.length > 0 ? nextInstallments[nextInstallments.length - 1] : null;
  const nextPaymentMode = lastRemaining
    ? String(lastRemaining.mode || orig.paymentMode || "").trim()
    : nextTotalPaid <= 0
    ? ""
    : String(orig.paymentMode || "").trim();
  const nextPaymentDate = lastRemaining
    ? String(lastRemaining.date || orig.paymentDate || "").trim()
    : nextTotalPaid <= 0
    ? ""
    : String(orig.paymentDate || "").trim();
  const nextUtrNumber =
    nextTotalPaid <= 0 || String(orig.utrNumber || "").trim() === String(utrItem.utrNumber || "").trim()
      ? ""
      : String(orig.utrNumber || "").trim();

  const revertedBill = createImmutableBillSnapshot({
    ...orig,
    totalAmountPaid: nextTotalPaid,
    closingBalance: nextClosing,
    status: nextStatus,
    paymentMode: nextPaymentMode,
    paymentDate: nextPaymentDate,
    utrNumber: nextUtrNumber,
    installments: nextInstallments,
    locked: true,
  });
  const updatedBills = upsertEditedBillInList(list, orig.id, revertedBill);
  return { updatedBills, revertedBill, originalBill: orig, revertedAmount: subAmount };
}

function normalizeMaintenanceTicketStatus(status) {
  const s = String(status || "Pending").trim().toLowerCase();
  if (s === "resolved" || s === "closed" || s === "done" || s === "completed") return "Resolved";
  if (s === "in progress" || s === "in_progress" || s === "working" || s === "assigned") return "In Progress";
  return "Pending";
}

function filterMaintenanceTickets(
  tickets = [],
  users = [],
  flats = [],
  properties = [],
  options = {}
) {
  const activeRenters = getActiveRegisteredRenterUsers(users);
  const activeUidSet = new Set(
    activeRenters
      .map((u) => String(u.uniqueId || u.renterId || u.userId || "").trim().toUpperCase())
      .filter(Boolean)
  );
  const propById = new Map((Array.isArray(properties) ? properties : []).map((p) => [p.id, p]));
  const flatById = new Map((Array.isArray(flats) ? flats : []).map((f) => [f.id, f]));

  const scoped = (Array.isArray(tickets) ? tickets : [])
    .filter((t) => {
      if (!t) return false;
      if (activeUidSet.size === 0) return true;
      const uid = String(t.uniqueId || "").trim().toUpperCase();
      return !uid || activeUidSet.has(uid);
    })
    .map((t) => {
      const flat = t.flatId ? flatById.get(t.flatId) : null;
      const prop = (t.propertyId && propById.get(t.propertyId)) || (flat && propById.get(flat.propertyId)) || null;
      return {
        ...t,
        status: normalizeMaintenanceTicketStatus(t.status),
        propertyName: t.propertyName || prop?.name || "",
        flatName: t.flatName || flat?.flatName || "",
        renterName: t.renterName || flat?.renterName || t.uniqueId || "Renter",
      };
    });

  const counts = { all: scoped.length, Pending: 0, "In Progress": 0, Resolved: 0 };
  for (const t of scoped) {
    if (counts[t.status] !== undefined) counts[t.status] += 1;
  }

  const statusFilter = String(options?.statusFilter || "all").trim();
  const q = String(options?.searchQuery || "").trim().toLowerCase();
  const filtered = scoped.filter((t) => {
    if (statusFilter !== "all" && t.status !== statusFilter) return false;
    if (q) {
      const hay = `${t.title} ${t.description} ${t.category} ${t.renterName} ${t.uniqueId} ${t.flatName} ${t.propertyName} ${t.assignedManagerName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return { filtered, counts };
}

function countActiveMaintenanceTickets(tickets, users, flats, properties) {
  const { counts } = filterMaintenanceTickets(tickets, users, flats, properties);
  return (counts.Pending || 0) + (counts["In Progress"] || 0);
}

function deleteRenterHistoryRecordFromWorkspace({ workspace, recordId, flatId = "" }) {
  const ws = workspace && typeof workspace === "object" ? workspace : { ...EMPTY_WORKSPACE };
  const targetId = String(recordId || "").trim();
  const flats = Array.isArray(ws.flats) ? ws.flats : [];
  const bills = Array.isArray(ws.bills) ? ws.bills : [];
  const history = Array.isArray(ws.renterHistory) ? ws.renterHistory : [];
  const usedUniqueIds = Array.isArray(ws.usedUniqueIds) ? ws.usedUniqueIds : [];
  const usedUniqueIdRecords = Array.isArray(ws.usedUniqueIdRecords) ? ws.usedUniqueIdRecords : [];

  if (!targetId) {
    return {
      ok: false,
      error: "Missing renter history record ID.",
      deletedRecord: null,
      isActiveOccupantOnFlat: false,
      resetFlat: null,
      nextWorkspace: ws,
      deletedBillIds: [],
      deletedUniqueIds: [],
      shouldDeleteFirebaseRenter: false,
      safeDriveFileIds: [],
      orphanedUniqueId: "",
    };
  }

  const isLiveSynthetic = targetId.startsWith("live_") || targetId.startsWith("active_");
  const syntheticFlatId = isLiveSynthetic ? targetId.replace(/^(live_|active_)/, "") : "";
  const storedRecord = isLiveSynthetic ? null : history.find((h) => h && String(h.id || "") === targetId) || null;
  const resolvedFlatId = String(storedRecord?.flatId || syntheticFlatId || flatId || "").trim();
  const matchedFlat = resolvedFlatId ? flats.find((f) => f && f.id === resolvedFlatId) || null : null;

  if (!storedRecord && (!isLiveSynthetic || !matchedFlat)) {
    return {
      ok: false,
      error: "Renter history record not found.",
      deletedRecord: null,
      isActiveOccupantOnFlat: false,
      resetFlat: null,
      nextWorkspace: ws,
      deletedBillIds: [],
      deletedUniqueIds: [],
      shouldDeleteFirebaseRenter: false,
      safeDriveFileIds: [],
      orphanedUniqueId: "",
    };
  }

  const deletedRecord = storedRecord || {
    id: targetId,
    flatId: matchedFlat.id,
    flatName: matchedFlat.flatName || "",
    propertyId: matchedFlat.propertyId || "",
    renterId: matchedFlat.renterId || matchedFlat.uniqueId || "",
    uniqueId: matchedFlat.uniqueId || matchedFlat.renterId || "",
    renterName: matchedFlat.renterName || "",
    status: matchedFlat.renterStatus || matchedFlat.status || "Active",
    renterPhotoUrl: matchedFlat.renterPhotoUrl || "",
    aadhaarFrontUrl: matchedFlat.aadhaarFrontUrl || "",
    aadhaarBackUrl: matchedFlat.aadhaarBackUrl || "",
  };

  const flatHasActiveOccupant = Boolean(
    matchedFlat &&
      String(matchedFlat.renterName || "").trim() &&
      matchedFlat.renterStatus !== "Vacant" &&
      matchedFlat.renterStatus !== "Left"
  );
  const recUidRaw = String(deletedRecord.uniqueId || deletedRecord.renterId || "").trim();
  const recUidNorm = normalizeUniqueId(recUidRaw);
  const flatUidNorm = normalizeUniqueId(matchedFlat?.uniqueId || matchedFlat?.renterId || "");
  const recNameNorm = String(deletedRecord.renterName || "").trim().toLowerCase();
  const flatNameNorm = String(matchedFlat?.renterName || "").trim().toLowerCase();
  const matchesFlatOccupant = Boolean(
    matchedFlat &&
      flatHasActiveOccupant &&
      (isLiveSynthetic ||
        (String(deletedRecord.status || "").trim() === "Active" &&
          ((recUidNorm && flatUidNorm && recUidNorm === flatUidNorm) ||
            (!recUidNorm && recNameNorm && recNameNorm === flatNameNorm))))
  );

  const nextHistory = history.filter((h) => {
    if (!h) return false;
    if (String(h.id || "") === targetId) return false;
    if (isLiveSynthetic && h.flatId === resolvedFlatId && String(h.status || "").trim() === "Active") {
      const hUidNorm = normalizeUniqueId(h.uniqueId || h.renterId || "");
      if (flatUidNorm && hUidNorm && hUidNorm === flatUidNorm) return false;
      if (!flatUidNorm && String(h.renterName || "").trim().toLowerCase() === flatNameNorm) return false;
    }
    return true;
  });

  let resetFlat = null;
  const nextFlats = flats.map((f) => {
    if (!matchesFlatOccupant || !f || f.id !== matchedFlat.id) return f;
    resetFlat = {
      ...f,
      lastElectricityReading: Number(f.lastElectricityReading) || 0,
      lastPngReading: Number(f.lastPngReading) || 0,
      lastWaterReading: Number(f.lastWaterReading) || 0,
      lastReadingMonth: f.lastReadingMonth || "",
      balanceResetAtMs: Date.now(),
      renterName: "",
      uniqueId: "",
      renterId: "",
      aadhaarNumber: "",
      mobileNumber: "",
      altMobileNumber: "",
      address: "",
      rentPaymentMode: "Advance",
      totalFamilyMembers: 0,
      familyMembers: [],
      renterStatus: "Vacant",
      status: "Vacant",
      shiftText: "",
      openingDue: 0,
      openingAdvance: 0,
      due: 0,
      advance: 0,
      joinDate: "",
      endDate: "",
      renterPhotoUrl: "",
      aadhaarFrontUrl: "",
      aadhaarBackUrl: "",
      rentAmount: 0,
      pngFixedRate: 0,
      waterFixedRate: 0,
      electricityFixedRate: 0,
      rentHistory: [],
      shiftedFromFlatId: "",
      shiftedFromFlatName: "",
      shiftedFromPropertyName: "",
      shiftedToFlatId: "",
      shiftedToFlatName: "",
      shiftedToPropertyName: "",
      shiftedDate: "",
      shiftedFromDate: "",
      carriedForwardDue: 0,
      carriedForwardAdvance: 0,
      carriedForwardAmount: 0,
      carriedForwardType: "",
    };
    return resetFlat;
  });

  const uidTokens = new Set();
  for (const rawUid of [deletedRecord.uniqueId, deletedRecord.renterId]) {
    const clean = String(rawUid || "").trim();
    if (!clean || clean.toUpperCase() === "VACANT") continue;
    uidTokens.add(clean.toLowerCase());
    const digits = normalizeUniqueId(clean);
    if (digits) uidTokens.add(digits);
  }

  const deletedBills = bills.filter((b) => {
    if (!b) return false;
    const bFlatId = String(b.flatId || "").trim();
    if (resolvedFlatId && bFlatId && bFlatId !== resolvedFlatId) return false;
    const bRenterId = String(b.renterId || "").trim().toLowerCase();
    const bUid = String(b.uniqueId || "").trim().toLowerCase();
    const bRenterDigits = normalizeUniqueId(b.renterId || "");
    const bUidDigits = normalizeUniqueId(b.uniqueId || "");
    if (
      (bRenterId && uidTokens.has(bRenterId)) ||
      (bUid && uidTokens.has(bUid)) ||
      (bRenterDigits && uidTokens.has(bRenterDigits)) ||
      (bUidDigits && uidTokens.has(bUidDigits))
    ) {
      return true;
    }
    if (recNameNorm) {
      const bName = String(b.renterName || "").trim().toLowerCase();
      if (bName && bName === recNameNorm && (!bRenterId || bRenterId === "vacant" || uidTokens.size === 0)) {
        return true;
      }
    }
    return false;
  });
  const deletedBillIdSet = new Set(deletedBills.map((b) => String(b.id || "")).filter(Boolean));
  const deletedBillIds = Array.from(deletedBillIdSet);
  const nextBills = bills.filter((b) => !deletedBillIdSet.has(String(b?.id || "")));

  const remainingFileIds = new Set();
  const collectDocIds = (obj) => {
    if (!obj) return;
    for (const u of [obj.renterPhotoUrl, obj.aadhaarFrontUrl, obj.aadhaarBackUrl]) {
      const fid = extractGoogleDriveFileId(u);
      if (fid) remainingFileIds.add(fid);
    }
  };
  const collectBillFileIds = (b, intoSet) => {
    if (!b) return;
    for (const u of [
      b.electricity?.photoUrl,
      b.electricity?.driveLink,
      b.pngGas?.photoUrl,
      b.pngGas?.driveLink,
      b.water?.photoUrl,
      b.water?.driveLink,
      b.paymentProofUrl,
      b.paymentProofDriveLink,
    ]) {
      const fid = extractGoogleDriveFileId(u);
      if (fid) intoSet.add(fid);
    }
  };
  for (const f of nextFlats) collectDocIds(f);
  for (const h of nextHistory) collectDocIds(h);
  for (const b of nextBills) collectBillFileIds(b, remainingFileIds);

  const candidateDriveIds = new Set();
  for (const u of [deletedRecord.renterPhotoUrl, deletedRecord.aadhaarFrontUrl, deletedRecord.aadhaarBackUrl]) {
    const fid = extractGoogleDriveFileId(u);
    if (fid) candidateDriveIds.add(fid);
  }
  for (const b of deletedBills) collectBillFileIds(b, candidateDriveIds);
  const safeDriveFileIds = Array.from(candidateDriveIds).filter((fid) => !remainingFileIds.has(fid));

  const uidMatchesTokens = (rawVal) => {
    const clean = String(rawVal || "").trim().toLowerCase();
    const digits = normalizeUniqueId(rawVal);
    return (clean && uidTokens.has(clean)) || (digits && uidTokens.has(digits));
  };

  const uidUsedOnAnotherActiveFlat =
    uidTokens.size > 0 &&
    nextFlats.some(
      (f) =>
        f &&
        String(f.renterName || "").trim() &&
        f.renterStatus !== "Vacant" &&
        f.renterStatus !== "Left" &&
        (uidMatchesTokens(f.uniqueId) || uidMatchesTokens(f.renterId))
    );

  const deletedUniqueIdSet = new Set();
  if (!uidUsedOnAnotherActiveFlat && uidTokens.size > 0) {
    for (const rawUid of [deletedRecord.uniqueId, deletedRecord.renterId]) {
      const clean = String(rawUid || "").trim();
      if (!clean || clean.toUpperCase() === "VACANT") continue;
      deletedUniqueIdSet.add(clean);
      const digits = normalizeUniqueId(clean);
      if (digits) deletedUniqueIdSet.add(digits);
    }
  }
  const deletedUniqueIds = Array.from(deletedUniqueIdSet);
  const shouldDeleteFirebaseRenter = !uidUsedOnAnotherActiveFlat && deletedUniqueIds.length > 0;
  const orphanedUniqueId = shouldDeleteFirebaseRenter ? recUidRaw : "";

  const nextUsedUniqueIds = shouldDeleteFirebaseRenter
    ? usedUniqueIds.filter((uid) => !uidMatchesTokens(uid))
    : usedUniqueIds;
  const nextUsedUniqueIdRecords = shouldDeleteFirebaseRenter
    ? usedUniqueIdRecords.filter((rec) => rec && !uidMatchesTokens(rec.uniqueId))
    : usedUniqueIdRecords;

  return {
    ok: true,
    error: "",
    deletedRecord,
    isActiveOccupantOnFlat: matchesFlatOccupant,
    resetFlat,
    nextWorkspace: {
      ...ws,
      flats: nextFlats,
      bills: nextBills,
      renterHistory: nextHistory,
      usedUniqueIds: nextUsedUniqueIds,
      usedUniqueIdRecords: nextUsedUniqueIdRecords,
    },
    deletedBillIds,
    deletedUniqueIds,
    shouldDeleteFirebaseRenter,
    safeDriveFileIds,
    orphanedUniqueId,
  };
}

function computeNiceChartScale(rawMax, minCeiling = 100, tickCount = 4) {
  const safeCount = Math.max(2, Math.floor(Number(tickCount) || 4));
  const ceiling = Math.max(Number(rawMax) || 0, Number(minCeiling) || 100, 1);
  const rawStep = ceiling / safeCount;
  const exp = Math.floor(Math.log10(rawStep));
  const mag = Math.pow(10, exp);
  const norm = rawStep / mag;
  const niceNorms = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  let chosen = 10;
  for (const n of niceNorms) {
    if (norm <= n + 1e-9) {
      chosen = n;
      break;
    }
  }
  const step = chosen * mag;
  const maxVal = step * safeCount;
  const ticks = [];
  for (let i = 0; i <= safeCount; i++) {
    ticks.push(Math.round(step * i * 100) / 100);
  }
  return { maxVal, step, ticks };
}

function formatCompactChartValue(val, isUnits = false) {
  const num = Number(val) || 0;
  if (isUnits) {
    const rounded = Math.round(num * 10) / 10;
    return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}`;
  }
  const abs = Math.abs(num);
  const sign = num < 0 ? "-" : "";
  if (abs >= 100000) {
    const l = (abs / 100000).toFixed(1).replace(/\.0$/, "");
    return `${sign}₹${l}L`;
  }
  if (abs >= 1000) {
    const k = (abs / 1000).toFixed(abs >= 10000 ? 1 : 1).replace(/\.0$/, "");
    return `${sign}₹${k}k`;
  }
  return `${sign}₹${Math.round(abs)}`;
}

function extractBillYear(bill) {
  const key = String(bill?.billingMonthKey || "").trim();
  const keyMatch = key.match(/^(\d{4})-/);
  if (keyMatch) return keyMatch[1];
  const label = String(bill?.billingMonth || "").trim();
  const labelMatch = label.match(/\b(20\d{2}|19\d{2})\b/);
  if (labelMatch) return labelMatch[1];
  const dt = String(bill?.billingDate || "").trim();
  const dtMatch = dt.match(/^(\d{4})-/);
  if (dtMatch) return dtMatch[1];
  return "";
}

function extractYearFromAnyDate(raw) {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    if (Number.isInteger(raw) && raw >= 1970 && raw <= 2100) return raw;
    const ms = raw < 1e11 ? raw * 1000 : raw;
    const yr = getISTDateParts(ms).year;
    return yr >= 1970 && yr <= 2100 ? yr : null;
  }
  const s = String(raw).trim();
  if (!s) return null;
  const ymd = s.match(/^(\d{4})[-/]\d{1,2}(?:[-/]\d{1,2})?/);
  if (ymd) {
    const yr = Number(ymd[1]);
    return yr >= 1970 && yr <= 2100 ? yr : null;
  }
  const dmy = s.match(/^\d{1,2}[-/]\d{1,2}[-/](\d{4})$/);
  if (dmy) {
    const yr = Number(dmy[1]);
    return yr >= 1970 && yr <= 2100 ? yr : null;
  }
  const bareYear = s.match(/\b(19\d{2}|20\d{2})\b/);
  if (bareYear) {
    const yr = Number(bareYear[1]);
    return yr >= 1970 && yr <= 2100 ? yr : null;
  }
  const ms = parseRenterHistoryDateMs(s);
  if (ms > 0) {
    const yr = getISTDateParts(ms).year;
    return yr >= 1970 && yr <= 2100 ? yr : null;
  }
  return null;
}

function collectFlatRenterYears({
  flat = null,
  flatBills = [],
  renterHistory = [],
  nowMs = Date.now(),
} = {}) {
  const yearSet = new Set();
  const currentYear = getISTDateParts(nowMs).year;

  const addYear = (yr) => {
    if (typeof yr === "number" && Number.isInteger(yr) && yr >= 1970 && yr <= 2100) {
      yearSet.add(String(yr));
    }
  };

  const addYearRange = (startYr, endYr) => {
    if (startYr && endYr) {
      const lo = Math.min(startYr, endYr);
      const hi = Math.max(startYr, endYr);
      if (hi - lo <= 50) {
        for (let y = lo; y <= hi; y++) addYear(y);
      } else {
        addYear(startYr);
        addYear(endYr);
      }
    } else if (startYr) {
      addYear(startYr);
    } else if (endYr) {
      addYear(endYr);
    }
  };

  for (const b of Array.isArray(flatBills) ? flatBills : []) {
    const y = extractBillYear(b);
    if (y) yearSet.add(y);
  }

  const addOccupantYears = (rec, isFlatObject = false) => {
    if (!rec || typeof rec !== "object") return;
    if (!String(rec.renterName || "").trim()) return;
    const statusLower = String(
      isFlatObject ? rec.renterStatus || rec.status || "" : rec.status || ""
    )
      .trim()
      .toLowerCase();
    if (statusLower === "vacant") return;
    const isActive =
      statusLower === "active" ||
      (isFlatObject && statusLower !== "left" && statusLower !== "shifted");
    const startYr =
      extractYearFromAnyDate(rec.joinDate) ||
      extractYearFromAnyDate(rec.assignedAtMs);
    const endYr = extractYearFromAnyDate(rec.endDate || rec.shiftedDate);
    if (isActive) {
      if (startYr) {
        addYearRange(startYr, Math.max(startYr, currentYear));
      } else {
        addYear(currentYear);
      }
    } else if (startYr || endYr) {
      addYearRange(startYr, endYr);
    } else {
      const fallbackYr =
        extractYearFromAnyDate(rec.archivedAtMs) ||
        extractYearFromAnyDate(rec.createdAtMs);
      addYear(fallbackYr);
    }
  };

  if (flat) {
    addOccupantYears(flat, true);
  }

  const safeHistory = Array.isArray(renterHistory) ? renterHistory : [];
  for (const rec of safeHistory) {
    if (!rec) continue;
    if (flat?.id && rec.flatId && rec.flatId !== flat.id) continue;
    addOccupantYears(rec, false);
  }

  return Array.from(yearSet).sort((a, b) => b.localeCompare(a));
}

function buildFlatGraphChartModel(
  flatBills,
  graphMode = "breakdown",
  selectedBillId = null,
  selectedYear = "latest",
  options = null
) {
  const mode =
    graphMode === "collection" || graphMode === "units" ? graphMode : "breakdown";
  const allSorted = [...(Array.isArray(flatBills) ? flatBills : [])].sort((a, b) => {
    const ka = String(a?.billingMonthKey || "");
    const kb = String(b?.billingMonthKey || "");
    if (ka !== kb) return ka.localeCompare(kb);
    return (Number(a?.createdAtMs) || 0) - (Number(b?.createdAtMs) || 0);
  });

  const opts = options && typeof options === "object" ? options : {};
  const availableYears = collectFlatRenterYears({
    flat: opts.flat || null,
    flatBills: allSorted,
    renterHistory: opts.renterHistory || [],
    nowMs: typeof opts.nowMs === "number" ? opts.nowMs : Date.now(),
  });
  const latestYear = availableYears.length > 0 ? availableYears[0] : "all";
  const rawReq =
    selectedYear === null || selectedYear === undefined
      ? "latest"
      : String(selectedYear).trim();
  const reqYear = rawReq || "latest";
  const activeYear =
    reqYear === "all"
      ? "all"
      : reqYear !== "latest" && availableYears.includes(reqYear)
      ? reqYear
      : latestYear;

  const sorted =
    activeYear === "all"
      ? allSorted
      : allSorted.filter((b) => extractBillYear(b) === activeYear);

  const series =
    mode === "breakdown"
      ? [
          { key: "rent", label: "Base Rent", color: "#2563eb" },
          { key: "elec", label: "Electricity", color: "#eab308" },
          { key: "png", label: "PNG Gas", color: "#f97316" },
          { key: "water", label: "Water", color: "#0ea5e9" },
        ]
      : mode === "collection"
      ? [
          { key: "billed", label: "Total Billed", color: "#2563eb" },
          { key: "paid", label: "Amount Paid", color: "#10b981" },
        ]
      : [
          { key: "elecUnits", label: "Electricity (kWh)", color: "#eab308" },
          { key: "pngUnits", label: "PNG Gas (SCM)", color: "#f97316" },
          { key: "waterUnits", label: "Water (Units)", color: "#0ea5e9" },
        ];

  const points = sorted.map((b) => {
    const baseRent = Math.max(0, roundMoney(Number(b?.baseRent) || 0));
    const elecCharge = Math.max(0, roundMoney(Number(b?.electricity?.charge) || 0));
    const pngCharge = Math.max(0, roundMoney(Number(b?.pngGas?.charge) || 0));
    const waterCharge = Math.max(0, roundMoney(Number(b?.water?.charge) || 0));
    const elecUnits = Math.max(0, roundMoney(Number(b?.electricity?.units) || 0));
    const pngUnits = Math.max(0, roundMoney(Number(b?.pngGas?.units) || 0));
    const waterUnits = Math.max(0, roundMoney(Number(b?.water?.units) || 0));
    const grandTotalBilled = Math.max(0, roundMoney(Number(b?.grandTotalBilled) || 0));
    const totalAmountPaid = Math.max(0, roundMoney(Number(b?.totalAmountPaid) || 0));

    const values =
      mode === "breakdown"
        ? [baseRent, elecCharge, pngCharge, waterCharge]
        : mode === "collection"
        ? [grandTotalBilled, totalAmountPaid]
        : [elecUnits, pngUnits, waterUnits];

    const stackTotal = roundMoney(baseRent + elecCharge + pngCharge + waterCharge);
    const rawLabel =
      String(b?.billingMonth || "").trim() ||
      (b?.billingMonthKey ? formatMonthLabel(String(b.billingMonthKey)) : "Month");
    const shortMonthOnly = rawLabel.replace(/\s+\d{4}$/, "").slice(0, 3);
    const shortLabel =
      activeYear !== "all"
        ? shortMonthOnly || rawLabel
        : rawLabel.replace(/^([A-Za-z]{3})[A-Za-z]*\s+20(\d{2})$/, "$1 '$2");

    return {
      bill: b,
      id: String(b?.id || ""),
      year: extractBillYear(b),
      shortLabel,
      fullLabel: rawLabel,
      renterName: String(b?.renterName || "").trim(),
      values,
      stackTotal,
    };
  });

  let rawMax = 0;
  for (const pt of points) {
    if (mode === "breakdown") {
      if (pt.stackTotal > rawMax) rawMax = pt.stackTotal;
    } else {
      for (const v of pt.values) {
        if (v > rawMax) rawMax = v;
      }
    }
  }
  const minCeiling = mode === "units" ? 40 : 1000;
  const scale = computeNiceChartScale(rawMax, minCeiling, 4);
  const selectedIndex =
    selectedBillId !== null && selectedBillId !== undefined
      ? points.findIndex((pt) => pt.id === selectedBillId)
      : -1;
  const resolvedIndex = selectedIndex >= 0 ? selectedIndex : points.length > 0 ? points.length - 1 : -1;
  const selectedPoint = resolvedIndex >= 0 ? points[resolvedIndex] : null;
  const prevBillId = resolvedIndex > 0 ? points[resolvedIndex - 1].id : null;
  const nextBillId =
    resolvedIndex >= 0 && resolvedIndex < points.length - 1 ? points[resolvedIndex + 1].id : null;

  let totalBilled = 0;
  let totalPaid = 0;
  let totalUtilities = 0;
  let totalRent = 0;
  for (const pt of points) {
    const b = pt.bill || {};
    totalBilled += Math.max(0, Number(b.grandTotalBilled) || 0);
    totalPaid += Math.max(0, Number(b.totalAmountPaid) || 0);
    totalRent += Math.max(0, Number(b.baseRent) || 0);
    totalUtilities +=
      Math.max(0, Number(b.electricity?.charge) || 0) +
      Math.max(0, Number(b.pngGas?.charge) || 0) +
      Math.max(0, Number(b.water?.charge) || 0);
  }
  totalBilled = roundMoney(totalBilled);
  totalPaid = roundMoney(totalPaid);
  totalUtilities = roundMoney(totalUtilities);
  totalRent = roundMoney(totalRent);
  const monthCount = points.length;
  const avgBilled = monthCount > 0 ? roundMoney(totalBilled / monthCount) : 0;
  const collectionRate =
    totalBilled > 0 ? Math.round((totalPaid / totalBilled) * 100) : totalPaid > 0 ? 100 : 0;

  return {
    mode,
    selectedYear: activeYear,
    availableYears,
    series,
    points,
    scale,
    selectedPoint,
    selectedBill: selectedPoint ? selectedPoint.bill : null,
    selectedIndex: resolvedIndex,
    prevBillId,
    nextBillId,
    summary: {
      monthCount,
      totalBilled,
      totalPaid,
      totalUtilities,
      totalRent,
      avgBilled,
      collectionRate,
    },
  };
}

function parseRenterHistoryDateMs(raw) {
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? raw : 0;
  const s = String(raw || "").trim();
  if (!s) return 0;
  if (/^\d{10,13}$/.test(s)) {
    const n = Number(s);
    return s.length === 10 ? n * 1000 : n;
  }
  const ymd = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (ymd) {
    const y = Number(ymd[1]);
    const m = Number(ymd[2]);
    const d = Number(ymd[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const fullMs = s.length > 10 ? Date.parse(s) : NaN;
      return Number.isFinite(fullMs) ? fullMs : Date.UTC(y, m - 1, d);
    }
  }
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    const d = Number(dmy[1]);
    const m = Number(dmy[2]);
    const y = Number(dmy[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return Date.UTC(y, m - 1, d);
    }
  }
  const parsed = Date.parse(s);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function buildOrderedRenterHistoryEntries(property, flat, renterHistory = []) {
  if (!flat) return [];
  const flatHistory = (Array.isArray(renterHistory) ? renterHistory : []).filter(
    (r) => r && r.flatId === flat.id
  );
  const hasActiveOccupant =
    Boolean(String(flat.renterName || "").trim()) &&
    flat.renterStatus !== "Vacant" &&
    flat.renterStatus !== "Left";
  const activeFlatUid = String(flat.uniqueId || flat.renterId || "").trim();
  const activeNameLower = String(flat.renterName || "").trim().toLowerCase();
  const isActiveRecordStatus = (rec) =>
    String(rec?.status || "").trim().toLowerCase() === "active";

  const alreadyInHistory =
    hasActiveOccupant &&
    flatHistory.some((r) => {
      if (!isActiveRecordStatus(r)) return false;
      const hUid = String(r.uniqueId || r.renterId || "").trim();
      if (activeFlatUid && hUid) return hUid === activeFlatUid;
      return String(r.renterName || "").trim().toLowerCase() === activeNameLower;
    });

  const merged =
    !hasActiveOccupant || alreadyInHistory
      ? [...flatHistory]
      : [
          {
            id: `live_${flat.id}`,
            renterId: flat.renterId || flat.uniqueId || `RNT-${flat.flatName}`,
            uniqueId: flat.uniqueId || flat.renterId || "",
            propertyId: property?.id || flat.propertyId || "",
            flatId: flat.id,
            flatName: flat.flatName,
            propertyName: property?.name || "",
            renterName: flat.renterName,
            status: flat.renterStatus || "Active",
            mobileNumber: flat.mobileNumber,
            altMobileNumber: flat.altMobileNumber,
            aadhaarNumber: flat.aadhaarNumber,
            address: flat.address,
            joinDate: flat.joinDate,
            endDate: flat.endDate,
            rentPaymentMode: flat.rentPaymentMode,
            totalFamilyMembers: flat.totalFamilyMembers,
            familyMembers: Array.isArray(flat.familyMembers) ? [...flat.familyMembers] : [],
            renterPhotoUrl: flat.renterPhotoUrl,
            aadhaarFrontUrl: flat.aadhaarFrontUrl,
            aadhaarBackUrl: flat.aadhaarBackUrl,
            rentAmount: flat.rentAmount,
            electricityFixedRate: flat.electricityFixedRate,
            pngFixedRate: flat.pngFixedRate,
            waterFixedRate: flat.waterFixedRate,
            electricityMeterNumber: flat.electricityMeterNumber,
            pngMeterNumber: flat.pngMeterNumber,
            waterMeterNumber: flat.waterMeterNumber,
            shiftText: flat.shiftText || "",
            openingDue: Number(flat.openingDue ?? flat.carriedForwardDue) || 0,
            openingAdvance: Number(flat.openingAdvance ?? flat.carriedForwardAdvance) || 0,
            due: Number(flat.due ?? flat.openingDue ?? flat.carriedForwardDue) || 0,
            advance: Number(flat.advance ?? flat.openingAdvance ?? flat.carriedForwardAdvance) || 0,
            shiftedFromFlatId: flat.shiftedFromFlatId || "",
            shiftedFromFlatName: flat.shiftedFromFlatName || "",
            shiftedFromPropertyName: flat.shiftedFromPropertyName || "",
            shiftedDate: flat.shiftedDate || "",
            shiftedFromDate: flat.shiftedFromDate || "",
            shiftedToFlatId: flat.shiftedToFlatId || "",
            shiftedToFlatName: flat.shiftedToFlatName || "",
            shiftedToPropertyName: flat.shiftedToPropertyName || "",
            carriedForwardDue: Number(flat.openingDue ?? flat.carriedForwardDue) || 0,
            carriedForwardAdvance: Number(flat.openingAdvance ?? flat.carriedForwardAdvance) || 0,
            carriedForwardAmount: Number(flat.carriedForwardAmount) || 0,
            carriedForwardType: flat.carriedForwardType || "",
          },
          ...flatHistory,
        ];

  const getRank = (rec) => {
    if (!isActiveRecordStatus(rec)) return 2;
    if (!hasActiveOccupant) return 1;
    if (rec.id === `live_${flat.id}`) return 0;
    const rUid = String(rec.uniqueId || rec.renterId || "").trim();
    if (activeFlatUid && rUid && rUid === activeFlatUid) return 0;
    if (activeNameLower && String(rec.renterName || "").trim().toLowerCase() === activeNameLower) return 0;
    return 1;
  };

  const getChronoMeta = (rec) => {
    const endMs = parseRenterHistoryDateMs(rec?.endDate || rec?.shiftedDate);
    const joinMs = parseRenterHistoryDateMs(rec?.joinDate);
    const primaryMs = Math.max(endMs, joinMs);
    const archivedMs = Math.max(
      Number(rec?.archivedAtMs) || 0,
      Number(rec?.assignedAtMs) || 0,
      parseRenterHistoryDateMs(rec?.updatedAt || rec?.createdAt)
    );
    return { primaryMs, endMs, joinMs, archivedMs };
  };

  return merged
    .map((item, idx) => ({ item, idx, rank: getRank(item), ...getChronoMeta(item) }))
    .sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (b.primaryMs !== a.primaryMs) return b.primaryMs - a.primaryMs;
      if (b.endMs !== a.endMs) return b.endMs - a.endMs;
      if (b.joinMs !== a.joinMs) return b.joinMs - a.joinMs;
      if (b.archivedMs !== a.archivedMs) return b.archivedMs - a.archivedMs;
      return a.idx - b.idx;
    })
    .map((entry) => entry.item);
}

function buildRenderViewKey({
  page = "",
  inlineViewMode = null,
  selectedFlatId = "",
  flatActiveTab = "",
  alertsTab = "",
  alertsMediaSubTab = "",
  landTab = "",
  landSubTab = "",
  profileSubPage = "",
} = {}) {
  const safePage = String(page || "").trim() || "home";
  if (safePage === "flat") {
    return `flat:${String(selectedFlatId || "").trim()}:${String(flatActiveTab || "calculator").trim()}`;
  }
  if (inlineViewMode === "alerts" || safePage === "alerts") {
    const tab = String(alertsTab || "utr").trim();
    const sub = tab === "media" ? `:${String(alertsMediaSubTab || "verification").trim()}` : "";
    return `alerts:${tab}${sub}`;
  }
  if (inlineViewMode === "land" || safePage === "land") {
    const tab = String(landTab || "land").trim();
    const sub = tab === "land" ? `:${String(landSubTab || "plots").trim()}` : "";
    return `land:${tab}${sub}`;
  }
  if (inlineViewMode === "profile" || safePage === "profile") {
    return `profile:${String(profileSubPage || "main").trim()}`;
  }
  return safePage;
}

function shouldPreserveScrollForRender(
  prevViewKey,
  nextViewKey,
  { currentScrollY = 0, currentPanelScrollTop = 0 } = {}
) {
  const prev = String(prevViewKey || "").trim();
  const next = String(nextViewKey || "").trim();
  if (!next) return false;
  if (prev && prev === next) return true;
  if (!prev && (Number(currentScrollY) > 0 || Number(currentPanelScrollTop) > 0)) {
    return true;
  }
  return false;
}

function computeLockedScrollTarget({ savedTop = 0, maxScroll = 0 } = {}) {
  const safeSaved = Number.isFinite(Number(savedTop)) ? Math.max(0, Number(savedTop)) : 0;
  const safeMax = Number.isFinite(Number(maxScroll)) ? Math.max(0, Number(maxScroll)) : 0;
  return Math.min(safeSaved, safeMax);
}

function serializeForChangeCheck(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return "";
  }
}

function hasSerializedDataChanged(prevSnapshot, nextValue) {
  const nextSnapshot = serializeForChangeCheck(nextValue);
  if (!prevSnapshot && !nextSnapshot) return false;
  return prevSnapshot !== nextSnapshot;
}

function focusElementWithoutScroll(el) {
  if (!el || typeof el.focus !== "function") return;
  try {
    el.focus({ preventScroll: true });
  } catch {
    try {
      el.focus();
    } catch {}
  }
}

function captureNestedScrollPositions(rootEl) {
  const map = {};
  if (!rootEl || typeof rootEl.querySelectorAll !== "function") return map;
  const candidates = rootEl.querySelectorAll("[id], [data-testid], [data-scroll-preserve-key]");
  for (const el of candidates) {
    if (!el || typeof el.scrollTop !== "number" || typeof el.scrollLeft !== "number") continue;
    if (el.id === "root" || el.id === "kh-main-content") continue;
    if (el.classList && el.classList.contains("kh-inline-panel-body")) continue;
    const top = el.scrollTop || 0;
    const left = el.scrollLeft || 0;
    if (top <= 0 && left <= 0) continue;
    const key = el.getAttribute("data-scroll-preserve-key")
      ? `key:${el.getAttribute("data-scroll-preserve-key")}`
      : el.id
      ? `id:${el.id}`
      : el.getAttribute("data-testid")
      ? `testid:${el.getAttribute("data-testid")}`
      : "";
    if (!key) continue;
    map[key] = { scrollTop: top, scrollLeft: left };
  }
  return map;
}

function restoreNestedScrollPositions(rootEl, snapshot) {
  if (!rootEl || !snapshot || typeof snapshot !== "object") return;
  const keys = Object.keys(snapshot);
  if (!keys.length) return;
  for (const key of keys) {
    const pos = snapshot[key];
    if (!pos) continue;
    let el = null;
    if (key.startsWith("id:")) {
      const id = key.slice(3);
      el = typeof document !== "undefined" && document.getElementById ? document.getElementById(id) : null;
    } else if (key.startsWith("testid:")) {
      const tid = key.slice(7);
      const escaped = typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(tid) : tid.replace(/"/g, '\\"');
      el = rootEl.querySelector(`[data-testid="${escaped}"]`);
    } else if (key.startsWith("key:")) {
      const k = key.slice(4);
      const escaped = typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(k) : k.replace(/"/g, '\\"');
      el = rootEl.querySelector(`[data-scroll-preserve-key="${escaped}"]`);
    }
    if (!el) continue;
    const prevBehavior = el.style ? el.style.scrollBehavior : "";
    if (el.style) el.style.scrollBehavior = "auto";
    if (typeof pos.scrollTop === "number" && pos.scrollTop > 0) {
      const maxTop = Math.max(0, (el.scrollHeight || 0) - (el.clientHeight || 0));
      el.scrollTop = maxTop > 0 ? Math.min(pos.scrollTop, maxTop) : pos.scrollTop;
    }
    if (typeof pos.scrollLeft === "number" && pos.scrollLeft > 0) {
      const maxLeft = Math.max(0, (el.scrollWidth || 0) - (el.clientWidth || 0));
      el.scrollLeft = maxLeft > 0 ? Math.min(pos.scrollLeft, maxLeft) : pos.scrollLeft;
    }
    if (el.style) el.style.scrollBehavior = prevBehavior;
  }
}

function computeReceiptItemizedTotal(rawBill) {
  const b = typeof getImmutableReceiptData === "function" ? getImmutableReceiptData(rawBill) : rawBill || {};
  const baseRent = Number(b.baseRent) || 0;
  const elecCharge = Number(b.electricity?.charge) || 0;
  const gasCharge = Number(b.pngGas?.charge) || 0;
  const waterCharge = Number(b.water?.charge) || 0;
  const netAdditional = Number(b.netAdditional) || 0;
  const cfAmt = Number(b.carryForwardAmount) || 0;
  const cfSigned = cfAmt ? (b.carryForwardType === "advance" ? -Math.abs(cfAmt) : Math.abs(cfAmt)) : 0;
  return roundMoney(baseRent + elecCharge + gasCharge + waterCharge + netAdditional + cfSigned);
}

function buildUniqueReceiptNumber(rawBill) {
  const b = typeof getImmutableReceiptData === "function" ? getImmutableReceiptData(rawBill) : rawBill || {};
  const monthPart = String(b.billingMonthKey || "")
    .replace(/[^0-9]/g, "")
    .slice(0, 6);
  const datePart = String(b.billingDate || "")
    .replace(/[^0-9]/g, "")
    .slice(0, 6);
  const ym = monthPart.length === 6 ? monthPart : datePart.length === 6 ? datePart : "000000";
  const rawId = String(b.id || "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase();
  let suffix = rawId.slice(-6);
  if (!suffix) {
    const seed = `${b.propertyName || ""}|${b.flatName || ""}|${b.renterName || ""}|${b.billingMonth || ""}|${b.billingDate || ""}|${b.grandTotalBilled || 0}`;
    let h = 2166136261;
    for (let i = 0; i < seed.length; i += 1) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    suffix = (h >>> 0).toString(36).toUpperCase().padStart(6, "0").slice(-6);
  }
  return `KH-${ym}-${suffix}`;
}

function getReceiptMastheadPalette(theme) {
  const mode = String(theme || "").toLowerCase() === "light" ? "light" : "dark";
  if (mode === "light") {
    return {
      mode: "light",
      bg: "#ffffff",
      bgSubtle: "#fafafa",
      topBar: "#09090b",
      borderBottom: "#e4e4e7",
      emblemBg: "#09090b",
      emblemBorder: "#09090b",
      emblemFg: "#ffffff",
      eyebrow: "#52525b",
      title: "#09090b",
      muted: "#3f3f46",
      chipBg: "#f4f4f5",
      chipBorder: "#d4d4d8",
      chipText: "#18181b",
      dateCardBg: "#fafafa",
      dateCardBorder: "#d4d4d8",
    };
  }
  return {
    mode: "dark",
    bg: "#09090b",
    bgSubtle: "#111113",
    topBar: "#ffffff",
    borderBottom: "#27272a",
    emblemBg: "#ffffff",
    emblemBorder: "#ffffff",
    emblemFg: "#09090b",
    eyebrow: "#a1a1aa",
    title: "#ffffff",
    muted: "#d4d4d8",
    chipBg: "#18181b",
    chipBorder: "#3f3f46",
    chipText: "#f4f4f5",
    dateCardBg: "#111113",
    dateCardBorder: "#27272a",
  };
}

function resolveActiveReceiptTheme(explicitTheme) {
  const explicit = String(explicitTheme || "").trim().toLowerCase();
  if (explicit === "light" || explicit === "dark") return explicit;
  try {
    if (typeof document !== "undefined") {
      const shellTheme = document.querySelector(".kh-app-shell")?.getAttribute("data-theme");
      if (shellTheme === "light" || shellTheme === "dark") return shellTheme;
      const rootTheme = document.documentElement?.dataset?.theme || document.documentElement?.getAttribute("data-theme");
      if (rootTheme === "light" || rootTheme === "dark") return rootTheme;
    }
  } catch {}
  try {
    if (typeof resolveEffectiveTheme === "function" && typeof state !== "undefined" && state && state.activeTheme) {
      const resolved = resolveEffectiveTheme(state.activeTheme);
      if (resolved === "light" || resolved === "dark") return resolved;
    }
  } catch {}
  return "dark";
}

function buildStandaloneReceiptHtml(rawBill, qrUrl = "", opts = {}) {
  const b = typeof getImmutableReceiptData === "function" ? getImmutableReceiptData(rawBill) : rawBill || {};
  const pal = getReceiptMastheadPalette(resolveActiveReceiptTheme(opts && opts.theme));
  const payable = b.closingBalance > 0 ? b.closingBalance : b.grandTotalBilled;
  const itemizedTotal = computeReceiptItemizedTotal(b);
  const receiptNo = buildUniqueReceiptNumber(b);
  const isPaidInFull = roundMoney(Number(b.closingBalance) || 0) === 0;
  const hasUpi = hasConfiguredUpiId(b);
  const statusText =
    b.closingBalance > 0
      ? `Pending Due · ₹${formatINR(b.closingBalance)}`
      : b.closingBalance < 0
      ? `Advance Credit · ₹${formatINR(Math.abs(b.closingBalance))}`
      : "Paid in Full (₹0 Due)";
  const statusShort =
    b.closingBalance > 0 ? "Balance Due" : b.closingBalance < 0 ? "Advance Paid" : "Paid in Full";
  const statusColor = b.closingBalance > 0 ? "#b91c1c" : b.closingBalance < 0 ? "#0369a1" : "#15803d";
  const statusBg = b.closingBalance > 0 ? "#fef2f2" : b.closingBalance < 0 ? "#f0f9ff" : "#f0fdf4";
  const issuedDate = b.billingDate
    ? formatDisplayDateDDMMYYYY(b.billingDate)
    : b.createdAtMs
    ? formatDisplayDateDDMMYYYY(Number(b.createdAtMs))
    : "—";
  const fmtMeter = (m) => {
    const prev = Number(m?.prevReading) || 0;
    const curr = Number(m?.currentReading) || 0;
    const units = Number(m?.units) || 0;
    const rate = Number(m?.ratePerUnit) || 0;
    const add = Number(m?.additionalCharge) || 0;
    const readingPart = prev > 0 || curr > 0 ? `${prev} → ${curr}` : "—";
    const unitPart = `${units} u × ₹${formatINR(rate)}`;
    return add > 0 ? `${readingPart} · ${unitPart} + ₹${formatINR(add)}` : `${readingPart} · ${unitPart}`;
  };
  const safeQr =
    !isPaidInFull &&
    hasUpi &&
    typeof qrUrl === "string" &&
    (/^data:image\/[a-z0-9.+-]+;base64,/i.test(qrUrl.trim()) || /^https?:\/\//i.test(qrUrl.trim()))
      ? qrUrl.trim()
      : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Rent Receipt - ${esc(b.flatName || "Flat")} ${esc(b.billingMonth || "")}</title>
<style>
  @page { size: auto; margin: 10mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  html, body { margin: 0; padding: 0; background: #f1f5f9; color: #0f172a; font-family: "DM Sans", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  body { padding: 24px; }
  .sheet { max-width: 760px; margin: 0 auto; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 16px; overflow: hidden; page-break-inside: avoid; break-inside: avoid; }
  .head { position: relative; background: ${pal.bg}; color: ${pal.title}; padding: 20px 24px; display: flex; justify-content: space-between; align-items: center; gap: 16px; border-top: 3px solid ${pal.topBar}; border-bottom: 1px solid ${pal.borderBottom}; }
  .brand { font-size: 20px; font-weight: 800; line-height: 1.15; color: ${pal.title}; }
  .sub { color: ${pal.eyebrow}; font-size: 12px; margin-top: 4px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .strip { background: #f8fafc; border-bottom: 1px solid #e2e8f0; padding: 14px 24px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 16px; font-size: 12px; }
  .lbl { color: #64748b; font-size: 11px; }
  .val { font-weight: 700; margin-top: 2px; font-size: 13px; color: #0f172a; }
  .grid { display: grid; grid-template-columns: 7fr 5fr; }
  .left { padding: 22px 24px; display: flex; flex-direction: column; justify-content: space-between; gap: 16px; }
  .right { padding: 22px 24px; border-left: 1px solid #e2e8f0; background: #f8fafc; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: space-between; gap: 12px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th { text-align: left; color: #64748b; font-size: 11px; padding-bottom: 8px; border-bottom: 1px solid #cbd5e1; }
  td { padding: 8px 0; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
  tfoot td { border-top: 2px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; font-weight: 800; font-size: 14px; padding: 9px 0; background: #f8fafc; }
  .r { text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600; white-space: nowrap; }
  .muted { font-size: 11px; color: #64748b; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; margin-top: 2px; }
  .tot { margin-top: 12px; padding-top: 12px; border-top: 2px solid #cbd5e1; display: flex; flex-direction: column; gap: 8px; }
  .row { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; font-size: 13px; }
  .grand { font-size: 15px; font-weight: 800; }
  .status { margin-top: 4px; padding: 10px 12px; border-radius: 10px; background: ${statusBg}; color: ${statusColor}; border: 1px solid ${statusColor}33; font-weight: 700; display: flex; justify-content: space-between; gap: 10px; font-size: 13px; }
  .note { font-size: 12px; color: #334155; padding-top: 4px; }
  .qr { display: inline-flex; align-items: center; justify-content: center; padding: 10px; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 12px; }
  .qr img { display: block; width: 172px; height: 172px; object-fit: contain; }
  .paid-badge { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 20px 28px; border-radius: 14px; border: 2px solid #15803d; background: #f0fdf4; color: #15803d; }
  .paid-badge-title { font-size: 28px; font-weight: 900; letter-spacing: 0.14em; line-height: 1; }
  .paid-badge-sub { font-size: 11px; font-weight: 700; color: #166534; }
  .pay { font-size: 22px; font-weight: 800; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; margin-top: 2px; color: #0f172a; }
  .meta { width: 100%; border-top: 1px solid #e2e8f0; padding-top: 12px; text-align: left; font-size: 12px; display: flex; flex-direction: column; gap: 6px; }
  .disc { border-top: 1px solid #e2e8f0; padding: 12px 24px; text-align: center; font-size: 11px; color: #64748b; background: #ffffff; }
  @media print {
    html, body { background: #ffffff !important; padding: 0 !important; margin: 0 !important; }
    .sheet { max-width: 100% !important; width: 100% !important; margin: 0 !important; border: 1px solid #cbd5e1 !important; border-radius: 10px !important; box-shadow: none !important; }
  }
</style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      <div>
        <div class="brand">Monthly Rent Statement</div>
        <div class="sub">Receipt No. ${esc(receiptNo)}</div>
      </div>
      <div style="text-align:right">
        <div style="font-weight:700;font-size:15px">${esc(b.billingMonth || "—")}</div>
        <div class="sub">Receipt Date ${esc(issuedDate)}</div>
      </div>
    </div>
    <div class="strip">
      <div><div class="lbl">Receipt No.</div><div class="val" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace">${esc(receiptNo)}</div></div>
      <div><div class="lbl">Receipt Date</div><div class="val" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace">${esc(issuedDate)}</div></div>
      <div style="text-align:right"><div class="lbl">Account Status</div><div class="val" style="color:${statusColor}">${esc(statusShort)}</div></div>
      <div><div class="lbl">Tenant</div><div class="val">${esc(b.renterName || "—")}</div></div>
      <div><div class="lbl">Property &amp; Unit</div><div class="val">${esc(b.propertyName || "—")} · ${esc(b.flatName || "—")}</div></div>
      <div style="text-align:right"><div class="lbl">Payment Mode</div><div class="val">${esc(b.paymentMode || "—")}</div></div>
    </div>
    <div class="grid">
      <div class="left">
        <table>
          <tr><th>Description</th><th class="r">Amount (₹)</th></tr>
          <tr><td><strong>Base Monthly Rent</strong></td><td class="r">₹${formatINR(b.baseRent)}</td></tr>
          <tr><td><strong>Electricity</strong><div class="muted">${esc(fmtMeter(b.electricity))}</div></td><td class="r">₹${formatINR(b.electricity?.charge)}</td></tr>
          <tr><td><strong>PNG Gas</strong><div class="muted">${esc(fmtMeter(b.pngGas))}</div></td><td class="r">₹${formatINR(b.pngGas?.charge)}</td></tr>
          <tr><td><strong>Water</strong><div class="muted">${esc(fmtMeter(b.water))}</div></td><td class="r">₹${formatINR(b.water?.charge)}</td></tr>
          ${b.netAdditional ? `<tr><td><strong>${esc(b.customChargeName || "Additional / Late Fee")}</strong></td><td class="r">${b.netAdditional >= 0 ? "+" : "-"}₹${formatINR(Math.abs(b.netAdditional))}</td></tr>` : ""}
          ${b.carryForwardAmount ? `<tr><td><strong>Carry-Forward (${b.carryForwardType === "advance" ? "Advance" : "Pending Due"})</strong></td><td class="r">${b.carryForwardType === "advance" ? "-" : "+"}₹${formatINR(b.carryForwardAmount)}</td></tr>` : ""}
          <tfoot>
            <tr><td><strong>Total Amount</strong></td><td class="r">${itemizedTotal < 0 ? "-" : ""}₹${formatINR(Math.abs(itemizedTotal))}</td></tr>
          </tfoot>
        </table>
        <div class="tot">
          <div class="row grand"><span>Grand Total Billed</span><span class="r">₹${formatINR(b.grandTotalBilled)}</span></div>
          <div class="row"><span>Amount Paid${b.paymentMode ? ` (${esc(b.paymentMode)})` : ""}</span><span class="r" style="color:#15803d">₹${formatINR(b.totalAmountPaid)}</span></div>
          <div class="status"><span>Closing Balance</span><span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace">${esc(statusText)}</span></div>
          ${b.notes ? `<div class="note"><strong>Note:</strong> ${esc(b.notes)}</div>` : ""}
        </div>
      </div>
      <div class="right">
        ${
          isPaidInFull
            ? `
              <div>
                <div style="font-size:12px;font-weight:700;color:#15803d">Payment Settled</div>
                <div style="font-size:11px;color:#64748b;margin-top:2px">No further payment required</div>
              </div>
              <div class="paid-badge">
                <div class="paid-badge-title">PAID</div>
                <div class="paid-badge-sub">Paid in Full · ₹0 Due</div>
              </div>
            `
            : hasUpi
            ? `
              <div>
                <div style="font-size:12px;font-weight:700;color:#334155">Scan to Pay via UPI</div>
                <div style="font-size:11px;color:#64748b;margin-top:2px">Works with GPay, PhonePe, Paytm &amp; BHIM</div>
              </div>
              ${safeQr ? `<div class="qr"><img src="${safeQr}" alt="UPI QR Code" /></div>` : ""}
            `
            : `
              <div>
                <div style="font-size:12px;font-weight:700;color:#475569">UPI Payment Unavailable</div>
                <div style="font-size:11px;color:#64748b;margin-top:2px">No UPI ID configured for this property</div>
              </div>
            `
        }
        <div>
          <div class="lbl">${b.closingBalance > 0 ? "Amount Payable Now" : "Billed Statement Total"}</div>
          <div class="pay">₹${formatINR(payable)}</div>
        </div>
        <div class="meta">
          <div class="row"><span class="lbl">UPI ID</span><span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:600;color:#0369a1">${esc(b.upiId || "Not configured")}</span></div>
          <div class="row"><span class="lbl">Payee Name</span><strong>${esc(b.upiDisplayName || b.propertyName || "—")}</strong></div>
          <div class="row"><span class="lbl">Contact</span><span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace">${esc(b.ownerPhone || "—")}</span></div>
        </div>
      </div>
    </div>
    <div class="disc">This receipt is for personal use only and is not valid for government or official purposes.</div>
  </div>
</body>
</html>`;
}

function buildReceiptPdfFileName(rawBill) {
  const b = typeof getImmutableReceiptData === "function" ? getImmutableReceiptData(rawBill) : rawBill || {};
  const safeFlat = String(b.flatName || "Flat").replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "Flat";
  const safeMonth =
    String(b.billingMonthKey || b.billingMonth || "Receipt")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "") || "Receipt";
  return `Rent_Receipt_${safeFlat}_${safeMonth}.pdf`;
}

function decodeBase64ToUint8Array(base64Str) {
  const clean = String(base64Str || "").replace(/^data:[^;]+;base64,/i, "").trim();
  if (!clean) return new Uint8Array(0);
  if (typeof atob === "function") {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      out[i] = bin.charCodeAt(i) & 0xff;
    }
    return out;
  }
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(clean, "base64"));
  }
  return new Uint8Array(0);
}

function buildSinglePagePdfFromJpeg(jpegBytes, imgWidthPx, imgHeightPx, opts = {}) {
  const bytes = jpegBytes instanceof Uint8Array ? jpegBytes : new Uint8Array(jpegBytes || []);
  const wPx = Math.max(1, Math.round(Number(imgWidthPx) || 1));
  const hPx = Math.max(1, Math.round(Number(imgHeightPx) || 1));
  const pageW = Number(opts.pageWidthPt) > 0 ? Number(opts.pageWidthPt) : 595.28;
  const pageH = Number(opts.pageHeightPt) > 0 ? Number(opts.pageHeightPt) : 841.89;
  const margin = Number(opts.marginPt) >= 0 ? Number(opts.marginPt) : 24;

  const availW = Math.max(10, pageW - margin * 2);
  const availH = Math.max(10, pageH - margin * 2);
  const scale = Math.min(availW / wPx, availH / hPx);
  const drawW = wPx * scale;
  const drawH = hPx * scale;
  const drawX = (pageW - drawW) / 2;
  const drawY = pageH - margin - drawH;

  const encAscii = (str) => {
    const arr = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i += 1) {
      arr[i] = str.charCodeAt(i) & 0xff;
    }
    return arr;
  };

  const parts = [];
  let offset = 0;
  const pushBytes = (chunk) => {
    parts.push(chunk);
    offset += chunk.length;
  };
  const pushText = (txt) => pushBytes(encAscii(txt));

  // PDF 1.4 header + binary marker comment
  pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const objOffsets = [0]; // index 0 unused; objects 1..5

  // 1: Catalog
  objOffsets.push(offset);
  pushText("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2: Pages
  objOffsets.push(offset);
  pushText("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  // 3: Page
  objOffsets.push(offset);
  pushText(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: Image XObject (DCTDecode / JPEG)
  objOffsets.push(offset);
  pushText(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${wPx} /Height ${hPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`
  );
  pushBytes(bytes);
  pushText("\nendstream\nendobj\n");

  // 5: Page Content Stream
  const contentStream = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm\n/Im0 Do\nQ\n`;
  objOffsets.push(offset);
  pushText(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  // Cross-reference table
  const xrefOffset = offset;
  pushText("xref\n0 6\n0000000000 65535 f \n");
  for (let i = 1; i <= 5; i += 1) {
    const padded = String(objOffsets[i]).padStart(10, "0");
    pushText(`${padded} 00000 n \n`);
  }
  pushText(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const finalBytes = new Uint8Array(offset);
  let cursor = 0;
  for (let i = 0; i < parts.length; i += 1) {
    finalBytes.set(parts[i], cursor);
    cursor += parts[i].length;
  }
  return finalBytes;
}

function normalizeLeaveReason(reason) {
  return String(reason || "").trim();
}

function resolveRenterRecordUniqueId(record) {
  if (!record || typeof record !== "object") return "";
  return String(record.uniqueId || record.renterId || "").trim();
}

function resolveViewingRenterProfile(viewing, workspace) {
  if (!viewing || typeof viewing !== "object") return null;
  const ws = workspace && typeof workspace === "object" ? workspace : {};
  const flats = Array.isArray(ws.flats) ? ws.flats : [];
  const history = Array.isArray(ws.renterHistory) ? ws.renterHistory : [];
  const viewId = String(viewing.id || "").trim();
  const viewUid = resolveRenterRecordUniqueId(viewing).toUpperCase();
  const flat = flats.find((f) => f && f.id === viewing.flatId) || null;
  const prop =
    flat && Array.isArray(ws.properties)
      ? ws.properties.find((p) => p && p.id === flat.propertyId)
      : null;

  if (flat && (viewId === `live_${flat.id}` || viewId === `active_${flat.id}`)) {
    // Only match an Active history stay so old Left stay data never leaks onto the active returning tenant
    const liveHistMatch = findActiveHistoryRecordForFlat(history, flat);
    const liveReason =
      flat.leaveReason !== undefined && String(flat.leaveReason || "").trim() !== ""
        ? flat.leaveReason
        : liveHistMatch?.leaveReason ?? viewing.leaveReason ?? "";
    return {
      ...viewing,
      ...flat,
      id: viewId,
      flatId: flat.id,
      flatName: flat.flatName || viewing.flatName || "",
      propertyId: flat.propertyId || viewing.propertyId || "",
      propertyName: prop?.name || viewing.propertyName || "",
      status: flat.renterStatus || viewing.status || "Active",
      leaveReason: normalizeLeaveReason(liveReason),
    };
  }

  const byId = viewId ? history.find((h) => h && h.id === viewId) : null;
  if (byId) {
    return {
      ...viewing,
      ...byId,
      leaveReason: normalizeLeaveReason(byId.leaveReason ?? viewing.leaveReason ?? ""),
    };
  }
  if (!viewId && viewUid) {
    const viewStatusLower = String(viewing.status || "").trim().toLowerCase();
    const byUid = history.find(
      (h) =>
        h &&
        resolveRenterRecordUniqueId(h).toUpperCase() === viewUid &&
        (!viewing.flatId || h.flatId === viewing.flatId) &&
        (!viewStatusLower || String(h.status || "").trim().toLowerCase() === viewStatusLower)
    );
    if (byUid) {
      return {
        ...viewing,
        ...byUid,
        leaveReason: normalizeLeaveReason(byUid.leaveReason ?? viewing.leaveReason ?? ""),
      };
    }
  }
  return {
    ...viewing,
    leaveReason: normalizeLeaveReason(viewing.leaveReason ?? ""),
  };
}

function updateRenterLeaveReasonInWorkspace({ workspace, record, leaveReason }) {
  const ws = workspace && typeof workspace === "object" ? workspace : { ...EMPTY_WORKSPACE };
  const rec = record && typeof record === "object" ? record : null;
  if (!rec) {
    return {
      ok: false,
      error: "No renter record selected.",
      nextWorkspace: ws,
      updatedRecord: null,
    };
  }
  const nextReason = normalizeLeaveReason(leaveReason);
  const targetId = String(rec.id || "").trim();
  const targetUid = resolveRenterRecordUniqueId(rec);
  const targetUidUpper = targetUid.toUpperCase();
  const targetFlatId = String(rec.flatId || "").trim();
  const targetStatusLower = String(rec.status || "").trim().toLowerCase();
  const isLiveSynthetic = targetId.startsWith("live_") || targetId.startsWith("active_");

  const flats = Array.isArray(ws.flats) ? ws.flats : [];
  const history = Array.isArray(ws.renterHistory) ? ws.renterHistory : [];

  let matchedAnyHistory = false;
  let updatedHistoryRecord = null;
  const activeHistMatch = isLiveSynthetic
    ? findActiveHistoryRecordForFlat(history, { id: targetFlatId, uniqueId: targetUid, renterName: rec.renterName })
    : null;
  const nextHistory = history.map((h) => {
    if (!h) return h;
    const hId = String(h.id || "").trim();
    const hUidUpper = resolveRenterRecordUniqueId(h).toUpperCase();
    const hFlatId = String(h.flatId || "").trim();
    const hStatusLower = String(h.status || "Active").trim().toLowerCase();
    // Strict stay isolation: when targeting a concrete stay ID, NEVER touch any other stay sharing the same Unique ID
    const idMatch = Boolean(targetId && !isLiveSynthetic && hId === targetId);
    const liveMatch = Boolean(
      isLiveSynthetic &&
        ((activeHistMatch && hId === activeHistMatch.id) ||
          (!activeHistMatch &&
            hStatusLower === "active" &&
            targetUidUpper &&
            hUidUpper === targetUidUpper &&
            (!targetFlatId || !hFlatId || hFlatId === targetFlatId)))
    );
    const fallbackNoIdMatch = Boolean(
      !targetId &&
        !isLiveSynthetic &&
        targetUidUpper &&
        hUidUpper === targetUidUpper &&
        (!targetFlatId || !hFlatId || hFlatId === targetFlatId) &&
        (!targetStatusLower || hStatusLower === targetStatusLower)
    );
    if (idMatch || liveMatch || fallbackNoIdMatch) {
      matchedAnyHistory = true;
      const nextRec = { ...h, leaveReason: nextReason };
      if (idMatch || liveMatch || !updatedHistoryRecord) updatedHistoryRecord = nextRec;
      return nextRec;
    }
    return h;
  });

  const resolvedHistId =
    !isLiveSynthetic && targetId
      ? targetId
      : activeHistMatch?.id
      ? String(activeHistMatch.id)
      : resolveActiveHistoryRecordIdForFlat(
          history,
          { id: targetFlatId, uniqueId: targetUid, renterName: rec.renterName },
          Date.now()
        );

  if (!matchedAnyHistory) {
    const createdRec = {
      ...rec,
      id: resolvedHistId,
      uniqueId: targetUid,
      renterId: targetUid || rec.renterId || "",
      flatId: targetFlatId,
      leaveReason: nextReason,
    };
    nextHistory.unshift(createdRec);
    updatedHistoryRecord = createdRec;
  }

  let updatedFlat = null;
  const nextFlats = flats.map((f) => {
    if (!f || !targetFlatId || f.id !== targetFlatId) return f;
    const fUidUpper = resolveRenterRecordUniqueId(f).toUpperCase();
    const flatIsActive =
      Boolean(String(f.renterName || "").trim()) &&
      f.renterStatus !== "Vacant" &&
      f.renterStatus !== "Left";
    // Editing an old Left stay record must NEVER modify the active flat occupant
    const matchesFlatOccupant =
      isLiveSynthetic ||
      rec.sourceType === "active_flat" ||
      (targetStatusLower === "active" &&
        flatIsActive &&
        ((targetUidUpper && fUidUpper === targetUidUpper) || !targetUidUpper));
    if (!matchesFlatOccupant) return f;
    updatedFlat = { ...f, leaveReason: nextReason };
    return updatedFlat;
  });

  const nextViewing = {
    ...rec,
    ...(updatedHistoryRecord && !isLiveSynthetic ? updatedHistoryRecord : {}),
    id: targetId || updatedHistoryRecord?.id || resolvedHistId,
    uniqueId: targetUid,
    renterId: targetUid || rec.renterId || "",
    flatId: targetFlatId,
    leaveReason: nextReason,
  };

  return {
    ok: true,
    nextWorkspace: {
      ...ws,
      flats: nextFlats,
      renterHistory: nextHistory,
    },
    updatedRecord: nextViewing,
    persistedHistoryId: updatedHistoryRecord?.id || resolvedHistId,
    updatedFlat,
  };
}

function normalizeFamilyMemberItem(raw, fallbackId = "") {
  const m = raw && typeof raw === "object" ? raw : {};
  return {
    id: String(m.id || fallbackId || `fm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`).trim(),
    name: String(m.name || "").trim(),
    relation: String(m.relation || "").trim() || "Family",
    age: String(m.age || "").trim(),
    mobile: String(m.mobile || "").trim(),
    aadhaar: String(m.aadhaar || "").trim(),
  };
}

function upsertFamilyMemberInList(list, member) {
  const existing = (Array.isArray(list) ? list : [])
    .filter((item) => item && String(item.name || "").trim() !== "")
    .map((item, idx) => normalizeFamilyMemberItem(item, `fm_${idx}`));
  const normalized = normalizeFamilyMemberItem(member);
  if (!normalized.name) {
    return {
      ok: false,
      error: "Please enter the family member's name.",
      list: existing,
    };
  }
  const matchIdx = existing.findIndex((item) => item.id === normalized.id);
  const isEdit = matchIdx >= 0;
  const nextList = isEdit
    ? existing.map((item, idx) => (idx === matchIdx ? normalized : item))
    : [...existing, normalized];
  return {
    ok: true,
    isEdit,
    member: normalized,
    list: nextList,
  };
}

function removeFamilyMemberFromList(list, memberId) {
  const targetId = String(memberId || "").trim();
  return (Array.isArray(list) ? list : [])
    .filter((item) => item && String(item.name || "").trim() !== "" && String(item.id || "").trim() !== targetId)
    .map((item, idx) => normalizeFamilyMemberItem(item, `fm_${idx}`));
}

function computeUpdatedTotalFamilyMembers(familyMembers) {
  const count = Array.isArray(familyMembers)
    ? familyMembers.filter((item) => item && String(item.name || "").trim() !== "").length
    : 0;
  return Math.max(1, count + 1);
}

function applyFamilyMembersUpdateToWorkspace({ workspace, flatId, familyMembers, totalFamilyMembers }) {
  const ws = workspace && typeof workspace === "object" ? workspace : { ...EMPTY_WORKSPACE };
  const targetFlatId = String(flatId || "").trim();
  const nextList = (Array.isArray(familyMembers) ? familyMembers : [])
    .filter((item) => item && String(item.name || "").trim() !== "")
    .map((item, idx) => normalizeFamilyMemberItem(item, `fm_${targetFlatId || "flat"}_${idx}`));
  const nextTotal =
    Number.isFinite(Number(totalFamilyMembers)) && Number(totalFamilyMembers) > 0
      ? Math.max(computeUpdatedTotalFamilyMembers(nextList), Number(totalFamilyMembers))
      : computeUpdatedTotalFamilyMembers(nextList);

  let updatedFlat = null;
  const nextFlats = (Array.isArray(ws.flats) ? ws.flats : []).map((f) => {
    if (!f || f.id !== targetFlatId) return f;
    updatedFlat = {
      ...f,
      familyMembers: nextList.map((m) => ({ ...m })),
      totalFamilyMembers: nextTotal,
    };
    return updatedFlat;
  });

  const targetUid = String(updatedFlat?.uniqueId || updatedFlat?.renterId || "").trim().toUpperCase();
  const targetName = String(updatedFlat?.renterName || "").trim().toLowerCase();
  const activeHistMatch = updatedFlat
    ? findActiveHistoryRecordForFlat(ws.renterHistory, updatedFlat)
    : null;
  const nextHistory = (Array.isArray(ws.renterHistory) ? ws.renterHistory : []).map((h) => {
    if (!h || h.flatId !== targetFlatId || String(h.status || "Active").trim().toLowerCase() !== "active") return h;
    if (activeHistMatch && h.id !== activeHistMatch.id) return h;
    const hUid = String(h.uniqueId || h.renterId || "").trim().toUpperCase();
    const hName = String(h.renterName || "").trim().toLowerCase();
    if (
      (activeHistMatch && h.id === activeHistMatch.id) ||
      (targetUid && hUid && hUid === targetUid) ||
      (targetName && hName === targetName)
    ) {
      return {
        ...h,
        familyMembers: nextList.map((m) => ({ ...m })),
        totalFamilyMembers: nextTotal,
      };
    }
    return h;
  });

  return {
    nextWorkspace: {
      ...ws,
      flats: nextFlats,
      renterHistory: nextHistory,
    },
    updatedFlat,
    familyMembers: nextList,
    totalFamilyMembers: nextTotal,
  };
}

