import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDown, RotateCcw, Share2, X } from 'lucide-react'
import type { WeekWrap } from '../lib/wrapped'
import { haptic, isNative } from '../lib/native'
import { Thermal, type ThermalEdge, type ThermalPalette } from './Art'
import { fmt, toast, useBack } from './ui'

interface Slide {
  key: string
  /** eine Akzentfarbe pro Story – wie bei Wrapped */
  accent: string
  palette: ThermalPalette
  edge: ThermalEdge
  body: ReactNode
}

const DURATION = 6000
const shortDate = (d: string) => new Date(d + 'T12:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })

const C = { lime: '#cdf564', coral: '#ff8473', lilac: '#b39dff', ice: '#8de8e6', gold: '#f5d56b' }

/** Gestaffelt einblendende Zeile */
function Line({ i, children, className, style }: { i: number; children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <motion.div className={className} style={style}
      initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.12 + i * 0.18, type: 'spring', stiffness: 200, damping: 26 }}>
      {children}
    </motion.div>
  )
}

const Title = ({ children, size = '3rem', color }: { children: ReactNode; size?: string; color: string }) => (
  <div className="w-title" style={{ fontSize: size, color }}>{children}</div>
)
const Kicker = ({ children, color }: { children: ReactNode; color: string }) => <div className="w-kicker" style={{ color }}>{children}</div>
const Sub = ({ children }: { children: ReactNode }) => <div className="w-sub">{children}</div>

function buildSlides(w: WeekWrap, name?: string): Slide[] {
  const s: Slide[] = []
  s.push({
    key: 'intro', accent: C.lime, palette: 'classic', edge: 'full',
    body: <>
      <Line i={0}><Kicker color={C.lime}>{name ? `${name}, deine Woche` : 'Deine Woche'}<br />war ganz schön was.</Kicker></Line>
      <Line i={1}><Sub>{shortDate(w.from)} – {shortDate(w.to)}</Sub></Line>
    </>,
  })
  s.push({
    key: 'days', accent: C.ice, palette: 'classic', edge: 'both',
    body: <>
      <Line i={0}><Kicker color={C.ice}>{w.daysLogged >= 6 ? 'Profi-Niveau' : w.daysLogged >= 4 ? 'Stark' : 'Guter Anfang'}</Kicker></Line>
      <Line i={1}><Title size="7.5rem" color={C.ice}>{w.daysLogged}<span style={{ fontSize: '0.4em', opacity: 0.7 }}>/7</span></Title></Line>
      <Line i={2}><Kicker color={C.ice}>Tage getrackt</Kicker></Line>
      <Line i={3}><Sub>{w.daysLogged >= 6 ? 'Fast jeden Tag dabei. Genau so klappt’s.' : 'Jeder eingetragene Tag macht deine Zahlen genauer.'}</Sub></Line>
    </>,
  })
  if (w.daysLogged > 0) {
    s.push({
      key: 'kcal', accent: C.coral, palette: 'ember', edge: 'both',
      body: <>
        <Line i={0}><Kicker color={C.coral}>Im Schnitt pro Tag</Kicker></Line>
        <Line i={1}><Title size="5.4rem" color={C.coral}>{fmt(w.avgKcal)}</Title></Line>
        <Line i={2}><Kicker color={C.coral}>kcal gegessen</Kicker></Line>
        <Line i={3}><Sub>Dein Ziel: {fmt(w.target)} kcal. An {w.daysInTarget} {w.daysInTarget === 1 ? 'Tag' : 'Tagen'} lagst du voll im Ziel.</Sub></Line>
      </>,
    })
  }
  if (w.fatGrams > 0) {
    const packs = Math.round(w.fatGrams / 250)
    s.push({
      key: 'fat', accent: C.lime, palette: 'lime', edge: 'both',
      body: <>
        <Line i={0}><Kicker color={C.lime}>Dein Defizit: {fmt(w.deficit)} kcal.<br />Das sind ungefähr</Kicker></Line>
        <Line i={1}><Title size="6rem" color={C.lime}>{fmt(w.fatGrams)} g</Title></Line>
        <Line i={2}><Kicker color={C.lime}>Körperfett weniger</Kicker></Line>
        <Line i={3}><Sub>{w.fatGrams >= 300 ? `So viel wie ${packs} Packung${packs === 1 ? '' : 'en'} Butter.` : 'Jedes Gramm davon ist echt.'}</Sub></Line>
      </>,
    })
  }
  if (w.topFoods.length >= 3) {
    s.push({
      key: 'top', accent: C.lilac, palette: 'violet', edge: 'top',
      body: <>
        <Line i={0}><Kicker color={C.lilac}>Deine Top-Lebensmittel</Kicker></Line>
        <Line i={1} className="wrapped-list" style={{ color: C.lilac, marginTop: 8 }}>
          {w.topFoods.map((f, k) => (
            <div key={f.name}>
              <span className="i num">{k + 1}</span>
              <span className="t" style={{ color: k === 0 ? '#fff' : C.lilac, fontSize: k === 0 ? '1.45rem' : undefined }}>
                <span className="ellipsis" style={{ display: 'block' }}>{f.name}</span>
                {k === 0 && <span className="s">{f.count}× eingetragen</span>}
              </span>
              {k > 0 && <span className="tiny num" style={{ color: 'rgba(255,255,255,0.6)' }}>{f.count}×</span>}
            </div>
          ))}
        </Line>
      </>,
    })
  } else if (w.topFood) {
    s.push({
      key: 'top', accent: C.lilac, palette: 'violet', edge: 'both',
      body: <>
        <Line i={0}><Kicker color={C.lilac}>Dein Wochen-Hit</Kicker></Line>
        <Line i={1}><Title size={w.topFood.name.length > 14 ? '2.4rem' : '3.2rem'} color={C.lilac}>{w.topFood.name}</Title></Line>
        <Line i={2}><Sub>{w.topFood.count}× eingetragen.</Sub></Line>
      </>,
    })
  }
  if (w.daysLogged > 0) {
    s.push({
      key: 'protein', accent: C.gold, palette: 'classic', edge: 'bottom',
      body: <>
        <Line i={0}><Kicker color={C.gold}>Protein im Schnitt</Kicker></Line>
        <Line i={1}><Title size="6rem" color={C.gold}>{w.avgProtein} g</Title></Line>
        <Line i={2}><Sub>Ziel: {w.proteinGoal} g – an {w.proteinDays} {w.proteinDays === 1 ? 'Tag' : 'Tagen'} geschafft. {w.avgProtein >= w.proteinGoal * 0.9 ? 'Die Muskeln bleiben, das Fett geht.' : 'Skyr, Hähnchen oder Eier helfen.'}</Sub></Line>
      </>,
    })
  }
  if (w.trendChange != null) {
    const down = w.trendChange < 0
    const col = down ? C.lime : C.coral
    s.push({
      key: 'weight', accent: col, palette: down ? 'lime' : 'ember', edge: 'both',
      body: <>
        <Line i={0}><Kicker color={col}>Dein Gewichtstrend</Kicker></Line>
        <Line i={1}><Title size="5.4rem" color={col}>{down ? '−' : '+'}{fmt(Math.abs(w.trendChange), 1)} kg</Title></Line>
        <Line i={2}><Sub>{down ? 'Geglättet, ohne Wasser-Schwankungen. Echter Fortschritt.' : 'Ruhig bleiben: Schwankungen sind normal. Der Trend über Wochen zählt.'}</Sub></Line>
      </>,
    })
  }
  s.push({
    key: 'type', accent: w.type.accent, palette: w.type.palette, edge: 'both',
    body: <>
      <Line i={0}><Kicker color={w.type.accent}>Dein Ess-Typ der Woche</Kicker></Line>
      <Line i={1}><motion.div style={{ fontSize: '4.5rem', lineHeight: 1 }} animate={{ rotate: [0, -8, 8, 0], scale: [1, 1.08, 1] }} transition={{ delay: 0.8, duration: 1.2 }}>{w.type.emoji}</motion.div></Line>
      <Line i={2}><Title size="2.7rem" color={w.type.accent}>{w.type.name}</Title></Line>
      <Line i={3}><Sub>{w.type.text}</Sub></Line>
    </>,
  })
  return s
}

export default function WeekWrapped({ wrap, name, onClose }: { wrap: WeekWrap; name?: string; onClose: () => void }) {
  useBack(onClose)
  const slides = useMemo(() => [...buildSlides(wrap, name), { key: 'summary', accent: wrap.type.accent, palette: wrap.type.palette, edge: 'both' as ThermalEdge, body: null }], [wrap, name])
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  const last = i === slides.length - 1
  const shareRef = useRef<HTMLDivElement>(null)
  const pressT = useRef(0)

  const go = useCallback((d: number) => {
    setI((cur) => {
      const n = Math.min(slides.length - 1, Math.max(0, cur + d))
      if (n !== cur) haptic('light')
      return n
    })
  }, [slides.length])

  const share = async () => {
    if (!shareRef.current) return
    haptic('medium')
    try {
      const { toPng } = await import('html-to-image')
      const dataUrl = await toPng(shareRef.current, { pixelRatio: 3, cacheBust: true, backgroundColor: '#161616' })
      if (isNative) {
        const { Filesystem, Directory } = await import('@capacitor/filesystem')
        const { Share } = await import('@capacitor/share')
        const res = await Filesystem.writeFile({ path: `meine-woche-${wrap.to}.png`, data: dataUrl.split(',')[1], directory: Directory.Cache })
        await Share.share({ title: 'Meine Woche', url: res.uri, dialogTitle: 'Deine Woche teilen' })
      } else {
        const a = document.createElement('a')
        a.href = dataUrl
        a.download = `meine-woche-${wrap.to}.png`
        a.click()
      }
    } catch {
      toast('Teilen hat nicht geklappt', false)
    }
  }

  const slide = slides[i]
  return (
    <motion.div className="wrapped" initial={{ opacity: 0, scale: 1.03 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
      <div className="wrapped-frame">
        <AnimatePresence initial={false}>
          <motion.div key={slide.key} style={{ position: 'absolute', inset: 0 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
            <Thermal seed={i * 17 + 3} edge={slide.edge} palette={slide.palette} reach={slide.edge === 'full' ? 0.5 : 0.36} live speed={1.4} />
          </motion.div>
        </AnimatePresence>

        <div className="wrapped-top">
          <div className="wrapped-bars">
            {slides.map((s, k) => (
              <div key={s.key}>
                {/* Fortschritt als reine CSS-Animation – kein Neu-Rendern pro Bild */}
                <div
                  key={k === i ? `run-${i}` : 'static'}
                  className={k === i && !last ? 'run' : ''}
                  style={k === i && !last
                    ? { animationDuration: `${DURATION}ms`, animationPlayState: paused ? 'paused' : 'running' }
                    : { width: k < i || (k === i && last) ? '100%' : '0%' }}
                  onAnimationEnd={k === i ? () => go(1) : undefined}
                />
              </div>
            ))}
          </div>
          <div className="spread" style={{ marginTop: 12 }}>
            <button className="icon-btn sm glass-btn" onClick={onClose} aria-label="Schließen" style={{ position: 'relative', zIndex: 4 }}><X size={17} /></button>
            <span className="tiny bold" style={{ color: 'rgba(255,255,255,0.85)' }}>Wochen-Rückblick</span>
            <span style={{ width: 32 }} />
          </div>
        </div>

        {/* Tippen links/rechts, gedrückt halten pausiert */}
        {!last && (
          <div className="wrapped-tap"
            onPointerDown={() => { pressT.current = Date.now(); setPaused(true) }}
            onPointerUp={(e) => {
              setPaused(false)
              if (Date.now() - pressT.current > 250) return
              const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
              go((e.clientX - r.left) / r.width < 0.3 ? -1 : 1)
            }}
            onPointerCancel={() => setPaused(false)}
          />
        )}

        <AnimatePresence mode="wait">
          <motion.div key={slide.key} className="wrapped-content" exit={{ opacity: 0, y: -14, transition: { duration: 0.18 } }}>
            {last ? (
              <Line i={0} style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
                <div ref={shareRef} className="wrapped-card">
                  <div className="art">
                    <Thermal seed={99} edge="top" palette={wrap.type.palette} reach={0.95} />
                    <div style={{ position: 'absolute', left: 20, bottom: 6, zIndex: 1, fontSize: '3rem' }}>{wrap.type.emoji}</div>
                  </div>
                  <div className="body">
                    <div className="tiny" style={{ color: 'rgba(255,255,255,0.7)' }}>Meine Woche · {shortDate(wrap.from)} – {shortDate(wrap.to)}</div>
                    <div className="w-title" style={{ fontSize: '1.75rem', color: wrap.type.accent, margin: '4px 0 18px', textAlign: 'left' }}>{wrap.type.name}</div>
                    <div className="wrapped-grid" style={{ color: wrap.type.accent }}>
                      <div><span>Getrackt</span><b>{wrap.daysLogged}/7 Tage</b></div>
                      <div><span>Ø pro Tag</span><b>{fmt(wrap.avgKcal)} kcal</b></div>
                      <div><span>Fett weniger</span><b>{fmt(wrap.fatGrams)} g</b></div>
                      <div><span>Protein Ø</span><b>{wrap.avgProtein} g</b></div>
                      {wrap.trendChange != null && <div><span>Trend</span><b>{wrap.trendChange < 0 ? '−' : '+'}{fmt(Math.abs(wrap.trendChange), 1)} kg</b></div>}
                      {wrap.topFood && <div><span>Wochen-Hit</span><b className="ellipsis">{wrap.topFood.name}</b></div>}
                    </div>
                  </div>
                </div>
              </Line>
            ) : slide.body}
          </motion.div>
        </AnimatePresence>

        <div className="wrapped-bottom">
          {last ? (
            <>
              <button className="icon-btn glass-btn" onClick={() => setI(0)} aria-label="Nochmal ansehen"><RotateCcw size={18} /></button>
              <button className="btn primary" style={{ minHeight: 46, padding: '10px 24px' }} onClick={share}><Share2 size={16} /> Teilen</button>
            </>
          ) : (
            <button className="icon-btn glass-btn" style={{ position: 'relative', zIndex: 4 }} onClick={() => go(1)} aria-label="Weiter"><ArrowDown size={18} /></button>
          )}
        </div>
      </div>
    </motion.div>
  )
}
