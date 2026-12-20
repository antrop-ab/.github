# antrop-ab/.github

Gemensamma GitHub-workflows för Antrops repon.

## Publicera till Vercel

`.github/workflows/vercel.yml` publicerar ett repo till Antrops gemensamma Vercel-konto. Ingen
behöver logga in i Vercel eller koppla Vercel till repot: en push till `main` gör sidan live, och
en gren som heter `preview-…` eller `variant-…` får en egen förhandslänk.

Lägg den här filen som `.github/workflows/publicera.yml` i repot (prototypmallen har den redan):

```yaml
name: publicera
on:
  push:
    branches: [main, 'preview-**', 'variant-**']
  workflow_dispatch:
permissions:
  contents: read
  statuses: write
jobs:
  publicera:
    uses: antrop-ab/.github/.github/workflows/vercel.yml@main
    secrets: inherit
```

Lägg också `"git": { "deploymentEnabled": false }` i repots `vercel.json`, så att Vercels egen
Git-koppling inte bygger samma commit en gång till.

Länken syns som statusen "Vercel" på commiten (och `npm run ship` skriver ut den).

Bygget får miljövariabeln `SITE_URL` med den publicerade adressen (huvudlänken eller
förhandslänken), så att delningsbild och ikoner kan få hela adresser (`metadataBase`). Efter
publiceringen kontrollerar workflowet att `og:image` finns, inte pekar på localhost och svarar
med en bild under 300 kB. Det blir en varning, inte ett fel.

### En gång för organisationen (org-ägare)

- Hemlighet `VERCEL_TOKEN`: en token skapad som Roine på Vercel (Account Settings → Tokens).
- Variabel `VERCEL_SCOPE`: Roines Vercel-team (id eller slug).
- Variabel `VERCEL_DOMAIN`: `antrop.app`.

### Adressen

- `main` blir `<namn>.antrop.app` och en gren `preview-x` blir `<namn>-preview-x.antrop.app`. Förhandslänkar följer samma regler som huvudlänken: öppna för den som har länken, eller bakom samma lösenord. Ingen behöver ett Vercel-konto.
- `<namn>` är repots namn utan `-prototyp` på slutet. Ett kortare namn som kunden ser sätts med repovariabeln `SITE_NAME`: `gh variable set SITE_NAME -b helsingborg -R antrop-ab/<repo>`, och syns vid nästa publicering.
- Hela adressen får vara högst 64 tecken, och ett namn som redan används av ett annat repo stoppas.
- Huvudadressen läggs in som Vercel-projektets domän, så att den alltid hör till projektet. Med egen domän stänger workflowet av Vercels inloggning på projektet (Erik, 7 december), så skyddet är vårt lösenord, också på `*.vercel.app`. Byter du `SITE_NAME` ligger den gamla adressen kvar och visar samma sida, tills någon tar bort den i Vercel. Publiceringen blir röd om adressen ändå skickar besökare till Vercels inloggning, eller saknar inloggningssidan fast repot har lösenord.

## Miljövariabler (databas, nycklar)

Ingen behöver logga in i Vercel för att ge prototypen en databasadress eller en nyckel. Lägg den som
hemlighet i repot med prefixet `ENV_`, så skickar workflowet med den vid varje publicering:

```bash
gh secret set ENV_DATABASE_URL -R antrop-ab/<repo>          # klistra in värdet när gh frågar
gh secret set PREVIEW_ENV_DATABASE_URL -R antrop-ab/<repo>  # går före på förhandslänkar (dev-databas)
```

`ENV_DATABASE_URL` blir `DATABASE_URL` i både bygget och på servern. Det gäller från nästa
publicering. AI via Vercel AI Gateway behöver ingen nyckel på Vercel.

## Lösenordsskydd

En prototyp kan få ett enkelt lösenord som kunden skriver in en gång (sedan kommer webbläsaren
ihåg det i 30 dagar). Det fungerar i alla repon som publiceras med `vercel.yml`, inte bara de som
skapats från prototypmallen, och repot behöver inga egna filer: skyddet läggs in vid publiceringen.

```bash
curl -fsSL https://raw.githubusercontent.com/antrop-ab/.github/main/scripts/losenord.mjs | node --input-type=module - antrop-ab/<repo>
```

Kommandot skapar ett lösenord av fyra ord och ett tal (till exempel `mask-katt-lock-melon-83`),
sparar det som repots hemlighet `SITE_PASSWORD` och skriver ut det. Det gäller från nästa
publicering. Ett eget lösenord går också: `gh secret set SITE_PASSWORD -R antrop-ab/<repo>`, minst 12
tecken. Lägg till `--av` för att ta bort skyddet.

Så fungerar det (`gate/`):

- Workflowet lägger in `gate/losenord.js` som `proxy.js` (Next.js 16), `middleware.js` (äldre
  Next.js) eller Vercels Routing Middleware (andra ramverk). Hela sajten bakom, också bilder, filer
  och API:er, utom det som behövs när länken delas (se nästa punkt). Har repot redan en egen proxy eller middleware stoppas publiceringen hellre än att gå
  ut utan skydd: ta då bort hemligheten, eller bygg in inloggningen i den egna filen.
- Filen innehåller bara en PBKDF2-hash av lösenordet, aldrig lösenordet. Kakan är HttpOnly och
  Secure och slutar gälla när lösenordet byts. Varje fel gissning tar en sekund.
- Stora och små bokstäver, mellanslag och bindestreck spelar ingen roll när man skriver in det.
- Rubriken på inloggningssidan är repovariabeln `SITE_TITLE`, annars prototypens namn (samma som i förhandsvisningen), annars adressnamnet.
- **Delning bakom lösenordet.** Delningsbilden (`/opengraph-image`, `/og.png`), ikonerna och
  manifestet släpps igenom utan lösenord, och inloggningssidan har prototypens titel, beskrivning
  och delningsbild som og-taggar. Delningsrobotar (Slack, LinkedIn, Teams, iMessage, WhatsApp med
  flera) får sidan med status 200, människor får 401 som förut. Taggarna läses vid publiceringen ur
  `app/brand.ts` och `app/opengraph-image.*` (prototypmallen) eller ur og-taggarna i `index.html`
  (Vite). Inget av prototypens innehåll syns, men en sida med egen delningsbild (till exempel `app/boka/opengraph-image.tsx`) får sin egen bild med sidans rubrik.
- Samma lösenord skyddar förhandslänkarna och Vercels egna `*.vercel.app`-adresser, eftersom det ligger i själva bygget.

## Städa efter en gren

`.github/workflows/stada.yml` körs när en gren raderas (till exempel automatiskt när en pull request
mergas) och tar bort grenens förhandsbyggen på Vercel. Har repot en Neon-databas (repovariabeln
`NEON_PROJECT_ID` och hemligheten `NEON_API_KEY`) tar den också bort Neon-branchen `preview/<gren>`.
Produktion, Neons standardgren och skyddade grenar rörs aldrig.

Lägg den här filen som `.github/workflows/stada.yml` i repot (prototypmallen har den redan):

```yaml
name: stada
on:
  delete:
permissions:
  contents: read
jobs:
  stada:
    uses: antrop-ab/.github/.github/workflows/stada.yml@main
    secrets: inherit
```

Slå också på *Automatically delete head branches* (Settings → General), så raderas grenen när den
mergas: `gh api -X PATCH repos/antrop-ab/<repo> -F delete_branch_on_merge=true`.

## Eget Vercel i stället

Allt ovan fungerar också mot ett eget Vercel-konto. Lägg tre saker i repot (de går före organisationens):

```bash
gh secret set VERCEL_TOKEN -R antrop-ab/<repo>                 # token från ditt Vercel-konto
gh variable set VERCEL_SCOPE -b <ditt-team> -R antrop-ab/<repo>   # eller -b - för ditt personliga konto
gh variable set VERCEL_DOMAIN -b - -R antrop-ab/<repo>          # - = Vercels egna adresser, eller din egen domän
```

Med `-` som domän blir adressen `<repo>.vercel.app` och förhandslänkar `<repo>-git-<gren>-<team>.vercel.app`.
Lösenord, `ENV_`-hemligheter och städning fungerar likadant.
