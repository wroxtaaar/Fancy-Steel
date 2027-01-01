import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { shop } from './data.js'
import { api, useCart } from './lib.jsx'
import { Catalog, GatePage } from './catalog.jsx'
import { Cart, Track } from './orders.jsx'
import { Admin } from './admin.jsx'
import './style.css'

function App() {
  const [hash, setHash] = useState(location.hash)
  const [products, setProducts] = useState(null)
  const [error, setError] = useState('')
  const [cart, setCart] = useCart()

  const load = () => api('products').then((p) => (setProducts(p), setError('')), (e) => setError(e.message))
  useEffect(() => {
    load()
    const change = () => {
      setHash(location.hash)
      scrollTo(0, 0)
      if (location.hash !== '#admin') load()
    }
    addEventListener('hashchange', change)
    return () => removeEventListener('hashchange', change)
  }, [])

  const count = cart.reduce((sum, line) => sum + line.qty, 0)
  const gate = products?.find((p) => hash === `#gate/${p.id}`)

  let page
  if (hash === '#admin') page = <Admin />
  else if (hash === '#track') page = <Track />
  else if (error) page = <p role="alert">{error}</p>
  else if (!products) page = <p>Loading gates…</p>
  else if (hash === '#cart') page = <Cart products={products} cart={cart} setCart={setCart} />
  else if (gate) page = <GatePage key={gate.id} gate={gate} setCart={setCart} />
  else if (hash.startsWith('#gate/')) page = <p>This gate is no longer listed. <a href="#">See all gates</a></p>
  else page = <Catalog products={products} />

  return (
    <>
      <header>
        <a className="brand" href="#">{shop.name}</a>
        <nav>
          <a href="#track">Track order</a>
          <a href="#cart">Cart{count > 0 && <b>{count}</b>}</a>
        </nav>
      </header>
      <main>{page}</main>
      <footer>
        <strong>{shop.name}</strong>
        <span>{shop.address}</span>
        <a href={`tel:${shop.phone}`}>{shop.phone}</a>
      </footer>
    </>
  )
}

createRoot(document.getElementById('root')).render(<App />)
