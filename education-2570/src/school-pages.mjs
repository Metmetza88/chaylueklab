import { esc, head } from './view-helpers.mjs';
import { lineMessage } from './marketplace.mjs';
import { getSchoolProduct, schoolProducts, schoolDemoHref, schoolDetailHref, schoolQuoteHref } from './school-products.mjs';

const demoNotice = 'ใช้ข้อมูลสมมติเท่านั้น เดโมไม่รับข้อมูลนักเรียนจริงและไม่เชื่อมระบบสั่งซื้อหรือชำระเงิน';
const list = items => items.map(item => `<li>${esc(item)}</li>`).join('');

function photo(product, hero = false) {
  return `<img src="/assets/demos/${product.image}" alt="${esc(product.alt)}" ${hero ? 'fetchpriority="high"' : 'loading="lazy"'}>`;
}

function bookingHref(product) {
  const query = product ? `?system=${product.slug}` : '';
  return `/contact${query}`;
}

export function schoolCards() {
  return `<div class="school-card-grid">${schoolProducts.map(product => `
    <article class="product-card school-card" data-school-product="${product.slug}">
      <a class="school-card-image" href="${schoolDetailHref(product.slug)}" aria-label="รายละเอียด ${product.name}">${photo(product)}</a>
      <div class="product-body">
        <span class="product-category">${product.category}</span>
        <h3><a href="${schoolDetailHref(product.slug)}">${product.name}</a></h3>
        <p>${product.description}</p>
        <span class="badge development">${product.status}</span>
        <div class="card-actions">
          <a class="button small" href="${schoolDemoHref(product.slug)}">ทดลองเดโม<span class="campus-sr"> ${product.name}</span></a>
          <a class="button secondary small" href="${schoolDetailHref(product.slug)}">ดูรายละเอียด<span class="campus-sr"> ${product.name}</span></a>
        </div>
      </div>
    </article>`).join('')}</div>`;
}

export function schoolOverview() {
  return head('ระบบสำหรับโรงเรียน', 'เลือกระบบตามงานของโรงเรียนและทดลองจากหน้าจอตัวอย่างด้วยข้อมูลสมมติ') +
    `<section class="section container"><h2>ระบบ MET</h2>${schoolCards()}
      <div class="stack-actions school-more">
        <a class="button secondary" href="/compare">เปรียบเทียบระบบ MET</a>
        <a class="button secondary" href="/#/catalog">เปิดแคตตาล็อก Education 2570</a>
      </div></section>`;
}

export function schoolDetails(product) {
  return head(product.name, product.category) +
    `<section class="section container two-col school-detail">
      <div>
        <h2>จุดประสงค์</h2><p>${product.description}</p>
        <div class="stack-actions">
          <a class="button" href="${schoolDemoHref(product.slug)}">ทดลองเดโม</a>
          <a class="button secondary" href="${bookingHref(product)}">นัดสาธิต</a>
          <a class="button secondary" href="${schoolQuoteHref(product.slug)}">ขอใบเสนอราคา</a>
        </div>
        <section class="detail-section"><h2>คุณสมบัติ</h2><ul class="feature-list">${list(product.features)}</ul></section>
        <section class="detail-section"><h2>วิธีทดลองใช้งาน</h2><ol>${list(product.steps)}</ol></section>
        <section class="detail-section"><h2>สถานะการพัฒนา</h2><p><span class="badge development">${product.status}</span></p><p>ก่อนเริ่มใช้งานกับข้อมูลจริง ทีมงานจะยืนยันขอบเขตและผลการทดสอบกับโรงเรียน</p></section>
      </div>
      <figure class="school-detail-image">${photo(product, true)}<figcaption>ภาพหน้าจอเดโมจาก Store · ข้อมูลสมมติ</figcaption></figure>
    </section>`;
}

export function schoolDemo(product) {
  return head(product.name, 'ทดลองเดโมระบบโรงเรียน') +
    `<section class="section container school-demo-page">
      <nav class="school-demo-nav" aria-label="เลือกเดโมระบบอื่น">
        <a class="button secondary small" href="/">หน้าแรก</a>
        <a class="button secondary small" href="/demo">เดโมทั้งหมด</a>
        ${schoolProducts.map(item => `<a class="button secondary small" href="${schoolDemoHref(item.slug)}"${item === product ? ' aria-current="page"' : ''}>${item.name}</a>`).join('')}
      </nav>
      <div class="notice">${demoNotice}</div>
      <div class="stack-actions school-demo-actions">
        <a class="button secondary small" href="${schoolDetailHref(product.slug)}">ดูรายละเอียดระบบ</a>
        <a class="button secondary small" href="${bookingHref(product)}">นัดสาธิต</a>
        <a class="button secondary small" href="${schoolQuoteHref(product.slug)}">ขอใบเสนอราคา</a>
      </div>
      <div data-school-demo="${product.slug}"><p role="status">กำลังโหลดเดโม…</p></div>
    </section>`;
}

export function schoolCompare() {
  return head('เปรียบเทียบระบบ', 'เทียบงานที่รองรับและสถานะการพัฒนาของระบบ MET ทั้งสี่') +
    `<section class="section container">
      <div class="school-compare" role="region" aria-label="ตารางเปรียบเทียบระบบ MET" tabindex="0">
        <table class="compare-table">
          <thead><tr><th scope="col">ระบบ</th><th scope="col">งานของโรงเรียน</th><th scope="col">คุณสมบัติ</th><th scope="col">สถานะ</th></tr></thead>
          <tbody>${schoolProducts.map(product => `<tr>
            <th scope="row"><a href="${schoolDetailHref(product.slug)}">${product.name}</a></th>
            <td>${product.category}</td><td><ul>${list(product.features)}</ul></td>
            <td>${product.status}<br><a href="${schoolDemoHref(product.slug)}">เปิดเดโม</a></td>
          </tr>`).join('')}</tbody>
        </table>
      </div>
      <p class="school-more"><a href="/#/compare">เปรียบเทียบโปรแกรมอื่นในแคตตาล็อก Education 2570</a></p>
    </section>`;
}

export function schoolGuide() {
  return head('วิธีใช้งาน', 'ลองขั้นตอนจริงของแต่ละระบบด้วยชุดข้อมูลสมมติ') +
    `<section class="section container school-guide"><p class="notice">${demoNotice} ใช้ปุ่มเริ่มทดลองใหม่เพื่อคืนค่าชุดข้อมูลเริ่มต้น</p>
      <div class="school-guide-grid">${schoolProducts.map(product => `<article class="panel"><h2>${product.name}</h2><ol>${list(product.steps)}</ol><a class="button secondary" href="${schoolDemoHref(product.slug)}">เปิดเดโม ${product.name}</a></article>`).join('')}</div>
      <a class="button secondary" href="/#/manual">คู่มือ Education 2570</a>
    </section>`;
}

export function schoolContact(query) {
  const product = getSchoolProduct(query.get('system'));
  const message = product
    ? `สวัสดีครับ สนใจนัดสาธิต ${product.name} สำหรับโรงเรียนครับ`
    : 'สวัสดีครับ สนใจนัดสาธิตระบบโรงเรียน CHAYLUEKLAB Education ครับ';
  return head('ติดต่อและนัดสาธิต', product ? `ระบบที่สนใจ ${product.name}` : 'ติดต่อทีมงานตามเรื่องที่ต้องการ') +
    `<section class="section container school-guide-grid">
      <article class="panel"><h2>ร้าน พ.สมนึก 2&amp;3</h2><p>สอบถามราคา ขอนัดสาธิต และแจ้งรายการเอกสารที่ฝ่ายพัสดุต้องใช้</p>
        <p>ตลาดสดอำเภอสตึก จ.บุรีรัมย์</p>
        <div class="stack-actions"><a class="button" href="${esc(lineMessage(message))}">นัดสาธิตทาง LINE OA @125cbuuu</a>
          <a class="button secondary" href="tel:0843232324">โทร 084-3232324</a></div>
        <p class="school-more"><a href="${product ? schoolQuoteHref(product.slug) : '/quote'}">เตรียมคำขอใบเสนอราคา</a></p>
      </article>
      <article class="panel"><h2>WORAMET AI LAB</h2><p>ติดต่อผู้พัฒนาเรื่องการทำงานของระบบหรือการเชื่อมต่อทางเทคนิค</p>
        <div class="stack-actions"><a class="button secondary" href="https://line.me/ti/p/TFD7NB_FjA">LINE ผู้พัฒนา</a>
        <a class="button secondary" href="/showcase">ดูผลงานผู้พัฒนา</a></div>
      </article>
    </section>`;
}
