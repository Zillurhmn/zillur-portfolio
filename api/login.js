const { configured, passwordOk, sign, send, readBody, throttled, noteFail, clientIp } = require("../lib/auth");

module.exports = async (req, res) => {
  try {
    if (req.method !== "POST") return send(res, 405, { error: "POST only" });
    if (!configured()) return send(res, 503, { error: "Admin is not configured. Set ADMIN_PASSWORD (10+ characters) and GITHUB_TOKEN in Vercel env vars, then redeploy." });
    const ip = clientIp(req);
    if (throttled(ip)) return send(res, 429, { error: "Too many attempts. Try again in 10 minutes." });
    let pw = "";
    try { pw = String(JSON.parse((await readBody(req, 4096)).toString()).password ?? ""); } catch {}
    if (!passwordOk(pw)) {
      noteFail(ip);
      await new Promise((r) => setTimeout(r, 800));
      return send(res, 401, { error: "Wrong password" });
    }
    return send(res, 200, { token: sign() });
  } catch (e) {
    return send(res, e.status || 500, { error: e.message });
  }
};
module.exports.config = { api: { bodyParser: false } };
