
import type { CanvasFile } from "./canvasFiles.js";

const DEFAULT_MAX_FILE_SIZE = 25 * 1024 * 1024;
const DEFAULT_MAX_REDIRECTS = 3;
const DEFAULT_DOWNLOAD_TIMEOUT = 30_000;

export interface CanvasFileDownloadOptions {
  maxBytes?: number;
  maxRedirects?: number;
  timeoutMs?: number;
  expectedContentTypes?: readonly string[];
  validateSignature?: boolean;
  fetchImpl?: typeof fetch;
}

export interface DownloadedCanvasFile {
  bytes: Uint8Array;
  contentType: string;
}

function normalizeContentType(value: string): string {
  return value.toLowerCase().split(";")[0].trim();
}

function requirePositiveInteger(
  value: number,
  name: string
): number {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`Ongeldige downloadlimiet: ${name}.`);
  }

  return value;
}

export async function downloadCanvasFileWithMetadata(
  file: CanvasFile,
  baseUrl: string,
  token: string,
  options: CanvasFileDownloadOptions = {}
): Promise<DownloadedCanvasFile> {

  let base: URL;
  try {
    base = new URL(baseUrl);
  } catch {
    throw new Error("Ongeldige Canvas-basis-URL.");
  }
  if (
    base.protocol !== "https:" || base.port ||
    base.username || base.password
  ) {
    throw new Error("Onveilige Canvas-basis-URL.");
  }
  const canvasOrigin = base.origin;
  const maxBytes = requirePositiveInteger(
    options.maxBytes ?? DEFAULT_MAX_FILE_SIZE,
    "maxBytes"
  );
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  if (!Number.isInteger(maxRedirects) || maxRedirects < 0) {
    throw new Error("Ongeldige downloadlimiet: maxRedirects.");
  }
  const timeoutMs = requirePositiveInteger(
    options.timeoutMs ?? DEFAULT_DOWNLOAD_TIMEOUT,
    "timeoutMs"
  );
  const fetchImpl = options.fetchImpl ?? fetch;
  const expectedContentTypes = (
    options.expectedContentTypes ??
    [file["content-type"]]
  ).map(normalizeContentType);
  const validateSignature =
    options.validateSignature ?? true;

  const allowedDownloadHosts = new Set([
    new URL(canvasOrigin).hostname,
    "cdn.inst-fs-fra-prod.inscloudgate.net",
    "inst-fs-fra-prod.inscloudgate.net"
  ]);

  function isAllowedDownloadHost(
    hostname: string
  ): boolean {

    const host = hostname.toLowerCase();

    if (allowedDownloadHosts.has(host)) {
      return true;
    }

    const canvasFileHost =
      /^a\d+-\d+\.cluster\d+\.canvas-user-content\.com$/;

    return canvasFileHost.test(host);
  }

  if (!file.url) {
    throw new Error("Geen download-URL beschikbaar.");
  }

  if (
    !Number.isSafeInteger(file.size) ||
    file.size < 0
  ) {
    throw new Error("Ongeldige bestandsgrootte in Canvas-metadata.");
  }

  if (file.size > maxBytes) {
    throw new Error(
      "Bestand overschrijdt de downloadlimiet."
    );
  }

  let currentUrl: URL;
  try {
    currentUrl = new URL(file.url);
  } catch {
    throw new Error("Ongeldige download-URL.");
  }

  const signal = AbortSignal.timeout(
    timeoutMs
  );

  for (
    let redirectCount = 0;
    redirectCount <= maxRedirects;
    redirectCount++
  ) {

    if (currentUrl.protocol !== "https:") {
      throw new Error(
        "Alleen HTTPS-downloads zijn toegestaan."
      );
    }

    if (
      currentUrl.port &&
      currentUrl.port !== "443"
    ) {
      throw new Error(
        "Niet-toegestane downloadpoort."
      );
    }

    if (currentUrl.username || currentUrl.password) {
      throw new Error(
        "Inloggegevens in download-URL."
      );
    }

    if (!isAllowedDownloadHost(currentUrl.hostname)) {
      throw new Error(
        `Downloadhost niet toegestaan: ${currentUrl.hostname}`
      );
    }

    console.log(
      `Downloadhost: ${currentUrl.hostname}`
    );

    const headers: Record<string, string> = {
      Accept: "*/*"
    };

    // API-token uitsluitend naar de eigen Canvas-omgeving.

    if (currentUrl.origin === canvasOrigin) {
      headers.Authorization = `Bearer ${token}`;
    }

    let response: Response;

    try {
      response = await fetchImpl(currentUrl, {
        headers,
        redirect: "manual",
        signal
      });
    } catch {
      if (signal.aborted) {
        throw new Error(
          "Download heeft de tijdslimiet overschreden."
        );
      }

      throw new Error("Downloadrequest mislukt.");
    }

    // Redirects handmatig verwerken.

    if (
      [301, 302, 303, 307, 308].includes(response.status)
    ) {

      const location = response.headers.get(
        "location"
      );

      await response.body?.cancel();

      if (!location) {
        throw new Error(
          "Redirect zonder bestemmingsadres."
        );
      }

      if (redirectCount === maxRedirects) {
        throw new Error(
          "Maximaal aantal redirects bereikt."
        );
      }

      try {
        currentUrl = new URL(location, currentUrl);
      } catch {
        throw new Error("Ongeldig redirectadres.");
      }

      continue;
    }

    if (!response.ok) {

      await response.body?.cancel();

      throw new Error(
        `Download mislukt: HTTP ${response.status}`
      );
    }

    const contentType = normalizeContentType(
      response.headers.get("content-type") ?? ""
    );

    if (
      !contentType ||
      !expectedContentTypes.includes(contentType)
    ) {
      await response.body?.cancel();
      throw new Error(
        "Download heeft een onverwacht MIME-type."
      );
    }

    const contentLength = Number(
      response.headers.get("content-length") ?? 0
    );

    if (contentLength > maxBytes) {

      await response.body?.cancel();

      throw new Error(
        "Download overschrijdt de bestandsgroottelimiet."
      );
    }

    if (!response.body) {
      throw new Error("Download bevat geen inhoud.");
    }

    // Bestand streamend downloaden.

    const reader = response.body.getReader();

    const chunks: Uint8Array[] = [];

    let totalBytes = 0;

    try {

      while (true) {

        const { done, value } = await reader.read();

        if (done) {
          break;
        }

        totalBytes += value.byteLength;

        if (totalBytes > maxBytes) {
          throw new Error(
            "Download afgebroken: bestand te groot."
          );
        }

        chunks.push(value);
      }

    } catch {
      throw new Error(
        signal.aborted
          ? "Download heeft de tijdslimiet overschreden."
          : "Downloadstream mislukt of bestand te groot."
      );
    } finally {

      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }

    if (totalBytes === 0) {
      throw new Error("Gedownload bestand is leeg.");
    }

    const result = new Uint8Array(totalBytes);

    let offset = 0;

    for (const chunk of chunks) {

      result.set(chunk, offset);

      offset += chunk.byteLength;
    }

    if (
      validateSignature &&
      !hasSignatureForMimeType(result, contentType)
    ) {
      throw new Error(
        "Downloadinhoud komt niet overeen met het MIME-type."
      );
    }

    return {
      bytes: result,
      contentType
    };
  }

  throw new Error("Bestand kon niet worden gedownload.");
}

export async function downloadCanvasFile(
  file: CanvasFile,
  baseUrl: string,
  token: string,
  options: CanvasFileDownloadOptions = {}
): Promise<Uint8Array> {
  return (
    await downloadCanvasFileWithMetadata(
      file,
      baseUrl,
      token,
      options
    )
  ).bytes;
}

export function hasPdfSignature(
  bytes: Uint8Array
): boolean {

  const header = new TextDecoder().decode(
    bytes.subarray(0, 5)
  );

  return header === "%PDF-";
}

export function hasImageSignature(
  bytes: Uint8Array,
  contentType: string
): boolean {
  const mimeType = normalizeContentType(contentType);

  if (mimeType === "image/jpeg") {
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  }

  if (mimeType === "image/png") {
    const pngSignature = [
      0x89, 0x50, 0x4e, 0x47,
      0x0d, 0x0a, 0x1a, 0x0a
    ];

    return pngSignature.every(
      (value, index) => bytes[index] === value
    );
  }

  if (mimeType === "image/gif") {
    const header = new TextDecoder().decode(
      bytes.subarray(0, 6)
    );

    return header === "GIF87a" || header === "GIF89a";
  }

  if (mimeType === "image/webp") {
    const riff = new TextDecoder().decode(
      bytes.subarray(0, 4)
    );
    const webp = new TextDecoder().decode(
      bytes.subarray(8, 12)
    );

    return riff === "RIFF" && webp === "WEBP";
  }

  return false;
}

export function hasSignatureForMimeType(
  bytes: Uint8Array,
  contentType: string
): boolean {
  const mimeType = normalizeContentType(contentType);

  if (mimeType === "application/pdf") {
    return hasPdfSignature(bytes);
  }

  if (mimeType.startsWith("image/")) {
    return hasImageSignature(bytes, mimeType);
  }

  return false;
}
