import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Share2, X } from 'lucide-react'
import type { WeekWrap } from '../lib/wrapped'
import { haptic, isNative } from '../lib/native'
import { Aura, Topo } from './Art'
import { fmt, toast, useBack } from './ui'

interface Slide {
  key: string
  colors: [string, string, string]
  energy: number
  body: ReactNode
}

const DURATION = 6000
const shortDate = (d: string) => new Date(d + 'T12:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })

/** Gestaffelt einblendende Zeile */
function Line({ i, children, className, style }: { i: number; children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <motion.div className={className} style={style}
      initial={{ opacity: 0, y: 28, filter: 'blur(8px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ delay: 0.15 + i * 0.22, type: 'spring', stiffness: 180, damping: 22 }}>
      {children}
    </motion.div>
  )
}

const Big = ({ children, size = '6.5rem' }: { children: ReactNode; size?: string }) => (
  <div className="wrap-type" style={{ fontSize: size, color: '#fff' }}>{children}</div>
)
const Kicker = ({ children }: { children: ReactNode }) => (
  <div className="bold" style={{ fontSize: '1.05rem', color: 'rgba(255,255,255,0.92)', lineHeight: 1.35 }}>{children}</div>
)

function buildSlides(w: WeekWrap, name?: string): Slide[] {
  const s: Slide[] = []
  const first = name ? `${name}, ` : ''
  s.push({
    key: 'intro', colors: ['#ff7a5c', '#c98bff', '#8fe9f0'], energy: 0.7,
    body: <>
      <Line i={0}><Kicker>{shortDate(w.from)} – {shortDate(w.to)}</Kicker></Line>
      <Line i={1}><Big size="5.6rem">Deine<br />Woche</Big></Line>
      <Line i={2}><Kicker>{first}lass uns zurückschauen. 👀</Kicker></Line>
    </>,
  })
  s.push({
    key: 'days', colors: ['#8c7bff', '#8fe9f0', '#4e6b1e'], energy: w.daysLogged / 7,
    body: <>
      <Line i={0}><Kicker>Du hast an</Kicker></Line>
      <Line i={1}><Big size="11rem">{w.daysLogged}</Big></Line>
      <Line i={2}><Kicker>von 7 Tagen alles eingetragen.<br />{w.daysLogged >= 6 ? 'Das ist Profi-Niveau. 🔥' : w.daysLogged >= 4 ? 'Stark – da geht noch was.' : 'Jeder getrackte Tag zählt.'}</Kicker></Line>
    </>,
  })
  if (w.daysLogged > 0) {
    s.push({
      key: 'kcal', colors: ['#ff7a5c', '#ffb08a', '#c98bff'], energy: 0.5,
      body: <>
        <Line i={0}><Kicker>Im Schnitt hast du</Kicker></Line>
        <Line i={1}><Big size="7rem">{fmt(w.avgKcal)}</Big></Line>
        <Line i={2}><Kicker>kcal pro Tag gegessen – bei einem Ziel von {fmt(w.target)}.<br />{w.daysInTarget} {w.daysInTarget === 1 ? 'Tag' : 'Tage'} lagst du voll im Ziel.</Kicker></Line>
      </>,
    })
  }
  if (w.fatGrams > 0) {
    s.push({
      key: 'fat', colors: ['#c8f56a', '#8fe9f0', '#4e6b1e'], energy: 0.9,
      body: <>
        <Line i={0}><Kicker>Dein Defizit diese Woche:<br />{fmt(w.deficit)} kcal. Das sind etwa</Kicker></Line>
        <Line i={1}><Big size="8rem">{fmt(w.fatGrams)} g</Big></Line>
        <Line i={2}><Kicker>reines Körperfett. 🧈<br />{w.fatGrams >= 300 ? `So viel wie ${Math.round(w.fatGrams / 250)} Packung${Math.round(w.fatGrams / 250) === 1 ? '' : 'en'} Butter.` : 'Jedes Gramm davon ist echt.'}</Kicker></Line>
      </>,
    })
  }
  if (w.topFood) {
    s.push({
      key: 'top', colors: ['#c98bff', '#ff7a5c', '#8c7bff'], energy: 0.6,
      body: <>
        <Line i={0}><Kicker>Dein Wochen-Hit 🏆</Kicker></Line>
        <Line i={1}><Big size={w.topFood.name.length > 14 ? '3.6rem' : '4.8rem'}>{w.topFood.name}</Big></Line>
        <Line i={2}><Kicker>{w.topFood.count}× eingetragen.{w.topMeal ? <><br />Deine größte Mahlzeit: {w.topMeal.label}.</> : null}</Kicker></Line>
      </>,
    })
  }
  if (w.daysLogged > 0) {
    s.push({
      key: 'protein', colors: ['#8c7bff', '#c98bff', '#8fe9f0'], energy: w.proteinDays / 7,
      body: <>
        <Line i={0}><Kicker>Protein im Schnitt</Kicker></Line>
        <Line i={1}><Big size="8rem">{w.avgProtein} g</Big></Line>
        <Line i={2}><Kicker>Ziel: {w.proteinGoal} g. An {w.proteinDays} {w.proteinDays === 1 ? 'Tag' : 'Tagen'} geschafft.<br />{w.avgProtein >= w.proteinGoal * 0.9 ? 'Deine Muskeln bleiben – das Fett geht. 💪' : 'Tipp: Skyr, Hähnchen oder Eier machen satt.'}</Kicker></Line>
      </>,
    })
  }
  if (w.trendChange != null) {
    const down = w.trendChange < 0
    s.push({
      key: 'weight', colors: down ? ['#c8f56a', '#8fe9f0', '#8c7bff'] : ['#ff7a5c', '#c98bff', '#8fe9f0'], energy: 0.4,
      body: <>
        <Line i={0}><Kicker>Dein Gewichtstrend</Kicker></Line>
        <Line i={1}><Big size="7.5rem">{down ? '−' : '+'}{fmt(Math.abs(w.trendChange), 1)} kg</Big></Line>
        <Line i={2}><Kicker>{down ? 'Geglättet, ohne Wasser-Schwankungen. Echter Fortschritt. 📉' : 'Ruhig bleiben: Schwankungen sind normal. Der Trend über mehrere Wochen zählt.'}</Kicker></Line>
      </>,
    })
  }
  s.push({
    key: 'type', colors: w.type.colors, energy: 0.8,
    body: <>
      <Line i={0}><Kicker>Dein Ess-Typ der Woche</Kicker></Line>
      <Line i={1}><motion.div style={{ fontSize: '6rem', lineHeight: 1 }} animate={{ rotate: [0, -8, 8, 0], scale: [1, 1.08, 1] }} transition={{ delay: 0.8, duration: 1.2 }}>{w.type.emoji}</motion.div></Line>
      <Line i={2}><Big size="4.4rem">{w.type.name}</Big></Line>
      <Line i={3}><Kicker>{w.type.text}</Kicker></Line>
    </>,
  })
  return s
}

export default function WeekWrapped({ wrap, name, onClose }: { wrap: WeekWrap; name?: string; onClose: () => void }) {
  useBack(onClose)
  const slides = useMemo(() => [...buildSlides(wrap, name), { key: 'summary', colors: ['#ff7a5c', '#c98bff', '#8fe9f0'] as [string, string, string], energy: 0.5, body: null }], [wrap, name])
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
      const dataUrl = await toPng(shareRef.current, { pixelRatio: 3, cacheBust: true, backgroundColor: '#070708' })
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
    <motion.div className="wrapped" initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
      <AnimatePresence mode="popLayout">
        <motion.div key={slide.key} className="wrapped-bg" initial={{ opacity: 0, scale: 1.15 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
          <Aura colors={slide.colors} />
          <Topo seed={i * 31 + 5} energy={slide.energy} opacity={0.32} levels={11} live />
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
          <span className="bold small" style={{ color: 'rgba(255,255,255,0.9)' }}>Wochen-Rückblick</span>
          <button className="icon-btn round glass-btn sm" onClick={onClose} aria-label="Schließen"><X size={18} /></button>
        </div>
      </div>

      {/* Tippen links/rechts, gedrückt halten pausiert */}
      {!last && (
        <div className="wrapped-tap"
          onPointerDown={() => { pressT.current = Date.now(); setPaused(true) }}
          onPointerUp={(e) => {
            setPaused(false)
            if (Date.now() - pressT.current > 250) return
            const x = e.clientX / window.innerWidth
            go(x < 0.3 ? -1 : 1)
          }}
          onPointerCancel={() => setPaused(false)}
        />
      )}

      <AnimatePresence mode="wait">
        <motion.div key={slide.key} className="wrapped-content" exit={{ opacity: 0, y: -20, transition: { duration: 0.2 } }}>
          {last ? (
            <div className="stack" style={{ gap: 18, pointerEvents: 'auto' }}>
              <Line i={0}>
                <div ref={shareRef} className="wrapped-card">
                  <Aura colors={wrap.type.colors} />
                  <Topo seed={99} energy={0.5} opacity={0.3} live={false} />
                  <div className="on-aura">
                    <div className="tiny bold" style={{ color: 'rgba(255,255,255,0.85)', letterSpacing: '0.1em' }}>MEINE WOCHE · {shortDate(wrap.from).toUpperCase()} – {shortDate(wrap.to).toUpperCase()}</div>
                    <div className="wrap-type" style={{ fontSize: '2.9rem', color: '#fff', margin: '10px 0 14px' }}>{wrap.type.emoji} {wrap.type.name}</div>
                    <div className="wrapped-grid">
                      <div><span>Getrackt</span><b>{wrap.daysLogged}/7</b></div>
                      <div><span>Ø kcal</span><b>{fmt(wrap.avgKcal)}</b></div>
                      <div><span>Fett weg</span><b>{fmt(wrap.fatGrams)} g</b></div>
                      <div><span>Protein Ø</span><b>{wrap.avgProtein} g</b></div>
                      {wrap.trendChange != null && <div><span>Trend</span><b>{wrap.trendChange < 0 ? '−' : '+'}{fmt(Math.abs(wrap.trendChange), 1)} kg</b></div>}
                      {wrap.topFood && <div><span>Wochen-Hit</span><b className="ellipsis">{wrap.topFood.name}</b></div>}
                    </div>
                  </div>
                </div>
              </Line>
              <Line i={1}>
                <div className="grid2">
                  <button className="btn" style={{ background: 'rgba(0,0,0,0.35)', color: '#fff', borderColor: 'rgba(255,255,255,0.25)' }} onClick={() => setI(0)}>Nochmal</button>
                  <button className="btn primary" onClick={share}><Share2 size={17} /> Teilen</button>
                </div>
              </Line>
            </div>
          ) : slide.body}
        </motion.div>
      </AnimatePresence>
    </motion.div>
  )
}
