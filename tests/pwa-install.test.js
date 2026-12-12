"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const cp = require("node:child_process");

const ROOT = path.join(__dirname, "..");

function loadPwaHelpers() {
  const src = fs.readFileSync(path.join(ROOT, "js", "pwa-install.js"), "utf8");
  const ctx = vm.createContext({
    console,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
  });
  vm.runInContext(src, ctx, { filename: "js/pwa-install.js" });
  return ctx;
}

test("manifest.json meets W3C & Chromium PWA installability requirements with separate any/maskable icons", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
  assert.equal(manifest.id, "/");
  assert.equal(manifest.name, "KirayaHub");
  assert.equal(manifest.short_name, "KirayaHub");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.prefer_related_applications, false, "prefer_related_applications must be false for Android WebAPK install");
  assert.ok(Array.isArray(manifest.display_override) && manifest.display_override.includes("standalone"));
  assert.ok(manifest.short_name && manifest.short_name.length <= 12, "short_name must be <= 12 chars");
  assert.ok(manifest.theme_color);
  assert.ok(manifest.background_color);
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);

  const icon192 = manifest.icons.find((i) => i.sizes === "192x192" && i.purpose === "any");
  const icon512 = manifest.icons.find((i) => i.sizes === "512x512" && i.purpose === "any");
  const maskable512 = manifest.icons.find((i) => i.sizes === "512x512" && i.purpose === "maskable");
  assert.ok(icon192, "Expected 192x192 any PNG icon");
  assert.ok(icon512, "Expected 512x512 any PNG icon");
  assert.ok(maskable512, "Expected 512x512 maskable PNG icon");
  assert.ok(
    !manifest.icons.some((i) => String(i.purpose || "").includes("any") && String(i.purpose || "").includes("maskable")),
    "any and maskable purposes must stay separate"
  );
});

test("PWA PNG icons and Apple touch icon exist with exact valid PNG headers and dimensions", () => {
  const expected = [
    ["pwa-192x192.png", 192],
    ["pwa-512x512.png", 512],
    ["pwa-maskable-512x512.png", 512],
    ["apple-touch-icon.png", 180],
  ];
  for (const [file, dim] of expected) {
    const buf = fs.readFileSync(path.join(ROOT, file));
    assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${file} must have valid PNG signature`);
    assert.equal(buf.readUInt32BE(16), dim, `${file} width mismatch`);
    assert.equal(buf.readUInt32BE(20), dim, `${file} height mismatch`);
  }
});

test("all 6 HTML entry pages wire credentialed manifest, early beforeinstallprompt capture, apple-touch-icon PNG, theme-color, and pwa-install.js", () => {
  const pages = ["index.html", "home.html", "flat.html", "alerts.html", "land.html", "profile.html"];
  for (const page of pages) {
    const html = fs.readFileSync(path.join(ROOT, page), "utf8");
    assert.match(html, /<link rel="manifest" href="\/manifest\.json" crossorigin="use-credentials" \/>/, `${page} missing credentialed manifest link`);
    assert.match(html, /window\.__khDeferredInstallPrompt\s*=\s*null;/, `${page} missing early head beforeinstallprompt capture`);
    assert.match(html, /addEventListener\("beforeinstallprompt"/, `${page} missing early beforeinstallprompt listener`);
    assert.match(html, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png" \/>/, `${page} missing PNG apple-touch-icon`);
    assert.match(html, /<meta name="theme-color" content="#007BFF" \/>/, `${page} missing theme-color`);
    assert.match(html, /<script src="\.\/js\/pwa-install\.js"><\/script>/, `${page} missing pwa-install.js`);
  }
  cp.execFileSync(process.execPath, ["--check", path.join(ROOT, "service-worker.js")]);
});

test("PWA install suggestion logic detects platform, standalone mode, auto-hide card rule, dismissal TTL, and guide steps accurately", () => {
  const ctx = loadPwaHelpers();

  assert.equal(ctx.detectPwaPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)"), "ios");
  assert.equal(ctx.detectPwaPlatform("Mozilla/5.0 (Linux; Android 14; Pixel 8)"), "android");
  assert.equal(ctx.detectPwaPlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"), "desktop");

  assert.equal(ctx.isRunningStandalonePwa({ matchMedia: () => ({ matches: true }) }, {}), true);
  assert.equal(ctx.isRunningStandalonePwa({ matchMedia: () => ({ matches: false }) }, { standalone: true }), true);
  assert.equal(ctx.isRunningStandalonePwa({ matchMedia: () => ({ matches: false }) }, { standalone: false }), false);

  assert.equal(ctx.shouldShowPwaInstallBanner({ isInstalled: true, dismissedUntilMs: 0, nowMs: 1000 }), false);
  assert.equal(ctx.shouldShowPwaInstallBanner({ isInstalled: false, dismissedUntilMs: 5000, nowMs: 1000 }), false);
  assert.equal(ctx.shouldShowPwaInstallBanner({ isInstalled: false, dismissedUntilMs: 500, nowMs: 1000 }), true);

  // Auto-hide install card when running as installed / standalone app
  assert.equal(ctx.shouldShowPwaInstallCard({ isInstalled: true }), false);
  assert.equal(ctx.shouldShowPwaInstallCard({ isInstalled: false }), true);

  assert.equal(ctx.resolvePwaInstallActionMode({ hasDeferredPrompt: true, platform: "android" }), "native-prompt");
  assert.equal(ctx.resolvePwaInstallActionMode({ hasDeferredPrompt: false, platform: "ios" }), "ios-guide");
  assert.equal(ctx.resolvePwaInstallActionMode({ hasDeferredPrompt: false, platform: "desktop" }), "browser-guide");

  const iosGuide = ctx.buildPwaInstallGuideSteps("ios");
  assert.match(iosGuide.title, /iPhone \/ iPad/);
  assert.ok(iosGuide.steps.some((s) => s.includes("Share")));
  assert.ok(iosGuide.steps.some((s) => s.includes("Add to Home Screen")));

  const iframeGuide = ctx.buildPwaInstallGuideSteps("android", { isEmbeddedIframe: true });
  assert.equal(iframeGuide.showCopyLink, true);
  assert.match(iframeGuide.title, /Open Direct Site to Install App/);
});

test("Install App card lives inside App & Links tab and auto-hides completely in standalone/installed mode", () => {
  const layoutSrc = fs.readFileSync(path.join(ROOT, "js", "layout-shared.js"), "utf8");
  const alertsSrc = fs.readFileSync(path.join(ROOT, "js", "page-alerts.js"), "utf8");
  const pwaSrc = fs.readFileSync(path.join(ROOT, "js", "pwa-install.js"), "utf8");

  assert.doesNotMatch(layoutSrc, /data-testid="pwa-header-install-btn"/);
  assert.match(alertsSrc, /data-testid="ap-app-card-pwa"/);
  assert.match(alertsSrc, /data-pwa-action="install"[^>]*data-testid="ap-install-pwa-btn"/);
  assert.match(alertsSrc, /window\.matchMedia\("\(display-mode: standalone\)"\)\.matches/);
  assert.match(alertsSrc, /window\.navigator\?\.standalone === true/);
  assert.match(alertsSrc, /const pwaInstallCardHtml = pwaInstalled\s*\?\s*""/);
  assert.match(pwaSrc, /querySelectorAll\('\[data-testid="ap-app-card-pwa"\]'\)/);
  assert.match(pwaSrc, /card\.style\.display = showInstallCard \? "" : "none"/);
  assert.match(pwaSrc, /addEventListener\("appinstalled"/);
});

test("service-worker.js uses Network-First with skipWaiting & clients.claim and auto-updates installed apps", () => {
  const ctx = loadPwaHelpers();
  const swSrc = fs.readFileSync(path.join(ROOT, "service-worker.js"), "utf8");
  const pwaSrc = fs.readFileSync(path.join(ROOT, "js", "pwa-install.js"), "utf8");

  // Pure fingerprint change detector
  assert.equal(ctx.hasWebsiteFingerprintChanged("", "v1"), false);
  assert.equal(ctx.hasWebsiteFingerprintChanged("v1", ""), false);
  assert.equal(ctx.hasWebsiteFingerprintChanged("v1", "v1"), false);
  assert.equal(ctx.hasWebsiteFingerprintChanged("v1", "v2"), true);

  // Safe reload guard protects active form input
  assert.equal(ctx.isSafeToAutoReloadNow(null), true);
  assert.equal(ctx.isSafeToAutoReloadNow({ tagName: "BUTTON" }), true);
  assert.equal(ctx.isSafeToAutoReloadNow({ tagName: "INPUT" }), false);
  assert.equal(ctx.isSafeToAutoReloadNow({ tagName: "TEXTAREA" }), false);
  assert.equal(ctx.isSafeToAutoReloadNow({ tagName: "SELECT" }), false);
  assert.equal(ctx.isSafeToAutoReloadNow({ tagName: "DIV", isContentEditable: true }), false);

  // SW controllerchange reload only runs when replacing an existing controller once
  assert.equal(ctx.shouldTriggerSwControllerReload({ hadController: false, alreadyReloaded: false }), false);
  assert.equal(ctx.shouldTriggerSwControllerReload({ hadController: true, alreadyReloaded: false }), true);
  assert.equal(ctx.shouldTriggerSwControllerReload({ hadController: true, alreadyReloaded: true }), false);

  // Deterministic content hash changes whenever source changes
  assert.notEqual(ctx.computeSimpleContentHash("v1-code"), ctx.computeSimpleContentHash("v2-code"));

  // service-worker.js Network-First + skipWaiting + clients.claim + safe navigate fetch
  assert.doesNotMatch(swSrc, /new Request\(req\s*,/);
  assert.match(swSrc, /fetch\(req\.url,\s*\{\s*cache:\s*"no-store",\s*credentials:\s*"same-origin"\s*\}\)/);
  assert.match(swSrc, /self\.skipWaiting\(\)/);
  assert.match(swSrc, /self\.clients\.claim\(\)/);
  assert.match(swSrc, /SKIP_WAITING/);
  assert.match(swSrc, /PURGE_PWA_CACHE/);

  // Client registers /service-worker.js with updateViaCache: "none", early prompt capture, and visibility/online checks
  assert.match(pwaSrc, /register\("\/service-worker\.js",\s*\{\s*scope:\s*"\/",\s*updateViaCache:\s*"none"\s*\}\)/);
  assert.match(pwaSrc, /window\.__khDeferredInstallPrompt/);
  assert.match(pwaSrc, /setDeferredPrompt/);
  assert.match(pwaSrc, /addEventListener\("controllerchange"/);
  assert.match(pwaSrc, /addEventListener\("visibilitychange"/);
});


