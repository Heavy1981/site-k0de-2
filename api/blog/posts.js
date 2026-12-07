const S = require('../_lib/security')

const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim()
const SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()

const STATUSES = new Set(['draft', 'published'])
const MAX = { title: 200, excerpt: 400, tag: 60, content: 200_000, url: 500 }

function supabaseHeaders() {
  return {
    'Content-Type': 'application/json',
    'apikey': SERVICE_KEY,
    'Authorization': `Bearer ${SERVICE_KEY}`,
    'Prefer': 'return=representation',
  }
}

function slugify(title) {
  return title.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-').replace(/-+/g, '-').slice(0, 120) || `post-${Date.now()}`
}

// Valida e normaliza o corpo. Só campos conhecidos passam (evita mass-assignment).
function cleanPost(body, { partial }) {
  const out = {}
  const err = (m) => ({ error: m })
  const str = (k, max) => {
    if (body[k] === undefined) return null
    if (typeof body[k] !== 'string') return err(`Campo inválido: ${k}`)
    if (body[k].length > max) return err(`Campo muito longo: ${k}`)
    out[k] = body[k]
    return null
  }
  for (const [k, max] of [['title', MAX.title], ['excerpt', MAX.excerpt], ['tag', MAX.tag], ['content', MAX.content]]) {
    const e = str(k, max); if (e) return e
  }
  if (!partial && !out.title?.trim()) return err('Título obrigatório')
  if (partial && 'title' in out && !out.title.trim()) return err('Título obrigatório')

  if (body.status !== undefined) {
    if (!STATUSES.has(body.status)) return err('Status inválido')
    out.status = body.status
  }
  if (body.cover_url !== undefined && body.cover_url !== null && body.cover_url !== '') {
    if (typeof body.cover_url !== 'string' || body.cover_url.length > MAX.url || !/^https:\/\//i.test(body.cover_url)) {
      return err('cover_url deve ser uma URL https')
    }
    out.cover_url = body.cover_url
  } else if (body.cover_url === null || body.cover_url === '') {
    out.cover_url = null
  }
  return { value: out }
}

module.exports = async (req, res) => {
  S.baseHeaders(res)
  // Sem CORS: o blog e o painel são same-origin. (Antes: Access-Control-Allow-Origin: *)
  if (req.method === 'OPTIONS') return res.status(204).end()

  if (!SUPABASE_URL || !SERVICE_KEY) {
    return res.status(503).json({ error: 'Blog temporariamente indisponível: banco de dados não configurado.' })
  }

  const base = `${SUPABASE_URL}/rest/v1/posts`
  const admin = S.isAdmin(req)

  // Limite de requisições por IP (leitura pública: 120/min; escrita: 60/min)
  const lim = S.rateLimit(`blog:${req.method === 'GET' ? 'r' : 'w'}:${S.clientIp(req)}`, req.method === 'GET' ? 120 : 60, 60_000)
  if (!lim.ok) {
    S.securityLog('blog_rate_limited', req)
    res.setHeader('Retry-After', String(lim.retryAfter))
    return res.status(429).json({ error: 'Too many requests' })
  }

  // GET — público: só publicados. Admin (?all=1): tudo.
  if (req.method === 'GET') {
    const { slug, all } = req.query
    let url
    if (slug !== undefined) {
      if (typeof slug !== 'string' || !S.SLUG_RE.test(slug) || slug.length > 160) {
        return res.status(400).json({ error: 'Slug inválido' })
      }
      url = `${base}?slug=eq.${encodeURIComponent(slug)}&select=*&limit=1` + (admin ? '' : '&status=eq.published')
    } else if (all && admin) {
      url = `${base}?select=*&order=created_at.desc`
    } else {
      url = `${base}?status=eq.published&select=*&order=published_at.desc`
    }
    try {
      const r = await fetch(url, { headers: supabaseHeaders() })
      const data = await r.json()
      return res.status(r.status).json(slug !== undefined ? (data[0] || null) : data)
    } catch {
      return res.status(502).json({ error: 'Falha ao consultar o banco' })
    }
  }

  // Escritas: exigem sessão admin válida + proteção CSRF
  if (!admin) {
    S.securityLog('blog_write_unauthorized', req, { method: req.method })
    return res.status(401).json({ error: 'Unauthorized' })
  }
  if (!S.csrfOk(req)) {
    S.securityLog('blog_write_csrf_blocked', req, { method: req.method })
    return res.status(403).json({ error: 'Forbidden' })
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {}

  try {
    if (req.method === 'POST') {
      const v = cleanPost(body, { partial: false })
      if (v.error) return res.status(400).json({ error: v.error })
      const p = v.value
      const payload = {
        title: p.title.trim(),
        slug: slugify(p.title),
        cover_url: p.cover_url ?? null,
        content: p.content || '',
        excerpt: p.excerpt || (p.content ? p.content.replace(/<[^>]+>/g, '').slice(0, 160) : ''),
        tag: p.tag || 'Blog',
        status: p.status || 'draft',
        published_at: p.status === 'published' ? new Date().toISOString() : null,
      }
      let r = await fetch(base, { method: 'POST', headers: supabaseHeaders(), body: JSON.stringify(payload) })
      if (r.status === 409) {
        payload.slug = `${payload.slug}-${Date.now().toString(36).slice(-4)}`
        r = await fetch(base, { method: 'POST', headers: supabaseHeaders(), body: JSON.stringify(payload) })
      }
      const data = await r.json()
      if (!r.ok) return res.status(r.status).json({ error: 'Erro ao salvar o post' })
      return res.status(r.status).json(data)
    }

    if (req.method === 'PATCH' || req.method === 'DELETE') {
      const { id } = req.query
      if (typeof id !== 'string' || !S.UUID_RE.test(id)) return res.status(400).json({ error: 'Invalid id' })

      if (req.method === 'PATCH') {
        const v = cleanPost(body, { partial: true })
        if (v.error) return res.status(400).json({ error: v.error })
        const updates = { ...v.value, updated_at: new Date().toISOString() }
        if (updates.status === 'published') updates.published_at = new Date().toISOString()
        const r = await fetch(`${base}?id=eq.${id}`, { method: 'PATCH', headers: supabaseHeaders(), body: JSON.stringify(updates) })
        const data = await r.json()
        if (!r.ok) return res.status(r.status).json({ error: 'Erro ao salvar o post' })
        return res.status(r.status).json(data)
      }

      const r = await fetch(`${base}?id=eq.${id}`, { method: 'DELETE', headers: supabaseHeaders() })
      if (!r.ok) return res.status(r.status).json({ error: 'Erro ao deletar' })
      return res.status(200).json({ ok: true })
    }
  } catch {
    return res.status(502).json({ error: 'Falha ao acessar o banco' })
  }

  res.status(405).json({ error: 'Method not allowed' })
}
