import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { Area, AreaChart, CartesianGrid, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Camera, Ruler, Scale, Trash2, Columns2, X, CalendarCheck } from 'lucide-react'
import { db, shiftDate, todayStr, type DayValue, type Photo, type Profile } from '../db'
import { bmi, movingAverage, waistToHeight, whtrLabel } from '../lib/calc'
import { forecastGoal } from '../lib/stats'
import { haptic, resizeImage } from '../lib/native'
import { confirmDialog, fmt, NumInput, Sheet, toast, useBack } from '../components/ui'
import { Chips, PageHeader, SectionTitle, WrappedHero } from '../components/Spotify'

type Kind = 'weight' | 'waist'
type Range = 30 | 90 | 0

const shortDate = (d: string) => {
  const [, m, day] = d.split('-')
  return `${day}.${m}.`
}
const tooltipStyle = { background: '#282828', border: 'none', borderRadius: 8, fontSize: 13, boxShadow: '0 8px 24px rgba(0,0,0,0.5)' }

export default function Body({ profile }: { profile: Profile }) {
  const weights = useLiveQuery(() => db.weights.orderBy('date').toArray(), []) ?? []
  const waists = useLiveQuery(() => db.waists.orderBy('date').toArray(), []) ?? []
  const photos = useLiveQuery(() => db.photos.orderBy('date').reverse().toArray(), []) ?? []
  const [sheet, setSheet] = useState<{ kind: Kind; entry?: DayValue } | null>(null)
  const [range, setRange] = useState<Range>(90)
  const [viewer, setViewer] = useState<Photo | 'compare' | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const cutoff = range ? shiftDate(todayStr(), -range) : ''
  const wData = movingAverage(weights).filter((p) => p.date >= cutoff)
  const waistData = waists.filter((p) => p.date >= cutoff)

  const current = weights.at(-1)?.value ?? profile.startWeight
  const start = profile.startWeight
  const lost = start - current
  const totalToLose = start - profile.goalWeight
  const progress = totalToLose > 0 ? Math.min(Math.max(lost / totalToLose, 0), 1) : 0
  const b = bmi(current, profile.heightCm)
  const forecast = forecastGoal(weights, profile.goalWeight)

  const waistNow = waists.at(-1)?.value
  const waistStart = profile.startWaist ?? waists[0]?.value
  const ratio = waistNow ? waistToHeight(waistNow, profile.heightCm) : undefined

  const addPhoto = async (file: File) => {
    try {
      const dataUrl = await resizeImage(file)
      await db.photos.add({ date: todayStr(), dataUrl, weight: current })
      haptic('success')
      toast('Foto gespeichert')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Foto konnte nicht gespeichert werden', false)
    }
  }

  return (
    <>
      <PageHeader name={profile.name} title="Körper" tint="#f5d56b" />

      <WrappedHero
        accent="#f5d56b"
        palette="ember"
        seed={31}
        kicker="Aktuelles Gewicht"
        value={fmt(current, 1)}
        unit="kg"
        sub={Math.abs(lost) < 0.05 ? 'Noch keine Veränderung seit Start' : lost > 0 ? `−${fmt(lost, 1)} kg seit Start` : `+${fmt(-lost, 1)} kg seit Start`}
        stats={[
          { label: 'BMI', value: fmt(b, 1) },
          { label: 'Bauch', value: waistNow ? <>{fmt(waistNow, 1)}<small> cm</small></> : '–' },
          { label: 'Bis zum Ziel', value: <>{fmt(Math.max(current - profile.goalWeight, 0), 1)}<small> kg</small></> },
        ]}
      >
        <div className="sp-hero-progress"><div style={{ width: `${Math.max(progress * 100, 2)}%` }} /></div>
        <div className="spread tiny num" style={{ marginTop: 7, color: 'var(--text-2)', fontWeight: 600 }}>
          <span>{fmt(start, 1)} kg</span>
          <span style={{ color: '#fff', fontWeight: 750 }}>{Math.round(progress * 100)} % geschafft</span>
          <span>Ziel {fmt(profile.goalWeight, 1)} kg</span>
        </div>
      </WrappedHero>
      {forecast && (
        <div className="row tiny text-2" style={{ margin: '10px 4px 0', gap: 8, fontWeight: 550 }}>
          <CalendarCheck size={15} color="var(--gold)" style={{ flexShrink: 0 }} />
          <span>Bei deinem Tempo erreichst du dein Ziel ca. am <b style={{ color: '#fff' }}>{forecast.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}</b>.</span>
        </div>
      )}

      <div className="row" style={{ gap: 10, margin: '18px 0 0' }}>
        <button className="btn primary" style={{ flex: 1 }} onClick={() => setSheet({ kind: 'weight' })}><Scale size={18} /> Wiegen</button>
        <button className="btn outline" style={{ flex: 1 }} onClick={() => setSheet({ kind: 'waist' })}><Ruler size={18} /> Bauch messen</button>
      </div>

      <SectionTitle>Verlauf</SectionTitle>
      <Chips items={[{ id: 30, label: '1 Monat' }, { id: 90, label: '3 Monate' }, { id: 0, label: 'Alles' }]} value={range} onChange={(v) => setRange(v as Range)} style={{ marginBottom: 12 }} />

      <div className="card">
        <div className="card-head"><h2>Gewicht</h2><span className="tiny muted">— Ø 7 Tage</span></div>
        {wData.length < 2 ? (
          <div className="empty"><div className="big-emoji">⚖️</div>Ab zwei Einträgen siehst du hier deinen Verlauf. Am besten morgens nach dem Aufstehen wiegen.</div>
        ) : (
          <ResponsiveContainer width="100%" height={210}>
            <AreaChart data={wData} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="wfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f5d56b" stopOpacity={0.3} /><stop offset="100%" stopColor="#f5d56b" stopOpacity={0} /></linearGradient>
                <linearGradient id="wline" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#ffb36b" /><stop offset="100%" stopColor="#f5d56b" /></linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
              <XAxis dataKey="date" tickFormatter={shortDate} stroke="#8f8f8f" fontSize={11} minTickGap={24} tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} domain={[(m: number) => Math.floor(m - 1), (m: number) => Math.ceil(m + 1)]} stroke="#8f8f8f" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => shortDate(String(l))} formatter={(v, n) => [`${fmt(Number(v), 1)} kg`, n === 'avg' ? 'Ø 7 Tage' : 'Gewogen']} />
              <ReferenceLine y={profile.goalWeight} stroke="#1ed760" strokeDasharray="4 4" />
              <Area type="monotone" dataKey="avg" stroke="url(#wline)" strokeWidth={3} fill="url(#wfill)" />
              <Line type="monotone" dataKey="value" stroke="rgba(255,255,255,0.4)" strokeWidth={0} dot={{ r: 2.5, fill: '#b3b3b3' }} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="card">
        <div className="card-head">
          <h2>Bauchumfang</h2>
          {waistNow != null && waistStart != null && waistStart !== waistNow && (
            <span className={`badge ${waistNow < waistStart ? 'accent' : 'warn'} num`}>{waistNow < waistStart ? '−' : '+'}{fmt(Math.abs(waistStart - waistNow), 1)} cm</span>
          )}
        </div>
        {ratio != null && (
          <div className="small text-2" style={{ marginBottom: 10 }}>
            Taille/Größe <b className="num">{fmt(ratio, 2)}</b> · {whtrLabel(ratio)} <span className="muted">(gesund unter 0,50)</span>
            <div className="bar" style={{ marginTop: 8 }}>
              <div style={{ width: `${Math.min(100, (ratio / 0.75) * 100)}%`, background: ratio < 0.5 ? 'var(--grad)' : ratio < 0.6 ? 'linear-gradient(90deg,#8de8e6,#5fc6e8)' : 'linear-gradient(90deg,#5fc6e8,#ff5d5d)' }} />
            </div>
          </div>
        )}
        {waistData.length < 2 ? (
          <div className="empty small">Miss einmal pro Woche auf Höhe des Bauchnabels, morgens, entspannt ausgeatmet. Der Bauchumfang zeigt Fettverlust am Bauch oft besser als die Waage.</div>
        ) : (
          <ResponsiveContainer width="100%" height={170}>
            <AreaChart data={waistData} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
              <defs><linearGradient id="bfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ff8473" stopOpacity={0.3} /><stop offset="100%" stopColor="#ff8473" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
              <XAxis dataKey="date" tickFormatter={shortDate} stroke="#8f8f8f" fontSize={11} minTickGap={24} tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} domain={[(m: number) => Math.floor(m - 2), (m: number) => Math.ceil(m + 2)]} stroke="#8f8f8f" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => shortDate(String(l))} formatter={(v) => [`${fmt(Number(v), 1)} cm`, 'Bauch']} />
              <Area type="monotone" dataKey="value" stroke="#ff8473" strokeWidth={3} fill="url(#bfill)" dot={{ r: 3, fill: '#ff8473' }} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="card">
        <div className="card-head">
          <h2>Fortschrittsfotos</h2>
          <div className="row" style={{ gap: 6 }}>
            {photos.length >= 2 && <button className="icon-btn sm" onClick={() => setViewer('compare')} aria-label="Vergleichen"><Columns2 size={17} /></button>}
            <button className="icon-btn sm accent" onClick={() => fileRef.current?.click()} aria-label="Foto hinzufügen"><Camera size={17} /></button>
          </div>
        </div>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) addPhoto(f) }} />
        {photos.length === 0 ? (
          <div className="empty small"><div className="big-emoji">📸</div>Mach alle 2–4 Wochen ein Foto (gleiches Licht, gleiche Pose). Der Vergleich motiviert enorm – auch wenn die Waage mal stockt. Die Fotos bleiben nur auf deinem Handy.</div>
        ) : (
          <div className="photo-grid">
            {photos.map((p) => (
              <div key={p.id} className="p" onClick={() => setViewer(p)}>
                <img src={p.dataUrl} alt="" />
                <span>{shortDate(p.date)}{p.weight ? ` · ${fmt(p.weight, 1)} kg` : ''}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <History weights={weights} waists={waists} onEdit={(kind, entry) => setSheet({ kind, entry })} />

      <AnimatePresence>
        {sheet && <MeasureSheet key="m" kind={sheet.kind} entry={sheet.entry} profile={profile} onClose={() => setSheet(null)} />}
      </AnimatePresence>
      {viewer && <PhotoViewer photo={viewer} photos={photos} onClose={() => setViewer(null)} />}
    </>
  )
}

function History({ weights, waists, onEdit }: { weights: DayValue[]; waists: DayValue[]; onEdit: (k: Kind, e: DayValue) => void }) {
  const [all, setAll] = useState(false)
  const history = [
    ...weights.map((w) => ({ ...w, kind: 'weight' as Kind })),
    ...waists.map((w) => ({ ...w, kind: 'waist' as Kind })),
  ].sort((a, b) => b.date.localeCompare(a.date))
  if (!history.length) return null
  return (
    <div className="card">
      <h2 style={{ marginBottom: 4 }}>Verlauf</h2>
      {history.slice(0, all ? 200 : 8).map((h) => (
        <div key={`${h.kind}-${h.date}`} className="entry" onClick={() => onEdit(h.kind, h)}>
          <span className="thumb" style={{ width: 36, height: 36, color: h.kind === 'weight' ? '#f5d56b' : '#ff8473' }}>{h.kind === 'weight' ? <Scale size={17} /> : <Ruler size={17} />}</span>
          <span className="grow small">{new Date(h.date + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: '2-digit' })}</span>
          <strong className="num">{fmt(h.value, 1)} {h.kind === 'weight' ? 'kg' : 'cm'}</strong>
        </div>
      ))}
      {history.length > 8 && !all && <button className="btn sm ghost block" onClick={() => setAll(true)}>Alle anzeigen</button>}
    </div>
  )
}

export function MeasureSheet({ kind, entry, profile, onClose }: { kind: Kind; entry?: DayValue; profile: Profile; onClose: () => void }) {
  const table = kind === 'weight' ? db.weights : db.waists
  const last = useLiveQuery(() => table.orderBy('date').last(), [kind])
  const [date, setDate] = useState(entry?.date ?? todayStr())
  const [value, setValue] = useState<number | undefined>(entry?.value)
  const v = value ?? last?.value ?? (kind === 'weight' ? profile.startWeight : profile.startWaist)
  const unit = kind === 'weight' ? 'kg' : 'cm'
  const step = kind === 'weight' ? 0.1 : 0.5

  const save = async () => {
    if (!v) return
    if (entry && entry.date !== date) await table.delete(entry.date)
    await table.put({ date, value: Math.round(v * 10) / 10 })
    haptic('success')
    if (!entry && last && kind === 'weight' && v < last.value) toast(`−${fmt(last.value - v, 1)} kg seit dem letzten Mal 💪`)
    else toast('Gespeichert')
    onClose()
  }

  const bump = (d: number) => {
    haptic('light')
    setValue(Math.round(((v ?? 0) + d) * 10) / 10)
  }

  return (
    <Sheet onClose={onClose}>
      <div className="stack" style={{ gap: 16 }}>
        <h2 className="center">{kind === 'weight' ? 'Gewicht' : 'Bauchumfang'}</h2>
        <div className="stepper">
          <button className="icon-btn round" style={{ width: 52, height: 52, fontSize: '1.4rem' }} onClick={() => bump(-step)}>−</button>
          <div style={{ width: 170 }}><NumInput value={v} onChange={setValue} big suffix={unit} /></div>
          <button className="icon-btn round" style={{ width: 52, height: 52, fontSize: '1.4rem' }} onClick={() => bump(step)}>+</button>
        </div>
        {last && !entry && <div className="center tiny muted">Zuletzt {fmt(last.value, 1)} {unit} am {shortDate(last.date)}</div>}
        {kind === 'waist' && <div className="center tiny muted">Auf Höhe des Bauchnabels, entspannt ausgeatmet, Maßband waagerecht.</div>}
        <div className="field"><label>Datum</label><input className="input" type="date" value={date} max={todayStr()} onChange={(e) => e.target.value && setDate(e.target.value)} /></div>
        {entry ? (
          <div className="row">
            <button className="btn danger" onClick={async () => { await table.delete(entry.date); haptic('medium'); onClose() }} aria-label="Löschen"><Trash2 size={18} /></button>
            <button className="btn primary grow" disabled={!v} onClick={save}>Speichern</button>
          </div>
        ) : (
          <button className="btn primary block" disabled={!v} onClick={save}>Speichern</button>
        )}
      </div>
    </Sheet>
  )
}

function PhotoViewer({ photo, photos, onClose }: { photo: Photo | 'compare'; photos: Photo[]; onClose: () => void }) {
  useBack(onClose)
  const sorted = [...photos].sort((a, b) => a.date.localeCompare(b.date))
  const pair = photo === 'compare' ? [sorted[0], sorted[sorted.length - 1]] : [photo]
  const remove = async (p: Photo) => {
    if (!(await confirmDialog({ title: 'Foto löschen?', ok: 'Löschen', danger: true }))) return
    await db.photos.delete(p.id!)
    onClose()
  }
  return (
    <motion.div className="screen" style={{ background: '#000', zIndex: 40 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div className="screen-inner" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
        <div className="screen-head">
          <button className="icon-btn" onClick={onClose} aria-label="Schließen"><X size={20} /></button>
          <h1>{photo === 'compare' ? 'Vorher / Nachher' : shortDate(photo.date)}</h1>
          {photo !== 'compare' && <button className="icon-btn" onClick={() => remove(photo)} aria-label="Löschen"><Trash2 size={18} /></button>}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${pair.length}, 1fr)`, gap: 8, flex: 1, minHeight: 0 }}>
          {pair.map((p, i) => (
            <div key={p.id} style={{ position: 'relative', borderRadius: 18, overflow: 'hidden', background: '#111' }}>
              <img src={p.dataUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
              <div className="badge" style={{ position: 'absolute', left: 8, top: 8, background: 'rgba(0,0,0,0.6)' }}>
                {pair.length > 1 ? (i === 0 ? 'Vorher · ' : 'Jetzt · ') : ''}{shortDate(p.date)}{p.weight ? ` · ${fmt(p.weight, 1)} kg` : ''}
              </div>
            </div>
          ))}
        </div>
        {photo === 'compare' && pair[0].weight && pair[1].weight && (
          <div className="center" style={{ padding: 16 }}>
            <span className="display lime" style={{ fontSize: '1.5rem' }}>−{fmt(pair[0].weight - pair[1].weight, 1)} kg</span>
          </div>
        )}
      </div>
    </motion.div>
  )
}
