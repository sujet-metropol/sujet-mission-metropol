"""Serve the site on loopback. Keep the private TicketCode draft outside docs/."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
DRAFT_FILE = ROOT / ".ticketcode-preview"
DRAFT = DRAFT_FILE.read_text().strip() if DRAFT_FILE.exists() else ""
if DRAFT and not re.fullmatch(r"[a-z0-9]{20,40}", DRAFT):
    raise SystemExit("Expected a TicketCode event ID in .ticketcode-preview")


class Preview(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / "docs"), **kwargs)

    def do_GET(self):
        if DRAFT and urlsplit(self.path).path == "/tickets/event.js":
            content = f"window.sujetEvent = {{ draft: {json.dumps(DRAFT)} }};\n".encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/javascript; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(content)))
            self.end_headers()
            self.wfile.write(content)
            return
        super().do_GET()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 4173), Preview) as server:
        print("http://127.0.0.1:4173/" + ("tickets/" if DRAFT else ""), flush=True)
        server.serve_forever()
