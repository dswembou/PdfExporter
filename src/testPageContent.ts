
import "dotenv/config";
import { createCanvasApiClient } from "./canvasApiClient.js";

interface CanvasModule {
  id: number;
  name: string;
  position: number;
}

interface CanvasModuleItem {
  id: number;
  title: string;
  type: string;
  position: number;
  page_url?: string;
}

interface CanvasPage {
  title: string;
  body: string | null;
  url: string;
  published: boolean;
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
  console.log("Canvas-pagina zoeken...\n");

  const modules = await canvasApi.getAll<CanvasModule>(
    `${coursePath}/modules`
  );

  modules.sort((a, b) => a.position - b.position);

  let selectedPage: CanvasModuleItem | undefined;

  for (const module of modules) {
    const items = await canvasApi.getAll<CanvasModuleItem>(
      `${coursePath}/modules/${module.id}/items`
    );

    selectedPage = items.find(
      item => item.type === "Page" && item.page_url
    );

    if (selectedPage) {
      console.log(`Module: ${module.name}`);
      break;
    }
  }

  if (!selectedPage?.page_url) {
    console.log("Geen Canvas-pagina gevonden.");
    return;
  }

  const page = await canvasApi.getJson<CanvasPage>(
    coursePath +
    `/pages/${encodeURIComponent(selectedPage.page_url)}`
  );

  console.log(`Titel: ${page.title}`);
  console.log(`Canvas-pagina-URL aanwezig: ${Boolean(page.url)}`);
  console.log(
    `Gepubliceerd: ${page.published ? "Ja" : "Nee"}`
  );

  console.log(
    `HTML-inhoud aanwezig: ${Boolean(page.body?.trim())}`
  );
  console.log(
    `Lengte HTML-inhoud: ${page.body?.length ?? 0} tekens`
  );
  console.log(
    "Ruwe HTML wordt om veiligheidsredenen niet gelogd."
  );
}

main().catch(error => {
  console.error("Fout:", error.message);
  process.exitCode = 1;
});
