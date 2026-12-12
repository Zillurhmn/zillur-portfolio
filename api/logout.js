const { clearSession, send, sameOriginWrite } = require("../lib/auth");

// Clears the session cookie. (Sessions are stateless and expire after 12 h; to invalidate
// every session at once, change SESSION_SECRET in Vercel and redeploy.)
module.exports = async (req, res) => {
  if (req.method !== "POST") return send(res, 405, { error: "POST only" });
  if (!sameOriginWrite(req)) return send(res, 403, { error: "forbidden" });
  clearSession(res);
  return send(res, 200, { ok: true });
};
