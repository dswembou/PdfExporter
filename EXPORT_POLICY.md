# 18j.8d — Publicatie- en toegangspolicy

Status: afgerond en expliciet geaccepteerd op 4 december 2026 voor het lokale prototype.
Scope: centrale lokale exportengine `src/testIntegratedCoursePdf.ts` en haar
afbeeldingsverwerking. Historische exportprototypes zijn geen productie-entrypoints.

## Standaard: published-only

Zonder `CANVAS_EXPORT_MODE` geldt `published-only`. Een onbekende modus
wordt geweigerd vóór API-verzoeken. De policy gebruikt de door Canvas
teruggegeven statusvelden; API-toegang blijft gebonden aan de geconfigureerde
credentials. Een geslaagde API-request is op zichzelf geen publicatiebesluit.

| Niveau | Voorwaarde |
|---|---|
| Cursus | `workflow_state === "available"` en geen aangegeven toegangsweigering |
| Module | `published === true` en geen aangegeven toegangsweigering |
| Module-item, inclusief SubHeader/ExternalUrl | `published === true` en geen aangegeven toegangsweigering |
| Page/Assignment/Discussion | Ook het afzonderlijke inhoudsobject moet gepubliceerd/toegankelijk zijn |
| Beoordeelde discussie | Ook de gekoppelde opdracht moet gepubliceerd/toegankelijk zijn; anders hele discussie uitgesloten |
| Zelfstandig bestandsitem | `locked`, `hidden`, `locked_for_user`, `hidden_for_user` expliciet `false` |
| Ingebedde afbeelding | `locked`, `locked_for_user`, `hidden_for_user` expliciet `false`; `hidden` mag `true` zijn voor een reeds vanuit toegestane lesinhoud gekoppelde afbeelding |

`locked_for_user`, `hidden_for_user`, `access_restricted_by_date`,
`state: "locked"` of aanwezige `lock_info` blokkeren opname. Onbekende
publicatiestatus is geen toestemming. Ontbrekende bestandszichtbaarheidsvelden
zijn geen toestemming. Onverwachte waarden voor de gebruikers-/datumflags
worden conservatief geweigerd. `locked` bij discussies gaat over deelname,
niet noodzakelijk lezen; de generieke discussie-lockflag is daarom niet
gelijkgesteld aan een leesweigering.

### Context van verborgen afbeeldingen

Canvas onderscheidt verborgen in het bestandenoverzicht van niet toegankelijk
voor de huidige gebruiker. De Canvas-handleiding beschrijft “only available
with a link” als een beperking van toegang via Course Files.
Daarom wordt `hidden: true` niet automatisch als leesweigering geïnterpreteerd
voor afbeeldingen die al in toegestane lesinhoud staan. Er worden geen
bestanden doorzocht of afbeeldingen buiten die inhoud verzameld.
Een echte gebruikersweigering of lock wordt nooit omzeild.
Zelfstandige verborgen bestandsitems blijven conservatief uitgesloten.

Bronnen:
- https://developerdocs.instructure.com/services/canvas/resources/files
- https://community.instructure.com/en/en/kb/articles/662851-how-do-i-restrict-files-and-folders

## Begrensde ontwikkeluitzondering

```powershell
$env:CANVAS_COURSE_ID = "654"
$env:CANVAS_EXPORT_MODE = "development-unpublished"
npm.cmd run build
node dist/testIntegratedCoursePdf.js
```

Uitsluitend toegestaan voor origin `https://mboutrecht.instructure.com`,
cursus-ID exact `654`, buiten productie. De uitzondering laat alleen
`workflow_state: "unpublished"` en `published: false` toe; niet ontbrekende
status, verwijderde cursussen of toegangsweigeringen. De modus verschijnt
in de console en op de PDF-cover. `.env` wordt niet automatisch aangepast.

Terug naar veilig standaardgedrag:

```powershell
$env:CANVAS_EXPORT_MODE = "published-only"
```

Gebruik de instelling bewust per opdracht. Bij normale PowerShell-uitvoering
blijft een handmatig ingestelde procesvariabele bestaan tot zij wordt gewijzigd
of de shell sluit. `dotenv` overschrijft een bestaande procesvariabele niet.

## Productieautorisatie

De huidige persoonlijke ontwikkelcredentials zijn geen productieoplossing.
Bij `NODE_ENV=production` blokkeert de policy beide exportmodi vóór API-verzoeken.
Deze guard is geen vervanging van deploymentbeveiliging: het prototype mag
niet als dienst met een andere omgevingsnaam worden uitgerold.

Voor productie blijven vereist: een afzonderlijk goedgekeurde OAuth/API-flow
met minimale scopes, koppeling aan de aanvragende gebruiker, een besluit over
toegestane rollen en exportontvangers, en securityreview. LTI-launchauthenticatie
alleen geeft geen REST API-toestemming. Er worden nu geen studentgegevens,
enrollments, reacties, inzendingen of beoordelingen opgehaald om rollen af
te leiden; deze lokale stap maakt geen aanspraak op een volledige
multi-user-autorisatievoorziening.

## Gedrag en statistieken

- Een geweigerde cursus wordt niet verder doorlopen.
- Van geweigerde modules worden geen module-items opgehaald.
- Een geweigerd module-item veroorzaakt geen inhoudsrequest.
- Afzonderlijke inhoudsmetadata wordt vóór sanitization, afbeeldingen en
  rendering gecontroleerd.
- Een geweigerd bestandsitem wordt niet gedownload en krijgt geen fallbacklink.
- Een geweigerde ingebedde afbeelding wordt een zichtbare beleid-placeholder,
  zonder download of foutfallback.
- Afzonderlijke tellers voor uitgesloten modules, module-items en afbeeldingen.
  Beleidsweigeringen zijn geen downloadfouten.
- De itemstatistiek omvat alleen items van toegestane modules: de inhoud van
  uitgesloten modules wordt juist niet opgehaald om deze te tellen.
- Nul toegestane modules: expliciete fout, geen lege/onbruikbare export.
- Geweigerde run schrijft geen nieuwe PDF. Een bestand van een eerdere run
  blijft onaangeroerd; dat oude bestand is niet het resultaat van de weigering.
- Het eerder geaccepteerde fallbackbeleid blijft gelden voor technische
  download-/validatiefouten van inhoud die de policy wel toestaat.

## Versiebeheer

`.gitignore` sluit nu ook `output/` en `.env.*` uit, met ruimte voor een
geheimvrije `.env.example`. Bestaande bestanden zijn niet verwijderd of
uit versiebeheer gehaald. Gegenereerde PDF's en runtimegegevens horen niet
in git.

## Verificatie

- `npm.cmd run typecheck` / `npm.cmd run build`.
- `npx.cmd tsx src/testCanvasExportPolicy.ts` en de gebouwde variant:
  standaard/ontwikkelmodus, verboden ontwikkelcontexten, productieguard,
  locks, ontbrekende metadata, gekoppelde opdracht en verborgen afbeeldingen.
- Geïsoleerde fixture-exports bewijzen geen vervolgrequests/downloads voor
  geweigerde inhoud en geen private/geweigerde tekst in de standaard-PDF.
- `testAcceptanceCourseFixtures` gebruikt nu expliciet gepubliceerde
  synthetische inhoud; dit is geen uitzondering op de werkelijke policy.
- Echte standaardrun cursus 654: zoals verwacht geweigerd vóór moduleverzoeken.
- Ontwikkelregressie cursus 654: 24 modules, 80/80 items, 103 TOC-items,
  216 pagina's en 211 geldige interne links; nul downloadfallbacks en nul
  beleidsuitsluitingen. Looptijd 266,03 seconden.
- `node dist/testAcceptancePdf.js output/canvas-policy-development-654.pdf 103 212 213`:
  alle 216 definitieve footers correct, nul ongeldige interne links en geen
  gevoelige parameters in 101 externe linkannotaties. Ontwikkelmarkering op
  de cover visueel gecontroleerd.
- Een eerste conservatieve diagnose-run sloot 233 verborgen-maar-gelinkte
  afbeeldingen uit. Die interpretatie is gecorrigeerd met de hierboven
  beschreven contextregel; het definitieve ontwikkelresultaat behoudt ze.
- Tien gerichte tests via tsx geslaagd: exportpolicy, API-client, veilige
  downloads, sanitizer, discussierenderer, robuuste mapper, positiemapper,
  meerdere bijlagen, TOC/bijlagen en centrale acceptance-fixture.
- Na de laatste wijzigingen zijn policy-, download-, acceptance-fixture-,
  robuuste mapper- en TOC/bijlagetests ook als gebouwde JavaScript uitgevoerd.
- Echte standaardrun cursus 723: 1 ongepubliceerde module uitgesloten zonder
  diens items op te halen; 6 modules, 36/36 items verwerkt, 42 TOC-items,
  70 pagina's, 84 geldige interne links en nul fallbacks.
  Resultaat: `output/canvas-policy-published-723.pdf`.
- `node dist/testAcceptancePdf.js output/canvas-policy-published-723.pdf 42`:
  alle 70 definitieve footers correct, nul ongeldige interne links en geen
  gevoelige parameters in 209 externe linkannotaties. De TOC is visueel
  gecontroleerd: de ongepubliceerde instructiemodule ontbreekt.
- `git diff --check` geslaagd; `output/example.png` en `.env.local` worden
  genegeerd, `.env.example` niet. Geen secrets, uitvoer of `dist/` getrackt.
- Geen Canvas-mutaties uitgevoerd. De expliciete acceptatie is in `ROADMAP.md` vastgelegd.
