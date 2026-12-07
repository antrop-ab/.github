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

### En gång för organisationen (org-ägare)

- Hemlighet `VERCEL_TOKEN`: en token skapad som Roine på Vercel (Account Settings → Tokens).
- Variabel `VERCEL_SCOPE`: Roines Vercel-team (id eller slug).
- Variabel `VERCEL_DOMAIN`: `antrop.app`.

### Adressen

- `main` blir `<namn>.antrop.app` och en gren `preview-x` blir `<namn>-preview-x.antrop.app` (förhandslänkar kräver Vercel-inloggning).
- `<namn>` är repots namn utan `-prototyp` på slutet. Ett kortare namn som kunden ser sätts med repovariabeln `SITE_NAME`: `gh variable set SITE_NAME -b helsingborg -R antrop-ab/<repo>`, och syns vid nästa publicering.
- Hela adressen får vara högst 64 tecken, och ett namn som redan används av ett annat repo stoppas.

### Eget Vercel i stället

Lägg en egen `VERCEL_TOKEN` (och vid behov `VERCEL_SCOPE`) i repot. Den går före organisationens.
