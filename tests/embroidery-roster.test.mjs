import assert from "node:assert/strict";
import test from "node:test";
import {
  csvCell,
  fileStem,
  fullName,
  parseRosterText,
  rosterIssues,
  thaiMarksInvalid,
} from "../assets/embroidery/roster.mjs";

test("Thai and English student columns, quoted CSV, and zero-prefixed IDs", () => {
  const [thai, english] = parseRosterText(
    "\uFEFFคำนำหน้า,ชื่อ,นามสกุล,รหัสนักเรียน,โรงเรียน,ห้อง\r\n" +
      'เด็กชาย,ต้นกล้า,สมมติ,0007,"ทดสอบ, โรงเรียน",1\r\n,Alice,Example,0008,Test,2',
  );
  assert.equal(fullName(thai), "เด็กชาย ต้นกล้า สมมติ");
  assert.equal(thai.school, "ทดสอบ, โรงเรียน");
  assert.equal(thai.code, "0007");
  assert.equal(fullName(english), "Alice Example");
  assert.deepEqual(rosterIssues([thai, english]), [[], []]);
});

test("roster review detects duplicate IDs, duplicate names and orphan Thai marks", () => {
  const rows = parseRosterText(
    "ชื่อสกุล,รหัสนักเรียน\nปิ่น สมมติ,3\nปิ่น สมมติ,4\n่ผิด,3",
  );
  assert.equal(
    rosterIssues(rows).every((issues) => issues.length > 0),
    true,
  );
  assert.equal(thaiMarksInvalid("ผู้เรียน ปุ๋ย"), false);
  assert.equal(thaiMarksInvalid("่ผิด"), true);
});

test("batch filenames and CSV formula cells cannot escape their destinations", () => {
  assert.equal(fileStem("../../CON"), "_.._CON");
  assert.equal(fileStem("CON"), "woramet-CON");
  assert.equal(fileStem("Ab:C?"), "Ab_C_");
  assert.equal(
    csvCell('=HYPERLINK("https://example.test")'),
    '"\'=HYPERLINK(""https://example.test"")"',
  );
  assert.throws(
    () => parseRosterText(Array(301).fill("Sample Name").join("\n")),
    /300/,
  );
  assert.throws(() => parseRosterText('ชื่อ,นามสกุล\n"Sample,Name'), /คำพูด/);
});
