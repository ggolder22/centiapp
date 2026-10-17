# Carga automática de avisos de Santander

```
Gmail ──(Apps Script, cada 10 min)──▶ /api/ingest-email (Vercel) ──▶ Supabase
```

Los avisos reconocidos son: consumo con tarjeta ("Pagaste $X"), débito automático y transferencia.

- **Consumos con tarjeta de crédito** → `card_purchases`. Las cuotas se calculan con el cierre y el vencimiento de la tarjeta.
- **Débito y transferencias** → `transactions`.
- **Categoría:** si el comercio no tiene una regla aprendida, el movimiento entra en **Finanzas › A revisar**. Al confirmarlo, la categoría queda recordada para ese comercio.
- **Duplicados:** cada aviso tiene un `source_ref` único, así que reprocesar un email no lo duplica.

## 1. Base de datos

Ejecutar `supabase/schema.sql` en **Supabase › SQL Editor** (crea todas las tablas de la app).

## 2. Variables en Vercel

En **Settings › Environment Variables**:

| Variable | Valor |
| --- | --- |
| `SUPABASE_URL` | la misma URL que `VITE_SUPABASE_URL` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase › Project Settings › API › `service_role` (secreta, nunca en el frontend) |
| `INGEST_TOKEN` | un string largo al azar (por ejemplo, la salida de `openssl rand -hex 32`) |
| `INGEST_USER_ID` | tu id de usuario (Supabase › Authentication › Users) |

Después de cargarlas, redeployar.

## 3. Apps Script en Gmail

1. Entrar a https://script.google.com con la cuenta de Gmail que recibe los avisos y crear un proyecto nuevo.
2. Pegar el contenido de `scripts/gmail-santander.gs`.
3. En **Configuración del proyecto › Propiedades del script**, agregar:
   - `INGEST_URL` = `https://<tu-app>.vercel.app/api/ingest-email`
   - `INGEST_TOKEN` = el mismo valor que en Vercel
   - `QUERY` (opcional) = búsqueda de Gmail. Por defecto es `from:(santander OR santanderrio)`. Si los avisos llegan reenviados desde otra casilla, usar `from:<esa casilla> santander`.
   - Para ver qué mails encuentra la búsqueda y quién los envía, ejecutar la función `diagnostico`.
4. Ejecutar `instalarTrigger` y aceptar los permisos.
5. Opcional: ejecutar `importarUltimosDias` para cargar los avisos de los últimos 30 días.

El registro de cada ejecución queda en **Ejecuciones** del proyecto de Apps Script.

## Carga manual

En **Finanzas › Importar email de Santander** podés pegar el texto de un aviso. Usa el mismo parser y la misma lógica que la carga automática.
