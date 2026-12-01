import { pdfJsConfig } from "./pdfJsConfig.js";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export interface PdfLinkDestination {
  sourcePage: number;
  targetPage: number;
  x: number;
  y: number;
  width: number;
}

export interface PdfLinkDestinationOptions {
  requireTocMarkers?: boolean;
  markerStartRatio?: number;
  markerMaxWidthRatio?: number;
}

export async function getPdfLinkDestinations(
  pdfBuffer: Uint8Array,
  expectedLinks: number,
  options: PdfLinkDestinationOptions = {}
): Promise<PdfLinkDestination[]> {

  if (!Number.isInteger(expectedLinks) || expectedLinks < 0) {
    throw new Error("Ongeldig verwacht aantal TOC-links.");
  }

  if (expectedLinks === 0) {
    return [];
  }

  const {
    requireTocMarkers = false,
    markerStartRatio = 0.8,
    markerMaxWidthRatio = 0.12
  } = options;

  if (
    !Number.isFinite(markerStartRatio) ||
    !Number.isFinite(markerMaxWidthRatio) ||
    markerStartRatio <= 0 ||
    markerStartRatio >= 1 ||
    markerMaxWidthRatio <= 0 ||
    markerMaxWidthRatio >= 1
  ) {
    throw new Error("Ongeldige TOC-markerconfiguratie.");
  }

  const loadingTask = getDocument({
    ...pdfJsConfig,
    data: new Uint8Array(pdfBuffer)
  });

  const pdf = await loadingTask.promise;

  const allLinks: PdfLinkDestination[] = [];
  const markerLinks: PdfLinkDestination[] = [];

  try {
    // De eerste pagina is het voorblad.
    // De inhoudsopgave begint op pagina 2.

    for (
      let pageNumber = 2;
      pageNumber <= pdf.numPages;
      pageNumber++
    ) {
      const page = await pdf.getPage(pageNumber);
      const annotations = await page.getAnnotations();
      const [pageLeft, , pageRight] = page.view;
      const pageWidth = pageRight - pageLeft;
      const markerStart =
        pageLeft + pageWidth * markerStartRatio;
      const markerMaxWidth =
        pageWidth * markerMaxWidthRatio;

      const pageLinks: PdfLinkDestination[] = [];

      for (const annotation of annotations) {
        if (annotation.subtype !== "Link") {
          continue;
        }

        let destination = annotation.dest;

        if (typeof destination === "string") {
          destination = await pdf.getDestination(destination);
        }

        if (!Array.isArray(destination) || !destination.length) {
          continue;
        }

        const pageRef = destination[0];

        let pageIndex: number;

        if (typeof pageRef === "number") {
          pageIndex = pageRef;
        } else if (pageRef && typeof pageRef === "object") {
          pageIndex = await pdf.getPageIndex(pageRef);
        } else {
          continue;
        }

        const rect = annotation.rect ?? [0, 0, 0, 0];

        pageLinks.push({
          sourcePage: pageNumber,
          targetPage: pageIndex + 1,
          x: rect[0],
          y: rect[3],
          width: Math.abs(rect[2] - rect[0])
        });
      }

      // Sorteer links op hun visuele leesvolgorde.
      pageLinks.sort((a, b) => {
        if (Math.abs(a.y - b.y) > 2) {
          return b.y - a.y;
        }

        return a.x - b.x;
      });

      allLinks.push(...pageLinks);

      // De vaste paginanummer-link staat als enige TOC-link in
      // de smalle rechterkolom. Titelregels mogen daardoor zonder
      // dubbeltelling over meerdere PDF-annotaties afbreken.
      markerLinks.push(
        ...pageLinks.filter(
          link =>
            link.x >= markerStart &&
            link.width > 0 &&
            link.width <= markerMaxWidth
        )
      );

      if (markerLinks.length >= expectedLinks) {
        break;
      }
    }

    if (markerLinks.length === expectedLinks) {
      return markerLinks;
    }

    if (requireTocMarkers) {
      throw new Error(
        `Verwacht: ${expectedLinks} TOC-markers, gevonden: ${markerLinks.length}`
      );
    }

    // Compatibiliteit met oudere PDF's zonder afzonderlijke
    // paginanummer-markers.
    if (allLinks.length < expectedLinks) {
      throw new Error(
        `Verwacht: ${expectedLinks} links, gevonden: ${allLinks.length}`
      );
    }

    return allLinks.slice(0, expectedLinks);

  } finally {
    await loadingTask.destroy();
  }
}
