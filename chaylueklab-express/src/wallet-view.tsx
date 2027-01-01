import { useState } from "react";
import { CreditCard } from "lucide-react";
import { carriers, day, active } from "./domain";
import {
  counter,
  money,
  when,
  Card,
  useShop,
  Form,
  Field,
  get,
  baht,
} from "./ui";
import { walletBalance, walletDay } from "./wallet";

export function CreditWallet({ back }: { back?: () => void } = {}) {
  const { s, b, t, admin, role, till, save, go } = useShop();
  const [chosen, choose] = useState("");
  const [all, toggle] = useState(false);
  const [warning, warn] = useState("");
  const [count, show] = useState(15);
  const w = b.wallet;
  const date = chosen || day();
  const totals = walletDay(admin && all ? s.branches : [b], date);
  const balance = walletBalance(b);
  const pending = w?.requests.filter((r) => r.status === "pending") ?? [];
  const interactive = active(b);
  const canRequest = role === "Owner" || role === "Manager";
  const first = !w?.rates.length;
  const entries = w?.movements ?? [];
  const suggested = [2000, 2200, 2800].map((cost, i) => ({
    carrier: carriers[i],
    maxGrams: 3000,
    cost,
    sell: cost + 300,
  }));
  const review = async (request: string, approve: boolean, amount: number) => {
    if (
      confirm(
        (approve
          ? t("อนุมัติเครดิต ", "Approve credit ")
          : t("ปฏิเสธรายการ ", "Decline request ")) +
          money(amount) +
          " · " +
          b.code +
          "?",
      )
    )
      await save({ kind: "walletReview", request, approve });
  };
  return (
    <div className="wallet-page">
      <div className="wallet-balance">
        <span>
          <CreditCard /> {b.code} · {t("เครดิตคงเหลือ", "Available credit")}
        </span>
        <strong>{money(balance)}</strong>
        <span>
          {w?.enabled
            ? t("หักค่าส่งเมื่อยืนยันบิล", "Auto-debit on parcel sale")
            : t("ยังปิดการหักเครดิต", "Auto-debit off")}
        </span>
        {till && (
          <button onClick={back ?? (() => go("pos"))}>
            {t("ไปหน้ารับพัสดุ", "Go to checkout")}
          </button>
        )}
      </div>
      <p>
        {counter
          ? t(
              "สมุดเครดิตภายในร้าน บันทึกเฉพาะยอดที่ตรวจสอบแล้ว ระบบไม่ได้รับเงินหรือโอนเงินผ่านธนาคาร",
              "Internal ledger. Record verified credits only. No bank transfers.",
            )
          : t(
              "เครดิตทดสอบเท่านั้น ไม่มีการรับเงิน โอนเงิน หรือส่งพัสดุจริง",
              "Test credit only. No deposits, transfers or live shipments.",
            )}
      </p>
      {counter && !w?.enabled && (
        <div className="notice">
          <b>เริ่มใช้เครดิตสาขา</b>
          <p>
            บันทึกยอดที่รับแล้วพร้อมเลขอ้างอิง จากนั้นเพิ่มเรตค่าส่งตามขนส่งและน้ำหนัก
            แล้วกดเปิดหักอัตโนมัติ
          </p>
          <p>ตั้งราคาขายลูกค้าได้ที่เมนูจัดการ หรือกรอกเองตอนรับพัสดุ</p>
        </div>
      )}
      {!counter && admin && interactive && first && (
        <Card title={t("ลองใช้กระเป๋าเงิน", "Try the wallet")}>
          <p>
            {t(
              "เริ่มด้วยเครดิตสมมติ 100 บาท และเปิดหักอัตโนมัติสำหรับกล่องไม่เกิน 3 กก. ราคาเดียวทุกพื้นที่",
              "Start with ฿100 test credit. Enable flat test prices up to 3 kg for all routes.",
            )}
          </p>
          {suggested.map((r) => (
            <div key={r.carrier} className="line">
              {r.carrier}
              <span>
                {t("ทุน", "Cost")} {money(r.cost)} · {t("สมาชิก", "Member")}{" "}
                <b>{money(r.sell)}</b>
              </span>
            </div>
          ))}
          <button
            className="primary"
            onClick={() =>
              save({
                kind: "walletTopup",
                reference: "TEST-" + crypto.randomUUID(),
                amount: 10000,
                initialRates: suggested,
              })
            }
          >
            {t("เติม 100 บาทและใช้เรตตัวอย่าง", "Start with ฿100 test credit")}
          </button>
        </Card>
      )}
      {admin && (
        <Card title={t("กำไรค่าส่งรายวัน", "Daily shipping profit")}>
          <div className="fields">
            <label>
              {t("วันที่ตามเวลาไทย", "Bangkok date")}
              <input
                type="date"
                value={date}
                max={day()}
                onChange={(e) =>
                  choose(e.target.value === day() ? "" : e.target.value)
                }
              />
            </label>
            <label>
              {t("ขอบเขต", "Coverage")}
              <select
                value={all ? "all" : "one"}
                onChange={(e) => toggle(e.target.value === "all")}
              >
                <option value="one">{b.code}</option>
                <option value="all">{t("ทุกสาขา", "All branches")}</option>
              </select>
            </label>
          </div>
          <div className="wallet-stats">
            <div>
              {t("หักค่าส่ง", "Debits")} · {totals.pieces}
              <b>{money(totals.charges)}</b>
            </div>
            <div>
              {t("คืนเครดิต", "Refunds")} · {totals.returns}
              <b>{money(totals.refunds)}</b>
            </div>
            <div>
              {t("ต้นทุนสุทธิ", "Net cost")}
              <b>{money(totals.cost)}</b>
            </div>
            <div>
              {t("กำไรขั้นต้น", "Gross profit")}
              <b data-testid="shipping-profit">{money(totals.profit)}</b>
            </div>
          </div>
          <p>
            {t(
              "กำไรของระบบคิดจากค่าส่งที่หัก ลบยอดคืนและต้นทุนสุทธิ ไม่รวมยอดเติมเครดิต",
              "Platform gross profit excludes top-ups and subtracts refunds and net cost.",
            )}
          </p>
          <small>
            {t("ยอดเติมในวันที่เลือก", "Credits on this date")}{" "}
            {money(totals.credits)}
          </small>
        </Card>
      )}
      {interactive && (admin || canRequest) && (
        <Card
          title={
            admin
              ? t("เติมเครดิตให้สาขา", "Add branch credit")
              : t("ส่งคำขอเติมเครดิต", "Request credit")
          }
        >
          <Form
            action={
              admin
                ? t("ยืนยันเติมเครดิต", "Confirm credit")
                : t("ส่งคำขอ", "Request top-up")
            }
            submit={async (d) => {
              const amount = baht(d.get("creditAmount")),
                reference = get(d, "creditRef");
              warn("");
              if (!amount || !reference) {
                warn(t("กรอกจำนวนและเลขอ้างอิง", "Enter amount and reference"));
                return;
              }
              if (
                !confirm(
                  (admin
                    ? t("เติมเครดิต ", "Add credit ")
                    : t("ขอเติมเครดิต ", "Request ")) +
                    money(amount) +
                    " · " +
                    b.code +
                    "?",
                )
              )
                return;
              return save({
                kind: admin ? "walletTopup" : "walletRequest",
                amount,
                reference,
              });
            }}
          >
            <Field
              name="creditAmount"
              label={t("จำนวน (บาท)", "Credit THB")}
              mode="cash"
            />
            <Field
              name="creditRef"
              label={t("เลขอ้างอิงที่ไม่ซ้ำ", "Unique reference")}
              hint={counter ? "REF-001" : "TEST-001"}
            />
          </Form>
          {warning && <p role="alert">{warning}</p>}
          {pending.length > 0 && <h4>{t("รออนุมัติ", "Pending approval")}</h4>}
          {pending.map((r) => (
            <div key={r.id} className="line">
              <span>
                {r.reference} · {money(r.amount)}
              </span>
              {admin && (
                <div className="flex">
                  <button onClick={() => review(r.id, true, r.amount)}>
                    {t("อนุมัติ", "Approve")}
                  </button>
                  <button onClick={() => review(r.id, false, r.amount)}>
                    {t("ปฏิเสธ", "Decline")}
                  </button>
                </div>
              )}
            </div>
          ))}
          {w?.requests
            .filter((r) => r.status === "declined")
            .slice(0, 5)
            .map((r) => (
              <p key={r.id}>
                {t("ไม่อนุมัติ", "Declined")} · {r.reference} · {money(r.amount)}
              </p>
            ))}
        </Card>
      )}
      <Card title={t("ราคาที่หักจากเครดิต", "Member shipping rates")}>
        <p>
          {t(
            "คิดตามน้ำหนักจริงและขนส่ง ใช้เรตที่ตั้งในหน้านี้ ไม่อิงราคา Sandbox หรือคิดค่าระบบซ้ำ",
            "Uses actual weight and the tariffs below. No Sandbox quotes or extra platform fee.",
          )}
        </p>
        {w?.rates.map((r) => (
          <div key={r.carrier + r.maxGrams} className="line">
            <span>
              {r.carrier} ≤ {r.maxGrams / 1000} kg
            </span>
            <span>
              {admin && r.cost !== undefined && (
                <small>
                  {t("ทุน", "Cost")} {money(r.cost)} ·{" "}
                </small>
              )}
              <b>{money(r.sell)}</b>
            </span>
          </div>
        ))}
        {admin && interactive && (
          <>
            {!first && (
              <button
                className={counter && !w?.enabled ? "primary" : ""}
                onClick={() =>
                  save({ kind: "walletMode", enabled: !w?.enabled })
                }
              >
                {w?.enabled
                  ? t("ปิดหักอัตโนมัติ", "Turn off auto-debit")
                  : t("เปิดหักอัตโนมัติ", "Turn on auto-debit")}
              </button>
            )}
            <details open={counter && first ? true : undefined}>
              <summary>{t("เพิ่มหรือเปลี่ยนเรต", "Add or replace a rate")}</summary>
              <Form
                action={t("บันทึกเรต", "Save tariff")}
                submit={async (d) => {
                  const cost = baht(d.get("providerCost")),
                    sell = baht(d.get("memberPrice"));
                  const maxGrams = Number(d.get("grams"));
                  if (!cost || !sell || sell < cost || !maxGrams) {
                    warn(
                      t(
                        "ตรวจน้ำหนักและราคา ราคาสมาชิกต้องไม่น้อยกว่าทุน",
                        "Check weight and ensure the price covers cost.",
                      ),
                    );
                    return;
                  }
                  warn("");
                  return save({
                    kind: "walletRate",
                    rate: {
                      carrier: get(
                        d,
                        "walletCarrier",
                      ) as (typeof carriers)[number],
                      maxGrams,
                      cost,
                      sell,
                    },
                  });
                }}
              >
                <Field
                  label={t("ขนส่ง", "Carrier")}
                  options={[...carriers]}
                  name="walletCarrier"
                />
                <Field
                  label={t("น้ำหนักสูงสุด (กรัม)", "Max grams")}
                  mode="qty"
                  name="grams"
                  value={3000}
                />
                <Field
                  label={t("ต้นทุนบริษัท (บาท)", "Provider cost")}
                  name="providerCost"
                  mode="cash"
                />
                <Field
                  label={t("ราคาสมาชิก (บาท)", "Member price")}
                  name="memberPrice"
                  mode="cash"
                />
              </Form>
              {warning && <p role="alert">{warning}</p>}
            </details>
          </>
        )}
      </Card>
      <Card title={t("ประวัติเครดิต", "Credit history")}>
        {!entries.length && <p>{t("ยังไม่มีรายการ", "No entries")}</p>}
        {entries.slice(0, count).map((r) => (
          <div key={r.id + r.kind} className="line">
            <span>
              {r.kind === "credit"
                ? t("เติมเครดิต", "Top-up")
                : r.kind === "charge"
                  ? t("หักค่าส่ง", "Shipping debit")
                  : t("คืนเครดิต", "Reversal")}{" "}
              · {when(r.at)}
              <br />
              <small>
                {r.receipt ? "#" + r.receipt.slice(0, 8) : r.reference}
              </small>
            </span>
            <b>
              {r.delta > 0 ? "+" : "−"}
              {money(Math.abs(r.delta))}
            </b>
          </div>
        ))}
        {entries.length > count && (
          <button onClick={() => show(count + 15)}>
            {t("ดูรายการเพิ่ม", "Show more")}
          </button>
        )}
      </Card>
    </div>
  );
}
