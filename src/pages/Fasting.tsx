import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'motion/react'
import { Play, Square } from 'lucide-react'
import { db, type Fast, type Profile } from '../db'
import { Ring, Screen, confirmDialog, fmt, toast } from '../components/ui'
import { haptic } from '../lib/native'
import { scheduleFastEnd } from '../lib/reminders'

export function useActiveFast(): Fast | undefined {
  return useLiveQuery(() => db.fasts.orderBy('start').reverse().filter((f) => !f.end).first(), [])
}

const PLANS = [12, 14, 16, 18, 20]

const PHASES = [
  { h: 0, icon: '🍽️', title: 'Verdauung', text: 'Dein Körper verarbeitet die letzte Mahlzeit.' },
  { h: 4, icon: '📉', title: 'Blutzucker sinkt', text: 'Insulin geht runter, der Körper greift auf Speicher zu.' },
  { h: 12, icon: '🔥', title: 'Fettverbrennung', text: 'Die Zuckerspeicher leeren sich, Fett wird zur Hauptenergie.' },
  { h: 16, icon: '⚡', title: 'Voll im Fettstoffwechsel', text: 'Klassisches 16:8 geschafft – jetzt eiweißreich essen.' },
]

export default function Fasting({ onClose, profile }: { onClose: () => void; profile: Profile }) {
  const active = useActiveFast()
  const history = useLiveQuery(() => db.fasts.orderBy('start').reverse().filter((f) => !!f.end).limit(7).toArray(), []) ?? []
  const [goal, setGoal] = useState(profile.fasting?.hours ?? 16)
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    const i = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(i)
  }, [])

  const elapsed = active ? (now - active.start) / 1000 : 0
  const goalS = (active?.goalH ?? goal) * 3600
  const remaining = Math.max(0, goalS - elapsed)
  const done = active && elapsed >= goalS
  const phase = [...PHASES].reverse().find((p) => elapsed / 3600 >= p.h) ?? PHASES[0]

  const start = async () => {
    haptic('medium')
    const s = Date.now()
    await db.fasts.add({ start: s, goalH: goal })
    await db.profile.update(1, { fasting: { hours: goal } })
    await scheduleFastEnd(new Date(s + goal * 3600000))
    toast(`Fasten gestartet – Ziel ${goal} Stunden`)
  }

  const stop = async () => {
    if (!active) return
    if (!done && !(await confirmDialog({ title: 'Fasten beenden?', text: `Du hast noch ${hm(remaining)} bis zum Ziel.`, ok: 'Beenden', danger: true }))) return
    haptic(done ? 'success' : 'medium')
    await db.fasts.update(active.id!, { end: Date.now() })
    await scheduleFastEnd(null)
    toast(done ? 'Stark! Fastenziel erreicht 🎉' : 'Fasten beendet')
  }

  return (
    <Screen title="Intervallfasten" onClose={onClose}>
      <div className="card hero center" style={{ paddingTop: 26, paddingBottom: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <Ring value={elapsed} max={goalS} size={240} stroke={18} colors={done ? ['#ff7a5c', '#c8f56a', '#8fe9f0'] : ['#8c7bff', '#b49bff', '#ffb08a']}>
            <div className="fast-ring-label">
              <div className="eyebrow">{active ? (done ? 'Ziel erreicht' : 'Noch') : 'Bereit'}</div>
              <div className="t num">{active ? (done ? hms(elapsed) : hms(remaining)) : `${goal}:00`}</div>
              <div className="tiny muted">{active ? `${fmt(elapsed / 3600, 1)} von ${active.goalH} h` : `${goal} h fasten, ${24 - goal} h essen`}</div>
            </div>
          </Ring>
        </div>
        {active && (
          <motion.div className="row" style={{ justifyContent: 'center', marginTop: 18, gap: 10 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <span style={{ fontSize: '1.5rem' }}>{phase.icon}</span>
            <div style={{ textAlign: 'left' }}>
              <div className="bold small">{phase.title}</div>
              <div className="tiny muted">{phase.text}</div>
            </div>
          </motion.div>
        )}
        <div style={{ marginTop: 20 }}>
          {active ? (
            <button className={`btn block ${done ? 'primary' : ''}`} onClick={stop}><Square size={18} /> Fasten beenden</button>
          ) : (
            <button className="btn primary block" onClick={start}><Play size={18} /> Fasten starten</button>
          )}
        </div>
        {active && <div className="tiny muted" style={{ marginTop: 10 }}>Gestartet {new Date(active.start).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' })} · Ende {new Date(active.start + active.goalH * 3600000).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</div>}
      </div>

      {!active && (
        <div className="card">
          <h3 style={{ marginBottom: 12 }}>Fastenplan</h3>
          <div className="chips">
            {PLANS.map((p) => (
              <button key={p} className={`chip ${goal === p ? 'active' : ''}`} onClick={() => { haptic('light'); setGoal(p) }}>{p}:{24 - p}</button>
            ))}
          </div>
          <div className="small muted" style={{ marginTop: 12 }}>
            Tipp: Nach dem Abendessen starten (z. B. 20 Uhr) – dann ist das Ende bei 16:8 um 12 Uhr. Wasser, schwarzer Kaffee und Tee sind erlaubt. Fasten ist optional; entscheidend bleibt das Kalorienziel.
          </div>
        </div>
      )}

      <div className="card">
        <h3 style={{ marginBottom: 6 }}>Phasen</h3>
        {PHASES.map((p) => (
          <div key={p.h} className="entry" style={{ cursor: 'default', opacity: active && elapsed / 3600 >= p.h ? 1 : 0.55 }}>
            <span style={{ fontSize: '1.3rem' }}>{p.icon}</span>
            <div className="grow"><div className="bold small">{p.title}</div><div className="tiny muted">{p.text}</div></div>
            <span className="badge">{p.h} h</span>
          </div>
        ))}
      </div>

      {history.length > 0 && (
        <div className="card">
          <h3 style={{ marginBottom: 6 }}>Letzte Fasten</h3>
          {history.map((f) => {
            const h = (f.end! - f.start) / 3600000
            const ok = h >= f.goalH
            return (
              <div key={f.id} className="entry" style={{ cursor: 'default' }}>
                <span>{ok ? '✅' : '⏸️'}</span>
                <span className="grow small">{new Date(f.start).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })}</span>
                <span className="bold num">{fmt(h, 1)} h</span>
                <span className="tiny muted">/ {f.goalH} h</span>
              </div>
            )
          })}
        </div>
      )}
    </Screen>
  )
}

function hms(s: number) {
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = Math.floor(s % 60)
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

function hm(s: number) {
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h > 0 ? `${h} h ${m} min` : `${m} min`
}
