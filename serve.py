#!/usr/bin/env python3
"""Serve Delivenue Keeper. Only the app files are exposed."""
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
FILES = {
    "/": "index.html",
    "/index.html": "index.html",
    "/sw.js": "sw.js",
    "/manifest.webmanifest": "manifest.webmanifest",
    "/icon-192.png": "icon-192.png",
    "/icon-512.png": "icon-512.png",
    "/apple-touch-icon.png": "apple-touch-icon.png",
    "/favicon-32.png": "favicon-32.png",
    "/favicon-16.png": "favicon-16.png",
    "/sns_scooters.json": "sns_scooters.json",
    "/privacy-public.html": "privacy-public.html",
    "/favicon.ico": "favicon-32.png",
}
TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".json": "application/json; charset=utf-8",
    ".ico": "image/png",
}


class Handler(BaseHTTPRequestHandler):
    def do_HEAD(self):
        self._send(head_only=True)

    def do_GET(self):
        self._send(head_only=False)

    def _send(self, head_only):
        path = self.path.split("?", 1)[0].split("#", 1)[0]
        if path.startswith("/icons/") and ".." not in path:
            name = path.lstrip("/")
            full = os.path.join(ROOT, name)
            if not os.path.isfile(full):
                body = "Not found".encode()
                self.send_response(404)
                self.send_header("Content-Type", "text/plain; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                if not head_only:
                    self.wfile.write(body)
                return
            with open(full, "rb") as handle:
                data = handle.read()
            ext = os.path.splitext(name)[1]
            self.send_response(200)
            self.send_header("Content-Type", TYPES.get(ext, "application/octet-stream"))
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            if not head_only:
                self.wfile.write(data)
            return
        name = FILES.get(path)
        if not name:
            body = "Not found".encode()
            self.send_response(404)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if not head_only:
                self.wfile.write(body)
            return
        full = os.path.join(ROOT, name)
        with open(full, "rb") as handle:
            data = handle.read()
        ext = os.path.splitext(name)[1]
        if path == "/favicon.ico":
            ext = ".ico"
        self.send_response(200)
        self.send_header("Content-Type", TYPES[ext])
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        if not head_only:
            self.wfile.write(data)

    def log_message(self, fmt, *args):
        print("%s - %s" % (self.address_string(), fmt % args), flush=True)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8741"))
    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    print(f"serving http://127.0.0.1:{port}/", flush=True)
    server.serve_forever()
