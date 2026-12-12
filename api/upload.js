const path = require("path");
const { requireAuth, send, readBody, MAGIC } = require("../lib/auth");
const gh = require("../lib/github");

const MAX = 4 * 1024 * 1024; // Vercel request limit is ~4.5 MB

module.exports = async (req, res) => {
  try {
    if (req.method !== "POST") return send(res, 405, { error: "POST only" });
    if (!requireAuth(req, res, { write: true })) return;
    const name = new URL(req.url, "http://x").searchParams.get("name") || "image";
    const ext = path.extname(name).toLowerCase();
    if (!MAGIC[ext]) return send(res, 400, { error: "Only jpg, png, webp, gif allowed" });
    const buf = await readBody(req, MAX);
    if (!buf.length) return send(res, 400, { error: "Empty file" });
    if (!MAGIC[ext](buf)) return send(res, 400, { error: "File content does not match its type" });
    const base = path.basename(name, path.extname(name)).replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "image";
    const rel = `assets/uploads/${Math.floor(Date.now() / 1000)}-${base}${ext}`;
    await gh.putFile(rel, buf, "Upload image via admin");
    return send(res, 200, { path: rel });
  } catch (e) {
    return send(res, e.status || 500, { error: e.status === 413 ? "Image too large (max 4 MB — resize it first)" : e.status ? e.message : "Server error" });
  }
};
module.exports.config = { api: { bodyParser: false } };
