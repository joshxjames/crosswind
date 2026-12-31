// Builds side by side on one machine: how long each takes to show the menu
// and then the city and where that time goes, and what standing, turning and
// travelling cost in Crosswind, on the hills, in Leeward and in a forest:
// frame time, what is drawn, what of it is out of view, and memory. Run with:
// node tests/compare.cjs <dist before> <dist after>, with PRESETS, PLACES
// and VISITS to do less or more of it.
// CI draws in software (.github/workflows/ci.yml), so its frame times say
// how the two compare and nothing about a player's machine. The picture is
// kept small there so that the game's own work is not lost in the drawing.
const { chromium } = require("playwright");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const builds = process.argv.slice(2);
const names = ["before", "after"];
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
// Waits for `n` frames, or a while. With `by`, each frame moves on by that
// many metres and turns by that much, so that every build is taken over the
// same ground in the same number of frames however fast it draws them.
const frames = (page, n, from, by) =>
  page.evaluate(
    ([n, from, by]) =>
      new Promise((done) => {
        const until = performance.now() + 60000;
        let k = 0;
        const next = () => {
          if (k >= n || performance.now() > until) return done(k);
          if (by)
            window.crosswindBench.go(
              from.x + by.x * k,
              from.z + by.z * k,
              from.face + by.face * k,
            );
          k++;
          requestAnimationFrame(next);
        };
        next();
      }),
    [n, from, by],
  );
const places = [
  { name: "Crosswind", x: 64, z: -52, face: 0 },
  { name: "Hills", x: 80, z: 330, face: 0 },
  { name: "Leeward", x: 128, z: 790, face: 0 },
  // In among the trees, and out of them again as it rides.
  { name: "Forest", x: -205, z: 180, face: 0 },
].filter(
  (p) => !process.env.PLACES || process.env.PLACES.split(",").includes(p.name),
);
const ways = [
  { name: "standing", n: 5 },
  // Round once in eight frames: a flick of the mouse.
  { name: "turning", n: 8, by: { x: 0, z: 0, face: Math.PI / 4 } },
  // Many times a gallop, so that a few frames cover some streets: the worst
  // frame here is far worse than one in play.
  { name: "riding", n: 16, by: { x: 0, z: 4, face: 0 } },
];
async function visit(browser, build, dist, preset) {
  const server = await serve(dist),
    page = await browser.newPage({ viewport: { width: 320, height: 180 } }),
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
  const steps = await page.evaluate(() => window.crosswindBench.steps?.());
  console.log(build, preset, "menu", menu, "ms, city", city, "ms");
  if (steps)
    console.log(steps.map((s) => s.step + " " + s.ms).join(" | "));
  await page.evaluate(() => window.crosswindBench.clear?.());
  // Builds from before the bench could travel are only timed loading.
  const travels = await page.evaluate(() => !!window.crosswindBench.go);
  for (const place of travels ? places : []) {
    await frames(page, 10, place, { x: 0, z: 0, face: 0 });
    for (const way of ways) {
      const made = await page.evaluate(() => {
        window.crosswindBench.reset();
        window.known = new Set(window.crosswindBench.programs?.());
        return window.crosswindBench.report().programs;
      });
      const drawn = await frames(
        page,
        way.n,
        place,
        way.by ?? { x: 0, z: 0, face: 0 },
      );
      const { r, held, heap } = await page.evaluate(() => ({
        r: window.crosswindBench.report(),
        held: window.crosswindBench.census?.() ?? [],
        heap: performance.memory?.usedJSHeapSize ?? 0,
      }));
      // What was drawn with any shader built meanwhile.
      for (const meshes of await page.evaluate(() =>
        (window.crosswindBench.programs?.() ?? [])
          .filter((k) => !window.known.has(k))
          .map(
            (k) =>
              k.slice(0, 24) +
              " " +
              window.crosswindBench.drawnWith(k).slice(0, 12).join(", "),
          ),
      ))
        console.log(build, preset, place.name, way.name, "built", meshes);
      const sum = (k) => Math.round(held.reduce((a, t) => a + t[k], 0));
      rows.push({
        build,
        preset,
        place: place.name,
        way: way.name,
        frames: drawn,
        "frame ms": r.frame.mean,
        worst: r.frame.max,
        sim: r.sim.mean,
        draw: r.draw.mean,
        "draw worst": r.draw.max,
        calls: r.calls,
        active: r.active,
        meshes: r.meshes,
        "k tris": sum("sent"),
        unseen: sum("unseen"),
        "geometry MB": sum("mb"),
        // Shaders built meanwhile.
        shaders: r.programs - made,
        "script MB": Math.round(heap / 1e6),
        errors: errors.length,
      });
      if (r.laps)
        console.log(
          build,
          preset,
          place.name,
          way.name,
          "choosing",
          Math.round((r.choosing ?? 0) * 10) / 10,
          "targets",
          Math.round((r.targets ?? 0) * 10) / 10,
          Object.entries(r.laps)
            .map(([k, v]) => k + " " + v.mean + " (" + v.worst + ")")
            .join(" | "),
        );
      if (way.name === "standing" && held.length)
        console.table(held.slice(0, 26));
    }
  }
  await page.close();
  server.close();
  // As they come, in case a later one fails.
  console.table(rows);
  if (errors.length) console.log(errors.slice(0, 5));
  return rows;
}
(async () => {
  const browser = await chromium.launch({
    channel: process.env.CHANNEL,
    args: ["--enable-unsafe-swiftshader", "--enable-precise-memory-info"],
  });
  const rows = [];
  try {
    for (const preset of (process.env.PRESETS || "low,medium").split(","))
      for (let i = 0; i < Number(process.env.VISITS || 1); i++)
        for (const [b, dist] of builds.entries())
          rows.push(...(await visit(browser, names[b], dist, preset)));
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
