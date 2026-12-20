import { readFileSync } from "node:fs";
import { chromium } from "playwright";

// Texture conversion for the character import, done in a headless Chrome
// canvas: decode, crop, resample, repack channels and encode as JPEG or PNG.
// The browser is only a codec here; nothing is loaded from the network.
export type ImageJob = {
  // Output path from the repository root.
  out: string;
  input: string;
  // Output size in pixels.
  size: [number, number];
  // Part of the source to keep, in texture coordinates (0..1, v down).
  crop?: [number, number, number, number];
  // "copy" keeps the colour channels. "orm" builds occlusion, roughness and
  // metalness from a greyscale roughness map: R = 1, G = rough, B = 0.
  recipe: "copy" | "orm";
  format: "jpeg" | "png";
  quality?: number;
};
export async function convertImages(jobs: ImageJob[]) {
  const browser = await chromium.launch({ channel: "chrome" });
  const results = new Map<string, Uint8Array>();
  try {
    const page = await browser.newPage();
    for (const job of jobs) {
      const source =
        "data:image/png;base64," + readFileSync(job.input).toString("base64");
      const encoded = await page.evaluate(
        async ({ source, job }) => {
          const blob = await (await fetch(source)).blob();
          const image = await createImageBitmap(blob, {
            colorSpaceConversion: "none",
            premultiplyAlpha: "none",
          });
          const [u0, v0, u1, v1] = job.crop ?? [0, 0, 1, 1];
          const canvas = document.createElement("canvas");
          [canvas.width, canvas.height] = job.size;
          const g = canvas.getContext("2d", { colorSpace: "srgb" })!;
          g.imageSmoothingEnabled = true;
          g.imageSmoothingQuality = "high";
          // Halve in steps: one large reduction skips texels.
          let from: CanvasImageSource = image,
            fw = (u1 - u0) * image.width,
            fh = (v1 - v0) * image.height,
            fx = u0 * image.width,
            fy = v0 * image.height;
          while (fw / 2 >= job.size[0] && fh / 2 >= job.size[1]) {
            const step = document.createElement("canvas");
            step.width = Math.round(fw / 2);
            step.height = Math.round(fh / 2);
            const s = step.getContext("2d")!;
            s.imageSmoothingQuality = "high";
            s.drawImage(from, fx, fy, fw, fh, 0, 0, step.width, step.height);
            from = step;
            fx = fy = 0;
            fw = step.width;
            fh = step.height;
          }
          g.drawImage(from, fx, fy, fw, fh, 0, 0, job.size[0], job.size[1]);
          if (job.recipe === "orm") {
            const data = g.getImageData(0, 0, job.size[0], job.size[1]);
            for (let i = 0; i < data.data.length; i += 4) {
              data.data[i + 1] = data.data[i];
              data.data[i] = 255;
              data.data[i + 2] = 0;
              data.data[i + 3] = 255;
            }
            g.putImageData(data, 0, 0);
          }
          const url = canvas.toDataURL("image/" + job.format, job.quality);
          return url.slice(url.indexOf(",") + 1);
        },
        { source, job },
      );
      results.set(job.out, new Uint8Array(Buffer.from(encoded, "base64")));
    }
  } finally {
    await browser.close();
  }
  return results;
}
