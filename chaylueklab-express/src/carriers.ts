import { carriers, type Party } from "./domain";
export interface Adapter {
  name: string;
  mode: "manual" | "sandbox" | "live";
  quote?: (
    p: Party,
  ) => Promise<{ satang: number; source: string; expires: number }>;
  track?: (number: string) => Promise<{ status: string; source: string }>;
  label?: (number: string) => Promise<Blob>;
}
export const registry: Adapter[] = carriers.map((name) => ({
  name,
  mode: "manual",
}));
export async function compare(p: Party, providers = registry) {
  const results = await Promise.allSettled(
    providers
      .filter((a) => a.mode === "live" && a.quote)
      .map(async (a) => ({ carrier: a.name, ...(await a.quote!(p)) })),
  );
  return results
    .flatMap((r) =>
      r.status === "fulfilled" &&
      r.value.source &&
      r.value.expires > Date.now() &&
      Number.isSafeInteger(r.value.satang) &&
      r.value.satang >= 0
        ? [r.value]
        : [],
    )
    .sort((a, b) => a.satang - b.satang);
}

export type SandboxPrice = {
  code: string;
  carrier: string;
  sell: number | null;
  // Returned only to the platform administrator.
  cost?: number;
  shipping?: number;
  codFee?: number;
};

export type SandboxJob = {
  id: string;
  code: string;
  at: string;
  cost: number;
  cod: number;
  stage:
    | "booking"
    | "booked"
    | "confirming"
    | "confirmed"
    | "collecting"
    | "pickup"
    | "review";
  purchase?: string;
  reference?: string;
  tracking?: string;
  pickup?: string;
  ticket?: string;
};
