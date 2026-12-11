# Md. Zillur Rahman — Portfolio

Static portfolio site. All text lives in `content.json`; the site renders from it.

## Run locally (with admin panel)

```bash
python3 server.py
```

- Site:  http://localhost:8000
- Admin: http://localhost:8000/admin/  (edit text, projects, skills, photos → **Save**)

No packages needed, only Python 3. The server listens on your computer only.
Every save keeps a backup in `.backups/` (not committed).

## Publish

```bash
git add .
git commit -m "Update content"
git push
```

Hosted on GitHub Pages the site is read-only; the admin panel only works locally.
