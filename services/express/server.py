#!/usr/bin/env python3
"""chaylueklab EXPRESS application and SQLite data store."""

import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import sqlite3
import sys
import threading
import time
from collections import OrderedDict
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from decimal import Decimal, InvalidOperation
from http import HTTPStatus
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
from uuid import uuid4
from zoneinfo import ZoneInfo


BASE_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = BASE_DIR / "public"
DEMO = os.environ.get("EXPRESS_DEMO") == "1"
DEFAULT_DB = "express-demo.sqlite3" if DEMO else "express.sqlite3"
DB_PATH = Path(os.environ.get("EXPRESS_DB", BASE_DIR / "data" / DEFAULT_DB)).resolve()
SESSION_COOKIE = "express_session"
SESSION_SECONDS = 12 * 60 * 60
BANGKOK = ZoneInfo("Asia/Bangkok")
MAX_MONEY = 100_000_000
PACKAGES = [
    {
        "id": "software",
        "name": "ระบบอย่างเดียว",
        "description": "ระบบหน้าร้านและหลังบ้านสำหรับร้านที่พร้อมเปิดเอง",
        "fee": 490_000 if DEMO else 0,
    },
    {
        "id": "franchise",
        "name": "ชุดแฟรนไชส์",
        "description": "ระบบพร้อมชุดเปิดร้านและการดูแลจากสำนักงานใหญ่",
        "fee": 1_490_000 if DEMO else 0,
    },
]
STATUS_TRANSITIONS = {
    "received": {"handed", "cancelled"},
    "handed": {"delivered", "cancelled"},
    "delivered": set(),
    "cancelled": set(),
}
USER_PATTERN = re.compile(r"[A-Za-z0-9._-]{3,40}")
BAD_LOGINS = OrderedDict()
BAD_LOGIN_LOCK = threading.Lock()

SCHEMA = """
CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    system_bp INTEGER NOT NULL CHECK (system_bp BETWEEN 0 AND 10000),
    referral_bp INTEGER NOT NULL CHECK (referral_bp BETWEEN 0 AND 10000),
    demo INTEGER NOT NULL CHECK (demo IN (0, 1))
);
CREATE TABLE IF NOT EXISTS stores (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    province TEXT NOT NULL,
    owner TEXT NOT NULL,
    username TEXT NOT NULL COLLATE NOCASE UNIQUE,
    package_id TEXT NOT NULL CHECK (package_id IN ('software', 'franchise')),
    fee INTEGER NOT NULL CHECK (fee >= 0),
    referrer_id TEXT REFERENCES stores(id),
    status TEXT NOT NULL CHECK (status IN ('active', 'pending')),
    created_at TEXT NOT NULL,
    paid_at TEXT,
    referral_bp INTEGER,
    referral_fee INTEGER NOT NULL DEFAULT 0 CHECK (referral_fee >= 0),
    CHECK (referrer_id IS NULL OR referrer_id != id)
);
CREATE INDEX IF NOT EXISTS stores_referrer_idx ON stores(referrer_id);
CREATE TABLE IF NOT EXISTS users (
    username TEXT PRIMARY KEY COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'store')),
    store_id TEXT UNIQUE REFERENCES stores(id),
    CHECK ((role = 'store' AND store_id IS NOT NULL) OR (role = 'admin' AND store_id IS NULL))
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    username TEXT NOT NULL REFERENCES users(username) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS shipments (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    carrier TEXT NOT NULL COLLATE NOCASE,
    tracking TEXT NOT NULL COLLATE NOCASE,
    recipient TEXT NOT NULL,
    weight INTEGER NOT NULL CHECK (weight > 0),
    price INTEGER NOT NULL CHECK (price >= 0),
    cost INTEGER NOT NULL CHECK (cost >= 0),
    status TEXT NOT NULL CHECK (status IN ('received', 'handed', 'delivered', 'cancelled')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    system_bp INTEGER NOT NULL,
    system_fee INTEGER NOT NULL CHECK (system_fee >= 0),
    store_profit INTEGER NOT NULL,
    UNIQUE (carrier, tracking)
);
CREATE INDEX IF NOT EXISTS shipments_store_idx ON shipments(store_id, created_at);
CREATE TABLE IF NOT EXISTS shipment_events (
    id INTEGER PRIMARY KEY,
    shipment_id TEXT NOT NULL REFERENCES shipments(id),
    status TEXT NOT NULL,
    username TEXT NOT NULL REFERENCES users(username),
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS payouts (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    amount INTEGER NOT NULL CHECK (amount > 0),
    created_at TEXT NOT NULL,
    reference TEXT NOT NULL COLLATE NOCASE UNIQUE,
    username TEXT NOT NULL REFERENCES users(username)
);
CREATE INDEX IF NOT EXISTS payouts_store_idx ON payouts(store_id, created_at);
CREATE TABLE IF NOT EXISTS system_collections (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    amount INTEGER NOT NULL CHECK (amount > 0),
    created_at TEXT NOT NULL,
    reference TEXT NOT NULL COLLATE NOCASE UNIQUE,
    username TEXT NOT NULL REFERENCES users(username)
);
CREATE INDEX IF NOT EXISTS system_collections_store_idx ON system_collections(store_id, created_at);
"""

STORE_FIELDS = (
    "id, name, province, owner, username, package_id, fee, referrer_id, "
    "status, created_at, paid_at, referral_fee, referral_bp"
)
SHIPMENT_FIELDS = (
    "id, store_id, carrier, tracking, recipient, weight, price, cost, status, "
    "created_at, updated_at, system_fee, store_profit, system_bp"
)
PAYMENT_FIELDS = "id, store_id, amount, created_at, reference"


class ApiError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def timestamp(value=None):
    return (value or datetime.now(UTC)).astimezone(UTC).isoformat(timespec="seconds")


def money_share(amount, basis_points):
    return (amount * basis_points + 5_000) // 10_000


def reference_id():
    return uuid4().hex


@contextmanager
def database():
    connection = sqlite3.connect(DB_PATH, timeout=10, isolation_level=None)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    try:
        yield connection
    finally:
        if connection.in_transaction:
            connection.rollback()
        connection.close()


def password_hash(password, salt=None):
    salt = salt or secrets.token_bytes(16)
    key = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return f"{salt.hex()}:{key.hex()}"


DUMMY_PASSWORD_HASH = password_hash(secrets.token_hex(16))


def verify_password(password, stored):
    salt = bytes.fromhex(stored.split(":", 1)[0])
    return hmac.compare_digest(password_hash(password, salt), stored)


def require_text(data, field, label, limit=120):
    value = data.get(field)
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > limit:
        raise ApiError(422, f"กรุณากรอก{label}ไม่เกิน {limit} ตัวอักษร")
    return value.strip()


def require_number(data, field, label, low, high):
    value = data.get(field)
    if type(value) is not int or not low <= value <= high:
        raise ApiError(422, f"กรุณากรอก{label}ให้ถูกต้อง")
    return value


def require_rate(data, field):
    value = data.get(field)
    if type(value) not in (int, float, Decimal):
        raise ApiError(422, "กรุณากรอกอัตราค่าคอมมิชชัน 0–100%")
    try:
        percent = Decimal(str(value))
        if not percent.is_finite() or not 0 <= percent <= 100:
            raise ValueError
        basis_points = percent * 100
        if basis_points != basis_points.to_integral_value():
            raise ValueError
        return int(basis_points)
    except (InvalidOperation, ValueError):
        raise ApiError(422, "อัตราค่าคอมมิชชันต้องอยู่ระหว่าง 0–100% และมีทศนิยมไม่เกิน 2 ตำแหน่ง") from None


def get_settings(connection):
    row = connection.execute("SELECT system_bp, referral_bp FROM settings WHERE id = 1").fetchone()
    return {"system_rate": row["system_bp"] / 100, "referral_rate": row["referral_bp"] / 100}


def authenticate(connection, raw_token):
    if not raw_token:
        return None
    return connection.execute(
        """
        SELECT u.username, u.role, u.name, u.store_id
        FROM sessions s JOIN users u ON u.username = s.username
        LEFT JOIN stores b ON b.id = u.store_id
        WHERE s.token_hash = ? AND s.expires_at > ?
          AND (u.role = 'admin' OR b.status = 'active')
        """,
        (hashlib.sha256(raw_token.encode()).hexdigest(), int(time.time())),
    ).fetchone()


def public_user(row):
    if row is None:
        return None
    return {field: row[field] for field in ("role", "name", "store_id")}


def payable(connection, store_id):
    row = connection.execute(
        """
        SELECT COALESCE((SELECT SUM(referral_fee) FROM stores WHERE referrer_id = ? AND status = 'active'), 0)
             - COALESCE((SELECT SUM(amount) FROM payouts WHERE store_id = ?), 0) AS amount
        """,
        (store_id, store_id),
    ).fetchone()
    return row["amount"]


def system_fee_balance(connection, store_id):
    row = connection.execute(
        """
        SELECT COALESCE((SELECT SUM(system_fee) FROM shipments WHERE store_id = ? AND status != 'cancelled'), 0)
             - COALESCE((SELECT SUM(amount) FROM system_collections WHERE store_id = ?), 0) AS amount
        """,
        (store_id, store_id),
    ).fetchone()
    return row["amount"]


def store_view(connection, row):
    return {
        **dict(row),
        "payable": payable(connection, row["id"]),
        "system_balance": system_fee_balance(connection, row["id"]),
    }


def app_state(connection, user):
    all_stores = user["role"] == "admin"
    store_filter = "" if all_stores else " WHERE id = ?"
    item_filter = "" if all_stores else " WHERE store_id = ?"
    params = () if all_stores else (user["store_id"],)
    stores = connection.execute(
        f"SELECT {STORE_FIELDS} FROM stores{store_filter} ORDER BY created_at DESC, id", params
    ).fetchall()
    shipments = connection.execute(
        f"SELECT {SHIPMENT_FIELDS} FROM shipments{item_filter} ORDER BY created_at DESC, id", params
    ).fetchall()
    payouts = connection.execute(
        f"SELECT {PAYMENT_FIELDS} FROM payouts{item_filter} ORDER BY created_at DESC, id", params
    ).fetchall()
    collections = connection.execute(
        f"SELECT {PAYMENT_FIELDS} FROM system_collections{item_filter} ORDER BY created_at DESC, id", params
    ).fetchall()
    referral_filter = "WHERE referrer_id IS NOT NULL" if all_stores else "WHERE referrer_id = ?"
    referrals = connection.execute(
        f"""
        SELECT id, name, referrer_id, status, paid_at, referral_fee
        FROM stores {referral_filter} ORDER BY created_at DESC, id
        """,
        params,
    ).fetchall()
    return {
        "user": public_user(user),
        "stores": [store_view(connection, row) for row in stores],
        "shipments": [dict(row) for row in shipments],
        "payouts": [dict(row) for row in payouts],
        "collections": [dict(row) for row in collections],
        "referrals": [dict(row) for row in referrals],
        "settings": get_settings(connection),
        "packages": PACKAGES,
    }


def ensure_store(connection, store_id, active=False):
    row = connection.execute(f"SELECT {STORE_FIELDS} FROM stores WHERE id = ?", (store_id,)).fetchone()
    if row is None or active and row["status"] != "active":
        raise ApiError(422, "กรุณาเลือกสาขาที่เปิดใช้งาน")
    return row


def add_shipment(connection, data, user):
    store_id = user["store_id"] if user["role"] == "store" else require_text(data, "store_id", "สาขา", 50)
    if user["role"] == "store" and data.get("store_id") not in (None, "", store_id):
        raise ApiError(403, "คุณไม่มีสิทธิ์เพิ่มรายการให้สาขานี้")
    ensure_store(connection, store_id, active=True)
    carrier = require_text(data, "carrier", "ชื่อขนส่ง", 80)
    tracking = require_text(data, "tracking", "เลขติดตามพัสดุ", 80).upper()
    if not re.fullmatch(r"[A-Z0-9._/-]+", tracking):
        raise ApiError(422, "เลขติดตามพัสดุใช้ตัวอักษรภาษาอังกฤษ ตัวเลข หรืออักขระ . _ / -")
    recipient = require_text(data, "recipient", "ชื่อผู้รับ")
    weight = require_number(data, "weight", "น้ำหนัก", 1, 100_000)
    price = require_number(data, "price", "ค่าบริการ", 0, MAX_MONEY)
    cost = require_number(data, "cost", "ต้นทุน", 0, MAX_MONEY)
    basis_points = connection.execute("SELECT system_bp FROM settings WHERE id = 1").fetchone()[0]
    system_fee = money_share(max(price - cost, 0), basis_points)
    now = timestamp()
    shipment_id = reference_id()
    try:
        connection.execute(
            """
            INSERT INTO shipments VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'received', ?, ?, ?, ?, ?)
            """,
            (shipment_id, store_id, carrier, tracking, recipient, weight, price, cost, now, now,
             basis_points, system_fee, price - cost - system_fee),
        )
    except sqlite3.IntegrityError as error:
        if error.sqlite_errorname == "SQLITE_CONSTRAINT_UNIQUE":
            raise ApiError(409, "เลขติดตามนี้มีอยู่แล้วสำหรับขนส่งที่เลือก") from None
        raise
    connection.execute(
        "INSERT INTO shipment_events(shipment_id, status, username, created_at) VALUES (?, 'received', ?, ?)",
        (shipment_id, user["username"], now),
    )
    return dict(connection.execute(f"SELECT {SHIPMENT_FIELDS} FROM shipments WHERE id = ?", (shipment_id,)).fetchone())


def update_shipment(connection, shipment_id, data, user):
    status = data.get("status")
    if not isinstance(status, str) or status not in STATUS_TRANSITIONS:
        raise ApiError(422, "กรุณาเลือกสถานะพัสดุ")
    row = connection.execute(f"SELECT {SHIPMENT_FIELDS} FROM shipments WHERE id = ?", (shipment_id,)).fetchone()
    if row is None or user["role"] == "store" and row["store_id"] != user["store_id"]:
        raise ApiError(404, "ไม่พบรายการพัสดุ")
    if status == row["status"]:
        return dict(row)
    if status not in STATUS_TRANSITIONS[row["status"]]:
        raise ApiError(409, "ไม่สามารถเปลี่ยนเป็นสถานะนี้จากสถานะปัจจุบัน")
    now = timestamp()
    connection.execute("UPDATE shipments SET status = ?, updated_at = ? WHERE id = ?", (status, now, shipment_id))
    connection.execute(
        "INSERT INTO shipment_events(shipment_id, status, username, created_at) VALUES (?, ?, ?, ?)",
        (shipment_id, status, user["username"], now),
    )
    return dict(connection.execute(f"SELECT {SHIPMENT_FIELDS} FROM shipments WHERE id = ?", (shipment_id,)).fetchone())


def add_store(connection, data):
    name = require_text(data, "name", "ชื่อร้าน")
    province = require_text(data, "province", "จังหวัด", 80)
    owner = require_text(data, "owner", "ชื่อเจ้าของร้าน")
    username = require_text(data, "username", "ชื่อบัญชี", 40).lower()
    if not USER_PATTERN.fullmatch(username):
        raise ApiError(422, "ชื่อบัญชีใช้ตัวอักษรภาษาอังกฤษ ตัวเลข . _ - จำนวน 3–40 ตัว")
    password = data.get("password")
    if not isinstance(password, str) or not 8 <= len(password) <= 128:
        raise ApiError(422, "รหัสผ่านต้องมี 8–128 ตัวอักษร")
    package_id = data.get("package_id")
    if package_id not in ("software", "franchise"):
        raise ApiError(422, "กรุณาเลือกแพ็กเกจ")
    fee = require_number(data, "fee", "ค่าแพ็กเกจ", 0, MAX_MONEY)
    referrer = data.get("referrer_id")
    if referrer in (None, ""):
        referrer = None
    elif isinstance(referrer, str):
        ensure_store(connection, referrer, active=True)
    else:
        raise ApiError(422, "กรุณาเลือกสาขาผู้แนะนำ")
    if connection.execute("SELECT 1 FROM users WHERE username = ?", (username,)).fetchone():
        raise ApiError(409, "ชื่อบัญชีนี้ถูกใช้งานแล้ว")
    store_id = reference_id()
    connection.execute(
        """
        INSERT INTO stores(id, name, province, owner, username, package_id, fee, referrer_id, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
        """,
        (store_id, name, province, owner, username, package_id, fee, referrer, timestamp()),
    )
    connection.execute(
        "INSERT INTO users(username, password_hash, name, role, store_id) VALUES (?, ?, ?, 'store', ?)",
        (username, password_hash(password), owner, store_id),
    )
    return store_view(connection, ensure_store(connection, store_id))


def activate_store(connection, store_id, data):
    if data.get("status") != "active":
        raise ApiError(422, "กรุณายืนยันการเปิดใช้งานร้าน")
    store = ensure_store(connection, store_id)
    if store["status"] == "active":
        return store_view(connection, store)
    referral_bp = connection.execute("SELECT referral_bp FROM settings WHERE id = 1").fetchone()[0]
    fee = money_share(store["fee"], referral_bp) if store["referrer_id"] else 0
    connection.execute(
        """
        UPDATE stores SET status = 'active', paid_at = ?, referral_bp = ?, referral_fee = ? WHERE id = ?
        """,
        (timestamp(), referral_bp, fee, store_id),
    )
    return store_view(connection, ensure_store(connection, store_id))


def add_payout(connection, data, user):
    store_id = require_text(data, "store_id", "สาขา", 50)
    reference = require_text(data, "reference", "เลขอ้างอิงการโอน", 100)
    transferred = None
    if "amount" in data:
        transferred = require_number(data, "amount", "ยอดโอน", 1, 2_147_483_647)
    ensure_store(connection, store_id, active=True)
    existing = connection.execute(f"SELECT {PAYMENT_FIELDS} FROM payouts WHERE reference = ?", (reference,)).fetchone()
    if existing is not None:
        if existing["store_id"] == store_id and transferred in (None, existing["amount"]):
            return dict(existing)
        raise ApiError(409, "เลขอ้างอิงการโอนนี้ถูกใช้งานแล้ว")
    outstanding = payable(connection, store_id)
    if outstanding <= 0:
        raise ApiError(409, "ร้านนี้ไม่มียอดค่าคอมมิชชันค้างจ่าย")
    amount = outstanding if transferred is None else transferred
    if amount > outstanding:
        raise ApiError(409, "ยอดโอนสูงกว่ายอดค้างจ่ายล่าสุด กรุณาตรวจสอบยอดและรายการจ่าย")
    payout_id = reference_id()
    connection.execute(
        "INSERT INTO payouts VALUES (?, ?, ?, ?, ?, ?)",
        (payout_id, store_id, amount, timestamp(), reference, user["username"]),
    )
    return dict(connection.execute(f"SELECT {PAYMENT_FIELDS} FROM payouts WHERE id = ?", (payout_id,)).fetchone())


def add_collection(connection, data, user):
    store_id = require_text(data, "store_id", "สาขา", 50)
    reference = require_text(data, "reference", "เลขอ้างอิงการรับเงิน", 100)
    amount = require_number(data, "amount", "ยอดรับชำระ", 1, 2_147_483_647)
    ensure_store(connection, store_id, active=True)
    existing = connection.execute(
        f"SELECT {PAYMENT_FIELDS} FROM system_collections WHERE reference = ?", (reference,)
    ).fetchone()
    if existing is not None:
        if existing["store_id"] == store_id and existing["amount"] == amount:
            return dict(existing)
        raise ApiError(409, "เลขอ้างอิงการรับเงินนี้ถูกใช้งานแล้ว")
    if amount > system_fee_balance(connection, store_id):
        raise ApiError(409, "ยอดรับชำระสูงกว่ายอดส่วนแบ่งระบบค้างชำระล่าสุด")
    collection_id = reference_id()
    connection.execute(
        "INSERT INTO system_collections VALUES (?, ?, ?, ?, ?, ?)",
        (collection_id, store_id, amount, timestamp(), reference, user["username"]),
    )
    return dict(connection.execute(
        f"SELECT {PAYMENT_FIELDS} FROM system_collections WHERE id = ?", (collection_id,)
    ).fetchone())


def seed_demo(connection):
    now = datetime.now(UTC)
    samples = [
        ("store-001", "บางนา มาร์ท", "กรุงเทพมหานคร", "ณัฐชา วงศ์ดี", "store", "franchise", 1_490_000, None, "active"),
        ("store-002", "บ้านอุ่นใจ", "เชียงใหม่", "พิมพ์ใจ ศรีสุข", "baanounjai", "software", 490_000, "store-001", "active"),
        ("store-003", "สมใจ มินิมาร์ท", "ขอนแก่น", "สมใจ แสงทอง", "somjai", "franchise", 1_490_000, "store-001", "active"),
        ("store-004", "ตลาดริมคลอง", "ปทุมธานี", "กานต์ รุ่งเรือง", "rimklong", "software", 490_000, "store-002", "pending"),
    ]
    for index, (store_id, name, province, owner, username, package, fee, referrer, status) in enumerate(samples):
        created_at = timestamp(now - timedelta(days=30 - 7 * index))
        paid_at = timestamp(now - timedelta(days=29 - 7 * index)) if status == "active" else None
        referral_fee = money_share(fee, 1000) if paid_at and referrer else 0
        connection.execute(
            "INSERT INTO stores VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (store_id, name, province, owner, username, package, fee, referrer, status, created_at,
             paid_at, 1000 if paid_at else None, referral_fee),
        )
        password = "Partner2026!" if username == "store" else secrets.token_urlsafe(24)
        connection.execute(
            "INSERT INTO users VALUES (?, ?, ?, 'store', ?)",
            (username, password_hash(password), owner, store_id),
        )
    connection.execute(
        "INSERT INTO payouts VALUES (?, ?, ?, ?, ?, 'admin')",
        ("payout-001", "store-001", 49_000, timestamp(now - timedelta(days=18)), "DEMO-TRANSFER-001"),
    )
    carriers = ["Flash Express", "J&T Express", "KEX", "ไปรษณีย์ไทย"]
    tracking_prefixes = ["TH", "JT", "KEX", "EM"]
    recipients = [
        "กิตติ วัฒนกุล", "ศิริพร ชัยดี", "ณภัทร สุขใจ", "ธนกร แก้วใส", "มนัสวี พรหมมา", "ปลายฟ้า อ่อนหวาน",
        "อธิชา สายชล", "พีรพล รุ่งแสง", "รินรดา เจริญผล", "ชลธิชา คงดี", "ภาคภูมิ ทองคำ",
    ]
    for ago, count in enumerate((8, 9, 14, 8, 12, 6, 9)):
        local = now.astimezone(BANGKOK)
        for index in range(count):
            minute = min(17 * 60 + index * 13, local.hour * 60 + local.minute) if ago == 0 else 8 * 60 + index * 37
            second = max(0, min(local.second, index)) if ago == 0 else index
            day = (local - timedelta(days=ago)).replace(hour=minute // 60, minute=minute % 60, second=second)
            created_at = timestamp(day)
            carrier_index = (index + ago) % len(carriers)
            carrier = carriers[carrier_index]
            tracking = f"{tracking_prefixes[carrier_index]}{69120000 + ago * 100 + index:09d}TH"
            recipient = recipients[index % len(recipients)]
            store_id = f"store-00{(index + 2 * ago) % 3 + 1}"
            weight_options = (300, 500, 750, 1000, 1500, 2200, 3500)
            weight = weight_options[(index + ago) % len(weight_options)]
            price = 3200 + index * 385 + (ago % 2) * 800
            cost = price - 1100 - (index % 5) * 240
            fee = money_share(price - cost, 1500)
            if ago == 0:
                status = ("received", "handed", "received", "delivered")[index % 4]
            else:
                status = "cancelled" if (ago + index) % 19 == 0 else "delivered"
            shipment_id = f"shipment-{ago:02d}{index:02d}"
            connection.execute(
                "INSERT INTO shipments VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (shipment_id, store_id, carrier, tracking, recipient, weight, price, cost, status, created_at,
                 created_at, 1500, fee, price - cost - fee),
            )
            connection.execute(
                "INSERT INTO shipment_events(shipment_id, status, username, created_at) VALUES (?, ?, 'admin', ?)",
                (shipment_id, status, created_at),
            )


def initialize():
    DB_PATH.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
    if not DB_PATH.exists():
        try:
            descriptor = os.open(DB_PATH, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
            os.close(descriptor)
        except FileExistsError:
            pass
    with database() as connection:
        connection.execute("PRAGMA journal_mode = WAL")
        connection.executescript(SCHEMA)
        connection.execute("BEGIN IMMEDIATE")
        settings = connection.execute("SELECT demo FROM settings WHERE id = 1").fetchone()
        if settings is not None:
            if settings["demo"] != DEMO:
                raise SystemExit("Database mode differs from EXPRESS_DEMO. Use separate live and demo databases.")
            connection.commit()
            return
        username = "admin" if DEMO else os.environ.get("EXPRESS_ADMIN_USERNAME", "admin").strip().lower()
        password = "Express2026!" if DEMO else os.environ.get("EXPRESS_ADMIN_PASSWORD")
        if not USER_PATTERN.fullmatch(username):
            raise SystemExit("EXPRESS_ADMIN_USERNAME must use 3–40 letters, digits, dots, underscores, or hyphens.")
        if not password or not (12 <= len(password) <= 128):
            raise SystemExit("Set EXPRESS_ADMIN_PASSWORD (12–128 characters) to initialize a live database.")
        connection.execute("INSERT INTO settings VALUES (1, 1500, 1000, ?)", (int(DEMO),))
        connection.execute(
            "INSERT INTO users(username, password_hash, name, role) VALUES (?, ?, ?, 'admin')",
            (username, password_hash(password), "สำนักงานใหญ่"),
        )
        if DEMO:
            seed_demo(connection)
        connection.commit()


def login_throttled(key):
    now = time.monotonic()
    with BAD_LOGIN_LOCK:
        old = BAD_LOGINS.get(key)
        if old is not None and old[0] > now and old[1] >= 8:
            return True
        if old is None or old[0] <= now:
            BAD_LOGINS[key] = (now + 600, 1)
        else:
            BAD_LOGINS[key] = (old[0], old[1] + 1)
        BAD_LOGINS.move_to_end(key)
        if len(BAD_LOGINS) > 4096:
            BAD_LOGINS.popitem(last=False)
        return False


class ExpressHandler(BaseHTTPRequestHandler):
    server_version = "Express"
    sys_version = ""

    def setup(self):
        super().setup()
        self.connection.settimeout(15)

    def raw_token(self):
        cookie = SimpleCookie()
        try:
            cookie.load(self.headers.get("Cookie", ""))
            morsel = cookie.get(SESSION_COOKIE)
            return morsel.value if morsel is not None else ""
        except CookieError:
            return ""

    def session_header(self, token="", seconds=0):
        cookie = f"{SESSION_COOKIE}={token}; Path=/; Max-Age={seconds}; HttpOnly; SameSite=Lax"
        if os.environ.get("EXPRESS_SECURE_COOKIES") == "1" or self.headers.get("X-Forwarded-Proto") == "https":
            cookie += "; Secure"
        return cookie

    def json_response(self, data, status=200, cookie=None):
        content = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        if cookie is not None:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        self.wfile.write(content)

    def json_body(self):
        if self.headers.get_content_type() != "application/json":
            raise ApiError(415, "คำขอต้องเป็น JSON")
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            raise ApiError(400, "ข้อมูลคำขอไม่ถูกต้อง") from None
        if not 1 <= length <= 32_768:
            raise ApiError(413, "ขนาดข้อมูลคำขอไม่ถูกต้อง")
        try:
            data = json.loads(self.rfile.read(length), parse_float=Decimal)
        except (json.JSONDecodeError, UnicodeDecodeError, ValueError, RecursionError):
            raise ApiError(400, "ข้อมูล JSON ไม่ถูกต้อง") from None
        if not isinstance(data, dict):
            raise ApiError(400, "ข้อมูล JSON ไม่ถูกต้อง")
        return data

    def do_GET(self):
        self.dispatch("GET")

    def do_HEAD(self):
        self.dispatch("HEAD")

    def do_POST(self):
        self.dispatch("POST")

    def do_PATCH(self):
        self.dispatch("PATCH")

    def do_PUT(self):
        self.dispatch("PUT")

    def dispatch(self, method):
        try:
            path = urlsplit(self.path).path.rstrip("/") or "/"
            if path.startswith("/api/"):
                self.api(method, path)
            elif method in ("GET", "HEAD"):
                self.static_file(path, method == "HEAD")
            else:
                raise ApiError(404, "ไม่พบหน้าที่ต้องการ")
        except ApiError as error:
            self.json_response({"error": str(error)}, error.status)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except TimeoutError:
            self.close_connection = True
        except Exception:
            import traceback

            traceback.print_exc()
            self.json_response({"error": "เกิดข้อผิดพลาดในระบบ กรุณาลองใหม่"}, 500)

    def static_file(self, path, head_only):
        target = (PUBLIC_DIR / unquote(path).lstrip("/")).resolve()
        if not target.is_relative_to(PUBLIC_DIR):
            raise ApiError(404, "ไม่พบไฟล์")
        if target == PUBLIC_DIR or not target.exists() and not target.suffix:
            target = PUBLIC_DIR / "index.html"
        if not target.is_file():
            raise ApiError(404, "ไม่พบไฟล์")
        content = target.read_bytes()
        mime = mimetypes.guess_type(target)[0] or "application/octet-stream"
        self.send_response(200)
        self.send_header("Content-Type", f"{mime}; charset=utf-8" if mime.startswith("text/") else mime)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        if not head_only:
            self.wfile.write(content)

    def api(self, method, path):
        if method != "GET" and self.headers.get("Sec-Fetch-Site") == "cross-site":
            raise ApiError(403, "คำขอมาจากเว็บไซต์อื่น")
        if method == "GET" and path == "/api/health":
            self.json_response({"ok": True})
            return
        with database() as connection:
            raw_token = self.raw_token()
            if method == "POST" and path == "/api/login":
                self.login(connection, self.json_body(), raw_token)
                return
            if method == "POST" and path == "/api/logout":
                if raw_token:
                    connection.execute("DELETE FROM sessions WHERE token_hash = ?", (hashlib.sha256(raw_token.encode()).hexdigest(),))
                self.json_response({"ok": True}, cookie=self.session_header())
                return
            if method == "GET" and path == "/api/session":
                self.json_response({"user": public_user(authenticate(connection, raw_token)), "demo": DEMO})
                return

            data = self.json_body() if method in ("POST", "PUT", "PATCH") else {}
            connection.execute("BEGIN IMMEDIATE" if method != "GET" else "BEGIN")
            user = authenticate(connection, raw_token)
            if user is None:
                raise ApiError(401, "กรุณาเข้าสู่ระบบ")
            result, status = self.authorized_route(connection, method, path, data, user)
            connection.commit()
            self.json_response(result, status)

    def login(self, connection, data, old_token):
        username = require_text(data, "username", "ชื่อบัญชี", 40).lower()
        password = data.get("password")
        if not isinstance(password, str) or not 1 <= len(password) <= 128:
            raise ApiError(401, "ชื่อบัญชีหรือรหัสผ่านไม่ถูกต้อง")
        key = (self.client_address[0], username)
        if login_throttled(key):
            raise ApiError(429, "ลองเข้าสู่ระบบหลายครั้งเกินไป กรุณาลองใหม่อีกครั้งในภายหลัง")
        user = connection.execute(
            """
            SELECT u.*, b.status
            FROM users u LEFT JOIN stores b ON b.id = u.store_id
            WHERE u.username = ?
            """,
            (username,),
        ).fetchone()
        matched = verify_password(password, user["password_hash"] if user else DUMMY_PASSWORD_HASH)
        if user is None or not matched:
            raise ApiError(401, "ชื่อบัญชีหรือรหัสผ่านไม่ถูกต้อง")
        if user["role"] == "store" and user["status"] != "active":
            raise ApiError(403, "ร้านอยู่ระหว่างรอสำนักงานใหญ่ยืนยันการชำระเงิน")
        with BAD_LOGIN_LOCK:
            BAD_LOGINS.pop(key, None)
        token = secrets.token_urlsafe(32)
        current_time = int(time.time())
        connection.execute("BEGIN IMMEDIATE")
        connection.execute("DELETE FROM sessions WHERE expires_at <= ?", (current_time,))
        if old_token:
            connection.execute("DELETE FROM sessions WHERE token_hash = ?", (hashlib.sha256(old_token.encode()).hexdigest(),))
        connection.execute(
            "INSERT INTO sessions VALUES (?, ?, ?)",
            (hashlib.sha256(token.encode()).hexdigest(), user["username"], current_time + SESSION_SECONDS),
        )
        connection.commit()
        self.json_response(
            {"user": public_user(user)},
            cookie=self.session_header(token, SESSION_SECONDS),
        )

    def authorized_route(self, connection, method, path, data, user):
        if method == "GET" and path == "/api/state":
            return app_state(connection, user), 200
        if method == "POST" and path == "/api/shipments":
            return add_shipment(connection, data, user), 201
        if method == "PATCH" and (shipment_match := re.fullmatch(r"/api/shipments/([a-zA-Z0-9-]+)", path)):
            return update_shipment(connection, shipment_match[1], data, user), 200
        if user["role"] != "admin":
            raise ApiError(403, "เฉพาะสำนักงานใหญ่ที่จัดการรายการนี้ได้")
        if method == "POST" and path == "/api/stores":
            return add_store(connection, data), 201
        if method == "PATCH" and (store_match := re.fullmatch(r"/api/stores/([a-zA-Z0-9-]+)", path)):
            return activate_store(connection, store_match[1], data), 200
        if method == "POST" and path == "/api/payouts":
            return add_payout(connection, data, user), 201
        if method == "POST" and path == "/api/collections":
            return add_collection(connection, data, user), 201
        if method == "PUT" and path == "/api/settings":
            connection.execute(
                "UPDATE settings SET system_bp = ?, referral_bp = ? WHERE id = 1",
                (require_rate(data, "system_rate"), require_rate(data, "referral_rate")),
            )
            return get_settings(connection), 200
        raise ApiError(404, "ไม่พบรายการหรือวิธีดำเนินการนี้")

    def log_message(self, message, *args):
        status = str(args[1]) if len(args) > 1 else ""
        if status.startswith("5"):
            super().log_message(message, *args)


def main():
    initialize()
    port = int(os.environ.get("PORT", "3000"))
    with ThreadingHTTPServer(("0.0.0.0", port), ExpressHandler) as server:
        print(f"chaylueklab EXPRESS listening on port {server.server_port} ({'demo' if DEMO else 'live'})", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            return


if __name__ == "__main__":
    main()
