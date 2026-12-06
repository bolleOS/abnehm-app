import { useEffect, useRef, type CSSProperties } from 'react'
import { contours } from 'd3-contour'
import { createNoise3D } from 'simplex-noise'

/** Fließende, unscharfe Farbfelder (Wrapped-Look). */
export function Aura({ colors, dim, style }: { colors?: [string, string, string]; dim?: boolean; style?: CSSProperties }) {
  const vars = colors ? ({ '--a1': colors[0], '--a2': colors[1], '--a3': colors[2] } as CSSProperties) : {}
  return (
    <div className={`aura ${dim ? 'dim' : ''}`} style={{ ...vars, ...style }} aria-hidden>
      <i /><i /><i />
    </div>
  )
}

/** kleiner, deterministischer Zufallsgenerator, damit jede Karte ihre eigene „Landschaft“ hat */
function mulberry(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const N = 36 // Rastergröße

function buildPaths(noise: ReturnType<typeof createNoise3D>, z: number, levels: number, scale: number) {
  const values = new Float64Array(N * N)
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const v = noise(x * scale, y * scale, z) + 0.5 * noise(x * scale * 2.1, y * scale * 2.1, z * 1.3)
      values[y * N + x] = v
    }
  }
  const thresholds = Array.from({ length: levels }, (_, i) => -1.3 + (2.6 * (i + 1)) / (levels + 1))
  const polys = contours().size([N, N]).thresholds(thresholds)(Array.from(values))
  return polys.map((p) =>
    p.coordinates
      .map((poly) => poly.map((ring) => 'M' + ring.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join('L') + 'Z').join(''))
      .join(''),
  )
}

/**
 * Topografische Höhenlinien, auf ein Canvas gezeichnet.
 * `live` lässt die Landschaft fließen (nur für große Momente wie den Wochen-Rückblick),
 * sonst ist sie statisch und treibt nur sanft per GPU-Transform. `energy` (0–1) macht sie unruhiger.
 */
export function Topo({ seed = 7, levels = 9, live = false, energy = 0.3, opacity = 0.22, color = '255,255,255', style }: {
  seed?: number
  levels?: number
  live?: boolean
  energy?: number
  opacity?: number
  color?: string
  style?: CSSProperties
}) {
  const ref = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const el = ref.current
    const cv = canvas.current
    if (!el || !cv) return
    const noise = createNoise3D(mulberry(seed))
    const scale = 0.055 + energy * 0.03
    const ctx = cv.getContext('2d')!
    let w = 0
    let h = 0
    let z = 0
    const resize = () => {
      const dpr = live ? 1.25 : Math.min(2, window.devicePixelRatio || 1)
      w = el.clientWidth
      h = el.clientHeight
      cv.width = Math.round(w * dpr)
      cv.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    const draw = (z: number) => {
      if (!w || !h) return
      const paths = buildPaths(noise, z, levels, scale)
      // „slice“: Raster auf die längere Seite skalieren
      const k = Math.max(w, h) / (N - 2)
      const ox = (w - (N - 2) * k) / 2 - k
      const oy = (h - (N - 2) * k) / 2 - k
      ctx.clearRect(0, 0, w, h)
      ctx.save()
      ctx.translate(ox, oy)
      ctx.scale(k, k)
      ctx.lineWidth = 1 / k
      paths.forEach((d, i) => {
        ctx.strokeStyle = `rgba(${color},${opacity * (0.45 + (0.55 * i) / paths.length)})`
        ctx.stroke(new Path2D(d))
      })
      ctx.restore()
    }
    resize()
    draw(0)
    const ro = new ResizeObserver(() => { resize(); draw(z) })
    ro.observe(el)

    let raf = 0
    let last = 0
    let visible = true
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting })
    io.observe(el)
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (live && !reduce) {
      const speed = 0.0009 + energy * 0.0025
      const tick = (t: number) => {
        raf = requestAnimationFrame(tick)
        if (!visible || document.hidden || t - last < 66) return
        z += (speed * (last ? Math.min(t - last, 200) : 66)) / 16
        last = t
        draw(z)
      }
      raf = requestAnimationFrame(tick)
    }
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
    }
  }, [seed, levels, live, energy, opacity, color])

  return (
    <div className={`topo ${live ? '' : 'drift'}`} ref={ref} style={style} aria-hidden>
      <canvas ref={canvas} />
    </div>
  )
}
