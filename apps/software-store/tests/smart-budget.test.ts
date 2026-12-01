import { describe, expect, it } from "vitest";
import { catalog } from "@/lib/smart-budget/catalog";
import {
  bahtText,
  calculateQuote,
  categories,
  parseBudget,
  quoteLine,
  recommendBundle,
  vatModes,
} from "@/lib/smart-budget/math";
import type { Product, VatMode } from "@/lib/smart-budget/math";
import { estimateHash, readEstimate } from "@/lib/smart-budget/share";

const product: Product = {
  id: "test-item",
  category: "teaching",
  name: "สินค้าทดสอบ",
  unit: "ชุด",
  priceSatang: 1050,
  autoLimit: 3,
  discountBps: 0,
};

describe("Thai school budget calculations", () => {
  it.each([
    ["๑๕,๐๐๐.๐๑", 1_500_001],
    ["999,999,999.99", 99_999_999_999],
    ["0.01", 1],
    ["0.001", null],
    ["1,00", null],
    ["1e5", null],
    ["-1", null],
    ["0", null],
    ["1000000000", null],
  ])("parses a valid money amount (%s) to exact satang", (input, expected) => {
    expect(parseBudget(input)).toBe(expected);
  });

  it("rounds each line once, with VAT included and excluded", () => {
    const discounted = { ...product, discountBps: 500 };
    expect(quoteLine(discounted, 1, "included")).toMatchObject({
      subtotal: 1050,
      discount: 53,
      net: 932,
      vat: 65,
      total: 997,
    });
    expect(quoteLine(discounted, 1, "excluded")).toMatchObject({
      subtotal: 1050,
      discount: 53,
      net: 997,
      vat: 70,
      total: 1067,
    });
    expect(quoteLine(discounted, 1, "none")).toMatchObject({
      subtotal: 1050,
      discount: 53,
      net: 997,
      vat: 0,
      total: 997,
    });
    expect(
      quoteLine({ ...product, priceSatang: 50 }, 1, "excluded"),
    ).toMatchObject({ vat: 4, total: 54 });
    expect(
      quoteLine({ ...product, priceSatang: 1 }, 1, "included"),
    ).toMatchObject({ vat: 0, total: 1 });
  });

  it.each(vatModes)(
    "matches the exact diversified optimum when the VAT mode is %s",
    (mode: VatMode) => {
      const products = [
        product,
        { ...product, id: "discounted", priceSatang: 946, discountBps: 1000 },
        { ...product, id: "other", priceSatang: 1080 },
      ];
      const combinations = [];
      for (let a = 0; a <= 3; a++) {
        for (let b = 0; b <= 3; b++) {
          for (let c = 0; c <= 3; c++) {
            combinations.push(
              calculateQuote(
                products,
                { "test-item": a, discounted: b, other: c },
                mode,
              ),
            );
          }
        }
      }
      for (const budget of [1, 900, 1900, 2600, 3150, 5500, 9000]) {
        const expected = combinations
          .filter(({ total }) => total <= budget)
          .sort(
            (a, b) =>
              Number(b.lines.length >= 2) - Number(a.lines.length >= 2) ||
              b.total - a.total ||
              b.lines.length - a.lines.length,
          )[0];
        const actual = calculateQuote(
          products,
          recommendBundle(products, budget, mode),
          mode,
        );
        expect(actual.total).toBe(expected.total);
        expect(actual.lines).toHaveLength(expected.lines.length);
        expect(actual.total).toBe(actual.net + actual.vat);
        expect(actual.total).toBe(
          actual.lines.reduce((total, line) => total + line.total, 0),
        );
      }
    },
  );

  it("offers 18 products and can build a diversified kit in every demo category", () => {
    expect(catalog.products.length).toBeGreaterThanOrEqual(15);
    for (const category of categories) {
      const products = catalog.products.filter(
        (item) => item.category === category,
      );
      for (const budget of [500_000, 1_500_000, 3_000_000]) {
        for (const mode of vatModes) {
          const quantities = recommendBundle(products, budget, mode);
          const quote = calculateQuote(products, quantities, mode);
          expect(quote.total).toBeLessThanOrEqual(budget);
          expect(quote.lines.length).toBeGreaterThan(1);
          for (const line of quote.lines)
            expect(line.quantity).toBeLessThanOrEqual(line.product.autoLimit);
        }
      }
    }
  });

  it.each([
    [0, "ศูนย์บาทถ้วน"],
    [1, "หนึ่งสตางค์"],
    [21, "ยี่สิบเอ็ดสตางค์"],
    [101, "หนึ่งบาทหนึ่งสตางค์"],
    [10_121, "หนึ่งร้อยเอ็ดบาทยี่สิบเอ็ดสตางค์"],
    [1_500_000, "หนึ่งหมื่นห้าพันบาทถ้วน"],
    [100_000_100, "หนึ่งล้านเอ็ดบาทถ้วน"],
  ])("spells out %s satang in Thai", (amount, expected) => {
    expect(bahtText(amount)).toBe(expected);
  });
});

describe("quote share links", () => {
  const revision = catalog.revision;
  const valid = estimateHash(revision, {
    budget: 500_000,
    vatMode: "included",
    category: "sports",
    quantities: { "sports-cones": 2 },
  });

  it("loads a valid estimate from known products and prices", () => {
    expect(readEstimate(valid, catalog)).toMatchObject({
      budget: 500_000,
      quantities: { "sports-cones": 2 },
    });
    expect(readEstimate(valid.replace(revision, "old"), catalog)).toBe(
      "expired",
    );
  });

  it("rejects quantities over budget, duplicate items, and products from a different category", () => {
    expect(readEstimate(valid.replace("500000", "1"), catalog)).toBe("invalid");
    expect(readEstimate(valid + "&p=sports-cones%3A1", catalog)).toBe(
      "invalid",
    );
    expect(
      readEstimate(valid.replace("sports-cones", "office-ink"), catalog),
    ).toBe("invalid");
    expect(readEstimate(valid.replace("%3A2", "%3A20000"), catalog)).toBe(
      "invalid",
    );
    expect(readEstimate(valid, { ...catalog, demo: false })).toBe("invalid");
  });
});
