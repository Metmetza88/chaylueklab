import { register, type Database } from "../server/counter.ts";
declare const ASSETS: Record<string, [string, string, boolean]>;
export default {
  async fetch(req: Request, env: { DB: Database }) {
    const url = new URL(req.url);
    if (url.pathname === "/api/register") return register(req, env.DB);
    const name = url.pathname === "/" ? "/index.html" : url.pathname;
    if (!Object.hasOwn(ASSETS, name) || !["GET", "HEAD"].includes(req.method))
      return new Response("Not found", { status: 404 });
    const [type, value, encoded] = ASSETS[name];
    return new Response(
      req.method === "HEAD"
        ? null
        : encoded
          ? Uint8Array.from(atob(value), (c) => c.charCodeAt(0))
          : value,
      {
        headers: {
          "Content-Type": type,
          "Cache-Control": "private, no-cache",
          "Content-Security-Policy":
            "default-src 'self'; font-src 'self' data:; img-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; connect-src 'self'",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "no-referrer",
        },
      },
    );
  },
};
