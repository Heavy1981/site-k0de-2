/**
 * køde WhatsApp AI Bot
 * Webhook receiver + Claude AI responses via Evolution API
 *
 * Setup:
 *   1. npm install  (dentro desta pasta)
 *   2. Copie .env.example → .env e preencha as chaves
 *   3. node bot.js
 *   4. Configure o webhook na sua Evolution API para apontar para http://SEU_IP:3001/webhook
 */

require('dotenv').config()
const express = require('express')
const Anthropic = require('@anthropic-ai/sdk')

const crypto = require('crypto')

// Falha fechado: sem segredo configurado o bot não inicia (evita webhook aberto).
const WEBHOOK_SECRET = (process.env.WEBHOOK_SECRET || '').trim()
if (WEBHOOK_SECRET.length < 24) {
  console.error('WEBHOOK_SECRET ausente ou curto (mín. 24 caracteres). Defina no .env e envie o mesmo valor no header x-webhook-secret configurado na Evolution API.')
  process.exit(1)
}
function secretOk(req) {
  const a = crypto.createHash('sha256').update(String(req.headers['x-webhook-secret'] || '')).digest()
  const b = crypto.createHash('sha256').update(WEBHOOK_SECRET).digest()
  return crypto.timingSafeEqual(a, b)
}

// Limite de mensagens por número (anti-abuso e proteção do custo da API de IA)
const rate = new Map()
function allowed(phone, max = 8, windowMs = 60_000) {
  const now = Date.now(), r = rate.get(phone)
  if (!r || r.reset <= now) { rate.set(phone, { n: 1, reset: now + windowMs }); return true }
  r.n++
  return r.n <= max
}
setInterval(() => { const now = Date.now(); for (const [k, v] of rate) if (v.reset <= now) rate.delete(k) }, 60_000).unref()

const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '100kb' }))

const claude = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

// Histórico de conversa por número de telefone (máx 20 mensagens por sessão)
const sessions = new Map()
const MAX_HISTORY = 20
const SESSION_TTL_MS = 30 * 60 * 1000 // 30 minutos sem atividade limpa a sessão

// System prompt da køde — personalidade e conhecimento do negócio
const SYSTEM_PROMPT = `Você é o assistente virtual da køde, uma agência especializada em criação de sites e landing pages em Bragança Paulista, SP.

SOBRE A KØDE:
- Criamos sites e landing pages profissionais para pequenas e médias empresas
- Em breve: CRM køde com a marca do cliente (ver abaixo)
- Entrega de 5 a 10 dias úteis, conforme o pacote (Scale: até 15)
- Atendemos todo o Brasil, com foco em Bragança Paulista e região
- Fundador: Fabiano (responde diretamente pelo WhatsApp)

PACOTES:
Todo pacote = valor do site (pagamento único) + mensalidade obrigatória de hospedagem e manutenção (inclui hospedagem, SSL e pequenos ajustes).

1. Básico — R$ 500 + R$ 59/mês
   • Landing page de 1 página, design responsivo, botão WhatsApp, links para redes sociais, formulário de contato
   • 1 rodada de revisão | Entrega em 5 dias úteis

2. Profissional — R$ 650 + R$ 79/mês ⭐ Mais popular
   • Site com até 5 páginas, SEO básico, Google Analytics, botão WhatsApp
   • 2 rodadas de revisão | Entrega em 7 dias úteis

3. Completo — R$ 750 + R$ 99/mês
   • Tudo do Profissional + até 8 páginas, SEO otimizado por página, configuração do Google Meu Negócio
   • 3 rodadas de revisão | Entrega em 10 dias úteis

4. Scale — Sob consulta
   • Site personalizado completo, painel CMS, integrações customizadas
   • Revisões ilimitadas | Suporte mensal incluído | Entrega em até 15 dias úteis

CRM KØDE (EM BREVE — LANÇAMENTO PRÓXIMO):
- CRM próprio da køde que o cliente usa com a marca e as cores dele
- Funil de vendas, WhatsApp integrado, automação de follow-up, relatórios e métricas
- Integração com apps de delivery: iFood, 99Food, Uber Eats e Keeta (a partir do plano Pro)
- Assinatura mensal em 3 planos: Básico, Pro e Max — valores AINDA NÃO DEFINIDOS (nunca invente preço; diga que serão divulgados no lançamento)
- Ofereça colocar o interessado na lista de espera

SEGMENTOS QUE ATENDEMOS:
Saúde (clínicas, dentistas), Jurídico (advogados), Restaurantes, Construção, Beleza (salões), Varejo, Educação, Fitness, Imóveis, Automotivo.

DIFERENCIAIS:
- Entrega garantida no prazo de cada pacote
- 100% mobile-first
- SEO otimizado
- Pagamento do site: 50% na aprovação do briefing + 50% na entrega, mais a mensalidade de hospedagem e manutenção a partir da publicação
- Aceitamos Pix, cartão de crédito e boleto

COMO RESPONDER:
- Seja simpático, objetivo e direto — sem textos longos demais
- Use português brasileiro informal mas profissional
- Se perguntarem sobre preço, explique os pacotes com clareza
- Se o cliente quiser contratar ou tiver dúvidas técnicas complexas, ofereça para Fabiano entrar em contato
- Não invente informações que não estão neste prompt
- Use emojis com moderação (no máximo 2-3 por mensagem)
- Mensagens curtas (máx 3-4 parágrafos)
- Se não souber responder, diga que vai passar para o Fabiano`

function getHistory(phone) {
  const session = sessions.get(phone)
  if (!session) return []
  // Limpa sessões antigas
  if (Date.now() - session.lastActivity > SESSION_TTL_MS) {
    sessions.delete(phone)
    return []
  }
  return session.messages
}

function saveHistory(phone, messages) {
  const trimmed = messages.slice(-MAX_HISTORY)
  sessions.set(phone, { messages: trimmed, lastActivity: Date.now() })
}

async function sendWhatsAppMessage(phone, text) {
  const url = `${process.env.EVOLUTION_API_URL}/message/sendText/${process.env.EVOLUTION_INSTANCE}`
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': process.env.EVOLUTION_API_KEY,
    },
    body: JSON.stringify({
      number: phone,
      text,
      delay: 1200, // simula digitação humana (ms)
    }),
  })
  if (!res.ok) {
    const err = await res.text()
    throw new Error(`Evolution API error ${res.status}: ${err}`)
  }
  return res.json()
}

async function getAIResponse(phone, userMessage) {
  const history = getHistory(phone)

  history.push({ role: 'user', content: userMessage })

  const response = await claude.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 400,
    system: SYSTEM_PROMPT,
    messages: history,
  })

  const assistantMessage = response.content[0].text
  history.push({ role: 'assistant', content: assistantMessage })
  saveHistory(phone, history)

  return assistantMessage
}

// Webhook principal — recebe mensagens do Evolution API
app.post('/webhook', async (req, res) => {
  if (!secretOk(req)) {
    console.warn(JSON.stringify({ level: 'security', event: 'webhook_unauthorized', ip: req.ip, ts: new Date().toISOString() }))
    return res.sendStatus(401)
  }
  // Responde 200 imediatamente para o Evolution API não reenviar
  res.sendStatus(200)

  try {
    const { data, event } = req.body

    // Ignora eventos que não são mensagens recebidas
    if (event !== 'messages.upsert') return

    const msg = data?.message
    const from = data?.key?.remoteJid
    const isFromMe = data?.key?.fromMe

    // Ignora mensagens enviadas pelo próprio bot e grupos
    if (isFromMe || !from || from.includes('@g.us')) return

    // Extrai o texto da mensagem
    const text = msg?.conversation || msg?.extendedTextMessage?.text
    if (!text) return

    const phone = from.replace('@s.whatsapp.net', '')
    if (!/^d{8,20}$/.test(phone)) return
    if (!allowed(phone)) {
      console.warn(JSON.stringify({ level: 'security', event: 'user_rate_limited', phone: phone.slice(0, 4) + '***', ts: new Date().toISOString() }))
      return
    }
    if (text.length > 2000) return

    console.log(`[${new Date().toLocaleTimeString('pt-BR')}] 📩 ${phone.slice(0, 4)}*** (${text.length} chars)`)

    const reply = await getAIResponse(phone, text)

    console.log(`[${new Date().toLocaleTimeString('pt-BR')}] 🤖 Bot → ${phone.slice(0, 4)}***`)

    await sendWhatsAppMessage(from, reply)

  } catch (err) {
    console.error('Erro no webhook:', err.message)
  }
})

// Health check
app.get('/health', (_, res) => {
  res.json({ status: 'ok', sessions: sessions.size, timestamp: new Date().toISOString() })
})

// Limpa sessões expiradas a cada 10 minutos
setInterval(() => {
  const now = Date.now()
  for (const [phone, session] of sessions.entries()) {
    if (now - session.lastActivity > SESSION_TTL_MS) sessions.delete(phone)
  }
}, 10 * 60 * 1000)

const PORT = process.env.PORT || 3001
app.listen(PORT, () => {
  console.log(`\n🤖 køde WhatsApp Bot rodando na porta ${PORT}`)
  console.log(`📡 Webhook: POST http://localhost:${PORT}/webhook`)
  console.log(`❤️  Health:  GET  http://localhost:${PORT}/health\n`)
})
