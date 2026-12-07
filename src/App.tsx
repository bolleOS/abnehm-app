import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { BarChart3, Home as HomeIcon, Plus, Ruler, ScanLine, Scale, Droplets, Zap, UtensilsCrossed, UserRound } from 'lucide-react'
import { db, mealForNow, todayStr, type Meal } from './db'
import { haptic, initBackButton } from './lib/native'
import { markAppReady } from './lib/updater'
import { Sheet } from './components/ui'
import { UpdateProvider } from './components/UpdateBanner'
import { useLiquidGlass } from './components/Glass'
import { Thermal } from './components/Art'
import Onboarding from './pages/Onboarding'
import Home from './pages/Home'
import Stats from './pages/Stats'
import Body from './pages/Body'
import Settings from './pages/Settings'
import AddFood from './pages/AddFood'
import { QuickAddSheet } from './components/Sheets'
import { MeasureSheet } from './pages/Body'

type Tab = 'heute' | 'statistik' | 'koerper' | 'profil'

const TABS: { id: Tab; label: string; Icon: typeof HomeIcon }[] = [
  { id: 'heute', label: 'Heute', Icon: HomeIcon },
  { id: 'statistik', label: 'Statistik', Icon: BarChart3 },
  { id: 'koerper', label: 'Körper', Icon: Scale },
  { id: 'profil', label: 'Profil', Icon: UserRound },
]

type Action = { kind: 'food'; meal: Meal; scan?: boolean } | { kind: 'quick' } | { kind: 'weight' } | { kind: 'waist' }

export default function App() {
  const profile = useLiveQuery(() => db.profile.get(1), [], null)
  const [tab, setTab] = useState<Tab>('heute')
  const [menu, setMenu] = useState(false)
  const [action, setAction] = useState<Action | null>(null)
  const tabRef = useRef(tab)
  tabRef.current = tab

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab])

  useEffect(() => {
    markAppReady()
    initBackButton(() => {
      if (tabRef.current !== 'heute') {
        setTab('heute')
        return true
      }
      return false
    })
  }, [])

  if (profile === null) return null
  if (!profile) return <UpdateProvider><Onboarding /></UpdateProvider>

  const go = (t: Tab) => {
    if (t !== tab) haptic('light')
    setTab(t)
  }
  const run = (a: Action) => {
    setMenu(false)
    setAction(a)
  }

  return (
    <UpdateProvider>
      <div className="ambient" aria-hidden><Thermal seed={tabSeed(tab)} edge="frame" reach={0.62} heat={0.9} palette={tab === 'koerper' ? 'violet' : tab === 'statistik' ? 'lime' : 'classic'} /></div>
      <div className="scroll-edge" aria-hidden />
      <div className="app">
        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            {tab === 'heute' && <Home profile={profile} />}
            {tab === 'statistik' && <Stats profile={profile} />}
            {tab === 'koerper' && <Body profile={profile} />}
            {tab === 'profil' && <Settings profile={profile} />}
          </motion.div>
        </AnimatePresence>
      </div>

      <TabBar tab={tab} go={go} onAdd={() => { haptic('medium'); setMenu(true) }} />

      <AnimatePresence>
        {menu && (
          <Sheet onClose={() => setMenu(false)}>
            <h2 style={{ marginBottom: 14 }}>Was möchtest du eintragen?</h2>
            <div className="grid2">
              <QuickTile Icon={UtensilsCrossed} label="Essen" sub="Suchen & eintragen" color="#cdf564" onClick={() => run({ kind: 'food', meal: mealForNow() })} />
              <QuickTile Icon={ScanLine} label="Scannen" sub="Barcode" color="#8de8e6" onClick={() => run({ kind: 'food', meal: mealForNow(), scan: true })} />
              <QuickTile Icon={Scale} label="Gewicht" sub="Heute wiegen" color="#b39dff" onClick={() => run({ kind: 'weight' })} />
              <QuickTile Icon={Ruler} label="Bauchumfang" sub="In cm messen" color="#ff8473" onClick={() => run({ kind: 'waist' })} />
              <QuickTile Icon={Droplets} label="Wasser" sub="+ 250 ml" color="#7cc7ff" onClick={async () => {
                const d = todayStr()
                const cur = (await db.water.get(d))?.value ?? 0
                await db.water.put({ date: d, value: cur + 250 })
                haptic('success')
                setMenu(false)
              }} />
              <QuickTile Icon={Zap} label="Schnell" sub="Nur Kalorien" color="#8de8e6" onClick={() => run({ kind: 'quick' })} />
            </div>
          </Sheet>
        )}
      </AnimatePresence>

      {action?.kind === 'food' && <AddFood date={todayStr()} meal={action.meal} startScan={action.scan} onClose={() => setAction(null)} />}
      {action?.kind === 'quick' && <QuickAddSheet date={todayStr()} meal={mealForNow()} onClose={() => setAction(null)} />}
      {(action?.kind === 'weight' || action?.kind === 'waist') && <MeasureSheet kind={action.kind} profile={profile} onClose={() => setAction(null)} />}
    </UpdateProvider>
  )
}

const tabSeed = (t: Tab) => ({ heute: 11, statistik: 23, koerper: 37, profil: 51 })[t]

/** Tab-Leiste im Stil von iOS 26: Glas-Kapsel mit Lichtbrechung + separater runder Plus-Knopf */
function TabBar({ tab, go, onAdd }: { tab: Tab; go: (t: Tab) => void; onAdd: () => void }) {
  const bar = useRef<HTMLElement>(null)
  const fab = useRef<HTMLButtonElement>(null)
  const barGlass = useLiquidGlass(bar, { radius: 32, bezel: 16, strength: 40 })
  const fabGlass = useLiquidGlass(fab, { radius: 32, bezel: 16, strength: 40 })
  return (
    <div className="tabbar-wrap">
      <nav className="tabbar glass" ref={bar} style={barGlass}>
        {TABS.map((t) => <TabButton key={t.id} {...t} active={tab === t.id} onClick={() => go(t.id)} />)}
      </nav>
      <motion.button ref={fab} className="fab glass" style={fabGlass} whileTap={{ scale: 0.88 }} onClick={onAdd} aria-label="Hinzufügen">
        <Plus size={28} strokeWidth={2.4} />
      </motion.button>
    </div>
  )
}

function TabButton({ label, Icon, active, onClick }: { label: string; Icon: typeof HomeIcon; active: boolean; onClick: () => void }) {
  return (
    <button className={`tab ${active ? 'active' : ''}`} onClick={onClick}>
      {active && <motion.span layoutId="tabpill" className="pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
      <Icon size={22} strokeWidth={active ? 2.3 : 1.9} />
      <span>{label}</span>
    </button>
  )
}

function QuickTile({ Icon, label, sub, color, onClick }: { Icon: typeof HomeIcon; label: string; sub: string; color: string; onClick: () => void }) {
  return (
    <button className="choice pressable" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 10, padding: 16 }} onClick={() => { haptic('light'); onClick() }}>
      <span style={{ width: 42, height: 42, borderRadius: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', background: color, color: '#0b0b0b' }}>
        <Icon size={22} />
      </span>
      <span>
        <div className="bold">{label}</div>
        <div className="tiny muted">{sub}</div>
      </span>
    </button>
  )
}
