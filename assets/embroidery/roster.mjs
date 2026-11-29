import { unzipSync, strFromU8 } from "./vendor/fflate.mjs";

export const ROSTER_LIMIT = 300;
export const FIELDS = {
  title: ["คำนำหน้า", "title", "prefix"],
  first: ["ชื่อ", "firstname", "givenname"],
  last: ["นามสกุล", "lastname", "surname", "familyname"],
  name: ["ชื่อสกุล", "ชื่อนามสกุล", "ชื่อและนามสกุล", "fullname", "name"],
  grade: ["ชั้น", "ชั้นเรียน", "grade", "class"],
  room: ["ห้อง", "ห้องเรียน", "room"],
  code: [
    "รหัสนักเรียน",
    "เลขประจำตัว",
    "เลขประจำตัวนักเรียน",
    "studentid",
    "id",
    "code",
  ],
  school: ["โรงเรียน", "ชื่อโรงเรียน", "school"],
};
export const emptyRow = {
  title: "",
  first: "",
  last: "",
  name: "",
  grade: "",
  room: "",
  code: "",
  school: "",
};
export const fullName = (row) =>
  row.name.trim() || [row.title, row.first, row.last].filter(Boolean).join(" ");
const normalize = (value) =>
  String(value ?? "")
    .normalize("NFC")
    .trim();
const key = (value) =>
  normalize(value)
    .toLowerCase()
    .replace(/[\s_./-]/g, "");

function delimited(text, delimiter) {
  const rows = [];
  let row = [],
    field = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"' && quoted && text[i + 1] === '"') {
      field += '"';
      i++;
    } else if (char === '"' && (quoted || field === "")) {
      quoted = !quoted;
    } else if (!quoted && (char === delimiter || char === "\n")) {
      row.push(field);
      field = "";
      if (char === "\n") {
        rows.push(row);
        row = [];
      }
    } else if (quoted || char !== "\r") field += char;
  }
  if (quoted) throw new Error("พบเครื่องหมายคำพูดที่ยังเปิดอยู่ในรายการ");
  rows.push([...row, field]);
  return rows;
}

export function parseRosterText(text) {
  text = text.replace(/^\uFEFF/, "");
  const first = text.trimStart().split(/\r?\n/, 1)[0];
  const delimiter = first.includes("\t")
    ? "\t"
    : first.includes(",")
      ? ","
      : first.includes(";")
        ? ";"
        : null;
  return normalizeRows(
    delimiter
      ? delimited(text, delimiter)
      : text.split(/\r?\n/).map((line) => [line]),
  );
}

export function normalizeRows(rows) {
  const nonempty = rows.filter((row) => row.some((cell) => normalize(cell)));
  const columns = (nonempty[0] || []).map((cell) =>
    Object.keys(FIELDS).find((field) => FIELDS[field].includes(key(cell))),
  );
  const hasHeader = columns.some((column) =>
    ["first", "last", "name"].includes(column),
  );
  const data = hasHeader ? nonempty.slice(1) : nonempty;
  if (data.length > ROSTER_LIMIT)
    throw new Error("นำเข้าได้ครั้งละไม่เกิน 300 รายชื่อ");
  return data.map((row) => {
    const item = { ...emptyRow };
    if (hasHeader) {
      columns.forEach((column, index) => {
        if (column) item[column] = normalize(row[index]);
      });
    } else item.name = row.map(normalize).filter(Boolean).join(" ");
    return item;
  });
}

export function parseXlsx(bytes) {
  let expanded = 0;
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize }) => {
      if (
        !/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(
          name,
        )
      )
        return false;
      expanded += originalSize;
      if (expanded > 16_000_000)
        throw new Error("ข้อมูลภายใน Excel มีขนาดเกิน 16 MB");
      return true;
    },
  });
  const read = (path) => {
    if (!files[path]) return null;
    const xml = new DOMParser().parseFromString(
      strFromU8(files[path]),
      "application/xml",
    );
    if (xml.querySelector("parsererror"))
      throw new Error("โครงสร้างไฟล์ Excel ไม่ถูกต้อง");
    return xml;
  };
  const sheet = read("xl/workbook.xml")?.getElementsByTagName("sheet")[0];
  const relId = sheet?.getAttribute("r:id");
  const rel = [
    ...(read("xl/_rels/workbook.xml.rels")?.getElementsByTagName(
      "Relationship",
    ) || []),
  ].find((entry) => entry.getAttribute("Id") === relId);
  const target = rel?.getAttribute("Target");
  const path = target
    ? target.startsWith("/")
      ? target.slice(1)
      : "xl/" + target
    : "xl/worksheets/sheet1.xml";
  const xml = read(path);
  if (!xml) throw new Error("ไม่พบข้อมูลในชีตแรกของ Excel");
  const strings = [
    ...(read("xl/sharedStrings.xml")?.getElementsByTagName("si") || []),
  ].map((item) =>
    [...item.getElementsByTagName("t")].map((t) => t.textContent).join(""),
  );
  const rows = [...xml.getElementsByTagName("row")].map((row) => {
    const cells = [];
    for (const cell of row.getElementsByTagName("c")) {
      const address = /^[A-Z]+/.exec(cell.getAttribute("r") || "")?.[0] || "";
      const index =
        [...address].reduce((n, char) => n * 26 + char.charCodeAt(0) - 64, 0) -
        1;
      if (index < 0 || index > 255) continue;
      const value = cell.getElementsByTagName("v")[0]?.textContent ?? "";
      const type = cell.getAttribute("t");
      cells[index] =
        type === "s"
          ? strings[Number(value)]
          : type === "inlineStr"
            ? [...cell.getElementsByTagName("t")]
                .map((t) => t.textContent)
                .join("")
            : value;
    }
    return Array.from(cells, normalize);
  });
  return normalizeRows(rows);
}

export function rosterIssues(rows) {
  const names = new Map();
  const ids = new Map();
  const record = (map, value, index) => {
    if (value) map.set(value, [...(map.get(value) || []), index]);
  };
  rows.forEach((row, index) => {
    record(names, key(fullName(row)), index);
    if (row.code) record(ids, key(row.school) + "|" + key(row.code), index);
  });
  const duplicates = (map, index) =>
    [...map.values()].some(
      (group) => group.length > 1 && group.includes(index),
    );
  return rows.map((row, index) => {
    const issues = [];
    const name = fullName(row);
    if (!name || name.length > 110 || thaiMarksInvalid(name))
      issues.push("ตรวจชื่อและสระ/วรรณยุกต์");
    if (duplicates(names, index) || duplicates(ids, index))
      issues.push("ชื่อหรือรหัสซ้ำ");
    return issues;
  });
}

export function thaiMarksInvalid(text) {
  return /(?:^|[^\u0E01-\u0E2E\u0E31\u0E34-\u0E3A\u0E47-\u0E4E])[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]|[\u0E48-\u0E4B]{2}/u.test(
    text,
  );
}

export function fileStem(value) {
  const clean = normalize(value)
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, "_")
    .replace(/^[. ]+|[. ]+$/g, "");
  const bounded = [...clean].slice(0, 65).join("");
  return !bounded ||
    /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(bounded)
    ? "woramet-" + bounded
    : bounded;
}

export function csvCell(value) {
  const cell = normalize(value);
  return (
    '"' +
    (/^[=+\-@\t\r]/.test(cell) ? "'" : "") +
    cell.replaceAll('"', '""') +
    '"'
  );
}
