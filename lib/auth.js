// Shared helpers for the admin API (Vercel serverless functions).
//
// Single-user auth:
//   - ADMIN_PASSWORD  : the one password (10+ characters)
//   - SESSION_SECRET  : random secret (32+ characters) used ONLY to sign session cookies
//   - GITHUB_TOKEN    : server-side GitHub token (never sent to the browser)
// Session = signed, HttpOnly, Secure, SameSite=Strict cookie. Writes also need the
// custom X-Admin header and a same-origin Origin (CSRF defence in depth).
const crypto = require("crypto");

const COOKIE = "adm_session";
const SESSION_MS = 12 * 3600 * 1000;

const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();

function configError() {
  const p = process.env.ADMIN_PASSWORD, s = process.env.SESSION_SECRET;
  if (!p || p.length < 10) return "ADMIN_PASSWORD (10+ characters)";
  if (!s || s.length < 32) return "SESSION_SECRET (32+ random characters)";
  if (!process.env.GITHUB_TOKEN) return "GITHUB_TOKEN";
  return "";
}
const configured = () => !configError();
const notConfiguredMsg = () =>
  `Admin is not configured. Set ${configError()} in Vercel → Settings → Environment Variables, then redeploy.`;

const mac = (payload) => crypto.createHmac("sha256", process.env.SESSION_SECRET).update(payload).digest("base64url");

function passwordOk(input) {
  return crypto.timingSafeEqual(sha(input ?? ""), sha(process.env.ADMIN_PASSWORD));
}

function sign(ttlMs = SESSION_MS) {
  const payload = Buffer.from(JSON.stringify({ v: 1, jti: crypto.randomBytes(8).toString("hex"), exp: Date.now() + ttlMs })).toString("base64url");
  return payload + "." + mac(payload);
}

function verify(token) {
  if (typeof token !== "string") return false;
  const [payload, got, extra] = token.split(".");
  if (!payload || !got || extra !== undefined) return false;
  const a = Buffer.from(got), b = Buffer.from(mac(payload));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try { return JSON.parse(Buffer.from(payload, "base64url").toString()).exp > Date.now(); } catch { return false; }
}

function readCookie(req, name) {
  for (const part of String(req.headers["cookie"] || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return "";
}

function setSession(res, token) {
  res.setHeader("Set-Cookie", `${COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=${SESSION_MS / 1000}`);
}
function clearSession(res) {
  res.setHeader("Set-Cookie", `${COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=0`);
}

function send(res, code, obj) {
  res.statusCode = code;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(obj));
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let n = 0, over = false;
    req.on("data", (c) => {
      n += c.length;
      if (over) return; // keep draining (without storing) so the 413 reply can still be delivered
      if (n > limit) { over = true; chunks.length = 0; reject(Object.assign(new Error("Request too large"), { status: 413 })); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

// Best-effort brute-force guard. State lives in one serverless instance's memory, so it is
// NOT a hard limit — the real protection is a long password plus the delay on every miss.
const fails = new Map();
const WINDOW = 10 * 60 * 1000, MAX_FAILS = 8;
function throttled(ip) {
  const f = fails.get(ip);
  if (f && Date.now() >= f.until) { fails.delete(ip); return false; }
  return !!f && f.n >= MAX_FAILS;
}
function noteFail(ip) {
  const f = fails.get(ip);
  if (f && Date.now() < f.until) f.n++;
  else fails.set(ip, { n: 1, until: Date.now() + WINDOW });
  if (fails.size > 500) for (const [k, v] of fails) if (Date.now() >= v.until) fails.delete(k);
}
const clearFails = (ip) => fails.delete(ip);
const clientIp = (req) =>
  String(req.headers["x-real-ip"] || req.headers["x-vercel-forwarded-for"] || req.headers["x-forwarded-for"] || "")
    .split(",")[0].trim() || "unknown";

/** Write requests must carry X-Admin and, if the browser sends Origin, it must be this host. */
function sameOriginWrite(req) {
  if (req.headers["x-admin"] !== "1") return false;
  const origin = req.headers["origin"];
  if (!origin) return true;
  try { return new URL(origin).host === req.headers["host"]; } catch { return false; }
}

/** Returns true if the request may proceed; otherwise it has already been answered. */
function requireAuth(req, res, { write = false } = {}) {
  if (!configured()) { send(res, 503, { error: notConfiguredMsg() }); return false; }
  if (write && !sameOriginWrite(req)) { send(res, 403, { error: "forbidden" }); return false; }
  if (!verify(readCookie(req, COOKIE))) { send(res, 401, { error: "login required" }); return false; }
  return true;
}

// Real file signatures (not just the first 2 bytes).
const ascii = (b, from, to) => b.slice(from, to).toString("latin1");
const MAGIC = {
  ".jpg": (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  ".jpeg": (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  ".png": (b) => b.length > 8 && b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  ".gif": (b) => b.length > 6 && /^GIF8[79]a$/.test(ascii(b, 0, 6)),
  ".webp": (b) => b.length > 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP",
};

module.exports = {
  COOKIE, configured, notConfiguredMsg, passwordOk, sign, verify, setSession, clearSession,
  send, readBody, throttled, noteFail, clearFails, clientIp, sameOriginWrite, requireAuth, MAGIC,
};
