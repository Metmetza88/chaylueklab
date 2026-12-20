import {
  createContext,
  useContext,
  type ReactNode,
  type FormEvent,
} from "react";
import { Inbox } from "lucide-react";
import type { Store, Branch, Role, Command, Receipt, Order } from "./domain";
export const counter = import.meta.env.VITE_COUNTER === "1";
export const demo = import.meta.env.VITE_MODE !== "shop";
export type Page =
  | "dashboard"
  | "wallet"
  | "stuek"
  | "pos"
  | "parcels"
  | "stock"
  | "finance"
  | "fees"
  | "reports"
  | "branches"
  | "packages"
  | "orders"
  | "support"
  | "services"
  | "assistant"
  | "audit";
export type Locale = (th: string, en: string) => string;
type Context = {
  t: Locale;
  s: Store;
  b: Branch;
  role: Role;
  admin: boolean;
  manager: boolean;
  till: boolean;
  finance: boolean;
  user: string;
  go: (p: Page) => void;
  select: (code: string) => void;
  save: (c: Command) => Promise<string | undefined>;
  invite?: (role: string) => Promise<string>;
  shipment: (
    data: Record<string, unknown>,
  ) => Promise<import("./carriers").SandboxJob | { status: string } | Blob>;
  refreshShop: () => Promise<void>;
  quote: (
    data: Record<string, unknown>,
  ) => Promise<import("./carriers").SandboxPrice[]>;
  preview: (value: Receipt | Order) => void;
};
export const AppContext = createContext<Context | null>(null);
export function useShop() {
  const c = useContext(AppContext);
  if (!c) throw Error();
  return c;
}
export const money = (n: number) =>
  "฿" +
  (n / 100).toLocaleString("en-US", {
    minimumFractionDigits: n % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
export const when = (at: string) =>
  new Date(at).toLocaleString("en-GB", {
    timeZone: "Asia/Bangkok",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
export const baht = (x: FormDataEntryValue | null) =>
  Math.round(Number(x) * 100);
export function Field({
  label,
  name,
  mode = "text",
  value,
  optional = false,
  options,
  hint,
}: {
  label: string;
  name: string;
  mode?: string;
  value?: string | number;
  optional?: boolean;
  options?: readonly string[];
  hint?: string;
}) {
  return (
    <label>
      {label}
      {options ? (
        <select name={name} defaultValue={value}>
          {options.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      ) : (
        <input
          type={mode === "cash" || mode === "qty" ? "number" : mode}
          min={mode === "qty" ? 1 : 0}
          maxLength={160}
          step={mode === "qty" ? 1 : "0.01"}
          name={name}
          defaultValue={value}
          required={!optional}
          placeholder={hint}
        />
      )}
    </label>
  );
}
export function Form({
  submit,
  children,
  action,
}: {
  submit: (data: FormData) => Promise<unknown>;
  children: ReactNode;
  action: string;
}) {
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    if (await submit(new FormData(f))) f.reset();
  }
  return (
    <form onSubmit={send}>
      <div className="fields">{children}</div>
      <button className="primary">{action}</button>
    </form>
  );
}
export const get = (data: FormData, key: string) =>
  String(data.get(key) ?? "").trim();
export function Empty() {
  const { t } = useShop();
  return (
    <div className="empty">
      <Inbox />
      {t("ยังไม่มีรายการ", "No records yet")}
    </div>
  );
}
export function Card({
  title,
  extra,
  children,
  style = "",
}: {
  title: string;
  extra?: ReactNode;
  children?: ReactNode;
  style?: string;
}) {
  return (
    <section className={"card " + style}>
      <div className="row">
        <h3>{title}</h3>
        {extra}
      </div>
      {children}
    </section>
  );
}
