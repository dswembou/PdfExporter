import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { createCanvas } from "@napi-rs/canvas";
import { chromium } from "playwright";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { canvasPrintStyles } from "./canvasPrintStyles.js";
import { createCanvasHtmlSanitizer } from "./htmlSanitizer.js";
import { pdfJsConfig } from "./pdfJsConfig.js";

async function main() {
  const image = createCanvas(800, 1600);
  const context = image.getContext("2d");
  const colors = ["#ed553b", "#f6d55c", "#3caea3", "#20639b"];
  colors.forEach((color, index) => {
    context.fillStyle = color;
    context.fillRect(0, index * 400, 800, 400);
  });
  const source = `data:image/png;base64,${image.toBuffer("image/png").toString("base64")}`;
  const sanitizer = createCanvasHtmlSanitizer();
  const browser = await chromium.launch({ headless: true });
  try {
    const raw = `
      <div class="mbou-template-container">
        <section class="mbou-banner">
          <div class="mbou-info-top">
            <div class="mbou-info-top-title">
              <div class="mbou-info-top-image">
                <img src="${source}" onerror="alert(1)" style="height:99999px">
              </div>
              <div class="mbou-info-top-content">
                <h3>Inloggen, mailen en printen</h3>
              </div>
            </div>
          </div>
        </section>
        <section class="mbou-additionalcontent">
          <h3>Introductie</h3><p>Inhoud onder de banner.</p>
        </section>
      </div>
      <script>fetch('https://blocked.example')</script>
      <link rel="stylesheet" href="https://blocked.example/style.css">
    `;
    const before = sanitizer.sanitizeBeforeEmbedding(raw);
    const safe = sanitizer.sanitizeAfterEmbedding(before);
    assert.doesNotMatch(safe, /onerror|style=|<script|<link/);
    const page = await browser.newPage({ javaScriptEnabled: false });
    const requests: string[] = [];
    await page.route("**/*", route => {
      requests.push(route.request().resourceType());
      return route.abort();
    });
    await page.setContent(`
      <html><head><style>
        @page { size: A4; margin: 20mm; }
        body { font-family: Arial; margin: 0; width: 642px; }
        img { max-width: 100%; height: auto; }
        ${canvasPrintStyles}
      </style></head><body>
        <section class="lesson">${safe}</section>
        <section class="plain" style="width:100px"><img src="${source}"></section>
      </body></html>
    `);
    const geometry = await page.evaluate(() => {
      const banner = document.querySelector(".mbou-info-top-title")!;
      const img = banner.querySelector("img")!;
      const title = banner.querySelector("h3")!;
      const intro = document.querySelector(".mbou-additionalcontent")!;
      const plain = document.querySelector(".plain img")!;
      const b = banner.getBoundingClientRect();
      const i = img.getBoundingClientRect();
      const t = title.getBoundingClientRect();
      return {
        bannerHeight: b.height, bannerWidth: b.width,
        imageHeight: i.height, imageWidth: i.width,
        naturalRatio: img.naturalHeight / img.naturalWidth,
        objectFit: getComputedStyle(img).objectFit,
        titleInside: t.top >= b.top && t.bottom <= b.bottom &&
          t.left >= b.left && t.right <= b.right,
        titleColor: getComputedStyle(title).color,
        titleBackground: getComputedStyle(title).backgroundColor,
        introBelow: intro.getBoundingClientRect().top >= b.bottom,
        plainHeight: plain.getBoundingClientRect().height,
        loaded: img.complete && img.naturalWidth > 0
      };
    });
    assert.ok(geometry.loaded);
    assert.equal(geometry.bannerHeight, 175);
    assert.equal(geometry.imageHeight, 175);
    assert.equal(geometry.imageWidth, geometry.bannerWidth);
    assert.ok(geometry.imageHeight < geometry.imageWidth * geometry.naturalRatio);
    assert.equal(geometry.objectFit, "cover");
    assert.equal(geometry.titleInside, true);
    assert.equal(geometry.titleColor, "rgb(255, 255, 255)");
    assert.equal(geometry.titleBackground, "rgb(0, 0, 0)");
    assert.equal(geometry.introBelow, true);
    assert.equal(geometry.plainHeight, 200);

    // Een lange titel mag het kader vergroten, niet verdwijnen of buiten
    // de afbeelding komen te staan.
    await page.locator(".mbou-info-top-content h3").evaluate(element => {
      element.textContent = "Een lange bannertitel die volledig leesbaar moet blijven ".repeat(10);
    });
    const longTitleInside = await page.evaluate(() => {
      const b = document.querySelector(".mbou-info-top-title")!.getBoundingClientRect();
      const t = document.querySelector(".mbou-info-top-content h3")!.getBoundingClientRect();
      const i = document.querySelector(".mbou-info-top-image img")!.getBoundingClientRect();
      return t.top >= b.top && t.bottom <= b.bottom &&
        i.height === b.height;
    });
    assert.equal(longTitleInside, true);
    await page.locator(".mbou-info-top-content h3").evaluate(element => {
      element.textContent = "Inloggen, mailen en printen";
    });
    await page.emulateMedia({ media: "print" });
    const printedHeight = await page.locator(".mbou-info-top-title")
      .evaluate(element => element.getBoundingClientRect().height);
    assert.equal(printedHeight, 175);
    const pdf = await page.pdf({ format: "A4", printBackground: true });
    const task = getDocument({ ...pdfJsConfig, data: new Uint8Array(pdf) });
    try {
      const document = await task.promise;
      const text = (await (await document.getPage(1)).getTextContent()).items
        .map(item => "str" in item ? item.str : "").join(" ");
      assert.match(text, /Inloggen, mailen en printen/);
      assert.match(text, /Inhoud onder de banner/);
    } finally {
      await task.destroy();
    }
    assert.deepEqual(requests, []);
    const directory = path.join(os.tmpdir(), "opencode", "banner-print");
    await mkdir(directory, { recursive: true });
    await page.locator(".lesson").screenshot({
      path: path.join(directory, "synthetic-banner.png")
    });
    await writeFile(path.join(directory, "synthetic-banner.pdf"), pdf);
    console.log("Bannerprint geslaagd: uitsnede, tekstoverlay, lange titel, gewone afbeelding en PDF-tekst.");
    console.log(`Steekproef: ${directory}`);
  } finally {
    await browser.close();
    sanitizer.close();
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "Bannerprinttest mislukt.");
  process.exitCode = 1;
});
