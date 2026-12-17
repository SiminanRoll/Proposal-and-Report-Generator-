import { jsPDF } from "jspdf";
import { ADVANTAGE_360_PILLARS } from "./advantage-360-pillars";
import { a360ServiceCoverage } from "./prospects/a360-service-coverage";
import { emptyA360Prospect } from "./prospects/a360";
import { dollars, total, type Agreement } from "./current-a360";

export function agreementPdf({ client, lines }: Agreement) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: [960, 540], compress: true });
  const navy = "#092946", teal = "#006e70", blue = "#1658ac", muted = "#435f75", white = "#ffffff";
  const amount = dollars(total(lines));
  const pages = 2 + Math.ceil(lines.length / 5);
  const box = (x: number, y: number, w: number, h: number, color: string, r = 0) => {
    doc.setFillColor(color);
    doc.roundedRect(x, y, w, h, r, r, "F");
  };
  function label(value: string, x: number, y: number, size: number, color = navy, bold = false, width = 0, max = 1, right = false) {
    doc.setFont("helvetica", bold ? "bold" : "normal").setTextColor(color);
    let parts = [value];
    do {
      doc.setFontSize(size);
      parts = width ? doc.splitTextToSize(value, width) : [value];
      if (parts.length <= max) break;
      size -= .5;
    } while (size >= 9);
    if (parts.length > max) throw new Error("Please shorten this text for the slide: " + value.slice(0, 45));
    doc.text(parts, x, y, { align: right ? "right" : "left", lineHeightFactor: 1.22 });
  }
  function page(n: number, title: string, tag: string) {
    if (n > 1) doc.addPage([960, 540], "landscape");
    box(0, 0, 960, 540, "#f2f7fb");
    box(0, 0, 960, 110, navy);
    box(0, 106, 960, 4, "#18b5ad");
    label("ADVANTAGE TECHNOLOGIES    /    " + tag, 38, 32, 11, "#87e4db", true);
    label(title, 38, 79, 31, white, true, 580);
    label(client, 922, 34, 16, white, true, 310, 2, true);
    label("Advantage 360", 38, 519, 12, navy, true);
    label("adv-tech.com/a360", 152, 519, 12, muted);
    label(String(n).padStart(2, "0") + "   /   " + String(pages).padStart(2, "0"), 922, 519, 12, muted, true, 0, 1, true);
  }
  page(1, "Your Advantage 360 plan", "THE FOUR S's");
  label("Monthly total", 922, 67, 12, "#b9d7e8", false, 0, 1, true);
  label(amount, 922, 94, 24, white, true, 260, 1, true);
  ADVANTAGE_360_PILLARS.forEach((p, i) => {
    const x = 38 + (i % 2) * 450, y = 128 + Math.floor(i / 2) * 176;
    const accent = [teal, blue, "#4d4899", "#116084"][i];
    box(x, y, 434, 162, white, 12);
    box(x+18, y+18, 34, 34, accent, 8);
    label("0" + (i+1), x+26, y+40, 15, white, true);
    label(p.title, x+65, y+40, 23, accent, true);
    label(p.backTitle, x+18, y+75, 16, navy, true);
    label(p.detail.replace("from the start:", "from the start. Your"), x+18, y+97, 14, muted, false, 396, 4);
  });
  label("Your agreement determines which equipment, services and subscriptions are covered.", 38, 490, 12, muted);
  const scope = a360ServiceCoverage(emptyA360Prospect(), { includeLifecyclePlanning: true });
  const cards = [
    ...scope.services.filter(s => ["support","security","guidance"].includes(s.key)),
    { title: "Devices and network", detail: "We monitor covered computers, servers and network equipment, apply updates and troubleshoot wired and wireless connections." },
    { title: "Backup and recovery", detail: "We monitor scheduled backups for covered systems. Your backup option determines how files or servers can be restored after an outage." },
    { title: "Software, cloud and vendors", detail: "We work with software and internet providers to resolve issues and help manage covered email, Microsoft 365 and remote access services." },
  ];
  page(2, "How we support your team", "SERVICE GUIDE");
  cards.forEach((card, i) => {
    const x = 38 + (i % 2) * 450, y = 128 + Math.floor(i / 2) * 115;
    box(x, y, 434, 104, white, 10);
    box(x, y+17, 4, 21, i % 2 ? blue : teal);
    label(card.title, x+17, y+31, 17, navy, true);
    label(card.detail, x+17, y+54, 14, muted, false, 397, 3);
  });
  label("Onsite work and new projects may be billed separately. Your agreement sets the scope of service.", 38, 489, 13, muted);
  for (let start = 0; start < lines.length; start += 5) {
    page(3 + start / 5, "Your monthly services", "AGREEMENT DETAILS");
    label("SERVICE", 50, 137, 11, teal, true);
    label("QTY", 340, 137, 11, teal, true, 0, 1, true);
    label("WHAT IT COVERS", 374, 137, 11, teal, true);
    label("EXTENDED PRICE", 910, 137, 11, teal, true, 0, 1, true);
    lines.slice(start, start+5).forEach((line, i) => {
      const y = 147 + i*59;
      box(38, y, 884, 56, i % 2 ? "#e6eff7" : white, 6);
      label(line.name, 50, y+24, 15, navy, true, 221, 2);
      label(line.quantity, 340, y+31, 15, muted, false, 55, 1, true);
      label(line.description, 374, y+19, 13, muted, false, 376, 3);
      const cents = Math.round(Number(line.extended) * 100);
      label(dollars(cents), 910, y+32, 17, cents < 0 ? teal : navy, true, 142, 1, true);
    });
    if (start+5 >= lines.length) {
      box(38, 451, 884, 43, navy, 8);
      label("Monthly total", 52, 479, 18, white, true);
      label(amount, 908, 480, 22, white, true, 260, 1, true);
    } else label("Continued on the next page", 922, 475, 14, teal, true, 0, 1, true);
  }
  return doc;
}
