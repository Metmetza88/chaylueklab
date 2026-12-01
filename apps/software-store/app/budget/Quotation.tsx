import Image from "next/image";
import { lineId, shopPhone } from "@/lib/procurement";
import type { BudgetCatalog } from "@/lib/smart-budget/catalog";
import { bahtText, formatMoney, roundRatio } from "@/lib/smart-budget/math";
import type { calculateQuote, VatMode } from "@/lib/smart-budget/math";
import styles from "./budget.module.css";

export type Buyer = { school: string; project: string; contact: string };
export type Draft = {
  number: string;
  date: string;
  buyer: Buyer;
  withholding: boolean;
};

export function Quotation({
  draft,
  quote,
  vatMode,
  shop,
  demo,
  referencePrices,
  funding,
}: {
  draft: Draft;
  quote: ReturnType<typeof calculateQuote>;
  vatMode: VatMode;
  shop: BudgetCatalog["shop"];
  demo: boolean;
  referencePrices: boolean;
  funding: string;
}) {
  const withholding = draft.withholding ? roundRatio(quote.net, 1, 100) : 0;

  return (
    <article
      className={styles.paper}
      id="smart-budget-quotation"
      aria-label="ใบเสนอราคาเบื้องต้น"
    >
      <div className={styles.paperHead}>
        <div>
          {shop.logoPath && (
            <Image
              className={styles.logo}
              src={shop.logoPath}
              alt=""
              width={144}
              height={60}
              unoptimized
            />
          )}
          <strong>{shop.name}</strong>
          <p>{shop.address}</p>
          {shop.taxId && <p>เลขประจำตัวผู้เสียภาษี {shop.taxId}</p>}
          <p>
            โทร {shopPhone.label} · LINE OA {lineId}
          </p>
        </div>
        <div className={styles.paperReference}>
          {demo && <span className={styles.sampleMark}>ตัวอย่าง</span>}
          <h2>ใบเสนอราคาเบื้องต้น</h2>
          <p>เลขอ้างอิง {draft.number}</p>
          <p>วันที่ {draft.date}</p>
        </div>
      </div>
      <dl className={styles.buyer}>
        <div>
          <dt>โรงเรียน</dt>
          <dd>{draft.buyer.school}</dd>
        </div>
        <div>
          <dt>โครงการ</dt>
          <dd>{draft.buyer.project}</dd>
        </div>
        <div>
          <dt>ผู้ติดต่อ</dt>
          <dd>{draft.buyer.contact}</dd>
        </div>
        <div>
          <dt>หมวดงบประมาณ</dt>
          <dd>{funding}</dd>
        </div>
      </dl>
      <table className={styles.table}>
        <caption>
          รายการและขอบเขตเบื้องต้น
          <span>
            ราคาเป็นบาท ·{" "}
            {vatMode === "included"
              ? "ราคาต่อหน่วยรวม VAT"
              : vatMode === "excluded"
                ? "ราคาต่อหน่วยก่อน VAT"
                : referencePrices
                  ? "ยังไม่บวกภาษีเพิ่ม"
                  : "ไม่คิด VAT"}
          </span>
        </caption>
        <thead>
          <tr>
            <th scope="col">รายการ</th>
            <th scope="col">จำนวน</th>
            <th scope="col">ราคา/หน่วย</th>
            <th scope="col">รวมสุทธิ</th>
          </tr>
        </thead>
        <tbody>
          {quote.lines.map(({ product, quantity, discount, total }, index) => (
            <tr key={product.id}>
              <th scope="row">
                {index + 1}. {product.name}
                {discount > 0 && (
                  <small>ส่วนลด {formatMoney(discount)} บาท</small>
                )}
              </th>
              <td>
                {quantity}
                <small>{product.unit}</small>
              </td>
              <td>{formatMoney(product.priceSatang)}</td>
              <td>{formatMoney(total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.paperFoot}>
        <dl className={styles.totals}>
          <div>
            <dt>รวมราคาสินค้าก่อนส่วนลด</dt>
            <dd>{formatMoney(quote.subtotal)}</dd>
          </div>
          {quote.discount > 0 && (
            <div>
              <dt>ส่วนลด</dt>
              <dd>{formatMoney(quote.discount)}</dd>
            </div>
          )}
          {vatMode !== "none" && (
            <>
              <div>
                <dt>มูลค่าก่อน VAT</dt>
                <dd>{formatMoney(quote.net)}</dd>
              </div>
              <div>
                <dt>VAT 7%</dt>
                <dd>{formatMoney(quote.vat)}</dd>
              </div>
            </>
          )}
          <div className={styles.grand}>
            <dt>ยอดรวมสุทธิ</dt>
            <dd>{formatMoney(quote.total)} บาท</dd>
          </div>
          {withholding > 0 && (
            <>
              <div>
                <dt>ประมาณการหัก ณ ที่จ่าย 1%</dt>
                <dd>{formatMoney(withholding)}</dd>
              </div>
              <div>
                <dt>ยอดโอนหลังหัก</dt>
                <dd>{formatMoney(quote.total - withholding)}</dd>
              </div>
            </>
          )}
        </dl>
        <p className={styles.words}>{bahtText(quote.total)}</p>
        <p className={styles.paperNote}>
          {referencePrices
            ? "ราคาอ้างอิงเทอม 2/2569 กรุณาติดต่อร้านเพื่อยืนยันราคา สต๊อก ภาษี และค่าจัดส่งก่อนจัดซื้อ"
            : demo
              ? "เอกสารสาธิตและราคาตัวอย่าง กรุณาติดต่อร้านเพื่อยืนยันราคา สต๊อก และออกเอกสารสำหรับจัดซื้อ"
              : "กรุณาติดต่อร้านเพื่อยืนยันราคา สต๊อก และออกเอกสารสำหรับจัดซื้อ"}
          {withholding > 0 &&
            " ยอดหัก ณ ที่จ่ายเป็นประมาณการจากฐานก่อน VAT โปรดให้ฝ่ายการเงินตรวจสอบเงื่อนไขก่อนชำระเงิน"}
        </p>
      </div>
    </article>
  );
}
