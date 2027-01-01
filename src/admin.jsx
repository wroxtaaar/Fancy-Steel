import { useState } from 'react'
import { api, photoUrl, priceText, rupees, whatsappUrl } from './lib.jsx'
import { size, STATUS } from './orders.jsx'

// Phone photos are several MB, so shrink them in the browser before upload.
async function shrink(file) {
  const image = await createImageBitmap(file)
  for (const [max, quality] of [[1200, 0.8], [1000, 0.7], [800, 0.6]]) {
    const scale = Math.min(1, max / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.width * scale)
    canvas.height = Math.round(image.height * scale)
    const context = canvas.getContext('2d')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', quality))
    if (blob.size < 390_000) return blob
  }
  throw new Error('This photo is too large. Try another one.')
}

const customer = (phone) => 'https://wa.me/' + (phone.length === 10 ? '91' : '') + phone.replace('+', '')

const Phone = ({ phone }) => (
  <p><a href={`tel:${phone}`}>{phone}</a> · <a href={customer(phone)}>WhatsApp</a></p>
)

function Order({ order, act }) {
  const [status, setStatus] = useState(order.status)
  const [total, setTotal] = useState(order.total ?? '')
  return (
    <article>
      <h3>{order.code}: {order.name}</h3>
      <Phone phone={order.phone} />
      <p>{order.address}</p>
      {order.items.map((l, i) => <p key={i}>{l.qty} × {l.name}, {size(l)}{l.price ? ', from ' + rupees(l.price) : ''}</p>)}
      {order.note && <p>Note: {order.note}</p>}
      <form onSubmit={(e) => { e.preventDefault(); act('orders/' + order.id, { method: 'POST', body: { status, total } }) }}>
        <div className="pair">
          <label>Status
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              {Object.entries(STATUS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </label>
          <label>Final price (₹)<input type="number" min="0" value={total} onChange={(e) => setTotal(e.target.value)} /></label>
        </div>
        <button className="button plain">Save order</button>
      </form>
    </article>
  )
}

function GateForm({ gate, act, working }) {
  async function save(e) {
    e.preventDefault()
    const form = e.target
    const body = { ...Object.fromEntries(new FormData(form)), visible: form.visible.checked }
    const saved = await act(gate ? 'products/' + gate.id : 'products', { method: gate ? 'PUT' : 'POST', body })
    if (saved && !gate) form.reset()
  }
  async function upload(e) {
    const input = e.target
    for (const file of input.files) {
      const ok = await act(`products/${gate.id}/photos`, async () => ({ method: 'POST', body: await shrink(file) }))
      if (!ok) break
    }
    input.value = ''
  }
  return (
    <>
      <form onSubmit={save}>
        <label>Gate name<input name="name" defaultValue={gate?.name} required maxLength="100" /></label>
        <label>Type (such as Main gate, Sliding, Grill)<input name="type" defaultValue={gate?.type} required maxLength="40" /></label>
        <label>Starting price in ₹ (leave empty for "on request")<input name="price" type="number" min="1" defaultValue={gate?.price ?? ''} /></label>
        <label>Description<textarea name="description" rows="3" defaultValue={gate?.description} maxLength="1000" /></label>
        <label className="check"><input name="visible" type="checkbox" defaultChecked={gate ? gate.visible : true} />Show on website</label>
        <button className="button" disabled={working}>{gate ? 'Save gate' : 'Add gate'}</button>
      </form>
      {gate && (
        <>
          <div className="thumbs">
            {gate.photos.map((id) => (
              <figure key={id}>
                <img src={photoUrl(id)} alt="" />
                <button className="link" onClick={() => confirm('Delete this photo?') && act('photos/' + id, { method: 'DELETE' })}>Delete</button>
              </figure>
            ))}
          </div>
          {gate.photos.length < 4 && (
            <label>Add photos (up to 4)<input type="file" accept="image/*" multiple disabled={working} onChange={upload} /></label>
          )}
          <button className="link" onClick={() => confirm(`Delete ${gate.name}?`) && act('products/' + gate.id, { method: 'DELETE' })}>Delete this gate</button>
        </>
      )}
    </>
  )
}

export function Admin() {
  const [password, setPassword] = useState('')
  const [data, setData] = useState(null)
  const [tab, setTab] = useState('Orders')
  const [message, setMessage] = useState('')
  const [working, setWorking] = useState(false)
  const headers = { 'x-password': password }
  const load = async () => setData(await api('admin/data', { headers }))

  // options can be a function when the body takes time to prepare.
  async function act(path, options) {
    setWorking(true)
    setMessage('')
    let ok = false
    try {
      const ready = typeof options === 'function' ? await options() : options
      await api('admin/' + path, { ...ready, headers })
      ok = true
      await load()
      setMessage('Saved.')
    } catch (err) {
      setMessage(err.message)
    }
    setWorking(false)
    return ok
  }

  async function open(e) {
    e.preventDefault()
    try {
      await load()
      setMessage('')
    } catch (err) {
      setMessage(err.message)
    }
  }

  if (!data)
    return (
      <form onSubmit={open}>
        <h1>Shop admin</h1>
        <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <button className="button">Open</button>
        <p role="alert">{message}</p>
      </form>
    )

  return (
    <>
      <h1>Shop admin</h1>
      <div className="filters">
        {['Orders', 'Enquiries', 'Gates'].map((t) => <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>{t}</button>)}
        <button onClick={() => load().then(() => setMessage('Updated.'), (e) => setMessage(e.message))}>Refresh</button>
      </div>
      <p className="toast" role="status">{message}</p>

      {tab === 'Orders' && (data.orders.length ? data.orders.map((o) => <Order key={o.id} order={o} act={act} />) : <p>No orders yet.</p>)}

      {tab === 'Enquiries' && (data.enquiries.length ? data.enquiries.map((r) => (
        <article key={r.id}>
          <h3>{r.name}</h3>
          <Phone phone={r.phone} />
          <p>{r.design}, height {r.height || '?'} ft, width {r.width || '?'} ft, {r.location}</p>
          <label className="qty">Status
            <select value={r.status} onChange={(e) => act('enquiries/' + r.id, { method: 'POST', body: { status: e.target.value } })}>
              <option value="new">New</option>
              <option value="contacted">Contacted</option>
              <option value="ordered">Ordered</option>
            </select>
          </label>
        </article>
      )) : <p>No enquiries yet.</p>)}

      {tab === 'Gates' && (
        <>
          <details>
            <summary>Add a new gate</summary>
            <GateForm act={act} working={working} />
            <p>After adding it, open it below to add photos.</p>
          </details>
          {data.products.map((p) => (
            <details key={p.id}>
              <summary>{p.name} · {priceText(p.price)}{p.visible ? '' : ' (hidden)'}</summary>
              <GateForm gate={p} act={act} working={working} />
            </details>
          ))}
        </>
      )}
    </>
  )
}
