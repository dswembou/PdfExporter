# Projectcontext — Canvas PDF Exporter

## Doel en organisatie
MBO Utrecht, Canvas Fase 2, projectmanagement volgens PRINCE2 Light. Doel: Canvas-cursus exporteren als zelfstandig, leesbaar lesboek in PDF, met hoofdstukken in modulevolgorde, opdrachten, rubrics, afbeeldingen, verwijzingen en bijlagen. Uiteindelijk een Canvas LTI 1.3-tool. Huidige fase: lokaal proof of concept, geen productievoorziening.

## Omgeving
Windows, PowerShell, VS Code/OpenCode. Projectmap historisch `C:\Users\dvwak\Development\PDF_Exporter`. Node.js v26.13.1, npm 11.20.0 en TypeScript 7.0.2/tsx zijn eerder gemeld; verifieer lokaal. TypeScript NodeNext, ESM-imports met .js-extensie. Express prototype op localhost:3000; Playwright Chromium voor HTML naar PDF; JSDOM en DOMPurify voor HTML; pdfjs-dist voor PDF-analyse en links; pdf-lib voor samenvoegen en nummering; dotenv voor configuratie. Controleer actuele package.json en tsconfig.

Omgevingsvariabelen: CANVAS_BASE_URL, CANVAS_API_TOKEN, CANVAS_COURSE_ID. Testomgeving `https://mboutrecht.instructure.com`, cursus 654, Ontwikkelcursus - Unity Prototypes, cursuscode OOI25998O08PTY, ongepubliceerd. Geen token in dit document. Productieautorisatie is nog niet gerealiseerd.

## Ontwikkelgeschiedenis
1. Node/TypeScript/Express en eerste Playwright PDF-prototype; dotenv en gitignore.
2. Canvas API: cursus, modules, module-items, pagina-HTML en paginatie (per_page=100, Link rel=next).
3. Module- en cursusexport met hoofdstukken, afbeeldingen als data-URI, inhoudsopgave en paginanummers. Eerste volledige test had 23 modules, 70 pagina's, 93 TOC-links en 205 PDF-pagina's; dit zijn historische aantallen.
4. Twee-pass PDF-generatie: placeholders 000, PDF.js leest linkdestinaties, tweede render met paginanummers, vergelijking van bestemmingen. 93 links destijds gevalideerd.
5. Opdrachten en rubrics geïntegreerd; testopdrachten 55043, 55044, 55045, ieder 4 punten. Rubric met criteria, ratings, omschrijvingen, punten, ranges en ignore_for_scoring.
6. Afzonderlijke renderers voor tussenkoppen, externe URLs, bestanden, afbeeldingen, PDF-bijlagen en discussies ontwikkeld en getest.
7. PDF-bijlagen: download, signatuur, analyse, voorblad, samenvoegen, rotatie/crop, paginaposities, linkvalidatie en nummering afzonderlijk getest. Werkelijke Canvas-PDF in standalone integratietest succesvol: 5 basispagina's + 4 bronpagina's = 9; TOC [3,4,5] werd [3,4,9]. Synthetische test met twee bijlagen (3 en 4 pagina's) en verschillende formaten/rotaties eveneens geslaagd.
8. Centrale integratie 18j.1–18j.5 geaccepteerd. Bij 18j.4 werd eerst per ongeluk oude code uitgevoerd; na vervanging geslaagd. 18j.5 reguliere en beoordeelde discussies geaccepteerd door gebruiker. Actuele 18j.5-broncode is lokaal leidend; deze overdracht bevat geen kopie daarvan.

## Architectuur en componenten
| Bestand (src/) | Verantwoordelijkheid |
|---|---|
| server.ts, pdfGenerator.ts | Vroege Express/Playwright-prototypes |
| testCanvas.ts, testModules.ts, testModuleItems.ts, testPageContent.ts | API-proeven |
| testCanvasPdf.ts, testModulePdf.ts, testCoursePdf.ts | Historische exportprototypes |
| testIntegratedCoursePdf.ts | Centrale werkende exportengine, versie 18j.5 |
| canvasImages.ts | embedCanvasImages(html,baseUrl,token), Canvas-file-ID uit img/src/data-api-endpoint, data-URI |
| canvasAssignments.ts | getCanvasAssignment(baseUrl,token,courseId,assignmentId) |
| assignmentRenderer.ts | renderAssignment(assignment,safeDescription), assignmentStyles |
| rubricRenderer.ts | renderRubric(rubric), rubricStyles |
| subHeaderRenderer.ts | renderSubHeader(title), subHeaderStyles |
| externalUrlRenderer.ts | renderExternalUrl(title,url), externalUrlStyles; HTTP(S), geen URL-credentials |
| canvasFiles.ts | getCanvasFile(baseUrl,token,courseId,fileId), classifyCanvasFile, formatFileSize |
| imageFileRenderer.ts | renderImageFile(file,baseUrl,token,courseId), imageFileStyles; JPEG/PNG/GIF/WebP, max 10 MB |
| fileReferenceRenderer.ts | renderFileReference(file,baseUrl,courseId), fileReferenceStyles; stabiele Canvas-link |
| canvasDiscussions.ts | getCanvasDiscussion(baseUrl,token,courseId,discussionId) |
| discussionRenderer.ts | renderDiscussion(discussion,safeMessage,baseUrl,courseId,assignment?), discussionStyles |
| canvasFileDownloader.ts | downloadCanvasFile(file,baseUrl,token), hasPdfSignature(bytes) |
| pdfAnalyzer.ts | analyzePdf(bytes) |
| pdfAppendixRenderer.ts | createPdfAppendix, renderPdfAppendixReference, renderPdfAppendixCover, pdfAppendixStyles |
| pdfAppendixMerger.ts | mergePdfAppendices(mainPdfBytes,appendices) |
| pdfPagePositionMapper.ts | createPdfPagePositionMap, getFinalPageNumber |
| pdfPageNumbering.ts | addPdfPageNumbers(bytes,options) |
| pdfPageMapper.ts | getPdfLinkDestinations(bytes,expectedLinks) |
| pdfLinkValidator.ts | validatePdfInternalLinks(bytes) |
| pdfJsConfig.ts | standardFontDataUrl, isEvalSupported:false |

### Centrale verwerking
Cursus ophalen, modules sorteren op position, module-items ophalen en sorteren op position. isSupportedModuleItem controleert type en benodigde ID/URL. SubHeader heeft geen nummer of TOC-item. Andere ondersteunde items krijgen een nummer en anchorId lesson-{moduleIndex+1}-{itemIndex+1}. Per module een chapter-anchor. Page en Assignment: HTML opschonen, afbeeldingen insluiten, opnieuw opschonen. File: ondersteunde afbeelding insluiten; overige bestanden stabiele Canvas-verwijzing. Discussion: instructies en optioneel gekoppelde assignment/rubric, geen reacties. TOC en HTML opbouwen, Playwright render, PDF.js paginanummers bepalen, tweede render, valideren en schrijven naar output/canvas-integrated-course.pdf. Statistieken controleren dat verwerkt + overgeslagen = aangetroffen; TOC telt hoofdstukken en genummerde items, niet tussenkoppen.

### PDF-hulpmiddelen (historische interfaces; verifieer bron)
- CanvasFile: id, display_name, filename, content-type, url, size, locked/hidden/locked_for_user/hidden_for_user. Classificatie pdf/image/word/powerpoint/excel/video/audio/other.
- PdfAnalysis: pageCount, encrypted, metadata, pages met afmetingen/rotatie/orientatie, formats, mixedPageFormats, mixedOrientations. Analyzer gebruikt MediaBox; CropBox/UserUnit kunnen afwijken.
- createPdfAppendix(number,file,analysis,sourceModule) geeft PdfAppendix met anchorId `appendix-{number}`; weigert versleutelde of lege PDF. Reference linkt naar cover; cover bevat titel, bronmodule, formaat en omvang.
- PdfAppendixInput: number, filename, bytes, insertAfterPage (1-based basis-PDF). mergePdfAppendices geeft bytes, originalPageCount, totalPageCount, appendices met firstPage/lastPage/pageCount. Max 200 pagina's per bijlage; embedPage met CropBox, rotatie 0/90/180/270, A4 portrait/landscape, marges en footerreserve. Bronannotaties/interactiviteit worden niet behouden.
- createPdfPagePositionMap(originalPageCount,placements): placements {number,insertAfterPage,pageCount}; mapping bevat originalPages, appendices, totalPageCount. getFinalPageNumber(mapping,originalPage).
- addPdfPageNumbers(bytes,{showTotalPages,fontSize,bottomOffset,skipCover}); standaard doorlopende footer Pagina x van y. Schakel Playwright-footer uit als deze functie wordt gebruikt, anders dubbele nummering.
- getPdfLinkDestinations: PDF.js leest directe en named linkdestinaties, sorteert annotaties op y/x; verwacht één annotatie per TOC-item. Bekende kwetsbaarheid: afgebroken titels kunnen meerdere annotaties geven; interne links in inhoud kunnen mapping vervuilen. Los robuust op in 18j.7, of eerder indien noodzakelijk voor correcte 18j.6. Valideer semantische bestemmingen, niet alleen geldige paginanummers.
- validatePdfInternalLinks: controleert interne bestemmingen, telt valid/invalid; bewijst niet zelfstandig dat een link naar het juiste hoofdstuk wijst.

## Testdata en baseline (18j.5)
24 modules; 80 module-items: 68 Page, 3 Assignment, 2 SubHeader, 4 File, 1 ExternalUrl, 2 Discussion. Verwacht 80 verwerkt, 0 overgeslagen, 102 TOC-items. Gebruiker heeft acceptatie bevestigd; exacte actuele API-data niet onafhankelijk opnieuw opgehaald.

Testmodule `Testmodule PDF Exporter` ID 51253, ongepubliceerd. Volgorde: testkop; canvas-lesboek.pdf (738767, 4 A4-pagina's, 54.2 KB); bonnetje_dirk.jpeg (738771, 285.7 KB); feedback_poster.docx (738772, 157.4 KB); Theory_U_morph_opzet.pptx (738773, 291.9 KB); Unity externe URL; testDiscussie (6008); tweede testkop; reguliere pagina; Testdiscussie met beoordeling (6009). Bestandsitems waren gepubliceerd ondanks ongepubliceerde module.

Discussie 6008: Unity of Unreal, niet beoordeeld. 6009: gekoppelde assignment 55062, 10 punten, criteria Argumentatie en Inhoudelijke vergelijking, afbeelding 739127. Verplichte eerste reactie is instelbaar; beide scenario's getest. Geen studentreacties ophalen.

## Beveiliging en bekende technische schuld
Downloadhosts historisch: Canvas-origin, cdn.inst-fs-fra-prod.inscloudgate.net, inst-fs-fra-prod.inscloudgate.net en regex `^a\d+-\d+\.cluster\d+\.canvas-user-content\.com$`. Verifieer actuele tenantbehoefte; geen brede wildcard zonder beoordeling. Downloader: max 25 MB, 30 s, max 3 redirects, streaming limiet en PDF-signatuur. Oudere image downloader controleerde grootte pas na volledige download. Centrale API-paginatie en redirectbeleid moeten worden gecontroleerd; oude versies stuurden token blind naar next-URL. Controleer SSRF, DNS, contenttype, foutafhandeling, signed URLs, externe links, HTML-sanitization en browserisolatie. Geen volledige malwarecontrole of productieautorisatie. Zie AGENTS.md.
