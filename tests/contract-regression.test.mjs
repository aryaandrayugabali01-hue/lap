import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

const [
  home,
  form,
  statusPage,
  adminPage,
  formJs,
  statusJs,
  adminJs,
  worker,
  projectReadme,
  workerReadme,
  schema
] = await Promise.all([
  read("../pusat-laporan/index.html"),
  read("../pusat-laporan/user/form.html"),
  read("../pusat-laporan/user/status.html"),
  read("../pusat-laporan/admin/index.html"),
  read("../pusat-laporan/user/js/form.js"),
  read("../pusat-laporan/user/js/status.js"),
  read("../pusat-laporan/admin/js/admin.js"),
  read("../pusat-laporan/_worker.js"),
  read("../pusat-laporan/README.md"),
  read("../pusat-laporan/worker/README.md"),
  read("../pusat-laporan/worker/schema.sql")
]);

const expectedCategories = [
  "Judi Online / Kasino / Slot",
  "Taruhan Olahraga / Game Taruhan",
  "Broker / Platform Trading Ilegal",
  "Penipuan Trading / Investasi Bodong",
  "Robot Trading / EA / Sinyal Palsu",
  "Binary Option / Tebak Harga",
  "Lainnya"
];

test("kategori frontend dan backend identik dengan tujuh kategori final", () => {
  const categorySelect = form.match(/<select class="form-select" id="category" required>([\s\S]*?)<\/select>/);
  assert.ok(categorySelect, "select kategori harus tersedia");
  const frontendCategories = [...categorySelect[1].matchAll(/<option>([^<]+)<\/option>/g)]
    .map((match) => match[1])
    .filter((value) => value !== "Pilih kategori");
  const backendBlock = worker.match(/const ALLOWED_CATEGORIES = \[([\s\S]*?)\];/);
  assert.ok(backendBlock, "daftar kategori backend harus tersedia");
  const backendCategories = [...backendBlock[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(frontendCategories, expectedCategories);
  assert.deepEqual(backendCategories, expectedCategories);
});

test("form memakai tiga bagian final dan tetap mobile-first", () => {
  assert.equal([...form.matchAll(/class="wizard-step"/g)].length, 3);
  assert.match(form, /Data Pelapor &amp; Terlapor/);
  assert.match(form, /Kronologi, Sumber Dana &amp; Bukti/);
  assert.match(form, /Pernyataan &amp; KESEDIAAN MELAPOR/);
  assert.match(form, /data-step-title="Pernyataan & Kesediaan Melapor"/);
  assert.match(form, /name="viewport" content="width=device-width,initial-scale=1"/);
});

test("pertanyaan sumber dana final wajib dan dikirim melalui payload", () => {
  const question = "Ceritakan sumber asal dana yang Anda gunakan untuk melakukan deposit atau transfer ke platform tersebut. Ceritakan secara jujur dari mana dana itu berasal, termasuk seluruh sumber apabila lebih dari satu.";
  assert.ok(form.includes(question));
  assert.match(form, /id="source_funds"[^>]*required/);
  assert.match(formJs, /source_funds:field\("source_funds"\)/);
  assert.match(formJs, /data\.set\("report_payload",JSON\.stringify\(details\)\)/);
  assert.ok(formJs.includes("function syncPhoneValidity()"));
  assert.ok(formJs.includes("digits<7||digits>20"));
  assert.ok(formJs.includes(String.raw`value.replace(/\D/g,"")`));
  assert.ok(worker.includes("phoneDigits.length < 7 || phoneDigits.length > 20"));
});

test("dua pertanyaan refleksi final tetap wajib di frontend dan backend", () => {
  assert.ok(form.includes("Jika dana sejumlah"));
  assert.ok(form.includes("apa hal pertama yang akan Anda lakukan dengan uang tersebut?"));
  assert.ok(form.includes("Dukungan seperti apa yang bisa Anda berikan kepada sesama korban atau lembaga ini jika proses sinkronisasi data Anda berhasil?"));
  for (const id of ["reflection_return", "reflection_support"]) {
    assert.match(form, new RegExp('id="' + id + '"[^>]*required'));
    assert.ok(formJs.includes(id + ':field("' + id + '")'));
  }
  assert.match(worker, /reflectionReturn\.length < 5 \|\| reflectionSupport\.length < 5/);
  assert.match(worker, /report_details_json/);
});

test("backend mewajibkan mode kerugian dan sumber dana tanpa bypass", () => {
  assert.match(worker, /if \(!lossModeProvided\) return error\("Pilih mode pelaporan kerugian\."\)/);
  assert.match(worker, /if \(sourceFunds\.length < 5\) return error\("Sumber asal dana wajib dijelaskan dengan lengkap\."\)/);
  assert.doesNotMatch(worker, /if \(lossModeProvided && sourceFunds\.length/);
  assert.match(worker, /lossMode === "total" && details\.transactions\.length !== 0/);
  assert.match(worker, /lossMode === "itemized" && \(details\.transactions\.length < 1 \|\| details\.transactions\.length > 10\)/);
  assert.match(worker, /Number\.isSafeInteger\(itemizedTotal\)/);
});

test("batas dan signature upload sesuai implementasi", () => {
  assert.match(formJs, /MAX_TRANSACTIONS=10,MAX_FILES=20,MAX_FILE_SIZE=1000000,MAX_TOTAL_SIZE=10000000/);
  assert.match(worker, /MAX_ATTACHMENT_BYTES = 1000000/);
  assert.match(worker, /MAX_ATTACHMENTS = 20/);
  assert.match(worker, /MAX_TOTAL_ATTACHMENT_BYTES = MAX_ATTACHMENT_BYTES \* 10/);
  assert.match(worker, /bytes\[0\] === 0xff && bytes\[1\] === 0xd8 && bytes\[2\] === 0xff/);
  assert.match(worker, /0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a/);
  assert.match(worker, /String\.fromCharCode\(\.\.\.bytes\.slice\(0,5\)\) === "%PDF-"/);
  assert.match(form, /application\/pdf/);
  assert.doesNotMatch(form, /image\/webp/i);
});

test("status publik hanya mengambil ringkasan dan tidak mengirim data sensitif", () => {
  const statusRoute = worker.slice(worker.indexOf('path === "/api/status"'));
  assert.match(statusRoute, /SELECT id,ticket,title,category,status,created_at FROM reports WHERE ticket=\?/);
  assert.doesNotMatch(statusRoute.slice(0, 1800), /ip_address|user_agent|full_name|phone|email|report_details_json|file_data/);
  assert.match(statusJs, /const esc=value=>String\(value/);
  assert.match(statusJs, /encodeURIComponent\(ticket\)/);
  assert.match(statusJs, /data\.responses/);
});

test("pengiriman publik, login admin, dan mutasi admin memeriksa origin", () => {
  const reportPost = worker.slice(worker.indexOf('path === "/api/reports"'));
  assert.match(reportPost, /if \(!isSameOriginRequest\(request, url\)\) return error\("Asal permintaan tidak sah\.", 403\)/);
  assert.match(worker, /async function isAdmin\(request, db\)/);
  assert.match(worker, /HttpOnly; Secure; SameSite=Strict/);
  assert.match(worker, /if \(method !== "GET" && !isSameOriginRequest\(request, url\)\)/);
  assert.match(worker, /if \(!\(await isAdmin\(request, db\)\)\) return error\("Akses admin tidak sah atau sesi telah berakhir\."/);
  assert.match(worker, /const db = env\.DB/);
  assert.match(adminJs, /const escapeHTML=value=>String\(value/);
  assert.match(adminJs, /renderStructuredReport/);
  assert.match(adminJs, /escapeHTML\(value\|\|"-"\)/);
});

test("kebijakan privasi dan FAQ cocok dengan data formulir dan aturan upload", () => {
  assert.match(home, /alamat email, kategori laporan/);
  assert.match(home, /Formulir tidak meminta alamat atau lokasi kejadian/);
  assert.match(home, /sumber asal dana deposit atau transfer/);
  assert.match(home, /JPG, PNG, dan PDF/);
  assert.match(home, /maksimal 20 file, 1 MB per file, dan 10 MB/);
  assert.doesNotMatch(home, /alamat email jika diisi|tanggal kejadian, lokasi kejadian|JPG, PNG, atau WEBP|maksimal lima gambar/i);
  for (const category of expectedCategories) assert.ok(home.includes(category));
});

test("semua halaman memakai satu versi cache aset dan Worker pin yang benar", () => {
  for (const [name, page] of [["beranda", home], ["form", form], ["status", statusPage], ["admin", adminPage]]) {
    const assets = [...page.matchAll(/(?:href|src)="([^"]+)"/g)].map((match) => match[1]).filter((asset) => asset.startsWith("/") && /\.(?:css|js)(?:\?|$)/.test(asset));
    assert.ok(assets.length > 0, name + ": tidak ada aset lokal");
    assert.ok(assets.every((asset) => asset.endsWith("?v=20261206-09")), name + ": versi cache aset tidak seragam");
  }
  assert.match(worker, /ASSET_VERSION = "c50416aaa425993914676090dc28fc28b7b0d18b"/);
});

test("instruksi migrasi dan skema mencakup perubahan 0004", () => {
  assert.match(projectReadme, /0004_expanded_judi_trading_report\.sql/);
  assert.match(workerReadme, /0004_expanded_judi_trading_report\.sql/);
  assert.match(schema, /report_details_json/);
  assert.match(schema, /document_type/);
  assert.match(schema, /transaction_index/);
});
