import { useState } from 'react'
import { ACTIVITIES, calculate, type Activity, type Sex } from '../lib/calc'
import { fmt, NumInput, Segmented } from './ui'
import { haptic } from '../lib/native'

export interface ProfileValues {
  name?: string
  sex: Sex
  age?: number
  heightCm?: number
  weightKg?: number
  waistCm?: number
  goalWeight?: number
  activity: Activity
  sessionsPerWeek: number
  paceKg: number
}

type Complete = Required<Omit<ProfileValues, 'waistCm' | 'name'>> & { waistCm?: number; name?: string }

export const PACES = [
  { v: 0.25, label: '0,25 kg', hint: 'Entspannt', emoji: '🐢' },
  { v: 0.5, label: '0,5 kg', hint: 'Empfohlen', emoji: '🏃' },
  { v: 0.75, label: '0,75 kg', hint: 'Ehrgeizig', emoji: '🚀' },
]

export const ACTIVITY_EMOJI: Record<Activity, string> = { sitzend: '🪑', stehend: '🛒', koerperlich: '📦' }

export function ResultCard({ v }: { v: Complete }) {
  const r = calculate({ sex: v.sex, age: v.age, heightCm: v.heightCm, weightKg: v.weightKg, goalWeight: v.goalWeight, activity: v.activity, sessionsPerWeek: v.sessionsPerWeek, paceKg: v.paceKg })
  const weeks = v.weightKg > v.goalWeight ? Math.ceil((v.weightKg - v.goalWeight) / v.paceKg) : 0
  const goalDate = new Date(Date.now() + weeks * 7 * 86400000)
  return (
    <div className="card hero stack center" style={{ gap: 10 }}>
      <div className="eyebrow">Dein Tagesziel</div>
      <div className="display grad-text num" style={{ fontSize: '3rem', fontWeight: 800, lineHeight: 1 }}>{fmt(r.kcal)}</div>
      <div className="small muted">kcal pro Tag</div>
      <div className="grid3" style={{ marginTop: 6 }}>
        <div className="stat"><span className="v num" style={{ color: 'var(--protein)' }}>{r.protein} g</span><span className="l">Protein</span></div>
        <div className="stat"><span className="v num" style={{ color: 'var(--carbs)' }}>{r.carbs} g</span><span className="l">Kohlenh.</span></div>
        <div className="stat"><span className="v num" style={{ color: 'var(--fat)' }}>{r.fat} g</span><span className="l">Fett</span></div>
      </div>
      <div className="tiny muted" style={{ marginTop: 4 }}>
        Verbrauch ca. {fmt(r.tdee)} kcal (Grundumsatz {fmt(r.bmr)}, Fußball Ø +{fmt(r.sportPerDay)}/Tag) · Defizit {fmt(r.deficit)} kcal
      </div>
      {weeks > 0 && (
        <div className="small" style={{ padding: '10px 12px', borderRadius: 14, background: 'rgba(200, 245, 106,0.08)', border: '1px solid rgba(200, 245, 106,0.2)' }}>
          🎯 {fmt(v.goalWeight, 1)} kg in ca. <b>{weeks} Wochen</b> – also etwa {goalDate.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })}
        </div>
      )}
      {r.capped && <div className="tiny" style={{ color: 'var(--warn)' }}>Das Defizit wurde verkleinert, damit du nicht unter deinen Grundumsatz fällst.</div>}
    </div>
  )
}

export default function ProfileForm({ initial, submitLabel, onSubmit, showWaist = true }: {
  initial: ProfileValues
  submitLabel: string
  onSubmit: (v: Complete, result: ReturnType<typeof calculate>) => void
  showWaist?: boolean
}) {
  const [v, setV] = useState(initial)
  const set = <K extends keyof ProfileValues>(k: K, val: ProfileValues[K]) => setV((p) => ({ ...p, [k]: val }))
  const complete = !!(v.age && v.heightCm && v.weightKg && v.goalWeight)

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="card stack" style={{ marginBottom: 0 }}>
        <div className="field"><label>Vorname (optional)</label><input className="input" value={v.name ?? ''} onChange={(e) => set('name', e.target.value)} placeholder="Wie soll ich dich nennen?" /></div>
        <Segmented value={v.sex} onChange={(s) => set('sex', s)} options={[['m', 'Männlich'], ['w', 'Weiblich']]} />
        <div className="grid2">
          <div className="field"><label>Alter</label><NumInput value={v.age} onChange={(x) => set('age', x)} suffix="J." /></div>
          <div className="field"><label>Größe</label><NumInput value={v.heightCm} onChange={(x) => set('heightCm', x)} suffix="cm" /></div>
          <div className="field"><label>Gewicht</label><NumInput value={v.weightKg} onChange={(x) => set('weightKg', x)} suffix="kg" /></div>
          <div className="field"><label>Zielgewicht</label><NumInput value={v.goalWeight} onChange={(x) => set('goalWeight', x)} suffix="kg" /></div>
        </div>
        {showWaist && <div className="field"><label>Bauchumfang (optional)</label><NumInput value={v.waistCm} onChange={(x) => set('waistCm', x)} suffix="cm" /></div>}
      </div>

      <div className="card stack" style={{ marginBottom: 0 }}>
        <h3>Arbeit</h3>
        {ACTIVITIES.map((a) => (
          <button key={a.id} className={`choice ${v.activity === a.id ? 'active' : ''}`} onClick={() => { haptic('light'); set('activity', a.id) }}>
            <span className="emoji">{ACTIVITY_EMOJI[a.id]}</span>
            <span><div className="bold">{a.label}</div><div className="tiny muted">{a.hint}</div></span>
          </button>
        ))}
        <h3 style={{ marginTop: 6 }}>Fußball pro Woche</h3>
        <div className="chips">
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <button key={n} className={`chip ${v.sessionsPerWeek === n ? 'active' : ''}`} style={{ minWidth: 44 }} onClick={() => set('sessionsPerWeek', n)}>{n}×</button>
          ))}
        </div>
      </div>

      <div className="card stack" style={{ marginBottom: 0 }}>
        <h3>Tempo pro Woche</h3>
        <div className="grid3">
          {PACES.map((p) => (
            <button key={p.v} className={`choice ${v.paceKg === p.v ? 'active' : ''}`} style={{ flexDirection: 'column', gap: 4, alignItems: 'center', padding: 12 }} onClick={() => set('paceKg', p.v)}>
              <span style={{ fontSize: '1.4rem' }}>{p.emoji}</span>
              <span className="bold small">{p.label}</span>
              <span className="tiny muted">{p.hint}</span>
            </button>
          ))}
        </div>
      </div>

      {complete && <ResultCard v={v as Complete} />}

      <button className="btn primary block" disabled={!complete} onClick={() => {
        if (!complete) return
        const c = v as Complete
        onSubmit(c, calculate({ sex: c.sex, age: c.age, heightCm: c.heightCm, weightKg: c.weightKg, goalWeight: c.goalWeight, activity: c.activity, sessionsPerWeek: c.sessionsPerWeek, paceKg: c.paceKg }))
      }}>
        {submitLabel}
      </button>
    </div>
  )
}
