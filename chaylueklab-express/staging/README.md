# Staging ส่วนตัวในเครื่อง

ใช้ Node 24, Docker Compose v2, OpenSSL, curl และ Chromium รันจากโฟลเดอร์ chaylueklab-express หลัง npm ci

1. ใช้คำสั่ง `npm run staging:local` แล้วเปิด http://127.0.0.1:4194 ด้วยเบราว์เซอร์ในเครื่องที่รัน ระบบใช้หน้า shop และ /api/shop เดิมกับ Supabase Auth (GoTrue) และ PostgreSQL 17 ผ่าน TLS
2. อีเมลทดสอบ admin@express.test ดูสองสาขา และ owner@express.test ดูเฉพาะ STK-01 รหัสสุ่มใช้ค่า ADMIN_PASS และ OWNER_PASS ใน `$HOME/.local/share/chaylueklab-express-local/local.env` (หรือตาม XDG_DATA_HOME) เปิดดูเฉพาะในเครื่อง ห้ามนำไฟล์ออกจากเครื่องหรือส่งทางแชต
3. อีกเทอร์มินัลใช้ `npm run staging:verify` จะสร้าง ticket ทดสอบหนึ่งใบใน STK-01 เข้าสองบัญชี ตรวจการปฏิเสธข้ามสาขา คำขอซ้ำ ข้อมูลเก่า ซิงก์ และเข้าสู่ระบบใหม่
4. ปิดเว็บด้วย Ctrl+C และ `npm run staging:local -- stop` ข้อมูลอยู่ใน volume ถาวร เปิดครั้งต่อไปจะไม่ลง schema ซ้ำ อย่าลบไฟล์ตั้งค่าเมื่อยังใช้ฐานนี้อยู่

ใช้เฉพาะข้อมูลทดลอง เครื่องนี้ยืนยันอีเมลอัตโนมัติ พอร์ต 4194, 54120, 54121 ผูก loopback อย่าเปิดสู่อินเทอร์เน็ต ไม่มีการเรียกโครงการ Supabase ที่ใช้งานอยู่ ไม่ใช่การทดสอบ staging บนคลาวด์
