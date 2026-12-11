// Shared helpers for the admin API (Vercel serverless functions).
const crypto = require("crypto");

const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();

function configured() {
  const p = process.env.ADMIN_PASSWORD;
  return !!p && p.length >= 10 && !!process.env.GITHUB_TOKEN;
}
const key = () => sha("portfolio-admin|" + process.env.ADMIN_PASSWORD + "|" + process.env.GITHUB_TOKEN);

function passwordOk(input) {
  return crypto.timingSafeEqual(sha(input ?? ""), sha(process.env.ADMIN_PASSWORD));
}

function sign(ttlMs = 12 * 3600 * 1000) {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + ttlMs })).toString("base64url");
  const mac = crypto.createHmac("sha256", key()).update(payload).digest("base64url");
  return payload + "." + mac;
}

function verify(token) {
  if (typeof token !== "string") return false;
  const [payload, mac] = token.split(".");
  if (!payload || !mac) return false;
  const want = Buffer.from(crypto.createHmac("sha256", key()).update(payload).digest("base64url"));
  const got = Buffer.from(mac);
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return false;
  try { return JSON.parse(Buffer.from(payload, "base64url").toString()).exp > Date.now(); } catch { return false; }
}

const bearer = (req) => {
  const h = req.headers["authorization"] || "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
};

function send(res, code, obj) {
  res.statusCode = code;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(obj));
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let n = 0;
    req.on("data", (c) => {
      n += c.length;
      if (n > limit) { reject(Object.assign(new Error("Request too large"), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

// very small per-instance brute-force guard
const fails = new Map();
function throttled(ip) {
  const f = fails.get(ip);
  return !!f && f.n >= 8 && Date.now() < f.until;
}
function noteFail(ip) {
  const f = fails.get(ip) && Date.now() < fails.get(ip).until ? fails.get(ip) : { n: 0, until: Date.now() + 10 * 60 * 1000 };
  f.n++; fails.set(ip, f);
}
const clientIp = (req) => String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";

/** Returns true if the request is allowed; otherwise already answered. */
function requireAuth(req, res) {
  if (!configured()) {
    send(res, 503, { error: "Admin is not configured. Set ADMIN_PASSWORD (10+ characters) and GITHUB_TOKEN in Vercel → Settings → Environment Variables, then redeploy." });
    return false;
  }
  if (!verify(bearer(req))) { send(res, 401, { error: "login required" }); return false; }
  return true;
}

const MAGIC = {
  ".jpg": (b) => b[0] === 0xff && b[1] === 0xd8,
  ".jpeg": (b) => b[0] === 0xff && b[1] === 0xd8,
  ".png": (b) => b.slice(0, 4).toString("latin1") === "\x89PNG",
  ".gif": (b) => b.slice(0, 4).toString("latin1") === "GIF8",
  ".webp": (b) => b.slice(0, 4).toString("latin1") === "RIFF" && b.slice(8, 12).toString("latin1") === "WEBP",
};

module.exports = { configured, passwordOk, sign, verify, bearer, send, readBody, throttled, noteFail, clientIp, requireAuth, MAGIC };
