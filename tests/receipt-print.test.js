const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadUtilsContext() {
  const utilsPath = path.join(__dirname, "..", "js", "utils.js");
  const src = fs.readFileSync(utilsPath, "utf8");
  const ctx = {
    console,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    RegExp,
    Error,
    Map,
    Set,
    Intl,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    atob,
    Buffer,
    URLSearchParams,
    IST_OFFSET_MS: 5.5 * 60 * 60 * 1000,
    IST_TIMEZONE: "Asia/Kolkata",
    window: {},
    document: {},
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  };
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: "js/utils.js" });
  return ctx;
}

const utils = loadUtilsContext();

test("computeReceiptItemizedTotal sums all itemized charges accurately", () => {
  assert.equal(
    utils.computeReceiptItemizedTotal({
      baseRent: 2000,
      electricity: { charge: 167 },
      pngGas: { charge: 0 },
      water: { charge: 100 },
      netAdditional: 0,
      carryForwardAmount: 0,
    }),
    2267
  );

  assert.equal(
    utils.computeReceiptItemizedTotal({
      baseRent: 14500,
      electricity: { charge: 760 },
      pngGas: { charge: 250 },
      water: { charge: 250 },
      netAdditional: 500,
      carryForwardType: "due",
      carryForwardAmount: 1000,
    }),
    17260
  );

  assert.equal(
    utils.computeReceiptItemizedTotal({
      baseRent: 10000,
      electricity: { charge: 500 },
      pngGas: { charge: 0 },
      water: { charge: 0 },
      netAdditional: -200,
      carryForwardType: "advance",
      carryForwardAmount: 300,
    }),
    10000
  );
});

test("buildUniqueReceiptNumber generates deterministic unique KH-YYYYMM-XXXXXX receipt numbers", () => {
  const r1 = utils.buildUniqueReceiptNumber({ id: "bill_99887766", billingMonthKey: "2026-04", billingDate: "2026-04-05" });
  const r2 = utils.buildUniqueReceiptNumber({ id: "bill_11223344", billingMonthKey: "2026-04", billingDate: "2026-04-05" });
  const rFallback1 = utils.buildUniqueReceiptNumber({ flatName: "F1", billingMonth: "May 2026", billingDate: "2026-05-01", grandTotalBilled: 5000 });
  const rFallback2 = utils.buildUniqueReceiptNumber({ flatName: "F2", billingMonth: "May 2026", billingDate: "2026-05-01", grandTotalBilled: 5000 });

  assert.equal(r1, "KH-202604-887766");
  assert.equal(r2, "KH-202604-223344");
  assert.notEqual(r1, r2);
  assert.match(rFallback1, /^KH-202605-[A-Z0-9]{6}$/);
  assert.notEqual(rFallback1, rFallback2);
});

test("buildStandaloneReceiptHtml renders Receipt No., Receipt Date, Total Amount, QR for Balance Due, and PAID badge for Paid in Full", () => {
  const dueBill = {
    id: "bill_99887766",
    propertyName: "Sunrise Heights",
    flatName: "Flat 302",
    renterName: "Aarav Sharma",
    billingMonth: "April 2026",
    billingMonthKey: "2026-04",
    billingDate: "2026-04-05",
    paymentMode: "UPI",
    baseRent: 14500,
    electricity: { prevReading: 1200, currentReading: 1280, units: 80, ratePerUnit: 8, additionalCharge: 120, charge: 760 },
    pngGas: { prevReading: 40, currentReading: 45, units: 5, ratePerUnit: 50, additionalCharge: 0, charge: 250 },
    water: { prevReading: 10, currentReading: 12, units: 2, ratePerUnit: 100, additionalCharge: 50, charge: 250 },
    customChargeName: "Society Maintenance",
    netAdditional: 500,
    carryForwardType: "due",
    carryForwardAmount: 1000,
    grandTotalBilled: 17260,
    totalAmountPaid: 15000,
    closingBalance: 2260,
    notes: "Please clear remaining balance by 10th.",
    upiId: "owner@okaxis",
    upiDisplayName: "Sunrise Owner",
    ownerPhone: "9876543210",
  };

  const fakeQr = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB";
  const dueHtml = utils.buildStandaloneReceiptHtml(dueBill, fakeQr);

  assert.match(dueHtml, /Receipt No\. KH-202604-887766/);
  assert.match(dueHtml, /Receipt Date 05-04-2026/);
  assert.match(dueHtml, /Total Amount<\/strong><\/td><td class="r">₹17,260/);
  assert.match(dueHtml, /Scan to Pay via UPI/);
  assert.match(dueHtml, new RegExp(`<img src="${fakeQr.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`));
  assert.doesNotMatch(dueHtml, /class="paid-badge"/);

  const paidBill = {
    ...dueBill,
    id: "bill_paid2267",
    baseRent: 2000,
    electricity: { prevReading: 100, currentReading: 120, units: 20, ratePerUnit: 8, additionalCharge: 7, charge: 167 },
    pngGas: { prevReading: 0, currentReading: 0, units: 0, ratePerUnit: 0, additionalCharge: 0, charge: 0 },
    water: { prevReading: 0, currentReading: 0, units: 0, ratePerUnit: 0, additionalCharge: 0, charge: 100 },
    netAdditional: 0,
    carryForwardAmount: 0,
    grandTotalBilled: 2267,
    totalAmountPaid: 2267,
    closingBalance: 0,
  };
  const paidHtml = utils.buildStandaloneReceiptHtml(paidBill, fakeQr);
  assert.match(paidHtml, /Total Amount<\/strong><\/td><td class="r">₹2,267/);
  assert.match(paidHtml, /<div class="paid-badge-title">PAID<\/div>/);
  assert.doesNotMatch(paidHtml, /Scan to Pay via UPI/);
  assert.doesNotMatch(paidHtml, /<img /);
});

test("buildStandaloneReceiptHtml escapes untrusted HTML and blocks unsafe QR URLs", () => {
  const xssBill = {
    id: "bill_xss01",
    propertyName: "<b>Tower</b>",
    flatName: "F1",
    renterName: "<script>alert(1)</script>",
    billingMonth: "May 2026",
    baseRent: 5000,
    grandTotalBilled: 5000,
    totalAmountPaid: 2000,
    closingBalance: 3000,
    notes: '<img src=x onerror="alert(2)">',
  };

  const html = utils.buildStandaloneReceiptHtml(xssBill, "javascript:alert(3)");

  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /onerror="alert\(2\)"/);
  assert.doesNotMatch(html, /javascript:alert\(3\)/);
  assert.doesNotMatch(html, /<img /);
});

test("print CSS prints only receipt cleanly on one page and hides background, header, close icon, and action buttons", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "css", "styles.css"), "utf8");
  const printIdx = css.indexOf("@media print");
  assert.ok(printIdx >= 0, "Expected @media print block in css/styles.css");
  const printBlock = css.slice(printIdx);

  assert.match(printBlock, /\.kh-app-shell\s*>\s*:not\(\[data-testid="receipt-modal"\]\)/);
  assert.match(printBlock, /\.kh-receipt-no-print/);
  assert.match(printBlock, /\.kh-receipt-footer/);
  assert.match(printBlock, /\.kh-rm-close/);
  assert.match(printBlock, /\[data-testid="receipt-modal"\]\s*\{[^}]*position:\s*static\s*!important/);
  assert.match(printBlock, /\.kh-receipt-scroll-body\s*\{[^}]*max-height:\s*none\s*!important/);
  assert.match(printBlock, /\.kh-receipt-scroll-body\s*\{[^}]*overflow:\s*visible\s*!important/);
  assert.match(printBlock, /print-color-adjust:\s*exact\s*!important/);
  assert.match(printBlock, /\[data-testid="receipt-qr-img"\]/);
});

test("Print button is labeled 'Print' and triggers window.print() directly without downloading a file", () => {
  const bootstrap = fs.readFileSync(path.join(__dirname, "..", "js", "app-bootstrap.js"), "utf8");
  const layout = fs.readFileSync(path.join(__dirname, "..", "js", "layout-shared.js"), "utf8");

  assert.match(bootstrap, /action === "receipt-print"[\s\S]{0,80}window\.print\(\);/);
  assert.match(layout, /data-action="receipt-print"[^>]*data-testid="receipt-print-btn"[^>]*>[\s\S]{0,120}<span>Print<\/span><\/button>/);
  assert.match(layout, /data-testid="receipt-no"/);
  assert.match(layout, /data-testid="receipt-date"/);
  assert.match(layout, /data-testid="receipt-total-amount"/);
  assert.match(layout, /data-testid="receipt-paid-badge"/);
});

test("buildReceiptPdfFileName always produces sanitized .pdf receipt filenames", () => {
  assert.equal(
    utils.buildReceiptPdfFileName({ flatName: "Flat 302", billingMonthKey: "2026-04", billingMonth: "April 2026" }),
    "Rent_Receipt_Flat_302_2026-04.pdf"
  );
  assert.equal(
    utils.buildReceiptPdfFileName({ flatName: "A/B #1!", billingMonth: "May 2026" }),
    "Rent_Receipt_A_B_1_May_2026.pdf"
  );
  assert.equal(utils.buildReceiptPdfFileName({}), "Rent_Receipt_Flat_Receipt.pdf");
});

test("buildSinglePagePdfFromJpeg produces valid PDF 1.4 binary with exact xref offsets and DCTDecode stream", () => {
  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
  const pdf = utils.buildSinglePagePdfFromJpeg(fakeJpeg, 1640, 1120);
  assert.ok(pdf instanceof Uint8Array || ArrayBuffer.isView(pdf));

  const buf = Buffer.from(pdf);
  const text = buf.toString("latin1");

  assert.ok(text.startsWith("%PDF-1.4\n"), "Must start with %PDF-1.4 header");
  assert.ok(text.includes("/MediaBox [0 0 595.28 841.89]"), "Must define A4 MediaBox");
  assert.ok(text.includes("/Subtype /Image /Width 1640 /Height 1120"), "Must embed image pixel dimensions");
  assert.ok(text.includes(`/Filter /DCTDecode /Length ${fakeJpeg.length}`), "Must declare exact JPEG stream length");
  assert.ok(text.trimEnd().endsWith("%%EOF"), "Must end with %%EOF");

  const startXrefMatch = text.match(/startxref\n(\d+)\n%%EOF/);
  assert.ok(startXrefMatch, "Must contain startxref offset");
  const xrefPos = Number(startXrefMatch[1]);
  assert.equal(text.slice(xrefPos, xrefPos + 5), "xref\n", "startxref must point to exact xref byte offset");

  const xrefSection = text.slice(xrefPos);
  const entryMatches = Array.from(xrefSection.matchAll(/^(\d{10}) 00000 n $/gm));
  assert.equal(entryMatches.length, 5, "Must have 5 indirect object entries in xref");
  entryMatches.forEach((m, idx) => {
    const objOffset = Number(m[1]);
    const expectedHeader = `${idx + 1} 0 obj\n`;
    assert.equal(
      text.slice(objOffset, objOffset + expectedHeader.length),
      expectedHeader,
      `xref entry ${idx + 1} must point to exact byte offset of ${expectedHeader.trim()}`
    );
  });
});

test("decodeBase64ToUint8Array decodes data URLs cleanly", () => {
  const raw = Buffer.from([0xff, 0xd8, 0x01, 0x02, 0xff, 0xd9]);
  const dataUrl = `data:image/jpeg;base64,${raw.toString("base64")}`;
  const decoded = utils.decodeBase64ToUint8Array(dataUrl);
  assert.deepEqual(Array.from(decoded), Array.from(raw));
});

test("receipt Download button is wired exclusively to PDF export", () => {
  const bootstrap = fs.readFileSync(path.join(__dirname, "..", "js", "app-bootstrap.js"), "utf8");
  const layout = fs.readFileSync(path.join(__dirname, "..", "js", "layout-shared.js"), "utf8");

  assert.match(bootstrap, /action === "receipt-download"[\s\S]{0,220}downloadReceiptPdfFile\(state\.receiptBill,\s*qrUrl\)/);
  assert.match(layout, /data-action="receipt-download"[^>]*data-testid="receipt-download-btn"/);
  assert.match(layout, /async function downloadReceiptPdfFile\(/);
  assert.match(layout, /new Blob\(\[pdfBytes\],\s*\{\s*type:\s*"application\/pdf"\s*\}\)/);
});

test("hasConfiguredUpiId and buildUpiPaymentUri suppress QR/URI when UPI ID is empty or not configured", () => {
  assert.equal(utils.hasConfiguredUpiId(""), false);
  assert.equal(utils.hasConfiguredUpiId("   "), false);
  assert.equal(utils.hasConfiguredUpiId("Not configured"), false);
  assert.equal(utils.hasConfiguredUpiId("—"), false);
  assert.equal(utils.hasConfiguredUpiId({ upiId: "" }), false);
  assert.equal(utils.hasConfiguredUpiId("owner@okaxis"), true);
  assert.equal(utils.hasConfiguredUpiId({ upiId: "owner@okaxis" }), true);

  assert.equal(utils.buildUpiPaymentUri({ upiId: "", upiName: "Owner", amount: 5000, note: "Rent" }), "");
  assert.match(utils.buildUpiPaymentUri({ upiId: "owner@okaxis", upiName: "Owner", amount: 5000, note: "Rent" }), /^upi:\/\/pay\?pa=owner@okaxis&/);

  const noUpiHtml = utils.buildStandaloneReceiptHtml(
    {
      id: "bill_noupi01",
      propertyName: "Sunrise Heights",
      flatName: "Flat 302",
      renterName: "Aarav Sharma",
      billingMonth: "April 2026",
      baseRent: 5000,
      grandTotalBilled: 5000,
      totalAmountPaid: 0,
      closingBalance: 5000,
      upiId: "",
    },
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB"
  );
  assert.doesNotMatch(noUpiHtml, /Scan to Pay via UPI/);
  assert.doesNotMatch(noUpiHtml, /<img /);
  assert.match(noUpiHtml, /No UPI ID configured for this property/);
});

test("buildUpiPaymentUri produces compact BHIM/NPCI-compliant UPI URI with literal @ in pa and %20 spaces", () => {
  const uri = utils.buildUpiPaymentUri({
    upiId: " Nishant@OkAxis ",
    upiName: "  Nishant   Raj  ",
    amount: 5500,
    note: "Flat #101 / April 2026 Rent",
  });

  assert.equal(
    uri,
    "upi://pay?pa=nishant@okaxis&pn=Nishant%20Raj&am=5500.00&cu=INR"
  );
  assert.doesNotMatch(uri, /\+/, "UPI URI must never use '+' for spaces");
  assert.doesNotMatch(uri, /%40/, "UPI pa must keep literal '@' for BHIM compatibility");

  const queryPart = uri.split("?")[1] || "";
  const decodedParams = Object.fromEntries(
    queryPart.split("&").map((pair) => {
      const [k, v = ""] = pair.split("=");
      return [decodeURIComponent(k), decodeURIComponent(v)];
    })
  );
  assert.equal(decodedParams.pa, "nishant@okaxis");
  assert.equal(decodedParams.pn, "Nishant Raj");
  assert.equal(decodedParams.am, "5500.00");
  assert.equal(decodedParams.cu, "INR");

  // Zero amount omits am parameter so BHIM does not reject am=0.00
  const zeroUri = utils.buildUpiPaymentUri({
    upiId: "nishant@okaxis",
    upiName: "Nishant Raj",
    amount: 0,
  });
  assert.equal(zeroUri, "upi://pay?pa=nishant@okaxis&pn=Nishant%20Raj&cu=INR");

  // Missing @ in UPI ID suppresses invalid QR generation
  assert.equal(
    utils.buildUpiPaymentUri({ upiId: "invalidupiid", upiName: "Nishant Raj", amount: 500 }),
    ""
  );
});

test("receipt modal, Share Image, and PDF Download share the teal-banner voucher layout with WhatsApp/Download/Print icon footer", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "css", "styles.css"), "utf8");
  const layout = fs.readFileSync(path.join(__dirname, "..", "js", "layout-shared.js"), "utf8");

  // Voucher stylesheet defines the teal curved header, floating summary card, ribbon border, perforated ticket, and 3-column action footer
  assert.match(css, /\.kh-rv-header\s*\{[\s\S]*?#07333a[\s\S]*?#0d545a[\s\S]*?#16827d/);
  assert.match(css, /\.kh-rv-summary-card\s*\{/);
  assert.match(css, /\.kh-rv-ribbon-border\s*\{/);
  assert.match(css, /\.kh-rv-ticket\s*\{/);
  assert.match(css, /\.kh-rv-qr-frame\s*\{/);
  assert.match(css, /\.kh-receipt-footer\s*\{[\s\S]*?grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);

  // Modal renders the building illustration, stacked title, ribbon amount card, itemized icons, UPI wordmark, top-right close button, and 3 bottom icon buttons
  const modalIdx = layout.indexOf("function renderReceiptModal()");
  assert.ok(modalIdx > 0, "renderReceiptModal should exist");
  const modalEndIdx = layout.indexOf("async function openReceiptModal(", modalIdx);
  const modalBody = layout.slice(modalIdx, modalEndIdx > modalIdx ? modalEndIdx : modalIdx + 30000);
  assert.match(modalBody, /renderReceiptBuildingSvg\(\)/);
  assert.match(modalBody, /Monthly Rent/);
  assert.match(modalBody, /Statement/);
  assert.match(modalBody, /kh-rv-close-btn/);
  assert.match(modalBody, /kh-rv-summary-card/);
  assert.match(modalBody, /kh-rv-ribbon-border/);
  assert.match(modalBody, /kh-rv-ticket/);
  assert.match(modalBody, /renderUpiWordmarkSvg\(/);
  assert.match(modalBody, /data-testid="receipt-upi-not-configured"/);
  assert.match(modalBody, /data-testid="receipt-paid-badge"/);
  assert.match(modalBody, /data-action="receipt-whatsapp"[^>]*data-testid="receipt-whatsapp-btn"[^>]*>\$\{iconHtml\("message-circle"/);
  assert.match(modalBody, /data-action="receipt-download"[^>]*data-testid="receipt-download-btn"[^>]*>\$\{iconHtml\("download"/);
  assert.match(modalBody, /data-action="receipt-print"[^>]*data-testid="receipt-print-btn"[^>]*>\$\{iconHtml\("printer"/);

  // Both Share Image and PDF Download delegate to the same unified visual voucher canvas renderer
  assert.match(layout, /async function renderVisualReceiptCanvas\(/);
  assert.match(layout, /async function renderSelectedReceiptImageFile\([\s\S]{0,1200}renderVisualReceiptCanvas\(/);
  assert.match(layout, /async function renderReceiptPdfCanvas\([\s\S]{0,180}renderVisualReceiptCanvas\(/);
});

test("receipt itemized charges column prevents horizontal clipping on mobile viewports", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "css", "styles.css"), "utf8");

  assert.match(
    css,
    /\.kh-receipt-sheet\s+\.kh-rv-ticket-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/
  );
  assert.match(
    css,
    /\.kh-receipt-sheet\s+\.kh-rv-left-col\s*\{[^}]*min-width:\s*0/
  );
  assert.match(
    css,
    /\.kh-receipt-sheet\s+\.kh-rv-charge-amt[\s\S]{0,220}flex-shrink:\s*0/
  );
  assert.match(
    css,
    /@media\s*\(max-width:\s*699px\)[\s\S]{0,900}\.kh-rv-charge-sub[\s\S]{0,200}white-space:\s*normal\s*!important/
  );
});

test("receipt modal note line (.kh-rv-note-bar > div:first-child) uses red color across light and dark themes while disclaimer stays slate", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "css", "styles.css"), "utf8");
  const layout = fs.readFileSync(path.join(__dirname, "..", "js", "layout-shared.js"), "utf8");

  assert.match(
    css,
    /\.kh-receipt-sheet\s+\.kh-rv-note-bar\s*>\s*div:first-child,[\s\S]{0,200}\.kh-app-shell\[data-theme="dark"\]\s+\.kh-receipt-sheet\s+\.kh-rv-note-bar\s*>\s*div:first-child,[\s\S]{0,200}\.kh-app-shell\[data-theme="light"\]\s+\.kh-receipt-sheet\s+\.kh-rv-note-bar\s*>\s*div:first-child\s*\{[^}]*color:\s*#b91c1c\s*!important;/
  );
  assert.match(
    css,
    /\.kh-receipt-sheet\s+\.kh-rv-note-bar,\s*\.kh-app-shell\[data-theme="dark"\]\s+\.kh-receipt-sheet\s+\.kh-rv-note-bar\s*\{[^}]*color:\s*#475569\s*!important;/
  );
  assert.match(
    layout,
    /<div class="kh-rv-note-bar">\s*<div>\$\{bill\.notes \? `Note: \$\{esc\(bill\.notes\)\}` : "Note: Payment is required on time to avoid any late fee\."\}<\/div>\s*<div>Disclaimer:/
  );
});

function loadLayoutContext(stateOverrides = {}) {
  const utilsPath = path.join(__dirname, "..", "js", "utils.js");
  const layoutPath = path.join(__dirname, "..", "js", "layout-shared.js");
  const drawnTexts = [];
  const fakeCanvasCtx = {
    scale() {},
    translate() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    roundRect() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    arc() {},
    fill() {},
    stroke() {},
    save() {},
    restore() {},
    clip() {},
    setLineDash() {},
    drawImage() {},
    measureText(str) {
      return { width: String(str || "").length * 7 };
    },
    createLinearGradient() {
      return { addColorStop() {} };
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    fillText(str) {
      drawnTexts.push(String(str ?? ""));
    },
  };
  const ctx = {
    console,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    RegExp,
    Error,
    Map,
    Set,
    Intl,
    Promise,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    atob,
    Buffer,
    URLSearchParams,
    IST_OFFSET_MS: 5.5 * 60 * 60 * 1000,
    IST_TIMEZONE: "Asia/Kolkata",
    File: class MockFile {
      constructor(parts, name, opts) {
        this.parts = parts;
        this.name = name;
        this.type = opts?.type || "";
      }
    },
    Blob: class MockBlob {
      constructor(parts, opts) {
        this.parts = parts;
        this.type = opts?.type || "";
      }
    },
    window: {},
    document: {
      createElement(tag) {
        if (tag === "canvas") {
          return {
            width: 0,
            height: 0,
            getContext() {
              return fakeCanvasCtx;
            },
            toBlob(cb) {
              cb(new ctx.Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }));
            },
          };
        }
        return {};
      },
    },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    iconHtml: (name) => `<svg data-icon="${name}"></svg>`,
    ensureReceiptQrDataUrl: async () => "",
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(utilsPath, "utf8"), ctx, { filename: "js/utils.js" });
  ctx.state = {
    receiptBill: null,
    receiptQrUrl: "",
    receiptWhatsAppMenuOpen: false,
    receiptWhatsAppSelected: {},
    ...stateOverrides,
  };
  vm.runInContext(fs.readFileSync(layoutPath, "utf8"), ctx, { filename: "js/layout-shared.js" });
  return { ctx, drawnTexts };
}

test("renderSelectedReceiptImageFile excludes unchecked items and matches WhatsApp checked keys (including additional)", async () => {
  const bill = {
    id: "bill_filter_01",
    propertyName: "Sunrise Heights",
    flatName: "Flat 302",
    renterName: "Aarav Sharma",
    billingMonth: "April 2026",
    billingMonthKey: "2026-04",
    billingDate: "2026-04-05",
    paymentMode: "UPI",
    baseRent: 14500,
    electricity: { prevReading: 1200, currentReading: 1280, units: 80, ratePerUnit: 8, additionalCharge: 0, charge: 640 },
    pngGas: { prevReading: 40, currentReading: 45, units: 5, ratePerUnit: 50, additionalCharge: 0, charge: 250 },
    water: { prevReading: 10, currentReading: 12, units: 2, ratePerUnit: 100, additionalCharge: 0, charge: 200 },
    customChargeName: "Parking Maintenance",
    netAdditional: 500,
    carryForwardType: "due",
    carryForwardAmount: 1000,
    grandTotalBilled: 17090,
    totalAmountPaid: 15000,
    closingBalance: 2090,
    notes: "Pay before 5th of every month.",
    upiId: "owner@okaxis",
    upiDisplayName: "Sunrise Owner",
    ownerPhone: "9876543210",
  };

  // Case 1: Only baseRent, electricity, additional, grandTotal are checked; all else unchecked
  const { ctx, drawnTexts } = loadLayoutContext();
  const selectedMap1 = {
    header: false,
    billingDate: false,
    propertyFlat: false,
    tenant: false,
    accountStatus: false,
    paymentMode: false,
    baseRent: true,
    electricity: true,
    pngGas: false,
    water: false,
    additional: true,
    carryForward: false,
    grandTotal: true,
    amountPaid: false,
    closingBalance: false,
    upiDetails: false,
    upiQr: false,
    ownerPhone: false,
    notes: false,
  };

  const res1 = await ctx.renderSelectedReceiptImageFile(bill, selectedMap1, "");
  assert.deepEqual(res1.includedKeys, ["baseRent", "electricity", "additional", "grandTotal"]);

  const joined1 = drawnTexts.join("\n");
  assert.match(joined1, /Base Monthly Rent/);
  assert.match(joined1, /Electricity/);
  assert.match(joined1, /Parking Maintenance/);
  assert.match(joined1, /Grand Total/);

  // Unchecked items must be completely absent from the generated canvas image
  assert.doesNotMatch(joined1, /MONTHLY RENT/);
  assert.doesNotMatch(joined1, /Issued Date:/);
  assert.doesNotMatch(joined1, /Sunrise Heights/);
  assert.doesNotMatch(joined1, /Aarav Sharma/);
  assert.doesNotMatch(joined1, /PNG Gas/);
  assert.doesNotMatch(joined1, /\bWater\b/);
  assert.doesNotMatch(joined1, /Carry-Forward Balance/);
  assert.doesNotMatch(joined1, /Payment Mode:/);
  assert.doesNotMatch(joined1, /Account Status:/);
  assert.doesNotMatch(joined1, /PAYABLE NOW/);
  assert.doesNotMatch(joined1, /Amount Paid:/);
  assert.doesNotMatch(joined1, /SCAN TO PAY/);
  assert.doesNotMatch(joined1, /owner@okaxis/);
  assert.doesNotMatch(joined1, /9876543210/);
  assert.doesNotMatch(joined1, /Pay before 5th/);
  assert.doesNotMatch(joined1, /late fee/);

  // Case 2: Unchecking 'additional' excludes Parking Maintenance
  const { ctx: ctx2, drawnTexts: drawnTexts2 } = loadLayoutContext();
  const selectedMap2 = {
    ...selectedMap1,
    tenant: true,
    additional: false,
    notes: true,
  };
  const res2 = await ctx2.renderSelectedReceiptImageFile(bill, selectedMap2, "");
  assert.deepEqual(res2.includedKeys, ["tenant", "baseRent", "electricity", "grandTotal", "notes"]);
  const joined2 = drawnTexts2.join("\n");
  assert.match(joined2, /Aarav Sharma/);
  assert.match(joined2, /Pay before 5th/);
  assert.doesNotMatch(joined2, /Parking Maintenance/);
});

test("renderReceiptModal hides unchecked items in live DOM preview while WhatsApp selector is open", () => {
  const bill = {
    id: "bill_modal_filter_01",
    propertyName: "Sunrise Heights",
    flatName: "Flat 302",
    renterName: "Aarav Sharma",
    billingMonth: "April 2026",
    billingMonthKey: "2026-04",
    billingDate: "2026-04-05",
    paymentMode: "UPI",
    baseRent: 14500,
    electricity: { prevReading: 1200, currentReading: 1280, units: 80, ratePerUnit: 8, additionalCharge: 0, charge: 640 },
    pngGas: { prevReading: 40, currentReading: 45, units: 5, ratePerUnit: 50, additionalCharge: 0, charge: 250 },
    water: { prevReading: 10, currentReading: 12, units: 2, ratePerUnit: 100, additionalCharge: 0, charge: 200 },
    customChargeName: "Parking Maintenance",
    netAdditional: 500,
    carryForwardType: "due",
    carryForwardAmount: 1000,
    grandTotalBilled: 17090,
    totalAmountPaid: 15000,
    closingBalance: 2090,
    notes: "Pay before 5th of every month.",
    upiId: "owner@okaxis",
    upiDisplayName: "Sunrise Owner",
    ownerPhone: "9876543210",
  };

  const { ctx } = loadLayoutContext({
    receiptBill: bill,
    receiptWhatsAppMenuOpen: true,
    receiptWhatsAppSelected: {
      header: false,
      billingDate: false,
      propertyFlat: false,
      tenant: true,
      accountStatus: false,
      paymentMode: false,
      baseRent: true,
      electricity: true,
      pngGas: false,
      water: false,
      additional: false,
      carryForward: false,
      grandTotal: true,
      amountPaid: false,
      closingBalance: false,
      upiDetails: false,
      upiQr: false,
      ownerPhone: false,
      notes: false,
    },
  });

  const html = ctx.renderReceiptModal();
  assert.match(html, /class="kh-receipt-sheet kh-wa-hide-notes/);
  assert.match(html, /data-testid="receipt-masthead" style="display:none;"/);
  assert.match(html, /<div class="kh-rv-ribbon-stage" style="display:none;">/);
  assert.match(html, /<div class="kh-rv-charge-row" style="display:none;">[\s\S]{0,400}PNG Gas/);
  assert.match(html, /<div class="kh-rv-charge-row" style="display:none;">[\s\S]{0,400}Parking Maintenance/);
  assert.match(html, /<div class="kh-rv-charge-row">[\s\S]{0,400}Base Monthly Rent/);
  assert.match(html, /<div class="kh-rv-summary-cell">[\s\S]{0,400}Aarav Sharma/);
  assert.match(html, /<div class="kh-receipt-right-col kh-rv-right-col" style="display:none;">/);
});

test("Account Status, Payment Mode, and UPI QR Code (or Paid Badge) are independently selectable in WhatsApp text, preview, and PNG image", async () => {
  const bill = {
    id: "bill_independent_01",
    propertyName: "Sunrise Heights",
    flatName: "Flat 302",
    renterName: "Aarav Sharma",
    billingMonth: "April 2026",
    billingMonthKey: "2026-04",
    billingDate: "2026-04-05",
    paymentMode: "Cash",
    baseRent: 14500,
    electricity: { prevReading: 1200, currentReading: 1280, units: 80, ratePerUnit: 8, additionalCharge: 0, charge: 640 },
    pngGas: { prevReading: 0, currentReading: 0, units: 0, ratePerUnit: 0, additionalCharge: 0, charge: 0 },
    water: { prevReading: 0, currentReading: 0, units: 0, ratePerUnit: 0, additionalCharge: 0, charge: 0 },
    netAdditional: 0,
    carryForwardAmount: 0,
    grandTotalBilled: 15140,
    totalAmountPaid: 10000,
    closingBalance: 5140,
    upiId: "owner@okaxis",
    upiDisplayName: "Sunrise Owner",
    ownerPhone: "9876543210",
  };

  const onlyThreeMap = {
    header: false,
    billingDate: false,
    propertyFlat: false,
    tenant: false,
    accountStatus: true,
    paymentMode: true,
    baseRent: false,
    electricity: false,
    pngGas: false,
    water: false,
    grandTotal: false,
    amountPaid: false,
    closingBalance: false,
    upiDetails: false,
    upiQr: true,
    ownerPhone: false,
    notes: false,
  };

  const { ctx, drawnTexts } = loadLayoutContext({
    receiptBill: bill,
    receiptWhatsAppMenuOpen: true,
    receiptWhatsAppSelected: onlyThreeMap,
  });

  const waKeys = ctx.buildReceiptWhatsAppItems(bill).map((i) => i.key);
  assert.ok(waKeys.includes("accountStatus"));
  assert.ok(waKeys.includes("paymentMode"));
  assert.ok(waKeys.includes("upiQr"));

  const msg = ctx.buildSelectedWhatsAppMessage(bill, onlyThreeMap);
  assert.match(msg, /Account Status: Balance Due/);
  assert.match(msg, /Payment Mode: Cash/);
  assert.match(msg, /Pay via UPI Link: upi:\/\/pay\?pa=owner@okaxis/);
  assert.doesNotMatch(msg, /Tenant:/);
  assert.doesNotMatch(msg, /Base Rent:/);

  const html = ctx.renderReceiptModal();
  assert.match(html, /class="kh-rv-summary-card kh-wa-cols-2"/);
  assert.match(html, /<div class="kh-rv-summary-cell" style="display:none;">[\s\S]{0,300}Tenant:/);
  assert.match(html, /<div class="kh-rv-summary-cell">[\s\S]{0,300}Account Status:/);
  assert.match(html, /<div class="kh-rv-summary-cell">[\s\S]{0,300}Payment Mode:/);
  assert.match(html, /<div class="kh-rv-ribbon-stage" style="display:none;">/);
  assert.match(html, /<div class="kh-rv-qr-frame my-1">/);
  assert.match(html, /<div class="kh-rv-payee-row" style="display:none;">[\s\S]{0,200}Payee:/);

  const res = await ctx.renderSelectedReceiptImageFile(bill, onlyThreeMap, "");
  assert.deepEqual(res.includedKeys, ["accountStatus", "paymentMode", "upiQr"]);
  const canvasText = drawnTexts.join("\n");
  assert.match(canvasText, /Account Status:/);
  assert.match(canvasText, /Payment Mode:/);
  assert.match(canvasText, /SCAN TO PAY/);
  assert.doesNotMatch(canvasText, /TENANT:/);
  assert.doesNotMatch(canvasText, /PAYABLE NOW/);
  assert.doesNotMatch(canvasText, /Payee/);

  // Paid-in-full bill exposes paidBadge instead of upiQr
  const paidBill = { ...bill, totalAmountPaid: 15140, closingBalance: 0 };
  const paidKeys = ctx.buildReceiptWhatsAppItems(paidBill).map((i) => i.key);
  assert.ok(paidKeys.includes("paidBadge"));
  assert.ok(!paidKeys.includes("upiQr"));
});

test("resolveReceiptUniqueId resolves tenant ID cleanly and ignores VACANT placeholders", () => {
  assert.equal(utils.resolveReceiptUniqueId({ uniqueId: "KH-9001", renterId: "RNT-001" }), "KH-9001");
  assert.equal(utils.resolveReceiptUniqueId({ renterId: "RNT-777" }), "RNT-777");
  assert.equal(utils.resolveReceiptUniqueId({ renterId: "VACANT" }), "");
  assert.equal(utils.resolveReceiptUniqueId({ uniqueId: "—" }), "");
  assert.equal(utils.resolveReceiptUniqueId(null), "");
});

test("receipt modal and shared receipt image display tenant Unique ID while WhatsApp text share excludes it", async () => {
  const bill = {
    id: "bill_uid_01",
    propertyName: "Sunrise Heights",
    flatName: "Flat 302",
    renterName: "Aarav Sharma",
    uniqueId: "KH-4055",
    renterId: "KH-4055",
    billingMonth: "May 2026",
    billingMonthKey: "2026-05",
    billingDate: "2026-05-05",
    paymentMode: "UPI",
    baseRent: 14500,
    electricity: { prevReading: 100, currentReading: 150, units: 50, ratePerUnit: 8, additionalCharge: 0, charge: 400 },
    pngGas: { prevReading: 0, currentReading: 0, units: 0, ratePerUnit: 0, additionalCharge: 0, charge: 0 },
    water: { prevReading: 0, currentReading: 0, units: 0, ratePerUnit: 0, additionalCharge: 0, charge: 0 },
    netAdditional: 0,
    carryForwardAmount: 0,
    grandTotalBilled: 14900,
    totalAmountPaid: 0,
    closingBalance: 14900,
    upiId: "owner@okaxis",
    upiDisplayName: "Sunrise Owner",
    ownerPhone: "9876543210",
  };

  const { ctx, drawnTexts } = loadLayoutContext({ receiptBill: bill });

  const modalHtml = ctx.renderReceiptModal();
  assert.match(
    modalHtml,
    /<div class="kh-rv-header-sub text-\[11px\] font-medium opacity-90" data-testid="receipt-unique-id">Unique ID:\s*<span[^>]*kh-rv-unique-id-val[^>]*text-red-500[^>]*>KH-4055<\/span><\/div>/
  );

  // WhatsApp Send Text must NOT include Unique ID
  const allSelectedMap = Object.fromEntries(ctx.buildReceiptWhatsAppItems(bill).map((it) => [it.key, true]));
  const waText = ctx.buildSelectedWhatsAppMessage(bill, allSelectedMap);
  assert.doesNotMatch(waText, /Unique ID/i);
  assert.doesNotMatch(waText, /KH-4055/);

  // WhatsApp Send Image (and Download PDF canvas) MUST draw Unique ID
  await ctx.renderSelectedReceiptImageFile(bill, allSelectedMap, "");
  const canvasText = drawnTexts.join("\n");
  assert.match(canvasText, /Unique ID:/);
  assert.match(canvasText, /KH-4055/);
  assert.match(canvasText, /Sunrise Heights - Flat 302/);
});

test("receipt modal and shared receipt image render right-side 'See your profile' QR for KirayaHub-Renter while WhatsApp text excludes it", async () => {
  const qrCalls = [];
  const { ctx, drawnTexts } = loadLayoutContext({
    receiptBill: {
      id: "bill_qr_profile_01",
      propertyName: "Sunrise Heights",
      flatName: "Flat 302",
      renterName: "Aarav Sharma",
      uniqueId: "KH-4055",
      billingMonth: "May 2026",
      billingMonthKey: "2026-05",
      billingDate: "2026-05-05",
      paymentMode: "UPI",
      baseRent: 14500,
      electricity: { prevReading: 100, currentReading: 150, units: 50, ratePerUnit: 8, additionalCharge: 0, charge: 400 },
      pngGas: { prevReading: 0, currentReading: 0, units: 0, ratePerUnit: 0, additionalCharge: 0, charge: 0 },
      water: { prevReading: 0, currentReading: 0, units: 0, ratePerUnit: 0, additionalCharge: 0, charge: 0 },
      netAdditional: 0,
      carryForwardAmount: 0,
      grandTotalBilled: 14900,
      totalAmountPaid: 0,
      closingBalance: 14900,
    },
    receiptProfileQrUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB",
  });
  ctx.RENTER_PROFILE_PORTAL_URL = "https://voxiodev.github.io/KirayaHub-Renter/";
  ctx.QRCode = {
    async toDataURL(url) {
      qrCalls.push(url);
      return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB";
    },
  };
  ctx.state.receiptProfileQrUrl = "";
  const generatedUrl = await ctx.ensureProfilePortalQrDataUrl();
  assert.equal(generatedUrl, "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB");
  assert.deepEqual(qrCalls, ["https://voxiodev.github.io/KirayaHub-Renter/"]);

  const modalHtml = ctx.renderReceiptModal();
  assert.match(modalHtml, /data-testid="receipt-profile-qr-box"/);
  assert.match(modalHtml, /data-testid="receipt-profile-qr-img"/);
  assert.match(modalHtml, /<span class="kh-rv-profile-qr-label">See your profile<\/span>/);

  const bill = ctx.state.receiptBill;
  const allSelectedMap = Object.fromEntries(ctx.buildReceiptWhatsAppItems(bill).map((it) => [it.key, true]));
  const waText = ctx.buildSelectedWhatsAppMessage(bill, allSelectedMap);
  assert.doesNotMatch(waText, /voxiodev\.github\.io/i);
  assert.doesNotMatch(waText, /See your profile/i);

  // Stub Image constructor so canvas draws the data URL cleanly in Node
  ctx.Image = class MockImage {
    set src(val) {
      this._src = val;
      if (this.onload) this.onload();
    }
  };
  await ctx.renderSelectedReceiptImageFile(bill, allSelectedMap, "");
  const canvasText = drawnTexts.join("\n");
  assert.match(canvasText, /See your profile/);
});






