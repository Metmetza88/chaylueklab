import { sandboxPrices } from "./shippop.ts";
import { bestByCarrier, preferred, testParcels } from "../src/stuek.ts";

// CI logs must be safe even on a public fork. Only fixed service codes may leave.
export async function verifyCoverage(key: string, send: typeof fetch = fetch) {
  if (!key.trim()) throw Error("Missing Sandbox credential");
  const results: string[] = [];
  for (const parcel of testParcels) {
    const rates = await sandboxPrices({ ...parcel, branch: "TEST" }, key, send);
    const choices = bestByCarrier(rates, (r) => r.cost);
    const line = choices
      .map((r, i) => preferred[i].label + "=" + (r?.code ?? "N/A"))
      .join(" ");
    results.push(
      parcel.from.postcode +
        " -> " +
        parcel.to.postcode +
        " " +
        parcel.weight +
        "kg " +
        line,
    );
  }
  return results;
}

if (import.meta.main) {
  const key = process.env.SHIPPOP_SANDBOX_API_KEY?.trim();
  if (!key) {
    console.error("Missing Sandbox key. No request sent.");
    process.exitCode = 2;
  } else if (!process.argv.includes("--sandbox")) {
    console.log("SKIPPED: explicit --sandbox required. No request sent.");
  } else {
    try {
      const lines = await verifyCoverage(key);
      for (const line of lines) console.log(line);
      if (!lines.some((l) => /=(JNTP|JNTD|FLE|FLEDS|EMST)\b/.test(l))) {
        console.error("No eligible J&T, Flash or EMS service.");
        process.exitCode = 1;
      }
    } catch {
      console.error(
        "Sandbox check stopped. Check credentials, account and route permissions.",
      );
      process.exitCode = 1;
    }
  }
}
