#!/usr/bin/env python3
"""Local dev server + admin API for the portfolio.

    python3 server.py          # then open http://localhost:8000  and  /admin/

Only listens on 127.0.0.1 (your own computer). No packages to install.
"""
import json, os, re, sys, time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

ROOT = os.path.dirname(os.path.abspath(__file__))
CONTENT = os.path.join(ROOT, "content.json")
BACKUPS = os.path.join(ROOT, ".backups")
UPLOADS = os.path.join(ROOT, "assets", "uploads")
HOST, PORT = "127.0.0.1", int(os.environ.get("PORT", "8000"))
MAX_UPLOAD = 8 * 1024 * 1024
MAX_JSON = 1024 * 1024
MAGIC = {
    ".jpg": lambda b: b.startswith(b"\xff\xd8"),
    ".jpeg": lambda b: b.startswith(b"\xff\xd8"),
    ".png": lambda b: b.startswith(b"\x89PNG"),
    ".gif": lambda b: b.startswith(b"GIF8"),
    ".webp": lambda b: b[:4] == b"RIFF" and b[8:12] == b"WEBP",
}
PRIVATE = {"server.py", "readme.md"}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write("  %s\n" % (fmt % args))

    # ---- helpers
    def _json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _host_ok(self):
        host = (self.headers.get("Host") or "").split(":")[0]
        return host in ("localhost", "127.0.0.1")

    def _write_ok(self):
        # blocks cross-site requests: needs our custom header + same-host Origin
        if not self._host_ok() or self.headers.get("X-Admin") != "1":
            return False
        origin = self.headers.get("Origin")
        if origin and urlparse(origin).hostname not in ("localhost", "127.0.0.1"):
            return False
        return True

    def _body(self, limit):
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > limit:
            return None
        return self.rfile.read(n)

    # ---- routes
    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/content":
            if not self._host_ok():
                return self._json(403, {"error": "forbidden"})
            with open(CONTENT, "rb") as f:
                body = f.read()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            return self.wfile.write(body)
        parts = [p for p in path.split("/") if p]
        if any(p.startswith(".") for p in parts) or (parts and parts[-1].lower() in PRIVATE) or "__pycache__" in parts:
            return self.send_error(404)
        if path == "/admin":
            self.send_response(301)
            self.send_header("Location", "/admin/")
            self.end_headers()
            return
        return super().do_GET()

    def do_POST(self):
        url = urlparse(self.path)
        if not self._write_ok():
            return self._json(403, {"error": "forbidden"})
        if url.path == "/api/content":
            raw = self._body(MAX_JSON)
            if raw is None:
                return self._json(400, {"error": "bad size"})
            try:
                data = json.loads(raw)
                assert isinstance(data, dict)
            except Exception:
                return self._json(400, {"error": "invalid JSON"})
            os.makedirs(BACKUPS, exist_ok=True)
            if os.path.exists(CONTENT):
                stamp = time.strftime("%Y%m%d-%H%M%S")
                with open(CONTENT, "rb") as src, open(os.path.join(BACKUPS, f"content-{stamp}.json"), "wb") as dst:
                    dst.write(src.read())
                old = sorted(os.listdir(BACKUPS))
                for name in old[:-30]:
                    os.remove(os.path.join(BACKUPS, name))
            tmp = CONTENT + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2, ensure_ascii=False)
                f.write("\n")
            os.replace(tmp, CONTENT)
            return self._json(200, {"ok": True})
        if url.path == "/api/upload":
            name = parse_qs(url.query).get("name", ["image"])[0]
            ext = os.path.splitext(name)[1].lower()
            if ext not in MAGIC:
                return self._json(400, {"error": "Only jpg, png, webp, gif allowed"})
            raw = self._body(MAX_UPLOAD)
            if raw is None:
                return self._json(400, {"error": "File missing or larger than 8 MB"})
            if not MAGIC[ext](raw):
                return self._json(400, {"error": "File content does not match its type"})
            base = re.sub(r"[^A-Za-z0-9_-]+", "-", os.path.splitext(os.path.basename(name))[0]).strip("-")[:40] or "image"
            fname = f"{int(time.time())}-{base}{ext}"
            os.makedirs(UPLOADS, exist_ok=True)
            with open(os.path.join(UPLOADS, fname), "wb") as f:
                f.write(raw)
            return self._json(200, {"path": f"assets/uploads/{fname}"})
        return self._json(404, {"error": "not found"})


if __name__ == "__main__":
    with ThreadingHTTPServer((HOST, PORT), Handler) as srv:
        print(f"\n  Site   → http://localhost:{PORT}\n  Admin  → http://localhost:{PORT}/admin/\n\n  Press Ctrl+C to stop.\n")
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            print("\n  Stopped.")
