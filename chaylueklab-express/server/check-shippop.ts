import { sandboxPrices } from "./shippop.ts";
const key = process.env.SHIPPOP_SANDBOX_API_KEY;
if (!key?.trim()) {
  console.log(
    "::warning::BLOCKED - SHIPPOP_SANDBOX_API_KEY unavailable to this Express workflow. No request sent.",
  );
  process.exitCode = 2;
} else {
  try {
    const rates = await sandboxPrices(
      {
        branch: "TEST",
        from: {
          district: "ถนนพญาไท",
          state: "ราชเทวี",
          province: "กรุงเทพมหานคร",
          postcode: "10400",
        },
        to: {
          district: "สีลม",
          state: "บางรัก",
          province: "กรุงเทพมหานคร",
          postcode: "10500",
        },
        weight: 1,
        width: 15,
        length: 20,
        height: 10,
        cod: 0,
      },
      key,
    );
    if (!rates.length) throw Error();
    console.log(
      "Verified available Sandbox rate codes",
      rates.map((x) => x.code).join(", "),
    );
  } catch {
    console.error(
      "No verified Sandbox rates. Check account, network and provider response.",
    );
    process.exitCode = 1;
  }
}
