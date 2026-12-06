const ALLOWED_STATUSES = ["Baru", "Diverifikasi", "Diproses", "Menunggu Pelapor", "Selesai", "Ditolak"];
const ALLOWED_CATEGORIES = [
  "Penipuan digital",
  "Dugaan penipuan investasi atau trading",
  "Penipuan jual beli atau marketplace",
  "Penyalahgunaan data atau akun",
  "Keluhan layanan",
  "Lainnya"
];
const MAX_IMAGE_BYTES = 1000000;
const MAX_IMAGES = 5;
const MAX_TOTAL_IMAGE_BYTES = MAX_IMAGE_BYTES * MAX_IMAGES;
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_COOLDOWN_MS = 15 * 60 * 1000;
const REPORT_MAX_ATTEMPTS = 5;
const REPORT_WINDOW_MS = 15 * 60 * 1000;
const REPORT_COOLDOWN_MS = 15 * 60 * 1000;
const ADMIN_SESSION_SECONDS = 8 * 60 * 60;
const ADMIN_COOKIE = "__Host-pl_admin_session";
const ASSET_VERSION = "14b66402f80e376784624fedf765d0531e1ed6e5";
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
function validImageBytes(type, bytes) {
  if (type === "image/jpeg") return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") {
    const signature = [0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a];
    return bytes.length >= signature.length && signature.every((value,index) => bytes[index] === value);
  }
  if (type === "image/webp") return bytes.length > 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  return false;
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
    const declaredLength = Number(request.headers.get("Content-Length") || 0);
    if (declaredLength > MAX_TOTAL_IMAGE_BYTES + 32768) return error("Ukuran total pengiriman terlalu besar. Maksimal 5 MB untuk seluruh gambar.", 413);
    let form;
    try { form = await request.formData(); } catch { return error("Formulir tidak dapat dibaca."); }
    const fullName = clean(form.get("full_name"), 120);
    const phone = clean(form.get("phone"), 30);
    const email = clean(form.get("email"), 160);
    const category = clean(form.get("category"), 100);
    const title = clean(form.get("title"), 180);
    const incidentDate = clean(form.get("incident_date"), 20);
    const incidentLocation = clean(form.get("incident_location"), 180);
    const description = clean(form.get("description"), 10000);
    const phoneDigits = phone.replace(/\D/g, "");
    const incidentDateTimestamp = incidentDate ? Date.parse(incidentDate + "T00:00:00.000Z") : NaN;
    const validIncidentDate = !incidentDate || (
      /^\d{4}-\d{2}-\d{2}$/.test(incidentDate) &&
      Number.isFinite(incidentDateTimestamp) &&
      new Date(incidentDateTimestamp).toISOString().slice(0, 10) === incidentDate
    );
    if (!/^[0-9+(). -]{7,30}$/.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 20) {
      return error("Format nomor WhatsApp tidak valid. Masukkan 7 sampai 20 digit angka.");
    }
    if (!validIncidentDate) return error("Tanggal kejadian tidak valid.");
    if (!fullName || !title || description.length < 20 || !ALLOWED_CATEGORIES.includes(category)) {
      return error("Periksa kembali nama, kategori, judul, dan kronologi laporan.");
    }
    if (form.get("consent") !== "yes") return error("Persetujuan pemrosesan data wajib diberikan.");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return error("Format email tidak valid.");

    const files = form.getAll("evidence").filter(f => f && typeof f.arrayBuffer === "function" && f.size > 0);
    if (files.length > MAX_IMAGES) return error("Maksimal 5 gambar dapat dilampirkan.");
    const totalImageBytes = files.reduce((total,file) => total + file.size, 0);
    if (totalImageBytes > MAX_TOTAL_IMAGE_BYTES) return error("Ukuran gabungan seluruh gambar maksimal 5 MB.");
    const validatedFiles = [];
    for (const file of files) {
      if (file.size > MAX_IMAGE_BYTES) return error("Setiap gambar maksimal 1 MB.");
      const type = file.type.toLowerCase();
      if (!["image/jpeg", "image/png", "image/webp"].includes(type)) return error("Format gambar harus JPG, PNG, atau WEBP.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!validImageBytes(type, bytes)) return error("Salah satu lampiran bukan file gambar valid.");
      validatedFiles.push({ id: crypto.randomUUID(), name: safeFilename(file.name || "bukti"), type, size: bytes.length, bytes });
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
        db.prepare(`INSERT INTO reports
          (id,ticket,full_name,phone,email,category,title,incident_date,incident_location,description,status,
           ip_address,country,region,city,postal_code,as_organization,asn,timezone,user_agent,device_type,device_brand,device_model,
           os_name,browser_name,device_platform,device_platform_version,device_source,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,'Baru',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
          .bind(id,ticket,fullName,phone,email || null,category,title,incidentDate || null,incidentLocation || null,description,
            ip,geo.country || null,geo.region || null,geo.city || null,geo.postalCode || null,geo.asOrganization || null,geo.asn,geo.timezone || null,
            userAgent || null,device.type,device.brand || null,device.model || null,device.osName,device.browser,device.platform || null,
            device.platformVersion || null,device.source,now,now),
        db.prepare("INSERT INTO report_status_history (id,report_id,status,note,actor,created_at) VALUES (?,?,?,?,?,?)")
          .bind(crypto.randomUUID(),id,"Baru","Laporan berhasil diterima oleh sistem.","system",now)
      ];
      for (const file of validatedFiles) {
        statements.push(db.prepare("INSERT INTO report_attachments (id,report_id,original_name,content_type,size_bytes,file_data,created_at) VALUES (?,?,?,?,?,?,?)")
          .bind(file.id,id,file.name,file.type,file.size,file.bytes,now));
      }
      await db.batch(statements);
      return json({ ok: true, ticket, created_at: now }, 201);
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
      const [history, responses, attachments] = await Promise.all([
        db.prepare("SELECT status,note,actor,created_at FROM report_status_history WHERE report_id=? ORDER BY created_at ASC").bind(id).all(),
        db.prepare("SELECT message,actor,created_at FROM report_responses WHERE report_id=? ORDER BY created_at ASC").bind(id).all(),
        db.prepare("SELECT id,original_name,content_type,size_bytes,created_at FROM report_attachments WHERE report_id=? ORDER BY created_at ASC").bind(id).all()
      ]);
      return json({ report: { ...report, history: history.results || [], responses: responses.results || [], attachments: attachments.results || [] } });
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
      const current = await db.prepare("SELECT id,status FROM reports WHERE id=?").bind(id).first();
      if (!current) return error("Laporan tidak ditemukan.", 404);
      const nextStatus = clean(body.status, 40);
      const response = clean(body.response, 5000);
      if (nextStatus && !ALLOWED_STATUSES.includes(nextStatus)) return error("Pilihan status tidak valid.");
      if (!nextStatus && !response) return error("Isi perubahan status atau tanggapan.");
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
      await db.batch(statements);
      return json({ ok: true, status: nextStatus || current.status, updated_at: now });
    }
  }
  return error("Endpoint tidak ditemukan.", 404);
}

export default {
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
    headers.set("Cache-Control", isAdminAsset ? "private, no-store" : isHtmlAsset ? "no-cache, must-revalidate" : "public, max-age=31536000, immutable");
    const response = new Response(upstream.body, { status: 200, headers });
    if (shouldCache) {
      try { ctx?.waitUntil(cache.put(cacheKey, response.clone())); } catch {}
    }
    return request.method === "HEAD" ? new Response(null, { status: response.status, headers: response.headers }) : response;
  }
};
