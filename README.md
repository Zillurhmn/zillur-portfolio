# Md. Zillur Rahman — Portfolio

Static site. All text lives in `content.json`. The admin panel runs only on your own computer.

## Edit content (local)

```bash
python3 server.py
```
Open http://localhost:8000/admin/ → edit → **Save**. Press Ctrl+C to stop.

## Publish

```bash
git add .
git commit -m "Update content"
git push
```
Vercel redeploys automatically. `admin/`, `api/`, `lib/` and `server.py` are excluded from the live site by `.vercelignore`.
