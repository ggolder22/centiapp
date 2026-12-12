/**
 * CentiApp · Reenvía los avisos de Santander de Gmail a la app.
 *
 * Instalación (una sola vez): ver docs/ingesta-emails.md
 *   1. Pegar este archivo en https://script.google.com (proyecto nuevo).
 *   2. Configuración del proyecto > Propiedades del script:
 *        INGEST_URL   = https://<tu-app>.vercel.app/api/ingest-email
 *        INGEST_TOKEN = <el mismo valor que en Vercel>
 *   3. Ejecutar `instalarTrigger` y aceptar los permisos.
 *   4. (Opcional) Ejecutar `importarUltimosDias` para cargar lo de los últimos 30 días.
 */

// Se puede cambiar sin tocar el código con la propiedad del script QUERY.
const DEFAULT_QUERY = 'from:(santander OR santanderrio)'
const TZ = 'America/Argentina/Buenos_Aires'

const getQuery = () => PropertiesService.getScriptProperties().getProperty('QUERY') || DEFAULT_QUERY

function procesarAvisosSantander() {
  const props = PropertiesService.getScriptProperties()
  const url = props.getProperty('INGEST_URL')
  const token = props.getProperty('INGEST_TOKEN')
  if (!url || !token) throw new Error('Faltan INGEST_URL / INGEST_TOKEN en Propiedades del script')

  const last = Number(props.getProperty('LAST_PROCESSED') || Date.now() - 24 * 3600 * 1000)
  // Margen de 1 día en la búsqueda: el filtro fino es por fecha del mensaje.
  const since = Math.floor(last / 1000) - 24 * 3600

  const query = `${getQuery()} after:${since}`
  const messages = GmailApp.search(query, 0, 100)
    .flatMap((t) => t.getMessages())
    .filter((m) => m.getDate().getTime() > last)
    .sort((a, b) => a.getDate() - b.getDate())
  console.log(`Búsqueda "${query}": ${messages.length} mensajes nuevos`)

  let newest = last
  for (const m of messages) {
    const res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: `Bearer ${token}` },
      muteHttpExceptions: true,
      payload: JSON.stringify({
        subject: m.getSubject(),
        body: m.getPlainBody(),
        html: m.getBody(),
        date: Utilities.formatDate(m.getDate(), TZ, 'yyyy-MM-dd'),
      }),
    })
    if (res.getResponseCode() !== 200) {
      // Cortamos acá: el próximo trigger reintenta desde este mensaje.
      console.error(`Error ${res.getResponseCode()} con "${m.getSubject()}": ${res.getContentText()}`)
      break
    }
    console.log(`${m.getSubject()} → ${res.getContentText()}`)
    newest = m.getDate().getTime()
  }
  props.setProperty('LAST_PROCESSED', String(newest))
}

function instalarTrigger() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === 'procesarAvisosSantander')
    .forEach((t) => ScriptApp.deleteTrigger(t))
  ScriptApp.newTrigger('procesarAvisosSantander').timeBased().everyMinutes(10).create()
}

/**
 * Revisa los avisos de los últimos 30 días y verifica si cada uno está cargado
 * en la base. No carga nada. Para cargar los faltantes: importarUltimosDias.
 */
function verificar() {
  const props = PropertiesService.getScriptProperties()
  const url = props.getProperty('INGEST_URL')
  const token = props.getProperty('INGEST_TOKEN')

  const messages = GmailApp.search(`${getQuery()} newer_than:30d`, 0, 200)
    .flatMap((t) => t.getMessages())
    .sort((a, b) => a.getDate() - b.getDate())

  const res = { loaded: [], missing: [], ignored: [], error: [] }
  for (const m of messages) {
    const label = `${Utilities.formatDate(m.getDate(), TZ, 'dd/MM HH:mm')} | ${m.getSubject()}`
    const r = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: `Bearer ${token}` },
      muteHttpExceptions: true,
      payload: JSON.stringify({ check: true, subject: m.getSubject(), body: m.getPlainBody(), html: m.getBody() }),
    })
    if (r.getResponseCode() !== 200) {
      res.error.push(`${label} → HTTP ${r.getResponseCode()} ${r.getContentText()}`)
      continue
    }
    const j = JSON.parse(r.getContentText())
    const detail = j.kind ? ` → ${j.kind} ${j.currency} ${j.amount} ${j.merchant ?? ''} (${j.date ?? 's/fecha'})` : ''
    res[j.status].push(label + detail)
  }

  console.log(`Total: ${messages.length} | cargados: ${res.loaded.length} | FALTAN: ${res.missing.length} | ` +
    `no reconocidos: ${res.ignored.length} | errores: ${res.error.length}`)
  if (res.missing.length) console.log('── FALTAN CARGAR ──\n' + res.missing.join('\n'))
  if (res.ignored.length) console.log('── NO RECONOCIDOS (no son movimientos o formato nuevo) ──\n' + res.ignored.join('\n'))
  if (res.error.length) console.log('── ERRORES ──\n' + res.error.join('\n'))
  if (res.loaded.length) console.log('── CARGADOS ──\n' + res.loaded.join('\n'))
}

/** Muestra los últimos mails que mencionan a Santander, con su remitente real. */
function diagnostico() {
  console.log(`Búsqueda configurada: ${getQuery()}`)
  const enQuery = GmailApp.search(`${getQuery()} newer_than:30d`, 0, 20).length
  console.log(`Hilos que coinciden con la búsqueda (últimos 30 días): ${enQuery}`)

  const threads = GmailApp.search('santander newer_than:30d', 0, 15)
  console.log(`Hilos que mencionan "santander" en cualquier parte: ${threads.length}`)
  threads.forEach((t) => {
    const m = t.getMessages().pop()
    console.log(`${Utilities.formatDate(m.getDate(), TZ, 'dd/MM HH:mm')} | ${m.getFrom()} | ${m.getSubject()}`)
  })
}

function importarUltimosDias() {
  const dias = 30
  PropertiesService.getScriptProperties()
    .setProperty('LAST_PROCESSED', String(Date.now() - dias * 24 * 3600 * 1000))
  procesarAvisosSantander()
}
