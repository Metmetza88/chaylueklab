import { ApiError, db, hashPassword, verifyPassword, type Db } from "./db.ts";

export type AuthUser = {
  username: string;
  name: string;
  role: "admin" | "store";
  store_id: string | null;
};

type Credentials = AuthUser & {
  password_hash: string;
  store_status: string | null;
};

const cookieName = "__Host-express_session";
const sessionSeconds = 12 * 60 * 60;
const usernamePattern = /^[a-z0-9._-]{3,40}$/;
const setupCodePattern = /^[a-zA-Z0-9_-]{20,128}$/;
const sessionTokenPattern = /^[a-f0-9]{64}$/;
const textEncoder = new TextEncoder();
const invalidLogin = "ชื่อบัญชีหรือรหัสผ่านไม่ถูกต้อง";
const setupUnavailable = "บัญชีผู้ดูแลระบบถูกตั้งค่าแล้วหรือรหัสเปิดใช้งานหมดอายุ";
const forbidden = "รหัสเปิดใช้งานไม่ถูกต้อง";
const tooManyAttempts = "ลองหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่";

function hex(data: ArrayBuffer | Uint8Array) {
  return Array.from(new Uint8Array(data), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function digest(value: string) {
  return hex(await crypto.subtle.digest("SHA-256", textEncoder.encode(value)));
}

function equalDigest(actual: string, expected: string) {
  if (actual.length !== expected.length) return false;
  let mismatch = 0;
  for (let i = 0; i < actual.length; i++) {
    mismatch |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return mismatch === 0;
}

export function sessionToken(request: Request) {
  const headers = request.headers.get("cookie")?.split(";") ?? [];
  const prefix = `${cookieName}=`;
  const matches = headers.map((entry) => entry.trim()).filter((entry) => entry.startsWith(prefix));
  if (matches.length !== 1) return null;
  const value = matches[0].slice(prefix.length);
  return sessionTokenPattern.test(value) ? value : null;
}

export function sessionCookie(token = "") {
  const seconds = token ? sessionSeconds : 0;
  return `${cookieName}=${token}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=Lax`;
}

export function publicUser(user: AuthUser | null) {
  return user && { role: user.role, name: user.name, store_id: user.store_id };
}

export async function authenticate(connection: Db, token: string | null) {
  if (!token) return null;
  const tokenHash = await digest(token);
  const [user] = await connection<AuthUser[]>`
    SELECT u.username, u.name, u.role, u.store_id
    FROM express_network.sessions AS session
    JOIN express_network.users AS u ON u.username = session.username
    LEFT JOIN express_network.stores AS s ON s.id = u.store_id
    WHERE session.token_hash = ${tokenHash} AND session.expires_at > statement_timestamp()
      AND (u.role = 'admin' OR s.status = 'active')
  `;
  return user ?? null;
}

async function validBootstrap(connection: Db) {
  const [bootstrap] = await connection<{ token_hash: string }[]>`
    SELECT token_hash FROM express_network.bootstrap
    WHERE id AND used_at IS NULL AND expires_at > statement_timestamp()
      AND NOT EXISTS (SELECT 1 FROM express_network.users WHERE role = 'admin')
  `;
  return bootstrap ?? null;
}

export async function sessionInfo(token: string | null) {
  return await db.begin(async (connection) => {
    const user = await authenticate(connection, token);
    const bootstrap = user ? null : await validBootstrap(connection);
    return { user: publicUser(user), demo: false, setup_required: bootstrap !== null };
  });
}

async function hitLimit(connection: Db, key: string, max: number, expiresSeconds: number) {
  const [entry] = await connection<{ hits: number }[]>`
    INSERT INTO express_network.login_limits AS current_limit (key, hits, expires_at)
    VALUES (${key}, 1, statement_timestamp() + make_interval(secs => ${expiresSeconds}))
    ON CONFLICT (key) DO UPDATE
    SET hits = CASE WHEN current_limit.expires_at <= statement_timestamp()
      THEN 1 ELSE LEAST(current_limit.hits + 1, ${max + 1}) END,
      expires_at = CASE WHEN current_limit.expires_at <= statement_timestamp()
        THEN EXCLUDED.expires_at ELSE current_limit.expires_at END
    RETURNING hits
  `;
  return entry.hits > max;
}

async function checkLoginLimit(accountKey: string) {
  const blocked = await db.begin(async (connection) => {
    await connection`DELETE FROM express_network.login_limits WHERE expires_at <= statement_timestamp()`;
    if (await hitLimit(connection, "login:global", 120, 60)) return true;
    return await hitLimit(connection, accountKey, 8, 600);
  });
  if (blocked) throw new ApiError(429, tooManyAttempts);
}

async function checkSetupLimit() {
  const blocked = await db.begin((connection) => hitLimit(connection, "setup:global", 10, 300));
  if (blocked) throw new ApiError(429, tooManyAttempts);
}

async function rotateSession(connection: Db, username: string, previous: string | null) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await digest(token);
  await connection`DELETE FROM express_network.sessions WHERE expires_at <= statement_timestamp()`;
  if (previous) {
    const previousHash = await digest(previous);
    await connection`DELETE FROM express_network.sessions WHERE token_hash = ${previousHash}`;
  }
  await connection`
    INSERT INTO express_network.sessions (token_hash, username, expires_at)
    VALUES (${tokenHash}, ${username}, statement_timestamp() + make_interval(secs => ${sessionSeconds}))
  `;
  return token;
}

export async function logout(previous: string | null) {
  if (!previous) return;
  const tokenHash = await digest(previous);
  await db`DELETE FROM express_network.sessions WHERE token_hash = ${tokenHash}`;
}

export async function login(body: Record<string, unknown>, previous: string | null) {
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = body.password;
  if (!usernamePattern.test(username) || typeof password !== "string" || password.length < 1 || password.length > 128) {
    throw new ApiError(401, invalidLogin);
  }
  const accountKey = `login:account:${await digest(username)}`;
  await checkLoginLimit(accountKey);

  const [user] = await db<Credentials[]>`
    SELECT u.username, u.name, u.role, u.store_id, u.password_hash, s.status AS store_status
    FROM express_network.users AS u
    LEFT JOIN express_network.stores AS s ON s.id = u.store_id
    WHERE u.username = ${username}
  `;
  if (!user) {
    await hashPassword(password);
    throw new ApiError(401, invalidLogin);
  }
  if (!await verifyPassword(password, user.password_hash)) throw new ApiError(401, invalidLogin);
  if (user.role === "store" && user.store_status !== "active") {
    throw new ApiError(403, "ร้านอยู่ระหว่างรอสำนักงานใหญ่ยืนยันการชำระเงิน");
  }

  const token = await db.begin(async (connection) => {
    await connection`DELETE FROM express_network.login_limits WHERE key = ${accountKey}`;
    return await rotateSession(connection, username, previous);
  });
  return { user: publicUser(user), token };
}

export async function setup(body: Record<string, unknown>, previous: string | null) {
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = body.password;
  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!usernamePattern.test(username)) {
    throw new ApiError(422, "ชื่อบัญชีใช้ตัวอักษรภาษาอังกฤษ ตัวเลข . _ - จำนวน 3–40 ตัว");
  }
  if (typeof password !== "string" || password.length < 12 || password.length > 128) {
    throw new ApiError(422, "รหัสผ่านผู้ดูแลต้องมี 12–128 ตัวอักษร");
  }
  if (!setupCodePattern.test(code)) throw new ApiError(422, "รูปแบบรหัสเปิดใช้งานไม่ถูกต้อง");

  await checkSetupLimit();
  const bootstrap = await db.begin(validBootstrap);
  if (!bootstrap) throw new ApiError(409, setupUnavailable);
  const tokenHash = await digest(code);
  if (!equalDigest(tokenHash, bootstrap.token_hash)) throw new ApiError(403, forbidden);
  const passwordHash = await hashPassword(password);

  return await db.begin(async (connection) => {
    const [claimed] = await connection<{ id: boolean }[]>`
      UPDATE express_network.bootstrap
      SET used_at = statement_timestamp()
      WHERE id AND token_hash = ${tokenHash} AND used_at IS NULL
        AND expires_at > statement_timestamp()
        AND NOT EXISTS (SELECT 1 FROM express_network.users WHERE role = 'admin')
      RETURNING id
    `;
    if (!claimed) throw new ApiError(409, setupUnavailable);
    const [user] = await connection<AuthUser[]>`
      INSERT INTO express_network.users (username, name, role, password_hash)
      VALUES (${username}, 'สำนักงานใหญ่', 'admin', ${passwordHash})
      ON CONFLICT (username) DO NOTHING
      RETURNING username, name, role, store_id
    `;
    if (!user) throw new ApiError(409, "ชื่อบัญชีนี้ถูกใช้งานแล้ว");
    const token = await rotateSession(connection, username, previous);
    return { user: publicUser(user), token };
  });
}
