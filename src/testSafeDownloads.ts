import assert from "node:assert/strict";
import { PDFDocument, PDFName, PDFDict } from "pdf-lib";
import {
  downloadCanvasFile,
  hasImageSignature
} from "./canvasFileDownloader.js";
import type { CanvasFile } from "./canvasFiles.js";
import { embedCanvasImages } from "./canvasImages.js";
import { loadPdfAppendix } from "./pdfAppendixLoader.js";
import { renderFileReference } from "./fileReferenceRenderer.js";

const origin = "https://canvas.example.test";
const token = "synthetic-secret";
const pdfHeader = new TextEncoder().encode("%PDF-1.7\n");
const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
const file = {
  id: 1, url: `${origin}/files/1/download?verifier=synthetic`,
  size: 0, "content-type": "application/pdf",
  display_name: "test.pdf", filename: "test.pdf",
  locked: false, hidden: false, locked_for_user: false, hidden_for_user: false
} as CanvasFile;

function response(bytes: Uint8Array = pdfHeader, mime = "application/pdf") {
  return new Response(Buffer.from(bytes), {
    headers: { "content-type": mime }
  });
}

async function main() {
  let checks = 0;
  async function reject(action: () => Promise<unknown>, pattern: RegExp) {
    await assert.rejects(action, error => {
      assert.ok(error instanceof Error);
      assert.match(error.message, pattern);
      assert.equal(error.message.includes(token), false);
      assert.equal(error.message.includes("verifier="), false);
      return true;
    });
    checks++;
  }

  for (const url of [
    "http://canvas.example.test/file", "https://evil.example/file",
    "https://canvas.example.test:8443/file",
    "https://user:password@canvas.example.test/file", "invalid"
  ]) {
    await reject(() => downloadCanvasFile({ ...file, url }, origin, token, {
      fetchImpl: async () => { assert.fail("Onveilige URL is opgehaald"); }
    }), /HTTPS|host|poort|Inloggegevens|Ongeldige/);
  }
  let calls = 0;
  await downloadCanvasFile(file, origin, token, {
    fetchImpl: async (input, init) => {
      calls++;
      assert.equal(init?.redirect, "manual");
      const auth = new Headers(init?.headers).get("authorization");
      if (calls === 1) {
        assert.equal(auth, `Bearer ${token}`);
        return new Response(null, {
          status: 302,
          headers: { location: "https://cdn.inst-fs-fra-prod.inscloudgate.net/file" }
        });
      }
      assert.equal(new URL(String(input)).hostname,
        "cdn.inst-fs-fra-prod.inscloudgate.net");
      assert.equal(auth, null);
      return response();
    }
  });
  assert.equal(calls, 2);
  checks++;

  calls = 0;
  await reject(() => downloadCanvasFile(file, origin, token, {
    fetchImpl: async () => {
      calls++;
      return new Response(null, {
        status: 302, headers: { location: "https://evil.example/file" }
      });
    }
  }), /host/);
  assert.equal(calls, 1);
  await reject(() => downloadCanvasFile(file, origin, token, {
    fetchImpl: async () => new Response(null, {
      status: 302, headers: { location: file.url }
    })
  }), /redirects/);
  await reject(() => downloadCanvasFile(file, origin, token, {
    fetchImpl: async () => new Response(null, { status: 302 })
  }), /Redirect zonder/);

  for (const status of [401, 403, 404, 429, 500, 503]) {
    await reject(() => downloadCanvasFile(file, origin, token, {
      fetchImpl: async () => new Response(null, { status })
    }), new RegExp(`HTTP ${status}`));
  }
  await reject(() => downloadCanvasFile(file, origin, token, {
    fetchImpl: async () => response(pdfHeader, "text/html")
  }), /MIME/);
  await reject(() => downloadCanvasFile(file, origin, token, {
    fetchImpl: async () => response(png)
  }), /MIME/);
  await reject(() => downloadCanvasFile(file, origin, token, {
    fetchImpl: async () => response(new Uint8Array())
  }), /leeg/);
  await reject(() => downloadCanvasFile({ ...file, size: 100 }, origin, token, {
    maxBytes: 10, fetchImpl: async () => { assert.fail("Metadata te groot"); }
  }), /downloadlimiet/);
  await reject(() => downloadCanvasFile(file, origin, token, {
    maxBytes: 4, fetchImpl: async () => response()
  }), /te groot/);
  let cancelled = false;
  await reject(() => downloadCanvasFile(file, origin, token, {
    maxBytes: 4,
    fetchImpl: async () => new Response(new ReadableStream({
      start(controller) { controller.enqueue(new Uint8Array(5)); },
      cancel() { cancelled = true; }
    }), { headers: { "content-type": "application/pdf" } })
  }), /te groot/);
  assert.equal(cancelled, true);
  await reject(() => downloadCanvasFile(file, origin, token, {
    fetchImpl: async () => new Response(new ReadableStream({
      start(controller) { controller.error(new Error(`${token} ${file.url}`)); }
    }), { headers: { "content-type": "application/pdf" } })
  }), /Downloadstream/);
  await reject(() => downloadCanvasFile(file, origin, token, {
    maxBytes: 4, fetchImpl: async () => new Response("x", {
      headers: { "content-type": "application/pdf", "content-length": "100" }
    })
  }), /groottelimiet/);
  await reject(() => downloadCanvasFile(file, origin, token, {
    fetchImpl: async () => { throw new Error(`${file.url} ${token}`); }
  }), /request mislukt/);

  // Houd de test levend: AbortSignal.timeout is in Node zelf unref'ed.
  const keepAlive = setInterval(() => undefined, 1000);
  try {
    await reject(() => downloadCanvasFile(file, origin, token, {
      timeoutMs: 5,
      fetchImpl: async (_input, init) => new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error(token)));
      })
    }), /tijdslimiet/);
  } finally {
    clearInterval(keepAlive);
  }

  assert.ok(hasImageSignature(png, "image/png"));
  assert.ok(hasImageSignature(Uint8Array.from([255, 216, 255]), "image/jpeg"));
  assert.ok(hasImageSignature(new TextEncoder().encode("GIF89a"), "image/gif"));
  assert.ok(hasImageSignature(new TextEncoder().encode("RIFF0000WEBP"), "image/webp"));
  assert.equal(hasImageSignature(pdfHeader, "image/png"), false);
  checks++;

  const originalFetch = globalThis.fetch;
  try {
    let fallbacks = 0;
    globalThis.fetch = async input => {
      if (String(input).includes("/api/v1/")) {
        return Response.json({
          ...file, size: png.length, "content-type": "image/png"
        });
      }
      return response(png, "image/png");
    };
    const embedded = await embedCanvasImages(
      `<img src="${origin}/files/1/preview">`, origin, token,
      { onFallback: () => { fallbacks++; } }
    );
    assert.match(embedded, /data:image\/png;base64,/);
    assert.equal(fallbacks, 0);
    globalThis.fetch = async input => {
      if (String(input).includes("/api/v1/")) {
        return Response.json({
          ...file, size: pdfHeader.length, "content-type": "image/png"
        });
      }
      return response(pdfHeader, "image/png");
    };
    const placeholder = await embedCanvasImages(
      `<img src="${origin}/files/1/preview"><img src="https://evil.example/x">`,
      origin, token, { onFallback: () => { fallbacks++; } }
    );
    assert.doesNotMatch(placeholder, /<img|verifier|synthetic-secret/);
    assert.match(placeholder, /Afbeelding niet beschikbaar/);
    assert.equal(fallbacks, 2);
    checks++;

    globalThis.fetch = async () => response();
    await assert.rejects(() => loadPdfAppendix(file, origin, token));
    checks++;
    const doc = await PDFDocument.create();
    doc.addPage();
    const valid = await doc.save();
    globalThis.fetch = async () => response(valid);
    assert.equal((await loadPdfAppendix(file, origin, token)).analysis.pageCount, 1);
    const empty = await PDFDocument.create();
    const emptyBytes = await empty.save({ addDefaultPage: false });
    globalThis.fetch = async () => response(emptyBytes);
    await assert.rejects(() => loadPdfAppendix(file, origin, token), /leeg/);
    checks++;
    // Synthetische Encrypt-trailer test de versleutelingsweigering,
    // geen echte versleutelde cursusdata nodig.
    doc.context.trailerInfo.Encrypt = doc.context.register(
      PDFDict.withContext(doc.context)
    );
    doc.catalog.set(PDFName.of("Synthetic"), PDFName.of("Fixture"));
    const encrypted = await doc.save();
    globalThis.fetch = async () => response(encrypted);
    await assert.rejects(() => loadPdfAppendix(file, origin, token), /versleuteld/);
    const large = await PDFDocument.create();
    for (let index = 0; index < 201; index++) large.addPage();
    const largeBytes = await large.save();
    globalThis.fetch = async () => response(largeBytes);
    await assert.rejects(() => loadPdfAppendix(file, origin, token), /200 pagina/);
    checks += 3;
    const reference = renderFileReference(file, origin, 1);
    assert.match(reference, /https:\/\/canvas.example.test\/courses\/1\/files\/1/);
    assert.doesNotMatch(reference, /verifier|synthetic-secret/);
  } finally {
    globalThis.fetch = originalFetch;
  }
  console.log(`Veilige downloads: ${checks} controles geslaagd.`);
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "Test mislukt.");
  process.exitCode = 1;
});
