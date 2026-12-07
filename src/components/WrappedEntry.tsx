import { lazy, Suspense, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { Play } from 'lucide-react'
import type { Profile } from '../db'
import { computeWeekWrap, weekKey } from '../lib/wrapped'
import { haptic } from '../lib/native'
import { useCheckIn } from './CheckIn'
import { Thermal } from './Art'
import { ArtTile } from './Spotify'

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
        <motion.button className="wt-banner" onClick={start}
          initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 26 }}>
          <Thermal seed={3} edge="corner" palette="violet" reach={0.62} live speed={0.8} />
          <span className="grow">
            <span className="wrap-type" style={{ display: 'block', fontSize: '1.3rem', color: 'var(--lilac)' }}>Deine Woche<br />ist da</span>
            <span className="tiny text-2" style={{ display: 'block', marginTop: 6, fontWeight: 600 }}>Dein Rückblick als Story</span>
          </span>
          <span className="play-btn"><Play size={20} fill="currentColor" /></span>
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
      <button className="card tight pressable sp-card-row" onClick={() => { haptic('medium'); setOpen(true) }}>
        <ArtTile seed={5} palette="violet" />
        <span className="grow">
          <span className="bold" style={{ display: 'block' }}>Wochen-Rückblick</span>
          <span className="tiny muted">Deine letzten 7 Tage als Story</span>
        </span>
        <span className="play-btn" style={{ width: 40, height: 40 }}><Play size={16} fill="currentColor" /></span>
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
