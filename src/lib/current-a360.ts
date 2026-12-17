export type ServiceLine = { name: string; description: string; quantity: string; extended: string };
export type Agreement = { client: string; lines: ServiceLine[] };
const products: Record<string, [string, string]> = {
  a360: ["Advantage 360", "One team coordinates support, maintenance and security for your covered systems."],
  site: ["Site management", "We monitor the office network and coordinate troubleshooting when the site loses connectivity."],
  server: ["Server management", "We monitor server health and manage updates for the systems that run your applications and files."],
  serverdiscount: ["Multi-server credit", "This credit reduces the combined monthly cost of managing multiple servers."],
  ws: ["Workstation management", "We monitor computers and apply operating system updates and security patches."],
  bdr: ["Backup and disaster recovery", "Your BDR device backs up the covered server and can run a temporary copy if that server fails."],
  firewall: ["Managed firewall", "We maintain the firewall that controls traffic into your network, including software updates and warranty coverage."],
  switch: ["Network switch", "We manage and maintain the switch that connects wired devices across your office."],
  switchpoe: ["Power over Ethernet switch", "The managed switch carries data and supplies power to compatible network devices."],
  wifi: ["Managed Wi-Fi", "We maintain the wireless equipment and troubleshoot connection issues throughout your office."],
  gotomypc: ["GoToMyPC remote access", "Authorized users can securely access their office computer from another device."],
  pricing: ["Agreement adjustment", "This adjustment applies the monthly minimum in your service agreement."],
};
export function service(code: string, quantity = "1", extended = ""): ServiceLine {
  const key = code.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/^advantage360/, "a360").replace(/^a360(?=.)/, "");
  const [name, description] = Object.prototype.hasOwnProperty.call(products, key) ? products[key] : [code, ""];
  return { name, description, quantity, extended };
}
export const dollars = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
export const total = (lines: ServiceLine[]) => lines.reduce((sum, line) => sum + Math.round(Number(line.extended) * 100), 0);
export const validLine = (line: ServiceLine) => Boolean(line.name.trim() && line.description.trim()
  && /^\d{1,6}(?:\.\d{1,3})?$/.test(line.quantity) && Number(line.quantity) > 0
  && /^-?\d{1,8}(?:\.\d{1,2})?$/.test(line.extended));

export function readAgreement(text: string) {
  const client = text.match(/Advantage\s*360\s*[-–—:]\s*(.+)/i)?.[1]?.trim() || "";
  const expected = Number(text.match(/Additions\s*[(\[]?\s*(\d+)/i)?.[1] || 0);
  const lines: ServiceLine[] = [];
  for (const row of text.replace(/[−–]/g, "-").split(/\r?\n/)) {
    const product = row.replace(/\bA36O/gi,"A360").match(/\b(?:A\s*36[0o]\s*[-_]\s*[\w-]+|Advantage\s*360|A360)\s+(\d+(?:\.\d{1,3})?)\b/i);
    if (!product) continue;
    const quantity = Number(product[1]);
    const code = product[0].slice(0, -product[1].length).trim().replace(/^a\s*36o/i, "A360");
    const remainder = row.slice((product.index || 0) + product[0].length);
    const prices = [...remainder.matchAll(/(?:-?\s*\$\s*-?|\(\s*\$\s*)\d[\d,]*\.\d{2}\)?/g)]
      .map(match => Number(match[0].replace(/[^\d.]/g, "")) * (/[-(]/.test(match[0]) ? -1 : 1));
    const amount = prices.length > 1 ? prices[prices.length - 1] : prices[0] * quantity;
    const line = service(code, String(quantity), Number.isFinite(amount) ? amount.toFixed(2) : "");
    if (/discount|credit/i.test(code) && amount > 0) line.extended = "";
    lines.push(line);
  }
  return { client, expected, lines };
}

export async function recognize(file: File) {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(3, 4800 / image.width, 6000 / image.height);
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  // Invert highlighted ConnectWise rows and suppress alternating gray backgrounds.
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const data = pixels.data;
  for (let y = 0; y < canvas.height; y++) {
    const start = y * canvas.width * 4;
    let blue = 0;
    for (let x = start; x < start + canvas.width * 4; x += 32) if (data[x+2] - data[x] > 80) blue++;
    for (let x = start; x < start + canvas.width * 4; x += 4) {
      const intensity = blue > canvas.width / 20 ? 255 - data[x] : Math.min(data[x], data[x+1], data[x+2]);
      data[x] = data[x+1] = data[x+2] = intensity < 155 ? 0 : 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  const { createWorker, PSM, OEM } = await import("tesseract.js");
  const root = location.origin + "/agreement-ocr";
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: root + "/worker.min.js", corePath: root + "/tesseract-core-lstm.wasm.js", langPath: root,
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    return (await worker.recognize(canvas)).data.text;
  } finally { await worker.terminate(); }
}
