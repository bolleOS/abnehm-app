import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { ChevronLeft, Check } from 'lucide-react'
import { pushBack, haptic } from '../lib/native'

/** Registriert einen Handler für die Android-Zurück-Taste, solange die Komponente sichtbar ist. */
export function useBack(handler: () => void) {
  const ref = useRef(handler)
  ref.current = handler
  useEffect(() => pushBack(() => ref.current()), [])
}

export function Screen({ title, onClose, children, right }: { title: ReactNode; onClose: () => void; children: ReactNode; right?: ReactNode }) {
  useBack(onClose)
  return (
    <motion.div
      className="screen"
      initial={{ x: '30%', opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 380, damping: 36 }}
    >
      <div className="screen-inner">
        <div className="screen-head">
          <button className="icon-btn" onClick={onClose} aria-label="Zurück"><ChevronLeft size={24} /></button>
          <h1>{title}</h1>
          <div className="screen-right">{right}</div>
        </div>
        {children}
      </div>
    </motion.div>
  )
}

export function Sheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  useBack(onClose)
  return (
    <motion.div className="backdrop" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <motion.div
        className="sheet"
        onClick={(e) => e.stopPropagation()}
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 40 }}
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 120 || info.velocity.y > 600) onClose()
        }}
      >
        <div className="grabber" />
        {children}
      </motion.div>
    </motion.div>
  )
}

/** Ring mit Farbverlauf */
export function Ring({ value, max, size = 180, stroke = 16, colors = ['#ff8473', '#b39dff', '#8de8e6'], children, track = 'rgba(255,255,255,0.07)' }: {
  value: number
  max: number
  size?: number
  stroke?: number
  colors?: string[]
  children?: ReactNode
  track?: string
}) {
  const id = useId().replace(/:/g, '')
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = max > 0 ? Math.min(value / max, 1) : 0
  const over = value > max * 1.02
  const stops = over ? ['#ff6b5e', '#ff8473'] : colors
  return (
    <div className="ring-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <defs>
          <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
            {stops.map((s, i) => <stop key={i} offset={`${(i / Math.max(stops.length - 1, 1)) * 100}%`} stopColor={s} />)}
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke={`url(#g${id})`}
          strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - pct), opacity: pct < 0.004 ? 0 : 1 }}
          transition={{ duration: 1, ease: [0.2, 0.8, 0.2, 1] }}
          style={{ filter: pct > 0.02 ? `drop-shadow(0 0 ${stroke / 2}px ${stops[1] ?? stops[0]}55)` : undefined }}
        />
      </svg>
      <div className="ring-label">{children}</div>
    </div>
  )
}

export function MacroBar({ label, value, max, from, to }: { label: string; value: number; max: number; from: string; to: string }) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0
  return (
    <div style={{ minWidth: 0 }}>
      <div className="tiny bold" style={{ color: 'var(--text-2)' }}>{label}</div>
      <div className="small num" style={{ margin: '1px 0 7px', whiteSpace: 'nowrap' }}>
        <b>{Math.round(value)}</b><span className="muted"> / {max} g</span>
      </div>
      <div className="bar"><div style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${from}, ${to})` }} /></div>
    </div>
  )
}

/** Zahl, die weich zum Zielwert hochzählt */
export function AnimatedNumber({ value, digits = 0 }: { value: number; digits?: number }) {
  const mv = useMotionValue(value)
  const spring = useSpring(mv, { stiffness: 120, damping: 22 })
  const text = useTransform(spring, (v) => fmt(v, digits))
  const [out, setOut] = useState(fmt(value, digits))
  useEffect(() => { mv.set(value) }, [value, mv])
  useEffect(() => text.on('change', setOut), [text])
  return <span className="num">{out}</span>
}

/** Zahleneingabe, die Komma und Punkt akzeptiert. */
export function NumInput({ value, onChange, placeholder, autoFocus, suffix, big }: {
  value: number | undefined
  onChange: (v: number | undefined) => void
  placeholder?: string
  autoFocus?: boolean
  suffix?: string
  big?: boolean
}) {
  const [text, setText] = useState(value == null ? '' : String(value).replace('.', ','))
  useEffect(() => {
    if (parseNum(text) !== value) setText(value == null ? '' : String(value).replace('.', ','))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  const input = (
    <input
      className={`input num ${big ? 'big' : ''}`}
      inputMode="decimal"
      value={text}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        setText(e.target.value)
        onChange(parseNum(e.target.value))
      }}
      style={suffix && !big ? { paddingRight: 48 } : undefined}
    />
  )
  if (!suffix) return input
  return <div className="input-wrap">{input}<span className="suffix">{suffix}</span></div>
}

export function Switch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return <button className={`switch ${on ? 'on' : ''}`} onClick={() => { haptic('light'); onChange(!on) }} aria-pressed={on} />
}

export function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="segmented">
      {options.map(([v, l]) => (
        <button key={String(v)} className={value === v ? 'active' : ''} onClick={() => { haptic('light'); onChange(v) }}>{l}</button>
      ))}
    </div>
  )
}

export function NutriScore({ grade }: { grade?: string }) {
  if (!grade || !/^[a-e]$/i.test(grade)) return null
  return <span className={`nutri nutri-${grade.toLowerCase()}`} title={`Nutri-Score ${grade.toUpperCase()}`}>{grade}</span>
}

export function parseNum(s: string): number | undefined {
  const n = parseFloat(s.replace(',', '.'))
  return isFinite(n) ? n : undefined
}

export function fmt(n: number, digits = 0) {
  return n.toLocaleString('de-DE', { maximumFractionDigits: digits, minimumFractionDigits: 0 })
}

/* ---------- Toast ---------- */
let toastTimer: number | undefined
export function toast(msg: string, ok = true) {
  document.querySelector('.toast')?.remove()
  const el = document.createElement('div')
  el.className = 'toast'
  el.innerHTML = ok ? '<span style="color:#1a9e48;font-weight:900">✓</span>' : '<span style="color:#d23b3b;font-weight:900">!</span>'
  el.append(document.createTextNode(msg))
  document.body.appendChild(el)
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => el.remove(), 2400)
}

/* ---------- Bestätigungsdialog ---------- */
export function confirmDialog(opts: { title: string; text?: string; ok?: string; danger?: boolean }): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    const done = (v: boolean) => {
      root.unmount()
      host.remove()
      resolve(v)
    }
    root.render(<ConfirmView {...opts} onDone={done} />)
  })
}

function ConfirmView({ title, text, ok = 'OK', danger, onDone }: { title: string; text?: string; ok?: string; danger?: boolean; onDone: (v: boolean) => void }) {
  useBack(() => onDone(false))
  return (
    <AnimatePresence>
      <motion.div className="backdrop" style={{ alignItems: 'center', padding: 24, zIndex: 80 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={() => onDone(false)}>
        <motion.div
          className="card" style={{ maxWidth: 380, width: '100%', margin: 0, background: '#242424' }}
          initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 32 }}
          onClick={(e) => e.stopPropagation()}
        >
          <h2 style={{ marginBottom: 6 }}>{title}</h2>
          {text && <div className="small text-2" style={{ marginBottom: 18 }}>{text}</div>}
          <div className="grid2" style={{ marginTop: text ? 0 : 14 }}>
            <button className="btn" onClick={() => onDone(false)}>Abbrechen</button>
            <button className={`btn ${danger ? 'danger' : 'primary'}`} onClick={() => { haptic('medium'); onDone(true) }}>{ok}</button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}

export function SuccessCheck() {
  return (
    <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }}
      style={{ width: 64, height: 64, borderRadius: 22, background: 'var(--grad)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-ink)', margin: '0 auto', boxShadow: 'var(--glow)' }}>
      <Check size={34} strokeWidth={3} />
    </motion.div>
  )
}
