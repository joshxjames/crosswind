const fs = require("node:fs");
const html = fs.readFileSync("dist/index.html", "utf8");
if (!html.includes('type="module"')) throw Error("Expected a Vite build");
const result = html.replace(
  /<script type="module" crossorigin src="(.+?)"><\/script>/,
  (_, src) => {
    const js = fs.readFileSync("dist/" + src, "utf8");
    if (
      !js.includes("WebGL 2 / offline") &&
      !js.includes("data:application/wasm")
    )
      throw Error("Build with PORTABLE=1 first");
    return (
      '<script type="module">' +
      js.replaceAll("</script", "<\\/script") +
      "</script>"
    );
  },
);
fs.writeFileSync(
  "Crosswind.html",
  result.replace(
    "</body>",
    () =>
      "<template>" +
      fs.readFileSync("public/notices.txt", "utf8").replaceAll("<", "&lt;") +
      "</template></body>",
  ),
);
