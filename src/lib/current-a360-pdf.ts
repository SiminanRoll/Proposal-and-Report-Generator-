import { ADVANTAGE_MARK_DATA_URI, ADVANTAGE_WORDMARK_DATA_URI } from "./outcomes/pdf-assets";
import { jsPDF } from "jspdf";
import { ADVANTAGE_360_PILLARS } from "./advantage-360-pillars";
import { a360ServiceCoverage } from "./prospects/a360-service-coverage";
import { emptyA360Prospect } from "./prospects/a360";
import { dollars, service, total, type Agreement } from "./current-a360";

export function agreementPdf({ client, lines }: Agreement, slides = false) {
  const format = slides ? [960, 540] : [612, 792];
  const orientation = slides ? "landscape" : "portrait";
  const doc = new jsPDF({ orientation, unit: "pt", format, compress: true });
  const [w,h] = format;
  const navy = "#071a34", blue = "#1766de", muted = "#52647b", gray = "#dce5ef";
  const amount = dollars(total(lines));
  const margin = slides ? 36 : 28, width = w - 2 * margin;
  function panel(x: number, y: number, width: number, height: number, fill = "#ffffff", stroke = gray) {
    doc.setDrawColor(stroke).setLineWidth(.8).setFillColor(fill);
    doc.roundedRect(x,y,width,height,10,10,"FD");
  }
  function label(value: string, x: number, y: number, size: number, color = navy, bold = false, width = 0, max = 1, align: "left" | "center" | "right" = "left") {
    doc.setFont("helvetica", bold ? "bold" : "normal").setTextColor(color);
    let parts = [value];
    do {
      doc.setFontSize(size);
      parts = width ? doc.splitTextToSize(value, width) : [value];
      if (parts.length <= max) break;
      size -= .5;
    } while (size >= 8);
    if (parts.length > max) throw new Error("Please shorten this text for the report: " + value.slice(0,45));
    doc.text(parts, x, y, { align, lineHeightFactor: 1.23 });
  }
  function brand(x: number, y: number, size: number) {
    doc.addImage(ADVANTAGE_MARK_DATA_URI, "PNG", x, y, size, size, "mark", "FAST");
    doc.addImage(ADVANTAGE_WORDMARK_DATA_URI, "PNG", x+size*1.17, y+size*.045, size*3.60, size*.91, "wordmark", "FAST");
  }
  function page(title: string, section: string, first = false) {
    if (!first) doc.addPage(format, orientation);
    // Match the Technology Health Review print template and embedded identity.
    for (let i = 0; i < 128; i++) {
      const t = i/127, k = t < .56 ? t/.56 : (t-.56)/.44;
      const [a,b] = t < .56 ? [[23,102,222],[32,174,185]] : [[32,174,185],[54,185,150]];
      const c = a.map((n,j) => Math.round(n+(b[j]-n)*k));
      doc.setFillColor(c[0],c[1],c[2]).rect(i*w/128,0,w/128+.1,5+4*Math.sin(t*Math.PI),"F");
    }
    doc.setFillColor("#e4f5f7");
    for (let x = 0; x < 10; x++) for (let y = 0; y < 10; y++) {
      if ((x-5)**2+(y-5)**2 < 26) doc.circle(w-90+x*9,18+y*9,1,"F");
    }
    if (first || slides) {
      brand(margin, 21, slides ? 28 : 31);
      label("ADVANTAGE 360", w-margin, 40, 10, muted, true, 0, 1, "right");
      doc.setDrawColor(gray).line(margin,61,w-margin,61);
    }
    const y = slides ? 82 : first ? 100 : 47;
    label(section.toUpperCase(),w/2,y,slides ? 11 : 9,blue,true,width-30,1,"center");
    label(title,w/2,y+(slides ? 34 : first ? 46 : 34),slides ? 30 : first ? 37 : 25,navy,true,width,1,"center");
    const fy = h-50;
    doc.setFillColor("#f1f4f7").roundedRect(margin,fy,width,36,7,7,"F");
    doc.saveGraphicsState();
    doc.setGState(doc.GState({ opacity: .38 }));
    brand(margin+11,fy+8,20);
    doc.restoreGraphicsState();
    label(client + "  ·  Advantage 360", w-margin-13,fy+21,slides ? 11 : 9,"#66768a",true,width-146,1,"right");
  }
  page("Your Advantage 360 plan", "Prepared for " + client, true);
  if (!slides) {
    label("How your technology is managed, protected and supported",w/2,175,13,muted,false,width,1,"center");
    panel(margin,202,width,65,"#f1f7ff","#cfe0fa");
    label("Monthly total",margin+20,241,16,navy,true);
    label(amount,w-margin-20,244,26,blue,true,250,1,"right");
  }
  const col = (width-14)/2;
  ADVANTAGE_360_PILLARS.forEach((p,i) => {
    const x = margin + (i%2)*(col+14), y = (slides ? 134 : 290) + Math.floor(i/2)*(slides ? 158 : 193);
    panel(x,y,col,slides ? 146 : 180);
    doc.setFillColor(i%2 ? "#20aeb9" : blue).roundedRect(x+16,y+17,4,21,2,2,"F");
    label(p.title,x+28,y+34,20,navy,true);
    label(p.backTitle,x+16,y+59,slides ? 15 : 12,blue,true,col-32);
    label(p.detail.replace("from the start:", "from the start. Your"),x+16,y+80,slides ? 14 : 11.5,muted,false,col-32,slides ? 4 : 7);
  });
  label("Your agreement determines which equipment, services and subscriptions are covered.",w/2,h-70,slides ? 12 : 10,muted,false,width,1,"center");
  const scope = a360ServiceCoverage(emptyA360Prospect(), { includeLifecyclePlanning: true });
  // Saved agreements store editable display names, not the original product ID.
  const isBdr = (line: Agreement["lines"][number]) => Number(line.quantity) > 0 && Number(line.extended) >= 0 &&
    /^(?:a360[-_ ]?)?(?:bdr(?: device| appliance)?|backup (?:and|&) disaster recovery(?: \(bdr\))?)$/i.test(line.name.trim().replace(/\s+/g," "));
  const hasBdr = lines.some(isBdr);
  const recoveryTitle = "A standby server keeps your office working";
  const recovery = "Your backup and disaster recovery (BDR) device saves copies of your covered server. If that server fails, our team can start a temporary copy on the BDR device so your staff can use key applications and files while we repair or replace the server.";
  const timing = "Our goal is to restore access in less than an hour, sometimes in as little as 30 minutes. Timing depends on the backup and the outage. Without a standby server, your office could be down for days.";
  const cards = [
    ...scope.services.filter(s => ["support","security","guidance"].includes(s.key)),
    { title: "Devices and network", detail: "We monitor covered computers, servers and network equipment, apply updates and troubleshoot wired and wireless connections." },
    hasBdr ? { title: "Standby server protection", detail: "If your covered server fails, we can run a temporary copy on your BDR device while the main server is repaired or replaced." } :
    { title: "Backup and recovery", detail: "We monitor scheduled backups for covered systems. Your backup option determines how files or servers can be restored after an outage." },
    { title: "Software, cloud and vendors", detail: "We work with software and internet providers to resolve issues and help manage covered email, Microsoft 365 and remote access services." },
  ];
  page("How we support your team","Service guide");
  if (hasBdr && !slides) {
    panel(margin,99,width,152,"#eff7ff","#bcd7fa");
    label(recoveryTitle,margin+16,124,16,blue,true,width-32);
    label(recovery,margin+16,145,11.5,navy,false,width-32,4);
    label(timing,margin+16,204,11.5,navy,true,width-32,3);
  }
  const compact = hasBdr && !slides;
  const visibleCards = compact ? cards.filter(card => card.title !== "Standby server protection") : cards;
  visibleCards.forEach((card,i) => {
    const x = margin + (slides ? i%2*(col+14) : 0);
    const y = slides ? 129 + Math.floor(i/2)*110 : compact ? 261 + i*87 : 106 + i*98;
    const cw = slides ? col : width;
    panel(x,y,cw,slides ? 102 : compact ? 80 : 88,i%2 ? "#f6faff" : "#ffffff");
    label(card.title,x+16,y+26,slides ? 16 : 14,navy,true,cw-32);
    label(card.detail,x+16,y+(compact ? 44 : 46),slides ? 14 : compact ? 11 : 11.5,muted,false,cw-32,3);
  });
  label("Onsite work and new projects may be billed separately. Your agreement sets the scope of service.",w/2,h-70,slides ? 12 : 10,muted,false,width,1,"center");
  if (hasBdr && slides) {
    page(recoveryTitle,"Backup and disaster recovery");
    label(recovery,margin+18,173,20,navy,false,width-36,5);
    panel(margin,301,width,139,"#eff7ff","#bcd7fa");
    label("Recovery target",margin+18,334,19,blue,true);
    label(timing,margin+18,365,18,navy,false,width-36,3);
  }
  const limit = slides ? 5 : 10;
  for (let start = 0; start < lines.length; start += limit) {
    page("Your monthly services","Agreement details");
    const top = slides ? 130 : 102, step = slides ? 54 : 53;
    const name = margin+10, qty = margin+width*.32, desc = qty+15, price = w-margin-10;
    const detailWidth = price-desc-(slides ? 142 : 99);
    doc.setFillColor("#eaf3ff").roundedRect(margin,top,width,26,5,5,"F");
    label("SERVICE",name,top+17,slides ? 11 : 9,blue,true);
    label("QTY",qty,top+17,slides ? 11 : 9,blue,true,0,1,"right");
    label("WHAT IT COVERS",desc,top+17,slides ? 11 : 9,blue,true);
    label("EXTENDED PRICE",price,top+17,slides ? 11 : 9,blue,true,0,1,"right");
    lines.slice(start,start+limit).forEach((line,i) => {
      const y = top+26+i*step;
      doc.setDrawColor(gray).line(margin,y+step,w-margin,y+step);
      label(line.name,name,y+23,slides ? 15 : 11,navy,true,qty-name-(slides ? 62 : 40),2);
      label(line.quantity,qty,y+27,slides ? 14 : 11,muted,false,slides ? 55 : 37,1,"right");
      const legacyBdr = isBdr(line) && line.description === "We monitor backups and help restore access to your systems after a server failure.";
      label(legacyBdr ? service("bdr").description : line.description,desc,y+15,slides ? 13 : 10,muted,false,detailWidth,3);
      const cents = Math.round(Number(line.extended)*100);
      label(dollars(cents),price,y+27,slides ? 16 : 12,cents < 0 ? "#007761" : navy,true,slides ? 135 : 92,1,"right");
    });
    if (start+limit >= lines.length) {
      const y = h-109;
      panel(margin,y,width,44,"#eff7ff","#d3e5fa");
      label("Monthly total",name,y+28,16,navy,true);
      label(amount,price,y+29,20,blue,true,240,1,"right");
    } else label("Continued on the next page",price,h-78,12,muted,true,0,1,"right");
  }
  return doc;
}
