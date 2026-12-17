import { copyFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "node_modules", "pdfjs-dist", "legacy", "build", "pdf.worker.min.mjs");
const destination = join(root, "public", "pdf.worker.min.mjs");

await mkdir(dirname(destination), { recursive: true });
await copyFile(source, destination);
console.log("PDF worker copied for local browser processing.");

const ocr = join(root, "public", "agreement-ocr");
await mkdir(ocr, { recursive: true });
for (const file of ["tesseract.js/dist/worker.min.js", "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"]) {
  await copyFile(join(root, "node_modules", file), join(ocr, file.split("/").pop()));
}
