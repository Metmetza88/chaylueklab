"""Package ONLY the clean dist-store build. No runtime data or network access."""
import argparse
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import stat
import sys
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT_FILES = {
    "Start.cmd", "Stop.cmd", "Backup.cmd", "Check-backup.cmd",
    "configure.cjs", "archive.cjs", "init.sh", "compose.yml",
    "backup.sh", "dump.sh", "restore-check.sh", "start.sh",
    "START-HERE-TH.txt", "schema.sql", "app/server.cjs",
    "app/public/index.html", "app/public/manifest.webmanifest",
    "app/public/sw.js", "app/public/icon.png", "app/public/large.png",
}
DIRECTORIES = {"app", "app/public", "app/public/assets"}
ASSET = re.compile(
    r"app/public/assets/[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:js|css|woff2|png)"
)
GUIDE = "WINDOWS-ACCEPTANCE-TH.md"
ZIP_NAME = "EXPRESS-Store.zip"
MAX_FILE = 64 * 1024 * 1024
MAX_TOTAL = 128 * 1024 * 1024
# Heuristics, not a proof that arbitrary embedded data is safe.
TOKEN_PATTERNS = {
    "Sandbox token": rb"(?<![A-Za-z0-9])dv[A-Za-z0-9_-]{48,}",
    "private key": rb"-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----",
    "GitHub token": rb"(?<![A-Za-z0-9])(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})",
    "JWT": rb"eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}",
    "Supabase secret": rb"sb_secret_[A-Za-z0-9_-]{12,}",
    "AWS access key": rb"(?<![A-Z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Z0-9])",
    "credentialed URL": rb"(?:postgres(?:ql)?|https?|mysql|redis)://[^\s:@/\x22\x27<>]+:[^\s@/\x22\x27<>{}$]+@[^\s/\x22\x27<>]+",
}
APP_KEYS = (
    r"PG_ROOT|PG_APP|PG_AUTH|AUTH_SIGNING|ACTIVATION|ARCHIVE_KEY|"
    r"POSTGRES_PASSWORD|GOTRUE_JWT_SECRET|DATABASE_URL|"
    r"SUPABASE_(?:SERVICE_ROLE_KEY|SECRET_KEY|PUBLISHABLE_KEY|ANON_KEY)|"
    r"VITE_SUPABASE_(?:SERVICE_ROLE_KEY|SECRET_KEY|PUBLISHABLE_KEY|ANON_KEY)|"
    r"SHIPPOP_(?:SANDBOX_)?(?:API_KEY|EMAIL)|EXPRESS_LINE_SECRET|LINE_CHANNEL_SECRET"
)
ENV_LITERAL = re.compile(
    rf"(?m)^\s*(?:export\s+)?({APP_KEYS})\s*[:=]\s*([^\r\n#]+)"
)
QUOTED_LITERAL = re.compile(
    rf"""(?<![\w.])["']?({APP_KEYS})["']?\s*[:=]\s*(["'])([^"'\r\n]+)\2"""
)
COMPOSE_PLACEHOLDER = re.compile(r"\$\{[A-Z_][A-Z0-9_]*:\?\}")


class Rejected(ValueError):
    """Messages intentionally omit suspicious content/filenames."""


def fail(reason):
    raise Rejected(reason)


def check_literal(key, value):
    value = value.strip().strip("\"'")
    if not value or value == "store-local" and key.endswith("PUBLISHABLE_KEY"):
        return
    # Compose's runtime placeholders, including the local DB URL.
    if COMPOSE_PLACEHOLDER.fullmatch(value):
        return
    if key == "DATABASE_URL" and value == "postgres://express_api:${PG_APP:?}@localhost/postgres":
        return
    fail("literal application credential")


def inspect_bytes(name, data):
    if not data:
        fail("empty package file")
    if name.endswith(".png") and not data.startswith(b"\x89PNG\r\n\x1a\n"):
        fail("invalid PNG")
    if name.endswith(".woff2") and not data.startswith(b"wOF2"):
        fail("invalid WOFF2")
    for label, pattern in TOKEN_PATTERNS.items():
        if re.search(pattern, data):
            fail("suspected " + label)
    if name.endswith((".png", ".woff2")):
        return
    try:
        source = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        fail("invalid text encoding")
    # Avoid false positives for source code referring to process.env or JS identifiers:
    # unquoted assignments are only inspected in declarative config files.
    if name.endswith((".yml", ".yaml", ".env")):
        for match in ENV_LITERAL.finditer(source):
            check_literal(*match.groups())
    for match in QUOTED_LITERAL.finditer(source):
        check_literal(match[1], match[3])
    if name == "schema.sql":
        # A migration may define functions, but must not ship SQL dump data.
        if re.search(r"(?im)^\s*(?:COPY\s+.*FROM\s+stdin\b|INSERT\s+INTO\s+(?:auth\.users|express\.(?:branches|members|audit))\b)", source):
            fail("possible database data in schema")


def load_source(source):
    if source.is_symlink() or not source.is_dir():
        fail("source must be a real directory")
    files = {}
    total = 0
    seen = set()
    for item in sorted(source.rglob("*")):
        name = item.relative_to(source).as_posix()
        mode = item.lstat().st_mode
        if name.casefold() in seen:
            fail("case-insensitive path collision")
        seen.add(name.casefold())
        if stat.S_ISDIR(mode):
            if name not in DIRECTORIES:
                fail("unexpected directory (runtime data is forbidden)")
            continue
        if not stat.S_ISREG(mode):
            fail("symlink or non-regular file")
        if name not in ROOT_FILES and not ASSET.fullmatch(name):
            fail("unexpected file (only installer allowlist is permitted)")
        base = item.name.split(".", 1)[0].upper()
        if re.fullmatch(r"CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9]", base):
            fail("Windows-reserved filename")
        if item.stat().st_size > MAX_FILE:
            fail("oversized package file")
        data = item.read_bytes()
        total += len(data)
        if total > MAX_TOTAL:
            fail("oversized package")
        inspect_bytes(name, data)
        files[name] = data
    missing = ROOT_FILES - files.keys()
    if missing:
        fail("missing required files: " + ", ".join(sorted(missing)))
    check_frontend(files)
    # Local-only configuration remains opt-in via the existing installer.
    compose = files["compose.yml"].decode("utf-8")
    if (len(re.findall(r"(?m)^\s*ports\s*:", compose)) != 1
            or not re.search(r'(?m)^\s*ports:\s*\["127\.0\.0\.1:4290:4290"\]\s*$', compose)
            or re.search(r"(?m)^\s*network_mode:\s*[\'\"]?host", compose)):
        fail("expected loopback-only port mapping")
    if not re.search(r"(?m)^\s*SUPABASE_URL:\s*http://127\.0\.0\.1:4290\s*$", compose):
        fail("expected local Supabase endpoint")
    if re.search(r"(?m)^\s*(?:SHIPPOP_\w+|VERCEL_ENV|EXPRESS_LINE_SECRET)\s*:", compose):
        fail("external service settings in store compose")
    return files


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.scripts = []
        self.styles = []
        self.local = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "script" and values.get("src"):
            self.scripts.append(values["src"])
            self.local.append(values["src"])
        elif tag == "link" and values.get("href"):
            href = values["href"]
            if values.get("rel") == "stylesheet":
                self.styles.append(href)
            self.local.append(href)


def require_public(files, url):
    if not isinstance(url, str) or not url.startswith("/") or "app/public" + url not in files:
        fail("missing or nonlocal frontend reference")


def check_frontend(files):
    parser = Links()
    parser.feed(files["app/public/index.html"].decode("utf-8"))
    if not parser.scripts or not parser.styles:
        fail("missing built JavaScript or CSS entry")
    for url in parser.local:
        require_public(files, url)
    if not all(url.endswith(".js") for url in parser.scripts) or not all(
        url.endswith(".css") for url in parser.styles
    ):
        fail("invalid frontend entry extension")
    try:
        manifest = json.loads(files["app/public/manifest.webmanifest"])
        icons = manifest["icons"]
        if not icons:
            fail("missing manifest icons")
        for icon in icons:
            require_public(files, icon["src"])
    except (KeyError, TypeError, json.JSONDecodeError):
        fail("invalid manifest")
    # Vite emits local font/image URLs in the bundled CSS.
    for name, data in files.items():
        if name.endswith(".css"):
            for url in re.findall(r"""url\(\s*["']?(/assets/[^\s"'()]+)""", data.decode("utf-8")):
                require_public(files, url)


def write_archive(target, files):
    with ZipFile(target, "x", compression=ZIP_DEFLATED, compresslevel=6) as archive:
        for name, data in sorted(files.items()):
            # Fixed ZIP timestamps and portable forward-slash paths.
            info = ZipInfo(name, date_time=(2020, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = (stat.S_IFREG | 0o644) << 16
            archive.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=6)
    with ZipFile(target) as archive:
        if archive.testzip() is not None or sorted(archive.namelist()) != sorted(files):
            fail("ZIP integrity/member verification failed")
        for name, data in files.items():
            if archive.read(name) != data:
                fail("ZIP content verification failed")


def package(source, output, commit, guide):
    if not re.fullmatch(r"[a-f0-9]{40}", commit):
        fail("expected full checkout commit SHA")
    if output.exists() or output.is_symlink():
        fail("output must not already exist")
    files = load_source(source)
    guide_data = guide.read_bytes()
    inspect_bytes(GUIDE, guide_data)
    files[GUIDE] = guide_data
    files["BUILD-INFO.json"] = (json.dumps({
        "checkout_commit": commit, "purpose": "offline-store-pilot",
        "production": False, "windows_tested": False,
    }, indent=2) + "\n").encode("utf-8")
    output.parent.mkdir(parents=True, exist_ok=True)
    # Never leave a partially checked upload directory.
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        staging = Path(tmp) / "artifact"
        staging.mkdir()
        target = staging / ZIP_NAME
        write_archive(target, files)
        digest = hashlib.sha256(target.read_bytes()).hexdigest()
        (staging / (ZIP_NAME + ".sha256")).write_text(
            f"{digest}  {ZIP_NAME}\n", encoding="ascii", newline="\n"
        )
        (staging / GUIDE).write_bytes(guide_data)
        staging.rename(output)
    print(f"PASS: verified {len(files)} files, ZIP and SHA-256 ready")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--commit", required=True)
    args = parser.parse_args()
    try:
        package(args.source, args.output, args.commit, Path(__file__).with_name(GUIDE))
    except (Rejected, OSError) as error:
        # Do not dump secret values or untrusted path names to Actions logs.
        print("Package refused: " + (str(error) if isinstance(error, Rejected) else "filesystem error"), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
