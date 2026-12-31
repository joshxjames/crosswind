const { chromium } = require("playwright");
const assert = require("node:assert/strict");
// Waits scale on slow machines (CI draws in software): E2E_SLOW=4.
const slow = Number(process.env.E2E_SLOW) || 1;
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const server = http.createServer((req, res) => {
  const url = req.url.split("?")[0];
  const file = path.resolve("dist", url.slice(6) || "index.html");
  if (
    !url.startsWith("/yard/") ||
    !file.startsWith(path.resolve("dist") + path.sep) ||
    !fs.existsSync(file)
  ) {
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
async function run() {
  const browser = await chromium.launch({
    channel: process.env.CHANNEL,
    // SOFTWARE=1 draws without the GPU, as on the CI runner.
    args: [
      "--enable-unsafe-swiftshader",
      ...(process.env.SOFTWARE
        ? ["--use-angle=swiftshader", "--disable-gpu"]
        : []),
    ],
  });
  let page;
  const errors = [];
  try {
    page = await browser.newPage({
      viewport: { width: 900, height: 600 },
    });
    page.setDefaultTimeout(30000 * slow);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    const home =
      process.env.FILE ||
      "http://127.0.0.1:" + server.address().port + "/yard/";
    await page.goto(home);
    // Telemetry is hidden until F3, so read its text rather than what shows.
    const status = () =>
      page.evaluate(() => document.querySelector("pre").textContent);
    const text = (selector) => page.locator(selector).innerText();
    // The loading screen gives way to a main menu: New game, no Continue.
    await page
      .locator("#loading")
      .waitFor({ state: "hidden", timeout: 12000 * slow })
      .catch(async (e) => {
        console.error(
          (await page.locator("body").innerText()).slice(0, 400),
          errors.slice(0, 3),
        );
        throw e;
      });
    assert.equal(await text("#start"), "New game");
    assert.equal(await page.locator("#resume").isVisible(), false);
    assert.equal(await page.locator("pre").isVisible(), false);
    // The practice areas are not on the menu: the tutorial is, and so is
    // skipping it.
    assert.equal(await page.locator("#practice").isVisible(), false);
    assert.equal(await text("#tutorial"), "Tutorial");
    assert.ok(await page.locator("#skipTutorial").isVisible());
    // ?areas shows the practice areas for testing.
    await page.goto(home + "?areas");
    await page
      .locator("#loading")
      .waitFor({ state: "hidden", timeout: 12000 * slow });
    assert.ok(await page.locator("#practice").isVisible());
    // Settings and Controls are tabs of the same menu.
    await page.getByRole("tab", { name: "Controls" }).click();
    assert.match(await text("#keys"), /Hold to climb and mantle/);
    assert.equal(await text('[data-action="collect"]'), "G");
    assert.equal(await page.locator("#start").isVisible(), false);
    await page.getByRole("tab", { name: "Settings" }).click();
    assert.equal(await page.locator("#volMusic").inputValue(), "50");
    await page.getByRole("tab", { name: "Play" }).click();
    // New game opens the tutorial. Leaving for free play ends it.
    await page.locator("#start").click();
    const lesson = (value) =>
      page.waitForFunction(
        (v) => document.querySelector("#lesson").textContent.includes(v),
        value,
        { timeout: 6000 * slow },
      );
    await lesson("TUTORIAL  1/");
    await lesson("Move the mouse to look around.");
    // The controls bar shows only while Tab is held, and a line says so.
    await page.locator("#tabHint").waitFor({ state: "visible" });
    assert.equal(await text("#tabHint"), "Hold Tab for controls");
    assert.equal(await page.locator("footer").isVisible(), false);
    await page.keyboard.down("Tab");
    await page.locator("footer").waitFor({ state: "visible" });
    assert.match(await text("footer"), /G COLLECT/);
    assert.equal(await page.locator("#tabHint").isVisible(), false);
    await page.keyboard.up("Tab");
    await page.locator("footer").waitFor({ state: "hidden" });
    // Enter skips a step; the next one names its keys.
    await page.keyboard.press("Enter");
    await lesson("Walk with W A S D.");
    // These parts of the HUD change when the next frame is drawn, so wait
    // for them rather than checking at once.
    await page.locator("#minimap").waitFor({ state: "visible" });
    assert.match(await text("#resources"), /Wood\s*180/i);
    assert.match(await text("#healthText"), /^100$/);
    await page.keyboard.press("p");
    await page.getByText("Paused").waitFor();
    await page.locator("#minimap").waitFor({ state: "hidden" });
    assert.equal(await text("#skipTutorial"), "End tutorial");
    assert.equal(await text("#tutorial"), "Restart tutorial");
    await page.locator("#yard").click();
    await page.locator("#lesson").waitFor({ state: "hidden" });
    // Models from the asset pipeline are loaded before play starts.
    assert.match(
      await status(),
      /ASSETS {2}47 models \/ 55 files \/ 4 figures/,
    );
    // The graphics preset and the time of day are on the telemetry panel.
    assert.match(
      await status(),
      /GFX {2}(minimal|low|light|medium) {3}\/ {3}09:[0-5]\d/,
    );
    console.log(
      await status(),
      "locked",
      await page.evaluate(() => !!document.pointerLockElement),
    );
    // SMOKE=1 stops here: the game loaded, the menu, tutorial and controls
    // bar work and play started without page errors. The rest drives play
    // with timed key holds, which a machine drawing in software (the CI
    // runner, a few frames a second) cannot keep up with.
    if (process.env.SMOKE) {
      assert.deepEqual(errors, []);
      console.log("SMOKE PASS");
      return;
    }
    // Moving is a walk until a tap of Shift turns running on.
    await page.keyboard.press("Shift");
    await page.keyboard.down("w");
    // The animation controller follows the movement state.
    await page.waitForFunction(() =>
      document.querySelector("pre").textContent.includes("ANIM  run"),
    );
    await page.waitForFunction(
      () =>
        document.querySelector("pre").textContent.endsWith("4.10") ||
        +document.querySelector("pre").textContent.split("   ").pop() > 4,
    );
    await page.waitForTimeout(350);
    await page.keyboard.up("w");
    console.log(await status());
    assert.match(await status(), /4\.1\d$/);
    // Sound is running and the run to the step was heard as footsteps.
    const played = async () =>
      Number((await status()).match(/AUDIO {2}running .* (\d+) played/)?.[1]);
    const steps = await played();
    assert.ok(steps >= 4, "footsteps played: " + steps);
    await page.keyboard.press("Space");
    await page.waitForFunction(() =>
      document.querySelector("pre").textContent.includes("AIR"),
    );
    await page.keyboard.down("w");
    await page.waitForFunction(() =>
      document.querySelector("pre").textContent.includes("GROUND"),
    );
    await page.keyboard.up("w");
    console.log(await status());
    await page.keyboard.press("p");
    await page.getByText("Paused").waitFor();
    const before = (await status()).split("\n").pop();
    await page.waitForTimeout(200);
    assert.equal((await status()).split("\n").pop(), before);
    await page.locator("#restart").click();
    await page.waitForFunction(() =>
      document.querySelector("pre").textContent.endsWith("-2.00"),
    );
    await page.keyboard.press("p");
    await page.getByText("Resume").click();
    await page.keyboard.down("c");
    await page.waitForFunction(() =>
      document.querySelector("aside output").textContent.includes("Crouch"),
    );
    await page.waitForFunction(() =>
      document.querySelector("pre").textContent.includes("ANIM  crouch"),
    );
    await page.keyboard.up("c");
    await page.keyboard.press("q");
    await page.mouse.wheel(0, 100);
    await page.mouse.down({ button: "right" });
    await page.waitForFunction(() =>
      document
        .querySelector("pre")
        .textContent.includes("47 FOV / Left / 5.5 m"),
    );
    await page.mouse.up({ button: "right" });
    await page.keyboard.down("Shift");
    await page.keyboard.down("d");
    await page.waitForFunction(
      () => document.querySelector("#stamina").value < 95,
    );
    assert.match(await page.locator("aside output").innerText(), /sprint/i);
    await page.keyboard.up("d");
    await page.keyboard.up("Shift");
    await page.keyboard.press("r");
    await page.keyboard.press("p");
    await page.getByRole("tab", { name: "Settings" }).click();
    await page.locator("#field").focus();
    await page.keyboard.press("End");
    await page.getByRole("tab", { name: "Play" }).click();
    await page.getByText("Resume").click();
    await page.waitForFunction(() =>
      document.querySelector("pre").textContent.includes("90 FOV"),
    );
    await page.keyboard.down("e");
    await page.keyboard.down("w");
    await page.waitForFunction(
      () =>
        document.querySelector("aside output").textContent.includes("Mantle"),
      null,
      { timeout: 6000 * slow },
    );
    await page.keyboard.up("w");
    await page.keyboard.up("e");
    await page.waitForFunction(
      () =>
        document.querySelector("pre").textContent.includes("0.90   ") &&
        document.querySelector("pre").textContent.includes("GROUND"),
      null,
      { timeout: 3000 * slow },
    );
    await page.keyboard.press("f");
    await page.waitForFunction(
      () => document.querySelector("aside output").textContent.includes("Roll"),
      null,
      { timeout: 2500 * slow },
    );
    // Drive only normal keyboard events, synchronised to the visible telemetry.
    await page.keyboard.press("r");
    await page.waitForFunction(() =>
      document.querySelector("pre").textContent.endsWith("-2.00"),
    );
    const circuit = () =>
      page.evaluate(
        () =>
          new Promise((resolve) => {
            const emit = (code, down) =>
              window.dispatchEvent(
                new KeyboardEvent(down ? "keydown" : "keyup", { code }),
              );
            const tap = (code) => {
              emit(code, true);
              emit(code, false);
            };
            const seen = new Set();
            const start = performance.now();
            let stage = 0,
              retapped = false;
            // The route is run: a tap of Shift turns running on.
            tap("ShiftLeft");
            emit("KeyW", true);
            emit("KeyE", true);
            function check() {
              const [x, y, z] = document
                .querySelector("pre")
                .textContent.split("\n")
                .pop()
                .trim()
                .split(/ +/)
                .map(Number);
              const state = document
                .querySelector("aside output")
                .textContent.split(" / ")[1];
              seen.add(state);
              // A tap toggles the run, so whether it runs depends on what came
              // before: tap again if it walks.
              if (stage === 0 && state === "Walk" && !retapped) {
                tap("ShiftLeft");
                retapped = true;
              }
              if (stage === 0 && z >= 6.3) {
                emit("KeyE", false);
                tap("Space");
                stage++;
              }
              if (stage === 1 && z >= 11.45) {
                emit("KeyE", true);
                tap("Space");
                stage++;
              }
              if (stage === 2 && z >= 14) {
                emit("KeyE", false);
                stage++;
              }
              if (stage === 3 && z >= 16.45) {
                tap("Space");
                stage++;
              }
              if (stage === 4 && z >= 20.55) {
                emit("KeyW", false);
                emit("KeyA", true);
                stage++;
              }
              if (stage === 5 && x <= -8.8) {
                emit("KeyA", false);
                tap("KeyV");
                stage++;
              }
              if (
                state === "SoftLanding" ||
                performance.now() - start > 11000
              ) {
                resolve({ stage, x, y, z, seen: [...seen] });
                return;
              }
              requestAnimationFrame(check);
            }
            check();
          }),
      );
    const route = await circuit();
    console.log(route);
    // Climbing onto the steps from a run is a RunMantle (src/parkourWarp.ts).
    for (const name of ["Mantle", "Swing", "Balance", "Dive", "SoftLanding"])
      assert.ok(
        route.seen.some((s) => s === name || s === "Run" + name),
        name,
      );

    await page.keyboard.press("b");
    const hud = async (text) =>
      page.waitForFunction(
        (value) =>
          ["article", "#toasts", "#prompt"].some((s) =>
            document.querySelector(s).innerText.includes(value),
          ),
        text,
        { timeout: 4000 * slow },
      );
    // The range starts with the bow slung: one arrow nocked, twelve spare.
    await hud("1 / 12");
    await page.waitForFunction(() =>
      /ANIM  idle(?! \+ aim)/.test(document.querySelector("pre").textContent),
    );
    await page.waitForTimeout(250);
    // A click is a snap shot: the bow comes round from the back and looses
    // as soon as it is in hand, then stays drawn.
    for (const value of ["45 HP", "Bots 1/3"]) {
      await page.mouse.down();
      await page.mouse.up();
      await hud(value);
      await page.waitForTimeout(900);
    }
    await hud("1 / 10");
    // A practice bomb: lit, thrown in an arc, and one fewer left.
    await page.keyboard.press("k");
    await hud("Bomb lit");
    await page.waitForFunction(() =>
      /Bomb\s*2\/3/i.test(document.querySelector("#resources").innerText),
    );
    await page.waitForFunction(() =>
      document.querySelector("pre").textContent.includes("+ throw"),
    );
    await page.keyboard.press("2");
    await page.waitForFunction(() =>
      document.querySelector("strong").textContent.startsWith("Sword"),
    );
    await page.keyboard.press("r");
    await hud("Bots 0/3");
    await page.keyboard.press("p");
    await page.getByText("Construction yard", { exact: true }).click();
    const built = async (text) =>
      page.waitForFunction(
        (value) => document.querySelector("#builder").innerText.includes(value),
        text,
        { timeout: 4000 * slow },
      );
    const place = async () => {
      await page.mouse.down();
      await page.mouse.up();
    };
    await built("Wood Wall");
    await page.keyboard.press("6");
    await built("Wood Platform");
    await place();
    await built("1 built");
    await place();
    await built("2 built");
    await page.keyboard.press("5");
    await page.keyboard.press("PageUp");
    await place();
    await built("3 built");
    await page.keyboard.press("z");
    await page.keyboard.down("w");
    await page.keyboard.down("e");
    // Jump for the first ledge, then climb ledge to ledge to the roof.
    await page.keyboard.press("Space");
    await page.waitForFunction(
      () =>
        document.querySelector("pre").textContent.includes("6.24   ") &&
        document.querySelector("pre").textContent.includes("GROUND"),
      null,
      { timeout: 12000 * slow },
    );
    await page.keyboard.up("w");
    await page.keyboard.up("e");
    console.log("Roof", await status());
    await page.keyboard.press("r");
    await built("0 built");
    await page.keyboard.press("m");
    await built("Stone Wall");
    await place();
    await built("720/720 HP");
    await page.keyboard.press("9");
    await page.keyboard.press("j");
    await built("Door 648/648 HP");
    await page.keyboard.press("u");
    await built("U Close");
    await page.keyboard.press("u");
    await built("U Open");
    await page.keyboard.press("Delete");
    await built("0 built");
    await page.keyboard.press("r");
    await built("Wood Wall");
    await place();
    await built("1 built");
    // The aimed piece is in reach: the panel offers removal. The real key
    // takes it away and refunds half; Backspace and right mouse do the same.
    await built("Right mouse / Delete Remove");
    await page.keyboard.press("Delete");
    await built("0 built");
    await built("Removed Wall");
    await place();
    await built("1 built");
    await page.keyboard.press("Backspace");
    await built("0 built");
    await place();
    await built("1 built");
    // Right mouse removes once per press and stays in build mode. Held, it
    // takes nothing more: the piece placed under it survives.
    await page.mouse.down({ button: "right" });
    await built("0 built");
    await place();
    await built("1 built");
    await page.waitForTimeout(300);
    await built("1 built");
    await page.mouse.up({ button: "right" });
    await page.keyboard.press("z");
    // Built walls are sturdy: a wood wall takes two bombs at its foot. Each
    // burns for three seconds before it goes off.
    let destroyed = false;
    for (let i = 0; i < 3 && !destroyed; i++) {
      await page.keyboard.press("k");
      await hud("Bomb lit");
      destroyed = await hud("Structure destroyed").then(
        () => true,
        () => false,
      );
    }
    assert.ok(destroyed, "Bombs brought the wall down");
    await page.keyboard.press("z");
    await built("0 built");
    console.log("Placement, edit, removal and destruction passed");
    await page.keyboard.press("p");
    await page.getByText("Supply depot", { exact: true }).click();
    await hud("Open supply chest");
    await page.keyboard.press("g");
    await hud("Medkit");
    await page.keyboard.press("i");
    const card = (name) =>
      page.locator("#pack main button").filter({ hasText: name });
    assert.match(await card("Arrows").textContent(), /6$/);
    // Bombs are capped and none are found: the card reads 0 of 3, and the
    // old bomb ingredients are not shown at all.
    assert.match(await card("Bomb").textContent(), /× 0 \/ 3$/);
    assert.equal(await card("Saltpetre").isVisible(), false);
    assert.match(await card("Bandage").textContent(), /4$/);
    await card("Wood").click();
    await page.locator("#discard").click();
    assert.match(await card("Wood").textContent(), /170$/);
    await page.locator("#closePack").click();
    await page.keyboard.press("z");
    await built("Wood 170");
    await page.keyboard.press("z");
    await page.keyboard.press("g");
    await hud("+10 Wood");
    await page.keyboard.down("d");
    await page.waitForFunction(
      () =>
        Number(
          document
            .querySelector("pre")
            .textContent.split("\n")
            .pop()
            .split(" ")[0],
        ) >= 14.65,
      null,
      { timeout: 4000 * slow },
    );
    await page.keyboard.up("d");
    await page.keyboard.press("g");
    await hud("+12 Wood");
    await page.keyboard.press("i");
    assert.match(await card("Wood").textContent(), /192$/);
    await card("Arrows").click();
    await page.locator("#all").click();
    assert.match(await card("Arrows").textContent(), /× 0$/);
    await card("Fists").click();
    await page.locator("#use").click();
    await page.keyboard.press("i");
    await page.waitForFunction(() =>
      document.querySelector("strong").textContent.startsWith("Fists"),
    );
    await page.keyboard.press("g");
    await hud("+6 Arrows");
    console.log(
      "Chest, drop, recovery, harvesting, equipment and shared counts passed",
    );
    await page.keyboard.press("p");
    await page.locator("#district").click();
    const state = async (text) =>
      page.waitForFunction(
        (x) => document.querySelector("#intel").textContent.includes(x),
        text,
        { timeout: 8500 * slow },
      );
    await state("Pursue");
    await hud("Hostiles 4/4");
    await state("Attack");
    await page.waitForFunction(
      () => document.querySelector("#health").value < 100,
      null,
      { timeout: 3500 * slow },
    );
    await page.keyboard.press("r");
    await state("Suspicious");
    // Two arrows bring the guard down. Allow for one that misses.
    for (let i = 0; i < 5; i++) {
      await place();
      const down = await page
        .waitForFunction(
          () => document.querySelector("strong").innerText.includes("3/4"),
          null,
          { timeout: 900 * slow },
        )
        .then(
          () => true,
          () => false,
        );
      if (down) break;
    }
    await hud("Hostiles 3/4");
    await page.keyboard.press("b");
    await hud("Bots 0/3");
    console.log(
      "Patrol detection, pursuit, attack, defeat and switching modes passed",
    );
    await page.keyboard.press("p");
    await page.locator("#city").click();
    await page.keyboard.press("m");
    await page.locator("#atlas").waitFor({ state: "visible" });
    await page.keyboard.press("m");
    await page.locator("#atlas").waitFor({ state: "hidden" });
    await page.keyboard.press("Shift");
    await page.keyboard.down("w");
    await page.waitForFunction(
      () => document.querySelector("#survey").textContent.includes("2/3"),
      null,
      { timeout: 18000 * slow },
    );
    await page.keyboard.up("w");
    await page.keyboard.press("r");
    await page.waitForFunction(() =>
      document.querySelector("#survey").textContent.includes("0/3"),
    );
    console.log(
      "City map, chunk crossing, two survey regions and reset passed",
    );
    await page.keyboard.press("p");
    await page.locator("#stealth").click();
    await page.keyboard.down("c");
    await page.waitForFunction(
      () =>
        document.querySelector("#guide").textContent.includes("Concealed") &&
        document.querySelector("#prompt").textContent === "[J] Assassinate" &&
        !document.querySelector("#prompt").hidden,
    );
    await page.keyboard.press("j");
    await hud("Hostiles 3/4");
    // The body is let down before the hands are free again.
    await page.waitForTimeout(1500);
    await page.keyboard.up("c");
    await page.keyboard.press("n");
    await page.waitForFunction(() =>
      document.querySelector("#guide").textContent.includes("Lure"),
    );
    console.log("Concealment, rear takedown and distraction passed");

    // Missions, progression and saved progress.
    const job = (name) =>
      page.locator("#jobs button").filter({ hasText: name });
    await page.keyboard.press("p");
    // Three landmarks were discovered during the city survey above.
    assert.match(await text("#career"), /LV 1 +45 \/ 150 XP/);
    await page.locator("#missions").click();
    assert.match(await job("Clear the range").innerText(), /Locked/i);
    assert.match(await text("#briefing"), /yard course/);
    await page.locator("#begin").click();
    await page.waitForFunction(() =>
      document
        .querySelector("#tracker")
        .textContent.includes("\u25b8 Mantle onto the roof steps"),
    );
    await circuit();
    await page.getByText("Mission complete").waitFor();
    assert.match(await text("section p"), /Rooftop circuit +\+200 XP/);
    assert.match(await text("section p"), /Unlocked Quick hands/);
    assert.match(
      await text("#career"),
      /LV 2 +245 \/ 450 XP .* 1 upgrade point/,
    );
    await page.locator("#missions").click();
    assert.match(await job("Rooftop circuit").innerText(), /Complete/i);
    const bow = page.locator("#shop button").filter({ hasText: "Bow" });
    await bow.click();
    assert.match(await bow.innerText(), /Rank 1 \/ 3/i);
    assert.ok(await bow.isDisabled());
    await job("Clear the range").click();
    await page.locator("#begin").click();
    await hud("1 / 12");
    await page.waitForTimeout(250);
    await place();
    // An upgraded bow hits for 63 instead of 55.
    await hud("37 HP");
    console.log("Mission completion, levelling, unlocks and upgrades passed");

    // Closing the page mid-mission keeps the career and the checkpoint.
    await page.reload();
    await page.getByText("Continue: Clear the range").click();
    await page.waitForFunction(() =>
      document.querySelector("#tracker").textContent.includes("bots  0/3"),
    );
    assert.match(await text("#rank"), /LV 2 +245 \/ 450 XP/);
    await hud("1 / 12");
    await page.waitForTimeout(250);
    for (const value of ["37 HP", "Bots 1/3"]) {
      await place();
      await hud(value);
      await page.waitForTimeout(900);
    }
    await page.waitForFunction(() =>
      document.querySelector("#tracker").textContent.includes("bots  1/3"),
    );
    await page.keyboard.press("b");
    await page.keyboard.press("p");
    assert.equal(await page.locator("#resume").isVisible(), false);
    console.log("Page reload, continue and abandon passed");

    // With a career and no checkpoint the main menu offers a plain
    // Continue, and New game asks before it erases anything.
    await page.waitForTimeout(300);
    await page.reload();
    await page.locator("#loading").waitFor({ state: "hidden" });
    assert.equal(await text("#resume"), "Continue");
    await page.locator("#start").click();
    assert.match(await text("#start"), /Erase progress and start over/);
    assert.ok(await page.locator("#menu").isVisible());
    await page.locator("#resume").click();
    assert.match(await text("#rank"), /LV 2 +245 \/ 450 XP/);
    await page.locator("#tracker").waitFor({ state: "hidden" });
    console.log("Main menu continue and new game confirmation passed");

    // A damaged save is set aside and replaced without stopping the game.
    const store = (value) =>
      page.evaluate(
        (data) =>
          new Promise((resolve, reject) => {
            const open = indexedDB.open("crosswind", 1);
            open.onerror = () => reject(open.error);
            open.onsuccess = () => {
              const tx = open.result.transaction("state", "readwrite");
              if (data) tx.objectStore("state").put(data, "save");
              const copy = tx.objectStore("state").get("save.corrupt");
              tx.oncomplete = () => resolve(copy.result);
            };
          }),
        value,
      );
    await store({ version: 1, profile: "scrambled" });
    await page.reload();
    await page.locator("#loading").waitFor({ state: "hidden" });
    assert.match(await text("#career"), /LV 1 +0 \/ 150 XP/);
    assert.match(await text("#career"), /Saved progress was damaged/);
    assert.deepEqual(await store(), { version: 1, profile: "scrambled" });
    console.log("Corrupt save recovery passed");

    // Crafting spends materials and the gadget mission is on the board.
    await page.locator("#yard").click();
    await page.keyboard.press("i");
    assert.match(await card("Bandage").textContent(), /2$/);
    await page.locator("#craft button").first().click();
    assert.match(await card("Bandage").textContent(), /3$/);
    assert.match(await card("Wood").textContent(), /170$/);
    assert.ok(await page.locator("#craft button").nth(1).isEnabled());
    assert.ok(await page.locator("#craft button").nth(2).isEnabled());
    // Bombs are bought, not made: the workbench has no bomb or powder
    // recipe, the pack says where to buy them, and with none to throw the
    // bomb key points to the smithy.
    assert.equal(await page.locator("#craft button").count(), 3);
    assert.doesNotMatch(await text("#craft"), /Bomb|powder|Charcoal|Fuse/);
    assert.match(await text("#bombHelp"), /smithy on Shop Row/);
    await page.keyboard.press("i");
    await page.keyboard.press("k");
    await hud("No bombs - buy them at the smithy on Shop Row");
    await page.keyboard.press("p");
    await page.locator("#missions").click();
    assert.match(await job("Wire and wing").innerText(), /Locked/i);
    assert.match(await job("Break in").innerText(), /Locked/i);
    assert.match(await job("Salvage").innerText(), /Locked/i);
    await page.locator("#closeBoard").click();
    console.log("Crafting, bombs and side mission listing passed");

    // The graphics setting applies at once and is remembered.
    await page
      .locator("#closeBoard")
      .click()
      .catch(() => {});
    await page.getByRole("tab", { name: "Settings" }).click();
    // Custom shows its own options. They are saved even when another
    // level is chosen afterwards.
    assert.equal(await page.locator("#customGraphics").isVisible(), false);
    await page.selectOption("#graphics", "custom");
    assert.ok(await page.locator("#customGraphics").isVisible());
    await page.selectOption("#gfxShadows", "off");
    await page.locator("#gfxResolution").fill("75");
    await page.locator("#gfxResolution").dispatchEvent("change");
    await page.selectOption("#graphics", "high");
    assert.equal(await page.locator("#customGraphics").isVisible(), false);
    // Volumes are set here too, and saved with the rest.
    await page.locator("#volMusic").fill("0");
    await page.locator("#volEffects").fill("35");
    await page.getByRole("tab", { name: "Play" }).click();
    await page.getByText("Resume").click();
    await page.waitForFunction(() =>
      document.querySelector("pre").textContent.includes("GFX  high"),
    );
    // F3 shows the telemetry panel with frame timings and renderer counters.
    await page.keyboard.press("F3");
    await page.waitForFunction(() =>
      /TIME {2}[\d.]+ ms[\s\S]*GPU .* \d+ calls .* \d+ of \d+ meshes .* scale 1\b/.test(
        document.querySelector("pre").textContent,
      ),
    );
    assert.ok(await page.locator("pre").isVisible());
    await page.waitForTimeout(500);
    await page.reload();
    await page.locator("#loading").waitFor({ state: "hidden" });
    await page.getByRole("tab", { name: "Settings" }).click();
    assert.equal(await page.locator("#graphics").inputValue(), "high");
    assert.equal(await page.locator("#volMusic").inputValue(), "0");
    assert.equal(await page.locator("#volEffects").inputValue(), "35");
    assert.equal(await page.locator("#volMaster").inputValue(), "80");
    assert.equal(await page.locator("#gfxShadows").inputValue(), "off");
    assert.equal(await page.locator("#gfxResolution").inputValue(), "75");
    // Custom at 75% resolution renders at a hardware scale of 1.33.
    await page.selectOption("#graphics", "custom");
    await page.getByRole("tab", { name: "Play" }).click();
    await page.locator("#yard").click();
    await page.keyboard.press("F3");
    await page.waitForFunction(() =>
      /scale 1\.33[\s\S]*GFX {2}custom/.test(
        document.querySelector("pre").textContent,
      ),
    );
    await page.keyboard.press("p");
    await page.getByRole("tab", { name: "Settings" }).click();
    await page.selectOption("#graphics", "low");
    await page.getByRole("tab", { name: "Play" }).click();
    await page.locator("#yard").click();
    await page.waitForFunction(() =>
      document.querySelector("pre").textContent.includes("GFX  low"),
    );
    console.log("Graphics presets and volume settings passed");

    // Rebinding: jump moves to 9 and collect to the middle mouse button.
    const bind = async (action, press) => {
      await page.locator('[data-action="' + action + '"]').click();
      assert.equal(await text('[data-action="' + action + '"]'), "Press a key");
      await press();
    };
    const stance = () => text("aside output");
    await page.keyboard.press("p");
    await page.getByRole("tab", { name: "Controls" }).click();
    assert.equal(await text('[data-action="jump"]'), "Space");
    // Escape cancels, and a reserved key is refused.
    await bind("jump", () => page.keyboard.press("Escape"));
    assert.equal(await text('[data-action="jump"]'), "Space");
    assert.ok(await page.locator("#menu").isVisible());
    const shown = await page.locator("pre").isVisible();
    await bind("jump", () => page.keyboard.press("F3"));
    assert.match(await text("#keyNote"), /F3 cannot be bound/);
    // The key being assigned never reaches the game.
    assert.equal(await page.locator("pre").isVisible(), shown);
    await bind("jump", () => page.keyboard.press("9"));
    assert.equal(await text('[data-action="jump"]'), "9");
    await bind("collect", () =>
      page.mouse.click(450, 300, { button: "middle" }),
    );
    assert.equal(await text('[data-action="collect"]'), "Middle mouse");
    // Sharing a key is allowed and pointed out.
    await bind("heal", () => page.keyboard.press("9"));
    assert.match(await text("#keyNote"), /shared/);
    await bind("heal", () => page.keyboard.press("y"));
    assert.match(await text("#keyNote"), /Click a key/);
    await page.getByRole("tab", { name: "Play" }).click();
    await page.locator("#depot").click();
    // The prompt and the hint bar name the new keys.
    await page.waitForFunction(
      () =>
        document.querySelector("#prompt").textContent ===
        "Middle mouse  Open supply chest",
    );
    await page.keyboard.down("Tab");
    await page.locator("footer").waitFor({ state: "visible" });
    assert.match(await text("footer"), /MIDDLE MOUSE COLLECT/);
    await page.keyboard.up("Tab");
    await page.locator("footer").waitFor({ state: "hidden" });
    // Space no longer jumps. 9 does.
    await page.keyboard.press("Space");
    await page.waitForTimeout(250);
    assert.match(await stance(), /^Ground/i);
    await page.keyboard.press("9");
    await page.waitForFunction(() =>
      /^Air/i.test(document.querySelector("aside output").textContent),
    );
    await page.waitForFunction(() =>
      /^Ground/i.test(document.querySelector("aside output").textContent),
    );
    // The middle button opens the chest. G does nothing now.
    await page.keyboard.press("g");
    await page.waitForTimeout(250);
    assert.equal(await page.locator("#toasts").innerText(), "");
    await page.mouse.click(450, 300, { button: "middle" });
    await hud("Medkit");
    // Bindings are saved, and Default layout restores them.
    await page.waitForTimeout(300);
    await page.reload();
    await page.locator("#loading").waitFor({ state: "hidden" });
    await page.getByRole("tab", { name: "Controls" }).click();
    assert.equal(await text('[data-action="jump"]'), "9");
    assert.equal(await text('[data-action="collect"]'), "Middle mouse");
    await page.locator("#keysRoadmap").click();
    assert.equal(await text('[data-action="crouch"]'), "Ctrl");
    assert.equal(await text('[data-action="pack"]'), "Tab");
    await page.getByRole("tab", { name: "Play" }).click();
    await page.locator("#yard").click();
    // Roadmap layout: Tab opens the pack, Ctrl crouches, Q builds.
    await page.keyboard.press("Tab");
    await page.locator("#pack").waitFor({ state: "visible" });
    assert.equal(await text("#closePack"), "Return [Tab]");
    await page.keyboard.press("Tab");
    await page.locator("#pack").waitFor({ state: "hidden" });
    await page.keyboard.down("Control");
    await page.waitForFunction(() =>
      document.querySelector("aside output").textContent.includes("Crouch"),
    );
    await page.keyboard.up("Control");
    await page.keyboard.press("q");
    await built("Wood Wall");
    await page.keyboard.press("q");
    await page.keyboard.press("p");
    await page.getByRole("tab", { name: "Controls" }).click();
    await page.locator("#keysDefault").click();
    assert.equal(await text('[data-action="jump"]'), "Space");
    assert.equal(await text('[data-action="collect"]'), "G");
    console.log("Rebinding, shared keys, layouts and persistence passed");

    // Developer mode is absent from a production build unless asked for.
    await page.getByRole("tab", { name: "Play" }).click();
    await page.locator("#yard").click();
    await page.keyboard.press("F4");
    await page.waitForTimeout(200);
    assert.equal(await page.locator("#dev").count(), 0);
    assert.doesNotMatch(await text("header"), /DEV/);
    // A tutorial station hands over its gear and reads the simulation:
    // the bow lesson counts three arrows loosed, shows Done for a moment,
    // then moves on.
    await page.goto(home + "?lesson=bow");
    await page.locator("#loading").waitFor({ state: "hidden" });
    await lesson("Press 4 for the bow");
    await lesson("(0/3)");
    await page.keyboard.press("4");
    await page.waitForFunction(() =>
      document.querySelector("strong").textContent.startsWith("Bow"),
    );
    for (let shot = 1; shot <= 3; shot++) {
      await page.waitForTimeout(900);
      await page.mouse.down();
      await page.mouse.up();
      await lesson(shot < 3 ? "(" + shot + "/3)" : "Done!");
    }
    await lesson("Hold a full draw");
    // Between stations the player walks to a marker; Enter skips the walk
    // and puts them there.
    await page.goto(home + "?lesson=toRange");
    await page.locator("#loading").waitFor({ state: "hidden" });
    await lesson("Follow the marker to the combat range.");
    assert.match(await text("#lesson"), /range\.\s+\d+ m/);
    await page.keyboard.press("Enter");
    await lesson("Press Left mouse to draw it");
    // On a touch screen the sticks and buttons stand in for the keys: the
    // attack stick draws the sword and the Sheathe button puts it away,
    // and the tutorial names them.
    await page.goto(home + "?touch=1&lesson=draw");
    await page.locator("#loading").waitFor({ state: "hidden" });
    await lesson("Press the attack stick to draw it");
    assert.ok(await page.locator("#touch").isVisible());
    assert.equal(await page.locator("footer").isVisible(), false);
    const thumb = (selector, ms) =>
      page.evaluate(
        async ([s, t]) => {
          const e = document.querySelector(s),
            b = e.getBoundingClientRect();
          const send = (type) =>
            e.dispatchEvent(
              new PointerEvent(type, {
                pointerId: 7,
                pointerType: "touch",
                clientX: b.x + b.width / 2,
                clientY: b.y + b.height / 2,
                bubbles: true,
                cancelable: true,
              }),
            );
          send("pointerdown");
          await new Promise((r) => setTimeout(r, t));
          send("pointerup");
        },
        [selector, ms],
      );
    await thumb("#touch .stick.attack", 150);
    await lesson("Done!");
    await lesson("Press Sheathe to put it away");
    await thumb('#touch [data-touch="sheathe"]', 100);
    await lesson("Done!");
    console.log("Tutorial, skipping, stations and the controls bar passed");
    await page.goto(home + "?dev");
    await page.locator("#loading").waitFor({ state: "hidden" });
    assert.match(await text("header"), /DEV/);
    await page.locator("#yard").click();
    await page.keyboard.press("F4");
    await page.locator("#dev").waitFor({ state: "visible" });
    // Teleport to the east roof, four metres up.
    await page.selectOption("#devPlace", { label: "East roof" });
    await page.locator("#devGo").click();
    await page.keyboard.press("F4");
    await page.locator("#dev").waitFor({ state: "hidden" });
    await page.waitForFunction(() =>
      / 4\.00 +9\.00$/.test(document.querySelector("pre").textContent),
    );
    // Grants show on the HUD counters.
    await page.keyboard.press("F4");
    await page.locator("#devMaterials").click();
    await page.locator("#devArm").click();
    await page.locator("#devGod").check();
    await page.locator("#devHurt").click();
    assert.match(await text("#devStatus"), /Take no damage is on/);
    await page.locator("#devGod").uncheck();
    await page.locator("#devHurt").click();
    for (const layer of ["colliders", "ledges", "chunks", "casts"])
      await page.locator("#devLayer-" + layer).check();
    await page.keyboard.press("F4");
    await page.waitForFunction(() =>
      /Wood\s*380/i.test(document.querySelector("#resources").innerText),
    );
    // The grant fills bombs only to the cap.
    assert.match(await text("#resources"), /Bomb\s*3\/3/i);
    assert.match(await text("#healthText"), /^75$/);
    // Every weapon is owned now: 4 selects the bow.
    await page.keyboard.press("4");
    await page.waitForFunction(() =>
      document.querySelector("strong").textContent.startsWith("Bow"),
    );
    // The telemetry reports the debug lines and the new detail.
    await page.keyboard.press("F3");
    await page.waitForFunction(() =>
      /DEV {2}4 layers \/ [1-9]\d* lines/.test(
        document.querySelector("pre").textContent,
      ),
    );
    assert.match(await status(), /MOVE {2}\w+/);
    assert.match(await status(), /VEL {2}/);
    assert.match(await status(), /TRAV {2}/);
    console.log(
      "Developer mode, teleport, grants, rules and debug drawing passed",
    );

    // With the mouse not captured, as in an embedded preview, real clicks on
    // the game view still place pieces and swing weapons.
    const free = await browser.newPage({
      viewport: { width: 900, height: 600 },
    });
    free.on("pageerror", (e) => errors.push(e.message));
    await free.addInitScript(() => {
      HTMLCanvasElement.prototype.requestPointerLock = () =>
        Promise.reject(new Error("refused"));
    });
    // ?area=workshop starts straight in the construction yard.
    await free.goto(home + "?area=workshop");
    await free.locator("#loading").waitFor({ state: "hidden" });
    await free.locator("#builder").waitFor({ state: "visible" });
    await free.mouse.click(450, 330);
    await free.waitForFunction(() =>
      document.querySelector("#builder").innerText.includes("1 built"),
    );
    // The system cursor is hidden over the game and the crosshair stays in
    // the middle of the screen, as with a captured mouse: moving the mouse
    // turns the camera instead of moving the crosshair.
    await free.mouse.move(600, 250, { steps: 4 });
    const centre = await free.evaluate(() => {
      const r = document.querySelector("i").getBoundingClientRect();
      return {
        cursor: document.querySelector("canvas").style.cursor,
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
      };
    });
    assert.equal(centre.cursor, "none");
    assert.ok(Math.abs(centre.x - 450) < 4 && Math.abs(centre.y - 300) < 4);
    await free.mouse.move(450, 330, { steps: 4 });
    await free.keyboard.press("z");
    await free.waitForFunction(() =>
      document.querySelector("strong").textContent.startsWith("Sword"),
    );
    await free.mouse.click(450, 330);
    await free.waitForFunction(() =>
      document.querySelector("#toasts").innerText.includes("Combo 1"),
    );
    // A second button pressed while the first is held still registers:
    // with the left button down, the right one raises the guard. Wait out
    // the sword's recovery from the last swing first.
    await free.waitForTimeout(600);
    await free.mouse.down();
    await free.waitForTimeout(250);
    await free.mouse.down({ button: "right" });
    await free.waitForFunction(() =>
      document.querySelector("strong").textContent.includes("Guard"),
    );
    await free.mouse.up({ button: "right" });
    await free.mouse.up();
    await free.close();
    console.log("Clicks without mouse capture passed");
    assert.deepEqual(errors, []);
    console.log("PASS");
  } catch (e) {
    // Keep what the page looked like, so a failure that does not repeat
    // can still be diagnosed.
    if (page) {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const base = path.join("test-results", "failure-" + stamp);
      fs.mkdirSync("test-results", { recursive: true });
      await page.screenshot({ path: base + ".png" }).catch(() => {});
      const state = await page
        .evaluate(() => ({
          telemetry: document.querySelector("pre")?.textContent,
          text: document.body.innerText,
        }))
        .catch((error) => ({ telemetry: String(error), text: "" }));
      fs.writeFileSync(
        base + ".txt",
        [
          process.env.FILE ? "standalone file" : "hosted build",
          e.stack,
          "Page errors: " + JSON.stringify(errors),
          "Telemetry:\n" + state.telemetry,
          "Visible text:\n" + state.text,
        ].join("\n\n"),
      );
      console.error("Failure details saved to " + base + ".txt and .png");
    }
    throw e;
  } finally {
    await browser.close();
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
