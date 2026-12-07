// Lösenordsskydd för en prototyp på Antrops gemensamma Vercel.
// Den här filen läggs in av antrop-ab/.github/.github/workflows/vercel.yml när repot har
// hemligheten SITE_PASSWORD. Den finns aldrig i repot, bara i det som publiceras.
// Den fungerar både som Next.js proxy/middleware och som Vercels Routing Middleware.
// Lösenordet ligger inte i filen, bara en PBKDF2-hash av det.

const CFG = __CONFIG__
const COOKIE = "antrop_tillgang"
const LOGIN = "/_antrop/logga-in"
const enc = new TextEncoder()

function normalize(s) {
  return String(s || "").normalize("NFKC").trim().toLowerCase().replace(/[\s\-_.]+/g, "-")
}

function hex(buf) {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("")
}

async function pbkdf2(pw) {
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"])
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: enc.encode(CFG.salt), iterations: CFG.iterations },
    key,
    256,
  )
  return hex(bits)
}

async function sha256(s) {
  return hex(await crypto.subtle.digest("SHA-256", enc.encode(s)))
}

function same(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}

function cookie(request, name) {
  const raw = request.headers.get("cookie") || ""
  for (const part of raw.split(";")) {
    const i = part.indexOf("=")
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim()
  }
  return null
}

// Bara en sökväg på samma sida, aldrig en annan webbplats.
function safeNext(value) {
  const v = String(value || "/")
  if (!v.startsWith("/") || v.startsWith("//") || v.startsWith("/\\")) return "/"
  try {
    const u = new URL(v, "https://x.invalid")
    if (u.origin !== "https://x.invalid" || u.pathname.startsWith("//") || u.pathname.includes("\\")) return "/"
    return u.pathname + u.search + u.hash
  } catch {
    return "/"
  }
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c])
}

const HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "x-robots-tag": "noindex, nofollow",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
}

function page(next, failed) {
  const html = `<!doctype html>
<html lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>${esc(CFG.name)}</title>
<style>
:root{color-scheme:light dark;--bg:#fff;--fg:#141414;--muted:#5c5c5c;--line:#d4d4d4;--btn:#141414;--btnfg:#fff;--err:#b42318}
@media (prefers-color-scheme:dark){:root{--bg:#121212;--fg:#f2f2f2;--muted:#a3a3a3;--line:#3d3d3d;--btn:#f2f2f2;--btnfg:#121212;--err:#ff8a7a}}
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;padding:24px}
main{width:100%;max-width:380px}h1{font-size:24px;line-height:1.25;margin:0 0 8px}p{margin:0 0 24px;color:var(--muted)}
label{display:block;font-weight:600;margin-bottom:8px}input{width:100%;height:48px;padding:0 14px;font:inherit;color:inherit;background:transparent;border:1px solid var(--line);border-radius:10px}
input:focus-visible,button:focus-visible{outline:3px solid color-mix(in srgb,var(--fg) 35%,transparent);outline-offset:2px}
button{width:100%;height:48px;margin-top:16px;font:inherit;font-weight:600;color:var(--btnfg);background:var(--btn);border:0;border-radius:10px;cursor:pointer}
.err{color:var(--err);margin:12px 0 0;font-size:15px}small{display:block;margin-top:24px;color:var(--muted);font-size:14px}
</style></head><body><main>
<h1>${esc(CFG.name)}</h1>
<p>Den här prototypen är skyddad med ett lösenord. Du har fått det av den som skickade länken.</p>
<form method="post" action="${LOGIN}">
<input type="hidden" name="next" value="${esc(next)}">
<label for="pw">Lösenord</label>
<input id="pw" name="password" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" required autofocus${failed ? ' aria-invalid="true" aria-describedby="err"' : ""}>
${failed ? '<p class="err" id="err" role="alert">Fel lösenord. Kontrollera stavningen och försök igen.</p>' : ""}
<button type="submit">Öppna prototypen</button>
</form>
<small>Stora och små bokstäver spelar ingen roll, och mellanslag fungerar lika bra som bindestreck.</small>
</main></body></html>`
  return new Response(html, { status: 401, headers: HEADERS })
}

let tokenPromise
const accessToken = () => (tokenPromise ??= sha256(`antrop-cookie:v1:${CFG.salt}:${CFG.hash}`))

export default async function antropLosenord(request) {
  const url = new URL(request.url)
  // Certifikat för adressen måste kunna hämtas utan lösenord.
  if (url.pathname.startsWith("/.well-known/acme-challenge/")) return
  if (url.pathname === LOGIN && request.method === "POST") {
    let form
    try {
      form = await request.formData()
    } catch {
      return page("/", true)
    }
    const next = safeNext(form.get("next"))
    const pw = normalize(form.get("password"))
    if (pw && same(await pbkdf2(pw), CFG.hash)) {
      // Absolut adress på samma värd (Next.js kräver det), aldrig en annan webbplats.
      let loc = new URL(next, url.origin)
      if (loc.origin !== url.origin) loc = new URL("/", url.origin)
      const token = await accessToken()
      const secure = url.protocol === "https:" ? "; Secure" : ""
      return new Response(null, {
        status: 303,
        headers: {
          location: loc.href,
          "cache-control": "no-store",
          "set-cookie": `${COOKIE}=${token}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax${secure}`,
        },
      })
    }
    // Saktar ner den som gissar.
    await new Promise((r) => setTimeout(r, 1000))
    return page(next, true)
  }
  if (same(cookie(request, COOKIE), await accessToken())) return
  return page(url.pathname + url.search, false)
}
