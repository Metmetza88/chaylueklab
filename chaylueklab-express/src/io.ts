import { zipSync, strToU8 } from "fflate";
import { type Receipt, day } from "./domain";
const xmlText = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export function rows(sales: Receipt[], code: string, demo: boolean) {
  return [
    [
      "Branch",
      "Bangkok date",
      "Receipt",
      "Carrier",
      "Sales THB",
      "Cost THB",
      "Profit THB",
      "COD THB",
      "System fee THB",
      "Profit after fee THB",
    ],
    ...sales.map((r) => [
      demo ? "DEMO " + code : code,
      day(r.at),
      r.id,
      r.parcel?.carrier ?? "POS",
      r.total / 100,
      r.cost / 100,
      (r.total - r.cost) / 100,
      (r.parcel?.cod ?? 0) / 100,
      (r.share?.amount ?? 0) / 100,
      (r.total - r.cost - (r.share?.amount ?? 0)) / 100,
    ]),
  ];
}
export function download(data: (string | number)[][], excel: boolean) {
  const csv =
    "\ufeff" +
    data
      .map((row) =>
        row
          .map((cell) => '"' + String(cell).replaceAll('"', '""') + '"')
          .join(","),
      )
      .join("\r\n");
  const sheet = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const link = (type: string, target: string) =>
    strToU8(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${target}"/></Relationships>`,
    );
  const bytes = excel
    ? zipSync({
        "[Content_Types].xml": strToU8(
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
        ),
        "_rels/.rels": link("officeDocument", "xl/workbook.xml"),
        "xl/workbook.xml": strToU8(
          `<workbook xmlns="${sheet}" xmlns:r="${rel}"><sheets><sheet name="Sales" sheetId="1" r:id="rId1"/></sheets></workbook>`,
        ),
        "xl/_rels/workbook.xml.rels": link(
          "worksheet",
          "worksheets/sheet1.xml",
        ),
        "xl/worksheets/sheet1.xml": strToU8(
          `<worksheet xmlns="${sheet}"><sheetData>${data.map((row) => "<row>" + row.map((x) => (typeof x === "number" ? "<c><v>" + x + "</v></c>" : '<c t="inlineStr"><is><t>' + xmlText(x) + "</t></is></c>")).join("") + "</row>").join("")}</sheetData></worksheet>`,
        ),
      })
    : strToU8(csv);
  const a = document.createElement("a");
  a.download = "express-" + day() + (excel ? ".xlsx" : ".csv");
  a.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)]));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
