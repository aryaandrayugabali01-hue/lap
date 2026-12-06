const ALLOWED_STATUSES = ["Baru", "Diverifikasi", "Diproses", "Menunggu Pelapor", "Selesai", "Ditolak"];
const CONSENT_POLICY_VERSION = "2026-12-06-v2";
const ALLOWED_CATEGORIES = [
  "Judi Online / Kasino / Slot",
  "Taruhan Olahraga / Game Taruhan",
  "Broker / Platform Trading Ilegal",
  "Penipuan Trading / Investasi Bodong",
  "Robot Trading / EA / Sinyal Palsu",
  "Binary Option / Tebak Harga",
  "Lainnya"
];
const ALLOWED_PAYMENT_METHODS = ["Transfer Bank", "E-Wallet", "QRIS", "Kripto", "Lainnya"];
const MAX_ATTACHMENT_BYTES = 1000000;
const MAX_ATTACHMENTS = 20;
const MAX_TOTAL_ATTACHMENT_BYTES = MAX_ATTACHMENT_BYTES * 10;
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_COOLDOWN_MS = 15 * 60 * 1000;
const REPORT_MAX_ATTEMPTS = 5;
const REPORT_WINDOW_MS = 15 * 60 * 1000;
const REPORT_COOLDOWN_MS = 15 * 60 * 1000;
const REPORT_RETENTION_DAYS = 730;
const ADMIN_SESSION_SECONDS = 8 * 60 * 60;
const ADMIN_COOKIE = "__Host-pl_admin_session";
const ASSET_VERSION = "d19ff843b50f3e60393078481795e8b69ce2519f";
const ASSET_CDN_BASE = "https://cdn.jsdelivr.net/gh/aryaandrayugabali01-hue/lap@"+ASSET_VERSION+"/pusat-laporan";

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Permitted-Cross-Domain-Policies": "none",
  "Strict-Transport-Security": "max-age=31536000",
  "Content-Security-Policy": "default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; upgrade-insecure-requests"
};
function withSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS,
      ...headers
    }
  });
}
function error(message, status = 400) { return json({ error: message }, status); }
function clean(value, max = 5000) { return String(value ?? "").trim().slice(0, max); }
function safeFilename(value) {
  const basename = String(value ?? "bukti").split(String.fromCharCode(92)).join("/").split("/").pop() || "bukti";
  const normalizedChars = [...basename].filter(char => {
    const code = char.codePointAt(0);
    return !(code <= 31 || code === 127 || (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069));
  }).map(char => /[<>:"|?*]/.test(char) ? "_" : char).join("");
  const normalized = normalizedChars.replace(/^\.+/, "").trim();
  return clean(normalized || "bukti", 120);
}
function encodeFilename(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, char => "%" + char.charCodeAt(0).toString(16).toUpperCase());
}
function randomHex(bytes = 16) {
  const values = crypto.getRandomValues(new Uint8Array(bytes));
  return [...values].map(v => v.toString(16).padStart(2, "0")).join("");
}
function base64url(bytes) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function fromBase64url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
function hexToBytes(value) {
  const out = new Uint8Array(Math.floor(value.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return out;
}
async function sha256Hex(value) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return [...digest].map(v => v.toString(16).padStart(2, "0")).join("");
}
async function registerFailedAdminLogin(db, ipHash) {
  const now = new Date();
  const nowIso = now.toISOString();
  const cleanupBefore = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  await db.prepare("DELETE FROM admin_login_attempts WHERE window_started_at<? AND (blocked_until IS NULL OR blocked_until<=?)").bind(cleanupBefore, nowIso).run();
  const blockedUntil = new Date(now.getTime() + LOGIN_COOLDOWN_MS).toISOString();
  const windowSeconds = LOGIN_WINDOW_MS / 1000;
  const row = await db.prepare(`
    INSERT INTO admin_login_attempts (ip_hash,attempt_count,window_started_at,blocked_until)
    VALUES (?,1,?,NULL)
    ON CONFLICT(ip_hash) DO UPDATE SET
      attempt_count = CASE
        WHEN ((julianday(excluded.window_started_at) - julianday(admin_login_attempts.window_started_at)) * 86400) < ?
        THEN admin_login_attempts.attempt_count + 1 ELSE 1 END,
      window_started_at = CASE
        WHEN ((julianday(excluded.window_started_at) - julianday(admin_login_attempts.window_started_at)) * 86400) < ?
        THEN admin_login_attempts.window_started_at ELSE excluded.window_started_at END,
      blocked_until = CASE
        WHEN (CASE
          WHEN ((julianday(excluded.window_started_at) - julianday(admin_login_attempts.window_started_at)) * 86400) < ?
          THEN admin_login_attempts.attempt_count + 1 ELSE 1 END) >= ?
        THEN ? ELSE NULL END
    RETURNING attempt_count, blocked_until
  `).bind(ipHash, nowIso, windowSeconds, windowSeconds, windowSeconds, LOGIN_MAX_ATTEMPTS, blockedUntil).first();
  return row?.blocked_until || null;
}
async function registerReportSubmission(db, ipHash) {
  const now = new Date();
  const nowIso = now.toISOString();
  const cleanupBefore = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  await db.prepare("DELETE FROM report_submission_attempts WHERE window_started_at<?").bind(cleanupBefore).run();
  const blockedUntil = new Date(now.getTime() + REPORT_COOLDOWN_MS).toISOString();
  const windowSeconds = REPORT_WINDOW_MS / 1000;
  const sql = "INSERT INTO report_submission_attempts (ip_hash,attempt_count,window_started_at,blocked_until) VALUES (?,1,?,NULL) " +
    "ON CONFLICT(ip_hash) DO UPDATE SET " +
    "attempt_count = CASE WHEN ((julianday(excluded.window_started_at) - julianday(report_submission_attempts.window_started_at)) * 86400) < ? THEN report_submission_attempts.attempt_count + 1 ELSE 1 END, " +
    "window_started_at = CASE WHEN ((julianday(excluded.window_started_at) - julianday(report_submission_attempts.window_started_at)) * 86400) < ? THEN report_submission_attempts.window_started_at ELSE excluded.window_started_at END, " +
    "blocked_until = CASE WHEN (CASE WHEN ((julianday(excluded.window_started_at) - julianday(report_submission_attempts.window_started_at)) * 86400) < ? THEN report_submission_attempts.attempt_count + 1 ELSE 1 END) > ? THEN ? ELSE NULL END " +
    "RETURNING attempt_count, blocked_until";
  const row = await db.prepare(sql).bind(ipHash, nowIso, windowSeconds, windowSeconds, windowSeconds, REPORT_MAX_ATTEMPTS, blockedUntil).first();
  return row?.blocked_until || null;
}
async function runRetentionCleanup(db, now = new Date()) {
  const cutoff = new Date(now.getTime() - REPORT_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const result = await db.prepare(`
    DELETE FROM reports
    WHERE retention_hold = 0
      AND status IN ('Selesai', 'Ditolak')
      AND EXISTS (
        SELECT 1
        FROM report_status_history h
        WHERE h.report_id = reports.id
          AND h.status = reports.status
          AND h.created_at <= ?
          AND NOT EXISTS (
            SELECT 1
            FROM report_status_history newer
            WHERE newer.report_id = h.report_id
              AND newer.created_at > h.created_at
          )
      )
  `).bind(cutoff).run();
  const staleBefore = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  await Promise.all([
    db.prepare("DELETE FROM report_submission_attempts WHERE window_started_at<?").bind(staleBefore).run(),
    db.prepare("DELETE FROM admin_login_attempts WHERE window_started_at<? AND (blocked_until IS NULL OR blocked_until<=?)").bind(staleBefore, now.toISOString()).run()
  ]);
  const deletedReports = Number(result?.meta?.changes || 0);
  console.log("IASC-J&T retention cleanup", { deletedReports });
  return deletedReports;
}
function readCookie(request, name) {
  const cookieHeader = request.headers.get("Cookie") || "";
  for (const part of cookieHeader.split(";")) {
    const item = part.trim();
    const separator = item.indexOf("=");
    if (separator > 0 && item.slice(0, separator) === name) return item.slice(separator + 1);
  }
  return "";
}
function sessionCookie(token, maxAge = ADMIN_SESSION_SECONDS) {
  return ADMIN_COOKIE + "=" + token + "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=" + maxAge;
}
function isSameOriginRequest(request, url) {
  const origin = request.headers.get("Origin");
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  return origin === url.origin && (!fetchSite || fetchSite === "same-origin");
}
function isSafeAssetPath(path) {
  try {
    return path.split("/").every(segment => {
      const decoded = decodeURIComponent(segment);
      return decoded !== "." && decoded !== ".." && !decoded.includes("/") && !decoded.includes(String.fromCharCode(92)) && !/[\u0000-\u001f]/.test(decoded);
    });
  } catch { return false; }
}
async function createAdminToken(db) {
  const token = randomHex(32);
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  const nowIso = now.toISOString();
  const expires = new Date(now.getTime() + ADMIN_SESSION_SECONDS * 1000).toISOString();
  await db.prepare("DELETE FROM admin_sessions WHERE expires_at<=?").bind(nowIso).run();
  await db.prepare("INSERT INTO admin_sessions (token_hash,expires_at,created_at) VALUES (?,?,?)")
    .bind(tokenHash, expires, nowIso).run();
  return { token, expires_at: expires };
}
async function isAdmin(request, db) {
  const token = readCookie(request, ADMIN_COOKIE);
  if (!/^[a-f0-9]{64}$/i.test(token)) return false;
  const tokenHash = await sha256Hex(token);
  const now = new Date().toISOString();
  const session = await db.prepare("SELECT token_hash FROM admin_sessions WHERE token_hash=? AND expires_at>?")
    .bind(tokenHash, now).first();
  return !!session && constantTimeEqual(hexToBytes(session.token_hash), hexToBytes(tokenHash));
}
function parseDevice(userAgent, deviceInfo, request) {
  const ua = userAgent || "";
  const hints = deviceInfo && typeof deviceInfo === "object" ? deviceInfo : {};
  const headerModel = clean(request.headers.get("Sec-CH-UA-Model"), 100);
  let model = headerModel || clean(hints.model, 100);
  let brand = "";
  let type = /mobile|android|iphone|ipod|ipad/i.test(ua) ? "Mobile" : "Desktop";
  if (/ipad|tablet/i.test(ua)) type = "Tablet";
  const modelPatterns = [
    [/\b(SM-[A-Z0-9-]+)\b/i, "Samsung"],
    [/\b(GT-[A-Z0-9-]+)\b/i, "Samsung"],
    [/\b(\d{4}[A-Z]{1,2})\b/i, "Xiaomi"],
    [/\b(CPH\d{4,})\b/i, "OPPO"],
    [/\b(V\d{4}[A-Z]?)\b/i, "vivo"],
    [/\b(RMX\d{3,})\b/i, "realme"],
    [/\b(TECNO[- ][A-Z0-9]+)\b/i, "TECNO"],
    [/\b(X\d{3,})\b/i, "Infinix"],
    [/\b(Pixel ?[0-9A-Za-z ]*)\b/i, "Google"],
    [/\b(iPhone(?:\s?\d{1,2})?(?:,\d{1,2})?)\b/i, "Apple"],
    [/\b(iPad(?:\s?[A-Za-z0-9]+)?)\b/i, "Apple"],
    [/\b(HUAWEI\s?[A-Z0-9-]+)\b/i, "Huawei"],
    [/\b(ONEPLUS\s?[A-Z0-9-]+)\b/i, "OnePlus"]
  ];
  if (model) {
    const upper = model.toUpperCase();
    if (/^SM-|^GT-/.test(upper)) brand = "Samsung";
    else if (/^CPH/.test(upper)) brand = "OPPO";
    else if (/^RMX/.test(upper)) brand = "realme";
    else if (/^V\d/.test(upper)) brand = "vivo";
    else if (/^PIXEL/.test(upper)) brand = "Google";
    else if (/^IPHONE|^IPAD/.test(upper)) brand = "Apple";
  } else {
    for (const [pattern, foundBrand] of modelPatterns) {
      const match = ua.match(pattern);
      if (match) { model = match[1]; brand = foundBrand; break; }
    }
  }
  if (!brand && /iphone|ipad|ipod/i.test(ua)) brand = "Apple";
  if (!brand && /samsung/i.test(ua)) brand = "Samsung";
  if (!brand && /xiaomi|redmi|poco/i.test(ua)) brand = "Xiaomi";
  if (!brand && /oppo/i.test(ua)) brand = "OPPO";
  if (!brand && /vivo/i.test(ua)) brand = "vivo";
  if (!brand && /infinix/i.test(ua)) brand = "Infinix";
  if (!brand && /tecno/i.test(ua)) brand = "TECNO";
  const os = /Android\s?([0-9.]+)?/i.exec(ua);
  const ios = /OS ([0-9_]+)/i.exec(ua);
  let osName = hints.platform || request.headers.get("Sec-CH-UA-Platform")?.replace(/"/g, "") || "";
  if (/android/i.test(ua)) osName = "Android" + (os?.[1] ? " " + os[1] : "");
  else if (/iphone|ipad|ipod/i.test(ua)) osName = "iOS" + (ios?.[1] ? " " + ios[1].replace(/_/g, ".") : "");
  else if (/windows/i.test(ua)) osName = "Windows";
  else if (/macintosh|mac os/i.test(ua)) osName = "macOS";
  else if (/linux/i.test(ua)) osName = "Linux";
  let browser = "Tidak teridentifikasi";
  if (/edg\//i.test(ua)) browser = "Microsoft Edge";
  else if (/opr\//i.test(ua)) browser = "Opera";
  else if (/chrome\//i.test(ua) && !/chromium/i.test(ua)) browser = "Google Chrome";
  else if (/firefox\//i.test(ua)) browser = "Mozilla Firefox";
  else if (/safari\//i.test(ua) && !/chrome\//i.test(ua)) browser = "Safari";
  return {
    type,
    brand,
    model,
    osName: osName || "Tidak teridentifikasi",
    browser,
    platform: clean(hints.platform || request.headers.get("Sec-CH-UA-Platform")?.replace(/"/g, ""), 60),
    platformVersion: clean(hints.platformVersion || "", 60),
    source: model ? (headerModel ? "HTTP Client Hints / User-Agent" : "Informasi browser / User-Agent") : "User-Agent; model tidak tersedia"
  };
}
function detectAttachmentType(bytes) {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  const png = [0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a];
  if (bytes.length >= png.length && png.every((value,index) => bytes[index] === value)) return "image/png";
  if (bytes.length > 8 && String.fromCharCode(...bytes.slice(0,5)) === "%PDF-") return "application/pdf";
  return "";
}
function parseGeo(request) {
  const cf = request.cf || {};
  return {
    country: clean(cf.country, 80),
    region: clean(cf.region, 100),
    city: clean(cf.city, 100),
    postalCode: clean(cf.postalCode, 20),
    asOrganization: clean(cf.asOrganization, 160),
    asn: Number.isFinite(Number(cf.asn)) ? Number(cf.asn) : null,
    timezone: clean(cf.timezone, 80)
  };
}
function ticketForNow() {
  const year = new Date().getUTCFullYear();
  return "RPT-" + year + "-" + randomHex(16).toUpperCase();
}
async function getReportSummary(db, id) {
  return db.prepare("SELECT id,ticket,full_name,category,title,status,created_at FROM reports WHERE id=?").bind(id).first();
}
async function handleApi(request, env, url) {
  const db = env.DB;
  if (!db) return error("Database laporan belum dikonfigurasi.", 503);
  const method = request.method;
  const path = url.pathname;

  if (method === "GET" && path === "/api/health") {
    await db.prepare("SELECT 1 AS ok").first();
    return json({ ok: true, service: "pusat-laporan-api", database: "ok" });
  }

  if (method === "POST" && path === "/api/reports") {
    if (!isSameOriginRequest(request, url)) return error("Asal permintaan tidak sah.", 403);
    const declaredLength = Number(request.headers.get("Content-Length") || 0);
    if (declaredLength > MAX_TOTAL_ATTACHMENT_BYTES + 65536) return error("Ukuran seluruh dokumen terlalu besar. Maksimal gabungan 10 MB.", 413);
    let form;
    try { form = await request.formData(); } catch { return error("Formulir tidak dapat dibaca."); }

    const fullName = clean(form.get("full_name"), 120);
    const phone = clean(form.get("phone"), 30);
    const email = clean(form.get("email"), 160);
    const category = clean(form.get("category"), 100);
    const title = clean(form.get("title"), 180);
    const incidentDate = clean(form.get("incident_date"), 20);
    const description = clean(form.get("description"), 10000);
    const phoneDigits = phone.replace(/\D/g, "");
    const incidentDateTimestamp = incidentDate ? Date.parse(incidentDate + "T00:00:00.000Z") : NaN;
    const validIncidentDate = /^\d{4}-\d{2}-\d{2}$/.test(incidentDate) &&
      Number.isFinite(incidentDateTimestamp) &&
      new Date(incidentDateTimestamp).toISOString().slice(0, 10) === incidentDate;

    if (!fullName || !/^[0-9+(). -]{7,30}$/.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 20) {
      return error("Nama pelapor dan nomor WhatsApp yang valid wajib diisi.");
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return error("Email pelapor wajib diisi dengan format yang valid.");
    if (!validIncidentDate) return error("Tanggal kejadian tidak valid.");
    if (!title || !description || description.length < 20 || !ALLOWED_CATEGORIES.includes(category)) {
      return error("Periksa kembali kategori, nama platform, dan kronologi laporan.");
    }
    if (form.get("consent") !== "yes") return error("Pernyataan persetujuan wajib disetujui.");
    const consentVersion = clean(form.get("consent_version"), 40);
    if (consentVersion !== CONSENT_POLICY_VERSION) return error("Versi kebijakan persetujuan tidak sesuai. Muat ulang formulir sebelum mengirim laporan.");

    let details;
    let manifest;
    try {
      details = JSON.parse(clean(form.get("report_payload"), 50000));
      manifest = JSON.parse(clean(form.get("attachment_manifest"), 10000));
    } catch {
      return error("Rincian laporan atau daftar dokumen tidak valid.");
    }
    if (!details || typeof details !== "object" || Array.isArray(details) || !Array.isArray(details.transactions) ||
        !Array.isArray(manifest)) return error("Rincian laporan atau daftar dokumen tidak valid.");
    if (typeof details.is_direct_victim !== "boolean") return error("Pilih apakah pelapor merupakan korban langsung.");
    if (!details.is_direct_victim) {
      if (!clean(details.victim_name, 120) || !["Keluarga","Kuasa/Perwakilan","Rekan","Lainnya"].includes(clean(details.victim_relationship, 40))) {
        return error("Nama korban dan hubungan dengan korban wajib diisi untuk laporan perwakilan.");
      }
    }

    const lossModeProvided = details.loss_mode === "total" || details.loss_mode === "itemized";
    if (!lossModeProvided) return error("Pilih mode pelaporan kerugian.");
    const lossMode = details.loss_mode;
    const platformName = clean(details.platform_name, 180);
    const reportedPerson = clean(details.reported_person, 180);
    const reportedLinks = clean(details.reported_links, 4000);
    const incidentDateTime = clean(details.incident_datetime, 40);
    const sourceFunds = clean(details.source_funds, 5000);
    if (!platformName || platformName !== title || !Number.isFinite(Date.parse(incidentDateTime))) {
      return error("Nama platform dan tanggal/waktu kejadian wajib diisi.");
    }
    if (sourceFunds.length < 5) return error("Sumber asal dana wajib dijelaskan dengan lengkap.");

    const senderBank = clean(details.sender_bank, 120);
    const senderAccount = clean(details.sender_account, 180);
    const senderAccountName = clean(details.sender_account_name, 180);
    if (!senderBank || !senderAccount || !senderAccountName) return error("Data bank/PJP dan akun pengirim dana wajib lengkap.");
    const reportedAccountProvider = clean(details.reported_account_provider, 160);
    const reportedAccountIdentifier = clean(details.reported_account_identifier, 220);
    const reportedAccountOwner = clean(details.reported_account_owner, 180);
    if (lossMode === "total" && (!reportedAccountProvider || !reportedAccountIdentifier)) {
      return error("Bank/PJP dan nomor rekening, ID merchant, atau identitas QRIS tujuan wajib diisi pada mode total kerugian.");
    }

    if (lossMode === "total" && details.transactions.length !== 0) {
      return error("Mode total kerugian tidak boleh berisi rincian transaksi satu per satu.");
    }
    if (lossMode === "itemized" && (details.transactions.length < 1 || details.transactions.length > 10)) {
      return error("Mode rincian transaksi harus memuat 1 sampai 10 transaksi.");
    }

    const normalizedTransactions = [];
    let itemizedTotal = 0;
    for (const tx of details.transactions) {
      if (!tx || typeof tx !== "object") return error("Salah satu rincian transaksi tidak valid.");
      const dateTime = clean(tx.date_time, 40);
      const amount = Number(tx.amount);
      const methodName = clean(tx.payment_method, 40);
      const provider = clean(tx.destination_provider, 160);
      const destination = clean(tx.destination_account, 220);
      const owner = clean(tx.destination_owner, 180);
      const reference = clean(tx.reference, 180);
      if (!Number.isFinite(Date.parse(dateTime)) || !Number.isSafeInteger(amount) || amount <= 0 ||
          !ALLOWED_PAYMENT_METHODS.includes(methodName) || !provider || !destination) {
        return error("Setiap transaksi wajib memiliki tanggal/waktu, nominal positif, metode pembayaran, serta bank/PJP dan rekening tujuan yang valid.");
      }
      itemizedTotal += amount;
      if (!Number.isSafeInteger(itemizedTotal)) return error("Akumulasi nominal transaksi melebihi batas angka yang didukung.");
      normalizedTransactions.push({
        date_time: dateTime,
        amount,
        payment_method: methodName,
        destination_provider: provider,
        destination_account: destination,
        destination_owner: owner,
        reference
      });
    }

    let totalLoss = itemizedTotal;
    let declaredTotalLoss = null;
    if (lossMode === "total") {
      declaredTotalLoss = Number(details.declared_total_loss);
      if (!Number.isSafeInteger(declaredTotalLoss) || declaredTotalLoss <= 0) {
        return error("Jumlah total kerugian harus berupa angka positif yang valid.");
      }
      totalLoss = declaredTotalLoss;
    }

    const accessStatus = clean(details.account_access, 30);
    const platformAccountId = clean(details.platform_account_id, 180);
    const blockedAccessDetails = clean(details.blocked_access_details, 4000);
    if (accessStatus === "accessible" && !platformAccountId) return error("ID akun platform wajib diisi saat akun masih bisa diakses.");
    if (accessStatus !== "accessible" && accessStatus !== "blocked") return error("Pilih status akses akun platform.");
    if (accessStatus === "blocked" && !blockedAccessDetails) return error("Keterangan pemutusan akses wajib diisi.");
    const reflectionReturn = clean(details.reflection_return, 3000);
    const reflectionSupport = clean(details.reflection_support, 3000);
    if (reflectionReturn.length < 5 || reflectionSupport.length < 5) return error("Kedua pertanyaan refleksi dan dukungan wajib dijawab.");

    const normalizedDetails = {
      is_direct_victim: details.is_direct_victim,
      victim_name: clean(details.victim_name, 120),
      victim_relationship: clean(details.victim_relationship, 40),
      platform_name: platformName,
      reported_person: reportedPerson,
      reported_links: reportedLinks,
      incident_datetime: incidentDateTime,
      source_funds: sourceFunds,
      sender_bank: senderBank,
      sender_account: senderAccount,
      sender_account_name: senderAccountName,
      reported_account_provider: reportedAccountProvider,
      reported_account_identifier: reportedAccountIdentifier,
      reported_account_owner: reportedAccountOwner,
      loss_mode: lossMode,
      declared_total_loss: declaredTotalLoss,
      transactions: normalizedTransactions,
      total_loss: totalLoss,
      account_access: accessStatus,
      platform_account_id: platformAccountId,
      blocked_access_details: blockedAccessDetails,
      reflection_return: reflectionReturn,
      reflection_support: reflectionSupport
    };

    const uploadedFiles = form.getAll("attachment").filter(file => file && typeof file.arrayBuffer === "function" && file.size > 0);
    if (uploadedFiles.length > MAX_ATTACHMENTS || uploadedFiles.length !== manifest.length) {
      return error("Jumlah dokumen tidak sesuai atau melebihi batas 20 file.");
    }
    const allowedDocumentTypes = new Set([
      "reporter_identity",
      "victim_identity",
      "representation_authorization",
      "source_information",
      "transaction_history_evidence",
      "transaction_proof",
      "accessible_account_proof",
      "blocked_chat_proof"
    ]);
    const normalizedManifest = [];
    for (let index = 0; index < manifest.length; index++) {
      const item = manifest[index];
      if (!item || !allowedDocumentTypes.has(item.category)) return error("Jenis dokumen tidak dikenali.");
      let transactionIndex = null;
      if (item.category === "transaction_proof") {
        transactionIndex = Number(item.transaction_index);
        if (!Number.isInteger(transactionIndex) || transactionIndex < 0 || transactionIndex >= normalizedTransactions.length) {
          return error("Bukti transaksi tidak terhubung ke baris transaksi yang benar.");
        }
      } else if (item.transaction_index !== null && item.transaction_index !== undefined) {
        return error("Indeks transaksi pada dokumen tidak valid.");
      }
      normalizedManifest.push({ category: item.category, transaction_index: transactionIndex });
    }
    const countCategory = categoryName => normalizedManifest.filter(item => item.category === categoryName).length;
    if (details.is_direct_victim && countCategory("reporter_identity") !== 1) return error("Kartu identitas pelapor wajib dilampirkan untuk korban langsung.");
    if (!details.is_direct_victim && countCategory("victim_identity") !== 1) return error("Identitas korban wajib dilampirkan untuk laporan perwakilan.");
    if (!details.is_direct_victim && countCategory("representation_authorization") !== 1) return error("Surat kuasa atau bukti kewenangan mewakili korban wajib dilampirkan.");
    if (details.is_direct_victim && countCategory("representation_authorization") > 0) return error("Dokumen surat kuasa hanya digunakan pada laporan perwakilan.");
    if (countCategory("reporter_identity") > 1 || countCategory("victim_identity") > 1 || countCategory("representation_authorization") > 1 || countCategory("source_information") > 1) {
      return error("Lampiran identitas dan bukti awal masing-masing hanya menerima satu file.");
    }
    if (lossModeProvided) {
      if (countCategory("transaction_history_evidence") < 1) return error("Bukti riwayat transaksi, mutasi, atau transfer wajib diunggah.");
      if (countCategory("transaction_proof") > 0) return error("Gunakan bukti riwayat transaksi untuk seluruh transaksi, bukan bukti wajib per baris.");
    } else {
      for (let index = 0; index < normalizedTransactions.length; index++) {
        if (normalizedManifest.filter(item => item.category === "transaction_proof" && item.transaction_index === index).length !== 1) {
          return error("Bukti transaksi lama tidak terhubung dengan setiap baris transaksi.");
        }
      }
    }
    if (accessStatus === "accessible" && countCategory("accessible_account_proof") < 1) return error("Bukti akun yang masih dapat diakses wajib diunggah.");
    if (accessStatus === "blocked" && countCategory("blocked_chat_proof") < 1) return error("Screenshot bukti pemblokiran atau percakapan wajib diunggah.");
    if (countCategory("accessible_account_proof") && accessStatus !== "accessible") return error("Jenis lampiran tidak sesuai status akses akun.");
    if (countCategory("blocked_chat_proof") && accessStatus !== "blocked") return error("Jenis lampiran tidak sesuai status akses akun.");

    let totalAttachmentBytes = 0;
    const validatedFiles = [];
    for (let index = 0; index < uploadedFiles.length; index++) {
      const file = uploadedFiles[index];
      if (file.size > MAX_ATTACHMENT_BYTES) return error("Setiap dokumen maksimal 1 MB.");
      totalAttachmentBytes += file.size;
      if (totalAttachmentBytes > MAX_TOTAL_ATTACHMENT_BYTES) return error("Ukuran gabungan seluruh dokumen maksimal 10 MB.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const type = detectAttachmentType(bytes);
      if (!type) return error("Salah satu dokumen bukan JPG, PNG, atau PDF yang valid.");
      const meta = normalizedManifest[index];
      validatedFiles.push({
        id: crypto.randomUUID(),
        name: safeFilename(file.name || "dokumen"),
        type,
        size: bytes.length,
        bytes,
        category: meta.category,
        transactionIndex: meta.transaction_index
      });
    }

    const ip = clean(request.headers.get("CF-Connecting-IP"), 64) || "unknown";
    const submissionIpHash = await sha256Hex("pusat-laporan-report-submit:" + ip);
    const submissionLock = await db.prepare("SELECT blocked_until FROM report_submission_attempts WHERE ip_hash=?").bind(submissionIpHash).first();
    if (submissionLock?.blocked_until && Date.parse(submissionLock.blocked_until) > Date.now()) {
      const retryAfter = Math.max(1, Math.ceil((Date.parse(submissionLock.blocked_until) - Date.now()) / 1000));
      return json({ error: "Terlalu banyak pengiriman laporan dari jaringan ini. Silakan coba kembali setelah jeda." }, 429, { "Retry-After": String(retryAfter) });
    }
    const reportBlock = await registerReportSubmission(db, submissionIpHash);
    if (reportBlock) return json({ error: "Batas pengiriman laporan tercapai. Silakan coba kembali setelah jeda." }, 429, { "Retry-After": "900" });

    let deviceInfo = {};
    try { deviceInfo = JSON.parse(clean(form.get("device_info"), 2000) || "{}"); } catch {}
    const userAgent = clean(request.headers.get("User-Agent"), 1000);
    const device = parseDevice(userAgent, deviceInfo, request);
    const geo = parseGeo(request);
    const id = crypto.randomUUID();
    const ticket = ticketForNow();
    const now = new Date().toISOString();

    try {
      const statements = [
        db.prepare("INSERT INTO reports (id,ticket,full_name,phone,email,category,title,incident_date,incident_location,description,status,ip_address,country,region,city,postal_code,as_organization,asn,timezone,user_agent,device_type,device_brand,device_model,os_name,browser_name,device_platform,device_platform_version,device_source,created_at,updated_at,consent_version,consent_at) VALUES (?,?,?,?,?,?,?,?,?,?,'Baru',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
          .bind(id,ticket,fullName,phone,email,category,title,incidentDate,null,description,
            ip,geo.country || null,geo.region || null,geo.city || null,geo.postalCode || null,geo.asOrganization || null,geo.asn,geo.timezone || null,
            userAgent || null,device.type,device.brand || null,device.model || null,device.osName,device.browser,device.platform || null,
            device.platformVersion || null,device.source,now,now,consentVersion,now),
        db.prepare("UPDATE reports SET report_details_json=? WHERE id=?").bind(JSON.stringify(normalizedDetails),id),
        db.prepare("INSERT INTO report_status_history (id,report_id,status,note,actor,created_at) VALUES (?,?,?,?,?,?)")
          .bind(crypto.randomUUID(),id,"Baru","Laporan berhasil diterima oleh sistem.","system",now)
      ];
      for (const file of validatedFiles) {
        statements.push(db.prepare("INSERT INTO report_attachments (id,report_id,original_name,content_type,size_bytes,file_data,document_type,transaction_index,created_at) VALUES (?,?,?,?,?,?,?,?,?)")
          .bind(file.id,id,file.name,file.type,file.size,file.bytes,file.category,file.transactionIndex,now));
      }
      await db.batch(statements);
      return json({ ok: true, ticket, created_at: now, transaction_count: normalizedTransactions.length, loss_mode: lossMode, total_loss: totalLoss }, 201);
    } catch (err) {
      console.error("report create failed", err);
      return error("Laporan gagal disimpan. Silakan coba kembali.", 500);
    }
  }

  if (method === "GET" && path === "/api/status") {
    const ticket = clean(url.searchParams.get("ticket"), 48).toUpperCase();
    if (!/^RPT-20\d{2}-[A-F0-9]{32}$/.test(ticket)) return error("Nomor tiket tidak ditemukan.", 404);
    const report = await db.prepare("SELECT id,ticket,title,category,status,created_at FROM reports WHERE ticket=?").bind(ticket).first();
    if (!report) return error("Nomor tiket tidak ditemukan.", 404);
    const [history, responses] = await Promise.all([
      db.prepare("SELECT status,note,created_at FROM report_status_history WHERE report_id=? ORDER BY created_at ASC").bind(report.id).all(),
      db.prepare("SELECT message,created_at FROM report_responses WHERE report_id=? ORDER BY created_at ASC").bind(report.id).all()
    ]);
    return json({
      ticket: report.ticket, title: report.title, category: report.category, status: report.status, created_at: report.created_at,
      history: history.results || [], responses: responses.results || []
    });
  }

  if (method === "POST" && path === "/api/admin/login") {
    if (!isSameOriginRequest(request, url)) return error("Asal permintaan tidak sah.", 403);
    let body;
    try { body = await request.json(); } catch { return error("Permintaan login tidak valid."); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return error("Permintaan login tidak valid.");
    const supplied = clean(body.id, 128);
    const expectedHashValue = env.ADMIN_ACCESS_ID_HASH || "";
    if (!/^[a-f0-9]{64}$/i.test(expectedHashValue)) return error("ID admin belum dikonfigurasi di Cloudflare.", 503);
    const ip = clean(request.headers.get("CF-Connecting-IP"), 64) || "unknown";
    const ipHash = await sha256Hex("pusat-laporan-admin-login:" + ip);
    const lock = await db.prepare("SELECT blocked_until FROM admin_login_attempts WHERE ip_hash=?").bind(ipHash).first();
    if (lock?.blocked_until && Date.parse(lock.blocked_until) > Date.now()) {
      const retryAfter = Math.max(1, Math.ceil((Date.parse(lock.blocked_until) - Date.now()) / 1000));
      return json({ error: "Terlalu banyak percobaan login. Coba kembali setelah 15 menit." }, 429, { "Retry-After": String(retryAfter) });
    }
    const suppliedHash = hexToBytes(await sha256Hex(supplied));
    const expectedHash = hexToBytes(expectedHashValue);
    if (!constantTimeEqual(suppliedHash, expectedHash)) {
      const blockedUntil = await registerFailedAdminLogin(db, ipHash);
      if (blockedUntil) return json({ error: "Batas percobaan login tercapai. Coba kembali setelah 15 menit." }, 429, { "Retry-After": "900" });
      return error("ID admin tidak valid.", 401);
    }
    await db.prepare("DELETE FROM admin_login_attempts WHERE ip_hash=?").bind(ipHash).run();
    const session = await createAdminToken(db);
    return json({ ok: true, expires_at: session.expires_at }, 200, { "Set-Cookie": sessionCookie(session.token) });
  }

  if (method === "POST" && path === "/api/admin/logout") {
    if (!isSameOriginRequest(request, url)) return error("Asal permintaan tidak sah.", 403);
    const token = readCookie(request, ADMIN_COOKIE);
    if (/^[a-f0-9]{64}$/i.test(token)) {
      await db.prepare("DELETE FROM admin_sessions WHERE token_hash=?").bind(await sha256Hex(token)).run();
    }
    return json({ ok: true }, 200, { "Set-Cookie": sessionCookie("", 0) });
  }

  if (path.startsWith("/api/admin/")) {
    if (method !== "GET" && !isSameOriginRequest(request, url)) return error("Asal permintaan tidak sah.", 403);
    if (!(await isAdmin(request, db))) return error("Akses admin tidak sah atau sesi telah berakhir.", 401);
    if (method === "GET" && path === "/api/admin/session") return json({ ok: true });
    if (method === "GET" && path === "/api/admin/reports") {
      const status = clean(url.searchParams.get("status"), 40);
      const q = clean(url.searchParams.get("q"), 100);
      let sql = "SELECT id,ticket,full_name,title,category,status,created_at FROM reports WHERE 1=1";
      const params = [];
      if (status && ALLOWED_STATUSES.includes(status)) { sql += " AND status=?"; params.push(status); }
      if (q) { sql += " AND (ticket LIKE ? OR title LIKE ? OR full_name LIKE ?)"; params.push("%"+q+"%","%"+q+"%","%"+q+"%"); }
      sql += " ORDER BY created_at DESC LIMIT 200";
      const list = await db.prepare(sql).bind(...params).all();
      const countRows = await db.prepare("SELECT status,COUNT(*) AS total FROM reports GROUP BY status").all();
      const counts = { total: 0, baru: 0, diproses: 0, selesai: 0 };
      for (const row of countRows.results || []) {
        counts.total += row.total;
        if (row.status === "Baru") counts.baru = row.total;
        if (["Diverifikasi","Diproses","Menunggu Pelapor"].includes(row.status)) counts.diproses += row.total;
        if (row.status === "Selesai") counts.selesai = row.total;
      }
      return json({ reports: list.results || [], counts });
    }

    const reportMatch = path.match(/^\/api\/admin\/reports\/([a-f0-9-]{36})$/i);
    if (reportMatch && method === "GET") {
      const id = reportMatch[1];
      const report = await db.prepare("SELECT * FROM reports WHERE id=?").bind(id).first();
      if (!report) return error("Laporan tidak ditemukan.", 404);
      const [history, responses, attachments, retentionEvents] = await Promise.all([
        db.prepare("SELECT status,note,actor,created_at FROM report_status_history WHERE report_id=? ORDER BY created_at ASC").bind(id).all(),
        db.prepare("SELECT message,actor,created_at FROM report_responses WHERE report_id=? ORDER BY created_at ASC").bind(id).all(),
        db.prepare("SELECT id,original_name,content_type,size_bytes,document_type,transaction_index,created_at FROM report_attachments WHERE report_id=? ORDER BY created_at ASC").bind(id).all(),
        db.prepare("SELECT retention_hold,reason,actor,created_at FROM report_retention_events WHERE report_id=? ORDER BY created_at ASC").bind(id).all()
      ]);
      return json({ report: { ...report, history: history.results || [], responses: responses.results || [], attachments: attachments.results || [], retention_events: retentionEvents.results || [] } });
    }

    const attachmentMatch = path.match(/^\/api\/admin\/attachments\/([a-f0-9-]{36})$/i);
    if (attachmentMatch && method === "GET") {
      const attachment = await db.prepare("SELECT original_name,content_type,file_data FROM report_attachments WHERE id=?").bind(attachmentMatch[1]).first();
      if (!attachment) return error("Lampiran tidak ditemukan.", 404);
      const bytes = attachment.file_data instanceof ArrayBuffer ? new Uint8Array(attachment.file_data) : attachment.file_data;
      return withSecurityHeaders(new Response(bytes, { headers: {
        "Content-Type": attachment.content_type,
        "Content-Disposition": "inline; filename*=UTF-8''" + encodeFilename(attachment.original_name),
        "Cache-Control": "private, no-store",
      }}));
    }

    if (reportMatch && method === "PATCH") {
      const id = reportMatch[1];
      let body;
      try { body = await request.json(); } catch { return error("Data perubahan tidak valid."); }
      if (!body || typeof body !== "object" || Array.isArray(body)) return error("Data perubahan tidak valid.");
      const current = await db.prepare("SELECT id,status,retention_hold FROM reports WHERE id=?").bind(id).first();
      if (!current) return error("Laporan tidak ditemukan.", 404);
      const nextStatus = clean(body.status, 40);
      const response = clean(body.response, 5000);
      const retentionReason = clean(body.retention_hold_reason, 500);
      const hasRetentionHold = Object.prototype.hasOwnProperty.call(body, "retention_hold");
      let retentionHold = null;
      if (hasRetentionHold) {
        if (body.retention_hold === true || body.retention_hold === 1) retentionHold = 1;
        else if (body.retention_hold === false || body.retention_hold === 0) retentionHold = 0;
        else return error("Pilihan penahanan masa retensi tidak valid.");
      }
      if (nextStatus && !ALLOWED_STATUSES.includes(nextStatus)) return error("Pilihan status tidak valid.");
      const retentionChanged = retentionHold !== null && retentionHold !== Number(current.retention_hold || 0);
      if (retentionChanged && retentionReason.length < 10) return error("Alasan perubahan retensi wajib diisi minimal 10 karakter.");
      if (!nextStatus && !response && retentionHold === null) return error("Isi perubahan status, tanggapan, atau pengaturan retensi.");
      const now = new Date().toISOString();
      const statements = [];
      if (nextStatus && nextStatus !== current.status) {
        statements.push(db.prepare("UPDATE reports SET status=?,updated_at=? WHERE id=?").bind(nextStatus,now,id));
        statements.push(db.prepare("INSERT INTO report_status_history (id,report_id,status,note,actor,created_at) VALUES (?,?,?,?,?,?)")
          .bind(crypto.randomUUID(),id,nextStatus,"Status laporan diperbarui oleh petugas.","admin",now));
      } else if (nextStatus) {
        statements.push(db.prepare("UPDATE reports SET updated_at=? WHERE id=?").bind(now,id));
      }
      if (response) {
        statements.push(db.prepare("INSERT INTO report_responses (id,report_id,message,actor,created_at) VALUES (?,?,?,?,?)")
          .bind(crypto.randomUUID(),id,response,"admin",now));
      }
      if (retentionChanged) {
        statements.push(db.prepare("UPDATE reports SET retention_hold=?,updated_at=? WHERE id=?").bind(retentionHold,now,id));
        statements.push(db.prepare("INSERT INTO report_retention_events (id,report_id,retention_hold,reason,actor,created_at) VALUES (?,?,?,?,?,?)")
          .bind(crypto.randomUUID(),id,retentionHold,retentionReason,"admin",now));
      }
      await db.batch(statements);
      return json({ ok: true, status: nextStatus || current.status, retention_hold: retentionHold === null ? Number(current.retention_hold || 0) : retentionHold, updated_at: now });
    }
  }
  return error("Endpoint tidak ditemukan.", 404);
}

export default {
  async scheduled(controller, env, ctx) {
    if (!env.DB) throw new Error("Database binding DB is missing for scheduled cleanup.");
    const scheduledAt = controller?.scheduledTime ? new Date(controller.scheduledTime) : new Date();
    await runRetentionCleanup(env.DB, scheduledAt);
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try { return await handleApi(request, env, url); }
      catch (err) { console.error("API failure", err); return error("Terjadi kesalahan pada layanan.", 500); }
    }
    const lowerPath = url.pathname.toLowerCase();
    if (lowerPath.startsWith("/worker/") || lowerPath.endsWith(".md") || lowerPath === "/_worker.js" || lowerPath === "/_headers") {
      return new Response("Not found", { status: 404 });
    }
    const routes = {
      "/": "/index.html",
      "/index.html": "/index.html",
      "/form": "/user/form.html",
      "/form/": "/user/form.html",
      "/status": "/user/status.html",
      "/status/": "/user/status.html",
      "/admin": "/admin/index.html",
      "/admin/": "/admin/index.html",
      "/user": "/index.html",
      "/user/": "/index.html",
      "/user/index.html": "/index.html"
    };
    const targetPath = routes[url.pathname] || url.pathname;
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405, headers: { "Allow": "GET, HEAD" } });
    }
    if (env.ASSETS) return withSecurityHeaders(await env.ASSETS.fetch(new Request(new URL(targetPath, request.url), request)));
    const isRootPortalAsset = targetPath === "/index.html" || /^\/(css|js|fonts|media)\//.test(targetPath);
    if ((!/^\/(user|admin)\//.test(targetPath) && !isRootPortalAsset) || !isSafeAssetPath(targetPath)) {
      return new Response("Not found", { status: 404 });
    }
    const isAdminAsset = targetPath.startsWith("/admin/");
    const extension = targetPath.split(".").pop().toLowerCase();
    const isHtmlAsset = extension === "html";
    const cacheUrl = new URL(targetPath, request.url);
    cacheUrl.search = "";
    cacheUrl.searchParams.set("__asset_version", ASSET_VERSION);
    const cacheKey = new Request(cacheUrl.toString(), { method: "GET" });
    const cache = caches.default;
    const shouldCache = !isAdminAsset && !isHtmlAsset;
    if (shouldCache) {
      const cached = await cache.match(cacheKey);
      if (cached) return request.method === "HEAD" ? new Response(null, { status: cached.status, headers: cached.headers }) : cached;
    }

    const cdnUrl = ASSET_CDN_BASE + targetPath;
    let upstream = await fetch(cdnUrl, { headers: { "Accept": "*/*" } });
    if (!upstream.ok) {
      const fallbackUrl = "https://raw.githubusercontent.com/aryaandrayugabali01-hue/lap/" + ASSET_VERSION + "/pusat-laporan" + targetPath;
      upstream = await fetch(fallbackUrl, { headers: { "Accept": "*/*" } });
    }
    if (!upstream.ok) return new Response("Asset tidak ditemukan", { status: upstream.status === 404 ? 404 : 502 });

    const mime = ({
      html:"text/html; charset=utf-8", css:"text/css; charset=utf-8", js:"text/javascript; charset=utf-8",
      woff2:"font/woff2", woff:"font/woff", eot:"application/vnd.ms-fontobject", ttf:"font/ttf",
      png:"image/png", jpg:"image/jpeg", jpeg:"image/jpeg", webp:"image/webp", ico:"image/x-icon", svg:"image/svg+xml"
    })[extension] || "application/octet-stream";
    const headers = new Headers(upstream.headers);
    headers.set("Content-Type", mime);
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Referrer-Policy", "no-referrer");
    headers.set("X-Frame-Options", "DENY");
    headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
    if (isAdminAsset) headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    headers.set("Cache-Control", isAdminAsset ? "private, no-store" : isHtmlAsset ? "no-cache, must-revalidate" : "public, max-age=31536000, immutable");
    const response = new Response(upstream.body, { status: 200, headers });
    if (shouldCache) {
      try { ctx?.waitUntil(cache.put(cacheKey, response.clone())); } catch {}
    }
    return request.method === "HEAD" ? new Response(null, { status: response.status, headers: response.headers }) : response;
  }
};
