import { expect, test } from "@playwright/test";

test("sports results can be exported from the live demo", async ({ page }) => {
  await page.goto("/demo/met-sport");
  await page.getByLabel("คะแนนสีฟ้า").fill("10");
  await page.getByRole("button", { name: "บันทึกผลตัวอย่าง" }).click();
  await expect(page.locator(".sport-rankings")).toContainText("28 คะแนน");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "ดาวน์โหลดสรุป CSV" }).click();
  expect((await download).suggestedFilename()).toBe("met-sport-demo.csv");
});

test("a previous quote selection uses the current package rates after upgrade", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("chaylueklab-school-quotation", JSON.stringify({
      "met-sport": "source",
      "met-inventory": "service",
    }));
  });
  await page.goto("/contact#quotation");
  const quote = page.getByRole("region", { name: "ตะกร้าใบเสนอราคา (2)" });
  await expect(quote.locator(".quote-estimate")).toContainText("ยอดประเมินปีแรก 7,400–10,000 บาท");
  await quote.getByRole("button", { name: "นำ MET Sport ออก" }).click();
  await page.reload();
  const remaining = page.getByRole("region", { name: "ตะกร้าใบเสนอราคา (1)" });
  await expect(remaining.locator(".quote-estimate")).toContainText("ยอดประเมินรายปี 3,500 บาท");
  await expect(remaining).not.toContainText("MET Sport");
});

test("comparison limits selection to three products and includes procurement categories", async ({
  page,
}) => {
  await page.goto("/compare");
  const picker = page.getByLabel("เลือกโปรแกรม");
  for (const slug of ["met-sport", "met-certificate", "met-attendance"]) {
    await picker.selectOption(slug);
    await page.getByRole("button", { name: "เพิ่มเพื่อเปรียบเทียบ" }).click();
  }
  await expect(picker).toBeDisabled();
  const table = page.getByRole("table");
  await expect(table.getByRole("columnheader")).toHaveCount(4);
  await expect(
    table.getByRole("rowheader", { name: "หมวดงานสำหรับพิจารณางบ" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "นำ MET Certificate ออก" }).click();
  await expect(picker).toBeEnabled();
});
