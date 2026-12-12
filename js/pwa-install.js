/* ============================================================================
 * KIRAYAHUB — PWA INSTALL SUGGESTION, SERVICE WORKER & OFFLINE INDICATOR
 * ========================================================================== */
"use strict";

const KH_PWA_DISMISS_KEY = "kh_pwa_install_dismissed_until_v1";
const KH_PWA_DISMISS_TTL_MS = 3 * 24 * 60 * 60 * 1000;

function detectPwaPlatform(userAgent) {
  const ua = String(userAgent || "").toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return "ios";
  if (/android/.test(ua)) return "android";
  return "desktop";
}

function isRunningStandalonePwa(win, nav) {
  const w = win || (typeof window !== "undefined" ? window : null);
  const n = nav || (typeof navigator !== "undefined" ? navigator : null);
  try {
    if (w && typeof w.matchMedia === "function" && w.matchMedia("(display-mode: standalone)").matches) {
      return true;
    }
  } catch {}
  try {
    if (n && n.standalone === true) return true;
  } catch {}
  return false;
}

function shouldShowPwaInstallBanner({ isInstalled = false, dismissedUntilMs = 0, nowMs = Date.now() }) {
  if (isInstalled) return false;
  if (Number(dismissedUntilMs) > Number(nowMs)) return false;
  return true;
}

function shouldShowPwaInstallCard({ isInstalled = false }) {
  return !Boolean(isInstalled);
}

function resolvePwaInstallActionMode({ hasDeferredPrompt = false, platform = "desktop" }) {
  if (hasDeferredPrompt) return "native-prompt";
  if (platform === "ios") return "ios-guide";
  return "browser-guide";
}

function buildPwaInstallGuideSteps(platform, options = {}) {
  const isEmbeddedIframe = Boolean(options && options.isEmbeddedIframe);
  if (isEmbeddedIframe) {
    return {
      title: "Open Direct Site to Install App",
      subtitle: "Mobile browsers block one-tap app installation inside embedded previews. Open this site directly in Chrome or Safari:",
      steps: [
        "Copy the site link below and open it directly in Chrome (Android) or Safari (iPhone).",
        "Tap \"Install KirayaHub App\" — the mobile home-screen install popup will appear automatically.",
        "Tap \"Install\" to add KirayaHub directly to your mobile home screen.",
      ],
      showCopyLink: true,
    };
  }
  if (platform === "ios") {
    return {
      title: "Install KirayaHub on iPhone / iPad",
      subtitle: "Add KirayaHub to your Home Screen for full-screen app access.",
      steps: [
        "Tap the Share button (square with upward arrow) in the Safari toolbar.",
        "Scroll down and tap \"Add to Home Screen\".",
        "Tap \"Add\" in the top-right corner to install KirayaHub.",
      ],
      showCopyLink: false,
    };
  }
  if (platform === "android") {
    return {
      title: "Install KirayaHub on Android",
      subtitle: "Add KirayaHub to your mobile home screen for one-tap full-screen launch.",
      steps: [
        "Open this website in Google Chrome on your Android phone.",
        "Tap the 3-dot menu (⋮) in the top-right corner of Chrome.",
        "Tap \"Install app\" (or \"Add to Home screen\") and confirm \"Install\".",
      ],
      showCopyLink: false,
    };
  }
  return {
    title: "Install KirayaHub App",
    subtitle: "Launch KirayaHub in its own dedicated window with faster access.",
    steps: [
      "Click the Install icon (monitor with down arrow) in your browser address bar.",
      "Or open the browser menu (three dots) and select \"Save and share\" -> \"Install KirayaHub\".",
      "Click \"Install\" to pin KirayaHub to your desktop or taskbar.",
    ],
    showCopyLink: false,
  };
}

function hasWebsiteFingerprintChanged(previousFingerprint, nextFingerprint) {
  const prev = String(previousFingerprint || "").trim();
  const next = String(nextFingerprint || "").trim();
  if (!prev || !next) return false;
  return prev !== next;
}

function isSafeToAutoReloadNow(activeEl) {
  if (!activeEl) return true;
  const tag = String(activeEl.tagName || "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return false;
  if (activeEl.isContentEditable) return false;
  return true;
}

function shouldTriggerSwControllerReload({ hadController = false, alreadyReloaded = false }) {
  return Boolean(hadController) && !Boolean(alreadyReloaded);
}

function computeSimpleContentHash(text) {
  const str = String(text || "");
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

(function initKirayaHubPwa() {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  let isEmbeddedIframe = false;
  try {
    isEmbeddedIframe = window.self !== window.top;
  } catch {
    isEmbeddedIframe = true;
  }

  const pwaState = {
    deferredPrompt: window.__khDeferredInstallPrompt || null,
    isInstalled: isRunningStandalonePwa(window, navigator),
    platform: detectPwaPlatform(navigator.userAgent),
    isOnline: typeof navigator !== "undefined" ? navigator.onLine !== false : true,
    isEmbeddedIframe,
    guideOpen: false,
    dismissedUntilMs: 0,
  };
  let promptWaitResolvers = [];

  function setDeferredPrompt(ev) {
    if (!ev) return;
    pwaState.deferredPrompt = ev;
    window.__khDeferredInstallPrompt = ev;
    if (promptWaitResolvers.length > 0) {
      const pending = promptWaitResolvers;
      promptWaitResolvers = [];
      pending.forEach((resolve) => resolve(ev));
    }
    renderPwaUi();
  }

  function waitForDeferredPrompt(timeoutMs = 1200) {
    if (pwaState.deferredPrompt) return Promise.resolve(pwaState.deferredPrompt);
    return new Promise((resolve) => {
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        resolve(val || null);
      };
      promptWaitResolvers.push(done);
      window.setTimeout(() => {
        promptWaitResolvers = promptWaitResolvers.filter((fn) => fn !== done);
        done(pwaState.deferredPrompt || null);
      }, timeoutMs);
    });
  }

  try {
    const saved = Number(window.localStorage.getItem(KH_PWA_DISMISS_KEY) || "0");
    if (Number.isFinite(saved) && saved > 0) pwaState.dismissedUntilMs = saved;
  } catch {}

  function escapePwaHtml(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function ensurePwaHost() {
    let host = document.getElementById("kh-pwa-install-host");
    if (!host && document.body) {
      host = document.createElement("div");
      host.id = "kh-pwa-install-host";
      host.className = "kh-receipt-no-print";
      document.body.appendChild(host);
    }
    return host;
  }

  function syncInstallTriggerButtons() {
    const showInstallCard = shouldShowPwaInstallCard({ isInstalled: pwaState.isInstalled });
    const headerBtns = document.querySelectorAll('[data-testid="pwa-header-install-btn"]');
    headerBtns.forEach((btn) => {
      if (!(btn instanceof HTMLElement)) return;
      btn.style.display = showInstallCard ? "" : "none";
    });
    const appTabCards = document.querySelectorAll('[data-testid="ap-app-card-pwa"]');
    appTabCards.forEach((card) => {
      if (!(card instanceof HTMLElement)) return;
      card.hidden = !showInstallCard;
      card.style.display = showInstallCard ? "" : "none";
    });
    const appTabBtn = document.querySelector('[data-testid="ap-install-pwa-btn"]');
    if (appTabBtn instanceof HTMLButtonElement) {
      appTabBtn.hidden = !showInstallCard;
      appTabBtn.disabled = !showInstallCard;
      if (showInstallCard) {
        const labelSpan = appTabBtn.querySelector("span");
        if (labelSpan) {
          labelSpan.textContent = pwaState.deferredPrompt
            ? "Install on Home Screen"
            : "Install KirayaHub App";
        }
      }
    }
    const appTabBadge = document.querySelector('[data-testid="ap-pwa-status-badge"]');
    if (appTabBadge instanceof HTMLElement && showInstallCard) {
      appTabBadge.textContent = pwaState.deferredPrompt ? "One-Tap Ready" : "PWA Ready";
    }
  }

  function renderPwaUi() {
    syncInstallTriggerButtons();
    const host = ensurePwaHost();
    if (!host) return;

    const isLoginPage = document.body?.getAttribute("data-page") === "login";
    const showBanner = shouldShowPwaInstallBanner({
      isInstalled: pwaState.isInstalled,
      dismissedUntilMs: pwaState.dismissedUntilMs,
      nowMs: Date.now(),
    });

    const actionMode = resolvePwaInstallActionMode({
      hasDeferredPrompt: Boolean(pwaState.deferredPrompt),
      platform: pwaState.platform,
    });

    const ctaLabel =
      actionMode === "native-prompt"
        ? "Install App"
        : pwaState.platform === "ios"
        ? "Install on iOS"
        : "Install App";

    const bannerHtml = showBanner
      ? `
        <aside
          role="region"
          aria-label="Install KirayaHub App Suggestion"
          data-testid="pwa-install-banner"
          data-pwa-mode="${escapePwaHtml(actionMode)}"
          class="kh-pwa-banner ${isLoginPage ? "kh-pwa-banner-login" : ""}"
        >
          <div class="kh-pwa-banner-top">
            <img src="/pwa-192x192.png" alt="KirayaHub App Icon" class="kh-pwa-app-icon" width="44" height="44" />
            <div class="kh-pwa-banner-copy">
              <div class="kh-pwa-banner-title">Install KirayaHub App</div>
              <div class="kh-pwa-banner-sub">One-tap home screen launch, full-screen view &amp; offline support.</div>
            </div>
            <button
              type="button"
              data-pwa-action="dismiss"
              data-testid="pwa-install-dismiss"
              aria-label="Dismiss app install suggestion"
              class="kh-pwa-close-btn"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            </button>
          </div>
          <div class="kh-pwa-banner-actions">
            <button
              type="button"
              data-pwa-action="install"
              data-testid="pwa-install-cta"
              class="kh-pwa-install-btn"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" width="15" height="15" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>
              <span>${escapePwaHtml(ctaLabel)}</span>
            </button>
            <button
              type="button"
              data-pwa-action="dismiss"
              class="kh-pwa-later-btn"
            >
              Not now
            </button>
          </div>
        </aside>`
      : "";

    let guideModalHtml = "";
    if (pwaState.guideOpen && !pwaState.isInstalled) {
      const guide = buildPwaInstallGuideSteps(pwaState.platform, {
        isEmbeddedIframe: pwaState.isEmbeddedIframe,
      });
      const hasReadyNativePrompt = Boolean(pwaState.deferredPrompt);
      guideModalHtml = `
        <div
          role="dialog"
          aria-modal="true"
          aria-label="${escapePwaHtml(guide.title)}"
          data-testid="pwa-install-guide-modal"
          class="kh-pwa-guide-backdrop"
          data-pwa-backdrop="true"
        >
          <div class="kh-pwa-guide-card">
            <div class="kh-pwa-guide-head">
              <div class="kh-pwa-guide-brand">
                <img src="/pwa-192x192.png" alt="KirayaHub" class="kh-pwa-app-icon" width="42" height="42" />
                <div>
                  <h3 class="kh-pwa-guide-title">${escapePwaHtml(guide.title)}</h3>
                  <p class="kh-pwa-guide-sub">${escapePwaHtml(guide.subtitle)}</p>
                </div>
              </div>
              <button type="button" data-pwa-action="close-guide" aria-label="Close install guide" class="kh-pwa-close-btn">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
              </button>
            </div>
            ${
              hasReadyNativePrompt
                ? `<button type="button" data-pwa-action="install" data-testid="pwa-guide-native-install-btn" class="kh-pwa-guide-done-btn">Install Now (One-Tap)</button>`
                : ""
            }
            <ol class="kh-pwa-guide-steps">
              ${guide.steps
                .map(
                  (step, idx) => `
                  <li class="kh-pwa-guide-step">
                    <span class="kh-pwa-step-num">${idx + 1}</span>
                    <span>${escapePwaHtml(step)}</span>
                  </li>`
                )
                .join("")}
            </ol>
            <div class="kh-pwa-banner-actions">
              ${
                guide.showCopyLink
                  ? `<button type="button" data-pwa-action="copy-url" data-testid="pwa-copy-url-btn" class="kh-pwa-install-btn">Copy Site Link</button>`
                  : ""
              }
              <button type="button" data-pwa-action="close-guide" data-testid="pwa-guide-close-btn" class="${guide.showCopyLink ? "kh-pwa-later-btn" : "kh-pwa-guide-done-btn"}">
                Got it
              </button>
            </div>
          </div>
        </div>`;
    }

    const offlineHtml = !pwaState.isOnline
      ? `
        <div role="status" aria-live="polite" data-testid="pwa-offline-indicator" class="kh-pwa-offline-pill">
          <span class="kh-pwa-offline-dot" aria-hidden="true"></span>
          <span>Offline Mode — Cached view active</span>
        </div>`
      : "";

    host.innerHTML = `${bannerHtml}${guideModalHtml}${offlineHtml}`;
  }

  async function triggerInstallFlow() {
    if (pwaState.isInstalled) return false;
    let promptEvent = pwaState.deferredPrompt || window.__khDeferredInstallPrompt || null;
    if (!promptEvent && pwaState.platform !== "ios" && !pwaState.isEmbeddedIframe) {
      promptEvent = await waitForDeferredPrompt(900);
    }
    if (promptEvent) {
      pwaState.deferredPrompt = null;
      window.__khDeferredInstallPrompt = null;
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice && choice.outcome === "accepted") {
          pwaState.isInstalled = true;
          pwaState.guideOpen = false;
          renderPwaUi();
          if (typeof window.showToast === "function") {
            window.showToast("Installing KirayaHub to your home screen...");
          }
          return true;
        }
      } catch {}
      renderPwaUi();
      return false;
    }
    pwaState.guideOpen = true;
    renderPwaUi();
    return false;
  }

  function dismissInstallBanner() {
    pwaState.dismissedUntilMs = Date.now() + KH_PWA_DISMISS_TTL_MS;
    try {
      window.localStorage.setItem(KH_PWA_DISMISS_KEY, String(pwaState.dismissedUntilMs));
    } catch {}
    renderPwaUi();
  }

  document.addEventListener("click", (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;

    const pwaBtn = target.closest("[data-pwa-action]");
    if (pwaBtn) {
      const action = pwaBtn.getAttribute("data-pwa-action");
      if (action === "install") {
        triggerInstallFlow();
      } else if (action === "dismiss") {
        dismissInstallBanner();
      } else if (action === "close-guide") {
        pwaState.guideOpen = false;
        renderPwaUi();
      } else if (action === "copy-url") {
        const directUrl = window.location.origin + "/";
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          navigator.clipboard.writeText(directUrl).then(() => {
            if (typeof window.showToast === "function") {
              window.showToast("Site link copied — paste in Chrome or Safari to install.");
            }
          }).catch(() => {});
        }
      }
      return;
    }

    if (target.getAttribute("data-pwa-backdrop") === "true") {
      pwaState.guideOpen = false;
      renderPwaUi();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && pwaState.guideOpen) {
      pwaState.guideOpen = false;
      renderPwaUi();
    }
  });

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    setDeferredPrompt(e);
  });

  window.addEventListener("appinstalled", () => {
    pwaState.isInstalled = true;
    pwaState.deferredPrompt = null;
    window.__khDeferredInstallPrompt = null;
    pwaState.guideOpen = false;
    renderPwaUi();
    if (typeof window.showToast === "function") {
      window.showToast("KirayaHub app installed on your device.");
    }
  });

  try {
    if (typeof window.matchMedia === "function") {
      const standaloneMq = window.matchMedia("(display-mode: standalone)");
      const onDisplayModeChange = (ev) => {
        if (ev && ev.matches) {
          pwaState.isInstalled = true;
          pwaState.deferredPrompt = null;
          pwaState.guideOpen = false;
          renderPwaUi();
        }
      };
      if (typeof standaloneMq.addEventListener === "function") {
        standaloneMq.addEventListener("change", onDisplayModeChange);
      } else if (typeof standaloneMq.addListener === "function") {
        standaloneMq.addListener(onDisplayModeChange);
      }
    }
  } catch {}

  window.addEventListener("online", () => {
    pwaState.isOnline = true;
    renderPwaUi();
  });

  window.addEventListener("offline", () => {
    pwaState.isOnline = false;
    renderPwaUi();
  });

  const KH_PWA_UPDATE_CHECK_MIN_GAP_MS = 45 * 1000;
  const KH_PWA_UPDATE_POLL_MS = 5 * 60 * 1000;
  let swRegistration = null;
  let baselineFingerprint = "";
  let lastUpdateCheckAt = 0;
  let pendingAutoReload = false;
  let reloadingForUpdate = false;

  async function fetchLiveWebsiteFingerprint() {
    if (typeof fetch !== "function" || navigator.onLine === false) return "";
    const pagePath = window.location.pathname === "/" ? "/index.html" : window.location.pathname;
    const probeUrls = [pagePath, "/css/styles.css", "/js/layout-shared.js", "/manifest.json"];
    const parts = [];
    for (const url of probeUrls) {
      try {
        const res = await fetch(`${url}${url.includes("?") ? "&" : "?"}_kh_upd=${Date.now()}`, {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!res.ok) continue;
        const etag = res.headers.get("etag") || res.headers.get("last-modified") || "";
        const text = await res.text();
        parts.push(`${url}:${etag}:${text.length}:${computeSimpleContentHash(text)}`);
      } catch {
        return "";
      }
    }
    return parts.length > 0 ? parts.join("|") : "";
  }

  function applyPendingAutoReload() {
    if (reloadingForUpdate) return;
    if (!isSafeToAutoReloadNow(document.activeElement)) {
      pendingAutoReload = true;
      return;
    }
    reloadingForUpdate = true;
    pendingAutoReload = false;
    if (typeof window.showToast === "function") {
      window.showToast("New website update detected — refreshing app...");
    }
    if (swRegistration?.active) {
      try {
        swRegistration.active.postMessage({ type: "PURGE_PWA_CACHE" });
      } catch {}
    }
    window.setTimeout(() => {
      window.location.reload();
    }, 350);
  }

  async function checkForWebsiteUpdates(force = false) {
    if (reloadingForUpdate || navigator.onLine === false) return false;
    const now = Date.now();
    if (!force && now - lastUpdateCheckAt < KH_PWA_UPDATE_CHECK_MIN_GAP_MS) {
      return false;
    }
    lastUpdateCheckAt = now;

    if (swRegistration && typeof swRegistration.update === "function") {
      try {
        await swRegistration.update();
        if (swRegistration.waiting) {
          swRegistration.waiting.postMessage({ type: "SKIP_WAITING" });
        }
      } catch {}
    }

    const latestFp = await fetchLiveWebsiteFingerprint();
    if (!baselineFingerprint && latestFp) {
      baselineFingerprint = latestFp;
      return false;
    }
    if (hasWebsiteFingerprintChanged(baselineFingerprint, latestFp)) {
      applyPendingAutoReload();
      return true;
    }
    return false;
  }

  document.addEventListener("focusout", () => {
    if (pendingAutoReload && isSafeToAutoReloadNow(document.activeElement)) {
      applyPendingAutoReload();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      checkForWebsiteUpdates(false).catch(() => {});
    }
  });

  window.addEventListener("focus", () => {
    checkForWebsiteUpdates(false).catch(() => {});
  });

  window.addEventListener("online", () => {
    checkForWebsiteUpdates(true).catch(() => {});
  });

  if ("serviceWorker" in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (shouldTriggerSwControllerReload({ hadController, alreadyReloaded: reloadingForUpdate })) {
        applyPendingAutoReload();
      }
    });

    // Register /service-worker.js immediately (do not wait for slow mobile CDN resources on window.load)
    navigator.serviceWorker
      .register("/service-worker.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        swRegistration = reg;
        if (reg.waiting) {
          reg.waiting.postMessage({ type: "SKIP_WAITING" });
        }
        reg.addEventListener("updatefound", () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              installing.postMessage({ type: "SKIP_WAITING" });
            }
          });
        });
        reg.update().catch(() => {});
      })
      .catch(() => {});

    window.addEventListener("load", () => {
      fetchLiveWebsiteFingerprint()
        .then((fp) => {
          if (fp) baselineFingerprint = fp;
        })
        .catch(() => {});

      window.setInterval(() => {
        if (document.visibilityState === "visible") {
          checkForWebsiteUpdates(false).catch(() => {});
        }
      }, KH_PWA_UPDATE_POLL_MS);
    });
  } else {
    window.addEventListener("load", () => {
      fetchLiveWebsiteFingerprint()
        .then((fp) => {
          if (fp) baselineFingerprint = fp;
        })
        .catch(() => {});
    });
  }

  window.khPwaInstall = {
    getState: () => ({
      ...pwaState,
      hasDeferredPrompt: Boolean(pwaState.deferredPrompt),
      autoUpdateEnabled: true,
    }),
    setDeferredPrompt,
    triggerInstall: triggerInstallFlow,
    dismissBanner: dismissInstallBanner,
    checkForUpdates: () => checkForWebsiteUpdates(true),
    refreshUi: renderPwaUi,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", renderPwaUi);
  } else {
    renderPwaUi();
  }
})();
