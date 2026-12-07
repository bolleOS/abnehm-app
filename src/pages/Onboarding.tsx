import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, ScanLine, LineChart, ShieldCheck } from 'lucide-react'
import { db, todayStr } from '../db'
import { ACTIVITIES, bmi, calculate, type Activity, type Sex } from '../lib/calc'
import { ACTIVITY_EMOJI, PACES, ResultCard } from '../components/ProfileForm'
import { fmt, NumInput, Switch } from '../components/ui'
import { haptic } from '../lib/native'
import { DEFAULT_REMINDERS, syncReminders } from '../lib/reminders'

interface V {
  name: string
  sex: Sex
  age?: number
  heightCm?: number
  weightKg?: number
  goalWeight?: number
  waistCm?: number
  activity: Activity
  sessionsPerWeek: number
  paceKg: number
  reminders: boolean
}

const STEPS = 8

export default function Onboarding() {
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [v, setV] = useState<V>({ name: '', sex: 'm', activity: 'stehend', sessionsPerWeek: 3, paceKg: 0.5, reminders: true })
  const set = <K extends keyof V>(k: K, val: V[K]) => setV((p) => ({ ...p, [k]: val }))

  const valid = [
    true,
    true,
    !!(v.age && v.age >= 14 && v.age <= 99 && v.heightCm && v.heightCm >= 120 && v.heightCm <= 230),
    !!(v.weightKg && v.weightKg >= 35 && v.goalWeight && v.goalWeight >= 35),
    true,
    true,
    true,
    true,
  ][step]

  const next = () => {
    haptic('light')
    setDir(1)
    if (step === 3 && v.goalWeight && v.weightKg && v.goalWeight >= v.weightKg) {
      // Ziel über Gewicht: trotzdem ok, aber Tempo auf 0 nicht sinnvoll -> weiter
    }
    if (step < STEPS - 1) setStep(step + 1)
    else finish()
  }
  const back = () => {
    setDir(-1)
    setStep(Math.max(0, step - 1))
  }

  const finish = async () => {
    const r = calculate({ sex: v.sex, age: v.age!, heightCm: v.heightCm!, weightKg: v.weightKg!, goalWeight: v.goalWeight!, activity: v.activity, sessionsPerWeek: v.sessionsPerWeek, paceKg: v.paceKg })
    const date = todayStr()
    const reminders = v.reminders ? DEFAULT_REMINDERS : { ...DEFAULT_REMINDERS, weigh: { ...DEFAULT_REMINDERS.weigh, on: false }, meals: { on: false } }
    haptic('success')
    await db.transaction('rw', [db.profile, db.weights, db.waists], async () => {
      await db.profile.put({
        id: 1,
        name: v.name.trim() || undefined,
        sex: v.sex, age: v.age!, heightCm: v.heightCm!,
        startWeight: v.weightKg!, startWaist: v.waistCm, goalWeight: v.goalWeight!,
        activity: v.activity, sessionsPerWeek: v.sessionsPerWeek, paceKg: v.paceKg,
        targets: { kcal: r.kcal, protein: r.protein, carbs: r.carbs, fat: r.fat },
        customTargets: false,
        waterGoalMl: Math.min(3500, Math.round((v.weightKg! * 35) / 250) * 250),
        reminders,
        fasting: { hours: 16 },
        createdAt: date,
      })
      await db.weights.put({ date, value: v.weightKg! })
      if (v.waistCm) await db.waists.put({ date, value: v.waistCm })
    })
    syncReminders(reminders).catch(() => {})
  }

  const suggestedGoal = v.heightCm ? Math.round(24.9 * (v.heightCm / 100) ** 2) : undefined

  let body: ReactNode
  switch (step) {
    case 0:
      body = (
        <div className="stack center" style={{ alignItems: 'center', paddingTop: '8vh', gap: 18 }}>
          <motion.div initial={{ scale: 0.6, rotate: -10, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 14 }}
            style={{ width: 108, height: 108, borderRadius: 34, background: 'var(--grad)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 20px 60px -10px rgba(205, 245, 100,0.6)' }}>
            <svg width="62" height="62" viewBox="0 0 24 24" fill="none" stroke="#03140a" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v14M6 12l6 6 6-6" /></svg>
          </motion.div>
          <h1 style={{ fontSize: '2.2rem', lineHeight: 1.1 }}>Weniger Bauch.<br /><span className="grad-text">Mehr du.</span></h1>
          <div className="text-2" style={{ maxWidth: 320 }}>Dein persönlicher Abnehm-Coach – ohne Abo, ohne Werbung, alle Daten nur auf deinem Handy.</div>
          <div className="stack" style={{ width: '100%', marginTop: 10, gap: 10 }}>
            {[
              [ScanLine, 'Barcode-Scanner & 3 Mio. Produkte', '#8de8e6'],
              [LineChart, 'Gewicht, Bauchumfang & Prognose', '#b39dff'],
              [ShieldCheck, 'Privat: nichts verlässt dein Handy', '#cdf564'],
            ].map(([Icon, text, color], i) => {
              const I = Icon as typeof ScanLine
              return (
                <motion.div key={i} className="choice" style={{ cursor: 'default' }} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.1 }}>
                  <span style={{ width: 38, height: 38, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `${color}22`, color: color as string }}><I size={20} /></span>
                  <span className="bold small">{text as string}</span>
                </motion.div>
              )
            })}
          </div>
        </div>
      )
      break
    case 1:
      body = (
        <Q title="Wie heißt du?" sub="Damit ich dich richtig begrüßen kann.">
          <input className="input big" value={v.name} onChange={(e) => set('name', e.target.value)} placeholder="Vorname" autoFocus />
          <div className="grid2">
            {(['m', 'w'] as Sex[]).map((s) => (
              <button key={s} className={`choice ${v.sex === s ? 'active' : ''}`} style={{ flexDirection: 'column', padding: 18 }} onClick={() => { haptic('light'); set('sex', s) }}>
                <span style={{ fontSize: '2rem' }}>{s === 'm' ? '🙋‍♂️' : '🙋‍♀️'}</span>
                <span className="bold">{s === 'm' ? 'Männlich' : 'Weiblich'}</span>
              </button>
            ))}
          </div>
          <div className="tiny muted center">Das Geschlecht brauche ich nur für die Grundumsatz-Formel.</div>
        </Q>
      )
      break
    case 2:
      body = (
        <Q title="Alter & Größe" sub="Für die Berechnung deines Kalorienbedarfs.">
          <div className="field"><label>Alter</label><NumInput value={v.age} onChange={(x) => set('age', x)} big suffix="Jahre" placeholder="25" autoFocus /></div>
          <div className="field"><label>Größe</label><NumInput value={v.heightCm} onChange={(x) => set('heightCm', x)} big suffix="cm" placeholder="180" /></div>
        </Q>
      )
      break
    case 3:
      body = (
        <Q title="Gewicht & Ziel" sub="Am besten morgens gewogen. Das Ziel kannst du jederzeit ändern.">
          <div className="field"><label>Aktuelles Gewicht</label><NumInput value={v.weightKg} onChange={(x) => set('weightKg', x)} big suffix="kg" placeholder="112" autoFocus /></div>
          <div className="field"><label>Zielgewicht</label><NumInput value={v.goalWeight} onChange={(x) => set('goalWeight', x)} big suffix="kg" placeholder={suggestedGoal ? String(suggestedGoal) : '90'} /></div>
          {v.weightKg && v.heightCm && (
            <div className="tiny muted center">
              Aktueller BMI {fmt(bmi(v.weightKg, v.heightCm), 1)}. Ein realistisches erstes Ziel sind 10 % weniger, also {fmt(v.weightKg * 0.9, 0)} kg.
            </div>
          )}
          <div className="field"><label>Bauchumfang (optional)</label><NumInput value={v.waistCm} onChange={(x) => set('waistCm', x)} suffix="cm" placeholder="Auf Höhe Bauchnabel" /></div>
        </Q>
      )
      break
    case 4:
      body = (
        <Q title="Wie aktiv ist deine Arbeit?" sub="Das macht beim Verbrauch einen großen Unterschied.">
          {ACTIVITIES.map((a) => (
            <button key={a.id} className={`choice ${v.activity === a.id ? 'active' : ''}`} style={{ padding: 18 }} onClick={() => { haptic('light'); set('activity', a.id) }}>
              <span className="emoji">{ACTIVITY_EMOJI[a.id]}</span>
              <span><div className="bold">{a.label}</div><div className="small muted">{a.hint}</div></span>
            </button>
          ))}
        </Q>
      )
      break
    case 5:
      body = (
        <Q title="Wie oft spielst du Fußball?" sub="Training und Spiele zusammen, pro Woche.">
          <div className="stepper" style={{ margin: '20px 0' }}>
            <button className="icon-btn round" style={{ width: 56, height: 56, fontSize: '1.5rem' }} onClick={() => { haptic('light'); set('sessionsPerWeek', Math.max(0, v.sessionsPerWeek - 1)) }}>−</button>
            <div className="val num">{v.sessionsPerWeek}×</div>
            <button className="icon-btn round" style={{ width: 56, height: 56, fontSize: '1.5rem' }} onClick={() => { haptic('light'); set('sessionsPerWeek', Math.min(7, v.sessionsPerWeek + 1)) }}>+</button>
          </div>
          <div className="small muted center">Bei 2× Training + Spiel am Wochenende: 3×. Ich rechne pro Einheit ca. 90 Minuten.</div>
        </Q>
      )
      break
    case 6:
      body = (
        <Q title="Wie schnell willst du abnehmen?" sub="Langsamer hält länger – und schützt deine Muskeln.">
          {PACES.map((p) => (
            <button key={p.v} className={`choice ${v.paceKg === p.v ? 'active' : ''}`} style={{ padding: 18 }} onClick={() => { haptic('light'); set('paceKg', p.v) }}>
              <span className="emoji">{p.emoji}</span>
              <span className="grow"><div className="bold">{p.label} pro Woche</div><div className="small muted">{p.hint}</div></span>
              {p.v === 0.5 && <span className="badge accent">Top</span>}
            </button>
          ))}
        </Q>
      )
      break
    case 7:
      body = (
        <Q title={v.name ? `Dein Plan, ${v.name}` : 'Dein Plan'} sub="Berechnet nach der Mifflin-St-Jeor-Formel. Alles anpassbar.">
          <ResultCard v={{ ...v, age: v.age!, heightCm: v.heightCm!, weightKg: v.weightKg!, goalWeight: v.goalWeight! }} />
          <div className="card tight row" style={{ marginBottom: 0 }}>
            <span style={{ fontSize: '1.4rem' }}>🔔</span>
            <div className="grow"><div className="bold small">Erinnerungen</div><div className="tiny muted">Morgens wiegen, Mahlzeiten eintragen</div></div>
            <Switch on={v.reminders} onChange={(x) => set('reminders', x)} />
          </div>
        </Q>
      )
      break
  }

  return (
    <div className="app" style={{ paddingBottom: 130 }}>
      {step > 0 && (
        <div className="row" style={{ gap: 12 }}>
          <button className="icon-btn" onClick={back} aria-label="Zurück"><ChevronLeft size={22} /></button>
          <div className="ob-progress grow" style={{ margin: 0 }}><div style={{ width: `${(step / (STEPS - 1)) * 100}%` }} /></div>
          <span className="tiny muted num">{step}/{STEPS - 1}</span>
        </div>
      )}
      <AnimatePresence mode="wait" custom={dir}>
        <motion.div key={step} custom={dir}
          initial={{ opacity: 0, x: dir * 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -40 }}
          transition={{ duration: 0.22 }}>
          {body}
        </motion.div>
      </AnimatePresence>
      <div className="ob-footer">
        <div>
          <button className="btn primary block" style={{ minHeight: 56, fontSize: '1.05rem' }} disabled={!valid} onClick={next}>
            {step === 0 ? "Los geht's" : step === STEPS - 1 ? 'Plan starten 🚀' : 'Weiter'}
          </button>
        </div>
      </div>
    </div>
  )
}

function Q({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="stack" style={{ gap: 14, paddingTop: 26 }}>
      <div style={{ marginBottom: 8 }}>
        <h1 style={{ fontSize: '1.9rem', lineHeight: 1.15 }}>{title}</h1>
        {sub && <div className="text-2" style={{ marginTop: 6 }}>{sub}</div>}
      </div>
      {children}
    </div>
  )
}
