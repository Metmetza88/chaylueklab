import { createHmac, timingSafeEqual } from "node:crypto";
export function verified(raw: Buffer, signature: string, secret: string) {
  if (!secret || !signature) return false;
  const digest = createHmac("sha256", secret).update(raw).digest("base64");
  const received = Buffer.from(signature);
  return (
    received.length === digest.length &&
    timingSafeEqual(received, Buffer.from(digest))
  );
}
