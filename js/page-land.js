/* ============================================================================
 * KIRAYAHUB SITE 2 — LAND RECORD & FIXED DEPOSIT (FD) PAGE (land.html)
 * ========================================================================== */
"use strict";

function getLandStatusBadgeStyle(statusType) {
  switch (String(statusType || "")) {
    case "Paid":
    case "Settled":
      return "bg-emerald-100 text-emerald-800 border-emerald-300";
    case "Due":
      return "bg-rose-100 text-rose-800 border-rose-300";
    case "Advance":
      return "bg-sky-100 text-sky-800 border-sky-300";
    case "No Receipt":
      return "bg-amber-100 text-amber-800 border-amber-300";
    default:
      return "bg-slate-100 text-slate-700 border-slate-300";
  }
}

function renderLandLiveBillBalancePreviewHtml(areaDecimal, ratePerDecimal, billDraft) {
  const calc = computeLandReceiptSnapshot({
    areaDecimal,
    ratePerDecimal,
    amountPaid: billDraft?.amountPaid ?? 0,
    paymentStatus: billDraft?.paymentStatus || "Paid",
  });
  let balanceLine = `<span class="font-extrabold text-emerald-700">Paid in Full · Balance ₹0</span>`;
  if (calc.balanceType === "Due") {
    balanceLine = `<span class="font-extrabold text-rose-700">Due Balance: ₹${formatINR(calc.dueAmount)}</span>`;
  } else if (calc.balanceType === "Advance") {
    balanceLine = `<span class="font-extrabold text-sky-700">Advance Paid: ₹${formatINR(calc.advanceAmount)}</span>`;
  }
  return `
    <div class="flex flex-wrap items-center justify-between gap-3 font-mono tabular-nums text-xs">
      <div class="flex flex-wrap items-center gap-4">
        <span>Total Bill: <strong class="text-slate-900">₹${formatINR(calc.totalBillAmount)}</strong></span>
        <span>Amount Paid: <strong class="text-slate-900">₹${formatINR(calc.amountPaid)}</strong></span>
      </div>
      <div>${balanceLine}</div>
    </div>`;
}

function renderLandDashboardViewHtml() {
  const lfd = state.landFd;
  const plots = Array.isArray(lfd.plots) ? lfd.plots : [];
  const receipts = Array.isArray(lfd.receipts) ? lfd.receipts : [];
  const formerCount = Array.isArray(lfd.formerBataidars) ? lfd.formerBataidars.length : 0;

  return `
    <div class="space-y-6" data-testid="land-view-dashboard">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 class="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">Land Record</h2>
          <p class="text-sm text-slate-600 mt-0.5">Manage land plots, assigned Bataidars, decimal billing &amp; permanent receipts</p>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <button type="button" data-lfd-action="open-create-plot" data-testid="land-btn-create-plot" class="h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 kh-lfd-solid-text text-sm font-extrabold inline-flex items-center gap-2 shadow-md shadow-blue-600/20 transition cursor-pointer">
            ${iconHtml("plus-circle", "h-4 w-4")}
            <span>Create New Plot</span>
          </button>
          <button type="button" data-lfd-action="open-archive" data-testid="land-btn-former-bataidars" class="h-11 px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-extrabold text-slate-800 inline-flex items-center gap-2 transition cursor-pointer">
            ${iconHtml("archive", "h-4 w-4")}
            <span>Former Bataidars</span>
            ${formerCount > 0 ? `<span class="rounded-md bg-slate-200 px-2 py-0.5 text-xs font-mono font-extrabold text-slate-800">${formerCount}</span>` : ""}
          </button>
        </div>
      </div>

      ${
        plots.length === 0
          ? `
            <div class="kh-lfd-card rounded-2xl p-10 text-center space-y-4">
              <div class="mx-auto h-14 w-14 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                ${iconHtml("map-pin", "h-7 w-7")}
              </div>
              <div class="space-y-1">
                <h3 class="text-lg font-extrabold text-slate-900">No Land Plots Added Yet</h3>
                <p class="text-sm text-slate-600 max-w-md mx-auto">Click "Create New Plot" to add your first plot with Khata/Khesra numbers, decimal area, and location nickname.</p>
              </div>
              <div>
                <button type="button" data-lfd-action="open-create-plot" class="h-11 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 kh-lfd-solid-text text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer">
                  ${iconHtml("plus-circle", "h-4 w-4")}
                  <span>Create New Plot</span>
                </button>
              </div>
            </div>
          `
          : `
            <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5" data-testid="land-plots-grid">
              ${plots
                .map((p) => {
                  const summary = computePlotCardPaymentSummary(p, receipts);
                  const badgeCls = getLandStatusBadgeStyle(summary.statusType);
                  return `
                    <button type="button" data-lfd-open-plot="${esc(p.id)}" data-testid="land-plot-card-${esc(p.id)}" class="kh-lfd-card kh-land-plot-card w-full text-left rounded-2xl p-5 flex flex-col justify-between gap-5 transition cursor-pointer">
                      <div class="flex items-start justify-between gap-3">
                        <div class="space-y-3 min-w-0">
                          <div>
                            <div class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Plot Owner</div>
                            <div class="text-lg font-extrabold text-slate-900 leading-snug truncate">${esc(p.ownerName || "-")}</div>
                          </div>
                          <div>
                            <div class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Current Bataidar</div>
                            <div class="text-base font-extrabold leading-snug truncate ${summary.hasBataidar ? "text-slate-900" : "text-slate-500"}">${esc(summary.bataidarName)}</div>
                          </div>
                          <div>
                            <div class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Plot Area</div>
                            <div class="text-base font-extrabold font-mono tabular-nums text-slate-900">${roundMoney2(p.areaDecimal)} Decimal</div>
                          </div>
                        </div>

                        <div class="shrink-0 flex flex-col items-end text-right gap-1.5 max-w-[46%]">
                          <span data-testid="land-card-status-${esc(p.id)}" class="inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-extrabold whitespace-nowrap ${badgeCls}">
                            ${esc(summary.badgeText)}
                          </span>
                          ${
                            summary.latestPeriod
                              ? `<span class="text-xs font-mono font-bold text-slate-600" data-testid="land-card-period-${esc(p.id)}">${esc(summary.latestPeriod)}</span>`
                              : ""
                          }
                        </div>
                      </div>

                      <div class="pt-4 border-t border-slate-200 flex items-end justify-between gap-2">
                        <div class="min-w-0">
                          <div class="text-[10px] font-bold uppercase tracking-wider text-slate-500">Location Nickname</div>
                          <div class="text-2xl sm:text-[1.65rem] font-extrabold tracking-tight text-slate-900 leading-tight break-words mt-0.5" data-testid="land-card-nickname-${esc(p.id)}">
                            ${esc(p.locationNickname || p.location || "Unnamed Plot")}
                          </div>
                          ${p.location ? `<div class="text-xs font-semibold text-slate-500 mt-1 truncate">${esc(p.location)}</div>` : ""}
                        </div>
                        <span class="shrink-0 text-slate-400">${iconHtml("chevron-right", "h-5 w-5")}</span>
                      </div>
                    </button>
                  `;
                })
                .join("")}
            </div>
          `
      }
    </div>`;
}

function renderLandCreatePlotViewHtml() {
  const lfd = state.landFd;
  const d = lfd.createPlotDraft || createDefaultCreatePlotDraft();
  return `
    <div class="space-y-5 max-w-4xl mx-auto" data-testid="land-view-create-plot">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button type="button" data-lfd-action="back-dashboard" data-testid="land-btn-cancel-create" class="h-9 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-extrabold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer mb-2">
            ${iconHtml("arrow-left", "h-4 w-4")}
            <span>Back to Land Record</span>
          </button>
          <h2 class="text-xl sm:text-2xl font-extrabold text-slate-900">Create New Plot</h2>
          <p class="text-sm text-slate-600">Enter plot ownership, Khata/Khesra records, decimal area, and a prominent Location Nickname.</p>
        </div>
      </div>

      <form id="kh-land-create-plot-form" data-testid="land-form-create-plot" class="kh-lfd-card rounded-2xl p-6 space-y-6">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label for="kh-land-c-owner" class="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">1. Plot Owner Name *</label>
            <input id="kh-land-c-owner" type="text" required value="${esc(d.ownerName)}" placeholder="Registered owner full name" class="w-full h-11 rounded-xl px-3.5 text-sm font-semibold" />
          </div>
          <div>
            <label for="kh-land-c-location" class="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">2. Location (Village / Area) *</label>
            <input id="kh-land-c-location" type="text" required value="${esc(d.location)}" placeholder="Actual village / mauza / area" class="w-full h-11 rounded-xl px-3.5 text-sm font-semibold" />
          </div>
          <div>
            <label for="kh-land-c-nickname" class="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">3. Location Nickname *</label>
            <input id="kh-land-c-nickname" type="text" required value="${esc(d.locationNickname)}" placeholder="e.g. Nahar Wala Khet / North Plot" class="w-full h-11 rounded-xl px-3.5 text-sm font-bold" />
          </div>
          <div>
            <label for="kh-land-c-area" class="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">4. Plot Area (in Decimal) *</label>
            <input id="kh-land-c-area" type="number" step="any" min="0.01" required value="${esc(d.areaDecimal)}" placeholder="e.g. 42.5" class="w-full h-11 rounded-xl px-3.5 text-sm font-mono font-bold" />
          </div>
          <div>
            <label for="kh-land-c-old-khata" class="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">5. Old Khata Number</label>
            <input id="kh-land-c-old-khata" type="text" value="${esc(d.oldKhataNo)}" placeholder="e.g. 104" class="w-full h-11 rounded-xl px-3.5 text-sm font-mono" />
          </div>
          <div>
            <label for="kh-land-c-old-khesra" class="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">6. Old Khesra Number</label>
            <input id="kh-land-c-old-khesra" type="text" value="${esc(d.oldKhesraNo)}" placeholder="e.g. 812" class="w-full h-11 rounded-xl px-3.5 text-sm font-mono" />
          </div>
          <div>
            <label for="kh-land-c-new-khata" class="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">7. New Khata Number (Optional)</label>
            <input id="kh-land-c-new-khata" type="text" value="${esc(d.newKhataNo)}" placeholder="If updated after survey" class="w-full h-11 rounded-xl px-3.5 text-sm font-mono" />
          </div>
          <div>
            <label for="kh-land-c-new-khesra" class="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">8. New Khesra Number (Optional)</label>
            <input id="kh-land-c-new-khesra" type="text" value="${esc(d.newKhesraNo)}" placeholder="If updated after survey" class="w-full h-11 rounded-xl px-3.5 text-sm font-mono" />
          </div>
        </div>

        <div class="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
          <button type="button" data-lfd-action="back-dashboard" class="h-11 px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-bold text-slate-700 cursor-pointer">Cancel</button>
          <button type="submit" ${lfd.saving ? "disabled" : ""} data-testid="land-save-new-plot-btn" class="h-11 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 kh-lfd-solid-text text-sm font-extrabold inline-flex items-center gap-2 shadow-md shadow-blue-600/20 cursor-pointer">
            ${iconHtml("save", "h-4 w-4")}
            <span>${lfd.saving ? "Saving..." : "Save Plot"}</span>
          </button>
        </div>
      </form>
    </div>`;
}

function renderLandPlotDetailsViewHtml() {
  const lfd = state.landFd;
  const plot = (lfd.plots || []).find((p) => p.id === lfd.selectedPlotId);
  if (!plot) {
    return `
      <div class="kh-lfd-card rounded-2xl p-8 text-center space-y-3" data-testid="land-plot-not-found">
        <div class="text-base font-extrabold text-slate-900">Plot Record Not Found</div>
        <button type="button" data-lfd-action="back-dashboard" class="h-10 px-4 rounded-xl bg-blue-600 kh-lfd-solid-text text-sm font-bold cursor-pointer">Back to Land Record</button>
      </div>`;
  }

  const ped = lfd.plotEditDraft || {
    ownerName: plot.ownerName || "",
    location: plot.location || "",
    locationNickname: plot.locationNickname || "",
    areaDecimal: String(plot.areaDecimal || ""),
    oldKhataNo: plot.oldKhataNo || "",
    oldKhesraNo: plot.oldKhesraNo || "",
    newKhataNo: plot.newKhataNo || "",
    newKhesraNo: plot.newKhesraNo || "",
  };
  const bat = plot.currentBataidar && plot.currentBataidar.name ? plot.currentBataidar : null;
  const bd = lfd.bataidarDraft || createDefaultBataidarDraft();
  const areaDec = roundMoney2(Number(plot.areaDecimal) || 0);
  const currentRate = bat ? roundMoney2(Number(bat.ratePerDecimal) || 0) : 0;
  const totalBillNow = roundMoney2(areaDec * currentRate);
  const billDraft = lfd.billDraft || createDefaultLandBillDraft(totalBillNow > 0 ? totalBillNow : "");
  const plotReceipts = getReceiptsForPlotSorted(plot.id, lfd.receipts || []);

  // Section A: Plot Details Box
  const sectionAHtml = lfd.plotEditMode
    ? `
      <form id="kh-land-edit-plot-form" data-testid="land-form-edit-plot" class="kh-lfd-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-blue-600">Section A</div>
            <h3 class="text-lg font-extrabold text-slate-900">Edit Plot Details</h3>
          </div>
          <button type="button" data-lfd-action="cancel-plot-edit" class="h-9 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer">Cancel Edit</button>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-sm">
          <div><label for="kh-land-e-owner" class="block text-xs font-bold text-slate-700 mb-1">Plot Owner Name *</label><input id="kh-land-e-owner" type="text" required value="${esc(ped.ownerName)}" class="w-full h-10 rounded-xl px-3 text-sm font-semibold" /></div>
          <div><label for="kh-land-e-location" class="block text-xs font-bold text-slate-700 mb-1">Location *</label><input id="kh-land-e-location" type="text" required value="${esc(ped.location)}" class="w-full h-10 rounded-xl px-3 text-sm font-semibold" /></div>
          <div><label for="kh-land-e-nickname" class="block text-xs font-bold text-slate-700 mb-1">Location Nickname *</label><input id="kh-land-e-nickname" type="text" required value="${esc(ped.locationNickname)}" class="w-full h-10 rounded-xl px-3 text-sm font-bold" /></div>
          <div><label for="kh-land-e-area" class="block text-xs font-bold text-slate-700 mb-1">Plot Area (Decimal) *</label><input id="kh-land-e-area" type="number" step="any" min="0.01" required value="${esc(ped.areaDecimal)}" class="w-full h-10 rounded-xl px-3 text-sm font-mono font-bold" /></div>
          <div><label for="kh-land-e-old-khata" class="block text-xs font-bold text-slate-700 mb-1">Old Khata No.</label><input id="kh-land-e-old-khata" type="text" value="${esc(ped.oldKhataNo)}" class="w-full h-10 rounded-xl px-3 text-sm font-mono" /></div>
          <div><label for="kh-land-e-old-khesra" class="block text-xs font-bold text-slate-700 mb-1">Old Khesra No.</label><input id="kh-land-e-old-khesra" type="text" value="${esc(ped.oldKhesraNo)}" class="w-full h-10 rounded-xl px-3 text-sm font-mono" /></div>
          <div><label for="kh-land-e-new-khata" class="block text-xs font-bold text-slate-700 mb-1">New Khata No.</label><input id="kh-land-e-new-khata" type="text" value="${esc(ped.newKhataNo)}" class="w-full h-10 rounded-xl px-3 text-sm font-mono" /></div>
          <div><label for="kh-land-e-new-khesra" class="block text-xs font-bold text-slate-700 mb-1">New Khesra No.</label><input id="kh-land-e-new-khesra" type="text" value="${esc(ped.newKhesraNo)}" class="w-full h-10 rounded-xl px-3 text-sm font-mono" /></div>
        </div>
        <div class="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
          <button type="button" data-lfd-action="cancel-plot-edit" class="h-10 px-4 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer">Cancel</button>
          <button type="submit" ${lfd.saving ? "disabled" : ""} data-testid="land-save-plot-edit-btn" class="h-10 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 kh-lfd-solid-text text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer">
            ${iconHtml("save", "h-4 w-4")}
            <span>Save Changes</span>
          </button>
        </div>
      </form>
    `
    : `
      <div class="kh-lfd-card rounded-2xl p-5 sm:p-6 space-y-4" data-testid="land-section-plot-details">
        <div class="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-blue-600">Section A</div>
            <h3 class="text-lg font-extrabold text-slate-900">Plot Details</h3>
          </div>
          <button type="button" data-lfd-action="toggle-plot-edit" data-testid="land-btn-edit-plot" class="h-9 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-extrabold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer">
            ${iconHtml("pencil", "h-3.5 w-3.5")}
            <span>Edit</span>
          </button>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="text-[11px] font-bold uppercase text-slate-500">Plot Owner Name</div><div class="text-sm font-extrabold text-slate-900 mt-0.5">${esc(plot.ownerName || "-")}</div></div>
          <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="text-[11px] font-bold uppercase text-slate-500">Location</div><div class="text-sm font-extrabold text-slate-900 mt-0.5">${esc(plot.location || "-")}</div></div>
          <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="text-[11px] font-bold uppercase text-slate-500">Location Nickname</div><div class="text-sm font-extrabold text-slate-900 mt-0.5">${esc(plot.locationNickname || "-")}</div></div>
          <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="text-[11px] font-bold uppercase text-slate-500">Plot Area</div><div class="text-sm font-extrabold font-mono tabular-nums text-slate-900 mt-0.5">${areaDec} Decimal</div></div>
          <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="text-[11px] font-bold uppercase text-slate-500">Old Khata No.</div><div class="text-sm font-bold font-mono text-slate-900 mt-0.5">${esc(plot.oldKhataNo || "-")}</div></div>
          <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="text-[11px] font-bold uppercase text-slate-500">Old Khesra No.</div><div class="text-sm font-bold font-mono text-slate-900 mt-0.5">${esc(plot.oldKhesraNo || "-")}</div></div>
          <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="text-[11px] font-bold uppercase text-slate-500">New Khata No.</div><div class="text-sm font-bold font-mono text-slate-900 mt-0.5">${esc(plot.newKhataNo || "-")}</div></div>
          <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="text-[11px] font-bold uppercase text-slate-500">New Khesra No.</div><div class="text-sm font-bold font-mono text-slate-900 mt-0.5">${esc(plot.newKhesraNo || "-")}</div></div>
        </div>
      </div>
    `;

  // Section B: Current Bataidar Box (Distinct Card Style)
  let sectionBHtml = "";
  const isEditingBataidar = (bat && lfd.bataidarEditMode) || (!bat && lfd.bataidarFormOpen);
  if (isEditingBataidar) {
    const mobileDigits = String(bd.mobile || "").replace(/\D/g, "");
    const showMobileWarn = mobileDigits.length > 0 && mobileDigits.length !== 10;
    sectionBHtml = `
      <form id="kh-land-bataidar-form" data-testid="land-form-bataidar" class="kh-land-bataidar-box rounded-2xl p-5 sm:p-6 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300/70 pb-3">
          <div>
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">Section B · Current Bataidar (Sharecropper)</div>
            <h3 class="text-lg font-extrabold text-slate-900">${bat ? "Edit Current Bataidar &amp; Rate" : "Add Bataidar to Plot"}</h3>
          </div>
          <button type="button" data-lfd-action="${bat ? "cancel-bataidar-edit" : "cancel-add-bataidar"}" class="h-9 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer">Cancel</button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <div>
            <label for="kh-land-bat-name" class="block text-xs font-bold text-slate-700 mb-1">1. Bataidar Name *</label>
            <input id="kh-land-bat-name" type="text" required value="${esc(bd.name)}" placeholder="Sharecropper full name" class="w-full h-10 rounded-xl px-3 text-sm font-semibold" />
          </div>
          <div>
            <label for="kh-land-bat-aadhaar" class="block text-xs font-bold text-slate-700 mb-1">2. Aadhaar Number</label>
            <input id="kh-land-bat-aadhaar" type="text" value="${esc(bd.aadhaar)}" placeholder="e.g. 1234 5678 9012" class="w-full h-10 rounded-xl px-3 text-sm font-mono" />
          </div>
          <div>
            <label for="kh-land-bat-mobile" class="block text-xs font-bold text-slate-700 mb-1">3. Mobile Number * (10 Digits)</label>
            <input id="kh-land-bat-mobile" type="tel" inputmode="numeric" maxlength="10" required value="${esc(bd.mobile)}" placeholder="10-digit mobile number" class="w-full h-10 rounded-xl px-3 text-sm font-mono font-bold" />
            <div id="kh-land-bat-mobile-hint" class="text-[11px] font-semibold mt-1 ${showMobileWarn ? "text-rose-700" : "text-slate-500"}">
              ${showMobileWarn ? `Enter exact 10 digits (${mobileDigits.length}/10 entered).` : "Strictly 10 digits required."}
            </div>
          </div>
          <div class="sm:col-span-2">
            <label for="kh-land-bat-address" class="block text-xs font-bold text-slate-700 mb-1">4. Address</label>
            <input id="kh-land-bat-address" type="text" value="${esc(bd.address)}" placeholder="Village / Tola / Post / District" class="w-full h-10 rounded-xl px-3 text-sm" />
          </div>
          <div>
            <label for="kh-land-bat-rate" class="block text-xs font-bold text-slate-700 mb-1">5. Rate per Decimal (₹) *</label>
            <input id="kh-land-bat-rate" type="number" step="any" min="0" required value="${esc(bd.ratePerDecimal)}" placeholder="e.g. 300" class="w-full h-10 rounded-xl px-3 text-sm font-mono font-extrabold" />
          </div>
          <div class="sm:col-span-2 lg:col-span-3">
            <label for="kh-land-bat-notes" class="block text-xs font-bold text-slate-700 mb-1">6. Notes</label>
            <textarea id="kh-land-bat-notes" rows="2" placeholder="Agreement terms or seasonal remarks..." class="w-full rounded-xl px-3 py-2 text-sm resize-none">${esc(bd.notes)}</textarea>
          </div>
        </div>

        ${
          bat
            ? `<div class="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800">
                 Note: Changing Rate per Decimal applies only to future bills. Previously saved receipts stay locked at their historical rate.
               </div>`
            : ""
        }

        <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-300/70">
          ${
            bat
              ? `<button type="button" data-lfd-action="remove-bataidar" data-testid="land-btn-remove-bataidar" class="h-10 px-4 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-xs font-extrabold text-rose-700 inline-flex items-center gap-1.5 cursor-pointer">
                   ${iconHtml("user-minus", "h-4 w-4")}
                   <span>Remove Bataidar</span>
                 </button>`
              : `<span></span>`
          }
          <div class="flex items-center gap-2.5">
            <button type="button" data-lfd-action="${bat ? "cancel-bataidar-edit" : "cancel-add-bataidar"}" class="h-10 px-4 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer">Cancel</button>
            <button type="submit" ${lfd.saving ? "disabled" : ""} data-testid="land-save-bataidar-btn" class="h-10 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 kh-lfd-solid-text text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer">
              ${iconHtml("save", "h-4 w-4")}
              <span>${bat ? "Save Bataidar Changes" : "Save Bataidar"}</span>
            </button>
          </div>
        </div>
      </form>
    `;
  } else if (bat) {
    const rateHist = Array.isArray(bat.rateHistory) ? bat.rateHistory : [];
    sectionBHtml = `
      <div class="kh-land-bataidar-box rounded-2xl p-5 sm:p-6 space-y-4" data-testid="land-section-bataidar">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300/70 pb-3">
          <div>
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">Section B · Distinct Card</div>
            <h3 class="text-lg font-extrabold text-slate-900">Current Bataidar (Sharecropper)</h3>
          </div>
          <button type="button" data-lfd-action="toggle-bataidar-edit" data-testid="land-btn-edit-bataidar" class="h-9 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-extrabold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer">
            ${iconHtml("pencil", "h-3.5 w-3.5")}
            <span>Edit</span>
          </button>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="text-[11px] font-bold uppercase text-slate-500">Bataidar Name</div><div class="text-base font-extrabold text-slate-900 mt-0.5">${esc(bat.name)}</div></div>
          <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="text-[11px] font-bold uppercase text-slate-500">Mobile Number</div><div class="text-base font-extrabold font-mono text-slate-900 mt-0.5">${esc(bat.mobile || "-")}</div></div>
          <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="text-[11px] font-bold uppercase text-slate-500">Current Rate per Decimal</div><div class="text-base font-extrabold font-mono tabular-nums text-indigo-700 mt-0.5" data-testid="land-current-rate-display">₹${formatINR(currentRate)} / Decimal</div></div>
          <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="text-[11px] font-bold uppercase text-slate-500">Aadhaar Number</div><div class="text-sm font-bold font-mono text-slate-900 mt-0.5">${esc(bat.aadhaar || "-")}</div></div>
          <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5 sm:col-span-2"><div class="text-[11px] font-bold uppercase text-slate-500">Address</div><div class="text-sm font-semibold text-slate-900 mt-0.5">${esc(bat.address || "-")}</div></div>
          ${bat.notes ? `<div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5 sm:col-span-2 lg:col-span-3"><div class="text-[11px] font-bold uppercase text-slate-500">Notes</div><div class="text-sm text-slate-800 mt-0.5">${esc(bat.notes)}</div></div>` : ""}
        </div>
        ${
          rateHist.length > 1
            ? `<div class="text-xs text-slate-600 font-mono">Rate History: ${rateHist.map((r) => `₹${formatINR(r.ratePerDecimal)} (${esc(r.changedAt || "-")})`).join(" → ")}</div>`
            : ""
        }
      </div>
    `;
  } else {
    sectionBHtml = `
      <div class="kh-land-bataidar-box rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4" data-testid="land-section-bataidar">
        <div>
          <div class="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">Section B · Current Bataidar</div>
          <h3 class="text-lg font-extrabold text-slate-900 mt-0.5">No Bataidar Assigned</h3>
          <p class="text-sm text-slate-600 mt-0.5">Assign a sharecropper and set their Rate per Decimal to start generating bills and receipts.</p>
        </div>
        <button type="button" data-lfd-action="open-add-bataidar" data-testid="land-btn-add-bataidar" class="h-11 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 kh-lfd-solid-text text-sm font-extrabold inline-flex items-center gap-2 shrink-0 shadow-md shadow-indigo-600/20 cursor-pointer">
          ${iconHtml("user-plus", "h-4 w-4")}
          <span>Add Bataidar</span>
        </button>
      </div>
    `;
  }

  // Section C: Generate Bill & Record Payment Box
  const sectionCHtml = bat
    ? `
      <form id="kh-land-bill-form" data-testid="land-section-billing" class="kh-lfd-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3.5">
          <div>
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">Section C</div>
            <h3 class="text-lg font-extrabold text-slate-900">Generate Bill &amp; Record Payment</h3>
          </div>
          <div class="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-right font-mono tabular-nums">
            <div class="text-[11px] font-bold uppercase text-emerald-800">Auto-Calculated Total Bill (${areaDec} Dec × ₹${formatINR(currentRate)})</div>
            <div class="text-xl font-extrabold text-emerald-900" data-testid="land-bill-auto-total">₹${formatINR(totalBillNow)}</div>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <div class="sm:col-span-2 lg:col-span-1">
            <div class="flex items-center justify-between gap-2 mb-1">
              <label class="text-xs font-bold text-slate-700">1. For Which Period / Year *</label>
              <div class="inline-flex rounded-lg border border-slate-300 overflow-hidden text-[11px] font-bold">
                <button type="button" data-lfd-period-mode="year" class="px-2 py-0.5 cursor-pointer ${billDraft.periodMode !== "custom" ? "bg-slate-900 text-white" : "bg-white text-slate-700"}">Year</button>
                <button type="button" data-lfd-period-mode="custom" class="px-2 py-0.5 cursor-pointer ${billDraft.periodMode === "custom" ? "bg-slate-900 text-white" : "bg-white text-slate-700"}">From – To</button>
              </div>
            </div>
            ${
              billDraft.periodMode === "custom"
                ? `<div class="grid grid-cols-2 gap-2">
                     <input id="kh-land-bill-period-from" type="text" required value="${esc(billDraft.periodFrom)}" placeholder="From (e.g. Apr 2025)" class="w-full h-10 rounded-xl px-3 text-xs font-semibold" />
                     <input id="kh-land-bill-period-to" type="text" required value="${esc(billDraft.periodTo)}" placeholder="To (e.g. Mar 2026)" class="w-full h-10 rounded-xl px-3 text-xs font-semibold" />
                   </div>`
                : `<input id="kh-land-bill-period-year" type="text" required list="kh-land-period-suggestions" value="${esc(billDraft.periodYear)}" placeholder="e.g. 2025-2026" class="w-full h-10 rounded-xl px-3 text-sm font-mono font-bold" />
                   <datalist id="kh-land-period-suggestions">
                     <option value="2024-2025"></option>
                     <option value="2025-2026"></option>
                     <option value="2026-2027"></option>
                     <option value="2027-2028"></option>
                   </datalist>`
            }
          </div>

          <div>
            <label for="kh-land-bill-date" class="block text-xs font-bold text-slate-700 mb-1">2. Date of Payment *</label>
            <input id="kh-land-bill-date" type="date" required value="${esc(billDraft.paymentDate || getISTDateString())}" class="w-full h-10 rounded-xl px-3 text-sm font-mono" />
          </div>

          <div>
            <label for="kh-land-bill-mode" class="block text-xs font-bold text-slate-700 mb-1">3. Mode of Payment *</label>
            <select id="kh-land-bill-mode" class="w-full h-10 rounded-xl px-3 text-sm font-semibold">
              ${["Cash", "UPI", "Bank Transfer", "Cheque", "Other"]
                .map((m) => `<option value="${esc(m)}" ${billDraft.paymentMode === m ? "selected" : ""}>${esc(m)}</option>`)
                .join("")}
            </select>
          </div>

          <div>
            <label for="kh-land-bill-status" class="block text-xs font-bold text-slate-700 mb-1">4. Payment Status *</label>
            <select id="kh-land-bill-status" class="w-full h-10 rounded-xl px-3 text-sm font-semibold">
              ${["Paid", "Partial", "Unpaid"]
                .map((st) => `<option value="${esc(st)}" ${billDraft.paymentStatus === st ? "selected" : ""}>${esc(st)}</option>`)
                .join("")}
            </select>
          </div>

          <div class="sm:col-span-2">
            <label for="kh-land-bill-paid" class="block text-xs font-bold text-slate-700 mb-1">5. Amount Paid (₹) *</label>
            <input id="kh-land-bill-paid" type="number" step="any" min="0" required value="${esc(billDraft.amountPaid)}" placeholder="Enter amount received (auto-calculates Due / Advance)" class="w-full h-10 rounded-xl px-3 text-sm font-mono font-extrabold" />
          </div>
        </div>

        <div id="kh-land-bill-live-preview" data-testid="land-bill-live-preview" class="kh-lfd-subcard rounded-xl px-4 py-3">
          ${renderLandLiveBillBalancePreviewHtml(areaDec, currentRate, billDraft)}
        </div>

        <div class="flex justify-end">
          <button type="submit" ${lfd.saving ? "disabled" : ""} data-testid="land-save-receipt-btn" class="h-11 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 kh-lfd-solid-text text-sm font-extrabold inline-flex items-center gap-2 shadow-md shadow-emerald-600/20 cursor-pointer">
            ${iconHtml("receipt", "h-4 w-4")}
            <span>Save to Receipts</span>
          </button>
        </div>
      </form>
    `
    : `
      <div class="kh-lfd-card rounded-2xl p-6 text-center space-y-1" data-testid="land-section-billing">
        <div class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Section C · Generate Bill &amp; Record Payment</div>
        <div class="text-sm font-bold text-slate-700">Assign a Current Bataidar in Section B above to generate bills and record payments.</div>
      </div>
    `;

  // Section D: Receipts Section (Bottom Box — Transaction History with Historical Data Lock)
  const red = lfd.receiptEditDraft || {};
  const sectionDHtml = `
    <div class="kh-lfd-card rounded-2xl p-5 sm:p-6 space-y-4" data-testid="land-section-receipts">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <div class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Section D</div>
          <h3 class="text-lg font-extrabold text-slate-900">Receipts &amp; Transaction History (${plotReceipts.length})</h3>
        </div>
        <div class="text-xs font-semibold text-slate-500">Locked historical Area &amp; Rate snapshots</div>
      </div>

      ${
        plotReceipts.length === 0
          ? `<div class="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">No saved receipts for this plot yet.</div>`
          : `<div class="space-y-3">
              ${plotReceipts
                .map((r) => {
                  const isEditingThis = lfd.editingReceiptId === r.id;
                  const balBadge =
                    r.balanceType === "Due"
                      ? `<span class="inline-flex rounded-md border px-2 py-0.5 text-xs font-extrabold bg-rose-100 text-rose-800 border-rose-300">Due · ₹${formatINR(r.dueAmount)}</span>`
                      : r.balanceType === "Advance"
                      ? `<span class="inline-flex rounded-md border px-2 py-0.5 text-xs font-extrabold bg-sky-100 text-sky-800 border-sky-300">Advance · ₹${formatINR(r.advanceAmount)}</span>`
                      : `<span class="inline-flex rounded-md border px-2 py-0.5 text-xs font-extrabold bg-emerald-100 text-emerald-800 border-emerald-300">Paid</span>`;

                  if (isEditingThis) {
                    return `
                      <form id="kh-land-receipt-edit-form" data-testid="land-form-edit-receipt-${esc(r.id)}" class="kh-lfd-subcard rounded-2xl p-4 space-y-3 border-2 border-blue-500/50">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <div class="text-sm font-extrabold text-slate-900">Edit Receipt (${esc(r.bataidarNameSnapshot || "Bataidar")})</div>
                          <div class="text-xs font-mono font-bold text-slate-600">
                            Locked Snapshot: ${roundMoney2(r.plotAreaDecimalSnapshot)} Dec × ₹${formatINR(r.ratePerDecimalSnapshot)} = <strong>₹${formatINR(r.totalBillAmount)}</strong>
                          </div>
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                          <div><label for="kh-land-re-period" class="block font-bold text-slate-700 mb-1">Period / Year *</label><input id="kh-land-re-period" type="text" required value="${esc(red.periodLabel ?? r.periodLabel)}" class="w-full h-9 rounded-lg px-2.5 font-mono font-bold" /></div>
                          <div><label for="kh-land-re-date" class="block font-bold text-slate-700 mb-1">Date of Payment *</label><input id="kh-land-re-date" type="date" required value="${esc(red.paymentDate ?? r.paymentDate)}" class="w-full h-9 rounded-lg px-2.5 font-mono" /></div>
                          <div>
                            <label for="kh-land-re-mode" class="block font-bold text-slate-700 mb-1">Mode of Payment</label>
                            <select id="kh-land-re-mode" class="w-full h-9 rounded-lg px-2.5 font-semibold">
                              ${["Cash", "UPI", "Bank Transfer", "Cheque", "Other"]
                                .map((m) => `<option value="${esc(m)}" ${(red.paymentMode ?? r.paymentMode) === m ? "selected" : ""}>${esc(m)}</option>`)
                                .join("")}
                            </select>
                          </div>
                          <div>
                            <label for="kh-land-re-status" class="block font-bold text-slate-700 mb-1">Payment Status</label>
                            <select id="kh-land-re-status" class="w-full h-9 rounded-lg px-2.5 font-semibold">
                              ${["Paid", "Partial", "Unpaid"]
                                .map((st) => `<option value="${esc(st)}" ${(red.paymentStatus ?? r.paymentStatus) === st ? "selected" : ""}>${esc(st)}</option>`)
                                .join("")}
                            </select>
                          </div>
                          <div><label for="kh-land-re-paid" class="block font-bold text-slate-700 mb-1">Amount Paid (₹) *</label><input id="kh-land-re-paid" type="number" step="any" min="0" required value="${esc(red.amountPaid ?? r.amountPaid)}" class="w-full h-9 rounded-lg px-2.5 font-mono font-extrabold" /></div>
                        </div>
                        <div class="flex items-center justify-end gap-2">
                          <button type="button" data-lfd-action="cancel-receipt-edit" class="h-9 px-3.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer">Cancel</button>
                          <button type="submit" data-testid="land-save-receipt-edit-btn" class="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 kh-lfd-solid-text text-xs font-extrabold cursor-pointer">Update Receipt</button>
                        </div>
                      </form>`;
                  }

                  return `
                    <div class="kh-lfd-subcard rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4" data-testid="land-receipt-row-${esc(r.id)}">
                      <div class="space-y-1 min-w-0">
                        <div class="flex flex-wrap items-center gap-2">
                          <span class="text-base font-extrabold font-mono text-slate-900" data-testid="land-receipt-period-${esc(r.id)}">${esc(r.periodLabel || "-")}</span>
                          ${balBadge}
                          <span class="rounded bg-slate-200/80 px-2 py-0.5 text-[11px] font-bold text-slate-700">${esc(r.bataidarNameSnapshot || "Bataidar")}</span>
                        </div>
                        <div class="text-xs text-slate-600 font-mono">
                          Date: <strong>${esc(formatDisplayDateDDMMYYYY(r.paymentDate) || r.paymentDate || "-")}</strong> · Mode: <strong>${esc(r.paymentMode || "Cash")}</strong> · Applied Snapshot: <strong>${roundMoney2(r.plotAreaDecimalSnapshot)} Dec × ₹${formatINR(r.ratePerDecimalSnapshot)}/Dec</strong>
                        </div>
                      </div>
                      <div class="flex flex-wrap items-center justify-between lg:justify-end gap-5 shrink-0">
                        <div class="flex items-center gap-5 font-mono tabular-nums text-right">
                          <div>
                            <div class="text-[10px] font-sans font-bold uppercase text-slate-500">Total Bill</div>
                            <div class="text-sm font-extrabold text-slate-900" data-testid="land-receipt-total-${esc(r.id)}">₹${formatINR(r.totalBillAmount)}</div>
                          </div>
                          <div>
                            <div class="text-[10px] font-sans font-bold uppercase text-slate-500">Amount Paid</div>
                            <div class="text-sm font-extrabold text-emerald-700" data-testid="land-receipt-paid-${esc(r.id)}">₹${formatINR(r.amountPaid)}</div>
                          </div>
                        </div>
                        <button type="button" data-lfd-edit-receipt="${esc(r.id)}" data-testid="land-btn-edit-receipt-${esc(r.id)}" class="h-9 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-extrabold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer">
                          ${iconHtml("pencil", "h-3.5 w-3.5")}
                          <span>Edit</span>
                        </button>
                      </div>
                    </div>`;
                })
                .join("")}
            </div>`
      }
    </div>
  `;

  return `
    <div class="space-y-6" data-testid="land-view-plot-details">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button type="button" data-lfd-action="back-dashboard" data-testid="land-btn-back-dashboard" class="h-9 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-extrabold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer mb-2">
            ${iconHtml("arrow-left", "h-4 w-4")}
            <span>Back to Land Record</span>
          </button>
          <h2 class="text-xl sm:text-2xl font-extrabold text-slate-900">${esc(plot.locationNickname || plot.location || "Plot Details")}</h2>
          <p class="text-sm text-slate-600">${esc(plot.ownerName || "-")} · ${esc(plot.location || "-")} · <span class="font-mono font-bold">${areaDec} Decimal</span></p>
        </div>
        <button type="button" data-lfd-delete-plot="${esc(plot.id)}" data-testid="land-btn-delete-plot" class="h-10 px-4 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-xs font-extrabold text-rose-700 inline-flex items-center gap-1.5 cursor-pointer">
          ${iconHtml("trash-2", "h-4 w-4")}
          <span>Delete Plot</span>
        </button>
      </div>

      ${sectionAHtml}
      ${sectionBHtml}
      ${sectionCHtml}
      ${sectionDHtml}
    </div>`;
}

function renderLandFormerBataidarsArchiveViewHtml() {
  const lfd = state.landFd;
  const list = Array.isArray(lfd.formerBataidars) ? lfd.formerBataidars : [];
  const expandedSet = new Set(Array.isArray(lfd.expandedFormerIds) ? lfd.expandedFormerIds : []);

  return `
    <div class="space-y-5" data-testid="land-view-archive">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button type="button" data-lfd-action="back-dashboard" data-testid="land-btn-back-from-archive" class="h-9 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-extrabold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer mb-2">
            ${iconHtml("arrow-left", "h-4 w-4")}
            <span>Back to Land Record</span>
          </button>
          <h2 class="text-xl sm:text-2xl font-extrabold text-slate-900">Former Bataidars (Archive)</h2>
          <p class="text-sm text-slate-600">Past sharecroppers removed from plots, with full rate history, payments, and final balance.</p>
        </div>
      </div>

      ${
        list.length === 0
          ? `<div class="kh-lfd-card rounded-2xl p-10 text-center space-y-2">
               <div class="text-base font-extrabold text-slate-900">No Former Bataidars Archived Yet</div>
               <p class="text-sm text-slate-500">When you remove an active Bataidar from a plot, their complete record automatically moves here.</p>
             </div>`
          : `<div class="space-y-3" data-testid="land-archive-list">
              ${list
                .map((f) => {
                  const isExpanded = expandedSet.has(f.id);
                  const balLabel =
                    f.balanceType === "Due"
                      ? `Due · ₹${formatINR(f.dueAmount)}`
                      : f.balanceType === "Advance"
                      ? `Advance · ₹${formatINR(f.advanceAmount)}`
                      : "Settled";
                  const balCls = getLandStatusBadgeStyle(f.balanceType);
                  const rates = Array.isArray(f.rateHistory) && f.rateHistory.length
                    ? f.rateHistory
                    : [{ ratePerDecimal: f.lastRatePerDecimal || 0, changedAt: f.assignedAt || "" }];

                  return `
                    <div class="kh-lfd-card rounded-2xl overflow-hidden" data-testid="land-former-card-${esc(f.id)}">
                      <button type="button" aria-expanded="${isExpanded}" data-lfd-toggle-former="${esc(f.id)}" data-testid="land-former-toggle-${esc(f.id)}" class="w-full px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition cursor-pointer">
                        <div class="flex flex-wrap items-center gap-3 min-w-0">
                          <span class="text-base font-extrabold text-slate-900">${esc(f.name || "Former Bataidar")}</span>
                          <span class="text-xs font-bold text-slate-600">${esc(f.plotNickname || f.plotLocation || "Plot")} · <span class="font-mono">${roundMoney2(f.areaDecimal)} Dec</span></span>
                          ${f.removedAt ? `<span class="text-xs font-mono text-slate-500">Removed: ${esc(formatDisplayDateDDMMYYYY(f.removedAt) || f.removedAt)}</span>` : ""}
                        </div>
                        <div class="flex items-center gap-3 shrink-0">
                          <span class="inline-flex rounded-lg border px-2.5 py-0.5 text-xs font-extrabold font-mono ${balCls}">${esc(balLabel)}</span>
                          <span class="text-slate-500">${iconHtml(isExpanded ? "chevron-up" : "chevron-down", "h-4 w-4")}</span>
                        </div>
                      </button>
                      ${
                        isExpanded
                          ? `<div class="px-5 pb-5 pt-3 border-t border-slate-200 space-y-4" data-testid="land-former-details-${esc(f.id)}">
                               <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                                 <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="font-bold uppercase text-slate-500">Contact Mobile</div><div class="text-sm font-extrabold font-mono text-slate-900 mt-0.5">${esc(f.mobile || "-")}</div></div>
                                 <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="font-bold uppercase text-slate-500">Aadhaar Number</div><div class="text-sm font-bold font-mono text-slate-900 mt-0.5">${esc(f.aadhaar || "-")}</div></div>
                                 <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="font-bold uppercase text-slate-500">Plot &amp; Area Farmed</div><div class="text-sm font-extrabold text-slate-900 mt-0.5">${esc(f.plotNickname || "-")} (${roundMoney2(f.areaDecimal)} Dec)</div></div>
                                 <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="font-bold uppercase text-slate-500">Plot Owner</div><div class="text-sm font-bold text-slate-900 mt-0.5">${esc(f.plotOwnerName || "-")}</div></div>
                               </div>
                               <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono tabular-nums">
                                 <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="font-sans font-bold uppercase text-slate-500">Total Billed</div><div class="text-base font-extrabold text-slate-900 mt-0.5">₹${formatINR(f.totalBilled)}</div></div>
                                 <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="font-sans font-bold uppercase text-slate-500">Total Paid</div><div class="text-base font-extrabold text-emerald-700 mt-0.5">₹${formatINR(f.totalPaid)}</div></div>
                                 <div class="kh-lfd-subcard rounded-xl px-3.5 py-2.5"><div class="font-sans font-bold uppercase text-slate-500">Final Balance</div><div class="text-base font-extrabold ${f.balanceType === "Due" ? "text-rose-700" : f.balanceType === "Advance" ? "text-sky-700" : "text-emerald-700"} mt-0.5">${esc(balLabel)}</div></div>
                               </div>
                               <div class="text-xs space-y-1.5">
                                 <div><span class="font-bold text-slate-600">Rate(s) Charged:</span> <span class="font-mono font-bold text-slate-900">${rates.map((r) => `₹${formatINR(r.ratePerDecimal)}/Dec${r.changedAt ? ` (${esc(r.changedAt)})` : ""}`).join(" → ")}</span></div>
                                 ${f.address ? `<div><span class="font-bold text-slate-600">Address:</span> <span class="text-slate-800">${esc(f.address)}</span></div>` : ""}
                                 ${f.notes ? `<div><span class="font-bold text-slate-600">Notes:</span> <span class="text-slate-800">${esc(f.notes)}</span></div>` : ""}
                               </div>
                             </div>`
                          : ""
                      }
                    </div>`;
                })
                .join("")}
            </div>`
      }
    </div>`;
}

function renderLandRecordsTabHtml() {
  const lfd = state.landFd;
  const view = lfd.landView || "dashboard";
  let bodyHtml = "";
  if (view === "create") {
    bodyHtml = renderLandCreatePlotViewHtml();
  } else if (view === "detail") {
    bodyHtml = renderLandPlotDetailsViewHtml();
  } else if (view === "archive") {
    bodyHtml = renderLandFormerBataidarsArchiveViewHtml();
  } else {
    bodyHtml = renderLandDashboardViewHtml();
  }
  return `<div data-testid="lfd-panel-land">${bodyHtml}</div>`;
}


function renderFixedDepositTabHtml(properties, bills) {
  const lfd = state.landFd;
  const fdEntries = lfd.fdPortfolio || [];
  const sub = lfd.fdSubTab || "calculator";
  const summary = computePlaceWisePortfolioSummary({ properties, bills, fdPortfolio: fdEntries });
  const placeOptions = Array.from(
    new Set([
      ...properties.map((p) => String(p.name || "").trim()).filter(Boolean),
      ...summary.places.map((pl) => pl.placeName).filter(Boolean),
      "General / Combined Pool",
    ])
  );
  const fdDraft = lfd.fdDraft || createDefaultFdDraft(placeOptions[0] || "General / Combined Pool");
  const calcMat = fdDraft.maturityManual && Number(fdDraft.projectedMaturity) > 0
    ? roundMoney2(fdDraft.projectedMaturity)
    : isSavingFdCategory(fdDraft.utilizationCategory)
    ? computeFdMaturityAmount(fdDraft.initialAmount, fdDraft.interestRate, fdDraft.tenureYears)
    : roundMoney2(fdDraft.initialAmount);

  let subContent = "";
  if (sub === "calculator") {
    const visiblePlaces = summary.places;
    subContent = `
      <div class="space-y-5" data-testid="fd-view-calculator">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5" data-testid="fd-summary-cards">
          <div class="kh-lfd-card rounded-2xl p-4">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">TOTAL COLLECTED (ALL PLACES)</div>
            <div class="text-2xl font-extrabold font-mono text-slate-900 mt-1">₹${formatINR(summary.totalCollected)}</div>
            <div class="text-xs text-slate-500 mt-1">Auto-calculated from all rent collections</div>
          </div>
          <div class="kh-lfd-card rounded-2xl p-4">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">TOTAL IN SAVING / FUTURE FD</div>
            <div class="text-2xl font-extrabold font-mono text-emerald-700 mt-1">₹${formatINR(summary.totalSavingFd)}</div>
            <div class="text-xs font-mono font-semibold text-slate-600 mt-1">Projected Maturity: ₹${formatINR(summary.totalProjectedMaturity)}</div>
          </div>
          <div class="kh-lfd-card rounded-2xl p-4">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-amber-700">USED FOR OTHER PURPOSES</div>
            <div class="text-2xl font-extrabold font-mono text-amber-700 mt-1">₹${formatINR(summary.totalOtherUsed)}</div>
            <div class="text-xs font-mono font-semibold text-slate-600 mt-1">Portfolio Entries: ${summary.totalEntriesCount}</div>
          </div>
          <div class="kh-lfd-card rounded-2xl p-4">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-blue-700">REMAINING UNALLOCATED POOL</div>
            <div class="text-2xl font-extrabold font-mono ${summary.remainingPool >= 0 ? "text-blue-700" : "text-rose-700"} mt-1">₹${formatINR(summary.remainingPool)}</div>
            <div class="text-xs text-slate-500 mt-1">Collected minus Total Used</div>
          </div>
        </div>
        <div class="kh-lfd-card rounded-2xl p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="text-xs font-extrabold uppercase tracking-wider text-slate-700">PLACE-WISE COLLECTION, USED PURPOSE &amp; REMAINING BALANCE</div>
            <button type="button" data-lfd-action="toggle-show-all-places" class="h-8 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer">${lfd.showAllPlaces ? "Scrollable Strip View" : "Show All Places"}</button>
          </div>
          <div class="${lfd.showAllPlaces ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3" : "flex items-stretch gap-3 overflow-x-auto pb-1"}">
            ${
              visiblePlaces.length
                ? visiblePlaces
                    .map((pl) => `
                      <button type="button" data-fd-select-place="${esc(pl.placeName)}" class="${lfd.showAllPlaces ? "" : "min-w-[235px] shrink-0"} text-left rounded-xl border p-3 transition cursor-pointer ${fdDraft.sourcePlace === pl.placeName ? "border-blue-600 bg-blue-50/80 ring-2 ring-blue-500/20" : "border-slate-200 bg-slate-50 hover:border-blue-300"}">
                        <div class="flex items-center justify-between gap-2 mb-2">
                          <span class="text-xs font-extrabold text-slate-900 truncate">${esc(pl.placeName)}</span>
                          <span class="rounded px-1.5 py-0.5 text-[10px] font-mono font-bold ${pl.available >= 0 ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}">Avail ₹${formatINR(pl.available)}</span>
                        </div>
                        <div class="grid grid-cols-3 gap-1.5 text-[11px] font-mono">
                          <div><span class="block text-[9px] text-slate-500 font-sans">Collected</span><strong class="text-slate-900">₹${formatINR(pl.collected)}</strong></div>
                          <div><span class="block text-[9px] text-slate-500 font-sans">Saving/FD</span><strong class="text-emerald-700">₹${formatINR(pl.savingFd)}</strong></div>
                          <div><span class="block text-[9px] text-slate-500 font-sans">Other Use</span><strong class="text-amber-700">₹${formatINR(pl.otherUsed)}</strong></div>
                        </div>
                      </button>`)
                    .join("")
                : `<div class="text-xs text-slate-500 py-2">No places or rent collections found yet.</div>`
            }
          </div>
        </div>
        <form id="kh-fd-entry-form" data-testid="fd-entry-form" class="kh-lfd-card rounded-2xl p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h3 class="text-sm sm:text-base font-extrabold text-slate-900">${lfd.editingFdId ? "Edit Portfolio Usage / Saving (FD) Entry" : "Add Portfolio Usage / Saving (FD) Entry"}</h3>
              <p class="text-xs text-slate-500">Saved directly to dedicated columns in Google Sheet <span class="font-mono font-bold text-slate-700">FD_Portfolio</span></p>
            </div>
            ${lfd.editingFdId ? `<button type="button" data-lfd-action="reset-fd-edit" class="h-8 px-3 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer">Cancel Edit</button>` : ""}
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div>
              <label for="kh-fd-source-place" class="block font-bold text-slate-700 mb-1">Source Place / Property *</label>
              <select id="kh-fd-source-place" required class="w-full h-10 rounded-xl px-3 text-sm font-semibold">
                ${placeOptions.map((po) => `<option value="${esc(po)}" ${fdDraft.sourcePlace === po ? "selected" : ""}>${esc(po)}</option>`).join("")}
              </select>
            </div>
            <div>
              <label for="kh-fd-category" class="block font-bold text-slate-700 mb-1">Utilization Category *</label>
              <select id="kh-fd-category" required class="w-full h-10 rounded-xl px-3 text-sm font-semibold">
                <option value="Saving / Fixed Deposit (FD)" ${fdDraft.utilizationCategory === "Saving / Fixed Deposit (FD)" ? "selected" : ""}>Saving / Fixed Deposit (FD)</option>
                <option value="Other Used Purposes" ${fdDraft.utilizationCategory === "Other Used Purposes" ? "selected" : ""}>Other Used Purposes</option>
              </select>
            </div>
            <div><label for="kh-fd-purpose" class="block font-bold text-slate-700 mb-1">Used For What Purpose *</label><input id="kh-fd-purpose" type="text" required value="${esc(fdDraft.purpose)}" placeholder="e.g. Future Education FD, Property Purchase..." class="w-full h-10 rounded-xl px-3 text-sm" /></div>
            <div><label for="kh-fd-amount" class="block font-bold text-slate-700 mb-1">Total Initial Funding / Used Amount (₹) *</label><input id="kh-fd-amount" type="number" step="any" min="1" required value="${esc(fdDraft.initialAmount)}" placeholder="e.g. 500000" class="w-full h-10 rounded-xl px-3 text-sm font-mono" /></div>
            <div><label for="kh-fd-start-date" class="block font-bold text-slate-700 mb-1">Usage / Start Date *</label><input id="kh-fd-start-date" type="date" required value="${esc(fdDraft.startDate || getISTDateString())}" class="w-full h-10 rounded-xl px-3 text-sm font-mono" /></div>
            <div><label for="kh-fd-rate" class="block font-bold text-slate-700 mb-1">Interest Rate (% p.a.)</label><input id="kh-fd-rate" type="number" step="0.01" min="0" value="${esc(fdDraft.interestRate)}" placeholder="e.g. 7.1" class="w-full h-10 rounded-xl px-3 text-sm font-mono" /></div>
            <div><label for="kh-fd-tenure" class="block font-bold text-slate-700 mb-1">Tenure (Years)</label><input id="kh-fd-tenure" type="number" step="0.5" min="0" value="${esc(fdDraft.tenureYears)}" placeholder="e.g. 5" class="w-full h-10 rounded-xl px-3 text-sm font-mono" /></div>
            <div><label for="kh-fd-maturity" class="block font-bold text-slate-700 mb-1">Projected Maturity Amount (₹)</label><input id="kh-fd-maturity" type="number" step="any" min="0" value="${calcMat > 0 ? calcMat : ""}" placeholder="Auto-calculated" class="w-full h-10 rounded-xl px-3 text-sm font-mono font-bold text-emerald-700" /></div>
            <div><label for="kh-fd-notes" class="block font-bold text-slate-700 mb-1">Notes</label><input id="kh-fd-notes" type="text" value="${esc(fdDraft.notes)}" placeholder="Bank name, FD receipt ref, or remarks..." class="w-full h-10 rounded-xl px-3 text-sm" /></div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <div id="kh-fd-live-preview" class="text-xs font-mono text-slate-600">
              Est. Interest Gain: <strong class="text-emerald-700">₹${formatINR(Math.max(0, calcMat - (Number(fdDraft.initialAmount) || 0)))}</strong> · Projected Maturity: <strong class="text-slate-900">₹${formatINR(calcMat)}</strong>
            </div>
            <button type="submit" ${lfd.saving ? "disabled" : ""} data-testid="fd-save-entry-btn" class="h-10 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 kh-lfd-solid-text text-xs font-extrabold inline-flex items-center gap-2 shadow-md shadow-emerald-600/20 cursor-pointer">
              ${iconHtml("save", "h-4 w-4")}
              <span>${lfd.saving ? "Saving..." : lfd.editingFdId ? "Update Portfolio Entry" : "Save FD / Portfolio Entry"}</span>
            </button>
          </div>
        </form>
      </div>`;
  } else if (sub === "history") {
    const catFilter = lfd.historyCategoryFilter || "all";
    const placeFilter = lfd.historyPlaceFilter || "all";
    const filteredHistory = fdEntries.filter((e) => {
      const isFd = isSavingFdCategory(e.utilizationCategory);
      if (catFilter === "saving_fd" && !isFd) return false;
      if (catFilter === "other" && isFd) return false;
      if (placeFilter !== "all" && String(e.sourcePlace || "General") !== placeFilter) return false;
      return true;
    });
    subContent = `
      <div class="space-y-4" data-testid="fd-view-history">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2">
            ${[
              ["all", "View: All Portfolio"],
              ["saving_fd", "Saving / Future Saving (FD)"],
              ["other", "Other Used Purposes"],
            ]
              .map(([k, lbl]) => `<button type="button" data-fd-filter-cat="${k}" class="h-9 px-3.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${catFilter === k ? "kh-lfd-tab-active" : "kh-lfd-tab-idle"}">${lbl}</button>`)
              .join("")}
          </div>
          <select id="kh-fd-history-place" class="h-9 rounded-xl px-3 text-xs font-semibold">
            <option value="all" ${placeFilter === "all" ? "selected" : ""}>All Places (Complete Portfolio)</option>
            ${placeOptions.map((po) => `<option value="${esc(po)}" ${placeFilter === po ? "selected" : ""}>${esc(po)}</option>`).join("")}
          </select>
        </div>
        ${
          filteredHistory.length
            ? `<div class="space-y-2.5">
                ${filteredHistory
                  .map((e) => {
                    const isFd = isSavingFdCategory(e.utilizationCategory);
                    const mat = Number(e.projectedMaturity) > 0 ? Number(e.projectedMaturity) : Number(e.initialAmount) || 0;
                    const gain = Math.max(0, roundMoney2(mat - (Number(e.initialAmount) || 0)));
                    return `
                      <div class="kh-lfd-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3" data-testid="fd-history-row-${esc(e.id)}">
                        <div class="space-y-1 min-w-0">
                          <div class="flex flex-wrap items-center gap-2">
                            <span class="text-sm font-extrabold text-slate-900">${esc(e.purpose || "Portfolio Entry")}</span>
                            <span class="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${isFd ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}">${esc(e.utilizationCategory)}</span>
                            <span class="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">${esc(e.sourcePlace || "General")}</span>
                          </div>
                          <div class="text-xs text-slate-600 font-mono">
                            Start: ${esc(formatDisplayDateDDMMYYYY(e.startDate) || "-")} ${isFd ? `· Rate: ${Number(e.interestRate) || 0}% p.a. · Tenure: ${Number(e.tenureYears) || 0} yrs` : ""}
                          </div>
                          ${e.notes ? `<div class="text-[11px] text-slate-500">${esc(e.notes)}</div>` : ""}
                        </div>
                        <div class="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                          <div class="text-right font-mono">
                            <div class="text-sm font-extrabold text-slate-900">₹${formatINR(e.initialAmount)}</div>
                            ${isFd ? `<div class="text-[11px] font-bold text-emerald-700">Maturity: ₹${formatINR(mat)} (+₹${formatINR(gain)})</div>` : `<div class="text-[11px] text-slate-500">Utilized</div>`}
                          </div>
                          <div class="flex items-center gap-1.5">
                            <button type="button" data-fd-edit-entry="${esc(e.id)}" class="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer">Edit</button>
                            <button type="button" data-fd-delete-entry="${esc(e.id)}" class="h-8 px-2.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer">${iconHtml("trash-2", "h-3.5 w-3.5")}</button>
                          </div>
                        </div>
                      </div>`;
                  })
                  .join("")}
              </div>`
            : `<div class="kh-lfd-card rounded-2xl p-8 text-center text-xs text-slate-500">No FD or portfolio records found in Google Sheets for this filter.</div>`
        }
      </div>`;
  } else {
    const proj = computeFiveYearFdCashflowAndTds(
      fdEntries,
      Number(lfd.tdsRatePercent) || 10,
      Number(lfd.tdsThreshold) || 40000,
      getISTDateParts().year
    );
    subContent = `
      <div class="space-y-4" data-testid="fd-view-projection">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div class="kh-lfd-card rounded-2xl p-4"><div class="text-[11px] font-extrabold uppercase text-slate-500">ACTIVE FD PRINCIPAL</div><div class="text-2xl font-extrabold font-mono text-slate-900 mt-1">₹${formatINR(proj.totalPrincipal)}</div><div class="text-xs text-slate-500 mt-1">${proj.activeFdCount} active FD saving entr${proj.activeFdCount === 1 ? "y" : "ies"}</div></div>
          <div class="kh-lfd-card rounded-2xl p-4"><div class="text-[11px] font-extrabold uppercase text-emerald-700">5-YR GROSS INTEREST</div><div class="text-2xl font-extrabold font-mono text-emerald-700 mt-1">₹${formatINR(proj.cumulativeGrossInterest)}</div><div class="text-xs text-slate-500 mt-1">Quarterly compounding estimate</div></div>
          <div class="kh-lfd-card rounded-2xl p-4"><div class="text-[11px] font-extrabold uppercase text-rose-700">ESTIMATED 5-YR TDS</div><div class="text-2xl font-extrabold font-mono text-rose-700 mt-1">₹${formatINR(proj.cumulativeTds)}</div><div class="text-xs text-slate-500 mt-1">${Number(lfd.tdsRatePercent)}% TDS if annual interest &gt; ₹${formatINR(lfd.tdsThreshold)}</div></div>
          <div class="kh-lfd-card rounded-2xl p-4"><div class="text-[11px] font-extrabold uppercase text-blue-700">NET 5-YR CORPUS</div><div class="text-2xl font-extrabold font-mono text-blue-700 mt-1">₹${formatINR(proj.finalNetCorpus)}</div><div class="text-xs font-mono text-slate-600 mt-1">Net Interest: ₹${formatINR(proj.cumulativeNetInterest)}</div></div>
        </div>
        <div class="kh-lfd-card rounded-2xl overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
            <div>
              <h4 class="text-sm font-extrabold text-slate-900">5-Year Cashflow &amp; TDS Projection Schedule</h4>
              <p class="text-[11px] text-slate-500">Based on all active Saving / Fixed Deposit (FD) entries in Google Sheets</p>
            </div>
            <div class="flex items-center gap-2 text-xs">
              <label for="kh-fd-tds-threshold" class="font-bold text-slate-600">TDS Threshold:</label>
              <select id="kh-fd-tds-threshold" class="h-8 rounded-lg px-2.5 text-xs font-mono font-bold">
                <option value="40000" ${Number(lfd.tdsThreshold) === 40000 ? "selected" : ""}>₹40,000 (Standard)</option>
                <option value="50000" ${Number(lfd.tdsThreshold) === 50000 ? "selected" : ""}>₹50,000 (Senior Citizen)</option>
              </select>
            </div>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="bg-slate-100 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                <tr>
                  <th class="px-4 py-3">Year</th>
                  <th class="px-4 py-3 text-right">Opening Corpus (₹)</th>
                  <th class="px-4 py-3 text-right">Gross Interest (₹)</th>
                  <th class="px-4 py-3 text-right">TDS Deduction (₹)</th>
                  <th class="px-4 py-3 text-right">Net Interest (₹)</th>
                  <th class="px-4 py-3 text-right">Closing Corpus (₹)</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-200 font-mono">
                ${
                  proj.activeFdCount
                    ? proj.yearlyRows
                        .map(
                          (r) => `
                          <tr class="hover:bg-slate-50">
                            <td class="px-4 py-3 font-sans font-extrabold text-slate-900">Year ${r.yearIndex} <span class="text-slate-500 font-mono font-normal">(${r.calendarYear})</span></td>
                            <td class="px-4 py-3 text-right text-slate-800">₹${formatINR(r.openingCorpus)}</td>
                            <td class="px-4 py-3 text-right font-bold text-emerald-700">+₹${formatINR(r.grossInterest)}</td>
                            <td class="px-4 py-3 text-right font-bold ${r.tdsDeducted > 0 ? "text-rose-700" : "text-slate-400"}">${r.tdsDeducted > 0 ? `-₹${formatINR(r.tdsDeducted)}` : "₹0"}</td>
                            <td class="px-4 py-3 text-right font-bold text-blue-700">+₹${formatINR(r.netInterest)}</td>
                            <td class="px-4 py-3 text-right font-extrabold text-slate-900">₹${formatINR(r.closingCorpus)}</td>
                          </tr>`
                        )
                        .join("")
                    : `<tr><td colspan="6" class="px-4 py-8 text-center font-sans text-slate-500">Add at least one "Saving / Fixed Deposit (FD)" entry to view your 5-Year Cashflow &amp; TDS Projection.</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  return `
    <div class="space-y-5" data-testid="lfd-panel-fd">
      <div class="flex flex-wrap items-center gap-2" role="tablist" aria-label="Fixed deposit views">
        ${[
          ["calculator", "1. Calculate & Add FD / Portfolio"],
          ["history", `2. FD & Portfolio History (${fdEntries.length})`],
          ["projection", "3. 5-Year Cashflow & TDS Projection"],
        ]
          .map(([id, label]) => {
            const isSel = sub === id;
            return `<button type="button" role="tab" aria-selected="${isSel}" data-fd-subtab="${id}" data-testid="fd-subtab-${id}" class="h-10 px-4 rounded-xl text-xs font-extrabold transition cursor-pointer ${isSel ? "kh-lfd-tab-active" : "kh-lfd-tab-idle"}">${label}</button>`;
          })
          .join("")}
      </div>
      ${subContent}
    </div>`;
}

function renderLandAndFdModal(properties, bills) {
  const lfd = state.landFd;
  const activeTab = lfd.activeTab === "fd" ? "fd" : "land";
  return `
    <div role="region" aria-label="Land Records and Fixed Deposit (FD)" data-testid="land-fd-modal" class="kh-inline-panel-section w-full">
      <div class="kh-land-fd-panel kh-inline-panel-card w-full overflow-hidden flex flex-col">
        <div class="px-3.5 sm:px-6 py-2.5 sm:py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div class="flex flex-wrap items-center gap-2" role="tablist" aria-label="Land Records and Fixed Deposit sections">
            <button type="button" role="tab" aria-selected="${activeTab === "land"}" data-lfd-tab="land" data-testid="lfd-tab-land" class="h-9 sm:h-10 px-3.5 sm:px-5 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 transition cursor-pointer ${activeTab === "land" ? "kh-lfd-tab-active" : "kh-lfd-tab-idle"}">
              ${iconHtml("map", "h-4 w-4")}
              <span>Land Record</span>
            </button>
            <button type="button" role="tab" aria-selected="${activeTab === "fd"}" data-lfd-tab="fd" data-testid="lfd-tab-fd" class="h-9 sm:h-10 px-3.5 sm:px-5 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 transition cursor-pointer ${activeTab === "fd" ? "kh-lfd-tab-active" : "kh-lfd-tab-idle"}">
              ${iconHtml("landmark", "h-4 w-4")}
              <span>Fixed Deposit (FD)</span>
            </button>
          </div>
          ${lfd.error ? `<div class="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">${esc(lfd.error)}</div>` : ""}
        </div>
        <div class="kh-inline-panel-body p-3.5 sm:p-6 pb-28 sm:pb-8">
          ${activeTab === "land" ? renderLandRecordsTabHtml() : renderFixedDepositTabHtml(properties, bills)}
        </div>
      </div>
    </div>`;
}

window.renderPageMainContent = function renderLandPageContent() {
  const sortedProps = sortPropertiesByName(state.workspace.properties);
  const firstPropName = sortedProps[0]?.name || "General / Combined Pool";
  if (state.landFd?.fdDraft && !state.landFd.fdDraft.sourcePlace) {
    state.landFd.fdDraft.sourcePlace = firstPropName;
  }
  return renderLandAndFdModal(sortedProps, state.workspace.bills || []);
};

window.onPageBootReady = function onLandPageBootReady() {
  loadLandAndFdData(state.landFd.loadedOnce).catch(() => {});
};