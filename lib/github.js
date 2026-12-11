// Tiny GitHub Contents API client: reads/writes files in the portfolio repo.
function cfg() {
  const repo = process.env.GITHUB_REPO ||
    (process.env.VERCEL_GIT_REPO_OWNER && process.env.VERCEL_GIT_REPO_SLUG
      ? `${process.env.VERCEL_GIT_REPO_OWNER}/${process.env.VERCEL_GIT_REPO_SLUG}` : "");
  const branch = process.env.GITHUB_BRANCH || process.env.VERCEL_GIT_COMMIT_REF || "main";
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
    throw Object.assign(new Error("GITHUB_REPO is not set (e.g. Zillurhmn/zillur-portfolio)"), { status: 503 });
  }
  return { repo, branch, token: process.env.GITHUB_TOKEN };
}

async function call(path, { method = "GET", query = "", body } = {}) {
  const { repo, token } = cfg();
  const r = await fetch(`https://api.github.com/repos/${repo}/contents/${path}${query}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "portfolio-admin",
      "Content-Type": "application/json",
    },
    body,
  });
  const text = await r.text();
  let json = {};
  try { json = JSON.parse(text); } catch {}
  return { status: r.status, json };
}

function fail(r) {
  const hint = r.status === 401 || r.status === 403 || r.status === 404
    ? " (check GITHUB_TOKEN: it needs Contents → Read and write on this repo)" : "";
  return Object.assign(new Error(`GitHub ${r.status}: ${r.json.message || "error"}${hint}`), { status: 502 });
}

async function getFile(path) {
  const { branch } = cfg();
  const r = await call(path, { query: `?ref=${encodeURIComponent(branch)}` });
  if (r.status === 404) return null;
  if (r.status !== 200) throw fail(r);
  return { sha: r.json.sha, buf: Buffer.from(r.json.content || "", "base64") };
}

async function putFile(path, buf, message) {
  const { branch } = cfg();
  const existing = await getFile(path);
  const body = JSON.stringify({ message, content: buf.toString("base64"), branch, ...(existing ? { sha: existing.sha } : {}) });
  const r = await call(path, { method: "PUT", body });
  if (r.status !== 200 && r.status !== 201) {
    if (r.status === 409 || r.status === 422) throw Object.assign(new Error("Save conflict — reload the admin page and try again."), { status: 409 });
    throw fail(r);
  }
  return r.json;
}

module.exports = { getFile, putFile };
