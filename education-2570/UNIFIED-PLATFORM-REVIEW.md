# CHAYLUEKLAB Unified Platform

## ขอบเขตของรุ่นตรวจรับ

| เส้นทางบนโดเมนหลัก | เนื้อหา |
| --- | --- |
| `/` | ทางเข้าสำหรับผู้เข้าชมและบริการธุรกิจ |
| `/education`, `/systems`, `/systems/met-*` | ศูนย์รวมงานโรงเรียนและรายละเอียดสี่ระบบ |
| `/demo/met-sport`, `/demo/met-school-pro`, `/demo/met-admission`, `/demo/met-attendance` | เดโม Store ที่นำมารันบนหน้าเดียวกัน |
| `/store`, `/store/<slug>`, `/store/budget` | แค็ตตาล็อกสาธารณะ การเลือกระบบและการเตรียมรายการขอราคา |
| `/showcase`, `/card`, `/services` | ผลงาน นามบัตร และบริการจากข้อมูลที่เผยแพร่แล้ว |
| `/compare`, `/guide`, `/quote`, `/procurement`, `/contact` | เปรียบเทียบ คู่มือ ใบเสนอราคา แบบฟอร์ม A4 และช่องทางติดต่อ |

หน้าใหม่ใช้ Header, Footer, Navigation และ CSS/ฟอนต์จาก Education 2570 โดยปรับให้เหมาะกับทางเข้าหลัก เมนูสำหรับงานโรงเรียนแสดงในหน้า Education และเดโม ใบเสนอราคาที่มีรายการ MET ใช้ร่างเดิมและ LINE OA ร้าน ส่วนการบันทึกคำขอสำหรับโมดูล Education เดิมยังใช้ API และสิทธิ์เดิม แบบฟอร์มจัดซื้อ Word/PDF ใช้ไฟล์จาก Store Production โดยตรง

เดโม MET ใช้คอมโพเนนต์จาก Store commit `8da03a226e7cbd542297d6abb6fc8336ae0d5146` ปรับให้ใช้เฉพาะข้อมูลสมมติในหน่วยความจำ มีปุ่มรีเซ็ต และตัดการใช้ API, ธุรกรรม และอินพุตข้อมูลนักเรียนออก การพิมพ์ใบสมัครตัวอย่างทำในเบราว์เซอร์

## ความเข้ากันได้และงานสำหรับเจ้าของ

- โค้ดเริ่มจาก Education Production `fecd1cb905d6b734eaf8c3f8a0e5d5fe1f8e631c` เพื่อให้ PR แสดงเฉพาะงานรอบนี้ หน้าเดิมแบบ `/#/catalog`, `/#/quote`, `/#/workspace` และเดโมสำหรับครูยังรองรับโดย Router เดิม
- Store เดิมและ Card เดิมยังเปิดได้ เส้นทางบัญชี คำสั่งซื้อ ดาวน์โหลด ชำระเงิน และ callback เดิมอยู่ที่ระบบเจ้าของเดิม ทดสอบการติดตั้ง Store แบบมี base path, การลงชื่อเข้าใช้ใหม่เมื่อเปลี่ยน host, สิทธิ์โรงเรียน, origin และการกู้บัญชีใน sandbox ก่อนเสนอให้ย้ายเส้นทางส่วนนี้
- โดเมนหลักตอบผ่าน Cloudflare และแหล่ง deploy ปัจจุบันยังต้องให้เจ้าของยืนยัน ขอสิทธิ์เข้าถึงแหล่งซอร์สและการตั้งค่า routes เพื่อตรวจรายการเส้นทางเดิมทั้งหมดก่อน cutover รวมถึง `/work/`, `/apps/`, `/explore/` และลิงก์ลึกของแต่ละบริการ ตรวจการชนของ `/assets` และ `/api` ก่อนกำหนดเส้นทางระดับ edge
- Card/Showcase ที่เผยแพร่อยู่ใช้ Sites รุ่น 128 หลักฐาน commit `b493032ccb0d1212ac3f4f859696bdc98fc7da74` เจ้าของต้องให้สิทธิ์ Editor หรือส่ง `ALL-SOURCE.zip` ก่อนแก้คำสั่งในระบบต้นทาง ใช้ `https://chaylueklab.com/education` สำหรับ “เดโมโรงเรียน” และ `https://chaylueklab.com/demo/met-{admission,attendance,sport}` สำหรับคำสั่งเฉพาะระบบ หลังจากยืนยันเส้นทาง Production แล้ว ช่องทางผลงานใช้ `https://chaylueklab.com/showcase` [เอกสารต้นทางรุ่น 128](https://drive.google.com/file/d/1lriXdeCaZ-300NaDClzIs26l8NDzuK93/view)
- หลังตรวจรับ Preview ให้เจ้าของอนุมัติผู้ให้บริการและแผน cutover/rollback จากนั้นทดสอบ URL เดิมและ URL ใหม่บน staging พร้อมแยกธุรกรรมและข้อมูลจริงจากเดโม จึงขออนุมัติ Merge, deploy, เปลี่ยน route และอัปเดตสื่อ/LINE เป็นลำดับ ลิงก์สำหรับส่งโรงเรียนหลังเผยแพร่คือ `https://chaylueklab.com/education`
