import { useEffect, useRef, useState } from "react";
import { ArrowRight, Download, Scale } from "lucide-react";
import type { SandboxPrice } from "./carriers";
import { PostalLookup } from "./area-picker";
import { localStore } from "./install";
import { active } from "./domain";
import {
  bestByCarrier,
  destinations,
  preferred,
  testParcels,
  weights,
} from "./stuek";
import { baht, Card, demo, Field, Form, money, useShop } from "./ui";

type Result = { index: number; rates: (SandboxPrice | undefined)[] };
const districtNames = ["กรุงเทพฯ", "เชียงใหม่", "หาดใหญ่"];
const names = ["Bangkok", "Chiang Mai", "Hat Yai"];
// This fixture is separate from quotes. Never fall back to it on a failed request.
function sample(index: number, markup: number | undefined): SandboxPrice[] {
  const basis = [
    [2000, 2200, 2800],
    [2600, 2400, 3100],
    [3200, 3300, 3100],
  ][Math.floor(index / 3)];
  return preferred.map(({ label, codes }, col) => {
    const cost = basis[col] + [0, 500, 1900][index % 3];
    return {
      carrier: label,
      code: codes[0],
      cost,
      sell: markup ? cost + markup : null,
    };
  });
}

export function Stuek() {
  const { b, t, admin, quote, save, go } = useShop();
  const [destination, setDestination] = useState("0");
  const [weight, setWeight] = useState("1");
  const [rows, update] = useState<Result[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const stop = useRef(false);
  const locked = useRef(false);
  useEffect(
    () => () => {
      stop.current = true;
    },
    [],
  );
  const markup = b.sandboxMarkup;
  const ready = !!b.sandboxAccess && !demo;
  const showCost = admin && !preview;
  const enabled = active(b) && (ready || demo);
  const amount = (r: SandboxPrice) => r.sell ?? r.cost ?? 0;
  const dest = (i: number) => t(districtNames[i], names[i]);
  async function check(batch: boolean) {
    if (locked.current || !enabled) return;
    locked.current = true;
    stop.current = false;
    setBusy(true);
    update([]);
    setError("");
    try {
      for (const [index, parcel] of testParcels.entries()) {
        if (
          !batch &&
          (parcel.to.postcode !== destinations[+destination].postcode ||
            parcel.weight !== +weight)
        )
          continue;
        if (stop.current) break;
        const rates = demo ? sample(index, markup) : await quote(parcel);
        if (stop.current) break;
        const selected = bestByCarrier(rates, amount);
        update((previous) => [...previous, { index, rates: selected }]);
      }
    } catch {
      setError(
        t(
          "หยุดเมื่อพบข้อผิดพลาด ตรวจสิทธิ์สาขา คีย์ และการเชื่อมต่อ ผลที่ได้ก่อนหน้านี้ยังแสดงอยู่",
          "Stopped on error. Check access, credentials and connection. Earlier results are shown.",
        ),
      );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  function exportSheet() {
    const lines = [
      "source,from,to,kg,carrier,code,partner_thb" +
        (showCost ? ",cost_thb" : ""),
    ];
    for (const { index, rates } of rows) {
      const p = testParcels[index];
      rates.forEach((r, col) => {
        lines.push(
          [
            demo ? "SIMULATION" : "SANDBOX",
            p.from.postcode,
            p.to.postcode,
            p.weight,
            preferred[col].label,
            r?.code ?? "N/A",
            r?.sell == null ? "" : (r.sell / 100).toFixed(2),
            ...(showCost
              ? [r?.cost === undefined ? "" : (r.cost / 100).toFixed(2)]
              : []),
          ].join(","),
        );
      });
    }
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + lines.join("\r\n")], {
        type: "text/csv;charset=utf-8",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download =
      (demo ? "DEMO" : "SANDBOX") +
      "-Stuek-" +
      (showCost ? "admin" : "partner") +
      ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  return (
    <div className="stuek">
      <PostalLookup />
      <div className="flex pos-credit">
        <button onClick={() => go("wallet")}>
          {t("เปิดกระเป๋าเครดิต", "Open wallet")}
        </button>
      </div>
      <Card
        title={t("สตึก บุรีรัมย์ 31150", "Stuek, Buriram 31150")}
        extra={
          <span className="pill">
            {demo ? t("ราคาสมมติ", "SIMULATION") : "SHIPPOP Sandbox"}
          </span>
        }
      >
        <p>
          {t(
            "กล่อง 15 × 20 × 10 ซม. · ไม่เก็บเงินปลายทาง · ทดสอบเท่านั้น ไม่มีการจองหรือบันทึกยอดขาย",
            "15 × 20 × 10 cm · no COD · test only, no bookings or sales",
          )}
        </p>
        {showCost && (
          <details open={!markup} className="stuek-settings">
            <summary>
              {t("ตั้งส่วนต่างต่อกล่อง", "Branch markup")} · {b.code} ·{" "}
              {markup ? money(markup) : t("ยังไม่ตั้ง", "Not set")}
            </summary>
            <p>
              {t(
                "ราคาสมาชิก = ต้นทุนรวมค่าธรรมเนียม COD + ส่วนต่าง ร้านสมาชิกเห็นเฉพาะราคาขายเมื่อกำหนดส่วนต่างแล้ว",
                "Partner price = cost incl. COD + markup. Set a markup before partners can request prices.",
              )}
            </p>
            <fieldset disabled={busy}>
              <Form
                action={t("บันทึกส่วนต่าง", "Save markup")}
                submit={async (d) => {
                  const n = baht(d.get("markup"));
                  if (n <= 0) {
                    setError(
                      t("ระบุส่วนต่างมากกว่า 0 บาท", "Enter a positive markup"),
                    );
                    return;
                  }
                  return save({ kind: "sandboxMarkup", amount: n });
                }}
              >
                <Field
                  name="markup"
                  label={t("ส่วนต่าง (บาท)", "Markup (THB)")}
                  mode="cash"
                  value={markup ? markup / 100 : undefined}
                  hint={t("เช่น 3.00", "e.g. 3.00")}
                />
              </Form>
              {markup && (
                <button
                  onClick={() => save({ kind: "sandboxMarkup", amount: null })}
                >
                  {t("ปิดราคาสมาชิก", "Disable partner pricing")}
                </button>
              )}
            </fieldset>
          </details>
        )}
        {!enabled && (
          <div className="notice">
            {t(
              "ยังไม่เปิดการตรวจราคาสำหรับสาขานี้ ให้ผู้ดูแลตรวจคีย์ Sandbox สิทธิ์สาขาและส่วนต่าง",
              "Pricing is disabled. Ask an admin to check the Sandbox key, branch access and markup.",
            )}
          </div>
        )}
        {localStore && admin && !ready && (
          <p>
            {t(
              "เครื่องเจ้าของร้าน สาขา STK-01 อ่านวิธีเปิดเช็กราคาที่ START-HERE-TH.txt ใช้เฉพาะคีย์ทดสอบใหม่",
              "For STK-01 on the owner PC, see START-HERE-TH.txt. Use a fresh development key only.",
            )}
          </p>
        )}
        {demo && (
          <div className="notice">
            {t(
              "ราคาสาธิตทุกตัวเป็นตัวเลขสมมติ ตั้งส่วนต่างก่อนดูราคาสมาชิก",
              "All rates are fictional. Save a markup to preview partner prices.",
            )}
          </div>
        )}
        <fieldset disabled={busy || !enabled}>
          <div className="fields">
            <label>
              {t("ปลายทาง", "Destination")}
              <select
                value={destination}
                onChange={(e) => {
                  setDestination(e.target.value);
                  update([]);
                  setError("");
                }}
              >
                {destinations.map((d, i) => (
                  <option key={d.postcode} value={i}>
                    {dest(i)} · {d.postcode}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("น้ำหนัก (กก.)", "Weight (kg)")}
              <select
                value={weight}
                onChange={(e) => {
                  setWeight(e.target.value);
                  update([]);
                  setError("");
                }}
              >
                {weights.map((w) => (
                  <option key={w}>{w}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex">
            <button className="primary" onClick={() => check(false)}>
              <Scale />
              {t("เทียบราคา", "Compare rates")}
            </button>
            <button onClick={() => check(true)}>
              {t("ตรวจครบ 9 กรณี", "Check all 9")}
              <ArrowRight />
            </button>
          </div>
        </fieldset>
        {busy && (
          <button
            onClick={() => {
              stop.current = true;
              setError(t("หยุดแล้ว", "Stopped"));
            }}
          >
            {t("หยุดหลังคำขอนี้", "Stop after this request")}
          </button>
        )}
        {error && <p role="alert">{error}</p>}
      </Card>
      {!!rows.length && (
        <Card
          title={t("ผลการเปรียบเทียบ", "Results") + " · " + rows.length}
          extra={
            <button disabled={busy} onClick={exportSheet}>
              <Download />
              CSV
            </button>
          }
        >
          {admin && !!markup && (
            <div className="flex">
              <button
                aria-pressed={preview}
                onClick={() => setPreview(!preview)}
              >
                {preview
                  ? t("ดูต้นทุนผู้ดูแล", "Show admin costs")
                  : t("ดูแบบร้านสมาชิก", "Preview partner prices")}
              </button>
            </div>
          )}
          <p>
            {showCost && t("CSV ผู้ดูแลมีต้นทุน · ", "Admin CSV includes costs · ")}
            {t(
              "เลือกราคาต่ำสุดที่พบของแต่ละขนส่ง ข้ามขนส่งที่ไม่มีเรต",
              "Lowest eligible service per courier. Missing rates are excluded.",
            )}
          </p>
          {rows.map(({ index, rates }) => {
            const p = testParcels[index];
            const min = Math.min(
              ...rates.flatMap((r) => (r ? [amount(r)] : [])),
            );
            return (
              <section key={index} className="stuek-row">
                <h3>
                  {dest(Math.floor(index / 3))} · {p.to.postcode} · {p.weight}{" "}
                  kg
                </h3>
                <div className="stuek-grid">
                  {preferred.map(({ label }, i) => {
                    const r = rates[i];
                    const best = r !== undefined && amount(r) === min;
                    return (
                      <div key={label} className={best ? "stuek-best" : ""}>
                        <b>
                          {label} {r?.code && <small>{r.code}</small>}
                        </b>
                        {r ? (
                          <>
                            {r.sell != null && (
                              <span>
                                {t("ราคาสมาชิก", "Partner")}{" "}
                                <strong>{money(r.sell)}</strong>
                              </span>
                            )}
                            {showCost && r.cost !== undefined && (
                              <span>
                                {t("ทุน", "Cost")} {money(r.cost)}
                              </span>
                            )}
                            {best && <b>{t("ต่ำสุดที่พบ", "Lowest available")}</b>}
                          </>
                        ) : (
                          <span>{t("ไม่มีเรต", "No rate")}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </Card>
      )}
    </div>
  );
}
