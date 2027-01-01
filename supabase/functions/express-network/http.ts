import { authenticate, login, logout, sessionCookie, sessionInfo, sessionToken, setup } from "./auth.ts";
import { ApiError, db, runAuthorized } from "./db.ts";

const maxBodyBytes = 16_384;
const allowedOrigin = Deno.env.get("EXPRESS_ALLOWED_ORIGIN");
const writeMethods = new Set(["POST", "PUT", "PATCH"]);

function json(data: unknown, status = 200, cookie?: string) {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  if (cookie) headers.set("set-cookie", cookie);
  return new Response(JSON.stringify(data), { status, headers });
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const mediaType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (mediaType !== "application/json") throw new ApiError(415, "กรุณาส่งข้อมูล JSON");
  if (Number(request.headers.get("content-length")) > maxBodyBytes) {
    throw new ApiError(413, "ข้อมูลมีขนาดเกินกำหนด");
  }

  const reader = request.body?.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  if (!reader) throw new ApiError(400, "กรุณากรอกข้อมูล");
  let bytes = 0;
  let source = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > maxBodyBytes) {
        await reader.cancel();
        throw new ApiError(413, "ข้อมูลมีขนาดเกินกำหนด");
      }
      source += decoder.decode(chunk.value, { stream: true });
    }
    source += decoder.decode();
    const parsed: unknown = JSON.parse(source);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
  } finally {
    reader.releaseLock();
  }
  throw new ApiError(400, "รูปแบบ JSON ไม่ถูกต้อง");
}

export async function handleRequest(request: Request): Promise<Response> {
  try {
    const path = new URL(request.url).pathname.replace(/^\/(?:functions\/v1\/)?express-network(?=\/|$)/, "");
    const method = request.method;
    if (method === "GET" && path === "/api/health") {
      const [readiness] = await db<{ id: boolean }[]>`SELECT id FROM express_network.settings WHERE id`;
      if (!readiness) throw new ApiError(503, "ระบบยังตั้งค่าไม่เสร็จ");
      return json({ ok: true });
    }
    if (method !== "GET" && !writeMethods.has(method)) {
      throw new ApiError(405, "วิธีดำเนินการนี้ไม่รองรับ");
    }

    const fetchSite = request.headers.get("sec-fetch-site");
    const origin = request.headers.get("origin");
    if ((origin && allowedOrigin && origin !== allowedOrigin) || fetchSite === "cross-site" ||
      fetchSite === "same-site" || (writeMethods.has(method) && fetchSite !== "same-origin")) {
      throw new ApiError(403, "คำขอมาจากเว็บไซต์อื่น");
    }

    const previous = sessionToken(request);
    if (method === "GET" && path === "/api/session") return json(await sessionInfo(previous));
    if (method === "POST" && path === "/api/logout") {
      await logout(previous);
      return json({ ok: true }, 200, sessionCookie());
    }

    const body = writeMethods.has(method) ? await readBody(request) : {};
    if (method === "POST" && path === "/api/login") {
      const { user, token } = await login(body, previous);
      return json({ user }, 200, sessionCookie(token));
    }
    if (method === "POST" && path === "/api/setup") {
      const { user, token } = await setup(body, previous);
      return json({ user }, 201, sessionCookie(token));
    }

    const result = await db.begin(method === "GET" ? "isolation level repeatable read read only" : "read write", async (connection) => {
      const user = await authenticate(connection, previous);
      if (!user) throw new ApiError(401, "กรุณาเข้าสู่ระบบ");
      return await runAuthorized(connection, user, method, path, body);
    });
    return json(result.data, result.status);
  } catch (error) {
    if (error instanceof ApiError) return json({ error: error.message }, error.status);
    const detail = error as { name?: string; code?: string } | null;
    console.error("Express request failed", detail?.name ?? "Error", detail?.code ?? "");
    return json({ error: "ระบบดำเนินการไม่สำเร็จ กรุณาลองอีกครั้ง" }, 500);
  }
}
