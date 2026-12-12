# Md. Zillur Rahman — Portfolio

Static site (no build step). All text lives in `content.json`. A private admin panel edits it, either on your computer or live on Vercel.

## Live admin (Vercel)

1. Vercel → Project → Settings → Environment Variables (Production), then redeploy:

   | Name | Value |
   |---|---|
   | `ADMIN_PASSWORD` | 10+ characters, long and unique |
   | `SESSION_SECRET` | 32+ random characters (e.g. `openssl rand -base64 48`). Changing it logs everyone out |
   | `GITHUB_TOKEN` | Fine-grained token → only this repo → **Contents: Read and write** |
   | `GITHUB_REPO` | `Zillurhmn/zillur-portfolio` |
   | `GITHUB_BRANCH` | `main` |

2. Open `https://<your-site>/admin/`, log in, edit, **Save**.
   Save commits `content.json` to `main`; Vercel redeploys and the site updates in about a minute.
   Image uploads are committed to `assets/uploads/` the same way.

Notes
- Sessions last 12 h (HttpOnly cookie). **Log out** clears it.
- If content changed elsewhere since you opened the admin, Save is refused instead of overwriting — reload and re-apply.
- Because the admin commits to `main`, run `git pull` before editing locally.
- Saves are validated against the content structure before they are committed.

## Local admin (no login, your computer only)

```bash
python3 server.py
```
Open http://localhost:8000/admin/ → edit → **Save**, then `git add . && git commit && git push` to publish. Ctrl+C to stop.

## Layout
`index.html`, `style.css`, `script.js`, `content.json`, `assets/` — public site ·
`admin/` — admin UI · `api/` + `lib/` — Vercel functions (login, content, upload, logout) · `server.py` — local admin server.
