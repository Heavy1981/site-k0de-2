const S = require('../_lib/security')

const delay = ms => new Promise(r => setTimeout(r, ms))

module.exports = async (req, res) => {
  S.baseHeaders(res)

  // Sem CORS: o painel admin é same-origin. Preflight de outra origem é recusado.
  if (req.method === 'OPTIONS') return res.status(204).end()

  if (req.method === 'DELETE') {
    if (!S.csrfOk(req)) return res.status(403).json({ error: 'Forbidden' })
    S.clearSessionCookie(res)
    return res.status(200).json({ ok: true })
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  if (!S.csrfOk(req)) {
    S.securityLog('login_csrf_blocked', req)
    return res.status(403).json({ error: 'Forbidden' })
  }

  // Limite de tentativas por IP: 5 falhas / 15 min
  const key = 'login:' + S.clientIp(req)
  const lim = S.rateLimit(key, 5, 15 * 60 * 1000)
  if (!lim.ok) {
    S.securityLog('login_rate_limited', req)
    res.setHeader('Retry-After', String(lim.retryAfter))
    return res.status(429).json({ error: 'Muitas tentativas. Tente novamente mais tarde.' })
  }

  const password = req.body && typeof req.body.password === 'string' ? req.body.password : ''
  if (!password || password.length > 200 || !S.ADMIN_PASSWORD) {
    return res.status(400).json({ error: 'Missing credentials' })
  }

  await delay(600)

  if (!S.safeEqual(password, S.ADMIN_PASSWORD)) {
    S.securityLog('login_failed', req, { attempt: 6 - lim.remaining - 1 })
    await delay(1000)
    return res.status(401).json({ error: 'Senha incorreta' })
  }

  S.resetLimit(key)
  S.setSessionCookie(res, S.createSessionToken())
  res.status(200).json({ ok: true })
}
