#!/usr/bin/env python3
"""Serves the game's own files to this Mac only; Tailscale shares it with the owner's devices."""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8452
FILES = {"/", "/index.html", "/core.js", "/art.js", "/levels.js", "/dragon.js", "/game.js", "/icon.png"}


class Handler(SimpleHTTPRequestHandler):
    def send_head(self):
        if self.path.split("?")[0] not in FILES:
            self.send_error(404)
            return None
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def log_message(self, *a):
        pass  # no request log to grow


ThreadingHTTPServer(("127.0.0.1", PORT), partial(Handler, directory=str(Path(__file__).resolve().parent))).serve_forever()
