import { dashboardMarkup } from './dashboard-samples.mjs';
import { schoolDetails } from './school-pages.mjs';
import { schoolDemoHref, schoolProducts } from './school-products.mjs';
import { esc, head } from './view-helpers.mjs';

const legacyStore = 'https://store.chaylueklab.com';

// Public roadmap fields from Store release 8da03a2 (catalog.json and school-offers.ts).
// The Store's draft prices and account fields are outside this catalog.
const roadmap = [
  ['met-vote', 'MET Vote', 'กิจกรรมและบริการ', 'ระบบเลือกตั้งสภานักเรียนและสรุปคะแนนโหวต', ['เลือกผู้สมัครและบันทึกคะแนน', 'ดูผลคะแนนในกราฟ', 'วางแผนสิทธิ์ลงคะแนนตามกติกาของโรงเรียน']],
  ['met-student', 'MET Student', 'รับสมัครและทะเบียน', 'ทะเบียนนักเรียน', ['ทะเบียนนักเรียน', 'ประวัติและชั้นเรียน']],
  ['met-schedule', 'MET Schedule', 'วิชาการ', 'ตารางเรียนและตารางสอน', ['จัดตารางเรียน', 'ตรวจคาบสอน']],
  ['met-grades', 'MET Grades', 'วิชาการ', 'คะแนนและผลการเรียน', ['บันทึกคะแนน', 'ผลการเรียน']],
  ['met-assignment', 'MET Assignment', 'วิชาการ', 'ส่งการบ้านออนไลน์', ['มอบหมายงาน', 'ติดตามส่งการบ้าน']],
  ['met-certificate', 'MET Certificate', 'กิจกรรมและบริการ', 'สร้างเกียรติบัตร', ['ออกเกียรติบัตร', 'แม่แบบภาษาไทย']],
  ['met-inventory', 'MET Inventory', 'บริหารและธุรการ', 'พัสดุและครุภัณฑ์', ['ทะเบียนครุภัณฑ์', 'เบิกจ่ายพัสดุ']],
  ['met-e-office', 'MET E-Office', 'บริหารและธุรการ', 'งานสารบรรณ', ['รับส่งหนังสือ', 'ติดตามงาน']],
  ['met-library', 'MET Library', 'กิจกรรมและบริการ', 'ห้องสมุด', ['ทะเบียนหนังสือ', 'ยืมและคืน']],
  ['met-parent', 'MET Parent', 'กิจกรรมและบริการ', 'ระบบผู้ปกครอง', ['ข่าวสารผู้ปกครอง', 'ติดตามนักเรียน']],
  ['met-school-shop', 'MET School Shop', 'กิจกรรมและบริการ', 'สั่งซื้อชุดนักเรียน', ['เลือกไซซ์และชุด', 'ติดตามคำสั่งซื้อ']],
  ['met-exam-ai', 'MET Exam AI', 'วิชาการ', 'ระบบช่วยสร้างข้อสอบ', ['ร่างข้อสอบ', 'ครูตรวจทานก่อนใช้']],
].map(([slug, name, category, description, features]) => ({
  slug, name, category, description, features, status: 'รายการในแผนพัฒนา',
}));

export const storeProducts = [...schoolProducts, ...roadmap];
export const storeProductSlugs = storeProducts.map(({slug}) => slug);
export const getStoreProduct = slug => storeProducts.find(product => product.slug === slug);
const detailHref = slug => `/store/${slug}`;
const quoteHref = slug => `/quote?module=${slug}`;

function storeCard(product) {
  return `<article class="product-card school-card">
    ${product.image ? `<a class="school-card-image" href="${detailHref(product.slug)}" aria-label="รายละเอียด ${esc(product.name)}"><img src="/assets/demos/${product.image}" alt="${esc(product.alt)}" loading="lazy"></a>` : ''}
    <div class="product-body">
      <p class="product-category">${esc(product.category)}</p>
      <h3><a href="${detailHref(product.slug)}">${esc(product.name)}</a></h3>
      <p>${esc(product.description)}</p>
      <span class="badge development">${esc(product.status)}</span>
      <div class="card-actions">
        <a class="button secondary small" href="${detailHref(product.slug)}">ดูรายละเอียด<span class="campus-sr"> ${esc(product.name)}</span></a>
        ${product.image ? `<a class="button small" href="${schoolDemoHref(product.slug)}">ทดลองเดโม<span class="campus-sr"> ${esc(product.name)}</span></a>` : ''}
        <a class="button secondary small" href="${quoteHref(product.slug)}">ขอใบเสนอราคา<span class="campus-sr"> ${esc(product.name)}</span></a>
      </div>
    </div>
  </article>`;
}

export function unifiedStore(query = new URLSearchParams()) {
  const categories = [...new Set(storeProducts.map(product => product.category))];
  const category = query.get('category');
  const activeCategory = categories.includes(category) ? category : '';
  const shown = storeProducts.filter(product => !activeCategory || product.category === activeCategory);
  const section = activeCategory || 'โปรแกรมสำหรับโรงเรียนทั้งหมด';
  return head('Store', 'แค็ตตาล็อกซอฟต์แวร์โรงเรียนและช่องทางขอใบเสนอราคา จากร้าน พ.สมนึก 2&3') + `
    <section class="section container">
      <div class="stack-actions">
        <a class="button" href="/quote">ขอใบเสนอราคา</a>
        <a class="button secondary" href="/procurement">เอกสารจัดซื้อ A4</a>
        <a class="button secondary" href="/store/budget">เตรียมรายการและงบประมาณ</a>
      </div>
      <h2 class="school-more">${esc(section)}</h2>
      <div class="stack-actions school-more" role="group" aria-label="หมวดซอฟต์แวร์">
        <a class="button ${activeCategory ? 'secondary ' : ''}small" href="/store" ${activeCategory ? '' : 'aria-current="page"'}>ทุกหมวด</a>
        ${categories.map(item => `<a class="button ${item === activeCategory ? '' : 'secondary '}small" href="/store?category=${encodeURIComponent(item)}" ${item === activeCategory ? 'aria-current="page"' : ''}>${esc(item)}</a>`).join('')}
      </div>
      <div class="school-card-grid">${shown.map(storeCard).join('')}</div>
      <details class="school-more">
        <summary>บัญชี คำสั่งซื้อ และไฟล์ที่เคยซื้อ</summary>
        <p>เข้าสู่ระบบด้วยบัญชี Store เดิมเพื่อดูคำสั่งซื้อหรือดาวน์โหลดตามสิทธิ์ของคุณ</p>
        <div class="stack-actions">
          <a class="button secondary" href="${legacyStore}/orders">เปิดคำสั่งซื้อบน Store เดิม</a>
          <a class="button secondary" href="${legacyStore}/downloads">เปิดรายการดาวน์โหลดบน Store เดิม</a>
        </div>
      </details>
    </section>`;
}

export function unifiedStoreProduct(slug) {
  const product = getStoreProduct(slug);
  if (!product) return head('ไม่พบโปรแกรม') + '<section class="section container"><a class="button" href="/store">กลับแค็ตตาล็อก Store</a></section>';

  const storeLink = '<p class="school-more"><a href="/store">กลับแค็ตตาล็อก Store</a> · <a href="/procurement">ดูเอกสารจัดซื้อ</a></p>';
  if (product.image) return schoolDetails(product) + `<div class="container">${storeLink}</div>`;

  return head(product.name, product.category) + `
    <section class="section container two-col">
      <div>
        <h2>${esc(product.description)}</h2>
        <p><span class="badge development">${esc(product.status)}</span></p>
        <h3>คุณสมบัติที่ออกแบบไว้</h3>
        <ul class="feature-list">${product.features.map(feature => `<li>${esc(feature)}</li>`).join('')}</ul>
        <p>ทีมงานประเมินขอบเขตและยืนยันความพร้อมก่อนเสนอราคา</p>
        <div class="stack-actions">
          <a class="button" href="${quoteHref(product.slug)}">ขอใบเสนอราคา</a>
          <a class="button secondary" href="/demo">ดูเดโมระบบที่เปิดให้ทดลอง</a>
          <a class="button secondary" href="/contact">ติดต่อทีมงาน</a>
        </div>
        ${storeLink}
      </div>
      <aside class="panel" aria-label="แบบร่างหน้าจอระบบ">
        <h2>ตัวอย่างหน้าจอ</h2>
        <p>แบบร่างจากรายการงานและข้อมูลสมมติ</p>
        ${dashboardMarkup(product, esc)}
      </aside>
    </section>`;
}

export function unifiedStoreBudget() {
  return head('เตรียมรายการและงบประมาณ', 'ใช้รายการงานและจำนวนที่ต้องการประกอบคำขอใบเสนอราคาจากร้าน พ.สมนึก 2&3') + `
    <section class="section container school-guide-grid">
      <article class="panel">
        <h2>ซอฟต์แวร์และบริการสำหรับโรงเรียน</h2>
        <ol>
          <li>เลือกระบบจากแค็ตตาล็อกและระบุจำนวนผู้ใช้</li>
          <li>ระบุงานติดตั้ง การอบรม การดูแล และเวลาที่ต้องการเริ่มใช้</li>
          <li>แจ้งวงเงินที่โรงเรียนยืนยันแล้วและเอกสารที่ฝ่ายพัสดุขอ</li>
        </ol>
        <div class="stack-actions"><a class="button" href="/quote">เตรียมคำขอใบเสนอราคา</a><a class="button secondary" href="/store">กลับแค็ตตาล็อก</a></div>
      </article>
      <article class="panel">
        <h2>อุปกรณ์การเรียนและพัสดุสำนักงาน</h2>
        <p>ระบุรายการ จำนวน และวันส่งมอบของชุดเครื่องเขียน กระดาษ A4 หรืออุปกรณ์กีฬาสี ให้ร้านตรวจสต๊อกและประเมินราคา</p>
        <div class="stack-actions"><a class="button" href="/contact">ติดต่อร้านค้า</a><a class="button secondary" href="/procurement">ดาวน์โหลดแบบฟอร์มจัดซื้อ</a></div>
      </article>
    </section>`;
}
