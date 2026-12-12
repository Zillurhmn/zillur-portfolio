const { configured, notConfiguredMsg, passwordOk, sign, setSession, send, readBody, throttled, noteFail, clearFails, clientIp, sameOriginWrite } = require("../lib/auth");

module.exports = async (req, res) => {
  try {
    if (req.method !== "POST") return send(res, 405, { error: "POST only" });
    if (!configured()) return send(res, 503, { error: notConfiguredMsg() });
    if (!sameOriginWrite(req)) return send(res, 403, { error: "forbidden" });
    const ip = clientIp(req);
    if (throttled(ip)) return send(res, 429, { error: "Too many attempts. Try again in 10 minutes." });
    let pw = "";
    try { pw = String(JSON.parse((await readBody(req, 4096)).toString()).password ?? ""); } catch {}
    if (!passwordOk(pw)) {
      noteFail(ip);
      await new Promise((r) => setTimeout(r, 800));
      return send(res, 401, { error: "Wrong password" });
    }
    clearFails(ip);
    setSession(res, sign());
    return send(res, 200, { ok: true });
  } catch (e) {
    return send(res, e.status || 500, { error: e.status ? e.message : "Server error" });
  }
};
module.exports.config = { api: { bodyParser: false } };
