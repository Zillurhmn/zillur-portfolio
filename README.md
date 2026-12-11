# Md. Zillur Rahman — Portfolio

Static site + admin panel. All text lives in `content.json`.

## Local

```bash
python3 server.py
```
Site: http://localhost:8000 · Admin: http://localhost:8000/admin/ (no login, your computer only)

## Live (Vercel)

1. Push this repo to GitHub, import it in Vercel (Framework: **Other**, no build).
2. Vercel → Settings → Environment Variables:
   - `ADMIN_PASSWORD` — 10+ characters, long and unique
   - `GITHUB_TOKEN` — fine-grained token, only this repo, **Contents: Read and write**
   - `GITHUB_BRANCH` — `main` (optional)
3. Redeploy. Then open `https://<your-site>/admin/`, log in, edit, **Save**.
   Save commits `content.json` to GitHub and Vercel redeploys (~1 min).

Admin API: `api/login.js`, `api/content.js`, `api/upload.js` (helpers in `lib/`).
