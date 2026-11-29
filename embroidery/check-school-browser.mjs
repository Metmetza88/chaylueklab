import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  unzipSync,
  zipSync,
  strToU8,
  strFromU8,
} from "../assets/embroidery/vendor/fflate.mjs";

const { chromium, webkit, devices } = await import(
  process.env.PLAYWRIGHT_MODULE
    ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href
    : "playwright"
);
const output = resolve(
  process.env.EMBROIDERY_REPORT_DIR || "embroidery/reports",
);
const base = process.env.EMBROIDERY_URL || "http://127.0.0.1:4176";
const cells = (values) =>
  values
    .map(
      (value, index) =>
        '<c r="' +
        String.fromCharCode(65 + index) +
        '1" t="inlineStr"><is><t>' +
        value +
        "</t></is></c>",
    )
    .join("");
const xml =
  '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
  '<row r="1">' +
  cells(["ชื่อ", "นามสกุล", "รหัสนักเรียน", "โรงเรียน", "ห้อง"]) +
  "</row>" +
  '<row r="2">' +
  cells(["ต้นกล้า", "ทดสอบ", "0005", "ทดสอบ", "1"]) +
  "</row>" +
  '<row r="3">' +
  cells(["ต้นกล้า", "ทดสอบ", "0005", "ทดสอบ", "2"]) +
  "</row>" +
  "</sheetData></worksheet>";
const xlsx = zipSync({
  "xl/workbook.xml": strToU8(
    '<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet r:id="rId2"/></sheets></workbook>',
  ),
  "xl/_rels/workbook.xml.rels": strToU8(
    '<Relationships><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
  ),
  "xl/worksheets/sheet2.xml": strToU8(xml),
});
function textPdf(text) {
  const content = "BT /F1 24 Tf 60 720 Td (" + text + ") Tj ET\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + content.length + " >>\nstream\n" + content + "endstream",
  ];
  return pdf(objects);
}
function scannedPdf(jpeg) {
  const content = "q 760 0 0 180 0 0 cm /Im Do Q\n";
  const image = Buffer.from(jpeg, "base64").toString("hex") + ">\n";
  return pdf([
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 760 180] /Resources << /XObject << /Im 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /XObject /Subtype /Image /Width 760 /Height 180 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length " +
      image.length +
      " >>\nstream\n" +
      image +
      "endstream",
    "<< /Length " + content.length + " >>\nstream\n" + content + "endstream",
  ]);
}
function pdf(objects) {
  let document = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((object, index) => {
    offsets.push(document.length);
    document += index + 1 + " 0 obj\n" + object + "\nendobj\n";
  });
  const xref = document.length;
  document += "xref\n0 6\n0000000000 65535 f \n";
  document += offsets
    .map((offset) => String(offset).padStart(10, "0") + " 00000 n \n")
    .join("");
  return Buffer.from(
    document +
      "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
      xref +
      "\n%%EOF\n",
  );
}
await mkdir(output, { recursive: true });

for (const [label, browserType, options] of [
  ["desktop", chromium, {}],
  [
    "iphone",
    webkit,
    { ...devices["iPhone 13"], defaultBrowserType: undefined },
  ],
]) {
  const browser = await browserType.launch(
    label === "desktop" && process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox"] }
      : {},
  );
  try {
    const page = await browser.newPage({ ...options, acceptDownloads: true });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(base + "/embroidery-studio.html");
    assert.equal(
      await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      true,
    );
    await page.locator("#open-school-shop").click();
    const shop = page.locator("#school-shop");
    const status = shop.locator("#shop-status");
    const tab = (name) => shop.locator('[data-shop-tab="' + name + '"]');
    const fill = (name, content) => shop.locator("#shop-" + name).fill(content);
    const click = (name) => shop.locator("#shop-" + name).click();
    const waitStatus = (fragment) =>
      page.waitForFunction(
        (value) =>
          document.querySelector("#shop-status").textContent.includes(value),
        fragment,
        { timeout: 15000 },
      );
    const download = async (id) => {
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        click(id),
      ]);
      const path = resolve(output, label + "-" + file.suggestedFilename());
      await file.saveAs(path);
      return readFile(path);
    };
    for (const id of ["name", "preview"]) {
      const inView = await shop.locator("#shop-" + id).evaluate((field) => {
        const fieldBox = field.getBoundingClientRect();
        const dialogBox = field.closest("dialog").getBoundingClientRect();
        return (
          fieldBox.top >= dialogBox.top && fieldBox.bottom <= dialogBox.bottom
        );
      });
      assert.equal(inView, true, id + " should fit before scrolling");
    }
    assert.equal(await shop.locator("#shop-width").isVisible(), false);
    assert.equal(await shop.locator("#shop-export").isDisabled(), true);
    assert.equal(await shop.locator("#shop-template").isDisabled(), true);
    assert.match(
      await shop.locator("#shop-template").textContent(),
      /ยังไม่มีแม่แบบ/,
    );
    await click("preview");
    await waitStatus("กรอกชื่อหรือข้อความ");
    await shop.getByText("ตั้งค่าแม่แบบโรงเรียน", { exact: true }).click();
    await fill("school", "โรงเรียนทดสอบ");
    await fill("abbreviation", "ร.ท.");
    await click("save-template");
    assert.match(
      await shop.locator("#shop-template-status").textContent(),
      /บันทึกแม่แบบ/,
    );
    assert.equal(
      await shop.locator("#shop-template").inputValue(),
      "โรงเรียนทดสอบ",
    );
    await shop.getByText("ตั้งค่าแม่แบบโรงเรียน", { exact: true }).click();
    await fill("name", "ปิ่นทดสอบ\nAlice Example");
    await click("preview");
    await waitStatus("ตรวจไฟล์แล้ว");
    assert.equal(await shop.locator("#shop-canvas").isVisible(), true);
    assert.equal((await download("export")).subarray(0, 3).toString(), "LA:");
    await shop.getByText("ปรับขนาด สี และฝีเข็ม", { exact: true }).click();
    const format = shop.locator("#shop-format");
    await format.selectOption("pes");
    assert.equal(
      await shop.locator("#shop-export").textContent(),
      "ดาวน์โหลด PES",
    );
    assert.equal(await shop.locator("#shop-export").isDisabled(), true);
    assert.equal(await shop.locator("#shop-canvas").isVisible(), false);
    await format.selectOption("dst");
    await shop.getByText("ปรับขนาด สี และฝีเข็ม", { exact: true }).click();
    await click("close");
    await page.locator("#open-school-roster").click();
    assert.equal(await shop.locator("#shop-upload").isVisible(), true);
    assert.equal(await shop.locator("#shop-paste").isVisible(), false);
    assert.equal(await shop.locator("#shop-batch").isDisabled(), true);
    await click("batch-settings");
    assert.equal(await shop.locator("#shop-width").isVisible(), true);
    await tab("roster").click();
    const load = (name, mimeType, buffer) =>
      shop.locator("#shop-upload").setInputFiles({ name, mimeType, buffer });
    await load(
      "synthetic-roster.pdf",
      "application/pdf",
      textPdf("Alice Example"),
    );
    await waitStatus("ตรวจแก้ข้อความที่อ่านได้");
    assert.equal(
      await shop.locator("#shop-paste").inputValue(),
      "Alice Example",
    );
    assert.equal(await shop.locator("#shop-rows tr").count(), 0);
    const photo = await page.evaluate(async () => {
      const font = await new FontFace(
        "Photo Thai",
        "url(./assets/embroidery/vendor/NotoSansThai-Bold.ttf)",
      ).load();
      document.fonts.add(font);
      const canvas = document.createElement("canvas");
      canvas.width = 760;
      canvas.height = 180;
      const context = canvas.getContext("2d");
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = "black";
      context.font = '76px "Photo Thai", sans-serif';
      context.fillText("สมชาย ทดสอบ", 36, 120);
      return {
        png: canvas.toDataURL().split(",")[1],
        jpeg: canvas.toDataURL("image/jpeg", 0.92).split(",")[1],
      };
    });
    await load(
      "synthetic-roster.png",
      "image/png",
      Buffer.from(photo.png, "base64"),
    );
    await waitStatus("ตรวจแก้ข้อความที่อ่านได้");
    assert.match(await shop.locator("#shop-paste").inputValue(), /สมชาย/);
    assert.equal(await shop.locator("#shop-rows tr").count(), 0);
    await load("synthetic-scan.pdf", "application/pdf", scannedPdf(photo.jpeg));
    await waitStatus("ตรวจแก้ข้อความที่อ่านได้");
    assert.match(await shop.locator("#shop-paste").inputValue(), /สมชาย/);
    assert.equal(await shop.locator("#shop-rows tr").count(), 0);
    await shop.locator("#shop-upload").setInputFiles({
      name: "synthetic-roster.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: Buffer.from(xlsx),
    });
    await waitStatus("นำเข้า 2");
    assert.equal(await shop.getByRole("textbox", { name: "โรงเรียน 1", exact: true }).isVisible(), false);
    await click("details");
    assert.equal(await shop.getByRole("textbox", { name: "โรงเรียน 1", exact: true }).isVisible(), true);
    await click("details");
    assert.match(
      await shop.locator("#shop-rows").textContent(),
      /ชื่อหรือรหัสซ้ำ/,
    );
    await click("batch");
    await waitStatus("แก้ไขชื่อหรือรหัสซ้ำ");
    await shop
      .getByRole("textbox", { name: "ชื่อ 2", exact: true })
      .fill("Alicia");
    await shop
      .getByRole("textbox", { name: "รหัสนักเรียน 2", exact: true })
      .fill("0006");
    await click("batch");
    await waitStatus("สร้างได้ 2 จาก 2");
    const archive = unzipSync(new Uint8Array(await download("zip")));
    assert.deepEqual(Object.keys(archive).sort(), [
      "0005.dst",
      "0006.dst",
      "รายการงานปัก.csv",
    ]);
    assert.equal(strFromU8(archive["0005.dst"].subarray(0, 3)), "LA:");
    assert.match(strFromU8(archive["รายการงานปัก.csv"]), /"0005.dst"/);
    await shop.locator("#shop-menu summary").click();
    await tab("orders").click();
    await fill("order-school", "โรงเรียนทดสอบ");
    await fill("order-count", "3");
    await fill("order-price", "20");
    await click("order-save");
    await waitStatus("บันทึกออเดอร์แล้ว");
    const order = shop.locator("#shop-orders article");
    assert.match(await order.textContent(), /60\.00/);
    await order.locator("select").selectOption("2");
    assert.match(await order.locator("p").textContent(), /ปักเสร็จ/);
    await click("close");
    const [logoPicker] = await Promise.all([
      page.waitForEvent("filechooser"),
      page.locator("#open-logo").click(),
    ]);
    await logoPicker.setFiles("embroidery/samples/synthetic-crest.png");
    await page.waitForFunction(() => document.querySelector("#status").textContent.includes("ภาพพร้อมแล้ว"));
    assert.equal(await page.locator("#digitize").isVisible(), true);
    assert.deepEqual(errors, []);
    console.log(
      "PASS",
      label,
      "Thai/English preview, XLSX, text/scanned PDF, local Thai OCR, duplicate editing, DST ZIP, order status",
    );
  } catch (error) {
    console.error(label, error.message);
    throw error;
  } finally {
    await browser.close();
  }
}
