import PDFDocument from "pdfkit";
import type { Quote } from "@picketline/core";

export interface Branding {
  businessName: string;
  tagline?: string;
  contactLines?: string[];
  /** PNG or JPEG bytes. */
  logoPng?: Buffer;
  /** Accent colour for rules and headings, e.g. "#5C3A1E". */
  accentHex?: string;
}

export interface QuoteCustomer {
  name: string;
  addressLines: string[];
  phone?: string;
  email?: string;
}

export interface QuoteDocument {
  quote: Quote;
  quoteNumber: string;
  /** ISO date, YYYY-MM-DD. */
  issuedOn: string;
  validDays: number;
  customer: QuoteCustomer;
  branding: Branding;
  notes?: string[];
}

const PAGE = { width: 612, height: 792, margin: 48 };
const CONTENT_W = PAGE.width - PAGE.margin * 2;
const BOTTOM = PAGE.height - PAGE.margin - 14; // leave room for the footer
const INK = "#222222";
const MUTED = "#6B6B6B";
const ROW_TINT = "#F6F1EA";
const AMOUNT_W = 90;

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const longDate = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

export function formatMoney(cents: number): string {
  return money.format(cents / 100);
}

function addDays(isoDate: string, days: number): Date {
  const d = new Date(isoDate + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) {
    throw new RangeError("issuedOn must be an ISO date (YYYY-MM-DD)");
  }
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

/** Renders a customer-facing quote as a US Letter PDF. */
export function renderQuotePdf(input: QuoteDocument): Promise<Buffer> {
  const { quote, customer, branding } = input;
  const accent = branding.accentHex ?? "#5C3A1E";
  const issued = addDays(input.issuedOn, 0);
  const validUntil = addDays(input.issuedOn, input.validDays);

  const pdf = new PDFDocument({
    size: "LETTER",
    // Small bottom margin so the footer line does not trigger an automatic page break.
    margins: { top: PAGE.margin, left: PAGE.margin, right: PAGE.margin, bottom: 20 },
    info: { Title: `Estimate ${input.quoteNumber}`, Author: branding.businessName },
  });
  const chunks: Buffer[] = [];
  pdf.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
  });

  const left = PAGE.margin;
  const right = PAGE.width - PAGE.margin;
  let y = PAGE.margin;

  const drawFooter = () => {
    pdf.font("Helvetica").fontSize(8).fillColor(MUTED);
    pdf.text(`${branding.businessName}  |  Estimate ${input.quoteNumber}  |  ${quote.priceListLabel}`, left, PAGE.height - PAGE.margin - 8, {
      width: CONTENT_W,
      align: "center",
      lineBreak: false,
    });
  };

  /** Start a new page if `needed` points do not fit above the footer. */
  const ensureRoom = (needed: number, onNewPage?: () => void) => {
    if (y + needed <= BOTTOM) return;
    drawFooter();
    pdf.addPage();
    y = PAGE.margin;
    onNewPage?.();
  };

  const sectionTitle = (title: string) => {
    ensureRoom(40);
    pdf.font("Helvetica-Bold").fontSize(9).fillColor(accent);
    pdf.text(title.toUpperCase(), left, y, { characterSpacing: 0.8, lineBreak: false });
    y += 14;
  };

  // ---- Header: business on the left, document facts on the right ----
  const headerTop = y;
  let leftBottom = y;
  if (branding.logoPng) {
    pdf.image(branding.logoPng, left, y, { fit: [170, 110] });
    leftBottom = y + 114;
  }
  // A logo normally carries the name and tagline already; print them as text only without one.
  if (!branding.logoPng) {
    pdf.font("Helvetica-Bold").fontSize(20).fillColor(INK);
    pdf.text(branding.businessName, left, leftBottom, { width: 300 });
    leftBottom = pdf.y;
  }
  if (branding.tagline && !branding.logoPng) {
    pdf.font("Helvetica-Oblique").fontSize(9.5).fillColor(accent);
    pdf.text(branding.tagline, left, leftBottom + 1, { width: 300 });
    leftBottom = pdf.y;
  }
  pdf.font("Helvetica").fontSize(9).fillColor(MUTED);
  for (const line of branding.contactLines ?? []) {
    pdf.text(line, left, leftBottom + 1, { width: 300 });
    leftBottom = pdf.y;
  }

  const factsX = right - 220;
  pdf.font("Helvetica-Bold").fontSize(24).fillColor(accent);
  pdf.text("ESTIMATE", factsX, headerTop, { width: 220, align: "right" });
  let factsY = pdf.y + 6;
  const fact = (label: string, value: string) => {
    pdf.font("Helvetica").fontSize(9).fillColor(MUTED);
    pdf.text(label, factsX, factsY, { width: 100, align: "right", lineBreak: false });
    pdf.font("Helvetica-Bold").fontSize(9.5).fillColor(INK);
    pdf.text(value, factsX + 108, factsY, { width: 112, align: "right", lineBreak: false });
    factsY += 15;
  };
  fact("Estimate no.", input.quoteNumber);
  fact("Date", longDate.format(issued));
  fact("Valid until", longDate.format(validUntil));

  y = Math.max(leftBottom, factsY) + 12;
  pdf.moveTo(left, y).lineTo(right, y).lineWidth(2).strokeColor(accent).stroke();
  y += 16;

  // ---- Customer and job summary, side by side ----
  const colW = CONTENT_W / 2 - 10;
  const blockTop = y;
  pdf.font("Helvetica-Bold").fontSize(9).fillColor(accent);
  pdf.text("PREPARED FOR", left, y, { characterSpacing: 0.8, lineBreak: false });
  pdf.text("JOB SUMMARY", left + colW + 20, y, { characterSpacing: 0.8, lineBreak: false });
  y += 15;

  pdf.font("Helvetica-Bold").fontSize(11.5).fillColor(INK);
  pdf.text(customer.name, left, y, { width: colW });
  pdf.font("Helvetica").fontSize(10).fillColor(INK);
  for (const line of [...customer.addressLines, customer.phone, customer.email]) {
    if (line) pdf.text(line, left, pdf.y + 1, { width: colW });
  }
  const customerBottom = pdf.y;

  const sumX = left + colW + 20;
  let sumY = blockTop + 15;
  const summary = (label: string, value: string, swatchHex?: string) => {
    pdf.font("Helvetica").fontSize(10).fillColor(MUTED);
    pdf.text(label, sumX, sumY, { width: 90, lineBreak: false });
    let valueX = sumX + 95;
    if (swatchHex) {
      pdf.roundedRect(valueX, sumY - 2, 26, 13, 2).lineWidth(0.5).fillAndStroke(swatchHex, MUTED);
      valueX += 32;
    }
    pdf.font("Helvetica-Bold").fontSize(10).fillColor(INK);
    pdf.text(value, valueX, sumY, { width: sumX + colW - valueX });
    sumY = Math.max(pdf.y, sumY + 13) + 4;
  };
  summary("Surface to stain", `${quote.totalAreaSqFt.toLocaleString("en-US")} sq ft`);
  summary("Stain colour", quote.paint.name, quote.paint.hex);

  y = Math.max(customerBottom, sumY) + 18;

  // ---- Charges ----
  const descW = CONTENT_W - AMOUNT_W - 20;
  const tableHeader = () => {
    pdf.rect(left, y, CONTENT_W, 20).fill(accent);
    pdf.font("Helvetica-Bold").fontSize(9).fillColor("#FFFFFF");
    pdf.text("DESCRIPTION", left + 10, y + 6, { characterSpacing: 0.8, lineBreak: false });
    pdf.text("AMOUNT", right - AMOUNT_W - 10, y + 6, { width: AMOUNT_W, align: "right", characterSpacing: 0.8, lineBreak: false });
    y += 20;
  };
  let rowIndex = 0;
  const row = (description: string, amount: string, opts: { muted?: boolean } = {}) => {
    pdf.font("Helvetica").fontSize(10);
    const h = pdf.heightOfString(description, { width: descW }) + 10;
    ensureRoom(h, () => {
      tableHeader();
      rowIndex = 0;
    });
    if (rowIndex % 2 === 1) pdf.rect(left, y, CONTENT_W, h).fill(ROW_TINT);
    pdf.font("Helvetica").fontSize(10).fillColor(INK);
    pdf.text(description, left + 10, y + 5, { width: descW });
    pdf.font(opts.muted ? "Helvetica-Oblique" : "Helvetica").fillColor(opts.muted ? MUTED : INK);
    pdf.text(amount, right - AMOUNT_W - 10, y + 5, { width: AMOUNT_W, align: "right", lineBreak: false });
    y += h;
    rowIndex++;
  };

  sectionTitle("Charges");
  tableHeader();
  for (const item of quote.lineItems) {
    row(item.description, formatMoney(item.amountCents));
  }
  for (const service of quote.includedServices) {
    row(`${service} (included)`, "No charge", { muted: true });
  }
  pdf.moveTo(left, y).lineTo(right, y).lineWidth(0.75).strokeColor(accent).stroke();
  y += 10;

  // ---- Total ----
  ensureRoom(44);
  const totalW = 240;
  pdf.roundedRect(right - totalW, y, totalW, 34, 3).fill(accent);
  pdf.font("Helvetica-Bold").fontSize(13).fillColor("#FFFFFF");
  pdf.text("Total", right - totalW + 14, y + 10, { lineBreak: false });
  pdf.text(formatMoney(quote.totalCents), right - 14 - 150, y + 10, { width: 150, align: "right", lineBreak: false });
  y += 34 + 20;

  // ---- Notes ----
  const notes = [
    ...(input.notes ?? []),
    "Gratuity is never expected but always appreciated by the crew.",
    `This estimate is valid until ${longDate.format(validUntil)}.`,
  ];
  sectionTitle("Notes");
  for (const note of notes) {
    pdf.font("Helvetica").fontSize(9.5);
    const h = pdf.heightOfString(note, { width: CONTENT_W - 12 }) + 4;
    ensureRoom(h);
    pdf.circle(left + 3, y + 5, 1.5).fill(accent);
    pdf.fillColor(INK).text(note, left + 12, y, { width: CONTENT_W - 12 });
    y += h;
  }
  y += 14;

  // ---- Acceptance ----
  ensureRoom(36);
  const sigW = CONTENT_W / 2 - 20;
  pdf.lineWidth(0.75).strokeColor(MUTED);
  pdf.moveTo(left, y + 22).lineTo(left + sigW, y + 22).stroke();
  pdf.moveTo(right - sigW, y + 22).lineTo(right, y + 22).stroke();
  pdf.font("Helvetica").fontSize(8.5).fillColor(MUTED);
  pdf.text("Customer signature", left, y + 26, { lineBreak: false });
  pdf.text("Date", right - sigW, y + 26, { lineBreak: false });

  drawFooter();
  pdf.end();
  return done;
}
