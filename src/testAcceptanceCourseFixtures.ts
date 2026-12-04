import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

async function runFixture() {
  const directory = mkdtempSync(path.join(os.tmpdir(), "opencode", "18k-fixture-"));
  process.chdir(directory);
  process.env.CANVAS_BASE_URL = "https://canvas.example.test";
  process.env.CANVAS_API_TOKEN = "synthetic-only";
  process.env.CANVAS_COURSE_ID = "1";
  process.env.CANVAS_EXPORT_MODE = "published-only";
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin, "https://canvas.example.test");
    if (url.pathname === "/files/2/download") {
      return new Response("%PDF-1.7\n", {
        headers: { "content-type": "application/pdf" }
      });
    }
    assert.equal(init?.redirect, "error");
    switch (url.pathname) {
      case "/api/v1/courses/1":
        return Response.json({
          id: 1, name: "Synthetische acceptatie", course_code: "FIXTURE",
          workflow_state: "available"
        });
      case "/api/v1/courses/1/modules":
        return Response.json([
          { id: 1, name: "Lege module", position: 1, published: true },
          { id: 2, name: "Gepubliceerde fixturemodule", position: 2, published: true }
        ]);
      case "/api/v1/courses/1/modules/1/items":
        return Response.json([]);
      case "/api/v1/courses/1/modules/2/items":
        return Response.json([
          { id: 1, type: "Page", page_url: "lesson", position: 1,
            title: "Lange les", published: true },
          { id: 2, type: "File", content_id: 2, position: 2,
            title: "Corrupte PDF", published: true },
          { id: 3, type: "Page", position: 3, title: "Ontbrekend pagina-ID", published: true },
          { id: 4, type: "Quiz", content_id: 4, position: 4, title: "Niet ondersteund", published: true },
          { id: 5, type: "ExternalTool", position: 5, title: "Niet ondersteund", published: true }
        ]);
      case "/api/v1/courses/1/pages/lesson":
        return Response.json({
          title: "Een zeer lange lesnaam die over meerdere regels moet kunnen afbreken ".repeat(3),
          body: '<p>Synthetische les</p><img src="/files/404/preview">',
          published: true
        });
      case "/api/v1/files/404":
        return new Response(null, { status: 404 });
      case "/api/v1/courses/1/files/2":
        return Response.json({
          id: 2, display_name: "corrupt.pdf", filename: "corrupt.pdf",
          "content-type": "application/pdf", size: 9,
          locked: false, hidden: false,
          locked_for_user: false, hidden_for_user: false,
          url: "https://canvas.example.test/files/2/download"
        });
      default:
        throw new Error("Onverwachte fixture-request.");
    }
  };
  await import("./testIntegratedCoursePdf.js");
}

if (process.argv.includes("--fixture")) {
  awaitFixture();
} else {
  mkdirSync(path.join(os.tmpdir(), "opencode"), { recursive: true });
  const child = spawnSync(process.execPath, [
    "--import", "tsx", path.resolve(process.argv[1]), "--fixture"
  ], { encoding: "utf8", timeout: 120_000 });
  assert.equal(child.status, 0, child.stderr || "Fixture-export mislukt.");
  assert.match(child.stdout, /Modules verwerkt: 2/);
  assert.match(child.stdout, /Totaal aangetroffen: 5/);
  assert.match(child.stdout, /Totaal verwerkt: 2/);
  assert.match(child.stdout, /Totaal overgeslagen: 3/);
  assert.match(child.stdout, /Inhoudsopgave-items: 4/);
  assert.match(child.stdout, /Afbeeldingsfallbacks: 1/);
  assert.match(child.stdout, /PDF-fallbacks: 1/);
  assert.match(child.stdout, /PDF-bijlagen opgenomen: 0/);
  const filename = child.stdout.match(/Bestand: (.+)/)?.[1]?.trim();
  assert.ok(filename && existsSync(filename));
  console.log("Fixture-export geslaagd: lege module, lange titel, ontbrekende afbeelding,");
  console.log("corrupte PDF-fallback, geen bijlagen en expliciet getelde unsupported/missende-ID-items.");
  console.log(`Fixture-PDF: ${filename}`);
}

function awaitFixture() {
  runFixture().catch(() => {
    console.error("Fixture-initialisatie mislukt.");
    process.exitCode = 1;
  });
}
