const assets = new URL("./ocr/", import.meta.url);
const asset = (name) => new URL(name, assets).href;

function load(name) {
  return import(asset(name)).catch(() => {
    throw new Error("ยังไม่ได้เตรียมส่วนอ่านเอกสารและ OCR ใน Build นี้");
  });
}

async function withOCR(render) {
  let worker, timer, reportError;
  const { default: tesseract } = await load("tesseract.mjs");
  const failed = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error("อ่าน OCR เกินเวลา ลองใช้ภาพที่มีขนาดเล็กลง")),
      60_000,
    );
    reportError = reject;
  });
  try {
    const pending = tesseract
      .createWorker("tha+eng", 1, {
        workerPath: asset("worker.min.js"),
        corePath: asset("tesseract-core-lstm.js"),
        langPath: assets.href.slice(0, -1),
        workerBlobURL: false,
        cacheMethod: "none",
        errorHandler: (error) => reportError(new Error(String(error))),
      })
      .then(async (value) => {
        if (!timer) return value.terminate();
        worker = value;
        await value.setParameters({ tessedit_pageseg_mode: "6" });
        return render(
          async (canvas) => (await value.recognize(canvas)).data.text,
        );
      });
    return await Promise.race([failed, pending]);
  } finally {
    clearTimeout(timer);
    timer = null;
    await worker?.terminate();
  }
}

export async function recognizeRoster(file) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  try {
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
  } finally {
    image.close();
  }
  const text = await withOCR((recognize) => recognize(canvas));
  if (!text.trim())
    throw new Error("ไม่พบข้อความในรูป ลองถ่ายใหม่ให้ชัดและตรง");
  return text;
}

function pageText(content) {
  const lines = [];
  let line = [],
    previousY;
  for (const item of content.items) {
    if (!("str" in item)) continue;
    const y = item.transform[5];
    if (line.length && Math.abs(y - previousY) > 3) {
      lines.push(line.join(" "));
      line = [];
    }
    if (item.str.trim()) line.push(item.str.trim());
    if (line.length && item.hasEOL) {
      lines.push(line.join(" "));
      line = [];
    }
    previousY = y;
  }
  return [...lines, line.join(" ")].join("\n").trim();
}

async function scanPages(document, indexes) {
  return withOCR(async (recognize) => {
    const results = [];
    for (const index of indexes) {
      const page = await document.getPage(index + 1);
      const initial = page.getViewport({ scale: 1 });
      const scale = Math.min(3, 2100 / Math.max(initial.width, initial.height));
      const viewport = page.getViewport({ scale });
      const canvas = window.document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: canvas.getContext("2d"), viewport })
        .promise;
      results.push((await recognize(canvas)).trim());
      canvas.width = canvas.height = 0;
      page.cleanup();
    }
    return results;
  });
}

export async function readRosterPdf(file) {
  if (file.size > 2_000_000) throw new Error("ไฟล์ PDF ต้องไม่เกิน 2 MB");
  const { getDocument, GlobalWorkerOptions } = await load("pdf.mjs");
  GlobalWorkerOptions.workerSrc = asset("pdf.worker.mjs");
  const loading = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    enableXfa: false,
    useSystemFonts: false,
    maxImageSize: 12_000_000,
    cMapUrl: asset("cmaps/"),
    cMapPacked: true,
    standardFontDataUrl: asset("standard_fonts/"),
    wasmUrl: asset("wasm/"),
  });
  try {
    const pdf = await loading.promise;
    if (!pdf.numPages || pdf.numPages > 10)
      throw new Error("รองรับ PDF ไม่เกิน 10 หน้า");
    const pages = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      pages.push(pageText(await page.getTextContent()));
      page.cleanup();
    }
    const scans = pages
      .map((text, index) => (text ? -1 : index))
      .filter((index) => index >= 0);
    if (scans.length) {
      const ocr = await scanPages(pdf, scans);
      scans.forEach((index, position) => {
        pages[index] = ocr[position];
      });
    }
    const text = pages.join("\n").trim();
    if (!text) throw new Error("ไม่พบข้อความใน PDF");
    if (text.length > 100_000) throw new Error("ข้อความใน PDF ยาวเกินขีดจำกัด");
    return text;
  } catch (error) {
    if (error.name === "PasswordException")
      throw new Error("กรุณานำรหัสผ่านออกจาก PDF ก่อน");
    throw error;
  } finally {
    await loading.destroy();
  }
}
