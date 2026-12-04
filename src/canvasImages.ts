import { JSDOM } from "jsdom";
import { createCanvasApiClient } from "./canvasApiClient.js";
import type { CanvasFile } from "./canvasFiles.js";
import { downloadCanvasFileWithMetadata } from "./canvasFileDownloader.js";
import {
  createCanvasExportPolicy,
  type CanvasExportPolicy
} from "./canvasExportPolicy.js";

const MAX_IMAGES = 50;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const IMAGE_CONTENT_TYPES = [
  "image/png", "image/jpeg", "image/gif", "image/webp"
] as const;

export interface CanvasImageOptions {
  onFallback?: () => void;
  onPolicyExcluded?: () => void;
  policy?: CanvasExportPolicy;
}

export async function embedCanvasImages(
  html: string,
  canvasBaseUrl: string,
  token: string,
  options: CanvasImageOptions = {}
): Promise<string> {
  const dom = new JSDOM(html);
  try {
    const document = dom.window.document;
    const images = [...document.querySelectorAll("img")];
    const apiClient = createCanvasApiClient(canvasBaseUrl, token);
    const policy = options.policy ??
      createCanvasExportPolicy(canvasBaseUrl, "", "published-only");

    for (const [index, image] of images.entries()) {
      const source = image.getAttribute("data-api-endpoint")
        ?? image.getAttribute("src") ?? "";
      const fileId = source.match(/\/files\/(\d+)(?:[/?#]|$)/)?.[1];
      try {
        if (!fileId || index >= MAX_IMAGES) {
          throw new Error("Niet-ondersteunde afbeelding of afbeeldingslimiet.");
        }
        const file = await apiClient.getJson<CanvasFile>(
          `/api/v1/files/${fileId}`
        );
        if (!policy.allowsFile(file, "embedded-image")) {
          console.warn("Afbeelding uitgesloten door exportbeleid.");
          image.replaceWith(document.createTextNode(
            "[Afbeelding uitgesloten door exportbeleid]"
          ));
          options.onPolicyExcluded?.();
          continue;
        }
        const mime = (file["content-type"] ?? "")
          .toLowerCase().split(";")[0].trim();
        if (!IMAGE_CONTENT_TYPES.some(type => type === mime)) {
          throw new Error("Niet-ondersteund afbeeldingstype.");
        }
        const { bytes, contentType } =
          await downloadCanvasFileWithMetadata(file, canvasBaseUrl, token, {
            maxBytes: MAX_IMAGE_BYTES,
            expectedContentTypes: [mime]
          });
        image.setAttribute(
          "src",
          `data:${contentType};base64,${Buffer.from(bytes).toString("base64")}`
        );
        image.removeAttribute("srcset");
        image.removeAttribute("data-api-endpoint");
        image.removeAttribute("data-api-returntype");
        console.log(`Afbeelding ${fileId} toegevoegd`);
      } catch {
        // Geen onbetrouwbare fouttekst of download-URL in logs.
        console.warn("Afbeelding niet beschikbaar; veilige placeholder gebruikt.");
        image.replaceWith(document.createTextNode(
          "[Afbeelding niet beschikbaar]"
        ));
        options.onFallback?.();
      }
    }
    return document.body.innerHTML;
  } finally {
    dom.window.close();
  }
}
