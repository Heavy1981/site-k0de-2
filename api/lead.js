// Recebe briefing / lista de espera / newsletter, VALIDA NO SERVIDOR e só então
// repassa ao webhook do n8n. O navegador nunca fala direto com o n8n.
// Env (opcional): N8N_LEAD_WEBHOOK (URL), N8N_LEAD_SECRET (enviado como X-Webhook-Secret).
const S = require('./_lib/security')

const WEBHOOK = (process.env.N8N_LEAD_WEBHOOK || 'https://auto-pessoal-n8n.bm46zl.easypanel.host/webhook/lead').trim()
const SECRET = (process.env.N8N_LEAD_SECRET || '').trim()

const CTRL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/
const PHONE_RE = /^\+?[\d\s().-]{8,20}$/

// campo => tamanho máximo. Só estes campos são repassados (lista de permissão).
const TEXT_FIELDS = {
  nome: 100, empresa: 120, segmento: 80, info: 2000, referencias: 400,
  plano: 60, canal: 80, volume: 60, pacote: 60, objetivo: 80, dominio: 80, logo: 80,
}

function clean(v, max) {
  return String(v).replace(CTRL, '').trim().slice(0, max)
}

function validate(body) {
  const tipo = body.tipo === 'newsletter' ? 'newsletter' : (body.servico === 'crm' ? 'crm' : 'site')

  if (tipo === 'newsletter') {
    const email = typeof body.email === 'string' ? clean(body.email, 254) : ''
    if (!EMAIL_RE.test(email)) return { error: 'E-mail inválido' }
    return { value: { tipo: 'newsletter', email } }
  }

  const out = { servico: tipo }
  for (const [k, max] of Object.entries(TEXT_FIELDS)) {
    if (body[k] === undefined || body[k] === null) continue
    if (typeof body[k] !== 'string') return { error: `Campo inválido: ${k}` }
    out[k] = clean(body[k], max)
  }
  if (!out.nome || out.nome.length < 2) return { error: 'Nome obrigatório' }
  if (!out.empresa) return { error: 'Empresa obrigatória' }
  if (!out.segmento) return { error: 'Segmento obrigatório' }
  const phone = typeof body.whatsapp === 'string' ? clean(body.whatsapp, 25) : ''
  if (!PHONE_RE.test(phone) || phone.replace(/\D/g, '').length < 10) return { error: 'WhatsApp inválido' }
  out.whatsapp = phone
  return { value: out }
}

module.exports = async (req, res) => {
  S.baseHeaders(res)
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  if (!S.csrfOk(req)) {
    S.securityLog('lead_origin_blocked', req)
    return res.status(403).json({ error: 'Forbidden' })
  }

  const lim = S.rateLimit('lead:' + S.clientIp(req), 5, 10 * 60 * 1000)
  if (!lim.ok) {
    S.securityLog('lead_rate_limited', req)
    res.setHeader('Retry-After', String(lim.retryAfter))
    return res.status(429).json({ error: 'Muitas tentativas. Tente novamente em alguns minutos.' })
  }

  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : null
  if (!body) return res.status(400).json({ error: 'Corpo inválido' })

  // Honeypot: campo invisível que humanos não preenchem. Responde "ok" para não ensinar o bot.
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    S.securityLog('lead_honeypot', req)
    return res.status(200).json({ ok: true })
  }

  const v = validate(body)
  if (v.error) return res.status(400).json({ error: v.error })

  try {
    const headers = { 'Content-Type': 'application/json' }
    if (SECRET) headers['X-Webhook-Secret'] = SECRET
    const r = await fetch(WEBHOOK, { method: 'POST', headers, body: JSON.stringify(v.value), signal: AbortSignal.timeout(8000) })
    if (!r.ok) return res.status(502).json({ error: 'Não foi possível registrar agora' })
  } catch {
    return res.status(502).json({ error: 'Não foi possível registrar agora' })
  }
  res.status(200).json({ ok: true })
}
