import { useEffect, useRef, type CSSProperties } from 'react'
import { createNoise3D } from 'simplex-noise'

/**
 * „Thermal“-Bänder im Stil von Wrapped 2026: schillernde Wärmebild-Ringe
 * (Moos → Koralle → Flieder → Periwinkle → Eisblau → Weiß), die von den Rändern
 * in eine dunkle Mitte laufen. Gerendert in niedriger Auflösung auf ein Canvas
 * und weich hochskaliert – das wirkt unscharf-flüssig und kostet fast nichts.
 */

type Stop = [number, number, number, number, number] // t, r, g, b, a

const PALETTES: Record<string, Stop[]> = {
  classic: [
    [0.0, 20, 20, 20, 0],
    [0.36, 40, 60, 25, 0],
    [0.43, 78, 112, 42, 0.7],
    [0.5, 255, 104, 84, 1],
    [0.56, 236, 92, 160, 1],
    [0.62, 176, 136, 255, 1],
    [0.69, 104, 124, 255, 1],
    [0.77, 126, 236, 242, 1],
    [0.86, 222, 250, 255, 1],
    [1.0, 255, 255, 255, 1],
  ],
  violet: [
    [0.0, 20, 20, 20, 0],
    [0.36, 40, 30, 80, 0],
    [0.44, 74, 52, 170, 0.75],
    [0.52, 124, 92, 255, 1],
    [0.6, 196, 120, 255, 1],
    [0.67, 255, 120, 150, 1],
    [0.75, 150, 170, 255, 1],
    [0.84, 170, 240, 255, 1],
    [1.0, 255, 255, 255, 1],
  ],
  lime: [
    [0.0, 20, 20, 20, 0],
    [0.36, 40, 60, 25, 0],
    [0.44, 70, 110, 30, 0.75],
    [0.52, 170, 230, 80, 1],
    [0.6, 206, 245, 100, 1],
    [0.67, 255, 130, 100, 1],
    [0.74, 180, 140, 255, 1],
    [0.82, 140, 236, 236, 1],
    [1.0, 250, 255, 240, 1],
  ],
  ember: [
    [0.0, 20, 20, 20, 0],
    [0.36, 60, 20, 20, 0],
    [0.44, 140, 36, 40, 0.75],
    [0.52, 255, 80, 72, 1],
    [0.6, 255, 140, 90, 1],
    [0.67, 255, 110, 170, 1],
    [0.75, 190, 140, 255, 1],
    [0.85, 255, 220, 200, 1],
    [1.0, 255, 255, 255, 1],
  ],
}
export type ThermalPalette = keyof typeof PALETTES

const lutCache = new Map<string, Uint8ClampedArray>()
function lut(name: string) {
  let l = lutCache.get(name)
  if (l) return l
  const stops = PALETTES[name] ?? PALETTES.classic
  l = new Uint8ClampedArray(256 * 4)
  for (let i = 0; i < 256; i++) {
    const t = i / 255
    let k = 0
    while (k < stops.length - 2 && t > stops[k + 1][0]) k++
    const a = stops[k]
    const b = stops[k + 1]
    const f = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0] || 1)))
    const s = f * f * (3 - 2 * f)
    l[i * 4] = a[1] + (b[1] - a[1]) * s
    l[i * 4 + 1] = a[2] + (b[2] - a[2]) * s
    l[i * 4 + 2] = a[3] + (b[3] - a[3]) * s
    l[i * 4 + 3] = 255 * (a[4] + (b[4] - a[4]) * s)
  }
  lutCache.set(name, l)
  return l
}

function mulberry(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type ThermalEdge = 'both' | 'top' | 'bottom' | 'frame' | 'corner' | 'full'

const sat = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)

function edgeMask(edge: ThermalEdge, u: number, v: number, reach: number) {
  switch (edge) {
    case 'top': return sat(1 - v / reach)
    case 'bottom': return sat((v - (1 - reach)) / reach)
    case 'both': return Math.max(sat(1 - v / (reach * 0.85)), sat((v - (1 - reach)) / reach))
    case 'corner': {
      const d = Math.hypot(1 - u, v * 1.2)
      return sat(1 - d / (reach * 1.6))
    }
    case 'frame': {
      const d = Math.min(u, 1 - u, v, 1 - v)
      return sat(1 - d / (reach * 0.5))
    }
    default: {
      // rundherum, mit ruhiger dunkler Mitte für Text
      const d = Math.hypot((u - 0.5) * 1.25, (v - 0.5) * 1.1)
      return sat((d - 0.16) / reach)
    }
  }
}

export function Thermal({
  seed = 7,
  edge = 'both',
  palette = 'classic',
  reach = 0.42,
  live = false,
  speed = 1,
  heat = 1,
  style,
  className = '',
}: {
  seed?: number
  edge?: ThermalEdge
  palette?: ThermalPalette
  /** wie weit die Bänder vom Rand hereinreichen (0–1) */
  reach?: number
  live?: boolean
  speed?: number
  /** Intensität 0–1.4 */
  heat?: number
  style?: CSSProperties
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const el = ref.current
    const cv = canvas.current
    if (!el || !cv) return
    const noise = createNoise3D(mulberry(seed))
    const ctx = cv.getContext('2d')!
    // Feld in sehr niedriger Auflösung berechnen (off-screen) …
    const off = document.createElement('canvas')
    const octx = off.getContext('2d')!
    const table = lut(palette)
    const S = 6 // 1 Feld-Pixel = 6 CSS-Pixel
    const D = 2 // … und weich auf 1/2 CSS-Auflösung hochskalieren
    let w = 0
    let h = 0
    let img: ImageData | null = null
    let z = seed * 0.37

    const resize = () => {
      w = Math.max(8, Math.ceil(el.clientWidth / S))
      h = Math.max(8, Math.ceil(el.clientHeight / S))
      off.width = w
      off.height = h
      cv.width = Math.max(1, Math.ceil(el.clientWidth / D))
      cv.height = Math.max(1, Math.ceil(el.clientHeight / D))
      img = octx.createImageData(w, h)
    }
    const draw = () => {
      if (!img) return
      const d = img.data
      const unit = 95 / S // Strukturgröße in Feld-Pixeln
      for (let y = 0; y < h; y++) {
        const v = y / (h - 1)
        const ny = y / unit
        for (let x = 0; x < w; x++) {
          const u = x / (w - 1)
          const nx = x / unit
          const wx = noise(nx * 0.5, ny * 0.5, z * 0.6) * 0.9
          const wy = noise(nx * 0.5 + 9, ny * 0.5 + 3, z * 0.6) * 0.9
          const n = noise(nx + wx, ny + wy, z)
          const m = edgeMask(edge, u, v, reach)
          let f = (m * 0.95 + n * 0.32 + m * n * 0.25) * heat
          f = f < 0 ? 0 : f > 1 ? 1 : f
          const i = (f * 255) | 0
          const o = (y * w + x) * 4
          d[o] = table[i * 4]
          d[o + 1] = table[i * 4 + 1]
          d[o + 2] = table[i * 4 + 2]
          d[o + 3] = table[i * 4 + 3]
        }
      }
      octx.putImageData(img, 0, 0)
      ctx.clearRect(0, 0, cv.width, cv.height)
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.filter = 'blur(2px)'
      // etwas über den Rand zeichnen, damit der Blur keine hellen Kanten erzeugt
      ctx.drawImage(off, -4, -4, cv.width + 8, cv.height + 8)
      ctx.filter = 'none'
    }
    resize()
    draw()
    const ro = new ResizeObserver(() => { resize(); draw() })
    ro.observe(el)

    let raf = 0
    let last = 0
    let visible = true
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting })
    io.observe(el)
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (live && !reduce) {
      const tick = (t: number) => {
        raf = requestAnimationFrame(tick)
        if (!visible || document.hidden || t - last < 55) return
        const dt = last ? Math.min(t - last, 200) : 55
        last = t
        z += dt * 0.00011 * speed
        draw()
      }
      raf = requestAnimationFrame(tick)
    }
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
    }
  }, [seed, edge, palette, reach, live, speed, heat])

  return (
    <div className={`thermal ${className}`} ref={ref} style={style} aria-hidden>
      <canvas ref={canvas} />
    </div>
  )
}
