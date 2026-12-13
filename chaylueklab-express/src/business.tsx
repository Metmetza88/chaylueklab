import { useState } from "react";
import { Printer, Check, LockKeyhole } from "lucide-react";
import {
  active,
  roles,
  services,
  day,
  summary,
  type Branch,
  type Role,
  type Order,
} from "./domain";
import {
  useShop,
  Card,
  money,
  when,
  Field,
  Form,
  get,
  baht,
  Empty,
} from "./ui";
export function BranchForm({
  branch,
  order,
}: {
  branch?: Branch;
  order?: Order;
}) {
  const { t, s, save } = useShop();
  return (
    <Form
      action={
        branch
          ? t("บันทึก / ต่ออายุ", "Save / Renew")
          : order
            ? t("อนุมัติและสร้างสาขา", "Approve and create")
            : t("สร้างสาขา", "Create branch")
      }
      submit={(d) => {
        const info = {
          name: get(d, "name"),
          code: branch?.code ?? get(d, "code").toUpperCase(),
          until: get(d, "until"),
          plan: get(d, "plan"),
          equipment: get(d, "equipment"),
          contract: get(d, "contract"),
          setup: baht(d.get("setup")),
        };
        return save(
          branch
            ? { ...info, kind: "license", active: get(d, "active") === "on" }
            : { ...info, kind: "branch", application: order?.id },
        );
      }}
    >
      {!branch && (
        <Field name="code" label={t("รหัสสาขา", "Code")} hint="STK-01" />
      )}
      <Field
        name="name"
        label={t("ชื่อร้าน", "Store name")}
        value={branch?.name ?? order?.name}
      />
      <Field
        name="until"
        mode="date"
        label={t("วันสิ้นสุดสิทธิ์", "Expiry")}
        value={branch?.until}
      />
      <Field
        name="plan"
        label={t("แพ็กเกจ", "Plan")}
        options={s.plans.map((p) => p.name)}
        value={branch?.plan ?? order?.plan}
      />
      <Field
        name="contract"
        label={t("อ้างอิงสัญญา", "Contract ref")}
        optional
        value={branch?.contract}
      />
      <Field
        name="equipment"
        label={t("อุปกรณ์", "Equipment")}
        optional
        value={branch?.equipment}
      />
      <Field
        name="setup"
        label={t("ค่าติดตั้ง", "Setup THB")}
        mode="cash"
        value={(branch?.setup ?? 0) / 100}
      />
      {branch && (
        <label>
          <input name="active" type="checkbox" defaultChecked={branch.active} />
          {t("เปิดใช้งาน", "Enabled")}
        </label>
      )}
    </Form>
  );
}
export function Branches() {
  const { b, t, admin, s, select, save } = useShop();
  return (
    <>
      {admin && (
        <Card title={t("เพิ่มสาขา", "Add branch")}>
          <BranchForm />
        </Card>
      )}
      <Card title={t("สิทธิ์การใช้งาน", "Licenses")}>
        {!s.branches.length && <Empty />}
        {s.branches.map((x) => (
          <div key={x.code} className="line">
            <b>
              {x.code} · {x.name}
            </b>
            {x.plan} / {x.until} · {active(x) ? "Active" : "Inactive"}
            <button onClick={() => select(x.code)}>
              {x.code === b?.code ? <Check /> : t("เลือก", "Select")}
            </button>
          </div>
        ))}
      </Card>
      {admin && b && (
        <>
          <Card title={b.code + " • " + t("รายละเอียดสาขา", "Branch details")}>
            <BranchForm
              key={JSON.stringify([
                b.name,
                b.until,
                b.plan,
                b.active,
                b.contract,
                b.equipment,
                b.setup,
              ])}
              branch={b}
            />
          </Card>
          <Card title={t("สิทธิ์พนักงาน", "Team access")}>
            <Form
              action={t("กำหนดสิทธิ์", "Set role")}
              submit={(d) =>
                save({
                  kind: "grant",
                  role: get(d, "role") as Exclude<Role, "Super Admin">,
                  user: get(d, "user"),
                })
              }
            >
              <Field name="user" label="Supabase User UUID" />
              <Field
                name="role"
                label={t(
                  "บทบาท • Customer ยกเลิกสิทธิ์สาขา",
                  "Role • Customer removes access",
                )}
                options={roles}
                value="Staff"
              />
            </Form>
            {s.grants
              .filter((g) => g.branch === b.code)
              .map((g) => (
                <p key={g.user}>
                  {g.role} · {g.user}
                </p>
              ))}
          </Card>
        </>
      )}
    </>
  );
}
export function Plans() {
  const { t, s, save, go, admin } = useShop();
  const [chosen, set] = useState("SOFTWARE");
  const contents = [
    t("ซอฟต์แวร์จัดการร้าน • POS • รายงาน", "Store software • POS • reporting"),
    t(
      "ซอฟต์แวร์ • เครื่องพิมพ์ใบปะหน้า • เครื่องชั่ง • ป้ายร้าน • คู่มือและอบรม",
      "Software • label printer • scale • signage • training",
    ),
    t(
      "ระบบและชุดอุปกรณ์ • เครื่องสแกน • สื่อประชาสัมพันธ์ • ติดตั้ง • ประสานพันธมิตร",
      "Store kit • scanner • marketing • installation • partner assistance",
    ),
  ];
  return (
    <>
      <div className="notice">
        DRAFT ·{" "}
        {t(
          "ราคาสำหรับวางแผนเท่านั้น ยังไม่เปิดขายหรือรับเงิน",
          "Planning prices only • no payments or binding sales",
        )}
      </div>
      <div className="plans">
        {s.plans.map((p, i) => (
          <Card
            key={p.name + p.price}
            title={p.name}
            style={chosen === p.name ? "chosen" : ""}
          >
            <strong>{money(p.price)}</strong>
            {i > 2 && t(" / เดือน", " / month")}
            <p>{contents[i] ?? t("ค่าระบบรายเดือน", "Monthly subscription")}</p>
            <button
              className={chosen === p.name ? "primary" : ""}
              onClick={() => set(p.name)}
            >
              {chosen === p.name ? <Check /> : null}
              {t("เลือกแพ็กเกจ", "Select plan")}
            </button>
            {admin && (
              <details>
                <summary>{t("แก้ไขราคา", "Edit price")}</summary>
                <Form
                  action={t("บันทึก", "Save")}
                  submit={(d) =>
                    save({
                      kind: "plan",
                      plan: p.name,
                      price: baht(d.get("price")),
                    })
                  }
                >
                  <Field
                    label="THB"
                    name="price"
                    mode="cash"
                    value={p.price / 100}
                  />
                </Form>
              </details>
            )}
          </Card>
        ))}
      </div>
      <Card title={chosen + " • " + t("ส่งคำขอ", "New request")}>
        <Form
          action={t("ส่งคำขอ", "Submit request")}
          submit={async (d) => {
            const id = await save({
              kind: "request",
              type: get(d, "type") as Order["type"],
              plan: chosen,
              name: get(d, "name"),
              contact: get(d, "contact"),
            });
            if (id) go("orders");
            return id;
          }}
        >
          <label>
            {t("รายการ", "Request")}
            <select name="type">
              <option value="quote">{t("ขอใบเสนอราคา", "Quotation")}</option>
              <option value="order">{t("สั่งซื้อ (ร่าง)", "Draft order")}</option>
              <option value="apply">
                {t("สมัครตัวแทน", "Apply for franchise")}
              </option>
            </select>
          </label>
          <Field name="name" label={t("ชื่อร้าน", "Business")} />
          <Field name="contact" label={t("ช่องทางติดต่อ", "Contact")} />
        </Form>
      </Card>
    </>
  );
}
export function Orders() {
  const { s, t, admin, save, preview } = useShop();
  return (
    <>
      {!s.orders.length && <Empty />}
      {s.orders.map((o) => (
        <Card
          key={o.id}
          title={o.name + " · " + o.plan + " · " + money(o.price)}
          extra={
            <button onClick={() => preview(o)}>
              <Printer />
              DRAFT
            </button>
          }
        >
          <p>
            {when(o.at)} · {o.type} · {o.contact} ·{" "}
            <span className="pill">{o.status}</span>
          </p>
          {admin && ["pending", "confirmed"].includes(o.status) && (
            <>
              {o.type === "apply" ? (
                <BranchForm order={o} />
              ) : (
                <button
                  onClick={() =>
                    save({
                      kind: "progress",
                      id: o.id,
                      status:
                        o.type === "quote"
                          ? "quoted"
                          : o.status === "pending"
                            ? "confirmed"
                            : "complete",
                    })
                  }
                >
                  {o.type === "quote"
                    ? t("จัดทำใบเสนอราคา", "Prepare quote")
                    : o.status === "pending"
                      ? t("รับคำขอ", "Accept request")
                      : t("ปิดงาน", "Complete")}
                </button>
              )}{" "}
              <button
                onClick={() =>
                  save({ kind: "progress", id: o.id, status: "rejected" })
                }
              >
                {t("ปฏิเสธ", "Reject")}
              </button>
            </>
          )}
        </Card>
      ))}
    </>
  );
}
export function Services() {
  const { b, t, admin, save } = useShop();
  return (
    <Card
      title={t(
        "ตั้งค่าบริการเสริม • ยังไม่เปิดธุรกรรม",
        "Service flags • transactions locked",
      )}
    >
      {services.map((service, i) => (
        <div className="line" key={service}>
          <LockKeyhole />
          {t(
            [
              "ประปา",
              "ไฟฟ้า",
              "โทรศัพท์",
              "ชำระบิล",
              "เติมเงินมือถือ",
              "เติมเกม",
              "ประกันภัย",
              "พ.ร.บ. รถยนต์",
              "พ.ร.บ. รถจักรยานยนต์",
            ][i],
            service,
          )}
          <button
            disabled={!admin}
            onClick={() =>
              save({ kind: "flag", service, on: !b.flags.includes(service) })
            }
          >
            {b.flags.includes(service) ? "ON · Pending API" : "OFF"}
          </button>
        </div>
      ))}
    </Card>
  );
}
export function Support() {
  const { b, t, save, manager } = useShop();
  return (
    <>
      <Card title={t("คู่มือเริ่มงาน", "Quick training")}>
        {[
          t("เปิดกะใน POS ระบุเงินตั้งต้น", "Open POS and enter the float"),
          t(
            "กรอกผู้ส่ง ผู้รับ และยอดตามใบขนส่ง ตรวจทานก่อนยืนยัน",
            "Verify sender, recipient and actual charges before sale",
          ),
          t(
            "พิมพ์ใบเสร็จและบันทึกรอบรับที่เมนูพัสดุ",
            "Print receipt and record pickup under Parcels",
          ),
          t(
            "แยก COD จากเงินขาย ตรวจเงินและปิดกะที่เมนูการเงิน",
            "Separate COD and count cash before closing under Finance",
          ),
        ].map((x, i) => (
          <p key={x}>
            {i + 1}. {x}
          </p>
        ))}
      </Card>
      <Card title="Support">
        <Form
          action={t("แจ้งปัญหา", "Submit ticket")}
          submit={(d) => save({ kind: "ticket", note: get(d, "note") })}
        >
          <Field
            label={t("รายละเอียด (ไม่ใส่ข้อมูลลูกค้า)", "Issue (no customer data)")}
            name="note"
          />
        </Form>
        {b.tickets.map((x) => (
          <div className="line" key={x.id}>
            {x.note}
            {x.resolved ? (
              "Closed"
            ) : manager ? (
              <button onClick={() => save({ kind: "resolve", id: x.id })}>
                {t("ปิดงาน", "Resolve")}
              </button>
            ) : (
              "Open"
            )}
          </div>
        ))}
      </Card>
    </>
  );
}
export function Assistant() {
  const { t, b } = useShop();
  const [index, set] = useState(0);
  const x = summary(b, day());
  const answers = [
    t("ยอดขายวันนี้ ", "Sales today ") +
      money(x.revenue) +
      t(" • กำไรขั้นต้น ", " • Gross profit ") +
      money(x.profit),
    t(
      "ยังไม่มีเรตยืนยัน โปรดตรวจสอบกับขนส่งก่อนเสนอราคา",
      "No verified rates. Check with carrier before quoting.",
    ),
    t("สอบถามบริการแพ็กและจัดส่งได้ที่ ", "Ask about packing and shipping at ") +
      b.name,
    t(
      "ตรวจสินค้าที่ใกล้หมด และเสนอแพ็กตามขนาดที่ลูกค้าต้องการ",
      "Review low stock and offer packaging sized to the parcel.",
    ),
  ];
  return (
    <Card
      title={t("ผู้ช่วยแบบกฎ • AI ยังไม่เชื่อมต่อ", "Rule-based helper • AI pending")}
    >
      <div className="flex">
        {[
          t("สรุปยอด", "Summary"),
          t("เลือกขนส่ง", "Carriers"),
          t("ข้อความแนะนำร้าน", "Promo"),
          t("เพิ่มรายได้", "Sales tips"),
        ].map((x, i) => (
          <button key={x} onClick={() => set(i)}>
            {x}
          </button>
        ))}
      </div>
      <p>{answers[index]}</p>
    </Card>
  );
}
