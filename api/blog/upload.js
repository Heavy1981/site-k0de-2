const crypto = require('crypto')
const S = require('../_lib/security')

const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim()
const SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()

// Limite de 3 MB já decodificado (corpo base64 da Vercel é limitado a ~4,5 MB)
const MAX_BYTES = 3 * 1024 * 1024

// Detecta o tipo real pelos bytes (assinatura), sem confiar em nome ou Content-Type do cliente.
function detectImage(buf) {
  if (buf.length < 12) return null
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', type: 'image/jpeg' }
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', type: 'image/png' }
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return { ext: 'webp', type: 'image/webp' }
  if (/^GIF8[79]a/.test(buf.subarray(0, 6).toString('ascii'))) return { ext: 'gif', type: 'image/gif' }
  return null // SVG/HTML/outros são recusados de propósito (vetor de XSS)
}

module.exports = async (req, res) => {
  S.baseHeaders(res)
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  if (!S.isAdmin(req)) {
    S.securityLog('upload_unauthorized', req)
    return res.status(401).json({ error: 'Unauthorized' })
  }
  if (!S.csrfOk(req)) {
    S.securityLog('upload_csrf_blocked', req)
    return res.status(403).json({ error: 'Forbidden' })
  }
  const lim = S.rateLimit('upload:' + S.clientIp(req), 20, 60_000)
  if (!lim.ok) {
    res.setHeader('Retry-After', String(lim.retryAfter))
    return res.status(429).json({ error: 'Too many requests' })
  }
  if (!SUPABASE_URL || !SERVICE_KEY) return res.status(503).json({ error: 'Armazenamento não configurado' })

  const { base64 } = req.body || {}
  if (typeof base64 !== 'string' || !base64) return res.status(400).json({ error: 'Missing file data' })
  if (base64.length > Math.ceil(MAX_BYTES * 4 / 3) + 8) return res.status(413).json({ error: 'Arquivo maior que 3 MB' })

  const buffer = Buffer.from(base64, 'base64')
  if (buffer.length > MAX_BYTES) return res.status(413).json({ error: 'Arquivo maior que 3 MB' })

  const kind = detectImage(buffer)
  if (!kind) {
    S.securityLog('upload_rejected_type', req)
    return res.status(415).json({ error: 'Apenas imagens JPG, PNG, WebP ou GIF' })
  }

  // Nome aleatório gerado no servidor; extensão vem do tipo detectado, nunca do cliente.
  const uniqueName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${kind.ext}`

  try {
    const r = await fetch(`${SUPABASE_URL}/storage/v1/object/blog-images/${uniqueName}`, {
      method: 'POST',
      headers: { 'Content-Type': kind.type, 'apikey': SERVICE_KEY, 'Authorization': `Bearer ${SERVICE_KEY}` },
      body: buffer,
    })
    if (!r.ok) return res.status(502).json({ error: 'Falha ao enviar a imagem' })
  } catch {
    return res.status(502).json({ error: 'Falha ao enviar a imagem' })
  }

  res.status(200).json({ url: `${SUPABASE_URL}/storage/v1/object/public/blog-images/${uniqueName}` })
}
