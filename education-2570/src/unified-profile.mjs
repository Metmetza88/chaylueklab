import { schoolCards } from './school-pages.mjs';
import { head } from './view-helpers.mjs';

const profileAssets = '/platform-profile';
const developerName = 'วรเมธ วิริยาชีวกิจ';
const developerLine = 'https://line.me/ti/p/TFD7NB_FjA';
const developerEmail = 'mwaramet888@gmail.com';
const showcaseUrl = 'https://chaylueklab.com/showcase';
const lineShare = `https://line.me/R/share?text=${encodeURIComponent(`ผลงานระบบสำหรับโรงเรียน · WORAMET AI LAB\n${showcaseUrl}`)}`;
const certificates = [
  { slug: 'ai-essential', name: 'พื้นฐาน AI: ทักษะจำเป็นในยุค AI' },
  { slug: 'ai-opportunities', name: 'พื้นฐาน AI: เปิดโลก AI สู่โอกาสใหม่ในชีวิตและงาน' },
  { slug: 'bun-elysia', name: 'Bun Elysia' }
];

export function showcasePage() {
  return head('ผลงานระบบสำหรับโรงเรียน', `ตัวอย่างระบบที่พัฒนาโดย ${developerName} · WORAMET AI LAB`) + `
    <section class="section container">
      <h2>ทดลองจากหน้าจอตัวอย่าง</h2>
      <p>เลือกดูระบบที่ตรงกับงานของโรงเรียน เดโมทั้งสี่ใช้ข้อมูลสมมติ</p>
      ${schoolCards()}
    </section>
    <section class="section container profile-share-grid">
      <article class="panel" data-profile-share>
        <h2>ส่งผลงานให้โรงเรียน</h2>
        <label class="field">ลิงก์ผลงาน<input type="url" value="${showcaseUrl}" readonly></label>
        <div class="stack-actions">
          <button class="secondary" type="button" data-copy-profile-url>คัดลอกลิงก์</button>
          <a class="button" href="${lineShare}">แชร์ผ่าน LINE</a>
        </div>
        <p class="profile-status" role="status"></p>
      </article>
      <article class="panel">
        <h2>คุยเรื่องผลงานและระบบโรงเรียน</h2>
        <p>ดูนามบัตรผู้พัฒนาสำหรับเรื่องเทคนิค ติดต่อร้านสำหรับนัดสาธิต ราคา และเอกสารจัดซื้อ</p>
        <div class="stack-actions">
          <a class="button secondary" href="/card">นามบัตรผู้พัฒนา</a>
          <a class="button" href="/contact">ติดต่อและนัดสาธิต</a>
        </div>
      </article>
    </section>
    <section class="section container">
      <details>
        <summary>ใบประกาศการอบรมของผู้พัฒนา</summary>
        <div class="profile-certificates">${certificates.map(({ slug, name }) => `
          <article class="panel">
            <img src="${profileAssets}/certificates/${slug}.webp" alt="" width="1000" height="707" loading="lazy">
            <h2>${name}</h2>
            <a href="${profileAssets}/certificates/${slug}.pdf" aria-label="ดูใบประกาศ PDF ${name}">ดูใบประกาศ PDF</a>
          </article>`).join('')}
        </div>
      </details>
    </section>`;
}

export function cardPage() {
  return head('นามบัตรดิจิทัล', 'ช่องทางติดต่อผู้พัฒนา WORAMET AI LAB') + `
    <section class="section container two-col profile-intro">
      <div>
        <h2>${developerName}</h2>
        <p>พัฒนาเว็บไซต์ ระบบอัตโนมัติ LINE และระบบงานสำหรับโรงเรียน</p>
        <dl class="profile-contacts">
          <dt>LINE ผู้พัฒนา</dt><dd><a href="${developerLine}">mwaramet888</a></dd>
          <dt>อีเมล</dt><dd><a href="mailto:${developerEmail}">${developerEmail}</a></dd>
        </dl>
        <div class="stack-actions">
          <a class="button" href="${profileAssets}/WORAMET-AI-LAB.vcf" download>บันทึกผู้ติดต่อ</a>
          <a class="button secondary" href="/showcase">ดูผลงานและเดโม</a>
        </div>
      </div>
      <img class="profile-portrait" src="${profileAssets}/woramet-profile.webp" width="1000" height="750" alt="ภาพสร้างสรรค์โปรไฟล์ WORAMET ในเมืองไซเบอร์">
    </section>
    <section class="section container profile-share-grid">
      <article class="panel profile-qr-panel">
        <div>
          <h2>ส่งต่อนามบัตร</h2>
          <p>สแกนเพื่อเปิดนามบัตรบนอีกเครื่อง</p>
          <a href="/card">chaylueklab.com/card</a>
        </div>
        <img src="${profileAssets}/card-qr.png" alt="คิวอาร์โค้ดสำหรับเปิด chaylueklab.com/card" width="120" height="120">
      </article>
      <article class="panel">
        <h2>เลือกเรื่องที่ต้องการติดต่อ</h2>
        <ul class="profile-link-list">
          <li><a href="/services">บริการเว็บไซต์และระบบอัตโนมัติ</a></li>
          <li><a href="/education">ระบบสำหรับโรงเรียน</a></li>
          <li><a href="/contact">ติดต่อร้านและนัดสาธิต</a></li>
        </ul>
        <div class="stack-actions profile-channel-links">
          <a href="https://github.com/Metmetza88">GitHub</a>
          <a href="https://youtube.com/@chaylueklab.m">YouTube</a>
          <a href="https://me.developers.google.com/u/102971925244331213141">Google Developer</a>
        </div>
      </article>
    </section>`;
}

export function bindProfileActions(root) {
  root.addEventListener('click', async event => {
    const button = event.target.closest('[data-copy-profile-url]');
    if (!button) return;
    const panel = button.closest('[data-profile-share]');
    const link = panel.querySelector('input');
    const status = panel.querySelector('[role="status"]');
    try {
      await navigator.clipboard.writeText(link.value);
      status.textContent = 'คัดลอกลิงก์แล้ว';
    } catch {
      link.focus();
      link.select();
      status.textContent = 'เลือกลิงก์แล้ว ใช้คำสั่งคัดลอกของอุปกรณ์';
    }
  });
}
