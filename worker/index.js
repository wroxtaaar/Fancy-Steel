import { Hono } from 'hono'

const app = new Hono()
const clean = (v) => String(v ?? '').trim().slice(0, 100)

app.post('/api/quote', async (c) => {
  const b = (await c.req.json().catch(() => null)) ?? {}
  if (b.website) return c.json({ ok: true }) // hidden field: only bots fill it
  const name = clean(b.name)
  const phone = clean(b.phone).replace(/[\s-]/g, '')
  if (!name || !/^\+?\d{10,13}$/.test(phone)) return c.json({ error: 'Enter your name and a valid phone number.' }, 400)
  await c.env.DB.prepare('INSERT INTO enquiries (name, phone, design, height, width, location) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(name, phone, clean(b.design), clean(b.height), clean(b.width), clean(b.location))
    .run()
  return c.json({ ok: true })
})

const hash = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))

app.use('/api/admin/*', async (c, next) => {
  const secret = c.env.ADMIN_PASSWORD
  const given = await hash(c.req.header('x-password') ?? '')
  const real = await hash(secret ?? '')
  if (!secret || !given.every((byte, i) => byte === real[i])) return c.json({ error: 'Wrong password.' }, 401)
  await next()
})

app.get('/api/admin/enquiries', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM enquiries ORDER BY id DESC LIMIT 200').all()
  return c.json(results)
})

app.post('/api/admin/enquiries/:id', async (c) => {
  const { status } = (await c.req.json().catch(() => null)) ?? {}
  if (!['new', 'contacted', 'ordered'].includes(status)) return c.json({ error: 'Unknown status.' }, 400)
  await c.env.DB.prepare('UPDATE enquiries SET status = ? WHERE id = ?').bind(status, c.req.param('id')).run()
  return c.json({ ok: true })
})

export default app
