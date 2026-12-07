import { useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence } from 'motion/react'
import { Bell, ChevronRight, Database, Download, Droplets, Lightbulb, RefreshCw, Scale, Soup, Target, Trash2, Upload, UserRound, UtensilsCrossed, Sparkles, Info } from 'lucide-react'
import { db, todayStr, type Food, type Profile, type Reminders, type Targets } from '../db'
import ProfileForm from '../components/ProfileForm'
import { FoodRow } from '../components/FoodSearch'
import { confirmDialog, fmt, NumInput, Screen, Sheet, Switch, toast } from '../components/ui'
import { useUpdate } from '../components/UpdateBanner'
import { exportBackup, haptic, importBackup, isNative } from '../lib/native'
import { ACTIVITIES } from '../lib/calc'
import { DEFAULT_REMINDERS, syncReminders } from '../lib/reminders'
import { APP_VERSION, currentNews } from '../lib/updater'
import { TIPS } from '../lib/tips'
import FoodEditor from './FoodEditor'
import RecipeEditor from './RecipeEditor'

export default function Settings({ profile }: { profile: Profile }) {
  const [open, setOpen] = useState<'profile' | 'targets' | 'foods' | 'tips' | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const latestWeight = useLiveQuery(() => db.weights.orderBy('date').last(), [])?.value ?? profile.startWeight
  const counts = useLiveQuery(async () => ({ entries: await db.entries.count(), days: (await db.entries.orderBy('date').uniqueKeys()).length }), []) ?? { entries: 0, days: 0 }
  const t = profile.targets
  const rem = profile.reminders ?? DEFAULT_REMINDERS
  const { state, check, apply, showNews } = useUpdate()
  const news = currentNews()

  const setRem = async (r: Reminders) => {
    await db.profile.update(1, { reminders: r })
    try {
      await syncReminders(r)
    } catch {
      toast('Erinnerungen konnten nicht geplant werden', false)
    }
  }

  return (
    <>
      <div className="page-head"><div><div className="eyebrow">Profil & Einstellungen</div><h1>Profil</h1></div></div>

      <div className="card hero pressable" onClick={() => setOpen('profile')}>
        <div className="row" style={{ gap: 14 }}>
          <div style={{ width: 60, height: 60, borderRadius: 20, background: 'var(--grad)', color: 'var(--accent-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.6rem', fontWeight: 800, fontFamily: 'var(--display)' }}>
            {(profile.name?.[0] ?? '🙂').toUpperCase()}
          </div>
          <div className="grow">
            <h2>{profile.name || 'Dein Profil'}</h2>
            <div className="tiny muted">{profile.age} J. · {profile.heightCm} cm · {fmt(latestWeight, 1)} kg → {fmt(profile.goalWeight, 1)} kg</div>
            <div className="tiny muted">{ACTIVITIES.find((a) => a.id === profile.activity)?.label} · {profile.sessionsPerWeek}× Fußball</div>
          </div>
          <ChevronRight size={20} color="var(--muted)" />
        </div>
        <div className="grid3" style={{ marginTop: 16 }}>
          <div className="stat"><span className="v num" style={{ fontSize: '1.2rem' }}>{counts.days}</span><span className="l">Tage getrackt</span></div>
          <div className="stat"><span className="v num" style={{ fontSize: '1.2rem' }}>{counts.entries}</span><span className="l">Einträge</span></div>
          <div className="stat"><span className="v num" style={{ fontSize: '1.2rem' }}>{fmt(profile.startWeight - latestWeight, 1)}</span><span className="l">kg verloren</span></div>
        </div>
      </div>

      <Group title="Ziele">
        <Item Icon={Target} color="#cdf564" title="Tagesziel" sub={`${fmt(t.kcal)} kcal · P ${t.protein} · K ${t.carbs} · F ${t.fat} g${profile.customTargets ? ' · manuell' : ''}`} onClick={() => setOpen('targets')} />
        <Item Icon={UserRound} color="#b39dff" title="Profil & neu berechnen" sub={`${fmt(profile.paceKg, 2)} kg pro Woche`} onClick={() => setOpen('profile')} />
        <div className="setting">
          <span className="ico" style={{ background: '#7cc7ff', color: '#0b0b0b' }}><Droplets size={17} strokeWidth={2.3} /></span>
          <div className="grow"><div className="bold small">Wasserziel</div><div className="tiny muted">{fmt(profile.waterGoalMl / 1000, 2)} Liter am Tag</div></div>
          <button className="icon-btn sm" onClick={() => db.profile.update(1, { waterGoalMl: Math.max(1000, profile.waterGoalMl - 250) })}>−</button>
          <button className="icon-btn sm" onClick={() => db.profile.update(1, { waterGoalMl: Math.min(6000, profile.waterGoalMl + 250) })}>+</button>
        </div>
      </Group>

      <Group title="Erinnerungen">
        <div className="setting">
          <span className="ico" style={{ background: '#b39dff', color: '#0b0b0b' }}><Scale size={17} strokeWidth={2.3} /></span>
          <div className="grow"><div className="bold small">Wiegen</div><div className="tiny muted">täglich · So. Bauch</div></div>
          {rem.weigh.on && <input type="time" className="input time-input" style={{ width: 'auto', minHeight: 36, padding: '4px 10px', fontSize: '0.9rem', borderRadius: 999 }} value={rem.weigh.time} onChange={(e) => e.target.value && setRem({ ...rem, weigh: { ...rem.weigh, time: e.target.value } })} />}
          <Switch on={rem.weigh.on} onChange={(on) => setRem({ ...rem, weigh: { ...rem.weigh, on } })} />
        </div>
        <div className="setting">
          <span className="ico" style={{ background: '#cdf564', color: '#0b0b0b' }}><UtensilsCrossed size={17} strokeWidth={2.3} /></span>
          <div className="grow"><div className="bold small">Mahlzeiten eintragen</div><div className="tiny muted">13:30 und 20:00 Uhr</div></div>
          <Switch on={rem.meals.on} onChange={(on) => setRem({ ...rem, meals: { on } })} />
        </div>
        <div className="setting">
          <span className="ico" style={{ background: '#7cc7ff', color: '#0b0b0b' }}><Droplets size={17} strokeWidth={2.3} /></span>
          <div className="grow"><div className="bold small">Wasser trinken</div><div className="tiny muted">10, 13, 16 und 19 Uhr</div></div>
          <Switch on={rem.water.on} onChange={(on) => setRem({ ...rem, water: { on } })} />
        </div>
        {!isNative && <div className="tiny muted" style={{ paddingTop: 8 }}><Bell size={12} /> Benachrichtigungen funktionieren in der Android-App.</div>}
      </Group>

      <Group title="Lebensmittel & Wissen">
        <Item Icon={Soup} color="#ff8473" title="Meine Lebensmittel & Rezepte" sub="Bearbeiten oder löschen" onClick={() => setOpen('foods')} />
        <Item Icon={Lightbulb} color="#8de8e6" title="Tipps gegen Bauchfett" sub="Was wirklich hilft" onClick={() => setOpen('tips')} />
      </Group>

      <Group title="App">
        <div className="setting">
          <span className="ico" style={{ background: '#8de8e6', color: '#0b0b0b' }}><Sparkles size={17} strokeWidth={2.3} /></span>
          <div className="grow">
            <div className="bold small">Version {APP_VERSION}</div>
            <div className="tiny muted">
              {state.s === 'checking' && 'Ich schaue nach …'}
              {state.s === 'web-downloading' && `Update ${state.manifest.version} wird geladen … ${state.pct} %`}
              {state.s === 'native' && `Großes Update ${state.manifest.version} – neue App nötig`}
              {state.s === 'native-downloading' && `Lädt … ${state.pct} %`}
              {state.s === 'error' && 'Gerade kein Internet'}
              {(state.s === 'idle' || state.s === 'uptodate' || state.s === 'web-ready') &&
                (news ? `Update vom ${new Date(news.date).toLocaleString('de-DE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} Uhr` : state.s === 'uptodate' ? 'Alles aktuell' : 'Updates kommen von allein')}
            </div>
          </div>
        </div>
        {state.s === 'web-ready' ? (
          <button className="btn primary block" style={{ marginTop: 6 }} onClick={() => { haptic('medium'); apply() }}><RefreshCw size={16} /> Update {state.manifest.version} jetzt einspielen</button>
        ) : state.s === 'native' ? (
          <button className="btn primary block" style={{ marginTop: 6 }} onClick={() => { haptic('medium'); apply() }}><Download size={16} /> Neue App-Version installieren</button>
        ) : (
          <button className="btn block" style={{ marginTop: 6 }} disabled={state.s === 'checking' || state.s === 'web-downloading' || state.s === 'native-downloading'} onClick={() => { haptic('light'); check(true) }}>
            {state.s === 'checking' || state.s === 'web-downloading' ? <span className="spinner" style={{ width: 16, height: 16 }} /> : <RefreshCw size={15} />} Nach Updates schauen
          </button>
        )}
        {news && <Item Icon={Info} color="#b39dff" title="Was ist neu?" sub={`Version ${news.version}`} onClick={() => showNews(news)} />}
      </Group>

      <Group title="Daten">
        <div className="tiny muted" style={{ paddingBottom: 6 }}><Database size={12} /> Alles liegt nur auf deinem Handy. Mach ab und zu ein Backup (z. B. in Google Drive), damit beim Handywechsel nichts verloren geht.</div>
        <Item Icon={Upload} color="#cdf564" title="Backup erstellen" sub="Als Datei speichern oder senden" onClick={() => exportBackup().then(() => haptic('success')).catch((e) => toast(String(e.message ?? e), false))} />
        <Item Icon={Download} color="#b39dff" title="Backup laden" sub="Ersetzt alle aktuellen Daten" onClick={() => fileRef.current?.click()} />
        <Item Icon={Trash2} color="#ff5d5d" title="Alle Daten löschen" sub="Kann nicht rückgängig gemacht werden" onClick={async () => {
          if (!(await confirmDialog({ title: 'Wirklich alles löschen?', text: 'Alle Einträge, Gewichte, Fotos und Einstellungen werden gelöscht. Das kann nicht rückgängig gemacht werden.', ok: 'Alles löschen', danger: true }))) return
          await db.delete()
          location.reload()
        }} />
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          if (!(await confirmDialog({ title: 'Backup laden?', text: 'Alle aktuellen Daten werden durch das Backup ersetzt.', ok: 'Laden' }))) return
          try {
            await importBackup(f)
            haptic('success')
            toast('Backup geladen')
          } catch (err) {
            toast(err instanceof Error ? err.message : 'Backup konnte nicht geladen werden', false)
          }
        }} />
      </Group>

      <div className="tiny muted center" style={{ margin: '8px 0 4px' }}>
        <Info size={11} /> Lebensmitteldaten: Open Food Facts (ODbL) · Keine Werbung, kein Abo, kein Tracking
      </div>

      {open === 'profile' && (
        <Screen title="Profil" onClose={() => setOpen(null)}>
          <ProfileForm
            initial={{
              name: profile.name, sex: profile.sex, age: profile.age, heightCm: profile.heightCm, weightKg: latestWeight,
              goalWeight: profile.goalWeight, activity: profile.activity, sessionsPerWeek: profile.sessionsPerWeek, paceKg: profile.paceKg,
            }}
            showWaist={false}
            submitLabel="Speichern & Ziel übernehmen"
            onSubmit={async (v, r) => {
              await db.profile.update(1, {
                name: v.name, sex: v.sex, age: v.age, heightCm: v.heightCm, goalWeight: v.goalWeight,
                activity: v.activity, sessionsPerWeek: v.sessionsPerWeek, paceKg: v.paceKg,
                targets: { kcal: r.kcal, protein: r.protein, carbs: r.carbs, fat: r.fat },
                customTargets: false,
              })
              if (v.weightKg !== latestWeight) await db.weights.put({ date: todayStr(), value: v.weightKg })
              haptic('success')
              toast('Neues Ziel gespeichert')
              setOpen(null)
            }}
          />
        </Screen>
      )}
      <AnimatePresence>{open === 'targets' && <TargetsSheet key="t" targets={t} onClose={() => setOpen(null)} />}</AnimatePresence>
      {open === 'foods' && <MyFoods onClose={() => setOpen(null)} />}
      {open === 'tips' && (
        <Screen title="Tipps gegen Bauchfett" onClose={() => setOpen(null)}>
          {TIPS.map(([h, text], i) => (
            <div className="card tight" key={h} style={{ display: 'flex', gap: 12 }}>
              <div className="thumb display" style={{ fontWeight: 800, color: 'var(--accent)' }}>{i + 1}</div>
              <div><h3 style={{ marginBottom: 4 }}>{h}</h3><div className="small text-2">{text}</div></div>
            </div>
          ))}
        </Screen>
      )}
    </>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <div className="eyebrow" style={{ margin: '20px 6px 8px' }}>{title}</div>
      <div className="card" style={{ paddingTop: 4, paddingBottom: 4 }}>{children}</div>
    </>
  )
}

function Item({ Icon, color, title, sub, onClick }: { Icon: typeof Bell; color: string; title: string; sub?: string; onClick: () => void }) {
  return (
    <div className="setting pressable" onClick={() => { haptic('light'); onClick() }} role="button">
      <span className="ico" style={{ background: color, color: '#0b0b0b' }}><Icon size={17} strokeWidth={2.3} /></span>
      <div className="grow"><div className="bold small">{title}</div>{sub && <div className="tiny muted ellipsis">{sub}</div>}</div>
      <ChevronRight size={18} color="var(--muted)" />
    </div>
  )
}

function TargetsSheet({ targets, onClose }: { targets: Targets; onClose: () => void }) {
  const [v, setV] = useState<Partial<Targets>>(targets)
  const macroKcal = (v.protein ?? 0) * 4 + (v.carbs ?? 0) * 4 + (v.fat ?? 0) * 9
  const ok = v.kcal && v.protein != null && v.carbs != null && v.fat != null
  return (
    <Sheet onClose={onClose}>
      <div className="stack" style={{ gap: 14 }}>
        <h2>Ziele selbst setzen</h2>
        <div className="row"><div className="grow"><NumInput value={v.kcal} onChange={(x) => setV({ ...v, kcal: x })} big /></div><span className="display muted bold">kcal</span></div>
        <div className="grid3">
          <div className="field"><label>Protein</label><NumInput value={v.protein} onChange={(x) => setV({ ...v, protein: x })} suffix="g" /></div>
          <div className="field"><label>Kohlenh.</label><NumInput value={v.carbs} onChange={(x) => setV({ ...v, carbs: x })} suffix="g" /></div>
          <div className="field"><label>Fett</label><NumInput value={v.fat} onChange={(x) => setV({ ...v, fat: x })} suffix="g" /></div>
        </div>
        <div className="small muted num">Makros ergeben {fmt(macroKcal)} kcal{v.kcal && Math.abs(macroKcal - v.kcal) > 50 ? ` – weicht um ${fmt(macroKcal - v.kcal)} kcal ab` : ' ✓'}</div>
        <button className="btn primary block" disabled={!ok} onClick={async () => {
          await db.profile.update(1, { targets: v as Targets, customTargets: true })
          haptic('success')
          onClose()
        }}>Speichern</button>
      </div>
    </Sheet>
  )
}

function MyFoods({ onClose }: { onClose: () => void }) {
  const foods = useLiveQuery(() => db.foods.where('source').anyOf('custom', 'recipe', 'off').sortBy('name'), []) ?? []
  const [edit, setEdit] = useState<Food | null>(null)
  return (
    <>
      <Screen title="Meine Lebensmittel" onClose={onClose}>
        {foods.length === 0 && <div className="empty"><div className="big-emoji">🥗</div>Noch keine eigenen oder gescannten Lebensmittel.</div>}
        {foods.map((f) => <FoodRow key={f.id} food={f} onClick={() => setEdit(f)} />)}
      </Screen>
      {edit && edit.source === 'recipe' && <RecipeEditor recipe={edit} onClose={() => setEdit(null)} />}
      {edit && edit.source !== 'recipe' && <FoodEditor food={edit} onClose={() => setEdit(null)} />}
    </>
  )
}
