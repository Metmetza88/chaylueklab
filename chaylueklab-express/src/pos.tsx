import { useState, useRef } from "react";
import { ScanBarcode, ShoppingCart, Plus, Minus, Printer } from "lucide-react";
import {
  canVoid,
  shareAmount,
  sharesOf,
  ratesFor,
  type Rate,
  calculate,
  shiftCash,
  type Party,
  type Command,
  type Receipt,
  type Order,
} from "./domain";
import { registry } from "./carriers";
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
  demo,
  counter,
} from "./ui";
import { CreditWallet } from "./wallet-view";
import { walletBalance, walletRate } from "./wallet";
import { AreaPicker } from "./area-picker";
import { Sales } from "./dashboard";
export function Shift() {
  const { b, t, save } = useShop();
  const x = b.shifts.find((x) => !x.end);
  return (
    <Card
      title={x ? t("กะเปิดอยู่", "Open shift") : t("เริ่มกะขาย", "Start a shift")}
      extra={x && <span className="pill">{when(x.start)}</span>}
    >
      {x && (
        <p>
          {t("เงินสดที่ควรมี", "Expected cash")} <b>{money(shiftCash(b, x.id))}</b>
        </p>
      )}
      <Form
        key={x?.id ?? "closed"}
        submit={(d) =>
          save({ kind: x ? "close" : "open", amount: baht(d.get("cash")) })
        }
        action={x ? t("ปิดกะ", "Close shift") : t("เปิดกะ", "Open shift")}
      >
        <Field
          label={
            x
              ? t("นับเงินสด (บาท)", "Counted THB")
              : t("เงินตั้งต้น (บาท)", "Opening THB")
          }
          name="cash"
          mode="cash"
          value={x ? undefined : 0}
        />
      </Form>
    </Card>
  );
}
export function Pos() {
  const { b, t, save, preview, s, go } = useShop();
  const [walletOpen, setWalletOpen] = useState(false);
  const [carrier, setCarrier] = useState<string>(registry[0].name);
  const [example, setExample] = useState(false);
  const [parcel, setParcel] = useState(true),
    [cart, setCart] = useState<Record<string, number>>({}),
    [bill, setBill] = useState({
      packing: 0,
      fee: 0,
      cost: 0,
      discount: 0,
      tender: 0,
    });
  const [receipt, setReceipt] = useState(""),
    [scan, setScan] = useState(""),
    [error, setError] = useState("");
  const latest = s.branches
    .find((x) => x.code === b.code)
    ?.sales.find((x) => x.id === receipt);
  const [size, dimensions] = useState({
    weight: 0,
    width: 0,
    height: 0,
    length: 0,
    divisor: 0,
  });
  const auto = parcel && !!b.wallet?.enabled;
  const balance = walletBalance(b);
  const rate = auto ? walletRate(b, carrier, size.weight) : undefined;
  const blocked = auto && (!rate || balance < rate.sell);
  const volume = size.width * size.length * size.height;
  const rates = ratesFor(
    b,
    Math.max(size.weight, size.divisor > 0 ? volume / size.divisor : 0),
  );
  function applyRate(form: HTMLFormElement, rate: Rate) {
    for (const key of ["fee", "cost", "packing", "discount"] as const) {
      const input = form.elements.namedItem(key) as HTMLInputElement;
      input.value = (rate[key] / 100).toFixed(2);
    }
    const carrier = form.elements.namedItem("carrier") as HTMLSelectElement;
    carrier.value = rate.carrier;
    setCarrier(rate.carrier);
    chooseRate(rate);
    setBill({
      ...bill,
      fee: rate.fee,
      cost: rate.cost,
      packing: rate.packing,
      discount: rate.discount,
    });
  }
  const [chosenRate, chooseRate] = useState<Rate>();
  const outdated =
    !auto &&
    !!chosenRate &&
    !rates.some(
      (r) =>
        r.carrier === chosenRate.carrier &&
        r.maxGrams === chosenRate.maxGrams &&
        r.fee === chosenRate.fee &&
        r.cost === chosenRate.cost &&
        r.packing === chosenRate.packing &&
        r.discount === chosenRate.discount,
    );
  const shift = b.shifts.find((x) => !x.end);
  const items = Object.entries(cart)
    .filter(([, qty]) => qty > 0)
    .map(([sku, qty]) => ({ sku, qty }));
  const add = (sku: string, n: number) => {
    const p = b.products.find((x) => x.sku === sku);
    const qty = (cart[sku] || 0) + n;
    if (!p || qty > p.qty || qty < 0) {
      setError(t("ตรวจสอบ SKU และสต๊อก", "Check SKU and stock"));
      return;
    }
    setCart({ ...cart, [sku]: qty });
    setError("");
    setScan("");
  };
  const total =
    items.reduce(
      (n, i) =>
        n + i.qty * (b.products.find((p) => p.sku === i.sku)?.price ?? 0),
      0,
    ) +
    (parcel ? bill.fee : 0) +
    bill.packing -
    bill.discount;
  const costs =
    (auto ? (rate?.sell ?? 0) : parcel ? bill.cost : 0) +
    items.reduce(
      (sum, line) =>
        sum +
        line.qty * (b.products.find((p) => p.sku === line.sku)?.cost ?? 0),
      0,
    );
  const systemFee =
    parcel && !auto
      ? shareAmount(bill.fee - bill.cost - bill.discount, sharesOf(b).system)
      : 0;
  async function submit(d: FormData) {
    if (outdated || blocked) return;
    if (
      counter &&
      parcel &&
      (bill.fee <= 0 || total < costs) &&
      !confirm(
        "ยอดขายเป็นศูนย์หรือต่ำกว่าต้นทุน ตรวจสอบราคาก่อนยืนยันบิล " +
          money(total) +
          " อีกครั้ง",
      )
    )
      return;
    if (parcel) {
      for (const name of ["senderAddress", "address"]) {
        const full = get(d, name + "Full");
        if (!full) {
          setError(
            t(
              "ตรวจรหัสไปรษณีย์ เลือกตำบล และกรอกบ้านเลขที่ให้ครบ",
              "Check postcode, area selection and house details.",
            ),
          );
          return;
        }
        d.set(name, full);
        d.delete(name + "Full");
      }
    }
    const p = parcel
      ? ({
          ...Object.fromEntries(d),
          ...Object.fromEntries(
            ["weight", "width", "height", "length"].map((k) => [
              k,
              Number(d.get(k)),
            ]),
          ),
          cost: rate?.sell ?? baht(d.get("cost")),
          cod: baht(d.get("cod")),
          fee: bill.fee,
        } as unknown as Party)
      : undefined;
    const c: Extract<Command, { kind: "sale" }> = {
      kind: "sale",
      items,
      parcel: p,
      ...(rate ? { creditCharge: rate.sell } : {}),
      discount: bill.discount,
      packing: bill.packing,
      tender: bill.tender,
    };
    try {
      calculate(b, c);
    } catch {
      setError(t("กรุณาตรวจสอบยอดและสต๊อก", "Check total and stock"));
      return;
    }
    const id = await save(c);
    if (id) {
      setCart({});
      chooseRate(undefined);
      setWalletOpen(false);
      setReceipt(id);
      setCarrier(registry[0].name);
      setExample(false);
      setBill({ packing: 0, fee: 0, cost: 0, discount: 0, tender: 0 });
      setError("");
      setScan("");
      dimensions({ weight: 0, width: 0, height: 0, length: 0, divisor: 0 });
    }
    return id;
  }
  const input = (key: keyof typeof bill, label: string) => (
    <label>
      {label}
      <input
        required
        type="number"
        min="0"
        step=".01"
        name={key}
        defaultValue={
          key === "cost"
            ? undefined
            : example && key === "fee"
              ? "35"
              : example && key === "tender"
                ? "40"
                : "0"
        }
        onInput={(e) =>
          setBill({ ...bill, [key]: baht(e.currentTarget.value) })
        }
      />
    </label>
  );
  return (
    <>
      <div className="flex pos-credit">
        <button
          aria-expanded={walletOpen}
          onClick={() => (shift ? setWalletOpen(!walletOpen) : go("wallet"))}
        >
          {t("เครดิตร้านสมาชิก", "Member wallet")} · {money(balance)}
        </button>
        {auto && (
          <small>{t("หักอัตโนมัติเมื่อยืนยันบิล", "Auto-debit at checkout")}</small>
        )}
      </div>
      {walletOpen && <CreditWallet back={() => setWalletOpen(false)} />}
      {!shift ? (
        <Shift />
      ) : (
        <>
          {latest && !latest.voided && (
            <Card
              title={
                t("บันทึกแล้ว • เงินทอน ", "Saved • Change ") +
                money(latest.tender - latest.total)
              }
              extra={
                <button onClick={() => preview(latest)}>
                  <Printer />
                  {t("ใบเสร็จ", "Receipt")}
                </button>
              }
            />
          )}
          <div className="flex">
            <button
              className={parcel ? "primary" : ""}
              onClick={() => setParcel(true)}
            >
              {t("รับพัสดุ", "Parcel intake")}
            </button>
            <button
              className={!parcel ? "primary" : ""}
              onClick={() => {
                chooseRate(undefined);
                setParcel(false);
                setExample(false);
                if (example) {
                  setBill({
                    fee: 0,
                    cost: 0,
                    packing: 0,
                    tender: 0,
                    discount: 0,
                  });
                }
                setCarrier(registry[0].name);
                if (!example) setBill({ ...bill, fee: 0, cost: 0 });
                dimensions({
                  weight: 0,
                  width: 0,
                  height: 0,
                  length: 0,
                  divisor: 0,
                });
              }}
            >
              {t("ขายสินค้าเท่านั้น", "Products only")}
            </button>
            <span className="pill">
              {auto ? t("ใช้เครดิต", "Credit") : t("บันทึกที่ร้าน", "Manual")}
            </span>
            {demo && auto && !example && (
              <button
                type="button"
                onClick={() => {
                  if (
                    !confirm(
                      t(
                        "กรอกข้อมูลตัวอย่างแทนข้อมูลในบิลนี้?",
                        "Replace this draft with a sample parcel?",
                      ),
                    )
                  )
                    return;
                  setCart({});
                  setError("");
                  chooseRate(undefined);
                  setScan("");
                  setBill({
                    fee: 3500,
                    cost: 0,
                    packing: 0,
                    discount: 0,
                    tender: 4000,
                  });
                  setCarrier(registry[0].name);
                  dimensions({
                    weight: 1,
                    width: 15,
                    height: 10,
                    length: 20,
                    divisor: 0,
                  });
                  setExample(true);
                }}
              >
                {t("กรอกพัสดุตัวอย่าง", "Fill sample parcel")}
              </button>
            )}
          </div>
          <form
            key={String(example) + receipt}
            onKeyDown={(e) => {
              if (e.key === "Enter" && e.target instanceof HTMLInputElement)
                e.preventDefault();
            }}
            onSubmit={async (e) => {
              e.preventDefault();
              const f = e.currentTarget;
              if (await submit(new FormData(f))) f.reset();
            }}
          >
            <div className="posGrid">
              <div>
                {parcel && (
                  <>
                    <Card title={t("ผู้ส่งและผู้รับ", "Sender & recipient")}>
                      {["sender", "receiver"].map((k, i) => (
                        <div className="fields contact-block" key={k}>
                          <Field
                            name={k}
                            value={
                              example
                                ? i
                                  ? "ผู้รับทดสอบ"
                                  : "ผู้ส่งทดสอบ"
                                : undefined
                            }
                            label={
                              i ? t("ชื่อผู้รับ", "Recipient") : t("ชื่อผู้ส่ง", "Sender")
                            }
                          />
                          <label>
                            {t("โทรศัพท์", "Phone")}
                            <input
                              type="tel"
                              required
                              name={i ? "phone" : "senderPhone"}
                              defaultValue={example ? "0000000000" : undefined}
                              pattern="0[0-9]{8,9}"
                              placeholder="0XXXXXXXXX"
                            />
                          </label>
                          <AreaPicker
                            key={receipt + "-" + k}
                            initial={
                              example
                                ? i
                                  ? "2 ต.วัดเกต อ.เมืองเชียงใหม่ จ.เชียงใหม่ 50000"
                                  : "1 ต.สตึก อ.สตึก จ.บุรีรัมย์ 31150"
                                : undefined
                            }
                            title={
                              i ? t("ผู้รับ", "Recipient") : t("ผู้ส่ง", "Sender")
                            }
                            name={i ? "address" : "senderAddress"}
                          />
                        </div>
                      ))}
                    </Card>
                    <Card
                      title={t("รายละเอียดพัสดุ", "Parcel details")}
                      extra={<ScanBarcode />}
                    >
                      <div className="fields">
                        <label>
                          {t("บริษัทขนส่ง", "Carrier")}
                          <select
                            name="carrier"
                            onChange={(e) => {
                              setCarrier(e.target.value);
                              chooseRate(undefined);
                            }}
                          >
                            {registry.map((a) => (
                              <option key={a.name}>{a.name}</option>
                            ))}
                          </select>
                        </label>
                        <Field
                          name="tracking"
                          optional
                          label={t("เลขติดตาม (ถ้ามี)", "Tracking (optional)")}
                          hint={t(
                            "สแกนหรือกรอกเลขจริง",
                            "Scan or enter issued number",
                          )}
                        />
                      </div>
                      <div className="fields">
                        {["weight", "width", "length", "height"].map((k, i) => (
                          <label key={k}>
                            {
                              [
                                t("น้ำหนัก kg", "Weight kg"),
                                t("กว้าง cm", "Width cm"),
                                t("ยาว cm", "Length cm"),
                                t("สูง cm", "Height cm"),
                              ][i]
                            }
                            <input
                              defaultValue={
                                example ? [1, 15, 20, 10][i] : undefined
                              }
                              onChange={(e) =>
                                dimensions({ ...size, [k]: +e.target.value })
                              }
                              required
                              name={k}
                              type="number"
                              step=".01"
                              min=".01"
                              max="1000"
                            />
                          </label>
                        ))}
                      </div>
                      <div className="fields">
                        <FieldVolume
                          label={t(
                            "ตัวหารจากขนส่ง (ถ้ามี)",
                            "Carrier divisor (optional)",
                          )}
                          change={(n) => dimensions({ ...size, divisor: n })}
                        />
                        <p>
                          {volume.toFixed(2)} cm³ ·{" "}
                          {size.divisor > 0
                            ? t("น้ำหนักเทียบ ", "Higher weight ") +
                              Math.max(
                                size.weight,
                                volume / size.divisor,
                              ).toFixed(3)
                            : size.weight}{" "}
                          kg
                        </p>
                      </div>
                      {!demo && !counter && (
                        <SandboxPrices
                          key={JSON.stringify([
                            size,
                            b.revision,
                            b.sandboxAccess,
                          ])}
                          size={size}
                        />
                      )}
                      {!auto && !!b.rates?.length && (
                        <div className="notice">
                          <b>
                            {t(
                              "เปรียบเทียบราคาสาขา • กดเพื่อใช้ราคา",
                              "Branch comparison • select to apply",
                            )}
                          </b>
                          {!rates.length && (
                            <p>
                              {t(
                                "ไม่มีเรตตามน้ำหนักนี้ กรุณาตรวจเอกสาร",
                                "No matching tier. Check carrier documents.",
                              )}
                            </p>
                          )}
                          {rates.map((r) => (
                            <button
                              className="rateChoice"
                              key={r.carrier}
                              type="button"
                              onClick={(e) =>
                                applyRate(e.currentTarget.form!, r)
                              }
                            >
                              {r.carrier} ≤ {r.maxGrams} g · {t("ทุน", "Cost")}{" "}
                              {money(r.cost)} · {t("สุทธิ", "Net")}{" "}
                              {money(r.fee + r.packing - r.discount)} ·{" "}
                              {t("กำไร", "Profit")}{" "}
                              {money(r.fee + r.packing - r.discount - r.cost)}
                            </button>
                          ))}
                        </div>
                      )}
                      {counter &&
                        auto &&
                        rate &&
                        rates
                          .filter((r) => r.carrier === carrier)
                          .map((r) => (
                            <button
                              type="button"
                              className="rateChoice"
                              key={r.carrier}
                              onClick={(e) => {
                                const form = e.currentTarget.form!;
                                for (const key of [
                                  "fee",
                                  "packing",
                                  "discount",
                                ] as const) {
                                  const el = form.elements.namedItem(
                                    key,
                                  ) as HTMLInputElement;
                                  el.value = (r[key] / 100).toFixed(2);
                                }
                                setBill({
                                  ...bill,
                                  fee: r.fee,
                                  packing: r.packing,
                                  discount: r.discount,
                                });
                              }}
                            >
                              ใช้ราคาขายหน้าร้าน{" "}
                              {money(r.fee + r.packing - r.discount)}{" "}
                              รวมค่าแพ็กและส่วนลด
                            </button>
                          ))}
                      <div className="fields">
                        {input("fee", t("ค่าส่งที่เรียกเก็บ", "Shipping fee"))}
                        {auto ? (
                          <label>
                            {t("หักเครดิตร้าน", "Wallet debit")}
                            <output>{rate ? money(rate.sell) : "—"}</output>
                          </label>
                        ) : (
                          input("cost", t("ต้นทุนขนส่ง", "Shipping cost"))
                        )}
                        <Field
                          label="COD (THB)"
                          mode="cash"
                          name="cod"
                          value="0"
                        />
                      </div>
                      <small>
                        {t(
                          "ใช้ยอดจากเอกสารขนส่งเท่านั้น • COD ไม่รวมในเงินสด",
                          "Use verified amounts • COD excluded from cash",
                        )}
                      </small>
                    </Card>
                  </>
                )}
                <Card title={t("สินค้าและอุปกรณ์แพ็ก", "Products & packaging")}>
                  <input
                    aria-label="SKU"
                    placeholder={t(
                      "สแกน SKU แล้วกด Enter",
                      "Scan SKU and press Enter",
                    )}
                    value={scan}
                    onChange={(e) => setScan(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        add(scan, 1);
                      }
                    }}
                  />
                  <div className="fields">
                    {b.products.map((p) => (
                      <button
                        key={p.sku}
                        disabled={!p.qty}
                        type="button"
                        onClick={() => add(p.sku, 1)}
                      >
                        <Plus />
                        {p.name} · {money(p.price)}
                      </button>
                    ))}
                  </div>
                </Card>
              </div>
              <Card
                style="basket"
                title={t("สรุปการขาย", "Checkout")}
                extra={<ShoppingCart />}
              >
                {items.map((i) => (
                  <div key={i.sku} className="line">
                    {i.sku}
                    <button
                      type="button"
                      className="icon"
                      onClick={() => add(i.sku, -1)}
                    >
                      <Minus />
                    </button>
                    × {i.qty}
                  </div>
                ))}
                {parcel && (
                  <div className="line">
                    {t("ค่าส่ง", "Shipping")}
                    <b>{money(bill.fee)}</b>
                  </div>
                )}
                {input("packing", t("ค่าแพ็ก", "Packing fee"))}
                {input("discount", t("ส่วนลด", "Discount"))}
                <div className="line">
                  {t("ยอดสุทธิ", "Total")}
                  <strong>{money(total)}</strong>
                </div>
                <div className="line">
                  {t("กำไรขั้นต้น", "Gross profit")}
                  <b className="pill">{money(total - costs)}</b>
                </div>
                {auto && (
                  <div className="notice">
                    <b>
                      {t("เครดิตก่อนหัก", "Credit before")} {money(balance)}
                    </b>
                    {!rate ? (
                      <p role="status">
                        {size.weight
                          ? t(
                              "ไม่พบเรตเครดิตสำหรับน้ำหนักหรือขนส่งนี้",
                              "No wallet rate for this carrier and weight",
                            )
                          : t(
                              "กรอกน้ำหนักเพื่อคำนวณค่าส่ง",
                              "Enter actual weight to calculate the debit",
                            )}
                      </p>
                    ) : (
                      <>
                        <div className="line">
                          {t("หักค่าส่ง", "Wallet debit")}{" "}
                          <b>{money(rate.sell)}</b>
                        </div>
                        {blocked ? (
                          <p role="alert">
                            {t("เครดิตไม่พอ ขาดอีก ", "Insufficient credit by ")}
                            {money(rate.sell - balance)}
                          </p>
                        ) : (
                          <div className="line">
                            {t("เครดิตหลังหัก", "Remaining credit")}{" "}
                            <strong>{money(balance - rate.sell)}</strong>
                          </div>
                        )}
                      </>
                    )}
                    {blocked && rate && (
                      <button
                        type="button"
                        onClick={() => {
                          setWalletOpen(true);
                          window.scrollTo(0, 0);
                        }}
                      >
                        {t("ตรวจยอดและเติมเครดิต", "Check wallet")}
                      </button>
                    )}
                    <small>
                      {t(
                        "คิดตามน้ำหนักจริง ไม่รวม COD และค่าแพ็ก",
                        "Actual weight only. No COD or packing debit.",
                      )}
                    </small>
                  </div>
                )}
                {parcel && !auto && (!counter || sharesOf(b).system > 0) && (
                  <>
                    <div className="line">
                      {t("ค่าระบบ", "System fee")} {sharesOf(b).system / 100}%{" "}
                      <b>{money(systemFee)}</b>
                    </div>
                    <div className="line">
                      {t("กำไรหลังค่าระบบ", "Profit after fee")}
                      <b>{money(total - costs - systemFee)}</b>
                    </div>
                  </>
                )}
                {input("tender", t("รับเงินสด", "Cash received"))}
                {counter && total > 0 && (
                  <button
                    type="button"
                    className="cc-exact"
                    onClick={(e) => {
                      const received = e.currentTarget.form?.elements.namedItem(
                        "tender",
                      ) as HTMLInputElement;
                      received.value = (total / 100).toFixed(2);
                      setBill({ ...bill, tender: total });
                    }}
                  >
                    รับพอดี {money(total)}
                  </button>
                )}
                <p>
                  {t("เงินทอน", "Change")} ·{" "}
                  {money(Math.max(0, bill.tender - total))}
                </p>
                {outdated && (
                  <p role="alert">
                    {t(
                      "น้ำหนักหรือเรตเปลี่ยน เลือกราคาใหม่หรือยืนยันราคาที่กรอก",
                      "Rate changed. Select again or confirm manual prices.",
                    )}
                    <button type="button" onClick={() => chooseRate(undefined)}>
                      {t("ใช้ราคาที่กรอกเอง", "Use manual prices")}
                    </button>
                  </p>
                )}
                {error && <p role="alert">{error}</p>}
                <button
                  className="primary"
                  disabled={
                    blocked || outdated || bill.tender < total || total < 0
                  }
                >
                  {t("ยืนยันการขาย", "Confirm sale")}
                </button>
              </Card>
            </div>
          </form>
        </>
      )}
      <Sales sales={b.sales.slice(0, 3)} />
    </>
  );
}
export function Stock() {
  const { t, b, save, manager } = useShop();
  return (
    <>
      {manager && (
        <Card title={t("เพิ่มสินค้า", "New product")}>
          <Form
            action={t("เพิ่มสินค้า", "Add product")}
            submit={(d) =>
              save({
                kind: "product",
                sku: get(d, "sku"),
                name: get(d, "name"),
                cost: baht(d.get("cost")),
                price: baht(d.get("price")),
                qty: Number(d.get("qty")),
              })
            }
          >
            <Field name="sku" label="SKU" />
            <Field name="name" label={t("ชื่อ", "Name")} />
            <Field name="cost" label={t("ทุนต่อชิ้น", "Unit cost")} mode="cash" />
            <Field name="price" label={t("ราคาขาย", "Price")} mode="cash" />
            <Field name="qty" label={t("จำนวน", "Quantity")} mode="qty" />
          </Form>
        </Card>
      )}
      <Card title={t("คงเหลือ", "Inventory")}>
        {!b.products.length && <Empty />}
        {b.products.map((p) => (
          <div className="line" key={p.sku}>
            <div>
              <b>
                {p.name} × {p.qty}
              </b>
              <p>
                {p.sku} · {money(p.price)}
              </p>
            </div>
            {manager && (
              <Form
                action={t("รับเข้า", "Restock")}
                submit={(d) =>
                  save({ kind: "stock", sku: p.sku, qty: Number(d.get("qty")) })
                }
              >
                <Field mode="qty" name="qty" label={t("จำนวน", "Units")} />
              </Form>
            )}
          </div>
        ))}
      </Card>
    </>
  );
}
export function Finance() {
  const { b, t, till, finance, save, preview } = useShop();
  return (
    <>
      {till && <Shift />}
      {finance && (
        <Card
          title={t(
            "บันทึกรายการ • คอมมิชชันไม่นับเป็นเงินสด",
            "Ledger • commissions excluded from cash",
          )}
        >
          <Form
            action={t("บันทึก", "Save")}
            submit={(d) =>
              save({
                kind: "ledger",
                type: get(d, "type") as "income" | "expense" | "commission",
                amount: baht(d.get("amount")),
                note: get(d, "note"),
              })
            }
          >
            <label>
              {t("ประเภท", "Type")}
              <select name="type">
                <option value="income">{t("รายรับ", "Income")}</option>
                <option value="expense">{t("รายจ่าย", "Expense")}</option>
                <option value="commission">{t("คอมมิชชัน", "Commission")}</option>
              </select>
            </label>
            <Field label="THB" name="amount" mode="cash" />
            <Field name="note" label={t("รายละเอียด", "Note")} />
          </Form>
          {b.entries.map((e) => (
            <div className="line" key={e.id}>
              {when(e.at)} · {e.type} · {e.note}
              <b>{money(e.amount)}</b>
            </div>
          ))}
        </Card>
      )}
      {finance && b.sales.some((r) => r.voided) && (
        <Card title={t("บิลที่ยกเลิก", "Voided receipts")}>
          {b.sales
            .filter((r) => r.voided)
            .map((r) => (
              <div className="line" key={r.id}>
                <button onClick={() => preview(r)}>#{r.id.slice(0, 8)}</button>
                {when(r.voided!.at)} · {r.voided!.reason} · {money(r.total)}
              </div>
            ))}
        </Card>
      )}
      <Card title={t("ประวัติกะ • ผลต่างเงินสด", "Shifts • cash variance")}>
        {b.shifts.map((x) => (
          <div key={x.id} className="line">
            {when(x.start)} — {x.end ? when(x.end) : "…"}{" "}
            <b>
              {x.end ? money((x.closing ?? 0) - (x.expected ?? 0)) : "OPEN"}
            </b>
          </div>
        ))}
      </Card>
    </>
  );
}
export function Parcels() {
  const { b, t, till, finance, save, preview } = useShop();
  const [filter, filterBy] = useState("all");
  const [search, set] = useState(""),
    [limit, more] = useState(15);
  const records = b.sales.filter(
    (r) =>
      !r.voided &&
      r.parcel &&
      (filter === "all" ||
        (filter === "tracking" && !r.parcel.tracking && !r.returned) ||
        (filter === "pickup" &&
          r.parcel.tracking &&
          !r.pickup &&
          !r.returned) ||
        (filter === "cod" && r.parcel.cod > 0 && !r.settled && !r.returned) ||
        (filter === "return" && r.returned)) &&
      [
        r.id,
        r.parcel.tracking,
        r.parcel.carrier,
        r.pickup,
        r.parcel.receiver,
        r.parcel.sender,
        r.parcel.phone,
        r.parcel.senderPhone,
      ].some((x) => x?.toLowerCase().includes(search.toLowerCase())),
  );
  return (
    <>
      {!demo && !counter && till && !!b.sandboxJobs?.length && <SandboxJobs />}
      <Card
        title={t("ค้นหาพัสดุในร้าน • บันทึกด้วยมือ", "Local records • manual only")}
        extra={<ScanBarcode />}
      >
        <div className="flex">
          {[
            ["all", t("ทั้งหมด", "All")],
            ["tracking", t("รอเลขพัสดุ", "Awaiting tracking")],
            ["pickup", t("รอเข้ารับ", "Awaiting pickup")],
            ["cod", t("COD ค้างรับ", "Pending COD")],
            ["return", t("ตีกลับ", "Returns")],
          ].map(([key, label]) => (
            <button
              key={key}
              className={filter === key ? "primary" : ""}
              aria-pressed={filter === key}
              onClick={() => {
                filterBy(key);
                more(15);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => set(e.target.value)}
          placeholder={t(
            "เลขติดตาม / รอบรับ / ชื่อ / เบอร์โทร / บริษัท",
            "Tracking / batch / name / phone / carrier",
          )}
        />
      </Card>
      {!records.length && <Empty />}
      {records.slice(0, limit).map((r) => {
        const p = r.parcel!;
        return (
          <Card
            key={r.id}
            title={p.carrier + " · " + (p.tracking || "—")}
            extra={
              <button onClick={() => preview(r)}>
                <Printer />#{r.id.slice(0, 8)}
              </button>
            }
          >
            <p>
              {when(r.at)} · {p.sender} → {p.receiver} · {p.weight} kg ·{" "}
              {p.width * p.height * p.length} cm³ · COD {money(p.cod)}
            </p>
            <p>
              {t("รอบรับ", "Pickup")} {r.pickup || "—"} · {t("ตีกลับ", "Return")}{" "}
              {r.returned || "—"} · {t("กระทบยอด", "Settled")}{" "}
              {r.settled || "—"}
            </p>
            {!r.returned && (
              <Form
                action={t("บันทึก", "Record")}
                submit={(d) =>
                  save({
                    kind: "parcel",
                    id: r.id,
                    action: get(d, "action") as
                      "tracking" | "pickup" | "return" | "settle",
                    reference: get(d, "reference"),
                  })
                }
              >
                <label>
                  {t("การจัดการ", "Action")}
                  <select required name="action">
                    <option value="">—</option>
                    {till && !p.tracking && (
                      <option value="tracking">
                        {t("เลขติดตาม", "Tracking")}
                      </option>
                    )}
                    {till && p.tracking && !r.pickup && (
                      <option value="pickup">
                        {t("รอบรับ", "Pickup batch")}
                      </option>
                    )}
                    {till && !r.settled && (
                      <option value="return">{t("ตีกลับ", "Return")}</option>
                    )}
                    {finance && p.cod > 0 && !r.settled && (
                      <option value="settle">
                        {t("กระทบยอด COD", "Settle COD")}
                      </option>
                    )}
                  </select>
                </label>
                <Field
                  label={t("เลขหรือหลักฐานอ้างอิง", "Number or reference")}
                  name="reference"
                />
              </Form>
            )}
          </Card>
        );
      })}
      {records.length > limit && (
        <button onClick={() => more(limit + 15)}>{t("ดูเพิ่ม", "More")}</button>
      )}
    </>
  );
}
export function Paper({
  doc,
  close,
}: {
  doc: Receipt | Order;
  close: () => void;
}) {
  const { t, b, manager, save, till } = useShop();
  const slip =
    till && doc.kind === "sale" && !doc.voided && !doc.returned
      ? doc.parcel
      : undefined;
  const [size, set] = useState("80");
  return (
    <div className="overlay">
      <section className="paper">
        <div className="flex noPrint">
          <button onClick={close}>× {t("ปิด", "Close")}</button>
          {doc.kind === "sale" && (
            <select
              aria-label="mm"
              value={size}
              onChange={(e) => set(e.target.value)}
            >
              <option>58</option>
              <option>80</option>
              {slip && (
                <option value="100">
                  {t("ใบภายในร้าน", "Store slip")} 100 × 150
                </option>
              )}
            </select>
          )}
          <button className="primary" onClick={() => window.print()}>
            <Printer />
            Print / PDF
          </button>
        </div>
        {size === "100" && slip ? (
          <article className="storeSlip">
            <h3>CHAYLUEKLAB EXPRESS</h3>
            <strong>
              {demo ? "DEMO • " : ""}
              {t(
                "ใบภายในร้าน • ไม่ใช่ฉลากขนส่ง",
                "STORE ONLY • NOT A CARRIER LABEL",
              )}
            </strong>
            <p>
              {b.code} · {when(doc.at)} · #{doc.id.slice(0, 8)}
            </p>
            <h3>{slip.carrier}</h3>
            <b>{slip.tracking || t("ยังไม่มีเลขพัสดุ", "Awaiting tracking")}</b>
            <hr />
            <b>
              {t("ผู้รับ", "To")} · {slip.receiver} · {slip.phone}
            </b>
            <p>{slip.address}</p>
            <hr />
            <b>
              {t("ผู้ส่ง", "From")} · {slip.sender} · {slip.senderPhone}
            </b>
            <p>{slip.senderAddress}</p>
            <hr />
            {slip.weight} kg · {slip.width} × {slip.length} × {slip.height} cm
            <h3>COD {money(slip.cod)}</h3>
          </article>
        ) : (
          <article
            style={{ width: doc.kind === "sale" ? size + "mm" : "auto" }}
          >
            <h3>CHAYLUEKLAB EXPRESS</h3>
            {demo && <b>DEMO • {t("เอกสารทดลอง", "Sample")}</b>}
            <p>{doc.kind === "sale" ? b.name + " · " + b.code : doc.name}</p>
            {when(doc.at)} ·{" "}
            {new Date(doc.at).toLocaleDateString("en-GB", {
              timeZone: "Asia/Bangkok",
            })}
            <p>#{doc.id}</p>
            {doc.kind === "sale" ? (
              <>
                <h3>
                  {doc.voided
                    ? t("ยกเลิกบิลแล้ว", "VOID")
                    : t("ใบเสร็จรับเงิน", "Receipt")}
                </h3>
                {doc.voided && (
                  <p>
                    {when(doc.voided.at)} · {doc.voided.reason}
                  </p>
                )}
                {doc.parcel && (
                  <p>
                    {doc.parcel.carrier} {money(doc.parcel.fee)}
                    <br />
                    {doc.parcel.tracking}
                    <br />
                    COD {money(doc.parcel.cod)}
                  </p>
                )}
                {doc.items.map((i) => (
                  <p key={i.sku}>
                    {i.name} × {i.qty} {money(i.qty * i.price)}
                  </p>
                ))}
                <p>
                  {t("ค่าแพ็ก", "Packing")} {money(doc.packing)} ·{" "}
                  {t("ส่วนลด", "Discount")} {money(doc.discount)}
                </p>
                <b>
                  {t("สุทธิ", "Total")} {money(doc.total)}
                </b>
                <p>
                  {t("เงินสด", "Cash")} {money(doc.tender)} ·{" "}
                  {t("เงินทอน", "Change")} {money(doc.tender - doc.total)}
                </p>
              </>
            ) : (
              <>
                <h3>
                  {doc.type === "quote"
                    ? t("ใบเสนอราคา", "Quotation")
                    : doc.type === "order"
                      ? t("คำสั่งซื้อ", "Order")
                      : t("ใบสมัคร", "Application")}{" "}
                  • DRAFT
                </h3>
                <p>
                  {doc.plan} · {money(doc.price)} · {doc.status}
                </p>
                {t(
                  "ราคาวางแผน ยังไม่อนุมัติขาย ห้ามชำระเงิน",
                  "Planning only. No payment due.",
                )}
              </>
            )}
          </article>
        )}
        {doc.kind === "sale" && manager && canVoid(b, doc) && (
          <details className="noPrint">
            <summary>{t("ยกเลิกบิลในกะนี้", "Void this receipt")}</summary>
            {doc.creditCharge && (
              <p>
                {t("คืนเครดิตสาขาอัตโนมัติ ", "Automatic credit reversal ")}
                {money(doc.creditCharge)}
              </p>
            )}
            <p>
              {t(
                "คืนสินค้าเข้าสต๊อกและลดยอดเงินสด กรุณาคืนเงินสดให้ลูกค้าด้วยตนเอง",
                "Restores stock and reduces cash. Return cash manually.",
              )}
            </p>
            <Form
              action={t("ยืนยันยกเลิกบิล", "Confirm void")}
              submit={async (d) => {
                if (
                  !confirm(
                    t("ยืนยันคืนเงินสดและยกเลิกบิล ", "Confirm cash reversal ") +
                      money(doc.total) +
                      "?",
                  )
                )
                  return;
                const result = await save({
                  kind: "void",
                  id: doc.id,
                  reason: get(d, "reason"),
                });
                if (result) close();
                return result;
              }}
            >
              <Field name="reason" label={t("เหตุผล", "Reason")} />
            </Form>
          </details>
        )}
      </section>
    </div>
  );
}

function FieldVolume({
  label,
  change,
}: {
  label: string;
  change: (n: number) => void;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min="1"
        step="any"
        onChange={(e) => change(+e.target.value)}
      />
    </label>
  );
}

function SandboxPrices({
  size,
}: {
  size: { weight: number; width: number; height: number; length: number };
}) {
  const { quote, t, b, shipment, refreshShop, go, admin } = useShop();
  const intent = useRef<{ id: string; input: Record<string, unknown> } | null>(
    null,
  );
  const [status, setStatus] = useState("");
  const [pending, loading] = useState(false);
  const [prices, setPrices] = useState<import("./carriers").SandboxPrice[]>([]);
  const [route, setRoute] = useState<Record<string, string>>({});
  async function check() {
    loading(true);
    setPrices([]);
    setStatus("");
    const area = (side: string) =>
      Object.fromEntries(
        ["district", "state", "province", "postcode"].map((k) => [
          k,
          route[side + k],
        ]),
      );
    try {
      const input = {
        branch: b.code,
        ...size,
        from: area("from"),
        to: area("to"),
        cod: Number(route.cod || 0),
      };
      const rows = await quote(input);
      intent.current = { id: crypto.randomUUID(), input };
      setPrices(rows);
      if (!rows.length) setStatus(t("ไม่พบราคาที่ใช้ได้", "No eligible rates"));
    } catch (e) {
      setStatus(
        e instanceof Error && e.message.includes("(503)")
          ? t(
              "ยังไม่เปิด Sandbox ให้สาขานี้หรือบริการไม่พร้อม",
              "Sandbox not enabled or unavailable",
            )
          : t(
              "ไม่ได้รับราคา ตรวจที่อยู่ น้ำหนัก ขนาด และการเชื่อมต่อ",
              "No quote. Check route, weight, dimensions and connection.",
            ),
      );
    } finally {
      loading(false);
    }
  }
  async function book(code: string, cost: number) {
    if (
      !intent.current ||
      pending ||
      !confirm("Sandbox · " + code + " · " + money(cost) + "?")
    )
      return;
    loading(true);
    const data = intent.current;
    intent.current = null;
    setPrices([]);
    try {
      await shipment({ action: "book", ...data, code, cost });
      await refreshShop();
      go("parcels");
    } catch {
      setStatus(
        t(
          "ยังไม่ยืนยันการจอง โปรดตรวจรายการ Sandbox ก่อนทำซ้ำ",
          "Unconfirmed. Check Sandbox jobs before retrying.",
        ),
      );
      await refreshShop().catch(() => {});
    } finally {
      loading(false);
    }
  }
  return (
    <details>
      <summary>SHIPPOP · Sandbox</summary>
      {!b.sandboxAccess && (
        <p>
          {t("ยังไม่เปิด Sandbox สำหรับสาขานี้", "Not configured for this branch")}
        </p>
      )}
      <p>
        {t(
          "ใช้ข้อมูลพื้นที่ทดสอบเท่านั้น ไม่ส่งข้อมูลลูกค้า ราคาไม่ลงบิล",
          "Test areas only. No customer details sent. Quotes do not change sales.",
        )}
      </p>
      <fieldset disabled={pending}>
        {["from", "to"].map((side) => (
          <div key={side}>
            <b>{side === "from" ? t("ต้นทาง", "From") : t("ปลายทาง", "To")}</b>
            <AreaPicker
              title={side === "from" ? t("ต้นทาง", "From") : t("ปลายทาง", "To")}
              onArea={(a) => {
                setPrices([]);
                setStatus("");
                intent.current = null;
                setRoute((prev) => ({
                  ...prev,
                  [side + "postcode"]: a.zipcode,
                  [side + "district"]: a.subdistrict,
                  [side + "state"]: a.district,
                  [side + "province"]: a.province,
                }));
              }}
            />
          </div>
        ))}
        <label>
          Sandbox COD (THB)
          <input
            inputMode="numeric"
            value={route.cod ?? "0"}
            onChange={(e) => {
              setPrices([]);
              setStatus("");
              setRoute({ ...route, cod: e.target.value });
            }}
          />
        </label>
        <button
          type="button"
          disabled={
            !b.sandboxAccess ||
            ["from", "to"].some((s) =>
              ["district", "state", "province", "postcode"].some(
                (k) => !route[s + k]?.trim(),
              ),
            ) ||
            !size.weight ||
            !size.width ||
            !size.height ||
            !size.length
          }
          onClick={check}
        >
          {pending ? "…" : t("เช็กราคา Sandbox", "Check Sandbox prices")}
        </button>
      </fieldset>
      <p role="status">{status}</p>
      {prices.map((x) => (
        <div className="line" key={x.code}>
          {x.carrier} ({x.code})
          {admin && x.cost !== undefined && (
            <span>
              {t("ทุนรวม COD", "Cost incl. COD")} {money(x.cost)}
            </span>
          )}
          <b>
            {x.sell == null
              ? t("ยังไม่ตั้งส่วนต่าง", "Markup not set")
              : t("ราคาสมาชิก ", "Partner price ") + money(x.sell)}
          </b>
          {admin && x.cost !== undefined && b.sandboxAccess === "write" && (
            <button
              type="button"
              disabled={pending}
              onClick={() => book(x.code, x.cost!)}
            >
              {t("จองทดลอง", "Book test")}
            </button>
          )}
        </div>
      ))}
    </details>
  );
}

function SandboxJobs() {
  const { b, t, shipment, refreshShop } = useShop();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [time, setTime] = useState("");
  const labels = {
    booking: t("กำลังจอง", "Booking"),
    booked: t("รอยืนยัน", "Booked"),
    confirming: t("กำลังยืนยัน", "Confirming"),
    confirmed: t("ยืนยันแล้ว", "Confirmed"),
    collecting: t("กำลังเรียกรถ", "Requesting pickup"),
    pickup: t("รับคำขอรถแล้ว", "Pickup accepted"),
    review: t("ผลไม่ชัดเจน โปรดตรวจสอบ", "Check with provider"),
  };
  async function invoke(id: string, action: string) {
    const write = action === "confirm" || action === "pickup";
    if (
      pending ||
      (write &&
        !confirm(t("ดำเนินการใน Sandbox เท่านั้น?", "Continue in Sandbox only?")))
    )
      return;
    setPending(true);
    setMessage("");
    try {
      const result = await shipment({ id, action, time });
      if (result instanceof Blob) {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(result);
        link.download = "sandbox-100x150.pdf";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      } else if ("status" in result)
        setMessage("Sandbox · " + id.slice(0, 8) + " · " + result.status);
      if (write) await refreshShop();
    } catch {
      setMessage(
        t(
          "ไม่สามารถยืนยันผลได้ โปรดตรวจสอบก่อนทำซ้ำ",
          "Result unavailable. Check before retrying.",
        ),
      );
      await refreshShop().catch(() => {});
    } finally {
      setPending(false);
    }
  }
  return (
    <Card
      title={t("SHIPPOP Sandbox • ห้ามใช้ส่งจริง", "SHIPPOP Sandbox • Do not ship")}
    >
      <p role="status">{message}</p>
      <fieldset disabled={pending || !b.sandboxAccess}>
        {b.sandboxJobs?.map((j) => (
          <div key={j.id} className="line">
            <div>
              <b>
                {j.code} · #{j.id.slice(0, 8)} · {labels[j.stage]}
              </b>
              <p>
                {when(j.at)} · {money(j.cost)} · COD {money(j.cod * 100)}
              </p>
              {j.reference && <p>SHIPPOP {j.reference}</p>}
              {j.tracking && <p>Sandbox Tracking · {j.tracking}</p>}
              {j.pickup && (
                <p>
                  Pickup · {j.pickup} · Ticket {j.ticket}
                </p>
              )}
            </div>
            <div className="flex">
              {j.stage === "booked" && b.sandboxAccess === "write" && (
                <button onClick={() => invoke(j.id, "confirm")}>
                  {t("ยืนยันจองทดลอง", "Confirm test")}
                </button>
              )}
              {j.reference && (
                <button onClick={() => invoke(j.id, "track")}>
                  {t("ติดตาม", "Track")}
                </button>
              )}
              {j.tracking && (
                <button onClick={() => invoke(j.id, "label")}>
                  PDF 100 × 150
                </button>
              )}
              {j.stage === "confirmed" &&
                b.sandboxAccess === "write" &&
                ["FLE", "EMST"].includes(j.code) && (
                  <>
                    {j.code === "EMST" && (
                      <label>
                        {t("เวลานัดหมายในไทย", "Bangkok pickup time")}
                        <input
                          type="datetime-local"
                          value={time}
                          onChange={(e) => setTime(e.target.value)}
                        />
                      </label>
                    )}
                    <button
                      disabled={j.code === "EMST" && !time}
                      onClick={() => invoke(j.id, "pickup")}
                    >
                      {t("เรียกรถทดลอง", "Test pickup")}
                    </button>
                  </>
                )}
            </div>
          </div>
        ))}
      </fieldset>
    </Card>
  );
}
