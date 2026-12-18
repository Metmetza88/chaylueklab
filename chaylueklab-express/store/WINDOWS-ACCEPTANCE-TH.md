# CHAYLUEKLAB EXPRESS — คู่มือดาวน์โหลดและตรวจรับบน Windows

สำหรับเจ้าของร้าน J&T Home ซอยโรงพยาบาลสตึก • **Pilot เท่านั้น**
ชุดติดตั้งนี้ไม่ใช่ Production, ไม่ใช่ไฟล์ข้อมูลลูกค้า และยังต้องตรวจรับบนคอม Windows ของร้านจริง แม้ผลตรวจ ZIP/launcher บน Windows runner ผ่าน

## 1. ดาวน์โหลดจาก GitHub Actions

1. ลงชื่อเข้า GitHub ด้วยบัญชีที่มีสิทธิ์อ่าน [repository](https://github.com/Metmetza88/chaylueklab)
2. เปิด [Actions > Express](https://github.com/Metmetza88/chaylueklab/actions/workflows/express.yml)
   เลือก Run ใหม่ของ [PR #65](https://github.com/Metmetza88/chaylueklab/pull/65) / สาขา feature/express-settlements-sandbox หลังเพิ่ม Patch
   **ไม่ใช่ Run 49597290806 เดิม** เพราะ Run นั้นไม่มี Artifact
3. ตรวจว่า verify สำเร็จ (สีเขียว) และขั้น Test store packaging rules, Build clean local-store installer,
   Validate ZIP and produce SHA-256, Smoke-test the extracted installer in isolated Linux Docker
   และ Upload Windows pilot installer ผ่านทั้งหมด
   ตรวจด้วยว่า Job verify-windows-package ผ่าน (ตรวจ SHA-256, แตก ZIP และไฟล์ Start.cmd บน Windows จริง)
4. ด้านล่างหน้า Run เลือก Artifact ชื่อ EXPRESS-Store-หมายเลขRun-ครั้งที่รัน
   (เก็บไว้ 14 วัน หรือตามข้อจำกัดขององค์กร) แล้วแตก ZIP ชั้นนอกลงโฟลเดอร์ดาวน์โหลดส่วนตัว
5. ภายในต้องมี EXPRESS-Store.zip, EXPRESS-Store.zip.sha256 และ WINDOWS-ACCEPTANCE-TH.md
   อย่าเพิ่งเปิดหรือแตกไฟล์ติดตั้งจนกว่าจะตรวจ SHA-256 ผ่าน

อ้างอิง: [GitHub — ดาวน์โหลด Artifact ของ workflow](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts)

## 2. ตรวจ SHA-256 ก่อนแตก ZIP

เปิด PowerShell ในโฟลเดอร์ที่แตก Artifact ชั้นนอก แล้วรัน:

```powershell
$ErrorActionPreference = 'Stop'
$line = (Get-Content -LiteralPath '.\EXPRESS-Store.zip.sha256' -Raw).Trim()
if ($line -notmatch '^([A-Fa-f0-9]{64})  EXPRESS-Store\.zip$') {
    throw 'Checksum file has an unexpected format'
}
$expected = $Matches[1]
$actual = (Get-FileHash -LiteralPath '.\EXPRESS-Store.zip' -Algorithm SHA256).Hash
if ($actual -ine $expected) {
    throw 'SHA-256 MISMATCH: do not install'
}
Write-Host 'SHA-256 PASS' -ForegroundColor Green
```

ต้องขึ้น SHA-256 PASS เท่านั้น หากไม่ตรง ให้หยุดและดาวน์โหลดใหม่จาก Run ที่เชื่อถือได้
Checksum ใช้ตรวจความสมบูรณ์ของไฟล์ ไม่ใช่ลายเซ็นรับรองผู้เผยแพร่
จึงต้องตรวจ Run, PR, commit และสิทธิ์ผู้เผยแพร่ด้วย

## 3. แตกไฟล์และเตรียมเครื่อง

- ใช้เครื่อง Windows แยกสำหรับ QA ที่ไม่มีฐานร้านเดิม / Docker Compose project ชื่อ
  chaylueklab-express-store หรือบริการอื่นที่ใช้พอร์ต 4290
- Docker Desktop ต้องอยู่ในโหมด Linux containers, เปิดพร้อมใช้งาน และมี Compose v2
  ตรวจสิทธิ์การใช้งาน Docker ขององค์กรก่อนติดตั้ง การดึงอิมเมจครั้งแรกต้องใช้อินเทอร์เน็ต
- ใช้โฟลเดอร์ท้องถิ่นถาวรที่ว่าง ไม่แชร์ ไม่ซิงก์ cloud และจำกัดสิทธิ์ผู้เข้าถึง
  ตัวอย่าง PowerShell ต่อจากขั้นที่ 2:

```powershell
$dest = Join-Path $env:LOCALAPPDATA 'ExpressStore-Pilot'
if (Test-Path -LiteralPath $dest) {
    throw 'Choose a new empty folder; never overwrite an existing store'
}
Expand-Archive -LiteralPath '.\EXPRESS-Store.zip' -DestinationPath $dest
Set-Location -LiteralPath $dest
Get-Content -LiteralPath '.\BUILD-INFO.json'
docker version
docker compose version
.\Start.cmd --check
```

หากคำสั่ง --check ผ่าน จะขึ้น PASS: installer files, Docker Linux engine and Compose v2 are ready
การตรวจนี้ไม่สร้าง private หรือฐานข้อมูล จากนั้นจึงดับเบิลคลิก Start.cmd เพื่อเริ่มระบบ

ตรวจ checkout_commit ใน BUILD-INFO.json กับ commit ที่ Actions checkout ใน Run
(สำหรับ pull_request อาจเป็น merge commit ชั่วคราวที่ GitHub สร้างเพื่อทดสอบ ไม่ได้ Merge main)
ต้องพบ Start.cmd, Stop.cmd, Backup.cmd, Check-backup.cmd, compose.yml, schema.sql,
app/server.cjs, app/public/index.html และ START-HERE-TH.txt
ก่อนเปิดครั้งแรก ต้องไม่มี private, backups, store.env, FIRST-LOGIN.txt หรือไฟล์ข้อมูลร้าน

## 4. ตรวจรับ (ใช้ข้อมูลสมมติเท่านั้น)

อ่าน START-HERE-TH.txt ในชุดติดตั้งก่อน แล้วบันทึกผลตามตาราง

| ลำดับ | วิธีทดสอบ | ผลที่ต้องได้ | ผลจริง |
|---|---|---|---|
| 1 | เปิด Docker Desktop จากเครื่องแยก แล้วดับเบิลคลิก Start.cmd | เว็บ http://127.0.0.1:4290 เปิดได้ ไม่ต้องเปิดพอร์ต LAN | รอตรวจ |
| 2 | เปิด URL /ready ในเบราว์เซอร์ | HTTP 200 และ installed=false ก่อนสร้างร้าน | รอตรวจ |
| 3 | เปิด private/FIRST-LOGIN.txt ในเครื่องเท่านั้น ใช้รหัสครั้งแรก สร้างร้านชื่อ QA STK และบัญชี qa-owner@example.test ตั้งรหัสผ่านใหม่ที่ไม่ใช้กับระบบอื่น | สาขา STK-01, Super Admin, ยอดขายว่าง ไม่ใช่ DEMO | รอตรวจ |
| 4 | เจ้าของเชิญ Staff; เปิดอีกโปรไฟล์เบราว์เซอร์และลงทะเบียน qa-staff@example.test ด้วยรหัสเชิญครั้งเดียว | Staff เข้าได้ ใช้รหัสซ้ำไม่ได้ และไม่มีสิทธิ์สร้างคำเชิญ Owner | รอตรวจ |
| 5 | เปิดกะ ทดลองขายพัสดุ ชื่อ Test Sender / Test Receiver ที่อยู่ QA โทร 0000000000 น้ำหนัก 2 กก. ขนาด 20×3×4 ซม. ค่าส่ง 55 บาท ต้นทุน 39 บาท รับ 60 บาท | บันทึกบิลทดสอบ เงินทอน 5 บาท กำไรขั้นต้น 16 บาท ตรวจในหน้ารายงานตามนิยามระบบ | รอตรวจ |
| 6 | ตรวจอีกเบราว์เซอร์หลังรีเฟรช ตรวจใบเสร็จภายในร้าน และปิดกะด้วยยอดเงินสดทดสอบ 55 บาท | ข้อมูลตรงกัน ปิดกะได้ ไม่มีการจองขนส่งจริง | รอตรวจ |
| 7 | ออกจากระบบ ดับเบิลคลิก Stop.cmd แล้ว Start.cmd อีกครั้ง เข้าบัญชีทดสอบเดิม | บิลเดิมยังอยู่ ไม่มีการตั้งร้านใหม่ | รอตรวจ |
| 8 | Backup.cmd แล้วตรวจไฟล์ .clbackup (ไม่ใช่ .part); ลากไฟล์ที่เพิ่งสร้างไปวางบน Check-backup.cmd | สำรองสำเร็จ ตรวจคืนฐานชั่วคราวสำเร็จ ไม่ทับฐานหลัก ตรวจจำนวนบัญชี บิล และกะ | รอตรวจ |
| 9 | ตรวจ docker compose ps และทดสอบจากเครื่องอื่นด้วย IP เครื่อง QA:4290 โดยไม่เปลี่ยน firewall | เผยแพร่พอร์ตเฉพาะ 127.0.0.1:4290; เครื่องอื่นเข้าตรงไม่ได้ | รอตรวจ |
| 10 | ตรวจหน้า POS/รายงานภาษาไทยบน Windows และอุปกรณ์ทดสอบ (หากมี); พิมพ์เฉพาะเอกสารทดสอบ | อ่านได้ ไม่ตัดข้อความ ใบขนาดร้าน 100×150 มม. ไม่ใช่ใบขนส่งจริง | รอตรวจ |

ตรวจสถานะบริการจากโฟลเดอร์ร้าน (หลัง Start.cmd สร้างไฟล์ตั้งค่าแล้ว):
```powershell
docker compose --env-file private/store.env ps
Invoke-RestMethod 'http://127.0.0.1:4290/ready'
```

**ห้าม** เปิด Production, ต่อ Supabase hosted, เพิ่มคีย์ SHIPPOP, เปิด sandbox writes, รับเงินจริง,
ใช้ข้อมูลผู้ส่ง/ผู้รับจริง หรือแชร์ private/store.env, FIRST-LOGIN.txt, สำเนาฐานและรหัสผ่าน
ไม่ควรใช้คำสั่งที่พิมพ์ค่าคอนฟิกที่ resolve secrets เช่น docker compose config เพื่อส่งบันทึกให้ผู้อื่น
ห้ามใช้ docker compose down -v หรือ Factory reset กับฐานร้าน
เมื่อทดสอบเสร็จ ให้ Stop.cmd และเก็บชุดทดสอบแยกจากร้านจริง

## 5. เกณฑ์ส่งตรวจ

บันทึกวันที่, รุ่น Windows, Docker/Compose version, Run ID, checkout commit, SHA-256,
ผล PASS/FAIL ทั้ง 10 ข้อ และหมายเหตุ (ไม่มีข้อมูลลับ)
หากพบ FAIL ให้หยุดนำไปใช้งานและแจ้งขั้นตอนที่ล้มเหลว พร้อมข้อความผิดพลาดที่ลบข้อมูลลับแล้ว
ผล Linux และผลตรวจ ZIP/launcher บน Windows runner ไม่ทดแทนการตรวจ Docker Desktop บนคอมร้านจริง จึงไม่อนุมัติเปิดขายจนกว่าเจ้าของตรวจรับครบ
