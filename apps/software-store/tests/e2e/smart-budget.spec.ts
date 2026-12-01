import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";

test("teachers can adjust a bundle, preview an A4 quote, and share it without teacher data", async ({
  page,
  context,
  isMobile,
}) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: (text: string) =>
          sessionStorage.setItem("budget-test-clipboard", text),
      },
    });
  });

  await page.goto("/products?section=supplies");
  await page
    .getByRole("link", {
      name: "จัดชุดสินค้าตามงบและขอใบเสนอราคา",
      exact: true,
    })
    .click();
  await expect(page).toHaveURL(/\/budget$/);
  await page.getByRole("button", { name: "15,000 บาท", exact: true }).click();
  await page.getByLabel("หมวดสินค้า").selectOption("office");
  await page
    .getByLabel("ภาษีมูลค่าเพิ่ม (ทดลองคำนวณ)")
    .selectOption("excluded");
  await page.getByRole("button", { name: "ไปจัดรายการ" }).click();
  await page.getByRole("button", { name: "จัดชุดอัตโนมัติตามงบ" }).dblclick();
  const summary = page.getByRole("complementary", { name: "สรุปงบประมาณ" });
  await expect(summary).toBeVisible();
  const before = await page.getByTestId("budget-remaining").textContent();
  const remove = page
    .getByRole("button", { name: /^ลด / })
    .filter({ visible: true });
  await page
    .locator("button")
    .and(remove)
    .and(page.locator(":enabled"))
    .first()
    .click();
  await expect(page.getByTestId("budget-remaining")).not.toHaveText(
    before ?? "",
  );
  const quantity = page.getByRole("textbox", {
    name: "จำนวน กระดาษ A4 80 แกรม 5 รีม",
  });
  await quantity.fill("9999");
  await expect(
    page.getByRole("status").filter({ hasText: "จำนวนนี้จะทำให้เกินงบ" }),
  ).toBeVisible();
  await expect(quantity).not.toHaveValue("9999");
  const dock = await summary.boundingBox();
  expect(dock?.y).toBeGreaterThan(0);
  expect(Math.round((dock?.y ?? 0) + (dock?.height ?? 0))).toBe(
    page.viewportSize()?.height,
  );

  await page.getByRole("button", { name: "ไปออกใบเสนอราคา" }).click();
  const create = page.getByRole("button", { name: "สร้างใบเสนอราคาเบื้องต้น" });
  await create.click();
  await expect(page.locator("#smart-budget-quotation")).toHaveCount(0);
  await page.getByRole("button", { name: "ใช้ข้อมูลโรงเรียนตัวอย่าง" }).click();
  await page.getByLabel("ชื่อโรงเรียน").fill("โรงเรียน ทดสอบ & <วงเล็บ>");
  await page
    .getByLabel("ชื่อโครงการ")
    .fill("โครงการอุปกรณ์สำนักงาน ".repeat(5));
  await page.getByLabel("แสดงยอดจ่ายโดยประมาณหลังหัก ณ ที่จ่าย 1%").check();
  await create.click();
  const paper = page.locator("#smart-budget-quotation");
  await expect(paper).toContainText("โรงเรียน ทดสอบ & <วงเล็บ>");
  await expect(paper).toContainText("ยอดรวมสุทธิ");
  await expect(paper).toContainText("VAT 7%");
  await expect(paper).toContainText("ยอดโอนหลังหัก");
  await expect(paper.locator("tbody tr")).not.toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "เปิด LINE @125cbuuu" }),
  ).toHaveAttribute(
    "href",
    /^https:\/\/line\.me\/R\/oaMessage\/%40125cbuuu\/\?/,
  );
  await page.getByRole("button", { name: "คัดลอกสรุปรายการ" }).click();
  expect(
    await page.evaluate(() => sessionStorage.getItem("budget-test-clipboard")),
  ).toContain("โรงเรียน ทดสอบ & <วงเล็บ>");

  await page.getByRole("button", { name: "แชร์ลิงก์รายการ" }).click();
  const share = await page.evaluate(() =>
    sessionStorage.getItem("budget-test-clipboard"),
  );
  expect(share).toContain("/budget#estimate?");
  expect(decodeURIComponent(share ?? "")).not.toContain("โรงเรียน");
  const guest = await context.newPage();
  await guest.goto(share!);
  await expect(
    guest.getByRole("heading", { name: "รายการที่ได้รับ" }),
  ).toBeVisible();
  await expect(guest.getByText("โรงเรียน ทดสอบ & <วงเล็บ>")).toHaveCount(0);
  await guest.getByRole("button", { name: "ใช้ชุดนี้แล้วปรับรายการ" }).click();
  await expect(
    guest.getByRole("complementary", { name: "สรุปงบประมาณ" }),
  ).toBeVisible();
  await guest.close();

  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  if (!isMobile) {
    await page.emulateMedia({ media: "print" });
    await expect(
      page.getByRole("button", { name: "พิมพ์ / บันทึก PDF" }),
    ).toBeHidden();
    await expect(page.locator(".site-header")).toBeHidden();
    await expect(paper).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const pdf = await PDFDocument.load(
      await page.pdf({ preferCSSPageSize: true, format: "A4" }),
    );
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getPage(0).getWidth()).toBeCloseTo(595, -1);
    expect(pdf.getPage(0).getHeight()).toBeCloseTo(842, -1);
  }
});

test("a budget smaller than any item stays unchanged", async ({ page }) => {
  await page.goto("/budget");
  await page.getByLabel("งบประมาณ (บาท)").fill("๐.๐๑");
  await page.getByRole("button", { name: "ไปจัดรายการ" }).click();
  await page.getByRole("button", { name: "จัดชุดอัตโนมัติตามงบ" }).click();
  await expect(
    page.getByText("ยังจัดชุดอัตโนมัติในงบนี้ไม่ได้", { exact: false }),
  ).toBeVisible();
  await expect(page.getByTestId("budget-remaining")).toHaveText("0.01 บาท");
  await expect(
    page.getByRole("button", { name: "ไปออกใบเสนอราคา" }),
  ).toBeDisabled();
});
