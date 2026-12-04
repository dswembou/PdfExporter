import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync, mkdtempSync, writeFileSync, readFileSync, existsSync
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { pdfJsConfig } from "./pdfJsConfig.js";
import { createCanvasExportPolicy } from "./canvasExportPolicy.js";

const origin = "https://mboutrecht.instructure.com";
const visibleFile = {
  locked: false, hidden: false, locked_for_user: false, hidden_for_user: false
};
const fixtureIndex = process.argv.indexOf("--fixture");

async function fixture(scenario: string) {
  mkdirSync(path.join(os.tmpdir(), "opencode"), { recursive: true });
  const directory = mkdtempSync(path.join(os.tmpdir(), "opencode", "policy-"));
  process.chdir(directory);
  process.env.CANVAS_BASE_URL = origin;
  process.env.CANVAS_API_TOKEN = "synthetic-only";
  process.env.CANVAS_COURSE_ID = "654";
  process.env.CANVAS_EXPORT_MODE =
    scenario === "development" ? "development-unpublished" : "published-only";
  process.env.NODE_ENV = scenario === "production" ? "production" : "development";
  const calls: string[] = [];
  process.on("exit", () => writeFileSync(
    path.join(directory, "calls.json"), JSON.stringify(calls)
  ));
  console.log(`POLICY_FIXTURE_DIR=${directory}`);
  const prefix = "/api/v1/courses/654";
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin, origin);
    calls.push(url.pathname);
    if (url.pathname === "/download/1") {
      return new Response(Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aA1sAAAAASUVORK5CYII=",
        "base64"
      ), { headers: { "content-type": "image/png" } });
    }
    assert.equal(init?.redirect, "error");
    if (url.pathname === prefix) {
      return Response.json({
        id: 654, name: "Policy fixture", course_code: "POLICY",
        workflow_state: scenario === "denied-course" ? "unpublished"
          : scenario === "unknown-course" ? undefined : "available"
      });
    }
    if (url.pathname === `${prefix}/modules`) {
      return Response.json(scenario === "no-modules" ? [] : [
        { id: 1, name: "Visible module", position: 1, published: true },
        { id: 2, name: "PRIVATE_MODULE", position: 2, published: false },
        { id: 3, name: "DENIED_MODULE", position: 3,
          published: true, locked_for_user: true },
        { id: 4, name: "UNKNOWN_MODULE", position: 4 }
      ]);
    }
    if (url.pathname === `${prefix}/modules/2/items`) {
      return Response.json([]);
    }
    if (url.pathname === `${prefix}/modules/1/items`) {
      return Response.json([
        { id: 1, type: "Page", page_url: "draft", published: false, position: 1 },
        { id: 2, type: "Page", page_url: "private-body", published: true, position: 2 },
        { id: 3, type: "Assignment", content_id: 3, published: true, position: 3 },
        { id: 4, type: "Discussion", content_id: 4, published: true, position: 4 },
        { id: 5, type: "File", content_id: 5, published: true, position: 5 },
        { id: 6, type: "Page", page_url: "visible", published: true, position: 6 },
        { id: 7, type: "Discussion", content_id: 7, published: true, position: 7 },
        { id: 8, type: "Page", page_url: "unknown-body", published: true, position: 8 },
        { id: 9, type: "ExternalUrl", title: "Visible link",
          external_url: "https://example.test/", published: true, position: 9 },
        { id: 10, type: "Page", page_url: "unknown-item", position: 10 },
        { id: 11, type: "SubHeader", title: "Visible header", published: true, position: 11 }
      ]);
    }
    if (url.pathname === `${prefix}/pages/draft` ||
        url.pathname === `${prefix}/pages/private-body`) {
      return Response.json({
        title: "PRIVATE_LESSON", published: false,
        body: '<p>DRAFT_CONTENT</p><img src="/files/111/preview">'
      });
    }
    if (url.pathname === `${prefix}/pages/unknown-body`) {
      return Response.json({ title: "UNKNOWN_LESSON", body: "<p>UNKNOWN_CONTENT</p>" });
    }
    if (url.pathname === `${prefix}/pages/visible`) {
      return Response.json({
        title: "Visible lesson", published: true,
        body: '<p>VISIBLE_CONTENT</p><img src="/files/1/preview"><img src="/files/2/preview">'
      });
    }
    if (url.pathname === `${prefix}/assignments/3`) {
      return Response.json({
        id: 3, name: "DENIED_ASSIGNMENT", published: true,
        locked_for_user: true, description: "<p>DENIED_CONTENT</p>"
      });
    }
    if (url.pathname === `${prefix}/discussion_topics/4`) {
      return Response.json({
        id: 4, title: "DENIED_DISCUSSION", published: true,
        locked_for_user: true, assignment_id: 77
      });
    }
    if (url.pathname === `${prefix}/discussion_topics/7`) {
      return Response.json({
        id: 7, title: "LINKED_PRIVATE", published: true,
        assignment_id: 8, message: '<img src="/files/111/preview">'
      });
    }
    if (url.pathname === `${prefix}/assignments/8`) {
      return Response.json({ id: 8, published: false, locked_for_user: true });
    }
    if (url.pathname === `${prefix}/files/5`) {
      return Response.json({
        id: 5, display_name: "DENIED_FILE", filename: "denied.pdf",
        ...visibleFile, locked_for_user: true, url: `${origin}/download/5`,
        size: 10, "content-type": "application/pdf"
      });
    }
    if (url.pathname === "/api/v1/files/1" || url.pathname === "/api/v1/files/2") {
      const id = url.pathname.endsWith("/1") ? 1 : 2;
      return Response.json({
        id, ...visibleFile, hidden: true, locked_for_user: id === 2, size: 0,
        url: `${origin}/download/${id}`, "content-type": "image/png"
      });
    }
    throw new Error("Onverwachte policy-fixture-request.");
  };
  await import("./testIntegratedCoursePdf.js");
}

async function main() {
  const standard = createCanvasExportPolicy(origin, "654");
  const development = createCanvasExportPolicy(
    origin, "654", "development-unpublished", "development"
  );
  assert.equal(standard.allowsCourse({ workflow_state: "unpublished" }), false);
  assert.equal(standard.allowsCourse({}), false);
  assert.equal(standard.allowsCourse({ workflow_state: "available" }), true);
  assert.equal(development.allowsCourse({ workflow_state: "unpublished" }), true);
  assert.equal(development.allowsCourse({ workflow_state: "deleted" }), false);
  assert.equal(standard.allowsContent({ published: false }), false);
  assert.equal(standard.allowsContent({}), false);
  assert.equal(development.allowsContent({}), false);
  assert.equal(development.allowsContent({ published: false }), true);
  for (const policy of [standard, development]) {
    for (const denial of [
      { locked_for_user: true }, { hidden_for_user: true },
      { access_restricted_by_date: true }, { lock_info: {} }, { state: "locked" }
    ]) {
      assert.equal(policy.allowsContent({ published: true, ...denial }), false);
      assert.equal(policy.allowsCourse({ workflow_state: "available", ...denial }), false);
      assert.equal(policy.allowsFile({ ...visibleFile, ...denial }), false);
    }
    assert.equal(policy.allowsFile({}), false);
    assert.equal(policy.allowsFile(visibleFile), true);
    assert.equal(policy.allowsFile({ ...visibleFile, hidden: true }), false);
    assert.equal(policy.allowsFile(
      { ...visibleFile, hidden: true }, "embedded-image"
    ), true);
    assert.equal(policy.allowsFile(
      { ...visibleFile, hidden: true, locked_for_user: true }, "embedded-image"
    ), false);
    assert.equal(policy.allowsFile({ ...visibleFile, locked: true }), false);
  }
  for (const [base, course, env] of [
    [origin, "723", "development"], [origin, "654", "production"],
    ["https://other.example.test", "654", "development"]
  ]) {
    assert.throws(() => createCanvasExportPolicy(
      base, course, "development-unpublished", env
    ), /uitsluitend|Productie-export/);
  }
  assert.throws(() => createCanvasExportPolicy(
    origin, "654", "published-only", "production"
  ), /Productie-export/);
  assert.throws(() => createCanvasExportPolicy(origin, "654", "typo"), /Onbekende/);

  for (const scenario of [
    "published", "development", "denied-course", "unknown-course", "no-modules", "production"
  ]) {
    const child = spawnSync(process.execPath, [
      "--import", "tsx", path.resolve(process.argv[1]), "--fixture", scenario
    ], { encoding: "utf8", timeout: 120_000 });
    const directory = child.stdout.match(/POLICY_FIXTURE_DIR=(.+)/)?.[1]?.trim();
    assert.ok(directory);
    const calls: string[] = JSON.parse(readFileSync(path.join(directory, "calls.json"), "utf8"));
    const pdfPath = path.join(directory, "output", "canvas-integrated-course.pdf");
    if (scenario === "production") {
      assert.equal(child.status, 1);
      assert.deepEqual(calls, []);
      assert.equal(existsSync(pdfPath), false);
      continue;
    }
    if (scenario === "denied-course" || scenario === "unknown-course") {
      assert.equal(child.status, 1);
      assert.deepEqual(calls, ["/api/v1/courses/654"]);
      assert.equal(existsSync(pdfPath), false);
      continue;
    }
    if (scenario === "no-modules") {
      assert.equal(child.status, 1);
      assert.equal(calls.length, 2);
      assert.equal(existsSync(pdfPath), false);
      continue;
    }
    assert.equal(child.status, 0, child.stderr);
    for (const deniedPath of [
      "/modules/3/items", "/modules/4/items", "/pages/unknown-item",
      "/assignments/77", "/download/2", "/download/5"
    ]) {
      assert.equal(calls.some(call => call.includes(deniedPath)), false, deniedPath);
    }
    if (scenario === "published") {
      assert.equal(calls.includes("/api/v1/files/111"), false);
      assert.equal(calls.some(call => call.endsWith("/modules/2/items")), false);
      assert.equal(calls.some(call => call.endsWith("/pages/draft")), false);
      assert.match(child.stdout, /Modules verwerkt: 1/);
      assert.match(child.stdout, /Module-items uitgesloten door beleid: 8/);
      assert.match(child.stdout, /Inhoudsopgave-items: 3/);
    } else {
      assert.match(child.stdout, /Modules verwerkt: 2/);
      assert.match(child.stdout, /Inhoudsopgave-items: 6/);
    }
    assert.match(child.stdout, /Afbeeldingen uitgesloten door beleid: 1/);
    assert.match(child.stdout, /PDF-fallbacks: 0/);
    const task = getDocument({ ...pdfJsConfig, data: new Uint8Array(readFileSync(pdfPath)) });
    try {
      const pdf = await task.promise;
      let text = "";
      for (let index = 1; index <= pdf.numPages; index++) {
        text += (await (await pdf.getPage(index)).getTextContent()).items
          .map(item => "str" in item ? item.str : "").join(" ");
      }
      assert.match(text, /VISIBLE_CONTENT/);
      assert.doesNotMatch(text, /DENIED_|UNKNOWN_|LINKED_PRIVATE/);
      if (scenario === "published") {
        assert.doesNotMatch(text, /PRIVATE_|DRAFT_CONTENT/);
      } else {
        assert.match(text, /DRAFT_CONTENT/);
      }
    } finally {
      await task.destroy();
    }
    console.log(`Policy-fixture ${scenario}: PDF en requestgrenzen correct.`);
  }
  console.log("Publicatie- en toegangspolicy geslaagd.");
}

if (fixtureIndex >= 0) {
  fixture(process.argv[fixtureIndex + 1]).catch(() => { process.exitCode = 1; });
} else {
  main().catch(error => {
    console.error(error instanceof Error ? error.message : "Policytest mislukt.");
    process.exitCode = 1;
  });
}
