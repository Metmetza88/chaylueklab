# CHAYLUEKLAB EXPRESS · 13 ธันวาคม 2026 UTC

ฐานงาน PR [#64](https://github.com/Metmetza88/chaylueklab/pull/64) บน feature/chaylueklab-express ตรงกับ 5ef7af5 เมื่อเริ่มรอบ ตรวจ FINAL-STATUS, TEST-REPORT, OWNER-ACTIONS และ RELEASE-MANIFEST แล้ว

## ตรวจสภาพแวดล้อม

- มี Supabase Auth, API ตรวจ JWT, PostgreSQL transaction, RLS, POS เงินสด, COD ทำมือ, สิทธิ์สาขาและการอนุมัติอยู่แล้ว ใช้ของเดิม
- Blocker: Supabase ที่เข้าถึงได้มี 1 โครงการ 25 ตาราง public ไม่มี branch แยก ไม่มี schema express หรือ role express_runtime/express_api ตรวจเฉพาะ metadata ไม่มีการแก้ไขหรือรัน migration บนบริการ ไม่ใช้ฐานที่มีข้อมูลจริงแทน staging
- ไม่มีค่ารับรอง staging ในเครื่อง สิทธิ์ GitHub อ่านรายการชื่อ Secrets ของรีโปนี้ตอบ 403 จึงไม่สรุปว่ามีหรือไม่มี Secret และไม่ย้ายคีย์จากรีโปอื่น
- Preview เดิม satuek-parcel-counter บน Vercel เป็น DEMO แบบ static สถานะ READY ไม่ใช่ shop
- งานต่อ: การซิงก์ข้ามอุปกรณ์และการยืนยันสิทธิ์ บิลผิดใน POS ค่าขนส่งและการติดตามสิทธิ์แฟรนไชส์ ทดสอบก่อนปรับ Preview เดิม

## ซิงก์และสิทธิ์หลายเครื่อง

- shop โหลดข้อมูลใหม่ทุก 20 วินาทีเมื่อหน้าจอเปิดอยู่ และเมื่อกลับมาออนไลน์ ป้องกันคำตอบเก่าทับการบันทึก ล้างหน้าจอเมื่อเซสชันหมดอายุ และหยุดทำรายการเมื่อการซิงก์ล้มเหลว
- เพิ่ม revision ใน JSONB สาขาโดยไม่แก้ schema ปฏิเสธคำสั่งที่อิงข้อมูลเก่า (412) ตรวจ idempotency ก่อนตรวจ revision เพื่อให้ส่งคำสั่งเดิมซ้ำได้
- build และ lint ผ่าน ทดสอบ Node 6/6 รวม PostgreSQL แบบฝังตัวที่ตรวจการเขียนแข่งกัน และ Playwright shop 1/1 สอง browser contexts โดยจำลอง Auth/API ยังไม่ได้ทดสอบกับบริการ Staging จริง
- ต่อไปทำการแก้บิลในกะ POS และติดตามแฟรนไชส์
