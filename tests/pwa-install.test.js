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
    URL,
  });
  vm.runInContext(src, ctx, { filename: "js/pwa-install.js" });
  return ctx;
}

test("manifest.json uses GitHub Pages relative paths (./) with standalone display, dark native bar color, and separate any/maskable icons", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
  assert.equal(manifest.id, "./");
  assert.equal(manifest.name, "KirayaHub");
  assert.equal(manifest.short_name, "KirayaHub");
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.prefer_related_applications, false, "prefer_related_applications must be false for Android WebAPK install");
  assert.ok(Array.isArray(manifest.display_override) && manifest.display_override.includes("standalone"));
  assert.ok(manifest.short_name && manifest.short_name.length <= 12, "short_name must be <= 12 chars");
  assert.equal(manifest.theme_color, "#070d19");
  assert.equal(manifest.background_color, "#070d19");
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);

  const icon192 = manifest.icons.find((i) => i.sizes === "192x192" && i.purpose === "any");
  const icon512 = manifest.icons.find((i) => i.sizes === "512x512" && i.purpose === "any");
  const maskable512 = manifest.icons.find((i) => i.sizes === "512x512" && i.purpose === "maskable");
  assert.match(String(icon192?.src || ""), /^\.\/pwa-192x192\.png(\?v=\w+)?$/);
  assert.match(String(icon512?.src || ""), /^\.\/pwa-512x512\.png(\?v=\w+)?$/);
  assert.match(String(maskable512?.src || ""), /^\.\/pwa-maskable-512x512\.png(\?v=\w+)?$/);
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

test("all 6 HTML entry pages wire clean static ./manifest.json (no crossorigin), viewport-fit=cover, early beforeinstallprompt capture, versioned icons, and native theme-color", () => {
  const pages = ["index.html", "home.html", "flat.html", "alerts.html", "land.html", "profile.html"];
  for (const page of pages) {
    const html = fs.readFileSync(path.join(ROOT, page), "utf8");
    assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1\.0, viewport-fit=cover" \/>/, `${page} missing viewport-fit=cover`);
    assert.match(html, /<link rel="manifest" href="\.\/manifest\.json" \/>/, `${page} missing clean relative manifest link`);
    assert.doesNotMatch(html, /crossorigin="use-credentials"/, `${page} must not use crossorigin=use-credentials on manifest`);
    assert.match(html, /window\.__khDeferredInstallPrompt\s*=\s*null;/, `${page} missing early head beforeinstallprompt capture`);
    assert.match(html, /addEventListener\("beforeinstallprompt"/, `${page} missing early beforeinstallprompt listener`);
    assert.match(html, /<link rel="apple-touch-icon" href="\.\/apple-touch-icon\.png\?v=\w+" \/>/, `${page} missing versioned apple-touch-icon`);
    assert.match(html, /<link rel="icon" type="image\/png" sizes="192x192" href="\.\/pwa-192x192\.png\?v=\w+" \/>/, `${page} missing versioned PNG favicon`);
    assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="\.\/icon\.svg\?v=\w+" \/>/, `${page} missing versioned SVG icon`);
    assert.match(html, /<meta name="theme-color" content="#070d19" \/>/, `${page} missing native theme-color`);
    assert.match(html, /<script src="\.\/js\/pwa-install\.js"><\/script>/, `${page} missing pwa-install.js`);
  }
  cp.execFileSync(process.execPath, ["--check", path.join(ROOT, "service-worker.js")]);
  cp.execFileSync(process.execPath, ["--check", path.join(ROOT, "sw.js")]);
});

test("pwa-install.js avoids blob manifest override so Android Chrome installs true standalone WebAPK without URL bar", () => {
  const ctx = loadPwaHelpers();
  const pwaSrc = fs.readFileSync(path.join(ROOT, "js", "pwa-install.js"), "utf8");

  assert.doesNotMatch(pwaSrc, /URL\.createObjectURL\(manifestBlob\)/, "must NEVER overwrite <link rel=manifest> with a blob: URL");
  assert.doesNotMatch(pwaSrc, /manifestLink\.href\s*=\s*blobUrl/, "must NEVER assign blob URL to manifest link");
  assert.match(pwaSrc, /syncThemeColor/, "must dynamically sync mobile status bar theme-color");

  assert.equal(ctx.resolvePwaThemeColor("light"), "#ffffff");
  assert.equal(ctx.resolvePwaThemeColor("dark"), "#070d19");
  assert.equal(ctx.resolvePwaThemeColor(""), "#070d19");

  assert.equal(ctx.detectPwaPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)"), "ios");
  assert.equal(ctx.detectPwaPlatform("Mozilla/5.0 (Linux; Android 14; Pixel 8)"), "android");
  assert.equal(ctx.detectPwaPlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"), "desktop");

  assert.equal(ctx.isRunningStandalonePwa({ matchMedia: () => ({ matches: true }) }, {}), true);
  assert.equal(ctx.isRunningStandalonePwa({ matchMedia: () => ({ matches: false }) }, { standalone: true }), true);
  assert.equal(ctx.isRunningStandalonePwa({ matchMedia: () => ({ matches: false }) }, { standalone: false }), false);

  assert.equal(ctx.shouldShowPwaInstallBanner({ isInstalled: true, dismissedUntilMs: 0, nowMs: 1000 }), false);
  assert.equal(ctx.shouldShowPwaInstallBanner({ isInstalled: false, dismissedUntilMs: 5000, nowMs: 1000 }), false);
  assert.equal(ctx.shouldShowPwaInstallBanner({ isInstalled: false, dismissedUntilMs: 500, nowMs: 1000 }), false);
  assert.equal(ctx.shouldShowPwaInstallBanner({ isInstalled: false, dismissedUntilMs: 0, nowMs: 1000, isLoginPage: true }), false);

  assert.equal(ctx.shouldShowPwaInstallCard({ isInstalled: true }), false);
  assert.equal(ctx.shouldShowPwaInstallCard({ isInstalled: false }), true);

  assert.equal(ctx.resolvePwaInstallActionMode({ hasDeferredPrompt: true, platform: "android" }), "native-prompt");
  assert.equal(ctx.resolvePwaInstallActionMode({ hasDeferredPrompt: false, platform: "ios" }), "ios-guide");
  assert.equal(ctx.resolvePwaInstallActionMode({ hasDeferredPrompt: false, platform: "android" }), "native-wait");

  // Android must NEVER show the manual 3-step instruction modal; iOS shows Share -> Add to Home Screen guide
  assert.equal(ctx.shouldShowManualGuideModal({ platform: "android", hasDeferredPrompt: false }), false);
  assert.equal(ctx.shouldShowManualGuideModal({ platform: "android", hasDeferredPrompt: true }), false);
  assert.equal(ctx.shouldShowManualGuideModal({ platform: "desktop", hasDeferredPrompt: false }), false);
  assert.equal(ctx.shouldShowManualGuideModal({ platform: "ios", hasDeferredPrompt: false }), true);
  assert.equal(ctx.shouldShowManualGuideModal({ platform: "ios", hasDeferredPrompt: true }), false);

  const iosGuide = ctx.buildPwaInstallGuideSteps("ios");
  assert.match(iosGuide.title, /iPhone \/ iPad/);
  assert.ok(iosGuide.steps.some((s) => s.includes("Share")));
  assert.ok(iosGuide.steps.some((s) => s.includes("Add to Home Screen")));

  const ghManifest = ctx.buildDynamicPwaManifestObject("https://voxiodev.github.io/KirayaHub/alerts.html", {
    icon192: "./pwa-192x192.png?v=5",
    icon512: "./pwa-512x512.png?v=5",
    maskable512: "./pwa-maskable-512x512.png?v=5",
  });
  assert.equal(ghManifest.name, "KirayaHub");
  assert.equal(ghManifest.short_name, "KirayaHub");
  assert.equal(ghManifest.start_url, "https://voxiodev.github.io/KirayaHub/");
  assert.equal(ghManifest.scope, "https://voxiodev.github.io/KirayaHub/");
  assert.equal(ghManifest.display, "standalone");
  assert.equal(ghManifest.theme_color, "#070d19");
});

test("Install App lives under Profile -> App Download (not top header or Alerts tabs) and auto-hides in standalone mode", () => {
  const layoutSrc = fs.readFileSync(path.join(ROOT, "js", "layout-shared.js"), "utf8");
  const alertsSrc = fs.readFileSync(path.join(ROOT, "js", "page-alerts.js"), "utf8");
  const profileSrc = fs.readFileSync(path.join(ROOT, "js", "page-profile.js"), "utf8");
  const pwaSrc = fs.readFileSync(path.join(ROOT, "js", "pwa-install.js"), "utf8");
  const cssSrc = fs.readFileSync(path.join(ROOT, "css", "styles.css"), "utf8");

  assert.doesNotMatch(layoutSrc, /data-testid="pwa-header-install-btn"/);
  assert.doesNotMatch(alertsSrc, /id:\s*"apps"|ap-panel-apps|ap-app-card-pwa|ap-install-pwa-btn/);

  // Profile & Settings shows App Download directly below Delete Center with refreshed PNG logo and auto-hide
  const deleteIdx = profileSrc.indexOf('key: "deleteCenter"');
  const appDlIdx = profileSrc.indexOf('key: "appDownload"');
  assert.ok(deleteIdx > 0 && appDlIdx > deleteIdx, "App Download must appear right below Delete Center in APP & PREFERENCES");
  assert.match(profileSrc, /appDownload:\s*"App Download"/);
  assert.match(profileSrc, /item\.key === "appDownload" && pwaInstalled/);
  assert.match(profileSrc, /data-testid="profile-app-download-panel"/);
  assert.match(profileSrc, /data-testid="ap-app-card-pwa"/);
  assert.match(profileSrc, /data-kh-pwa-logo="true"/);
  assert.match(profileSrc, /getAppIconDataUrl/);
  assert.doesNotMatch(profileSrc, /src="\/pwa-192x192\.png"/);
  assert.match(profileSrc, /data-pwa-action="install"[^>]*data-testid="ap-install-pwa-btn"/);
  assert.match(profileSrc, /window\.matchMedia\("\(display-mode: standalone\)"\)\.matches/);
  assert.match(profileSrc, /window\.navigator\?\.standalone === true/);

  assert.match(pwaSrc, /staticIcons/);
  assert.match(pwaSrc, /querySelectorAll\('\[data-testid="ap-app-card-pwa"\], \[data-testid="profile-menu-item-appDownload"\]'\)/);
  assert.match(pwaSrc, /card\.style\.display = showInstallCard \? "" : "none"/);
  assert.match(pwaSrc, /addEventListener\("appinstalled"/);

  // Native standalone mobile app feel rules
  assert.match(cssSrc, /overscroll-behavior-y:\s*none/);
  assert.match(cssSrc, /env\(safe-area-inset-top\)/);
  assert.match(cssSrc, /-webkit-tap-highlight-color:\s*transparent/);
  assert.match(cssSrc, /touch-action:\s*manipulation/);
  assert.match(cssSrc, /@media\s*\(display-mode:\s*standalone\)/);

  // layout-shared syncs theme-color dynamically
  assert.match(layoutSrc, /querySelector\('meta\[name="theme-color"\]'\)/);

  // Deleted Tenant Android & iOS/Web app-link cards and functions stay permanently removed
  const bootstrapSrc = fs.readFileSync(path.join(ROOT, "js", "app-bootstrap.js"), "utf8");
  const firebaseSrc = fs.readFileSync(path.join(ROOT, "js", "firebase-service.js"), "utf8");
  const configSrc = fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8");
  const utilsSrc = fs.readFileSync(path.join(ROOT, "js", "utils.js"), "utf8");
  assert.doesNotMatch(alertsSrc, /ap-app-card-android|ap-app-card-ios|data-ap-edit-app|data-ap-app-form/);
  assert.doesNotMatch(bootstrapSrc, /subscribeFirebaseAppLinks|saveFirebaseAppLink|data-ap-edit-app|data-ap-app-form|unsubAdminApps/);
  assert.doesNotMatch(firebaseSrc, /subscribeFirebaseAppLinks|saveFirebaseAppLink|KH_SESSION_CACHE_KEYS\.APP_LINKS/);
  assert.doesNotMatch(configSrc, /DEFAULT_APP_LINKS|APP_LINKS:|editingAppPlatform|unsubAdminApps/);
  assert.doesNotMatch(utilsSrc, /function normalizeAppLinkUrl/);
});

test("service-worker.js and sw.js use relative ./ paths, cache v5, Network-First with skipWaiting & clients.claim, and auto-updates installed apps", () => {
  const ctx = loadPwaHelpers();
  const swSrc = fs.readFileSync(path.join(ROOT, "service-worker.js"), "utf8");
  const swAltSrc = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const pwaSrc = fs.readFileSync(path.join(ROOT, "js", "pwa-install.js"), "utf8");

  assert.equal(ctx.hasWebsiteFingerprintChanged("", "v1"), false);
  assert.equal(ctx.hasWebsiteFingerprintChanged("v1", ""), false);
  assert.equal(ctx.hasWebsiteFingerprintChanged("v1", "v1"), false);
  assert.equal(ctx.hasWebsiteFingerprintChanged("v1", "v2"), true);

  assert.equal(ctx.isSafeToAutoReloadNow(null), true);
  assert.equal(ctx.isSafeToAutoReloadNow({ tagName: "BUTTON" }), true);
  assert.equal(ctx.isSafeToAutoReloadNow({ tagName: "INPUT" }), false);
  assert.equal(ctx.isSafeToAutoReloadNow({ tagName: "TEXTAREA" }), false);
  assert.equal(ctx.isSafeToAutoReloadNow({ tagName: "SELECT" }), false);
  assert.equal(ctx.isSafeToAutoReloadNow({ tagName: "DIV", isContentEditable: true }), false);

  assert.equal(ctx.shouldTriggerSwControllerReload({ hadController: false, alreadyReloaded: false }), false);
  assert.equal(ctx.shouldTriggerSwControllerReload({ hadController: true, alreadyReloaded: false }), true);
  assert.equal(ctx.shouldTriggerSwControllerReload({ hadController: true, alreadyReloaded: true }), false);

  assert.notEqual(ctx.computeSimpleContentHash("v1-code"), ctx.computeSimpleContentHash("v2-code"));

  for (const [name, src] of [["service-worker.js", swSrc], ["sw.js", swAltSrc]]) {
    assert.match(src, /kirayahub-pwa-v5/, `${name} cache version must be bumped to v5`);
    assert.match(src, /"\.\/index\.html"/, `${name} must use relative ./ paths`);
    assert.match(src, /"\.\/pwa-maskable-512x512\.png"/, `${name} must precache maskable icon`);
    assert.doesNotMatch(src, /new Request\(req\s*,/);
    assert.match(src, /fetch\(req\.url,\s*\{\s*cache:\s*"no-store",\s*credentials:\s*"same-origin"\s*\}\)/);
    assert.match(src, /self\.skipWaiting\(\)/);
    assert.match(src, /self\.clients\.claim\(\)/);
    assert.match(src, /SKIP_WAITING/);
    assert.match(src, /PURGE_PWA_CACHE/);
  }

  // Client registers relative ./service-worker.js with scope ./
  assert.match(pwaSrc, /register\("\.\/service-worker\.js",\s*\{\s*scope:\s*"\.\/",\s*updateViaCache:\s*"none"\s*\}\)/);
  assert.match(pwaSrc, /window\.__khDeferredInstallPrompt/);
  assert.match(pwaSrc, /setDeferredPrompt/);
  assert.match(pwaSrc, /addEventListener\("controllerchange"/);
  assert.match(pwaSrc, /addEventListener\("visibilitychange"/);
});
