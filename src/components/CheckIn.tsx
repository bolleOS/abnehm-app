import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'motion/react'
import { ArrowRight, Info } from 'lucide-react'
import type { Profile } from '../db'
import { applyCheckIn, computeCheckIn, type CheckIn } from '../lib/checkin'
import { haptic } from '../lib/native'
import { Thermal } from './Art'
import { ArtTile } from './Spotify'
import { fmt, Sheet, toast } from './ui'

export function useCheckIn(profile: Profile) {
  return useLiveQuery(() => computeCheckIn(profile), [profile])
}

/** Kompakte Karte auf „Heute“ – nur wenn der Wochen-Check-in fällig ist */
export function CheckInCard({ profile }: { profile: Profile }) {
  const c = useCheckIn(profile)
  const [open, setOpen] = useState(false)
  if (!c || !c.due) return null
  const diff = c.proposed - c.current
  return (
    <>
      <motion.button className="card tight pressable sp-card-row" onClick={() => { haptic('light'); setOpen(true) }}
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <ArtTile seed={42} palette="lime" />
        <span className="grow">
          <span className="bold" style={{ display: 'block' }}>Wochen-Check-in</span>
          <span className="tiny muted num">{diff === 0 ? 'Dein Ziel passt genau' : `Neues Ziel: ${diff > 0 ? '+' : '−'}${fmt(Math.abs(diff))} kcal`}</span>
        </span>
        <span className="btn sm primary">Ansehen</span>
      </motion.button>
      {open && <CheckInSheet profile={profile} c={c} onClose={() => setOpen(false)} />}
    </>
  )
}

/** Karte in der Statistik: immer sichtbar, erklärt den Stand */
export function TdeeCard({ profile }: { profile: Profile }) {
  const c = useCheckIn(profile)
  const [open, setOpen] = useState(false)
  if (!c) return null
  const r = c.result
  return (
    <>
      <button className="card pressable" style={{ width: '100%', textAlign: 'left' }} onClick={() => { haptic('light'); setOpen(true) }}>
        <div className="spread">
          <h2>Dein echter Verbrauch</h2>
          <Info size={17} color="var(--muted)" />
        </div>
        <div className="row" style={{ alignItems: 'baseline', gap: 8, margin: '8px 0 4px' }}>
          <span className="big-num" style={{ fontSize: '2.2rem' }}>{fmt(r.ready ? r.tdee : c.formulaTdee)}</span>
          <span className="small bold muted">kcal pro Tag</span>
        </div>
        <div className="small text-2">
          {r.ready
            ? `Gemessen aus ${r.loggedDays} Tagen Essen und ${r.weighIns} Wiegungen · Formel sagte ${fmt(c.formulaTdee)}`
            : `Noch per Formel geschätzt. Nach etwa 2 Wochen Tracken misst die App deinen echten Wert.`}
        </div>
        <div className="row" style={{ gap: 10, marginTop: 14 }}>
          <span className="tiny bold muted">Sicherheit</span>
          <div className="bar grow"><div style={{ width: `${Math.max(4, r.confidence * 100)}%`, background: 'var(--lilac)' }} /></div>
          <span className="tiny bold num">{Math.round(r.confidence * 100)} %</span>
        </div>
      </button>
      {open && <CheckInSheet profile={profile} c={c} onClose={() => setOpen(false)} />}
    </>
  )
}

export function CheckInSheet({ profile, c, onClose }: { profile: Profile; c: CheckIn; onClose: () => void }) {
  const r = c.result
  const diff = c.proposed - c.current
  const decide = async (accept: boolean) => {
    haptic(accept ? 'success' : 'light')
    await applyCheckIn(profile, c, accept)
    toast(accept && diff !== 0 ? `Neues Ziel: ${fmt(c.proposed)} kcal` : 'Ziel bleibt gleich')
    onClose()
  }
  const trend = r.trendKgWeek
  return (
    <Sheet onClose={onClose}>
      <div className="card hero center" style={{ margin: '0 0 16px', padding: '92px 22px 24px' }}>
        <Thermal seed={7} edge="top" palette="lime" reach={0.6} live />
        <div className="wrap-type" style={{ fontSize: '1rem', color: 'var(--lime)' }}>Dein echter Verbrauch</div>
        <div className="wrap-type num" style={{ fontSize: '3.6rem', color: 'var(--lime)', marginTop: 8 }}>{fmt(r.ready ? r.tdee : c.formulaTdee)}</div>
        <div className="small text-2" style={{ marginTop: 6 }}>kcal pro Tag</div>
      </div>

      {r.ready ? (
        <>
          <div className="grid2" style={{ marginBottom: 12 }}>
            <Mini label="Ø gegessen" value={`${fmt(r.avgIntake)} kcal`} />
            <Mini label="Gewichtstrend" value={`${trend > 0 ? '+' : trend < 0 ? '−' : ''}${fmt(Math.abs(trend), 2)} kg/Wo`} />
            <Mini label="Formel" value={`${fmt(c.formulaTdee)} kcal`} />
            <Mini label="Sicherheit" value={`${Math.round(r.confidence * 100)} %`} />
          </div>
          <div className="small text-2" style={{ marginBottom: 16, lineHeight: 1.5 }}>
            Du hast im Schnitt <b>{fmt(r.avgIntake)} kcal</b> gegessen und dein Trend {trend < 0 ? 'fällt' : 'steigt'} um <b>{fmt(Math.abs(trend), 2)} kg pro Woche</b>.
            {' '}Das entspricht einem Verbrauch von etwa <b>{fmt(r.measuredTdee ?? r.tdee)} kcal</b>. Mit der Formel verrechnet ({Math.round(r.confidence * 100)} % Messung) ergibt das <b>{fmt(r.tdee)} kcal</b>.
          </div>
          <div className="card tight" style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <div className="grow">
              <div className="tiny muted bold">Tagesziel für {fmt(profile.paceKg, 2)} kg/Woche</div>
              <div className="row" style={{ gap: 10, marginTop: 4 }}>
                <span className="big-num muted" style={{ fontSize: '1.7rem', textDecoration: diff ? 'line-through' : undefined }}>{fmt(c.current)}</span>
                {diff !== 0 && <><ArrowRight size={18} color="var(--muted)" /><span className="big-num" style={{ fontSize: '2.1rem' }}>{fmt(c.proposed)}</span></>}
              </div>
            </div>
            {diff !== 0 && <span className={`badge ${diff > 0 ? 'accent' : 'warn'}`}>{diff > 0 ? '+' : '−'}{fmt(Math.abs(diff))}</span>}
          </div>
          {diff !== 0 ? (
            <div className="stack" style={{ gap: 10 }}>
              <button className="btn primary block" onClick={() => decide(true)}>Neues Ziel übernehmen</button>
              <button className="btn block ghost" onClick={() => decide(false)}>Ziel behalten</button>
            </div>
          ) : (
            <button className="btn primary block" onClick={() => decide(false)}>Passt, weiter so</button>
          )}
          <div className="tiny muted center" style={{ marginTop: 12 }}>Das Ziel ändert sich pro Woche höchstens um 200 kcal – so bleibt alles ruhig und ehrlich.</div>
        </>
      ) : (
        <div className="small text-2" style={{ lineHeight: 1.55 }}>
          Noch rechnet die App mit der Formel. Sobald du <b>10 Tage komplett</b> eingetragen und dich <b>5× gewogen</b> hast
          (die erste Woche zählt wegen Wasserverlust nicht), misst sie deinen echten Verbrauch aus Essen und Gewichtstrend
          und passt dein Ziel jede Woche an.
          <div className="grid2" style={{ marginTop: 14 }}>
            <Mini label="Tage komplett" value={`${r.loggedDays} / 10`} />
            <Mini label="Wiegungen" value={`${r.weighIns} / 5`} />
          </div>
          <button className="btn primary block" style={{ marginTop: 16 }} onClick={onClose}>Verstanden</button>
        </div>
      )}
    </Sheet>
  )
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="card tight" style={{ margin: 0 }}>
      <div className="tiny muted bold">{label}</div>
      <div className="bold num" style={{ marginTop: 2 }}>{value}</div>
    </div>
  )
}
