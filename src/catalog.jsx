import { useState } from 'react'
import { shop } from './data.js'
import { api, Drawing, photoUrl, Picture, priceText, whatsappUrl } from './lib.jsx'

const Contact = ({ about }) => (
  <div className="actions">
    <a className="button plain" href={whatsappUrl('Namaste, I want a price for ' + about)}>WhatsApp us</a>
    <a className="button plain" href={`tel:${shop.phone}`}>Call now</a>
  </div>
)

const Card = ({ gate }) => (
  <a className="card" href={`#gate/${gate.id}`}>
    <Picture product={gate} />
    <h3>{gate.name}</h3>
    <span>{priceText(gate.price)}</span>
  </a>
)

export function Catalog({ products }) {
  const [type, setType] = useState('All')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('new')
  const types = ['All', ...new Set(products.map((p) => p.type))]
  const words = search.trim().toLowerCase()
  let shown = products.filter(
    (p) => (type === 'All' || p.type === type) && `${p.name} ${p.type} ${p.description}`.toLowerCase().includes(words),
  )
  // Gates without a price go last in both price orders.
  if (sort !== 'new')
    shown = [...shown].sort((a, b) => (!a.price) - (!b.price) || (sort === 'low' ? a.price - b.price : b.price - a.price))

  return (
    <>
      <section className="hero">
        <div>
          <h1>Iron gates made to your size</h1>
          <p>Choose a design, tell us the height and width, and we make it for your home or shop. You pay us directly after we confirm the price.</p>
          <Contact about="a gate" />
        </div>
        <figure>
          <Drawing />
          <span className="dim across">your width</span>
          <span className="dim down">your height</span>
        </figure>
      </section>

      <h2>Our gates</h2>
      <div className="tools">
        <label>Search<input type="search" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        <label>Sort by
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="new">Newest</option>
            <option value="low">Price: low to high</option>
            <option value="high">Price: high to low</option>
          </select>
        </label>
      </div>
      <div className="filters">
        {types.map((t) => <button key={t} aria-pressed={t === type} onClick={() => setType(t)}>{t}</button>)}
      </div>
      {shown.length === 0 && <p>No gates match. Try another search, or send us a photo of the design you want on WhatsApp.</p>}
      <div className="grid">{shown.map((p) => <Card key={p.id} gate={p} />)}</div>
    </>
  )
}

function QuoteForm({ design }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function send(e) {
    e.preventDefault()
    const form = e.target
    setBusy(true)
    try {
      await api('quote', { method: 'POST', body: { ...Object.fromEntries(new FormData(form)), design } })
      setMessage('Request sent. We will call you.')
      form.reset()
    } catch (err) {
      setMessage(err.message)
    }
    setBusy(false)
  }
  return (
    <details>
      <summary>Not ready to order? Ask for a price</summary>
      <form onSubmit={send}>
        <label>Name<input name="name" required /></label>
        <label>Phone<input name="phone" type="tel" required /></label>
        <div className="pair">
          <label>Height (feet)<input name="height" inputMode="decimal" /></label>
          <label>Width (feet)<input name="width" inputMode="decimal" /></label>
        </div>
        <label>Village or city<input name="location" /></label>
        <input name="website" className="trap" tabIndex="-1" autoComplete="off" />
        <button className="button" disabled={busy}>Send request</button>
        <p role="status">{message}</p>
      </form>
    </details>
  )
}

export function GatePage({ gate, setCart }) {
  const [photo, setPhoto] = useState(gate.photos[0])
  const [added, setAdded] = useState(false)
  function add(e) {
    e.preventDefault()
    const { height, width, qty } = Object.fromEntries(new FormData(e.target))
    const line = { id: gate.id, height, width, qty: Math.min(Math.max(Math.floor(qty) || 1, 1), 50) }
    setCart((cart) => {
      const same = cart.findIndex((l) => l.id === line.id && l.height === height && l.width === width)
      if (same < 0) return [...cart, line]
      return cart.map((l, i) => (i === same ? { ...l, qty: Math.min(l.qty + line.qty, 50) } : l))
    })
    setAdded(true)
  }
  return (
    <>
      <p><a href="#">All gates</a></p>
      <div className="product">
        <div>
          {photo ? <img className="picture" src={photoUrl(photo)} alt={gate.name} /> : <Picture product={gate} />}
          {gate.photos.length > 1 && (
            <div className="thumbs">
              {gate.photos.map((id, i) => (
                <button key={id} aria-label={'Photo ' + (i + 1)} aria-pressed={id === photo} onClick={() => setPhoto(id)}>
                  <img src={photoUrl(id)} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div>
          <h1>{gate.name}</h1>
          <p className="price">{priceText(gate.price)}</p>
          <p>{gate.type}</p>
          {gate.description && <p className="description">{gate.description}</p>}
          <form onSubmit={add} onChange={() => setAdded(false)}>
            <div className="pair">
              <label>Height (feet)<input name="height" inputMode="decimal" maxLength="10" /></label>
              <label>Width (feet)<input name="width" inputMode="decimal" maxLength="10" /></label>
            </div>
            <label>Quantity<input name="qty" type="number" min="1" max="50" defaultValue="1" /></label>
            <button className="button">Add to cart</button>
            <p role="status">{added && <>Added. <a href="#cart">Go to cart</a></>}</p>
          </form>
          <Contact about={gate.name} />
          <QuoteForm design={gate.name} />
        </div>
      </div>
    </>
  )
}
