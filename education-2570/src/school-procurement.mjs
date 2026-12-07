import { procurementLine } from './marketplace.mjs';
import { head } from './view-helpers.mjs';

const templates = [
  ['quotation', 'ใบเสนอราคา', 'ระบุรายการ ราคา ภาษี และเงื่อนไขส่งมอบตามที่ผู้ขายยืนยัน'],
  ['tor', 'ร่างขอบเขตงาน (TOR)', 'กำหนดคุณสมบัติ ขอบเขตงาน และเกณฑ์ตรวจรับ'],
  ['approval-memo', 'บันทึกข้อความขออนุมัติโครงการ', 'สรุปเหตุผล แผนงาน และวงเงินเพื่อเสนอผู้มีอำนาจอนุมัติ'],
  ['delivery', 'ใบส่งมอบงาน', 'บันทึกรายการที่ส่งมอบและผลตรวจรับตามโครงการ'],
  ['receipt', 'ใบเสร็จรับเงิน', 'บันทึกรายละเอียดเมื่อผู้ขายได้รับชำระเงินจริง'],
];

function templateRow([slug, title, description]) {
  const path = `/documents/procurement/${slug}`;
  return `<li class="list-item">
    <h3>${title}</h3>
    <p>${description}</p>
    <div class="stack-actions">
      <a class="button secondary small" href="${path}.pdf" download aria-label="ดาวน์โหลด PDF ตัวอย่าง${title}">PDF</a>
      <a class="button secondary small" href="${path}.docx" download aria-label="ดาวน์โหลด Word ตัวอย่าง${title}">Word</a>
    </div>
  </li>`;
}

export function schoolProcurement() {
  return head('เอกสารจัดซื้อ', 'แบบฟอร์ม A4 สำหรับเตรียมข้อมูลโครงการและให้ฝ่ายพัสดุตรวจทาน') + `
    <section class="section container two-col">
      <div class="panel" id="procurement-samples">
        <h2>ดาวน์โหลดเอกสารตัวอย่าง</h2>
        <p>ใช้ Word เพื่อกรอกข้อมูลจริง หรือใช้ PDF เพื่ออ่านและพิมพ์ตัวอย่าง</p>
        <p class="notice">ราคา ภาษี ข้อมูลโรงเรียน และรายการธุรกรรมเว้นให้กรอกหลังได้รับการยืนยัน แบบฟอร์มมีไว้เตรียมงาน เอกสารทางการออกตามข้อมูลและขั้นตอนของแต่ละโครงการ</p>
        <ul class="school-procurement-list">${templates.map(templateRow).join('')}</ul>
      </div>
      <aside aria-label="ขั้นตอนและช่องทางขอเอกสาร">
        <section class="panel">
          <h2>ขอใบเสนอราคาและเอกสารโครงการ</h2>
          <ol>
            <li>ระบุชื่อโรงเรียน ระบบที่สนใจ และขอบเขตงาน</li>
            <li>ให้ฝ่ายพัสดุตรวจรายการเอกสาร วิธีจัดซื้อ และเงื่อนไขการเบิกงบ</li>
            <li>แจ้งรายการเอกสารที่ต้องการกับร้านเพื่อยืนยันรายละเอียดก่อนออกเอกสาร</li>
          </ol>
          <p>จัดจำหน่ายโดย <strong>ร้าน พ.สมนึก 2&amp;3</strong><br>พัฒนาโดย <strong>WORAMET AI LAB</strong></p>
          <div class="stack-actions">
            <a class="button" href="/quote">เตรียมคำขอใบเสนอราคา</a>
            <a class="button secondary" href="${procurementLine}" target="_blank" rel="noopener noreferrer">ขอเอกสารทาง LINE OA @125cbuuu</a>
            <a href="/contact">ช่องทางติดต่อและนัดสาธิต</a>
          </div>
        </section>
        <section class="panel">
          <h2>เอกสารจดโดเมน .ac.th</h2>
          <p>ตรวจแบบฟอร์มและเงื่อนไขล่าสุดกับนายทะเบียนก่อนยื่นเอกสาร</p>
          <div class="stack-actions">
            <a href="https://www.thnic.co.th/doc/doc.ac/2018/doc-ac-th.pdf">แบบฟอร์ม THNIC (PDF)</a>
            <a href="https://www.thnic.co.th/policy#acth">หลักเกณฑ์ .ac.th</a>
          </div>
        </section>
      </aside>
    </section>`;
}
