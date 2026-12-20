import { createRoot } from "react-dom/client";
import { useEffectEvent, useEffect, useRef, useState } from "react";
import {
  PackagePlus,
  PackageSearch,
  Settings2,
  ChartNoAxesCombined,
  Store as StoreIcon,
  BookOpen,
  ReceiptText,
  Clock3,
  RefreshCw,
  WalletCards,
  Boxes,
  MapPin,
  CloudCheck,
  ClipboardList,
  ArrowUpRight,
} from "lucide-react";
import {
  day,
  envelope,
  shiftCash,
  summary,
  type Command,
  type Store,
  type Receipt,
  type Order,
} from "./domain";
import {
  AppContext,
  Card,
  Field,
  Form,
  get,
  money,
  useShop,
  when,
  type Page,
} from "./ui";
import { Pos, Shift, Finance, Parcels, Paper, Stock } from "./pos";
import { Dashboard } from "./dashboard";
import { CreditWallet } from "./wallet-view";
import { PostalLookup } from "./area-picker";
import { BranchRates } from "./business";
import "./style.css";
import "./counter.css";

type Snapshot = { version: number; state: Store };
const nav = [
  ["dashboard", "หน้าร้าน", StoreIcon],
  ["pos", "รับพัสดุ", PackagePlus],
  ["parcels", "ค้นหาบิล", PackageSearch],
  ["reports", "รายงาน", ChartNoAxesCombined],
  ["branches", "จัดการ", Settings2],
] as const;
const extra = [
  ["finance", "เงินสดและกะ", Clock3],
  ["stock", "สินค้าและกล่อง", Boxes],
  ["wallet", "เครดิตสาขา", WalletCards],
  ["stuek", "ค้นหารหัสไปรษณีย์", MapPin],
  ["audit", "ประวัติการบันทึก", ClipboardList],
] as const;
const actions: Partial<Record<Command["kind"], string>> = {
  open: "เปิดกะ",
  close: "ปิดกะ",
  sale: "ขายหน้าร้าน",
  void: "ยกเลิกบิล",
  stock: "เพิ่มสต๊อก",
  product: "เพิ่มสินค้า",
  ledger: "รายรับรายจ่าย",
  rate: "ตั้งราคาขนส่ง",
  removeRate: "ลบเรต",
  parcel: "ปรับสถานะพัสดุ",
  walletTopup: "เติมเครดิต",
  walletRate: "กำหนดเรตสมาชิก",
  walletMode: "โหมดเครดิต",
  branch: "เพิ่มสาขา",
  license: "แก้ชื่อสาขา",
};
const labels = [...nav, ...extra];
function Home() {
  const { b, go, preview } = useShop();
  const x = summary(b, day());
  const current = b.shifts.find((h) => !h.end);
  return (
    <>
      <section className="cc-banner">
        <div className="cc-top">
          <span>ยอดขายวันนี้</span>
          <span className="cc-badge">{current ? "เปิดกะแล้ว" : "ยังไม่เปิดกะ"}</span>
        </div>
        <strong>{money(x.revenue)}</strong>
        <div className="cc-numbers">
          <span>
            พัสดุวันนี้<b>{x.parcels} ชิ้น</b>
          </span>
          <span>
            กำไรขั้นต้น<b>{money(x.profit)}</b>
          </span>
          <span>
            COD ค้างรับ<b>{money(x.cod)}</b>
          </span>
        </div>
      </section>
      {current ? (
        <div className="card cc-primary">
          <div>
            <span>เงินสดที่ควรมี</span>
            <strong>{money(shiftCash(b, current.id))}</strong>
          </div>
          <button className="primary" onClick={() => go("pos")}>
            <PackagePlus />
            รับพัสดุใหม่
          </button>
        </div>
      ) : (
        <Shift />
      )}
      <div className="cc-links">
        {extra.slice(0, 4).map(([page, label, I]) => (
          <button key={page} onClick={() => go(page)}>
            <I />
            {label}
          </button>
        ))}
      </div>
      <Card title="บิลล่าสุด" extra={<ReceiptText />}>
        {!b.sales.length && <p>ยังไม่มีบิลในสาขานี้ เปิดกะเพื่อเริ่มรับพัสดุหรือขายสินค้า</p>}
        {b.sales.slice(0, 6).map((r) => (
          <button className="cc-sale" key={r.id} onClick={() => preview(r)}>
            <span>
              {r.parcel?.carrier ?? "สินค้าหน้าร้าน"}{" "}
              <small>#{r.id.slice(0, 8)}</small>
              <small>
                {when(r.at)} ·{" "}
                {r.voided ? "ยกเลิกแล้ว" : r.parcel?.tracking || "บันทึกแล้ว"}
              </small>
            </span>
            <b>{r.voided ? "—" : money(r.total)}</b>
          </button>
        ))}
      </Card>
      <div className="cc-helper">
        <BookOpen />
        <span>
          บันทึกค่าส่งตามเรตร้าน และกรอกเลขพัสดุที่ขนส่งออกให้ภายหลังได้ ใบพิมพ์ใช้ภายในร้าน
        </span>
      </div>
    </>
  );
}
function Setup() {
  const { b, go, save, select } = useShop();
  const fixed = {
    plan: "SOFTWARE",
    setup: 0,
    contract: "",
    equipment: "",
    until: "9999-12-31",
  };
  return (
    <>
      <div className="cc-links">
        {extra.map(([page, title, Icon]) => (
          <button key={page} onClick={() => go(page)}>
            <Icon />
            {title}
          </button>
        ))}
      </div>
      <Card title="ข้อมูลสาขา" extra={<b>{b.code}</b>}>
        <Form
          action="บันทึกชื่อร้าน"
          submit={(d) =>
            save({
              kind: "license",
              active: true,
              code: b.code,
              name: get(d, "name"),
              ...fixed,
            })
          }
        >
          <Field name="name" label="ชื่อบนใบเสร็จ" value={b.name} />
        </Form>
        <details>
          <summary>เพิ่มสาขาที่เจ้าของดูแล</summary>
          <Form
            action="เพิ่มสาขา"
            submit={async (d) => {
              const code = get(d, "code").toUpperCase();
              const id = await save({
                kind: "branch",
                code,
                name: get(d, "branchName"),
                ...fixed,
              });
              if (id) select(code);
              return id;
            }}
          >
            <Field name="code" label="รหัสสาขา" hint="STK-02" />
            <Field name="branchName" label="ชื่อสาขา" />
          </Form>
        </details>
      </Card>
      <BranchRates />
      <Card title="สิทธิ์และข้อมูลร้าน">
        <p>
          ข้อมูลสาขาทั้งหมดอยู่ในบัญชีเจ้าของ เก็บในฐานข้อมูลออนไลน์แยกจากเว็บทดลอง
          ใช้เมนูรายงานเพื่อดาวน์โหลดยอดขายรายวันหรือรายเดือน
        </p>
        <p>
          ระบบบันทึกเงินที่รับหน้าเคาน์เตอร์และเครดิตภายในร้าน
          การรับเงินจริงและจองส่งดำเนินการผ่านช่องทางของร้านและบริษัทขนส่ง
        </p>
        <a href="/signout-with-chatgpt" target="_top">
          ออกจากระบบ <ArrowUpRight />
        </a>
      </Card>
    </>
  );
}
function Bills() {
  const { b, preview } = useShop();
  const [term, find] = useState("");
  const [limit, more] = useState(10);
  const shown = b.sales.filter((x) =>
    [x.id, x.parcel?.tracking, x.parcel?.receiver, x.parcel?.sender].some((t) =>
      t?.toLowerCase().includes(term.trim().toLowerCase().replace(/^#/, "")),
    ),
  );
  return (
    <>
      <Parcels />
      <Card title="ใบเสร็จทั้งหมด" extra={<ReceiptText />}>
        <input
          aria-label="ค้นหาเลขบิล"
          value={term}
          onChange={(e) => find(e.target.value)}
          placeholder="เลขบิล ชื่อ หรือเลขพัสดุ"
        />
        {!shown.length && <p>ยังไม่มีบิลที่ตรงกัน</p>}
        {shown.slice(0, limit).map((r) => (
          <button key={r.id} className="cc-sale" onClick={() => preview(r)}>
            <span>
              #{r.id.slice(0, 8)} · {r.parcel?.carrier ?? "สินค้า"}
              <small>
                {when(r.at)} {r.voided ? "ยกเลิกแล้ว" : ""}
              </small>
            </span>
            {money(r.total)}
          </button>
        ))}
        {limit < shown.length && (
          <button onClick={() => more(limit + 20)}>แสดงเพิ่ม</button>
        )}
      </Card>
    </>
  );
}
function Counter() {
  const [snapshot, set] = useState<Snapshot>();
  const [page, show] = useState<Page>("dashboard");
  const [code, pick] = useState("");
  const [busy, wait] = useState(false);
  const [failed, fail] = useState(false);
  const [err, error] = useState(""),
    [toast, say] = useState("");
  const [doc, preview] = useState<Receipt | Order>();
  const [date, tick] = useState(day());
  const generation = useRef(0),
    locked = useRef(false),
    version = useRef(-1);
  const pending = useRef<
    { payload: string; key: string; body: string } | undefined
  >(undefined);
  function accept(data: Snapshot) {
    if (!data?.state?.branches?.length || data.version < version.current)
      return;
    version.current = data.version;
    set(data);
    fail(false);
  }
  async function sync(force = false) {
    if (locked.current) return;
    const n = ++generation.current;
    try {
      const r = await fetch(
        "/api/register" + (force ? "" : "?after=" + version.current),
        {
          headers: { "X-Express": "counter-v1" },
          cache: "no-store",
          signal: AbortSignal.timeout(14000),
        },
      );
      if (n !== generation.current) return;
      if (r.status === 204) {
        fail(false);
        return;
      }
      if (!r.ok) throw Error();
      const data = await r.json();
      if (n === generation.current) {
        accept(data);
        if (force) error("");
      }
    } catch {
      if (n === generation.current) fail(true);
    }
  }
  const refreshStore = useEffectEvent((force = false) => sync(force));
  useEffect(() => {
    refreshStore(true);
    const refresh = () => {
      if (!document.hidden) {
        tick(day());
        refreshStore();
      }
    };
    const id = setInterval(refresh, 45000);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(id);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => say(""), 2800);
    return () => clearTimeout(id);
  }, [toast]);
  const unavailable = (
    <div role="alert" className="cc-error">
      เชื่อมต่อข้อมูลร้านไม่ได้ ตรวจอินเทอร์เน็ตและบัญชีที่เข้าสู่ระบบก่อนบันทึก
      <button onClick={() => sync(true)}>ลองอีกครั้ง</button>
      <a href="/signin-with-chatgpt?return_to=/" target="_top">
        เข้าสู่ระบบ
      </a>
    </div>
  );
  if (!snapshot)
    return (
      <div className="app cc-load">
        <b>CHAYLUEKLAB EXPRESS</b>
        {failed ? unavailable : <p>กำลังเปิดข้อมูลร้าน…</p>}
      </div>
    );
  const { state: s } = snapshot,
    b = s.branches.find((x) => x.code === code) ?? s.branches[0];
  const shift = b.shifts.find((x) => !x.end);
  const go = (p: Page) => {
    if (locked.current) return;
    show(p);
    preview(undefined);
    error("");
    window.scrollTo(0, 0);
  };
  const select = (c: string) => {
    pick(c);
    preview(undefined);
    error("");
    window.scrollTo(0, 0);
  };
  const save = async (command: Command) => {
    if (locked.current || failed) return;
    const payload = JSON.stringify([b.code, command]);
    if (pending.current && pending.current.payload !== payload) {
      error("มีรายการที่ยังไม่ทราบผล ตรวจรายการล่าสุดก่อนบันทึกใหม่");
      return;
    }
    const key = pending.current?.key ?? crypto.randomUUID();
    const input = envelope.safeParse({
      key,
      branch: b.code,
      revision: b.revision ?? 0,
      command,
    });
    if (!input.success) {
      error(
        "ตรวจข้อมูลให้ครบและถูกต้อง · " + input.error.issues[0].path.join(" / "),
      );
      return;
    }
    const body =
      pending.current?.body ??
      JSON.stringify({ ...input.data, version: snapshot.version });
    pending.current = { body, payload, key };
    locked.current = true;
    generation.current++;
    wait(true);
    error("");
    try {
      const r = await fetch("/api/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Express": "counter-v1",
        },
        body,
        signal: AbortSignal.timeout(25000),
      });
      if (r.status === 412) {
        pending.current = undefined;
        locked.current = false;
        await sync(true);
        error("ข้อมูลเปลี่ยนจากอีกเครื่อง กรุณาตรวจบิลและยอดล่าสุดแล้วกดยืนยันอีกครั้ง");
        return;
      }
      if (!r.ok && r.status >= 500) throw Error();
      const data = await r.json();
      if (!r.ok) {
        pending.current = undefined;
        error(
          data.error && /^[ก-๙ ]+$/.test(data.error)
            ? data.error
            : "บันทึกไม่ได้ โปรดตรวจข้อมูลและสิทธิ์ของสาขา",
        );
        return;
      }
      accept(data);
      pending.current = undefined;
      say(
        command.kind === "open"
          ? "เปิดกะเรียบร้อย"
          : command.kind === "close"
            ? "ปิดกะเรียบร้อย"
            : "บันทึกแล้ว",
      );
      if (command.kind === "open") goAfterSave("pos");
      return key;
    } catch {
      error("ยังไม่ได้รับคำยืนยัน โปรดตรวจบิลล่าสุดก่อนลองซ้ำ");
    } finally {
      locked.current = false;
      wait(false);
    }
  };
  function goAfterSave(view: Page) {
    show(view);
    window.scrollTo(0, 0);
  }
  const paper =
    doc?.kind === "sale" ? b.sales.find((x) => x.id === doc.id) : undefined;
  const inactive = async () => {
    throw Error("ใช้ช่องทางขนส่งของร้าน");
  };
  return (
    <AppContext.Provider
      value={{
        b,
        s,
        admin: true,
        manager: true,
        till: true,
        finance: true,
        role: "Super Admin",
        user: "owner",
        go,
        select,
        t: (th) => th,
        save,
        preview,
        quote: inactive,
        shipment: inactive,
        refreshShop: () => sync(true),
      }}
    >
      <div className="app counter-app">
        <header>
          <div className="cc-logo">
            <svg viewBox="0 0 42 38" role="img" aria-label="CLS">
              <path fill="#1e64f4" d="M11 3H42L36 12H5ZM6 15H33L27 23H0Z" />
              <path fill="#12b9a1" d="M12 26H38L32 35H6Z" />
            </svg>
            <div>
              CHAYLUEKLAB <b>EXPRESS</b>
            </div>
          </div>
          <button
            aria-label="รีเฟรชข้อมูล"
            disabled={busy}
            onClick={() => sync(true)}
          >
            {failed ? <RefreshCw /> : <CloudCheck />}
            {failed ? "ลองอีกครั้ง" : "ออนไลน์"}
          </button>
        </header>
        <main>
          <div className="content">
            <div className="cc-location">
              <div>
                <small>
                  {new Date(date + "T12:00:00+07:00").toLocaleDateString(
                    "th-TH",
                    {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                      timeZone: "Asia/Bangkok",
                    },
                  )}
                </small>
                <h1>{labels.find((x) => x[0] === page)?.[1]}</h1>
              </div>
              <select
                aria-label="เลือกสาขา"
                value={b.code}
                disabled={busy}
                onChange={(e) => select(e.target.value)}
              >
                {s.branches.map((br) => (
                  <option key={br.code} value={br.code}>
                    {br.name} · {br.code}
                  </option>
                ))}
              </select>
            </div>
            {failed && unavailable}
            <fieldset disabled={busy || failed} key={b.code + ":" + page}>
              {page === "dashboard" && <Home />}
              {page === "pos" && <Pos key={shift?.id ?? "closed"} />}
              {page === "parcels" && <Bills />}
              {page === "reports" && <Dashboard report />}
              {page === "finance" && <Finance />}
              {page === "wallet" && <CreditWallet />}
              {page === "branches" && <Setup />}
              {page === "stock" && <Stock />}
              {page === "stuek" && <PostalLookup />}
              {page === "audit" && (
                <Card title="ประวัติสาขา">
                  {s.audit
                    .filter((x) => x.branch === b.code)
                    .slice(0, 200)
                    .map((a) => (
                      <div className="line" key={a.id}>
                        {actions[a.kind as Command["kind"]] ?? a.kind}
                        <small>
                          {when(a.at)} · #{a.id.slice(0, 8)}
                        </small>
                      </div>
                    ))}
                  {!s.audit.length && <p>ยังไม่มีรายการ</p>}
                </Card>
              )}
            </fieldset>
          </div>
        </main>
        <nav className="cc-nav noPrint">
          {nav.map(([p, label, I]) => (
            <button
              key={p}
              disabled={busy}
              aria-current={
                page === p ||
                (p === "branches" && extra.some((x) => x[0] === page))
                  ? "page"
                  : undefined
              }
              onClick={() => go(p)}
            >
              <I />
              {label}
            </button>
          ))}
        </nav>
        {paper && <Paper doc={paper} close={() => preview(undefined)} />}
        {err && (
          <div role="alert" className="cc-float noPrint">
            {err}
            {pending.current ? (
              <button
                onClick={() => {
                  location.reload();
                }}
              >
                ตรวจยอดล่าสุด
              </button>
            ) : (
              <button onClick={() => error("")}>ปิด</button>
            )}
          </div>
        )}
        {(busy || toast) && (
          <div className="toast noPrint" role="status">
            {busy ? "กำลังบันทึก…" : toast}
          </div>
        )}
      </div>
    </AppContext.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<Counter />);
if ("serviceWorker" in navigator && location.protocol === "https:")
  navigator.serviceWorker.register("/sw.js").catch(() => {});
