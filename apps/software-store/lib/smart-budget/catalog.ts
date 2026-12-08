import { createHash } from "node:crypto";
import { z } from "zod";
import config from "./catalog.json";
import { categories, maxAutoProducts, vatModes } from "./math";

const catalogSchema = z
  .object({
    demo: z.boolean(),
    shop: z.object({
      name: z.string().trim().min(1).max(120),
      address: z.string().trim().min(1).max(300),
      taxId: z.string().regex(/^(?:\d{13})?$/),
      logoPath: z
        .string()
        .regex(
          /^(?:\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:png|jpg|jpeg|webp|svg))?$/,
        ),
      vatMode: z.enum(vatModes),
    }),
    products: z
      .array(
        z.object({
          id: z
            .string()
            .regex(/^[a-z0-9]+(?:-[a-z0-9]+)+$/)
            .max(36),
          category: z.enum(categories),
          name: z.string().trim().min(1).max(120),
          unit: z.string().trim().min(1).max(30),
          // These bounds keep all line totals and sums within safe integer range.
          priceSatang: z.number().int().positive().max(1_000_000_000),
          autoLimit: z.number().int().min(0).max(8),
          discountBps: z.number().int().min(0).max(9_999).default(0),
        }),
      )
      .min(1)
      .max(200),
  })
  .superRefine(({ shop, demo, products }, ctx) => {
    if (!demo && shop.vatMode !== "none" && !shop.taxId) {
      ctx.addIssue({
        code: "custom",
        path: ["shop", "taxId"],
        message: "VAT requires the registered seller tax ID.",
      });
    }
    if (new Set(products.map(({ id }) => id)).size !== products.length) {
      ctx.addIssue({
        code: "custom",
        path: ["products"],
        message: "Product IDs must be unique.",
      });
    }
    for (const category of categories) {
      if (
        products.filter(
          (item) => item.category === category && item.autoLimit > 0,
        ).length > maxAutoProducts
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["products"],
          message:
            "Too many automatic products in " +
            category +
            ". Set autoLimit: 0 for the others.",
        });
      }
    }
  });

function validateCatalog(input: unknown) {
  const validated = catalogSchema.parse(input);
  return {
    ...validated,
    revision: createHash("sha256")
      .update(JSON.stringify(validated))
      .digest("hex")
      .slice(0, 16),
  };
}

export const catalog = validateCatalog(config);

// Reference prices from the shop's public stationery list for term 2/2569.
export const shopCatalog = validateCatalog({
  ...config,
  products: [
    ["1", "office", "สมุด สพฐ. 40 แผ่น", "เล่ม", 12],
    ["2", "office", "สมุด สพฐ. 80 แผ่น", "เล่ม", 24],
    ["19", "teaching", "สีไม้ยาวมาสเตอร์ 12 สี", "กล่อง", 65],
    ["33", "office", "ดินสอ HB", "แท่ง", 5],
    ["38", "office", "ชุดดินสอ ยางลบ และไม้บรรทัด", "ชุด", 20],
    ["41", "teaching", "ชุดเรขาและวงเวียน", "ชุด", 20],
    ["54", "teaching", "แบบฝึกหัดคัดไทย ก–ฮ", "เล่ม", 30],
    ["55", "teaching", "แบบฝึกคัดอังกฤษ A–Z", "เล่ม", 30],
    ["57", "teaching", "แบบฝึกเรียนนับเลข", "เล่ม", 30],
    ["58", "teaching", "แบบฝึกหัดคัดเขียนตัวเลข", "เล่ม", 30],
    ["60", "teaching", "พจนานุกรมศัพท์ภาษาไทย", "เล่ม", 50],
    ["62", "teaching", "ศัพท์ภาษาอังกฤษ ป.1–6 เล่มเล็ก", "เล่ม", 69],
  ].map(([index, category, name, unit, baht]) => ({
    id: `shop-${index}`,
    category,
    name,
    unit,
    priceSatang: Number(baht) * 100,
    autoLimit: 8,
  })),
});

export type BudgetCatalog = typeof catalog;
