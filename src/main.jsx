import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { shop, gates } from './data.js'
import './style.css'

const Photo = ({ gate }) =>
  gate.photo ? <img className="photo" src={gate.photo} alt={gate.name} /> : <div className="photo bars" />

const Contact = ({ about }) => (
  <p className="contact">
    <a className="button" href={`https://wa.me/${shop.whatsapp}?text=${encodeURIComponent('Namaste, I want a price for ' + about)}`}>WhatsApp us</a>
    <a className="button plain" href={`tel:${shop.phone}`}>Call now</a>
  </p>
)

function QuoteForm({ design }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function send(e) {
    e.preventDefault()
    const form = e.target
    setBusy(true)
    try {
      const res = await fetch('/api/quote', { method: 'POST', body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), design }) })
      const data = await res.json()
      setMessage(res.ok ? 'Request sent. We will call you.' : data.error)
      if (res.ok) form.reset()
    } catch {
      setMessage('Could not send. Please call us instead.')
    }
    setBusy(false)
  }
  return (
    <form onSubmit={send}>
      <h2>Ask for a price</h2>
      <label>Name<input name="name" required /></label>
      <label>Phone<input name="phone" type="tel" required /></label>
      <label>Height (feet)<input name="height" inputMode="decimal" /></label>
      <label>Width (feet)<input name="width" inputMode="decimal" /></label>
      <label>Village or city<input name="location" /></label>
      <input name="website" className="trap" tabIndex="-1" autoComplete="off" />
      <button className="button" disabled={busy}>Send request</button>
      <p role="status">{message}</p>
    </form>
  )
}

function Catalog() {
  const [type, setType] = useState('All')
  const types = ['All', ...new Set(gates.map((g) => g.type))]
  return (
    <>
      <h1>Iron gates made to your size</h1>
      <Contact about="a gate" />
      <div className="filters">
        {types.map((t) => <button key={t} aria-pressed={t === type} onClick={() => setType(t)}>{t}</button>)}
      </div>
      <div className="grid">
        {gates.filter((g) => type === 'All' || g.type === type).map((g) => (
          <a key={g.id} className="card" href={`#gate/${g.id}`}>
            <Photo gate={g} />
            <h2>{g.name}</h2>
            <span>{g.price}</span>
          </a>
        ))}
      </div>
    </>
  )
}

function Admin() {
  const [password, setPassword] = useState('')
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const call = (path, options = {}) => fetch('/api/admin/' + path, { ...options, headers: { 'x-password': password } })
  async function load(e) {
    e?.preventDefault()
    try {
      const res = await call('enquiries')
      const data = await res.json()
      res.ok ? (setRows(data), setError('')) : setError(data.error)
    } catch {
      setError('Could not load enquiries. Check that the database is set up.')
    }
  }
  async function setStatus(id, status) {
    await call('enquiries/' + id, { method: 'POST', body: JSON.stringify({ status }) })
    load()
  }
  if (!rows)
    return (
      <form onSubmit={load}>
        <h1>Enquiries</h1>
        <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <button className="button">Open</button>
        <p role="alert">{error}</p>
      </form>
    )
  return (
    <>
      <h1>Enquiries</h1>
      <p role="alert">{error}</p>
      {rows.length === 0 && <p>No enquiries yet.</p>}
      {rows.map((r) => (
        <article key={r.id}>
          <h2>{r.name}</h2>
          <p><a href={`tel:${r.phone}`}>{r.phone}</a></p>
          <p>{r.design}, height {r.height || '?'} ft, width {r.width || '?'} ft, {r.location}</p>
          <select value={r.status} onChange={(e) => setStatus(r.id, e.target.value)}>
            <option value="new">New</option>
            <option value="contacted">Contacted</option>
            <option value="ordered">Ordered</option>
          </select>
        </article>
      ))}
    </>
  )
}

function App() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const change = () => { setHash(location.hash); scrollTo(0, 0) }
    addEventListener('hashchange', change)
    return () => removeEventListener('hashchange', change)
  }, [])
  const gate = gates.find((g) => hash === `#gate/${g.id}`)
  return (
    <>
      <header><a href="#">{shop.name}</a></header>
      <main>
        {hash === '#admin' ? <Admin /> : gate ? (
          <>
            <h1>{gate.name}</h1>
            <Photo gate={gate} />
            <p>{gate.price}</p>
            <Contact about={gate.name} />
            <QuoteForm key={gate.id} design={gate.name} />
          </>
        ) : <Catalog />}
      </main>
      <footer>{shop.address}</footer>
    </>
  )
}

createRoot(document.getElementById('root')).render(<App />)
