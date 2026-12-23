
/* ============================================================================
 * KIRAYAHUB SITE 2 — FLAT DETAILS PAGE (flat.html)
 * Calculation, History Ledger, Renter Profile, Renter History & Graph
 * ========================================================================== */
"use strict";

const HISTORY_IMAGE_SLOT_LABELS = {
  electricity: "Electricity Meter Image",
  gas: "Gas Meter Image",
  water: "Water Meter Image",
  paid: "Payment Proof Image",
};

const HISTORY_IMAGE_SLOT_FILE_TAGS = {
  electricity: "Electricity",
  gas: "Gas",
  water: "Water",
  paid: "Payment_Proof",
};

function getCalcFlatTenantSignature(flat) {
  if (!flat || typeof flat !== "object") return "";
  return [
    String(flat.id || ""),
    String(flat.uniqueId || flat.renterId || "").trim(),
    String(flat.renterName || "").trim(),
    String(flat.renterStatus || flat.status || "").trim(),
    Number(flat.assignedAtMs) || 0,
    Number(flat.balanceResetAtMs) || 0,
  ].join("::");
}

function findSavedBillForMonth(flat, flatBills, targetMonthKey) {
  const mk = extractMonthKeyFromDate(targetMonthKey);
  if (!mk || !Array.isArray(flatBills) || flatBills.length === 0) return null;
  const hasActiveTenant =
    Boolean(String(flat?.renterName || "").trim()) &&
    flat?.renterStatus !== "Left" &&
    flat?.renterStatus !== "Vacant";
  const matches = flatBills.filter(
    (b) =>
      (resolveBillMonthKey(b) === mk || extractMonthKeyFromDate(b?.billingMonthKey) === mk) &&
      (!flat?.id || !b?.flatId || b.flatId === flat.id) &&
      (!hasActiveTenant || billBelongsToActiveTenant(flat, b))
  );
  if (matches.length === 0) return null;
  return [...matches].sort((a, b) => (Number(b.createdAtMs) || 0) - (Number(a.createdAtMs) || 0))[0];
}

function resolveCalcMonthState(flat, flatBills, targetMonthKey, editingBill) {
  const normTarget = extractMonthKeyFromDate(targetMonthKey) || String(targetMonthKey || "").trim();
  if (
    editingBill &&
    (!flat?.id || !editingBill.flatId || String(editingBill.flatId) === String(flat.id))
  ) {
    const editKey = resolveBillMonthKey(editingBill) || extractMonthKeyFromDate(editingBill.billingMonthKey) || "";
    if (!normTarget || editKey === normTarget) {
      return {
        mode: "saved_editing",
        existingBill: editingBill,
        isReadOnlyLocked: false,
        isEditingSaved: true,
      };
    }
  }
  const existingBill = findSavedBillForMonth(flat, flatBills, targetMonthKey);
  if (!existingBill) {
    return {
      mode: "new_month",
      existingBill: null,
      isReadOnlyLocked: false,
      isEditingSaved: false,
    };
  }
  const isUnlockedForEdit = Boolean(editingBill && String(editingBill.id) === String(existingBill.id));
  if (isUnlockedForEdit) {
    return {
      mode: "saved_editing",
      existingBill,
      isReadOnlyLocked: false,
      isEditingSaved: true,
    };
  }
  return {
    mode: "saved_locked",
    existingBill,
    isReadOnlyLocked: true,
    isEditingSaved: false,
  };
}

function isCalcDraftReadOnlyLocked() {
  if (!state.calcDraft) return false;
  const flat = state.workspace.flats.find((f) => f.id === state.calcDraft.flatId);
  const flatBills = flat ? state.workspace.bills.filter((b) => b.flatId === flat.id) : [];
  const monthState = resolveCalcMonthState(flat, flatBills, state.calcDraft.billingMonthKey, state.editingBill);
  if (monthState.isReadOnlyLocked) return true;
  if (flat && getRenterProfileAccessState(flat).isVacant && !monthState.isEditingSaved) return true;
  return false;
}

function markCalcFieldTouched(field) {
  if (!state.calcDraft || !field) return;
  if (!state.calcDraft.touchedFields || typeof state.calcDraft.touchedFields !== "object") {
    state.calcDraft.touchedFields = {};
  }
  state.calcDraft.touchedFields[field] = true;
}

function mergeEditedBillRecord({ originalBill, draft, touchedFields = {} }) {
  const orig = getImmutableReceiptData(originalBill || {});
  const touched = touchedFields && typeof touchedFields === "object" ? touchedFields : {};
  const toNum = (v, fb = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fb;
  };
  const numChanged = (key, origVal, draftVal) =>
    Boolean(touched[key]) || roundMoney(toNum(draftVal, origVal)) !== roundMoney(toNum(origVal, 0));
  const strChanged = (key, origVal, draftVal) =>
    Boolean(touched[key]) || String(draftVal ?? "") !== String(origVal ?? "");
  const origElec = orig.electricity || {};
  const origPng = orig.pngGas || {};
  const origWater = orig.water || {};
  const nextBaseRent = numChanged("baseRent", orig.baseRent, draft.baseRent)
    ? Math.max(0, roundMoney(toNum(draft.baseRent, orig.baseRent)))
    : roundMoney(toNum(orig.baseRent, 0));
  const buildMeter = (prefix, origM) => {
    const prevKey = `${prefix}Prev`;
    const currKey = `${prefix}Curr`;
    const rateKey = `${prefix}Rate`;
    const addKey = `${prefix}Add`;
    const photoKey = `${prefix}Photo`;
    const prevChanged = numChanged(prevKey, origM.prevReading, draft[prevKey]);
    const currChanged = numChanged(currKey, origM.currentReading, draft[currKey]);
    const rateChanged = numChanged(rateKey, origM.ratePerUnit, draft[rateKey]);
    const addChanged = numChanged(addKey, origM.additionalCharge, draft[addKey]);
    const photoChanged = strChanged(photoKey, origM.photoUrl || "", draft[photoKey] || "");
    const prevReading = prevChanged ? toNum(draft[prevKey], origM.prevReading) : toNum(origM.prevReading, 0);
    const currentReading = currChanged ? toNum(draft[currKey], origM.currentReading) : toNum(origM.currentReading, 0);
    const ratePerUnit = rateChanged ? toNum(draft[rateKey], origM.ratePerUnit) : toNum(origM.ratePerUnit, 0);
    const additionalCharge = addChanged ? toNum(draft[addKey], origM.additionalCharge) : toNum(origM.additionalCharge, 0);
    const anyCalcChanged = prevChanged || currChanged || rateChanged || addChanged;
    const computed = anyCalcChanged
      ? computeUtilityCharge(prevReading, currentReading, ratePerUnit, additionalCharge)
      : { units: toNum(origM.units, 0), charge: roundMoney(toNum(origM.charge, 0)) };
    return {
      changed: anyCalcChanged,
      data: {
        prevReading,
        currentReading,
        units: computed.units,
        ratePerUnit,
        additionalCharge,
        charge: computed.charge,
        photoUrl: photoChanged ? String(draft[photoKey] || "") : String(origM.photoUrl || ""),
        driveLink: photoChanged
          ? String(draft[`${prefix}PhotoDriveLink`] || draft[photoKey] || "")
          : String(origM.driveLink || origM.photoUrl || ""),
      },
    };
  };
  const elecRes = buildMeter("elec", origElec);
  const pngRes = buildMeter("png", origPng);
  const waterRes = buildMeter("water", origWater);
  const customNameChanged = strChanged("customChargeName", orig.customChargeName || "", draft.customChargeName || "");
  const customTypeChanged = strChanged("customChargeType", orig.customChargeType || "add", draft.customChargeType || "add");
  const customAmtChanged = numChanged("customChargeAmount", orig.customChargeAmount, draft.customChargeAmount);
  const lateFeeChanged = numChanged("lateFeeAmount", orig.lateFeeAmount, draft.lateFeeAmount);
  const carryAmtChanged =
    Boolean(touched.carryAmount) ||
    Boolean(draft.carryAmountEdited) ||
    roundMoney(Math.abs(toNum(draft.carryAmount, orig.carryForwardAmount))) !==
      roundMoney(Math.abs(toNum(orig.carryForwardAmount, 0)));
  const carryTypeChanged =
    Boolean(touched.carryType) ||
    Boolean(draft.carryAmountEdited) ||
    String(draft.carryType || "pending_due") !== String(orig.carryForwardType || "pending_due");
  const isDiscountType = (val) => val === "discount" || val === "deduct";
  const nextCustomName = customNameChanged ? String(draft.customChargeName || "") : String(orig.customChargeName || "");
  const nextCustomType = customTypeChanged
    ? (isDiscountType(draft.customChargeType) ? "discount" : "add")
    : (isDiscountType(orig.customChargeType) ? "discount" : "add");
  const nextCustomAmt = customAmtChanged
    ? Math.max(0, roundMoney(toNum(draft.customChargeAmount, orig.customChargeAmount)))
    : Math.max(0, roundMoney(toNum(orig.customChargeAmount, 0)));
  const nextLateFee = lateFeeChanged
    ? Math.max(0, roundMoney(toNum(draft.lateFeeAmount, orig.lateFeeAmount)))
    : Math.max(0, roundMoney(toNum(orig.lateFeeAmount, 0)));
  const nextCarryType = carryTypeChanged
    ? (draft.carryType === "advance" ? "advance" : "pending_due")
    : (orig.carryForwardType === "advance" ? "advance" : "pending_due");
  const nextCarryAmt = carryAmtChanged
    ? Math.abs(roundMoney(toNum(draft.carryAmount, orig.carryForwardAmount)))
    : Math.abs(roundMoney(toNum(orig.carryForwardAmount, 0)));
  const additionalChanged = customTypeChanged || customAmtChanged || lateFeeChanged;
  const signedCustom = isDiscountType(nextCustomType) ? -nextCustomAmt : nextCustomAmt;
  const nextNetAdditional = additionalChanged
    ? roundMoney(signedCustom + nextLateFee)
    : roundMoney(toNum(orig.netAdditional, signedCustom + nextLateFee));
  const grandTotalInputsChanged =
    numChanged("baseRent", orig.baseRent, draft.baseRent) ||
    elecRes.changed ||
    pngRes.changed ||
    waterRes.changed ||
    additionalChanged ||
    carryAmtChanged ||
    carryTypeChanged;
  const signedCarry = nextCarryType === "advance" ? -nextCarryAmt : nextCarryAmt;
  const nextGrandTotal = grandTotalInputsChanged
    ? roundMoney(
        nextBaseRent +
          elecRes.data.charge +
          pngRes.data.charge +
          waterRes.data.charge +
          nextNetAdditional +
          signedCarry
      )
    : roundMoney(toNum(orig.grandTotalBilled, 0));
  const totalPaidChanged = numChanged("totalPaid", orig.totalAmountPaid, draft.totalPaid);
  const nextTotalPaid = totalPaidChanged
    ? Math.max(0, roundMoney(toNum(draft.totalPaid, orig.totalAmountPaid)))
    : Math.max(0, roundMoney(toNum(orig.totalAmountPaid, 0)));
  const nextClosingBalance = roundMoney(nextGrandTotal - nextTotalPaid);
  const nextStatus = nextClosingBalance > 0 ? "Due" : nextClosingBalance < 0 ? "Advance" : "Paid";
  const billingDateChanged = strChanged("billingDate", orig.billingDate || "", draft.billingDate || "");
  const paymentDateChanged = strChanged("paymentDate", orig.paymentDate || "", draft.paymentDate || "");
  const paymentModeChanged = strChanged("paymentMode", orig.paymentMode || "", draft.paymentMode || "");
  const notesChanged = strChanged("notes", orig.notes || "", draft.notes || "");
  const proofChanged = strChanged("paymentProofUrl", orig.paymentProofUrl || "", draft.paymentProofUrl || "");
  const installmentsChanged =
    Boolean(touched.installments) ||
    JSON.stringify(draft.installments || []) !== JSON.stringify(orig.installments || []);
  return {
    ...orig,
    id: orig.id,
    flatId: orig.flatId,
    propertyId: orig.propertyId,
    propertyName: orig.propertyName,
    flatName: orig.flatName,
    renterId: orig.renterId,
    renterName: orig.renterName,
    billingMonth: orig.billingMonth,
    billingMonthKey: orig.billingMonthKey,
    upiId: orig.upiId,
    upiDisplayName: orig.upiDisplayName,
    ownerPhone: orig.ownerPhone,
    createdAtMs: orig.createdAtMs,
    billingDate: billingDateChanged ? String(draft.billingDate || orig.billingDate || "") : String(orig.billingDate || ""),
    baseRent: nextBaseRent,
    electricity: elecRes.data,
    pngGas: pngRes.data,
    water: waterRes.data,
    paymentProofUrl: proofChanged ? String(draft.paymentProofUrl || "") : String(orig.paymentProofUrl || ""),
    paymentProofDriveLink: proofChanged
      ? String(draft.paymentProofDriveLink || draft.paymentProofUrl || "")
      : String(orig.paymentProofDriveLink || orig.paymentProofUrl || ""),
    customChargeName: nextCustomName,
    customChargeType: nextCustomType,
    customChargeAmount: nextCustomAmt,
    lateFeeAmount: nextLateFee,
    netAdditional: nextNetAdditional,
    carryForwardType: nextCarryType,
    carryForwardAmount: nextCarryAmt,
    grandTotalBilled: nextGrandTotal,
    totalAmountPaid: nextTotalPaid,
    closingBalance: nextClosingBalance,
    status: nextStatus,
    paymentDate: paymentDateChanged ? String(draft.paymentDate || "").trim() : String(orig.paymentDate || "").trim(),
    paymentMode: paymentModeChanged ? String(draft.paymentMode || "").trim() : String(orig.paymentMode || "").trim(),
    installments: installmentsChanged ? [...(draft.installments || [])] : [...(orig.installments || [])],
    notes: notesChanged ? String(draft.notes || "") : String(orig.notes || ""),
    locked: true,
  };
}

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
  if (!replaced) next.unshift(updatedBill);
  return next;
}

function buildCalcDraftFromSavedBill(flat, savedBill, fallbackMonthKey, unlockedForEdit) {
  const src = getImmutableReceiptData(savedBill || {});
  const elec = src.electricity || {};
  const png = src.pngGas || {};
  const water = src.water || {};
  const mk = resolveBillMonthKey(src) || extractMonthKeyFromDate(src.billingMonthKey) || extractMonthKeyFromDate(fallbackMonthKey) || fallbackMonthKey;
  return {
    flatId: flat?.id || src.flatId || "",
    tenantSig: getCalcFlatTenantSignature(flat),
    editingBillId: unlockedForEdit ? src.id : null,
    savedBillId: src.id,
    billingMonthKey: mk,
    billingMonth: src.billingMonth || formatMonthLabel(mk),
    billingDate: src.billingDate || "",
    baseRent: Number(src.baseRent) || 0,
    elecPrev: Number(elec.prevReading) || 0,
    elecCurr: Number(elec.currentReading) || 0,
    elecRate: Number(elec.ratePerUnit) || 0,
    elecAdd: Number(elec.additionalCharge) || 0,
    elecPhoto: elec.photoUrl || "",
    elecPhotoDriveLink: elec.driveLink || elec.photoUrl || "",
    elecPhotoFileId: extractGoogleDriveFileId(elec.driveLink || elec.photoUrl),
    elecPhotoFile: null,
    pngPrev: Number(png.prevReading) || 0,
    pngCurr: Number(png.currentReading) || 0,
    pngRate: Number(png.ratePerUnit) || 0,
    pngAdd: Number(png.additionalCharge) || 0,
    pngPhoto: png.photoUrl || "",
    pngPhotoDriveLink: png.driveLink || png.photoUrl || "",
    pngPhotoFileId: extractGoogleDriveFileId(png.driveLink || png.photoUrl),
    pngPhotoFile: null,
    waterPrev: Number(water.prevReading) || 0,
    waterCurr: Number(water.currentReading) || 0,
    waterRate: Number(water.ratePerUnit) || 0,
    waterAdd: Number(water.additionalCharge) || 0,
    waterPhoto: water.photoUrl || "",
    waterPhotoDriveLink: water.driveLink || water.photoUrl || "",
    waterPhotoFileId: extractGoogleDriveFileId(water.driveLink || water.photoUrl),
    waterPhotoFile: null,
    paymentProofUrl: src.paymentProofUrl || "",
    paymentProofDriveLink: src.paymentProofDriveLink || src.paymentProofUrl || "",
    paymentProofFileId: extractGoogleDriveFileId(src.paymentProofDriveLink || src.paymentProofUrl),
    uploadingSlot: "",
    deletingSlot: "",
    customChargeName: src.customChargeName || "",
    customChargeType: src.customChargeType || "add",
    customChargeAmount: Number(src.customChargeAmount) || 0,
    lateFeeAmount: Number(src.lateFeeAmount) || 0,
    carryType: src.carryForwardType || "pending_due",
    carryAmount: Number(src.carryForwardAmount) || 0,
    carryAmountEdited: false,
    totalPaid: Number(src.totalAmountPaid) || 0,
    paymentDate: src.paymentDate || "",
    paymentMode: String(src.paymentMode || "").trim(),
    installments: [...(src.installments || [])],
    notes: src.notes || "",
    touchedFields: {},
  };
}

function resetCalcInlineEditFlags() {
  state.calcEditingBaseRent = false;
  state.calcBeforeEditBaseRent = null;
  state.calcElecRateEditable = false;
  state.calcPngRateEditable = false;
  state.calcWaterRateEditable = false;
  state.calcBeforeEditRates = {
    elec: state.calcDraft ? state.calcDraft.elecRate : 0,
    png: state.calcDraft ? state.calcDraft.pngRate : 0,
    water: state.calcDraft ? state.calcDraft.waterRate : 0,
  };
  state.calcElecPrevEditable = false;
  state.calcPngPrevEditable = false;
  state.calcWaterPrevEditable = false;
  state.calcPendingPrev = {
    elec: state.calcDraft ? state.calcDraft.elecPrev : 0,
    png: state.calcDraft ? state.calcDraft.pngPrev : 0,
    water: state.calcDraft ? state.calcDraft.waterPrev : 0,
  };
}

function buildFreshCalcDraftForUnbilledMonth(flat, flatBills, targetMonthKey) {
  const istToday = getISTDateString();
  const carryInfo = getPreviousCarryForwardForFlat(flat, flatBills, targetMonthKey);
  const resolvedRentInfo = getResolvedFlatRentForMonth(flat, targetMonthKey, flatBills);
  const resolvedRates = getResolvedFlatUtilityRatesForMonth(flat, targetMonthKey, flatBills, loadFlatUtilityRates(flat));
  const resolvedPrevReadings = getResolvedFlatPrevReadingsForMonth(flat, flatBills, targetMonthKey);
  const isFreshBlank = Boolean(flat.freshFinancialReset);
  const isBlankVal = (v) => v === "" || v === null || v === undefined;
  const draft = {
    flatId: flat.id,
    tenantSig: getCalcFlatTenantSignature(flat),
    editingBillId: null,
    savedBillId: null,
    billingMonthKey: targetMonthKey,
    billingMonth: formatMonthLabel(targetMonthKey),
    billingDate: istToday,
    baseRent: isFreshBlank || isBlankVal(flat.rentAmount) ? "" : resolvedRentInfo.amount,
    elecPrev: resolvedPrevReadings.elec,
    elecCurr: isFreshBlank ? "" : 0,
    elecRate: isFreshBlank || isBlankVal(flat.electricityFixedRate) ? "" : resolvedRates.elec,
    elecAdd: 0,
    elecPhoto: "",
    elecPhotoDriveLink: "",
    elecPhotoFileId: "",
    elecPhotoFile: null,
    pngPrev: resolvedPrevReadings.png,
    pngCurr: isFreshBlank ? "" : 0,
    pngRate: isFreshBlank || isBlankVal(flat.pngFixedRate) ? "" : resolvedRates.png,
    pngAdd: 0,
    pngPhoto: "",
    pngPhotoDriveLink: "",
    pngPhotoFileId: "",
    pngPhotoFile: null,
    waterPrev: resolvedPrevReadings.water,
    waterCurr: isFreshBlank ? "" : 0,
    waterRate: isFreshBlank || isBlankVal(flat.waterFixedRate) ? "" : resolvedRates.water,
    waterAdd: 0,
    waterPhoto: "",
    waterPhotoDriveLink: "",
    waterPhotoFileId: "",
    waterPhotoFile: null,
    paymentProofUrl: "",
    paymentProofDriveLink: "",
    paymentProofFileId: "",
    uploadingSlot: "",
    deletingSlot: "",
    customChargeName: "",
    customChargeType: "add",
    customChargeAmount: 0,
    lateFeeAmount: 0,
    carryType: carryInfo.carryType,
    carryAmount: carryInfo.carryAmount,
    carryAmountEdited: false,
    totalPaid: 0,
    paymentDate: "",
    paymentMode: "",
    installments: [],
    notes: "",
    touchedFields: {},
  };
  const savedOverride = state.monthPrevOverrides[`${flat.id}__${targetMonthKey}`];
  if (savedOverride) {
    if (savedOverride.elec !== undefined && savedOverride.elec !== "" && Number.isFinite(Number(savedOverride.elec))) {
      draft.elecPrev = Number(savedOverride.elec);
    }
    if (savedOverride.png !== undefined && savedOverride.png !== "" && Number.isFinite(Number(savedOverride.png))) {
      draft.pngPrev = Number(savedOverride.png);
    }
    if (savedOverride.water !== undefined && savedOverride.water !== "" && Number.isFinite(Number(savedOverride.water))) {
      draft.waterPrev = Number(savedOverride.water);
    }
  }
  const savedCalcOverride = state.monthCalcOverrides[`${flat.id}__${targetMonthKey}`];
  if (savedCalcOverride) {
    if (savedCalcOverride.baseRent !== undefined) draft.baseRent = savedCalcOverride.baseRent;
    if (savedCalcOverride.elecRate !== undefined) draft.elecRate = savedCalcOverride.elecRate;
    if (savedCalcOverride.pngRate !== undefined) draft.pngRate = savedCalcOverride.pngRate;
    if (savedCalcOverride.waterRate !== undefined) draft.waterRate = savedCalcOverride.waterRate;
  }
  return draft;
}

function applyCalcMonthSelection(flat, nextKey) {
  if (!flat) return;
  const flatBills = state.workspace.bills.filter((b) => b.flatId === flat.id);
  state.editingBill = null;
  state.editingBillOriginTab = null;
  state.calcSplitModalOpen = false;
  const existingSaved = findSavedBillForMonth(flat, flatBills, nextKey);
  if (existingSaved) {
    state.calcDraft = buildCalcDraftFromSavedBill(flat, existingSaved, nextKey, false);
  } else {
    state.calcDraft = buildFreshCalcDraftForUnbilledMonth(flat, flatBills, nextKey);
  }
  resetCalcInlineEditFlags();
}

function initCalcDraft(flat, editingBill) {
  const flatBills = state.workspace.bills.filter((b) => b.flatId === flat.id);
  if (editingBill) {
    state.calcDraft = buildCalcDraftFromSavedBill(flat, editingBill, editingBill.billingMonthKey, true);
  } else {
    state.editingBill = null;
    const istMonthKey = getISTMonthKey();
    const monthOptions = getMonthOptionsForBills(flatBills);
    const targetMonthKey = getNextUnbilledMonthKey(flat, flatBills, monthOptions, istMonthKey);
    const existingSaved = findSavedBillForMonth(flat, flatBills, targetMonthKey);
    if (existingSaved) {
      state.calcDraft = buildCalcDraftFromSavedBill(flat, existingSaved, targetMonthKey, false);
    } else {
      state.calcDraft = buildFreshCalcDraftForUnbilledMonth(flat, flatBills, targetMonthKey);
    }
  }
  resetCalcInlineEditFlags();
}

function initProfileDraft(flat, property) {
  const isVacant = isFlatVacantForShift(flat);
  const isFreshBlank = Boolean(flat.freshFinancialReset);
  const isBlankVal = (v) => v === "" || v === null || v === undefined;
  const resolvedRates = getProfileFixedUtilityRates(flat, loadFlatUtilityRates(flat));
  const numRent = Number(flat.rentAmount) || 0;
  state.profileDraft = {
    flatId: flat.id,
    renterName: isVacant ? "" : flat.renterName || "",
    aadhaarNumber: isVacant ? "" : formatAadhaarNumber(flat.aadhaarNumber || ""),
    mobileNumber: isVacant ? "" : flat.mobileNumber || "",
    altMobileNumber: isVacant ? "" : flat.altMobileNumber || "",
    address: isVacant ? "" : flat.address || "",
    rentPaymentMode: isVacant ? "" : flat.rentPaymentMode || "Advance",
    totalFamilyMembers: isVacant ? "" : flat.totalFamilyMembers || 1,
    familyMembers: isVacant ? [] : [...(flat.familyMembers || [])],
    renterStatus: isVacant ? "Vacant" : "Active",
    joinDate: isVacant ? "" : flat.joinDate || "",
    endDate: isVacant ? "" : flat.endDate || "",
    renterPhotoUrl: isVacant ? "" : flat.renterPhotoUrl || "",
    aadhaarFrontUrl: isVacant ? "" : flat.aadhaarFrontUrl || "",
    aadhaarBackUrl: isVacant ? "" : flat.aadhaarBackUrl || "",
    renterPhotoFile: null,
    aadhaarFrontFile: null,
    aadhaarBackFile: null,
    rentAmount: isBlankVal(flat.rentAmount) || ((isVacant || isFreshBlank) && numRent === 0) ? "" : numRent,
    rentEffectiveDate: (() => {
      const todayStr = getISTDateString();
      const joinStr = String(flat.joinDate || "").trim();
      return joinStr && joinStr > todayStr ? joinStr : todayStr;
    })(),
    flatName: flat.flatName || "",
    pngNumber: flat.pngNumber || "",
    pngMeterNumber: flat.pngMeterNumber || "",
    pngFixedRate: isBlankVal(flat.pngFixedRate) || ((isVacant || isFreshBlank) && resolvedRates.png === 0) ? "" : resolvedRates.png,
    waterNumber: flat.waterNumber || "",
    waterMeterNumber: flat.waterMeterNumber || "",
    waterFixedRate: isBlankVal(flat.waterFixedRate) || ((isVacant || isFreshBlank) && resolvedRates.water === 0) ? "" : resolvedRates.water,
    electricityMeterNumber: flat.electricityMeterNumber || "",
    electricityFixedRate: isBlankVal(flat.electricityFixedRate) || ((isVacant || isFreshBlank) && resolvedRates.elec === 0) ? "" : resolvedRates.elec,
    propAddress: property.address || "",
    propUpiId: property.upiId || "",
    propUpiName: normalizePropertyUpiDisplayName(property.upiDisplayName),
    propPhone: property.ownerPhone || "",
    bhk: { ...(flat.bhk || { flatLocation: "", rooms: 2, kitchen: 1, bathroom: 1, hall: 1 }) },
    checklist: {
      ...(flat.checklist || {
        ceilingFans: 2,
        ledBulbsTubes: 4,
        geyserExhaust: 1,
        doorKeysHanded: 2,
        subMeterSealStatus: "Intact & Verified",
        wallPaintAndTaps: "Fresh / Good Condition",
        remarks: "",
      }),
    },
  };
}

function computeDraftTotals(d) {
  if (state.editingBill && d && String(d.editingBillId || "") === String(state.editingBill.id)) {
    const merged = mergeEditedBillRecord({
      originalBill: getImmutableReceiptData(state.editingBill),
      draft: d,
      touchedFields: d.touchedFields || {},
    });
    return {
      electricity: { units: Number(merged.electricity?.units) || 0, charge: Number(merged.electricity?.charge) || 0 },
      pngGas: { units: Number(merged.pngGas?.units) || 0, charge: Number(merged.pngGas?.charge) || 0 },
      water: { units: Number(merged.water?.units) || 0, charge: Number(merged.water?.charge) || 0 },
      netAdditional: Number(merged.netAdditional) || 0,
      grandTotalBilled: Number(merged.grandTotalBilled) || 0,
      closingBalance: Number(merged.closingBalance) || 0,
      status: merged.status || "Paid",
    };
  }
  if (!state.editingBill && d && d.savedBillId) {
    const saved = (state.workspace.bills || []).find((b) => String(b.id) === String(d.savedBillId));
    if (saved) {
      const src = getImmutableReceiptData(saved);
      return {
        electricity: { units: Number(src.electricity?.units) || 0, charge: Number(src.electricity?.charge) || 0 },
        pngGas: { units: Number(src.pngGas?.units) || 0, charge: Number(src.pngGas?.charge) || 0 },
        water: { units: Number(src.water?.units) || 0, charge: Number(src.water?.charge) || 0 },
        netAdditional: Number(src.netAdditional) || 0,
        grandTotalBilled: Number(src.grandTotalBilled) || 0,
        closingBalance: Number(src.closingBalance) || 0,
        status: src.status || "Paid",
      };
    }
  }
  return computeBillTotals({
    baseRent: d.baseRent,
    electricityPrev: d.elecPrev,
    electricityCurrent: d.elecCurr,
    electricityRate: d.elecRate,
    electricityAdditional: d.elecAdd,
    pngPrev: d.pngPrev,
    pngCurrent: d.pngCurr,
    pngRate: d.pngRate,
    pngAdditional: d.pngAdd,
    waterPrev: d.waterPrev,
    waterCurrent: d.waterCurr,
    waterRate: d.waterRate,
    waterAdditional: d.waterAdd,
    customChargeType: d.customChargeType,
    customChargeAmount: d.customChargeAmount,
    lateFeeAmount: d.lateFeeAmount,
    carryForwardType: d.carryType,
    carryForwardAmount: d.carryAmount,
    totalAmountPaid: d.totalPaid,
  });
}

function updateCalcLiveSummaryDOM() {
  if (!state.calcDraft) return;
  const d = state.calcDraft;
  const totals = computeDraftTotals(d);
  const paidVal = Math.max(0, Number(d.totalPaid) || 0);
  const showCurrentAdvanceDue = paidVal > 0 || totals.closingBalance < 0;
  const carryOnlyVal = Math.abs(Number(d.carryAmount) || 0);
  const carrySelectEl = document.getElementById("calc-carry-type-select");
  if (carrySelectEl instanceof HTMLSelectElement) {
    const isSettledCarry = carryOnlyVal === 0;
    carrySelectEl.value = isSettledCarry ? "pending_due" : (d.carryType === "advance" ? "advance" : "pending_due");
    const pendingOpt = carrySelectEl.querySelector('option[value="pending_due"]');
    if (pendingOpt) pendingOpt.textContent = isSettledCarry ? "No Due / Advance (₹0)" : "Pending Due (+)";
    const autoCarryToneCls = isSettledCarry
      ? "border-white/15 bg-white/5 text-slate-300"
      : d.carryType === "advance"
      ? "border-sky-400/50 bg-sky-500/15 text-sky-200 font-semibold"
      : "border-amber-400/50 bg-amber-500/15 text-amber-200 font-semibold";
    carrySelectEl.className = `w-full h-10 appearance-none rounded-xl border px-3 text-sm outline-none cursor-not-allowed opacity-95 ${autoCarryToneCls}`;
  }
  const badgeEl = document.getElementById("calc-live-badge");
  if (badgeEl) {
    const flatForBadge = state.workspace.flats.find((f) => f.id === d.flatId);
    const flatBillsForBadge = flatForBadge ? state.workspace.bills.filter((b) => b.flatId === flatForBadge.id) : [];
    const mState = resolveCalcMonthState(flatForBadge, flatBillsForBadge, d.billingMonthKey, state.editingBill);
    badgeEl.textContent = mState.isReadOnlyLocked
      ? `Saved Receipt (View-Only) ₹${formatINR(totals.grandTotalBilled)}`
      : mState.isEditingSaved
      ? `Editing Receipt ₹${formatINR(totals.grandTotalBilled)}`
      : `New Month Calculation ₹${formatINR(totals.grandTotalBilled)}`;
  }
  const gtEl = document.getElementById("calc-grand-total");
  if (gtEl) gtEl.textContent = `₹${formatINR(totals.grandTotalBilled)}`;
  const netAddEl = document.getElementById("calc-net-additional");
  if (netAddEl) netAddEl.textContent = `Net Additional: ${totals.netAdditional >= 0 ? "+" : "-"}₹${formatINR(Math.abs(totals.netAdditional))}`;
  const elecUnitsEl = document.getElementById("calc-elec-units");
  if (elecUnitsEl) elecUnitsEl.textContent = `${totals.electricity.units} Units`;
  const elecChargeEl = document.getElementById("calc-elec-charge");
  if (elecChargeEl) elecChargeEl.textContent = `₹${formatINR(totals.electricity.charge)}`;
  const pngUnitsEl = document.getElementById("calc-png-units");
  if (pngUnitsEl) pngUnitsEl.textContent = `${totals.pngGas.units} Units`;
  const pngChargeEl = document.getElementById("calc-png-charge");
  if (pngChargeEl) pngChargeEl.textContent = `₹${formatINR(totals.pngGas.charge)}`;
  const waterUnitsEl = document.getElementById("calc-water-units");
  if (waterUnitsEl) waterUnitsEl.textContent = `${totals.water.units} Units`;
  const waterChargeEl = document.getElementById("calc-water-charge");
  if (waterChargeEl) waterChargeEl.textContent = `₹${formatINR(totals.water.charge)}`;
  const closingBoxEl = document.getElementById("calc-closing-box");
  if (closingBoxEl) {
    const toneCls = showCurrentAdvanceDue
      ? totals.closingBalance > 0
        ? "border-rose-400/40 bg-rose-500/15 text-rose-200"
        : totals.closingBalance < 0
        ? "border-sky-400/40 bg-sky-500/15 text-sky-200"
        : "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
      : carryOnlyVal > 0
      ? d.carryType === "advance"
        ? "border-sky-400/40 bg-sky-500/15 text-sky-200"
        : "border-amber-400/40 bg-amber-500/15 text-amber-200"
      : "border-emerald-400/40 bg-emerald-500/15 text-emerald-200";
    closingBoxEl.className = `rounded-xl border px-4 py-2.5 flex items-center justify-between text-sm font-bold font-mono tabular-nums ${toneCls}`;
  }
  const closingTextEl = document.getElementById("calc-closing-text");
  if (closingTextEl) {
    closingTextEl.textContent = showCurrentAdvanceDue
      ? totals.closingBalance > 0
        ? `Remaining Due ₹${formatINR(totals.closingBalance)}`
        : totals.closingBalance < 0
        ? `Advance ₹${formatINR(Math.abs(totals.closingBalance))}`
        : "Fully Settled (₹0)"
      : carryOnlyVal > 0
      ? `${d.carryType === "advance" ? "Advance" : "Previous Due"} ₹${formatINR(carryOnlyVal)}`
      : "Previous Adv / Due: ₹0";
  }
}

function renderInsideFlatView(property, flat) {
  const flatBills = state.workspace.bills.filter((b) => b.flatId === flat.id);
  const tabs = [
    { key: "calculation", label: "Calculation", icon: "calculator" },
    { key: "history", label: "History", icon: "history" },
    { key: "profile", label: "Profile", icon: "user-circle-2" },
    { key: "renterHistory", label: "Renter History", icon: "users" },
    { key: "graph", label: "Graph", icon: "bar-chart-3" },
  ];
  let panelHtml = "";
  if (state.flatActiveTab === "calculation") panelHtml = renderTabCalculation(property, flat, flatBills);
  else if (state.flatActiveTab === "history") panelHtml = renderTabHistory(flatBills);
  else if (state.flatActiveTab === "profile") panelHtml = renderTabProfile(property, flat);
  else if (state.flatActiveTab === "renterHistory") panelHtml = renderTabRenterHistory(property, flat);
  else if (state.flatActiveTab === "graph") panelHtml = renderTabGraph(flatBills, flat, state.workspace.renterHistory);
  return `
    <div class="kh-flat-fullscreen-page w-full min-h-screen max-w-none bg-white text-slate-900 flex flex-col" data-testid="inside-flat-view">
      <div class="kh-flat-sticky-header sticky top-0 z-30 w-full bg-white border-b border-slate-200 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2" data-testid="flat-sticky-header">
        <button type="button" data-action="back-to-flats" data-testid="back-to-flats-btn" class="kh-flat-back-btn inline-flex items-center gap-1.5 rounded-lg border border-blue-500 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-900 transition cursor-pointer shrink-0">
          ${iconHtml("arrow-left", "h-3.5 w-3.5")}
          <span>Back to Flats</span>
        </button>
        <div class="min-w-0 text-right">
          <h2 class="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight leading-tight truncate">${esc(property.name)} – ${esc(flat.flatName)}</h2>
          <p class="text-xs font-semibold leading-tight mt-0.5 truncate text-amber-400" data-testid="flat-header-renter-name">${esc(isFlatVacantForShift(flat) ? "Vacant Unit" : String(flat.renterName || "").trim() || "Vacant Unit")}</p>
        </div>
      </div>
      <div class="w-full flex-1 bg-white px-5 sm:px-8 pt-5 pb-12 space-y-5">
        <div role="tablist" aria-label="Flat Management Sections" class="flex items-center gap-2 overflow-x-auto pb-1">
          ${tabs
            .map((t) => {
              const active = state.flatActiveTab === t.key;
              return `
                <button type="button" role="tab" aria-selected="${active}" data-flat-tab="${t.key}" data-testid="flat-tab-${t.key}" class="kh-flat-section-tab shrink-0 inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition cursor-pointer ${
                  active
                    ? "border-blue-700 bg-[#007BFF] text-white shadow-sm"
                    : "border-blue-500 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-950"
                }">
                  ${iconHtml(t.icon, "h-4 w-4")}
                  <span>${t.label}</span>
                </button>`;
            })
            .join("")}
        </div>
        <div>${panelHtml}</div>
      </div>
    </div>`;
}

function renderTabCalculation(property, flat, flatBills) {
  const currentTenantSig = getCalcFlatTenantSignature(flat);
  if (
    !state.calcDraft ||
    String(state.calcDraft.flatId) !== String(flat.id) ||
    String(state.calcDraft.tenantSig || "") !== currentTenantSig ||
    (state.editingBill && String(state.calcDraft.editingBillId || "") !== String(state.editingBill.id))
  ) {
    initCalcDraft(flat, state.editingBill);
  }
  const d = state.calcDraft;
  const resolvedPrev = getResolvedFlatPrevReadings(flat, flatBills);
  const resolvedMonthPrev = getResolvedFlatPrevReadingsForMonth(flat, flatBills, d.billingMonthKey);
  const resolveDisplayPrev = (draftVal, monthFallback) => {
    if (draftVal !== "" && draftVal !== null && draftVal !== undefined && Number.isFinite(Number(draftVal))) {
      return Number(draftVal);
    }
    return Number(monthFallback) || 0;
  };
  d.elecPrev = resolveDisplayPrev(d.elecPrev, resolvedMonthPrev.elec);
  d.pngPrev = resolveDisplayPrev(d.pngPrev, resolvedMonthPrev.png);
  d.waterPrev = resolveDisplayPrev(d.waterPrev, resolvedMonthPrev.water);
  const carryInfo = getPreviousCarryForwardForFlat(flat, flatBills, d.billingMonthKey);
  const calcMonthState = resolveCalcMonthState(flat, flatBills, d.billingMonthKey, state.editingBill);
  const existingReceipt = calcMonthState.existingBill;
  const isSavedReceiptLocked = calcMonthState.isReadOnlyLocked;
  const isEditingSavedReceipt = calcMonthState.isEditingSaved;
  const isVacantFlat = getRenterProfileAccessState(flat).isVacant;
  const isVacantNewReceiptLocked = isVacantFlat && !isEditingSavedReceipt && !existingReceipt;
  const isCalcFieldsLocked = isSavedReceiptLocked || isVacantNewReceiptLocked;
  if (!existingReceipt && !state.editingBill && !d.carryAmountEdited) {
    const autoCarry = resolveAutoCarryState(carryInfo);
    d.carryType = autoCarry.carryType;
    d.carryAmount = autoCarry.carryAmount;
  }
  const totals = computeDraftTotals(d);
  const paidVal = Math.max(0, Number(d.totalPaid) || 0);
  const showCurrentAdvanceDue = paidVal > 0 || totals.closingBalance < 0;
  const carryOnlyVal = Math.abs(Number(d.carryAmount) || 0);
  const isPastReceiptLocked = isCalcFieldsLocked;
  const lockInputAttr = isCalcFieldsLocked ? "disabled readonly" : "";
  const lockDisableAttr = isCalcFieldsLocked ? "disabled" : "";
  const vacantDimCls = isVacantNewReceiptLocked ? "opacity-65" : "";
  const meters = [
    {
      key: "elec",
      title: "Electricity",
      icon: "zap",
      iconCls: "text-amber-400",
      accent: "border-amber-400/30",
      prev: d.elecPrev,
      curr: d.elecCurr,
      rate: d.elecRate,
      rateEditable: !isCalcFieldsLocked && state.calcElecRateEditable,
      add: d.elecAdd,
      photo: d.elecPhoto,
      driveLink: d.elecPhotoDriveLink || d.elecPhoto,
      lastRecorded: resolvedPrev.elec,
      editable: !isCalcFieldsLocked && state.calcElecPrevEditable,
      pendingPrev: state.calcPendingPrev.elec,
      calc: totals.electricity,
    },
    {
      key: "png",
      title: "PNG Gas",
      icon: "flame",
      iconCls: "text-orange-400",
      accent: "border-orange-400/30",
      prev: d.pngPrev,
      curr: d.pngCurr,
      rate: d.pngRate,
      rateEditable: !isCalcFieldsLocked && state.calcPngRateEditable,
      add: d.pngAdd,
      photo: d.pngPhoto,
      driveLink: d.pngPhotoDriveLink || d.pngPhoto,
      lastRecorded: resolvedPrev.png,
      editable: !isCalcFieldsLocked && state.calcPngPrevEditable,
      pendingPrev: state.calcPendingPrev.png,
      calc: totals.pngGas,
    },
    {
      key: "water",
      title: "Water",
      icon: "droplets",
      iconCls: "text-sky-400",
      accent: "border-sky-400/30",
      prev: d.waterPrev,
      curr: d.waterCurr,
      rate: d.waterRate,
      rateEditable: !isCalcFieldsLocked && state.calcWaterRateEditable,
      add: d.waterAdd,
      photo: d.waterPhoto,
      driveLink: d.waterPhotoDriveLink || d.waterPhoto,
      lastRecorded: resolvedPrev.water,
      editable: !isCalcFieldsLocked && state.calcWaterPrevEditable,
      pendingPrev: state.calcPendingPrev.water,
      calc: totals.water,
    },
  ];
  return `
    <form id="kh-calc-form" class="space-y-5" data-testid="tab-calculation" data-calc-lock-mode="${isVacantNewReceiptLocked ? "vacant_new_locked" : calcMonthState.mode}" data-vacant-new-locked="${isVacantNewReceiptLocked ? "true" : "false"}">
      ${
        isEditingSavedReceipt
          ? `<div data-testid="calc-editing-banner" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 text-sm text-amber-100">
              <span class="inline-flex items-center gap-2">${iconHtml("pencil", "h-4 w-4 shrink-0")}<span>Editing saved bill for <strong>${esc(state.editingBill.billingMonth)}</strong> (${esc(state.editingBill.flatName)}).</span></span>
              <button type="button" data-action="cancel-edit-bill" data-testid="calc-cancel-edit-btn" class="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-800 cursor-pointer transition">Cancel Edit</button>
            </div>`
          : isSavedReceiptLocked
          ? `<div data-testid="calc-saved-locked-banner" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400/40 bg-sky-500/15 px-4 py-3 text-sm text-sky-100">
              <span class="inline-flex items-center gap-2 font-medium">${iconHtml("lock", "h-4 w-4 shrink-0")}<span>Saved receipt for <strong>${esc(existingReceipt.billingMonth || formatMonthLabel(d.billingMonthKey))}</strong> is locked in view-only mode. Click <strong>Edit</strong> to unlock changes.</span></span>
              <button type="button" data-action="unlock-saved-bill-edit" data-testid="calc-unlock-edit-btn" class="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm cursor-pointer transition shrink-0">
                ${iconHtml("pencil", "h-3.5 w-3.5")}
                <span>Edit Receipt</span>
              </button>
            </div>`
          : isVacantNewReceiptLocked
          ? `<div data-testid="calc-vacant-locked-banner" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 text-sm text-amber-100">
              <span class="inline-flex items-center gap-2 font-medium">${iconHtml("lock", "h-4 w-4 shrink-0")}<span>This flat is currently <strong>Vacant</strong>. New receipts cannot be created — you can still select an old month or open <strong>History</strong> to edit and save existing receipts.</span></span>
              <button type="button" data-flat-tab="history" data-testid="calc-vacant-open-history-btn" class="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm cursor-pointer transition shrink-0">
                ${iconHtml("file-text", "h-3.5 w-3.5")}
                <span>Open History</span>
              </button>
            </div>`
          : ""
      }
      <div class="kh-calc-panel-card rounded-2xl border border-blue-500 bg-slate-950/60 backdrop-blur-xl p-5 ${vacantDimCls}" data-testid="calc-billing-card" data-vacant-locked="${isVacantNewReceiptLocked ? "true" : "false"}">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 class="text-base font-bold text-white flex items-center gap-2">
            ${iconHtml("calculator", "h-4.5 w-4.5 text-sky-400")}
            <span>Monthly Billing &amp; Smart Meter Calculator</span>
          </h3>
          <span id="calc-live-badge" class="inline-flex items-center gap-1.5 rounded-full border ${isCalcFieldsLocked ? "border-amber-400/40 bg-amber-500/15 text-amber-100" : "border-sky-400/40 bg-sky-500/20 text-sky-100"} px-3.5 py-1 text-xs font-bold font-mono tabular-nums" data-testid="live-month-calc-badge">
            ${isVacantNewReceiptLocked ? `Vacant — New Receipt Locked` : isSavedReceiptLocked ? `Saved Receipt (View-Only) ₹${formatINR(totals.grandTotalBilled)}` : isEditingSavedReceipt ? `Editing Receipt ₹${formatINR(totals.grandTotalBilled)}` : `New Month Calculation ₹${formatINR(totals.grandTotalBilled)}`}
          </span>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label class="block text-xs font-semibold text-slate-300 mb-1.5">Billing Month &amp; Year</label>
            ${(() => {
              const [istNowY, istNowM] = getISTMonthKey().split("-");
              const [rawY, rawM] = String(d.billingMonthKey || `${istNowY}-${istNowM}`).split("-");
              const selYear = /^\d{4}$/.test(rawY || "") ? Number(rawY) : Number(istNowY);
              const selMonth = /^(0[1-9]|1[0-2])$/.test(rawM || "") ? rawM : istNowM;
              const lifetimeMonths = [
                { val: "01", label: "January" },
                { val: "02", label: "February" },
                { val: "03", label: "March" },
                { val: "04", label: "April" },
                { val: "05", label: "May" },
                { val: "06", label: "June" },
                { val: "07", label: "July" },
                { val: "08", label: "August" },
                { val: "09", label: "September" },
                { val: "10", label: "October" },
                { val: "11", label: "November" },
                { val: "12", label: "December" },
              ];
              const minYr = Math.min(1950, selYear);
              const maxYr = Math.max(2150, selYear);
              const yearOpts = [];
              for (let yr = minYr; yr <= maxYr; yr++) {
                yearOpts.push(`<option value="${yr}" ${selYear === yr ? "selected" : ""} class="bg-slate-900 text-white">${yr}</option>`);
              }
              return `<div class="grid grid-cols-12 gap-2">
                <select data-calc-month-part="month" data-testid="calc-billing-month-select" aria-label="Billing Month" class="col-span-7 h-11 rounded-xl border border-white/20 bg-slate-900/80 px-3 text-sm text-white outline-none focus:border-[#007BFF]">
                  ${lifetimeMonths.map((m) => `<option value="${m.val}" ${selMonth === m.val ? "selected" : ""} class="bg-slate-900 text-white">${m.label}</option>`).join("")}
                </select>
                <select data-calc-month-part="year" data-testid="calc-billing-year-select" aria-label="Billing Year" class="col-span-5 h-11 rounded-xl border border-white/20 bg-slate-900/80 px-3 text-sm font-mono text-white outline-none focus:border-[#007BFF]">
                  ${yearOpts.join("")}
                </select>
              </div>`;
            })()}
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-300 mb-1.5">Billing Date (IST)</label>
            <input type="date" data-calc-field="billingDate" data-testid="calc-billing-date-input" value="${esc(d.billingDate)}" ${lockInputAttr} class="w-full h-11 rounded-xl border px-3.5 text-sm font-mono outline-none ${isCalcFieldsLocked ? "border-white/15 bg-white/5 text-white/90 cursor-not-allowed" : "border-white/20 bg-slate-900/80 text-white focus:border-[#007BFF]"}" />
            ${d.billingDate ? `<div class="mt-0.5 text-[10px] font-mono text-slate-400" data-testid="calc-billing-date-formatted">${esc(formatDisplayDateDDMMYYYY(d.billingDate))}</div>` : ""}
          </div>
          <div>
            <div class="flex items-center justify-between gap-2 mb-1.5">
              <label class="text-xs font-semibold text-slate-300">Base Rent (₹) ${isPastReceiptLocked ? "(Locked — Saved Receipt)" : "(This Month Only)"}</label>
              ${
                isPastReceiptLocked
                  ? `<span data-testid="base-rent-locked-badge" class="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400" title="Saved receipt is locked in view-only mode">${iconHtml("lock", "h-3 w-3")}<span>Locked</span></span>`
                  : state.calcEditingBaseRent
                  ? `<button type="button" data-action="toggle-edit-rent" data-testid="toggle-edit-rent-btn" title="Cancel Base Rent Edit" class="inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer">${iconHtml("x", "h-3 w-3")}<span>Cancel</span></button>`
                  : `<button type="button" data-action="toggle-edit-rent" data-testid="toggle-edit-rent-btn" title="Edit Base Rent (This Month Only)" class="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 hover:text-amber-200 cursor-pointer">${iconHtml("pencil", "h-3 w-3")}<span>Edit</span></button>`
              }
            </div>
            <div class="relative flex items-center">
              <input type="number" min="0" data-calc-field="baseRent" data-testid="calc-base-rent-input" value="${d.baseRent}" ${!isPastReceiptLocked && state.calcEditingBaseRent ? "" : "disabled readonly"} class="w-full h-11 rounded-xl border pl-3.5 ${!isPastReceiptLocked && state.calcEditingBaseRent ? "pr-12 border-amber-400/60 bg-slate-900 text-white" : "pr-3.5 border-white/15 bg-white/5 text-white/90 cursor-not-allowed"} text-sm font-mono tabular-nums outline-none" />
              ${
                !isPastReceiptLocked && state.calcEditingBaseRent
                  ? `<button type="button" data-action="save-edit-rent" data-testid="save-base-rent-btn" title="Save Base Rent" aria-label="Save Base Rent" class="absolute right-1.5 top-1.5 bottom-1.5 w-8 inline-flex items-center justify-center rounded-lg bg-[#007BFF] hover:bg-blue-600 text-white cursor-pointer transition">${iconHtml("save", "h-4 w-4")}</button>`
                  : ""
              }
            </div>
          </div>
        </div>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        ${meters
          .map(
            (m) => `
            <div class="rounded-2xl border ${m.accent} bg-slate-950/60 backdrop-blur-xl p-4 space-y-3 ${vacantDimCls}" data-testid="calc-meter-card-${m.key}" data-vacant-locked="${isVacantNewReceiptLocked ? "true" : "false"}">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2 font-bold text-white text-sm">
                  ${iconHtml(m.icon, `h-4.5 w-4.5 ${m.iconCls}`)}
                  <span>${m.title}</span>
                </div>
                <div class="text-right font-mono tabular-nums">
                  <div id="calc-${m.key}-units" class="text-xs text-slate-300">${m.calc.units} Units</div>
                  <div id="calc-${m.key}-charge" class="text-sm font-bold text-amber-300">₹${formatINR(m.calc.charge)}</div>
                </div>
              </div>
              <div class="grid grid-cols-2 gap-2.5">
                <div>
                  <div class="flex items-center justify-between mb-1">
                    <label class="text-[11px] text-slate-300">Prev Reading</label>
                    ${
                      isCalcFieldsLocked
                        ? `<span data-testid="prev-locked-badge-${m.key}" class="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-400" title="${isVacantNewReceiptLocked ? "Flat is vacant — new receipts are locked" : "Saved receipt is locked in view-only mode"}">${iconHtml("lock", "h-2.5 w-2.5")}</span>`
                        : `<button type="button" data-toggle-prev="${m.key}" data-testid="edit-prev-btn-${m.key}" class="text-[11px] text-amber-300 hover:text-amber-200 inline-flex items-center gap-0.5 cursor-pointer" title="${m.editable ? "Cancel editing Previous Reading" : "Edit Previous Reading (Selected Month Only)"}">${iconHtml(m.editable ? "x" : "pencil", "h-3 w-3")}</button>`
                    }
                  </div>
                  <div class="relative flex items-center">
                    <input type="number" data-prev-input="${m.key}" data-testid="prev-reading-input-${m.key}" value="${m.editable ? m.pendingPrev : m.prev}" ${m.editable ? "" : 'disabled readonly tabindex="-1" aria-readonly="true"'} class="w-full h-9 rounded-lg border pl-2.5 ${m.editable ? "pr-10 border-amber-500 bg-white text-slate-900 ring-1 ring-amber-400/50" : "pr-2.5 border-white/15 bg-white/5 text-white/85 cursor-not-allowed"} text-sm font-mono tabular-nums outline-none transition" />
                    ${
                      m.editable
                        ? `<button type="button" data-save-prev="${m.key}" data-testid="save-prev-btn-${m.key}" title="Save ${esc(m.title)} Prev Reading" aria-label="Save ${esc(m.title)} Prev Reading" class="absolute right-1 top-1 bottom-1 w-7 inline-flex items-center justify-center rounded-md bg-[#007BFF] hover:bg-blue-600 text-white cursor-pointer transition">${iconHtml("save", "h-3.5 w-3.5")}</button>`
                        : ""
                    }
                  </div>
                </div>
                <div>
                  <label class="block text-[11px] text-slate-300 mb-1">Current Reading</label>
                  <input type="number" data-calc-field="${m.key}Curr" data-testid="calc-curr-input-${m.key}" value="${m.curr}" ${lockInputAttr} class="w-full h-9 rounded-lg border px-2.5 text-sm font-mono tabular-nums outline-none ${isCalcFieldsLocked ? "border-white/15 bg-white/5 text-white/90 cursor-not-allowed" : "border-white/25 bg-slate-900/90 text-white focus:border-[#007BFF]"}" />
                </div>
                <div>
                  <div class="flex items-center justify-between gap-1 mb-1">
                    <label class="text-[11px] text-slate-300">Rate / Unit (₹)</label>
                    ${
                      isPastReceiptLocked
                        ? `<span data-testid="rate-locked-badge-${m.key}" class="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-400" title="Saved receipt is locked in view-only mode">${iconHtml("lock", "h-2.5 w-2.5")}</span>`
                        : `<button type="button" data-toggle-rate="${m.key}" data-testid="edit-rate-btn-${m.key}" title="${m.rateEditable ? "Cancel Rate Edit" : `Edit ${esc(m.title)} Rate (This Month Only)`}" class="text-[11px] ${m.rateEditable ? "text-slate-300 hover:text-white" : "text-amber-300 hover:text-amber-200"} inline-flex items-center gap-0.5 cursor-pointer">${iconHtml(m.rateEditable ? "x" : "pencil", "h-3 w-3")}</button>`
                    }
                  </div>
                  <div class="relative flex items-center">
                    <input type="number" min="0" step="any" data-calc-field="${m.key}Rate" data-testid="calc-rate-input-${m.key}" value="${m.rate}" ${!isPastReceiptLocked && m.rateEditable ? "" : "disabled readonly"} class="w-full h-9 rounded-lg border pl-2.5 ${!isPastReceiptLocked && m.rateEditable ? "pr-10 border-amber-400/60 bg-slate-900 text-white" : "pr-2.5 border-white/15 bg-white/5 text-white/90 cursor-not-allowed"} text-sm font-mono tabular-nums outline-none transition" />
                    ${
                      !isPastReceiptLocked && m.rateEditable
                        ? `<button type="button" data-save-rate="${m.key}" data-testid="save-rate-btn-${m.key}" title="Save ${esc(m.title)} Rate" aria-label="Save ${esc(m.title)} Rate" class="absolute right-1 top-1 bottom-1 w-7 inline-flex items-center justify-center rounded-md bg-[#007BFF] hover:bg-blue-600 text-white cursor-pointer transition">${iconHtml("save", "h-3.5 w-3.5")}</button>`
                        : ""
                    }
                  </div>
                </div>
                <div>
                  <label class="block text-[11px] text-slate-300 mb-1">Additional Charge (₹)</label>
                  <input type="number" data-calc-field="${m.key}Add" data-testid="calc-add-input-${m.key}" value="${m.add}" ${lockInputAttr} class="w-full h-9 rounded-lg border px-2.5 text-sm font-mono tabular-nums outline-none ${isCalcFieldsLocked ? "border-white/15 bg-white/5 text-white/90 cursor-not-allowed" : "border-white/20 bg-slate-900/80 text-white focus:border-[#007BFF]"}" />
                </div>
              </div>
              <div class="flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
                ${iconHtml("check-circle-2", "h-3.5 w-3.5 shrink-0")}
                <span>${m.lastRecorded > 0 ? `Last recorded flat meter: ${m.lastRecorded} (${esc(flat.lastReadingMonth || "Saved")})` : `Flat meter reading record (${esc(flat.lastReadingMonth || "New")})`}</span>
              </div>
              <div class="pt-1 flex flex-wrap items-center justify-between gap-2">
                <label class="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-white transition ${isCalcFieldsLocked || d.uploadingSlot === m.key || d.deletingSlot === m.key ? "opacity-50 pointer-events-none cursor-not-allowed" : "cursor-pointer"}">
                  ${iconHtml(d.uploadingSlot === m.key ? "loader-2" : "camera", `h-3.5 w-3.5 ${d.uploadingSlot === m.key ? "animate-spin" : ""}`)}
                  <span>${d.uploadingSlot === m.key ? "Uploading..." : m.photo ? "Replace" : "Sub-Meter Photo/Proof"}</span>
                  <input type="file" accept="image/*" class="hidden" data-meter-upload="${m.key}" ${isCalcFieldsLocked || d.uploadingSlot === m.key || d.deletingSlot === m.key ? "disabled" : ""} />
                </label>
                ${(() => {
                  const displayMeterPhoto = m.photo ? (resolveRenterAvatarUrl(m.photo) || m.photo) : "";
                  if (!displayMeterPhoto) return "";
                  const isDeletingThis = d.deletingSlot === m.key;
                  return `<div class="flex flex-wrap items-center gap-1.5" data-testid="meter-photo-actions-${m.key}">
                    <button type="button" data-zoom-url="${esc(displayMeterPhoto)}" data-zoom-title="${esc(m.title)} Sub-Meter Photo" data-testid="meter-zoom-thumb-${m.key}" title="Click Photo to Zoom" class="relative h-9 w-12 shrink-0 rounded-md overflow-hidden border border-white/30 group cursor-pointer">
                      <img src="${esc(displayMeterPhoto)}" alt="${m.title} meter proof" data-testid="meter-photo-preview-${m.key}" class="h-full w-full object-cover" />
                      <span class="absolute inset-0 bg-slate-950/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">${iconHtml("zoom-in", "h-3.5 w-3.5 text-white")}</span>
                    </button>
                    <button type="button" data-zoom-url="${esc(displayMeterPhoto)}" data-zoom-title="${esc(m.title)} Sub-Meter Photo" data-testid="meter-zoom-btn-${m.key}" title="Photo to Zoom" class="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/20 hover:bg-sky-500/30 px-2 py-1 text-[11px] font-semibold text-sky-100 cursor-pointer transition whitespace-nowrap">
                      ${iconHtml("zoom-in", "h-3 w-3")}
                      <span>Zoom</span>
                    </button>
                    ${
                      isCalcFieldsLocked
                        ? ""
                        : `<button type="button" data-calc-photo-delete="${m.key}" data-testid="meter-photo-delete-${m.key}" ${isDeletingThis ? "disabled" : ""} title="Delete Photo Permanently" class="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 hover:bg-rose-500/30 px-2 py-1 text-[11px] font-semibold text-rose-200 cursor-pointer transition whitespace-nowrap disabled:opacity-60">
                            ${iconHtml(isDeletingThis ? "loader-2" : "trash-2", `h-3 w-3 ${isDeletingThis ? "animate-spin" : ""}`)}
                            <span>${isDeletingThis ? "Deleting..." : "Delete Photo"}</span>
                          </button>`
                    }
                  </div>`;
                })()}
              </div>
            </div>`
          )
          .join("")}
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="kh-calc-panel-card rounded-2xl border border-blue-500 bg-slate-950/60 backdrop-blur-xl p-5 space-y-3.5 ${vacantDimCls}" data-testid="calc-additional-card" data-vacant-locked="${isVacantNewReceiptLocked ? "true" : "false"}">
          <div class="flex items-center justify-between gap-2">
            <h4 class="text-sm font-bold text-white">Additional Charge &amp; Late Fee Calculator</h4>
            <button type="button" data-action="auto-late-fee" data-testid="calc-auto-late-fee-btn" ${lockDisableAttr} class="rounded-lg border border-amber-400/40 bg-amber-500/20 hover:bg-amber-500/30 px-2.5 py-1 text-xs font-semibold text-amber-200 transition ${isCalcFieldsLocked ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}">Auto Late Fee Calculator</button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-[11px] text-slate-300 mb-1">Custom Charge Name</label>
              <input type="text" data-calc-field="customChargeName" data-testid="calc-custom-charge-name-input" value="${esc(d.customChargeName)}" ${lockInputAttr} placeholder="e.g. Parking / Maintenance" class="w-full h-10 rounded-xl border px-3 text-sm outline-none ${isCalcFieldsLocked ? "border-white/15 bg-white/5 text-white/90 cursor-not-allowed" : "border-white/20 bg-slate-900/80 text-white focus:border-[#007BFF]"}" />
            </div>
            <div>
              <label class="block text-[11px] text-slate-300 mb-1">Add / Discount</label>
              <select data-calc-field="customChargeType" data-testid="calc-custom-charge-type-select" ${lockDisableAttr} class="w-full h-10 rounded-xl border px-3 text-sm outline-none ${isCalcFieldsLocked ? "border-white/15 bg-white/5 text-white/90 cursor-not-allowed" : "border-white/20 bg-slate-900/80 text-white focus:border-[#007BFF]"}">
                <option value="add" ${d.customChargeType === "add" ? "selected" : ""} class="bg-slate-900">(+) Add</option>
                <option value="discount" ${d.customChargeType === "discount" ? "selected" : ""} class="bg-slate-900">(-) Discount</option>
              </select>
            </div>
            <div>
              <label class="block text-[11px] text-slate-300 mb-1">Amount (₹)</label>
              <input type="number" min="0" data-calc-field="customChargeAmount" data-testid="calc-custom-charge-amount-input" value="${d.customChargeAmount}" ${lockInputAttr} class="w-full h-10 rounded-xl border px-3 text-sm font-mono tabular-nums outline-none ${isCalcFieldsLocked ? "border-white/15 bg-white/5 text-white/90 cursor-not-allowed" : "border-white/20 bg-slate-900/80 text-white focus:border-[#007BFF]"}" />
            </div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/10 text-xs">
            <div class="flex items-center gap-2">
              <span class="text-slate-300">Late Fee (₹):</span>
              <input type="number" min="0" data-calc-field="lateFeeAmount" data-testid="calc-late-fee-input" value="${d.lateFeeAmount}" ${lockInputAttr} class="w-24 h-8 rounded-lg border px-2 text-xs font-mono ${isCalcFieldsLocked ? "border-white/15 bg-white/5 text-white/90 cursor-not-allowed" : "border-white/20 bg-slate-900 text-white"}" />
            </div>
            <div id="calc-net-additional" class="font-mono tabular-nums text-sm font-bold text-sky-300">
              Net Additional: ${totals.netAdditional >= 0 ? "+" : "-"}₹${formatINR(Math.abs(totals.netAdditional))}
            </div>
          </div>
        </div>
        <div class="kh-calc-panel-card rounded-2xl border border-blue-500 bg-slate-950/60 backdrop-blur-xl p-5 space-y-3.5 ${vacantDimCls}" data-testid="calc-carry-card" data-vacant-locked="${isVacantNewReceiptLocked ? "true" : "false"}">
          <div class="flex items-center justify-between gap-2">
            <h4 class="text-sm font-bold text-white">Previous Carry Month Forward / Advance Due</h4>
            <span class="rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">Applied to Total</span>
          </div>
          ${(() => {
            const carryAbs = Math.abs(Number(d.carryAmount) || 0);
            const isSettledCarry = carryAbs === 0;
            const autoCarryToneCls = isSettledCarry
              ? "border-white/15 bg-white/5 text-slate-300"
              : d.carryType === "advance"
              ? "border-sky-400/50 bg-sky-500/15 text-sky-200 font-semibold"
              : "border-amber-400/50 bg-amber-500/15 text-amber-200 font-semibold";
            return `
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div class="h-5 flex items-center justify-between mb-1">
                    <label for="calc-carry-type-select" class="block text-[11px] text-slate-300 leading-none">Carry Type</label>
                    <span class="rounded bg-sky-500/20 border border-sky-400/30 px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none tracking-wider text-sky-200">Auto</span>
                  </div>
                  <select id="calc-carry-type-select" data-calc-field="carryType" data-testid="calc-carry-type-select" disabled aria-readonly="true" title="Automatically selected from previous month balance (Due or Advance)" class="w-full h-10 appearance-none rounded-xl border px-3 text-sm outline-none cursor-not-allowed opacity-95 ${autoCarryToneCls}">
                    <option value="pending_due" ${d.carryType !== "advance" ? "selected" : ""} class="bg-slate-900">${isSettledCarry ? "No Due / Advance (₹0)" : "Pending Due (+)"}</option>
                    <option value="advance" ${d.carryType === "advance" ? "selected" : ""} class="bg-slate-900">Advance (-)</option>
                  </select>
                </div>
                <div>
                  <label for="calc-carry-amount-input" class="h-5 flex items-center text-[11px] text-slate-300 mb-1 leading-none">Carry Amount (₹)</label>
                  <input id="calc-carry-amount-input" type="number" step="any" inputmode="decimal" autocomplete="off" placeholder="0" data-calc-field="carryAmount" data-testid="calc-carry-amount-input" value="${esc(d.carryAmount === undefined || d.carryAmount === null ? "" : String(d.carryAmount))}" readonly aria-readonly="true" title="Automatically filled from previous month balance (read-only)" class="w-full h-10 rounded-xl border px-3 text-sm font-mono tabular-nums outline-none border-white/15 bg-white/5 text-white/90 cursor-not-allowed" />
                </div>
              </div>`;
          })()}
          <p id="calc-carry-note" class="text-xs text-slate-300">
            ${
              existingReceipt
                ? `Loaded saved carry-forward for ${esc(existingReceipt.billingMonth || formatMonthLabel(d.billingMonthKey))} (${d.carryType === "advance" ? "Advance" : "Due"} ₹${formatINR(Math.abs(Number(d.carryAmount) || 0))}).`
                : carryInfo.reason === "vacant_or_left"
                ? "Tenant status is Left / Vacant — carry-forward balance reset to ₹0."
                : carryInfo.reason === "shifted_carry_forward"
                ? `Carried forward from ${esc(carryInfo.sourceFlatName || "previous flat")} (${carryInfo.carryType === "advance" ? "Advance" : "Pending Due"} ₹${formatINR(carryInfo.carryAmount)}).`
                : carryInfo.sourceBill
                ? carryInfo.carryAmount > 0
                  ? `Auto-filled from ${esc(carryInfo.sourceBill.billingMonth)} (${carryInfo.carryType === "advance" ? "Advance" : "Due"} ₹${formatINR(carryInfo.carryAmount)}).`
                  : `Previous month (${esc(carryInfo.sourceBill.billingMonth)}) is settled (₹0).`
                : `No previous month Advance / Due balance before ${esc(formatMonthLabel(d.billingMonthKey))}.`
            }
          </p>
        </div>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="kh-calc-panel-card rounded-2xl border border-blue-500 bg-slate-950/60 backdrop-blur-xl p-5 space-y-3.5 ${vacantDimCls}" data-testid="calc-payment-card" data-vacant-locked="${isVacantNewReceiptLocked ? "true" : "false"}">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h4 class="text-sm font-bold text-white">Total Amount Paid, Split Installments &amp; Payment Proof</h4>
            <button type="button" data-action="open-split-modal" data-testid="calc-open-split-btn" ${lockDisableAttr} class="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/20 hover:bg-sky-500/30 px-2.5 py-1 text-xs font-semibold text-sky-200 transition ${isCalcFieldsLocked ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}">
              ${iconHtml("split", "h-3.5 w-3.5")}
              <span>Split / Partial Installments (${d.installments.length})</span>
            </button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-[11px] text-slate-300 mb-1">Total Amount Paid (₹)</label>
              <input type="number" min="0" data-calc-field="totalPaid" data-testid="calc-total-paid-input" value="${d.totalPaid}" ${lockInputAttr} class="w-full h-10 rounded-xl border px-3 text-sm font-mono tabular-nums outline-none ${isCalcFieldsLocked ? "border-white/15 bg-white/5 text-white/90 cursor-not-allowed" : "border-white/20 bg-slate-900/80 text-white focus:border-[#007BFF]"}" />
            </div>
            <div>
              <label class="block text-[11px] text-slate-300 mb-1">Payment Date (IST)</label>
              <input type="date" data-calc-field="paymentDate" data-testid="calc-payment-date-input" value="${esc(d.paymentDate || "")}" ${lockInputAttr} class="w-full h-10 rounded-xl border px-3 text-sm font-mono outline-none ${isCalcFieldsLocked ? "border-white/15 bg-white/5 text-white/90 cursor-not-allowed" : "border-white/20 bg-slate-900/80 text-white focus:border-[#007BFF]"}" />
              ${d.paymentDate ? `<div class="mt-0.5 text-[10px] font-mono text-slate-400" data-testid="calc-payment-date-formatted">${esc(formatDisplayDateDDMMYYYY(d.paymentDate))}</div>` : ""}
            </div>
            <div>
              <label class="block text-[11px] text-slate-300 mb-1">Payment Mode</label>
              <select data-calc-field="paymentMode" data-testid="calc-payment-mode-select" ${lockDisableAttr} class="w-full h-10 rounded-xl border px-3 text-sm outline-none ${isCalcFieldsLocked ? "border-white/15 bg-white/5 text-white/90 cursor-not-allowed" : "border-white/20 bg-slate-900/80 text-white focus:border-[#007BFF]"}">
                <option value="" ${!d.paymentMode ? "selected" : ""} class="bg-slate-900">Select Payment Mode</option>
                ${["UPI", "Cash", "Bank", "Split"].map((m) => `<option value="${m}" ${d.paymentMode === m ? "selected" : ""} class="bg-slate-900">${m}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5">
            <label class="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-white transition ${isCalcFieldsLocked || d.uploadingSlot === "paymentProof" || d.deletingSlot === "paymentProof" ? "opacity-50 pointer-events-none cursor-not-allowed" : "cursor-pointer"}">
              ${iconHtml(d.uploadingSlot === "paymentProof" ? "loader-2" : "upload", `h-3.5 w-3.5 ${d.uploadingSlot === "paymentProof" ? "animate-spin" : ""}`)}
              <span>${d.uploadingSlot === "paymentProof" ? "Uploading Payment Proof..." : d.paymentProofUrl ? "Replace Proof" : "Upload Payment Proof"}</span>
              <input type="file" accept="image/*" class="hidden" data-payment-proof-upload="true" data-testid="payment-proof-upload-input" ${isCalcFieldsLocked || d.uploadingSlot === "paymentProof" || d.deletingSlot === "paymentProof" ? "disabled" : ""} />
            </label>
            ${(() => {
              const displayProofPhoto = d.paymentProofUrl ? (resolveRenterAvatarUrl(d.paymentProofUrl) || d.paymentProofUrl) : "";
              if (!displayProofPhoto) return `<span class="text-[11px] text-slate-400">No proof uploaded</span>`;
              const isDeletingProof = d.deletingSlot === "paymentProof";
              return `<div class="flex flex-wrap items-center gap-2" data-testid="payment-proof-actions">
                <button type="button" data-zoom-url="${esc(displayProofPhoto)}" data-zoom-title="Payment Proof" data-testid="payment-proof-zoom-thumb" title="Click Photo to Zoom" class="relative h-9 w-12 shrink-0 rounded-md overflow-hidden border border-white/30 group cursor-pointer">
                  <img src="${esc(displayProofPhoto)}" alt="Payment proof" data-testid="payment-proof-preview" class="h-full w-full object-cover" />
                  <span class="absolute inset-0 bg-slate-950/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">${iconHtml("zoom-in", "h-3.5 w-3.5 text-white")}</span>
                </button>
                <button type="button" data-zoom-url="${esc(displayProofPhoto)}" data-zoom-title="Payment Proof" data-testid="payment-proof-zoom-btn" title="Photo to Zoom" class="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/20 hover:bg-sky-500/30 px-2.5 py-1 text-[11px] font-semibold text-sky-100 cursor-pointer transition whitespace-nowrap">
                  ${iconHtml("zoom-in", "h-3 w-3")}
                  <span>Zoom</span>
                </button>
                ${
                  isCalcFieldsLocked
                    ? ""
                    : `<button type="button" data-calc-photo-delete="paymentProof" data-testid="payment-proof-delete-btn" ${isDeletingProof ? "disabled" : ""} title="Delete Photo Permanently" class="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 hover:bg-rose-500/30 px-2.5 py-1 text-[11px] font-semibold text-rose-200 cursor-pointer transition whitespace-nowrap disabled:opacity-60">
                        ${iconHtml(isDeletingProof ? "loader-2" : "trash-2", `h-3 w-3 ${isDeletingProof ? "animate-spin" : ""}`)}
                        <span>${isDeletingProof ? "Deleting..." : "Delete Photo"}</span>
                      </button>`
                }
              </div>`;
            })()}
          </div>
          <div id="calc-closing-box" class="rounded-xl border px-4 py-2.5 flex items-center justify-between text-sm font-bold font-mono tabular-nums ${
            showCurrentAdvanceDue
              ? totals.closingBalance > 0
                ? "border-rose-400/40 bg-rose-500/15 text-rose-200"
                : totals.closingBalance < 0
                ? "border-sky-400/40 bg-sky-500/15 text-sky-200"
                : "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
              : carryOnlyVal > 0
              ? d.carryType === "advance"
                ? "border-sky-400/40 bg-sky-500/15 text-sky-200"
                : "border-amber-400/40 bg-amber-500/15 text-amber-200"
              : "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
          }">
            <span class="font-sans text-xs uppercase tracking-wider">Previous Adv / Due</span>
            <span id="calc-closing-text" data-testid="calc-closing-text">${
              showCurrentAdvanceDue
                ? totals.closingBalance > 0
                  ? `Remaining Due ₹${formatINR(totals.closingBalance)}`
                  : totals.closingBalance < 0
                  ? `Advance ₹${formatINR(Math.abs(totals.closingBalance))}`
                  : "Fully Settled (₹0)"
                : carryOnlyVal > 0
                ? `${d.carryType === "advance" ? "Advance" : "Previous Due"} ₹${formatINR(carryOnlyVal)}`
                : "Previous Adv / Due: ₹0"
            }</span>
          </div>
        </div>
        <div class="kh-calc-grand-card rounded-2xl border border-blue-500 bg-slate-50 p-5 flex flex-col justify-between gap-4 ${vacantDimCls}" data-testid="calc-grand-card" data-vacant-locked="${isVacantNewReceiptLocked ? "true" : "false"}">
          <div class="flex items-start justify-between gap-3">
            <div>
              <div class="text-xs font-bold uppercase tracking-wider text-sky-700">Grand Total Billed (Includes Carry-Forward)</div>
              <div id="calc-grand-total" class="mt-1 text-3xl sm:text-4xl font-extrabold font-mono tabular-nums text-slate-900" data-testid="grand-total-billed">₹${formatINR(totals.grandTotalBilled)}</div>
            </div>
            ${iconHtml("receipt", "h-8 w-8 text-amber-600 shrink-0")}
          </div>
          <div>
            <label class="block text-[11px] font-semibold text-slate-700 mb-1">Important Notes</label>
            <textarea rows="2" data-calc-field="notes" data-testid="calc-notes-input" ${lockInputAttr} placeholder="${isVacantNewReceiptLocked ? "Vacant — open History to edit old receipts" : "Add billing remarks, meter notes, or payment promises..."}" class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none ${isCalcFieldsLocked ? "opacity-65 cursor-not-allowed" : "focus:border-[#007BFF]"}">${esc(d.notes)}</textarea>
          </div>
          ${
            isVacantNewReceiptLocked
              ? `<button type="submit" disabled data-testid="save-generate-bill-btn" class="w-full h-12 rounded-xl border border-slate-300 bg-slate-200 font-bold text-sm text-slate-600 transition flex items-center justify-center gap-2 cursor-not-allowed">
                  ${iconHtml("lock", "h-4.5 w-4.5")}
                  <span>New Receipt Locked (Vacant Flat)</span>
                </button>`
              : isSavedReceiptLocked
              ? `<div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <button type="submit" disabled data-testid="save-generate-bill-btn" class="flex-1 h-12 rounded-xl font-bold text-sm transition flex items-center justify-center gap-2 cursor-not-allowed">
                    ${iconHtml("lock", "h-4.5 w-4.5")}
                    <span>Saved Receipt Locked</span>
                  </button>
                  <button type="button" data-action="unlock-saved-bill-edit" data-testid="calc-unlock-edit-bottom-btn" class="sm:w-auto px-5 h-12 rounded-xl bg-amber-600 hover:bg-amber-700 font-bold text-sm text-white shadow-sm transition flex items-center justify-center gap-2 cursor-pointer shrink-0">
                    ${iconHtml("pencil", "h-4 w-4")}
                    <span>Edit Receipt</span>
                  </button>
                </div>`
              : `<button type="submit" data-testid="save-generate-bill-btn" class="w-full h-12 rounded-xl font-bold text-sm text-white shadow-sm hover:brightness-105 transition flex items-center justify-center gap-2 cursor-pointer" style="background:linear-gradient(90deg,#007BFF,#2563eb)">
                  ${iconHtml("save", "h-4.5 w-4.5")}
                  <span>${isEditingSavedReceipt ? "Update & Regenerate Bill" : "Save & Generate Bill"}</span>
                </button>`
          }
        </div>
      </div>
      ${
        state.calcSplitModalOpen
          ? `<div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
              <div class="w-full max-w-lg rounded-2xl border border-white/20 bg-slate-900 p-5 text-white shadow-2xl space-y-4">
                <div class="flex items-center justify-between border-b border-white/15 pb-3">
                  <h4 class="text-base font-bold">Split / Partial Installments Tracker</h4>
                  <button type="button" data-action="close-split-modal" class="p-1.5 rounded-full bg-white/10 hover:bg-white/20 cursor-pointer">${iconHtml("x", "h-4 w-4")}</button>
                </div>
                <div class="grid grid-cols-2 gap-2.5">
                  <input id="kh-inst-amt" type="number" placeholder="Amount (₹)" class="h-10 rounded-xl border border-white/20 bg-slate-950 px-3 text-sm font-mono text-white" />
                  <select id="kh-inst-mode" class="h-10 rounded-xl border border-white/20 bg-slate-950 px-3 text-sm text-white">
                    <option value="UPI">UPI</option><option value="Cash">Cash</option><option value="Bank">Bank</option>
                  </select>
                  <input id="kh-inst-date" type="date" value="${esc(d.paymentDate)}" class="h-10 rounded-xl border border-white/20 bg-slate-950 px-3 text-sm font-mono text-white" />
                  <input id="kh-inst-note" type="text" placeholder="Reference / Note" class="h-10 rounded-xl border border-white/20 bg-slate-950 px-3 text-sm text-white" />
                </div>
                <button type="button" data-action="add-installment" class="w-full h-10 rounded-xl bg-sky-600 hover:bg-sky-500 text-sm font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer">${iconHtml("plus", "h-4 w-4")}<span>Add Installment</span></button>
                <div class="max-h-48 overflow-y-auto space-y-2">
                  ${
                    d.installments
                      .map(
                        (inst) => `
                        <div class="flex items-center justify-between rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs">
                          <div>
                            <div class="font-bold font-mono text-emerald-300">₹${formatINR(inst.amount)} · ${esc(inst.mode)}</div>
                            <div class="text-slate-300">${esc(formatDisplayDateDDMMYYYY(inst.date) || inst.date)} — ${esc(inst.note)}</div>
                          </div>
                          <button type="button" data-remove-inst="${esc(inst.id)}" class="p-1.5 text-rose-300 hover:bg-rose-500/20 rounded-lg cursor-pointer">${iconHtml("trash-2", "h-3.5 w-3.5")}</button>
                        </div>`
                      )
                      .join("") || `<p class="text-center text-xs text-slate-400 py-3">No partial installments logged yet.</p>`
                  }
                </div>
                <div class="flex justify-between items-center pt-2 border-t border-white/15 text-sm font-bold font-mono">
                  <span>Installments Total: ₹${formatINR(sumSplitInstallments(d.installments))}</span>
                  <button type="button" data-action="close-split-modal" class="rounded-lg bg-white/15 hover:bg-white/25 px-3.5 py-1.5 text-xs font-sans font-semibold cursor-pointer">Done</button>
                </div>
              </div>
            </div>`
          : ""
      }
    </form>`;
}

function formatCleanUtilityNum(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return "0";
  const rounded = Math.round(n * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function formatUtilityCellLines(meter) {
  const m = meter || {};
  const prev = Number(m.prevReading);
  const curr = Number(m.currentReading);
  const safePrev = Number.isFinite(prev) ? prev : 0;
  const safeCurr = Number.isFinite(curr) ? curr : 0;
  const rawUnits = m.units !== undefined && m.units !== null && m.units !== "" ? Number(m.units) : NaN;
  const safeUnits = Number.isFinite(rawUnits) ? Math.max(0, rawUnits) : Math.max(0, safeCurr - safePrev);
  const rate = Number(m.ratePerUnit);
  const safeRate = Number.isFinite(rate) ? rate : 0;
  const addl = Number(m.additionalCharge);
  const safeAddl = Number.isFinite(addl) && addl > 0 ? addl : 0;
  const rawCharge = m.charge !== undefined && m.charge !== null && m.charge !== "" ? Number(m.charge) : NaN;
  const safeTotal = Number.isFinite(rawCharge) ? rawCharge : Math.round((safeUnits * safeRate + safeAddl) * 100) / 100;
  return {
    readingLine: `Prev: ${formatCleanUtilityNum(safePrev)} | Curr: ${formatCleanUtilityNum(safeCurr)}`,
    consumedLine: `Consumed: ${formatCleanUtilityNum(safeUnits)}U (₹${formatCleanUtilityNum(safeRate)}/U)`,
    addlChargeLine: safeAddl > 0 ? `Addl Charge: +₹${formatINR(safeAddl)}` : null,
    totalLine: `Total: ₹${formatINR(safeTotal)}`,
  };
}

function buildHistoryImageDownloadName(bill, slot) {
  const flatPart = String(bill?.flatName || "Flat")
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const monthPart = String(bill?.billingMonthKey || bill?.billingMonth || "Month")
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const tag = HISTORY_IMAGE_SLOT_FILE_TAGS[slot] || "Image";
  return `${flatPart || "Flat"}_${monthPart || "Month"}_${tag}`;
}

function resolveBillCellImage(bill, slot) {
  const slotLabel = HISTORY_IMAGE_SLOT_LABELS[slot] || "Uploaded Image";
  const downloadName = buildHistoryImageDownloadName(bill, slot);
  if (!bill) {
    return { hasImage: false, slot, slotLabel, rawUrl: "", driveLink: "", displayUrl: "", downloadName };
  }
  let rawUrl = "";
  let driveLink = "";
  if (slot === "paid") {
    rawUrl = String(bill.paymentProofUrl || "").trim();
    driveLink = String(bill.paymentProofDriveLink || "").trim();
  } else {
    const meter = slot === "electricity" ? bill.electricity : slot === "gas" ? bill.pngGas : bill.water;
    rawUrl = String(meter?.photoUrl || "").trim();
    driveLink = String(meter?.driveLink || "").trim();
  }
  const candidate = rawUrl || driveLink;
  const displayUrl = resolveRenterAvatarUrl(candidate);
  const hasImage = Boolean(displayUrl);
  return {
    hasImage,
    slot,
    slotLabel,
    rawUrl: hasImage ? rawUrl || driveLink : "",
    driveLink: hasImage ? driveLink || rawUrl : "",
    displayUrl,
    downloadName,
  };
}

function clearBillSlotImage(bill, slot) {
  const next = { ...bill };
  if (slot === "paid") {
    next.paymentProofUrl = "";
    next.paymentProofDriveLink = "";
    return next;
  }
  const meterKey = slot === "electricity" ? "electricity" : slot === "gas" ? "pngGas" : "water";
  next[meterKey] = {
    ...(bill[meterKey] || {}),
    photoUrl: "",
    driveLink: "",
  };
  return next;
}

function renderHistoryCellImageIconButton(bill, slot) {
  const img = resolveBillCellImage(bill, slot);
  if (!img.hasImage) return "";
  const monthCtx = bill?.billingMonth || bill?.billingMonthKey || "";
  const ariaLabel = monthCtx ? `View ${img.slotLabel} (${monthCtx})` : `View ${img.slotLabel}`;
  return `<button type="button" data-history-img-bill="${esc(bill.id)}" data-history-img-slot="${esc(slot)}" data-testid="history-cell-img-btn-${esc(bill.id)}-${esc(slot)}" aria-label="${esc(ariaLabel)}" title="View ${esc(img.slotLabel)}" class="kh-history-img-btn shrink-0 inline-flex items-center justify-center cursor-pointer transition">${iconHtml("image", "h-3.5 w-3.5")}</button>`;
}

function renderHistoryMeterBreakdownCell(meter, meterKey, bill = null) {
  const lines = formatUtilityCellLines(meter);
  const imgBtn = bill ? renderHistoryCellImageIconButton(bill, meterKey) : "";
  const stackHtml = `
    <div class="kh-meter-cell-stack" data-testid="history-meter-cell-${esc(meterKey)}">
      <span class="kh-meter-line kh-meter-line-primary" data-testid="meter-line-reading">${esc(lines.readingLine)}</span>
      <span class="kh-meter-line kh-meter-line-primary kh-meter-line-sub" data-testid="meter-line-consumed">${esc(lines.consumedLine)}</span>
      ${lines.addlChargeLine ? `<span class="kh-meter-line kh-meter-line-addl" data-testid="meter-line-addl">${esc(lines.addlChargeLine)}</span>` : ""}
      <span class="kh-meter-line kh-meter-line-total" data-testid="meter-line-total">${esc(lines.totalLine)}</span>
    </div>`;
  if (!imgBtn) return stackHtml;
  return `<div class="kh-history-cell-row">${stackHtml}${imgBtn}</div>`;
}

function formatExactPaymentDate(raw) {
  return formatDisplayDateDDMMYYYY(raw) || "—";
}

function formatPaymentCellDetails(bill) {
  const b = bill || {};
  const rawPaid = Number(b.totalAmountPaid);
  const paid = Number.isFinite(rawPaid) && rawPaid > 0 ? rawPaid : 0;
  const rawMode = String(b.paymentMode || "").trim();
  const modeDisplay = rawMode || "—";
  let rawDate = String(b.paymentDate || "").trim();
  if (!rawDate && Array.isArray(b.installments) && b.installments.length > 0) {
    const dated = b.installments
      .map((i) => String(i?.date || "").trim())
      .filter(Boolean)
      .sort();
    if (dated.length > 0) rawDate = dated[dated.length - 1];
  }
  const dateDisplay = paid > 0 || rawDate ? formatExactPaymentDate(rawDate) : "—";
  return {
    amountLine: `Paid: ₹${formatINR(paid)}`,
    modeLine: `Mode: ${modeDisplay}`,
    dateLine: `Date: ${dateDisplay}`,
  };
}

function renderHistoryPaymentCell(bill) {
  const details = formatPaymentCellDetails(bill);
  const imgBtn = renderHistoryCellImageIconButton(bill, "paid");
  const stackHtml = `
    <div class="kh-paid-cell-stack" data-testid="history-payment-cell-${esc(bill.id)}">
      <span class="kh-paid-line kh-paid-line-amount" data-testid="payment-line-amount">${esc(details.amountLine)}</span>
      <span class="kh-paid-line kh-paid-line-mode" data-testid="payment-line-mode">${esc(details.modeLine)}</span>
      <span class="kh-paid-line kh-paid-line-date" data-testid="payment-line-date">${esc(details.dateLine)}</span>
    </div>`;
  if (!imgBtn) return stackHtml;
  return `<div class="kh-history-cell-row">${stackHtml}${imgBtn}</div>`;
}

function formatBillingDateDdMmmYyyy(bill) {
  const b = bill || {};
  const raw = String(b.billingDate || "").trim();
  if (raw) {
    return formatDisplayDateDDMMYYYY(raw) || raw;
  }
  if (b.createdAtMs && Number.isFinite(Number(b.createdAtMs))) {
    return formatDisplayDateDDMMYYYY(Number(b.createdAtMs)) || "—";
  }
  return "—";
}

function renderHistoryRentCell(bill) {
  const formattedDate = formatBillingDateDdMmmYyyy(bill);
  return `
    <div class="kh-rent-cell-stack" data-testid="history-rent-cell-${esc(bill.id)}">
      <span class="kh-rent-line-amount" data-testid="rent-line-amount">₹${formatINR(bill.baseRent)}</span>
      <span class="kh-rent-line-date" data-testid="rent-line-date">${esc(formattedDate)}</span>
    </div>`;
}

function formatAdditionalLateFeeCellDetails(bill) {
  const b = bill || {};
  const customName = String(b.customChargeName || "").trim();
  const isDiscount = b.customChargeType === "discount" || b.customChargeType === "deduct";
  const rawCustomAmt = Number(b.customChargeAmount);
  const customAmt = Number.isFinite(rawCustomAmt) && rawCustomAmt > 0 ? roundMoney(Math.abs(rawCustomAmt)) : 0;
  const rawLateFee = Number(b.lateFeeAmount);
  const lateFee = Number.isFinite(rawLateFee) && rawLateFee > 0 ? roundMoney(Math.abs(rawLateFee)) : 0;

  const hasExplicitNetAdd =
    b.netAdditional !== undefined &&
    b.netAdditional !== null &&
    String(b.netAdditional).trim() !== "" &&
    Number.isFinite(Number(b.netAdditional));
  const explicitNetAdd = hasExplicitNetAdd ? roundMoney(Number(b.netAdditional)) : 0;
  const computedNetAdd = roundMoney((isDiscount ? -customAmt : customAmt) + lateFee);

  const items = [];
  let total = computedNetAdd;

  if (customAmt === 0 && lateFee === 0 && explicitNetAdd !== 0) {
    total = explicitNetAdd;
    const isNeg = explicitNetAdd < 0;
    const lbl = customName || (isNeg ? "Discount" : "Additional");
    items.push({
      kind: isNeg ? "discount" : "charge",
      text: `${lbl}: ${isNeg ? "-" : "+"}₹${formatINR(Math.abs(explicitNetAdd))}`,
    });
  } else {
    if (customAmt > 0) {
      const lbl = customName || (isDiscount ? "Discount" : "Custom");
      items.push({
        kind: isDiscount ? "discount" : "charge",
        text: `${lbl}: ${isDiscount ? "-" : "+"}₹${formatINR(customAmt)}`,
      });
    }
    if (lateFee > 0) {
      items.push({
        kind: "lateFee",
        text: `Late Fee: +₹${formatINR(lateFee)}`,
      });
    }
  }

  const isEmpty = items.length === 0;
  const totalText = isEmpty
    ? "₹0"
    : total > 0
    ? `Total: +₹${formatINR(total)}`
    : total < 0
    ? `Total: -₹${formatINR(Math.abs(total))}`
    : "Total: ₹0";

  return {
    items,
    total,
    totalText,
    isEmpty,
    tone: total > 0 ? "positive" : total < 0 ? "negative" : "neutral",
  };
}

function renderHistoryAdditionalLateFeeCell(bill) {
  const details = formatAdditionalLateFeeCellDetails(bill);
  if (details.isEmpty) {
    return `
      <div class="kh-other-cell-stack" data-testid="history-additional-late-fee-cell-${esc(bill.id)}">
        <span class="kh-other-line kh-other-line-empty" data-testid="additional-late-fee-empty">₹0</span>
      </div>`;
  }
  const itemLines = details.items
    .map((item) => {
      const cls =
        item.kind === "discount"
          ? "kh-other-line kh-other-line-discount"
          : item.kind === "lateFee"
          ? "kh-other-line kh-other-line-late"
          : "kh-other-line kh-other-line-item";
      return `<span class="${cls}" data-testid="additional-late-fee-item">${esc(item.text)}</span>`;
    })
    .join("");
  const totalCls =
    details.tone === "negative"
      ? "kh-other-line kh-other-line-total kh-other-line-total-neg"
      : "kh-other-line kh-other-line-total";
  return `
    <div class="kh-other-cell-stack" data-testid="history-additional-late-fee-cell-${esc(bill.id)}">
      ${itemLines}
      <span class="${totalCls}" data-testid="additional-late-fee-total">${esc(details.totalText)}</span>
    </div>`;
}

function formatOtherChargesCellDetails(bill) {
  const b = bill || {};
  const rawCarryAmt = Number(b.carryForwardAmount);
  const carryAmt = Number.isFinite(rawCarryAmt) && rawCarryAmt !== 0 ? roundMoney(Math.abs(rawCarryAmt)) : 0;
  const isAdvance = b.carryForwardType === "advance";
  const signedCarry = isAdvance ? -carryAmt : carryAmt;
  const rawExtraOther = Number(b.otherChargesAmount);
  const extraOther = Number.isFinite(rawExtraOther) && rawExtraOther !== 0 ? roundMoney(rawExtraOther) : 0;
  const extraOtherLabel = String(b.otherChargesName || "").trim() || (extraOther < 0 ? "Credit" : "Other");

  const items = [];
  if (carryAmt > 0) {
    items.push({
      kind: isAdvance ? "discount" : "carry",
      text: `${isAdvance ? "Prev Adv" : "Prev Due"}: ${isAdvance ? "-" : "+"}₹${formatINR(carryAmt)}`,
    });
  }
  if (extraOther !== 0) {
    const isNeg = extraOther < 0;
    items.push({
      kind: isNeg ? "discount" : "charge",
      text: `${extraOtherLabel}: ${isNeg ? "-" : "+"}₹${formatINR(Math.abs(extraOther))}`,
    });
  }

  const total = roundMoney(signedCarry + extraOther);
  const isEmpty = items.length === 0;
  const totalText = isEmpty
    ? "₹0"
    : total > 0
    ? `Total: +₹${formatINR(total)}`
    : total < 0
    ? `Total: -₹${formatINR(Math.abs(total))}`
    : "Total: ₹0";

  return {
    items,
    total,
    totalText,
    isEmpty,
    tone: total > 0 ? "positive" : total < 0 ? "negative" : "neutral",
  };
}

function renderHistoryOtherChargesCell(bill) {
  const details = formatOtherChargesCellDetails(bill);
  if (details.isEmpty) {
    return `
      <div class="kh-other-cell-stack" data-testid="history-other-charges-cell-${esc(bill.id)}">
        <span class="kh-other-line kh-other-line-empty" data-testid="other-charges-empty">₹0</span>
      </div>`;
  }
  const itemLines = details.items
    .map((item) => {
      const cls =
        item.kind === "discount"
          ? "kh-other-line kh-other-line-discount"
          : "kh-other-line kh-other-line-item";
      return `<span class="${cls}" data-testid="other-charges-item">${esc(item.text)}</span>`;
    })
    .join("");
  const totalCls =
    details.tone === "negative"
      ? "kh-other-line kh-other-line-total kh-other-line-total-neg"
      : "kh-other-line kh-other-line-total";
  return `
    <div class="kh-other-cell-stack" data-testid="history-other-charges-cell-${esc(bill.id)}">
      ${itemLines}
      <span class="${totalCls}" data-testid="other-charges-total">${esc(details.totalText)}</span>
    </div>`;
}

function renderTabHistory(flatBills) {
  const sorted = [...flatBills].sort(
    (a, b) => String(b.billingMonthKey).localeCompare(String(a.billingMonthKey)) || (b.createdAtMs || 0) - (a.createdAtMs || 0)
  );
  const paged = paginateRecords(sorted, state.historyPage, 6);
  state.historyPage = paged.currentPage;
  return `
    <div class="kh-history-ledger rounded-2xl border border-amber-400/50 bg-slate-950/65 backdrop-blur-xl overflow-hidden" data-testid="tab-history">
      <div class="kh-history-ledger-header flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-white/15">
        <div>
          <h3 class="text-base font-bold text-white flex items-center gap-2">${iconHtml("file-text", "h-4.5 w-4.5 text-amber-400")}<span>Billed History Ledger (Newest First)</span></h3>
          <p class="text-xs text-slate-300 mt-0.5">Use the Receipt button in the Action column to open the UPI QR Receipt Modal.</p>
        </div>
        <span class="kh-history-record-count text-xs font-mono text-slate-300">${sorted.length} ${sorted.length === 1 ? "Record" : "Records"}</span>
      </div>
      <div id="kh-history-table-scroll" class="kh-history-table-scroll overflow-x-auto" data-testid="history-table-scroll">
        <table class="w-full min-w-[1720px] text-left text-sm whitespace-nowrap">
          <thead class="bg-white/5 text-[11px] uppercase tracking-wider text-slate-300 border-b border-white/15">
            <tr>
              <th class="px-4 py-3">Month &amp; Year</th>
              <th class="px-4 py-3">Tenant Name</th>
              <th class="px-4 py-3 text-right">Rent</th>
              <th class="px-4 py-3 text-left">Electricity</th>
              <th class="px-4 py-3 text-left">Gas</th>
              <th class="px-4 py-3 text-left">Water</th>
              <th class="px-4 py-3 text-left">Additional Charge &amp; Late Fee</th>
              <th class="px-4 py-3 text-left">Other Charges</th>
              <th class="px-4 py-3 text-right">Grand Total</th>
              <th class="px-4 py-3 text-left">Paid</th>
              <th class="px-4 py-3 text-center">Status</th>
              <th class="px-4 py-3 text-center">Action</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/10 font-mono tabular-nums">
            ${
              paged.items
                .map((bill) => {
                  const bal = Number(bill.closingBalance) || 0;
                  const isDue = bal > 0;
                  const isPartial = isDue && String(bill.status || "").trim().toLowerCase() === "partially paid";
                  const isAdv = bal < 0;
                  return `
                    <tr data-testid="history-row-${esc(bill.id)}" class="hover:bg-sky-500/15 transition group">
                      <td class="kh-history-month-cell px-4 py-3 align-middle font-sans font-bold text-white"><div class="inline-flex items-center gap-2">${iconHtml("qr-code", "h-4 w-4 text-sky-400 opacity-80 group-hover:opacity-100")}<span>${esc(bill.billingMonth)}</span></div></td>
                      <td class="kh-history-tenant-cell px-4 py-3 align-middle font-sans text-slate-200">${esc(bill.renterName)}</td>
                      <td class="kh-history-rent-cell px-4 py-3 align-middle text-right text-slate-100">${renderHistoryRentCell(bill)}</td>
                      <td class="px-4 py-3 align-middle text-left">${renderHistoryMeterBreakdownCell(bill.electricity, "electricity", bill)}</td>
                      <td class="px-4 py-3 align-middle text-left">${renderHistoryMeterBreakdownCell(bill.pngGas, "gas", bill)}</td>
                      <td class="px-4 py-3 align-middle text-left">${renderHistoryMeterBreakdownCell(bill.water, "water", bill)}</td>
                      <td class="kh-history-additional-cell px-4 py-3 align-middle text-left" data-testid="history-additional-late-fee-${esc(bill.id)}">${renderHistoryAdditionalLateFeeCell(bill)}</td>
                      <td class="kh-history-other-cell px-4 py-3 align-middle text-left" data-testid="history-other-charges-${esc(bill.id)}">${renderHistoryOtherChargesCell(bill)}</td>
                      <td class="kh-history-grand-total px-4 py-3 align-middle text-right font-bold text-white" data-testid="history-grand-total-${esc(bill.id)}">₹${formatINR(bill.grandTotalBilled)}</td>
                      <td class="kh-history-paid-cell px-4 py-3 align-middle text-left">${renderHistoryPaymentCell(bill)}</td>
                      <td class="px-4 py-3 align-middle text-center font-sans">
                        <span class="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold border ${isPartial ? "bg-amber-500/25 text-amber-200 border-amber-400/40" : isDue ? "kh-history-status-due bg-rose-500/25 text-rose-200 border-rose-400/40" : isAdv ? "kh-history-status-adv bg-sky-500/25 text-sky-200 border-sky-400/40" : "kh-history-status-paid bg-emerald-500/25 text-emerald-200 border-emerald-400/40"}">
                          ${isPartial ? `${iconHtml("clock", "h-3.5 w-3.5")}<span>Partially Paid · ₹${formatINR(bal)}</span>` : isDue ? `${iconHtml("clock", "h-3.5 w-3.5")}<span>Due ₹${formatINR(bal)}</span>` : isAdv ? `${iconHtml("sparkles", "h-3.5 w-3.5")}<span>Advance ₹${formatINR(Math.abs(bal))}</span>` : `${iconHtml("check-circle-2", "h-3.5 w-3.5")}<span>Paid</span>`}
                        </span>
                      </td>
                      <td class="px-4 py-3 align-middle text-center font-sans">
                        <div class="inline-flex items-center justify-center gap-1.5">
                          <button type="button" data-open-receipt="${esc(bill.id)}" data-testid="history-receipt-btn-${esc(bill.id)}" title="View Receipt" class="inline-flex items-center gap-1 rounded-lg bg-[#007BFF] hover:bg-blue-600 px-2.5 py-1.5 text-xs font-bold text-white transition cursor-pointer">${iconHtml("receipt", "h-3.5 w-3.5")}<span>Receipt</span></button>
                          <button type="button" data-history-edit-bill="${esc(bill.id)}" data-testid="history-edit-btn-${esc(bill.id)}" title="Edit Bill" class="inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 px-2.5 py-1.5 text-xs font-bold text-white transition cursor-pointer">${iconHtml("pencil", "h-3.5 w-3.5")}<span>Edit</span></button>
                          <button type="button" data-delete-bill="${esc(bill.id)}" data-testid="history-delete-btn-${esc(bill.id)}" title="Delete Bill" class="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 px-2.5 py-1.5 text-xs font-bold text-white transition cursor-pointer">${iconHtml("trash-2", "h-3.5 w-3.5")}<span>Delete</span></button>
                        </div>
                      </td>
                    </tr>`;
                })
                .join("") ||
              `<tr><td colspan="12" class="kh-history-empty-cell px-6 py-10 text-center font-sans text-slate-300">No bills generated yet for this flat. Use the Calculation tab to create the first monthly bill.</td></tr>`
            }
          </tbody>
        </table>
      </div>
      <div class="kh-history-hscroll-bar px-4 py-2.5 select-none" data-testid="history-hscroll-bar">
        <div id="kh-history-hscroll-track" data-testid="history-hscroll-track" role="scrollbar" aria-controls="kh-history-table-scroll" aria-orientation="horizontal" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" class="kh-history-hscroll-track relative h-2.5 w-full rounded-full cursor-pointer overflow-hidden">
          <div id="kh-history-hscroll-thumb" data-testid="history-hscroll-thumb" class="kh-history-hscroll-thumb absolute top-0 left-0 h-full rounded-full transition-colors cursor-grab active:cursor-grabbing" style="width:100%;transform:translateX(0px);"></div>
        </div>
      </div>
      ${
        sorted.length > 0
          ? `<div class="kh-history-pagination-bar flex items-center justify-between gap-3 px-5 py-3 border-t border-slate-200 bg-slate-50/70" data-testid="history-pagination-bar">
              <span class="text-xs font-mono tabular-nums text-slate-500" data-testid="history-page-indicator">${paged.currentPage} / ${paged.totalPages}</span>
              <div class="inline-flex items-center gap-2">
                <button type="button" data-history-page="prev" data-testid="history-prev-page-btn" aria-label="Previous page" title="Previous page" ${paged.hasPrev ? "" : "disabled"} class="inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:border-slate-400 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white">
                  ${iconHtml("chevron-left", "h-4.5 w-4.5")}
                </button>
                <button type="button" data-history-page="next" data-testid="history-next-page-btn" aria-label="Next page" title="Next page" ${paged.hasNext ? "" : "disabled"} class="inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:border-slate-400 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white">
                  ${iconHtml("chevron-right", "h-4.5 w-4.5")}
                </button>
              </div>
            </div>`
          : ""
      }
    </div>`;
}

function renderTabProfile(property, flat) {
  if (!state.profileDraft || state.profileDraft.flatId !== flat.id) {
    initProfileDraft(flat, property);
  }
  const p = state.profileDraft;
  const profileAccess = getRenterProfileAccessState(flat);
  const isVacantProfile = profileAccess.isVacant;
  const effectiveStatusVal = isVacantProfile
    ? "Vacant"
    : p.renterStatus === "Left"
    ? "Left"
    : "Active";
  const lockedAttr = isVacantProfile ? 'disabled aria-disabled="true"' : "";
  const lockedFieldCls = isVacantProfile ? "opacity-55 cursor-not-allowed" : "";
  const aadhaarCheck = checkAadhaarRenterStatus(p.aadhaarNumber, state.workspace.renterHistory, flat.id);
  const shiftVacantData = buildVacantFlatsByProperty(state.workspace.properties, state.workspace.flats, flat.id);
  const shiftVacantGroups = shiftVacantData.groups.filter((g) => g.vacantFlats.length > 0);
  const activeShiftPropFilter =
    state.profileShiftPropertyFilter &&
    state.profileShiftPropertyFilter !== "all" &&
    shiftVacantGroups.some((g) => g.property.id === state.profileShiftPropertyFilter)
      ? state.profileShiftPropertyFilter
      : "all";
  const visibleShiftGroups =
    activeShiftPropFilter !== "all"
      ? shiftVacantGroups.filter((g) => g.property.id === activeShiftPropFilter)
      : shiftVacantGroups;
  const selectedShiftFlat = state.profileShiftTargetFlatId
    ? state.workspace.flats.find(
        (f) => f.id === state.profileShiftTargetFlatId && f.id !== flat.id && isFlatVacantForShift(f)
      ) || null
    : null;
  const selectedShiftProp = selectedShiftFlat
    ? state.workspace.properties.find((pr) => pr.id === selectedShiftFlat.propertyId) || null
    : null;
  const docs = [
    { key: "renterPhoto", label: "Renter Photo", url: p.renterPhotoUrl },
    { key: "aadhaarFront", label: "Aadhaar Card (Front Side)", url: p.aadhaarFrontUrl },
    { key: "aadhaarBack", label: "Aadhaar Card (Back Side)", url: p.aadhaarBackUrl },
  ];
  const uploadedCount = [p.renterPhotoUrl, p.aadhaarFrontUrl, p.aadhaarBackUrl].filter(Boolean).length;
  return `
    <div class="space-y-5" data-testid="tab-profile">
      <div class="kh-profile-cards-top-grid grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch" data-testid="profile-top-cards-grid">
        <div class="min-w-0 rounded-2xl border border-sky-400/40 bg-slate-950/65 backdrop-blur-xl p-3.5 lg:p-4 xl:p-5 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-xs sm:text-sm font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5 sm:gap-2 min-w-0">${iconHtml("user-check", "h-4 w-4 shrink-0")}<span>1. Renter Profile Details</span></h3>
            <div class="inline-flex items-center gap-1.5 shrink-0 ml-auto" title="Unique ID (Lifetime Locked — Read-Only): ${UNIQUE_ID_HELPER_NOTE}">
              <label for="kh-profile-unique-id" class="kh-unique-id-readonly-label inline-flex items-center text-[10px] font-bold uppercase tracking-wider text-sky-300 shrink-0">
                <span>ID</span>
              </label>
              <input id="kh-profile-unique-id" type="text" readonly tabindex="-1" aria-readonly="true" aria-label="Unique ID (Lifetime Locked, Read-Only)" autocomplete="off" data-testid="profile-unique-id-input" value="${esc(isVacantProfile ? "—" : flat.uniqueId || flat.renterId || "—")}" title="Important Lifetime Unique ID — read-only and permanently locked. ${UNIQUE_ID_HELPER_NOTE}" class="kh-unique-id-readonly-input w-[90px] sm:w-28 h-7 rounded-lg border border-sky-400/40 bg-sky-500/10 px-2 font-mono text-xs font-bold tracking-wide text-center text-sky-300 outline-none cursor-not-allowed select-none" />
            </div>
          </div>
          <div class="space-y-2.5 text-sm">
            <div>
              <label class="block text-[11px] text-slate-300 mb-1">Renter Name *</label>
              <input type="text" data-prof-field="renterName" data-testid="profile-renter-name-input" value="${esc(isVacantProfile ? "" : p.renterName)}" placeholder="${isVacantProfile ? "Vacant — add renter from Add Renter section" : ""}" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-3 text-white outline-none focus:border-[#007BFF] ${lockedFieldCls}" />
              ${
                !isVacantProfile && (flat.shiftText || flat.shiftedFromFlatName) && effectiveStatusVal !== "Left"
                  ? `<div data-testid="profile-shifted-from-tag" class="kh-shifted-from-tag mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200">${iconHtml("arrow-right-left", "h-3 w-3 shrink-0")}<span>${esc(flat.shiftText || `Shifted from ${flat.shiftedFromFlatName} -> Present: ${formatShiftFlatLabel(property?.name || "", flat.flatName || "")}`)}</span></div>`
                  : ""
              }
            </div>
            <div>
              <label class="block text-[11px] text-slate-300 mb-1">Aadhaar Card Number (12 Digits: XXXX-XXXX-XXXX)</label>
              <input type="text" inputmode="numeric" maxlength="14" autocomplete="off" data-prof-field="aadhaarNumber" data-testid="profile-aadhaar-input" value="${esc(isVacantProfile ? "" : formatAadhaarNumber(p.aadhaarNumber))}" placeholder="XXXX-XXXX-XXXX" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-3 font-mono text-white outline-none focus:border-[#007BFF] ${lockedFieldCls}" />
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2 gap-2.5">
              <div>
                <label class="block text-[11px] text-slate-300 mb-1">Mobile Number (+91)</label>
                <input type="tel" inputmode="numeric" maxlength="18" autocomplete="tel" data-kh-phone-input="true" data-prof-field="mobileNumber" data-testid="profile-mobile-input" value="${esc(isVacantProfile ? "" : formatIndianPhoneDisplay(p.mobileNumber))}" placeholder="+91 9876543210" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-3 font-mono text-xs text-white outline-none focus:border-[#007BFF] ${lockedFieldCls}" />
              </div>
              <div>
                <label class="block text-[11px] text-slate-300 mb-1">Alternative Mobile</label>
                <input type="tel" inputmode="numeric" maxlength="18" autocomplete="tel" data-kh-phone-input="true" data-prof-field="altMobileNumber" data-testid="profile-alt-mobile-input" value="${esc(isVacantProfile ? "" : formatIndianPhoneDisplay(p.altMobileNumber))}" placeholder="+91 9876543210" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-3 font-mono text-xs text-white outline-none focus:border-[#007BFF] ${lockedFieldCls}" />
              </div>
            </div>
            <div>
              <label class="block text-[11px] text-slate-300 mb-1">Address</label>
              <textarea rows="2" data-prof-field="address" data-testid="profile-address-input" ${lockedAttr} class="w-full rounded-lg border border-white/20 bg-slate-900/80 px-3 py-1.5 text-xs text-white outline-none focus:border-[#007BFF] ${lockedFieldCls}">${esc(isVacantProfile ? "" : p.address)}</textarea>
            </div>
            <div>
              <label class="block text-[11px] text-slate-300 mb-1">Rent Payment Mode</label>
              <div class="grid grid-cols-2 gap-2">
                ${["Advance", "Rent in Arrears"]
                  .map(
                    (m) => `<button type="button" data-prof-mode="${m}" ${lockedAttr} class="h-9 rounded-lg text-xs font-bold border transition ${
                      isVacantProfile
                        ? "border-white/15 bg-white/5 text-slate-400 opacity-55 cursor-not-allowed"
                        : p.rentPaymentMode === m
                        ? "border-[#007BFF] bg-[#007BFF]/30 text-white cursor-pointer"
                        : "border-white/15 bg-white/5 text-slate-300 hover:bg-white/10 cursor-pointer"
                    }">${m}</button>`
                  )
                  .join("")}
              </div>
            </div>
            <div>
              <label class="block text-[11px] text-slate-300 mb-1">Total Family Member (Click (+) to add member details)</label>
              <div class="flex items-center gap-2">
                <input type="number" min="0" data-prof-field="totalFamilyMembers" data-testid="profile-family-count-input" value="${isVacantProfile || p.totalFamilyMembers === "" ? "" : p.totalFamilyMembers}" placeholder="0" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-3 font-mono text-white ${lockedFieldCls}" />
                <button type="button" data-action="open-family-modal" data-testid="open-family-modal-btn" aria-label="Add family member details" ${lockedAttr} class="h-9 w-9 shrink-0 rounded-lg bg-[#007BFF] hover:bg-blue-500 disabled:opacity-45 disabled:cursor-not-allowed text-white flex items-center justify-center cursor-pointer transition">${iconHtml("plus", "h-4 w-4")}</button>
              </div>
              ${!isVacantProfile && p.familyMembers.length > 0 ? `<p class="mt-1 text-[11px] text-sky-300">${p.familyMembers.length} member profile(s) recorded</p>` : ""}
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 md:grid-cols-1 xl:grid-cols-3 gap-2">
              <div>
                <label class="block text-[11px] text-slate-300 mb-1">Renter Status</label>
                <select data-prof-field="renterStatus" data-testid="profile-renter-status-select" aria-label="Renter Status" ${profileAccess.statusLocked ? 'disabled aria-disabled="true"' : ""} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2 text-xs text-white ${profileAccess.statusLocked ? "opacity-75 cursor-not-allowed" : "cursor-pointer"}">
                  ${profileAccess.statusOptions
                    .map(
                      (st) => `<option value="${esc(st)}" ${effectiveStatusVal === st ? "selected" : ""}>${esc(st)}</option>`
                    )
                    .join("")}
                </select>
              </div>
              <div>
                <label class="block text-[11px] text-slate-300 mb-1">Join Date</label>
                <input type="date" data-prof-field="joinDate" data-testid="profile-join-date-input" value="${esc(isVacantProfile ? "" : p.joinDate)}" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2 font-mono text-[11px] text-white ${lockedFieldCls}" />
                ${!isVacantProfile && p.joinDate ? `<div class="mt-0.5 text-[10px] font-mono text-slate-400" data-testid="profile-join-date-formatted">${esc(formatDisplayDateDDMMYYYY(p.joinDate))}</div>` : ""}
              </div>
              <div>
                <label class="block text-[11px] text-slate-300 mb-1">End Date</label>
                <input type="date" data-prof-field="endDate" data-testid="profile-end-date-input" value="${esc(isVacantProfile ? "" : p.endDate)}" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2 font-mono text-[11px] text-white ${lockedFieldCls}" />
                ${!isVacantProfile && p.endDate ? `<div class="mt-0.5 text-[10px] font-mono text-slate-400" data-testid="profile-end-date-formatted">${esc(formatDisplayDateDDMMYYYY(p.endDate))}</div>` : ""}
              </div>
            </div>
            <div class="pt-2 flex flex-wrap gap-2">
              <button type="button" data-action="save-renter-profile" data-testid="save-renter-record-btn" ${isVacantProfile ? 'disabled aria-disabled="true"' : state.profileSaving ? "disabled" : ""} class="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer transition">${state.profileSaving ? iconHtml("loader-2", "h-4 w-4 animate-spin") : iconHtml("save", "h-4 w-4")}<span>${state.profileSaving ? "Saving..." : "Save Renter Record"}</span></button>
              <button type="button" data-action="open-shift-modal" data-testid="open-shift-modal-btn" ${lockedAttr} class="h-10 rounded-xl border border-amber-400/40 bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-45 disabled:cursor-not-allowed px-3 text-xs font-bold text-amber-200 flex items-center gap-1.5 cursor-pointer transition">${iconHtml("arrow-right-left", "h-3.5 w-3.5")}<span>Shift to another flat</span></button>
            </div>
            ${
              isVacantProfile
                ? `<div data-testid="profile-vacant-lock-notice" class="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200 leading-relaxed">This flat is currently <span class="font-bold">Vacant</span>. Renter fields and status are locked here — add a new renter from the dedicated <span class="font-semibold">Add Renter</span> section.</div>`
                : ""
            }
          </div>
        </div>
        <div data-testid="profile-docs-card" data-vacant-locked="${isVacantProfile ? "true" : "false"}" class="min-w-0 rounded-2xl border border-amber-400/40 bg-slate-950/65 backdrop-blur-xl p-3.5 lg:p-4 xl:p-5 space-y-3.5 ${isVacantProfile ? "opacity-65" : ""}">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-bold uppercase tracking-wider text-amber-300 flex items-center gap-2">${iconHtml("shield-check", "h-4 w-4")}<span>2. Renter &amp; Aadhaar Documents</span></h3>
            <button type="button" data-action="sync-drive-now" ${state.driveMonitorScanning || isVacantProfile ? 'disabled aria-disabled="true"' : ""} data-testid="profile-sync-drive-btn" class="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-50 disabled:cursor-not-allowed px-2.5 py-1 text-[11px] font-bold text-amber-200 transition cursor-pointer">
              ${iconHtml("refresh-cw", `h-3 w-3 ${state.driveMonitorScanning ? "animate-spin" : ""}`)}
              <span>${state.driveMonitorScanning ? "Syncing..." : "Sync Docs"}</span>
            </button>
          </div>
          <div data-testid="aadhaar-status-indicator" class="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-1.5 text-xs ${
            aadhaarCheck.status === "INCOMPLETE"
              ? "border-amber-400/40 bg-amber-500/15 text-amber-200"
              : aadhaarCheck.status === "NEW RENTER"
              ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
              : aadhaarCheck.status === "ACTIVE ON ANOTHER FLAT"
              ? "border-rose-400/40 bg-rose-500/15 text-rose-200"
              : "border-sky-400/40 bg-sky-500/15 text-sky-200"
          }">
            <span class="font-semibold">Aadhaar Renter Status Indicator</span>
            <span class="font-bold tracking-wider uppercase">${aadhaarCheck.status}</span>
          </div>
          <div class="space-y-3">
            ${docs
              .map((card) => {
                const displayImgUrl = card.url ? (resolveRenterAvatarUrl(card.url) || card.url) : "";
                const isRenterPhoto = card.key === "renterPhoto";
                const thumbSizeCls = isRenterPhoto ? "h-20 w-20 rounded-full" : "h-16 w-20 rounded-lg";
                const imgCropCls = isRenterPhoto ? "h-full w-full object-cover object-top" : "h-full w-full object-cover";
                return `
                  <div class="rounded-xl border border-white/15 bg-white/5 p-3 flex flex-wrap xl:flex-nowrap items-center gap-3" data-testid="doc-card-${esc(card.key)}">
                    ${
                      displayImgUrl
                        ? `<button type="button" data-zoom-url="${esc(displayImgUrl)}" data-zoom-title="${esc(card.label)}" ${lockedAttr} class="relative ${thumbSizeCls} shrink-0 overflow-hidden border border-white/30 group cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed" title="Click Photo to Zoom">
                            <img src="${esc(displayImgUrl)}" alt="${esc(card.label)}" class="${imgCropCls}" />
                            <span class="absolute inset-0 bg-slate-950/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">${iconHtml("zoom-in", "h-4 w-4 text-white")}</span>
                          </button>`
                        : `<div class="${thumbSizeCls} shrink-0 border border-dashed border-white/25 bg-slate-900/60 flex items-center justify-center text-[10px] text-slate-400 text-center px-1">No Photo</div>`
                    }
                    <div class="flex-1 min-w-0 flex flex-col gap-2">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="min-w-0">
                          <div class="text-xs font-bold text-white truncate">${esc(card.label)}</div>
                          <p class="text-[11px] text-slate-400 mt-0.5">${displayImgUrl ? "Click Photo to Zoom" : "Upload Photo"}</p>
                        </div>
                        ${
                          !displayImgUrl
                            ? `<label aria-disabled="${isVacantProfile ? "true" : "false"}" class="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/20 px-2.5 py-1.5 text-xs font-semibold text-sky-100 transition whitespace-nowrap ${isVacantProfile ? "opacity-45 cursor-not-allowed pointer-events-none" : "hover:bg-sky-500/30 cursor-pointer"}" data-testid="doc-upload-label-${esc(card.key)}">
                                ${iconHtml("camera", "h-3.5 w-3.5")}
                                <span>Upload Photo</span>
                                <input type="file" accept="image/*" class="hidden" data-doc-upload="${card.key}" ${lockedAttr} />
                              </label>`
                            : ""
                        }
                      </div>
                      ${
                        displayImgUrl
                          ? `<div class="flex flex-wrap items-center gap-1.5" data-testid="doc-actions-${esc(card.key)}">
                              <button type="button" data-doc-download="${esc(card.key)}" data-testid="doc-download-${esc(card.key)}" ${lockedAttr} title="Download Image" class="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-45 disabled:cursor-not-allowed px-2 py-1 text-[11px] font-semibold text-sky-100 cursor-pointer transition whitespace-nowrap">
                                ${iconHtml("download", "h-3 w-3")}
                                <span>Download</span>
                              </button>
                              <button type="button" data-doc-delete="${esc(card.key)}" data-testid="doc-delete-${esc(card.key)}" ${lockedAttr} title="Delete Uploaded Photo" class="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 hover:bg-rose-500/30 disabled:opacity-45 disabled:cursor-not-allowed px-2 py-1 text-[11px] font-semibold text-rose-200 cursor-pointer transition whitespace-nowrap">
                                ${iconHtml("trash-2", "h-3 w-3")}
                                <span>Delete</span>
                              </button>
                              <label aria-disabled="${isVacantProfile ? "true" : "false"}" title="Replace Photo" class="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2 py-1 text-[11px] font-semibold text-slate-200 transition whitespace-nowrap ${isVacantProfile ? "opacity-45 cursor-not-allowed pointer-events-none" : "hover:bg-white/20 cursor-pointer"}">
                                ${iconHtml("camera", "h-3 w-3")}
                                <span>Replace</span>
                                <input type="file" accept="image/*" class="hidden" data-doc-upload="${card.key}" ${lockedAttr} />
                              </label>
                            </div>`
                          : ""
                      }
                    </div>
                  </div>`;
              })
              .join("")}
          </div>
          <div class="rounded-xl border border-white/10 bg-white/5 p-3.5 space-y-2 text-xs text-slate-300">
            <div class="flex items-center justify-between">
              <span class="font-semibold text-white">KYC Isolation Status</span>
              <span class="font-mono text-amber-300">${uploadedCount}/3 Uploaded</span>
            </div>
            <p class="text-[11px] leading-relaxed text-slate-400">Uploaded renter photos and Aadhaar scans are stored securely and automatically synced across your workspace.</p>
          </div>
        </div>
        <div data-testid="profile-utility-card" data-vacant-locked="${isVacantProfile ? "true" : "false"}" class="min-w-0 rounded-2xl border border-emerald-400/40 bg-slate-950/65 backdrop-blur-xl p-3.5 lg:p-4 xl:p-5 space-y-2.5 ${isVacantProfile ? "opacity-65" : ""}">
          <h3 class="text-sm font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-2 mb-1">${iconHtml("check-circle-2", "h-4 w-4 shrink-0")}<span>3. Rent &amp; Utility Details</span></h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2 gap-2.5 text-xs">
            <div><label class="block text-[11px] text-slate-300 mb-1">Rent Amount (₹)</label><input type="number" placeholder="" data-prof-field="rentAmount" value="${p.rentAmount === "" ? "" : p.rentAmount}" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2.5 font-mono text-white ${lockedFieldCls}" /></div>
            <div><label class="block text-[11px] text-slate-300 mb-1">Flat Name/Number</label><input type="text" data-prof-field="flatName" value="${esc(p.flatName)}" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2.5 text-white ${lockedFieldCls}" /></div>
            <div><label class="block text-[11px] text-slate-300 mb-1">PNG Number</label><input type="text" data-prof-field="pngNumber" value="${esc(p.pngNumber)}" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2.5 font-mono text-white ${lockedFieldCls}" /></div>
            <div><label class="block text-[11px] text-slate-300 mb-1">PNG Meter Number</label><input type="text" data-prof-field="pngMeterNumber" value="${esc(p.pngMeterNumber)}" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2.5 font-mono text-white ${lockedFieldCls}" /></div>
            <div><label class="block text-[11px] text-slate-300 mb-1">PNG Fixed Rate (₹/Unit)</label><input type="number" placeholder="" data-prof-field="pngFixedRate" value="${p.pngFixedRate === "" ? "" : p.pngFixedRate}" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2.5 font-mono text-white ${lockedFieldCls}" /></div>
            <div><label class="block text-[11px] text-slate-300 mb-1">Water Number</label><input type="text" data-prof-field="waterNumber" value="${esc(p.waterNumber)}" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2.5 font-mono text-white ${lockedFieldCls}" /></div>
            <div><label class="block text-[11px] text-slate-300 mb-1">Water Meter Number</label><input type="text" data-prof-field="waterMeterNumber" value="${esc(p.waterMeterNumber)}" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2.5 font-mono text-white ${lockedFieldCls}" /></div>
            <div><label class="block text-[11px] text-slate-300 mb-1">Water Fixed Rate (₹/Unit)</label><input type="number" placeholder="" data-prof-field="waterFixedRate" value="${p.waterFixedRate === "" ? "" : p.waterFixedRate}" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2.5 font-mono text-white ${lockedFieldCls}" /></div>
            <div><label class="block text-[11px] text-slate-300 mb-1">Electricity Meter Number</label><input type="text" data-prof-field="electricityMeterNumber" value="${esc(p.electricityMeterNumber)}" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2.5 font-mono text-white ${lockedFieldCls}" /></div>
            <div><label class="block text-[11px] text-slate-300 mb-1">Electricity Fixed Rate (₹)</label><input type="number" step="0.5" placeholder="" data-prof-field="electricityFixedRate" value="${p.electricityFixedRate === "" ? "" : p.electricityFixedRate}" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2.5 font-mono text-white ${lockedFieldCls}" /></div>
            <div class="sm:col-span-2 md:col-span-1 lg:col-span-2"><label class="block text-[11px] text-slate-300 mb-1">Property Location Address</label><input type="text" readonly tabindex="-1" aria-readonly="true" autocomplete="off" data-prof-field="propAddress" data-testid="profile-prop-address-input" value="${esc(p.propAddress)}" title="Property Location Address — read-only" class="w-full h-9 rounded-lg border border-white/15 bg-slate-900/50 px-2.5 text-white outline-none cursor-not-allowed select-none" /></div>
            <div><label class="block text-[11px] text-slate-300 mb-1">Property UPI ID / VPA</label><input type="text" readonly tabindex="-1" autocomplete="off" data-prof-field="propUpiId" data-testid="profile-prop-upi-id-input" value="${esc(p.propUpiId)}" class="w-full h-9 rounded-lg border border-white/15 bg-slate-900/50 px-2.5 font-mono text-amber-200 outline-none cursor-not-allowed select-none" /></div>
            <div><label class="block text-[11px] text-slate-300 mb-1">Property UPI Display Name</label><input type="text" readonly tabindex="-1" autocomplete="off" data-prof-field="propUpiName" data-testid="profile-prop-upi-name-input" value="${esc(normalizePropertyUpiDisplayName(p.propUpiName))}" class="w-full h-9 rounded-lg border border-white/15 bg-slate-900/50 px-2.5 text-white outline-none cursor-not-allowed select-none" /></div>
            <div class="sm:col-span-2 md:col-span-1 lg:col-span-2"><label class="block text-[11px] text-slate-300 mb-1">Owner Contact Phone (+91)</label><input type="tel" readonly tabindex="-1" autocomplete="off" data-prof-field="propPhone" data-testid="profile-owner-phone-input" value="${esc(formatIndianPhoneDisplay(p.propPhone))}" placeholder="+91 9876543210" class="w-full h-9 rounded-lg border border-white/15 bg-slate-900/50 px-2.5 font-mono text-white outline-none cursor-not-allowed select-none" /></div>
          </div>
          <button type="button" data-action="save-utility-rates" data-testid="save-utility-rates-btn" ${lockedAttr} class="mt-2 w-full h-10 rounded-xl bg-[#007BFF] hover:bg-blue-500 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer transition">${iconHtml("save", "h-4 w-4")}<span>Save Utility &amp; Rates</span></button>
        </div>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div data-testid="profile-bhk-card" data-vacant-locked="${isVacantProfile ? "true" : "false"}" class="rounded-2xl border border-sky-400/40 bg-slate-950/65 backdrop-blur-xl p-5 space-y-4 ${isVacantProfile ? "opacity-65" : ""}">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-bold text-white flex items-center gap-2">${iconHtml("home", "h-4 w-4 text-sky-400")}<span>Flat Location &amp; BHK / Room Details</span></h3>
            <span class="rounded-lg border border-sky-400/35 bg-sky-500/20 px-2.5 py-1 text-xs font-bold text-sky-100">${esc(formatBhkSummary(p.bhk))}</span>
          </div>
          <div>
            <label class="block text-[11px] text-slate-300 mb-1">Flat Location</label>
            <input type="text" data-bhk-field="flatLocation" value="${esc(p.bhk.flatLocation)}" ${lockedAttr} class="w-full h-10 rounded-xl border border-white/20 bg-slate-900/80 px-3 text-sm text-white ${lockedFieldCls}" />
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            ${[
              ["rooms", "Rooms"],
              ["kitchen", "Kitchen"],
              ["bathroom", "Bathroom"],
              ["hall", "Hall"],
            ]
              .map(
                ([f, lbl]) => `
                <div class="rounded-xl border border-white/15 bg-white/5 p-3 text-center">
                  <div class="text-[11px] text-slate-300 mb-1.5">${lbl}</div>
                  <div class="flex items-center justify-center gap-2">
                    <button type="button" data-bhk-step="${f}:-1" ${lockedAttr} class="h-7 w-7 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-45 disabled:cursor-not-allowed font-bold text-white cursor-pointer">-</button>
                    <span class="w-6 font-mono font-bold text-base text-white">${p.bhk[f]}</span>
                    <button type="button" data-bhk-step="${f}:1" ${lockedAttr} class="h-7 w-7 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-45 disabled:cursor-not-allowed font-bold text-white cursor-pointer">+</button>
                  </div>
                </div>`
              )
              .join("")}
          </div>
          <button type="button" data-action="save-bhk" data-testid="save-bhk-btn" ${lockedAttr} class="w-full h-10 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer transition">${iconHtml("save", "h-4 w-4")}<span>Save Flat Location &amp; BHK Details</span></button>
        </div>
        <div data-testid="profile-checklist-card" data-vacant-locked="${isVacantProfile ? "true" : "false"}" class="rounded-2xl border border-amber-400/40 bg-slate-950/65 backdrop-blur-xl p-5 space-y-3.5 ${isVacantProfile ? "opacity-65" : ""}">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">${iconHtml("clipboard-list", "h-4 w-4 text-amber-400")}<span>Move-In / Move-Out Inventory &amp; Appliance Checklist</span></h3>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div><label class="block text-[11px] text-slate-300 mb-1">Ceiling Fans</label><input type="number" min="0" data-chk-field="ceilingFans" value="${p.checklist.ceilingFans}" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2.5 font-mono text-white ${lockedFieldCls}" /></div>
            <div><label class="block text-[11px] text-slate-300 mb-1">LED Bulbs</label><input type="number" min="0" data-chk-field="ledBulbsTubes" value="${p.checklist.ledBulbsTubes}" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2.5 font-mono text-white ${lockedFieldCls}" /></div>
            <div><label class="block text-[11px] text-slate-300 mb-1">Geyser / Exhaust</label><input type="number" min="0" data-chk-field="geyserExhaust" value="${p.checklist.geyserExhaust}" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2.5 font-mono text-white ${lockedFieldCls}" /></div>
            <div><label class="block text-[11px] text-slate-300 mb-1">Door Keys</label><input type="number" min="0" data-chk-field="doorKeysHanded" value="${p.checklist.doorKeysHanded}" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2.5 font-mono text-white ${lockedFieldCls}" /></div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div>
              <label class="block text-[11px] text-slate-300 mb-1">Sub-Meter Seal Status</label>
              <select data-chk-field="subMeterSealStatus" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2.5 text-white ${lockedFieldCls}">
                ${["Intact & Verified", "Replaced", "Tampered / Check", "Not Applicable"].map((v) => `<option value="${v}" ${p.checklist.subMeterSealStatus === v ? "selected" : ""}>${esc(v)}</option>`).join("")}
              </select>
            </div>
            <div>
              <label class="block text-[11px] text-slate-300 mb-1">Wall Paint &amp; Taps</label>
              <select data-chk-field="wallPaintAndTaps" ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-2.5 text-white ${lockedFieldCls}">
                ${["Fresh / Good Condition", "Minor Touch-up Needed", "Needs Repaint / Repair"].map((v) => `<option value="${v}" ${p.checklist.wallPaintAndTaps === v ? "selected" : ""}>${esc(v)}</option>`).join("")}
              </select>
            </div>
          </div>
          <div>
            <label class="block text-[11px] text-slate-300 mb-1">Remarks</label>
            <input type="text" data-chk-field="remarks" value="${esc(p.checklist.remarks)}" placeholder="Handover condition remarks..." ${lockedAttr} class="w-full h-9 rounded-lg border border-white/20 bg-slate-900/80 px-3 text-xs text-white ${lockedFieldCls}" />
          </div>
          <button type="button" data-action="save-checklist" data-testid="save-checklist-btn" ${lockedAttr} class="w-full h-10 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold text-slate-950 flex items-center justify-center gap-1.5 cursor-pointer transition">${iconHtml("save", "h-4 w-4")}<span>Save Checklist</span></button>
        </div>
      </div>
      ${
        state.profileFamilyModalOpen
          ? (() => {
              const fmDraft = state.profileFamilyFormDraft || { name: "", relation: "", age: "", mobile: "+91 ", aadhaar: "" };
              const editingFmId = String(state.profileFamilyEditId || "").trim();
              const isEditingFm = Boolean(editingFmId && p.familyMembers.some((m) => String(m.id || "") === editingFmId));
              const fmSaving = Boolean(state.profileFamilySaving);
              return `<div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
              <div class="w-full max-w-lg rounded-2xl border border-white/20 bg-slate-900 p-5 text-white shadow-2xl space-y-4">
                <div class="flex items-center justify-between border-b border-white/15 pb-3">
                  <h4 class="text-base font-bold">Family Member Details (${p.familyMembers.length})</h4>
                  <button type="button" data-action="close-family-modal" ${fmSaving ? "disabled" : ""} class="p-1.5 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-50 cursor-pointer">${iconHtml("x", "h-4 w-4")}</button>
                </div>
                <div class="grid grid-cols-2 gap-2.5 text-xs">
                  <input id="kh-fm-name" type="text" value="${esc(fmDraft.name || "")}" placeholder="Member Name *" ${fmSaving ? "disabled" : ""} class="h-9 rounded-lg border border-white/20 bg-slate-950 px-3 text-white disabled:opacity-60" />
                  <input id="kh-fm-rel" type="text" value="${esc(fmDraft.relation || "")}" placeholder="Relation (e.g. Spouse)" ${fmSaving ? "disabled" : ""} class="h-9 rounded-lg border border-white/20 bg-slate-950 px-3 text-white disabled:opacity-60" />
                  <input id="kh-fm-age" type="text" value="${esc(fmDraft.age || "")}" placeholder="Age" ${fmSaving ? "disabled" : ""} class="h-9 rounded-lg border border-white/20 bg-slate-950 px-3 text-white disabled:opacity-60" />
                  <input id="kh-fm-mob" type="tel" inputmode="numeric" maxlength="14" autocomplete="tel" data-kh-phone-input="true" value="${esc(fmDraft.mobile ? formatIndianPhoneDisplay(fmDraft.mobile) : "+91 ")}" placeholder="+91 9876543210" ${fmSaving ? "disabled" : ""} class="h-9 rounded-lg border border-white/20 bg-slate-950 px-3 font-mono text-white disabled:opacity-60" />
                  <input id="kh-fm-aadhaar" type="text" inputmode="numeric" maxlength="14" value="${esc(fmDraft.aadhaar ? formatAadhaarNumber(fmDraft.aadhaar) : "")}" placeholder="Aadhaar (XXXX-XXXX-XXXX)" ${fmSaving ? "disabled" : ""} class="col-span-2 h-9 rounded-lg border border-white/20 bg-slate-950 px-3 font-mono text-white disabled:opacity-60" />
                </div>
                ${
                  isEditingFm
                    ? `<span class="flex items-center gap-2">
                        <button type="button" data-action="save-edit-family-member" data-testid="save-edit-family-member-btn" ${fmSaving ? "disabled" : ""} class="flex-1 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-55 text-xs font-bold text-white cursor-pointer flex items-center justify-center gap-1.5">${fmSaving ? iconHtml("loader-2", "h-3.5 w-3.5 animate-spin") : iconHtml("check", "h-3.5 w-3.5")}<span>${fmSaving ? "Saving..." : "Save Changes"}</span></button>
                        <button type="button" data-action="cancel-edit-family-member" data-testid="cancel-edit-family-member-btn" ${fmSaving ? "disabled" : ""} class="h-9 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 disabled:opacity-55 px-4 text-xs font-bold text-slate-200 cursor-pointer">Cancel</button>
                      </span>`
                    : `<button type="button" data-action="add-family-member" data-testid="add-family-member-btn" ${fmSaving ? "disabled" : ""} class="w-full h-9 rounded-xl bg-[#007BFF] hover:bg-blue-500 disabled:opacity-55 text-xs font-bold text-white cursor-pointer flex items-center justify-center gap-1.5">${fmSaving ? `${iconHtml("loader-2", "h-3.5 w-3.5 animate-spin")}<span>Saving...</span>` : "<span>Add Family Member</span>"}</button>`
                }
                <div class="max-h-44 overflow-y-auto space-y-2" data-testid="family-members-list">
                  ${p.familyMembers
                    .map(
                      (fm) => {
                        const rowEditing = isEditingFm && String(fm.id || "") === editingFmId;
                        return `
                      <div data-testid="family-member-row-${esc(fm.id)}" class="flex items-center justify-between gap-2 rounded-xl border ${rowEditing ? "border-sky-400/60 bg-sky-500/15" : "border-white/15 bg-white/5"} px-3 py-2 text-xs">
                        <div class="min-w-0">
                          <div class="font-bold text-white truncate">${esc(fm.name)} (${esc(fm.relation)}) ${fm.age ? `· ${esc(fm.age)} yrs` : ""}${rowEditing ? ` <span class="ml-1 text-[10px] text-sky-300 font-semibold">[Editing]</span>` : ""}</div>
                          <div class="text-slate-300 font-mono truncate">${esc(fm.mobile || "No mobile")} ${fm.aadhaar ? `· ${esc(fm.aadhaar)}` : ""}</div>
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                          <button type="button" data-edit-fm="${esc(fm.id)}" data-testid="edit-fm-${esc(fm.id)}" ${fmSaving ? "disabled" : ""} aria-label="Edit ${esc(fm.name)}" title="Edit family member" class="p-1.5 text-sky-300 hover:bg-sky-500/20 disabled:opacity-50 rounded-lg cursor-pointer">${iconHtml("pencil", "h-3.5 w-3.5")}</button>
                          <button type="button" data-remove-fm="${esc(fm.id)}" data-testid="remove-fm-${esc(fm.id)}" ${fmSaving ? "disabled" : ""} aria-label="Delete ${esc(fm.name)}" title="Delete family member" class="p-1.5 text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 rounded-lg cursor-pointer">${iconHtml("trash-2", "h-3.5 w-3.5")}</button>
                        </div>
                      </div>`;
                      }
                    )
                    .join("")}
                </div>
              </div>
            </div>`;
            })()
          : ""
      }
      ${
        state.profileShiftModalOpen
          ? `<div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="kh-shift-modal-title" data-testid="shift-flat-modal">
              <div class="w-full max-w-xl rounded-2xl border border-white/20 bg-slate-900 p-5 sm:p-6 text-white shadow-2xl space-y-4 my-auto">
                <div class="flex items-start justify-between gap-3 border-b border-white/15 pb-3.5">
                  <div class="min-w-0">
                    <h4 id="kh-shift-modal-title" class="text-base font-extrabold tracking-tight flex items-center gap-2">${iconHtml("arrow-right-left", "h-4 w-4 text-amber-300")}<span>Shift Renter to Another Flat</span></h4>
                    <p class="text-xs text-slate-300 mt-1 truncate">From: <span class="font-bold text-white">${esc(property.name)} — ${esc(flat.flatName)}</span> · ${esc(p.renterName || flat.renterName || "Renter")}${flat.uniqueId || flat.renterId ? ` (${esc(flat.uniqueId || flat.renterId)})` : ""}</p>
                  </div>
                  <button type="button" data-action="close-shift-modal" aria-label="Close shift modal" ${state.profileShiftSubmitting ? "disabled" : ""} class="p-1.5 rounded-full bg-white/10 hover:bg-white/20 cursor-pointer disabled:opacity-40 shrink-0">${iconHtml("x", "h-4 w-4")}</button>
                </div>
                <div class="space-y-2">
                  <label for="kh-shift-property-filter" class="block text-xs font-semibold text-slate-300">Filter by Property</label>
                  <select id="kh-shift-property-filter" data-testid="shift-property-filter" ${state.profileShiftSubmitting ? "disabled" : ""} class="w-full h-10 rounded-xl border border-white/20 bg-slate-950 px-3 text-sm text-white">
                    ${
                      shiftVacantGroups.length === 0
                        ? `<option value="all" selected>No Vacant Flats Available (0)</option>`
                        : `<option value="all" ${activeShiftPropFilter === "all" ? "selected" : ""}>All Properties (${shiftVacantData.totalVacantCount} Vacant ${shiftVacantData.totalVacantCount === 1 ? "Flat" : "Flats"})</option>
                           ${shiftVacantGroups
                             .map(
                               (g) =>
                                 `<option value="${esc(g.property.id)}" ${activeShiftPropFilter === g.property.id ? "selected" : ""}>${esc(g.property.name)} (${g.vacantFlats.length} Vacant)</option>`
                             )
                             .join("")}`
                    }
                  </select>
                </div>
                <div class="space-y-3 max-h-72 overflow-y-auto pr-1" role="radiogroup" aria-label="Vacant destination flats grouped by property" data-testid="shift-vacant-list">
                  ${
                    shiftVacantData.groups.length === 0
                      ? `<div class="rounded-xl border border-white/15 bg-white/5 p-5 text-center text-xs text-slate-300">No properties found in the system.</div>`
                      : shiftVacantGroups.length === 0
                      ? `<div class="rounded-xl border border-white/15 bg-white/5 p-5 text-center text-xs text-slate-300">No vacant flats available across your properties.</div>`
                      : visibleShiftGroups
                          .map((g) => {
                            const vacCount = g.vacantFlats.length;
                            return `
                              <div class="rounded-xl border border-white/15 bg-white/5 overflow-hidden" data-testid="shift-prop-group-${esc(g.property.id)}">
                                <div class="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/10 bg-white/5">
                                  <div class="min-w-0">
                                    <div class="text-xs font-bold text-white truncate flex items-center gap-1.5">${iconHtml("building-2", "h-3.5 w-3.5 text-sky-300")}<span>${esc(g.property.name)}</span></div>
                                    ${g.property.address ? `<div class="text-[11px] text-slate-400 truncate mt-0.5">${esc(g.property.address)}</div>` : ""}
                                  </div>
                                  <span class="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${vacCount > 0 ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40" : "bg-white/10 text-slate-400 border border-white/15"}">${vacCount} Vacant</span>
                                </div>
                                <div class="p-2.5">
                                  ${
                                    vacCount === 0
                                      ? `<p class="text-[11px] text-slate-400 px-1 py-1">No vacant flats available in this property.</p>`
                                      : `<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                          ${g.vacantFlats
                                            .map((vf) => {
                                              const isSelected = state.profileShiftTargetFlatId === vf.id;
                                              const bhkText = vf.bhk?.rooms ? `${vf.bhk.rooms} BHK` : "";
                                              const locText = vf.bhk?.flatLocation ? String(vf.bhk.flatLocation).trim() : "";
                                              const subLine = [bhkText, locText].filter(Boolean).join(" · ");
                                              return `
                                                <button type="button" role="radio" aria-checked="${isSelected}" data-shift-select-flat="${esc(vf.id)}" data-testid="shift-flat-option-${esc(vf.id)}" ${state.profileShiftSubmitting ? "disabled" : ""} class="w-full text-left rounded-xl border px-3 py-2.5 transition cursor-pointer flex items-center justify-between gap-2 ${
                                                  isSelected
                                                    ? "border-[#007BFF] bg-sky-500/20 shadow-sm"
                                                    : "border-white/15 bg-white/5 hover:bg-white/10"
                                                }">
                                                  <div class="min-w-0">
                                                    <div class="text-xs font-bold text-white truncate">${esc(vf.flatName)}</div>
                                                    <div class="text-[11px] text-slate-400 truncate mt-0.5">${esc(subLine || "Vacant Unit")}</div>
                                                  </div>
                                                  <span class="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold ${isSelected ? "text-sky-300" : "text-emerald-300"}">
                                                    ${isSelected ? iconHtml("check-circle-2", "h-4 w-4") : "Vacant"}
                                                  </span>
                                                </button>`;
                                            })
                                            .join("")}
                                        </div>`
                                  }
                                </div>
                              </div>`;
                          })
                          .join("")
                  }
                </div>
                ${
                  shiftVacantData.totalVacantCount === 0
                    ? `<div class="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2.5 text-xs text-amber-200">All other flats across your properties currently have active renters. Add a new flat or vacate an existing flat before shifting.</div>`
                    : `<div class="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 space-y-1 text-[11px] text-slate-300" data-testid="shift-transfer-summary">
                        ${
                          selectedShiftFlat
                            ? `<div class="font-bold text-sky-300">Selected Target: ${esc(selectedShiftProp?.name || "")} — ${esc(selectedShiftFlat.flatName)}</div>`
                            : `<div class="font-semibold text-amber-300">Select a vacant flat above to enable shifting.</div>`
                        }
                        <p class="leading-relaxed">Transfers Full Renter Profile, Family Members, Aadhaar/KYC Documents, Rent Amount &amp; Fixed Utility Rates, and Move-In/Move-Out Checklist. Preserves target flat's name, meters, property address, UPI &amp; owner phone, and automatically resets <span class="font-semibold text-white">${esc(flat.flatName)}</span> to Vacant.</p>
                      </div>`
                }
                <div class="flex items-center justify-end gap-2 pt-1 border-t border-white/15">
                  <button type="button" data-action="close-shift-modal" ${state.profileShiftSubmitting ? "disabled" : ""} class="h-10 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 px-4 text-xs font-semibold cursor-pointer disabled:opacity-40">Cancel</button>
                  <button type="button" data-action="confirm-shift-flat" data-testid="confirm-shift-flat-btn" ${!selectedShiftFlat || state.profileShiftSubmitting ? "disabled" : ""} class="h-10 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-45 disabled:cursor-not-allowed px-5 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer transition">${iconHtml("arrow-right-left", "h-3.5 w-3.5")}<span>${state.profileShiftSubmitting ? "Shifting..." : "Confirm Shift"}</span></button>
                </div>
              </div>
            </div>`
          : ""
      }
    </div>`;
}

function renderTabRenterHistory(property, flat) {
  const merged = buildOrderedRenterHistoryEntries(property, flat, state.workspace.renterHistory);
  const q = state.rhSearch.trim().toLowerCase();
  const filtered = merged.filter((p) =>
    !q
      ? true
      : String(p.renterName || "").toLowerCase().includes(q) ||
        String(p.mobileNumber || "").toLowerCase().includes(q) ||
        String(p.aadhaarNumber || "").toLowerCase().includes(q) ||
        String(p.renterId || "").toLowerCase().includes(q)
  );
  const viewing = resolveViewingRenterProfile(state.rhViewingProfile, state.workspace);
  const viewingSummary = viewing ? buildRenterFinancialSummary(viewing.renterId, state.workspace.bills, viewing.status, viewing.flatId, viewing) : null;
  const viewingEligibility = viewing ? checkRenterReactivationEligibility(viewing, state.workspace.flats) : null;
  const savedLeaveReason = normalizeLeaveReason(viewing?.leaveReason);
  const viewingUid = resolveRenterRecordUniqueId(viewing);
  const isEditingLeaveReason = Boolean(state.rhLeaveReasonEditing);
  const leaveReasonDraft = String(state.rhLeaveReasonDraft ?? "");
  const leaveReasonSaving = Boolean(state.rhLeaveReasonSaving);
  const leaveReasonError = String(state.rhLeaveReasonError || "");
  const reactivateDraft = state.rhReactivateModal;
  const editing = state.rhEditingDraft;
  return `
    <div class="space-y-4" data-testid="tab-renter-history">
      <div class="kh-rh-panel-card rounded-2xl border border-blue-500 bg-slate-950/65 backdrop-blur-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div class="relative flex-1 min-w-[240px]">
          ${iconHtml("search", "pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400")}
          <input id="kh-rh-search" type="text" value="${esc(state.rhSearch)}" placeholder="Search active or left tenant name" class="w-full h-10 rounded-xl border border-white/20 bg-slate-900/80 pl-10 pr-10 text-sm text-white placeholder:text-slate-400 outline-none focus:border-[#007BFF]" />
          ${
            String(state.rhSearch || "").length > 0
              ? `<button type="button" id="kh-rh-search-clear" data-rh-search-clear="true" data-testid="rh-search-clear-btn" aria-label="Clear search" title="Clear search" class="kh-rh-search-clear-btn absolute right-2.5 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full inline-flex items-center justify-center text-slate-300 bg-white/10 hover:text-white hover:bg-white/20 transition cursor-pointer">${iconHtml("x", "h-3.5 w-3.5")}</button>`
              : ""
          }
        </div>
        <span class="text-xs font-mono text-slate-300">Showing ${filtered.length} tenant(s)</span>
      </div>
      <div class="space-y-4">
        ${
          filtered
            .map((prof) => {
              const summary = buildRenterFinancialSummary(prof.renterId, state.workspace.bills, prof.status, prof.flatId, prof);
              const expanded = state.rhExpandedId === prof.id;
              const isActive = prof.status === "Active";
              const isShiftedOut = prof.status === "Shifted";
              const isReactive =
                isActive &&
                typeof isReturningReactivatedRenterRecord === "function" &&
                isReturningReactivatedRenterRecord(prof, state.workspace.renterHistory);
              const shiftedToLabel = String(prof.shiftedToFlatName || "").trim();
              const shiftedFromLabel = String(prof.shiftedFromFlatName || "").trim();
              const presentFlatLabel = formatShiftFlatLabel(prof.propertyName || property?.name || "", prof.flatName || flat.flatName || "");
              const shiftTextDisplay =
                prof.status === "Left"
                  ? ""
                  : String(prof.shiftText || "").trim() ||
                    (isShiftedOut && shiftedToLabel
                      ? `Shifted to ${shiftedToLabel}`
                      : isActive && shiftedFromLabel
                      ? `Shifted from ${shiftedFromLabel} -> Present: ${presentFlatLabel}`
                      : "");
              const badgeClass = isReactive
                ? "kh-rh-reactive-badge bg-amber-500/25 text-amber-200 border border-amber-400/45"
                : isActive
                ? "kh-rh-active-badge bg-emerald-500/25 text-emerald-200 border border-emerald-400/40"
                : isShiftedOut
                ? "kh-rh-shifted-badge bg-gradient-to-r from-rose-500/25 to-orange-500/25 text-orange-200 border border-orange-400/50"
                : "kh-rh-left-badge bg-rose-500/25 text-rose-200 border border-rose-400/45";
              const badgeText = isReactive
                ? "Reactive"
                : isActive
                ? "Active"
                : isShiftedOut
                ? "Shifted"
                : "Left";
              const stayEndDisplay = isActive
                ? "Present"
                : formatDisplayDateDDMMYYYY(prof.endDate || prof.shiftedDate) || "Vacated";
              const statusTone = isShiftedOut
                ? "shifted"
                : !isActive
                ? "left"
                : summary.balance > 0
                ? "due"
                : summary.balance < 0
                ? "advance"
                : "settled";
              const balBoxCls =
                statusTone === "due"
                  ? "kh-rh-status-due border-rose-400/40 bg-rose-500/15"
                  : statusTone === "advance"
                  ? "kh-rh-status-adv border-sky-400/40 bg-sky-500/15"
                  : statusTone === "shifted"
                  ? "kh-rh-status-shifted border-emerald-400/40 bg-emerald-500/15"
                  : statusTone === "left"
                  ? "kh-rh-status-left border-slate-400/35 bg-slate-500/15"
                  : "kh-rh-status-settled border-emerald-400/40 bg-emerald-500/15";
              const balTextCls =
                statusTone === "due"
                  ? "text-rose-200"
                  : statusTone === "advance"
                  ? "text-sky-200"
                  : statusTone === "left"
                  ? "text-slate-200"
                  : "text-emerald-200";
              const ledgerDiff = roundMoney(summary.totalBilled - summary.totalPaid - summary.openingAdvance);
              const balTextLabel = isShiftedOut
                ? "Settled (₹0)"
                : !isActive
                ? "Reset on Leave (₹0)"
                : summary.balance > 0
                ? `Due ₹${formatINR(summary.balance)}`
                : summary.balance < 0
                ? `Overpaid ₹${formatINR(Math.abs(summary.balance))}`
                : "Settled (₹0)";
              const statusSubNote = isShiftedOut
                ? ledgerDiff > 0
                  ? `Shifted · Due ₹${formatINR(ledgerDiff)} carried`
                  : ledgerDiff < 0
                  ? `Shifted · Overpaid ₹${formatINR(Math.abs(ledgerDiff))} carried`
                  : "Shifted · Balance ₹0"
                : !isActive
                ? ledgerDiff > 0
                  ? `Closed · Prior due ₹${formatINR(ledgerDiff)}`
                  : ledgerDiff < 0
                  ? `Closed · Overpaid ₹${formatINR(Math.abs(ledgerDiff))}`
                  : "Moved out · Settled ₹0"
                : summary.balance > 0
                ? "Due amount · Pending"
                : summary.balance < 0
                ? "Overpaid · Advance credit"
                : "Due ₹0 · Overpaid ₹0";
              const billedMetaParts = [];
              if (summary.openingDue > 0) billedMetaParts.push(`+₹${formatINR(summary.openingDue)} opening due`);
              if (summary.totalAdditional > 0) billedMetaParts.push(`+₹${formatINR(summary.totalAdditional)} extra`);
              else if (summary.totalAdditional < 0) billedMetaParts.push(`-₹${formatINR(Math.abs(summary.totalAdditional))} discount`);
              const billedSubNote =
                billedMetaParts.length > 0
                  ? billedMetaParts.join(" · ")
                  : `${summary.billCount} ${summary.billCount === 1 ? "bill" : "bills"} (Rent + Util)`;
              const paidSubNote =
                summary.openingAdvance > 0
                  ? `+ ₹${formatINR(summary.openingAdvance)} opening adv.`
                  : summary.billCount > 0
                  ? `${summary.billCount} ${summary.billCount === 1 ? "receipt" : "receipts"} recorded`
                  : "No payments yet";
              const rentSubNote =
                summary.billCount > 0
                  ? `${summary.billCount} ${summary.billCount === 1 ? "month" : "months"} rent`
                  : "No rent billed";
              const utilParts = [];
              if (summary.totalElectricity > 0) utilParts.push(`E ₹${formatINR(summary.totalElectricity)}`);
              if (summary.totalPng > 0) utilParts.push(`G ₹${formatINR(summary.totalPng)}`);
              if (summary.totalWater > 0) utilParts.push(`W ₹${formatINR(summary.totalWater)}`);
              const utilSubNote = utilParts.length > 0 ? utilParts.join(" · ") : "Elec · Gas · Water";
              const shiftTagCls = isShiftedOut
                ? "border-orange-400/40 bg-orange-500/15 text-orange-200"
                : "border-sky-400/35 bg-sky-500/15 text-sky-200";
              return `
                <div class="kh-rh-panel-card rounded-2xl border border-blue-500 bg-slate-950/65 backdrop-blur-xl p-4 sm:p-5 space-y-4" data-testid="rh-card-${esc(prof.id)}">
                  <div class="flex flex-wrap items-start justify-between gap-3">
                    <div class="space-y-1">
                      <div class="flex flex-wrap items-center gap-2">
                        <h3 class="text-lg font-extrabold text-white">${esc(prof.renterName)}</h3>
                        <span data-testid="rh-status-badge-${esc(prof.id)}" class="rounded-lg px-2.5 py-0.5 text-[11px] font-bold tracking-wider uppercase ${badgeClass}">${esc(badgeText)}</span>
                        <span class="text-xs font-mono text-sky-300">Unique ID: ${esc(prof.uniqueId || prof.renterId)}</span>
                      </div>
                      ${
                        shiftTextDisplay
                          ? `<div data-testid="rh-shifted-from-tag-${esc(prof.id)}" class="kh-shifted-from-tag inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-[11px] font-semibold ${shiftTagCls}">${iconHtml("arrow-right-left", "h-3 w-3 shrink-0")}<span>${esc(shiftTextDisplay)}</span></div>`
                          : ""
                      }
                      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300 font-mono">
                        <span>Mobile: ${esc(prof.mobileNumber || "—")}</span>
                        <span>Aadhaar: ${esc(prof.aadhaarNumber || "—")}</span>
                        <span data-testid="rh-stay-${esc(prof.id)}">Stay: ${esc(formatDisplayDateDDMMYYYY(prof.joinDate) || "—")} to ${esc(stayEndDisplay)}</span>
                      </div>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                      ${
                        !isActive
                          ? `<button type="button" data-rh-view="${esc(prof.id)}" data-testid="rh-view-profile-${esc(prof.id)}" class="inline-flex items-center gap-1.5 rounded-xl bg-[#007BFF] hover:bg-blue-500 px-3.5 py-2 text-xs font-bold text-white cursor-pointer transition">${iconHtml("eye", "h-3.5 w-3.5")}<span>View Profile</span></button>
                      <button type="button" data-rh-edit="${esc(prof.id)}" data-testid="rh-edit-profile-${esc(prof.id)}" class="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 px-3.5 py-2 text-xs font-bold text-white cursor-pointer transition">${iconHtml("pencil", "h-3.5 w-3.5")}<span>Edit Profile</span></button>`
                          : `<button type="button" data-rh-delete="${esc(prof.id)}" data-testid="rh-delete-profile-${esc(prof.id)}" title="Delete Renter Record" class="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-3.5 py-2 text-xs font-bold text-white cursor-pointer transition">${iconHtml("trash-2", "h-3.5 w-3.5")}<span>Delete</span></button>`
                      }
                    </div>
                  </div>
                  <div class="kh-rh-summary-grid grid grid-flow-col auto-cols-[minmax(124px,1fr)] sm:grid-flow-row sm:grid-cols-5 overflow-x-auto rounded-xl border border-white/15 divide-x divide-white/15 font-mono tabular-nums" data-testid="rh-financial-summary-${esc(prof.id)}">
                    <div class="kh-rh-stat-card kh-rh-stat-billed min-w-0 px-2.5 md:px-3 py-2 flex flex-col justify-between gap-0.5 border-t-2 border-t-slate-400/50 bg-white/5" data-testid="rh-stat-billed">
                      <div class="kh-rh-stat-label font-sans text-[9px] font-bold uppercase tracking-wider leading-none whitespace-nowrap text-slate-400">TOTAL BILLED</div>
                      <div class="kh-rh-stat-val text-[12.5px] md:text-sm font-extrabold text-white break-words leading-tight">₹${formatINR(summary.totalBilled)}</div>
                      <div class="kh-rh-stat-sub font-sans text-[10px] leading-tight break-words text-slate-400" title="${esc(billedSubNote)}">${esc(billedSubNote)}</div>
                    </div>
                    <div class="kh-rh-stat-card kh-rh-stat-paid min-w-0 px-2.5 md:px-3 py-2 flex flex-col justify-between gap-0.5 border-t-2 border-t-emerald-400/70 bg-emerald-500/10" data-testid="rh-stat-paid">
                      <div class="kh-rh-stat-label font-sans text-[9px] font-bold uppercase tracking-wider leading-none whitespace-nowrap text-emerald-300">TOTAL AMOUNT PAID</div>
                      <div class="kh-rh-stat-val text-[12.5px] md:text-sm font-extrabold text-emerald-200 break-words leading-tight">₹${formatINR(summary.totalPaid)}</div>
                      <div class="kh-rh-stat-sub font-sans text-[10px] leading-tight break-words text-emerald-300/85" title="${esc(paidSubNote)}">${esc(paidSubNote)}</div>
                    </div>
                    <div class="kh-rh-stat-card kh-rh-stat-rent min-w-0 px-2.5 md:px-3 py-2 flex flex-col justify-between gap-0.5 border-t-2 border-t-sky-400/70 bg-sky-500/10" data-testid="rh-stat-rent">
                      <div class="kh-rh-stat-label font-sans text-[9px] font-bold uppercase tracking-wider leading-none whitespace-nowrap text-sky-300">TOTAL RENT</div>
                      <div class="kh-rh-stat-val text-[12.5px] md:text-sm font-extrabold text-sky-100 break-words leading-tight">₹${formatINR(summary.totalRent)}</div>
                      <div class="kh-rh-stat-sub font-sans text-[10px] leading-tight break-words text-sky-300/80" title="${esc(rentSubNote)}">${esc(rentSubNote)}</div>
                    </div>
                    <div class="kh-rh-stat-card kh-rh-stat-utility min-w-0 px-2.5 md:px-3 py-2 flex flex-col justify-between gap-0.5 border-t-2 border-t-amber-400/70 bg-amber-500/10" data-testid="rh-stat-utility">
                      <div class="kh-rh-stat-label font-sans text-[9px] font-bold uppercase tracking-wider leading-none whitespace-nowrap text-amber-300">TOTAL UTILITY</div>
                      <div class="kh-rh-stat-val text-[12.5px] md:text-sm font-extrabold text-amber-200 break-words leading-tight">₹${formatINR(summary.totalUtility)}</div>
                      <div class="kh-rh-stat-sub font-sans text-[10px] leading-tight break-words text-amber-300/85" title="${esc(utilSubNote)}">${esc(utilSubNote)}</div>
                    </div>
                    <div class="kh-rh-stat-card kh-rh-stat-status min-w-0 px-2.5 md:px-3 py-2 flex flex-col justify-between gap-0.5 border-t-2 ${balBoxCls}" data-testid="renter-history-balance" data-status-tone="${statusTone}">
                      <div class="kh-rh-stat-label font-sans text-[9px] font-bold uppercase tracking-wider leading-none whitespace-nowrap text-slate-200">STATUS</div>
                      <div class="kh-rh-stat-val text-[12.5px] md:text-sm font-extrabold ${balTextCls} break-words leading-tight">${esc(balTextLabel)}</div>
                      <div class="kh-rh-stat-sub font-sans text-[10px] leading-tight break-words text-slate-300" title="${esc(statusSubNote)}">${esc(statusSubNote)}</div>
                    </div>
                  </div>
                  <div class="rounded-xl border border-white/15 bg-slate-900/60 overflow-hidden">
                    <button type="button" data-rh-expand="${esc(prof.id)}" class="w-full flex items-center justify-between px-4 py-2.5 text-xs font-bold text-sky-200 hover:bg-white/5 cursor-pointer transition">
                      <span>Monthly Bills &amp; Invoices (${summary.bills.length}) - Click to View</span>
                      ${iconHtml(expanded ? "chevron-up" : "chevron-down", "h-4 w-4")}
                    </button>
                    ${
                      expanded
                        ? `<div class="divide-y divide-white/10 border-t border-white/10">
                            ${
                              summary.bills
                                .map(
                                  (b) => `
                                  <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                                    <div class="space-y-0.5">
                                      <div class="font-bold text-white">${esc(b.billingMonth)}${b.billingDate ? ` <span class="font-mono text-[11px] font-normal text-slate-300">· Issued ${esc(formatDisplayDateDDMMYYYY(b.billingDate))}</span>` : ""}</div>
                                      <div class="font-mono text-slate-300">Billed ₹${formatINR(b.grandTotalBilled)} · Paid ₹${formatINR(b.totalAmountPaid)}</div>
                                    </div>
                                    <div class="flex items-center gap-2">
                                      <span class="rounded-lg px-2 py-0.5 text-[11px] font-bold ${b.closingBalance > 0 ? "bg-rose-500/25 text-rose-200" : b.closingBalance < 0 ? "bg-sky-500/25 text-sky-200" : "bg-emerald-500/25 text-emerald-200"}">${b.closingBalance > 0 ? `Due ₹${formatINR(b.closingBalance)}` : b.closingBalance < 0 ? `Advance ₹${formatINR(Math.abs(b.closingBalance))}` : "Fully Paid"}</span>
                                      <button type="button" data-open-receipt="${esc(b.id)}" class="inline-flex items-center gap-1 rounded-lg bg-sky-600 hover:bg-sky-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer">${iconHtml("receipt", "h-3 w-3")}<span>Receipt</span></button>
                                    </div>
                                  </div>`
                                )
                                .join("") || `<p class="px-4 py-3 text-xs text-slate-400">No invoices found for this tenant.</p>`
                            }
                          </div>`
                        : ""
                    }
                  </div>
                </div>`;
            })
            .join("") || `<div class="kh-rh-panel-card rounded-2xl border border-blue-500 bg-slate-950/65 p-8 text-center text-sm text-slate-300">No active or left tenants matched your search.</div>`
        }
      </div>
      ${
        viewing && viewingSummary
          ? `<div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4 overflow-y-auto" role="dialog" aria-modal="true" data-testid="rh-view-profile-modal">
              <div class="w-full max-w-4xl rounded-3xl border border-white/20 bg-slate-900 text-white shadow-2xl overflow-hidden my-auto">
                <div class="flex flex-wrap items-center justify-between border-b border-white/15 bg-slate-950/80 px-4 sm:px-6 py-4 gap-3">
                  <div class="flex items-center gap-2.5 min-w-0">${iconHtml("user-check", "h-5 w-5 text-sky-400 shrink-0")}<div class="min-w-0"><h3 class="text-lg font-extrabold truncate">${esc(viewing.renterName)}</h3><p class="text-xs text-slate-300 truncate">${esc(viewing.propertyName)} — ${esc(viewing.flatName)} · Unique ID: ${esc(viewing.uniqueId || viewing.renterId)} (${esc(viewing.status)})</p></div></div>
                  <div class="flex flex-wrap items-center justify-end gap-2 shrink-0">
                    <button type="button" data-rh-delete="${esc(viewing.id)}" data-testid="rh-delete-profile-${esc(viewing.id)}" title="Delete Renter Record" class="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-3.5 py-2 text-xs font-bold text-white cursor-pointer transition whitespace-nowrap">${iconHtml("trash-2", "h-3.5 w-3.5")}<span>Delete</span></button>
                    ${
                      isLeftStatusRecord(viewing)
                        ? viewingEligibility?.canReactivate
                          ? `<button type="button" data-action="open-rh-reactivate" data-testid="rh-reactivate-renter-btn" class="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white cursor-pointer transition whitespace-nowrap">${iconHtml("user-plus", "h-4 w-4")}<span>Reactivate Renter</span></button>`
                          : `<button type="button" disabled title="${esc(viewingEligibility?.error || "Renter is already active")}" data-testid="rh-reactivate-already-active-btn" class="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-400 opacity-60 cursor-not-allowed whitespace-nowrap">${iconHtml("user-check", "h-4 w-4")}<span>Already Active</span></button>`
                        : ""
                    }
                    <button type="button" data-action="close-rh-view" aria-label="Close profile" class="h-9 w-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer">${iconHtml("x", "h-4.5 w-4.5")}</button>
                  </div>
                </div>
                <div class="p-6 max-h-[78vh] overflow-y-auto space-y-5">
                  <div class="kh-leave-reason-section w-full rounded-2xl border border-white/15 bg-white/5 p-4 space-y-3" data-testid="rh-leave-reason-section">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div class="flex items-center gap-2">
                        <span class="kh-leave-reason-heading text-xs font-bold uppercase tracking-wider text-rose-300">Reason for Leaving</span>
                        ${savedLeaveReason && viewingUid ? `<span class="kh-leave-reason-uid text-[11px] font-mono text-slate-400">Unique ID: ${esc(viewingUid)}</span>` : ""}
                      </div>
                      ${
                        !isEditingLeaveReason && !savedLeaveReason
                          ? `<button type="button" data-action="rh-leave-reason-add" data-testid="rh-leave-reason-add-btn" class="kh-leave-reason-add-btn inline-flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 px-3 py-1.5 text-xs font-bold text-sky-200 cursor-pointer transition">+ Add Reason</button>`
                          : ""
                      }
                    </div>
                    ${
                      isEditingLeaveReason
                        ? `<div class="space-y-2.5" data-testid="rh-leave-reason-editor">
                             <input
                               id="kh-rh-leave-reason-input"
                               data-testid="rh-leave-reason-input"
                               type="text"
                               maxlength="500"
                               value="${esc(leaveReasonDraft)}"
                               placeholder="Enter reason for leaving..."
                               ${leaveReasonSaving ? "disabled" : ""}
                               class="w-full h-10 rounded-xl border border-white/20 bg-slate-950/70 px-3.5 text-sm text-white placeholder:text-slate-400 outline-none focus:border-[#007BFF]"
                             />
                             ${leaveReasonError ? `<div class="text-xs font-medium text-rose-300" data-testid="rh-leave-reason-error">${esc(leaveReasonError)}</div>` : ""}
                             <div class="flex flex-wrap items-center justify-end gap-2">
                               <button type="button" data-action="rh-leave-reason-cancel" data-testid="rh-leave-reason-cancel-btn" ${leaveReasonSaving ? "disabled" : ""} class="h-9 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 px-4 text-xs font-semibold text-white cursor-pointer transition disabled:opacity-50">Cancel</button>
                               <button type="button" data-action="rh-leave-reason-save" data-testid="rh-leave-reason-save-btn" ${leaveReasonSaving ? "disabled" : ""} class="h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 text-xs font-bold text-white cursor-pointer transition disabled:opacity-50 inline-flex items-center gap-1.5">${leaveReasonSaving ? "Saving..." : `${iconHtml("check", "h-3.5 w-3.5")}<span>Save</span>`}</button>
                             </div>
                           </div>`
                        : savedLeaveReason
                        ? `<div class="kh-leave-reason-box flex flex-wrap items-start justify-between gap-3 rounded-xl border border-white/15 bg-slate-950/55 px-4 py-3" data-testid="rh-leave-reason-display">
                             <p class="text-sm text-slate-100 leading-relaxed break-words flex-1 min-w-[200px]" data-testid="rh-leave-reason-text">${esc(savedLeaveReason)}</p>
                             <div class="flex items-center gap-2 shrink-0">
                               <button type="button" data-action="rh-leave-reason-edit" data-testid="rh-leave-reason-edit-btn" ${leaveReasonSaving ? "disabled" : ""} class="kh-leave-reason-edit-btn inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-bold text-white cursor-pointer transition">${iconHtml("pencil", "h-3 w-3")}<span>Edit</span></button>
                               <button type="button" data-action="rh-leave-reason-delete" data-testid="rh-leave-reason-delete-btn" ${leaveReasonSaving ? "disabled" : ""} class="kh-leave-reason-delete-btn inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 hover:bg-rose-500/35 px-3 py-1.5 text-xs font-bold text-rose-200 cursor-pointer transition">${iconHtml("trash-2", "h-3 w-3")}<span>Delete</span></button>
                             </div>
                           </div>`
                        : `<p class="text-xs text-slate-400" data-testid="rh-leave-reason-empty">No reason recorded yet.</p>`
                    }
                  </div>
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div class="rounded-2xl border border-white/15 bg-white/5 p-4 space-y-1.5">
                      <div class="font-bold text-sky-300 uppercase tracking-wider mb-2">Personal Details</div>
                      <div>Mobile: <span class="font-mono text-white">${esc(viewing.mobileNumber || "—")}</span></div>
                      <div>Alt Mobile: <span class="font-mono text-white">${esc(viewing.altMobileNumber || "—")}</span></div>
                      <div>Aadhaar: <span class="font-mono text-white">${esc(viewing.aadhaarNumber || "—")}</span></div>
                      <div>Address: <span class="text-slate-200">${esc(viewing.address || "—")}</span></div>
                      <div>Family Members: <span class="font-mono text-white">${viewing.totalFamilyMembers || 1}</span></div>
                      <div>Payment Mode: <span class="text-white">${esc(viewing.rentPaymentMode || "Advance")}</span></div>
                      ${
                        Array.isArray(viewing.familyMembers) && viewing.familyMembers.length > 0
                          ? `<div class="pt-1.5 border-t border-white/10 space-y-1" data-testid="renter-history-family-profiles">
                              <div class="text-[11px] font-semibold text-sky-200">Recorded Family Profiles (${viewing.familyMembers.length}):</div>
                              ${viewing.familyMembers
                                .map((fm) => {
                                  const metaParts = [
                                    fm.relation || "Family",
                                    fm.age ? `${fm.age} yrs` : "",
                                  ].filter(Boolean);
                                  const extraParts = [
                                    fm.mobile ? `Mob: ${fm.mobile}` : "",
                                    fm.aadhaar ? `Aadhaar: ${fm.aadhaar}` : "",
                                  ].filter(Boolean);
                                  return `<div data-testid="rh-family-member-${esc(fm.id || fm.name)}" class="rounded-lg border border-white/10 bg-slate-900/50 px-2.5 py-1.5 text-[11px] text-slate-300">
                                    <div class="font-semibold text-white">${esc(fm.name)} <span class="font-normal text-slate-400">(${esc(metaParts.join(" · "))})</span></div>
                                    ${extraParts.length > 0 ? `<div class="font-mono text-[10px] text-slate-300 mt-0.5">${esc(extraParts.join(" · "))}</div>` : ""}
                                  </div>`;
                                })
                                .join("")}
                            </div>`
                          : ""
                      }
                    </div>
                    <div class="rounded-2xl border border-white/15 bg-white/5 p-4 space-y-1.5">
                      <div class="font-bold text-amber-300 uppercase tracking-wider mb-2">Rent, Utility Rates &amp; Stay</div>
                      <div>Monthly Rent: <span class="font-mono text-white">${viewing.rentAmount === "" || viewing.rentAmount == null ? "—" : `₹${formatINR(viewing.rentAmount)}`}</span></div>
                      <div>Electricity Fixed Rate: <span class="font-mono text-white">${viewing.electricityFixedRate === "" || viewing.electricityFixedRate == null ? "—" : `₹${formatINR(viewing.electricityFixedRate)}/Unit`}</span></div>
                      <div>PNG Gas Fixed Rate: <span class="font-mono text-white">${viewing.pngFixedRate === "" || viewing.pngFixedRate == null ? "—" : `₹${formatINR(viewing.pngFixedRate)}/Unit`}</span></div>
                      <div>Water Fixed Rate: <span class="font-mono text-white">${viewing.waterFixedRate === "" || viewing.waterFixedRate == null ? "—" : `₹${formatINR(viewing.waterFixedRate)}/Unit`}</span></div>
                      <div>Electricity Meter: <span class="font-mono text-white">${esc(viewing.electricityMeterNumber || "—")}</span></div>
                      <div>PNG Gas Meter: <span class="font-mono text-white">${esc(viewing.pngMeterNumber || "—")}</span></div>
                      <div>Water Meter: <span class="font-mono text-white">${esc(viewing.waterMeterNumber || "—")}</span></div>
                      <div>Join Date: <span class="font-mono text-white">${esc(formatDisplayDateDDMMYYYY(viewing.joinDate) || "—")}</span></div>
                      <div>End Date: <span class="font-mono text-white">${esc(viewing.status === "Active" ? "Active" : (formatDisplayDateDDMMYYYY(viewing.endDate || viewing.shiftedDate) || "Vacated"))}</span></div>
                      ${viewing.status !== "Left" && viewing.shiftText ? `<div>Transfer Info: <span class="font-mono text-sky-200">${esc(viewing.shiftText)}</span></div>` : ""}
                      ${viewing.status !== "Left" && !viewing.shiftText && viewing.shiftedFromFlatName ? `<div>Shifted From: <span class="font-mono text-sky-200">${esc(viewing.shiftedFromFlatName)}</span></div>` : ""}
                      ${viewing.status !== "Left" && !viewing.shiftText && viewing.shiftedToFlatName ? `<div>Shifted To: <span class="font-mono text-orange-200">${esc(viewing.shiftedToFlatName)}</span></div>` : ""}
                    </div>
                  </div>
                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    ${[
                      { key: "renterPhoto", label: "1. Renter Profile Photo", url: viewing.renterPhotoUrl },
                      { key: "aadhaarFront", label: "2. Aadhaar Front", url: viewing.aadhaarFrontUrl },
                      { key: "aadhaarBack", label: "3. Aadhaar Back", url: viewing.aadhaarBackUrl },
                    ]
                      .map((doc) => {
                        const imgUrl = doc.url ? (resolveRenterAvatarUrl(doc.url) || doc.url) : "";
                        const isRenterPhoto = doc.key === "renterPhoto";
                        const frameSizeCls = isRenterPhoto ? "w-32 h-32 mx-auto rounded-full" : "w-full h-32 rounded-xl";
                        const imgCls = isRenterPhoto ? "w-full h-full object-cover object-top" : "w-full h-full object-cover";
                        return `
                          <div class="rounded-2xl border border-white/15 bg-white/5 p-3 space-y-2 ${isRenterPhoto ? "flex flex-col" : ""}">
                            <div class="text-xs font-bold text-slate-200">${doc.label}</div>
                            ${
                              imgUrl
                                ? `<button type="button" data-zoom-url="${esc(imgUrl)}" data-zoom-title="${esc(doc.label)}" class="relative ${frameSizeCls} overflow-hidden border border-white/20 group cursor-pointer block"><img src="${esc(imgUrl)}" alt="${doc.label}" class="${imgCls}" /><span class="absolute inset-0 bg-slate-950/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">${iconHtml("zoom-in", "h-5 w-5 text-white")}</span></button>`
                                : `<div class="${frameSizeCls} border border-dashed border-white/20 bg-slate-950/50 flex items-center justify-center text-xs text-slate-400 text-center px-2">Not Uploaded Yet</div>`
                            }
                          </div>`;
                      })
                      .join("")}
                  </div>
                </div>
              </div>
            </div>`
          : ""
      }
      ${
        editing
          ? `<div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4 overflow-y-auto" role="dialog" aria-modal="true" data-testid="rh-edit-profile-modal">
              <div class="w-full max-w-4xl rounded-3xl border border-white/20 bg-slate-900 text-white shadow-2xl overflow-hidden my-auto">
                <div class="flex items-center justify-between border-b border-white/15 bg-slate-950/80 px-6 py-4">
                  <div class="flex items-center gap-2.5">
                    ${iconHtml("pencil", "h-5 w-5 text-sky-400")}
                    <div>
                      <div class="flex items-center gap-2">
                        <h3 class="text-lg font-extrabold">Edit Renter Profile</h3>
                        <span class="rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${editing.status === "Active" ? "bg-emerald-500/25 text-emerald-200 border border-emerald-400/40" : "bg-slate-600/50 text-slate-200 border border-white/20"}">${esc(editing.status || "Left")}</span>
                      </div>
                      <p class="text-xs text-slate-300">${esc(editing.propertyName || property.name)} — ${esc(editing.flatName || flat.flatName)} · Unique ID: ${esc(editing.uniqueId || editing.renterId || "—")}</p>
                    </div>
                  </div>
                  <button type="button" data-action="close-rh-edit" class="h-9 w-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer">${iconHtml("x", "h-4.5 w-4.5")}</button>
                </div>
                <div class="p-6 max-h-[78vh] overflow-y-auto space-y-5 text-xs">
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div class="rounded-2xl border border-white/15 bg-white/5 p-4 space-y-3">
                      <div class="font-bold text-sky-300 uppercase tracking-wider">1. Renter Profile Details</div>
                      <div>
                        <label class="block text-[11px] text-slate-300 mb-1">Renter Name *</label>
                        <input type="text" data-rh-edit-field="renterName" data-testid="rh-edit-renterName" value="${esc(editing.renterName)}" class="w-full h-9 rounded-lg border border-white/20 bg-slate-950 px-3 text-white outline-none focus:border-[#007BFF]" />
                      </div>
                      <div class="grid grid-cols-2 gap-2.5">
                        <div>
                          <label class="block text-[11px] text-slate-300 mb-1">Mobile Number (+91)</label>
                          <input type="tel" inputmode="numeric" maxlength="14" autocomplete="tel" data-kh-phone-input="true" data-rh-edit-field="mobileNumber" data-testid="rh-edit-mobileNumber" value="${esc(formatIndianPhoneDisplay(editing.mobileNumber))}" placeholder="+91 9876543210" class="w-full h-9 rounded-lg border border-white/20 bg-slate-950 px-3 font-mono text-white outline-none focus:border-[#007BFF]" />
                        </div>
                        <div>
                          <label class="block text-[11px] text-slate-300 mb-1">Alternative Mobile</label>
                          <input type="tel" inputmode="numeric" maxlength="14" autocomplete="tel" data-kh-phone-input="true" data-rh-edit-field="altMobileNumber" data-testid="rh-edit-altMobileNumber" value="${esc(formatIndianPhoneDisplay(editing.altMobileNumber))}" placeholder="+91 9876543210" class="w-full h-9 rounded-lg border border-white/20 bg-slate-950 px-3 font-mono text-white outline-none focus:border-[#007BFF]" />
                        </div>
                      </div>
                      <div>
                        <label class="block text-[11px] text-slate-300 mb-1">Aadhaar Card Number</label>
                        <input type="text" data-rh-edit-field="aadhaarNumber" data-testid="rh-edit-aadhaarNumber" value="${esc(editing.aadhaarNumber)}" placeholder="XXXX-XXXX-XXXX" class="w-full h-9 rounded-lg border border-white/20 bg-slate-950 px-3 font-mono text-white outline-none focus:border-[#007BFF]" />
                      </div>
                      <div>
                        <label class="block text-[11px] text-slate-300 mb-1">Address</label>
                        <textarea rows="2" data-rh-edit-field="address" data-testid="rh-edit-address" class="w-full rounded-lg border border-white/20 bg-slate-950 px-3 py-1.5 text-white outline-none focus:border-[#007BFF]">${esc(editing.address)}</textarea>
                      </div>
                      <div class="grid grid-cols-2 gap-2.5">
                        <div>
                          <label class="block text-[11px] text-slate-300 mb-1">Rent Payment Mode</label>
                          <select data-rh-edit-field="rentPaymentMode" class="w-full h-9 rounded-lg border border-white/20 bg-slate-950 px-2.5 text-white">
                            <option value="Advance" ${editing.rentPaymentMode !== "Rent in Arrears" ? "selected" : ""}>Advance</option>
                            <option value="Rent in Arrears" ${editing.rentPaymentMode === "Rent in Arrears" ? "selected" : ""}>Rent in Arrears</option>
                          </select>
                        </div>
                        <div>
                          <label class="block text-[11px] text-slate-300 mb-1">Total Family Members</label>
                          <input type="number" min="1" data-rh-edit-field="totalFamilyMembers" value="${editing.totalFamilyMembers || 1}" class="w-full h-9 rounded-lg border border-white/20 bg-slate-950 px-3 font-mono text-white" />
                        </div>
                      </div>
                    </div>
                    <div class="rounded-2xl border border-white/15 bg-white/5 p-4 space-y-3">
                      <div class="font-bold text-emerald-300 uppercase tracking-wider">2. Stay Dates &amp; Rent / Utility Rates</div>
                      <div class="grid grid-cols-2 gap-2.5">
                        <div>
                          <label class="block text-[11px] text-slate-300 mb-1">Join Date</label>
                          <input type="date" data-rh-edit-field="joinDate" data-testid="rh-edit-joinDate" value="${esc(editing.joinDate)}" class="w-full h-9 rounded-lg border border-white/20 bg-slate-950 px-2.5 font-mono text-white" />
                          ${editing.joinDate ? `<div class="mt-0.5 text-[10px] font-mono text-slate-400" data-testid="rh-edit-join-date-formatted">${esc(formatDisplayDateDDMMYYYY(editing.joinDate))}</div>` : ""}
                        </div>
                        <div>
                          <label class="block text-[11px] text-slate-300 mb-1">End Date</label>
                          <input type="date" data-rh-edit-field="endDate" data-testid="rh-edit-endDate" value="${esc(editing.endDate)}" class="w-full h-9 rounded-lg border border-white/20 bg-slate-950 px-2.5 font-mono text-white" />
                          ${editing.endDate ? `<div class="mt-0.5 text-[10px] font-mono text-slate-400" data-testid="rh-edit-end-date-formatted">${esc(formatDisplayDateDDMMYYYY(editing.endDate))}</div>` : ""}
                        </div>
                      </div>
                      <div class="grid grid-cols-2 gap-2.5">
                        <div>
                          <label class="block text-[11px] text-slate-300 mb-1">Monthly Rent (₹)</label>
                          <input type="number" min="0" data-rh-edit-field="rentAmount" data-testid="rh-edit-rentAmount" value="${editing.rentAmount ?? 0}" class="w-full h-9 rounded-lg border border-white/20 bg-slate-950 px-3 font-mono text-white" />
                        </div>
                        <div>
                          <label class="block text-[11px] text-slate-300 mb-1">Electricity Fixed Rate (₹)</label>
                          <input type="number" min="0" step="0.5" data-rh-edit-field="electricityFixedRate" data-testid="rh-edit-electricityFixedRate" value="${editing.electricityFixedRate ?? 0}" class="w-full h-9 rounded-lg border border-white/20 bg-slate-950 px-3 font-mono text-white" />
                        </div>
                        <div>
                          <label class="block text-[11px] text-slate-300 mb-1">PNG Fixed Rate (₹/Unit)</label>
                          <input type="number" min="0" step="0.5" data-rh-edit-field="pngFixedRate" data-testid="rh-edit-pngFixedRate" value="${editing.pngFixedRate ?? 0}" class="w-full h-9 rounded-lg border border-white/20 bg-slate-950 px-3 font-mono text-white" />
                        </div>
                        <div>
                          <label class="block text-[11px] text-slate-300 mb-1">Water Fixed Rate (₹/Unit)</label>
                          <input type="number" min="0" step="0.5" data-rh-edit-field="waterFixedRate" data-testid="rh-edit-waterFixedRate" value="${editing.waterFixedRate ?? 0}" class="w-full h-9 rounded-lg border border-white/20 bg-slate-950 px-3 font-mono text-white" />
                        </div>
                      </div>
                      <div class="rounded-xl border border-white/10 bg-slate-950/50 p-3 text-[11px] text-slate-300 leading-relaxed">
                        Updates saved here apply directly to this historical renter record without altering the current flat occupant or permanent flat details.
                      </div>
                    </div>
                  </div>
                  <div class="rounded-2xl border border-white/15 bg-white/5 p-4 space-y-3">
                    <div class="flex items-center justify-between">
                      <div class="font-bold text-amber-300 uppercase tracking-wider">3. Renter &amp; Aadhaar Documents</div>
                      <span class="font-mono text-[11px] text-amber-200">${[editing.renterPhotoUrl, editing.aadhaarFrontUrl, editing.aadhaarBackUrl].filter(Boolean).length}/3 Uploaded</span>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      ${[
                        { key: "renterPhoto", urlField: "renterPhotoUrl", label: "Renter Photo", url: editing.renterPhotoUrl },
                        { key: "aadhaarFront", urlField: "aadhaarFrontUrl", label: "Aadhaar Card (Front)", url: editing.aadhaarFrontUrl },
                        { key: "aadhaarBack", urlField: "aadhaarBackUrl", label: "Aadhaar Card (Back)", url: editing.aadhaarBackUrl },
                      ]
                        .map((doc) => {
                          const imgUrl = doc.url ? (resolveRenterAvatarUrl(doc.url) || doc.url) : "";
                          const isUploading = state.rhDocUploadingSlot === doc.key;
                          const isRenterPhoto = doc.key === "renterPhoto";
                          const frameSizeCls = isRenterPhoto ? "w-28 h-28 mx-auto rounded-full" : "w-full h-28 rounded-lg";
                          const imgCls = isRenterPhoto ? "w-full h-full object-cover object-top" : "w-full h-full object-cover";
                          return `
                            <div class="rounded-xl border border-white/15 bg-slate-950/60 p-3 space-y-2.5 ${isRenterPhoto ? "flex flex-col" : ""}" data-testid="rh-edit-doc-card-${doc.key}">
                              <div class="text-xs font-bold text-white truncate">${doc.label}</div>
                              ${
                                imgUrl
                                  ? `<button type="button" data-zoom-url="${esc(imgUrl)}" data-zoom-title="${esc(doc.label)}" class="relative ${frameSizeCls} overflow-hidden border border-white/20 group cursor-pointer block"><img src="${esc(imgUrl)}" alt="${esc(doc.label)}" class="${imgCls}" /><span class="absolute inset-0 bg-slate-950/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">${iconHtml("zoom-in", "h-5 w-5 text-white")}</span></button>`
                                  : `<div class="${frameSizeCls} border border-dashed border-white/20 bg-slate-900/60 flex items-center justify-center text-[11px] text-slate-400 text-center px-2">${isUploading ? "Uploading..." : "No Photo"}</div>`
                              }
                              <div class="flex flex-wrap items-center gap-1.5">
                                <label class="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/20 hover:bg-sky-500/30 px-2.5 py-1.5 text-[11px] font-bold text-sky-100 cursor-pointer transition">
                                  ${iconHtml("camera", "h-3.5 w-3.5")}
                                  <span>${isUploading ? "Uploading..." : imgUrl ? "Replace" : "Upload Photo"}</span>
                                  <input type="file" accept="image/*" class="hidden" data-rh-doc-upload="${doc.key}" data-testid="rh-doc-upload-${doc.key}" ${isUploading ? "disabled" : ""} />
                                </label>
                                ${
                                  imgUrl
                                    ? `<button type="button" data-rh-doc-delete="${doc.key}" data-testid="rh-doc-delete-${doc.key}" class="inline-flex items-center justify-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 hover:bg-rose-500/30 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 cursor-pointer transition">${iconHtml("trash-2", "h-3.5 w-3.5")}<span>Delete</span></button>`
                                    : ""
                                }
                              </div>
                            </div>`;
                        })
                        .join("")}
                    </div>
                  </div>
                  <div class="flex items-center justify-end gap-2.5 pt-2 border-t border-white/15">
                    <button type="button" data-action="close-rh-edit" class="h-10 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 px-4 text-xs font-bold text-white cursor-pointer transition">Cancel</button>
                    <button type="button" data-action="save-rh-edit-profile" data-testid="rh-save-edit-profile-btn" class="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition">${iconHtml("save", "h-4 w-4")}<span>Save Changes</span></button>
                  </div>
                </div>
              </div>
            </div>`
          : ""
      }
      ${
        reactivateDraft && reactivateDraft.record
          ? (() => {
              const rec = reactivateDraft.record;
              const vacantData = buildVacantFlatsByProperty(state.workspace.properties, state.workspace.flats, "");
              const vacantPropertyGroups = vacantData.groups.filter((g) => g.vacantFlats.length > 0);
              const selectedPropGroup =
                vacantPropertyGroups.find((g) => g.property.id === reactivateDraft.targetPropertyId) ||
                vacantPropertyGroups[0] ||
                null;
              const vacantFlatsForSelectedProp = selectedPropGroup ? selectedPropGroup.vacantFlats : [];
              const hasVacant = vacantPropertyGroups.length > 0 && vacantFlatsForSelectedProp.length > 0;
              return `
                <div class="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4 overflow-y-auto" role="dialog" aria-modal="true" aria-label="Reactivate Renter" data-testid="rh-reactivate-modal">
                  <div class="w-full max-w-lg rounded-3xl border border-white/20 bg-slate-900 text-white shadow-2xl overflow-hidden my-auto">
                    <div class="flex items-center justify-between border-b border-white/15 bg-slate-950/80 px-5 py-4">
                      <div class="flex items-center gap-2 font-bold">${iconHtml("user-plus", "h-4.5 w-4.5 text-emerald-400")}<span>Reactivate Renter</span></div>
                      <button type="button" data-action="close-rh-reactivate" aria-label="Close reactivate modal" ${reactivateDraft.submitting ? "disabled" : ""} class="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer disabled:opacity-40">${iconHtml("x", "h-4 w-4")}</button>
                    </div>
                    <div class="p-5 space-y-4 text-sm">
                      <div class="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs space-y-1">
                        <div class="font-bold text-emerald-200">${esc(rec.renterName)} <span class="font-mono text-sky-300 ml-1">(${esc(rec.uniqueId || rec.renterId || "No ID")})</span></div>
                        <div class="text-slate-300">Creates a brand-new <span class="font-semibold text-emerald-200">Active</span> entry by copying only personal details &amp; KYC documents. Past <span class="font-semibold text-white">Left</span> history remains untouched.</div>
                      </div>
                      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label for="kh-rh-reactivate-property" class="block text-xs text-slate-300 mb-1">Property *</label>
                          <select id="kh-rh-reactivate-property" data-rh-reactivate-field="targetPropertyId" data-testid="rh-reactivate-property-select" ${!hasVacant || reactivateDraft.submitting ? "disabled" : ""} class="w-full h-10 rounded-xl border border-white/20 bg-slate-950 px-3 text-white">
                            ${
                              hasVacant
                                ? vacantPropertyGroups
                                    .map((g) => `<option value="${esc(g.property.id)}" ${g.property.id === selectedPropGroup?.property.id ? "selected" : ""}>${esc(g.property.name)} (${g.vacantFlats.length} vacant)</option>`)
                                    .join("")
                                : `<option value="">No properties with vacant flats</option>`
                            }
                          </select>
                        </div>
                        <div>
                          <label for="kh-rh-reactivate-flat" class="block text-xs text-slate-300 mb-1">Vacant Flat *</label>
                          <select id="kh-rh-reactivate-flat" data-rh-reactivate-field="targetFlatId" data-testid="rh-reactivate-flat-select" ${!hasVacant || reactivateDraft.submitting ? "disabled" : ""} class="w-full h-10 rounded-xl border border-white/20 bg-slate-950 px-3 text-white">
                            ${
                              hasVacant
                                ? vacantFlatsForSelectedProp
                                    .map((vf) => `<option value="${esc(vf.id)}" ${vf.id === reactivateDraft.targetFlatId ? "selected" : ""}>${esc(vf.flatName)}${vf.id === rec.flatId ? " (Previous Flat · Vacant)" : " (Vacant)"}</option>`)
                                    .join("")
                                : `<option value="">No vacant flats available</option>`
                            }
                          </select>
                        </div>
                      </div>
                      <div>
                        <label for="kh-rh-reactivate-join" class="block text-xs text-slate-300 mb-1">New Join Date *</label>
                        <input id="kh-rh-reactivate-join" type="date" data-rh-reactivate-field="joinDate" data-testid="rh-reactivate-join-input" value="${esc(reactivateDraft.joinDate)}" ${reactivateDraft.submitting ? "disabled" : ""} class="w-full h-10 rounded-xl border border-white/20 bg-slate-950 px-3 font-mono text-white" />
                      </div>
                      <div class="rounded-xl border border-sky-400/25 bg-sky-500/10 px-3.5 py-2.5 text-[11px] text-sky-100 leading-relaxed space-y-1">
                        <div class="font-bold text-sky-200">Fresh Financial &amp; Meter Setup</div>
                        <div>Base Rent, Electricity Rate, PNG Gas Rate, Water Rate, and all Meter Readings will start <span class="font-semibold text-white">blank</span> so you can enter fresh values for the newly assigned flat.</div>
                      </div>
                      ${
                        !hasVacant
                          ? `<div class="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs text-amber-200">No vacant flats are available right now. All flats are currently assigned to active renters.</div>`
                          : ""
                      }
                      <div class="flex items-center justify-end gap-2 pt-2 border-t border-white/15">
                        <button type="button" data-action="close-rh-reactivate" ${reactivateDraft.submitting ? "disabled" : ""} class="h-10 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 px-4 text-xs font-semibold cursor-pointer disabled:opacity-40">Cancel</button>
                        <button type="button" data-action="confirm-rh-reactivate" data-testid="confirm-rh-reactivate-btn" ${!hasVacant || !reactivateDraft.targetFlatId || reactivateDraft.submitting ? "disabled" : ""} class="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 disabled:cursor-not-allowed px-5 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition">${iconHtml("user-plus", "h-4 w-4")}<span>${reactivateDraft.submitting ? "Reactivating..." : "Confirm Reactivate"}</span></button>
                      </div>
                    </div>
                  </div>
                </div>`;
            })()
          : ""
      }
    </div>`;
}

function renderTabGraph(flatBills, flat = null, renterHistory = []) {
  const model = buildFlatGraphChartModel(
    flatBills,
    state.graphMode,
    state.graphSelectedId,
    state.graphYear,
    { flat, renterHistory }
  );
  const {
    mode,
    selectedYear,
    availableYears,
    series,
    points,
    scale,
    selectedBill,
    selectedIndex,
    prevBillId,
    nextBillId,
    summary,
  } = model;

  const yearOptionsHtml = `
    ${availableYears
      .map(
        (yr) => `<option value="${esc(yr)}" ${selectedYear === yr ? "selected" : ""}>${esc(yr)}</option>`
      )
      .join("")}
    <option value="all" ${selectedYear === "all" ? "selected" : ""}>All Years</option>`;

  const yearBadgeText = selectedYear === "all" ? "All Years" : selectedYear;

  const headerControlsHtml = `
      <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h3 class="text-base font-bold text-white leading-snug flex items-center gap-2">
            ${iconHtml("bar-chart-3", "h-4 w-4 text-sky-400 shrink-0")}
            <span>Monthly Rent &amp; Utility Analytics</span>
          </h3>
          <p class="text-xs text-slate-400 mt-0.5">${esc(yearBadgeText)} · ${points.length} ${points.length === 1 ? "billing cycle" : "billing cycles"}</p>
        </div>
        <div class="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
          <div class="relative inline-flex items-center">
            <select id="kh-graph-year" data-graph-year aria-label="Select year" class="kh-graph-year-select h-9 w-full sm:w-auto rounded-xl border px-3 text-xs font-semibold cursor-pointer">
              ${yearOptionsHtml}
            </select>
          </div>
          <div class="kh-graph-mode-bar grid grid-cols-3 sm:inline-flex items-center gap-1 rounded-xl border p-1 text-[11px] sm:text-xs" role="group" aria-label="Chart comparison mode">
            ${[
              ["breakdown", "Breakdown"],
              ["collection", "Billed vs Paid"],
              ["units", "Meter Units"],
            ]
              .map(
                ([k, lbl]) => `<button type="button" data-graph-mode="${k}" aria-pressed="${mode === k}" class="kh-graph-mode-btn rounded-lg px-2.5 sm:px-3 py-1.5 font-semibold transition cursor-pointer whitespace-nowrap text-center ${mode === k ? "is-active" : ""}">${lbl}</button>`
              )
              .join("")}
          </div>
        </div>
      </div>`;

  if (points.length === 0) {
    if (availableYears.length > 0) {
      return `
        <div class="kh-graph-card rounded-2xl border p-4 space-y-3" data-testid="tab-graph">
          ${headerControlsHtml}
          <div class="kh-graph-detail-card rounded-xl border px-6 py-10 text-center space-y-2">
            <div class="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/15 text-sky-400">
              ${iconHtml("bar-chart-3", "h-5 w-5")}
            </div>
            <h4 class="text-sm font-bold text-white">No Bills Recorded for ${esc(yearBadgeText)} Yet</h4>
            <p class="text-xs text-slate-400">Create and save a monthly bill in Calculation, or switch to another year or All Years above.</p>
          </div>
        </div>`;
    }
    return `
      <div class="kh-graph-card rounded-2xl border p-10 text-center space-y-2" data-testid="tab-graph">
        <div class="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/15 text-sky-400">
          ${iconHtml("bar-chart-3", "h-5 w-5")}
        </div>
        <h3 class="text-base font-bold text-white">No Analytics Data Yet</h3>
        <p class="text-xs text-slate-400">Create and save a monthly bill in Calculation to inspect rent, utility spend, and meter trends.</p>
      </div>`;
  }

  const isUnitsMode = mode === "units";
  const isBreakdownMode = mode === "breakdown";
  const maxVal = scale.maxVal;
  const chartHeight = 202;
  const chartWidth = Math.max(760, points.length * (isBreakdownMode ? 120 : 155));
  const padLeft = 64;
  const padRight = 20;
  const padTop = 22;
  const padBottom = 34;
  const plotWidth = chartWidth - padLeft - padRight;
  const plotHeight = chartHeight - padTop - padBottom;
  const colWidth = plotWidth / points.length;
  const maxGroupW = isBreakdownMode ? 54 : mode === "collection" ? 96 : 126;

  const uniqueRentersCount = new Set(points.map((pt) => pt.renterName).filter(Boolean)).size;

  const defsSvg = `
    <defs>
      ${series
        .map(
          (ser) => `
        <linearGradient id="kh-graph-grad-${esc(ser.key)}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${ser.color}" stop-opacity="1" />
          <stop offset="100%" stop-color="${ser.color}" stop-opacity="0.78" />
        </linearGradient>`
        )
        .join("")}
    </defs>`;

  const gridAndTicksSvg = scale.ticks
    .map((tickVal, idx) => {
      const ratio = maxVal > 0 ? tickVal / maxVal : 0;
      const y = Math.round((padTop + plotHeight * (1 - ratio)) * 10) / 10;
      const isBaseline = idx === 0;
      const tickLabel = isUnitsMode
        ? `${formatCompactChartValue(tickVal, true)} u`
        : formatCompactChartValue(tickVal, false);
      return `
        <g>
          <line x1="${padLeft}" y1="${y}" x2="${chartWidth - padRight}" y2="${y}" class="${isBaseline ? "kh-graph-axisline" : "kh-graph-gridline"}" stroke-width="${isBaseline ? 1.5 : 1}" ${isBaseline ? "" : 'stroke-dasharray="4 4"'} />
          <text x="${padLeft - 10}" y="${y + 4}" text-anchor="end" class="kh-graph-tick-label" font-size="11" font-family="JetBrains Mono, monospace">${esc(tickLabel)}</text>
        </g>`;
    })
    .join("");

  const barsSvg = points
    .map((pt, idx) => {
      const colLeft = padLeft + idx * colWidth;
      const colCenter = colLeft + colWidth / 2;
      const isSel = selectedBill?.id === pt.id;
      let barsHtml = "";
      let selWidthNeeded = 64;

      if (isBreakdownMode) {
        const bw = Math.min(maxGroupW, Math.max(30, colWidth * 0.48));
        const bx = colCenter - bw / 2;
        selWidthNeeded = bw + 24;
        const positiveSegs = series
          .map((ser, i) => ({ ser, val: Math.max(0, Number(pt.values[i]) || 0) }))
          .filter((item) => item.val > 0);
        const segGap = positiveSegs.length > 1 ? 1.5 : 0;
        const totalGap = segGap * Math.max(0, positiveSegs.length - 1);
        const rawTotalH = pt.stackTotal > 0 ? Math.max(6, (pt.stackTotal / maxVal) * plotHeight) : 0;
        const usableH = Math.max(0, rawTotalH - totalGap);
        const minSegH = 3.5;
        let rawHeights = positiveSegs.map((s) => (pt.stackTotal > 0 ? (s.val / pt.stackTotal) * usableH : 0));
        if (usableH > positiveSegs.length * minSegH) {
          let deficit = 0;
          let surplusTotal = 0;
          rawHeights = rawHeights.map((h) => {
            if (h > 0 && h < minSegH) {
              deficit += minSegH - h;
              return minSegH;
            }
            if (h > minSegH) surplusTotal += h - minSegH;
            return h;
          });
          if (deficit > 0 && surplusTotal > 0) {
            rawHeights = rawHeights.map((h) =>
              h > minSegH ? h - deficit * ((h - minSegH) / surplusTotal) : h
            );
          }
        }

        let cursorY = padTop + plotHeight;
        const segRects = positiveSegs
          .map((item, sIdx) => {
            const segH = Math.max(2, rawHeights[sIdx] || 0);
            const y = cursorY - segH;
            cursorY = y - segGap;
            const isTop = sIdx === positiveSegs.length - 1;
            return `<rect x="${bx.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${segH.toFixed(1)}" rx="${isTop ? 5 : 2}" fill="url(#kh-graph-grad-${esc(item.ser.key)})" opacity="${isSel ? 1 : 0.88}" />`;
          })
          .join("");

        const topY = Math.max(13, cursorY + segGap - 6);
        const totalLabel = formatCompactChartValue(pt.stackTotal, false);
        barsHtml = `
          ${segRects}
          <text x="${colCenter.toFixed(1)}" y="${topY.toFixed(1)}" text-anchor="middle" class="kh-graph-bar-val" font-size="11" font-weight="700" font-family="JetBrains Mono, monospace">${esc(totalLabel)}</text>`;
      } else {
        const groupW = Math.min(maxGroupW, colWidth * 0.68);
        const count = series.length;
        const gap = count >= 3 ? 6 : 8;
        const bw = Math.max(14, (groupW - gap * (count - 1)) / count);
        const totalBarsW = count * bw + (count - 1) * gap;
        const startX = colCenter - totalBarsW / 2;
        selWidthNeeded = totalBarsW + 20;

        barsHtml = series
          .map((ser, i) => {
            const val = pt.values[i] || 0;
            const barH = val > 0 ? Math.max(4, (val / maxVal) * plotHeight) : 0;
            const bx = startX + i * (bw + gap);
            const by = padTop + plotHeight - barH;
            const valLabel = val > 0 ? formatCompactChartValue(val, isUnitsMode) : "0";
            const valY = Math.max(13, by - 6);
            return `
              <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${barH.toFixed(1)}" rx="4" fill="url(#kh-graph-grad-${esc(ser.key)})" opacity="${isSel ? 1 : 0.86}" />
              <text x="${(bx + bw / 2).toFixed(1)}" y="${valY.toFixed(1)}" text-anchor="middle" class="kh-graph-bar-val" font-size="10.5" font-weight="700" font-family="JetBrains Mono, monospace">${esc(valLabel)}</text>`;
          })
          .join("");
      }

      const selW = Math.min(colWidth - 4, Math.max(56, selWidthNeeded));
      const selX = Math.max(padLeft + 2, colCenter - selW / 2);

      return `
        <g data-graph-bill="${esc(pt.id)}" data-testid="graph-col-${esc(pt.id)}" class="cursor-pointer">
          <rect x="${colLeft.toFixed(1)}" y="${padTop}" width="${colWidth.toFixed(1)}" height="${plotHeight + padBottom}" fill="transparent" />
          ${isSel ? `<rect x="${selX.toFixed(1)}" y="${padTop - 8}" width="${selW.toFixed(1)}" height="${plotHeight + 8}" rx="10" class="kh-graph-sel-bg" stroke-width="1" />` : ""}
          ${barsHtml}
          <text x="${colCenter.toFixed(1)}" y="${chartHeight - 16}" text-anchor="middle" class="kh-graph-month-label ${isSel ? "is-selected" : ""}" font-size="12" font-weight="${isSel ? 700 : 500}">${esc(pt.shortLabel)}</text>
          ${
            uniqueRentersCount > 1 && pt.renterName
              ? `<text x="${colCenter.toFixed(1)}" y="${chartHeight - 4}" text-anchor="middle" class="kh-graph-tick-label" font-size="9.5">${esc(pt.renterName.slice(0, 15))}</text>`
              : ""
          }
        </g>`;
    })
    .join("");

  const kpiStripHtml = `
    <div class="kh-graph-summary-bar grid grid-cols-2 lg:grid-cols-4 gap-3" data-testid="graph-kpi-strip">
      <div class="kh-graph-summary-cell is-kpi-billed rounded-xl border border-indigo-500 px-4 py-2.5">
        <div class="kh-graph-kpi-label text-[10px] font-semibold uppercase tracking-wider">Total Billed</div>
        <div class="kh-graph-kpi-val is-billed mt-0.5 text-base sm:text-lg font-bold font-mono tracking-tight">₹${formatINR(summary.totalBilled)}</div>
        <div class="kh-graph-kpi-sub text-[11px]">${summary.monthCount} ${summary.monthCount === 1 ? "billing cycle" : "billing cycles"}</div>
      </div>
      <div class="kh-graph-summary-cell is-kpi-paid rounded-xl border border-emerald-500 px-4 py-2.5">
        <div class="kh-graph-kpi-label text-[10px] font-semibold uppercase tracking-wider">Collected</div>
        <div class="kh-graph-kpi-val is-paid mt-0.5 text-base sm:text-lg font-bold font-mono tracking-tight">₹${formatINR(summary.totalPaid)}</div>
        <div class="kh-graph-kpi-sub text-[11px]">${summary.collectionRate}% collection rate</div>
      </div>
      <div class="kh-graph-summary-cell is-kpi-util rounded-xl border border-amber-500 px-4 py-2.5">
        <div class="kh-graph-kpi-label text-[10px] font-semibold uppercase tracking-wider">Utility Spend</div>
        <div class="kh-graph-kpi-val is-util mt-0.5 text-base sm:text-lg font-bold font-mono tracking-tight">₹${formatINR(summary.totalUtilities)}</div>
        <div class="kh-graph-kpi-sub text-[11px]">Elec · PNG · Water</div>
      </div>
      <div class="kh-graph-summary-cell is-kpi-avg rounded-xl border border-sky-500 px-4 py-2.5">
        <div class="kh-graph-kpi-label text-[10px] font-semibold uppercase tracking-wider">Avg / Month</div>
        <div class="kh-graph-kpi-val is-avg mt-0.5 text-base sm:text-lg font-bold font-mono tracking-tight">₹${formatINR(summary.avgBilled)}</div>
        <div class="kh-graph-kpi-sub text-[11px]">Rent + Utilities avg</div>
      </div>
    </div>`;

  const legendHtml = `
    <div class="kh-graph-stage-divider flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-xs" data-testid="graph-legend">
      <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        ${series
          .map(
            (ser) => `
            <span class="inline-flex items-center gap-1.5 text-slate-200 font-medium">
              <span class="h-2.5 w-2.5 rounded-sm shrink-0 kh-graph-dot-${esc(ser.key)}"></span>
              <span>${esc(ser.label)}</span>
            </span>`
          )
          .join("")}
      </div>
      <span class="text-[11px] text-slate-400">Click any month column to inspect</span>
    </div>`;

  const formatMeterRange = (util) => {
    if (!util) return "";
    const p = util.prevReading;
    const c = util.currentReading;
    if (p === undefined || p === null || p === "" || c === undefined || c === null || c === "") {
      return "";
    }
    return `${formatCompactChartValue(Number(p) || 0, true)} → ${formatCompactChartValue(Number(c) || 0, true)}`;
  };

  const sel = selectedBill;
  const selStatus = sel ? String(sel.status || (Number(sel.closingBalance) > 0 ? "Due" : "Paid")) : "";
  const selClosing = sel ? Number(sel.closingBalance) || 0 : 0;
  const selStatusStateClass = selClosing > 0 ? "is-due" : selClosing < 0 ? "is-advance" : "is-paid";
  const selStatusText =
    selClosing > 0
      ? `Due ₹${formatINR(selClosing)}`
      : selClosing < 0
      ? `Advance ₹${formatINR(Math.abs(selClosing))}`
      : selStatus || "Paid";

  const elecRange = formatMeterRange(sel?.electricity);
  const pngRange = formatMeterRange(sel?.pngGas);
  const waterRange = formatMeterRange(sel?.water);

  const detailCardHtml = sel
    ? `
      <div class="kh-graph-detail-card rounded-xl border overflow-hidden" data-testid="graph-selected-detail">
        <div class="kh-graph-stage-divider flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
          <div class="flex flex-wrap items-center gap-2">
            <div class="inline-flex items-center gap-1">
              <button type="button" ${prevBillId ? `data-graph-bill="${esc(prevBillId)}"` : "disabled"} aria-label="Previous month" title="Previous month" class="kh-graph-nav-btn inline-flex h-7 w-7 items-center justify-center rounded-lg border transition cursor-pointer">
                ${iconHtml("chevron-left", "h-4 w-4")}
              </button>
              <button type="button" ${nextBillId ? `data-graph-bill="${esc(nextBillId)}"` : "disabled"} aria-label="Next month" title="Next month" class="kh-graph-nav-btn inline-flex h-7 w-7 items-center justify-center rounded-lg border transition cursor-pointer">
                ${iconHtml("chevron-right", "h-4 w-4")}
              </button>
            </div>
            <div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span class="text-sm font-bold text-white">${esc(sel.billingMonth || formatMonthLabel(sel.billingMonthKey || "") || "Selected Month")}</span>
              ${sel.renterName ? `<span class="text-xs font-semibold text-sky-300">· ${esc(sel.renterName)}</span>` : ""}
              ${sel.billingDate ? `<span class="text-[11px] font-mono text-slate-400">(${esc(formatDisplayDateDDMMYYYY(sel.billingDate) || sel.billingDate)})</span>` : ""}
              ${selectedIndex >= 0 ? `<span class="text-[11px] text-slate-400">· ${selectedIndex + 1} of ${points.length}</span>` : ""}
            </div>
          </div>
          <span class="kh-graph-status-pill ${selStatusStateClass} inline-flex items-center rounded-lg border px-2.5 py-0.5 text-xs font-bold font-mono">${esc(selStatusText)}</span>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 text-xs">
          <div class="kh-graph-detail-cell px-3.5 py-2 border-b lg:border-b-0 border-r">
            <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Base Rent</div>
            <div class="mt-0.5 font-mono text-sm font-bold text-sky-300">₹${formatINR(Number(sel.baseRent) || 0)}</div>
            <div class="mt-0.5 text-[10.5px] text-slate-400 truncate">${esc(sel.paymentMode ? `Mode: ${sel.paymentMode}` : "Monthly rent")}</div>
          </div>
          <div class="kh-graph-detail-cell px-3.5 py-2 border-b lg:border-b-0 sm:border-r">
            <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Electricity (${formatCompactChartValue(sel.electricity?.units || 0, true)} u)</div>
            <div class="mt-0.5 font-mono text-sm font-bold text-amber-300">₹${formatINR(Number(sel.electricity?.charge) || 0)}</div>
            <div class="mt-0.5 font-mono text-[10.5px] text-slate-400 truncate">${esc(elecRange ? elecRange : `${formatCompactChartValue(sel.electricity?.units || 0, true)} kWh`)}</div>
          </div>
          <div class="kh-graph-detail-cell px-3.5 py-2 border-b lg:border-b-0 border-r sm:border-r-0 lg:border-r">
            <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">PNG Gas (${formatCompactChartValue(sel.pngGas?.units || 0, true)} u)</div>
            <div class="mt-0.5 font-mono text-sm font-bold text-orange-300">₹${formatINR(Number(sel.pngGas?.charge) || 0)}</div>
            <div class="mt-0.5 font-mono text-[10.5px] text-slate-400 truncate">${esc(pngRange ? pngRange : `${formatCompactChartValue(sel.pngGas?.units || 0, true)} SCM`)}</div>
          </div>
          <div class="kh-graph-detail-cell px-3.5 py-2 border-b sm:border-b-0 sm:border-r">
            <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Water (${formatCompactChartValue(sel.water?.units || 0, true)} u)</div>
            <div class="mt-0.5 font-mono text-sm font-bold text-sky-300">₹${formatINR(Number(sel.water?.charge) || 0)}</div>
            <div class="mt-0.5 font-mono text-[10.5px] text-slate-400 truncate">${esc(waterRange ? waterRange : `${formatCompactChartValue(sel.water?.units || 0, true)} units`)}</div>
          </div>
          <div class="kh-graph-detail-cell px-3.5 py-2 border-r">
            <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Total Billed</div>
            <div class="mt-0.5 font-mono text-sm font-bold text-white">₹${formatINR(Number(sel.grandTotalBilled) || 0)}</div>
            <div class="mt-0.5 text-[10.5px] text-slate-400 truncate">${Number(sel.prevDueOrAdvance) > 0 ? `+₹${formatINR(sel.prevDueOrAdvance)} prev due` : Number(sel.prevDueOrAdvance) < 0 ? `-₹${formatINR(Math.abs(sel.prevDueOrAdvance))} adv adj` : "Invoice total"}</div>
          </div>
          <div class="kh-graph-detail-cell px-3.5 py-2">
            <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Total Paid</div>
            <div class="mt-0.5 font-mono text-sm font-bold text-emerald-300">₹${formatINR(Number(sel.totalAmountPaid) || 0)}</div>
            <div class="mt-0.5 text-[10.5px] text-slate-400 truncate">${esc(selStatusText)}</div>
          </div>
        </div>
      </div>`
    : "";

  return `
    <div class="kh-graph-card rounded-2xl border p-4 space-y-3" data-testid="tab-graph">
      ${headerControlsHtml}
      ${kpiStripHtml}
      <div class="space-y-2.5 pt-1">
        <div class="overflow-x-auto pb-1">
          <svg viewBox="0 0 ${chartWidth} ${chartHeight}" preserveAspectRatio="xMidYMid meet" class="kh-graph-svg block w-full h-auto ${points.length > 6 ? "min-w-[820px]" : "min-w-[460px]"}" role="img" aria-label="Monthly billing comparison chart">
            ${defsSvg}
            ${gridAndTicksSvg}
            ${barsSvg}
          </svg>
        </div>
        ${legendHtml}
      </div>
      ${detailCardHtml}
    </div>`;
}

function updateHistoryTableScrollbarThumb() {
  const scroller = document.getElementById("kh-history-table-scroll");
  const track = document.getElementById("kh-history-hscroll-track");
  const thumb = document.getElementById("kh-history-hscroll-thumb");
  if (!scroller || !track || !thumb) return;
  const geo = computeScrollbarThumbGeometry({
    scrollWidth: scroller.scrollWidth,
    clientWidth: scroller.clientWidth,
    scrollLeft: scroller.scrollLeft,
    trackWidth: track.clientWidth,
    minThumbWidth: 44,
  });
  thumb.style.width = `${geo.thumbWidth}px`;
  thumb.style.transform = `translateX(${geo.thumbX}px)`;
  thumb.style.opacity = geo.canScroll ? "1" : "0.45";
  const pct = geo.maxScroll > 0 ? Math.round((scroller.scrollLeft / geo.maxScroll) * 100) : 0;
  track.setAttribute("aria-valuenow", String(pct));
}

function bindHistoryTableScrollbar() {
  const scroller = document.getElementById("kh-history-table-scroll");
  const track = document.getElementById("kh-history-hscroll-track");
  const thumb = document.getElementById("kh-history-hscroll-thumb");
  if (!scroller || !track || !thumb) return;
  updateHistoryTableScrollbarThumb();
  window.requestAnimationFrame(updateHistoryTableScrollbarThumb);
  scroller.addEventListener("scroll", updateHistoryTableScrollbarThumb, { passive: true });
  let dragging = false;
  let dragStartX = 0;
  let dragStartScrollLeft = 0;
  thumb.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0 && ev.pointerType === "mouse") return;
    const maxScroll = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
    if (maxScroll <= 1) return;
    ev.preventDefault();
    ev.stopPropagation();
    dragging = true;
    dragStartX = ev.clientX;
    dragStartScrollLeft = scroller.scrollLeft;
    try { thumb.setPointerCapture(ev.pointerId); } catch {}
  });
  thumb.addEventListener("pointermove", (ev) => {
    if (!dragging) return;
    const geo = computeScrollbarThumbGeometry({
      scrollWidth: scroller.scrollWidth,
      clientWidth: scroller.clientWidth,
      scrollLeft: scroller.scrollLeft,
      trackWidth: track.clientWidth,
      minThumbWidth: 44,
    });
    const maxThumbX = Math.max(1, track.clientWidth - geo.thumbWidth);
    const deltaX = ev.clientX - dragStartX;
    const nextScroll = dragStartScrollLeft + (deltaX / maxThumbX) * geo.maxScroll;
    scroller.scrollLeft = Math.max(0, Math.min(geo.maxScroll, nextScroll));
    updateHistoryTableScrollbarThumb();
  });
  const endDrag = (ev) => {
    if (!dragging) return;
    dragging = false;
    try { thumb.releasePointerCapture(ev.pointerId); } catch {}
  };
  thumb.addEventListener("pointerup", endDrag);
  thumb.addEventListener("pointercancel", endDrag);
  track.addEventListener("pointerdown", (ev) => {
    if (ev.target === thumb) return;
    const rect = track.getBoundingClientRect();
    const geo = computeScrollbarThumbGeometry({
      scrollWidth: scroller.scrollWidth,
      clientWidth: scroller.clientWidth,
      scrollLeft: scroller.scrollLeft,
      trackWidth: rect.width,
      minThumbWidth: 44,
    });
    if (!geo.canScroll) return;
    const clickX = ev.clientX - rect.left - geo.thumbWidth / 2;
    const maxThumbX = Math.max(1, rect.width - geo.thumbWidth);
    const ratio = Math.max(0, Math.min(1, clickX / maxThumbX));
    scroller.scrollTo({ left: Math.round(ratio * geo.maxScroll), behavior: "smooth" });
  });
}

window.renderPageMainContent = function renderFlatPageContent() {
  const flatId = state.selectedFlatId || getUrlSearchParam("flatId") || loadLocalFallback(STORAGE_KEYS.SELECTED_FLAT_ID, null);
  const flat = flatId ? state.workspace.flats.find((f) => f.id === flatId) || null : null;
  const prop = flat ? state.workspace.properties.find((p) => p.id === flat.propertyId) || null : null;
  if (!flat || !prop) {
    return `
      <div class="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div class="h-12 w-12 rounded-2xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-400">
          ${iconHtml(state.sheetsSyncInFlight ? "loader-2" : "door-open", `h-6 w-6 ${state.sheetsSyncInFlight ? "animate-spin" : ""}`)}
        </div>
        <h2 class="text-lg font-extrabold">${state.sheetsSyncInFlight ? "Loading Flat Workspace..." : "Flat Not Found"}</h2>
        <p class="text-xs text-slate-400 max-w-sm">${state.sheetsSyncInFlight ? "Syncing live property and flat records..." : "This flat could not be found or may have been deleted."}</p>
        <button type="button" data-action="back-to-flats" class="inline-flex items-center gap-2 rounded-xl bg-[#007BFF] hover:bg-blue-600 px-5 py-2.5 text-sm font-bold text-white cursor-pointer">
          ${iconHtml("arrow-left", "h-4 w-4")}
          <span>Back to Flats</span>
        </button>
      </div>`;
  }
  state.selectedFlatId = flat.id;
  state.selectedPropertyId = prop.id;
  return renderInsideFlatView(prop, flat);
};

window.afterPageRender = function afterFlatPageRender() {
  bindHistoryTableScrollbar();
};

