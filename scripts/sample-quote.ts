// Renders a sample quote PDF to out/sample-quote.pdf.
// Branding comes from the git-ignored branding.local/ folder when present
// (branding.json + logo.png), otherwise a neutral default is used.
// The customer is fictional.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { calculateQuote, DEFAULT_PRICE_LIST, formatCents } from "@picketline/core";
import { renderQuotePdf, type Branding } from "@picketline/pdf";

let branding: Branding = { businessName: "Picketline (demo)", tagline: "Sample quote" };
if (existsSync("branding.local/branding.json")) {
  branding = JSON.parse(readFileSync("branding.local/branding.json", "utf8")) as Branding;
}
if (existsSync("branding.local/logo.png")) {
  branding.logoPng = readFileSync("branding.local/logo.png");
}

const quote = calculateQuote(
  {
    sections: [
      { label: "Back fence", lengthFt: 90, heightFt: 6, sides: 1, condition: "weathered" },
      { label: "Left side", lengthFt: 45, heightFt: 6, sides: 1, condition: "good" },
      { label: "Right side", lengthFt: 45, heightFt: 6, sides: 1, condition: "good" },
    ],
    gates: 1,
    paymentMethod: "cash",
    paintId: "pecan",
  },
  DEFAULT_PRICE_LIST,
);

const pdf = await renderQuotePdf({
  quote,
  quoteNumber: "Q-0001",
  issuedOn: new Date().toISOString().slice(0, 10),
  validDays: 30,
  customer: {
    name: "Jordan Example",
    addressLines: ["123 Sample Lane", "Wylie, TX 75098"],
    phone: "(555) 010-0100",
    email: "jordan@example.com",
  },
  branding,
  notes: [
    "Price shown is for payment in cash. Paying by Zelle adds " +
      formatCents(DEFAULT_PRICE_LIST.paymentSurchargeCents.zelle) + ".",
    "Measurements were taken on site. Final price may change if the fence differs from what was measured.",
  ],
});
mkdirSync("out", { recursive: true });
writeFileSync("out/sample-quote.pdf", pdf);
console.log("wrote out/sample-quote.pdf", pdf.length, "bytes");
