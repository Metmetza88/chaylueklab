const shipmentStatuses = [
  ['received', 'รับพัสดุแล้ว'],
  ['handed', 'ส่งต่อขนส่ง'],
  ['delivered', 'นำจ่ายสำเร็จ'],
  ['cancelled', 'ยกเลิก'],
];

const nextShipmentStatuses = {
  received: ['handed', 'cancelled'],
  handed: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

const carrierOptions = [
  ['ไปรษณีย์ไทย', 'ไปรษณีย์ไทย'],
  ['Flash Express', 'Flash Express'],
  ['J&T Express', 'J&T Express'],
  ['KEX', 'KEX Express'],
  ['DHL Express', 'DHL Express'],
  ['Best Express', 'Best Express'],
  ['อื่น ๆ', 'อื่น ๆ'],
];

const sortNewest = (rows) => [...rows].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
const sameId = (left, right) => left != null && right != null && String(left) === String(right);
const amount = (value) => Number(value) || 0;
const satang = (value) => Math.round(amount(value) * 100);
const decimalBaht = (value) => (amount(value) / 100).toFixed(2);
const gramsToKg = (value) => new Intl.NumberFormat('th-TH', { maximumFractionDigits: 3 }).format(amount(value) / 1000);
const stateIsAdmin = (state) => state?.user?.role === 'admin';
const carrierName = (value) => carrierOptions.find(([name]) => name === value)?.[1] || value;

function systemFee(margin, rate) {
  const basisPoints = Math.round(amount(rate) * 100);
  return Math.floor((Math.max(0, margin) * basisPoints + 5000) / 10000);
}

function linkButton(ctx, label, attrs = '', icon = '', kind = 'secondary') {
  return `<button type="button" class="btn btn-${kind}" ${attrs}>${icon ? ctx.icon(icon, 17) : ''}<span>${label}</span></button>`;
}

function viewHeader(title, summary, action = '') {
  return `<header class="express-view-header"><div><h1>${title}</h1><p>${summary}</p></div>${action}</header>`;
}

function storeName(ctx, state, storeId) {
  return ctx.esc(state.stores.find((store) => sameId(store.id, storeId))?.name || '—');
}

function emptyTable(ctx, columns, label) {
  return `<tr><td colspan="${columns}"><div class="express-empty">${ctx.icon('box', 24)}<p>${label}</p></div></td></tr>`;
}

function statusFilter(values, label, name) {
  return `<label class="express-filter"><span class="express-sr">${label}</span><select data-filter-${name}>
    <option value="">ทุกสถานะ</option>
    ${values.map(([value, text]) => `<option value="${value}">${text}</option>`).join('')}
  </select></label>`;
}

function searchFilter(ctx, label, name, placeholder) {
  return `<label class="express-search">${ctx.icon('search', 17)}<span class="express-sr">${label}</span>
    <input type="search" placeholder="${placeholder}" data-search-${name}></label>`;
}

function shipmentRows(ctx, state, filter = {}) {
  const admin = stateIsAdmin(state);
  const query = (filter.query || '').trim().toLowerCase();
  const filtered = sortNewest(state.shipments).filter((row) => {
    const branch = state.stores.find((store) => sameId(store.id, row.store_id))?.name;
    const searchable = [row.tracking, row.recipient, row.carrier, carrierName(row.carrier), branch];
    return (!filter.status || row.status === filter.status)
      && searchable.some((value) => String(value || '').toLowerCase().includes(query));
  });
  if (!filtered.length) return emptyTable(ctx, admin ? 7 : 6, 'ไม่พบรายการพัสดุ');
  return filtered.map((row) => `<tr>
    <td><strong>${ctx.esc(row.tracking || 'รอเลขติดตาม')}</strong>
      <small>${ctx.esc(carrierName(row.carrier))}</small></td>
    ${admin ? `<td>${storeName(ctx, state, row.store_id)}</td>` : ''}
    <td>${ctx.esc(row.recipient)}<small>${gramsToKg(row.weight)} กก.</small></td>
    <td class="express-nowrap">${ctx.esc(ctx.fmtDate(row.created_at))}</td>
    <td class="express-nowrap">${ctx.money(row.price)}</td>
    <td>${ctx.badge(row.status)}</td>
    <td class="express-action-cell">${linkButton(ctx, 'รายละเอียด', `data-shipment-id="${ctx.esc(row.id)}"`)}</td>
  </tr>`).join('');
}

function shipmentsView(ctx, state) {
  const admin = stateIsAdmin(state);
  const summary = shipmentStatuses.map(([value, label], index) => {
    const icon = ['box', 'truck', 'check', 'x'][index];
    const count = state.shipments.filter((row) => row.status === value).length;
    return `<div class="card express-summary-card"><span class="express-summary-icon express-summary-${value}">${ctx.icon(icon, 19)}</span>
      <div><p>${label}</p><strong>${count.toLocaleString('th-TH')}</strong></div></div>`;
  }).join('');
  return `<section class="express-view">
    ${viewHeader('จัดการพัสดุ', 'บันทึกรับพัสดุ ติดตามสถานะ และออกใบรับฝากจากร้าน', linkButton(ctx, 'สร้างรายการพัสดุ', 'data-open="shipment"', 'plus', 'primary'))}
    <div class="express-summary-grid">${summary}</div>
    <div class="card express-table-card">
      <div class="express-panel-header"><div><h2>รายการพัสดุ</h2><p>${state.shipments.length.toLocaleString('th-TH')} รายการทั้งหมด</p></div>
        <div class="express-filters">${searchFilter(ctx, 'ค้นหารายการพัสดุ', 'shipments', 'ค้นหาเลขติดตามหรือผู้รับ')}${statusFilter(shipmentStatuses, 'สถานะพัสดุ', 'shipments')}</div>
      </div>
      <div class="table-wrap"><table class="data-table express-table">
        <thead><tr><th>เลขติดตาม</th>${admin ? '<th>สาขา</th>' : ''}<th>ผู้รับ</th><th>วันที่บันทึก</th><th>ค่าบริการ</th><th>สถานะ</th><th></th></tr></thead>
        <tbody data-rows="shipments">${shipmentRows(ctx, state)}</tbody>
      </table></div>
    </div>
  </section>`;
}

function storeRows(ctx, state, filter = {}) {
  const query = (filter.query || '').trim().toLowerCase();
  const filtered = sortNewest(state.stores).filter((row) => (!filter.status || row.status === filter.status)
    && [row.name, row.province, row.owner, row.username].some((value) => String(value || '').toLowerCase().includes(query)));
  if (!filtered.length) return emptyTable(ctx, 6, 'ไม่พบร้านพาร์ทเนอร์');
  return filtered.map((row) => {
    const active = row.status === 'active';
    const pkg = state.packages.find((item) => sameId(item.id, row.package_id));
    return `<tr>
      <td><strong>${ctx.esc(row.name)}</strong><small>${ctx.esc(row.province)}</small></td>
      <td>${ctx.esc(row.owner)}<small>${ctx.esc(row.username || '')}</small></td>
      <td>${ctx.esc(pkg?.name || '—')}</td>
      <td class="express-nowrap">${ctx.money(row.fee)}</td>
      <td><span class="express-pill ${active ? 'express-pill-active' : 'express-pill-pending'}">${active ? 'เปิดใช้งานแล้ว' : 'รอยืนยันชำระ'}</span></td>
      <td class="express-action-cell">${linkButton(ctx, 'รายละเอียด', `data-store-id="${ctx.esc(row.id)}"`)}</td>
    </tr>`;
  }).join('');
}

function storesView(ctx, state) {
  const packageCards = state.packages.map((pkg) => `<div class="card express-package-card">
    <span class="express-summary-icon">${ctx.icon(pkg.id === 'franchise' ? 'building' : 'layers', 20)}</span>
    <div><h2>${ctx.esc(pkg.name)}</h2><p>${ctx.esc(pkg.description || '')}</p></div>
    <span class="express-package-price">${pkg.fee > 0 ? `<small>ราคาเริ่มต้น</small><strong>${ctx.money(pkg.fee)}</strong>` : '<small>กำหนดราคาเมื่อเปิดร้าน</small>'}</span>
    </div>`).join('');
  return `<section class="express-view">
    ${viewHeader('ร้านพาร์ทเนอร์', 'จัดการสาขา เลือกแพ็กเกจ และเปิดบัญชีให้ร้าน', linkButton(ctx, 'เพิ่มพาร์ทเนอร์', 'data-open="store"', 'plus', 'primary'))}
    <div class="express-package-grid">${packageCards}</div>
    <div class="card express-table-card">
      <div class="express-panel-header"><div><h2>รายชื่อร้านพาร์ทเนอร์</h2><p>${state.stores.length.toLocaleString('th-TH')} ร้านทั้งหมด</p></div>
        <div class="express-filters">${searchFilter(ctx, 'ค้นหาร้านพาร์ทเนอร์', 'stores', 'ค้นหาชื่อร้านหรือจังหวัด')}${statusFilter([['active', 'เปิดใช้งานแล้ว'], ['pending', 'รอยืนยันชำระ']], 'สถานะร้าน', 'stores')}</div>
      </div>
      <div class="table-wrap"><table class="data-table express-table">
        <thead><tr><th>ร้านพาร์ทเนอร์</th><th>ผู้ติดต่อ</th><th>แพ็กเกจ</th><th>ค่าแพ็กเกจ</th><th>สถานะ</th><th></th></tr></thead>
        <tbody data-rows="stores">${storeRows(ctx, state)}</tbody>
      </table></div>
    </div>
  </section>`;
}

function referralBalance(state, storeId) {
  const rows = state.referrals || state.stores;
  const earned = rows.reduce((sum, row) => {
    if (!sameId(row.referrer_id, storeId) || row.status !== 'active') return sum;
    return sum + amount(row.referral_fee);
  }, 0);
  const paid = state.payouts.reduce((sum, payout) => sameId(payout.store_id, storeId) ? sum + amount(payout.amount) : sum, 0);
  return { earned, paid, payable: Math.max(0, earned - paid) };
}

function commissionCard(ctx, title, value, icon) {
  return `<div class="card express-summary-card"><span class="express-summary-icon">${ctx.icon(icon, 20)}</span>
    <div><p>${title}</p><strong>${ctx.money(value)}</strong></div></div>`;
}

function systemBalance(state, storeId) {
  const accrued = state.shipments.reduce((sum, row) => {
    return row.status !== 'cancelled' && sameId(row.store_id, storeId) ? sum + amount(row.system_fee) : sum;
  }, 0);
  const collected = (state.collections || []).reduce((sum, row) => {
    return sameId(row.store_id, storeId) ? sum + amount(row.amount) : sum;
  }, 0);
  return { accrued, collected, balance: accrued - collected };
}

function systemFeesView(ctx, state, stores) {
  const admin = stateIsAdmin(state);
  const rows = stores.filter((store) => store.status === 'active').map((store) => {
    const { accrued, collected, balance } = systemBalance(state, store.id);
    const outstanding = balance < 0 ? `<span class="express-pill express-pill-active">เครดิตร้าน ${ctx.money(-balance)}</span>` : `<strong>${ctx.money(balance)}</strong>`;
    const action = balance > 0 ? linkButton(ctx, 'บันทึกรับเงิน', `data-collect-store="${ctx.esc(store.id)}"`) : '—';
    return `<tr><td><strong>${ctx.esc(store.name)}</strong></td><td>${ctx.money(accrued)}</td><td>${ctx.money(collected)}</td><td>${outstanding}</td>
      ${admin ? `<td class="express-action-cell">${action}</td>` : ''}</tr>`;
  }).join('');
  return `<div class="card express-table-card">
    <div class="express-panel-header"><div><h2>ค่าระบบจากพัสดุ</h2><p>${admin ? 'ตรวจยอดค้างรับและบันทึกเงินที่ได้รับจากแต่ละร้าน' : 'ตรวจยอดค่าระบบของร้านและยอดที่สำนักงานใหญ่รับแล้ว'}</p></div></div>
    <div class="table-wrap"><table class="data-table express-table">
      <thead><tr><th>ร้านพาร์ทเนอร์</th><th>ค่าระบบสะสม</th><th>${admin ? 'รับแล้ว' : 'ชำระแล้ว'}</th><th>${admin ? 'ยอดค้างรับ' : 'ยอดค้างชำระ'}</th>${admin ? '<th></th>' : ''}</tr></thead>
      <tbody>${rows || emptyTable(ctx, admin ? 5 : 4, 'ยังไม่มีร้านที่เปิดใช้งาน')}</tbody>
    </table></div>
  </div>`;
}

function collectionsHistory(ctx, state) {
  const rows = sortNewest(state.collections || []).map((collection) => `<tr>
    <td>${ctx.esc(ctx.fmtDate(collection.created_at))}</td><td>${storeName(ctx, state, collection.store_id)}</td>
    <td>${ctx.esc(collection.reference)}</td><td><strong>${ctx.money(collection.amount)}</strong></td>
  </tr>`).join('');
  return `<div class="card express-table-card">
    <div class="express-panel-header"><div><h2>ประวัติรับค่าระบบ</h2><p>ยอดที่สำนักงานใหญ่บันทึกหลังรับชำระ</p></div></div>
    <div class="table-wrap"><table class="data-table express-table">
      <thead><tr><th>วันที่บันทึก</th><th>ร้านผู้ชำระ</th><th>เลขอ้างอิง</th><th>จำนวนรับ</th></tr></thead>
      <tbody>${rows || emptyTable(ctx, 4, 'ยังไม่มีประวัติรับค่าระบบ')}</tbody>
    </table></div>
  </div>`;
}

function commissionsView(ctx, state) {
  const admin = stateIsAdmin(state);
  const stores = admin ? state.stores : state.stores.filter((row) => sameId(row.id, state.user.store_id));
  const balances = stores.map((store) => ({ store, ...referralBalance(state, store.id) }));
  const totals = balances.reduce((sum, row) => ({ earned: sum.earned + row.earned, paid: sum.paid + row.paid, payable: sum.payable + row.payable }), { earned: 0, paid: 0, payable: 0 });
  const shipments = state.shipments.filter((shipment) => shipment.status !== 'cancelled');
  const shipTotal = shipments.reduce((sum, row) => sum + amount(admin ? row.system_fee : row.store_profit), 0);
  const unsettledRows = balances.filter((row) => row.earned > 0 || row.paid > 0).map(({ store, earned, paid, payable }) => `<tr>
    <td><strong>${ctx.esc(store.name)}</strong></td><td>${ctx.money(earned)}</td><td>${ctx.money(paid)}</td><td><strong>${ctx.money(payable)}</strong></td>
    ${admin ? `<td class="express-action-cell">${payable > 0 ? linkButton(ctx, 'บันทึกจ่าย', `data-payout-store="${ctx.esc(store.id)}"`) : '—'}</td>` : ''}
  </tr>`).join('');
  const payoutRows = sortNewest(state.payouts).map((payout) => `<tr>
    <td>${ctx.esc(ctx.fmtDate(payout.created_at))}</td><td>${storeName(ctx, state, payout.store_id)}</td>
    <td>${ctx.esc(payout.reference || '—')}</td><td><strong>${ctx.money(payout.amount)}</strong></td>
  </tr>`).join('');
  return `<section class="express-view">
    ${viewHeader('ค่าคอมมิชชัน', 'ตรวจยอดจากพัสดุ ค่าคอมแนะนำพาร์ทเนอร์ และประวัติการจ่าย')}
    <div class="express-summary-grid">
      ${commissionCard(ctx, admin ? 'ค่าระบบจากพัสดุ' : 'กำไรจากพัสดุ', shipTotal, 'box')}
      ${commissionCard(ctx, 'ค่าคอมแนะนำสะสม', totals.earned, 'users')}
      ${commissionCard(ctx, admin ? 'ยอดรอจ่าย' : 'ยอดรอรับ', totals.payable, 'clock')}
      ${commissionCard(ctx, admin ? 'จ่ายแล้ว' : 'รับแล้ว', totals.paid, 'wallet')}
    </div>
    ${systemFeesView(ctx, state, stores)}
    <div class="card express-table-card">
      <div class="express-panel-header"><div><h2>ยอดแนะนำพาร์ทเนอร์</h2><p>คำนวณจากค่าแพ็กเกจที่ยืนยันชำระแล้ว</p></div></div>
      <div class="table-wrap"><table class="data-table express-table">
        <thead><tr><th>ร้านผู้แนะนำ</th><th>ยอดสะสม</th><th>จ่ายแล้ว</th><th>ยอดคงเหลือ</th>${admin ? '<th></th>' : ''}</tr></thead>
        <tbody>${unsettledRows || emptyTable(ctx, admin ? 5 : 4, 'ยังไม่มียอดจากการแนะนำ')}</tbody>
      </table></div>
    </div>
    <div class="card express-table-card">
      <div class="express-panel-header"><div><h2>ประวัติจ่ายค่าคอมแนะนำ</h2><p>รายการที่บันทึกหลังโอนชำระภายนอกระบบ</p></div></div>
      <div class="table-wrap"><table class="data-table express-table">
        <thead><tr><th>วันที่บันทึก</th><th>ร้านผู้รับ</th><th>เลขอ้างอิง</th><th>จำนวนจ่าย</th></tr></thead>
        <tbody>${payoutRows || emptyTable(ctx, 4, 'ยังไม่มีประวัติการจ่าย')}</tbody>
      </table></div>
    </div>
    ${collectionsHistory(ctx, state)}
  </section>`;
}

function settingsView(ctx, state) {
  const { settings } = state;
  return `<section class="express-view">
    ${viewHeader('ตั้งค่าระบบ', 'กำหนดค่าระบบต่อพัสดุและค่าคอมมิชชันแนะนำร้าน')}
    <div class="card express-settings-card">
      <div class="express-panel-header"><span class="express-summary-icon">${ctx.icon('percent', 22)}</span><div><h2>อัตราค่าคอมมิชชัน</h2><p>อัตราที่บันทึกจะใช้กับรายการใหม่</p></div></div>
      <form class="express-fields" data-express-form="settings">
        <label class="field express-field">ค่าระบบต่อพัสดุ <small>คิดจากราคาที่เรียกเก็บหักต้นทุนขนส่ง เมื่อกำไรขั้นต้นเป็นบวก</small>
          <span class="express-input-unit"><input name="system_rate" type="number" min="0" max="100" step="0.01" value="${ctx.esc(settings.system_rate)}" required><span>%</span></span>
        </label>
        <label class="field express-field">ค่าคอมแนะนำพาร์ทเนอร์ <small>คิดจากค่าแพ็กเกจเมื่อยืนยันการชำระของร้านที่ได้รับการแนะนำ</small>
          <span class="express-input-unit"><input name="referral_rate" type="number" min="0" max="100" step="0.01" value="${ctx.esc(settings.referral_rate)}" required><span>%</span></span>
        </label>
        <div class="express-form-note">${ctx.icon('receipt', 18)}<span>ตัวอย่างเมื่อกำไรขั้นต้น ฿20.00 ค่าระบบ <strong data-example-system>${ctx.money(systemFee(2000, settings.system_rate))}</strong></span></div>
        <p class="express-form-error" role="alert" hidden></p>
        <div><button type="submit" class="btn btn-primary">${ctx.icon('check', 17)} บันทึกการตั้งค่า</button></div>
      </form>
    </div>
  </section>`;
}

export function renderView(route, ctx) {
  const state = ctx.getState();
  if (!state?.user) return '';
  if (route === 'shipments') return shipmentsView(ctx, state);
  if (route === 'commissions') return commissionsView(ctx, state);
  if (!stateIsAdmin(state)) return '';
  if (route === 'stores') return storesView(ctx, state);
  if (route === 'settings') return settingsView(ctx, state);
  return '';
}

function dialogBody(ctx, action, fields, submitLabel) {
  return `<form class="express-dialog-content express-fields" data-express-form="${action}">
      ${fields}<p class="express-form-error" role="alert" hidden></p>
      <footer class="express-dialog-footer">
        ${linkButton(ctx, 'ปิด', 'data-close-express')}
        <button type="submit" class="btn btn-primary">${submitLabel}</button>
      </footer>
  </form>`;
}

function openDialog(ctx, title, description, content) {
  const dialog = document.querySelector('#express-dialog');
  dialog.innerHTML = `<header class="express-dialog-header">
    <div><h2 id="express-dialog-title">${title}</h2>${description ? `<p>${description}</p>` : ''}</div>
    <button type="button" class="express-icon-button" data-close-express aria-label="ปิด">${ctx.icon('x', 21)}</button>
  </header>${content}`;
  if (!dialog.open) dialog.showModal();
}

function textField(label, name, extra = '') {
  return `<label class="field express-field">${label}<input name="${name}" ${extra}></label>`;
}

function bahtField(label, name, value = '') {
  return `<label class="field express-field">${label}
    <span class="express-input-unit"><input name="${name}" type="number" min="0" max="1000000" step="0.01" placeholder="0.00" value="${value}" required><span>บาท</span></span>
  </label>`;
}

function storeOptions(ctx, rows) {
  return rows.map((store) => `<option value="${ctx.esc(store.id)}">${ctx.esc(store.name)}</option>`).join('');
}

function newShipment(ctx, state) {
  const admin = stateIsAdmin(state);
  const activeStores = state.stores.filter((row) => row.status === 'active');
  if (admin && !activeStores.length) {
    openDialog(ctx, 'สร้างรายการพัสดุ', 'เปิดใช้งานร้านพาร์ทเนอร์ก่อนสร้างรายการแรก', `<div class="express-dialog-content express-dialog-footer">
      ${linkButton(ctx, 'จัดการร้านพาร์ทเนอร์', 'data-go-stores', 'arrowRight', 'primary')}</div>`);
    return;
  }
  const fields = `
    ${admin ? `<label class="field express-field">ร้านที่รับพัสดุ<select name="store_id" required><option value="">เลือกร้าน</option>${storeOptions(ctx, activeStores)}</select></label>` : ''}
    <div class="express-fields-grid">
      <label class="field express-field">บริษัทขนส่ง<select name="carrier" required><option value="">เลือกบริษัทขนส่ง</option>
        ${carrierOptions.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}
      </select></label>
      ${textField('เลขติดตามจากขนส่ง', 'tracking', 'required maxlength="80" placeholder="ระบุเลขบนใบปะหน้าพัสดุ"')}
      <div data-custom-carrier hidden>${textField('ชื่อบริษัทขนส่ง', 'custom_carrier', 'maxlength="80" disabled')}</div>
      ${textField('ชื่อผู้รับ', 'recipient', 'required maxlength="120" placeholder="ชื่อผู้รับพัสดุ"')}
      <label class="field express-field">น้ำหนักพัสดุ<span class="express-input-unit">
        <input name="weight_kg" type="number" min="0.001" max="100" step="0.001" placeholder="0.000" required><span>กก.</span></span></label>
      ${bahtField('ค่าบริการเรียกเก็บ', 'price')}
      ${bahtField('ต้นทุนขนส่ง', 'cost')}
    </div>
    <div class="express-form-note">${ctx.icon('wallet', 18)}<span>ค่าระบบ <strong data-estimate-fee>${ctx.money(0)}</strong> · กำไรของร้าน <strong data-estimate-profit>${ctx.money(0)}</strong></span></div>`;
  openDialog(ctx, 'สร้างรายการพัสดุ', 'บันทึกข้อมูลจากรายการที่รับหน้าร้าน', dialogBody(ctx, 'shipment', fields, 'บันทึกรายการ'));
}

function newStore(ctx, state) {
  const fields = `
    <div class="express-fields-grid">
      ${textField('ชื่อร้าน', 'name', 'required maxlength="120" placeholder="ชื่อร้านพาร์ทเนอร์"')}
      ${textField('จังหวัด', 'province', 'required maxlength="80" placeholder="เช่น กรุงเทพมหานคร"')}
      ${textField('ชื่อผู้ติดต่อ', 'owner', 'required maxlength="120"')}
      <label class="field express-field">ร้านผู้แนะนำ<select name="referrer_id"><option value="">ไม่มี</option>${storeOptions(ctx, state.stores.filter((row) => row.status === 'active'))}</select></label>
      ${textField('ชื่อบัญชีร้าน', 'username', 'required minlength="3" maxlength="40" autocomplete="off" placeholder="เช่น branch-bangkok"')}
      ${textField('รหัสผ่านบัญชีร้าน', 'password', 'required type="password" minlength="8" maxlength="128" autocomplete="new-password"')}
      <label class="field express-field">แพ็กเกจ<select name="package_id" required><option value="">เลือกแพ็กเกจ</option>
        ${state.packages.map((pkg) => `<option value="${ctx.esc(pkg.id)}" data-fee="${amount(pkg.fee)}">${ctx.esc(pkg.name)}</option>`).join('')}
      </select></label>
      ${bahtField('ค่าแพ็กเกจที่ตกลง', 'fee')}
    </div>
    <div class="express-form-note">${ctx.icon('shield', 18)}<span>บัญชีร้านเริ่มในสถานะรอยืนยันชำระ เปิดใช้งานได้จากรายละเอียดร้าน</span></div>`;
  openDialog(ctx, 'เพิ่มร้านพาร์ทเนอร์', 'สร้างบัญชีหน้าร้านและระบุแพ็กเกจที่ลูกค้าเลือก', dialogBody(ctx, 'store', fields, 'สร้างบัญชีร้าน'));
}

function definitionGrid(items) {
  return `<dl class="express-definition-grid">${items.map(([title, value]) => `<div><dt>${title}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
}

function shipmentDetails(ctx, state, row) {
  const options = nextShipmentStatuses[row.status] || [];
  const detail = definitionGrid([
    ['ร้านที่รับพัสดุ', storeName(ctx, state, row.store_id)],
    ['วันที่บันทึก', ctx.esc(ctx.fmtDate(row.created_at))],
    ['บริษัทขนส่ง', ctx.esc(carrierName(row.carrier))],
    ['ผู้รับ', ctx.esc(row.recipient)],
    ['น้ำหนัก', gramsToKg(row.weight) + ' กก.'],
    ['ค่าบริการ', ctx.money(row.price)],
    ['ต้นทุนขนส่ง', ctx.money(row.cost)],
    ['ค่าระบบ', ctx.money(row.system_fee)],
    ['กำไรของร้าน', ctx.money(row.store_profit)],
    ['สถานะ', ctx.badge(row.status)],
  ]);
  const print = linkButton(ctx, 'พิมพ์ใบรับฝาก', `data-print-shipment="${ctx.esc(row.id)}"`, 'printer');
  const content = options.length ? `<form class="express-dialog-content express-fields" data-express-form="status">
    <input type="hidden" name="id" value="${ctx.esc(row.id)}">${detail}
    <label class="field express-field">อัปเดตสถานะ<select name="status" required><option value="">เลือกสถานะใหม่</option>
      ${shipmentStatuses.filter(([status]) => options.includes(status)).map(([status, label]) => `<option value="${status}">${label}</option>`).join('')}
    </select></label>
    <p class="express-form-error" role="alert" hidden></p>
    <footer class="express-dialog-footer">${print}<button type="submit" class="btn btn-primary">บันทึกสถานะ</button></footer>
  </form>` : `<div class="express-dialog-content">${detail}<footer class="express-dialog-footer">${print}</footer></div>`;
  openDialog(ctx, 'รายละเอียดพัสดุ', ctx.esc(row.tracking || 'รอเลขติดตาม'), content);
}

function storeDetails(ctx, state, row) {
  const pkg = state.packages.find((pkg) => sameId(pkg.id, row.package_id));
  const detail = definitionGrid([
    ['จังหวัด', ctx.esc(row.province)],
    ['ผู้ติดต่อ', ctx.esc(row.owner)],
    ['ชื่อบัญชี', ctx.esc(row.username || '—')],
    ['แพ็กเกจ', ctx.esc(pkg?.name || '—')],
    ['ค่าแพ็กเกจ', ctx.money(row.fee)],
    ['ร้านผู้แนะนำ', row.referrer_id ? storeName(ctx, state, row.referrer_id) : '—'],
    ['ค่าคอมแนะนำ', ctx.money(row.referral_fee)],
    ['วันที่ยืนยันชำระ', row.paid_at ? ctx.esc(ctx.fmtDate(row.paid_at)) : '—'],
  ]);
  const active = row.status === 'active';
  const content = active ? `<div class="express-dialog-content">${detail}
    <footer class="express-dialog-footer">${linkButton(ctx, 'ปิด', 'data-close-express')}</footer></div>` :
    dialogBody(ctx, 'activate', `<input type="hidden" name="id" value="${ctx.esc(row.id)}">${detail}
      <label class="express-checkbox"><input type="checkbox" required> ตรวจสอบแล้วว่าได้รับชำระค่าแพ็กเกจ ${ctx.money(row.fee)}</label>`, 'ยืนยันชำระและเปิดร้าน');
  openDialog(ctx, ctx.esc(row.name), active ? 'เปิดใช้งานแล้ว' : 'รอยืนยันชำระ', content);
}

function payoutDialog(ctx, state, store) {
  const { payable } = referralBalance(state, store.id);
  const fields = `<input type="hidden" name="store_id" value="${ctx.esc(store.id)}">
    <input type="hidden" name="amount" value="${payable}">
    ${definitionGrid([['ร้านผู้รับ', ctx.esc(store.name)], ['ยอดที่บันทึกจ่าย', ctx.money(payable)]])}
    ${textField('เลขอ้างอิงการโอน', 'reference', 'required maxlength="120"')}
    <label class="express-checkbox"><input type="checkbox" required> โอนยอดนี้ให้ร้านเรียบร้อยแล้ว</label>`;
  openDialog(ctx, 'บันทึกจ่ายค่าคอมมิชชัน', 'บันทึกการจ่ายเงินที่ดำเนินการแล้ว', dialogBody(ctx, 'payout', fields, 'ยืนยันบันทึก'));
}

function collectionDialog(ctx, state, store) {
  const { balance } = systemBalance(state, store.id);
  if (balance <= 0) return;
  const upperLimit = decimalBaht(balance);
  const fields = `<input type="hidden" name="store_id" value="${ctx.esc(store.id)}">
    ${definitionGrid([['ร้านผู้ชำระ', ctx.esc(store.name)], ['ยอดค้างรับ', ctx.money(balance)]])}
    <label class="field express-field">ยอดที่ได้รับจริง
      <span class="express-input-unit"><input name="amount" type="number" min="0.01" max="${upperLimit}" step="0.01" value="${upperLimit}" required><span>บาท</span></span>
    </label>
    ${textField('เลขอ้างอิงการรับเงิน', 'reference', 'required maxlength="120"')}
    <label class="express-checkbox"><input type="checkbox" required> ตรวจสอบแล้วว่าได้รับเงินตามยอดนี้</label>`;
  openDialog(ctx, 'บันทึกรับค่าระบบ', 'ระบุยอดที่ได้รับจากร้าน จะบันทึกรับบางส่วนก็ได้', dialogBody(ctx, 'collection', fields, 'ยืนยันบันทึก'));
}

function printReceipt(ctx, state, row) {
  let receipt = document.querySelector('#express-print');
  if (!receipt) {
    receipt = document.createElement('section');
    receipt.id = 'express-print';
    document.body.append(receipt);
  }
  receipt.innerHTML = `<header><h1>ใบรับฝากพัสดุจากร้าน</h1><p>chaylueklab EXPRESS · ${storeName(ctx, state, row.store_id)}</p></header>
    ${definitionGrid([
      ['เลขรายการ', ctx.esc(row.id)],
      ['วันที่รับฝาก', ctx.esc(ctx.fmtDate(row.created_at))],
      ['ผู้รับ', ctx.esc(row.recipient)],
      ['บริษัทขนส่ง', ctx.esc(carrierName(row.carrier))],
      ['เลขติดตามจากขนส่ง', ctx.esc(row.tracking || '—')],
      ['น้ำหนัก', gramsToKg(row.weight) + ' กก.'],
      ['ค่าบริการ', ctx.money(row.price)],
    ])}
    <p>สำหรับอ้างอิงการรับพัสดุ ณ จุดบริการ</p>`;
  document.body.classList.add('express-printing');
  window.addEventListener('afterprint', () => {
    document.body.classList.remove('express-printing');
    receipt.remove();
  }, { once: true });
  window.print();
}

function updateTable(ctx, name) {
  const state = ctx.getState();
  const target = document.querySelector(`[data-rows="${name}"]`);
  if (!target) return;
  const filter = {
    query: document.querySelector(`[data-search-${name}]`).value,
    status: document.querySelector(`[data-filter-${name}]`).value,
  };
  const rows = name === 'shipments' ? shipmentRows : storeRows;
  target.innerHTML = rows(ctx, state, filter);
}

const mutations = {
  shipment(data, state) {
    const storeId = data.store_id || state.user.store_id;
    const carrier = data.carrier === 'อื่น ๆ' ? data.custom_carrier.trim() : data.carrier;
    return ['/api/shipments', 'POST', { store_id: storeId, carrier, tracking: data.tracking.trim(),
      recipient: data.recipient.trim(), weight: Math.round(amount(data.weight_kg) * 1000), price: satang(data.price), cost: satang(data.cost) }, 'บันทึกรายการพัสดุแล้ว'];
  },
  status(data) {
    return [`/api/shipments/${encodeURIComponent(data.id)}`, 'PATCH', { status: data.status }, 'บันทึกสถานะพัสดุแล้ว'];
  },
  store(data) {
    return ['/api/stores', 'POST', { ...data, referrer_id: data.referrer_id || null, fee: satang(data.fee) }, 'เพิ่มร้านพาร์ทเนอร์แล้ว'];
  },
  activate(data) {
    return [`/api/stores/${encodeURIComponent(data.id)}`, 'PATCH', { status: 'active' }, 'เปิดใช้งานบัญชีร้านแล้ว'];
  },
  payout(data) {
    return ['/api/payouts', 'POST', { store_id: data.store_id, amount: amount(data.amount), reference: data.reference.trim() }, 'บันทึกจ่ายค่าคอมมิชชันแล้ว'];
  },
  collection(data) {
    return ['/api/collections', 'POST', { store_id: data.store_id, amount: satang(data.amount), reference: data.reference.trim() }, 'บันทึกรับค่าระบบแล้ว'];
  },
  settings(data) {
    return ['/api/settings', 'PUT', { system_rate: amount(data.system_rate), referral_rate: amount(data.referral_rate) }, 'บันทึกการตั้งค่าแล้ว'];
  },
};

export function wireViews(ctx) {
  if (document.querySelector('#express-dialog')) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'express-dialog';
  dialog.className = 'express-dialog';
  dialog.setAttribute('aria-labelledby', 'express-dialog-title');
  document.body.append(dialog);

  document.addEventListener('click', (event) => {
    const target = event.target.closest('[data-close-express], [data-go-stores], [data-open], [data-shipment-id], [data-store-id], [data-payout-store], [data-collect-store], [data-print-shipment]');
    if (!target) return;
    if (target.hasAttribute('data-close-express')) dialog.close();
    const state = ctx.getState();
    if (!state?.user) return;
    if (target.hasAttribute('data-go-stores')) {
      dialog.close();
      ctx.go('stores');
    }
    if (target.dataset.open === 'shipment') newShipment(ctx, state);
    if (target.dataset.open === 'store' && stateIsAdmin(state)) newStore(ctx, state);
    if (target.dataset.shipmentId) {
      const row = state.shipments.find((row) => sameId(row.id, target.dataset.shipmentId));
      if (row) shipmentDetails(ctx, state, row);
    }
    if (target.dataset.printShipment) {
      const row = state.shipments.find((row) => sameId(row.id, target.dataset.printShipment));
      if (row) printReceipt(ctx, state, row);
    }
    if (target.dataset.storeId && stateIsAdmin(state)) {
      const row = state.stores.find((row) => sameId(row.id, target.dataset.storeId));
      if (row) storeDetails(ctx, state, row);
    }
    if (target.dataset.payoutStore && stateIsAdmin(state)) {
      const row = state.stores.find((row) => sameId(row.id, target.dataset.payoutStore));
      if (row) payoutDialog(ctx, state, row);
    }
    if (target.dataset.collectStore && stateIsAdmin(state)) {
      const row = state.stores.find((row) => sameId(row.id, target.dataset.collectStore));
      if (row) collectionDialog(ctx, state, row);
    }
  });

  document.addEventListener('input', (event) => {
    const input = event.target;
    if (input.matches('[data-search-shipments]')) updateTable(ctx, 'shipments');
    if (input.matches('[data-search-stores]')) updateTable(ctx, 'stores');
    const form = input.closest('[data-express-form]');
    if (form?.dataset.expressForm === 'shipment' && ['price', 'cost'].includes(input.name)) {
      const margin = satang(form.elements.price.value) - satang(form.elements.cost.value);
      const fee = systemFee(margin, ctx.getState().settings.system_rate);
      form.querySelector('[data-estimate-fee]').textContent = ctx.money(fee);
      form.querySelector('[data-estimate-profit]').textContent = ctx.money(margin - fee);
    }
    if (form?.dataset.expressForm === 'settings' && input.name === 'system_rate') {
      form.querySelector('[data-example-system]').textContent = ctx.money(systemFee(2000, input.value));
    }
  });

  document.addEventListener('change', (event) => {
    const input = event.target;
    if (input.matches('[data-filter-shipments]')) updateTable(ctx, 'shipments');
    if (input.matches('[data-filter-stores]')) updateTable(ctx, 'stores');
    if (input.matches('#express-dialog [name="package_id"]')) {
      const option = input.selectedOptions[0];
      input.form.elements.fee.value = amount(option?.dataset.fee) > 0 ? decimalBaht(option.dataset.fee) : '';
    }
    if (input.matches('#express-dialog [name="carrier"]')) {
      const wrapper = input.form.querySelector('[data-custom-carrier]');
      const customCarrier = input.form.elements.custom_carrier;
      const isCustom = input.value === 'อื่น ๆ';
      wrapper.hidden = !isCustom;
      customCarrier.disabled = !isCustom;
      customCarrier.required = isCustom;
    }
  });

  document.addEventListener('submit', async (event) => {
    const form = event.target;
    const mutate = mutations[form.dataset.expressForm];
    if (!mutate) return;
    event.preventDefault();
    const button = form.querySelector('[type="submit"]');
    const error = form.querySelector('.express-form-error');
    if (button.disabled) return;
    button.disabled = true;
    error.hidden = true;
    try {
      const data = Object.fromEntries(new FormData(form));
      const [path, method, body, message] = mutate(data, ctx.getState());
      await ctx.api(path, { method, body });
      if (dialog.contains(form)) dialog.close();
      try {
        await ctx.refresh();
        ctx.toast(message);
      } catch {
        ctx.toast(`${message} โหลดข้อมูลล่าสุดไม่ได้`);
      }
    } catch (failure) {
      if (!ctx.getState()?.user && dialog.open) dialog.close();
      const message = failure.message || 'ทำรายการไม่สำเร็จ ลองอีกครั้ง';
      if (form.isConnected && (!dialog.contains(form) || dialog.open)) {
        error.textContent = message;
        error.hidden = false;
      } else {
        ctx.toast(message);
      }
    } finally {
      button.disabled = false;
    }
  });
}
