"""Synthetic fixtures only. Run with Python's standard library unittest."""
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile

import package_store as pkg


class PackageTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.source = self.root / "dist-store"
        self.output = self.root / "artifact"
        self.guide = self.root / "guide.md"
        self.guide.write_text("Synthetic QA guidance", encoding="utf-8")
        for name in pkg.ROOT_FILES:
            self.write(name, b"fixture\n")
        self.write("compose.yml", b'    ports: ["127.0.0.1:4290:4290"]\n    environment:\n      PG_ROOT: ${PG_ROOT:?}\n      DATABASE_URL: postgres://express_api:${PG_APP:?}@localhost/postgres\n      SUPABASE_PUBLISHABLE_KEY: store-local\n      SUPABASE_URL: http://127.0.0.1:4290\n')
        self.write("app/public/index.html", b'<link rel="manifest" href="/manifest.webmanifest"><link rel="stylesheet" href="/assets/main.css"><script src="/assets/main.js"></script>')
        self.write("app/public/manifest.webmanifest", b'{"icons":[{"src":"/icon.png"},{"src":"/large.png"}]}')
        self.write("app/public/icon.png", b"\x89PNG\r\n\x1a\nfixture")
        self.write("app/public/large.png", b"\x89PNG\r\n\x1a\nfixture")
        self.write("app/public/assets/main.js", b"const x = 'store-local';")
        self.write("app/public/assets/main.css", b"body { font-family: sans-serif; }")

    def write(self, name, data):
        path = self.source / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    def build(self):
        pkg.package(self.source, self.output, "a" * 40, self.guide)

    def reject(self, pattern):
        with self.assertRaisesRegex(pkg.Rejected, pattern):
            self.build()
        self.assertFalse(self.output.exists())

    def test_valid_zip_and_checksum(self):
        self.build()
        target = self.output / pkg.ZIP_NAME
        digest = hashlib.sha256(target.read_bytes()).hexdigest()
        self.assertEqual((self.output / (pkg.ZIP_NAME + ".sha256")).read_text(),
                         f"{digest}  {pkg.ZIP_NAME}\n")
        with ZipFile(target) as archive:
            self.assertIsNone(archive.testzip())
            self.assertEqual(set(archive.namelist()), pkg.ROOT_FILES |
                             {"app/public/assets/main.js", "app/public/assets/main.css",
                              pkg.GUIDE, "BUILD-INFO.json"})
            self.assertEqual(json.loads(archive.read("BUILD-INFO.json"))["checkout_commit"], "a" * 40)
        self.assertEqual((self.output / pkg.GUIDE).read_bytes(), self.guide.read_bytes())

    def test_reject_embedded_dev_token(self):
        self.write("app/server.cjs", b"const fixture = 'dv" + b"a" * 90 + b"'")
        self.reject("Sandbox token")

    def test_missing_launcher(self):
        (self.source / "Start.cmd").unlink()
        self.reject("missing required")

    def test_missing_entry_asset(self):
        (self.source / "app/public/assets/main.js").unlink()
        self.reject("frontend reference")

    def test_missing_css_dependency(self):
        self.write("app/public/assets/main.css", b'@font-face {src:url(/assets/font.woff2)}')
        self.reject("frontend reference")

    def test_private_directory(self):
        self.write("private/store.env", b"synthetic")
        self.reject("unexpected directory")

    def test_dotenv(self):
        self.write(".env", b"synthetic")
        self.reject("unexpected file")

    def test_backup(self):
        self.write("backups/test.clbackup", b"fake backup")
        self.reject("unexpected directory")

    def test_database_file(self):
        self.write("app/public/customers.sqlite", b"fake")
        self.reject("unexpected file")

    def test_symlink(self):
        (self.source / "Start.cmd").unlink()
        (self.source / "Start.cmd").symlink_to(self.guide)
        self.reject("symlink")

    def test_symlink_directory(self):
        (self.source / "unexpected").symlink_to(self.root, target_is_directory=True)
        self.reject("symlink")

    def test_literal_compose_key(self):
        path = self.source / "compose.yml"
        path.write_bytes(path.read_bytes() + b"      ARCHIVE_KEY: synthetic-credential\n")
        self.reject("literal application credential")

    def test_embedded_jwt(self):
        self.write("app/server.cjs", b"const secret='eyJ" + b"A"*20 + b"." + b"B"*20 + b"." + b"C"*20 + b"';")
        self.reject("suspected JWT")

    def test_embedded_provider_credential(self):
        self.write("app/server.cjs", b'const x = {SHIPPOP_SANDBOX_API_KEY:"fixture-secret"};')
        self.reject("literal application credential")

    def test_private_key(self):
        self.write("app/public/assets/main.js", b"-----BEGIN PRIVATE KEY-----")
        self.reject("private key")

    def test_credentialed_url(self):
        self.write("app/server.cjs", b'const x = "postgres://fixture:synthetic@server.invalid/db";')
        self.reject("credentialed URL")

    def test_dump(self):
        self.write("schema.sql", b"COPY express.branches FROM stdin;\nsynthetic\n")
        self.reject("database data")

    def test_wrong_port(self):
        self.write("compose.yml", b'ports: ["0.0.0.0:4290:4290"]\n')
        self.reject("loopback")

    def test_external_config(self):
        path = self.source / "compose.yml"
        path.write_bytes(path.read_bytes() + b"      SHIPPOP_ALLOW_SANDBOX_WRITES: 1\n")
        self.reject("external service")

    def test_case_collision(self):
        self.write("app/public/assets/MAIN.js", b"synthetic")
        self.reject("case-insensitive")

    def test_windows_reserved_name(self):
        self.write("app/public/assets/CON.js", b"synthetic")
        self.reject("Windows-reserved")

    def test_extra_port(self):
        path = self.source / "compose.yml"
        path.write_bytes(path.read_bytes() + b'    ports: ["0.0.0.0:9999:9999"]\n')
        self.reject("loopback")

    def test_empty_file(self):
        self.write("Start.cmd", b"")
        self.reject("empty")

    def test_invalid_png(self):
        self.write("app/public/icon.png", b"not PNG")
        self.reject("invalid PNG")

    def test_existing_output_refused(self):
        self.output.mkdir()
        with self.assertRaisesRegex(pkg.Rejected, "already exist"):
            self.build()
        self.assertEqual(list(self.output.iterdir()), [])


if __name__ == "__main__":
    unittest.main()
