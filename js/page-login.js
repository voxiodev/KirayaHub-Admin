/* ============================================================================
 * KIRAYAHUB SITE 2 — LOGIN / SIGNED-OUT PAGE CONTROLLER (index.html)
 * ========================================================================== */
"use strict";

let loginToastTimer = null;
let loginToastFadeTimer = null;

function wipeAllBrowserSessionAndCacheOnLogin() {
  persistSession(null);
  try {
    window.localStorage.clear();
  } catch {}
  try {
    window.sessionStorage.clear();
  } catch {}
}

function showLoginToast(message) {
  const host = document.getElementById("kh-toast-host");
  if (!host) return;
  if (loginToastTimer) {
    clearTimeout(loginToastTimer);
    loginToastTimer = null;
  }
  if (loginToastFadeTimer) {
    clearTimeout(loginToastFadeTimer);
    loginToastFadeTimer = null;
  }
  host.innerHTML = `
    <div role="status" aria-live="polite" data-testid="login-toast" class="kh-floating-toast">
      <span class="kh-floating-toast-icon" aria-hidden="true">
        ${iconHtml("check-circle-2", "h-4 w-4")}
      </span>
      <span class="kh-floating-toast-text">${esc(message)}</span>
    </div>`;
  refreshIcons();
  loginToastFadeTimer = setTimeout(() => {
    const el = document.querySelector('#kh-toast-host [data-testid="login-toast"]');
    if (el) el.classList.add("is-leaving");
    loginToastFadeTimer = null;
  }, 2680);
  loginToastTimer = setTimeout(() => {
    const h = document.getElementById("kh-toast-host");
    if (h) h.innerHTML = "";
    loginToastTimer = null;
  }, 3000);
}

function renderKirayaHubLogoSvg(sizeClass = "h-9 w-11") {
  return `
    <svg class="${sizeClass} shrink-0" viewBox="0 0 64 50" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M8 23.5L32 5.5L56 23.5" stroke="#C44B16" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M44.5 9.5V15.5" stroke="#C44B16" stroke-width="4.4" stroke-linecap="round" />
      <rect x="27.2" y="15.2" width="4" height="4" rx="0.6" fill="#C44B16" />
      <rect x="32.8" y="15.2" width="4" height="4" rx="0.6" fill="#C44B16" />
      <rect x="27.2" y="20.8" width="4" height="4" rx="0.6" fill="#C44B16" />
      <rect x="32.8" y="20.8" width="4" height="4" rx="0.6" fill="#C44B16" />
      <circle cx="19.5" cy="37" r="7.2" stroke="#248076" stroke-width="4.1" />
      <path d="M26.8 37H53.5" stroke="#248076" stroke-width="4.1" stroke-linecap="round" />
      <path d="M43 37V44.2" stroke="#248076" stroke-width="4.1" stroke-linecap="round" />
      <path d="M50 37V43" stroke="#248076" stroke-width="4.1" stroke-linecap="round" />
    </svg>`;
}

function renderArchitecturalBlueprintSvg() {
  return `
    <svg class="pointer-events-none select-none absolute inset-0 h-full w-full" viewBox="0 0 720 900" preserveAspectRatio="xMidYMid slice" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <pattern id="kh-cad-grid" width="36" height="36" patternUnits="userSpaceOnUse">
          <path d="M 36 0 L 0 0 0 36" stroke="#92A383" stroke-opacity="0.06" stroke-width="0.75" />
        </pattern>
      </defs>
      <rect width="720" height="900" fill="url(#kh-cad-grid)" />

      <!-- Top-right architectural floorplan cluster -->
      <g stroke="#B5C49E" stroke-opacity="0.22" stroke-width="1.15">
        <rect x="380" y="-12" width="352" height="350" />
        <rect x="388" y="-4" width="336" height="334" stroke-opacity="0.14" />
        <!-- Inner rooms & walls -->
        <line x1="518" y1="-12" x2="518" y2="210" />
        <line x1="524" y1="-12" x2="524" y2="210" stroke-opacity="0.13" />
        <line x1="380" y1="142" x2="640" y2="142" />
        <line x1="380" y1="148" x2="640" y2="148" stroke-opacity="0.13" />
        <line x1="636" y1="64" x2="732" y2="64" />
        <line x1="636" y1="142" x2="636" y2="338" />
        <line x1="468" y1="210" x2="732" y2="210" />
        <!-- Stairwell hatch -->
        <g stroke-opacity="0.18">
          <line x1="406" y1="18" x2="406" y2="112" />
          <line x1="420" y1="18" x2="420" y2="112" />
          <line x1="434" y1="18" x2="434" y2="112" />
          <line x1="448" y1="18" x2="448" y2="112" />
          <line x1="462" y1="18" x2="462" y2="112" />
          <rect x="394" y="18" width="84" height="94" />
        </g>
        <!-- Door swing arcs -->
        <path d="M 518 142 A 48 48 0 0 1 566 94" stroke-dasharray="4 3" />
        <line x1="518" y1="142" x2="566" y2="142" />
        <path d="M 636 210 A 52 52 0 0 0 584 262" stroke-dasharray="4 3" />
        <path d="M 468 210 A 42 42 0 0 1 426 252" stroke-dasharray="3 3" />
        <!-- Structural columns & ticks -->
        <rect x="515" y="139" width="12" height="12" fill="#B5C49E" fill-opacity="0.16" />
        <rect x="630" y="204" width="12" height="12" fill="#B5C49E" fill-opacity="0.16" />
        <line x1="354" y1="0" x2="354" y2="338" stroke-opacity="0.12" />
        <line x1="348" y1="142" x2="360" y2="142" />
        <line x1="348" y1="338" x2="360" y2="338" />
        <circle cx="585" cy="72" r="22" stroke-opacity="0.15" />
        <circle cx="585" cy="72" r="14" stroke-opacity="0.1" />
      </g>

      <!-- Bottom-left architectural floorplan cluster -->
      <g stroke="#B5C49E" stroke-opacity="0.20" stroke-width="1.15">
        <rect x="-18" y="612" width="322" height="304" />
        <rect x="-10" y="620" width="306" height="288" stroke-opacity="0.12" />
        <line x1="126" y1="612" x2="126" y2="916" />
        <line x1="132" y1="612" x2="132" y2="916" stroke-opacity="0.12" />
        <line x1="-18" y1="742" x2="304" y2="742" />
        <line x1="216" y1="742" x2="216" y2="916" />
        <!-- Door arcs -->
        <path d="M 126 742 A 50 50 0 0 1 176 692" stroke-dasharray="4 3" />
        <path d="M 216 742 A 44 44 0 0 1 260 786" stroke-dasharray="4 3" />
        <!-- Dimension axis lines -->
        <line x1="-18" y1="588" x2="304" y2="588" stroke-opacity="0.13" />
        <line x1="126" y1="582" x2="126" y2="594" />
        <line x1="304" y1="582" x2="304" y2="594" />
        <!-- Room detail hatch -->
        <rect x="26" y="772" width="70" height="86" stroke-opacity="0.16" />
        <line x1="26" y1="794" x2="96" y2="794" stroke-opacity="0.14" />
        <line x1="26" y1="816" x2="96" y2="816" stroke-opacity="0.14" />
        <line x1="26" y1="838" x2="96" y2="838" stroke-opacity="0.14" />
      </g>

      <!-- Soft edge vignette to keep hero copy super legible -->
      <rect width="720" height="900" fill="url(#kh-bp-fade)" />
      <defs>
        <radialGradient id="kh-bp-fade" cx="34%" cy="46%" r="54%">
          <stop offset="0%" stop-color="#161D1C" stop-opacity="0.72" />
          <stop offset="70%" stop-color="#161D1C" stop-opacity="0.18" />
          <stop offset="100%" stop-color="#111716" stop-opacity="0.06" />
        </radialGradient>
      </defs>
    </svg>`;
}

function resetForgotPasswordState(prefillEmail = "") {
  state.loginForgotStep = "email";
  state.loginForgotEmail = String(prefillEmail || "");
  state.loginForgotOtp = "";
  state.loginForgotBusy = false;
  state.loginForgotError = null;
  state.loginForgotInfo = null;
  state.loginForgotSuccessMessage = null;
  state.loginForgotMatch = null;
  state.loginForgotReqSeq = (Number(state.loginForgotReqSeq) || 0) + 1;
}

function openForgotPasswordModal() {
  const prefill =
    typeof isValidRecoveryEmail === "function" && isValidRecoveryEmail(state.loginEmail)
      ? normalizeRecoveryEmail(state.loginEmail)
      : "";
  resetForgotPasswordState(prefill);
  state.loginForgotOpen = true;
  renderApp();
  document.getElementById("kh-forgot-email-input")?.focus();
}

function closeForgotPasswordModal() {
  state.loginForgotOpen = false;
  resetForgotPasswordState("");
  renderApp();
  document.getElementById("kh-forgot-password-btn")?.focus();
}

async function handleForgotPasswordSendOtp({ isResend = false } = {}) {
  if (state.loginForgotBusy) return;
  const emailInput = document.getElementById("kh-forgot-email-input");
  const rawEmail = emailInput instanceof HTMLInputElement ? emailInput.value : state.loginForgotEmail;
  state.loginForgotEmail = String(rawEmail || "").trim();
  state.loginForgotError = null;
  state.loginForgotBusy = true;
  const reqSeq = (Number(state.loginForgotReqSeq) || 0) + 1;
  state.loginForgotReqSeq = reqSeq;
  renderApp();

  const res = await requestPasswordRecoveryOtp(state.loginForgotEmail);
  if (reqSeq !== state.loginForgotReqSeq || !state.loginForgotOpen) return;

  state.loginForgotBusy = false;
  if (!res || !res.ok) {
    state.loginForgotError = (res && res.error) || "Unable to send OTP right now.";
    renderApp();
    if (state.loginForgotStep === "otp") {
      document.getElementById("kh-forgot-otp-input")?.focus();
    } else {
      document.getElementById("kh-forgot-email-input")?.focus();
    }
    return;
  }

  state.loginForgotEmail = res.email;
  state.loginForgotMatch = {
    collectionName: res.collectionName,
    docId: res.docId,
  };
  state.loginForgotStep = "otp";
  state.loginForgotOtp = "";
  state.loginForgotError = null;
  state.loginForgotInfo = isResend
    ? `A new 6-digit OTP has been sent to ${res.email}. It is valid for 5 minutes.`
    : res.message || `A 6-digit OTP has been sent to ${res.email}. It is valid for 5 minutes.`;
  renderApp();
  document.getElementById("kh-forgot-otp-input")?.focus();
}

async function handleForgotPasswordVerifyOtp() {
  if (state.loginForgotBusy) return;
  const otpInput = document.getElementById("kh-forgot-otp-input");
  const rawOtp = otpInput instanceof HTMLInputElement ? otpInput.value : state.loginForgotOtp;
  const cleanedOtp = String(rawOtp || "").replace(/\D/g, "").slice(0, 6);
  state.loginForgotOtp = cleanedOtp;
  state.loginForgotError = null;
  state.loginForgotBusy = true;
  const reqSeq = (Number(state.loginForgotReqSeq) || 0) + 1;
  state.loginForgotReqSeq = reqSeq;
  renderApp();

  const res = await verifyPasswordRecoveryOtpAndSendLink(state.loginForgotEmail, cleanedOtp);
  if (reqSeq !== state.loginForgotReqSeq || !state.loginForgotOpen) return;

  state.loginForgotBusy = false;
  if (!res || !res.ok) {
    state.loginForgotError = (res && res.error) || "Invalid or expired OTP.";
    renderApp();
    document.getElementById("kh-forgot-otp-input")?.focus();
    return;
  }

  state.loginForgotStep = "success";
  state.loginForgotOtp = "";
  state.loginForgotError = null;
  state.loginForgotSuccessMessage =
    res.message || "OTP verified! A password reset link valid for 15 minutes has been sent to your Gmail.";
  renderApp();
  document.getElementById("kh-forgot-close-btn")?.focus();
}

function renderForgotPasswordModal() {
  if (!state.loginForgotOpen) return "";
  const step = state.loginForgotStep || "email";
  const busy = Boolean(state.loginForgotBusy);
  const subtitle =
    step === "otp"
      ? "Enter 6-digit OTP (valid for 5 min)"
      : step === "success"
        ? "Reset link sent to Gmail"
        : "Verify your registered email";

  const errorBlock = state.loginForgotError
    ? `<div role="alert" data-testid="forgot-password-error" class="rounded-[10px] border border-[#F5C6CB] bg-[#FEF2F2] px-3.5 py-2.5 text-[13px] font-medium text-[#B42318] flex items-start gap-2.5">
        <span class="shrink-0 mt-0.5 text-[#D92D20]">${iconHtml("alert-circle", "h-4 w-4")}</span>
        <span class="leading-snug">${esc(state.loginForgotError)}</span>
      </div>`
    : "";

  let bodyHtml = "";
  if (step === "email") {
    bodyHtml = `
      <p class="mt-4 text-[13.5px] leading-relaxed text-[#465350]">
        Enter your registered email address to receive a 6-digit verification OTP on your Gmail.
      </p>
      <form id="kh-forgot-email-form" novalidate class="mt-4 space-y-4">
        <div id="kh-forgot-error-slot" aria-live="polite">${errorBlock}</div>
        <div>
          <label for="kh-forgot-email-input" class="block text-[13px] font-semibold text-[#1E2726] mb-1.5">Email address</label>
          <input
            id="kh-forgot-email-input"
            name="forgotEmail"
            type="email"
            autocomplete="email"
            autocapitalize="none"
            spellcheck="false"
            required
            ${busy ? "disabled" : ""}
            value="${esc(state.loginForgotEmail)}"
            placeholder="you@gmail.com"
            class="kh-login-input w-full h-11 rounded-[10px] px-3.5 text-[14px] text-[#1A2221] placeholder:text-[#96A29F] outline-none disabled:opacity-65"
          />
        </div>
        <div class="pt-1 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
          <button
            type="button"
            id="kh-forgot-close-btn"
            class="h-10 px-4 rounded-[10px] border border-[#D7DDDB] bg-white hover:bg-[#F5F7F6] text-[13px] font-semibold text-[#1A2221] flex items-center justify-center transition cursor-pointer whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="submit"
            id="kh-forgot-send-otp-btn"
            ${busy ? "disabled" : ""}
            class="h-10 px-4 rounded-[10px] kh-login-primary-btn text-[13px] font-semibold flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap disabled:opacity-70"
          >
            ${
              busy
                ? `${iconHtml("loader-2", "h-4 w-4 animate-spin")}<span>Sending OTP...</span>`
                : `<span>Send 6-Digit OTP</span>`
            }
          </button>
        </div>
      </form>`;
  } else if (step === "otp") {
    const infoText =
      state.loginForgotInfo ||
      `A 6-digit OTP has been sent to ${state.loginForgotEmail}. It is valid for 5 minutes.`;
    bodyHtml = `
      <div id="kh-forgot-info-slot" role="status" data-testid="forgot-password-otp-info" class="mt-4 rounded-[10px] border border-[#BCE3D8] bg-[#EFFAF6] px-3.5 py-2.5 text-[13px] text-[#14584C] flex items-start gap-2.5">
        <span class="shrink-0 mt-0.5 text-[#1F7A6D]">${iconHtml("mail-check", "h-4 w-4")}</span>
        <span class="leading-snug">${esc(infoText)}</span>
      </div>
      <form id="kh-forgot-otp-form" novalidate class="mt-4 space-y-4">
        <div id="kh-forgot-error-slot" aria-live="polite">${errorBlock}</div>
        <div>
          <label for="kh-forgot-otp-input" class="block text-[13px] font-semibold text-[#1E2726] mb-1.5">6-Digit OTP</label>
          <input
            id="kh-forgot-otp-input"
            name="forgotOtp"
            type="text"
            inputmode="numeric"
            pattern="[0-9]{6}"
            maxlength="6"
            autocomplete="one-time-code"
            required
            ${busy ? "disabled" : ""}
            value="${esc(state.loginForgotOtp)}"
            placeholder="000000"
            class="kh-login-input w-full h-12 rounded-[10px] px-3.5 font-mono text-[20px] font-semibold tracking-[0.35em] text-center text-[#1A2221] placeholder:text-[#B4BEBB] placeholder:tracking-[0.35em] outline-none disabled:opacity-65"
          />
        </div>
        <div class="pt-1 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
          <button
            type="button"
            id="kh-forgot-back-email-btn"
            ${busy ? "disabled" : ""}
            class="h-10 px-4 rounded-[10px] border border-[#D7DDDB] bg-white hover:bg-[#F5F7F6] text-[13px] font-semibold text-[#1A2221] flex items-center justify-center transition cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            Change Email
          </button>
          <button
            type="submit"
            id="kh-forgot-verify-otp-btn"
            ${busy ? "disabled" : ""}
            class="h-10 px-4 rounded-[10px] kh-login-primary-btn text-[13px] font-semibold flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap disabled:opacity-70"
          >
            ${
              busy
                ? `${iconHtml("loader-2", "h-4 w-4 animate-spin")}<span>Verifying...</span>`
                : `<span>Verify OTP</span>`
            }
          </button>
        </div>
      </form>
      <div class="mt-4 pt-3.5 border-t border-[#E9ECEB] flex items-center justify-between gap-3 text-[12.5px] text-[#5D6B68]">
        <span>Didn&apos;t get the code?</span>
        <button
          type="button"
          id="kh-forgot-resend-btn"
          ${busy ? "disabled" : ""}
          class="font-semibold text-[#C44B16] hover:text-[#A83E10] transition cursor-pointer disabled:opacity-50"
        >
          Resend OTP
        </button>
      </div>`;
  } else {
    const successText =
      state.loginForgotSuccessMessage ||
      "OTP verified! A password reset link valid for 15 minutes has been sent to your Gmail.";
    bodyHtml = `
      <div role="status" data-testid="forgot-password-success" class="mt-4 rounded-xl border border-[#BCE3D8] bg-[#EFFAF6] px-4 py-3.5 text-[13.5px] text-[#14584C] flex items-start gap-3">
        <span class="shrink-0 mt-0.5 text-[#1F7A6D]">${iconHtml("check-circle-2", "h-5 w-5")}</span>
        <div class="space-y-1">
          <p class="font-semibold leading-snug text-[#10473D]">${esc(successText)}</p>
          ${
            state.loginForgotEmail
              ? `<p class="text-[12.5px] text-[#2F685D]">Sent to <span class="font-semibold">${esc(state.loginForgotEmail)}</span></p>`
              : ""
          }
        </div>
      </div>
      <div class="mt-5 flex justify-end">
        <button
          type="button"
          id="kh-forgot-close-btn"
          class="h-10 px-5 rounded-[10px] kh-login-primary-btn text-[13px] font-semibold flex items-center justify-center transition cursor-pointer whitespace-nowrap"
        >
          Back to Sign in
        </button>
      </div>`;
  }

  return `
    <div id="kh-forgot-backdrop" role="dialog" aria-modal="true" aria-labelledby="kh-forgot-title" class="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1716]/55 backdrop-blur-xs px-4 py-6">
      <div class="w-full max-w-[420px] rounded-2xl bg-white border border-[#E4E8E6] shadow-[0_24px_60px_-14px_rgba(15,23,42,0.28)] p-6 sm:p-7 text-[#1A2221]">
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-2.5">
            <span class="h-9 w-9 rounded-xl bg-[#FDF2EC] border border-[#F6D5C4] text-[#C44B16] flex items-center justify-center shrink-0">
              ${iconHtml("key-round", "h-4.5 w-4.5")}
            </span>
            <div>
              <h2 id="kh-forgot-title" class="text-[16px] font-bold text-[#1A2221] leading-snug">Password Recovery</h2>
              <p class="text-[12px] text-[#667370]">${esc(subtitle)}</p>
            </div>
          </div>
          <button type="button" id="kh-forgot-close-x" aria-label="Close password recovery dialog" class="h-9 w-9 rounded-lg text-[#667370] hover:text-[#1A2221] hover:bg-[#F2F4F3] flex items-center justify-center transition cursor-pointer">
            ${iconHtml("x", "h-4.5 w-4.5")}
          </button>
        </div>
        ${bodyHtml}
      </div>
    </div>`;
}

function renderLoginScreen() {
  return `
    <div class="min-h-[100dvh] w-full overflow-x-hidden grid grid-cols-1 lg:grid-cols-[46%_54%] xl:grid-cols-[47%_53%] bg-white sm:bg-[#F7F8F6] text-[#1A2221]">
      <!-- Left Architectural Brand Panel (Desktop >= 1024px) -->
      <aside class="hidden lg:flex relative overflow-hidden kh-login-hero-panel flex-col justify-between px-10 py-10 xl:px-14 xl:py-12 text-white">
        ${renderArchitecturalBlueprintSvg()}

        <!-- Top-Left Brand Lockup -->
        <div class="relative z-10 flex items-center gap-3 select-none">
          ${renderKirayaHubLogoSvg("h-9 w-11")}
          <div class="leading-tight">
            <div class="text-[22px] font-extrabold tracking-[-0.02em] leading-none">
              <span class="text-white">Kiraya</span><span class="text-[#C8501A]">Hub</span>
            </div>
            <div class="mt-1 text-[10px] font-semibold tracking-[0.15em] text-[#8EA4A0] uppercase">Admin Control Panel</div>
          </div>
        </div>

        <!-- Middle Hero Headline & Subtitle -->
        <div class="relative z-10 my-auto py-12 max-w-[460px]">
          <h1 class="text-[36px] xl:text-[42px] font-bold tracking-[-0.025em] leading-[1.12] text-white" style="text-wrap:balance">
            Streamline property<br />portfolios &amp; rental<br />workflows.
          </h1>
          <p class="mt-5 text-[15px] xl:text-[16px] leading-[1.6] text-[#98A6A3] max-w-[390px]">
            Unified workspace for estate managers, rental tracking, and administrative controls.
          </p>
        </div>

        <!-- Bottom Feature Strip -->
        <div class="relative z-10 grid grid-cols-3 gap-3 xl:gap-3.5 max-w-[480px]">
          <div class="rounded-xl bg-white/[0.06] border border-white/[0.09] backdrop-blur-xs px-3.5 py-3">
            <div class="text-[11px] font-medium text-[#98A6A3]">Workspace:</div>
            <div class="mt-0.5 text-[12.5px] xl:text-[13px] font-semibold text-white whitespace-nowrap">Admin Operations</div>
          </div>
          <div class="rounded-xl bg-white/[0.06] border border-white/[0.09] backdrop-blur-xs px-3.5 py-3">
            <div class="text-[11px] font-medium text-[#98A6A3]">Access:</div>
            <div class="mt-0.5 text-[12.5px] xl:text-[13px] font-semibold text-white whitespace-nowrap">Role-Based</div>
          </div>
          <div class="rounded-xl bg-white/[0.06] border border-white/[0.09] backdrop-blur-xs px-3.5 py-3">
            <div class="text-[11px] font-medium text-[#98A6A3]">Security:</div>
            <div class="mt-0.5 text-[12.5px] xl:text-[13px] font-semibold text-white whitespace-nowrap">SSL Encrypted</div>
          </div>
        </div>
      </aside>

      <!-- Right Sign-In Panel (Desktop Card / Mobile Full-Bleed Clean Canvas) -->
      <section class="relative flex flex-col justify-between sm:justify-center items-center min-h-[100dvh] lg:min-h-0 px-6 pt-12 pb-7 sm:px-8 sm:py-12 bg-white sm:bg-[#F7F8F6]">
        <main class="w-full max-w-[410px] sm:max-w-[424px] sm:rounded-2xl sm:bg-white sm:border sm:border-[#E5E9E7] sm:shadow-[0_22px_54px_-16px_rgba(15,23,42,0.09)] sm:px-9 sm:py-10 flex flex-col flex-1 sm:flex-initial">
          <!-- Mobile Stacked Brand Header -->
          <div class="sm:hidden flex flex-col items-center text-center mb-9 select-none">
            ${renderKirayaHubLogoSvg("h-12 w-15")}
            <h1 class="mt-2.5 text-[32px] font-extrabold tracking-[-0.025em] leading-none" data-testid="login-brand-title-mobile">
              <span class="text-[#182120]">Kiraya</span><span class="text-[#C44B16]">Hub</span>
            </h1>
            <p class="mt-1.5 text-[11px] font-semibold tracking-[0.15em] text-[#358278] uppercase">Admin Control Panel</p>
          </div>

          <!-- Desktop / Tablet Horizontal Card Brand Header -->
          <div class="hidden sm:flex flex-col items-center text-center mb-7 select-none">
            <div class="flex items-center justify-center gap-2.5">
              ${renderKirayaHubLogoSvg("h-8 w-10")}
              <div class="text-[29px] font-extrabold tracking-[-0.025em] leading-none" data-testid="login-brand-title">
                <span class="text-[#182120]">Kiraya</span><span class="text-[#C44B16]">Hub</span>
              </div>
            </div>
            <p class="mt-2 text-[11px] font-semibold tracking-[0.15em] text-[#358278] uppercase">Admin Control Panel</p>
          </div>

          <!-- Sign-In Form -->
          <form id="kh-login-form" class="space-y-4" novalidate>
            <div>
              <label for="kh-login-email" class="block text-[13px] font-semibold text-[#1D2625] mb-1.5">Email ID</label>
              <div class="relative">
                ${iconHtml("mail", "pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-[17px] w-[17px] text-[#6B7774]")}
                <input
                  id="kh-login-email"
                  name="email"
                  type="text"
                  inputmode="email"
                  autocomplete="email"
                  autocapitalize="none"
                  spellcheck="false"
                  placeholder="Enter your email ID"
                  value="${esc(state.loginEmail)}"
                  ${state.loginVerifying ? "disabled" : ""}
                  class="kh-login-input w-full h-12 sm:h-11 rounded-[10px] pl-10 pr-4 text-[14.5px] sm:text-[14px] outline-none"
                />
              </div>
            </div>

            <div>
              <label for="kh-password" class="block text-[13px] font-semibold text-[#1D2625] mb-1.5">Password</label>
              <div class="relative">
                ${iconHtml("lock", "pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-[17px] w-[17px] text-[#6B7774]")}
                <input
                  id="kh-password"
                  name="password"
                  type="${state.loginShowPassword ? "text" : "password"}"
                  autocomplete="current-password"
                  placeholder="Enter your password"
                  value="${esc(state.loginPassword)}"
                  ${state.loginVerifying ? "disabled" : ""}
                  class="kh-login-input w-full h-12 sm:h-11 rounded-[10px] pl-10 pr-12 text-[14.5px] sm:text-[14px] outline-none"
                />
                <button
                  type="button"
                  id="kh-login-eye"
                  aria-label="${state.loginShowPassword ? "Hide password" : "Show password"}"
                  aria-pressed="${state.loginShowPassword ? "true" : "false"}"
                  class="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg text-[#6B7774] hover:text-[#1A2221] hover:bg-[#F2F4F3] flex items-center justify-center transition cursor-pointer"
                >
                  ${iconHtml(state.loginShowPassword ? "eye-off" : "eye", "h-[17px] w-[17px]")}
                </button>
              </div>
            </div>

            <!-- Remember Session & Forgot Password Row -->
            <div class="flex items-center justify-between gap-2 pt-0.5">
              <label for="kh-remember-session" class="inline-flex items-center gap-2 text-[13px] text-[#313D3B] select-none cursor-pointer min-h-[32px]">
                <input
                  id="kh-remember-session"
                  name="rememberSession"
                  type="checkbox"
                  class="kh-login-checkbox"
                  ${state.loginRememberSession ? "checked" : ""}
                  ${state.loginVerifying ? "disabled" : ""}
                />
                <span>Remember Me</span>
              </label>
              <button
                type="button"
                id="kh-forgot-password-btn"
                class="text-[13px] font-medium text-[#B84A18] hover:text-[#96380E] transition cursor-pointer whitespace-nowrap min-h-[32px] px-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C44B16]/35"
              >
                Forgot password?
              </button>
            </div>

            <!-- Inline Error Slot -->
            <div id="kh-login-error-slot">
              ${
                state.loginError
                  ? `<div role="alert" data-testid="login-error" class="flex items-center gap-2 rounded-[10px] border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] font-medium text-rose-800">${iconHtml("shield-alert", "h-4 w-4 shrink-0 text-rose-600")}<span>${esc(state.loginError)}</span></div>`
                  : ""
              }
            </div>

            <!-- Primary CTA -->
            <button
              type="submit"
              id="kh-login-submit"
              data-testid="login-submit-btn"
              ${state.loginVerifying ? "disabled" : ""}
              class="kh-login-primary-btn mt-1 w-full h-12 sm:h-11 rounded-[10px] font-semibold text-[15px] tracking-[0.01em] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75 whitespace-nowrap"
            >
              ${state.loginVerifying ? `${iconHtml("loader-2", "h-4.5 w-4.5 animate-spin")}<span>Signing in...</span>` : `<span>Sign in</span>`}
            </button>
          </form>

          <!-- Desktop / Tablet Footer Note Inside Card -->
          <p class="hidden sm:block mt-6 text-center text-[12px] text-[#7D8986]">
            Authorized access only. All activity logged.
          </p>

          <!-- Mobile Bottom Pinned Footer -->
          <footer class="sm:hidden mt-auto pt-10 text-center">
            <div class="border-t border-[#EDF0EF] pt-5">
              <p class="text-[12px] text-[#7D8986]">Authorized access only. All activity logged.</p>
              <p class="mt-1 text-[11px] text-[#9AA5A2]">&copy; KirayaHub</p>
            </div>
          </footer>
        </main>
      </section>
    </div>
    ${renderForgotPasswordModal()}`;
}

function renderApp() {
  const root = document.getElementById("root");
  if (!root) return;
  document.body.style.backgroundColor = window.innerWidth >= 640 ? "#F7F8F6" : "#FFFFFF";
  root.innerHTML = `${renderLoginScreen()}<div id="kh-toast-host"></div>`;
  refreshIcons();
}

async function handleLogin(rawEmail, rawPassword, rememberOverride) {
  const trimmedEmail = String(rawEmail || "").trim();
  const rememberSession =
    typeof rememberOverride === "boolean"
      ? rememberOverride
      : Boolean(state.loginRememberSession);
  // 1. Unsubscribe any old session listener
  khSingleDeviceSession.unsubscribe();
  // 2. Clear any stale kickedFlag before verifying credentials
  khSingleDeviceSession.clearKickedFlag();

  // Configure Firebase Auth persistence matching Remember Me (LOCAL vs SESSION)
  await configureFirebaseSessionPersistence(rememberSession);
  let liveUsers = state.users;
  try {
    const [fetchedUsers, emailMatches] = await Promise.all([
      fetchFirebaseUsers(state.users),
      lookupFirebaseUserByEmail(trimmedEmail),
    ]);
    const merged = new Map();
    for (const u of [
      ...fetchedUsers,
      ...state.users,
      ...(Array.isArray(emailMatches) ? emailMatches : []),
    ]) {
      if (u && u.id) merged.set(u.id, u);
    }
    liveUsers = Array.from(merged.values());
    state.users = liveUsers;
  } catch {}

  // 3. Verify Email ID and password
  const evalResult = evaluateAdminLogin(liveUsers, trimmedEmail, rawPassword);
  if (!evalResult.allowed || !evalResult.account) {
    return { ok: false, error: evalResult.error || INVALID_CREDENTIALS_MESSAGE };
  }

  const auth = getFirebaseAuth();
  if (auth && auth.currentUser && typeof auth.currentUser.getIdToken === "function") {
    try {
      await withFastFirestoreTimeout(auth.currentUser.getIdToken(true), 5000);
    } catch {}
  }

  // 4. Create new sessionId and store in localStorage (Remember Me) or sessionStorage (current session only)
  const acc = evalResult.account;
  const sessionIdentity = resolveAccountSessionIdentity(acc);
  const sessionId = khSingleDeviceSession.createSessionId();
  khSingleDeviceSession.saveLocalSessionId(sessionId, { remember: rememberSession });
  const deviceId = getOrCreateDeviceId();
  const newSession = {
    id: acc.id,
    userId: acc.userId,
    name: acc.name,
    email: acc.email || "",
    mobile: acc.mobile || "",
    role: "admin",
    loggedInAtMs: Date.now(),
    sessionToken: sessionId,
    deviceId,
    rememberSession,
    persistenceMode: rememberSession ? "local" : "session",
  };
  state.session = newSession;
  persistSession(newSession, { remember: rememberSession });

  // 5. Await Firebase activeSessionId write before attaching listener / entering app
  await khSingleDeviceSession.writeRemoteActiveSession(
    sessionIdentity,
    sessionId,
    deviceId,
    navigator.userAgent.slice(0, 90)
  );

  // 6. Attach single-device listener only after Firebase write has completed
  khSingleDeviceSession.attachListener(sessionIdentity, sessionId, () => {
    khSingleDeviceSession.cleanupLocalOnly();
  });

  purgeFirebaseLoginLogs().catch(() => {});
  try {
    window.sessionStorage.setItem(STORAGE_KEYS.FLASH_TOAST, `Welcome back, ${acc.name}.`);
  } catch {}
  window.location.replace(PAGE_ROUTES.home);
  return { ok: true };
}

document.addEventListener("click", async (e) => {
  const target = e.target;
  if (!(target instanceof Element)) return;

  if (target.closest("#kh-login-eye")) {
    state.loginShowPassword = !state.loginShowPassword;
    const inp = document.getElementById("kh-password");
    if (inp) inp.type = state.loginShowPassword ? "text" : "password";
    const btn = document.getElementById("kh-login-eye");
    if (btn) {
      btn.setAttribute("aria-label", state.loginShowPassword ? "Hide password" : "Show password");
      btn.setAttribute("aria-pressed", state.loginShowPassword ? "true" : "false");
      btn.innerHTML = iconHtml(state.loginShowPassword ? "eye-off" : "eye", "h-[17px] w-[17px]");
      refreshIcons();
    }
    return;
  }

  if (target.closest("#kh-forgot-password-btn")) {
    openForgotPasswordModal();
    return;
  }

  if (target.closest("#kh-forgot-close-x") || target.closest("#kh-forgot-close-btn") || target.id === "kh-forgot-backdrop") {
    closeForgotPasswordModal();
    return;
  }

  if (target.closest("#kh-forgot-back-email-btn")) {
    if (state.loginForgotBusy) return;
    state.loginForgotStep = "email";
    state.loginForgotOtp = "";
    state.loginForgotError = null;
    state.loginForgotInfo = null;
    renderApp();
    document.getElementById("kh-forgot-email-input")?.focus();
    return;
  }

  if (target.closest("#kh-forgot-resend-btn")) {
    await handleForgotPasswordSendOtp({ isResend: true });
    return;
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && state.loginForgotOpen) {
    closeForgotPasswordModal();
  }
});

document.addEventListener("change", (e) => {
  const el = e.target;
  if (el instanceof HTMLInputElement && el.id === "kh-remember-session") {
    state.loginRememberSession = Boolean(el.checked);
  }
});

document.addEventListener("input", (e) => {
  const el = e.target;
  if (!(el instanceof HTMLInputElement)) return;
  if (el.id === "kh-login-email" || el.id === "kh-password") {
    if (el.id === "kh-login-email") state.loginEmail = el.value;
    if (el.id === "kh-password") state.loginPassword = el.value;
    state.loginError = null;
    const errSlot = document.getElementById("kh-login-error-slot");
    if (errSlot) errSlot.innerHTML = "";
    return;
  }
  if (el.id === "kh-forgot-email-input") {
    state.loginForgotEmail = el.value;
    state.loginForgotError = null;
    const errSlot = document.getElementById("kh-forgot-error-slot");
    if (errSlot) errSlot.innerHTML = "";
    return;
  }
  if (el.id === "kh-forgot-otp-input") {
    const digitsOnly = el.value.replace(/\D/g, "").slice(0, 6);
    if (el.value !== digitsOnly) el.value = digitsOnly;
    state.loginForgotOtp = digitsOnly;
    state.loginForgotError = null;
    const errSlot = document.getElementById("kh-forgot-error-slot");
    if (errSlot) errSlot.innerHTML = "";
  }
});

document.addEventListener("submit", async (e) => {
  const form = e.target;
  if (!(form instanceof HTMLFormElement)) return;

  if (form.id === "kh-forgot-email-form") {
    e.preventDefault();
    await handleForgotPasswordSendOtp({ isResend: false });
    return;
  }

  if (form.id === "kh-forgot-otp-form") {
    e.preventDefault();
    await handleForgotPasswordVerifyOtp();
    return;
  }

  if (form.id !== "kh-login-form") return;
  e.preventDefault();
  if (state.loginVerifying) return;
  const domEmail = document.getElementById("kh-login-email")?.value;
  const domPass = document.getElementById("kh-password")?.value;
  if (typeof domEmail === "string") state.loginEmail = domEmail;
  if (typeof domPass === "string") state.loginPassword = domPass;
  const rememberEl = document.getElementById("kh-remember-session");
  if (rememberEl instanceof HTMLInputElement) {
    state.loginRememberSession = Boolean(rememberEl.checked);
  }
  state.loginVerifying = true;
  renderApp();
  const res = await handleLogin(state.loginEmail, state.loginPassword, state.loginRememberSession);
  if (!res.ok) {
    state.loginVerifying = false;
    state.loginError = res.error;
    renderApp();
  }
});

async function bootstrapLogin() {
  // If this device was kicked, clear only local state/storage and remain cleanly on login
  if (khSingleDeviceSession.isKicked()) {
    khSingleDeviceSession.cleanupLocalOnly();
    state.pendingBootSession = null;
    state.session = null;
    state.loginVerifying = false;
  }

  try {
    const flashErr = window.sessionStorage.getItem("kirayahub_login_flash_error");
    if (flashErr) {
      state.loginError = flashErr;
      window.sessionStorage.removeItem("kirayahub_login_flash_error");
    }
  } catch {}

  if (state.pendingBootSession) {
    state.loginVerifying = true;
  }
  renderApp();

  if (!state.pendingBootSession) {
    try {
      const flashToast = window.sessionStorage.getItem(STORAGE_KEYS.FLASH_TOAST);
      if (flashToast) {
        window.sessionStorage.removeItem(STORAGE_KEYS.FLASH_TOAST);
        showLoginToast(flashToast);
      }
    } catch {}
  }

  if (state.pendingBootSession) {
    const bootSess = state.pendingBootSession;
    const bootIdentity = resolveAccountSessionIdentity(bootSess);
    await configureFirebaseSessionPersistence(Boolean(bootSess.rememberSession));
    const [users, directMatches, authReloadRes, remoteActiveToken] = await Promise.all([
      fetchFirebaseUsers(state.users),
      bootSess.email ? lookupFirebaseUserByEmail(bootSess.email).catch(() => []) : Promise.resolve([]),
      reloadFirebaseAuthAndVerifyToken(),
      khSingleDeviceSession.fetchRemoteActiveSessionId(bootIdentity),
    ]);
    const mergedUsers = Array.isArray(users) ? [...users] : [];
    for (const dm of Array.isArray(directMatches) ? directMatches : []) {
      if (dm && dm.id && !mergedUsers.some((u) => u && u.id === dm.id)) {
        mergedUsers.push(dm);
      }
    }
    state.users = mergedUsers;
    const sessionCheck = verifySingleDeviceSessionOnLoad({
      localSession: bootSess,
      remoteActiveSessionToken: remoteActiveToken,
      liveUsers: state.users,
    });
    if (!authReloadRes.valid || !sessionCheck.valid) {
      state.pendingBootSession = null;
      state.session = null;
      state.loginVerifying = false;
      khSingleDeviceSession.cleanupLocalOnly();
      await signOutFirebaseAuth();
      if (sessionCheck.reason === "blocked") {
        state.loginError = ACCOUNT_BLOCKED_MESSAGE;
      }
      renderApp();
      return;
    }
    persistSession(bootSess, { remember: Boolean(bootSess.rememberSession) });
    window.location.replace(PAGE_ROUTES.home);
    return;
  }

  const users = await fetchFirebaseUsers(state.users);
  state.users = users;

  if (state.loginVerifying) {
    state.loginVerifying = false;
    renderApp();
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    bootstrapLogin().catch((err) => {
      console.error("KirayaHub login bootstrap error:", err);
      state.loginVerifying = false;
      renderApp();
    });
  });
} else {
  bootstrapLogin().catch((err) => {
    console.error("KirayaHub login bootstrap error:", err);
    state.loginVerifying = false;
    renderApp();
  });
}