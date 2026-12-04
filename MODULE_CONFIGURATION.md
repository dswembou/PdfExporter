# Typecheck en moduleconfiguratie

Status: afgerond en expliciet geaccepteerd op 4 december 2026.

## Keuze

Het project gebruikt native ESM: `"type": "module"` in `package.json`,
met `module` en `moduleResolution` op `NodeNext` in `tsconfig.json`.
Dit sluit aan bij de bestaande `import`/`export`-broncode, `.js`-extensies
in lokale imports en `import.meta.url` in de PDF.js-configuratie.

Lokale imports houden hun `.js`-extensie, ook in TypeScript. De compiler
verwijst zo naar bestaande bestanden na compilatie naar `dist/`.
Gebruik voor een eventuele expliciete CommonJS-uitzondering `.cjs`/`.cts`,
niet een tweede conflicterende moduleconfiguratie voor het hele project.

## Commando's op Windows

```powershell
npm.cmd run typecheck
npm.cmd run build
npx.cmd tsx src/testIntegratedCoursePdf.ts
node dist/testIntegratedCoursePdf.js
```

De twee laatste commando's starten een echte alleen-lezen Canvas-export met
de via dotenv geconfigureerde cursus. Voer ze alleen uit voor geautoriseerde
cursusdata. De bestaande `npm test`-placeholder is geen testsuite.

## Typeveiligheid

- Alle bestanden onder `src/**/*.ts`, inclusief historische prototypes,
  blijven onderdeel van de algemene typecheck.
- `strict` blijft ingeschakeld; geen `any`, `@ts-ignore` of uitsluitingen
  toegevoegd om meldingen te verbergen.
- De bestaande `skipLibCheck`-instelling is niet gewijzigd.
- `noEmitOnError: true` voorkomt nieuwe compileruitvoer bij typefouten.
  Een eerder bestaande `dist/` wordt daarmee niet automatisch opgeruimd.
- Historische paginatielussen kregen een expliciet `Response`-type.
- Gevalideerde omgevingsvariabelen worden waar nodig buiten callbacks
  vastgelegd. Geen non-null-asserties toegevoegd.
- De centrale exportengine is voor deze correctie niet gewijzigd.

## Verificatie op 4 december 2026

Herstelpunt: schone gebruikerscommit `0673bfe`.
Baseline: 26 meldingen bij `npx.cmd tsc --noEmit`.

Na correctie:

- Algemene typecheck en build: geslaagd.
- Negen actuele regressietests via `npx.cmd tsx src/<naam>.ts`: geslaagd
  (`testCanvasApiClient`, `testSafeDownloads`, `testHtmlSanitizer`,
  `testDiscussionRenderer`, `testRobustPdfPageMapper`,
  `testPdfPagePositionMapper`, `testMultiplePdfAppendices`,
  `testPdfTocWithAppendices`, `testAcceptanceCourseFixtures`).
- Zeven gebouwde tests via `node dist/<naam>.js`: geslaagd
  (dezelfde lijst zonder `testPdfPagePositionMapper` en
  `testMultiplePdfAppendices`).
- Volledige gebouwde Canvas-export via `node dist/testIntegratedCoursePdf.js`:
  geslaagd in 218,06 seconden; 80/80 items verwerkt, 103 TOC-items,
  216 pagina's, 211 geldige interne links en nul fallbacks.
- Onafhankelijke eindcontrole via
  `node dist/testAcceptancePdf.js output/canvas-module-check.pdf 103 212 213`:
  alle 216 definitieve footers correct, nul ongeldige interne links en geen
  gevoelige URL-parameters in 101 externe linkannotaties.
  Resultaat: `output/canvas-module-check.pdf` (12.437.667 bytes).
- `npm.cmd run typecheck`, `npm.cmd run build` en `git diff --check`:
  geslaagd na de definitieve configuratiewijzigingen.

Dit corrigeert de build-/moduleconfiguratie; het is geen autorisatie- of
securityaudit van historische prototypes. Deze worden behouden en
gecompileerd, maar zijn geen vervanging van de actuele exportengine.
De openstaande publicatiestatus-/autorisatiepunten uit `ROADMAP.md`
blijven bestaan. Geen productiegoedkeuring.
