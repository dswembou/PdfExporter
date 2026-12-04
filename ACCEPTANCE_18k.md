# 18k — Acceptatierapport

Datum: 4 december 2026. Geteste exportengine: commit `0abc2ad`.
Status: exports van cursus 654 en 723 expliciet goedgekeurd door de gebruiker
op 4 december 2026 voor het lokale prototype. Geen productiegoedkeuring.

## Conclusie

De huidige exportengine doorstaat de functionele regressies en exports van
twee geautoriseerde cursussen. Er zijn geen wijzigingen aan de exportlogica
of Canvas-data uitgevoerd. Dit is **geen productiegoedkeuring**:
publicatiestatus/autorisatie, de algemene projecttypecheck en onderstaande
layout-/scopebeperkingen blijven open.

## Omgeving en herstelpunt

- Schone werkboom bij aanvang; gebruikerscommit `0abc2ad` als herstelpunt.
- Windows, Node.js v26.13.1, TypeScript 7.0.2, Playwright 1.65.1.
- Bestaande dependencies hergebruikt; geen installatie of configuratiewijziging.
- `@napi-rs/canvas` is al als transitieve dependency aanwezig en wordt uitsluitend
  door de nieuwe PDF-acceptatietest gebruikt voor rastersteekproeven.
- Geen `.env` gelezen of gewijzigd; authenticatie uitsluitend via dotenv.
- Cursus 723 door gebruiker expliciet geautoriseerd voor alleen-lezen export.
- Geen studentreacties, inzendingen of beoordelingen opgehaald.

## Werkelijke cursus-exports

| Controle | Cursus 654 | Cursus 723 |
|---|---:|---:|
| Modules | 24 | 7 |
| Module-items aangetroffen/verwerkt | 80/80 | 37/37 |
| Overgeslagen | 0 | 0 |
| Canvas-pagina's | 68 | 37 |
| Opdrachten | 3 | 0 |
| Tussenkoppen | 2 | 0 |
| Externe website-items | 1 | 0 |
| Afbeeldingsbestand-items | 1 | 0 |
| Gewone bestandsverwijzingen | 2 | 0 |
| Reguliere/beoordeelde discussies | 1/1 | 0/0 |
| PDF-bijlagen / ingevoegde bronpagina's | 1/4 | 0/0 |
| TOC-items | 103 | 44 |
| Uiteindelijke PDF-pagina's | 216 | 77 |
| Geldige/ongeldige interne links | 211/0 | 92/0 |
| Definitieve footers precies eenmaal correct | 216/216 | 77/77 |
| Externe linkannotaties gecontroleerd | 101 | 209 |
| Gevonden gevoelige URL-parameters/URL-credentials | 0/0 | 0/0 |
| Afbeeldings-/PDF-fallbacks | 0/0 | 0/0 |
| Bestandsgrootte in bytes | 12.437.669 | 25.039.649 |
| Bestandsgrootte (decimale MB) | 12,44 | 25,04 |
| Exportlooptijd (seconden, inclusief processtart en netwerk) | 224,01 | 147,11 |

Resultaten:

- `output/canvas-18k-course-654.pdf`
- `output/canvas-18k-course-723.pdf`

`output/canvas-integrated-course.pdf` bevat de laatst uitgevoerde werkelijke
export, cursus 723. De configuratie in `.env` is niet veranderd.
De uitvoerbestanden vallen onder de bestaande `*.pdf`-gitignore.

## Uitgevoerde regressies

Alle onderstaande bestaande tests zijn opnieuw met exitcode 0 uitgevoerd,
steeds via `npx.cmd tsx src/<naam>.ts`:

1. `testCanvasApiClient`
2. `testSafeDownloads` — 32 download-/validatiecontroles
3. `testHtmlSanitizer`
4. `testDiscussionRenderer` — 7 renderercontroles
5. `testRobustPdfPageMapper` — lange titels, meerpagina-TOC en extra inhoudslinks
6. `testPdfPagePositionMapper`
7. `testMultiplePdfAppendices` — formaten en rotaties
8. `testPdfTocWithAppendices` — twee bijlagen, TOC-bestemmingen en 12 footers
9. `testSubHeaderRenderer`
10. `testExternalUrlRenderer`
11. `testFileReferenceRenderer`
12. `testImageFileRenderer`
13. `testAssignmentRenderer`
14. `testRubricRenderer`
15. `testDiscussionPdf`
16. `testCanvasAppendixIntegration`

Dit is een gerichte suite van actuele tests, niet iedere historische
exportprototype-test in `src/`. `npm test` biedt nog geen testsuite.

### Nieuwe end-to-end-fixture

`npx.cmd tsx src/testAcceptanceCourseFixtures.ts` — geslaagd.

De fixture gebruikt uitsluitend synthetische API-antwoorden en roept de
ongewijzigde centrale exportengine aan in een aparte tijdelijke werkmap.
Geen echte Canvas-requests of overschrijving van werkelijke cursus-PDF's.

Gecontroleerd:

- lege module;
- zeer lange lestitel;
- gepubliceerde en ongepubliceerde fixture-items (huidig ontwikkelgedrag);
- ontbrekende afbeelding: één getelde placeholder;
- corrupte PDF: één getelde fallback naar stabiele Canvas-verwijzing;
- geen ingevoegde bijlagen;
- ontbrekend pagina-ID, Quiz en ExternalTool worden expliciet overgeslagen;
- statistieken: 2 modules, 5 aangetroffen items, 2 verwerkt, 3 overgeslagen,
  4 TOC-items, 1 afbeeldingsfallback en 1 PDF-fallback.

Een fixture-PDF is aanvullend gevalideerd: 4 pagina's, 4 correcte footers,
8 geldige interne links en geen gevoelige parameters in linkannotaties.
De fixture bewijst geen productieautorisatie of correcte publicatiefiltering:
die filtering ontbreekt nog.

### Onafhankelijke controle van eind-PDF's

```powershell
npx.cmd tsx src/testAcceptancePdf.ts output/canvas-18k-course-654.pdf 103 6 8 212 213
npx.cmd tsx src/testAcceptancePdf.ts output/canvas-18k-course-723.pdf 44 12 40
npx.cmd tsx src/testAcceptancePdf.ts output/canvas-18k-course-723.pdf 44 13
```

Geslaagd. Controleert alle interne links, het verwachte aantal TOC-markers,
precies één correcte definitieve footer per pagina en gevoelige parameters/
credentials in externe linkannotaties. De controle gebruikt de bestaande
parameterdetectie; dit is geen volledige security-audit van alle PDF-objecten.

### Typechecks

Gerichte strikte typecheck — geslaagd:

```powershell
npx.cmd tsc --noEmit --ignoreConfig --target ES2022 --module ESNext --moduleResolution Bundler --strict --skipLibCheck src/testAcceptancePdf.ts src/testAcceptanceCourseFixtures.ts src/testIntegratedCoursePdf.ts src/testCanvasApiClient.ts src/testSafeDownloads.ts src/testHtmlSanitizer.ts src/testRobustPdfPageMapper.ts src/testMultiplePdfAppendices.ts src/testPdfTocWithAppendices.ts
```

Algemene projecttypecheck `npx.cmd tsc --noEmit` — **mislukt, 26 fouten**.
Deze betreffen `pdfJsConfig.ts` (CommonJS/`import.meta`) en historische tests
(`testCanvas`, `testCoursePdf`, `testIntegratedCoursePdfV0/V1/V2`,
`testModulePdf`, `testModules`: onzekere configuratietypes/impliciete any).
De twee nieuwe acceptatietestbestanden leveren in de eindcontrole geen
aanvullende projecttypefouten op. Deze bestaande schuld is niet gerefactord.

## Visuele steekproef

PNG-renders zijn lokaal opgeslagen onder `%TEMP%/opencode/18k/`, niet in git.
Daadwerkelijk bekeken:

- cursus 654: pagina 2 (TOC), 8 (bestanden/discussie/tussenkop),
  212 (bijlagevoorblad), 213 (eerste bronpagina);
- cursus 723: pagina 2 (TOC), 12–13 (lesstart en grote afbeelding),
  40 (inhoud/afbeelding/navigatielinks), 77 (laatste inhoudspagina).

TOC-uitlijning, bijlagevoorblad en definitieve footer zijn in deze steekproef
leesbaar. Geen volledige visuele controle van iedere pagina uitgevoerd.

### Bevindingen en beperkingen

1. **Productieblocker:** publicatiestatus en autorisatiebeleid zijn nog niet
   geïmplementeerd/geaccepteerd. Ook instructiemodules die niet gepubliceerd
   horen te worden komen in de geautoriseerde ontwikkeltest voor.
2. **Buildblocker voor een schone release:** algemene typecheck faalt nog.
3. **Layout:** cursus 723 heeft op pagina 12 veel witruimte, met de grote
   afbeelding op pagina 13. Geen bewijs van ontbrekende afbeelding, wel
   ongunstige paginavulling.
4. **Layout:** navigatielinks uit Canvas-huisstijl staan soms zonder ruimte
   tegen elkaar. Ze zijn klikbaar, maar de leesbaarheid kan beter.
5. **Bronnummering:** bron-PDF's houden hun oorspronkelijke nummering in de
   ingesloten paginainhoud. Bijvoorbeeld op pagina 213 staat de bronfooter
   naast de correcte exportfooter. Er is één definitieve exportfooter, maar
   voor de lezer zijn twee nummerreeksen zichtbaar.
6. **Bestandsgrootte:** cursus 723 is 25,04 MB bij 77 pagina's.
   Afbeeldingsoptimalisatie/caching en schaal-/belastingstests zijn niet
   uitgevoerd; looptijden zijn eenmalige metingen, geen benchmark.
7. **Scope:** Quiz/ExternalTool zijn alleen als expliciet overgeslagen
   fixture-items getest; geen quizvragen, antwoorden of externe toolinhoud.
8. **Video/embedded content:** geen acceptatieclaim voor behoud van
   ingesloten video of interactieve inhoud; onveilige embeds worden verwijderd.
9. **Gegevens/veiligheid:** MIME-/signatuurcontrole is geen malwarecontrole.
   PDF-linkvalidatie bewijst op zichzelf niet dat iedere verwijzing semantisch
   naar de juiste les gaat; de bestaande mappingtests en centrale
   twee-pass-/bijlagecontroles blijven aanvullend nodig.
10. **Versiebeheer:** `.env`, `dist` en PDF's zijn niet getrackt.
    De map `output/` als geheel is nog niet genegeerd; niet-PDF-artifacts
    zouden handmatig in versiebeheer kunnen belanden. Nu zijn geen nieuwe
    exportartefacten aan git toegevoegd.

## Acceptatie- en releasebesluit

De gebruiker heeft beide exports expliciet goedgekeurd. Dit is vastgelegd als
acceptatie van de exports van het **lokale ontwikkelprototype onder genoemde
beperkingen**. Geen productie-uitrol of claim dat 18j.8 volledig
afgerond is. Layoutpunten en build-/autorisatieblockers vereisen een afzonderlijk
vervolgbesluit; ze zijn binnen deze teststap bewust niet stil gerepareerd.

## Handmatige gebruikersacceptatie

De exports zijn goedgekeurd; onderstaande controlelijst blijft ter referentie.
De goedkeuring wordt niet opgevat als bewijs dat ieder controlepunt afzonderlijk
is uitgevoerd of als sluiting van de gerapporteerde bevindingen.

- Bekijk beide benoemde cursus-PDF's en beoordeel de gemelde layoutpunten.
- Klik enkele TOC-titels en paginanummers, inclusief de bijlage in cursus 654.
- Controleer opdracht/rubric, discussies en de vier ingevoegde bronpagina's.
- Bevestig of bronnummering naast exportnummering voorlopig acceptabel is.
- Accepteer uitsluitend het prototype, of benoem welke bevinding eerst opgelost
  moet worden. De expliciete exportacceptatie is inmiddels in `ROADMAP.md` vastgelegd.

Nieuwe repositorybestanden in deze stap:
`src/testAcceptanceCourseFixtures.ts`, `src/testAcceptancePdf.ts`,
`ACCEPTANCE_18k.md`. Geen wijzigingen aan de exportengine, geen commit/push.
