import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { pdfJsConfig } from "./pdfJsConfig.js";
import { validatePdfInternalLinks } from "./pdfLinkValidator.js";
import { getPdfLinkDestinations } from "./pdfPageMapper.js";
import { containsSensitiveUrlParameters } from "./htmlSanitizer.js";

async function main() {
  const [filename, expectedTocCount, ...sampleArguments] = process.argv.slice(2);
  assert.ok(filename, "Geef het te controleren PDF-pad op.");
  const tocCount = Number(expectedTocCount);
  assert.ok(Number.isInteger(tocCount) && tocCount > 0);
  const bytes = await readFile(filename);
  const validation = await validatePdfInternalLinks(bytes);
  assert.equal(validation.invalidLinks, 0);
  const destinations = await getPdfLinkDestinations(bytes, tocCount, {
    requireTocMarkers: true
  });
  assert.equal(destinations.length, tocCount);
  const task = getDocument({ ...pdfJsConfig, data: new Uint8Array(bytes) });
  try {
    const pdf = await task.promise;
    let externalLinks = 0;
    let footers = 0;
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const text = (await page.getTextContent()).items
        .map(item => "str" in item ? item.str : "").join(" ");
      const expected = `Pagina ${number} van ${pdf.numPages}`;
      const found = text.match(/Pagina\s+\d+\s+van\s+\d+/g) ?? [];
      assert.deepEqual(found, [expected], `Definitieve footer op pagina ${number}.`);
      footers++;
      for (const annotation of await page.getAnnotations()) {
        if (typeof annotation.url === "string") {
          externalLinks++;
          assert.equal(
            containsSensitiveUrlParameters(annotation.url), false,
            `Gevoelige URL-parameter op pagina ${number}.`
          );
          const url = new URL(annotation.url);
          assert.equal(Boolean(url.username || url.password), false,
            `URL-credentials op pagina ${number}.`);
        }
      }
    }

    const samples = new Set([
      1, 2, destinations[0].targetPage, pdf.numPages,
      ...sampleArguments.map(Number)
    ]);
    const renderDirectory = path.join(os.tmpdir(), "opencode", "18k");
    await mkdir(renderDirectory, { recursive: true });
    const stem = path.basename(filename, ".pdf");
    for (const number of samples) {
      assert.ok(Number.isInteger(number) && number >= 1 && number <= pdf.numPages);
      const page = await pdf.getPage(number);
      const viewport = page.getViewport({ scale: 1.2 });
      const canvas = createCanvas(
        Math.ceil(viewport.width), Math.ceil(viewport.height)
      );
      await page.render({
        canvasContext: canvas.getContext("2d") as never,
        canvas: canvas as never,
        viewport
      }).promise;
      const imagePath = path.join(renderDirectory, `${stem}-page-${number}.png`);
      await writeFile(imagePath, canvas.toBuffer("image/png"));
      console.log(`Visuele steekproef: ${imagePath}`);
    }
    console.log(JSON.stringify({
      file: filename, bytes: bytes.length, pages: pdf.numPages,
      tocEntries: destinations.length, footers,
      validInternalLinks: validation.validLinks,
      invalidInternalLinks: validation.invalidLinks,
      externalLinks, sensitiveLinkParameters: 0
    }));
  } finally {
    await task.destroy();
  }
}

main().catch(error => {
  // Geen PDF-tekst of annotatie-URL's in foutmeldingen.
  console.error(error instanceof Error ? error.message : "Acceptatiecontrole mislukt.");
  process.exitCode = 1;
});
