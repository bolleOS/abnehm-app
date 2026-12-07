import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { CalendarDays, Coffee, Soup, Moon, Apple, Droplets, Minus, Timer } from 'lucide-react'
import { db, MEALS, shiftDate, todayStr, type Entry, type Meal, type Profile } from '../db'
import { EntrySheet, FoodThumb } from '../components/Sheets'
import { AnimatedNumber, fmt, toast } from '../components/ui'
import { UpdateBanner } from '../components/UpdateBanner'
import { Chips, Cover, PageHeader, Row, SectionTitle, Tile, WrappedHero, useNav } from '../components/Spotify'
import { CheckInCard } from '../components/CheckIn'
import { WrappedTeaser } from '../components/WrappedEntry'
import { sumEntries } from '../lib/stats'
import { haptic } from '../lib/native'
import AddFood from './AddFood'
import { useActiveFast } from './Fasting'

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
const PICK = 'pick'

export const MEAL_ICON = { fruehstueck: [Coffee, '#f5d56b'], mittag: [Soup, '#ff8473'], abend: [Moon, '#b39dff'], snack: [Apple, '#cdf564'] } as const

function dayLabel(d: string, long = false) {
  const dt = new Date(d + 'T12:00')
  return long ? `${dt.getDate()}.${dt.getMonth() + 1}.` : `${WD[dt.getDay()]} ${dt.getDate()}.`
}

export default function Home({ profile }: { profile: Profile }) {
  const today = todayStr()
  const [date, setDate] = useState(today)
  const [adding, setAdding] = useState<{ meal: Meal; scan?: boolean } | null>(null)
  const [editing, setEditing] = useState<Entry | null>(null)
  const pickRef = useRef<HTMLInputElement>(null)
  const nav = useNav()

  const entries = useLiveQuery(() => db.entries.where('date').equals(date).sortBy('createdAt'), [date]) ?? []
  const water = useLiveQuery(() => db.water.get(date), [date])?.value ?? 0
  const foodIds = entries.map((e) => e.foodId ?? 0).join(',')
  const foods = useLiveQuery(async () => {
    const ids = [...new Set(foodIds.split(',').map(Number).filter(Boolean))]
    const list = await db.foods.bulkGet(ids)
    return new Map(list.filter((f) => !!f).map((f) => [f!.id!, f!]))
  }, [foodIds])
  const activeFast = useActiveFast()

  const t = profile.targets
  const sum = sumEntries(entries)
  const left = t.kcal - sum.kcal
  const over = left < 0
  const accent = over ? '#ff8473' : '#8de8e6'
  const isToday = date === today

  const setWater = (ml: number) => {
    haptic('light')
    db.water.put({ date, value: Math.max(0, ml) })
  }

  const copyAllYesterday = async () => {
    const y = await db.entries.where('date').equals(shiftDate(date, -1)).toArray()
    if (!y.length) return toast('Am Vortag war nichts eingetragen', false)
    await db.entries.bulkAdd(y.map(({ id: _id, ...e }) => ({ ...e, date, createdAt: Date.now() })))
    haptic('success')
    toast(`${y.length} ${y.length === 1 ? 'Eintrag' : 'Einträge'} übernommen`)
  }

  // Tage als Chips wie oben bei Spotify: Heute · Gestern · Fr 4. … + Kalender
  const days = Array.from({ length: 7 }, (_, i) => shiftDate(today, -i))
  const chips: { id: string; label: ReactNode; icon?: boolean; aria?: string }[] = days.map((d, i) => ({ id: d, label: i === 0 ? 'Heute' : i === 1 ? 'Gestern' : dayLabel(d) }))
  if (!days.includes(date)) chips.push({ id: date, label: dayLabel(date, true) })
  chips.push({ id: PICK, label: <CalendarDays size={16} strokeWidth={2.3} />, icon: true, aria: 'Datum wählen' })
  const pick = (v: string) => {
    if (v !== PICK) return setDate(v)
    const el = pickRef.current as (HTMLInputElement & { showPicker?: () => void }) | null
    try {
      if (el?.showPicker) el.showPicker()
      else el?.click()
    } catch {
      el?.click()
    }
  }

  const weekday = new Date(date + 'T12:00').toLocaleDateString('de-DE', { weekday: 'long' })
  const macro = [
    ['Protein', sum.protein, t.protein],
    ['Kohlenhydrate', sum.carbs, t.carbs],
    ['Fett', sum.fat, t.fat],
  ] as const

  return (
    <>
      <PageHeader name={profile.name} tint={accent}>
        <Chips items={chips} value={date} onChange={pick} />
      </PageHeader>
      <input ref={pickRef} className="date-picker" type="date" max={today} value={date} tabIndex={-1} aria-hidden
        onChange={(e) => e.target.value && e.target.value <= today && setDate(e.target.value)} />

      <UpdateBanner />

      <WrappedHero
        accent={accent}
        palette={over ? 'ember' : 'classic'}
        seed={isToday ? 7 : 19}
        kicker={isToday ? (over ? 'Heute zu viel' : 'Heute übrig') : `${weekday} · ${over ? 'zu viel' : 'übrig'}`}
        value={<AnimatedNumber value={Math.abs(left)} />}
        unit="kcal"
        sub={`${fmt(sum.kcal)} von ${fmt(t.kcal)} kcal gegessen`}
        stats={macro.map(([label, v, max]) => ({
          label,
          value: <>{fmt(v)}<small> / {fmt(max)} g</small></>,
          progress: v / Math.max(1, max),
        }))}
      />

      {isToday && <CheckInCard profile={profile} />}
      {isToday && <WrappedTeaser profile={profile} />}

      <SectionTitle action={entries.length === 0 && date <= today ? 'Wie am Vortag' : undefined} onAction={copyAllYesterday}>Mahlzeiten</SectionTitle>
      <div className="sp-tiles">
        {MEALS.map((m) => {
          const kcal = entries.filter((e) => e.meal === m.id).reduce((s, e) => s + e.kcal, 0)
          const [Icon, color] = MEAL_ICON[m.id]
          return (
            <Tile key={m.id} color={color} Icon={Icon} title={m.label}
              sub={kcal ? <span className="num">{fmt(kcal)} kcal</span> : 'Hinzufügen'}
              onClick={() => setAdding({ meal: m.id })} />
          )
        })}
      </div>

      {entries.length > 0 && (
        <>
          <SectionTitle>{isToday ? 'Heute gegessen' : 'Gegessen'}</SectionTitle>
          <div className="sp-list">
            <AnimatePresence initial={false}>
              {entries.map((e) => {
                const meal = MEALS.find((m) => m.id === e.meal)
                const food = e.foodId != null ? foods?.get(e.foodId) : undefined
                return (
                  <motion.div key={e.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}>
                    <Row
                      cover={<FoodThumb food={food ?? { name: e.name, source: 'base' }} size={48} />}
                      title={e.name}
                      sub={<span className="num">{meal?.label}{e.amountG > 0 ? ` · ${fmt(e.amountG)} g` : ''} · P {fmt(e.protein)} · K {fmt(e.carbs)} · F {fmt(e.fat)}</span>}
                      right={<span className="num">{fmt(e.kcal)} kcal</span>}
                      onClick={() => setEditing(e)}
                    />
                  </motion.div>
                )
              })}
            </AnimatePresence>
          </div>
        </>
      )}

      <SectionTitle>Wasser & Fasten</SectionTitle>
      <div className="grid2">
        <div className="card tight" style={{ marginBottom: 0, display: 'flex', flexDirection: 'column' }}>
          <div className="row" style={{ gap: 10, marginBottom: 14 }}>
            <Cover color="#7cc7ff" Icon={Droplets} size={32} radius={6} />
            <span className="bold small">Wasser</span>
          </div>
          <div className="big-num" style={{ fontSize: '1.5rem' }}>{fmt(water / 1000, 2)}<span className="small muted" style={{ fontWeight: 650, letterSpacing: 0 }}> / {fmt(profile.waterGoalMl / 1000, 1)} l</span></div>
          <div className="bar" style={{ margin: '10px 0 14px' }}>
            <div style={{ width: `${Math.min(100, (water / profile.waterGoalMl) * 100)}%`, background: 'var(--water)' }} />
          </div>
          <div className="row" style={{ gap: 8, marginTop: 'auto' }}>
            <button className="icon-btn sm" onClick={() => setWater(water - 250)} aria-label="250 ml weniger"><Minus size={15} /></button>
            <button className="btn sm grow" onClick={() => setWater(water + 250)}>+ 250 ml</button>
          </div>
        </div>
        <FastingCard active={activeFast} onOpen={() => { haptic('light'); nav.fasting() }} />
      </div>

      {adding && <AddFood date={date} meal={adding.meal} startScan={adding.scan} onClose={() => setAdding(null)} />}
      <AnimatePresence>{editing && <EntrySheet entry={editing} onClose={() => setEditing(null)} />}</AnimatePresence>
    </>
  )
}

function FastingCard({ onOpen, active }: { onOpen: () => void; active: ReturnType<typeof useActiveFast> }) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!active) return
    const i = window.setInterval(() => tick((n) => n + 1), 30000)
    return () => window.clearInterval(i)
  }, [active])
  const h = active ? Math.max(0, (Date.now() - active.start) / 3600000) : 0
  return (
    <button className="card tight pressable" style={{ marginBottom: 0, textAlign: 'left', width: '100%', display: 'flex', flexDirection: 'column' }} onClick={onOpen}>
      <div className="row" style={{ gap: 10, marginBottom: 14 }}>
        <Cover color="#b39dff" Icon={Timer} size={32} radius={6} />
        <span className="bold small">Fasten</span>
      </div>
      {active ? (
        <>
          <div className="big-num" style={{ fontSize: '1.5rem' }}>{Math.floor(h)}:{String(Math.floor((h % 1) * 60)).padStart(2, '0')}<span className="small muted" style={{ fontWeight: 650, letterSpacing: 0 }}> / {active.goalH} h</span></div>
          <div className="bar" style={{ margin: '10px 0 14px' }}>
            <div style={{ width: `${Math.min(100, (h / active.goalH) * 100)}%`, background: 'var(--lilac)' }} />
          </div>
          <span className="btn sm" style={{ marginTop: 'auto', width: '100%' }}>Ansehen</span>
        </>
      ) : (
        <>
          <div className="big-num" style={{ fontSize: '1.5rem' }}>16:8</div>
          <div className="tiny muted" style={{ margin: '6px 0 14px', lineHeight: 1.35 }}>Optional – hilft gegen Abend-Snacks.</div>
          <span className="btn sm" style={{ marginTop: 'auto', width: '100%' }}>Starten</span>
        </>
      )}
    </button>
  )
}
