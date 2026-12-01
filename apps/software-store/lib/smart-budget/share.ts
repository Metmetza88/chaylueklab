import {
  calculateQuote,
  categories,
  maxBudget,
  maxQuantity,
  vatModes,
} from "./math";
import type { Category, Product, Quantities, VatMode } from "./math";

type ShareData = {
  category: Category;
  budget: number;
  vatMode: VatMode;
  quantities: Quantities;
};

export function estimateHash(revision: string, data: ShareData): string {
  const params = new URLSearchParams({
    v: revision,
    c: data.category,
    b: String(data.budget),
    t: data.vatMode,
  });
  for (const [id, quantity] of Object.entries(data.quantities)) {
    if (quantity > 0) params.append("p", id + ":" + quantity);
  }
  return "#estimate?" + params.toString();
}

export function readEstimate(
  hash: string,
  config: {
    revision: string;
    products: readonly Product[];
    demo: boolean;
    shop: { vatMode: VatMode };
  },
): ShareData | "expired" | "invalid" | null {
  if (!hash.startsWith("#estimate?")) return null;
  if (hash.length > 12_000) return "invalid";
  const params = new URLSearchParams(hash.slice(10));
  if (params.get("v") !== config.revision) return "expired";
  const category = categories.find((value) => value === params.get("c"));
  const vatMode = vatModes.find((value) => value === params.get("t"));
  const cents = params.get("b") ?? "";
  const budget = /^\d{1,11}$/.test(cents) ? Number(cents) : 0;
  if (
    !category ||
    !vatMode ||
    budget <= 0 ||
    budget > maxBudget ||
    (!config.demo && vatMode !== config.shop.vatMode)
  )
    return "invalid";

  const products = config.products.filter(
    (product) => product.category === category,
  );
  const selections = params.getAll("p");
  if (!selections.length || selections.length > products.length)
    return "invalid";
  const quantities: Record<string, number> = {};
  for (const selection of selections) {
    const [id, count, extra] = selection.split(":");
    if (
      extra !== undefined ||
      !/^\d{1,5}$/.test(count ?? "") ||
      Object.hasOwn(quantities, id) ||
      !products.some((product) => product.id === id)
    )
      return "invalid";
    const quantity = Number(count);
    if (quantity < 1 || quantity > maxQuantity) return "invalid";
    quantities[id] = quantity;
  }
  if (calculateQuote(products, quantities, vatMode).total > budget)
    return "invalid";
  return { category, budget, quantities, vatMode };
}
