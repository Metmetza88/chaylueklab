# PostgreSQL

รัน db/001.sql ครั้งเดียวในฐาน staging ว่างโดยผู้ดูแลที่สร้าง role ได้ ไม่เปิด schema express ใน Data API และไม่มอบสิทธิ์ express_runtime แก่ anon หรือ authenticated

| ตารางใน express | คีย์ | หน้าที่ |
|---|---|---|
| members | actor, code | UUID จาก Auth กับสิทธิ์สาขา เครื่องหมาย * สงวนให้ผู้ดูแลสูงสุด |
| branches | code | JSONB ตาม Branch ใน src/domain.ts รวมใบอนุญาต สต๊อก กะ บิล ต้นทุน COD คืนสินค้า รอบรับ รายรับจ่าย ticket และ flags |
| catalog | id=true | ราคาเสนอเป็นสตางค์ ใช้ค่า initial ก่อนแก้ครั้งแรก |
| requests | id | actor และข้อมูลคำขอพร้อมราคาตอนส่ง |
| audit | actor, id | เวลา รหัสสาขา ชนิดคำสั่ง และ SHA-256 สำหรับตรวจคำขอซ้ำ |
| rate | actor | จำนวนนาที Unix และจำนวนครั้ง |

เตรียมผู้ใช้ผ่าน Supabase Auth ก่อน ตั้งรหัสผ่านสำหรับบัญชีฐานข้อมูลด้วยเครื่องมือจัดการ secret แยกจาก Git ตัวอย่างสำหรับ psql ที่กำหนดตัวแปร admin_uuid ไว้แล้ว

```sql
create role express_api login noinherit nosuperuser nobypassrls;
grant express_runtime to express_api;
insert into express.members(actor,code,role) values (:'admin_uuid'::uuid,'*','Super Admin');
```

ใช้ express_api เป็นผู้เชื่อมต่อเท่านั้น ใน transaction เซิร์ฟเวอร์สลับเป็น express_runtime และกำหนด express.actor แบบ local จากผู้ใช้ที่ผ่านการตรวจ ตรวจ RLS ด้วย npm test ก่อนเปิด staging ผู้ถือรหัส DB สามารถกำหนด actor ได้ จึงต้องเก็บไว้เฉพาะบนเซิร์ฟเวอร์ที่เชื่อถือได้
