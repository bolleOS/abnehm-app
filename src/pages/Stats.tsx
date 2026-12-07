import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'motion/react'
import { Bar, BarChart, Cell, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Flame, Trophy, TrendingDown, Target } from 'lucide-react'
import { db, todayStr, type Profile } from '../db'
import { achievements, currentStreak, dailyTotals, longestStreak, type Achievement } from '../lib/stats'
import { calculate } from '../lib/calc'
import { fmt, Segmented, Sheet } from '../components/ui'
import { TdeeCard, useCheckIn } from '../components/CheckIn'
import { WrappedButton } from '../components/WrappedEntry'
import { Balance, HeroGlow, TopBar } from '../components/Revolut'

const tooltipStyle = { background: '#161c19', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, fontSize: 13 }

export default function Stats({ profile }: { profile: Profile }) {
  const [range, setRange] = useState<7 | 30>(7)
  const [ach, setAch] = useState<Achievement | null>(null)
  const totals = useLiveQuery(() => dailyTotals(range), [range]) ?? []
  const streaks = useLiveQuery(async () => ({ cur: await currentStreak(), best: await longestStreak() }), []) ?? { cur: 0, best: 0 }
  const achs = useLiveQuery(() => achievements(profile), [profile]) ?? []
  const latestWeight = useLiveQuery(() => db.weights.orderBy('date').last(), [])?.value ?? profile.startWeight

  const t = profile.targets
  // Für Durchschnitte nur abgeschlossene Tage (heute läuft noch), außer es gibt nur heute
  const past = totals.filter((d) => d.count > 0 && d.date < todayStr())
  const logged = past.length ? past : totals.filter((d) => d.count > 0)
  const n = logged.length || 1
  const avg = {
    kcal: logged.reduce((s, d) => s + d.kcal, 0) / n,
    protein: logged.reduce((s, d) => s + d.protein, 0) / n,
    carbs: logged.reduce((s, d) => s + d.carbs, 0) / n,
    fat: logged.reduce((s, d) => s + d.fat, 0) / n,
  }
  const tdee = calculate({ sex: profile.sex, age: profile.age, heightCm: profile.heightCm, weightKg: latestWeight, goalWeight: profile.goalWeight, activity: profile.activity, sessionsPerWeek: profile.sessionsPerWeek, paceKg: profile.paceKg }).tdee
  // gemessener Verbrauch, sobald genug Daten da sind – sonst Formel
  const checkIn = useCheckIn(profile)
  const realTdee = checkIn?.result.ready ? checkIn.result.tdee : tdee
  const deficit = past.reduce((s, d) => s + (realTdee - d.kcal), 0)
  const fatKg = Math.max(0, deficit / 7700)
  const inTarget = logged.filter((d) => Math.abs(d.kcal - t.kcal) <= t.kcal * 0.1).length

  const chart = totals.map((d) => ({
    label: new Date(d.date + 'T12:00').toLocaleDateString('de-DE', range === 7 ? { weekday: 'short' } : { day: 'numeric' }),
    kcal: Math.round(d.kcal),
    over: d.kcal > t.kcal * 1.05,
  }))

  const pk = avg.protein * 4, ck = avg.carbs * 4, fk = avg.fat * 9
  const macroData = [
    { name: 'Protein', value: pk, color: '#b39dff' },
    { name: 'Kohlenhydrate', value: ck, color: '#8de8e6' },
    { name: 'Fett', value: fk, color: '#ff8473' },
  ]
  const macroTotal = pk + ck + fk || 1
  const unlocked = achs.filter((a) => a.on).length

  return (
    <>
      <HeroGlow tone="green" />
      <TopBar profile={profile} />
      <Balance label={`Ø pro Tag · letzte ${range} Tage`} value={fmt(avg.kcal)} unit="kcal" sub={`Ziel ${fmt(t.kcal)} kcal`} />
      <div style={{ width: 200, margin: '0 auto 22px' }}>
        <Segmented value={range} onChange={setRange} options={[[7, '7 Tage'], [30, '30 Tage']]} />
      </div>

      <div className="grid2" style={{ marginBottom: 14 }}>
        <KPI Icon={Target} color="#cdf564" label="Ø Kalorien" value={fmt(avg.kcal)} sub={`Ziel ${fmt(t.kcal)}`} />
        <KPI Icon={TrendingDown} color="#8de8e6" label="Defizit ≈ Fett" value={`${fmt(fatKg, 1)} kg`} sub={past.length ? `${fmt(deficit)} kcal · ohne heute` : "ab morgen"} />
        <KPI Icon={Flame} color="#5fc6e8" label="Serie" value={`${streaks.cur} ${streaks.cur === 1 ? 'Tag' : 'Tage'}`} sub={`Rekord ${streaks.best}`} />
        <KPI Icon={Trophy} color="#8de8e6" label="Im Ziel" value={`${inTarget}/${logged.length}`} sub="Tage ±10 %" />
      </div>

      <WrappedButton profile={profile} />
      <TdeeCard profile={profile} />

      <div className="card">
        <div className="card-head"><h2>Kalorien pro Tag</h2><span className="badge">Ziel {fmt(t.kcal)}</span></div>
        {logged.length === 0 ? (
          <div className="empty"><div className="big-emoji">📊</div>Sobald du Essen einträgst, siehst du hier deinen Verlauf.</div>
        ) : (
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={chart} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="barg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ff8473" /><stop offset="100%" stopColor="#8de8e6" /></linearGradient>
                <linearGradient id="baro" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8de8e6" /><stop offset="100%" stopColor="#ff5d5d" /></linearGradient>
              </defs>
              <XAxis dataKey="label" stroke="#7d8983" fontSize={11} tickLine={false} axisLine={false} interval={range === 7 ? 0 : 4} />
              <YAxis stroke="#7d8983" fontSize={11} tickLine={false} axisLine={false} domain={[0, (m: number) => Math.ceil(Math.max(m, t.kcal) * 1.1 / 500) * 500]} />
              <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} contentStyle={tooltipStyle} formatter={(v) => [`${fmt(Number(v))} kcal`, 'Gegessen']} />
              <ReferenceLine y={t.kcal} stroke="rgba(255,255,255,0.35)" strokeDasharray="4 4" />
              <Bar dataKey="kcal" radius={[8, 8, 3, 3]} maxBarSize={28}>
                {chart.map((d, i) => <Cell key={i} fill={d.over ? 'url(#baro)' : 'url(#barg)'} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="card">
        <h2 style={{ marginBottom: 12 }}>Makro-Verteilung</h2>
        <div className="row" style={{ gap: 18 }}>
          <div style={{ width: 120, height: 120, position: 'relative', flexShrink: 0 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie data={macroData} dataKey="value" innerRadius={40} outerRadius={58} paddingAngle={3} stroke="none" startAngle={90} endAngle={-270}>
                  {macroData.map((m) => <Cell key={m.name} fill={m.color} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="ring-label"><span className="tiny muted">Ø</span><span className="bold num">{fmt(avg.kcal)}</span></div>
          </div>
          <div className="grow stack" style={{ gap: 10 }}>
            {[
              ['Protein', avg.protein, t.protein, '#b39dff', pk],
              ['Kohlenhydrate', avg.carbs, t.carbs, '#8de8e6', ck],
              ['Fett', avg.fat, t.fat, '#ff8473', fk],
            ].map(([l, v, goal, c, k]) => (
              <div key={l as string}>
                <div className="spread tiny">
                  <span className="row bold" style={{ gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: c as string }} />{l as string}</span>
                  <span className="muted num">{Math.round(((k as number) / macroTotal) * 100)} %</span>
                </div>
                <div className="small num" style={{ marginLeft: 14 }}><b>Ø {fmt(v as number)} g</b><span className="muted"> / Ziel {goal as number} g</span></div>
              </div>
            ))}
            {avg.protein < t.protein * 0.8 && logged.length > 0 && <div className="tiny" style={{ color: 'var(--warn)' }}>Tipp: Etwas mehr Protein hält dich satter und schützt die Muskeln.</div>}
          </div>
        </div>
      </div>

      <div className="section-title">
        <h2>Erfolge</h2>
        <span className="badge accent">{unlocked} / {achs.length}</span>
      </div>
      <div className="badge-grid">
        {achs.map((a, i) => (
          <motion.button key={a.id} className={`ach pressable ${a.on ? 'on' : ''}`} onClick={() => setAch(a)}
            initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.02 }}>
            <div className="ico">{a.icon}</div>
            <div className="t">{a.title}</div>
            {!a.on && a.progress != null && a.progress > 0 && (
              <div className="bar" style={{ width: '70%', height: 4 }}><div style={{ width: `${a.progress * 100}%`, background: 'var(--grad)' }} /></div>
            )}
          </motion.button>
        ))}
      </div>

      {ach && (
        <Sheet onClose={() => setAch(null)}>
          <div className="center stack" style={{ alignItems: 'center', paddingBottom: 8 }}>
            <div className={`ach ${ach.on ? 'on' : ''}`} style={{ border: 'none', background: 'none', padding: 0 }}>
              <div className="ico" style={{ width: 88, height: 88, fontSize: '2.8rem', borderRadius: 28 }}>{ach.icon}</div>
            </div>
            <h2>{ach.title}</h2>
            <div className="text-2">{ach.desc}</div>
            <span className={`badge ${ach.on ? 'accent' : ''}`}>{ach.on ? 'Freigeschaltet 🎉' : `${Math.round((ach.progress ?? 0) * 100)} % geschafft`}</span>
          </div>
        </Sheet>
      )}
    </>
  )
}

function KPI({ Icon, color, label, value, sub }: { Icon: typeof Flame; color: string; label: string; value: string; sub: string }) {
  return (
    <div className="card tight" style={{ marginBottom: 0 }}>
      <div className="row" style={{ gap: 8, marginBottom: 8 }}>
        <span style={{ width: 30, height: 30, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: `color-mix(in srgb, ${color} 22%, transparent)`, color }}><Icon size={15} strokeWidth={2.3} /></span>
        <span className="tiny muted bold">{label}</span>
      </div>
      <div className="big-num num" style={{ fontSize: '1.6rem', color }}>{value}</div>
      <div className="tiny muted num">{sub}</div>
    </div>
  )
}
