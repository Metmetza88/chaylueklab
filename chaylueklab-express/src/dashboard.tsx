import { useState } from "react";
import {
  ArrowRight,
  Package,
  Wallet,
  ChartNoAxesCombined,
  HandCoins,
  CalendarDays,
  ArrowUpRight,
  ArrowDownRight,
  ReceiptText,
  Printer,
  FileDown,
} from "lucide-react";
import { day, summary, carriers, type Receipt } from "./domain";
import { useShop, Card, money, when, Empty, demo } from "./ui";
import { rows, download } from "./io";
const colors = [
  "#2264ff",
  "#ffb32d",
  "#fc5765",
  "#18bba7",
  "#8762ef",
  "#ed7a36",
  "#8597b6",
];
const short = [
  "J&T Express",
  "Flash Express",
  "EMS",
  "KEX",
  "SPX Express",
  "DHL",
  "BEST Express",
];
export function Sales({ sales }: { sales: Receipt[] }) {
  const { t, preview } = useShop();
  return !sales.length ? (
    <Empty />
  ) : (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {[
              t("เลขที่บิล", "Receipt"),
              t("วันเวลา", "Date / Time"),
              t("ขนส่ง", "Carrier"),
              t("เลขติดตาม", "Tracking"),
              t("ยอดสุทธิ", "Total"),
              t("ช่องทาง", "Payment"),
              "",
            ].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sales.map((r) => (
            <tr key={r.id}>
              <td>
                <b>#{r.id.slice(0, 8).toUpperCase()}</b>
              </td>
              <td>{when(r.at)}</td>
              <td>
                {r.parcel ? (
                  <>
                    <i
                      style={{
                        background: colors[carriers.indexOf(r.parcel.carrier)],
                      }}
                    />
                    {r.parcel.carrier}
                  </>
                ) : (
                  "POS"
                )}
              </td>
              <td>{r.parcel?.tracking || "—"}</td>
              <td>
                <b>{money(r.total)}</b>
              </td>
              <td>
                <span className="pill">
                  {r.voided ? t("ยกเลิก", "VOID") : t("เงินสด", "Cash")}
                </span>
              </td>
              <td>
                <button
                  className="icon"
                  aria-label="Receipt"
                  onClick={() => preview(r)}
                >
                  <ReceiptText />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Dashboard({ report = false }: { report?: boolean }) {
  const { t, s, b, go, admin } = useShop();
  const [chosenDate, setDate] = useState(day()),
    [month, setMonth] = useState(false),
    [period, setPeriod] = useState(7),
    [hover, setHover] = useState<number>();
  const date = report ? chosenDate : day();
  const x = summary(b, month ? date.slice(0, 7) : date);
  const ago = (n: number) =>
    day(+new Date(date + "T00:00:00+07:00") - 86400000 * n);
  const series = Array.from({ length: period * 2 }, (_, i) =>
    summary(b, ago(period * 2 - 1 - i)),
  );
  const prev = series.slice(0, period),
    now = series.slice(period);
  const max =
    Math.ceil(Math.max(40000, ...series.map((d) => d.revenue)) / 40000) * 40000;
  const points = (a: typeof now) =>
    a.map((d, i) => [(i * 540) / (period - 1), 174 - (d.revenue * 168) / max]);
  function path(a: typeof now) {
    let line = "";
    points(a).forEach(([x, y], i, p) => {
      const last = p[i - 1];
      if (!last) line = "M0 " + y;
      else {
        const mid = (x + last[0]) / 2;
        line +=
          " C" + mid + " " + last[1] + " " + mid + " " + y + " " + x + " " + y;
      }
    });
    return line;
  }
  const counts = carriers.map(
    (c) => x.sales.filter((r) => r.parcel?.carrier === c).length,
  );
  let offset = 0;
  const labels = [
    t("ยอดขาย", "Sales"),
    t("พัสดุ", "Parcels"),
    t("กำไรขั้นต้น", "Gross profit"),
    t("COD รอกระทบยอด", "Pending COD"),
  ];
  const stats = [x.revenue, x.parcels, x.profit, x.cod];
  const last = [now.at(-2)!.revenue, now.at(-2)!.parcels, now.at(-2)!.profit];
  const data = rows(x.sales, b.code, demo);
  return (
    <>
      {report && (
        <Card title={t("รายงานยอดขาย • THB", "Sales report • THB")}>
          <div className="flex">
            <input
              aria-label="Date"
              type="date"
              value={date}
              max={day()}
              onChange={(e) => {
                if (e.target.value) setDate(e.target.value);
              }}
            />
            <button onClick={() => setMonth(!month)}>
              {month ? t("รายเดือน", "Monthly") : t("รายวัน", "Daily")}
            </button>
            {["CSV", "Excel"].map((n) => (
              <button key={n} onClick={() => download(data, n === "Excel")}>
                <FileDown />
                {n}
              </button>
            ))}
            <button onClick={() => window.print()}>
              <Printer />
              PDF
            </button>
          </div>
          <p>
            {b.name} · {month ? date.slice(0, 7) : date} {demo && " · DEMO"}
          </p>
        </Card>
      )}
      <div className="metrics">
        {stats.map((n, i) => {
          const Icon = [Wallet, Package, ChartNoAxesCombined, HandCoins][i],
            delta = last[i] > 0 ? ((n - last[i]) * 100) / last[i] : null;
          return (
            <div key={labels[i]} className={"metric c" + i}>
              <div className="metricLabel">
                <span className="tile">
                  <Icon />
                </span>
                {labels[i]}
                {i !== 3 && !report && t("วันนี้", " today")}
              </div>
              <strong>{i === 1 ? n : money(n)}</strong>
              {!report && i < 3 ? (
                <small>
                  {delta !== null ? (
                    <span className={delta < 0 ? "down" : "up"}>
                      {delta < 0 ? <ArrowDownRight /> : <ArrowUpRight />}
                      {Math.abs(delta).toFixed(1)}%
                    </span>
                  ) : (
                    "— "
                  )}
                  {t("จากเมื่อวาน", "vs yesterday")}
                </small>
              ) : (
                <small>
                  {i === 3
                    ? t("รวมทุกช่วงเวลา", "All dates")
                    : month
                      ? date.slice(0, 7)
                      : date}
                </small>
              )}
            </div>
          );
        })}
      </div>
      {!report && (
        <div className="charts">
          <Card
            title={t("ภาพรวมยอดขาย", "Sales overview")}
            extra={
              <label className="period">
                <CalendarDays />
                <select
                  aria-label="Period"
                  value={period}
                  onChange={(e) => {
                    setHover(undefined);
                    setPeriod(+e.target.value);
                  }}
                >
                  {[7, 14, 30].map((n) => (
                    <option key={n} value={n}>
                      {n}
                      {t(" วันล่าสุด", " days")}
                    </option>
                  ))}
                </select>
              </label>
            }
          >
            <div className="legend">
              <span>
                <i />
                {t("ช่วงปัจจุบัน", "This period")}
              </span>
              <span>
                <i style={{ background: "#b5c6e6" }} />
                {t("ช่วงก่อนหน้า", "Prior period")}
              </span>
            </div>
            <div
              className="plot"
              onPointerLeave={() => setHover(undefined)}
              onPointerMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setHover(
                  Math.min(
                    period - 1,
                    Math.max(
                      0,
                      Math.round(((e.clientX - r.x) * (period - 1)) / r.width),
                    ),
                  ),
                );
              }}
            >
              {[0, 1, 2, 3, 4].map((i) => (
                <div
                  className="guide"
                  key={i}
                  style={{ top: ((6 + i * 42) / 180) * 100 + "%" }}
                >
                  <span>{(max * (4 - i)) / 400}</span>
                </div>
              ))}
              <svg viewBox="0 0 540 180" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="blue" x1="0" y1="0" x2="0" y2="1">
                    <stop stopColor="#2b72ff" stopOpacity=".22" />
                    <stop offset="1" stopColor="#2b72ff" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={path(now) + " L540 174 H0Z"} fill="url(#blue)" />
                <path
                  d={path(prev)}
                  stroke="#b5c6e6"
                  strokeDasharray="5 5"
                  fill="none"
                  strokeWidth="2.5"
                />
                <path
                  d={path(now)}
                  stroke="#2467ff"
                  strokeWidth="3"
                  fill="none"
                />
              </svg>
              {points(now).map(([px, py], i) => (
                <div
                  key={ago(period - i - 1)}
                  style={{ left: px / 5.4 + "%", top: py / 1.8 + "%" }}
                  className="point"
                >
                  {(period === 7 || hover === i) && <em />}
                  {hover === i && (
                    <b
                      style={{
                        transform:
                          i > period * 0.65
                            ? "translateX(-95%)"
                            : "translateX(-20%)",
                      }}
                    >
                      {ago(period - i - 1)}
                      <br />
                      {money(now[i].revenue)} / {money(prev[i].revenue)}
                    </b>
                  )}
                </div>
              ))}
              <div className="dates">
                {now.map(
                  (_, i) =>
                    i % Math.ceil(period / 7) === 0 && (
                      <span key={ago(period - i - 1)}>
                        {new Date(ago(period - i - 1)).toLocaleDateString(
                          t("th-TH", "en-GB"),
                          {
                            day: "numeric",
                            month: "short",
                            timeZone: "Asia/Bangkok",
                          },
                        )}
                      </span>
                    ),
                )}
              </div>
            </div>
          </Card>
          <Card
            title={t("พัสดุแยกตามขนส่ง", "Parcels by carrier")}
            extra={<small>{t("วันนี้", "Today")}</small>}
          >
            {!x.parcels ? (
              <Empty />
            ) : (
              <div className="donutRow">
                <div className="ring">
                  <svg viewBox="0 0 120 120">
                    {counts.map((n, i) => {
                      const v = (n / x.parcels) * 100;
                      offset += v;
                      return n ? (
                        <circle
                          key={short[i]}
                          cx="60"
                          cy="60"
                          r="49"
                          strokeWidth="16"
                          stroke={colors[i]}
                          fill="none"
                          pathLength="100"
                          strokeDasharray={Math.max(0.1, v - 0.65) + " 100"}
                          strokeDashoffset={v - offset}
                        />
                      ) : null;
                    })}
                  </svg>
                  <div>
                    <strong>{x.parcels}</strong>
                    <small>{t("พัสดุ", "Parcels")}</small>
                  </div>
                </div>
                <div className="list">
                  {counts.map(
                    (n, i) =>
                      n > 0 && (
                        <div key={short[i]}>
                          <span>
                            <i style={{ background: colors[i] }} />
                            {short[i]}
                          </span>
                          <b>{n}</b>
                        </div>
                      ),
                  )}
                </div>
              </div>
            )}
          </Card>
        </div>
      )}
      <Card
        title={
          report
            ? t("รายการขาย", "Sales")
            : t("รายการล่าสุด", "Recent transactions")
        }
        extra={
          !report && (
            <button className="link" onClick={() => go("reports")}>
              {t("ดูทั้งหมด", "View all")}
              <ArrowRight />
            </button>
          )
        }
      >
        <Sales sales={report ? x.sales : b.sales.slice(0, 5)} />
      </Card>
      <Card title={t("สรุปสาขา", "Branch summary")}>
        <div className="fields">
          {[
            [
              t("ยอดขายเดือนนี้", "Monthly sales"),
              summary(b, date.slice(0, 7)).revenue,
            ],
            [t("ค่าระบบ", "System fees"), x.systemFee],
            [t("กำไรหลังค่าระบบ", "Profit after fees"), x.profit - x.systemFee],
            [t("รายรับอื่น", "Other income"), x.income],
            [t("รายจ่าย", "Expenses"), x.expense],
            [t("คอมมิชชัน", "Commission"), x.commission],
          ].map(([k, v]) => (
            <div key={k}>
              {k} <b>{money(+v)}</b>
            </div>
          ))}
        </div>
        {report &&
          counts.map((n, i) => (
            <p key={short[i]}>
              {short[i]} · {n}
            </p>
          ))}
      </Card>
      {admin && (
        <Card title={t("ทุกสาขา", "All branches") + " · " + s.branches.length}>
          <p>
            {t("หมดอายุภายใน 30 วัน", "Expires in 30 days")} ·{" "}
            {
              s.branches.filter(
                (b) =>
                  b.until >= day() &&
                  b.until <= day(Date.now() + 30 * 86400000),
              ).length
            }
          </p>
          {s.branches.map((x) => {
            const y = summary(x, day());
            return (
              <div key={x.code} className="line">
                <b>{x.name}</b>
                <span>
                  {y.parcels} {t("พัสดุ", "parcels")} · {money(y.revenue)}
                </span>
              </div>
            );
          })}
        </Card>
      )}
    </>
  );
}
