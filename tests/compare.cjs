// Two builds side by side on one machine: how long each takes to show the
// menu and then the city, and what standing in it and running through it cost
// to draw. Run with: node tests/compare.cjs <dist before> <dist after>.
// CI draws in software (.github/workflows/ci.yml), so its frame times say
// how the two compare and nothing about a player's machine.
const { chromium } = require("playwright");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const [before, after] = process.argv.slice(2);
const types = {
  ".js": "text/javascript",
  ".wasm": "application/wasm",
  ".html": "text/html",
  ".css": "text/css",
};
const serve = (dist) =>
  new Promise((done) => {
    const root = path.resolve(dist);
    const server = http.createServer((req, res) => {
      const file = path.resolve(
        root,
        req.url.split("?")[0].slice(1) || "index.html",
      );
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) {
        res.writeHead(404).end();
        return;
      }
      res.setHeader(
        "Content-Type",
        types[path.extname(file)] || "application/octet-stream",
      );
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => done(server));
  });
async function visit(browser, build, dist, preset) {
  const server = await serve(dist),
    page = await browser.newPage({ viewport: { width: 640, height: 360 } }),
    errors = [],
    rows = [];
  page.setDefaultTimeout(240000);
  page.on("pageerror", (e) => errors.push(e.message));
  const began = Date.now();
  await page.goto(
    "http://127.0.0.1:" + server.address().port + "/?bench&hour=11",
  );
  await page.locator("#loading").waitFor({ state: "hidden" });
  const menu = Date.now() - began;
  await page.getByRole("tab", { name: "Settings" }).click();
  await page.selectOption("#graphics", preset);
  await page.getByRole("tab", { name: "Play" }).click();
  const pressed = Date.now();
  // Skipping the tutorial starts in the city.
  await page.locator("#skipTutorial").click();
  await page.waitForTimeout(2000);
  await page.locator("#loading").waitFor({ state: "hidden" });
  const city = Date.now() - pressed;
  for (const [what, keys, at] of [
    ["standing", []],
    ["running", ["w", "Shift"]],
    // Out on the moor, looking over the fields to the mountains.
    ["the moor", [], [60, 334, 0.35]],
  ]) {
    if (at)
      await page.evaluate(
        ([x, z, face]) => window.crosswindBench.go(x, z, face, 0.08),
        at,
      );
    for (const k of keys) await page.keyboard.down(k);
    await page.waitForTimeout(6000);
    await page.evaluate(() => window.crosswindBench.reset());
    await page.waitForTimeout(35000);
    const r = await page.evaluate(() => window.crosswindBench.report());
    for (const k of keys) await page.keyboard.up(k);
    rows.push({
      build,
      preset,
      what,
      "menu ms": menu,
      "city ms": city,
      "frame ms": r.frame.mean,
      p95: r.frame.p95,
      sim: r.sim.mean,
      draw: r.draw.mean,
      calls: r.calls,
      active: r.active,
      meshes: r.meshes,
      errors: errors.length,
    });
  }
  await page.close();
  server.close();
  // As they come, in case a later one fails.
  console.table(rows);
  return rows;
}
(async () => {
  const browser = await chromium.launch({
    channel: process.env.CHANNEL,
    args: ["--enable-unsafe-swiftshader"],
  });
  const rows = [];
  try {
    for (const preset of (process.env.PRESETS || "low,medium").split(","))
      for (let i = 0; i < 2; i++) {
        rows.push(...(await visit(browser, "before", before, preset)));
        rows.push(...(await visit(browser, "after", after, preset)));
      }
  } finally {
    await browser.close();
    console.table(rows);
  }
})()
  .then(() => process.exit(0))
  // A server left listening by a failed visit would keep it running for good.
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
