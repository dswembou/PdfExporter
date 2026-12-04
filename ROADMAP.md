# Roadmap — Canvas PDF Exporter

Status overdracht: 4 december 2026. De exports van 18k, de typecheck-/ESM-correctie, de Canvas-bannerverbetering en de publicatie-/toegangspolicy van 18j.8d zijn expliciet geaccepteerd. 18j.8 is afgerond voor het lokale prototype. Algemene typecheck en build slagen; productie-export blijft geblokkeerd en is niet goedgekeurd. Lokale repository is leidend. Werk volgens AGENTS.md, één stap tegelijk.

## Afgerond
- [x] 18j.1 Back-up en inventarisatie
- [x] 18j.2 Centrale verwerking moduleonderdelen
- [x] 18j.3 Tussenkoppen en externe websites
- [x] 18j.4 Afbeeldingsbestanden en bestandsverwijzingen
- [x] 18j.5 Reguliere en beoordeelde Canvas-discussies
- [x] 18j.6 PDF-bijlagen
- [x] 18j.7 Definitieve TOC en paginanummering
- [x] 18j.8a Veilige Canvas-API-laag
- [x] 18j.8b HTML-sanitization, veilige logs en browserisolatie
- [x] 18j.8c Veilige downloads, MIME/signaturen en fallback
- [x] 18j.8d Publicatie- en toegangspolicy
- [x] 18j.8 Beveiliging en foutafhandeling lokaal prototype
- [x] 18k Acceptatie-exports lokaal prototype (met vastgelegde beperkingen)
- [x] Vervolg op 18k: algemene typecheck en ESM-moduleconfiguratie
- [x] Canvas-bannerprint: uitsnede en tekstoverlay

## 18j.6 — PDF-bijlagen (AFGEROND EN GEACCEPTEERD)
Geaccepteerd op 1 december 2026. Acceptatie-export: 80 van 80 module-items verwerkt, 103 TOC-items, 1 PDF-bijlage met 4 ingevoegde bronpagina's, 216 uiteindelijke pagina's en 108 geldige interne links zonder ongeldige links of dubbele footers.

Doel: PDF-module-items niet alleen linken maar daadwerkelijk opnemen achteraan het lesboek, in cursusvolgorde, met voorblad, interne verwijzing en afzonderlijke TOC-vermelding.

### Aanpak
1. Inspecteer actuele centrale exportengine, package.json en de PDF-hulpmiddelen. Controleer git status en maak herstelpunt. Herhaal zo nodig de 18j.5-baseline. Zoek bestaande tests zoals testCanvasPdfDownload.ts, testPdfAnalyzer.ts, testPdfAppendixRenderer.ts, testMultiplePdfAppendices.ts, testPdfPagePositionMapper.ts, testPdfTocWithAppendices.ts en testCanvasAppendixIntegration.ts; verifieer namen en interfaces.
2. Voeg bij File-classificatie een PDF-branch toe vóór generieke verwijzing. Download via downloadCanvasFile, controleer signatuur, analyseer, weiger versleutelde/lege/te grote bestanden. Maak een genummerde PdfAppendix en bewaar bytes afzonderlijk. Render in het hoofdstuk de bijlageverwijzing met eigen lesson-anchor en behoud modulevolgorde. Gebruik bestaande renderer, geen nieuwe downloadimplementatie.
3. Voeg bijlagevoorbladen na alle hoofdstukken toe en voeg per cover één afzonderlijke TOC-entry toe met appendix-anchor. Behoud module-item TOC-entry voor de verwijzing. Voeg pdfAppendixStyles toe. Bepaal coverposities uit de basis-PDF via betrouwbare linkmapping. Voeg bronpagina's direct na hun eigen cover in via mergePdfAppendices; verifieer meerdere bijlagen en volgorde. Geen hardcoded paginaposities.
4. Tel PDF-module-items apart van generieke verwijzingen; tel een bijlagevoorblad niet als extra Canvas-module-item. Houd TOC-formule apart. Log aantal bijlagen, bronpagina's, oorspronkelijke en uiteindelijke paginacount. Bij mislukte download/ongeldige PDF: expliciete fout of duidelijk gemelde fallback naar Canvas-link; bespreek gewenste policy met gebruiker, nooit stil overslaan.
5. Nummering en TOC mogen niet aantoonbaar onjuist worden opgeleverd. Voor huidige test met één bijlage achteraan veranderen eerdere bestemmingen niet; bij meerdere bijlagen moeten latere coverposities worden gecorrigeerd. Hergebruik position mapper en addPdfPageNumbers indien nodig; schakel oude footer uit. Robuuste algemene TOC-mapping is formeel 18j.7, maar blokkerende correctheidsproblemen moeten nu worden opgelost of als blocker worden gemeld.
6. Voer gerichte tests en volledige lokale export uit: `npx.cmd tsx src/testIntegratedCoursePdf.ts`. Open output/canvas-integrated-course.pdf en controleer visueel. Wacht op expliciete acceptatie.

### Acceptatiecriteria 18j.6
- Volledige export zonder foutmeldingen; alle eerder geaccepteerde functies blijven werken.
- In testmodule staat een herkenbare verwijzing naar canvas-lesboek.pdf, met klikbare link naar eigen bijlagevoorblad.
- Achteraan staat Bijlage 1 met correct bronmodule, titel en 4 oorspronkelijke PDF-pagina's in juiste volgorde; geen ontbrekende of afgesneden inhoud.
- Bijlage heeft eigen TOC-entry; moduleverwijzing blijft ook in TOC. Links openen juiste bestemmingen.
- Word en PowerPoint blijven gewone Canvas-verwijzingen, JPEG blijft ingesloten; beide discussies en rubric blijven intact.
- Bij ongewijzigde testcursus: 24 modules, 68 Page, 3 Assignment, 2 SubHeader, 1 ExternalUrl, 1 afbeeldingsbestand, 2 gewone bestandsverwijzingen, 1 PDF-bijlage-item, 1 reguliere en 1 beoordeelde discussie. 80 verwerkt, 0 overgeslagen. 103 TOC-items bij gekozen dubbele vermelding (102 bestaande + 1 bijlagecover). 1 bijlage, 4 ingevoegde bronpagina's plus 1 cover. Totaal PDF-pagina's niet hardcoderen.
- Geen dubbele footers of misleidende paginanummers; eventuele resterende algemene nummeringsbeperkingen expliciet melden.

## 18j.7 — Definitieve TOC en paginanummering (AFGEROND EN GEACCEPTEERD)
Geaccepteerd op 1 december 2026. Acceptatie-export: 103 TOC-items robuust gemapt via afzonderlijke paginanummer-markers, 216 uiteindelijke pagina's en 211 geldige interne links zonder gemelde ongeldige links. Lange titels, een TOC over meerdere pagina's, gewone interne inhoudslinks, meerdere bijlagen, verschillende paginaformaten en rotaties zijn in gerichte regressietests gevalideerd.

Maak mapping onafhankelijk van afgebroken titels en interne links buiten de TOC. Overweeg één vaste, enkelregelige meetlink per TOC-entry met herkenbare positie; controleer echte annotaties en voorkom dubbeltelling. Gebruik twee-pass render, bepaal basis-coverposities, bereken final mapping met createPdfPagePositionMap, vul definitieve nummers, controleer dat basis-layout stabiel blijft, merge, voeg één doorlopende footer toe, valideer alle links én zichtbare nummers. Test lange titels, meerdere bijlagen, A4/landscape/A3/A5, rotaties 90/180/270, TOC over meerdere pagina's, geen bijlagen, links naar hoofdstukken en bijlagen. Controleer semantische bestemmingen en regressies. Wacht acceptatie.

## 18j.8 — Beveiliging en foutafhandeling (AFGEROND EN GEACCEPTEERD, LOKAAL PROTOTYPE)
Afgesloten op 4 december 2026 na expliciete acceptatie van de verwerking van gepubliceerde inhoud (18j.8d). Dit betreft de lokale exportengine; productieautorisatie via goedgekeurde OAuth/API-toegang en eventuele LTI-integratie blijven een aparte toekomstige fase. Geen productiegoedkeuring.

Audit API-origin en redirectbeleid, pagination, timeouts, streaminglimieten, downloadhostbeleid/SSRF, MIME/signatuur, sanitization voor en na transformaties, browsernetwerk en scripts, signed URL/verifier-lekkage, veilige logs, secrets/gitignore, publicatiestatus en autorisatie. Test ontbrekende IDs, 401/403/404/429/5xx, corrupte/versleutelde PDF, te grote bestanden, unsupported MIME, ontbrekende afbeeldingen en netwerkproblemen. Beslis expliciet fail-fast versus fallback; geen stil dataverlies. Geen persoonsgegevens of studentreacties. Test met mocks/fixtures en geautoriseerde data. Geen productieclaim zonder review.

### 18j.8a — Veilige Canvas-API-laag (AFGEROND EN GEACCEPTEERD)
Geaccepteerd op 1 december 2026. De centrale API-laag beperkt bearer-authenticatie tot exact de geconfigureerde HTTPS Canvas-origin, weigert redirects, URL-credentials en afwijkende poorten, begrenst tijd, JSON-bytes, pagina's en items, valideert paginatie vóór iedere request en geeft tokenvrije fouten voor ongeldige JSON en HTTP 401/403/404/429/5xx. Mocktests, gerichte helpertests en de volledige export zijn geslaagd: 80 van 80 module-items, 103 TOC-items, 216 pagina's en 211 geldige interne links.

### 18j.8b — HTML-sanitization, veilige logs en browserisolatie (AFGEROND EN GEACCEPTEERD)
Geaccepteerd op 1 december 2026. Canvas-HTML wordt vóór en na afbeeldingstransformatie uniform opgeschoond; gevaarlijke tags, attributen, protocollen, URL-credentials en signed/verifier-parameters worden verwijderd. Ruwe HTML en query-URL's worden niet meer gelogd, browserrequests zijn geblokkeerd en pagina-JavaScript is uitgeschakeld. Gerichte aanvalstests, renderertests, typecheck en volledige export zijn geslaagd: 80 van 80 module-items, 103 TOC-items, 216 pagina's en 211 geldige interne links.

### 18j.8c — Veilige downloads, MIME/signaturen en fallback (AFGEROND EN GEACCEPTEERD)
Geaccepteerd op 4 december 2026. Afbeeldingen en PDF's gebruiken dezelfde begrensde streamingdownloader met MIME-/signatuurcontrole, gecontroleerde redirects en bearer-token uitsluitend naar de Canvas-origin. Niet-beschikbare afbeeldingen krijgen een placeholder; ongeldige of niet-downloadbare PDF's krijgen een stabiele Canvas-verwijzing, met expliciete waarschuwingen en aparte fallbacktellers. 32 lokale controles, gerichte typecheck, downloader-/renderer-/bijlageregressies en de volledige export zijn geslaagd: 80 van 80 module-items, 103 TOC-items, 216 pagina's, 211 geldige interne links en nul afbeeldings-/PDF-fallbacks in de acceptatie-export. Signatuurcontrole is geen malwarecontrole.

Gekozen foutbeleid: veilige fallback met expliciete waarschuwing en statistiek — afbeelding wordt placeholder, ongeldige of niet-downloadbare PDF wordt gewone stabiele Canvas-verwijzing; geen stil dataverlies. Beleidsmatig geweigerde inhoud wordt niet als technische foutfallback opgenomen.

### 18j.8d — Publicatie- en toegangspolicy (AFGEROND EN GEACCEPTEERD)
Expliciet geaccepteerd op 4 december 2026. Zie `EXPORT_POLICY.md`: standaard gepubliceerde/toegankelijke inhoud, begrensde en zichtbare ontwikkeluitzondering voor cursus 654 en geblokkeerde productie-export. Typecheck, build, policy-/requestgrens-/PDF-fixtures en gerichte regressies geslaagd. Ontwikkelcursus 654 behoudt 216 pagina's en 103 TOC-items; standaardmodus weigert deze ongepubliceerde cursus. Cursus 723 sluit één ongepubliceerde module uit: 36 lessen, 42 TOC-items, 84 geldige interne links en nul fallbacks; 70 pagina's vóór en 62 pagina's na de afzonderlijk geaccepteerde bannercorrectie. Ontbrekende metadata en werkelijke toegangsweigeringen worden niet via de ontwikkeluitzondering omzeild.

## 18k — Volledige acceptatietest (EXPORTS GEACCEPTEERD, LOKAAL PROTOTYPE)
Exports expliciet goedgekeurd op 4 december 2026. Cursus 654: 216 pagina's, 103 TOC-items, 211 geldige interne links. Cursus 723: 77 pagina's, 44 TOC-items, 92 geldige interne links. Beide exports hebben correcte definitieve footers, geen ongeldige interne links en nul fallbacks. 16 bestaande regressietests, nieuwe fixture-export en gerichte typecheck geslaagd. Zie `ACCEPTANCE_18k.md` voor controles en beperkingen. Algemene typecheck (26 meldingen), publicatiestatus/autorisatie en layoutpunten blijven open; geen productie-uitrol of impliciete afronding van 18j.8.

Herhaal alle geaccepteerde functionaliteit op huidige cursus en minimaal één andere geautoriseerde cursus indien beschikbaar. Test lege modules, lange titels, ontbrekende content, meerdere bijlagen, verschillende publicatiestatussen en grote cursussen. Controleer PDF-visueel, TOC-links, nummering, statistieken, bestandsgrootte, runtime en foutmeldingen. Documenteer resultaten, beperkingen en releasebesluit. Quiz en ExternalTool zijn nog niet getest in huidige cursus; toekomstige ondersteuning bij voorkeur veilige Canvas-link, geen quizvragen/antwoorden of externe toolinhoud exporteren zonder apart besluit.

## Vervolg op 18k — Typecheck en moduleconfiguratie (AFGEROND EN GEACCEPTEERD)
Geaccepteerd op 4 december 2026. De 26 eerdere compilerfouten zijn opgelost met een consistente ESM-/NodeNext-configuratie en kleine typecorrecties in historische tests. Geen bestanden uitgesloten of strikte controles versoepeld. `npm.cmd run typecheck` en `npm.cmd run build` slagen; `noEmitOnError` voorkomt nieuwe compileruitvoer bij fouten. Negen tests via tsx en zeven gebouwde tests slagen. Volledige gebouwde export: 216 pagina's, 103 TOC-items, 211 geldige interne links, alle 216 definitieve footers correct en nul fallbacks. Zie `MODULE_CONFIGURATION.md`. Hiermee is de typecheckbevinding uit het historische 18k-rapport gesloten; publicatiestatus/autorisatie en layoutpunten blijven open.

## Canvas-bannerprint (AFGEROND EN GEACCEPTEERD)
Geaccepteerd op 4 december 2026. Het MBO Utrecht/Drieam-bannerpatroon krijgt een lokale printstijl: gecentreerde uitsnede en titeloverlay, zonder externe CSS/fonts of versoepeling van sanitization. Cursus 723: 36 lessen, 62 pagina's, 42 TOC-items, 84 geldige interne links en alle definitieve footers correct. Typecheck, build, bannertest en gerichte regressies geslaagd. Zie `CANVAS_PRINT_LAYOUT.md`. Overige thema-opmaak is niet automatisch pixelgelijk aan Canvas. De policy-stap 18j.8d is inmiddels eveneens expliciet geaccepteerd.

## Toekomstige fase — LTI 1.3 en productie
Na stabiele exportengine: scheid CLI/testharnas van herbruikbare exportservice; ontwerp LTI 1.3 OIDC-login, launch JWT-validatie (issuer, audience, nonce, state, deployment, expiry), JWKS/keybeheer, sessies en rolcontrole. REST API-toegang afzonderlijk via goedgekeurde OAuth/scopes; geen persoonlijke token. Bepaal publicatie-/rechtenbeleid, exportinstellingen, opslag/retentie, job queue, limieten, observability, toegankelijkheid, beheer en hosting (Proxmox is eerder genoemd als mogelijkheid, niet vastgesteld). Stem af met functioneel beheer, informatiebeveiliging en Canvas-beheerder. Geen productie-uitrol zonder toestemming en acceptatie.

## Startprompt voor OpenCode
Lees AGENTS.md, PROJECT_CONTEXT.md, ROADMAP.md, ACCEPTANCE_18k.md, MODULE_CONFIGURATION.md, EXPORT_POLICY.md en CANVAS_PRINT_LAYOUT.md. Inspecteer de actuele lokale repository en bestaande tests. 18j.8 inclusief publicatie-/toegangspolicy, de exports van 18k, de typecheck-/ESM-correctie en de bannerprint zijn geaccepteerd voor het lokale prototype. Productie-export blijft geblokkeerd; productieautorisatie is toekomstig werk. Start uitsluitend na expliciete opdracht met een volgende afgebakende stap. Behoud alle werkende functies. Geef eerst een kort plan en controleer de bestaande interfaces; voer daarna de wijziging en tests uit. Rapporteer resultaten en wacht op mijn expliciete acceptatie voordat je verdergaat.
