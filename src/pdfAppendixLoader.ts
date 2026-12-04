import type { CanvasFile } from "./canvasFiles.js";
import { downloadCanvasFile } from "./canvasFileDownloader.js";
import { analyzePdf } from "./pdfAnalyzer.js";

export async function loadPdfAppendix(
  file: CanvasFile,
  baseUrl: string,
  token: string
) {
  const bytes = await downloadCanvasFile(file, baseUrl, token, {
    expectedContentTypes: ["application/pdf"]
  });
  const analysis = await analyzePdf(bytes);
  if (analysis.encrypted || analysis.pageCount < 1 || analysis.pageCount > 200) {
    throw new Error("PDF is versleuteld, leeg of bevat meer dan 200 pagina's.");
  }
  return { bytes, analysis };
}
