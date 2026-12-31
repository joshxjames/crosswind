// The picture tour: opens the production build in a browser, stands the
// player at a list of places and saves what is seen from each, with the
// time the page took to load and what each view costs to draw. Run with:
// npm run build, then npm run tour. The pictures go to test-results/tour.
// CI runs it for every branch it checks (.github/workflows/ci.yml), where the
// drawing is done in software: the frame times there compare one build with
// another, and say nothing about a player's machine.
const { chromium } = require("playwright");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const dist = path.resolve(process.env.DIST || "dist"),
  out = path.resolve(process.env.OUT || "test-results/tour");
const server = http.createServer((req, res) => {
  const url = req.url.split("?")[0];
  const file = path.resolve(dist, url.slice(1) || "index.html");
  if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader(
    "Content-Type",
    {
      ".js": "text/javascript",
      ".wasm": "application/wasm",
      ".html": "text/html",
      ".css": "text/css",
    }[path.extname(file)] || "application/octet-stream",
  );
  fs.createReadStream(file).pipe(res);
});
// Waits for `n` frames to be drawn, or two minutes.
const frames = (page, n) =>
  page.evaluate(
    (n) =>
      new Promise((done) => {
        const until = performance.now() + 120000;
        const next = () =>
          n-- > 0 && performance.now() < until
            ? requestAnimationFrame(next)
            : done();
        next();
      }),
    n,
  );
const deg = Math.PI / 180;
// Where to stand, which way to face (degrees round from north), how far to
// look down, the hour, a height to stand at in place of the ground's, keys to
// press there, and whether to leave the HUD out.
const stops = JSON.parse(
  fs.readFileSync(path.join(__dirname, "tour.json"), "utf8"),
);
const only = process.env.ONLY ? process.env.ONLY.split(",") : undefined;
// PART=2/4 takes every fourth stop from the second, for several at once.
const [part, parts] = (process.env.PART || "1/1").split("/").map(Number);
async function run() {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({
    channel: process.env.CHANNEL,
    args: ["--enable-unsafe-swiftshader"],
  });
  const errors = [],
    rows = [];
  try {
    const page = await browser.newPage({
      viewport: { width: 960, height: 540 },
    });
    page.setDefaultTimeout(180000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    const began = Date.now();
    await page.goto(
      "http://127.0.0.1:" + server.address().port + "/?bench&hour=11",
    );
    await page.locator("#loading").waitFor({ state: "hidden" });
    const loaded = Date.now() - began;
    await page.getByRole("tab", { name: "Settings" }).click();
    await page.selectOption("#graphics", process.env.PRESET || "medium");
    await page.getByRole("tab", { name: "Play" }).click();
    const pressed = Date.now();
    // Skipping the tutorial starts in the city.
    await page.locator("#skipTutorial").click();
    await page.waitForTimeout(3000);
    await page.locator("#loading").waitFor({ state: "hidden" });
    const entered = Date.now() - pressed;
    console.log("Menu shown after", loaded, "ms; city after", entered, "ms");
    await page.evaluate(() => window.crosswindBench.clear());
    for (const [i, s] of stops.entries()) {
      if (only && !only.includes(s.name)) continue;
      const turn = only ? only.indexOf(s.name) : i;
      if (turn % parts !== part - 1) continue;
      await page.evaluate(
        ([s, k]) => {
          window.crosswindBench.hour(s.hour ?? 11);
          window.crosswindBench.go(s.x, s.z, s.face * k, s.tilt, s.y);
        },
        [s, deg],
      );
      // To where a flock is, `off` metres short of it, or right among them.
      if (s.birds) {
        await frames(page, 6);
        const found = await page.evaluate(
          ([b, tilt]) => {
            const all = window.crosswindBench.report().flocks ?? [],
              f =
                all.find((f) => f.kind === b.kind && f.on === b.on) ??
                all.find((f) => f.on === b.on);
            if (!f) return all;
            window.crosswindBench.go(f.x, f.z - b.off, 0, tilt);
            return f;
          },
          [s.birds, s.tilt],
        );
        console.log(s.name, JSON.stringify(found));
      }
      // Before the nearest person of a kind, talking to them if there are
      // answers to give.
      if (s.meet) {
        await frames(page, 6);
        const said = await page.evaluate(
          (m) => window.crosswindBench.meet(m.kind, m.say, m.off),
          s.meet,
        );
        console.log(s.name, JSON.stringify(said));
      }
      // A group of animals put `off` metres ahead and `side` to the right.
      if (s.animals) {
        await frames(page, 6);
        await page.evaluate(
          ([a, x, z, face]) =>
            window.crosswindBench.animals(
              a.tribe,
              {
                x: x + Math.sin(face) * a.off + Math.cos(face) * (a.side ?? 0),
                z: z + Math.cos(face) * a.off - Math.sin(face) * (a.side ?? 0),
              },
              a.doing,
              a.turned === undefined ? undefined : face + a.turned,
            ),
          [s.animals, s.x, s.z, s.face * deg],
        );
      }
      // The camera by something that lives in the trees, `off` metres from it.
      await page.evaluate((l) => {
        window.crosswindBench.treeLife?.(!!l, l ?? undefined);
      }, s.life ?? null);
      if (s.life) {
        await frames(page, 4);
        const all = await page.evaluate(
          (l) => window.crosswindBench.treeLife(true, l),
          s.life,
        );
        console.log(s.name, JSON.stringify(all));
      }
      // One of them hurt, so many seconds since: now, or just before the
      // picture.
      const wound = async () =>
        console.log(
          s.name,
          JSON.stringify(
            await page.evaluate((n) => window.crosswindBench.wound(n), s.wound),
          ),
        );
      if (s.wound !== undefined && !s.late) await wound();
      for (const [id, qty] of s.give ?? [])
        await page.evaluate(
          ([id, qty]) => window.crosswindBench.give(id, qty),
          [id, qty],
        );
      // A plain picture leaves out everything that is drawn over the view.
      await page.evaluate((plain) => {
        for (const e of document.body.children)
          if (e !== document.querySelector("canvas"))
            e.style.visibility = plain ? "hidden" : "";
      }, !!s.plain);
      await frames(page, 2);
      for (const k of s.keys ?? []) await page.keyboard.press(k);
      for (const k of s.hold ?? [])
        if (k === "aim")
          await page.evaluate(() => window.crosswindBench.aim(true));
        else await page.keyboard.down(k);
      // Long enough for what is about there to be brought in, which it is a
      // little each frame, however slowly the frames come.
      await frames(page, s.frames ?? 14);
      await page
        .waitForFunction(
          () => window.crosswindBench.report().settled !== false,
          undefined,
          { timeout: 90000 },
        )
        .catch(() => console.log(s.name, "still being put up"));
      await page.evaluate(() => window.crosswindBench.reset());
      await frames(page, 3);
      if (s.late) {
        await wound();
        await frames(page, 1);
      }
      const r = await page.evaluate(() => ({
        ...window.crosswindBench.report(),
        at: window.crosswindBench.at(),
      }));
      await page.screenshot({
        path: path.join(out, s.name + ".jpg"),
        type: "jpeg",
        quality: 72,
      });
      for (const k of s.hold ?? [])
        if (k === "aim")
          await page.evaluate(() => window.crosswindBench.aim(false));
        else await page.keyboard.up(k);
      // Where the pictures themselves cannot be fetched, the log can be.
      if (process.env.LOG_PICTURES) {
        const text = fs
          .readFileSync(path.join(out, s.name + ".jpg"))
          .toString("base64");
        for (let i = 0; i < text.length; i += 3000)
          console.log("PICTURE " + s.name + " " + text.slice(i, i + 3000));
      }
      rows.push({
        stop: s.name,
        "frame ms": r.frame.mean,
        sim: r.sim.mean,
        draw: r.draw.mean,
        calls: r.calls,
        active: r.active,
        meshes: r.meshes,
        at: [r.at.x, r.at.y, r.at.z].map((v) => v.toFixed(1)).join(" "),
        state: r.at.state,
      });
    }
    console.table(rows);
    fs.writeFileSync(
      path.join(out, "tour-" + part + ".json"),
      JSON.stringify({ loaded, entered, rows, errors }, null, 1),
    );
  } catch (e) {
    console.error("Page errors:", errors.slice(0, 10));
    throw e;
  } finally {
    await browser.close();
  }
  if (errors.length) {
    console.error("Page errors:", errors.slice(0, 10));
    process.exitCode = 1;
  }
}
server.listen(0, "127.0.0.1", () =>
  run()
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => server.close()),
);
