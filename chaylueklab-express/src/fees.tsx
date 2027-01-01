import { active, balances, sharesOf } from "./domain";
import {
  useShop,
  Card,
  Form,
  Field,
  get,
  baht,
  money,
  when,
  Empty,
  demo,
} from "./ui";

export function Fees() {
  const { b, s, admin, t, save } = useShop();
  const { charged, due, earned, payable } = balances(b);
  const { system, referral } = sharesOf(b);
  const canRecord = admin && active(b);
  const referrers = s.branches.filter((x) => x.code !== b.code && active(x));
  const paymentLabel = t("อ้างอิงการโอน", "Transfer reference");
  const collect = t("รับค่าระบบ", "Collect fee"),
    pay = t("จ่ายค่าแนะนำ", "Pay referral");
  const payments = b.settlements ?? [];
  const rows = b.sales.filter((r) => r.share);
  const submitPayment = (side: "collect" | "payout", d: FormData) => {
    const amount = baht(d.get("amount"));
    if (
      !confirm(
        (side === "collect" ? collect : pay) +
          " · " +
          b.code +
          " · " +
          money(amount) +
          "?",
      )
    )
      return Promise.resolve();
    return save({
      kind: "settlement",
      side,
      amount,
      reference: get(d, "reference"),
    });
  };
  return (
    <>
      <div className="notice">
        {demo ? "DEMO • " : ""}
        {t(
          "บันทึกยอดที่ตรวจสอบแล้วเท่านั้น ระบบไม่หักหรือโอนเงินจริง",
          "Record verified amounts only. No money is moved.",
        )}
      </div>
      <div className="feeGrid">
        <Card
          title={
            due < 0
              ? t("เครดิตร้าน", "Store credit")
              : t("ค่าระบบค้างชำระ", "Fees due")
          }
        >
          <strong>{money(Math.abs(due))}</strong>
          <p>
            {t("ค่าระบบสะสม", "Accrued")} {money(charged)} ·{" "}
            {t("รับแล้ว", "Received")} {money(charged - due)}
          </p>
          {canRecord && due > 0 && (
            <Form
              key={due}
              action={collect}
              submit={(d) => submitPayment("collect", d)}
            >
              <Field
                label={t("ยอดรับ (บาท)", "Received THB")}
                name="amount"
                mode="cash"
                value={due / 100}
              />
              <Field label={paymentLabel} name="reference" />
            </Form>
          )}
        </Card>
        <Card title={t("ค่าแนะนำรอจ่าย", "Referrals payable")}>
          <strong>{money(payable)}</strong>
          <p>
            {t("สะสม", "Earned")} {money(earned)} · {t("จ่ายแล้ว", "Paid")}{" "}
            {money(earned - payable)}
          </p>
          {canRecord && payable > 0 && (
            <Form
              key={payable}
              action={pay}
              submit={(d) => submitPayment("payout", d)}
            >
              <Field
                label={t("ยอดจ่าย (บาท)", "Paid THB")}
                name="amount"
                mode="cash"
                value={payable / 100}
              />
              <Field label={paymentLabel} name="reference" />
            </Form>
          )}
        </Card>
      </div>
      <Card title={t("อัตราสาขา", "Branch rates") + " · " + b.code}>
        <p>
          {t("ค่าระบบ", "System fee")} {system / 100}% ·{" "}
          {t("ค่าแนะนำ", "Referral")} {referral / 100}%
        </p>
        <small>
          {t(
            "คิดจากค่าส่งหักทุนขนส่งและส่วนลด ไม่คิดจาก COD สินค้า หรือค่าแพ็ก เปลี่ยนอัตราแล้วมีผลเฉพาะรายการใหม่",
            "Based on shipping less cost and discount. Excludes COD, goods and packing. Changes affect future sales only.",
          )}
        </small>
        {canRecord && (
          <Form
            key={system + "-" + referral}
            action={t("บันทึกอัตรา", "Save rates")}
            submit={(d) =>
              save({
                kind: "shares",
                system: baht(d.get("system")),
                referral: baht(d.get("referral")),
              })
            }
          >
            <Field
              name="system"
              label={t("ค่าระบบ (%)", "Fee (%)")}
              mode="cash"
              value={system / 100}
            />
            <Field
              name="referral"
              label={t("ค่าแนะนำ (%)", "Referral (%)")}
              mode="cash"
              value={referral / 100}
            />
          </Form>
        )}
      </Card>
      {b.paidPackage ? (
        <Card title={t("ค่าแพ็กเกจที่รับแล้ว", "Package received")}>
          <p>
            {when(b.paidPackage.at)} · {b.paidPackage.plan} ·{" "}
            {money(b.paidPackage.amount)} · {b.paidPackage.reference}
          </p>
          {admin && b.paidPackage.referrer && (
            <b>
              {b.paidPackage.referrer} · {b.paidPackage.bp / 100}% ·{" "}
              {money(b.paidPackage.reward)}
            </b>
          )}
        </Card>
      ) : (
        canRecord && (
          <Card title={t("รับค่าแพ็กเกจครั้งแรก", "Initial package payment")}>
            <p>
              {t(
                "เลือกสาขาที่แนะนำร้านนี้ก่อนยืนยัน บันทึกได้ครั้งเดียว",
                "Select the referring branch before confirming. Recorded only once.",
              )}
            </p>
            <Form
              action={t("ยืนยันรับค่าแพ็กเกจ", "Record package payment")}
              submit={async (d) => {
                const referrer = get(d, "referrer") || undefined,
                  amount = baht(d.get("amount"));
                if (
                  !confirm(
                    b.code +
                      " · " +
                      money(amount) +
                      " · " +
                      (referrer ?? "—") +
                      "?",
                  )
                )
                  return;
                return save({
                  kind: "packagePaid",
                  amount,
                  reference: get(d, "reference"),
                  referrer,
                });
              }}
            >
              <Field
                label={t("ยอดรับจริง (บาท)", "Package THB")}
                mode="cash"
                name="amount"
              />
              <Field label={paymentLabel} name="reference" />
              <label>
                {t("สาขาผู้แนะนำ", "Referring branch")}
                <select name="referrer">
                  <option value="">{t("ไม่มี", "None")}</option>
                  {referrers.map((x) => (
                    <option key={x.code} value={x.code}>
                      {x.code} · {x.name}
                    </option>
                  ))}
                </select>
              </label>
            </Form>
          </Card>
        )
      )}
      <Card title={t("ประวัติรับและจ่าย", "Settlement history")}>
        {!payments.length && !b.rewards?.length && <Empty />}
        {payments.map((r) => (
          <div className="line" key={r.id}>
            {when(r.at)} · {r.side === "collect" ? collect : pay} ·{" "}
            {r.reference}
            <b>{money(r.amount)}</b>
          </div>
        ))}
        {b.rewards?.map((r) => (
          <div className="line" key={r.id}>
            {when(r.at)} · {t("ค่าแนะนำเข้า", "Referral earned")}
            <b>{money(r.amount)}</b>
          </div>
        ))}
      </Card>
      <Card title={t("ค่าระบบรายบิล", "Fees per receipt")}>
        {!rows.length && <Empty />}
        {rows.slice(0, 50).map((r) => (
          <div key={r.id} className="line">
            {when(r.at)} · #{r.id.slice(0, 8)} · {r.share!.bp / 100}%{" "}
            <b>{r.voided ? t("ยกเลิก", "Void") : money(r.share!.amount)}</b>
          </div>
        ))}
      </Card>
    </>
  );
}
