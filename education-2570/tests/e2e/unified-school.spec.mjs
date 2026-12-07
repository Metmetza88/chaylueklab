import { expect, test } from '@playwright/test';

const products = [
  ['met-sport', 'MET Sport'],
  ['met-school-pro', 'MET School Pro'],
  ['met-admission', 'MET Admission'],
  ['met-attendance', 'MET Attendance']
];

test('the shared navigation opens five platform areas on the same origin', async ({ page }) => {
  await page.goto('/');
  const origin = new URL(page.url()).origin;
  const nav = page.getByRole('navigation', { name: 'เมนูหลัก' });
  for (const path of ['/education', '/store', '/showcase', '/card', '/services', '/']) {
    if (!await nav.isVisible()) await page.getByRole('button', { name: 'เปิดเมนู' }).click();
    await nav.locator(`a[href="${path}"]`).first().click();
    await expect(page).toHaveURL(origin + path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
});

test('the hub opens each demo and detail on the same origin', async ({ page }) => {
  await page.goto('/education');
  const origin = new URL(page.url()).origin;
  await page.locator('main a[href="/demo"]').first().click();
  await expect(page).toHaveURL(origin + '/demo');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ทดลองระบบโรงเรียน');
  const main = page.getByRole('main');
  await expect(main.locator('a[href^="/demo/met-"]').first()).toHaveAttribute('href', '/demo/met-sport');
  for (const [slug, name] of products) {
    const demoPath = '/demo/' + slug;
    await main.locator(`a[href="${demoPath}"]`).first().click();
    await expect(page).toHaveURL(origin + demoPath);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
    await expect(main.locator(`[data-school-demo="${slug}"]`)).toBeVisible();
    await expect(main.locator('iframe')).toHaveCount(0);
    await expect(main).toContainText('ข้อมูลสมมติ');
    await main.locator(`a[href="/systems/${slug}"]`).first().click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
    await expect(page).toHaveURL(origin + '/systems/' + slug);
    const image = main.getByRole('img').first();
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate(node => node.complete && node.naturalWidth > 0)).toBe(true);
    await expect(main.locator(`a[href="${demoPath}"]`).first()).toBeVisible();
    await expect(main.locator('a[href^="/quote?"]').first()).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(origin + demoPath);
    await page.goBack();
    await expect(page).toHaveURL(origin + '/demo');
  }

  await main.locator('a[href="/demo/met-sport"]').first().click();
  await main.getByRole('link', { name: 'MET Attendance', exact: true }).click();
  await expect(page).toHaveURL(origin + '/demo/met-attendance');
  await page.goBack();
  await expect(page).toHaveURL(origin + '/demo/met-sport');
  await main.locator('a[href="/"]').first().click();
  await expect(page).toHaveURL(origin + '/');
});

test('Sport clears results, unsaved scores, chosen match and medals', async ({ page }) => {
  const calls = monitorDemoRequests(page);
  await page.goto('/demo/met-sport');
  const demo = page.locator('[data-school-demo="met-sport"]');
  const match = demo.getByLabel('เลือกการแข่งขัน', { exact: false });
  const score = demo.getByRole('spinbutton', { name: 'คะแนนสีฟ้า' });
  const medal = demo.getByRole('button', { name: 'เพิ่มเหรียญทอง สีฟ้า' });
  const initialMedal = await medal.textContent();
  await score.fill('3');
  await demo.getByRole('spinbutton', { name: 'คะแนนสีทอง' }).fill('1');
  await demo.getByRole('button', { name: 'บันทึกผลตัวอย่าง' }).click();
  await expect(demo.getByText('ตารางแข่งขัน · บันทึกผลแล้ว 1 จาก 3 คู่')).toBeVisible();
  await expect(demo.getByText('28 คะแนน', { exact: true })).toBeVisible();
  await match.selectOption('1');
  await demo.getByRole('spinbutton', { name: 'คะแนนสีทอง' }).fill('4');
  await medal.click();
  await expect(medal).not.toHaveText(initialMedal);

  await page.getByRole('button', { name: 'เริ่มทดลองใหม่' }).click();
  await expect(page.getByText('เริ่มการทดลองใหม่แล้ว')).toBeVisible();
  await expect(match).toHaveValue('0');
  await expect(demo.getByText('ตารางแข่งขัน · บันทึกผลแล้ว 0 จาก 3 คู่')).toBeVisible();
  await expect(demo.getByText('25 คะแนน', { exact: true })).toBeVisible();
  await expect(score).toHaveValue('');
  await expect(medal).toHaveText(initialMedal);
  await match.selectOption('1');
  await expect(demo.getByRole('spinbutton', { name: 'คะแนนสีทอง' })).toHaveValue('');
  expect(calls).toEqual([]);
});

test('School Pro clears published news, selected news and brand changes', async ({ page }) => {
  const calls = monitorDemoRequests(page);
  await page.goto('/demo/met-school-pro');
  const demo = page.locator('[data-school-demo="met-school-pro"]');
  const editor = demo.getByText('ทดลองจัดการข่าว (บทบาทผู้ดูแลสมมติ)', { exact: true });
  const published = demo.getByRole('heading', { name: 'กิจกรรมเปิดบ้านวิชาการ (ข้อมูลสมมติ)' });
  await editor.click();
  const news = demo.getByLabel('เลือกข่าวตัวอย่าง');
  const initialNews = await news.inputValue();
  await news.selectOption({ label: 'กิจกรรมเปิดบ้านวิชาการ (ข้อมูลสมมติ)' });
  await demo.getByRole('button', { name: 'เผยแพร่ข่าวตัวอย่าง' }).click();
  await expect(published).toBeVisible();
  await demo.getByRole('button', { name: 'ตั้งค่าโรงเรียน' }).click();
  await demo.getByLabel('โรงเรียนตัวอย่าง').selectOption({ label: 'โรงเรียนอนาคตวิทยา (สมมติ)' });
  await demo.getByLabel('สีประจำโรงเรียน').selectOption('#78aaff');
  await demo.getByRole('button', { name: 'ดูเว็บไซต์โรงเรียน →' }).click();
  await expect(demo.getByText('โรงเรียนอนาคตวิทยา (สมมติ)', { exact: true }).first()).toBeVisible();

  await page.getByRole('button', { name: 'เริ่มทดลองใหม่' }).click();
  await expect(published).toHaveCount(0);
  await editor.click();
  await expect(news).toHaveValue(initialNews);
  await demo.getByRole('button', { name: 'ตั้งค่าโรงเรียน' }).click();
  await expect(demo.getByLabel('โรงเรียนตัวอย่าง')).toHaveValue('โรงเรียนสาธิตเมตศึกษา (สมมติ)');
  await expect(demo.getByLabel('สีประจำโรงเรียน')).toHaveValue('#8e7bff');
  expect(calls).toEqual([]);
});

test('Admission clears applications, document and grade choices and publication state', async ({ page }) => {
  const calls = monitorDemoRequests(page);
  await page.goto('/demo/met-admission');
  const demo = page.locator('[data-school-demo="met-admission"]');
  const menu = demo.getByRole('complementary', { name: 'เมนูในเดโม' });
  await menu.getByRole('button', { name: 'สมัครเรียน', exact: true }).click();
  await expect(demo.getByLabel('ชื่อ-นามสกุลนักเรียน')).not.toBeEditable();
  await expect(demo.getByLabel('ผู้ปกครอง')).not.toBeEditable();
  await expect(demo.getByLabel('เบอร์โทรศัพท์')).not.toBeEditable();
  await expect(demo.locator('input[type="file"]')).toHaveCount(0);
  const grade = demo.getByLabel('ระดับชั้น');
  const documents = demo.getByRole('checkbox', { name: /แนบชุดเอกสารจำลอง/ });
  await grade.selectOption('ม.4');
  await documents.uncheck();
  const submit = demo.getByRole('button', { name: 'ส่งใบสมัครตัวอย่าง' });
  await submit.click();
  await expect(demo.getByText(/^ส่งใบสมัคร DEMO-2570-0001/)).toBeVisible();
  await menu.getByRole('button', { name: 'ตรวจใบสมัคร', exact: true }).click();
  await expect(demo.getByRole('heading', { name: 'DEMO-2570-0001' })).toBeVisible();
  await demo.getByRole('button', { name: 'อนุมัติ', exact: true }).click();
  await menu.getByRole('button', { name: 'รอบรับสมัคร', exact: true }).click();
  const open = demo.getByRole('checkbox', { name: 'เปิดรับสมัคร' });
  const publish = demo.getByRole('checkbox', { name: 'ประกาศผลการคัดเลือก' });
  await open.uncheck();
  await publish.check();

  await page.getByRole('button', { name: 'เริ่มทดลองใหม่' }).click();
  await menu.getByRole('button', { name: 'ตรวจใบสมัคร', exact: true }).click();
  await expect(demo.getByText('ยังไม่มีใบสมัครทดลอง')).toBeVisible();
  await menu.getByRole('button', { name: 'รอบรับสมัคร', exact: true }).click();
  await expect(open).toBeChecked();
  await expect(publish).not.toBeChecked();
  await menu.getByRole('button', { name: 'สมัครเรียน', exact: true }).click();
  await expect(grade).toHaveValue('ม.1');
  await expect(documents).toBeChecked();
  await submit.click();
  await expect(demo.getByText(/^ส่งใบสมัคร DEMO-2570-0001/)).toBeVisible();
  expect(calls).toEqual([]);
});

test('Attendance resets roster, filters and the simulated QR notification', async ({ page }) => {
  const calls = monitorDemoRequests(page);
  await page.goto('/demo/met-attendance');
  const demo = page.locator('[data-school-demo="met-attendance"]');
  const school = demo.getByLabel('โรงเรียนและห้อง');
  const date = demo.getByLabel('วันที่เช็กชื่อ');
  const period = demo.getByLabel('รอบเช็กชื่อ');
  const student = demo.getByLabel('สถานะของ ธารา');
  await student.selectOption('absent');
  await expect(student).toHaveValue('absent');
  await school.selectOption('hilltop');
  await date.fill('2026-11-26');
  await period.selectOption('thai');
  await demo.getByRole('button', { name: 'จำลองสแกนบัตรนักเรียน QR Code' }).click();
  await expect(demo.getByText(/แจ้งผู้ปกครองตัวอย่าง/)).toBeVisible();
  await expect(demo.getByLabel('สถานะของ สายรุ้ง')).toHaveValue('present');

  await page.getByRole('button', { name: 'เริ่มทดลองใหม่' }).click();
  await expect(school).toHaveValue('riverside');
  await expect(date).toHaveValue('2026-11-27');
  await expect(period).toHaveValue('daily');
  await expect(student).toHaveValue('');
  await expect(demo.getByText(/แจ้งผู้ปกครองตัวอย่าง/)).toHaveCount(0);
  await school.selectOption('hilltop');
  await date.fill('2026-11-26');
  await period.selectOption('thai');
  await expect(demo.getByLabel('สถานะของ สายรุ้ง')).toHaveValue('');
  expect(calls).toEqual([]);
});

test('Mobile and tablet routes fit the viewport and keep demo navigation visible', async ({ page }) => {
  for (const width of [320, 768]) {
    await page.setViewportSize({ width, height: 820 });
    for (const [slug] of products) {
      await page.goto('/demo/' + slug);
      await expect(page.getByRole('button', { name: 'เริ่มทดลองใหม่' })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const { viewport, documentWidth } = await page.evaluate(() => ({
        viewport: innerWidth, documentWidth: document.documentElement.scrollWidth
      }));
      expect(documentWidth, `${slug} at ${width}px`).toBeLessThanOrEqual(viewport);
    }
  }
});

test('Legacy routes still open and school quotes use the shop OA without sending', async ({ page }) => {
  for (const [path, heading] of [
    ['/#/demo/exam-studio', 'Exam Studio'],
    ['/#/demo/smart-certificate', 'Smart Certificate'],
    ['/#/demos', 'ทดลองระบบโรงเรียน'],
    ['/#/quote', 'ขอใบเสนอราคา'],
    ['/#/catalog', 'แคตตาล็อกซอฟต์แวร์']
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
  }
  for (const [slug, name] of products) {
    await page.goto('/systems/' + slug);
    await page.getByRole('main').locator('a[href^="/quote?"]').first().click();
    await expect(page).toHaveURL(/\/quote\?/);
    await page.getByLabel('ชื่อโรงเรียน / หน่วยงาน').fill('โรงเรียนสำหรับทดสอบเท่านั้น');
    await page.getByRole('button', { name: 'สร้างสรุปคำขอ' }).click();
    await expect(page.locator('#quote-result')).toContainText(name);
    await expect(page.locator('#quote-result')).toContainText('ยังไม่ได้ส่งให้ทีมงาน');
    await expect(page.getByRole('link', { name: 'เปิด LINE พร้อมคำขอ @125cbuuu' })).toHaveAttribute(
      'href', /^https:\/\/line\.me\/R\/oaMessage\/%40125cbuuu\//
    );
  }
  await page.goto('/contact');
  const contact = page.getByRole('main');
  await expect(contact.getByText(/ร้าน พ\.สมนึก 2&3/).first()).toBeVisible();
  await expect(contact.locator('a[href^="https://line.me/R/oaMessage/%40125cbuuu/"]').first()).toBeVisible();
  await expect(contact.locator('a[href="https://line.me/ti/p/TFD7NB_FjA"]')).toBeVisible();
});

test('Procurement serves Word and PDF samples under Education', async ({ page, request }) => {
  await page.goto('/procurement');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1 })).toContainText('เอกสารจัดซื้อ');
  await expect(main).toContainText('ร้าน พ.สมนึก 2&3');
  await expect(main).toContainText('WORAMET AI LAB');
  for (const [extension, signature] of [['.docx', 'PK'], ['.pdf', '%PDF-']]) {
    const links = main.locator(`a[href^="/documents/procurement/"][href$="${extension}"]`);
    const documents = await links.evaluateAll(items => items.map(link => link.href));
    expect(documents).toHaveLength(5);
    for (const url of documents) {
      expect(new URL(url).origin).toBe(new URL(page.url()).origin);
      const response = await request.get(url);
      expect(response.ok()).toBe(true);
      expect((await response.body()).subarray(0, signature.length).toString()).toBe(signature);
    }
  }
});

test('Store catalog, product details and the budget interface share the platform origin', async ({ page }) => {
  await page.goto('/store');
  const origin = new URL(page.url()).origin;
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('Store');
  await expect(main.locator('a[href^="/store/met-"]').first()).toHaveAttribute('href', '/store/met-sport');
  await main.locator('a[href="/store/met-library"]').first().click();
  await expect(page).toHaveURL(origin + '/store/met-library');
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('MET Library');
  await expect(main.locator('a[href="/quote?module=met-library"]')).toBeVisible();
  await page.goto('/store/budget');
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('เตรียมรายการและงบประมาณ');
  await expect(main.locator('a[href="/procurement"]').first()).toBeVisible();
});

function monitorDemoRequests(page) {
  const calls = [];
  page.on('request', request => {
    if (['xhr', 'fetch', 'websocket'].includes(request.resourceType()) || request.method() !== 'GET') {
      calls.push(request.method() + ' ' + new URL(request.url()).pathname);
    }
  });
  return calls;
}
