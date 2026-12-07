const S = require('../_lib/security')

module.exports = (req, res) => {
  S.baseHeaders(res)
  if (S.isAdmin(req)) return res.status(200).json({ ok: true })
  res.status(401).json({ ok: false })
}
