import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, ChevronRight, Copy, Flame, Plus, Timer, Droplets, Minus, Lightbulb, Coffee, Soup, Moon, Apple } from 'lucide-react'
import { db, MEALS, shiftDate, todayStr, type Entry, type Meal, type Profile } from '../db'
import { EntrySheet } from '../components/Sheets'
import { AnimatedNumber, fmt, MacroBar, Ring, toast } from '../components/ui'
import { UpdateBanner } from '../components/UpdateBanner'
import { Thermal } from '../components/Art'
import { CheckInCard } from '../components/CheckIn'
import { WrappedTeaser } from '../components/WrappedEntry'
import { currentStreak, greeting, sumEntries } from '../lib/stats'
import { haptic } from '../lib/native'
import { TIPS } from '../lib/tips'
import AddFood from './AddFood'
import Fasting, { useActiveFast } from './Fasting'

const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

function weekStart(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  const wd = (new Date(y, m - 1, d).getDay() + 6) % 7
  return shiftDate(date, -wd)
}

export default function Home({ profile }: { profile: Profile }) {
  const today = todayStr()
  const [date, setDate] = useState(today)
  const [adding, setAdding] = useState<Meal | null>(null)
  const [editing, setEditing] = useState<Entry | null>(null)
  const [fasting, setFasting] = useState(false)

  const entries = useLiveQuery(() => db.entries.where('date').equals(date).sortBy('createdAt'), [date]) ?? []
  const water = useLiveQuery(() => db.water.get(date), [date])?.value ?? 0
  const streak = useLiveQuery(() => currentStreak(), [entries.length]) ?? 0
  const ws = weekStart(date)
  const weekTotals = useLiveQuery(async () => {
    const list = await db.entries.where('date').between(ws, shiftDate(ws, 6), true, true).toArray()
    const map: Record<string, number> = {}
    for (const e of list) map[e.date] = (map[e.date] ?? 0) + e.kcal
    return map
  }, [ws, entries.length]) ?? {}
  const activeFast = useActiveFast()

  const t = profile.targets
  const sum = sumEntries(entries)
  const left = t.kcal - sum.kcal
  const tip = useMemo(() => TIPS[Math.floor(Date.now() / 86400000) % TIPS.length], [])

  const setWater = (ml: number) => {
    haptic('light')
    db.water.put({ date, value: Math.max(0, ml) })
  }

  const copyYesterday = async (meal: Meal) => {
    const y = await db.entries.where('date').equals(shiftDate(date, -1)).filter((e) => e.meal === meal).toArray()
    if (!y.length) return toast('Gestern war hier nichts eingetragen', false)
    await db.entries.bulkAdd(y.map(({ id: _id, ...e }) => ({ ...e, date, createdAt: Date.now() })))
    haptic('success')
    toast(`${y.length} ${y.length === 1 ? 'Eintrag' : 'Einträge'} übernommen`)
  }

  const dateLabel = new Date(date + 'T12:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <>
      <div style={{ margin: '8px 2px 18px' }}>
        <div className="spread" style={{ minHeight: 30 }}>
          <div className="eyebrow">{date === today ? new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) : dateLabel.split(',')[0]}</div>
          <motion.div className="badge" style={{ padding: '5px 10px', fontSize: '0.8rem', background: streak > 0 ? 'rgba(255,132,115,0.13)' : undefined, color: streak > 0 ? 'var(--coral)' : undefined }}
          initial={{ scale: 0.8 }} animate={{ scale: 1 }}>
          <Flame size={16} /> <span className="num">{streak}</span> {streak === 1 ? 'Tag' : 'Tage'}
          </motion.div>
        </div>
        <h1>{date === today ? greeting(profile.name) : dateLabel.split(', ')[1]}</h1>
      </div>

      <UpdateBanner />
      {date === today && <WrappedTeaser profile={profile} />}

      {/* Wochenleiste */}
      <div className="row" style={{ gap: 4, marginBottom: 4 }}>
        <button className="icon-btn sm" onClick={() => setDate(shiftDate(date, -7))} aria-label="Woche zurück"><ChevronLeft size={18} /></button>
        <div className="week grow" style={{ marginBottom: 0 }}>
          {WD.map((wd, i) => {
            const d = shiftDate(ws, i)
            const kcal = weekTotals[d] ?? 0
            const future = d > today
            return (
              <button key={d} className={`day ${d === date ? 'active' : ''} ${future ? 'future' : ''}`} onClick={() => { haptic('light'); setDate(d) }}>
                {wd}
                <Ring value={kcal} max={t.kcal} size={30} stroke={3.5}>
                  <span className="n" style={{ fontSize: '0.78rem', color: d === today ? 'var(--accent)' : undefined }}>{Number(d.slice(8))}</span>
                </Ring>
              </button>
            )
          })}
        </div>
        <button className="icon-btn sm" onClick={() => setDate(shiftDate(date, 7))} aria-label="Woche vor"><ChevronRight size={18} /></button>
      </div>
      {date !== today && (
        <div className="center" style={{ margin: '6px 0 4px' }}>
          <button className="btn sm ghost" style={{ color: 'var(--accent)' }} onClick={() => setDate(today)}>Zurück zu heute</button>
        </div>
      )}

      {/* Hauptkarte */}
      <div className="card hero" style={{ marginTop: 12, paddingTop: 34 }}>
        <Thermal seed={Number(date.replace(/-/g, '')) % 997} edge="top" reach={0.3} palette={left < 0 ? 'ember' : 'classic'} heat={0.75 + 0.35 * Math.min(1, sum.kcal / Math.max(1, t.kcal))} live speed={0.6} />
        <div className="row" style={{ justifyContent: 'space-around', alignItems: 'center' }}>
          <div className="stat center"><span className="v num"><AnimatedNumber value={sum.kcal} /></span><span className="l">gegessen</span></div>
          <Ring value={sum.kcal} max={t.kcal} size={176} stroke={14} track="rgba(255,255,255,0.1)">
            <span className="big-num" style={{ fontSize: '2.15rem', color: left < 0 ? 'var(--coral)' : undefined }}>
              <AnimatedNumber value={Math.abs(left)} />
            </span>
            <span className="small" style={{ marginTop: 6, color: 'var(--text-2)' }}>{left < 0 ? 'kcal zu viel' : 'kcal übrig'}</span>
          </Ring>
          <div className="stat center"><span className="v num">{fmt(t.kcal)}</span><span className="l">Ziel</span></div>
        </div>
        <div className="grid3" style={{ marginTop: 18, gap: 14 }}>
          <MacroBar label="Protein" value={sum.protein} max={t.protein} from="var(--protein)" to="var(--protein-2)" />
          <MacroBar label="Kohlenh." value={sum.carbs} max={t.carbs} from="var(--carbs)" to="var(--carbs-2)" />
          <MacroBar label="Fett" value={sum.fat} max={t.fat} from="var(--fat)" to="var(--fat-2)" />
        </div>
      </div>

      {date === today && <CheckInCard profile={profile} />}

      {/* Mahlzeiten */}
      <div className="section-title"><h2>Mahlzeiten</h2></div>
      {MEALS.map((m) => {
        const list = entries.filter((e) => e.meal === m.id)
        const kcal = list.reduce((s, e) => s + e.kcal, 0)
        const goal = Math.round((t.kcal * m.share) / 10) * 10
        return (
          <motion.div layout className="card tight" key={m.id} style={{ paddingBottom: list.length ? 6 : 14 }}>
            <div className="row">
              <MealIcon id={m.id} />
              <div className="grow">
                <h3>{m.label}</h3>
                <div className="tiny muted num">{fmt(kcal)} / {fmt(goal)} kcal empfohlen</div>
                <div className="bar" style={{ height: 4, marginTop: 6 }}>
                  <div style={{ width: `${Math.min(100, (kcal / goal) * 100)}%`, background: kcal > goal * 1.15 ? 'var(--warn)' : 'var(--grad)' }} />
                </div>
              </div>
              <motion.button whileTap={{ scale: 0.85 }} className="icon-btn accent round sm" onClick={() => { haptic('light'); setAdding(m.id) }} aria-label={`${m.label} hinzufügen`}>
                <Plus size={18} strokeWidth={2.6} />
              </motion.button>
            </div>
            <AnimatePresence initial={false}>
              {list.map((e) => (
                <motion.div key={e.id} className="entry" onClick={() => setEditing(e)}
                  initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                  <div className="grow">
                    <div className="ellipsis" style={{ fontWeight: 600 }}>{e.name}</div>
                    <div className="tiny muted num">
                      {e.amountG > 0 ? `${fmt(e.amountG)} g · ` : ''}P {fmt(e.protein)} · K {fmt(e.carbs)} · F {fmt(e.fat)}
                    </div>
                  </div>
                  <span className="kcal-pill num">{fmt(e.kcal)}</span>
                </motion.div>
              ))}
            </AnimatePresence>
            {list.length === 0 && (
              <button className="btn sm ghost" style={{ marginTop: 8, color: 'var(--muted)', padding: '4px 0', minHeight: 28 }} onClick={() => copyYesterday(m.id)}>
                <Copy size={14} /> Wie gestern
              </button>
            )}
          </motion.div>
        )
      })}

      {/* Wasser & Fasten */}
      <div className="grid2" style={{ marginTop: 4 }}>
        <div className="card tight" style={{ marginBottom: 0 }}>
          <div className="row" style={{ marginBottom: 10 }}>
            <Droplets size={18} color="var(--water)" />
            <span className="bold small">Wasser</span>
          </div>
          <div className="display num" style={{ fontSize: '1.5rem', fontWeight: 800 }}>{fmt(water / 1000, 2)} <span className="small muted">/ {fmt(profile.waterGoalMl / 1000, 1)} l</span></div>
          <div className="bar" style={{ margin: '10px 0 12px' }}>
            <div style={{ width: `${Math.min(100, (water / profile.waterGoalMl) * 100)}%`, background: 'var(--water)' }} />
          </div>
          <div className="row">
            <button className="icon-btn sm" onClick={() => setWater(water - 250)} aria-label="Weniger"><Minus size={16} /></button>
            <button className="btn sm grow" style={{ background: 'rgba(124,199,255,0.14)', color: 'var(--water)' }} onClick={() => setWater(water + 250)}>+ 250 ml</button>
          </div>
        </div>
        <FastingMini onOpen={() => setFasting(true)} active={activeFast} />
      </div>

      {/* Tipp des Tages */}
      <div className="card tight" style={{ marginTop: 14, display: 'flex', gap: 12 }}>
        <div className="thumb" style={{ color: 'var(--gold)' }}><Lightbulb size={20} /></div>
        <div>
          <div className="eyebrow" style={{ marginBottom: 2 }}>Tipp des Tages</div>
          <div className="bold small">{tip[0]}</div>
          <div className="tiny text-2" style={{ marginTop: 2 }}>{tip[1]}</div>
        </div>
      </div>

      {adding && <AddFood date={date} meal={adding} onClose={() => setAdding(null)} />}
      <AnimatePresence>{editing && <EntrySheet entry={editing} onClose={() => setEditing(null)} />}</AnimatePresence>
      {fasting && <Fasting onClose={() => setFasting(false)} profile={profile} />}
    </>
  )
}

function FastingMini({ onOpen, active }: { onOpen: () => void; active: ReturnType<typeof useActiveFast> }) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!active) return
    const i = window.setInterval(() => tick((n) => n + 1), 30000)
    return () => window.clearInterval(i)
  }, [active])
  const h = active ? (Date.now() - active.start) / 3600000 : 0
  return (
    <button className="card tight pressable" style={{ marginBottom: 0, textAlign: 'left', width: '100%' }} onClick={onOpen}>
      <div className="row" style={{ marginBottom: 10 }}>
        <Timer size={18} color="var(--protein-2)" />
        <span className="bold small">Fasten</span>
      </div>
      {active ? (
        <>
          <div className="display num" style={{ fontSize: '1.5rem', fontWeight: 800 }}>{Math.floor(h)}:{String(Math.floor((h % 1) * 60)).padStart(2, '0')} <span className="small muted">h</span></div>
          <div className="bar" style={{ margin: '10px 0 12px' }}>
            <div style={{ width: `${Math.min(100, (h / active.goalH) * 100)}%`, background: 'linear-gradient(90deg, #b39dff, #b39dff)' }} />
          </div>
          <div className="tiny muted">Ziel {active.goalH} h</div>
        </>
      ) : (
        <>
          <div className="display" style={{ fontSize: '1.5rem', fontWeight: 800 }}>16:8</div>
          <div className="tiny muted" style={{ marginTop: 10, lineHeight: 1.35 }}>Intervallfasten starten – optional, hilft vielen gegen Abend-Snacks.</div>
        </>
      )}
    </button>
  )
}

const MEAL_ICON = { fruehstueck: [Coffee, '#f5d56b'], mittag: [Soup, '#ff8473'], abend: [Moon, '#b39dff'], snack: [Apple, '#cdf564'] } as const

function MealIcon({ id }: { id: keyof typeof MEAL_ICON }) {
  const [Icon, color] = MEAL_ICON[id]
  return (
    <div className="thumb" style={{ width: 40, height: 40, borderRadius: 11, background: color, color: '#000' }}>
      <Icon size={20} strokeWidth={2.2} />
    </div>
  )
}
