/* ============================================================================
 * KIRAYAHUB SITE 2 — HOME PAGE (PROPERTIES & FLATS GRID - home.html)
 * ========================================================================== */
"use strict";

const FLAT_CARD_THEME = {
  vacant: {
    card: "bg-white/80 border-slate-200 hover:border-slate-400 text-slate-900 shadow-[0_14px_34px_rgba(15,23,42,0.22)]",
    title: "text-slate-900",
    subtext: "text-slate-700",
    icon: "text-slate-600",
    divider: "border-slate-300/80",
    badge: "bg-slate-100/90 text-slate-800 border-slate-300",
    statusText: "text-slate-700",
    label: "Vacant Flat",
  },
  occupied_no_bill: {
    card: "bg-[#fef08a]/82 border-[#eab308] hover:border-[#ca8a04] text-amber-950 shadow-[0_14px_34px_rgba(234,179,8,0.28)]",
    title: "text-amber-950",
    subtext: "text-amber-950/90",
    icon: "text-amber-800",
    divider: "border-amber-900/20",
    badge: "bg-amber-950/12 text-amber-950 border-amber-700/40",
    statusText: "text-amber-950",
    label: "No Bill Generated",
  },
  due: {
    card: "bg-[#fecaca]/82 border-[#ef4444] hover:border-[#dc2626] text-red-950 shadow-[0_14px_34px_rgba(239,68,68,0.28)]",
    title: "text-red-950",
    subtext: "text-red-950/90",
    icon: "text-red-700",
    divider: "border-red-900/20",
    badge: "bg-red-600 text-white border-red-700",
    statusText: "text-red-900",
    label: "Due Pending",
  },
  paid: {
    card: "bg-[#bbf7d0]/82 border-[#22c55e] hover:border-[#16a34a] text-emerald-950 shadow-[0_14px_34px_rgba(34,197,94,0.26)]",
    title: "text-emerald-950",
    subtext: "text-emerald-950/90",
    icon: "text-emerald-700",
    divider: "border-emerald-900/20",
    badge: "bg-emerald-600 text-white border-emerald-700",
    statusText: "text-emerald-950",
    label: "Fully Paid",
  },
  overpaid: {
    card: "bg-[linear-gradient(135deg,rgba(254,243,199,0.84)_0%,rgba(253,230,138,0.82)_46%,rgba(234,179,8,0.84)_100%)] border-[#b45309] hover:border-[#92400e] text-amber-950 shadow-[0_16px_38px_rgba(217,119,6,0.38)]",
    title: "text-amber-950",
    subtext: "text-amber-950/90",
    icon: "text-amber-900",
    divider: "border-amber-950/20",
    badge: "bg-amber-950 text-amber-200 border-amber-900",
    statusText: "text-amber-950",
    label: "Advance / Overpaid",
  },
};

function renderPropertyAndFlatView() {
  const sortedProperties = sortPropertiesByName(state.workspace.properties);
  const q = state.searchQuery.trim().toLowerCase();
  const visibleProperties = q
    ? sortedProperties.filter((p) => {
        if (
          String(p.name || "").toLowerCase().includes(q) ||
          String(p.address || "").toLowerCase().includes(q)
        ) {
          return true;
        }
        return state.workspace.flats.some(
          (f) =>
            f.propertyId === p.id &&
            (String(f.flatName || "").toLowerCase().includes(q) ||
              String(f.renterName || "").toLowerCase().includes(q) ||
              String(f.mobileNumber || "").toLowerCase().includes(q))
        );
      })
    : sortedProperties;

  if (
    state.selectedPropertyId &&
    !visibleProperties.some((p) => p.id === state.selectedPropertyId)
  ) {
    state.selectedPropertyId = null;
  }

  const activeProp = state.selectedPropertyId
    ? visibleProperties.find((p) => p.id === state.selectedPropertyId) || null
    : null;
  const showFlatsGrid = Boolean(activeProp || q);
  const visibleFlats = showFlatsGrid
    ? state.workspace.flats.filter((f) => {
        if (activeProp && f.propertyId !== activeProp.id && !q) return false;
        if (!q) return f.propertyId === activeProp.id;
        const prop = state.workspace.properties.find((p) => p.id === f.propertyId);
        return (
          String(f.flatName || "").toLowerCase().includes(q) ||
          String(f.renterName || "").toLowerCase().includes(q) ||
          String(f.mobileNumber || "").toLowerCase().includes(q) ||
          String(f.aadhaarNumber || "").toLowerCase().includes(q) ||
          String(prop?.name || "").toLowerCase().includes(q)
        );
      })
    : [];

  return `
    <div class="mx-auto max-w-[1440px] px-4 sm:px-6 pt-1 pb-6 space-y-6">
      <section aria-label="Properties List" class="space-y-3">
        <div id="kh-property-scroll-bar" data-testid="property-scroll-bar" class="flex items-stretch gap-3.5 overflow-x-auto overscroll-x-contain pb-2">
          ${
            visibleProperties
              .map((prop) => {
                const propFlats = state.workspace.flats.filter((f) => f.propertyId === prop.id);
                const propDueCount = propFlats.filter(
                  (f) => getFlatStatusSummary(f, state.workspace.bills).isDue
                ).length;
                const isSelected = activeProp?.id === prop.id;
                return `
                  <button type="button" data-select-property="${esc(prop.id)}" data-testid="property-card-${esc(prop.id)}" aria-expanded="${isSelected ? "true" : "false"}" class="shrink-0 w-[265px] sm:w-[290px] text-left rounded-2xl border p-4 transition duration-200 cursor-pointer ${
                    isSelected
                      ? "border-[#007BFF] bg-slate-950/80 shadow-[0_12px_32px_rgba(0,123,255,0.35)] ring-1 ring-[#007BFF]/60"
                      : "border-white/25 bg-slate-950/65 hover:bg-slate-950/75 hover:border-white/40"
                  }">
                    <div class="flex items-start justify-between gap-2">
                      <div class="min-w-0">
                        <h3 class="text-base font-bold text-white truncate">${esc(prop.name)}</h3>
                        <p class="mt-0.5 text-xs text-slate-300 flex items-center gap-1 truncate">
                          ${iconHtml("map-pin", "h-3.5 w-3.5 shrink-0 text-amber-400")}
                          <span class="truncate">${esc(prop.address)}</span>
                        </p>
                      </div>
                      <span class="shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-bold font-mono ${
                        isSelected ? "bg-[#007BFF] text-white" : "bg-white/15 text-slate-200"
                      }">${propFlats.length} Flats</span>
                    </div>
                    <div class="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between text-xs">
                      <span class="text-slate-300 font-mono truncate max-w-[160px]">${esc(prop.upiId)}</span>
                      <span class="font-semibold ${propDueCount > 0 ? "text-rose-400" : "text-emerald-400"}">
                        ${propDueCount > 0 ? `${propDueCount} Due` : "All Clear"}
                      </span>
                    </div>
                  </button>`;
              })
              .join("") ||
            `<div class="w-full rounded-2xl border border-white/20 bg-slate-950/70 p-6 text-center text-sm text-slate-200">
              ${
                state.workspace.properties.length === 0
                  ? "No properties yet. Open Profile &rarr; Add Property to create your first building."
                  : "No properties matched your search."
              }
            </div>`
          }
        </div>
      </section>
      ${
        showFlatsGrid
          ? `<section aria-label="Flats Grid" class="space-y-3.5">
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4" data-testid="flats-grid">
                ${
                  visibleFlats
                    .map((flat) => {
                      const summary = getFlatStatusSummary(flat, state.workspace.bills);
                      const parentProp = state.workspace.properties.find((p) => p.id === flat.propertyId);
                      const theme = FLAT_CARD_THEME[summary.visualStatus];
                      const avatarDetails = summary.isOccupied
                        ? resolveRenterAvatarDetails(resolveFlatRenterPhotoCandidate(flat, state.workspace.renterHistory))
                        : { directUrl: "", fallbackUrl: "", fileId: "" };
                      const renterAvatarUrl = avatarDetails.directUrl;
                      return `
                        <button type="button" data-select-flat="${esc(flat.id)}" data-testid="flat-card-${esc(flat.id)}" data-flat-status="${summary.visualStatus}" class="kh-flat-card group text-left rounded-2xl border-2 p-4 transition duration-200 hover:-translate-y-0.5 cursor-pointer ${theme.card}">
                          <div class="flex items-start justify-between gap-2">
                            <div class="min-w-0 flex-1">
                              <div class="text-lg font-extrabold tracking-tight flex items-center gap-1.5 ${theme.title}">
                                <span class="truncate">${esc(flat.flatName)}</span>
                                ${iconHtml("chevron-right", "h-4 w-4 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition shrink-0")}
                              </div>
                              <div class="mt-2 flex items-center gap-3 min-w-0 ${theme.subtext}">
                                <div class="h-13 w-13 sm:h-14 sm:w-14 rounded-full overflow-hidden shrink-0 border-2 border-white/85 ring-1 ring-slate-900/15 bg-white/85 flex items-center justify-center shadow-sm" data-testid="flat-renter-avatar-wrap-${esc(flat.id)}">
                                  ${
                                    renterAvatarUrl
                                      ? `<img src="${esc(renterAvatarUrl)}" data-fallback-src="${esc(avatarDetails.fallbackUrl)}" referrerpolicy="no-referrer" alt="${esc(flat.renterName || "Renter")}" class="h-full w-full object-cover object-top" data-testid="flat-renter-avatar-${esc(flat.id)}" onerror="const fb=this.getAttribute('data-fallback-src');if(fb&&this.dataset.fbTried!=='1'){this.dataset.fbTried='1';this.src=fb;return;}this.classList.add('hidden');if(this.nextElementSibling){this.nextElementSibling.classList.remove('hidden');this.nextElementSibling.classList.add('flex');}" /><span class="hidden w-full h-full items-center justify-center">${iconHtml("user", `h-6 w-6 ${theme.icon}`)}</span>`
                                      : iconHtml("user", `h-6 w-6 ${theme.icon}`)
                                  }
                                </div>
                                <h3 class="truncate text-lg font-bold leading-snug tracking-tight ${theme.title}">${esc(summary.isOccupied ? flat.renterName : "Vacant Unit")}</h3>
                              </div>
                            </div>
                            <span class="shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-bold tracking-wide uppercase ${theme.badge}">${theme.label}</span>
                          </div>
                          <div class="mt-4 space-y-2 text-xs">
                            <div class="flex items-center justify-between">
                              <span class="${theme.subtext}">Monthly Rent</span>
                              <span class="font-mono font-extrabold text-sm tabular-nums ${theme.title}">₹${formatINR(flat.rentAmount)}</span>
                            </div>
                            <div class="flex items-center justify-between">
                              <span class="${theme.subtext}">Latest Receipt</span>
                              <span class="font-semibold flex items-center gap-1 ${theme.title}">
                                ${iconHtml("receipt", "h-3.5 w-3.5 opacity-80")}
                                <span>${esc(summary.latestReceiptMonth)}</span>
                              </span>
                            </div>
                          </div>
                          <div class="mt-3.5 pt-3 border-t ${theme.divider} flex items-center justify-between text-xs">
                            ${
                              summary.visualStatus === "due"
                                ? `<span class="flex items-center gap-1 font-extrabold font-mono tabular-nums ${theme.statusText}">${iconHtml("clock", "h-3.5 w-3.5")}<span>Pending Due: ₹${formatINR(summary.pendingDue)}</span></span>`
                                : summary.visualStatus === "overpaid"
                                ? `<span class="flex items-center gap-1 font-extrabold font-mono tabular-nums ${theme.statusText}">${iconHtml("sparkles", "h-3.5 w-3.5")}<span>Advance: +₹${formatINR(summary.overpaidAmount)}</span></span>`
                                : summary.visualStatus === "paid"
                                ? `<span class="flex items-center gap-1 font-extrabold ${theme.statusText}">${iconHtml("check-circle-2", "h-3.5 w-3.5")}<span>Fully Paid</span></span>`
                                : summary.visualStatus === "occupied_no_bill"
                                ? `<span class="flex items-center gap-1 font-extrabold ${theme.statusText}">${iconHtml("file-warning", "h-3.5 w-3.5")}<span>Bill Not Generated</span></span>`
                                : `<span class="flex items-center gap-1 font-bold ${theme.statusText}">${iconHtml("door-open", "h-3.5 w-3.5")}<span>Ready to Rent</span></span>`
                            }
                            ${(!activeProp || q) && parentProp ? `<span class="text-[11px] font-medium truncate max-w-[110px] ${theme.subtext}">${esc(parentProp.name)}</span>` : ""}
                          </div>
                        </button>`;
                    })
                    .join("") ||
                  `<div class="col-span-full rounded-2xl border border-white/20 bg-slate-950/60 p-8 text-center text-sm text-slate-200">
                    ${
                      state.workspace.flats.length === 0
                        ? "No flats added yet. Open Profile &rarr; Add Flat to add units to your property."
                        : "No flats found for this selection."
                    }
                  </div>`
                }
              </div>
            </section>`
          : ""
      }
    </div>`;
}

window.renderPageMainContent = renderPropertyAndFlatView;

function computePropertyBarWheelTarget({
  currentTarget = 0,
  maxScroll = 0,
  deltaX = 0,
  deltaY = 0,
  deltaMode = 0,
  clientWidth = 300,
  speedFactor = 1.15,
}) {
  if (!(maxScroll > 0)) {
    return { shouldHandle: false, nextTarget: 0 };
  }
  const absY = Math.abs(deltaY);
  const absX = Math.abs(deltaX);
  if (!(absY >= absX && deltaY !== 0)) {
    return { shouldHandle: false, nextTarget: Math.max(0, Math.min(maxScroll, currentTarget)) };
  }
  const modeMultiplier = deltaMode === 1 ? 32 : deltaMode === 2 ? Math.max(120, clientWidth || 300) : 1;
  const deltaPx = deltaY * modeMultiplier * speedFactor;
  const nextTarget = Math.round(Math.max(0, Math.min(maxScroll, currentTarget + deltaPx)) * 100) / 100;
  return { shouldHandle: true, nextTarget };
}

window.afterPageRender = function afterHomePageRender() {
  const propBar = document.getElementById("kh-property-scroll-bar");
  if (!propBar || propBar.dataset?.khSmoothWheelBound === "1") return;
  if (propBar.dataset) propBar.dataset.khSmoothWheelBound = "1";

  let currentLeft = propBar.scrollLeft || 0;
  let targetLeft = currentLeft;
  let rafId = null;
  let lastTs = 0;

  const stopAnimation = () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastTs = 0;
  };

  const step = (ts) => {
    if (!propBar.isConnected) {
      stopAnimation();
      return;
    }
    const now = typeof ts === "number" ? ts : 0;
    const dt = lastTs && now > lastTs ? Math.min(50, Math.max(4, now - lastTs)) : 16.667;
    lastTs = now;
    const diff = targetLeft - currentLeft;
    if (Math.abs(diff) < 0.5) {
      currentLeft = targetLeft;
      propBar.scrollLeft = currentLeft;
      stopAnimation();
      return;
    }
    const alpha = 1 - Math.pow(1 - 0.18, dt / 16.667);
    currentLeft += diff * alpha;
    propBar.scrollLeft = currentLeft;
    rafId = window.requestAnimationFrame(step);
  };

  propBar.addEventListener(
    "wheel",
    (ev) => {
      const maxScroll = propBar.scrollWidth - propBar.clientWidth;
      if (maxScroll <= 0) return;
      const baseTarget = rafId !== null ? targetLeft : propBar.scrollLeft;
      const calc = computePropertyBarWheelTarget({
        currentTarget: baseTarget,
        maxScroll,
        deltaX: ev.deltaX,
        deltaY: ev.deltaY,
        deltaMode: ev.deltaMode,
        clientWidth: propBar.clientWidth,
      });
      if (!calc.shouldHandle) {
        stopAnimation();
        currentLeft = propBar.scrollLeft;
        targetLeft = currentLeft;
        return;
      }
      ev.preventDefault();
      if (rafId === null) {
        currentLeft = propBar.scrollLeft;
      }
      targetLeft = calc.nextTarget;
      if (Math.abs(targetLeft - currentLeft) >= 0.5 && rafId === null) {
        lastTs = 0;
        rafId = window.requestAnimationFrame(step);
      }
    },
    { passive: false }
  );

  propBar.addEventListener("scroll", () => {
    if (rafId === null) {
      currentLeft = propBar.scrollLeft;
      targetLeft = currentLeft;
    }
  });

  const onManualInteract = () => {
    stopAnimation();
    currentLeft = propBar.scrollLeft;
    targetLeft = currentLeft;
  };
  propBar.addEventListener("pointerdown", onManualInteract, { passive: true });
  propBar.addEventListener("touchstart", onManualInteract, { passive: true });
};

document.addEventListener("click", (e) => {
  const target = e.target;
  if (!(target instanceof Element)) return;
  const propBtn = target.closest("[data-select-property]");
  if (propBtn) {
    const clickedPid = propBtn.getAttribute("data-select-property");
    state.selectedPropertyId = state.selectedPropertyId === clickedPid ? null : clickedPid;
    saveLocalFallback(STORAGE_KEYS.SELECTED_PROPERTY_ID, state.selectedPropertyId);
    renderApp();
    return;
  }
  const flatBtn = target.closest("[data-select-flat]");
  if (flatBtn) {
    const fid = flatBtn.getAttribute("data-select-flat");
    const flat = state.workspace.flats.find((f) => f.id === fid);
    if (flat) {
      state.selectedPropertyId = flat.propertyId;
      state.selectedFlatId = flat.id;
      saveLocalFallback(STORAGE_KEYS.SELECTED_PROPERTY_ID, flat.propertyId);
      saveLocalFallback(STORAGE_KEYS.SELECTED_FLAT_ID, flat.id);
      navigateToPage("flat", { flatId: flat.id, tab: "calculation" });
    }
  }
});