import type { Branch } from "./domain";
export type WalletRate = {
  carrier: string;
  maxGrams: number;
  sell: number;
  cost?: number;
};
export type Movement = {
  id: string;
  at: string;
  kind: "credit" | "charge" | "refund";
  delta: number;
  receipt?: string;
  reference?: string;
  // Signed upstream cost, private to the operator and fixed on the day of sale.
  providerCost?: number;
};
export type Wallet = {
  enabled: boolean;
  rates: WalletRate[];
  movements: Movement[];
  requests: {
    id: string;
    at: string;
    amount: number;
    reference: string;
    status: "pending" | "approved" | "declined";
  }[];
};
export const walletBalance = (b: Branch) =>
  (b.wallet?.movements ?? []).reduce((n, m) => n + m.delta, 0);
export function walletRate(b: Branch, carrier: string, kg: number) {
  if (!b.wallet?.enabled || !Number.isFinite(kg) || kg <= 0) return;
  const grams = Math.ceil(kg * 1000 - 1e-7);
  return b.wallet.rates
    .filter((r) => r.carrier === carrier && r.maxGrams >= grams)
    .sort((a, b) => a.maxGrams - b.maxGrams)[0];
}
export function walletDay(branches: Branch[], date: string) {
  let credits = 0,
    charges = 0,
    refunds = 0,
    cost = 0,
    pieces = 0,
    returns = 0;
  for (const b of branches) {
    for (const row of b.wallet?.movements ?? []) {
      if (
        new Date(Date.parse(row.at) + 7 * 3600000)
          .toISOString()
          .slice(0, 10) !== date
      )
        continue;
      if (row.kind === "credit") credits += row.delta;
      else {
        if (row.kind === "charge") {
          charges -= row.delta;
          pieces++;
        } else {
          refunds += row.delta;
          returns++;
        }
        cost += row.providerCost ?? 0;
      }
    }
  }
  return {
    credits,
    charges,
    refunds,
    cost,
    pieces,
    returns,
    profit: charges - refunds - cost,
  };
}
