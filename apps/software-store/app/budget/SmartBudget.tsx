"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  Copy,
  FileText,
  Link2,
  Minus,
  Plus,
  Printer,
  Sparkles,
} from "lucide-react";
import { lineId, lineMessage, stationeryCatalog } from "@/lib/procurement";
import { schoolBudgetOptions } from "@/lib/quote";
import {
  procurementDraftNames,
  type ProcurementDraft,
} from "@/lib/smart-budget/documents";
import type { BudgetCatalog } from "@/lib/smart-budget/catalog";
import {
  calculateQuote,
  categories,
  categoryLabels,
  formatMoney,
  maxQuantity,
  parseBudget,
  quoteLine,
  recommendBundle,
  vatModes,
} from "@/lib/smart-budget/math";
import type { Category, Quantities, VatMode } from "@/lib/smart-budget/math";
import { estimateHash, readEstimate } from "@/lib/smart-budget/share";
import { Quotation } from "./Quotation";
import type { Buyer, Draft } from "./Quotation";
import styles from "./budget.module.css";

const stageLabels = ["ตั้งงบ", "จัดรายการ", "ออกใบเสนอราคา"];
const taxLabels: Record<VatMode, string> = {
  none: "ไม่คิด VAT",
  included: "ราคาสินค้ารวม VAT 7% แล้ว",
  excluded: "ราคาสินค้ายังไม่รวม VAT 7%",
};
const emptyBuyer = { school: "", project: "", contact: "" };
const demoBuyer = {
  school: "โรงเรียนบ้านสายรุ้ง (สมมติ)",
  project: "จัดหาอุปกรณ์เพื่อการเรียนรู้",
  contact: "ครูพิมพ์ใจ (สมมติ)",
};
const buyerFields = [
  ["school", "ชื่อโรงเรียน"],
  ["project", "ชื่อโครงการ"],
  ["contact", "ชื่อผู้ติดต่อ"],
] as const;
const referenceDate = new Intl.DateTimeFormat("sv-SE", {
  dateStyle: "short",
  timeZone: "Asia/Bangkok",
});
const dateFormatter = new Intl.DateTimeFormat("th-TH", {
  dateStyle: "long",
  timeZone: "Asia/Bangkok",
});

function subscribeToHash(change: () => void) {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
}

export default function SmartBudget({
  catalog,
  referencePrices,
}: {
  catalog: BudgetCatalog;
  referencePrices: boolean;
}) {
  const [step, setStep] = useState(1);
  const [budgetInput, setBudgetInput] = useState("");
  const [funding, setFunding] = useState(schoolBudgetOptions[0]);
  const [downloading, setDownloading] = useState(false);
  const [category, setCategory] = useState<Category>(
    catalog.products[0].category,
  );
  const [vatMode, setVatMode] = useState<VatMode>(catalog.shop.vatMode);
  const [quantities, setQuantities] = useState<Quantities>({});
  const [buyer, setBuyer] = useState<Buyer>(emptyBuyer);
  const [withholding, setWithholding] = useState(false);
  const [draft, setDraft] = useState<Draft>();
  const [notice, setNotice] = useState("");
  const [copyFallback, setCopyFallback] = useState("");
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const hash = useSyncExternalStore(
    subscribeToHash,
    () => window.location.hash,
    () => "",
  );
  const shared = readEstimate(hash, catalog);

  const budget = parseBudget(budgetInput);
  const products = catalog.products.filter(
    (product) => product.category === category,
  );
  const quote = calculateQuote(products, quantities, vatMode);
  const remaining = (budget ?? 0) - quote.total;
  const lineSummary = draft
    ? [
        "ขอใบเสนอราคาอุปกรณ์โรงเรียนจาก " + catalog.shop.name,
        ...(referencePrices
          ? ["(ราคาอ้างอิงตามเอกสารร้านเทอม 2/2569 กรุณายืนยันราคาปัจจุบัน)"]
          : catalog.demo
            ? ["(รายการและราคาจากหน้าทดลอง กรุณาแจ้งราคาจริง)"]
            : []),
        "เลขอ้างอิง " + draft.number,
        "โรงเรียน " + draft.buyer.school,
        "โครงการ " + draft.buyer.project,
        "ผู้ติดต่อ " + draft.buyer.contact,
        "หมวดงบ " + funding,
        "วงเงิน " + formatMoney(budget ?? 0) + " บาท",
        ...quote.lines.map(
          ({ product, quantity, total }) =>
            "• " +
            product.name +
            " × " +
            quantity +
            " " +
            product.unit +
            " — " +
            formatMoney(total) +
            " บาท",
        ),
        "ยอดรวม " +
          formatMoney(quote.total) +
          " บาท" +
          (vatMode === "none"
            ? " (" +
              (referencePrices ? "ยังไม่บวกภาษีเพิ่ม" : taxLabels.none) +
              ")"
            : " (VAT " + formatMoney(quote.vat) + " บาท)"),
        "รบกวนยืนยันราคาและสต๊อกเพื่อออกใบเสนอราคาครับ",
      ].join("\n")
    : "";

  function moveTo(next: number) {
    setStep(next);
    setNotice("");
    setCopyFallback("");
    requestAnimationFrame(() => {
      stepHeading.current?.focus({ preventScroll: true });
      stepHeading.current?.scrollIntoView({ block: "start" });
    });
  }

  function begin(event: FormEvent) {
    event.preventDefault();
    if (!budget) {
      setNotice(
        "กรอกงบตั้งแต่ 0.01 ถึง 999,999,999.99 บาท และใช้ทศนิยมได้ไม่เกิน 2 ตำแหน่ง",
      );
      return;
    }
    moveTo(2);
    if (quote.total > budget) {
      setQuantities({});
      setNotice("ยอดเดิมเกินงบที่ตั้งใหม่ กรุณาจัดรายการอีกครั้ง");
    }
  }

  function pickBundle() {
    if (!budget) return;
    const selection = recommendBundle(products, budget, vatMode);
    if (Object.keys(selection).length) setQuantities(selection);
    setNotice(
      Object.keys(selection).length
        ? "จัดชุดแนะนำแล้ว ปรับจำนวนตามที่โรงเรียนต้องการได้"
        : "ยังจัดชุดอัตโนมัติในงบนี้ไม่ได้ ลองเลือกสินค้าเองหรือเพิ่มงบ",
    );
  }

  function adjust(id: string, quantity: number) {
    if (
      !budget ||
      !Number.isInteger(quantity) ||
      quantity < 0 ||
      quantity > maxQuantity
    )
      return;
    const next = { ...quantities, [id]: quantity };
    if (calculateQuote(products, next, vatMode).total > budget) {
      setNotice("จำนวนนี้จะทำให้เกินงบ ลองลดจำนวนรายการอื่นก่อน");
      return;
    }
    setQuantities(next);
    setNotice("");
  }

  function createDraft(event: FormEvent) {
    event.preventDefault();
    if (!budget || !quote.lines.length || remaining < 0 || draft) return;
    const trimmed = {
      school: buyer.school.trim(),
      project: buyer.project.trim(),
      contact: buyer.contact.trim(),
    };
    if (Object.values(trimmed).some((value) => !value)) {
      setNotice("กรอกชื่อโรงเรียน ชื่อโครงการ และชื่อผู้ติดต่อให้ครบ");
      return;
    }
    const now = new Date();
    setDraft({
      number:
        "BQ-" +
        referenceDate.format(now).replaceAll("-", "") +
        "-" +
        crypto.randomUUID().slice(0, 8).toUpperCase(),
      date: dateFormatter.format(now),
      buyer: trimmed,
      withholding,
    });
    setNotice("");
  }

  async function copy(value: string, success: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopyFallback("");
      setNotice(success);
    } catch {
      setCopyFallback(value);
      setNotice("คัดลอกอัตโนมัติไม่ได้ กดค้างที่ข้อความด้านล่างเพื่อคัดลอก");
    }
  }

  async function downloadDraft(kind: ProcurementDraft) {
    if (!draft || !budget) return;
    setDownloading(true);
    setNotice("");
    try {
      const response = await fetch("/api/school-tools/procurement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          revision: catalog.revision,
          budget,
          category,
          funding,
          vatMode,
          quantities: Object.fromEntries(
            Object.entries(quantities).filter(([, quantity]) => quantity > 0),
          ),
          ...draft.buyer,
          number: draft.number,
        }),
      });
      if (!response.ok) throw new Error("download");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `draft-${kind}.pdf`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setNotice("สร้างร่างเอกสารไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      setDownloading(false);
    }
  }

  function clearShared() {
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search,
    );
    window.dispatchEvent(new Event("hashchange"));
  }

  return (
    <div className={styles.root}>
      <header className={styles.hero}>
        <Link href="/products?section=supplies" className={styles.back}>
          <ArrowLeft size={16} /> อุปกรณ์การเรียนและพัสดุ
        </Link>
        <span className={styles.kicker}>
          <Calculator size={16} /> {catalog.shop.name}
        </span>
        <h1>
          จัดชุดสินค้าตามงบ
          <br />
          และขอใบเสนอราคา
        </h1>
        <p>
          เลือกอุปกรณ์สำหรับโรงเรียน ปรับจำนวนให้อยู่ในงบ
          แล้วส่งรายการให้ร้านยืนยันราคาได้ทาง LINE
        </p>
        {referencePrices ? (
          <p className={styles.demoTag}>
            ราคาอ้างอิงเทอม 2/2569 ·{" "}
            <a href={stationeryCatalog} target="_blank" rel="noreferrer">
              ดูเอกสารราคาจากร้าน
            </a>
          </p>
        ) : (
          <>
            {catalog.demo && (
              <p className={styles.demoTag}>
                โหมดทดลอง · สินค้าและราคาเป็นตัวอย่าง
              </p>
            )}
            <Link href="/budget?catalog=shop" className={styles.secondary}>
              เลือกสินค้าจากเอกสารของร้าน
            </Link>
          </>
        )}
      </header>

      {shared && (
        <section className={styles.card} aria-label="รายการที่ได้รับ">
          <h2>รายการที่ได้รับ</h2>
          {typeof shared === "string" ? (
            <p role="status">
              {shared === "expired"
                ? "รายการหรือราคาในร้านเปลี่ยนแล้ว กรุณาจัดชุดใหม่"
                : "ลิงก์รายการไม่สมบูรณ์ กรุณาจัดชุดใหม่"}
            </p>
          ) : (
            <>
              <p>
                หมวด {categoryLabels[shared.category]} · งบ{" "}
                {formatMoney(shared.budget)} บาท
              </p>
              <ul className={styles.sharedList}>
                {calculateQuote(
                  catalog.products,
                  shared.quantities,
                  shared.vatMode,
                ).lines.map(({ product, quantity, total }) => (
                  <li key={product.id}>
                    {product.name} × {quantity} {product.unit}{" "}
                    <strong>{formatMoney(total)} บาท</strong>
                  </li>
                ))}
              </ul>
              <p>
                รวม{" "}
                {formatMoney(
                  calculateQuote(
                    catalog.products,
                    shared.quantities,
                    shared.vatMode,
                  ).total,
                )}{" "}
                บาท · {taxLabels[shared.vatMode]}
              </p>
              <button
                className={styles.primary}
                type="button"
                onClick={() => {
                  setCategory(shared.category);
                  setBudgetInput(formatMoney(shared.budget));
                  setVatMode(shared.vatMode);
                  setQuantities(shared.quantities);
                  setDraft(undefined);
                  clearShared();
                  moveTo(2);
                }}
              >
                ใช้ชุดนี้แล้วปรับรายการ <ArrowRight size={18} />
              </button>
            </>
          )}
          <button
            className={styles.secondary}
            type="button"
            onClick={clearShared}
          >
            จัดชุดใหม่
          </button>
        </section>
      )}

      {!shared && (
        <>
          <ol className={styles.steps} aria-label="ขั้นตอนจัดงบ">
            {stageLabels.map((label, index) => (
              <li
                key={label}
                aria-current={step === index + 1 ? "step" : undefined}
              >
                <span>{index + 1}</span> {label}
              </li>
            ))}
          </ol>

          {step === 1 && (
            <form className={styles.card} onSubmit={begin}>
              <h2 ref={stepHeading} tabIndex={-1}>
                ตั้งงบและเลือกหมวด
              </h2>
              <label className={styles.field}>
                งบประมาณ (บาท)
                <input
                  required
                  inputMode="decimal"
                  maxLength={20}
                  value={budgetInput}
                  placeholder="เช่น 15,000"
                  onChange={(event) => {
                    setBudgetInput(event.target.value);
                    setNotice("");
                  }}
                />
              </label>
              <div className={styles.chips} aria-label="ตั้งงบด่วน">
                {[5_000, 15_000, 30_000].map((amount) => (
                  <button
                    type="button"
                    key={amount}
                    aria-pressed={budget === amount * 100}
                    onClick={() => {
                      setBudgetInput(String(amount));
                      setNotice("");
                    }}
                  >
                    {amount.toLocaleString("th-TH")} บาท
                  </button>
                ))}
              </div>
              <label className={styles.field}>
                หมวดงบประมาณ
                <select
                  value={funding}
                  onChange={(event) => setFunding(event.target.value)}
                >
                  {schoolBudgetOptions.map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                หมวดสินค้า
                <select
                  value={category}
                  onChange={(event) => {
                    setCategory(event.target.value as Category);
                    setQuantities({});
                  }}
                >
                  {categories
                    .filter((option) =>
                      catalog.products.some(
                        (product) => product.category === option,
                      ),
                    )
                    .map((option) => (
                      <option key={option} value={option}>
                        {categoryLabels[option]}
                      </option>
                    ))}
                </select>
              </label>
              {catalog.demo && (
                <label className={styles.field}>
                  ภาษีมูลค่าเพิ่ม (ทดลองคำนวณ)
                  <select
                    value={vatMode}
                    onChange={(event) =>
                      setVatMode(event.target.value as VatMode)
                    }
                  >
                    {vatModes.map((option) => (
                      <option key={option} value={option}>
                        {referencePrices && option === "none"
                          ? "ยังไม่บวกภาษีเพิ่ม"
                          : taxLabels[option]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {notice && (
                <p className={styles.notice} role="status">
                  {notice}
                </p>
              )}
              <button className={styles.primary} type="submit">
                ไปจัดรายการ <ArrowRight size={18} />
              </button>
            </form>
          )}

          {step === 2 && (
            <section className={styles.card}>
              <button
                className={styles.back}
                type="button"
                onClick={() => moveTo(1)}
              >
                <ArrowLeft size={16} /> กลับไปตั้งงบ
              </button>
              <h2 ref={stepHeading} tabIndex={-1}>
                จัดชุด {categoryLabels[category]}
              </h2>
              <p className={styles.muted}>
                งบ {formatMoney(budget ?? 0)} บาท ·{" "}
                {referencePrices && vatMode === "none"
                  ? "ยังไม่บวกภาษีเพิ่ม"
                  : taxLabels[vatMode]}
              </p>
              <button
                className={styles.primary}
                type="button"
                onClick={pickBundle}
              >
                <Sparkles size={18} /> จัดชุดอัตโนมัติตามงบ
              </button>
              <p className={styles.muted}>
                ระบบจะเลือกสินค้าหลายชนิดในหมวดนี้เมื่อทำได้
                และคำนวณให้เหลืองบน้อยที่สุด
              </p>
              <p className={styles.notice} role="status">
                {notice}
              </p>
              <ul className={styles.products}>
                {products.map((product) => {
                  const quantity = quantities[product.id] || 0;
                  const line = quoteLine(product, quantity, vatMode);
                  const next = quoteLine(product, quantity + 1, vatMode);
                  return (
                    <li key={product.id} className={styles.product}>
                      <div>
                        <h3>{product.name}</h3>
                        <p>
                          {formatMoney(product.priceSatang)} บาท /{" "}
                          {product.unit}
                        </p>
                        {quantity > 0 && (
                          <p>รวม {formatMoney(line.total)} บาท</p>
                        )}
                      </div>
                      <div className={styles.counter}>
                        <button
                          type="button"
                          aria-label={"ลด " + product.name}
                          disabled={quantity === 0}
                          onClick={() => adjust(product.id, quantity - 1)}
                        >
                          <Minus size={17} />
                        </button>
                        <input
                          inputMode="numeric"
                          maxLength={5}
                          aria-label={"จำนวน " + product.name}
                          value={quantity || ""}
                          placeholder="0"
                          onChange={(event) => {
                            const value = event.target.value;
                            if (/^\d*$/.test(value))
                              adjust(product.id, Number(value));
                          }}
                        />
                        <button
                          type="button"
                          aria-label={"เพิ่ม " + product.name}
                          disabled={
                            quantity >= maxQuantity ||
                            next.total - line.total > remaining
                          }
                          onClick={() => adjust(product.id, quantity + 1)}
                        >
                          <Plus size={17} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {step === 3 && (
            <section className={styles.finalStage}>
              <div className={styles.card}>
                <button
                  className={styles.back}
                  type="button"
                  onClick={() => {
                    setDraft(undefined);
                    moveTo(2);
                  }}
                >
                  <ArrowLeft size={16} /> แก้รายการสินค้า
                </button>
                <h2 ref={stepHeading} tabIndex={-1}>
                  ใบเสนอราคาเบื้องต้น
                </h2>
                {!draft && (
                  <form className={styles.buyerForm} onSubmit={createDraft}>
                    {catalog.demo && (
                      <button
                        className={styles.secondary}
                        type="button"
                        onClick={() => setBuyer(demoBuyer)}
                      >
                        ใช้ข้อมูลโรงเรียนตัวอย่าง
                      </button>
                    )}
                    {buyerFields.map(([key, label]) => (
                      <label className={styles.field} key={key}>
                        {label}
                        <input
                          required
                          maxLength={key === "project" ? 140 : 100}
                          value={buyer[key]}
                          onChange={(event) =>
                            setBuyer({ ...buyer, [key]: event.target.value })
                          }
                        />
                      </label>
                    ))}
                    <label className={styles.check}>
                      <input
                        type="checkbox"
                        checked={withholding}
                        onChange={(event) =>
                          setWithholding(event.target.checked)
                        }
                      />
                      แสดงยอดจ่ายโดยประมาณหลังหัก ณ ที่จ่าย 1%
                    </label>
                    <button className={styles.primary} type="submit">
                      <FileText size={18} /> สร้างใบเสนอราคาเบื้องต้น
                    </button>
                  </form>
                )}
                {draft && (
                  <div className={styles.actions}>
                    <button
                      className={styles.primary}
                      type="button"
                      onClick={() => window.print()}
                    >
                      <Printer size={18} /> พิมพ์ / บันทึก PDF
                    </button>
                    <a
                      className={styles.line}
                      href={lineMessage(lineSummary)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      เปิด LINE {lineId}
                    </a>
                    <button
                      className={styles.secondary}
                      type="button"
                      onClick={() =>
                        copy(lineSummary, "คัดลอกแล้ว วางในแชทร้านได้เลย")
                      }
                    >
                      <Copy size={18} /> คัดลอกสรุปรายการ
                    </button>
                    <button
                      className={styles.secondary}
                      type="button"
                      onClick={() => {
                        if (budget)
                          copy(
                            location.origin +
                              location.pathname +
                              location.search +
                              estimateHash(catalog.revision, {
                                budget,
                                category,
                                vatMode,
                                quantities,
                              }),
                            "คัดลอกลิงก์รายการแล้ว ลิงก์นี้ไม่มีชื่อโรงเรียนหรือผู้ติดต่อ",
                          );
                      }}
                    >
                      <Link2 size={18} /> แชร์ลิงก์รายการ
                    </button>
                    {(
                      Object.keys(procurementDraftNames) as ProcurementDraft[]
                    ).map((kind) => (
                      <button
                        key={kind}
                        className={styles.secondary}
                        type="button"
                        disabled={downloading}
                        onClick={() => void downloadDraft(kind)}
                      >
                        {procurementDraftNames[kind]} PDF
                      </button>
                    ))}
                    <button
                      className={styles.back}
                      type="button"
                      onClick={() => {
                        setDraft(undefined);
                        setNotice("");
                        setCopyFallback("");
                      }}
                    >
                      แก้ข้อมูลหัวเอกสาร
                    </button>
                  </div>
                )}
                {notice && (
                  <p className={styles.notice} role="status">
                    {notice}
                  </p>
                )}
                {copyFallback && (
                  <textarea
                    className={styles.fallback}
                    readOnly
                    value={copyFallback}
                    aria-label="ข้อความสำหรับคัดลอก"
                  />
                )}
              </div>
              {draft && (
                <Quotation
                  draft={draft}
                  quote={quote}
                  vatMode={vatMode}
                  shop={catalog.shop}
                  demo={catalog.demo}
                  referencePrices={referencePrices}
                  funding={funding}
                />
              )}
            </section>
          )}

          {step === 2 && (
            <aside className={styles.summary} aria-label="สรุปงบประมาณ">
              <div className={styles.summaryInner}>
                <dl aria-live="polite">
                  <div>
                    <dt>ใช้ไป</dt>
                    <dd>{formatMoney(quote.total)} บาท</dd>
                  </div>
                  <div>
                    <dt>คงเหลือ</dt>
                    <dd data-testid="budget-remaining">
                      {formatMoney(remaining)} บาท
                    </dd>
                  </div>
                </dl>
                <button
                  className={styles.primary}
                  type="button"
                  disabled={!quote.lines.length || remaining < 0}
                  onClick={() => moveTo(3)}
                >
                  ไปออกใบเสนอราคา <ArrowRight size={18} />
                </button>
              </div>
            </aside>
          )}
        </>
      )}
    </div>
  );
}
