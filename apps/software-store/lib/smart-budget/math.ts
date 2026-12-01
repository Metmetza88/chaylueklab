export const categories = ["teaching", "sports", "office"] as const;
export type Category = (typeof categories)[number];
export const categoryLabels: Record<Category, string> = {
  teaching: "สื่อการสอนและ STEM",
  sports: "อุปกรณ์กีฬา",
  office: "เครื่องเขียนและสำนักงาน",
};
export const vatModes = ["included", "excluded", "none"] as const;
export type VatMode = (typeof vatModes)[number];
export const maxBudget = 99_999_999_999; // Satang
export const maxQuantity = 10_000;
export const maxAutoProducts = 8;

export type Product = {
  id: string;
  category: Category;
  name: string;
  unit: string;
  priceSatang: number;
  discountBps: number;
  autoLimit: number;
};
export type Quantities = Readonly<Record<string, number>>;

const moneyFormatter = new Intl.NumberFormat("th-TH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
export const formatMoney = (satang: number) =>
  moneyFormatter.format(satang / 100);

export function parseBudget(value: string): number | null {
  const decimal = value
    .trim()
    .replace(/[๐-๙]/g, (digit) =>
      String(digit.charCodeAt(0) - "๐".charCodeAt(0)),
    );
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(decimal)) return null;
  const [baht, satang = ""] = decimal.replaceAll(",", "").split(".");
  const total = Number(baht) * 100 + Number(satang.padEnd(2, "0"));
  return Number.isSafeInteger(total) && total > 0 && total <= maxBudget
    ? total
    : null;
}

// All ratios here are positive and rounded to the nearest satang, half up.
export function roundRatio(
  amount: number,
  numerator: number,
  denominator: number,
): number {
  const n = BigInt(amount) * BigInt(numerator);
  const d = BigInt(denominator);
  return Number((n * 2n + d) / (d * 2n));
}

export function quoteLine(
  product: Product,
  quantity: number,
  vatMode: VatMode,
) {
  const subtotal = product.priceSatang * quantity;
  const discount = roundRatio(subtotal, product.discountBps, 10_000);
  const discounted = subtotal - discount;
  const vat =
    vatMode === "none"
      ? 0
      : roundRatio(discounted, 7, vatMode === "included" ? 107 : 100);
  const net = vatMode === "included" ? discounted - vat : discounted;
  return { product, quantity, subtotal, discount, net, vat, total: net + vat };
}

export function calculateQuote(
  products: readonly Product[],
  quantities: Quantities,
  vatMode: VatMode,
) {
  const lines = products.flatMap((product) => {
    const qty = quantities[product.id];
    return Number.isInteger(qty) && qty > 0 && qty <= maxQuantity
      ? [quoteLine(product, qty, vatMode)]
      : [];
  });
  return {
    lines,
    ...lines.reduce(
      (sum, line) => ({
        subtotal: sum.subtotal + line.subtotal,
        discount: sum.discount + line.discount,
        net: sum.net + line.net,
        vat: sum.vat + line.vat,
        total: sum.total + line.total,
      }),
      { subtotal: 0, discount: 0, net: 0, vat: 0, total: 0 },
    ),
  };
}

type Combination = { quantities: number[]; total: number; distinct: number };

function enumerate(prices: number[][], budget: number): Combination[] {
  let combinations: Combination[] = [{ quantities: [], total: 0, distinct: 0 }];
  for (const options of prices) {
    combinations = combinations.flatMap((previous) =>
      options.flatMap((price, quantity) => {
        const total = previous.total + price;
        return total > budget
          ? []
          : [
              {
                quantities: [...previous.quantities, quantity],
                total,
                distinct: previous.distinct + Number(quantity > 0),
              },
            ];
      }),
    );
  }
  return combinations;
}

function highestAffordable(options: Combination[], budget: number) {
  let low = 0;
  let high = options.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (options[middle].total <= budget) low = middle + 1;
    else high = middle;
  }
  return options[low - 1];
}

// Find the closest total within the budget and configured quantity limits.
// Prefer a set of at least two SKUs when one is affordable.
export function recommendBundle(
  products: readonly Product[],
  budget: number,
  vatMode: VatMode,
): Quantities {
  const candidates = products.filter((product) => product.autoLimit > 0);
  const prices = candidates.map((product) =>
    Array.from(
      { length: product.autoLimit + 1 },
      (_, quantity) => quoteLine(product, quantity, vatMode).total,
    ),
  );
  const split = Math.floor(candidates.length / 2);
  const right: Combination[][] = Array.from(
    { length: prices.length - split + 1 },
    () => [],
  );
  for (const option of enumerate(prices.slice(split), budget))
    right[option.distinct].push(option);
  for (const options of right) options.sort((a, b) => a.total - b.total);

  let best: Combination = { quantities: [], total: 0, distinct: 0 };
  for (const left of enumerate(prices.slice(0, split), budget)) {
    for (const options of right) {
      const match = highestAffordable(options, budget - left.total);
      if (!match) continue;
      const total = left.total + match.total;
      const distinct = left.distinct + match.distinct;
      const diverse = distinct >= 2;
      const bestIsDiverse = best.distinct >= 2;
      if (
        diverse !== bestIsDiverse
          ? diverse
          : total > best.total ||
            (total === best.total && distinct > best.distinct)
      ) {
        best = {
          quantities: [...left.quantities, ...match.quantities],
          total,
          distinct,
        };
      }
    }
  }
  return Object.fromEntries(
    candidates.flatMap(({ id }, index) =>
      best.quantities[index] ? [[id, best.quantities[index]]] : [],
    ),
  );
}

const digits = [
  "",
  "หนึ่ง",
  "สอง",
  "สาม",
  "สี่",
  "ห้า",
  "หก",
  "เจ็ด",
  "แปด",
  "เก้า",
];
const positions = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];

function readNumber(value: number, hasPrefix = false): string {
  if (value >= 1_000_000) {
    return (
      readNumber(Math.floor(value / 1_000_000), hasPrefix) +
      "ล้าน" +
      readNumber(value % 1_000_000, true)
    );
  }
  return String(value)
    .split("")
    .map((char, index, chars) => {
      const digit = Number(char);
      if (!digit) return "";
      const place = chars.length - index - 1;
      if (place === 0 && digit === 1 && (hasPrefix || chars.length > 1))
        return "เอ็ด";
      if (place === 1 && digit <= 2) return digit === 1 ? "สิบ" : "ยี่สิบ";
      return digits[digit] + positions[place];
    })
    .join("");
}

export function bahtText(satang: number): string {
  const baht = Math.floor(satang / 100);
  const cents = satang % 100;
  const bahtPart = baht ? readNumber(baht) + "บาท" : "";
  if (cents) return bahtPart + readNumber(cents) + "สตางค์";
  return (bahtPart || "ศูนย์บาท") + "ถ้วน";
}
