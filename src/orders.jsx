import { useState } from 'react'
import { api, Picture, priceText, rupees, whatsappUrl } from './lib.jsx'

export const STATUS = {
  new: 'Order received',
  confirmed: 'Confirmed',
  making: 'Being made',
  ready: 'Ready',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

export const size = (l) => (l.height || l.width ? `${l.height || '?'} ft high × ${l.width || '?'} ft wide` : 'Size to be measured')

export function Cart({ products, cart, setCart }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState('')
  const lines = cart.map((l, index) => ({ ...l, index, product: products.find((p) => p.id === l.id) }))
  const available = lines.filter((l) => l.product)
  const total = available.every((l) => l.product.price) ? available.reduce((s, l) => s + l.product.price * l.qty, 0) : null
  const remove = (index) => setCart(cart.filter((_, i) => i !== index))
  const setQty = (index, qty) => setCart(cart.map((l, i) => (i === index ? { ...l, qty } : l)))

  async function order(e) {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const body = { ...Object.fromEntries(new FormData(e.target)), items: cart }
      const result = await api('orders', { method: 'POST', body })
      setCode(result.code)
      setCart([])
    } catch (err) {
      setMessage(err.message)
    }
    setBusy(false)
  }

  if (code)
    return (
      <>
        <h1>Order placed</h1>
        <p>Your order number is <strong className="code">{code}</strong>. Save it to track your order.</p>
        <p>We will call you to confirm the size and price. You pay the shop directly, by cash or UPI.</p>
        <div className="actions">
          <a className="button" href={whatsappUrl('Namaste, I placed order ' + code)}>Send on WhatsApp</a>
          <a className="button plain" href="#track">Track order</a>
        </div>
      </>
    )

  if (!cart.length) return <><h1>Your cart is empty</h1><p><a href="#">Choose a gate</a></p></>

  return (
    <>
      <h1>Your cart</h1>
      <div className="product">
        <div>
          {lines.map((l) => (
            <article key={l.index} className="line">
              {l.product ? (
                <>
                  <Picture product={l.product} />
                  <div>
                    <h3>{l.product.name}</h3>
                    <p>{size(l)}<br />{priceText(l.product.price)}</p>
                    <label className="qty">Quantity
                      <select value={l.qty} onChange={(e) => setQty(l.index, Number(e.target.value))}>
                        {Array.from({ length: 50 }, (_, i) => <option key={i}>{i + 1}</option>)}
                      </select>
                    </label>
                  </div>
                </>
              ) : (
                <p>This gate is no longer available.</p>
              )}
              <button className="link" onClick={() => remove(l.index)}>Remove</button>
            </article>
          ))}
          <p className="price">{total ? 'Estimated total ' + rupees(total) : 'We will tell you the total'}</p>
          <p>The final price depends on size and material. We confirm it before making your gate.</p>
        </div>
        <form onSubmit={order}>
          <h2>Your details</h2>
          <label>Name<input name="name" autoComplete="name" required maxLength="100" /></label>
          <label>Phone<input name="phone" type="tel" autoComplete="tel" required /></label>
          <label>Delivery address<textarea name="address" rows="3" autoComplete="street-address" required maxLength="300" /></label>
          <label>Anything else? (optional)<textarea name="note" rows="2" maxLength="300" /></label>
          <input name="website" className="trap" tabIndex="-1" autoComplete="off" />
          <button className="button" disabled={busy || available.length !== lines.length}>Place order</button>
          <p>No payment now.</p>
          <p role="alert">{message}</p>
        </form>
      </div>
    </>
  )
}

export function Track() {
  const [order, setOrder] = useState(null)
  const [message, setMessage] = useState('')
  async function find(e) {
    e.preventDefault()
    setOrder(null)
    setMessage('')
    try {
      setOrder(await api('track', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }))
    } catch (err) {
      setMessage(err.message)
    }
  }
  const steps = Object.keys(STATUS).slice(0, -1)
  return (
    <>
      <h1>Track your order</h1>
      <form onSubmit={find}>
        <label>Order number<input name="code" required autoCapitalize="characters" /></label>
        <label>Phone used for the order<input name="phone" type="tel" required /></label>
        <button className="button">Check status</button>
        <p role="alert">{message}</p>
      </form>
      {order && (
        <section>
          <h2>Order {order.code}: {STATUS[order.status]}</h2>
          {order.status !== 'cancelled' && (
            <ol className="steps">
              {steps.map((s, i) => <li key={s} className={i <= steps.indexOf(order.status) ? 'done' : ''}>{STATUS[s]}</li>)}
            </ol>
          )}
          {order.items.map((l, i) => <p key={i}>{l.qty} × {l.name}, {size(l)}</p>)}
          <p className="price">{order.total ? 'Total ' + rupees(order.total) : 'Price to be confirmed'}</p>
        </section>
      )}
    </>
  )
}
