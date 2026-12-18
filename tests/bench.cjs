// Benchmark: drives fixed scenarios in Chrome against the production build
// and prints frame timings. Run with: npm run build, then npm run bench.
// CAPPED=1 keeps the display's frame cap. Without it Chrome renders as fast
// as it can, which shows headroom rather than what a player sees.
const { chromium } = require("playwright");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const server = http.createServer((req, res) => {
  const url = req.url.split("?")[0];
  const file = path.resolve("dist", url.slice(1) || "index.html");
  if (!file.startsWith(path.resolve("dist")) || !fs.existsSync(file)) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader(
    "Content-Type",
    {
      ".js": "text/javascript",
      ".wasm": "application/wasm",
      ".html": "text/html",
    }[path.extname(file)] || "application/octet-stream",
  );
  fs.createReadStream(file).pipe(res);
});
const scenarios = [
  { name: "Yard, running", area: "#yard", keys: ["w"], seconds: 6 },
  { name: "Combat range, firing", area: "#range", fire: true, seconds: 6 },
  { name: "Patrol district, under attack", area: "#district", seconds: 8 },
  {
    name: "City, sprinting through chunks",
    area: "#city",
    keys: ["w", "Shift"],
    seconds: 14,
  },
  {
    name: "City at night",
    area: "#city",
    keys: ["w", "Shift"],
    seconds: 14,
    hour: 23,
  },
];
const presets = (process.env.PRESETS || "low,medium,high").split(",");
async function run() {
  const capped = !!process.env.CAPPED;
  const browser = await chromium.launch({
    channel: process.env.CHANNEL,
    headless: !process.env.HEADED,
    args: capped
      ? ["--enable-unsafe-swiftshader"]
      : [
          "--enable-unsafe-swiftshader",
          "--disable-gpu-vsync",
          "--disable-frame-rate-limit",
        ],
  });
  const rows = [];
  let renderer = "";
  try {
    for (const preset of presets)
      for (const s of scenarios) {
        const page = await browser.newPage({
          viewport: { width: 1280, height: 720 },
        });
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        await page.goto(
          "http://127.0.0.1:" +
            server.address().port +
            "/?bench" +
            (s.hour ? "&hour=" + s.hour : ""),
        );
        await page.locator("#loading").waitFor({ state: "hidden" });
        await page.getByRole("tab", { name: "Settings" }).click();
        await page.selectOption("#graphics", preset);
        await page.getByRole("tab", { name: "Play" }).click();
        await page.locator(s.area).click();
        for (const k of s.keys ?? []) await page.keyboard.down(k);
        // Let shaders compile and the first chunks load before measuring.
        await page.waitForTimeout(2500);
        await page.evaluate(() => window.crosswindBench.reset());
        const end = Date.now() + s.seconds * 1000;
        while (Date.now() < end) {
          if (s.fire) {
            await page.mouse.down();
            await page.mouse.up();
          }
          await page.waitForTimeout(200);
        }
        const r = await page.evaluate(() => window.crosswindBench.report());
        for (const k of s.keys ?? []) await page.keyboard.up(k);
        renderer = r.renderer;
        rows.push({
          preset,
          scenario: s.name,
          fps: Math.round(1000 / r.frame.mean),
          "frame ms": r.frame.mean,
          p95: r.frame.p95,
          p99: r.frame.p99,
          max: r.frame.max,
          sim: r.sim.mean,
          draw: r.draw.mean,
          hud: r.hud.mean,
          "gpu ms": Math.round(r.gpu * 100) / 100,
          calls: r.calls,
          active: r.active,
          meshes: r.meshes,
          errors: errors.length,
        });
        await page.close();
      }
  } finally {
    await browser.close();
  }
  console.log("Renderer:", renderer);
  console.log("Window 1280 x 720,", capped ? "frame cap on" : "frame cap off");
  console.table(rows);
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(rows));
}
server.listen(0, "127.0.0.1", () =>
  run()
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => server.close()),
);
