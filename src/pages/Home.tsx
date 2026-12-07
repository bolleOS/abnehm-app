import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, ChevronRight, Flame, Plus, Timer, Droplets, Minus, Lightbulb, Coffee, Soup, Moon, Apple, ScanLine, Scale } from 'lucide-react'
import { db, MEALS, mealForNow, shiftDate, todayStr, type Entry, type Meal, type Profile } from '../db'
import { EntrySheet } from '../components/Sheets'
import { AnimatedNumber, fmt, Ring, toast } from '../components/ui'
import { UpdateBanner } from '../components/UpdateBanner'
import { Actions, Balance, HeroGlow, IconCircle, Section, TopBar, useNav } from '../components/Revolut'
import { MeasureSheet } from './Body'
import { CheckInCard } from '../components/CheckIn'
import { WrappedTeaser } from '../components/WrappedEntry'
import { currentStreak, sumEntries } from '../lib/stats'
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
  const [adding, setAdding] = useState<{ meal: Meal; scan?: boolean } | null>(null)
  const [measure, setMeasure] = useState(false)
  const nav = useNav()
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


  const copyAllYesterday = async () => {
    const y = await db.entries.where('date').equals(shiftDate(date, -1)).toArray()
    if (!y.length) return toast('Gestern war nichts eingetragen', false)
    await db.entries.bulkAdd(y.map(({ id: _id, ...e }) => ({ ...e, date, createdAt: Date.now() })))
    haptic('success')
    toast(`${y.length} ${y.length === 1 ? 'Eintrag' : 'Einträge'} von gestern übernommen`)
  }

  const dateLabel = new Date(date + 'T12:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })

  const over = left < 0
  const macro = [
    ['Protein', sum.protein, t.protein, 'var(--protein)'],
    ['Kohlenhydrate', sum.carbs, t.carbs, 'var(--carbs)'],
    ['Fett', sum.fat, t.fat, 'var(--fat)'],
  ] as const

  return (
    <>
      <HeroGlow tone={over ? 'red' : date !== today ? 'violet' : 'blue'} />
      <TopBar profile={profile} right={
        <button className="rv-round wide" onClick={() => nav.go('statistik')} aria-label="Serie">
          <Flame size={15} strokeWidth={2.4} color={streak > 0 ? '#ffb199' : undefined} /> <span className="num">{streak}</span>
        </button>
      } />

      <Balance
        label={date === today ? (over ? 'Heute zu viel' : 'Heute übrig') : `${dateLabel.split(',')[0]} · ${over ? 'zu viel' : 'übrig'}`}
        value={<AnimatedNumber value={Math.abs(left)} />}
        unit="kcal"
        sub={`${fmt(sum.kcal)} von ${fmt(t.kcal)} gegessen`}
        onSub={date !== today ? () => setDate(today) : undefined}
      />

      <Actions items={[
        { Icon: Plus, label: 'Essen', onClick: () => setAdding({ meal: mealForNow() }) },
        { Icon: ScanLine, label: 'Scannen', onClick: () => setAdding({ meal: mealForNow(), scan: true }) },
        { Icon: Droplets, label: 'Wasser', onClick: () => { setWater(water + 250); toast(`+ 250 ml · ${fmt((water + 250) / 1000, 2)} l heute`) } },
        { Icon: Scale, label: 'Wiegen', onClick: () => setMeasure(true) },
      ]} />

      <UpdateBanner />
      {date === today && <WrappedTeaser profile={profile} />}

      {/* Woche */}
      <div className="card" style={{ padding: '12px 8px' }}>
        <div className="row" style={{ gap: 2 }}>
          <button className="rv-plus" onClick={() => setDate(shiftDate(date, -7))} aria-label="Woche zurück"><ChevronLeft size={17} /></button>
          <div className="week grow" style={{ marginBottom: 0 }}>
            {WD.map((wd, i) => {
              const d = shiftDate(ws, i)
              const kcal = weekTotals[d] ?? 0
              const future = d > today
              return (
                <button key={d} className={`day ${d === date ? 'active' : ''} ${future ? 'future' : ''}`} onClick={() => { haptic('light'); setDate(d) }}>
                  {wd}
                  <Ring value={kcal} max={t.kcal} size={30} stroke={3}>
                    <span className="n" style={{ fontSize: '0.78rem', color: d === today ? '#6f9bff' : undefined }}>{Number(d.slice(8))}</span>
                  </Ring>
                </button>
              )
            })}
          </div>
          <button className="rv-plus" onClick={() => setDate(shiftDate(date, 7))} aria-label="Woche vor"><ChevronRight size={17} /></button>
        </div>
      </div>

      {/* Makros */}
      <Section title="Makros" flush>
        <div className="stack" style={{ gap: 14, marginTop: 8 }}>
          {macro.map(([label, v, max, color]) => (
            <div key={label}>
              <div className="spread small" style={{ marginBottom: 6 }}>
                <span className="text-2">{label}</span>
                <span className="num"><b style={{ fontFamily: 'var(--num)' }}>{fmt(v)}</b><span className="muted"> / {fmt(max)} g</span></span>
              </div>
              <div className="bar" style={{ height: 5 }}><div style={{ width: `${Math.min(100, (v / Math.max(1, max)) * 100)}%`, background: color }} /></div>
            </div>
          ))}
        </div>
      </Section>

      {date === today && <CheckInCard profile={profile} />}

      {/* Mahlzeiten */}
      <Section title="Mahlzeiten" action={entries.length === 0 && date <= today ? "Wie gestern" : undefined} onAction={copyAllYesterday}>
        {MEALS.map((m) => {
          const list = entries.filter((e) => e.meal === m.id)
          const kcal = list.reduce((s, e) => s + e.kcal, 0)
          const goal = Math.round((t.kcal * m.share) / 10) * 10
          const [Icon, color] = MEAL_ICON[m.id]
          return (
            <div key={m.id}>
              <div className="rv-row" onClick={() => { haptic('light'); setAdding({ meal: m.id }) }} role="button">
                <IconCircle Icon={Icon} color={color} />
                <div className="grow">
                  <div className="t">{m.label}</div>
                  <div className="s num">{list.length ? `${list.length} ${list.length === 1 ? 'Eintrag' : 'Einträge'} · ` : ''}empfohlen {fmt(goal)} kcal</div>
                </div>
                <span className="r" style={{ color: kcal > goal * 1.15 ? 'var(--warn)' : kcal ? undefined : 'var(--muted)' }}>{fmt(kcal)}</span>
                <span className="rv-plus" aria-label={`${m.label} hinzufügen`}><Plus size={16} strokeWidth={2.6} /></span>
              </div>
              <AnimatePresence initial={false}>
                {list.map((e) => (
                  <motion.div key={e.id} className="rv-sub" onClick={() => setEditing(e)}
                    initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                    <div className="grow">
                      <div className="t ellipsis">{e.name}</div>
                      <div className="s num">{e.amountG > 0 ? `${fmt(e.amountG)} g · ` : ''}P {fmt(e.protein)} · K {fmt(e.carbs)} · F {fmt(e.fat)}</div>
                    </div>
                    <span className="r">{fmt(e.kcal)}</span>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )
        })}
      </Section>

      {/* Wasser & Fasten */}
      <div className="grid2">
        <div className="card tight" style={{ marginBottom: 0 }}>
          <div className="row" style={{ marginBottom: 10 }}>
            <IconCircle Icon={Droplets} color="#7cc7ff" size={30} />
            <span className="bold small">Wasser</span>
          </div>
          <div className="display num" style={{ fontSize: '1.45rem' }}>{fmt(water / 1000, 2)} <span className="small muted">/ {fmt(profile.waterGoalMl / 1000, 1)} l</span></div>
          <div className="bar" style={{ margin: '10px 0 12px', height: 5 }}>
            <div style={{ width: `${Math.min(100, (water / profile.waterGoalMl) * 100)}%`, background: 'var(--water)' }} />
          </div>
          <div className="row">
            <button className="rv-plus" onClick={() => setWater(water - 250)} aria-label="Weniger"><Minus size={15} /></button>
            <button className="btn sm grow" onClick={() => setWater(water + 250)}>+ 250 ml</button>
          </div>
        </div>
        <FastingMini onOpen={() => setFasting(true)} active={activeFast} />
      </div>

      {/* Tipp des Tages */}
      <div className="card tight" style={{ marginTop: 12, display: 'flex', gap: 12 }}>
        <IconCircle Icon={Lightbulb} color="#f5d56b" />
        <div>
          <div className="eyebrow" style={{ marginBottom: 2 }}>Tipp des Tages</div>
          <div className="bold small">{tip[0]}</div>
          <div className="tiny text-2" style={{ marginTop: 2 }}>{tip[1]}</div>
        </div>
      </div>

      {adding && <AddFood date={date} meal={adding.meal} startScan={adding.scan} onClose={() => setAdding(null)} />}
      <AnimatePresence>{editing && <EntrySheet entry={editing} onClose={() => setEditing(null)} />}</AnimatePresence>
      {measure && <MeasureSheet kind="weight" profile={profile} onClose={() => setMeasure(false)} />}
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
        <IconCircle Icon={Timer} color="#b39dff" size={30} />
        <span className="bold small">Fasten</span>
      </div>
      {active ? (
        <>
          <div className="display num" style={{ fontSize: '1.45rem' }}>{Math.floor(h)}:{String(Math.floor((h % 1) * 60)).padStart(2, '0')} <span className="small muted">h</span></div>
          <div className="bar" style={{ margin: '10px 0 12px' }}>
            <div style={{ width: `${Math.min(100, (h / active.goalH) * 100)}%`, background: 'linear-gradient(90deg, #b39dff, #b39dff)' }} />
          </div>
          <div className="tiny muted">Ziel {active.goalH} h</div>
        </>
      ) : (
        <>
          <div className="display" style={{ fontSize: '1.45rem' }}>16:8</div>
          <div className="tiny muted" style={{ marginTop: 10, lineHeight: 1.35 }}>Intervallfasten starten – optional, hilft vielen gegen Abend-Snacks.</div>
        </>
      )}
    </button>
  )
}

const MEAL_ICON = { fruehstueck: [Coffee, '#f5d56b'], mittag: [Soup, '#ff8473'], abend: [Moon, '#b39dff'], snack: [Apple, '#cdf564'] } as const
