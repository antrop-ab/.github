// Lägger in lösenordsskyddet (losenord.js) i det som ska publiceras.
// node install.mjs <projektmapp>   med SITE_PASSWORD, SALT och TITLE i miljön.
// Skriver ut sökvägen till filen som lades in, eller avslutar med ett fel.
import { pbkdf2Sync } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const dir = process.argv[2] || "."
const fail = (msg) => {
  console.error(`::error::${msg}`)
  process.exit(1)
}
const normalize = (s) => String(s || "").normalize("NFKC").trim().toLowerCase().replace(/[\s\-_.]+/g, "-")

const pw = normalize(process.env.SITE_PASSWORD)
if (pw.replace(/-/g, "").length < 12) fail("SITE_PASSWORD är för kort. Använd minst 12 tecken, gärna fyra ord (se README i antrop-ab/.github).")
const salt = `antrop-losenord:v1:${process.env.SALT || ""}`
const iterations = 100000
const hash = pbkdf2Sync(pw, salt, iterations, 32, "sha256").toString("hex")
// Rubriken på inloggningssidan: SITE_TITLE som den är, annars adressnamnet med stor bokstav.
const raw = String(process.env.TITLE || "Prototyp").trim()
const name = /[A-ZÅÄÖ ]/.test(raw) ? raw : raw.replace(/-/g, " ").replace(/^./, (c) => c.toLocaleUpperCase("sv"))
const config = JSON.stringify({ salt, iterations, hash, name })
const gate = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "losenord.js"), "utf8").replace("__CONFIG__", () => config)

const has = (base) => ["js", "mjs", "ts", "mts"].some((ext) => existsSync(join(dir, `${base}.${ext}`)))
let pkg = {}
try {
  pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"))
} catch {}
const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) }

let target
if (deps.next) {
  const root = existsSync(join(dir, "src/app")) || existsSync(join(dir, "src/pages")) ? join(dir, "src") : dir
  for (const base of ["proxy", "middleware"]) {
    if (has(join(root, base))) fail(`Repot har redan en egen ${base}-fil, så lösenordsskyddet kan inte läggas in. Ta bort hemligheten SITE_PASSWORD, eller bygg in inloggningen i din egen ${base} (se README i antrop-ab/.github).`)
  }
  // Next 16 heter filen proxy, äldre versioner middleware.
  const major = parseInt(String(deps.next).replace(/^[^0-9]*/, ""), 10)
  target = join(root, Number.isFinite(major) && major < 16 ? "middleware.js" : "proxy.js")
} else {
  if (has(join(dir, "middleware")) || has(join(dir, "proxy"))) fail("Repot har redan en egen middleware, så lösenordsskyddet kan inte läggas in. Ta bort hemligheten SITE_PASSWORD, eller bygg in inloggningen i din egen middleware (se README i antrop-ab/.github).")
  // Vercels Routing Middleware, för andra ramverk och statiska sidor.
  target = join(dir, "middleware.js")
}
writeFileSync(target, gate)
console.log(target)
