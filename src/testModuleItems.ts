
import "dotenv/config";
import { createCanvasApiClient } from "./canvasApiClient.js";
import { getSafeUrlForLog } from "./htmlSanitizer.js";

interface CanvasModule {
  id: number;
  name: string;
  position: number;
  published: boolean;
}

interface CanvasModuleItem {
  id: number;
  module_id: number;
  position: number;
  title: string;
  type: string;
  published: boolean;
  page_url?: string;
  content_id?: number;
  external_url?: string;
}

const baseUrl = process.env.CANVAS_BASE_URL;
const token = process.env.CANVAS_API_TOKEN;
const courseId = process.env.CANVAS_COURSE_ID;

if (!baseUrl || !token || !courseId) {
  throw new Error("Canvas-configuratie ontbreekt.");
}

const canvasApi = createCanvasApiClient(baseUrl, token);
const coursePath =
  `/api/v1/courses/${encodeURIComponent(courseId)}`;

async function main() {
  console.log("Canvas-cursusstructuur ophalen...\n");

  const modules = await canvasApi.getAll<CanvasModule>(
    `${coursePath}/modules`
  );

  modules.sort((a, b) => a.position - b.position);

  let totalItems = 0;

  for (const module of modules) {
    console.log(`\n${"=".repeat(55)}`);
    console.log(`MODULE ${module.position}: ${module.name}`);
    console.log(`Gepubliceerd: ${module.published ? "Ja" : "Nee"}`);
    console.log("=".repeat(55));

    const items = await canvasApi.getAll<CanvasModuleItem>(
      `${coursePath}/modules/${module.id}/items`
    );

    items.sort((a, b) => a.position - b.position);

    for (const item of items) {
      totalItems++;

      console.log(
        `  ${item.position}. [${item.type}] ${item.title}`
      );

      console.log(
        `     Gepubliceerd: ${item.published ? "Ja" : "Nee"}`
      );

      if (item.type === "Page") {
        console.log(
          `     Page URL aanwezig: ${Boolean(item.page_url)}`
        );
      }

      if (item.type === "Assignment" || item.type === "Quiz") {
        console.log(`     Content ID: ${item.content_id ?? "Onbekend"}`);
      }

      if (item.type === "ExternalUrl") {
        console.log(
          `     Externe URL: ${
            getSafeUrlForLog(item.external_url ?? "")
          }`
        );
      }
    }

    console.log(`\nAantal onderdelen: ${items.length}`);
  }

  console.log(`\n${"=".repeat(55)}`);
  console.log(`Totaal modules: ${modules.length}`);
  console.log(`Totaal onderdelen: ${totalItems}`);
}

main().catch(error => {
  console.error("Fout:", error.message);
  process.exitCode = 1;
});
