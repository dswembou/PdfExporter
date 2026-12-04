# Canvas-banner in de PDF

Status: bannerverbetering expliciet geaccepteerd op 4 december 2026.
De afzonderlijke policy-stap 18j.8d is inmiddels eveneens expliciet geaccepteerd;
zie `EXPORT_POLICY.md`.

## Aanleiding en afbakening

Cursus 723, les `inloggen-mailen-en-printen`, bevat een MBO Utrecht/Drieam-banner:

```text
.mbou-template-container
  .mbou-banner
    .mbou-info-top
      .mbou-info-top-title
        .mbou-info-top-image > img
        .mbou-info-top-content > h3
```

De HTML bewaart deze klassen, maar de bestaande export laadt bewust geen
externe Canvas-CSS. Daardoor werd de bronafbeelding op natuurlijke hoogte
afgedrukt en verscheen de titel onder in plaats van boven op de afbeelding.

Deze wijziging ondersteunt dit concrete bannerpatroon in lesinhoud.
Andere Canvas-componenten, thema's, lettertypen en interactieve onderdelen
zijn hiermee niet automatisch pixelgelijk aan de Canvas-schermweergave.

## Lokale printvertaling

`src/canvasPrintStyles.ts` bevat uitsluitend vaste, lokaal gecontroleerde CSS
voor bekende klassen binnen `.lesson`. Het bestand wordt via de centrale
exportengine aan de vertrouwde documentstijl toegevoegd.

- Afbeelding in een bannerkader van minimaal 175 px hoog.
- `object-fit: cover` en gecentreerde uitsnede.
- Titel over de afbeelding: witte tekst op een zwart vlak.
- Grid-overlay houdt tekst en afbeelding bij elkaar.
- Zeer lange titels mogen het kader vergroten; ze worden niet afgekapt.
- Banner is beschermd tegen een pagina-einde midden in het blok.
- Gewone afbeeldingen buiten het patroon behouden hun bestaande verhouding.

De breedte volgt de A4-leskolom. De hoogte en titelgrootte sluiten aan bij de
smalle variant uit het Canvas-thema (175 px / 18 pt). Voor het font wordt de
bestaande lokale Arial/sans-serif-weergave gebruikt. Externe merkfonts worden
niet opgehaald of zonder afzonderlijke beoordeling meegeleverd.

Referenties, uitsluitend tijdens broninspectie gelezen:
- De stylesheetverwijzing in de Canvas-les:
  `https://instructure-uploads-fra.s3.eu-central-1.amazonaws.com/account_236780000000000001/attachments/435/mobile.css`
- De daarin aangewezen themastijl:
  `https://templates.drieam.com/templates/production/mboutrecht/mobile.css`

De export volgt deze links niet en importeert geen CSS van deze servers.
DOMPurify blijft scripts, `style`/`link`-tags en inline stijlen verwijderen.
Browserrequests blijven geblokkeerd en pagina-JavaScript uitgeschakeld.
Het publicatie-/toegangsbeleid uit `EXPORT_POLICY.md` blijft ongewijzigd.

## Herstelpunt en bestanden

De bestaande, nog ongecommitteerde policywijzigingen zijn vóór deze correctie
gericht gekopieerd naar:
`%TEMP%/opencode/banner-before-20261204-110823/`.
Ze zijn niet teruggedraaid of als geaccepteerd gemarkeerd.

Bestanden voor de bannerwijziging:

- nieuw: `src/canvasPrintStyles.ts`
- nieuw: `src/testCanvasBannerPrint.ts`
- aangepast: `src/testIntegratedCoursePdf.ts` (import en toevoeging print-CSS)
- nieuw: dit document

Geen dependencies toegevoegd, geen Canvas-mutaties, geen wijziging aan `.env`.

## Tests

Geslaagd:

```powershell
npm.cmd run typecheck
npm.cmd run build
npx.cmd tsx src/testCanvasBannerPrint.ts
node dist/testCanvasBannerPrint.js
```

De bannertest controleert met een synthetische hoge afbeelding:
werkelijke uitsnede, hoogte in scherm- en printmedia, geometrisch overlappende
titel, kleur/achtergrond, leesbare lange titel, ongewijzigde gewone afbeelding,
behoud van titel en introductietekst in de PDF, verwijderde onveilige HTML
en afwezigheid van externe browserrequests.

Aanvullende gebouwde regressies geslaagd:
`testHtmlSanitizer`, `testCanvasExportPolicy`, `testSafeDownloads`,
`testAcceptanceCourseFixtures`, `testRobustPdfPageMapper`,
`testPdfTocWithAppendices`.

Synthetische screenshots/PDF: `%TEMP%/opencode/banner-print/`.
De werkelijke gepubliceerde export van cursus 723 is apart bewaard als
`output/canvas-banner-published-723.pdf`.

Eindresultaat:
- 6 gepubliceerde modules, 36/36 lessen verwerkt;
- 62 pagina's (voor de bannercorrectie: 70), 42 TOC-items;
- 84 geldige en 0 ongeldige interne links;
- alle 62 definitieve footers correct;
- geen gevoelige parameters in 209 externe linkannotaties;
- nul afbeeldings-/PDF-fallbacks, nul extra beleidsuitsluitingen;
- bestandsgrootte 16.354.778 bytes.

Gecontroleerd met:

```powershell
node dist/testAcceptancePdf.js output/canvas-banner-published-723.pdf 42 4 5
```

Werkelijke PDF-pagina's 4 en 5 zijn als rasterafbeeldingen bekeken: de banner
is uitgesneden en de tekst staat boven op de afbeelding; de introductie
volgt op dezelfde pagina. De oorspronkelijke opmerking over les 1.1 is
hiermee opgelost en de bannerverbetering is door de gebruiker geaccepteerd.
Overige thema-opmaak (zoals de footerlinks en merkfonts) is bewust nog niet
volledig nagebouwd.

## Handmatige acceptatie

Controleer de les **1.1 Inloggen, mailen en printen** in de nieuwe PDF:

1. De bovenste afbeelding is een lage, uitgesneden banner.
2. De titel ligt over de afbeelding, niet eronder.
3. Introductie en lesinhoud volgen na de banner.
4. Andere afbeeldingen zijn niet onbedoeld uitgesneden.

Pagina-aantallen en TOC-bestemmingen kunnen veranderen doordat hoge
bronafbeeldingen nu minder ruimte innemen. De bestaande twee-pass-mapping,
linkvalidatie en definitieve nummering blijven noodzakelijk.
