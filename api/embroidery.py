"""Isolated Vercel Python Function; no auth/payment/main-site dependencies."""
from http.server import BaseHTTPRequestHandler
import json
import logging
import re
from urllib.parse import quote, urlsplit
from embroidery.engine import CAPABILITIES, MAX_REQUEST_BYTES, dst_download, handle_payload


class handler(BaseHTTPRequestHandler):
    def respond(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")
        if len(body) > 4_000_000:
            status, body = 422, b'{"error":"Design response too large; simplify image"}'
        self.respond_bytes(status, body, "application/json; charset=utf-8")

    def respond_bytes(self, status, body, content_type, disposition=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        if disposition:
            self.send_header("Content-Disposition", disposition)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self.respond(200, {"service": "WORAMET Embroidery", "status": "experimental", "capabilities": CAPABILITIES,
                           "max_image_bytes": 2_500_000, "storage": "browser_local_only"})

    def do_POST(self):
        download = urlsplit(self.path).query == "download=dst"
        expected = "text/plain" if download else "application/json"
        if self.headers.get("Content-Type", "").split(";")[0].strip() != expected:
            self.respond(415, {"error": f"รองรับเฉพาะ {expected}"})
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= MAX_REQUEST_BYTES:
                self.respond(413, {"error": "คำขอใหญ่เกินไป (สูงสุด 3.6 MB)"})
                return
            body = self.rfile.read(size)
            if download:
                if not body.startswith(b"export=") or not body.endswith(b"\r\n"):
                    raise ValueError("ข้อมูลส่งออก DST ไม่ถูกต้อง")
                payload = json.loads(body[len(b"export="):-2])
                name = str(payload.get("filename", ""))[:100]
                name = re.sub(r'[\x00-\x1f\x7f<>:"/\\|?*]', "_", name).strip(". ")
                name = name or "woramet"
                if re.match(r"^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)", name, re.I):
                    name = f"woramet-{name}"
                fallback = re.sub(r"[^a-zA-Z0-9._ -]", "_", name).strip("_. ") or "woramet"
                disposition = f'attachment; filename="{fallback}.dst"; filename*=UTF-8\'\'{quote(name, safe="")}.dst'
                self.respond_bytes(200, dst_download(payload["design"]), "application/octet-stream", disposition)
                return
            payload = json.loads(body)
            self.respond(200, handle_payload(payload))
        except (ValueError, KeyError, TypeError, AttributeError, OverflowError) as exc:
            self.respond(400, {"error": str(exc)[:240]})
        except Exception:
            logging.exception("Embroidery conversion failed")
            self.respond(500, {"error": "สร้างลายไม่ได้ กรุณาลดความซับซ้อนของภาพ"})
