import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import {
  containsSensitiveUrlParameters,
  createCanvasHtmlSanitizer,
  getSafeUrlForLog
} from "./htmlSanitizer.js";

function main() {
  const sanitizer = createCanvasHtmlSanitizer();

  try {
    const unsafeHtml = `
      <script>alert(1)</script>
      <iframe src="https://attacker.example/frame"></iframe>
      <object data="https://attacker.example/object"></object>
      <embed src="https://attacker.example/embed">
      <form action="https://attacker.example/post"></form>
      <svg><script>alert(2)</script></svg>
      <math><mi>x</mi></math>
      <link rel="stylesheet" href="https://attacker.example/style.css">
      <style>body { display: none; }</style>
      <p style="color:red" onclick="alert(3)">Veilige tekst</p>
      <a
        href="https://canvas.example.test/files/1?verifier=secret&download=1"
        ping="https://attacker.example/ping"
      >Bestand</a>
      <a href="javascript:alert(4)">Onveilig</a>
      <a href="https://user:password@attacker.example/path">Credentials</a>
      <img
        src="https://canvas.example.test/files/42/preview?verifier=secret"
        srcset="https://attacker.example/large.png 2x"
        data-api-endpoint="https://canvas.example.test/api/v1/files/42?access_token=secret"
        data-api-returntype="File"
      >
    `;

    const beforeEmbedding =
      sanitizer.sanitizeBeforeEmbedding(unsafeHtml);
    const beforeDom = new JSDOM(beforeEmbedding);

    try {
      const document = beforeDom.window.document;

      assert.equal(
        document.querySelectorAll(
          "script, iframe, object, embed, form, svg, math, link, style"
        ).length,
        0
      );
      assert.equal(
        document.querySelector("[onclick], [style], [srcset], [ping]"),
        null
      );
      assert.equal(beforeEmbedding.includes("verifier"), false);
      assert.equal(beforeEmbedding.includes("access_token"), false);
      assert.equal(beforeEmbedding.includes("secret"), false);
      assert.equal(
        document.querySelector("img")
          ?.getAttribute("data-api-endpoint"),
        "https://canvas.example.test/api/v1/files/42"
      );
      assert.equal(
        document.querySelector('a[href^="javascript:"]'),
        null
      );
      assert.equal(
        [...document.querySelectorAll("a")]
          .some(anchor => anchor.href.includes("@attacker.example")),
        false
      );
    } finally {
      beforeDom.window.close();
    }

    const transformedHtml = `
      ${beforeEmbedding}
      <img src="data:image/png;base64,QUJDRA=="
        data-api-endpoint="https://canvas.example.test/api/v1/files/42">
      <img src="https://attacker.example/tracker.png">
      <video src="https://attacker.example/video.mp4"></video>
    `;
    const afterEmbedding =
      sanitizer.sanitizeAfterEmbedding(transformedHtml);
    const afterDom = new JSDOM(afterEmbedding);

    try {
      const document = afterDom.window.document;

      assert.equal(
        document.querySelectorAll("[data-api-endpoint]").length,
        0
      );
      assert.equal(
        document.querySelectorAll("img").length,
        1
      );
      assert.match(
        document.querySelector("img")?.getAttribute("src") ?? "",
        /^data:image\/png;base64,/
      );
      assert.equal(
        document.querySelector("video")?.hasAttribute("src"),
        false
      );
      assert.match(
        document.body.textContent ?? "",
        /niet-ondersteunde afbeelding/
      );
    } finally {
      afterDom.window.close();
    }

    assert.equal(
      getSafeUrlForLog(
        "https://canvas.example.test/files/42?verifier=secret#fragment"
      ),
      "https://canvas.example.test/files/42"
    );
    assert.equal(
      getSafeUrlForLog("not a url"),
      "[ongeldige URL]"
    );
    assert.equal(
      containsSensitiveUrlParameters(beforeEmbedding),
      false
    );
    assert.equal(
      containsSensitiveUrlParameters(
        '<a href="https://example.test/file?verifier=secret">'
      ),
      true
    );

    console.log("HTML-sanitization en veilige URL-logging geslaagd.");
  } finally {
    sanitizer.close();
  }
}

main();
