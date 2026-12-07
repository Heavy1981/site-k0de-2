// Utilitários de segurança compartilhados pelas rotas /api.
// Sem dependências externas: só `crypto` do Node.
const crypto = require('crypto')

const ADMIN_PASSWORD = (process.env.BLOG_ADMIN_PASSWORD || '').trim()
// Segredo de assinatura da sessão. Defina BLOG_SESSION_SECRET (>=32 chars) na Vercel.
// Sem ele, derivamos um segredo da senha admin (funciona, mas girar a senha invalida sessões).
const SESSION_SECRET =
  (process.env.BLOG_SESSION_SECRET || '').trim() ||
  crypto.createHash('sha256').update('kode-session-secret-v2:' + ADMIN_PASSWORD).digest('hex')

const SESSION_TTL_SECONDS = 60 * 60 * 12 // 12 horas (antes: 7 dias, sem expiração real)
const COOKIE_NAME = 'blog_admin'

// ---------- comparação em tempo constante, segura para tamanhos diferentes ----------
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest()
  const hb = crypto.createHash('sha256').update(String(b)).digest()
  return crypto.timingSafeEqual(ha, hb)
}

// ---------- sessão assinada com expiração (stateless) ----------
function sign(payload) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url')
}

function createSessionToken() {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS
  const nonce = crypto.randomBytes(8).toString('hex')
  const payload = `${exp}.${nonce}`
  return `${payload}.${sign(payload)}`
}

function verifySessionToken(token) {
  if (!ADMIN_PASSWORD || typeof token !== 'string') return false
  const parts = token.split('.')
  if (parts.length !== 3) return false
  const [exp, nonce, sig] = parts
  if (!/^\d{9,12}$/.test(exp) || !/^[a-f0-9]{16}$/.test(nonce)) return false
  if (!safeEqual(sig, sign(`${exp}.${nonce}`))) return false
  return Number(exp) > Math.floor(Date.now() / 1000)
}

function parseCookies(req) {
  const out = {}
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=')
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim()
  }
  return out
}

function isAdmin(req) {
  return verifySessionToken(parseCookies(req)[COOKIE_NAME])
}

function setSessionCookie(res, token) {
  res.setHeader('Set-Cookie',
    `${COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_TTL_SECONDS}; Path=/`)
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Strict; Max-Age=0; Path=/`)
}

// ---------- cabeçalhos padrão de API ----------
function baseHeaders(res) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
}

// ---------- proteção CSRF para métodos que alteram estado ----------
// Aceita apenas requisições cujo Origin/Referer seja o próprio site e que enviem
// o cabeçalho X-Requested-With (navegador não envia isso em formulários cross-site).
const ALLOWED_ORIGINS = new Set([
  'https://k0de.com.br',
  'https://www.k0de.com.br',
])
function sameOrigin(req) {
  const origin = req.headers.origin
  const host = req.headers.host
  if (origin) {
    if (ALLOWED_ORIGINS.has(origin)) return true
    try { return new URL(origin).host === host && /\.vercel\.app$/.test(host || '') } catch { return false }
  }
  const ref = req.headers.referer
  if (ref) {
    try { const u = new URL(ref); return ALLOWED_ORIGINS.has(u.origin) || u.host === host } catch { return false }
  }
  return false
}
function csrfOk(req) {
  return sameOrigin(req) && req.headers['x-requested-with'] === 'k0de'
}

// ---------- rate limit em memória (melhor esforço por instância) ----------
// Para proteção forte e global, ative também o Vercel Firewall / WAF rate limiting.
const buckets = new Map()
function clientIp(req) {
  const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
  return xf || req.socket?.remoteAddress || 'unknown'
}
function rateLimit(key, max, windowMs) {
  const now = Date.now()
  const b = buckets.get(key)
  if (!b || b.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowMs })
    if (buckets.size > 5000) for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k)
    return { ok: true, remaining: max - 1, retryAfter: 0 }
  }
  b.count++
  return { ok: b.count <= max, remaining: Math.max(0, max - b.count), retryAfter: Math.ceil((b.reset - now) / 1000) }
}
function resetLimit(key) { buckets.delete(key) }

// ---------- log estruturado de eventos suspeitos (aparece em Vercel → Logs) ----------
function securityLog(event, req, extra) {
  console.warn(JSON.stringify({
    level: 'security',
    event,
    ip: clientIp(req),
    path: req.url ? String(req.url).split('?')[0] : '',
    ua: String(req.headers['user-agent'] || '').slice(0, 120),
    ts: new Date().toISOString(),
    ...extra,
  }))
}

// ---------- validação ----------
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

module.exports = {
  ADMIN_PASSWORD, SESSION_TTL_SECONDS, COOKIE_NAME,
  safeEqual, createSessionToken, verifySessionToken, parseCookies, isAdmin,
  setSessionCookie, clearSessionCookie, baseHeaders,
  csrfOk, sameOrigin, clientIp, rateLimit, resetLimit, securityLog,
  UUID_RE, SLUG_RE,
}
