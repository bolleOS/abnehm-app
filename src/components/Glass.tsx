import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'

/**
 * Echtes „Liquid Glass“ – nur für die Navigation: Was hinter der Leiste liegt, wird am
 * Rand wie durch eine dicke Glaslinse gebrochen. Dafür erzeugen wir pro Element eine
 * Verschiebungs-Karte (Displacement Map) aus dem Abstand zum abgerundeten Rand und hängen
 * sie als SVG-Filter an `backdrop-filter`. Das kann nur Chromium (Android-WebView, Chrome);
 * andere Browser bekommen automatisch das normale, dichte Milchglas aus dem CSS.
 */

const supportsRefraction = (() => {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  return /Chrome\/|Chromium\//.test(ua) && !/Edg\//.test(ua) ? true : /Android/.test(ua) && /wv\)/.test(ua)
})()

let defs: SVGDefsElement | null = null
function getDefs() {
  if (defs) return defs
  const NS = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('width', '0')
  svg.setAttribute('height', '0')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.position = 'absolute'
  defs = document.createElementNS(NS, 'defs')
  svg.appendChild(defs)
  document.body.appendChild(svg)
  return defs
}

/** Verschiebungs-Karte für ein abgerundetes Rechteck (R = x, G = y, 128 = keine Verschiebung) */
function displacementMap(w: number, h: number, r: number, bezel: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(w, h)
  const d = img.data
  const hw = w / 2
  const hh = h / 2
  const rr = Math.min(r, hw, hh)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - hw
      const py = y + 0.5 - hh
      const qx = Math.abs(px) - (hw - rr)
      const qy = Math.abs(py) - (hh - rr)
      let nx = 0
      let ny = 0
      let depth: number
      if (qx > 0 && qy > 0) {
        const len = Math.hypot(qx, qy)
        depth = rr - len
        nx = (qx / (len || 1)) * Math.sign(px)
        ny = (qy / (len || 1)) * Math.sign(py)
      } else if (qx > qy) {
        depth = rr - qx
        nx = Math.sign(px)
      } else {
        depth = rr - qy
        ny = Math.sign(py)
      }
      let mag = 0
      if (depth > 0 && depth < bezel) {
        const t = 1 - depth / bezel
        mag = t * t * (3 - 2 * t) // weiche, konvexe Kante
      }
      const o = (y * w + x) * 4
      // nach außen abtasten: Inhalt wird am Rand nach innen „gezogen“ – wie eine Linse
      d[o] = 128 + nx * mag * 127
      d[o + 1] = 128 + ny * mag * 127
      d[o + 2] = 128
      d[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return c.toDataURL()
}

/**
 * Liefert `backdrop-filter` mit Lichtbrechung für das Element in `ref`.
 * radius = Eckenradius in px, bezel = Breite der brechenden Kante, strength = Stärke.
 */
export function useLiquidGlass(ref: RefObject<HTMLElement | null>, { radius = 999, bezel = 16, strength = 32, blur = 8 } = {}): CSSProperties {
  const id = 'lg' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const [size, setSize] = useState<[number, number] | null>(null)
  const filterRef = useRef<SVGFilterElement | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !supportsRefraction) return
    const ro = new ResizeObserver(() => {
      const w = Math.round(el.offsetWidth)
      const h = Math.round(el.offsetHeight)
      setSize((s) => (s && s[0] === w && s[1] === h ? s : [w, h]))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])

  useEffect(() => {
    if (!size || !size[0] || !size[1]) return
    const [w, h] = size
    const NS = 'http://www.w3.org/2000/svg'
    const f = filterRef.current ?? document.createElementNS(NS, 'filter')
    if (!filterRef.current) {
      f.setAttribute('id', id)
      f.setAttribute('color-interpolation-filters', 'sRGB')
      getDefs().appendChild(f)
      filterRef.current = f
    }
    f.setAttribute('x', '0')
    f.setAttribute('y', '0')
    f.setAttribute('width', String(w))
    f.setAttribute('height', String(h))
    f.setAttribute('filterUnits', 'userSpaceOnUse')
    const map = displacementMap(w, h, Math.min(radius, h / 2, w / 2), Math.min(bezel, h / 2, w / 2))
    f.innerHTML = `
      <feImage href="${map}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>
      <feDisplacementMap in="SourceGraphic" in2="map" scale="${strength}" xChannelSelector="R" yChannelSelector="G"/>`
  }, [size, id, radius, bezel, strength])

  useEffect(() => () => { filterRef.current?.remove(); filterRef.current = null }, [])

  if (!supportsRefraction || !size) return {}
  const v = `blur(${blur}px) url(#${id}) saturate(1.6) brightness(1.04)`
  return { backdropFilter: v, WebkitBackdropFilter: v }
}
