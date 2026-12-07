import { lazy, Suspense, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronRight, Play } from 'lucide-react'
import type { Profile } from '../db'
import { computeWeekWrap, weekKey } from '../lib/wrapped'
import { haptic } from '../lib/native'
import { useCheckIn } from './CheckIn'
import { Thermal } from './Art'

const WeekWrapped = lazy(() => import('./WeekWrapped'))
const SEEN = 'wrapped.seen'

function useWeekWrap(profile: Profile) {
  const c = useCheckIn(profile)
  const tdee = c ? (c.result.ready ? c.result.tdee : c.formulaTdee) : 0
  return useLiveQuery(async () => (tdee ? computeWeekWrap(profile, tdee) : undefined), [profile, tdee])
}

/** Große Karte auf „Heute“, einmal pro Woche */
export function WrappedTeaser({ profile }: { profile: Profile }) {
  const wrap = useWeekWrap(profile)
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState(() => localStorage.getItem(SEEN) === weekKey())
  if (!wrap || wrap.daysLogged < 3 || (seen && !open)) return null
  const start = () => {
    haptic('medium')
    localStorage.setItem(SEEN, weekKey())
    setOpen(true)
  }
  return (
    <>
      {!seen && (
        <motion.button className="card hero pressable" style={{ width: '100%', padding: '96px 22px 22px', textAlign: 'center' }} onClick={start}
          initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 26 }}>
          <Thermal seed={3} edge="top" reach={0.62} live speed={0.8} />
          <div className="wrap-type" style={{ fontSize: '1.55rem', color: 'var(--lilac)' }}>Deine Woche<br />ist da</div>
          <div className="small text-2" style={{ margin: '6px 0 16px' }}>Dein Rückblick wartet auf dich.</div>
          <span className="btn primary sm" style={{ padding: '8px 20px' }}><Play size={14} fill="currentColor" /> Los geht’s</span>
        </motion.button>
      )}
      <AnimatePresence>
        {open && (
          <Suspense fallback={null}>
            <WeekWrapped wrap={wrap} name={profile.name} onClose={() => { setOpen(false); setSeen(true) }} />
          </Suspense>
        )}
      </AnimatePresence>
    </>
  )
}

/** Button in der Statistik – jederzeit */
export function WrappedButton({ profile }: { profile: Profile }) {
  const wrap = useWeekWrap(profile)
  const [open, setOpen] = useState(false)
  if (!wrap) return null
  return (
    <>
      <button className="card tight pressable row" style={{ width: '100%', textAlign: 'left', gap: 14 }} onClick={() => { haptic('medium'); setOpen(true) }}>
        <span style={{ position: 'relative', width: 44, height: 44, borderRadius: 12, overflow: 'hidden', background: '#111', flexShrink: 0 }}>
          <Thermal seed={5} edge="full" reach={0.35} />
        </span>
        <span className="grow">
          <span className="bold" style={{ display: 'block' }}>Wochen-Rückblick</span>
          <span className="tiny muted">Deine letzten 7 Tage als Story</span>
        </span>
        <ChevronRight size={18} color="var(--muted)" />
      </button>
      <AnimatePresence>
        {open && (
          <Suspense fallback={null}>
            <WeekWrapped wrap={wrap} name={profile.name} onClose={() => setOpen(false)} />
          </Suspense>
        )}
      </AnimatePresence>
    </>
  )
}
