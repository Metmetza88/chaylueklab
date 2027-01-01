import { preview, staffReview } from "../server/satuek-scan.ts";
import { fixture, sign } from "./satuek-fixture.ts";
async function demo() {
  for (const code of ["JT", "FLASH", "EMS"] as const) {
    const f = fixture(code);
    const run = (body: unknown) =>
      preview(f.scope, sign(body, f.scope.secret), f.consent(), f.ctx);
    console.log(
      code,
      f.body.app,
      "→ เรียกรถ",
      (await run({ stage: "pickup", ticket: "TEST-001" })).status,
    );
    console.log(
      "พนักงานตรวจ",
      staffReview("Staff", f.sale, f.body.tracking, "TEST-PROOF").status,
    );
    const result = await run(f.body);
    if (result.status !== "preview" || result.sent !== false)
      throw Error("Expected dry run");
    console.log(result.messages[0].text);
    console.log(
      "สแกนซ้ำ",
      (await run({ ...f.body, eventId: "TEST-NEW" })).status,
      "\n",
    );
  }
  console.log("ส่ง LINE จริง 0 ข้อความ");
}
demo().catch(() => {
  process.exitCode = 1;
});
