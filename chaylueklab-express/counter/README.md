# CHAYLUEKLAB EXPRESS • เคาน์เตอร์ส่วนตัว

เปิดผ่านบัญชีเจ้าของบนโฮสต์ที่ยืนยันตัวตนให้เซิร์ฟเวอร์ ต้องใช้อินเทอร์เน็ตตลอดการบันทึก สาขาเป็นบัญชีย่อยที่เจ้าของดูแลร่วมกัน ข้อมูลเริ่มต้นว่าง แยกจากเดโมและชุดติดตั้งในเครื่อง

## วิธีใช้

1. เลือกสาขา ใส่เงินสดตั้งต้น แล้วกด **เปิดกะ** เปลี่ยนชื่อใบเสร็จและเพิ่มสาขาจาก **จัดการ**
2. กรอกชื่อ เบอร์ บ้านเลขที่ และรหัสไปรษณีย์ผู้ส่งกับผู้รับ เลือกตำบลเมื่อรหัสตรงกับหลายพื้นที่ กรอกน้ำหนัก ขนาด ขนส่ง ราคาขายและต้นทุนตามเอกสารจริงของร้าน
3. เลือกสินค้าและค่าแพ็ก ใส่เงินที่รับ หรือกด **รับพอดี** แล้ว **ยืนยันการขาย** รอข้อความบันทึกแล้วก่อนพิมพ์ หากขาดการเชื่อมต่อให้เปิด **ค้นหาบิล** ตรวจยอดล่าสุดก่อนบันทึกอีกครั้ง
4. กรอกเลขติดตามเมื่อได้รับจากผู้ให้บริการ ดูยอดที่ต้องนำส่งผ่าน **เงินสดและกะ** และปิดกะด้วยเงินที่นับจริง ดาวน์โหลดรายงานของแต่ละวันหรือเดือนที่เมนู **รายงาน**
5. หากใช้เครดิต ให้เลือกสาขา เปิด **เครดิตสาขา** บันทึกยอดที่ตรวจรับแล้วด้วยเลขอ้างอิงที่ไม่ซ้ำ กำหนดต้นทุนบริษัทและราคาสมาชิกสำหรับแต่ละขนส่งและช่วงน้ำหนักเป็นกรัม แล้วเปิดหักอัตโนมัติ กรอกราคาขายลูกค้าแยกตอนออกบิล หรือกำหนดด้วยเมนู **จัดการ**
6. ดูกำไรจากราคาสมาชิกหักต้นทุนใน **เครดิตสาขา** เลือกวันตามเวลาไทยหรือทุกสาขา ยอดเติมไม่นับเป็นกำไร กำไรขั้นต้นหน้าร้านหักราคาสมาชิกเป็นต้นทุน เมื่อยกเลิกบิลที่ยังอยู่ในกะและยังไม่ผูกเลขขนส่ง ระบบลงรายการคืนเครดิตครั้งเดียว

เป็นสมุดบันทึกภายใน การรับเงินจริง การจอง การติดตามจากต้นทางและการออกใบปะหน้าทางการดำเนินการกับผู้ให้บริการแยกต่างหาก อย่าส่งบัญชีเจ้าของให้สมาชิกหรือพนักงาน ใช้ข้อมูลเท่าที่จำเป็น เก็บไฟล์ที่ส่งออกอย่างจำกัดสิทธิ์ และตรวจเทียบยอดกับรายการของผู้ให้บริการก่อนปิดวัน

## Build and test

Use Node 24 in the application directory. Run `npm ci`, then `node --import tsx --test tests/counter.test.ts tests/wallet-postcode.test.ts` and `node counter/build.mjs`. The bundle and D1 migration are written to dist-counter. No secrets or live carrier requests are needed.

The Worker must run behind a private gateway that strips client identity headers and injects the authenticated user ID. Use a DB binding with the bundled migration. Never expose the Worker directly to an untrusted network. Absence of identity returns 401. Server-side command validation, per-owner sequence numbers, operation fingerprints and an atomic SQLite batch protect writes. A stale form returns 412.

This is designed for a small owner-operated register. It rewrites a chunked store snapshot on each mutation. Monitor storage and latency and migrate to per-transaction tables before a large deployment. Exported reports are for reconciliation and do not replace database backups.
