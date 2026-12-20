import { z } from "zod";
import { walletBalance, walletRate, type Wallet } from "./wallet.ts";
export const carriers = [
  "J&T Express",
  "Flash Express",
  "ไปรษณีย์ไทย / EMS",
  "KEX",
  "SPX Express",
  "DHL",
  "BEST Express",
] as const;
export const services = [
  "Water",
  "Electricity",
  "Phone",
  "Bills",
  "Mobile",
  "Gaming",
  "Insurance",
  "Car CTP",
  "Motorcycle CTP",
] as const;
export const roles = [
  "Owner",
  "Manager",
  "Staff",
  "Accountant",
  "Customer",
] as const;
export type Role = (typeof roles)[number] | "Super Admin";
const str = z.string().trim().min(1).max(160);
const cash = z.number().int().min(0).max(100000000);
const count = z.number().int().min(1).max(10000);
const code = z.string().regex(/^[A-Z0-9][A-Z0-9-]{1,23}$/);
const date = z.iso.date();
const sku = str.regex(/^[a-zA-Z0-9-]+$/);
const dims = z.number().positive().max(1000);
const parcel = z.object({
  sender: str,
  receiver: str,
  address: str,
  senderAddress: str,
  phone: str.regex(/^0\d{8,9}$/),
  senderPhone: str.regex(/^0\d{8,9}$/),
  weight: dims,
  width: dims,
  height: dims,
  length: dims,
  carrier: z.enum(carriers),
  tracking: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{0,60}$/),
  fee: cash,
  cost: cash,
  cod: cash,
});
const sale = z.object({
  kind: z.literal("sale"),
  parcel: parcel.optional(),
  creditCharge: cash.positive().optional(),
  items: z.array(z.object({ sku, qty: count })).max(80),
  packing: cash,
  discount: cash,
  tender: cash,
});
const product = z.object({
  kind: z.literal("product"),
  sku,
  name: str,
  price: cash,
  cost: cash,
  qty: count,
});
const license = {
  name: str,
  code,
  plan: str,
  until: date,
  contract: z.string().max(120),
  equipment: z.string().max(160),
  setup: cash,
};
const request = z.object({
  kind: z.literal("request"),
  type: z.enum(["quote", "order", "apply"]),
  name: str,
  contact: str,
  plan: str,
});
const rate = z.object({
  carrier: z.enum(carriers),
  maxGrams: z.number().int().positive().max(1000000),
  cost: cash,
  fee: cash,
  packing: cash,
  discount: cash,
});
export type Rate = z.infer<typeof rate>;
const bp = z.number().int().min(0).max(10000);
const reference = str.max(100).transform((x) => x.toUpperCase());
const creditRate = z
  .object({
    carrier: z.enum(carriers),
    maxGrams: rate.shape.maxGrams,
    sell: cash.positive(),
    cost: cash.positive(),
  })
  .refine((r) => r.sell >= r.cost, "Member tariff below provider cost");
const commands = z.discriminatedUnion("kind", [
  sale,
  z.object({ kind: z.literal("walletRate"), rate: creditRate }),
  z.object({ kind: z.literal("walletMode"), enabled: z.boolean() }),
  z.object({
    kind: z.literal("walletTopup"),
    amount: cash.positive(),
    reference,
    initialRates: z.array(creditRate).min(1).max(30).optional(),
  }),
  z.object({
    kind: z.literal("walletRequest"),
    amount: cash.positive(),
    reference,
  }),
  z.object({
    kind: z.literal("walletReview"),
    request: z.uuid(),
    approve: z.boolean(),
  }),
  z.object({
    kind: z.literal("sandboxMarkup"),
    amount: cash.positive().nullable(),
  }),
  z.object({ kind: z.literal("shares"), system: bp, referral: bp }),
  z.object({
    kind: z.literal("packagePaid"),
    amount: cash.positive(),
    reference,
    referrer: code.optional(),
  }),
  z.object({
    kind: z.literal("settlement"),
    side: z.enum(["collect", "payout"]),
    amount: cash.positive(),
    reference,
  }),
  z.object({ kind: z.literal("rate"), rate }),
  z.object({
    kind: z.literal("removeRate"),
    carrier: z.enum(carriers),
    maxGrams: rate.shape.maxGrams,
  }),
  z.object({
    kind: z.literal("draft"),
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    plan: str,
    price: cash,
  }),
  z.object({ kind: z.literal("void"), id: z.uuid(), reason: str }),
  product,
  z.object({ kind: z.literal("stock"), sku, qty: count }),
  z.object({ kind: z.literal("open"), amount: cash }),
  z.object({ kind: z.literal("close"), amount: cash }),
  z.object({
    kind: z.literal("ledger"),
    type: z.enum(["income", "expense", "commission"]),
    note: str,
    amount: cash.positive(),
  }),
  z.object({
    kind: z.literal("parcel"),
    id: str,
    action: z.enum(["tracking", "pickup", "return", "settle"]),
    reference: str,
  }),
  z.object({
    kind: z.literal("branch"),
    ...license,
    application: str.optional(),
  }),
  z.object({ kind: z.literal("license"), ...license, active: z.boolean() }),
  z.object({ kind: z.literal("grant"), user: z.uuid(), role: z.enum(roles) }),
  z.object({ kind: z.literal("plan"), plan: str, price: cash }),
  request,
  z.object({
    kind: z.literal("progress"),
    id: str,
    status: z.enum(["quoted", "confirmed", "complete", "rejected"]),
  }),
  z.object({
    kind: z.literal("flag"),
    service: z.enum(services),
    on: z.boolean(),
  }),
  z.object({ kind: z.literal("ticket"), note: str }),
  z.object({ kind: z.literal("resolve"), id: str }),
]);
export type Command = z.infer<typeof commands>;
export const envelope = z.object({
  key: z.uuid(),
  branch: code,
  command: commands,
  revision: z.number().int().nonnegative().optional(),
});
export type Input = z.infer<typeof envelope>;
type Sale = z.infer<typeof sale>;
export type Party = z.infer<typeof parcel>;
export type Receipt = Omit<Sale, "items"> & {
  id: string;
  at: string;
  items: Line[];
  total: number;
  cost: number;
  shift: string;
  share?: { bp: number; amount: number };
  pickup?: string;
  returned?: string;
  settled?: string;
  voided?: { at: string; by: string; reason: string };
};
type Product = Omit<z.infer<typeof product>, "kind">;
type Line = Product;
export type Branch = z.infer<ReturnType<typeof branchSchema>> & {
  revision?: number;
  wallet?: Wallet;
  sandboxMarkup?: number;
  sandboxAccess?: "price" | "write";
  sandboxJobs?: import("./carriers").SandboxJob[];
  shares?: { system: number; referral: number };
  paidPackage?: {
    at: string;
    reference: string;
    amount: number;
    plan: string;
    referrer?: string;
    bp: number;
    reward: number;
  };
  rewards?: { id: string; at: string; amount: number }[];
  settlements?: {
    id: string;
    at: string;
    side: "collect" | "payout";
    amount: number;
    reference: string;
  }[];
  rates?: Rate[];
  drafts?: {
    month: string;
    plan: string;
    price: number;
    at: string;
    id: string;
  }[];
  products: Product[];
  sales: Receipt[];
  shifts: {
    id: string;
    start: string;
    opening: number;
    end?: string;
    closing?: number;
    expected?: number;
  }[];
  entries: (Extract<Command, { kind: "ledger" }> & {
    id: string;
    at: string;
    shift: string;
  })[];
  tickets: { id: string; note: string; resolved: boolean }[];
  flags: string[];
};
function branchSchema() {
  return z.object({ ...license, active: z.boolean() });
}
export const packages = [
  "SOFTWARE",
  "STARTER",
  "BUSINESS",
  "Basic",
  "Pro",
  "Enterprise",
];
export type Order = z.infer<typeof request> & {
  id: string;
  at: string;
  user: string;
  price: number;
  status: string;
};
export type Store = {
  plans: { name: string; price: number }[];
  branches: Branch[];
  orders: Order[];
  grants: { branch: string; user: string; role: Role }[];
  audit: {
    at: string;
    user: string;
    branch: string;
    kind: string;
    id: string;
  }[];
};
export function initial(): Store {
  return {
    plans: packages.map((name, i) => ({
      name,
      price: [2990, 9900, 19900, 299, 499, 999][i] * 100,
    })),
    branches: [],
    orders: [],
    grants: [],
    audit: [],
  };
}
export function day(at: string | number = Date.now()) {
  return new Date(+new Date(at) + 7 * 3600000).toISOString().slice(0, 10);
}
export function roleOf(s: Store, branch: string, user: string): Role {
  return s.grants.some((g) => g.user === user && g.role === "Super Admin")
    ? "Super Admin"
    : (s.grants.find((g) => g.branch === branch && g.user === user)?.role ??
        "Customer");
}
export function ensure(test: unknown, msg = "Access denied"): asserts test {
  if (!test) throw new Error(msg);
}
export const sharesOf = (b: Branch) =>
  b.shares ?? { system: 1500, referral: 1000 };
export const shareAmount = (satang: number, points: number) =>
  Math.floor((Math.max(0, satang) * points + 5000) / 10000);
export function balances(b: Branch) {
  const charged = b.sales.reduce(
    (sum, r) => sum + (r.voided ? 0 : (r.share?.amount ?? 0)),
    0,
  );
  const earned = (b.rewards ?? []).reduce((sum, r) => sum + r.amount, 0);
  const paid = (side: "collect" | "payout") =>
    (b.settlements ?? []).reduce(
      (sum, r) => sum + (r.side === side ? r.amount : 0),
      0,
    );
  return {
    charged,
    earned,
    due: charged - paid("collect"),
    payable: earned - paid("payout"),
  };
}
export function calculate(b: Branch, c: Sale) {
  const seen = new Set<string>();
  const items = c.items.map(({ sku, qty }) => {
    const p = b.products.find((p) => p.sku === sku);
    ensure(p && p.qty >= qty && !seen.has(sku), "สินค้าไม่พอหรือซ้ำ / Check stock");
    seen.add(sku);
    return { ...p, qty };
  });
  const total =
    items.reduce((a, p) => a + p.qty * p.price, 0) +
    (c.parcel?.fee ?? 0) +
    c.packing -
    c.discount;
  const cost =
    items.reduce((a, p) => a + p.qty * p.cost, 0) + (c.parcel?.cost ?? 0);
  ensure(
    total >= 0 && total <= 100000000 && Number.isSafeInteger(total),
    "ยอดสุทธิไม่ถูกต้อง / Invalid total",
  );
  return { items, total, cost };
}
export function ratesFor(b: Branch, kg: number) {
  if (!Number.isFinite(kg) || kg <= 0) return [];
  const grams = Math.ceil(kg * 1000 - 1e-7);
  return carriers
    .flatMap((carrier) =>
      (b.rates ?? [])
        .filter((x) => x.carrier === carrier && x.maxGrams >= grams)
        .sort((a, b) => a.maxGrams - b.maxGrams)
        .slice(0, 1),
    )
    .sort((a, b) => a.cost - b.cost);
}
export function licenseDays(b: Branch, at = Date.now()) {
  return (Date.parse(b.until) - Date.parse(day(at))) / 86400000;
}
export function canVoid(b: Branch, r: Receipt) {
  return (
    !r.voided &&
    !r.pickup &&
    !r.returned &&
    !r.settled &&
    !r.parcel?.tracking &&
    b.shifts.some((x) => x.id === r.shift && !x.end)
  );
}
export const shiftCash = (b: Branch, id: string) =>
  (b.shifts.find((x) => x.id === id)?.opening ?? 0) +
  b.sales
    .filter((x) => x.shift === id && !x.voided)
    .reduce((a, r) => a + r.total, 0) +
  b.entries
    .filter((x) => x.shift === id && x.type !== "commission")
    .reduce((a, r) => a + (r.type === "income" ? r.amount : -r.amount), 0);
export function active(b: Branch, at = Date.now()) {
  return b.active && b.until >= day(at);
}
export function apply(
  state: Store,
  raw: Input,
  user: string,
  at = new Date().toISOString(),
) {
  const { command: c, branch, key: id, revision } = envelope.parse(raw);
  if (state.audit.some((a) => a.user === user && a.id === id)) return state;
  const s = structuredClone(state),
    role = roleOf(s, branch, user),
    admin = role === "Super Admin";
  const b = s.branches.find((x) => x.code === branch);
  const plan = (name: string) => {
    const p = s.plans.find((p) => p.name === name);
    ensure(p, "Unknown package");
    return p;
  };
  if (c.kind === "request") {
    s.orders.unshift({
      ...c,
      id,
      user,
      at,
      price: plan(c.plan).price,
      status: "pending",
    });
  } else if (c.kind === "plan") {
    ensure(admin);
    plan(c.plan).price = c.price;
  } else if (c.kind === "progress") {
    const o = s.orders.find((o) => o.id === c.id);
    ensure(admin && o && o.status !== "rejected" && o.status !== "complete");
    ensure(
      c.status === "rejected" ||
        (o.type === "quote" &&
          o.status === "pending" &&
          c.status === "quoted") ||
        (o.type === "order" &&
          ((o.status === "pending" && c.status === "confirmed") ||
            (o.status === "confirmed" && c.status === "complete"))),
      "Invalid transition",
    );
    o.status = c.status;
  } else if (c.kind === "branch") {
    ensure(admin);
    ensure(
      !s.branches.some((x) => x.code === c.code),
      "รหัสซ้ำ / Duplicate branch",
    );
    plan(c.plan);
    if (c.application) {
      const o = s.orders.find((o) => o.id === c.application);
      ensure(o && o.type === "apply" && o.status === "pending");
      o.status = "complete";
      s.grants.push({ branch: c.code, user: o.user, role: "Owner" });
    }
    s.branches.push({
      ...branchSchema().parse({ ...c, active: true }),
      products: [],
      sales: [],
      entries: [],
      shifts: [],
      tickets: [],
      flags: [],
    });
  } else {
    ensure(b && role !== "Customer");
    const current = b.revision ?? 0;
    ensure(revision === undefined || current === revision, "Stale branch");
    if (c.kind !== "grant") b.revision = current + 1;
    const manager = admin || role === "Owner" || role === "Manager";
    const till = manager || role === "Staff";
    const shift = b.shifts.find((x) => !x.end);
    if (c.kind === "license") {
      ensure(admin && c.code === branch);
      plan(c.plan);
      Object.assign(b, branchSchema().parse(c));
    } else if (c.kind === "grant") {
      ensure(admin);
      s.grants = s.grants.filter(
        (g) =>
          g.branch !== branch || g.user !== c.user || g.role === "Super Admin",
      );
      if (c.role !== "Customer")
        s.grants.push({ branch, user: c.user, role: c.role });
    } else {
      ensure(
        active(b, +new Date(at)),
        "สาขาถูกระงับหรือหมดอายุ / License inactive",
      );
      switch (c.kind) {
        case "walletMode":
        case "walletRate":
        case "walletTopup":
        case "walletRequest":
        case "walletReview": {
          ensure(
            admin ||
              (c.kind === "walletRequest" &&
                (role === "Owner" || role === "Manager")),
          );
          b.wallet ??= {
            enabled: false,
            rates: [],
            movements: [],
            requests: [],
          };
          const w = b.wallet;
          if (c.kind === "walletMode") {
            ensure(!c.enabled || w.rates.length > 0);
            w.enabled = c.enabled;
            break;
          }
          if (c.kind === "walletRate") {
            const r = c.rate;
            w.rates = w.rates.filter(
              (x) => x.carrier !== r.carrier || x.maxGrams !== r.maxGrams,
            );
            ensure(w.rates.length < 150);
            w.rates.push(r);
            break;
          }
          if (c.kind === "walletRequest") {
            ensure(
              !w.requests.some(
                (x) =>
                  x.id === id ||
                  (x.reference === c.reference && x.status !== "declined"),
              ) &&
                !w.movements.some((m) => m.reference === c.reference) &&
                w.requests.filter((x) => x.status === "pending").length < 50,
              "ตรวจเลขอ้างอิงและรายการรออนุมัติ / Check requests",
            );
            w.requests.unshift({
              id,
              at,
              amount: c.amount,
              reference: c.reference,
              status: "pending",
            });
            break;
          }
          let ref: string;
          let amount: number;
          if (c.kind === "walletReview") {
            const request = w.requests.find((x) => x.id === c.request);
            ensure(request && request.status === "pending");
            request.status = c.approve ? "approved" : "declined";
            if (!c.approve) break;
            amount = request.amount;
            ref = request.reference;
          } else {
            if (c.initialRates) {
              ensure(
                !w.rates.length &&
                  new Set(
                    c.initialRates.map((r) => r.carrier + "/" + r.maxGrams),
                  ).size === c.initialRates.length,
              );
              w.rates = c.initialRates;
              w.enabled = true;
            }
            ref = c.reference;
            amount = c.amount;
          }
          ensure(
            !s.branches.some(
              (x) =>
                x.wallet?.movements.some((m) => m.reference === ref) ||
                (x.code === b.code &&
                  x.wallet?.requests.some(
                    (q) => q.status === "pending" && q.reference === ref,
                  )) ||
                x.paidPackage?.reference === ref ||
                x.settlements?.some((r) => r.reference === ref),
            ),
            "เลขอ้างอิงซ้ำ / Duplicate reference",
          );
          ensure(Number.isSafeInteger(walletBalance(b) + amount));
          w.movements.unshift({
            id,
            at,
            kind: "credit",
            delta: amount,
            reference: ref,
          });
          break;
        }
        case "sandboxMarkup": {
          ensure(admin);
          if (c.amount === null) delete b.sandboxMarkup;
          else b.sandboxMarkup = c.amount;
          break;
        }
        case "shares": {
          ensure(admin);
          b.shares = { system: c.system, referral: c.referral };
          break;
        }
        case "packagePaid":
        case "settlement": {
          ensure(admin);
          ensure(
            !s.branches.some(
              (x) =>
                x.wallet?.movements.some((m) => m.reference === c.reference) ||
                x.paidPackage?.reference === c.reference ||
                x.settlements?.some((r) => r.reference === c.reference),
            ),
            "เลขอ้างอิงซ้ำ / Duplicate reference",
          );
          if (c.kind === "packagePaid") {
            ensure(!b.paidPackage, "บันทึกค่าแพ็กเกจแล้ว / Already recorded");
            const bp = sharesOf(b).referral;
            const reward = c.referrer ? shareAmount(c.amount, bp) : 0;
            if (c.referrer) {
              const inviter = s.branches.find((x) => x.code === c.referrer);
              ensure(
                inviter && inviter !== b && active(inviter, Date.parse(at)),
              );
              inviter.revision = (inviter.revision ?? 0) + 1;
              inviter.rewards ??= [];
              inviter.rewards.unshift({ id, at, amount: reward });
            }
            b.paidPackage = {
              at,
              reference: c.reference,
              amount: c.amount,
              plan: b.plan,
              referrer: c.referrer,
              bp,
              reward,
            };
          } else {
            const balance = balances(b);
            ensure(
              c.amount <=
                (c.side === "collect" ? balance.due : balance.payable),
              "เกินยอดคงค้าง / Exceeds balance",
            );
            b.settlements ??= [];
            b.settlements.unshift({
              id,
              at,
              side: c.side,
              amount: c.amount,
              reference: c.reference,
            });
          }
          break;
        }
        case "draft": {
          ensure(
            admin &&
              c.month === day(at).slice(0, 7) &&
              ["Basic", "Pro", "Enterprise"].includes(b.plan),
          );
          ensure(
            c.plan === b.plan &&
              c.price === plan(b.plan).price &&
              !b.drafts?.some((x) => x.month === c.month),
            "Check draft",
          );
          b.drafts ??= [];
          b.drafts.unshift({
            month: c.month,
            plan: b.plan,
            price: c.price,
            at,
            id,
          });
          break;
        }
        case "removeRate":
        case "rate": {
          ensure(admin || role === "Owner");
          const key = c.kind === "rate" ? c.rate : c;
          const rates = (b.rates ?? []).filter(
            (x) => x.carrier !== key.carrier || x.maxGrams !== key.maxGrams,
          );
          if (c.kind === "rate") {
            ensure(
              c.rate.discount <= c.rate.fee + c.rate.packing &&
                rates.length < 150,
              "Check rate",
            );
            rates.push(c.rate);
          } else ensure(rates.length !== b.rates?.length && b.rates);
          b.rates = rates;
          break;
        }
        case "product":
          ensure(manager);
          ensure(
            !b.products.some((p) => p.sku === c.sku),
            "SKU ซ้ำ / Duplicate SKU",
          );
          b.products.push(c);
          break;
        case "stock": {
          const p = b.products.find((x) => x.sku === c.sku);
          ensure(manager && p && p.qty + c.qty <= 1000000);
          p.qty += c.qty;
          break;
        }
        case "open":
          ensure(till && !shift, "ตรวจสอบกะ / Check shift");
          b.shifts.unshift({ id, start: at, opening: c.amount });
          break;
        case "close":
          ensure(till && shift);
          Object.assign(shift, {
            end: at,
            closing: c.amount,
            expected: shiftCash(b, shift.id),
          });
          break;
        case "sale": {
          ensure(till && shift, "กรุณาเปิดกะ / Open shift first");
          ensure(
            c.items.length || c.parcel || c.packing,
            "ไม่มีรายการ / Empty basket",
          );
          ensure(!b.sales.some((r) => r.id === id));
          if (c.parcel && b.wallet?.enabled) {
            const tariff = walletRate(b, c.parcel.carrier, c.parcel.weight);
            ensure(
              tariff?.cost &&
                tariff.sell === c.creditCharge &&
                tariff.sell === c.parcel.cost,
              "ตรวจราคาสมาชิก / Check wallet price",
            );
            ensure(
              walletBalance(b) >= tariff.sell,
              "เครดิตไม่พอ / Insufficient credit",
            );
            b.wallet.movements.unshift({
              id,
              at,
              kind: "charge",
              delta: -tariff.sell,
              receipt: id,
              providerCost: tariff.cost,
            });
          } else ensure(c.creditCharge === undefined);
          const calc = calculate(b, c);
          ensure(c.tender >= calc.total, "เงินสดไม่พอ / Insufficient cash");
          if (c.parcel?.tracking) checkTracking(b, c.parcel.tracking);
          for (const line of calc.items) {
            const p = b.products.find((p) => p.sku === line.sku);
            ensure(p);
            p.qty -= line.qty;
          }
          const bp = sharesOf(b).system;
          const share =
            c.parcel && !c.creditCharge
              ? {
                  bp,
                  amount: shareAmount(
                    c.parcel.fee - c.parcel.cost - c.discount,
                    bp,
                  ),
                }
              : undefined;
          b.sales.unshift({ ...c, ...calc, id, at, shift: shift.id, share });
          break;
        }
        case "void": {
          const receipt = b.sales.find((r) => r.id === c.id);
          ensure(manager && receipt && canVoid(b, receipt));
          for (const item of receipt.items) {
            const product = b.products.find((p) => p.sku === item.sku);
            ensure(product && product.qty + item.qty <= 1000000);
            product.qty += item.qty;
          }
          if (receipt.creditCharge) {
            const w = b.wallet;
            const charge = w?.movements.find(
              (m) => m.receipt === c.id && m.kind === "charge",
            );
            ensure(
              w &&
                charge?.providerCost &&
                -charge.delta === receipt.creditCharge &&
                !w.movements.some(
                  (m) => m.kind === "refund" && m.receipt === c.id,
                ),
            );
            w.movements.unshift({
              id,
              at,
              kind: "refund",
              delta: -charge.delta,
              receipt: c.id,
              providerCost: -charge.providerCost,
            });
          }
          receipt.voided = { at, by: user, reason: c.reason };
          break;
        }
        case "ledger":
          ensure(
            (manager || role === "Accountant") && shift,
            "ตรวจสอบกะและสิทธิ์ / Check shift and permission",
          );
          b.entries.unshift({ ...c, id, at, shift: shift.id });
          break;
        case "parcel": {
          const r = b.sales.find((r) => r.id === c.id);
          ensure(r?.parcel && !r.voided);
          if (c.action === "settle") {
            ensure(
              (manager || role === "Accountant") &&
                r.parcel.cod &&
                !r.settled &&
                !r.returned,
            );
            r.settled = c.reference;
          } else {
            ensure(till);
            if (c.action === "tracking") {
              ensure(
                !r.parcel.tracking && /^[a-zA-Z0-9-]{1,60}$/.test(c.reference),
              );
              checkTracking(b, c.reference);
              r.parcel.tracking = c.reference;
            }
            if (c.action === "pickup") {
              ensure(
                !r.pickup && !r.returned && r.parcel.tracking,
                "ตรวจสอบเลขพัสดุ / Check tracking",
              );
              r.pickup = c.reference;
            }
            if (c.action === "return") {
              ensure(!r.returned && !r.settled);
              r.returned = c.reference;
            }
          }
          break;
        }
        case "flag":
          ensure(admin);
          b.flags = b.flags.filter((f) => f !== c.service);
          if (c.on) b.flags.push(c.service);
          break;
        case "ticket":
          b.tickets.unshift({ id, note: c.note, resolved: false });
          break;
        case "resolve": {
          const t = b.tickets.find((t) => t.id === c.id);
          ensure(manager && t);
          t.resolved = true;
          break;
        }
      }
    }
  }
  s.audit.unshift({
    at,
    user,
    branch: c.kind === "branch" ? c.code : branch,
    kind: c.kind,
    id,
  });
  return s;
}
function checkTracking(b: Branch, number: string) {
  ensure(
    !b.sales.some(
      (x) => x.parcel?.tracking.toUpperCase() === number.toUpperCase(),
    ),
    "เลขพัสดุซ้ำ / Duplicate tracking",
  );
}
export function summary(b: Branch, date: string) {
  const sales = b.sales.filter((r) => !r.voided && day(r.at).startsWith(date)),
    entries = b.entries.filter((r) => day(r.at).startsWith(date));
  const sum = (type: string) =>
    entries.filter((x) => x.type === type).reduce((a, r) => a + r.amount, 0);
  const revenue = sales.reduce((a, r) => a + r.total, 0),
    profit = revenue - sales.reduce((a, r) => a + r.cost, 0);
  return {
    sales,
    revenue,
    profit,
    systemFee: sales.reduce((sum, r) => sum + (r.share?.amount ?? 0), 0),
    parcels: sales.filter((r) => r.parcel).length,
    income: sum("income"),
    expense: sum("expense"),
    commission: sum("commission"),
    cod: b.sales.reduce(
      (a, r) =>
        a + (!r.voided && !r.settled && !r.returned ? (r.parcel?.cod ?? 0) : 0),
      0,
    ),
  };
}
