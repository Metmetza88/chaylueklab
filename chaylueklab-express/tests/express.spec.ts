import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const fill = (p: Page, key: string, text: string) =>
  p
    .locator('input[name="' + key + '"]')
    .first()
    .fill(text);
test.beforeEach(async ({ page: p }) => {
  await p.goto("/");
  await button(p, "Language").click();
});
test("cash sale, parcel, receipt, lookup, close, export, reset", async ({
  page: p,
}) => {
  await button(p, "New parcel").click();
  await button(p, "Open shift").click();
  for (const [key, value] of Object.entries({
    sender: "Sender",
    receiver: "Recipient",
    phone: "0000000000",
    senderPhone: "0000000000",
    senderAddress: "Demo",
    address: "Demo",
    weight: "1",
    width: "1",
    height: "1",
    length: "1",
    fee: "35",
    cost: "30",
    cod: "500",
    tracking: "DEMOONLY",
    discount: "2",
    tender: "100",
  }))
    await fill(p, key, value);
  await p.getByLabel("SKU", { exact: true }).fill("BOX-A");
  await p.getByLabel("SKU", { exact: true }).press("Enter");
  await button(p, "Confirm sale").click();
  await expect(p.getByText("Saved • Change ฿55")).toBeVisible();
  await p
    .locator(".card")
    .first()
    .getByRole("button", { name: "Receipt" })
    .click();
  await expect(p.locator("article")).toContainText("฿45");
  await p.getByLabel("mm").selectOption("100");
  await expect(p.locator("article")).toContainText("NOT A CARRIER LABEL");
  const pdf = (await p.pdf({ preferCSSPageSize: true })).toString("latin1");
  const boxes = [...pdf.matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g)];
  expect(boxes).toHaveLength(1);
  expect(Math.abs((+boxes[0][1] * 25.4) / 72 - 100)).toBeLessThan(1);
  expect(Math.abs((+boxes[0][2] * 25.4) / 72 - 150)).toBeLessThan(1);
  await p.getByLabel("mm").selectOption("58");
  expect((await p.pdf()).length).toBeGreaterThan(500);
  await p.reload();
  await button(p, "Language").click();
  await button(p, "Parcels").click();
  await p.getByRole("searchbox").fill("DEMOONLY");
  await expect(
    p.getByText("Sender → Recipient", { exact: false }),
  ).toBeVisible();
  await button(p, "Pending COD").click();
  await expect(
    p.getByText("Sender → Recipient", { exact: false }),
  ).toBeVisible();
  await button(p, "Awaiting pickup").click();
  await p.locator('[name="action"]').selectOption("pickup");
  await button(p, "All").click();
  await p.locator('[name="action"]').selectOption("pickup");
  await fill(p, "reference", "ROUND-1");
  await button(p, "Record").click();
  await expect(p.getByText("Pickup ROUND-1", { exact: false })).toBeVisible();
  await button(p, "Cash & shifts").click();
  await fill(p, "cash", "45");
  await button(p, "Close shift").click();
  await expect(button(p, "Open shift")).toBeVisible();
  await button(p, "Reports").click();
  for (const label of ["CSV", "Excel"]) {
    const file = p.waitForEvent("download");
    await button(p, label).click();
    const buf = readFileSync(await (await file).path());
    const text =
      label === "CSV"
        ? buf.toString()
        : strFromU8(unzipSync(buf)["xl/worksheets/sheet1.xml"]);
    expect(text).toContain("45");
    expect(text).not.toContain("0000000000");
  }
  p.once("dialog", (d) => d.accept());
  await button(p, "Reset Demo").click();
  await button(p, "Parcels").click();
  await p.getByRole("searchbox").fill("DEMOONLY");
  await expect(p.getByText("No records yet")).toBeVisible();
});
test("price edit, franchise application and isolated branch", async ({
  page: p,
}) => {
  await button(p, "Franchise plans").click();
  await p.getByText("Edit price").first().click();
  await fill(p, "price", "3010");
  await button(p, "Save").first().click();
  await expect(p.getByText("฿3,010")).toBeVisible();
  await p.locator('select[name="type"]').selectOption("apply");
  await fill(p, "name", "Demo Store");
  await fill(p, "contact", "Sample");
  await button(p, "Submit request").click();
  await fill(p, "code", "TT-01");
  await fill(p, "until", "2099-01-01");
  await button(p, "Approve and create").click();
  await expect(p.getByText("complete")).toBeVisible();
  await p.getByLabel("Branch", { exact: true }).selectOption("TT-01");
  await button(p, "Overview").click();
  await expect(p.locator(".metric strong").first()).toHaveText("฿0");
  await expect(p.getByText("No records yet").first()).toBeVisible();
});
for (const width of [360, 390, 768, 1024, 1440])
  test("layout " + width, async ({ page: p }) => {
    await p.setViewportSize({ width, height: 840 });
    await button(p, "Theme").click();
    for (const title of [
      "Overview",
      "Point of sale",
      "Parcels",
      "Inventory",
      "Cash & shifts",
      "Reports",
      "Branches",
      "Fees & referrals",
      "Franchise plans",
      "Requests & orders",
      "Services",
      "Help & support",
      "Audit log",
    ]) {
      if (width <= 1000) await button(p, "Menu").click();
      await p.locator("nav").getByText(title, { exact: true }).click();
      if (title === "Point of sale") await button(p, "Open shift").click();
      expect(
        await p.evaluate(() => document.documentElement.scrollWidth),
        title,
      ).toBeLessThanOrEqual(width);
    }
  });
test("stock, ticket, service flag and audit", async ({ page: p }) => {
  await button(p, "Inventory").click();
  for (const [k, v] of Object.entries({
    sku: "TEST",
    name: "TestBox",
    cost: "20",
    price: "25",
    qty: "4",
  }))
    await fill(p, k, v);
  await button(p, "Add product").click();
  await expect(p.getByText("TestBox × 4")).toBeVisible();
  await button(p, "Help & support").click();
  await fill(p, "note", "Paper jam");
  await button(p, "Submit ticket").click();
  await button(p, "Resolve").click();
  await expect(p.getByText("Paper jamClosed")).toBeVisible();
  await button(p, "Services").click();
  await button(p, "OFF").first().click();
  await expect(button(p, "ON · Pending API")).toBeVisible();
  await button(p, "Audit log").click();
  await expect(p.getByText("· flag", { exact: false })).toBeVisible();
});
test("void a mistaken sale and retain its original receipt", async ({
  page: p,
}) => {
  await button(p, "New parcel").click();
  await button(p, "Open shift").click();
  await button(p, "Products only").click();
  await p.getByLabel("SKU", { exact: true }).fill("BOX-A");
  await p.getByLabel("SKU", { exact: true }).press("Enter");
  await fill(p, "tender", "12");
  await expect(p.locator(".basket")).toContainText("฿6");
  await button(p, "Confirm sale").click();
  await expect(p.getByText("Saved • Change ฿0")).toBeVisible();
  await button(p, "Receipt").first().click();
  await p.getByText("Void this receipt").click();
  await fill(p, "reason", "Duplicate bill");
  p.once("dialog", (d) => d.accept());
  await button(p, "Confirm void").click();
  await expect(p.getByText("VOID", { exact: true })).toBeVisible();
  await button(p, "Cash & shifts").click();
  await expect(p.getByText(/Duplicate bill/)).toBeVisible();
  await expect(p.getByText(/Expected cash/)).toContainText("฿0");
});
test("branch rates fill the POS and monthly draft is unique", async ({
  page: p,
}) => {
  await button(p, "Branches").click();
  await button(p, "Save draft").click();
  await expect(button(p, "Save draft")).toHaveCount(0);
  for (const [k, v] of Object.entries({
    maxGrams: "1000",
    fee: "48",
    cost: "30",
    packing: "5",
    discount: "3",
  }))
    await fill(p, k, v);
  await button(p, "Save branch rate").click();
  await expect(
    p.getByText("J&T Express ≤ 1000 g", { exact: true }),
  ).toBeVisible();
  await p.reload();
  await button(p, "Language").click();
  await button(p, "New parcel").click();
  await button(p, "Open shift").click();
  await fill(p, "weight", "1");
  await p.locator(".rateChoice").click();
  await expect(p.locator(".basket")).toContainText("฿50");
  await expect(p.locator(".basket")).toContainText("฿20");
  await expect(p.locator("[name=cost]")).toHaveValue("30.00");
  await fill(p, "weight", "2");
  await expect(p.getByRole("alert")).toContainText("Rate changed");
});
test("record a package and partial referral payout", async ({ page: p }) => {
  await button(p, "Branches").click();
  for (const [k, v] of Object.entries({
    code: "INVITE",
    name: "Partner",
    until: "2099-01-01",
  }))
    await fill(p, k, v);
  await button(p, "Create branch").click();
  await button(p, "Fees & referrals").click();
  await p.locator('[name="referrer"]').selectOption("INVITE");
  await fill(p, "amount", "4900");
  await fill(p, "reference", "TEST-001");
  p.once("dialog", (d) => d.accept());
  await button(p, "Record package payment").click();
  await expect(p.getByText(/INVITE · 10% · ฿490/)).toBeVisible();
  await p.getByLabel("Branch", { exact: true }).selectOption("INVITE");
  await expect(p.locator(".feeGrid")).toContainText("฿490");
  await fill(p, "amount", "200");
  await fill(p, "reference", "TEST-002");
  p.once("dialog", (d) => d.accept());
  await button(p, "Pay referral").click();
  await expect(p.locator(".feeGrid")).toContainText("฿290");
});

test("Stuek sample: nine cases, correct markup, partner export and no remote price traffic", async ({
  page: p,
}) => {
  const traffic: string[] = [];
  p.on("request", (r) => {
    if (/shippop|\/api\/shop/.test(r.url())) traffic.push(r.url());
  });
  await button(p, "Stuek rates").click();
  await fill(p, "markup", "3.25");
  await button(p, "Save markup").click();
  await button(p, "Check all 9").click();
  await expect(p.locator(".stuek-row")).toHaveCount(9);
  await expect(p.locator(".stuek-grid > div")).toHaveCount(27);
  await expect(p.locator(".stuek-row").first()).toContainText("฿23.25");
  await expect(p.locator(".stuek-row").first()).toContainText("Cost ฿20");
  await button(p, "Preview partner prices").click();
  await expect(p.locator(".stuek-grid").first()).not.toContainText("Cost");
  await expect(p.locator(".stuek-settings")).toHaveCount(0);
  const download = p.waitForEvent("download");
  await button(p, "CSV").click();
  const csv = readFileSync(await (await download).path(), "utf8");
  expect(csv).not.toContain("cost_thb");
  expect(csv.split(/\r?\n/)).toHaveLength(28);
  expect(csv).toContain("SIMULATION,31150,10400,0.5,J&T,JNTP,23.25");
  await p.setViewportSize({ width: 360, height: 850 });
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await p.getByLabel("Destination").selectOption("2");
  await expect(p.locator(".stuek-row")).toHaveCount(0);
  await button(p, "Compare rates").click();
  await expect(p.locator(".stuek-row")).toContainText("90110");
  expect(traffic).toEqual([]);
});

test("postcode results are offline and clear when sender postcode changes", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 360, height: 830 });
  const outbound: string[] = [];
  p.on("request", (r) => outbound.push(r.url()));
  await button(p, "New parcel").click();
  await button(p, "Open shift").click();
  const s = p.getByLabel("Sender postcode", { exact: true }),
    r = p.getByLabel("Recipient postcode", { exact: true });
  await s.fill("๓๑๑๕๐");
  await expect(p.locator(".area-list button")).toHaveCount(16);
  await button(p, "ต.สตึก อ.สตึก จ.บุรีรัมย์").click();
  await fill(p, "senderAddress", "18/1");
  await fill(p, "address", "20 ทดสอบ 10400");
  await expect(r).toHaveValue("10400");
  await button(p, "แขวงถนนพญาไท เขตราชเทวี กรุงเทพมหานคร").click();
  await expect(p.locator("[name=senderAddressFull]")).toHaveValue(
    "18/1 ต.สตึก อ.สตึก จ.บุรีรัมย์ 31150",
  );
  await expect(p.locator("[name=addressFull]")).toHaveValue(
    "20 ทดสอบ แขวงถนนพญาไท เขตราชเทวี กรุงเทพมหานคร 10400",
  );
  await s.fill("99999");
  await expect(p.locator("[name=senderAddressFull]")).toHaveValue("");
  await expect(p.getByText("Unknown postcode. Please check it.")).toBeVisible();
  await expect(p.locator("[name=addressFull]")).toHaveValue(/10400/);
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  expect(outbound).toEqual([]);
});
test("demo member wallet from first credit to receipt and one refund on mobile", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await button(p, "Menu").click();
  await button(p, "Member wallet").click();
  await button(p, "Start with ฿100 test credit").click();
  await expect(p.locator(".wallet-balance")).toContainText("฿100");
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await button(p, "Go to checkout").click();
  await button(p, "Open shift").click();
  p.once("dialog", (d) => d.accept());
  await button(p, "Fill sample parcel").click();
  await expect(p.locator("[name=senderAddressFull]")).toHaveValue(/สตึก.*31150/);
  await expect(p.locator("[name=addressFull]")).toHaveValue(/วัดเกต.*50000/);
  await expect(p.locator(".basket")).toContainText("฿77");
  await fill(p, "weight", "3.1");
  await expect(button(p, "Confirm sale")).toBeDisabled();
  await fill(p, "weight", "1");
  await button(p, "Confirm sale").click();
  await expect(p.locator(".pos-credit")).toContainText("฿77");
  await expect(p.getByLabel("Sender postcode", { exact: true })).toHaveValue(
    "",
  );
  await p
    .locator(".card")
    .first()
    .getByRole("button", { name: "Receipt" })
    .click();
  await p.getByLabel("mm").selectOption("100");
  await expect(p.locator("article")).toContainText("สตึก");
  await expect(p.locator("article")).toContainText("50000");
  await p.getByText("Void this receipt").click();
  await fill(p, "reason", "QA");
  p.once("dialog", (d) => d.accept());
  await button(p, "Confirm void").click();
  await expect(p.locator(".pos-credit")).toContainText("฿100");
  await p.locator(".pos-credit button").click();
  await expect(p.getByTestId("shipping-profit")).toHaveText("฿0");
  await expect(p.getByText(/Reversal ·/)).toBeVisible();
});
