const { requireAuth, send, readBody } = require("../lib/auth");
const gh = require("../lib/github");

module.exports = async (req, res) => {
  try {
    if (!requireAuth(req, res)) return;
    if (req.method === "GET") {
      const f = await gh.getFile("content.json");
      if (!f) return send(res, 404, { error: "content.json not found in repo" });
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      return res.end(f.buf);
    }
    if (req.method === "POST") {
      const raw = await readBody(req, 1024 * 1024);
      let data;
      try { data = JSON.parse(raw.toString()); } catch { return send(res, 400, { error: "invalid JSON" }); }
      if (!data || typeof data !== "object" || Array.isArray(data)) return send(res, 400, { error: "invalid content" });
      await gh.putFile("content.json", Buffer.from(JSON.stringify(data, null, 2) + "\n"), "Update content via admin");
      return send(res, 200, { ok: true, mode: "github" });
    }
    return send(res, 405, { error: "method not allowed" });
  } catch (e) {
    return send(res, e.status || 500, { error: e.message });
  }
};
module.exports.config = { api: { bodyParser: false } };
