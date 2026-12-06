import assert from "node:assert/strict";

const base = process.env.REPORT_BASE_URL;
assert.ok(base, "REPORT_BASE_URL wajib diatur");
const origin = new URL(base).origin;

const healthResponse = await fetch(new URL("/api/health", origin), {
  headers: { accept: "application/json" },
  signal: AbortSignal.timeout(20000)
});
assert.equal(healthResponse.status, 200, "API health harus HTTP 200");
const health = await healthResponse.json();
assert.equal(health.ok, true, "API harus menyatakan ok=true");
assert.equal(health.database, "ok", "Binding D1 harus dapat dibaca");

const pages = [
  { path: "/", marker: "Pusat Laporan" },
  { path: "/form", marker: 'id="source_funds"' },
  { path: "/status", marker: "Cek Status" },
  { path: "/admin", marker: "Dashboard Laporan" }
];
const assetUrls = new Set();
for (const page of pages) {
  const response = await fetch(new URL(page.path, origin), {
    headers: { accept: "text/html" },
    signal: AbortSignal.timeout(20000)
  });
  assert.equal(response.status, 200, page.path + " harus HTTP 200");
  const html = await response.text();
  assert.match(html, /<title[\s\S]*?<\/title>/i, page.path + " harus memiliki title");
  assert.ok(html.includes(page.marker), page.path + " tidak memuat penanda halaman");
  const assets = [...html.matchAll(/(?:href|src)="([^"]+)"/g)]
    .map((match) => match[1])
    .filter((asset) => asset.startsWith("/") && /\.(?:css|js)(?:\?|$)/.test(asset));
  assert.ok(assets.length > 0, page.path + " tidak memiliki aset CSS/JS lokal");
  for (const asset of assets) {
    assert.ok(asset.endsWith("?v=20261206-09"), page.path + " memakai versi cache aset yang tidak seragam");
    assetUrls.add(asset);
  }
}

assert.ok(assetUrls.size >= 15, "Daftar aset produksi terlalu sedikit untuk memeriksa semua halaman");
for (const asset of assetUrls) {
  const response = await fetch(new URL(asset, origin), { signal: AbortSignal.timeout(20000) });
  assert.equal(response.status, 200, "Aset gagal dimuat: " + asset);
}

const liveFormJsResponse = await fetch(new URL("/user/js/form.js?v=20261206-09", origin), {
  signal: AbortSignal.timeout(20000)
});
assert.equal(liveFormJsResponse.status, 200, "JavaScript formulir produksi harus HTTP 200");
const liveFormJs = await liveFormJsResponse.text();
assert.ok(liveFormJs.includes("MAX_FILE_SIZE=1000000,MAX_TOTAL_SIZE=10000000"), "Browser harus memakai batas byte yang sama dengan Worker");
assert.ok(liveFormJs.includes("function syncPhoneValidity()"), "Validasi digit WhatsApp harus tersedia di JavaScript produksi");
assert.ok(liveFormJs.includes(String.raw`value.replace(/\D/g,"")`), "Validasi WhatsApp harus menghitung digit, bukan panjang teks");

const missingTicket = "RPT-2026-" + "0".repeat(32);
const ticketResponse = await fetch(new URL("/api/status?ticket=" + missingTicket, origin), {
  headers: { accept: "application/json" },
  signal: AbortSignal.timeout(20000)
});
assert.equal(ticketResponse.status, 404, "Tiket yang tidak ada harus 404");

const adminResponse = await fetch(new URL("/api/admin/reports", origin), {
  headers: { accept: "application/json" },
  signal: AbortSignal.timeout(20000)
});
assert.equal(adminResponse.status, 401, "Daftar admin harus menolak sesi yang tidak ada");

const crossSiteResponse = await fetch(new URL("/api/reports", origin), {
  method: "POST",
  headers: {
    Origin: "https://attacker.invalid",
    "Sec-Fetch-Site": "cross-site"
  },
  body: new FormData(),
  signal: AbortSignal.timeout(20000)
});
assert.equal(crossSiteResponse.status, 403, "Pengiriman lintas-origin harus ditolak");

const sameOriginInvalidResponse = await fetch(new URL("/api/reports", origin), {
  method: "POST",
  headers: {
    Origin: origin,
    "Sec-Fetch-Site": "same-origin"
  },
  body: new FormData(),
  signal: AbortSignal.timeout(20000)
});
assert.equal(sameOriginInvalidResponse.status, 400, "Permintaan same-origin harus mencapai validasi formulir");

console.log(JSON.stringify({
  status: "PASS",
  apiHealth: health,
  pages: pages.map((page) => page.path),
  staticAssetsChecked: assetUrls.size,
  liveUploadLimits: "1000000 bytes/file; 10000000 bytes total",
  liveWhatsAppDigits: "7-20",
  invalidTicket: ticketResponse.status,
  anonymousAdmin: adminResponse.status,
  crossOriginSubmission: crossSiteResponse.status,
  sameOriginInvalidForm: sameOriginInvalidResponse.status,
  reportRecordsCreated: 0
}, null, 2));
