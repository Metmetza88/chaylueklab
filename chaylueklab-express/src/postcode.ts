import addresses, { type ThaiAddressRow } from "@riz007/thai-address-data";
export type Area = Omit<ThaiAddressRow, "zipcode">;
export const blankArea: Area = { subdistrict: "", district: "", province: "" };
const codes = new Map<string, Area[]>();
for (const { zipcode, ...area } of addresses) {
  const group = codes.get(zipcode) ?? [];
  group.push(area);
  codes.set(zipcode, group);
}
// Keep the district namesake easy to reach in long lists on small screens.
for (const rows of codes.values()) {
  rows.sort(
    (a, b) =>
      Number(b.subdistrict === b.district) -
      Number(a.subdistrict === a.district),
  );
}
export const digits = (v: string) =>
  v.replace(/[๐-๙]/g, (n) => String(n.charCodeAt(0) - 3664));
export function areasFor(code: string) {
  return codes.get(digits(code)) ?? [];
}
export function formatArea(a: Area) {
  return a.province === "กรุงเทพมหานคร"
    ? `แขวง${a.subdistrict} เขต${a.district} กรุงเทพมหานคร`
    : `ต.${a.subdistrict} อ.${a.district} จ.${a.province}`;
}
// Recognise a final postcode in pasted text, keeping all house and street details.
export function splitAddress(value: string) {
  const found = digits(value).match(/(?:^|[\s,]|[^\d/])([1-9]\d{4})\s*$/);
  if (!found) return;
  const zip = found[1];
  const line = value.trimEnd().slice(0, -5).trimEnd();
  const matches = areasFor(zip).filter((a) => {
    const sub = a.subdistrict.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(
      "(?:ตำบล|ต\\.|แขวง|แขวง\\.)\\s*" + sub + "(?=\\s|,|อ\\.|อำเภอ|เขต|$)",
    ).test(line);
  });
  if (matches.length === 1) {
    const a = matches[0];
    const pos = line.search(
      new RegExp(
        "(?:ตำบล|ต\\.|แขวง\\.?|แขวง)\\s*" +
          a.subdistrict +
          "(?=\\s|,|อ\\.|อำเภอ|เขต|$)",
      ),
    );
    const tail = line.slice(pos).replace(/[\s,.]/g, "");
    const compact = tail
      .replace(/^(ตำบล|ต|แขวง)/, "")
      .slice(a.subdistrict.length);
    const valid = [
      "",
      a.province,
      "จ" + a.province,
      "จังหวัด" + a.province,
      "กรุงเทพมหานคร" === a.province ? "กทม" : "",
    ];
    if (
      [
        "",
        "อ" + a.district,
        "อำเภอ" + a.district,
        "เขต" + a.district,
        a.district,
      ].some((d) => valid.some((p) => compact === d + p))
    ) {
      return { line: line.slice(0, pos).trimEnd(), zip, area: a };
    }
  }
  return { line, zip, area: undefined };
}
