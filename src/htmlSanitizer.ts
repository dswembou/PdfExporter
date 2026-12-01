import { JSDOM } from "jsdom";
import createDOMPurify from "dompurify";

const FORBIDDEN_TAGS = [
  "script",
  "iframe",
  "object",
  "embed",
  "form",
  "svg",
  "math",
  "link",
  "style"
];

const FORBIDDEN_ATTRIBUTES = [
  "style",
  "srcset",
  "ping",
  "formaction",
  "poster",
  "background",
  "xlink:href",
  "srcdoc",
  "nonce"
];

const SENSITIVE_QUERY_PARAMETERS = new Set([
  "verifier",
  "signature",
  "x-amz-signature",
  "x-amz-credential",
  "x-amz-security-token",
  "key-pair-id",
  "policy",
  "expires",
  "token",
  "access_token"
]);

const URL_ATTRIBUTES = [
  "href",
  "src",
  "data-api-endpoint"
];

const SAFE_EMBEDDED_IMAGE =
  /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=\s]+$/i;

const SENSITIVE_URL_PARAMETER_PATTERN =
  /(?:[?&]|&amp;)(?:verifier|signature|x-amz-[^=&#\s]+|key-pair-id|policy|expires|token|access_token)=/i;

export interface CanvasHtmlSanitizer {
  sanitizeBeforeEmbedding(html: string): string;
  sanitizeAfterEmbedding(html: string): string;
  close(): void;
}

function stripSensitiveQueryParameters(value: string): string {
  if (
    value.startsWith("#") ||
    value.startsWith("mailto:") ||
    value.startsWith("tel:") ||
    value.startsWith("data:")
  ) {
    return value;
  }

  if (value.startsWith("//")) {
    return "";
  }

  const isAbsolute = /^[a-z][a-z0-9+.-]*:/i.test(value);
  let url: URL;

  try {
    url = new URL(value, "https://sanitizer.invalid");
  } catch {
    return "";
  }

  if (url.username || url.password) {
    return "";
  }

  for (const key of [...url.searchParams.keys()]) {
    const normalizedKey = key.toLowerCase();

    if (
      SENSITIVE_QUERY_PARAMETERS.has(normalizedKey) ||
      normalizedKey.startsWith("x-amz-")
    ) {
      url.searchParams.delete(key);
    }
  }

  if (isAbsolute) {
    return url.toString();
  }

  return `${url.pathname}${url.search}${url.hash}`;
}

export function createCanvasHtmlSanitizer(): CanvasHtmlSanitizer {
  const dom = new JSDOM("");
  const document = dom.window.document;
  const purify = createDOMPurify(dom.window);

  function sanitize(
    html: string,
    afterEmbedding: boolean
  ): string {
    const sanitized = String(purify.sanitize(html, {
      FORBID_TAGS: FORBIDDEN_TAGS,
      FORBID_ATTR: FORBIDDEN_ATTRIBUTES
    }));
    const template = document.createElement("template");
    template.innerHTML = sanitized;

    for (const element of template.content.querySelectorAll("*")) {
      for (const attribute of URL_ATTRIBUTES) {
        const value = element.getAttribute(attribute);

        if (value == null) {
          continue;
        }

        const safeValue = stripSensitiveQueryParameters(value);

        if (safeValue) {
          element.setAttribute(attribute, safeValue);
        } else {
          element.removeAttribute(attribute);
        }
      }

      if (!afterEmbedding) {
        continue;
      }

      element.removeAttribute("data-api-endpoint");
      element.removeAttribute("data-api-returntype");

      if (element.tagName.toLowerCase() === "img") {
        const source = element.getAttribute("src") ?? "";

        if (!SAFE_EMBEDDED_IMAGE.test(source)) {
          element.replaceWith(
            document.createTextNode(
              "[Externe of niet-ondersteunde afbeelding]"
            )
          );
        }
      } else {
        element.removeAttribute("src");
      }
    }

    return template.innerHTML;
  }

  return {
    sanitizeBeforeEmbedding(html: string): string {
      return sanitize(html, false);
    },

    sanitizeAfterEmbedding(html: string): string {
      return sanitize(html, true);
    },

    close(): void {
      dom.window.close();
    }
  };
}

export function getSafeUrlForLog(value: string): string {
  try {
    const url = new URL(value);

    if (
      url.protocol !== "https:" &&
      url.protocol !== "http:"
    ) {
      return "[niet-ondersteunde URL]";
    }

    return `${url.origin}${url.pathname}`;
  } catch {
    return "[ongeldige URL]";
  }
}

export function containsSensitiveUrlParameters(
  value: string
): boolean {
  return SENSITIVE_URL_PARAMETER_PATTERN.test(value);
}
