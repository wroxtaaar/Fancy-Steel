import { useEffect, useState } from 'react'
import { shop } from './data.js'

export async function api(path, { body, headers, ...options } = {}) {
  const raw = body instanceof Blob
  const res = await fetch('/api/' + path, {
    ...options,
    headers,
    body: body && !raw ? JSON.stringify(body) : body,
  }).catch(() => null)
  const data = await res?.json().catch(() => null)
  if (!res?.ok || !data) throw new Error(data?.error ?? 'Could not connect. Try again, or call us.')
  return data
}

export const rupees = (n) => '₹' + n.toLocaleString('en-IN')
export const priceText = (p) => (p ? 'From ' + rupees(p) : 'Price on request')
export const photoUrl = (id) => '/api/photos/' + id
export const whatsappUrl = (text) => `https://wa.me/${shop.whatsapp}?text=${encodeURIComponent(text)}`

// Cart is kept in this browser only.
const KEY = 'cart'
const read = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}
export function useCart() {
  const [cart, setCart] = useState(read)
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(cart))
    } catch {}
  }, [cart])
  return [cart, setCart]
}

const bars = (from, to, step, top, bottom) => {
  const lines = []
  for (let x = from; x <= to; x += step) lines.push(`M${x} ${top(x)}V${bottom}`)
  return lines.join('')
}

// Line drawing shown until a gate has a photo.
export function Drawing({ type = '' }) {
  const t = type.toLowerCase()
  const arch = (x) => 70 - 34 * Math.sin((Math.PI * (x - 40)) / 240)
  let d
  if (t.includes('grill'))
    d = 'M60 45H260V195H60Z' + bars(85, 235, 25, () => 45, 195) + 'M60 95H260M60 145H260'
  else if (t.includes('slid'))
    d = 'M40 55H270V190H40Z' + bars(58, 252, 18, () => 55, 190) + 'M40 165H270M20 205H300M80 197a8 8 0 1 0 .1 0M230 197a8 8 0 1 0 .1 0'
  else if (t.includes('door'))
    d = 'M100 205V70Q160 25 220 70V205M100 205H220' + bars(120, 200, 20, (x) => 70 - 22 * Math.sin((Math.PI * (x - 100)) / 120), 205) + 'M100 140H220'
  else
    d = `M40 70Q160 2 280 70M40 205V55M160 205V36M280 205V55M40 185H280M40 95H280${bars(60, 260, 20, arch, 205)}`
  return (
    <svg className="drawing" viewBox="0 0 320 240" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

export const Picture = ({ product }) =>
  product.photos?.length ? (
    <img className="picture" src={photoUrl(product.photos[0])} alt={product.name} loading="lazy" />
  ) : (
    <div className="picture"><Drawing type={product.type} /></div>
  )
