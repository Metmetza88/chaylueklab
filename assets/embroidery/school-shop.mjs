import { zipSync, strToU8 } from "./vendor/fflate.mjs";
import { COMMAND } from "./core.mjs";
import { readRosterPdf, recognizeRoster } from "./roster-ocr.mjs";
import {
  csvCell,
  emptyRow,
  fileStem,
  fullName,
  parseRosterText,
  parseXlsx,
  rosterIssues,
  thaiMarksInvalid,
} from "./roster.mjs";

const templateKey = "woramet-embroidery-schools-v1";
const orderKey = "woramet-embroidery-orders-v1";
const statuses = ["รอปัก", "กำลังปัก", "ปักเสร็จ", "ส่งมอบ"];
const labels = {
  name: "ชื่อเต็ม",
  title: "คำนำหน้า",
  first: "ชื่อ",
  last: "นามสกุล",
  code: "รหัสนักเรียน",
  school: "โรงเรียน",
  grade: "ชั้น",
  room: "ห้อง",
};
const rosterFields = Object.keys(labels);
const maxFileSize = 5_000_000;
const fonts = {
  sans: ["NotoSansThai-Bold.ttf", "WorametLatinSans.woff"],
  serif: ["NotoSerifThai-Bold.ttf", "WorametLatinSerif.woff"],
};
const loadedFonts = new Map();

function fontName(key) {
  if (!loadedFonts.has(key)) {
    const names = ["Woramet Thai " + key, "Woramet Latin " + key];
    const faces = fonts[key].map((file, index) => {
      const source = new URL("./vendor/" + file, import.meta.url);
      return new FontFace(names[index], 'url("' + source.href + '")').load();
    });
    loadedFonts.set(
      key,
      Promise.all(faces)
        .then((fonts) => {
          fonts.forEach((font) => document.fonts.add(font));
          return names.map((name) => '"' + name + '"').join(", ");
        })
        .catch((error) => {
          loadedFonts.delete(key);
          throw error;
        }),
    );
  }
  return loadedFonts.get(key);
}

function newCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function bounds(text, context) {
  const metrics = context.measureText(text);
  return {
    width:
      Math.max(metrics.width, metrics.actualBoundingBoxRight) +
      Math.max(0, metrics.actualBoundingBoxLeft),
    height: metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent,
    ascent: metrics.actualBoundingBoxAscent,
  };
}

async function renderLettering(lines, settings) {
  if (
    !lines.length ||
    lines.length > 4 ||
    lines.some(
      (line) =>
        line.length > 110 ||
        thaiMarksInvalid(line) ||
        /[\x00-\x1f<>\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(line),
    )
  )
    throw new Error("ตรวจความยาวข้อความ สระ และวรรณยุกต์ ก่อนสร้างลาย");

  // Shape a whole Thai line with the bundled font, preserving marks and kerning.
  const pixelsPerMm = 16;
  const [width, height] = [settings.width, settings.height];
  const padding = 0.5;
  const canvas = newCanvas(
    Math.round((width + padding * 2) * pixelsPerMm),
    Math.round((height + padding * 2) * pixelsPerMm),
  );
  const context = canvas.getContext("2d");
  const name = await fontName(settings.font);
  context.font = "160px " + name;
  context.textAlign = "center";
  const spacing = settings.spacing * pixelsPerMm;
  if (spacing && !("letterSpacing" in context))
    throw new Error(
      "เบราว์เซอร์นี้ยังปรับระยะห่างตัวอักษรไม่ได้ ใช้ระยะ 0 มม. หรืออัปเดตเบราว์เซอร์",
    );
  if ("letterSpacing" in context) context.letterSpacing = "0px";
  const dotSize = 1.1;
  const dotSpace = settings.dots ? 2.7 : 0;
  const textWidth =
    settings.dotSide === "right" ? width - dotSpace * settings.dots : width;
  const textHeight = settings.dotSide === "below" ? height - dotSpace : height;
  if (textWidth < 4 || textHeight < 2)
    throw new Error("พื้นที่ข้อความเล็กเกินไปเมื่อรวมจุด");
  const rowHeight = (textHeight * pixelsPerMm) / lines.length;
  const limit = textWidth * pixelsPerMm;
  const shapes = lines.map((line) => bounds(line, context));
  const widest = Math.max(...shapes.map((shape) => shape.width));
  const tallest = Math.max(...shapes.map((shape) => shape.height));
  if (!widest || !tallest) throw new Error("ไม่พบตัวอักษรที่สร้างลายได้");
  const slots = lines.map((line) =>
    Math.max(
      0,
      [...new Intl.Segmenter("th", { granularity: "grapheme" }).segment(line)]
        .length - 1,
    ),
  );
  const xScale = Math.min(
    ...shapes.map(
      (shape, index) => (limit - slots[index] * spacing) / shape.width,
    ),
  );
  if (xScale <= 0) throw new Error("ระยะห่างตัวอักษรกว้างกว่าพื้นที่ลาย");
  const yScale = (rowHeight * 0.91) / tallest;
  if ("letterSpacing" in context)
    context.letterSpacing = spacing / xScale + "px";
  const top = padding * pixelsPerMm;
  const center = top + limit / 2;
  context.fillStyle = "#141414";
  lines.forEach((line, index) => {
    const shape = shapes[index];
    const baseline =
      top +
      index * rowHeight +
      (rowHeight - shape.height * yScale) / 2 +
      shape.ascent * yScale;
    context.save();
    context.translate(center, baseline);
    context.scale(xScale, yScale);
    context.fillText(line, 0, 0, limit / xScale);
    context.restore();
  });
  for (let index = 0; index < settings.dots; index++) {
    const x =
      settings.dotSide === "right"
        ? padding + textWidth + 1.35 + index * dotSpace
        : padding + width / 2 + (index - (settings.dots - 1) / 2) * 1.8;
    const y =
      padding +
      (settings.dotSide === "right" ? height / 2 : height - dotSize / 2 - 0.4);
    context.beginPath();
    context.arc(
      x * pixelsPerMm,
      y * pixelsPerMm,
      (dotSize * pixelsPerMm) / 2,
      0,
      2 * Math.PI,
    );
    context.fill();
  }
  return {
    image_base64: canvas.toDataURL("image/png").split(",")[1],
    width_mm: width + padding * 2,
  };
}

async function api(payload) {
  const response = await fetch(
    new URL("../../api/embroidery", import.meta.url),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(45_000),
    },
  );
  const result = await response.json().catch(() => {
    throw new Error("API ลายปักไม่พร้อม");
  });
  if (!response.ok) throw new Error(result.error || "สร้างลายปักไม่ได้");
  return result;
}

async function stitch(lines, settings) {
  const image = await renderLettering(lines, settings);
  return api({
    ...image,
    action: "lettering",
    format: settings.format === "png" ? "dst" : settings.format,
    stitch_type: settings.stitch,
    density: settings.density,
    angle: settings.angle,
    color: settings.color,
    hoop_width: settings.hoopWidth,
    hoop_height: settings.hoopHeight,
  });
}

function drawStitches(canvas, result) {
  const [left, top, right, bottom] = result.metrics.bounds;
  const scale = 10;
  canvas.width = Math.ceil((right - left + 4) * scale);
  canvas.height = Math.ceil((bottom - top + 4) * scale);
  const context = canvas.getContext("2d");
  context.fillStyle = "#faf7ef";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.scale(scale, scale);
  context.translate(2 - left, 2 - top);
  context.lineWidth = 0.16;
  let previous = [0, 0];
  for (const [x, y, command, color] of result.commands) {
    if (command === COMMAND.STITCH) {
      context.strokeStyle = result.thread_sequence[color].color;
      context.beginPath();
      context.moveTo(...previous);
      context.lineTo(x, y);
      context.stroke();
    }
    previous = [x, y];
  }
}

function localList(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
}

function saveList(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function download(blob, name) {
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(blob);
  anchor.download = name;
  anchor.hidden = true;
  document.body.append(anchor);
  anchor.click();
  const url = anchor.href;
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function resultBytes(result, format) {
  if (format !== "png")
    return Uint8Array.from(atob(result.file_base64), (char) =>
      char.charCodeAt(0),
    );
  const canvas = newCanvas(1, 1);
  drawStitches(canvas, result);
  const blob = await new Promise((resolve, reject) =>
    canvas.toBlob((value) =>
      value ? resolve(value) : reject(new Error("บันทึก PNG ไม่สำเร็จ")),
    ),
  );
  return new Uint8Array(await blob.arrayBuffer());
}

const markup =
  '<div class="modal-header"><h2 id="shop-title">งานปักชื่อและออเดอร์</h2><button id="shop-close" type="button" aria-label="ปิด">×</button></div>' +
  '<div class="shop-body"><nav class="shop-tabs" aria-label="งานร้านปัก">' +
  '<button data-shop-tab="quick">ปักชื่อคนเดียว</button><button data-shop-tab="roster">นำเข้า Excel</button>' +
  '<details id="shop-menu"><summary>งานอื่น</summary><div class="shop-controls"><button data-shop-tab="orders">ออเดอร์</button><button data-shop-tab="dashboard">ภาพรวม</button><button data-shop-tab="machine">ตั้งค่าเครื่องปัก</button></div></details></nav>' +
  `<section data-shop-panel="quick">
    <div class="shop-quick">
      <div class="shop-quick-input">
        <label for="shop-name">ชื่อหรือข้อความปัก</label>
        <textarea id="shop-name" rows="2" maxlength="220" spellcheck="false" placeholder="เช่น สมใจ ใจดี" aria-describedby="shop-name-help"></textarea>
        <p id="shop-name-help">สูงสุด 3 บรรทัด · ส่งเป็นภาพเพื่อคำนวณฝีเข็ม</p>
        <label for="shop-template">แม่แบบโรงเรียน <span>(ถ้ามี)</span></label>
        <select id="shop-template"></select>
        <button id="shop-preview" class="primary">ดูตัวอย่าง</button>
      </div>
      <div class="shop-result" id="shop-result">
        <h3>ตัวอย่างฝีเข็ม</h3>
        <div class="shop-preview-stage">
          <p id="shop-preview-empty">กดดูตัวอย่างเพื่อแสดงลายปัก</p>
          <canvas id="shop-canvas" aria-label="ตัวอย่างจากฝีเข็มที่เข้ารหัสแล้ว" hidden></canvas>
        </div>
        <p id="shop-metrics"></p>
        <div id="shop-preview-feedback"></div>
        <div class="shop-controls">
          <button id="shop-export" class="primary" disabled>ดาวน์โหลด DST</button>
          <button id="shop-edit" disabled hidden>เปิดในตัวแก้ไขลายปัก</button>
        </div>
      </div>
    </div>
    <details class="shop-options" id="shop-options">
      <summary><span>ปรับขนาด สี และฝีเข็ม</span><span id="shop-setting-summary"></span></summary>
      <div class="shop-grid">
        <label>กว้าง (มม.)<input id="shop-width" type="number" min="10" max="119" step=".1" value="68"></label>
        <label>สูง (มม.)<input id="shop-height" type="number" min="3" max="119" step=".1" value="12"></label>
        <label>สีด้าย<input id="shop-color" type="color" value="#183b39"></label>
        <label>รูปแบบไฟล์<select id="shop-format"><option value="dst">DST · Tajima</option><option value="pes">PES</option><option value="jef">JEF</option><option value="png">PNG Preview</option></select></label>
        <label>แบบตัวอักษร<select id="shop-font"><option value="sans">Noto Sans Thai</option><option value="serif">Noto Serif Thai</option></select></label>
        <label>ระยะตัวอักษร (มม.)<input id="shop-spacing" type="number" min="0" max="4" step=".1" value="0"></label>
        <label>จำนวนจุด<input id="shop-dots" type="number" min="0" max="8" value="1"></label>
        <label>ตำแหน่งจุด<select id="shop-dot-side"><option value="right">ท้ายข้อความ</option><option value="below">ใต้ข้อความ</option></select></label>
        <label>แนวฝีเข็ม<select id="shop-stitch"><option value="tatami">Fill / Tatami</option><option value="running">Running</option></select></label>
        <label>ระยะห่างแถว (มม.)<input id="shop-density" type="number" min=".3" max="1.2" step=".05" value=".45"></label>
        <label>องศาฝีเข็ม<input id="shop-angle" type="number" min="-180" max="180" step="1" value="30"></label>
      </div>
    </details>
    <details class="shop-options">
      <summary><span>ตั้งค่าแม่แบบโรงเรียน</span></summary>
      <div class="shop-grid">
        <label>โรงเรียน<input id="shop-school" maxlength="80"></label>
        <label>ตัวย่อโรงเรียน<input id="shop-abbreviation" maxlength="32"></label>
        <label>ตำแหน่งบนเสื้อ<input id="shop-position" maxlength="60" placeholder="เช่น อกซ้าย"></label>
      </div>
      <div class="shop-controls"><button id="shop-save-template">บันทึกแม่แบบ</button></div>
      <p id="shop-template-status" role="status"></p>
    </details>
  </section>` +
  '<section data-shop-panel="roster" hidden>' +
  '<label class="shop-file-field">เลือกไฟล์รายชื่อ<input id="shop-upload" type="file" accept=".xlsx,.csv,.txt,.pdf,image/jpeg,image/png"></label>' +
  '<p>ใช้ชีตแรกของ Excel หรือเลือก CSV, TXT, PDF และรูปถ่าย</p>' +
  '<details class="shop-options" id="shop-text-options"><summary>วางหรือแก้ข้อความรายชื่อ</summary>' +
  '<label>หรือวางรายชื่อ<textarea id="shop-paste" rows="4" spellcheck="false"></textarea></label>' +
  '<div class="shop-controls"><button id="shop-import">อ่านรายชื่อที่วาง</button></div></details>' +
  '<div class="shop-controls"><button id="shop-add-row">เพิ่มรายชื่อ</button><button id="shop-select" disabled>สลับเลือกทั้งหมด</button><button id="shop-details" aria-expanded="false" hidden>แสดงข้อมูลทั้งหมด</button></div>' +
  '<div class="shop-table"><table><thead><tr><th>เลือก</th><th>ตรวจสอบ</th>' +
  rosterFields.map((field) => '<th data-field="' + field + '">' + labels[field] + "</th>").join("") +
  '</tr></thead><tbody id="shop-rows"></tbody></table></div>' +
  '<div class="shop-controls"><button id="shop-batch" class="primary" disabled>สร้างไฟล์ปัก</button><button id="shop-zip" disabled>ดาวน์โหลด ZIP</button></div><button id="shop-batch-settings">ตั้งค่าลายก่อนสร้างไฟล์</button></section>' +
  '<section data-shop-panel="orders" hidden><div class="shop-grid">' +
  '<label>โรงเรียน<input id="shop-order-school" maxlength="80"></label><label>ชั้น / ห้อง<input id="shop-order-room" maxlength="50"></label>' +
  '<label>จำนวนเสื้อ<input id="shop-order-count" type="number" min="1" max="10000" value="1"></label>' +
  '<label>ราคาต่อเสื้อ (บาท)<input id="shop-order-price" type="number" min="0" max="100000" step=".01" value="0"></label></div>' +
  '<div class="shop-controls"><button id="shop-order-save" class="primary">สร้างออเดอร์</button><button id="shop-order-print">พิมพ์ใบรายการ</button></div>' +
  '<p>จัดเก็บออเดอร์ในเบราว์เซอร์เครื่องนี้</p><div class="shop-grid shop-order-filter"><label>กรองโรงเรียน<select id="shop-filter-school"></select></label><label>กรองชั้น / ห้อง<select id="shop-filter-room"></select></label></div><div id="shop-orders"></div></section>' +
  '<section data-shop-panel="dashboard" hidden><h3>ภาพรวมออเดอร์ในเครื่องนี้</h3><ul id="shop-overview"></ul></section>' +
  '<section data-shop-panel="machine" hidden><div class="shop-grid"><label>สะดึงกว้าง (มม.)<input id="shop-hoop-width" type="number" min="10" max="300" value="100"></label>' +
  '<label>สะดึงสูง (มม.)<input id="shop-hoop-height" type="number" min="10" max="300" value="100"></label></div>' +
  '<p>ตรวจพิกัดฝีเข็มให้อยู่ในขนาดสะดึงที่ระบุ</p></section><p id="shop-status" role="status" aria-live="polite"></p></div>';

export function initSchoolShop(openDesign) {
  const shop = document.createElement("dialog");
  shop.id = "school-shop";
  shop.setAttribute("aria-labelledby", "shop-title");
  shop.innerHTML = markup;
  document.body.append(shop);
  const $ = (id) => shop.querySelector("#shop-" + id);
  const quickPanel = shop.querySelector('[data-shop-panel="quick"]');
  const val = (id) => $(id).value.trim();
  const number = (id) => {
    const field = $(id);
    if (!field.value || !field.checkValidity())
      throw new Error("ตรวจค่า " + field.labels[0].textContent);
    return field.valueAsNumber;
  };
  const status = (message) => {
    $("status").textContent = message;
  };
  const run = (fn, report = status) => async () => {
    try {
      await fn();
    } catch (err) {
      report(err.message);
    }
  };
  const changeTab = (name) => {
    for (const panel of shop.querySelectorAll("[data-shop-panel]"))
      panel.hidden = panel.dataset.shopPanel !== name;
    for (const button of shop.querySelectorAll("[data-shop-tab]"))
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.shopTab === name),
      );
    status("");
    if (name === "quick") $("preview-feedback").append($("status"));
    else shop.querySelector(".shop-body").append($("status"));
    shop.scrollTop = 0;
  };
  const templateFields = [
    "abbreviation",
    "position",
    "dots",
    "dot-side",
    "font",
    "width",
    "height",
    "spacing",
    "color",
    "stitch",
    "density",
    "angle",
  ];
  const getSettings = () => ({
    width: number("width"),
    height: number("height"),
    spacing: number("spacing"),
    dots: number("dots"),
    dotSide: val("dot-side"),
    font: val("font"),
    color: val("color"),
    density: number("density"),
    angle: number("angle"),
    stitch: val("stitch"),
    format: val("format"),
    hoopWidth: number("hoop-width"),
    hoopHeight: number("hoop-height"),
  });
  const textLines = (name, abbreviation) =>
    [abbreviation, ...name.split(/\r?\n/).map((line) => line.trim())].filter(
      Boolean,
    );
  const updateQuickSummary = () => {
    const format = val("format").toUpperCase();
    const dimensions = val("width") && val("height")
      ? val("width") + " × " + val("height") + " มม. · "
      : "";
    $("setting-summary").textContent = dimensions + format;
    $("export").textContent = "ดาวน์โหลด " + format;
  };
  let rows = [],
    selected = [],
    result = null,
    singleFile = null,
    batchFile = null,
    busy = false;
  const noFile = () => {
    singleFile = null;
    $("export").disabled = true;
    $("edit").disabled = true;
    $("edit").hidden = true;
    $("canvas").hidden = true;
    $("preview-empty").hidden = false;
    $("metrics").textContent = "";
  };
  const noBatch = () => {
    batchFile = null;
    $("zip").disabled = true;
    $("batch").disabled = !selected.some(Boolean);
  };
  const updateTemplates = () => {
    const select = $("template");
    const current = select.value;
    const templates = localList(templateKey);
    select.replaceChildren(
      new Option(
        templates.length ? "เลือกแม่แบบ" : "ยังไม่มีแม่แบบในเครื่องนี้",
        "",
      ),
      ...templates.map(({ school }) => new Option(school, school)),
    );
    select.disabled = templates.length === 0;
    if (templates.some(({ school }) => school === current)) select.value = current;
  };
  const updateRoster = () => {
    const issues = rosterIssues(rows);
    for (const [index, tr] of [...$("rows").children].entries())
      tr.cells[1].textContent = issues[index].join(" · ") || "พร้อม";
  };
  const renderRoster = () => {
    $("rows").replaceChildren();
    rows.forEach((row, index) => {
      const tr = $("rows").insertRow();
      const choose = document.createElement("input");
      choose.type = "checkbox";
      choose.checked = selected[index];
      choose.setAttribute("aria-label", "เลือกรายชื่อ " + (index + 1));
      choose.onchange = () => {
        selected[index] = choose.checked;
        noBatch();
      };
      tr.insertCell().append(choose);
      tr.insertCell();
      for (const field of rosterFields) {
        const editor = document.createElement("input");
        editor.value = row[field];
        editor.spellcheck = false;
        editor.maxLength = 110;
        editor.setAttribute("aria-label", labels[field] + " " + (index + 1));
        editor.oninput = () => {
          row[field] = editor.value;
          noBatch();
          updateRoster();
        };
        const cell = tr.insertCell();
        cell.dataset.field = field;
        cell.dataset.label = labels[field];
        cell.append(editor);
      }
    });
    updateRoster();
    $("details").hidden = rows.length === 0;
    $("select").disabled = rows.length === 0;
    noBatch();
  };
  const loadRows = (items) => {
    if (!items.length) throw new Error("ไม่พบรายชื่อในไฟล์");
    rows = items;
    selected = rows.map(() => true);
    renderRoster();
    status(
      "นำเข้า " + rows.length + " รายชื่อ ตรวจชื่อซ้ำและเลือกแถวก่อนสร้างงาน",
    );
  };
  const money = (value) =>
    new Intl.NumberFormat("th-TH", {
      style: "currency",
      currency: "THB",
    }).format(value / 100);
  const updateOrders = () => {
    const orders = localList(orderKey);
    const filter = (id, values, label) => {
      const current = val(id);
      const options = [...new Set(values.filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, "th"),
      );
      $(id).replaceChildren(
        new Option(label, ""),
        ...options.map((value) => new Option(value, value)),
      );
      $(id).value = options.includes(current) ? current : "";
      return $(id).value;
    };
    const school = filter(
      "filter-school",
      orders.map((order) => order.school),
      "ทุกโรงเรียน",
    );
    const visible = school
      ? orders.filter((order) => order.school === school)
      : orders;
    const room = filter(
      "filter-room",
      visible.map((order) => order.room),
      "ทุกชั้น / ห้อง",
    );
    $("overview").replaceChildren(
      ...statuses.map((label, index) => {
        const item = document.createElement("li");
        item.textContent =
          label +
          " · " +
          orders.filter((order) => order.stage === index).length +
          " ออเดอร์";
        return item;
      }),
    );
    $("orders").replaceChildren();
    for (const order of visible.filter(
      (entry) => !room || entry.room === room,
    )) {
      const item = document.createElement("article");
      const text = document.createElement("p");
      text.textContent = [
        order.school,
        order.room,
        order.count + " ตัว",
        money(order.count * order.price),
        statuses[order.stage],
      ]
        .filter(Boolean)
        .join(" · ");
      const change = document.createElement("select");
      change.setAttribute("aria-label", "สถานะออเดอร์");
      statuses.forEach((label, index) =>
        change.add(
          new Option(label, String(index), false, index === order.stage),
        ),
      );
      change.onchange = run(() => {
        saveList(
          orderKey,
          localList(orderKey).map((entry) =>
            entry.id === order.id ? { ...entry, stage: +change.value } : entry,
          ),
        );
        updateOrders();
      });
      item.append(text, change);
      $("orders").append(item);
    }
  };
  $("filter-school").onchange = updateOrders;
  $("filter-room").onchange = updateOrders;
  for (const button of shop.querySelectorAll("[data-shop-tab]"))
    button.onclick = () => changeTab(button.dataset.shopTab);
  const openShop = (tab) => {
    updateTemplates();
    updateQuickSummary();
    updateOrders();
    $("menu").open = false;
    changeTab(tab);
    shop.showModal();
  };
  document.getElementById("open-school-shop").onclick = () => openShop("quick");
  document.getElementById("open-school-roster").onclick = () => openShop("roster");
  $("details").onclick = () => {
    const expanded = $("details").getAttribute("aria-expanded") === "true";
    $("details").setAttribute("aria-expanded", String(!expanded));
    $("details").textContent = expanded ? "แสดงข้อมูลทั้งหมด" : "ย่อข้อมูล";
    $("rows").closest(".shop-table").classList.toggle("show-all", !expanded);
  };
  $("batch-settings").onclick = () => {
    changeTab("quick");
    $("options").open = true;
    $("options").querySelector("summary").focus();
  };
  $("close").onclick = () => shop.close();
  const templateStatus = (message) => {
    $("template-status").textContent = message;
  };
  $("save-template").onclick = run(() => {
    const school = val("school");
    if (!school) throw new Error("กรอกชื่อโรงเรียนก่อนบันทึกแม่แบบ");
    getSettings();
    const settings = Object.fromEntries(
      templateFields.map((field) => [field, val(field)]),
    );
    saveList(templateKey, [
      ...localList(templateKey).filter(
        (template) => template.school !== school,
      ),
      { school, settings },
    ]);
    updateTemplates();
    $("template").value = school;
    templateStatus("บันทึกแม่แบบบนเครื่องแล้ว");
  }, templateStatus);
  $("template").onchange = run(() => {
    const template = localList(templateKey).find(
      (entry) => entry.school === val("template"),
    );
    if (!template) return;
    $("school").value = template.school;
    for (const field of templateFields)
      $(field).value = template.settings[field];
    noFile();
    noBatch();
    updateQuickSummary();
  });
  for (const field of shop.querySelectorAll(
    '[data-shop-panel="quick"] input, [data-shop-panel="quick"] select, [data-shop-panel="machine"] input, #shop-name',
  )) {
    field.addEventListener("input", () => {
      noFile();
      noBatch();
      if (!busy && !quickPanel.hidden) status("");
    });
  }
  for (const field of ["width", "height", "format"])
    $(field).addEventListener("input", updateQuickSummary);

  $("preview").onclick = run(async () => {
    if (busy) return;
    const lines = textLines(val("name"), val("abbreviation"));
    if (!lines.length) {
      $("name").focus();
      throw new Error("กรอกชื่อหรือข้อความที่ต้องการปัก");
    }
    const settings = getSettings();
    busy = true;
    $("preview").disabled = true;
    $("preview").textContent = "กำลังสร้างตัวอย่าง…";
    noFile();
    status("กำลังแปลงและตรวจฝีเข็ม");
    const snapshot = JSON.stringify([lines, settings]);
    try {
      result = await stitch(lines, settings);
      const bytes = await resultBytes(result, settings.format);
      if (
        snapshot !==
        JSON.stringify([
          textLines(val("name"), val("abbreviation")),
          getSettings(),
        ])
      )
        throw new Error(
          "ข้อความหรือการตั้งค่าเปลี่ยนระหว่างตรวจ กรุณาตรวจอีกครั้ง",
        );
      const { metrics } = result;
      drawStitches($("canvas"), result);
      $("canvas").hidden = false;
      $("preview-empty").hidden = true;
      $("metrics").textContent =
        metrics.width_mm +
        " × " +
        metrics.height_mm +
        " มม. · " +
        metrics.stitch_count +
        " ฝีเข็ม · " +
        metrics.thread_colors +
        " สี · จุดกระโดด " +
        metrics.jump_count +
        " · ฝีเข็มสั้น " +
        metrics.short_stitches;
      singleFile = {
        bytes,
        filename: fileStem(lines.join(" ")) + "." + settings.format,
        format: settings.format,
      };
      $("export").disabled = false;
      $("edit").disabled = false;
      $("edit").hidden = false;
      status("ตรวจไฟล์แล้ว กรุณาตรวจสระ วรรณยุกต์ และเส้นเล็กในภาพจำลอง");
      if (shop.open && !quickPanel.hidden)
        $("result").scrollIntoView({ block: "nearest" });
    } finally {
      busy = false;
      $("preview").disabled = false;
      $("preview").textContent = "ดูตัวอย่าง";
    }
  });
  $("export").onclick = () => {
    if (singleFile)
      download(
        new Blob([singleFile.bytes], {
          type:
            singleFile.format === "png"
              ? "image/png"
              : "application/octet-stream",
        }),
        singleFile.filename,
      );
  };
  $("edit").onclick = run(async () => {
    await openDesign({
      ...result.design,
      name: fileStem(val("name") || val("abbreviation")),
    });
    shop.close();
  });
  $("upload").onchange = run(async () => {
    const file = $("upload").files[0];
    if (!file) return;
    $("upload").value = "";
    if (file.size > maxFileSize) throw new Error("ไฟล์รายชื่อต้องไม่เกิน 5 MB");
    if (/\.xlsx$/i.test(file.name))
      loadRows(parseXlsx(new Uint8Array(await file.arrayBuffer())));
    else if (/\.(csv|txt)$/i.test(file.name))
      loadRows(parseRosterText(await file.text()));
    else if (/\.pdf$/i.test(file.name) || /\.(jpe?g|png)$/i.test(file.name)) {
      if (busy) return;
      $("text-options").open = true;
      busy = true;
      status("กำลังอ่านข้อความ กรุณารอ");
      try {
        $("paste").value = await (/\.pdf$/i.test(file.name)
          ? readRosterPdf(file)
          : recognizeRoster(file));
        status("ตรวจแก้ข้อความที่อ่านได้ แล้วกดอ่านรายชื่อที่วางเพื่อยืนยัน");
      } finally {
        busy = false;
      }
    } else throw new Error("เลือกไฟล์ XLSX, CSV, TXT, PDF, PNG หรือ JPG");
  });
  $("import").onclick = run(() => {
    if (val("paste").length > maxFileSize)
      throw new Error("รายการที่วางใหญ่เกิน 5 MB");
    loadRows(parseRosterText(val("paste")));
  });
  $("add-row").onclick = run(() => {
    if (rows.length >= 300) throw new Error("รองรับไม่เกิน 300 รายชื่อ");
    rows.push({ ...emptyRow });
    selected.push(true);
    renderRoster();
  });
  $("select").onclick = () => {
    selected = rows.map(() => !selected.every(Boolean));
    renderRoster();
  };
  $("batch").onclick = run(async () => {
    if (busy) return;
    const active = rows
      .map((row, index) => ({ ...row, index }))
      .filter((row) => selected[row.index]);
    if (!active.length) throw new Error("เลือกรายชื่อที่ต้องการสร้างไฟล์");
    const issues = rosterIssues(active);
    if (issues.some((entry) => entry.length))
      throw new Error(
        "ตรวจรายชื่อที่เลือกและแก้ไขชื่อหรือรหัสซ้ำก่อนสร้างไฟล์",
      );
    const settings = getSettings();
    const abbreviation = val("abbreviation");
    const files = Object.create(null);
    const usedNames = new Set();
    const manifest = [
      ["ชื่อ", "รหัส", "โรงเรียน", "ชั้น", "ห้อง", "ไฟล์", "ฝีเข็ม", "สถานะ"],
    ];
    const selections = JSON.stringify([rows, selected, settings, abbreviation]);
    busy = true;
    noBatch();
    let success = 0;
    try {
      for (const [index, row] of active.entries()) {
        const name = fullName(row);
        const original = fileStem(row.code || name);
        let stem = original;
        let suffix = 2;
        while (usedNames.has(stem.toLowerCase()))
          stem = original + "-" + suffix++;
        usedNames.add(stem.toLowerCase());
        const filename = stem + "." + settings.format;
        const columns = [name, row.code, row.school, row.grade, row.room];
        status("กำลังสร้างไฟล์ " + (index + 1) + " / " + active.length);
        try {
          const template = localList(templateKey).find(
            (entry) => entry.school === row.school,
          );
          const output = await stitch(
            textLines(name, template?.settings.abbreviation ?? abbreviation),
            settings,
          );
          files[filename] = await resultBytes(output, settings.format);
          manifest.push([
            ...columns,
            filename,
            output.metrics.stitch_count,
            "สำเร็จ",
          ]);
          success++;
        } catch (error) {
          manifest.push([...columns, "", "", error.message]);
        }
      }
      if (
        selections !==
        JSON.stringify([rows, selected, getSettings(), val("abbreviation")])
      )
        throw new Error(
          "รายชื่อหรือการตั้งค่าเปลี่ยนระหว่างสร้าง กรุณาสั่งสร้างใหม่",
        );
      files["รายการงานปัก.csv"] = strToU8(
        "\uFEFF" +
          manifest.map((row) => row.map(csvCell).join(",")).join("\r\n"),
      );
      batchFile = zipSync(files, { level: 3 });
      $("zip").disabled = false;
      status(
        "สร้างได้ " +
          success +
          " จาก " +
          active.length +
          " รายชื่อ · ดูรายการที่ต้องแก้ไขใน CSV",
      );
    } finally {
      busy = false;
    }
  });
  $("zip").onclick = () => {
    if (batchFile)
      download(
        new Blob([batchFile], { type: "application/zip" }),
        "woramet-embroidery.zip",
      );
  };
  $("order-save").onclick = run(() => {
    const school = val("order-school");
    if (!school) throw new Error("ระบุโรงเรียน");
    const list = localList(orderKey);
    list.unshift({
      id: crypto.randomUUID(),
      school,
      room: val("order-room"),
      count: number("order-count"),
      price: Math.round(number("order-price") * 100),
      stage: 0,
    });
    saveList(orderKey, list);
    updateOrders();
    status("บันทึกออเดอร์แล้ว");
  });
  $("order-print").onclick = () => {
    shop.classList.add("print-orders");
    try {
      window.print();
    } finally {
      shop.classList.remove("print-orders");
    }
  };
}
