// Vercel Function: recibe los avisos de Santander que reenvía el Apps Script de Gmail.
// POST /api/ingest-email  ·  Authorization: Bearer <INGEST_TOKEN>
// Body JSON: { subject, body, html, date: 'YYYY-MM-DD', check?: true }
// Con check: true no escribe nada, solo informa si el email ya está cargado.
//
// Variables de entorno (Vercel > Settings > Environment Variables):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, INGEST_TOKEN, INGEST_USER_ID
import { timingSafeEqual } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { ingestEmail, checkEmail } from '../src/shared/lib/ingest.js'

function isAuthorized(header = '') {
  const expected = process.env.INGEST_TOKEN
  const token = header.replace(/^Bearer\s+/i, '')
  if (!expected || token.length !== expected.length) return false
  return timingSafeEqual(Buffer.from(token), Buffer.from(expected))
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  if (!isAuthorized(req.headers.authorization)) return res.status(401).json({ error: 'Unauthorized' })

  const db = createClient(
    process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } },
  )

  try {
    const { subject, body, html, date, check } = req.body ?? {}
    const userId = process.env.INGEST_USER_ID
    if (check) {
      const result = await checkEmail(db, userId, { subject, body, html })
      const p = result.parsed
      return res.status(200).json({
        status: result.status,
        ...(p && { kind: p.kind, amount: p.amount, currency: p.currency, merchant: p.merchant, date: p.date }),
      })
    }
    const result = await ingestEmail(db, userId, { subject, body, html, date })
    return res.status(200).json({ status: result.status, table: result.table, kind: result.parsed?.kind })
  } catch (e) {
    console.error('ingest-email', e)
    return res.status(500).json({ error: e.message })
  }
}
