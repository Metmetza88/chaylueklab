import { expect, test } from "@playwright/test";

test("sports results are readable on screen, shareable as text, and exportable as CSV", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async ({ text }: ShareData) => {
        document.body.dataset.sharedRanking = text;
        document.body.dataset.shareCalls = String(
          Number(document.body.dataset.shareCalls || 0) + 1,
        );
        await new Promise<void>((resolve) => setTimeout(resolve, 400));
      },
    });
  });
  await page.goto("/demo/met-sport");
  await expect(page.getByLabel("คะแนนสีฟ้า")).toHaveValue("");
  await expect(page.getByLabel("คะแนนสีทอง")).toHaveValue("");
  await page.getByRole("button", { name: "บันทึกผลตัวอย่าง" }).click();
  await expect(page.locator(".sport-rankings")).toContainText("25 คะแนน");
  await page.getByLabel("คะแนนสีฟ้า").fill("10");
  await page.getByLabel("เลือกการแข่งขัน").selectOption("1");
  await page.getByLabel("เลือกการแข่งขัน").selectOption("0");
  await expect(page.getByLabel("คะแนนสีฟ้า")).toHaveValue("10");
  await page.getByLabel("คะแนนสีทอง").fill("0");
  await page.getByRole("button", { name: "บันทึกผลตัวอย่าง" }).click();
  await expect(page.locator(".sport-rankings")).toContainText("28 คะแนน");
  await expect(page.getByText(/บันทึกผล สีฟ้า 10–0 สีทอง แล้ว/)).toBeVisible();
  await page.getByRole("button", { name: "แชร์สรุปอันดับ" }).dblclick();
  await expect(page.locator("body")).toHaveAttribute(
    "data-shared-ranking",
    /1\. สีฟ้า — 28 คะแนน/,
  );
  await expect(page.locator("body")).toHaveAttribute("data-share-calls", "1");
  const csv = page.getByRole("button", { name: "ดาวน์โหลดสรุป CSV" });
  await expect(csv).toBeHidden();
  await page.getByText("ส่งออกสำหรับ Excel / Numbers", { exact: true }).click();
  const download = page.waitForEvent("download");
  await csv.click();
  expect((await download).suggestedFilename()).toBe("met-sport-demo.csv");

  await page.getByLabel("เลือกการแข่งขัน").selectOption("1");
  await expect(page.getByLabel("คะแนนสีเขียว")).toHaveValue("");
  await page.getByLabel("เลือกการแข่งขัน").selectOption("0");
  await expect(page.getByLabel("คะแนนสีฟ้า")).toHaveValue("10");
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
