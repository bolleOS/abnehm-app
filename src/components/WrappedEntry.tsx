import { lazy, Suspense, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { Play } from 'lucide-react'
import type { Profile } from '../db'
import { computeWeekWrap, weekKey } from '../lib/wrapped'
import { haptic } from '../lib/native'
import { useCheckIn } from './CheckIn'
import { Aura, Topo } from './Art'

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
        <motion.button className="card hero pressable" style={{ width: '100%', textAlign: 'left', minHeight: 190, padding: 22 }} onClick={start}
          initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
          <Aura colors={['#ff7a5c', '#c98bff', '#8fe9f0']} />
          <Topo seed={3} energy={0.7} opacity={0.3} />
          <div className="spread" style={{ alignItems: 'flex-start' }}>
            <div className="eyebrow" style={{ color: 'rgba(255,255,255,0.9)' }}>Neu · Wochen-Rückblick</div>
            <span className="icon-btn round" style={{ background: 'var(--bone)', color: '#0b0b0d', border: 'none', width: 46, height: 46 }}><Play size={20} fill="#0b0b0d" /></span>
          </div>
          <div className="wrap-type" style={{ fontSize: '3.4rem', color: '#fff', marginTop: 18 }}>Deine Woche<br />ist da</div>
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
      <button className="btn aura-btn block" style={{ marginBottom: 14 }} onClick={() => { haptic('medium'); setOpen(true) }}>
        <Play size={17} fill="currentColor" /> Wochen-Rückblick ansehen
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
