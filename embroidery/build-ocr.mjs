import { copyFile, cp, mkdir } from "node:fs/promises";
import { resolve } from "node:path";

if (process.argv.length !== 3) {
  throw new Error(
    "Usage: node embroidery/build-ocr.mjs _site/assets/embroidery/ocr",
  );
}
const output = resolve(process.argv[2]);
const modules = new URL("./ocr/node_modules/", import.meta.url);
const files = {
  "tesseract.mjs": "tesseract.js/dist/tesseract.esm.min.js",
  "worker.min.js": "tesseract.js/dist/worker.min.js",
  "tesseract-core-lstm.js": "tesseract.js-core/tesseract-core-lstm.js",
  "tesseract-core-lstm.wasm": "tesseract.js-core/tesseract-core-lstm.wasm",
  "eng.traineddata.gz":
    "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
  "tha.traineddata.gz":
    "@tesseract.js-data/tha/4.0.0_best_int/tha.traineddata.gz",
  "tesseract-LICENSE": "tesseract.js-core/LICENSE",
  "tesseract-worker-LICENSE": "tesseract.js/dist/worker.min.js.LICENSE.txt",
  "tesseract-web-LICENSE": "tesseract.js/dist/tesseract.min.js.LICENSE.txt",
  "pdf.mjs": "pdfjs-dist/legacy/build/pdf.min.mjs",
  "pdf.worker.mjs": "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
  "pdfjs-LICENSE": "pdfjs-dist/LICENSE",
};
await mkdir(output, { recursive: true });
await Promise.all(
  Object.entries(files).map(([name, path]) =>
    copyFile(new URL(path, modules), resolve(output, name)),
  ),
);
await Promise.all(
  ["cmaps", "standard_fonts", "wasm"].map((name) =>
    cp(new URL("pdfjs-dist/" + name, modules), resolve(output, name), {
      recursive: true,
    }),
  ),
);
