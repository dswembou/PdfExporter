import assert from "node:assert/strict";
import { chromium } from "playwright";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { pdfJsConfig } from "./pdfJsConfig.js";
import { getPdfLinkDestinations } from "./pdfPageMapper.js";
import { addPdfPageNumbers } from "./pdfPageNumbering.js";
import { validatePdfInternalLinks } from "./pdfLinkValidator.js";

const ENTRY_COUNT = 24;

const entries = Array.from(
  { length: ENTRY_COUNT },
  (_, index) => ({
    id: `target-${index + 1}`,
    title:
      `${index + 1}. Een bewust zeer lange inhoudsopgavetitel ` +
      "die over meerdere regels afbreekt zonder de meetlink te verdubbelen"
  })
);

function createHtml(): string {
  return `
    <!DOCTYPE html>
    <html lang="nl">
      <head>
        <meta charset="UTF-8">
        <style>
          @page {
            size: A4;
            margin: 20mm;
          }

          body {
            font-family: Arial, sans-serif;
            line-height: 1.5;
          }

          .cover {
            break-after: page;
            padding-top: 150px;
            text-align: center;
          }

          .toc {
            break-after: page;
          }

          .toc ol {
            list-style: none;
            padding: 0;
          }

          .toc li {
            display: flex;
            align-items: baseline;
            gap: 8px;
            margin-bottom: 12px;
            break-inside: avoid;
          }

          .toc-title {
            width: 250px;
            color: #222;
            text-decoration: none;
          }

          .toc-dots {
            flex: 1;
            min-width: 10px;
            border-bottom: 1px dotted #999;
          }

          .toc-page-link {
            flex: 0 0 45px;
            display: block;
            color: #222;
            text-align: right;
            text-decoration: none;
            white-space: nowrap;
          }

          .toc-page {
            display: block;
            white-space: nowrap;
          }

          .target {
            break-before: page;
          }
        </style>
      </head>
      <body>
        <section class="cover">
          <h1>Robuuste TOC-mapping</h1>
        </section>

        <section class="toc">
          <h1>Inhoudsopgave</h1>
          <ol>
            ${entries.map(entry => `
              <li>
                <a class="toc-title" href="#${entry.id}">
                  ${entry.title}
                </a>
                <span class="toc-dots"></span>
                <a class="toc-page-link" href="#${entry.id}">
                  <span class="toc-page">000</span>
                </a>
              </li>
            `).join("\n")}
          </ol>
        </section>

        ${entries.map((entry, index) => `
          <section class="target" id="${entry.id}">
            <h1>Doel ${index + 1}</h1>
            <p>
              <a href="#target-${index === ENTRY_COUNT - 1 ? 1 : index + 2}">
                Gewone interne inhoudslink
              </a>
            </p>
          </section>
        `).join("\n")}
      </body>
    </html>
  `;
}

async function countTocInternalLinks(
  bytes: Uint8Array,
  lastTocPage: number
): Promise<number> {
  const loadingTask = getDocument({
    ...pdfJsConfig,
    data: new Uint8Array(bytes)
  });

  try {
    const pdf = await loadingTask.promise;
    let count = 0;

    for (
      let pageNumber = 2;
      pageNumber <= lastTocPage;
      pageNumber++
    ) {
      const page = await pdf.getPage(pageNumber);
      const annotations = await page.getAnnotations();

      count += annotations.filter(
        annotation =>
          annotation.subtype === "Link" &&
          annotation.dest != null
      ).length;
    }

    return count;
  } finally {
    await loadingTask.destroy();
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage();
    await page.route("**/*", route => route.abort());
    await page.setContent(createHtml(), {
      waitUntil: "load"
    });

    const pdfOptions = {
      format: "A4" as const,
      printBackground: true,
      displayHeaderFooter: false,
      margin: {
        top: "20mm",
        bottom: "20mm",
        left: "20mm",
        right: "20mm"
      }
    };

    const draftPdf = await page.pdf(pdfOptions);
    const draftDestinations = await getPdfLinkDestinations(
      draftPdf,
      entries.length,
      { requireTocMarkers: true }
    );

    assert.equal(draftDestinations.length, entries.length);

    const firstTargetPage =
      draftDestinations[0].targetPage;
    const expectedTargetPages = entries.map(
      (_, index) => firstTargetPage + index
    );

    assert.deepEqual(
      draftDestinations.map(destination => destination.targetPage),
      expectedTargetPages
    );

    const lastTocPage = Math.max(
      ...draftDestinations.map(destination => destination.sourcePage)
    );

    assert.ok(
      lastTocPage > 2,
      "De test-TOC moet meerdere pagina's beslaan."
    );

    const totalTocLinks = await countTocInternalLinks(
      draftPdf,
      lastTocPage
    );

    assert.ok(
      totalTocLinks > entries.length,
      "Titel- en markerlinks moeten afzonderlijke PDF-annotaties opleveren."
    );

    await page.evaluate((numbers: number[]) => {
      const elements =
        document.querySelectorAll(".toc-page");

      if (elements.length !== numbers.length) {
        throw new Error("Aantal TOC-paginanummers klopt niet.");
      }

      elements.forEach((element, index) => {
        element.textContent = String(numbers[index]);
      });
    }, expectedTargetPages);

    const correctedPdf = await page.pdf(pdfOptions);
    const correctedDestinations =
      await getPdfLinkDestinations(
        correctedPdf,
        entries.length,
        { requireTocMarkers: true }
      );

    assert.deepEqual(
      correctedDestinations.map(
        destination => destination.targetPage
      ),
      expectedTargetPages,
      "De tweede render wijzigde de bestemmingen."
    );

    const numberedPdf = await addPdfPageNumbers(
      correctedPdf,
      {
        showTotalPages: true,
        skipCover: false
      }
    );
    const linkValidation =
      await validatePdfInternalLinks(numberedPdf);

    assert.equal(linkValidation.invalidLinks, 0);

    console.log("Robuuste TOC-mapping geslaagd.");
    console.log(`TOC-items: ${entries.length}`);
    console.log(`TOC-pagina's: ${lastTocPage - 1}`);
    console.log(`Interne TOC-annotaties: ${totalTocLinks}`);
    console.log(`Geldige interne links: ${linkValidation.validLinks}`);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error("Fout:", error.message);
  process.exitCode = 1;
});
