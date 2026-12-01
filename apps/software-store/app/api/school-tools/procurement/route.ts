import { z } from "zod";
import { boundedText, privateHeaders } from "@/lib/http";
import { makePdf } from "@/lib/pdf";
import { schoolBudgetOptions } from "@/lib/quote";
import { catalog, shopCatalog } from "@/lib/smart-budget/catalog";
import { procurementDraftNames } from "@/lib/smart-budget/documents";
import {
  calculateQuote,
  categories,
  formatMoney,
  maxBudget,
  maxQuantity,
  vatModes,
} from "@/lib/smart-budget/math";

const schema = z.object({
  kind: z.enum(["approval", "quotation", "inspection"]),
  revision: z.string().regex(/^[a-f0-9]{16}$/),
  budget: z.number().int().positive().max(maxBudget),
  category: z.enum(categories),
  funding: z.enum(schoolBudgetOptions),
  vatMode: z.enum(vatModes),
  quantities: z.record(
    z.string().max(36),
    z.number().int().positive().max(maxQuantity),
  ),
  school: z.string().trim().min(1).max(100),
  project: z.string().trim().min(1).max(140),
  contact: z.string().trim().min(1).max(100),
  number: z.string().regex(/^BQ-\d{8}-[A-F0-9]{8}$/),
});

export async function POST(request: Request) {
  let input: unknown;
  try {
    input = JSON.parse(await boundedText(request, 8192));
  } catch {
    return new Response(null, { status: 400, headers: privateHeaders });
  }
  const result = schema.safeParse(input);
  if (!result.success)
    return new Response(null, { status: 400, headers: privateHeaders });
  const {
    kind,
    revision,
    budget,
    category,
    funding,
    vatMode,
    quantities,
    school,
    project,
    contact,
    number,
  } = result.data;
  const source = [catalog, shopCatalog].find(
    (option) => option.revision === revision,
  );
  if (!source)
    return new Response(null, { status: 409, headers: privateHeaders });
  const initialProducts = source.products.filter(
    (product) => product.category === category,
  );
  const quote = calculateQuote(initialProducts, quantities, vatMode);
  if (
    (!source.demo && vatMode !== source.shop.vatMode) ||
    !quote.lines.length ||
    quote.lines.length !== Object.keys(quantities).length ||
    quote.total > budget
  ) {
    return new Response(null, { status: 422, headers: privateHeaders });
  }

  const details = {
    approval: [
      "เรียน ผู้อำนวยการสถานศึกษา",
      `ขออนุมัติจัดซื้อสำหรับโครงการ ${project}`,
    ],
    quotation: [
      `ผู้จำหน่ายที่ขอราคา ${source.shop.name}`,
      "ราคาและเงื่อนไขรอผู้จำหน่ายยืนยัน",
    ],
    inspection: [
      "เลขที่เอกสารจัดซื้อ ................................ วันที่รับ ..............................",
      "จำนวนรับจริงและผลการตรวจรับ ......................................................",
    ],
  };
  const pdf = await makePdf(procurementDraftNames[kind], [
    "สำหรับตรวจทานก่อนใช้ · ฉบับร่าง",
    `เลขอ้างอิง ${number}`,
    `โรงเรียน ${school}`,
    `โครงการ ${project}`,
    `ผู้ติดต่อ ${contact}`,
    `หมวดงบประมาณ ${funding}`,
    source === shopCatalog
      ? "ราคาอ้างอิงเอกสารร้านเทอม 2/2569"
      : "สินค้าและราคาตัวอย่างสำหรับคำนวณ",
    ...details[kind],
    ...quote.lines.map(
      ({ product, quantity, total, discount }, i) =>
        `${i + 1}. ${product.name}  ${quantity} ${product.unit} × ${formatMoney(product.priceSatang)} บาท${discount ? ` · ส่วนลด ${formatMoney(discount)} บาท` : ""} · สุทธิ ${formatMoney(total)} บาท`,
    ),
    vatMode === "none"
      ? "ประมาณการนี้ยังไม่บวกภาษีเพิ่ม"
      : `VAT ที่ใช้คำนวณ ${formatMoney(quote.vat)} บาท`,
    `รวมประมาณการ ${formatMoney(quote.total)} บาท · เหลืองบ ${formatMoney(budget - quote.total)} บาท`,
    "ตรวจสอบราคา ภาษี ค่าจัดส่ง และเอกสารที่ต้นสังกัดกำหนดก่อนใช้",
    "ลงชื่อ ........................................................ วันที่ ..............................",
  ]);
  return new Response(new Uint8Array(pdf), {
    headers: {
      ...privateHeaders,
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="draft-${kind}.pdf"`,
    },
  });
}
