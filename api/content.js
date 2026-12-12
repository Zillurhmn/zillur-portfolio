const { requireAuth, send, readBody } = require("../lib/auth");
const gh = require("../lib/github");
const { validateContent } = require("../lib/content-schema");

module.exports = async (req, res) => {
  try {
    if (req.method === "GET") {
      if (!requireAuth(req, res)) return;
      const f = await gh.getFile("content.json");
      if (!f) return send(res, 404, { error: "content.json not found in repo" });
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Content-Sha", f.sha); // admin sends this back on save to detect conflicts
      return res.end(f.buf);
    }
    if (req.method === "POST") {
      if (!requireAuth(req, res, { write: true })) return;
      const base = String(req.headers["x-base-sha"] || "");
      if (!/^[0-9a-f]{40}$/.test(base)) return send(res, 400, { error: "missing base version — reload the admin page" });
      const raw = await readBody(req, 1024 * 1024);
      let data;
      try { data = JSON.parse(raw.toString()); } catch { return send(res, 400, { error: "invalid JSON" }); }
      const errs = validateContent(data);
      if (errs.length) return send(res, 400, { error: "Content not saved: " + errs.join("; ") });
      const out = await gh.putFile("content.json", Buffer.from(JSON.stringify(data, null, 2) + "\n"), "Update content via admin", base);
      return send(res, 200, { ok: true, mode: "github", sha: out.sha });
    }
    return send(res, 405, { error: "method not allowed" });
  } catch (e) {
    return send(res, e.status || 500, { error: e.status ? e.message : "Server error" });
  }
};
module.exports.config = { api: { bodyParser: false } };
