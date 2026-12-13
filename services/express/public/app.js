import { icon } from './icons.js';
import { renderView, wireViews } from './views.js';

const root = document.querySelector('#app');
const notice = document.querySelector('#notice');
const pages = {
  dashboard: { label: 'แดชบอร์ด', icon: 'layout' },
  shipments: { label: 'จัดการพัสดุ', icon: 'box' },
  stores: { label: 'ร้านพาร์ทเนอร์', icon: 'users', admin: true },
  commissions: { label: 'รายได้และค่าคอม', icon: 'wallet' },
  settings: { label: 'ตั้งค่าระบบ', icon: 'settings', admin: true }
};
const statusLabels = {
  received: 'รับพัสดุแล้ว', handed: 'ส่งต่อขนส่ง', delivered: 'นำจ่ายสำเร็จ', cancelled: 'ยกเลิก',
  active: 'เปิดใช้งาน', pending: 'รอยืนยันชำระ'
};
const zone = 'Asia/Bangkok';
const number = new Intl.NumberFormat('th-TH');
const currency = new Intl.NumberFormat('en-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const shortDate = new Intl.DateTimeFormat('th-TH', { timeZone: zone, day: 'numeric', month: 'short' });
const fullDate = new Intl.DateTimeFormat('th-TH', { timeZone: zone, day: 'numeric', month: 'short', year: 'numeric' });
const dateKey = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
let state;
let demo = false;
let range = 7;
let toastTimer;
let stateRequest = 0;

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[character]));
const money = (satang) => `฿${currency.format(Number(satang || 0) / 100)}`;
const fmtDate = (iso) => iso ? fullDate.format(new Date(iso)) : '—';
const badge = (status) => `<span class="badge badge-${esc(status)}"><i></i>${esc(statusLabels[status] || status)}</span>`;
const total = (items, field) => items.reduce((sum, row) => sum + (Number(row[field]) || 0), 0);

async function api(path, { body, ...options } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(path, { ...options, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && path !== '/api/login') {
      state = undefined;
      showLogin('เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง');
    }
    throw new Error(data.error || 'เชื่อมต่อระบบไม่สำเร็จ กรุณาลองอีกครั้ง');
  }
  return data;
}

function toast(message) {
  notice.innerHTML = `<span>${icon('check', 16)}</span><div>${esc(message)}</div>`;
  notice.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => notice.classList.remove('visible'), 4200);
}

function currentPage() {
  const route = location.hash.slice(1) || 'dashboard';
  if (!Object.hasOwn(pages, route) || (pages[route].admin && state.user.role !== 'admin')) return 'dashboard';
  return route;
}

function go(route) {
  if (currentPage() === route) return;
  location.hash = route;
}

async function refresh() {
  const request = ++stateRequest;
  const nextState = await api('/api/state');
  if (request !== stateRequest) return;
  state = nextState;
  render();
}

const context = { getState: () => state, api, refresh, go, toast, icon, money, esc, badge, fmtDate };

function brand() {
  return `<span class="brand-mark"><img src="/icon.svg" width="40" height="40" alt=""></span>
    <span class="brand-wordmark">chaylueklab<span>EXPRESS</span></span>`;
}

function showLogin(error = '') {
  root.innerHTML = `<div class="login-screen">
    <section class="login-main">
      <a href="/" class="brand">${brand()}</a>
      <main class="login-body">
        <div class="login-icon">${icon('lock', 23)}</div>
        <h1>เข้าสู่ระบบ</h1>
        <p>จัดการพัสดุ ร้านพาร์ทเนอร์ และรายได้ในที่เดียว</p>
        <form id="login-form">
          <label class="field"><span>ชื่อผู้ใช้</span><input name="username" autocomplete="username" placeholder="กรอกชื่อผู้ใช้" required></label>
          <label class="field"><span>รหัสผ่าน</span><input name="password" type="password" autocomplete="current-password" placeholder="กรอกรหัสผ่าน" required></label>
          <p class="form-error" id="login-error" role="alert">${esc(error)}</p>
          <button class="btn btn-primary login-submit" type="submit">เข้าสู่ระบบ ${icon('arrowRight', 18)}</button>
        </form>
        ${demo ? `<div class="demo-access">
          <span>ทดลองด้วยข้อมูลตัวอย่าง</span>
          <div><button type="button" class="btn btn-secondary" data-demo="admin">${icon('shield', 16)} ผู้ดูแลระบบ</button><button type="button" class="btn btn-secondary" data-demo="store">${icon('building', 16)} ร้านพาร์ทเนอร์</button></div>
        </div>` : ''}
      </main>
      <span class="login-foot">chaylueklab EXPRESS</span>
    </section>
    <aside class="login-visual"><div><h2>จัดการงานหน้าร้าน<br>ได้ในระบบเดียว</h2><p>รับพัสดุ ติดตามรายการ และตรวจรายได้ของร้าน</p></div></aside>
  </div>`;
  const form = document.querySelector('#login-form');
  for (const button of document.querySelectorAll('[data-demo]')) {
    button.addEventListener('click', () => {
      const admin = button.dataset.demo === 'admin';
      form.elements.username.value = admin ? 'admin' : 'store';
      form.elements.password.value = admin ? 'Express2026!' : 'Partner2026!';
      form.requestSubmit();
    });
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submit = form.querySelector('button[type=submit]');
    const message = form.querySelector('#login-error');
    if (submit.disabled) return;
    submit.disabled = true;
    message.textContent = '';
    try {
      const body = Object.fromEntries(new FormData(form));
      await api('/api/login', { method: 'POST', body });
      await refresh();
    } catch (failure) {
      message.textContent = failure.message;
      submit.disabled = false;
    }
  });
}

function showSetup(code) {
  root.innerHTML = `<div class="login-screen">
    <section class="login-main">
      <a href="/" class="brand">${brand()}</a>
      <main class="login-body">
        <div class="login-icon">${icon('shield', 23)}</div>
        <h1>ตั้งค่าบัญชีผู้ดูแล</h1>
        <p>สร้างบัญชีสำนักงานใหญ่สำหรับเปิดและดูแลร้านพาร์ทเนอร์</p>
        <form id="login-form">
          <label class="field"><span>ชื่อผู้ใช้</span><input name="username" value="admin" autocomplete="username" required minlength="3" maxlength="40"></label>
          <label class="field"><span>รหัสผ่านใหม่</span><small>อย่างน้อย 12 ตัวอักษร</small><input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label>
          <label class="field"><span>ยืนยันรหัสผ่าน</span><input name="confirmation" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label>
          <p class="form-error" id="login-error" role="alert"></p>
          <button class="btn btn-primary login-submit" type="submit">สร้างบัญชีผู้ดูแล ${icon('arrowRight', 18)}</button>
        </form>
      </main>
      <span class="login-foot">chaylueklab EXPRESS</span>
    </section>
    <aside class="login-visual"><div><h2>จัดการงานหน้าร้าน<br>ได้ในระบบเดียว</h2></div></aside>
  </div>`;
  const form = root.querySelector('#login-form');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submit = form.querySelector('button[type="submit"]');
    const message = form.querySelector('#login-error');
    if (submit.disabled) return;
    const { username, password, confirmation } = Object.fromEntries(new FormData(form));
    if (password !== confirmation) {
      message.textContent = 'กรุณายืนยันรหัสผ่านให้ตรงกัน';
      return;
    }
    submit.disabled = true;
    message.textContent = '';
    try {
      await api('/api/setup', { method: 'POST', body: { code, username, password } });
      await refresh();
    } catch (failure) {
      message.textContent = failure.message;
      submit.disabled = false;
    }
  });
}

function navItem(route) {
  const page = pages[route];
  const active = currentPage() === route;
  return `<a class="nav-link${active ? ' is-active' : ''}" href="#${route}" ${active ? 'aria-current="page"' : ''}>${icon(page.icon, 19)}<span>${page.label}</span></a>`;
}

function render() {
  const route = currentPage();
  const admin = state.user.role === 'admin';
  const roleName = admin ? 'ผู้ดูแลระบบ' : 'ร้านพาร์ทเนอร์';
  root.innerHTML = `
    <div class="shell">
      <aside class="sidebar" id="sidebar" aria-label="เมนูหลัก">
        <a href="#dashboard" class="brand">${brand()}</a>
        <nav class="side-menu">
          <div class="nav-group">
            <div class="nav-caption">พื้นที่ทำงาน</div>
            ${navItem('dashboard')}
            ${navItem('shipments')}
            ${admin ? navItem('stores') : ''}
            ${navItem('commissions')}
          </div>
          ${admin ? `<div class="nav-group"><div class="nav-caption">การจัดการ</div>${navItem('settings')}</div>` : ''}
        </nav>
        <div class="side-footer">
          <button type="button" class="nav-link" data-guide>${icon('circleHelp', 19)}<span>คู่มือการใช้งาน</span>${icon('arrowUpRight', 14)}</button>
        </div>
      </aside>
      <button type="button" class="mobile-overlay" aria-label="ปิดเมนู"></button>
      <div class="workspace">
        <header class="topbar">
          <button class="icon-button mobile-toggle" type="button" aria-label="เปิดเมนู" aria-controls="sidebar" aria-expanded="false">${icon('menu', 22)}</button>
          <div class="breadcrumb"><span>พื้นที่ทำงาน</span><i>/</i><strong>${pages[route].label}</strong></div>
          <div class="top-right">
            ${demo ? '<span class="demo-tag"><i></i>ข้อมูลตัวอย่าง</span>' : ''}
            <button class="icon-button reload-button" type="button" data-reload aria-label="โหลดข้อมูลล่าสุด" title="โหลดข้อมูลล่าสุด">${icon('refresh', 17)}</button>
            <details class="account">
              <summary aria-label="บัญชีของฉัน"><span class="avatar">${icon(admin ? 'shield' : 'building', 18)}</span><span class="account-text"><strong>${esc(state.user.name)}</strong><small>${roleName}</small></span>${icon('chevronDown', 15)}</summary>
              <div class="account-menu"><button type="button" data-logout>${icon('logout', 17)} ออกจากระบบ</button></div>
            </details>
          </div>
        </header>
        <main id="main" class="main">${route === 'dashboard' ? dashboard() : renderView(route, context)}</main>
      </div>
    </div>`;
}

function trendChart(shipments) {
  const days = Array.from({ length: range }, (_, index) => new Date(Date.now() - (range - index - 1) * 86400000));
  const counts = new Map();
  for (const shipment of shipments) {
    const day = dateKey.format(new Date(shipment.created_at));
    counts.set(day, (counts.get(day) || 0) + 1);
  }
  const points = days.map(date => ({ label: shortDate.format(date), count: counts.get(dateKey.format(date)) || 0 }));
  const max = Math.max(4, Math.ceil(Math.max(...points.map(point => point.count)) / 4) * 4);
  const chartPoints = points.map(({ count }, index) => ({
    x: 8 + (index / (range - 1)) * 584,
    y: 150 - (count / max) * 144
  }));
  const line = chartPoints.map(({ x, y }) => `${x},${y}`).join(' ');
  const chartLabels = points.filter((_, index) => index === range - 1 || index % Math.ceil(range / 7) === 0 && index < range - Math.ceil(range / 7));
  return `<section class="card chart-card">
    <header class="card-heading"><div><h2>จำนวนพัสดุรายวัน</h2><p>รวม ${number.format(total(points, 'count'))} รายการในช่วงที่เลือก</p></div>
      <label class="range-field">${icon('calendar', 15)}<select id="range" aria-label="ช่วงเวลาจำนวนพัสดุ">
        ${[7, 14, 30].map(value => `<option value="${value}" ${range === value ? 'selected' : ''}>${value} วันล่าสุด</option>`).join('')}
      </select></label>
    </header>
    <div class="plot" role="img" aria-label="${esc(points.map(point => `${point.label} ${point.count} รายการ`).join(', '))}">
      <div class="plot-axis" aria-hidden="true">${[4, 3, 2, 1, 0].map(value => `<span>${max * value / 4}</span>`).join('')}</div>
      <div class="plot-area">
        <div class="plot-grid">${'<i></i>'.repeat(5)}</div>
        <svg viewBox="0 0 600 156" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="area-gradient" x2="0%" y2="100%"><stop offset="0" stop-color="#3574f4" stop-opacity=".20"/><stop offset="1" stop-color="#3574f4" stop-opacity=".015"/></linearGradient></defs>
          <polygon points="8,150 ${line} 592,150" fill="url(#area-gradient)"/>
          <polyline points="${line}" fill="none" stroke="#2e6cf3" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
          ${range <= 14 ? chartPoints.map(({ x, y }, index) => `<circle cx="${x}" cy="${y}" r="4" fill="white" stroke="#2e6cf3" stroke-width="2" vector-effect="non-scaling-stroke"><title>${esc(points[index].label)} • ${points[index].count} รายการ</title></circle>`).join('') : ''}
        </svg>
      </div>
      <div class="plot-labels" aria-hidden="true">${chartLabels.map(point => `<span>${esc(point.label)}</span>`).join('')}</div>
    </div>
  </section>`;
}

function statusChart(shipments) {
  const groups = [
    { id: 'delivered', color: '#336ff0' },
    { id: 'handed', color: '#1bb29a' },
    { id: 'received', color: '#edab4f' },
    { id: 'cancelled', color: '#c6cfdd' }
  ];
  const size = shipments.length;
  let offset = 0;
  const rings = groups.map(group => {
    group.count = shipments.filter(row => row.status === group.id).length;
    const start = offset;
    offset += size ? 100 * group.count / size : 0;
    return `${group.color} ${start}% ${offset}%`;
  });
  return `<section class="card status-card">
    <header class="card-heading"><div><h2>สถานะพัสดุ</h2><p>รวมทุกรายการ</p></div><span class="heading-icon">${icon('layers', 18)}</span></header>
    <div class="status-figure">
      <div class="donut" style="--ring: ${size ? `conic-gradient(${rings.join(',')})` : '#edf1f8'}"><div><strong>${number.format(size)}</strong><span>รายการ</span></div></div>
      <div class="chart-legend">${groups.map(group => `<div><i style="--dot: ${group.color}"></i><span>${statusLabels[group.id]}</span><strong>${number.format(group.count)}</strong></div>`).join('')}</div>
    </div>
  </section>`;
}

function dashboard() {
  const { shipments, stores, user } = state;
  const admin = user.role === 'admin';
  const active = shipments.filter(row => row.status !== 'cancelled');
  const today = dateKey.format(new Date());
  const receivedToday = active.filter(row => dateKey.format(new Date(row.created_at)) === today).length;
  const metrics = [
    { label: 'พัสดุที่รับทั้งหมด', value: number.format(active.length), icon: 'box', color: 'blue', foot: `วันนี้ ${number.format(receivedToday)} รายการ` },
    admin
      ? { label: 'ร้านที่เปิดใช้งาน', value: number.format(stores.filter(store => store.status === 'active').length), icon: 'users', color: 'violet', foot: `${number.format(stores.filter(store => store.status === 'pending').length)} ร้านรอยืนยัน` }
      : { label: 'พัสดุที่ส่งสำเร็จ', value: number.format(active.filter(row => row.status === 'delivered').length), icon: 'truck', color: 'violet', foot: 'สถานะนำจ่ายสำเร็จ' },
    { label: 'ยอดรับจากการส่งพัสดุ', value: money(total(active, 'price')), icon: 'receipt', color: 'mint', foot: 'รวมค่าบริการจากลูกค้า' },
    admin
      ? { label: 'ค่าระบบสะสม', value: money(total(active, 'system_fee')), icon: 'wallet', color: 'amber', foot: 'ส่วนแบ่งกำไรขั้นต้นจากพัสดุ' }
      : { label: 'กำไรจากการส่งพัสดุ', value: money(total(active, 'store_profit')), icon: 'wallet', color: 'amber', foot: 'หลังหักต้นทุนและค่าระบบ' }
  ];
  const recent = [...shipments].sort((left, right) => String(right.created_at).localeCompare(String(left.created_at))).slice(0, 5);
  return `<div class="dash">
    <div class="page-heading">
      <div><h1>ภาพรวมกิจการ</h1><p>${admin ? 'ติดตามพัสดุ ร้านพาร์ทเนอร์ และรายได้ของเครือข่าย' : `ติดตามพัสดุและรายได้ของ ${esc(user.name)}`}</p></div>
      <div class="today">${icon('calendar', 16)} ${fmtDate(new Date())}</div>
    </div>
    <section class="hero">
      <div class="hero-content">
        <div class="hero-brand"><i></i> CHAYLUEKLAB EXPRESS</div>
        <h2>${admin ? 'จัดการเครือข่ายร้านและพัสดุ' : 'จัดการพัสดุหน้าร้าน'}</h2>
        <p>${admin ? 'รับพัสดุ เปิดร้านพาร์ทเนอร์ และตรวจยอดส่วนแบ่งได้ในระบบเดียว' : 'บันทึกพัสดุ ออกใบรับฝาก และตรวจสอบยอดรายได้ของคุณ'}</p>
        <div class="hero-actions"><button type="button" class="btn btn-primary" data-open="shipment">${icon('plus', 19)} รับพัสดุใหม่</button>
        ${admin ? `<button type="button" class="btn btn-hero" data-open="store">${icon('users', 17)} เพิ่มร้านพาร์ทเนอร์</button>` : `<a class="btn btn-hero" href="#commissions">${icon('wallet', 17)} ดูรายได้ของร้าน</a>`}</div>
      </div>
    </section>
    <div class="metrics">${metrics.map(metric => `<section class="card metric"><span class="metric-icon ${metric.color}">${icon(metric.icon, 21)}</span><div><h2>${metric.label}</h2><strong>${metric.value}</strong><p>${metric.foot}</p></div></section>`).join('')}</div>
    <div class="charts">${trendChart(active)}${statusChart(shipments)}</div>
    <section class="card recent-card">
      <header class="card-heading"><div><h2>รายการพัสดุล่าสุด</h2><p>รายการจากหน้าร้านที่บันทึกเข้ามาล่าสุด</p></div><a class="text-link" href="#shipments">ดูทั้งหมด ${icon('arrowRight', 15)}</a></header>
      ${recent.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>เลขติดตาม</th><th>ผู้รับ</th><th>${admin ? 'ร้านพาร์ทเนอร์' : 'ค่าบริการ'}</th><th>สถานะ</th><th>วันที่รับพัสดุ</th></tr></thead><tbody>
      ${recent.map(row => `<tr><td><button type="button" class="track-cell track-button" data-shipment-id="${esc(row.id)}"><span class="track-icon">${icon('box', 17)}</span><span><strong>${esc(row.tracking)}</strong><small>${esc(row.carrier)}</small></span></button></td><td>${esc(row.recipient)}</td><td>${admin ? esc(stores.find(store => String(store.id) === String(row.store_id))?.name || '—') : money(row.price)}</td><td>${badge(row.status)}</td><td>${fmtDate(row.created_at)}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty-state">ยังไม่มีรายการพัสดุ</div>'}
    </section>
  </div>`;
}

function showGuide() {
  const dialog = document.createElement('dialog');
  dialog.className = 'guide-dialog';
  dialog.innerHTML = `<header><h2>คู่มือการใช้งาน</h2><form method="dialog"><button class="icon-button" aria-label="ปิดคู่มือ">${icon('x')}</button></form></header>
    <ol>
      <li><strong>เปิดร้านพาร์ทเนอร์</strong><span>ผู้ดูแลเลือกรูปแบบแพ็กเกจ สร้างบัญชีร้าน แล้วเปิดใช้งานหลังยืนยันว่าได้รับค่าแพ็กเกจ</span></li>
      <li><strong>รับพัสดุหน้าร้าน</strong><span>กรอกเลขติดตามจากขนส่ง น้ำหนัก ราคาที่เรียกเก็บ และต้นทุน พิมพ์ใบรับฝากและอัปเดตสถานะเมื่อส่งต่อ</span></li>
      <li><strong>ตรวจรายได้และค่าคอม</strong><span>ค่าระบบคิดจากกำไรขั้นต้นที่เป็นบวก ค่าคอมแนะนำคิดจากค่าแพ็กเกจที่ยืนยันชำระแล้ว ผู้ดูแลบันทึกเลขอ้างอิงหลังโอนเงินจริง</span></li>
    </ol>`;
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
}

document.addEventListener('click', async (event) => {
  const menu = event.target.closest('.mobile-toggle, .mobile-overlay, .side-menu a');
  const shell = root.querySelector('.shell');
  if (menu && shell) {
    const open = shell.classList.toggle('menu-open', menu.matches('.mobile-toggle') && !shell.classList.contains('menu-open'));
    shell.querySelector('.mobile-toggle').setAttribute('aria-expanded', String(open));
  }
  if (event.target.closest('[data-guide]')) showGuide();
  if (event.target.closest('[data-reload]')) {
    try {
      await refresh();
      toast('โหลดข้อมูลล่าสุดแล้ว');
    } catch (error) {
      toast(error.message);
    }
  }
  if (event.target.closest('[data-logout]')) {
    try {
      await api('/api/logout', { method: 'POST' });
      stateRequest++;
      state = undefined;
      history.replaceState(null, '', location.pathname);
      showLogin();
    } catch (error) {
      toast(error.message);
    }
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  const shell = root.querySelector('.menu-open');
  if (!shell) return;
  shell.classList.remove('menu-open');
  const toggle = shell.querySelector('.mobile-toggle');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.focus();
});
document.addEventListener('change', (event) => {
  if (event.target.id !== 'range') return;
  range = Number(event.target.value);
  root.querySelector('.chart-card').outerHTML = trendChart(state.shipments.filter(row => row.status !== 'cancelled'));
  document.querySelector('#range').focus();
});
window.addEventListener('hashchange', () => {
  if (!state) return;
  window.scrollTo(0, 0);
  refresh().catch((error) => {
    if (state) render();
    toast(error.message);
  });
});

wireViews(context);
const setupCode = new URLSearchParams(location.hash.slice(1)).get('setup');
if (setupCode !== null) history.replaceState(null, '', location.pathname + location.search);
try {
  const session = await api('/api/session');
  demo = Boolean(session.demo);
  if (session.user) await refresh();
  else if (session.setup_required && setupCode) showSetup(setupCode);
  else showLogin();
} catch (error) {
  showLogin(error.message);
}
