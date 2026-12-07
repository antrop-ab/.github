// Skapar ett lösenord för en prototyp och sparar det som hemligheten SITE_PASSWORD i repot.
// Lösenordsskyddet läggs sedan in vid nästa publicering (se README.md, "Lösenordsskydd").
//
//   curl -fsSL https://raw.githubusercontent.com/antrop-ab/.github/main/scripts/losenord.mjs | node --input-type=module - antrop-ab/<repo>
//   ... - antrop-ab/<repo> --av      tar bort skyddet (hemligheten) vid nästa publicering
//   ... - --visa                     skapar bara ett lösenord, sparar inget
//
// Lösenordet är fyra vanliga svenska ord utan å, ä och ö plus ett tvåsiffrigt tal, lätt att skriva
// av och läsa upp i telefon, och svårt att gissa: drygt 39 bitar, och varje fel gissning tar en
// sekund, så även tusen gissningar i sekunden tar i snitt årtionden.
import { randomInt } from "node:crypto"
import { spawnSync } from "node:child_process"

const ORD = `
apa arm bad bagge bank bastu berg bil bisam blad blixt blomma bok boll bord borg bro brev bricka bro
 buske by citron cykel dal  damm dans deg dike dimma disk docka  drake droppe dun
duva ek eld elev eko eld fabrik fackla  fall fana fat fest figur fikon film fisk   flagga
flod fluga  fot fru frukt fyr gaffel galax garn gata get glas glass gnista golv gran grind grop
groda gruva gryta gurka hage hals hamn hare hatt hav hem hink hjort hjul holme honung horn hus hylla
igel insekt is jord jul kaffe kaka kalv kamel kanal kanel kanot kapten karta katt kittel klippa klocka
knapp kniv koja kompass kopp korg kork kran krok krona kudde kula kust kvarn lack  lager lampa land
lax lera lilja linje lock lok lots luft lunch lus lykta  mage malm mamba mantel marmor mask mast
matta melon moln mossa mus myra nagel nalle  natt nyckel oas ocean olja orgel ost pappa park pass
peppar pil pinne pipa planet pump plog post potatis pumpa pussel radio ram regn ring robot rock ros
rot ruta salt sand sax sel sill   skepp sko skog skola sky slott slup smak sno  socker
sol soppa spade spegel spik spole sten stig stol storm strand strumpa svamp tak tall tand tavla te
tiger tomte topp torn  tratt tumme tunnel tupp ugn uggla vagn vagga val vas vatten verktyg vik
vind vinter visa vit vulkan yxa zebra   akter alg ankare ballong banan bena borste bubbla
dimma druva ekorre fasan  gitarr hammare harpa hummer igloo jacka kaktus kanin karott kastanj
 krabba lejon linjal mandel mango mussla myrstack nektar oliv padda panna papegoja penna pingvin
pirat plommon raket  sadel sjal skalbagge skata snigel spindel  sval tomat trumma tulpan
uven valross varg vimpel violin
`.split(/\s+/).filter(Boolean)
const words = [...new Set(ORD)]

const args = process.argv.slice(2)
const repo = args.find((a) => /^[\w.-]+\/[\w.-]+$/.test(a))
const pw = [...Array.from({ length: 4 }, () => words[randomInt(words.length)]), randomInt(10, 100)].join("-")

if (args.includes("--visa") || !repo) {
  console.log(pw)
  if (!repo && !args.includes("--visa")) console.error("Ange repot (antrop-ab/<namn>) för att spara lösenordet som hemlighet.")
  process.exit(repo || args.includes("--visa") ? 0 : 1)
}
if (args.includes("--av")) {
  const r = spawnSync("gh", ["secret", "delete", "SITE_PASSWORD", "-R", repo], { stdio: "inherit" })
  if (r.status === 0) console.log(`Lösenordsskyddet tas bort vid nästa publicering av ${repo}.`)
  process.exit(r.status ?? 1)
}
const r = spawnSync("gh", ["secret", "set", "SITE_PASSWORD", "-R", repo], { input: pw, stdio: ["pipe", "inherit", "inherit"] })
if (r.status !== 0) process.exit(r.status ?? 1)
console.log(`Lösenord för ${repo}: ${pw}`)
console.log("Det gäller från nästa publicering. Ge det till dem som ska se prototypen, gärna i ett annat meddelande än länken.")
