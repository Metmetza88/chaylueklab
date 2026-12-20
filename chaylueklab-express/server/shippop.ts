import { z } from "zod";
import { active, ensure, roleOf, type Store } from "../src/domain.ts";

const areaName = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[\p{L}\p{M} .-]+$/u);
const area = z.object({
  district: areaName,
  state: areaName,
  province: areaName,
  postcode: z.string().regex(/^[1-9]\d{4}$/),
});
const dimension = z.number().positive().max(1000);
export const priceQuery = z.object({
  branch: z.string().regex(/^[A-Z0-9][A-Z0-9-]{1,23}$/),
  from: area,
  to: area,
  weight: dimension,
  width: dimension,
  length: dimension,
  height: dimension,
  cod: z.number().int().min(0).max(1000000),
});
type Query = z.infer<typeof priceQuery>;
export function authorizePrice(s: Store, user: string, branch: string) {
  const b = s.branches.find((x) => x.code === branch);
  ensure(
    b &&
      active(b) &&
      ["Super Admin", "Owner", "Manager", "Staff"].includes(
        roleOf(s, branch, user),
      ),
  );
  return { branch: b, admin: roleOf(s, branch, user) === "Super Admin" };
}

export function canPublish(markup: number | undefined): markup is number {
  return (
    typeof markup === "number" &&
    Number.isSafeInteger(markup) &&
    markup > 0 &&
    markup <= 100000000
  );
}

// Never serialize the upstream object to a partner, even if new fields are added.
export function quoteView(
  rates: Awaited<ReturnType<typeof sandboxPrices>>,
  markup: number | undefined,
  admin: boolean,
): import("../src/carriers.ts").SandboxPrice[] {
  ensure(admin || canPublish(markup));
  return rates.map(({ carrier, code, shipping, codFee, cost }) => {
    const sell = canPublish(markup) ? cost + markup : null;
    return admin
      ? { carrier, code, shipping, codFee, cost, sell }
      : { carrier, code, sell };
  });
}

const codes: Record<string, string> = {
  JNTP: "J&T Express",
  JNTD: "J&T Express",
  FLE: "Flash Express",
  FLEDS: "Flash Express",
  EMST: "ไปรษณีย์ไทย / EMS",
  SPX: "SPX Express",
  DHL: "DHL",
  KRYX: "KEX",
  BEST: "BEST Express",
};
export const thb = z
  .union([z.string(), z.number()])
  .refine((n) => /^\d{1,7}(\.\d{1,2})?$/.test(String(n)))
  .transform((n) => Math.round(Number(n) * 100));
const rate = z.object({
  courier_code: z.string(),
  available: z.literal(true),
  price: thb.refine((satang) => satang > 0),
  price_cod: thb.optional(),
  price_cod_vat: thb.optional(),
});
// SHIPPOP Tzz8qwkE §2.1.1. No customer identity, address or tracking leaves the shop.
export async function sandboxPrices(
  input: Query,
  key: string,
  send: typeof fetch = fetch,
) {
  if (!key.trim()) throw Error("No Sandbox key");
  const shipping = sampleShipment(input);
  const { cod } = input;
  const res = await send("https://mkpservice.shippop.dev/pricelist/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      api_key: key,
      data: {
        0: {
          ...shipping,
          showall: 1,
        },
      },
    }),
  });
  if (!res.ok) throw Error("Sandbox unavailable");
  const body = await res.json();
  const data = body?.data?.[0];
  if (body?.status !== true || !data || typeof data !== "object")
    throw Error("No quote response");
  return Object.entries(data)
    .flatMap(([code, value]) => {
      if (!Object.hasOwn(codes, code)) return [];
      const item = rate.safeParse(value);
      if (!item.success || item.data.courier_code !== code) return [];
      const { price, price_cod, price_cod_vat } = item.data;
      if (cod > 0 && (price_cod === undefined || price_cod_vat === undefined))
        return [];
      const codFee = (price_cod ?? 0) + (price_cod_vat ?? 0);
      return [
        {
          carrier: codes[code],
          code,
          shipping: price,
          codFee,
          cost: price + codFee,
        },
      ];
    })
    .sort((a, b) => a.cost - b.cost);
}

export function sampleShipment(input: Query) {
  const { from, to, weight, width, length, height, cod } =
    priceQuery.parse(input);
  const contact = {
    name: "ทดสอบระบบ ไม่ต้องเข้ารับ",
    address: "1",
    tel: "0800000000",
  };
  const parcel = {
    name: "ทดสอบ",
    weight: Math.round(weight * 1000),
    width,
    length,
    height,
  };
  if (!parcel.weight) throw Error("Invalid grams");
  return {
    from: { ...from, ...contact },
    to: { ...to, ...contact },
    parcel,
    cod_amount: cod,
  };
}
