// Lägger in lösenordsskyddet (losenord.js) i det som ska publiceras.
// node install.mjs <projektmapp>   med SITE_PASSWORD, SALT och TITLE i miljön.
// Skriver ut sökvägen till filen som lades in, eller avslutar med ett fel.
import { pbkdf2Sync } from "node:crypto"
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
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
// Rubriken på inloggningssidan: SITE_TITLE som den är, annars prototypens namn (app/brand.ts
// eller titeln i index.html), annars adressnamnet med stor bokstav. Samma namn som i
// förhandsvisningen när länken delas.
const explicit = String(process.env.TITLE || "").trim()
const raw = String(process.env.ADDRESS || "Prototyp").trim()
const fromAddress = /[A-ZÅÄÖ ]/.test(raw) ? raw : raw.replace(/-/g, " ").replace(/^./, (c) => c.toLocaleUpperCase("sv"))
const share = shareInfo(dir, explicit || fromAddress)
const name = explicit || share.title || fromAddress
const config = JSON.stringify({ salt, iterations, hash, name, share })
const gate = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "losenord.js"), "utf8").replace("__CONFIG__", () => config)

// Det som delningsrobotarna får se bakom lösenordet: namn, beskrivning och delningsbild.
// Prototypmallen (Next.js): app/brand.ts och app/opengraph-image. Andra repon (till exempel
// Vite): og-taggarna i index.html. Hittas inget blir det bara rubriken, som förut.
function shareInfo(dir, fallback) {
  const read = (f) => {
    try {
      return readFileSync(join(dir, f), "utf8")
    } catch {
      return ""
    }
  }
  const field = (src, key) => {
    const m = new RegExp(`["']?${key}["']?\\s*:\\s*("(?:[^"\\\\]|\\\\.)*")`).exec(src)
    if (!m) return undefined
    try {
      return JSON.parse(m[1])
    } catch {
      return m[1].slice(1, -1)
    }
  }
  const share = {}
  const appDir = ["src/app", "app"].find((d) => existsSync(join(dir, d))) || "app"
  const brand = read(`${appDir}/brand.ts`)
  if (brand) {
    share.title = field(brand, "name")
    share.description = field(brand, "description")
  }
  if (["tsx", "ts", "jsx", "js", "png", "jpg", "jpeg"].some((ext) => existsSync(join(dir, appDir, `opengraph-image.${ext}`)))) {
    Object.assign(share, { image: "/opengraph-image", width: 1200, height: 630 })
    if (share.title) share.imageAlt = share.description ? `${share.title}: ${share.description}` : share.title
  }
  const html = read("index.html")
  if (html && !share.title) {
    const meta = (prop) => {
      const tag = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]).find((t) => new RegExp(`(property|name)=["']${prop}["']`, "i").test(t))
      return tag ? /content=["']([^"']*)["']/i.exec(tag)?.[1] : undefined
    }
    share.title = meta("og:title") || /<title>([^<]*)<\/title>/i.exec(html)?.[1]
    share.description = meta("og:description") || meta("description")
    share.image = meta("og:image")
    share.width = meta("og:image:width")
    share.height = meta("og:image:height")
    share.imageAlt = meta("og:image:alt")
    share.locale = meta("og:locale")
  }
  if (share.title) share.siteName = share.title
  // Sidor med en egen delningsbild (app/boka/opengraph-image.tsx): robotarna får den sidans
  // bild i stället för startsidans. Bara fasta adresser, inte [id] eller liknande.
  const pages = []
  const walk = (rel) => {
    let entries = []
    try {
      entries = readdirSync(join(dir, appDir, rel), { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      if (e.isDirectory()) {
        if (/^[_@]|\[/.test(e.name) || e.name === "api" || e.name === "node_modules") continue
        walk(rel ? `${rel}/${e.name}` : e.name)
      } else if (rel && /^opengraph-image\.(tsx?|jsx?|png|jpe?g)$/.test(e.name)) {
        const route = "/" + rel.split("/").filter((p) => !/^\(.*\)$/.test(p)).join("/")
        if (route !== "/" && !pages.includes(route)) pages.push(route)
      }
    }
  }
  walk("")
  if (pages.length) share.pages = pages
  for (const [key, file] of [["icon", "icon.svg"], ["appleIcon", "apple-icon.png"], ["appleIcon", "apple-touch-icon.png"]]) {
    if (!share[key] && existsSync(join(dir, "public", file))) share[key] = `/${file}`
  }
  if (!share.title) share.title = fallback
  for (const k of ["width", "height"]) if (share[k] && !/^\d+$/.test(String(share[k]))) delete share[k]
  for (const k of Object.keys(share)) if (share[k] === undefined) delete share[k]
  return share
}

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
