import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { BarChart3, Home as HomeIcon, Plus, Ruler, ScanLine, Scale, Droplets, Zap, UtensilsCrossed, UserRound, Timer } from 'lucide-react'
import { db, mealForNow, todayStr, type Fast, type Meal } from './db'
import { haptic, initBackButton } from './lib/native'
import { markAppReady } from './lib/updater'
import { Sheet, fmt } from './components/ui'
import { UpdateProvider } from './components/UpdateBanner'
import { Cover, NavContext, Row } from './components/Spotify'
import { useLiquidGlass } from './components/Glass'
import Onboarding from './pages/Onboarding'
import Home from './pages/Home'
import Stats from './pages/Stats'
import Body from './pages/Body'
import Settings from './pages/Settings'
import AddFood from './pages/AddFood'
import Fasting, { useActiveFast } from './pages/Fasting'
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
  const activeFast = useActiveFast()
  const [tab, setTab] = useState<Tab>('heute')
  const [menu, setMenu] = useState(false)
  const [action, setAction] = useState<Action | null>(null)
  const [fasting, setFasting] = useState(false)
  const scrolled = useScrolled()
  const tabRef = useRef(tab)
  tabRef.current = tab
  const mini = !!(profile && activeFast)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab])

  useEffect(() => {
    document.body.classList.toggle('has-mini', mini)
  }, [mini])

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
     <NavContext.Provider value={{ go, search: () => run({ kind: 'food', meal: mealForNow() }), fasting: () => setFasting(true) }}>
      <div className={`status-shade ${scrolled ? 'on' : ''}`} aria-hidden />
      <div className={`app ${mini ? 'has-mini' : ''}`}>
        <AnimatePresence mode="wait">
          <motion.div key={tab} className="page" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            {tab === 'heute' && <Home profile={profile} />}
            {tab === 'statistik' && <Stats profile={profile} />}
            {tab === 'koerper' && <Body profile={profile} />}
            {tab === 'profil' && <Settings profile={profile} />}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className={`nav-fade ${mini ? 'tall' : ''}`} aria-hidden />
      <nav className="nav">
        <div className="nav-inner">
          <AnimatePresence>{activeFast && <MiniPlayer key="mini" fast={activeFast} onOpen={() => { haptic('light'); setFasting(true) }} />}</AnimatePresence>
          <div className="nav-row">
            <TabBar tab={tab} go={go} />
            <AddButton onClick={() => { haptic('medium'); setMenu(true) }} />
          </div>
        </div>
      </nav>

      <AnimatePresence>
        {menu && (
          <Sheet onClose={() => setMenu(false)}>
            <h2 style={{ margin: '2px 0 8px' }}>Eintragen</h2>
            <div className="sp-list">
              <MenuRow Icon={UtensilsCrossed} color="#1ed760" title="Essen" sub="Suchen und eintragen" onClick={() => run({ kind: 'food', meal: mealForNow() })} />
              <MenuRow Icon={ScanLine} color="#8de8e6" title="Barcode scannen" sub="Produkt mit der Kamera erkennen" onClick={() => run({ kind: 'food', meal: mealForNow(), scan: true })} />
              <MenuRow Icon={Zap} color="#f5d56b" title="Schnell eintragen" sub="Nur Kalorien, ohne Suche" onClick={() => run({ kind: 'quick' })} />
              <MenuRow Icon={Droplets} color="#7cc7ff" title="Wasser" sub="+ 250 ml für heute" onClick={async () => {
                const d = todayStr()
                const cur = (await db.water.get(d))?.value ?? 0
                await db.water.put({ date: d, value: cur + 250 })
                haptic('success')
                setMenu(false)
              }} />
              <MenuRow Icon={Scale} color="#b39dff" title="Gewicht" sub="Heute wiegen" onClick={() => run({ kind: 'weight' })} />
              <MenuRow Icon={Ruler} color="#ff8473" title="Bauchumfang" sub="In Zentimetern messen" onClick={() => run({ kind: 'waist' })} />
            </div>
          </Sheet>
        )}
      </AnimatePresence>

      {action?.kind === 'food' && <AddFood date={todayStr()} meal={action.meal} startScan={action.scan} onClose={() => setAction(null)} />}
      {action?.kind === 'quick' && <QuickAddSheet date={todayStr()} meal={mealForNow()} onClose={() => setAction(null)} />}
      {(action?.kind === 'weight' || action?.kind === 'waist') && <MeasureSheet kind={action.kind} profile={profile} onClose={() => setAction(null)} />}
      {fasting && <Fasting onClose={() => setFasting(false)} profile={profile} />}
     </NavContext.Provider>
    </UpdateProvider>
  )
}

function useScrolled() {
  const [s, setS] = useState(false)
  useEffect(() => {
    const on = () => setS(window.scrollY > 6)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  return s
}

/** Schwebende Tab-Leiste aus Liquid Glass – die aktive Seite sitzt in einer helleren Linse */
function TabBar({ tab, go }: { tab: Tab; go: (t: Tab) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const glass = useLiquidGlass(ref, { radius: 31, bezel: 14, strength: 28 })
  return (
    <div ref={ref} className="lg tabbar" style={glass} role="tablist">
      {TABS.map(({ id, label, Icon }) => {
        const active = tab === id
        return (
          <button key={id} className={`tab ${active ? 'active' : ''}`} onClick={() => go(id)} role="tab" aria-selected={active}>
            {active && <motion.span layoutId="tab-lens" className="lens" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
            <Icon size={22} strokeWidth={active ? 2.4 : 2} />
            <span>{label}</span>
          </button>
        )
      })}
    </div>
  )
}

function AddButton({ onClick }: { onClick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const glass = useLiquidGlass(ref, { radius: 31, bezel: 12, strength: 20 })
  return (
    <motion.button ref={ref} whileTap={{ scale: 0.9 }} className="lg fab" style={glass} onClick={onClick} aria-label="Eintragen">
      <Plus size={28} strokeWidth={2.6} />
    </motion.button>
  )
}

/** Wie der Mini-Player bei Spotify – erscheint nur, solange gefastet wird */
function MiniPlayer({ fast, onOpen }: { fast: Fast; onOpen: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const glass = useLiquidGlass(ref, { radius: 18, bezel: 12, strength: 22 })
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const i = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(i)
  }, [])
  const h = Math.max(0, (now - fast.start) / 3600000)
  const pct = Math.min(1, h / fast.goalH)
  const done = h >= fast.goalH
  return (
    <motion.button ref={ref} className="lg mini" style={glass} onClick={onOpen}
      initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 14 }} transition={{ type: 'spring', stiffness: 380, damping: 34 }}>
      <Cover color="#b39dff" Icon={Timer} size={40} radius={8} />
      <span className="grow" style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <span className="t ellipsis">{done ? 'Fastenziel erreicht' : `Intervallfasten · ${fast.goalH}:${24 - fast.goalH}`}</span>
        <span className="s num ellipsis">{hm(h)} h gefastet · {done ? 'du darfst essen' : `noch ${hm(fast.goalH - h)} h`}</span>
      </span>
      <span className="num" style={{ fontWeight: 800, fontSize: '0.86rem' }}>{fmt(pct * 100)} %</span>
      <span className="mini-progress"><span style={{ display: 'block', height: '100%', width: `${pct * 100}%`, background: '#fff', borderRadius: 2 }} /></span>
    </motion.button>
  )
}

function hm(h: number) {
  const m = Math.max(0, Math.round(h * 60))
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

function MenuRow({ Icon, color, title, sub, onClick }: { Icon: typeof HomeIcon; color: string; title: string; sub: string; onClick: () => void }) {
  return (
    <Row
      cover={<Cover color={color} Icon={Icon} size={46} radius={8} />}
      title={title}
      sub={sub}
      onClick={() => { haptic('light'); onClick() }}
    />
  )
}
