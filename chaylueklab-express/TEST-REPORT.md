# ผลทดสอบ 13 ธันวาคม 2026 UTC

เครื่อง Cloud ใช้ Node 24.22.3, Chromium และ PGlite บนสาขา feature/chaylueklab-express

| การตรวจ | ผลที่พบ |
|---|---|
| npm run build และ tsc --noEmit | ผ่าน มีคำเตือน use client ของ Lucide ใน Vite SPA |
| VITE_MODE=shop vite build | ผ่านการคอมไพล์ ไม่มีข้อมูลรับรองจริง |
| npm run lint | ผ่าน 20 ไฟล์ |
| npm test | ผ่าน 6/6 รวม PostgreSQL, สิทธิ์และการคำนวณ |
| npm run e2e | ผ่าน 8/8 ด้วย Chromium บน local preview ของ build DEMO |
| npm audit | พบช่องโหว่ที่รายงาน 0 รายการ |
| ระบบเดิม node --test tests/*.test.mjs | ผ่าน 124/124 |
| scripts/build-public-site.mjs ในโฟลเดอร์ทดสอบ | ผ่าน 50 ไฟล์ ไม่รวม Express |
| Vercel DEMO | READY และ HTTP 200 จากลิงก์แชร์ หน้าเว็บ JS CSS manifest และ service worker |

## ขอบเขต

- ทดสอบ migration และ RLS จริงใน PostgreSQL แบบฝังตัว ใช้ actor ทดสอบสองสาขา ตรวจ SELECT และ UPDATE ข้ามสาขา การยกระดับสิทธิ์ คำขอส่วนตัว อนุมัติ ระงับ เปิดคืน ราคาเดิม คีย์ซ้ำ rate limit และการตรวจสิทธิ์หลายบทบาท
- ทดสอบกะ เงินทอน ส่วนลด ต้นทุน COD ตัดสต๊อก tracking ซ้ำ ขอบเขตเที่ยงคืนเวลาไทย การปฏิเสธ API เมื่อไม่มี JWT หรือไม่ได้เปิดระบบ ลายเซ็น LINE และการซ่อนข้อมูลบัญชี
- Playwright ทดสอบรับพัสดุพร้อมขายสินค้า สแกน SKU ออก PDF ใบเสร็จ บันทึกรอบ ปิดกะ ตรวจเนื้อหา CSV/XLSX ล้าง DEMO แก้ราคาและอนุมัติแฟรนไชส์ เพิ่มสินค้า ticket flag และ audit ตรวจความกว้างหน้าในโหมดอังกฤษและธีมมืดที่ 360, 390, 768, 1024 และ 1440 พิกเซล ตรวจภาพภาษาไทยแยก
- แก้ตัวเลขแกนกราฟซ้อน ขนาดปุ่มมือถือ และการ bind ของเว็บเซิร์ฟเวอร์ทดสอบแล้วทดสอบซ้ำ ผ่านทั้งชุดหลังจัดรูปแบบโค้ด ไฟล์พกพาเปิดทดสอบผ่าน HTTP ในเครื่อง นโยบาย Chromium บล็อกการเปิด file URL โดยตรง
- ไม่ได้ทดสอบบัญชี Supabase จริง เครื่องพิมพ์และเครื่องสแกนจริง การติดตั้งบน iOS/Android ไฟดับ การรองรับโหลด การกู้คืน การทดสอบเจาะระบบ หรือธุรกรรมคู่ค้าจริง ยังไม่ตรวจรับการเปิดขาย

## รอบต่อเนื่องจาก 5ef7af5 ถึง a7936d9

- TypeScript, lint, build และ shop build ผ่าน คำเตือน Lucide เหมือนเดิม npm audit 0 รายการ
- Node 10/10 ตรวจเพิ่มเรื่องยกเลิกบิล การแก้ยอดในกะ การคืนสต๊อก ขั้นราคา ร่างรายเดือน การกรองสิทธิ์ การเปลี่ยนแปลงพร้อมกันใน PGlite และการรับข้อมูลจาก SHIPPOP ด้วย fixture
- Chromium 11/11 รวม checkout จากเรตสาขา เตือนเมื่อเปลี่ยนช่วงน้ำหนัก ยกเลิกบิล ตรวจ MediaBox 100×150 มม. ของ PDF ใบภายในร้าน 1 หน้า และแยกสอง browser contexts สำหรับ shop แบบจำลอง Auth/API
- Preview DEMO dpl_DvpFkhnwPcpFPTCmrGN7P6vzkSzs บน satuek-parcel-counter พร้อมใช้ ทดสอบลิงก์แชร์แบบจำกัดเวลา HTTP 200 และเนื้อหาตรงกับ dist สำหรับ HTML, JS, CSS, manifest และ service worker
- staging:check หยุดที่ configuration ยังไม่ได้ยืนยันการเข้าสู่ระบบหรือบันทึกบน Supabase จริง ไม่มีการทดสอบขนส่งจริงจาก Express หรือการเรียก API Production ผล 124 รายการของเว็บไซต์เดิมข้างต้นเป็นรอบก่อน
