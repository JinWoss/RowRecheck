const { chromium } = require("@playwright/test"),
  assert = require("node:assert/strict");
const path = require("node:path"),
  { pathToFileURL } = require("node:url");
assert(process.env.KIT_PATH, "Set KIT_PATH to the extracted browser kit");
const root = path.resolve(process.env.KIT_PATH);
const url = pathToFileURL(path.join(root, "Guide.html")).href;
const workbook = require("exceljs");
async function run(channel) {
  const browser = await chromium.launch({ channel });
  try {
    console.log(channel, browser.version());
    const p = await browser.newPage({
      locale: "en-US",
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
    });
    const requests = [],
      errors = [];
    p.on("request", (req) => {
      if (/^https?:/.test(req.url())) requests.push(req.url());
    });
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(6500);
    await p.context().setOffline(true);
    await p.goto(url);
    assert.equal(await p.locator("section").count(), 18);
    await p.locator('a[href="RowRecheck.html"]').first().click();
    await p.getByText("Try sample quotes", { exact: true }).waitFor();
    const btn = (name) => p.getByRole("button", { name, exact: true }).first();
    const click = (name) => btn(name).click();
    for (const [country, method, left, right, expected] of [
      [
        "Europe",
        "Supplier quotes template",
        "eu-quotes-previous",
        "eu-quotes-current",
        "12.43",
      ],
      [
        "USA",
        "Compare tables",
        "us-orders-previous",
        "us-orders-current",
        "PO-2401",
      ],
      ["UK", "Inventory", "uk-stock-09", "uk-stock-10", "London"],
      ["UK-packs", "Inventory", "uk-stock-10", "uk-stock-11", "London"],
    ]) {
      await p.reload();
      if (method === "Inventory")
        await p.locator(".routes23 button").first().click();
      else await click(method);
      if (country === "Europe") await click("Use my files");
      for (const [i, file] of [left, right].entries()) {
        const slot = p.locator(".slot").nth(i);
        await slot
          .locator('input[type="file"]')
          .setInputFiles(path.join(root, "samples", file + ".csv"));
        await slot
          .getByText(file + ".csv", { exact: true })
          .first()
          .waitFor();
      }
      await click("Review fields");
      await click("Compare");
      await btn("Export report").waitFor();
      const event = p.waitForEvent("download");
      await click("Export report");
      const file = await event;
      const x = new workbook.Workbook();
      await x.xlsx.readFile(await file.path());
      const content = JSON.stringify(
        x.worksheets.map((s) => s.getSheetValues()),
      );
      assert.ok(content.includes(expected), country);
      assert.equal(content.match(/[一-龥]+/g), null);
      if (country === "Europe") assert(content.includes("Equivalent by rule"));
      if (country === "UK-packs") assert(content.includes("case"));
      console.log(
        country,
        x.worksheets.map((s) => s.name),
      );
    }
    assert.deepEqual(requests, []);
    assert.deepEqual(errors, []);
    console.log("No external requests or page errors");
  } finally {
    await browser.close();
  }
}
run(process.env.BROWSER_CHANNEL || "chrome").catch((e) => {
  console.log(e.message.slice(0, 530));
  process.exitCode = 1;
});
