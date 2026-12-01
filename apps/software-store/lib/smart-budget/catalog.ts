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

const validated = catalogSchema.parse(config);
export const catalog = {
  ...validated,
  revision: createHash("sha256")
    .update(JSON.stringify(validated))
    .digest("hex")
    .slice(0, 16),
};
export type BudgetCatalog = typeof catalog;
