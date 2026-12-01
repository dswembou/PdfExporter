const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
const DEFAULT_MAX_PAGES = 100;
const DEFAULT_MAX_ITEMS = 10_000;

export interface CanvasApiClientOptions {
  timeoutMs?: number;
  maxResponseBytes?: number;
  maxPages?: number;
  maxItems?: number;
  fetchImpl?: typeof fetch;
}

export interface CanvasApiClient {
  getJson<T>(apiPath: string | URL): Promise<T>;
  getAll<T>(apiPath: string | URL): Promise<T[]>;
}

function requirePositiveInteger(
  value: number,
  name: string
): number {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`Ongeldige Canvas API-limiet: ${name}.`);
  }

  return value;
}

function parseCanvasOrigin(baseUrl: string): URL {
  let url: URL;

  try {
    url = new URL(baseUrl);
  } catch {
    throw new Error("Ongeldige Canvas-basis-URL.");
  }

  if (
    url.protocol !== "https:" ||
    (url.port && url.port !== "443") ||
    url.username ||
    url.password
  ) {
    throw new Error(
      "Canvas-basis-URL moet HTTPS zonder inloggegevens of afwijkende poort gebruiken."
    );
  }

  return new URL(url.origin);
}

function splitLinkHeader(header: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let inAngleBrackets = false;
  let inQuotes = false;

  for (let index = 0; index < header.length; index++) {
    const character = header[index];

    if (character === "<" && !inQuotes) {
      inAngleBrackets = true;
    } else if (character === ">" && !inQuotes) {
      inAngleBrackets = false;
    } else if (character === '"' && !inAngleBrackets) {
      inQuotes = !inQuotes;
    } else if (
      character === "," &&
      !inAngleBrackets &&
      !inQuotes
    ) {
      parts.push(header.slice(start, index).trim());
      start = index + 1;
    }
  }

  parts.push(header.slice(start).trim());
  return parts.filter(Boolean);
}

function getNextLink(header: string | null): string | null {
  if (!header) {
    return null;
  }

  for (const part of splitLinkHeader(header)) {
    const target = part.match(/^<([^>]+)>/)?.[1];
    const relation = part.match(
      /;\s*rel\s*=\s*(?:"([^"]*)"|([^;,\s]+))/i
    );
    const relations = (relation?.[1] ?? relation?.[2] ?? "")
      .split(/\s+/);

    if (target && relations.includes("next")) {
      return target;
    }
  }

  return null;
}

async function cancelBody(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // De fout die de request afkeurt blijft leidend.
  }
}

async function readJson<T>(
  response: Response,
  maxResponseBytes: number
): Promise<T> {
  const contentLengthHeader = response.headers.get("content-length");

  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);

    if (
      Number.isFinite(contentLength) &&
      contentLength > maxResponseBytes
    ) {
      await cancelBody(response);
      throw new Error("Canvas API-respons overschrijdt de groottelimiet.");
    }
  }

  if (!response.body) {
    throw new Error("Canvas API-respons bevat geen inhoud.");
  }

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

      if (totalBytes > maxResponseBytes) {
        throw new Error(
          "Canvas API-respons overschrijdt de groottelimiet."
        );
      }

      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }

  if (totalBytes === 0) {
    throw new Error("Canvas API-respons bevat geen inhoud.");
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;

  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch {
    throw new Error("Canvas API-respons bevat ongeldige JSON.");
  }
}

export function createCanvasApiClient(
  baseUrl: string,
  token: string,
  options: CanvasApiClientOptions = {}
): CanvasApiClient {
  const canvasOrigin = parseCanvasOrigin(baseUrl);
  const timeoutMs = requirePositiveInteger(
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    "timeoutMs"
  );
  const maxResponseBytes = requirePositiveInteger(
    options.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES,
    "maxResponseBytes"
  );
  const maxPages = requirePositiveInteger(
    options.maxPages ?? DEFAULT_MAX_PAGES,
    "maxPages"
  );
  const maxItems = requirePositiveInteger(
    options.maxItems ?? DEFAULT_MAX_ITEMS,
    "maxItems"
  );
  const fetchImpl = options.fetchImpl ?? fetch;

  if (!token) {
    throw new Error("Canvas API-token ontbreekt.");
  }

  function validateApiUrl(apiPath: string | URL): URL {
    let url: URL;

    try {
      url = new URL(apiPath, canvasOrigin);
    } catch {
      throw new Error("Ongeldige Canvas API-URL.");
    }

    if (
      url.origin !== canvasOrigin.origin ||
      url.protocol !== "https:" ||
      (url.port && url.port !== "443") ||
      url.username ||
      url.password ||
      url.hash ||
      !url.pathname.startsWith("/api/v1/")
    ) {
      throw new Error(
        "Canvas API-URL valt buiten de toegestane Canvas-origin."
      );
    }

    return url;
  }

  async function requestJson<T>(apiPath: string | URL): Promise<{
    data: T;
    nextLink: string | null;
  }> {
    const url = validateApiUrl(apiPath);
    const signal = AbortSignal.timeout(timeoutMs);
    let response: Response;

    try {
      response = await fetchImpl(url, {
        method: "GET",
        redirect: "error",
        signal,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json"
        }
      });
    } catch {
      if (signal.aborted) {
        throw new Error("Canvas API-request heeft de tijdslimiet overschreden.");
      }

      throw new Error("Canvas API-request mislukt.");
    }

    if (!response.ok) {
      await cancelBody(response);
      throw new Error(`Canvas API-fout: HTTP ${response.status}.`);
    }

    const contentType = response.headers
      .get("content-type")
      ?.split(";")[0]
      .trim();

    if (
      !contentType ||
      !/^application\/(?:json|[a-z0-9!#$&^_.+-]+\+json)$/i.test(
        contentType
      )
    ) {
      await cancelBody(response);
      throw new Error(
        "Canvas API-respons heeft geen ondersteund JSON-inhoudstype."
      );
    }

    return {
      data: await readJson<T>(response, maxResponseBytes),
      nextLink: getNextLink(response.headers.get("link"))
    };
  }

  return {
    async getJson<T>(apiPath: string | URL): Promise<T> {
      return (await requestJson<T>(apiPath)).data;
    },

    async getAll<T>(apiPath: string | URL): Promise<T[]> {
      const firstUrl = validateApiUrl(apiPath);
      firstUrl.searchParams.set("per_page", "100");

      const results: T[] = [];
      const visitedUrls = new Set<string>();
      let nextUrl: URL | null = firstUrl;
      let pageCount = 0;

      while (nextUrl) {
        const validatedUrl = validateApiUrl(nextUrl);
        const normalizedUrl = validatedUrl.toString();

        if (visitedUrls.has(normalizedUrl)) {
          throw new Error("Canvas API-paginatie bevat een lus.");
        }

        if (pageCount >= maxPages) {
          throw new Error(
            "Canvas API-paginatie overschrijdt het maximale aantal pagina's."
          );
        }

        visitedUrls.add(normalizedUrl);
        pageCount++;

        const { data, nextLink } =
          await requestJson<unknown>(validatedUrl);

        if (!Array.isArray(data)) {
          throw new Error(
            "Canvas API-paginatie verwacht een JSON-array."
          );
        }

        results.push(...data as T[]);

        if (results.length > maxItems) {
          throw new Error(
            "Canvas API-paginatie overschrijdt het maximale aantal items."
          );
        }

        nextUrl = nextLink ? validateApiUrl(nextLink) : null;
      }

      return results;
    }
  };
}
