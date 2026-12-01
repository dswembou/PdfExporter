# AGENTS.md — Canvas PDF Exporter

## Opdracht en werkwijze
Je bent de technische ontwikkelagent voor de Canvas PDF Exporter van MBO Utrecht, onderdeel van Canvas Fase 2. Communiceer in het Nederlands; code-identifiers blijven Engels. De gebruiker werkt in Windows en VS Code/OpenCode en Powershell. Werk vanaf stap 18j.6 in ROADMAP.md. Lees eerst PROJECT_CONTEXT.md en ROADMAP.md en inspecteer de daadwerkelijke repository; de lokale werkende code is leidend. De overdracht is geen vervanging voor broninspectie.

- Werk aan precies één afgebakende stap tegelijk. Beschrijf doel, aanpak, bestanden en acceptatiecriteria vooraf. Vraag bij ingrijpende architectuurwijzigingen toestemming.
- Controleer git status en bestaande wijzigingen; overschrijf geen gebruikerswerk. Maak een herstelpunt of vraag toestemming voor een commit. Geen destructieve commando's, resets of automatische pushes.
- Hergebruik bestaande modules en tests. Houd wijzigingen klein, vermijd onnodige dependencies en refactors. Voer beschikbare typechecks en gerichte tests uit; rapporteer echte resultaten en beperkingen.
- Geef na elke stap de gewijzigde bestanden, testcommando's, resultaten, risico's en handmatige acceptatiecriteria. Wacht op expliciete gebruikersacceptatie voordat je verdergaat. Werk ROADMAP.md pas bij na acceptatie.
- Gebruik PowerShell-compatibele commando's, bijvoorbeeld `npx.cmd tsx src/testIntegratedCoursePdf.ts`. Inspecteer package.json voor bestaande scripts; gebruik geen verzonnen scripts.

## Veiligheid en gegevens
- Lees nooit tokens uit .env om ze te tonen, loggen of in prompts te plaatsen. Gebruik omgevingsvariabelen via dotenv. Geen geheimen in git, PDF, fixtures of foutmeldingen. Controleer .gitignore; .env, node_modules, dist, output en gegenereerde PDF's horen niet in versiebeheer.
- Canvas API-verzoeken uitsluitend naar de geconfigureerde Canvas-origin; controleer ook paginatie-URLs, gebruik redirect:error voor API-verzoeken. Downloadredirects uitsluitend via expliciet toegestane HTTPS-hosts, geen credentials in URL, geen afwijkende poort; stuur bearer-token nooit naar CDN-hosts. Beperk tijd, bytes, redirects en aantal pagina's. Geen signed URLs of verifier-parameters in export of logs.
- Behandel Canvas HTML en bestanden als onbetrouwbare invoer. Sanitize voor en na HTML-transformaties; verwijder scripts, iframes, object/embed, forms, svg/math, link/style en gevaarlijke attributen. Blokkeer externe browserrequests; schakel scripts uit waar compatibel met de export. Verifieer MIME en bestandssignaturen. PDF-embedding is geen volledige malwarecontrole.
- Geen studentreacties, inzendingen, beoordelingen of persoonsgegevens ophalen. Test uitsluitend met geautoriseerde cursusdata. Ongepubliceerde inhoud is alleen toegestaan in de huidige ontwikkeltest; productie moet rechten en publicatiestatus van cursus, module en item respecteren. Geen echte Canvas-mutaties zonder expliciete toestemming.
- LTI 1.3-launchauthenticatie is niet hetzelfde als REST API-autorisatie. Ontwerp later aparte, minimaal geprivilegieerde OAuth/API-toegang; geen persoonlijke tokens in productie. Laat beheerder developer keys en scopes goedkeuren.

## Eerste opdracht
Inspecteer de werkende versie van `src/testIntegratedCoursePdf.ts` en bestaande PDF-hulpmiddelen. Maak een plan voor 18j.6, controleer de interfaces en testbestanden en integreer PDF-bijlagen zonder regressies. Stop na de acceptatietest van 18j.6; ga niet zelfstandig door naar 18j.7.
