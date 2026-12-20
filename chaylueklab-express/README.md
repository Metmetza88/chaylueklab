# CHAYLUEKLAB EXPRESS

## ชุดติดตั้งบนคอมร้าน • PR 65

อ่าน [วิธีเริ่มต้น](store/kit/START-HERE-TH.txt) และ [คู่มือเครื่องร้าน](store/README.md) สำหรับชุดติดตั้งในเครื่อง ใช้รหัสเปิดร้านครั้งแรก จากนั้นเจ้าของเชิญพนักงานได้โดยไม่ต้องค้น UUID เอง ข้อกำหนดค่า Supabase ภายนอกในเอกสารเดิมใช้กับโหมด hosted เท่านั้น ห้ามนำข้อมูลจริงใส่ Vercel DEMO

ระบบนำร่องของ WORAMET AI LAB สำหรับ J&T Home ซอยโรงพยาบาลสตึก ใช้ React, TypeScript, Vite, CSS, Vercel Functions และ Supabase Auth กับ PostgreSQL ใช้ภาษาไทยและอังกฤษ เงินบาท และเวลา Asia/Bangkok

**ทดลองเทียบราคาจากสตึก** เปิดเมนู เทียบราคาจากสตึก ใน DEMO หรือสร้างตัวอย่างด้วย `npm run build && node portable.mjs --stuek` แล้วเปิด dist/DEMO.html ตั้งส่วนต่างต่อกล่องและกด ตรวจครบ 9 กรณี ดูได้ทั้งมุมผู้ดูแลและมุมร้านสมาชิก ตัวเลขใน DEMO เป็นราคาสมมติ สำหรับชุดติดตั้งจริงให้อ่าน [การเปิดตรวจราคา Sandbox](store/kit/START-HERE-TH.txt) และ [สิทธิ์ราคา](API-INTEGRATION.md) ก่อนใช้งาน

**เริ่มทดลองโดยไม่ลงชื่อเข้าใช้** ใช้ Node 24 ในโฟลเดอร์ chaylueklab-express

```sh
npm ci
npm run dev
```

เปิด URL ของ Vite ด้วย localhost จากเครื่องเดียวกัน DEMO มีรายการสาธิตในเบราว์เซอร์ กด Reset Demo เพื่อล้างและกลับสู่ข้อมูลตั้งต้น ห้ามกรอกข้อมูลจริง

```sh
npm run lint
npm run build
npm test
npx playwright install chromium
npm run e2e
node portable.mjs
```

ไฟล์ dist/DEMO.html รวมฟอนต์และสคริปต์ไว้ในตัว ใช้บนเบราว์เซอร์ที่เปิด JavaScript และ localStorage ได้ หากเบราว์เซอร์จำกัดไฟล์ในเครื่อง ให้ใช้เว็บเซิร์ฟเวอร์ภายใน โหมดติดตั้งเป็นแอปต้องเปิดเว็บผ่าน HTTPS แล้วเลือก Install หรือเพิ่มไปที่หน้าจอหลัก ไม่มีการส่งบิลออฟไลน์เข้าร้านภายหลัง

## โหมดร้าน

ตั้งรากโปรเจกต์ Vercel ที่โฟลเดอร์นี้แยกจากเว็บไซต์หลัก เปิดโหมดร้านใน staging แยกตาม [ขั้นตอนเจ้าของ](OWNER-ACTIONS.md) เท่านั้น ตัว Vite dev server ให้บริการหน้าเว็บ ทดสอบฟังก์ชัน Node ด้วย Vercel dev หรือ staging ที่มี API โหมดร้านใช้บัญชีอีเมลของ Supabase และต้องมีอินเทอร์เน็ต

- [คู่มือพนักงาน](STAFF-TH.md) และ [คู่มือเจ้าของ](OWNER-TH.md)
- [สถาปัตยกรรม](ARCHITECTURE.md) และ [ฐานข้อมูล](DATABASE-SCHEMA.md)
- [API และพันธมิตร](API-INTEGRATION.md) และ [แฟรนไชส์](FRANCHISE-BUSINESS-MODEL.md)
- [ความปลอดภัย](SECURITY.md) และ [ผลตรวจ](TEST-REPORT.md)
- [ความคืบหน้า](PROGRESS.md) และ [สถานะ](FINAL-STATUS.md) และ [รายการส่งมอบ](RELEASE-MANIFEST.json)
