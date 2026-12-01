import "dotenv/config";
import { chromium } from "playwright";
import { JSDOM } from "jsdom";
import createDOMPurify from "dompurify";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { embedCanvasImages } from "./canvasImages.js";
import { getPdfLinkDestinations } from "./pdfPageMapper.js";
import { getCanvasAssignment } from "./canvasAssignments.js";

import {
  renderAssignment,
  assignmentStyles
} from "./assignmentRenderer.js";
import {
  renderSubHeader,
  subHeaderStyles
} from "./subHeaderRenderer.js";

import {
  renderExternalUrl,
  externalUrlStyles
} from "./externalUrlRenderer.js";
import { getCanvasFile, classifyCanvasFile } from "./canvasFiles.js";
import { renderImageFile, imageFileStyles } from "./imageFileRenderer.js";
import { renderFileReference, fileReferenceStyles } from "./fileReferenceRenderer.js";
import {
  downloadCanvasFile,
  hasPdfSignature
} from "./canvasFileDownloader.js";
import { analyzePdf } from "./pdfAnalyzer.js";
import {
  createPdfAppendix,
  renderPdfAppendixReference,
  renderPdfAppendixCover,
  pdfAppendixStyles,
  type PdfAppendix
} from "./pdfAppendixRenderer.js";
import { mergePdfAppendices } from "./pdfAppendixMerger.js";
import {
  createPdfPagePositionMap,
  getFinalPageNumber
} from "./pdfPagePositionMapper.js";
import { addPdfPageNumbers } from "./pdfPageNumbering.js";
import { validatePdfInternalLinks } from "./pdfLinkValidator.js";

interface CanvasCourse {
  id: number;
  name: string;
  course_code: string;
}

interface CanvasModule {
  id: number;
  name: string;
  position: number;
  published: boolean;
}

interface CanvasModuleItem {
  id: number;
  title: string;
  type: string;
  position: number;
  page_url?: string;
  content_id?: number;
  external_url?: string;
  html_url?: string;
  indent?: number;
  published: boolean;
}

interface CanvasPage {
  title: string;
  body: string | null;
  published: boolean;
}

interface CanvasDiscussion {
  id: number;
  title: string;
  message: string | null;
  assignment_id?: number | null;
  require_initial_post?: boolean;
}

interface DiscussionRubricRating {
  description?: string | null;
  long_description?: string | null;
  points?: number | null;
}

interface DiscussionRubricCriterion extends DiscussionRubricRating {
  ratings?: DiscussionRubricRating[] | null;
}

interface DiscussionAssignment {
  points_possible?: number | null;
  rubric?: DiscussionRubricCriterion[] | null;
  rubric_settings?: { title?: string | null } | null;
}

interface PendingPdfAppendix {
  appendix: PdfAppendix;
  bytes: Uint8Array;
  tocIndex: number;
}

const MAX_APPENDIX_PAGES = 200;

const baseUrl = process.env.CANVAS_BASE_URL;
const token = process.env.CANVAS_API_TOKEN;
const courseId = process.env.CANVAS_COURSE_ID;

if (!baseUrl || !token || !courseId) {
  throw new Error("Canvas-configuratie ontbreekt.");
}

const canvasOrigin = new URL(baseUrl).origin;
const coursePath =
  `/api/v1/courses/${encodeURIComponent(courseId)}`;

async function canvasGet<T>(apiPath: string): Promise<T> {
  const response = await fetch(
    new URL(apiPath, canvasOrigin),
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json"
      }
    }
  );

  if (!response.ok) {
    throw new Error(`Canvas API-fout: ${response.status}`);
  }

  return response.json() as Promise<T>;
}

function getCanvasDiscussion(discussionId: number): Promise<CanvasDiscussion> {
  return canvasGet<CanvasDiscussion>(`${coursePath}/discussion_topics/${discussionId}`);
}

async function fetchAll<T>(apiPath: string): Promise<T[]> {
  const results: T[] = [];
  const firstUrl = new URL(apiPath, canvasOrigin);
  firstUrl.searchParams.set("per_page", "100");

  let nextUrl: string | null = firstUrl.toString();

  while (nextUrl) {
    const response: Response = await fetch(nextUrl, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json"
      }
    });

    if (!response.ok) {
      throw new Error(`Canvas API-fout: ${response.status}`);
    }

    const data = await response.json() as T[];
    results.push(...data);

    const nextLink: string | undefined = response.headers.get("link")
      ?.split(",")
      .find((link: string) => /rel="next"/.test(link));

    nextUrl = nextLink?.match(/<([^>]+)>/)?.[1] ?? null;
  }

  return results;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, char => {
    const map: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    };
    return map[char];
  });
}

const discussionSanitizerOptions = {
  FORBID_TAGS: [
    "script", "iframe", "object", "embed", "form", "svg", "math", "link", "style"
  ],
  FORBID_ATTR: ["style", "srcset"]
};

const discussionStyles = `
  .toc-discussion a { font-style: italic; color: #245a81; }
  .discussion-details, .discussion-rubric {
    border-left: 3px solid #245a81;
    padding-left: 12px;
    margin: 16px 0;
  }
  .discussion-details p { margin: 4px 0; }
  .discussion-rubric h3, .discussion-rubric h4 { break-after: avoid; }
  .discussion-rubric li p { margin: 2px 0 8px; white-space: pre-line; }
`;

function renderDiscussion(
  discussion: CanvasDiscussion,
  safeContent: string,
  discussionUrl: string,
  assignment: DiscussionAssignment | null
): string {
  const criteria = (assignment?.rubric ?? []).map(criterion => {
    const ratings = (criterion.ratings ?? []).map(rating => `
      <li>
        ${escapeHtml(rating.description || "Beoordelingsniveau")}
        ${rating.points == null ? "" : ` (${escapeHtml(String(rating.points))} pt)`}
        ${rating.long_description ? `<p>${escapeHtml(rating.long_description)}</p>` : ""}
      </li>
    `).join("");

    return `
      <li>
        <h4>
          ${escapeHtml(criterion.description || "Criterium")}
          ${criterion.points == null ? "" : ` (${escapeHtml(String(criterion.points))} pt)`}
        </h4>
        ${criterion.long_description ? `<p>${escapeHtml(criterion.long_description)}</p>` : ""}
        ${ratings ? `<ul>${ratings}</ul>` : ""}
      </li>
    `;
  }).join("");

  const rubricTitle = assignment?.rubric_settings?.title;
  const points = assignment?.points_possible;

  return `
    <h2>${escapeHtml(discussion.title)}</h2>
    <div class="discussion-details">
      <p>${assignment ? "Beoordeelde discussie" : "Reguliere discussie"}</p>
      ${points == null ? "" : `<p>Maximaal aantal punten: ${escapeHtml(String(points))}</p>`}
      ${discussion.require_initial_post ? "<p>Plaats eerst een eigen reactie om andere reacties te kunnen zien.</p>" : ""}
      <p><a href="${escapeHtml(discussionUrl)}">Open discussie in Canvas</a></p>
    </div>
    <div>${safeContent}</div>
    ${criteria ? `
      <div class="discussion-rubric">
        <h3>${rubricTitle ? `Rubric – ${escapeHtml(rubricTitle)}` : "Rubric"}</h3>
        <ul>${criteria}</ul>
      </div>
    ` : ""}
  `;
}

function isSupportedModuleItem(
  item: CanvasModuleItem
): boolean {

  switch (item.type) {

    case "Page":
      return Boolean(item.page_url);

    case "Assignment":
    case "Discussion":
      return Boolean(item.content_id);

    case "SubHeader":
      return true;

    case "File":
      return Boolean(item.content_id);

    case "ExternalUrl":
      return Boolean(item.external_url);

    default:
      return false;
  }
}

async function main() {
  console.log("Canvas-cursus ophalen...");

  const course = await canvasGet<CanvasCourse>(
    coursePath
  );

  console.log(`Cursus: ${course.name}`);

  const modules = await fetchAll<CanvasModule>(
    `${coursePath}/modules`
  );

  modules.sort((a, b) => a.position - b.position);

  console.log(`Aantal modules: ${modules.length}`);

  const window = new JSDOM("").window;
  const purify = createDOMPurify(window);

  try {
    const chapters: string[] = [];
    const tocEntries: string[] = [];
    let totalPages = 0;
    let totalAssignments = 0;
    let totalRegularDiscussions = 0;
    let totalGradedDiscussions = 0;
    let totalSubHeaders = 0;
    let totalExternalUrls = 0;
    let totalImageFiles = 0;
    let totalFileReferences = 0;
    let totalPdfAppendixFiles = 0;
    let totalPdfAppendixPages = 0;
    let totalModuleItems = 0;
    let totalSkippedItems = 0;
    const pendingPdfAppendices: PendingPdfAppendix[] = [];

    const moduleItemStatistics =
      new Map<string, number>();

    for (const [moduleIndex, module] of modules.entries()) {
      tocEntries.push(`
        <li class="toc-chapter">
          <a href="#chapter-${moduleIndex + 1}">
            ${moduleIndex + 1}. ${escapeHtml(module.name)}
          </a>
          <span class="toc-dots"></span>
          <a class="toc-page-link" href="#chapter-${moduleIndex + 1}">
            <span class="toc-page">000</span>
          </a>
        </li>
      `);
      console.log(
        `\nModule ${moduleIndex + 1}: ${module.name}`
      );

      const items = await fetchAll<CanvasModuleItem>(
        `${coursePath}/modules/${module.id}/items`
      );

      
      const sortedItems = [...items]
        .sort((a, b) => a.position - b.position);

      const lessons: string[] = [];

      let numberedItemIndex = 0;

      for (const item of sortedItems) {
        totalModuleItems++;

        moduleItemStatistics.set(
          item.type,
          (moduleItemStatistics.get(item.type) ?? 0) + 1
        );
        if (!isSupportedModuleItem(item)) {
          totalSkippedItems++;
          console.log(
            `  Overgeslagen [${item.type}]: ${item.title}`
          );

          continue;
        }
        // CANVAS-TUSSENKOP VERWERKEN

        if (item.type === "SubHeader") {

          lessons.push(
            renderSubHeader(item.title)
          );

          totalSubHeaders++;

          console.log(
            `  Tussenkop toegevoegd: ${item.title}`
          );

          continue;
        }
        numberedItemIndex++;

        const itemNumber =
          `${moduleIndex + 1}.${numberedItemIndex}`;

        const anchorId =
          `lesson-${moduleIndex + 1}-${numberedItemIndex}`;

        // CANVAS-PAGINA VERWERKEN

        if (item.type === "Page" && item.page_url) {

          const canvasPage = await canvasGet<CanvasPage>(
            `${coursePath}/pages/${encodeURIComponent(item.page_url)}`
          );

          const sanitizedContent = purify.sanitize(
            canvasPage.body ?? "",
            {
              FORBID_TAGS: [
                "script", "iframe", "object",
                "embed", "form", "svg", "math"
              ],
              FORBID_ATTR: ["style", "srcset"]
            }
          );

          const embeddedContent = await embedCanvasImages(
            sanitizedContent,
            baseUrl!,
            token!
          );

          const safeContent = purify.sanitize(
            embeddedContent,
            {
              FORBID_TAGS: [
                "script", "iframe", "object",
                "embed", "form", "svg", "math"
              ],
              FORBID_ATTR: ["style", "srcset"]
            }
          );

          tocEntries.push(`
            <li class="toc-lesson">
              <a href="#${anchorId}">
                ${itemNumber} ${escapeHtml(canvasPage.title)}
              </a>
              <span class="toc-dots"></span>
              <a class="toc-page-link" href="#${anchorId}">
                <span class="toc-page">000</span>
              </a>
            </li>
          `);

          lessons.push(`
            <section class="lesson" id="${anchorId}">
              <h2>
                ${itemNumber} ${escapeHtml(canvasPage.title)}
              </h2>
              <div>${safeContent}</div>
            </section>
          `);

          totalPages++;

          console.log(`  Pagina toegevoegd: ${canvasPage.title}`);
        }

        // CANVAS-OPDRACHT VERWERKEN

        else if (item.type === "Assignment" && item.content_id) {

          const assignment = await getCanvasAssignment(
            baseUrl!,
            token!,
            courseId!,
            item.content_id
          );

          const sanitizedContent = purify.sanitize(
            assignment.description ?? "",
            {
              FORBID_TAGS: [
                "script", "iframe", "object",
                "embed", "form", "svg", "math"
              ],
              FORBID_ATTR: ["style", "srcset"]
            }
          );

          const embeddedContent = await embedCanvasImages(
            sanitizedContent,
            baseUrl!,
            token!
          );

          const safeContent = purify.sanitize(
            embeddedContent,
            {
              FORBID_TAGS: [
                "script", "iframe", "object",
                "embed", "form", "svg", "math"
              ],
              FORBID_ATTR: ["style", "srcset"]
            }
          );

          tocEntries.push(`
            <li class="toc-lesson toc-assignment">
              <a href="#${anchorId}">
                ${itemNumber} ${escapeHtml(assignment.name)}
                [Opdracht]
              </a>
              <span class="toc-dots"></span>
              <a class="toc-page-link" href="#${anchorId}">
                <span class="toc-page">000</span>
              </a>
            </li>
          `);

          lessons.push(`
            <section class="lesson" id="${anchorId}">
              ${renderAssignment(assignment, safeContent)}
            </section>
          `);

          totalAssignments++;

          console.log(`  Opdracht toegevoegd: ${assignment.name}`);
        }

        // CANVAS-DISCUSSIE VERWERKEN

        else if (item.type === "Discussion" && item.content_id) {
          const discussion = await getCanvasDiscussion(item.content_id);
          const assignment = discussion.assignment_id == null
            ? null
            : await getCanvasAssignment(baseUrl!, token!, courseId!, discussion.assignment_id);

          const sanitizedContent = purify.sanitize(
            discussion.message ?? "",
            discussionSanitizerOptions
          );
          const embeddedContent = await embedCanvasImages(sanitizedContent, baseUrl!, token!);
          const safeContent = purify.sanitize(embeddedContent, discussionSanitizerOptions);

          const discussionUrl = new URL(
            `/courses/${encodeURIComponent(courseId!)}/discussion_topics/${discussion.id}`,
            canvasOrigin
          ).href;
          const label = assignment ? "Beoordeelde discussie" : "Reguliere discussie";

          tocEntries.push(`
            <li class="toc-lesson toc-discussion">
              <a href="#${anchorId}">
                ${itemNumber} ${escapeHtml(discussion.title)} [${label}]
              </a>
              <span class="toc-dots"></span>
              <a class="toc-page-link" href="#${anchorId}">
                <span class="toc-page">000</span>
              </a>
            </li>
          `);

          lessons.push(`
            <section class="lesson" id="${anchorId}">
              ${renderDiscussion(discussion, safeContent, discussionUrl, assignment)}
            </section>
          `);

          if (assignment) {
            totalGradedDiscussions++;
          } else {
            totalRegularDiscussions++;
          }

          console.log(`  ${label} toegevoegd: ${discussion.title}`);
        }
        // CANVAS-EXTERNE WEBSITE VERWERKEN

        else if (
          item.type === "ExternalUrl" &&
          item.external_url
        ) {

          const externalUrlHtml = renderExternalUrl(
            item.title,
            item.external_url
          );

          tocEntries.push(`
            <li class="toc-lesson toc-external-url">

              <a href="#${anchorId}">
                ${itemNumber}
                ${escapeHtml(item.title)}
                [Externe bron]
              </a>

              <span class="toc-dots"></span>

              <a class="toc-page-link" href="#${anchorId}">
                <span class="toc-page">000</span>
              </a>

            </li>
          `);

          lessons.push(`
            <section class="lesson" id="${anchorId}">

              ${externalUrlHtml}

            </section>
          `);

          totalExternalUrls++;

          console.log(
            `  Externe website toegevoegd: ${item.title}`
          );
        }

        // CANVAS-BESTAND VERWERKEN
        else if (item.type === "File" && item.content_id) {
          const file = await getCanvasFile(baseUrl!, token!, courseId!, item.content_id);
          const category = classifyCanvasFile(file);
          const mime = file["content-type"].toLowerCase().split(";")[0].trim();
          const canEmbed = category === "image" &&
            ["image/jpeg", "image/png", "image/gif", "image/webp"].includes(mime) &&
            file.size <= 10 * 1024 * 1024;
          let fileHtml: string;
          let label: string;

          if (category === "pdf") {
            try {
              const bytes = await downloadCanvasFile(file, baseUrl!, token!);

              if (!hasPdfSignature(bytes)) {
                throw new Error("PDF-signatuur ontbreekt.");
              }

              const analysis = await analyzePdf(bytes);

              if (analysis.pageCount > MAX_APPENDIX_PAGES) {
                throw new Error(
                  `PDF overschrijdt de limiet van ${MAX_APPENDIX_PAGES} pagina's.`
                );
              }

              const appendix = createPdfAppendix(
                pendingPdfAppendices.length + 1,
                file,
                analysis,
                module.name
              );

              fileHtml = renderPdfAppendixReference(appendix);
              label = "PDF-bijlage";
              totalPdfAppendixFiles++;
              totalPdfAppendixPages += analysis.pageCount;

              pendingPdfAppendices.push({
                appendix,
                bytes,
                tocIndex: -1
              });
            } catch (error) {
              const message = error instanceof Error
                ? error.message
                : String(error);

              throw new Error(
                `PDF-bijlage "${file.display_name}" kan niet worden opgenomen: ${message}`
              );
            }
          } else if (canEmbed) {
            fileHtml = await renderImageFile(file, baseUrl!, token!, courseId!);
            label = "Afbeelding";
            totalImageFiles++;
          } else {
            fileHtml = renderFileReference(file, baseUrl!, courseId!);
            label = "Bestand";
            totalFileReferences++;
          }
          tocEntries.push(`
            <li class="toc-lesson toc-file">
              <a href="#${anchorId}">${itemNumber} ${escapeHtml(item.title)} [${label}]</a>
              <span class="toc-dots"></span>
              <a class="toc-page-link" href="#${anchorId}">
                <span class="toc-page">000</span>
              </a>
            </li>
          `);
          lessons.push(`
            <section class="lesson" id="${anchorId}">${fileHtml}</section>
          `);
          console.log(`  ${label} toegevoegd: ${file.display_name}`);
        }
      }

      chapters.push(`
        <section class="chapter" id="chapter-${moduleIndex + 1}">
          <h1>Hoofdstuk ${moduleIndex + 1}</h1>
          <h2>${escapeHtml(module.name)}</h2>
          ${lessons.join("\n")}
        </section>
      `);
    }

    for (const pending of pendingPdfAppendices) {
      pending.tocIndex = tocEntries.length;

      tocEntries.push(`
        <li class="toc-appendix">
          <a href="#${pending.appendix.anchorId}">
            Bijlage ${pending.appendix.number}
            ${escapeHtml(pending.appendix.file.display_name)}
          </a>
          <span class="toc-dots"></span>
          <a class="toc-page-link" href="#${pending.appendix.anchorId}">
            <span class="toc-page">000</span>
          </a>
        </li>
      `);
    }

    const appendixCovers = pendingPdfAppendices.map(
      pending => renderPdfAppendixCover(pending.appendix)
    );

    const html = `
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
            line-height: 1.6;
            color: #222;
            overflow-wrap: anywhere;
          }

          h1 {
            color: #17365d;
            font-size: 30px;
          }

          h2 {
            color: #245a81;
            break-after: avoid;
          }

          .cover {
            text-align: center;
            padding-top: 150px;
            break-after: page;
          }

          .chapter {
            break-before: page;
          }

          .toc {
            break-before: page;
            break-after: page;
          }

          .toc ol {
            list-style: none;
            padding: 0;
          }

          .toc li {
            margin-bottom: 8px;
          }

          .toc a {
            color: #222;
            text-decoration: none;
          }

          .toc-chapter {
            font-size: 16px;
            font-weight: bold;
            margin-top: 18px;
          }

          .toc-lesson {
            font-size: 13px;
            padding-left: 24px;
          }

          .toc-lesson a {
            color: #555;
          }
          .lesson {
            margin-top: 30px;
          }

          img {
            max-width: 100%;
            height: auto;
          }

          table {
            width: 100%;
            border-collapse: collapse;
          }

          th, td {
            border: 1px solid #aaa;
            padding: 8px;
          }

          pre {
            white-space: pre-wrap;
            overflow-wrap: anywhere;
            background: #f1f3f5;
            padding: 12px;
          }

          .toc li {
            display: flex;
            align-items: baseline;
            gap: 8px;
            break-inside: avoid;
          }

          .toc li a {
            min-width: 0;
          }

          .toc-dots {
            flex: 1;
            min-width: 10px;
            border-bottom: 1px dotted #999;
          }

          .toc li .toc-page-link {
            flex: 0 0 45px;
            display: block;
            text-align: right;
            font-style: normal;
            color: #222;
            white-space: nowrap;
          }

          .toc-page {
            display: block;
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
          }
          ${assignmentStyles}
          ${subHeaderStyles}
          ${externalUrlStyles}
          ${imageFileStyles}
          ${fileReferenceStyles}
          ${discussionStyles}
          ${pdfAppendixStyles}

          .toc-file a { font-style: italic; color: #245a81; }
          .toc-appendix {
            font-size: 14px;
            font-weight: bold;
            margin-top: 14px;
          }
          .toc-appendix a { color: #17365d; }

          .toc-external-url a {
            font-style: italic;
            color: #245a81;
          }
          .toc-assignment a {
            font-style: italic;
            color: #245a81;
          }
        </style>
      </head>
      <body>
        <section class="cover">
          <h1>${escapeHtml(course.name)}</h1>
          <p>${escapeHtml(course.course_code)}</p>
          <p>Canvas PDF Exporter</p>
        </section>

        <section class="toc">
          <h1>Inhoudsopgave</h1>
          <ol>
            ${tocEntries.join("\n")}
          </ol>
        </section>

        ${chapters.join("\n")}
        ${appendixCovers.join("\n")}
      </body>
      </html>
    `;

    const browser = await chromium.launch({
      headless: true
    });

    try {
      const page = await browser.newPage();

      // Afbeeldingen zijn al ingebed als data-URL.
      await page.route("**/*", route => route.abort());

      await page.setContent(html, {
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

      console.log("\nEerste PDF-generatie...");

      const draftPdf = await page.pdf(pdfOptions);

      console.log("Paginanummers analyseren...");

      const destinations = await getPdfLinkDestinations(
        draftPdf,
        tocEntries.length,
        { requireTocMarkers: true }
      );

      const pageNumbers = destinations.map(
        destination => destination.targetPage
      );

      const draftAnalysis = await analyzePdf(draftPdf);
      const placements = pendingPdfAppendices.map(pending => ({
        number: pending.appendix.number,
        insertAfterPage: pageNumbers[pending.tocIndex],
        pageCount: pending.appendix.analysis.pageCount
      }));
      const pagePositionMap = createPdfPagePositionMap(
        draftAnalysis.pageCount,
        placements
      );
      const finalPageNumbers = pageNumbers.map(
        pageNumber => getFinalPageNumber(pagePositionMap, pageNumber)
      );

      console.log(
        `Aantal gekoppelde paginanummers: ${finalPageNumbers.length}`
      );

      // Paginanummers invoegen in de HTML.

      await page.evaluate((numbers: number[]) => {

        const elements = document.querySelectorAll(".toc-page");

        if (elements.length !== numbers.length) {
          throw new Error(
            "Aantal inhoudsopgave-items komt niet overeen."
          );
        }

        elements.forEach((element, index) => {
          element.textContent = String(numbers[index]);
        });

      }, finalPageNumbers);

      console.log("Tweede PDF-generatie...");

      const correctedPdf = await page.pdf(pdfOptions);

      // Controleer de definitieve paginaverdeling.

      console.log("Paginanummers valideren...");

      const finalDestinations = await getPdfLinkDestinations(
        correctedPdf,
        tocEntries.length,
        { requireTocMarkers: true }
      );

      const isValid = finalDestinations.every(
        (destination, index) =>
          destination.targetPage === pageNumbers[index]
      );

      if (!isValid) {
        throw new Error(
          "Paginaverdeling is gewijzigd tijdens de tweede PDF-generatie."
        );
      }

      console.log("Alle paginanummers zijn correct!");

      const merged = await mergePdfAppendices(
        correctedPdf,
        pendingPdfAppendices.map((pending, index) => ({
          number: pending.appendix.number,
          filename: pending.appendix.file.display_name,
          bytes: pending.bytes,
          insertAfterPage: placements[index].insertAfterPage
        }))
      );

      if (merged.totalPageCount !== pagePositionMap.totalPageCount) {
        throw new Error("Totaal aantal PDF-pagina's komt niet overeen.");
      }

      for (const mergedAppendix of merged.appendices) {
        const expected = pagePositionMap.appendices.find(
          appendix => appendix.number === mergedAppendix.number
        );

        if (
          !expected ||
          mergedAppendix.firstPage !== expected.firstPage ||
          mergedAppendix.lastPage !== expected.lastPage
        ) {
          throw new Error(
            `Paginapositie van bijlage ${mergedAppendix.number} komt niet overeen.`
          );
        }
      }

      const pdf = await addPdfPageNumbers(merged.bytes, {
        showTotalPages: true,
        skipCover: false
      });

      const mergedDestinations = await getPdfLinkDestinations(
        pdf,
        tocEntries.length,
        { requireTocMarkers: true }
      );
      const finalLinksAreCorrect = mergedDestinations.every(
        (destination, index) =>
          destination.targetPage === finalPageNumbers[index]
      );

      if (!finalLinksAreCorrect) {
        throw new Error(
          "Inhoudsopgavelinks wijzen na samenvoegen niet naar de verwachte pagina's."
        );
      }

      const linkValidation = await validatePdfInternalLinks(pdf);

      if (linkValidation.invalidLinks !== 0) {
        throw new Error(
          `${linkValidation.invalidLinks} ongeldige interne PDF-link(s) gevonden.`
        );
      }

      const totalProcessedItems =
        totalPages + totalAssignments +
        totalSubHeaders + totalExternalUrls + totalImageFiles +
        totalFileReferences + totalPdfAppendixFiles +
        totalRegularDiscussions + totalGradedDiscussions;

      const expectedTocEntries =
        modules.length + totalPages +
        totalAssignments + totalExternalUrls + totalImageFiles +
        totalFileReferences + totalPdfAppendixFiles +
        totalRegularDiscussions + totalGradedDiscussions +
        pendingPdfAppendices.length;

      if (totalModuleItems !== totalProcessedItems + totalSkippedItems) {
        throw new Error("Moduleonderdelenstatistieken komen niet overeen.");
      }

      if (tocEntries.length !== expectedTocEntries) {
        throw new Error("Aantal inhoudsopgave-items komt niet overeen.");
      }

      const outputDir = path.join(process.cwd(), "output");
      await mkdir(outputDir, { recursive: true });

      const outputPath = path.join(
        outputDir,
        "canvas-integrated-course.pdf"
      );

      await writeFile(outputPath, pdf);

      console.log("\nPDF succesvol gegenereerd!");
      console.log(`Modules verwerkt: ${modules.length}`);
      console.log(`Canvas-pagina's verwerkt: ${totalPages}`);
      console.log(`Canvas-opdrachten verwerkt: ${totalAssignments}`);
      console.log(`Tussenkoppen verwerkt: ${totalSubHeaders}`);
      console.log(`Externe websites verwerkt: ${totalExternalUrls}`);
      console.log(`Afbeeldingsbestanden verwerkt: ${totalImageFiles}`);
      console.log(`Bestandsverwijzingen verwerkt: ${totalFileReferences}`);
      console.log(`PDF-bijlage-items verwerkt: ${totalPdfAppendixFiles}`);
      console.log(`Reguliere discussies verwerkt: ${totalRegularDiscussions}`);
      console.log(`Beoordeelde discussies verwerkt: ${totalGradedDiscussions}`);
      console.log(`PDF-bijlagen opgenomen: ${pendingPdfAppendices.length}`);
      console.log(`Ingevoegde bronpagina's: ${totalPdfAppendixPages}`);
      console.log(`Oorspronkelijke PDF-pagina's: ${merged.originalPageCount}`);
      console.log(`Uiteindelijke PDF-pagina's: ${merged.totalPageCount}`);
      console.log(`Geldige interne links: ${linkValidation.validLinks}`);

      console.log("\n--- Moduleonderdelen statistieken ---");

      for (const [type, count] of moduleItemStatistics) {
        console.log(`${type}: ${count}`);
      }

      console.log(`\nTotaal aangetroffen: ${totalModuleItems}`);
      console.log(`Totaal verwerkt: ${totalProcessedItems}`);
      console.log(`Totaal overgeslagen: ${totalSkippedItems}`);
      console.log(`Inhoudsopgave-items: ${tocEntries.length}`);
      console.log("Moduleonderdelenstatistieken gevalideerd.");
      console.log("Inhoudsopgavestatistieken gevalideerd.");
      console.log(`Bestand: ${outputPath}`);
    } finally {
      await browser.close();
    }
  } finally {
    window.close();
  }
}

main().catch(error => {
  console.error("Fout:", error.message);
  process.exitCode = 1;
});
