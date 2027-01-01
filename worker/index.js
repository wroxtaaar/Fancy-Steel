import { Hono } from 'hono'
import schema from '../schema.sql'

const app = new Hono()
const clean = (v, max = 100) => String(v ?? '').trim().slice(0, max)
const cleanPhone = (v) => clean(v).replace(/[\s-]/g, '')
const validPhone = (v) => /^\+?\d{10,13}$/.test(v)
const json = async (c) => (await c.req.json().catch(() => null)) ?? {}
const idOf = (c) => Number(c.req.param('id')) || 0
const money = (v) => {
  const n = Math.round(Number(v))
  return n > 0 && n <= 100_000_000 ? n : null
}
const ORDER_STATUSES = ['new', 'confirmed', 'making', 'ready', 'delivered', 'cancelled']
const MAX_PHOTO = 400_000
const MAX_PHOTOS = 4

// Creates any missing tables, so updates need no manual database steps.
let ready
const setup = (db) =>
  db.batch(
    schema.replace(/^--.*$/gm, '').split(';').map((s) => s.trim()).filter(Boolean).map((s) => db.prepare(s)),
  )

app.use('/api/*', async (c, next) => {
  ready ??= setup(c.env.DB).catch((e) => {
    ready = undefined
    throw e
  })
  await ready
  await next()
  c.header('x-content-type-options', 'nosniff')
})

// Per visitor IP. Limits are set in wrangler.jsonc.
const limit = (binding, scope, message) => async (c, next) => {
  const key = scope + (c.req.header('cf-connecting-ip') ?? 'unknown')
  const { success } = await c.env[binding].limit({ key })
  if (!success) return c.json({ error: message }, 429)
  await next()
}
const busy = 'Too many requests. Wait a minute, or call us.'
app.use('/api/quote', limit('QUOTE_LIMIT', 'quote:', busy))
app.use('/api/orders', limit('QUOTE_LIMIT', 'order:', busy))
app.use('/api/track', limit('QUOTE_LIMIT', 'track:', busy))
app.use('/api/admin/*', limit('ADMIN_LIMIT', 'admin:', 'Too many tries. Wait a minute and try again.'))

const listProducts = async (db, all) => {
  const [products, photos] = await db.batch([
    db.prepare(`SELECT * FROM products ${all ? '' : 'WHERE visible = 1'} ORDER BY id DESC`),
    db.prepare('SELECT id, product_id FROM photos ORDER BY id'),
  ])
  return products.results.map((p) => ({
    ...p,
    photos: photos.results.filter((f) => f.product_id === p.id).map((f) => f.id),
  }))
}

app.get('/api/products', async (c) => c.json(await listProducts(c.env.DB)))

app.get('/api/photos/:id', async (c) => {
  const row = await c.env.DB.prepare('SELECT data FROM photos WHERE id = ?').bind(idOf(c)).first()
  if (!row) return c.notFound()
  return c.body(new Uint8Array(row.data), 200, {
    'content-type': 'image/jpeg',
    'cache-control': 'public, max-age=31536000, immutable', // ids are never reused
  })
})

app.post('/api/quote', async (c) => {
  const b = await json(c)
  if (b.website) return c.json({ ok: true }) // hidden field: only bots fill it
  const name = clean(b.name)
  const phone = cleanPhone(b.phone)
  if (!name || !validPhone(phone)) return c.json({ error: 'Enter your name and a valid phone number.' }, 400)
  await c.env.DB.prepare('INSERT INTO enquiries (name, phone, design, height, width, location) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(name, phone, clean(b.design), clean(b.height), clean(b.width), clean(b.location))
    .run()
  return c.json({ ok: true })
})

// Letters and digits that are hard to confuse when read out on a call.
const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32]).join('')

app.post('/api/orders', async (c) => {
  const b = await json(c)
  if (b.website) return c.json({ code: newCode() })
  const name = clean(b.name)
  const phone = cleanPhone(b.phone)
  const address = clean(b.address, 300)
  if (!name || !address || !validPhone(phone))
    return c.json({ error: 'Enter your name, address and a valid phone number.' }, 400)
  const lines = Array.isArray(b.items) ? b.items : []
  if (!lines.length || lines.length > 20) return c.json({ error: 'Your cart must have 1 to 20 items.' }, 400)

  // Names and prices come from the database, never from the browser.
  const products = new Map((await listProducts(c.env.DB)).map((p) => [p.id, p]))
  const items = []
  for (const line of lines) {
    const product = products.get(line?.id)
    if (!product) return c.json({ error: 'A gate in your cart is no longer available. Remove it and try again.' }, 400)
    const qty = Math.min(Math.max(Math.floor(Number(line.qty)) || 1, 1), 50)
    items.push({ id: product.id, name: product.name, price: product.price, qty, height: clean(line.height, 10), width: clean(line.width, 10) })
  }
  const total = items.every((i) => i.price) ? items.reduce((sum, i) => sum + i.price * i.qty, 0) : null
  const code = newCode()
  await c.env.DB.prepare('INSERT INTO orders (code, name, phone, address, note, items, total) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(code, name, phone, address, clean(b.note, 300), JSON.stringify(items), total)
    .run()
  return c.json({ code })
})

// Needs both the order number and the phone, and returns no address.
app.post('/api/track', async (c) => {
  const b = await json(c)
  const order = await c.env.DB.prepare('SELECT code, phone, items, total, status, created_at FROM orders WHERE code = ?')
    .bind(clean(b.code).toUpperCase())
    .first()
  const last10 = (v) => cleanPhone(v).slice(-10)
  if (!order || !validPhone(cleanPhone(b.phone)) || last10(order.phone) !== last10(b.phone))
    return c.json({ error: 'No order matches that number and phone.' }, 404)
  const { phone, items, ...rest } = order
  return c.json({ ...rest, items: JSON.parse(items) })
})

const hash = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))

app.use('/api/admin/*', async (c, next) => {
  const secret = c.env.ADMIN_PASSWORD
  const given = await hash(c.req.header('x-password') ?? '')
  const real = await hash(secret ?? '')
  if (!secret || !given.every((byte, i) => byte === real[i])) return c.json({ error: 'Wrong password.' }, 401)
  await next()
})

app.get('/api/admin/data', async (c) => {
  const db = c.env.DB
  const [orders, enquiries] = await db.batch([
    db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 200'),
    db.prepare('SELECT * FROM enquiries ORDER BY id DESC LIMIT 200'),
  ])
  return c.json({
    orders: orders.results.map((o) => ({ ...o, items: JSON.parse(o.items) })),
    enquiries: enquiries.results,
    products: await listProducts(db, true),
  })
})

app.post('/api/admin/enquiries/:id', async (c) => {
  const { status } = await json(c)
  if (!['new', 'contacted', 'ordered'].includes(status)) return c.json({ error: 'Unknown status.' }, 400)
  await c.env.DB.prepare('UPDATE enquiries SET status = ? WHERE id = ?').bind(status, idOf(c)).run()
  return c.json({ ok: true })
})

app.post('/api/admin/orders/:id', async (c) => {
  const b = await json(c)
  if (!ORDER_STATUSES.includes(b.status)) return c.json({ error: 'Unknown status.' }, 400)
  await c.env.DB.prepare('UPDATE orders SET status = ?, total = ? WHERE id = ?')
    .bind(b.status, money(b.total), idOf(c))
    .run()
  return c.json({ ok: true })
})

const productFields = (b) => [clean(b.name), clean(b.type, 40), money(b.price), clean(b.description, 1000), b.visible ? 1 : 0]

app.post('/api/admin/products', async (c) => {
  const fields = productFields(await json(c))
  if (!fields[0] || !fields[1]) return c.json({ error: 'Enter a name and a type.' }, 400)
  const row = await c.env.DB.prepare('INSERT INTO products (name, type, price, description, visible) VALUES (?, ?, ?, ?, ?) RETURNING id')
    .bind(...fields)
    .first()
  return c.json(row)
})

app.put('/api/admin/products/:id', async (c) => {
  const fields = productFields(await json(c))
  if (!fields[0] || !fields[1]) return c.json({ error: 'Enter a name and a type.' }, 400)
  await c.env.DB.prepare('UPDATE products SET name = ?, type = ?, price = ?, description = ?, visible = ? WHERE id = ?')
    .bind(...fields, idOf(c))
    .run()
  return c.json({ ok: true })
})

app.delete('/api/admin/products/:id', async (c) => {
  const db = c.env.DB
  await db.batch([
    db.prepare('DELETE FROM photos WHERE product_id = ?').bind(idOf(c)),
    db.prepare('DELETE FROM products WHERE id = ?').bind(idOf(c)),
  ])
  return c.json({ ok: true })
})

// Photos live in D1 (R2 asks for a payment card). The browser shrinks them first.
app.post('/api/admin/products/:id/photos', async (c) => {
  if (Number(c.req.header('content-length')) > MAX_PHOTO) return c.json({ error: 'Photo is too large.' }, 413)
  const data = await c.req.arrayBuffer()
  const head = new Uint8Array(data, 0, Math.min(3, data.byteLength))
  if (data.byteLength > MAX_PHOTO || head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff)
    return c.json({ error: 'Use a JPEG photo under 400 KB.' }, 400)
  const result = await c.env.DB.prepare(
    `INSERT INTO photos (product_id, data) SELECT id, ? FROM products WHERE id = ?
     AND (SELECT COUNT(*) FROM photos WHERE product_id = products.id) < ${MAX_PHOTOS}`,
  )
    .bind(data, idOf(c))
    .run()
  if (!result.meta.changes) return c.json({ error: `Each gate can have ${MAX_PHOTOS} photos.` }, 400)
  return c.json({ ok: true })
})

app.delete('/api/admin/photos/:id', async (c) => {
  await c.env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(idOf(c)).run()
  return c.json({ ok: true })
})

export default app
