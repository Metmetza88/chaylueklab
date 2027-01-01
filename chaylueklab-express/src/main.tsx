import { createRoot } from "react-dom/client";
import { useEffectEvent, useEffect, useRef, useState } from "react";
import {
  Scale,
  LayoutDashboard,
  ShoppingCart,
  Package,
  Boxes,
  Wallet,
  CreditCard,
  HandCoins,
  ChartNoAxesCombined,
  Store as Shop,
  Layers,
  ClipboardList,
  Headphones,
  Grid2x2,
  Sparkles,
  History,
  Menu,
  Moon,
  Sun,
  RotateCcw,
  ChevronDown,
  LogOut,
  RefreshCw,
  Plus,
  ScanBarcode,
  ChevronRight,
  Globe,
  PanelLeftClose,
} from "lucide-react";
import { createClient } from "@supabase/supabase-js";
import {
  initial,
  roleOf,
  apply,
  envelope,
  type Store,
  type Command,
  type Order,
  type Receipt,
} from "./domain";
import { demoUser, seed } from "./demo";
import { AppContext, demo, type Page, when, Field, Empty } from "./ui";
import { Dashboard } from "./dashboard";
import { Pos, Stock, Finance, Parcels, Paper } from "./pos";
import {
  Branches,
  Plans,
  Orders,
  Support,
  Services,
  Assistant,
} from "./business";
import { CreditWallet } from "./wallet-view";
import { Stuek } from "./stuek-view";
import { Fees } from "./fees";
import "./style.css";
import { Activation, localStore } from "./install";
const dbKey = "chaylueklab.demo.v1";
const auth =
  !demo &&
  import.meta.env.VITE_SUPABASE_URL &&
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
    ? createClient(
        import.meta.env.VITE_SUPABASE_URL,
        import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        { auth: { persistSession: false, detectSessionInUrl: false } },
      )
    : null;
function load() {
  if (!demo) return initial();
  const data = localStorage.getItem(dbKey);
  if (data) return JSON.parse(data) as Store;
  const s = seed();
  localStorage.setItem(dbKey, JSON.stringify(s));
  return s;
}
function Brand() {
  return (
    <div className="brand">
      <svg width="39" height="39" viewBox="0 0 42 38" fill="currentColor">
        <path d="M11 3H42L36 12H5Z" />
        <path d="M6 15H33L27 23H0Z" fill="#6cbbff" />
        <path d="M12 26H38L32 35H6Z" />
      </svg>
      <div>
        CHAYLUEKLAB<div>EXPRESS</div>
      </div>
    </div>
  );
}
function App() {
  const [signup, register] = useState(false);
  const [first, firstRun] = useState(false);
  useEffect(() => {
    if (!localStore) return;
    const controller = new AbortController();
    fetch("/ready", { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        if ((await r.json()).installed === false) {
          firstRun(true);
          register(true);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          error("ตรวจสอบการเชื่อมต่อฐานข้อมูล / Check database connection");
      });
    return () => controller.abort();
  }, []);
  const [en, lang] = useState(false),
    [dark, theme] = useState(false),
    [open, menu] = useState(false),
    [compact, collapse] = useState(false);
  const t = (th: string, eng: string) => (en ? eng : th);
  const [, refresh] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => refresh((x) => x + 1), 60000);
    return () => clearInterval(timer);
  }, []);
  const [s, update] = useState(load),
    [code, selectCode] = useState(""),
    [page, navigate] = useState<Page>(
      demo && location.hash === "#wallet"
        ? "wallet"
        : demo && location.hash === "#pos"
          ? "pos"
          : demo && location.hash === "#stuek"
            ? "stuek"
            : "dashboard",
    ),
    [paper, preview] = useState<Receipt | Order>(),
    [user, login] = useState(demo ? demoUser : ""),
    [busy, loading] = useState(false),
    [message, notify] = useState(""),
    [err, error] = useState(""),
    [tick, resetView] = useState(0);
  const [syncFailed, setSyncFailed] = useState(false);
  const generation = useRef(0);
  const lock = useRef(false),
    retry = useRef<{ key: string; payload: string; revision: number } | null>(
      null,
    );
  const b = s.branches.find((x) => x.code === code) ?? s.branches[0];
  const branch = b?.code ?? "HQ";
  const role = roleOf(s, branch, user),
    admin = role === "Super Admin",
    manager = admin || role === "Owner" || role === "Manager",
    till = manager || role === "Staff",
    finance = manager || role === "Accountant",
    staff = !!b && role !== "Customer";
  const go = (p: Page) => {
    navigate(p);
    menu(false);
    error("");
    window.scrollTo(0, 0);
  };
  const select = (x: string) => {
    selectCode(x);
    menu(false);
    preview(undefined);
  };
  useEffect(() => {
    if (!message) return;
    const h = setTimeout(() => notify(""), 2600);
    return () => clearTimeout(h);
  }, [message]);
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "th";
  }, [en]);
  useEffect(() => {
    if (!demo) return;
    const sync = (e: StorageEvent) => {
      if (e.key === dbKey) {
        update(load());
        preview(undefined);
      }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  function clearUser() {
    generation.current++;
    update(initial());
    login("");
    select("");
    go("dashboard");
    setSyncFailed(false);
    retry.current = null;
  }
  async function request<T = Store>(body?: unknown, signal?: AbortSignal) {
    const start = generation.current;
    const token = (await auth?.auth.getSession())?.data.session?.access_token;
    const r = await fetch("/api/shop", {
      signal: signal ?? AbortSignal.timeout(25000),
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (start !== generation.current || signal?.aborted)
      throw Error("Cancelled");
    if (r.status === 401 && user) {
      clearUser();
      throw Error(
        t("เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง", "Session expired. Sign in again."),
      );
    }
    if (r.status === 412) {
      retry.current = null;
      update(await request());
      preview(undefined);
      throw Error(
        t(
          "มีข้อมูลใหม่จากเครื่องอื่น ยังไม่ได้บันทึก โปรดตรวจสอบอีกครั้ง",
          "Updated on another device. Check before saving again.",
        ),
      );
    }
    if (!r.ok)
      throw Error(
        r.status === 429
          ? "429"
          : t(
              "ตรวจสอบสิทธิ์ กะ ข้อมูลซ้ำ หรือการเชื่อมต่อ",
              "Check permissions, shift, duplicates or connection",
            ) +
              " (" +
              r.status +
              ")",
      );
    const result = (
      r.headers.get("content-type") === "application/pdf"
        ? await r.blob()
        : await r.json()
    ) as T;
    if (start !== generation.current || signal?.aborted)
      throw Error("Cancelled");
    return result;
  }
  const syncRequest = useEffectEvent((signal: AbortSignal) =>
    request(undefined, signal),
  );
  // A read started before a foreground operation must never replace its result.
  useEffect(() => {
    if (demo || !user) return;
    const controller = new AbortController();
    let reading = false;
    async function sync() {
      if (document.hidden || lock.current || reading) return;
      reading = true;
      const start = generation.current;
      try {
        const next = await syncRequest(
          AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
        );
        if (start !== generation.current || controller.signal.aborted) return;
        update(next);
        setSyncFailed(false);
      } catch {
        if (start === generation.current && !controller.signal.aborted)
          setSyncFailed(true);
      } finally {
        reading = false;
      }
    }
    const timer = setInterval(sync, 20000);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
    };
  }, [user]);
  async function action(task: () => Promise<string>) {
    if (lock.current) return;
    generation.current++;
    lock.current = true;
    loading(true);
    error("");
    try {
      return await task();
    } catch (e) {
      error(e instanceof Error ? e.message : t("บันทึกไม่ได้", "Save failed"));
    } finally {
      loading(false);
      lock.current = false;
    }
  }
  function save(command: Command) {
    return action(async () => {
      const payload = JSON.stringify([branch, command]);
      const key =
        retry.current?.payload === payload
          ? retry.current.key
          : crypto.randomUUID();
      const revision =
        retry.current?.key === key
          ? retry.current.revision
          : (b?.revision ?? 0);
      const parsed = envelope.safeParse({ key, command, branch, revision });
      if (!parsed.success)
        throw Error(
          t("กรุณาตรวจข้อมูล", "Invalid input") +
            " · " +
            parsed.error.issues[0].path.join(" / "),
        );
      retry.current = { key, payload, revision };
      const next = demo
        ? apply(load(), parsed.data, user)
        : await request(parsed.data);
      if (demo) localStorage.setItem(dbKey, JSON.stringify(next));
      update(next);
      setSyncFailed(false);
      retry.current = null;
      notify(t("บันทึกเรียบร้อย", "Saved"));
      return key;
    });
  }
  function reset() {
    if (!confirm(t("ล้างข้อมูลทดลองในเครื่องนี้และเริ่มใหม่?", "Reset local demo?")))
      return;
    localStorage.removeItem(dbKey);
    update(load());
    retry.current = null;
    select("");
    resetView(tick + 1);
    go("dashboard");
    notify("Reset DEMO ✓");
  }
  const sections = [
    [
      t("หน้าร้าน", "Workspace"),
      [
        ["dashboard", LayoutDashboard, t("ภาพรวม", "Overview"), staff],
        [
          "pos",
          ShoppingCart,
          t("ขายหน้าร้าน POS", "Point of sale"),
          staff && till,
        ],
        ["wallet", CreditCard, t("เครดิตร้านสมาชิก", "Member wallet"), staff],
        ["stuek", Scale, t("เทียบราคาจากสตึก", "Stuek rates"), staff && till],
        ["parcels", Package, t("จัดการพัสดุ", "Parcels"), staff],
        ["stock", Boxes, t("สินค้าและสต๊อก", "Inventory"), staff],
        ["finance", Wallet, t("การเงินและกะ", "Cash & shifts"), staff],
        ["reports", ChartNoAxesCombined, t("รายงาน", "Reports"), staff],
      ],
    ],
    [
      t("จัดการธุรกิจ", "Business"),
      [
        [
          "fees",
          HandCoins,
          t("ค่าระบบและค่าแนะนำ", "Fees & referrals"),
          staff && (admin || role === "Owner" || role === "Accountant"),
        ],
        ["branches", Shop, t("สาขาและสิทธิ์", "Branches"), admin || staff],
        ["packages", Layers, t("แพ็กเกจแฟรนไชส์", "Franchise plans"), true],
        [
          "orders",
          ClipboardList,
          t("คำขอและคำสั่งซื้อ", "Requests & orders"),
          true,
        ],
        ["services", Grid2x2, t("บริการเสริม", "Services"), staff],
      ],
    ],
    [
      t("เครื่องมือ", "Tools"),
      [
        ["assistant", Sparkles, t("ผู้ช่วยร้านค้า", "Assistant"), staff],
        ["support", Headphones, t("คู่มือและช่วยเหลือ", "Help & support"), staff],
        ["audit", History, t("ประวัติการใช้งาน", "Audit log"), admin || manager],
      ],
    ],
  ] as const;
  const nav = sections.flatMap((x) => [...x[1]]),
    current = nav.find((n) => n[0] === page && n[3]) ?? nav.find((n) => n[3])!;
  const view = current[0];
  const currentPaper =
    paper?.kind === "sale"
      ? b?.sales.find((r) => r.id === paper.id)
      : s.orders.find((o) => o.id === paper?.id);
  const account = (
    <div className="flex">
      <button className="icon" aria-label="Language" onClick={() => lang(!en)}>
        <Globe />
        {en ? "TH" : "EN"}
      </button>
      <button className="icon" aria-label="Theme" onClick={() => theme(!dark)}>
        {dark ? <Sun /> : <Moon />}
      </button>
    </div>
  );
  const alert = err && (
    <div role="alert">
      <button className="alert" onClick={() => error("")}>
        {err} ×
      </button>
    </div>
  );
  if (!user)
    return (
      <div className={localStore ? "login storeLogin" : "login"}>
        <Brand />
        <section className="card">
          {account}
          {localStore && (
            <span className="pill">
              {t("ระบบร้าน • บันทึกบนเครื่องนี้", "Store • Local database")}
            </span>
          )}
          <h2>
            {first
              ? t("ตั้งค่าเจ้าของร้าน", "Set up your store")
              : signup && localStore
                ? t("ลงทะเบียนพนักงาน", "Staff registration")
                : t("เข้าสู่ระบบ", "Sign in")}
          </h2>
          {!auth ? (
            "Supabase configuration required"
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const d = new FormData(e.currentTarget);
                action(async () => {
                  if (signup && localStore) {
                    const result = await fetch("/store/enroll", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(Object.fromEntries(d)),
                    });
                    if (!result.ok)
                      throw Error(
                        t(
                          "ตรวจรหัสเชิญ อีเมล และความยาวรหัสผ่าน",
                          "Check code, email and password length",
                        ),
                      );
                    firstRun(false);
                    register(false);
                  } else if (signup) {
                    const result = await auth.auth.signUp({
                      email: String(d.get("email")),
                      password: String(d.get("password")),
                    });
                    if (result.error)
                      throw Error(t("ลงทะเบียนไม่ได้", "Registration failed"));
                    register(false);
                    error(
                      t("ตรวจสอบอีเมลและเข้าสู่ระบบ", "Check email and sign in"),
                    );
                    return "ok";
                  }
                  const r = await auth.auth.signInWithPassword({
                    email: String(d.get("email")),
                    password: String(d.get("password")),
                  });
                  if (r.error)
                    throw Error(t("เข้าสู่ระบบไม่สำเร็จ", "Login failed"));
                  update(await request());
                  login(r.data.user.id);
                  return "ok";
                });
              }}
            >
              {localStore && signup && <Activation t={t} first={first} />}
              <Field name="email" mode="email" label="Email" />
              <Field name="password" mode="password" label="Password" />
              <button className="primary" disabled={busy}>
                {signup && localStore
                  ? first
                    ? t("สร้างร้านและเข้าสู่ระบบ", "Create store")
                    : t("ยืนยันรหัสเชิญ", "Join branch")
                  : signup
                    ? t("สมัครบัญชีลูกค้า", "Register")
                    : t("เข้าสู่ระบบ", "Sign in")}
              </button>
              {!first && (
                <button type="button" onClick={() => register(!signup)}>
                  {signup
                    ? t("เข้าสู่ระบบ", "Sign in")
                    : localStore
                      ? t("ใช้รหัสเชิญ", "Redeem code")
                      : t("สมัครสมาชิก", "Sign up")}
                </button>
              )}
            </form>
          )}
        </section>
        {alert}
      </div>
    );
  return (
    <AppContext.Provider
      value={{
        t,
        s,
        b,
        role,
        admin,
        manager,
        till,
        finance,
        user,
        go,
        select,
        save,
        invite:
          localStore && admin
            ? async (role) => {
                const token = (await auth?.auth.getSession())?.data.session
                  ?.access_token;
                const r = await fetch("/store/invite", {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    Authorization: "Bearer " + token,
                  },
                  body: JSON.stringify({ role, branch }),
                });
                if (!r.ok) throw Error();
                return (await r.json()).token;
              }
            : undefined,
        shipment: async (data) => {
          const result = await request<
            import("./carriers").SandboxJob | { status: string } | Blob
          >({ shipment: { ...data, branch } });
          return result;
        },
        refreshShop: async () => {
          if (!demo) update(await request());
        },
        quote: (data) =>
          request<import("./carriers").SandboxPrice[]>({
            sandboxPrices: { ...data, branch },
          }),
        preview,
      }}
    >
      <div
        className={
          "app " +
          (dark ? "dark " : "") +
          (open ? "opened " : "") +
          (compact ? "compact" : "")
        }
      >
        {open && (
          <button
            aria-label="Close"
            className="scrim"
            onClick={() => menu(false)}
          />
        )}
        <aside>
          <Brand />
          <nav>
            {sections.map(
              ([heading, list]) =>
                list.some((n) => n[3]) && (
                  <div key={heading}>
                    <h4>{heading}</h4>
                    {list.map(
                      ([key, Icon, name, visible]) =>
                        visible && (
                          <button
                            key={key}
                            title={name}
                            className={view === key ? "active" : ""}
                            onClick={() => go(key)}
                          >
                            <Icon />
                            <span>{name}</span>
                            {view === key && <ChevronRight />}
                          </button>
                        ),
                    )}
                  </div>
                ),
            )}
          </nav>
          <footer>
            {demo ? (
              <button onClick={reset} title="Reset Demo">
                <RotateCcw />
                <span>Reset Demo</span>
              </button>
            ) : (
              <button
                disabled={busy}
                onClick={() => {
                  clearUser();
                  void auth?.auth.signOut({ scope: "local" });
                }}
              >
                <LogOut />
                {t("ออกจากระบบ", "Logout")}
              </button>
            )}
            <small>WORAMET AI LAB</small>
          </footer>
        </aside>
        <main>
          <header>
            <button
              aria-label="Menu"
              className="icon mobile"
              onClick={() => menu(true)}
            >
              <Menu />
            </button>
            <button
              className="icon wide"
              aria-label="Sidebar"
              onClick={() => collapse(!compact)}
            >
              <PanelLeftClose />
            </button>
            {b && (
              <label className="branch">
                <Shop />
                <select
                  aria-label="Branch"
                  value={branch}
                  onChange={(e) => select(e.target.value)}
                >
                  {s.branches.map((x) => (
                    <option key={x.code} value={x.code}>
                      {x.name}
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </label>
            )}
            <div className="tools">
              {demo ? (
                <span className="demo">DEMO</span>
              ) : (
                <button
                  className="icon"
                  aria-label="Refresh"
                  onClick={() =>
                    action(async () => {
                      update(await request());
                      setSyncFailed(false);
                      return "ok";
                    })
                  }
                >
                  <RefreshCw />
                </button>
              )}
              {account}
              <span className="avatar">{role.slice(0, 2).toUpperCase()}</span>
            </div>
          </header>
          <div className="content">
            <div className="heading">
              <div>
                <h1>
                  {view === "dashboard"
                    ? t("ภาพรวมร้านค้า", "Store overview")
                    : current[2]}
                </h1>
                <small>
                  {new Date().toLocaleDateString(t("th-TH", "en-GB"), {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    timeZone: "Asia/Bangkok",
                  })}{" "}
                  · {role}
                </small>
              </div>
              {staff && till && view !== "pos" && (
                <div className="flex">
                  {view !== "parcels" && (
                    <button onClick={() => go("parcels")}>
                      <ScanBarcode />
                      {t("ค้นหาพัสดุ", "Find parcel")}
                    </button>
                  )}
                  <button className="primary" onClick={() => go("pos")}>
                    <Plus />
                    {t("รับพัสดุ", "New parcel")}
                  </button>
                </div>
              )}
            </div>
            {demo && (
              <div className="demoNote">
                {t(
                  "ข้อมูลตัวอย่าง · ทดลองบนอุปกรณ์นี้เท่านั้น กรุณาอย่าใส่ข้อมูลจริง",
                  "Sample data · Local demo only. Do not enter real personal data.",
                )}
              </div>
            )}
            {syncFailed && (
              <p role="alert">
                {t(
                  "ซิงก์ไม่ได้ ข้อมูลอาจเก่า กดรีเฟรชก่อนทำรายการ",
                  "Sync unavailable. Refresh before continuing.",
                )}
              </p>
            )}
            <fieldset
              disabled={busy || syncFailed}
              key={JSON.stringify([branch, role, view, tick])}
            >
              {view === "dashboard" && <Dashboard />}
              {view === "wallet" && <CreditWallet />}
              {view === "stuek" && (
                <Stuek
                  key={JSON.stringify([
                    b.code,
                    b.revision,
                    b.sandboxAccess,
                    b.sandboxMarkup,
                    admin,
                  ])}
                />
              )}
              {view === "reports" && <Dashboard report />}
              {view === "pos" && (
                <Pos key={b?.shifts.find((x) => !x.end)?.id ?? "closed"} />
              )}
              {view === "stock" && <Stock />}
              {view === "parcels" && <Parcels />}
              {view === "finance" && <Finance />}
              {view === "fees" && <Fees />}
              {view === "branches" && <Branches />}
              {view === "packages" && <Plans />}
              {view === "orders" && <Orders />}
              {view === "services" && <Services />}
              {view === "support" && <Support />}
              {view === "assistant" && <Assistant />}
              {view === "audit" && (
                <section className="card">
                  {!s.audit.length && <Empty />}
                  {s.audit.map((x) => (
                    <div className="line" key={x.user + x.id}>
                      {when(x.at)} · {x.branch} · {x.kind}
                      <small>{x.user}</small>
                    </div>
                  ))}
                </section>
              )}
            </fieldset>
          </div>
        </main>
        {alert}
        {(message || busy) && (
          <div className="toast" role="status">
            {busy ? t("กำลังบันทึก…", "Saving…") : message}
          </div>
        )}
        {currentPaper && (
          <Paper doc={currentPaper} close={() => preview(undefined)} />
        )}
      </div>
    </AppContext.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if ("serviceWorker" in navigator && location.protocol === "https:")
  navigator.serviceWorker.register("/sw.js").catch(() => {});
