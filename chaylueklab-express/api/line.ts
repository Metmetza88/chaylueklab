import type { IncomingMessage, ServerResponse } from "node:http";
import { verified } from "../server/line.ts";
export const config = { api: { bodyParser: false } };
export default async function webhook(
  req: IncomingMessage,
  res: ServerResponse,
) {
  const end = (code: number) => {
    res.statusCode = code;
    res.end();
  };
  if (req.method !== "POST") return end(405);
  const secret = process.env.EXPRESS_LINE_SECRET;
  if (!secret) return end(503);
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 1048576) return end(413);
    chunks.push(chunk);
  }
  if (
    !verified(
      Buffer.concat(chunks),
      String(req.headers["x-line-signature"] ?? ""),
      secret,
    )
  )
    return end(401);
  // Accept only LINE's empty connectivity test. Never acknowledge unprocessed events.
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString());
    return end(Array.isArray(body.events) && !body.events.length ? 200 : 503);
  } catch {
    return end(400);
  }
}
