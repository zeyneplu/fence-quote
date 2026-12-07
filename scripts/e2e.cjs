// End-to-end check of the built app in a real browser.
// Usage: BASE_URL=http://localhost:3111 APP_PASSWORD=... node scripts/e2e.cjs [screenshot-dir]
// Needs Playwright with Chromium available (not installed by this repo).
const assert = require("node:assert/strict");
const { mkdirSync } = require("node:fs");
const { chromium } = require("playwright");

(async () => {

const base = process.env.BASE_URL ?? "http://localhost:3000";
const password = process.env.APP_PASSWORD ?? "picketline-dev";
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const shot = async (name) => shots && page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });

try {
  // Login: wrong password is refused, right one opens the app.
  await page.goto(base);
  await page.getByLabel("Password").fill("definitely wrong");
  await page.getByRole("button", { name: "Log in" }).click();
  await page.getByRole("alert").waitFor();
  await shot("1-login");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();

  // Fill a two-section quote.
  const name = `E2E Customer ${Date.now()}`;
  await page.getByLabel("Customer name").fill(name);
  await page.getByLabel("Phone").fill("(555) 010-0100");
  await page.getByLabel("Email").fill(`e2e-${Date.now()}@example.com`);
  await page.getByLabel("Street address").fill("123 Sample Lane");
  await page.getByLabel("City").fill("Wylie");
  await page.getByLabel("ZIP").fill("75098");
  await page.getByLabel(/may contact/).check();
  const s1 = page.getByRole("group", { name: "Section 1" });
  await s1.getByLabel("Length (ft)").fill("100");
  await page.getByRole("button", { name: "Add section" }).click();
  const s2 = page.getByRole("group", { name: "Section 2" });
  await s2.getByLabel("Length (ft)").fill("50");
  await s2.getByLabel("Condition").selectOption("weathered");
  await page.getByLabel("Gates").fill("1");

  // 100x6 + 50x6 = 900 sq ft at $1.50 = $1,350; weathered 15% of $450 = $67.50; gate $45 => $1,462.50
  assert.equal(await page.getByTestId("total").textContent(), "$1,462.50");
  await shot("2-quote-form");

  await page.getByRole("button", { name: "Save quote" }).click();
  const pdfLink = page.getByRole("link", { name: "Open PDF" });
  await pdfLink.waitFor();
  await shot("3-saved");

  // The PDF downloads with the session cookie and is a real PDF.
  const href = await pdfLink.getAttribute("href");
  const pdf = await context.request.get(base + href);
  assert.equal(pdf.status(), 200);
  assert.equal(pdf.headers()["content-type"], "application/pdf");
  assert.equal((await pdf.body()).subarray(0, 5).toString("latin1"), "%PDF-");

  // The customer shows up in the list with the quote.
  await page.getByRole("button", { name: "Customers" }).click();
  await page.getByLabel("Search customers").fill(name);
  await shot("4-customers");
  await page.getByRole("button", { name }).click();
  await page.getByText("$1,462.50").waitFor();
  await shot("5-customer-detail");

  // Phone layout.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "New quote", exact: true }).click();
  await page.getByRole("group", { name: "Section 1" }).getByLabel("Length (ft)").fill("120");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 0, `page scrolls sideways on a phone by ${overflow}px`);
  await shot("6-phone");

  // Logging out closes the API again.
  await page.getByRole("button", { name: "Log out" }).click();
  await page.getByLabel("Password").waitFor();
  assert.equal((await context.request.get(base + "/api/customers")).status(), 401);

  assert.deepEqual(errors.filter((e) => !e.includes("401")), []);
  console.log("e2e ok");
} finally {
  await browser.close();
}
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
