import { esc, head } from './view-helpers.mjs';
import { lineMessage } from './marketplace.mjs';

export const services = [
  {
    slug: 'website-business',
    name: 'เว็บไซต์สำหรับธุรกิจ',
    description: 'เว็บไซต์แนะนำร้านและบริการ พร้อมข้อมูลสำหรับลูกค้าและช่องทางติดต่อ',
    scope: ['หน้าแนะนำธุรกิจและบริการ', 'แสดงบนมือถือและคอมพิวเตอร์', 'เชื่อมโดเมนและช่องทางติดต่อของร้าน']
  },
  {
    slug: 'line-oa',
    name: 'LINE OA และคำตอบอัตโนมัติ',
    description: 'จัดเมนู LINE OA และคำตอบสำหรับเรื่องที่ลูกค้าถามบ่อย',
    scope: ['วางเมนูและทางลัดให้ลูกค้า', 'ออกแบบชุดคำตอบตามขั้นตอนงาน', 'กำหนดเรื่องที่ต้องส่งต่อให้ทีมงาน']
  },
  {
    slug: 'ai-automation',
    name: 'AI Automation',
    description: 'ออกแบบงานอัตโนมัติสำหรับการรับข้อมูล สรุปผล และส่งต่อให้ทีมดูแล',
    scope: ['ตรวจขั้นตอนงานและแหล่งข้อมูล', 'ออกแบบการเชื่อมเครื่องมือเป็นรายโครงการ', 'กำหนดจุดตรวจทานผลโดยทีมงาน']
  },
  {
    slug: 'line-liff',
    name: 'LINE LIFF และ LINE MINI App',
    description: 'ประเมินการทำเว็บแอปที่เปิดผ่าน LINE ตามขั้นตอนที่ลูกค้าหรือทีมงานต้องใช้',
    scope: ['ประเมินขั้นตอนที่ต้องเปิดผ่าน LINE', 'ตรวจขอบเขตที่ต้องใช้บัญชีหรือข้อมูล', 'วางแผนทดสอบก่อนนำขึ้นใช้งาน']
  }
];

const destinations = [
  { href: '/education', label: 'Education', text: 'ระบบเว็บไซต์โรงเรียน รับสมัคร เช็กชื่อ และกีฬาสี' },
  { href: '/store', label: 'Store', text: 'แค็ตตาล็อกซอฟต์แวร์ ใบเสนอราคา และเอกสารจัดซื้อ' },
  { href: '/showcase', label: 'Showcase', text: 'ผลงานและตัวอย่างระบบของ WORAMET AI LAB' },
  { href: '/card', label: 'Digital Card', text: 'นามบัตรดิจิทัลและช่องทางติดต่อผู้พัฒนา' }
];

const serviceCards = () => services.map(service => `
  <article class="platform-service">
    <h3><a href="/${service.slug}/">${service.name}</a></h3>
    <p>${service.description}</p>
  </article>`).join('');

export function platformHome() {
  return `<section class="platform-hero">
    <div class="container platform-hero-grid">
      <div class="platform-hero-content">
        <p class="eyebrow">CHAYLUEKLAB</p>
        <h1>เว็บไซต์ AI และระบบอัตโนมัติ<br>สำหรับธุรกิจและโรงเรียน</h1>
        <p>สำรวจบริการและผลงาน เลือกระบบที่เหมาะกับงานของคุณ และทดลองใช้เดโมระบบโรงเรียนได้ในที่เดียว</p>
        <div class="stack-actions">
          <a class="button" href="/education">ดูระบบสำหรับโรงเรียน</a>
          <a class="button secondary" href="/services">ดูบริการธุรกิจ</a>
        </div>
      </div>
      <img src="/platform/hero-digital.webp" alt="" width="1672" height="941" fetchpriority="high">
    </div>
  </section>
  <section class="section container platform-entry" aria-labelledby="platform-entry-title">
    <h2 id="platform-entry-title">เลือกสิ่งที่คุณต้องการ</h2>
    <div class="school-card-grid">
      ${destinations.map(item => `<article class="platform-service"><h3><a href="${item.href}">${item.label}</a></h3><p>${item.text}</p></article>`).join('')}
    </div>
  </section>
  <section id="services" class="section soft">
    <div class="container"><div class="section-head"><h2>บริการสำหรับธุรกิจ</h2><a href="/services">ดูบริการทั้งหมด</a></div><div class="school-guide-grid">${serviceCards()}</div></div>
  </section>
  <section class="section container" id="card-packages">
    <div class="school-guide-grid">
      <article class="panel"><h2>นามบัตรดิจิทัล</h2><p>รวมข้อมูลและช่องทางติดต่อของผู้พัฒนา พร้อมข้อมูลสำหรับบันทึกรายชื่อ</p><a href="/card">เปิด Digital Card</a></article>
      <article class="panel" id="contact"><h2>ติดต่อและนัดสาธิต</h2><p>สอบถามบริการ ขอใบเสนอราคา หรือนัดสาธิตระบบสำหรับโรงเรียน</p><a href="/contact">ดูช่องทางติดต่อ</a></article>
    </div>
  </section>`;
}

export function platformServices() {
  return head('บริการสำหรับธุรกิจ', 'เลือกบริการที่ต้องการ แล้วแจ้งขั้นตอนงานและขอบเขตให้ทีมงานประเมิน', '/') +
    `<section class="section container"><div class="school-guide-grid">${serviceCards()}</div>
      <div class="stack-actions school-more"><a class="button" href="/contact">สอบถามทีมงาน</a><a class="button secondary" href="/showcase">ดูผลงาน</a></div>
    </section>`;
}

export function platformService(service) {
  const contact = lineMessage(`สวัสดีครับ สนใจสอบถามบริการ${service.name} ขอคุยเรื่องขอบเขตงานครับ`);
  return head(service.name, service.description, '/services') +
    `<section class="section container two-col"><div class="panel"><h2>ขอบเขตที่ประเมินร่วมกัน</h2><ul class="feature-list">${service.scope.map(item => `<li>${esc(item)}</li>`).join('')}</ul></div>
      <aside class="panel"><h2>สอบถามขอบเขตและค่าใช้จ่าย</h2><p>แจ้งลักษณะธุรกิจ งานที่ต้องการ และกำหนดส่งให้ทีมงานประเมิน</p>
        <div class="stack-actions"><a class="button" href="${contact}">ปรึกษาทาง LINE OA @125cbuuu</a><a class="button secondary" href="/contact">ดูช่องทางติดต่อ</a></div>
      </aside></section>`;
}
