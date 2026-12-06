import { useState } from 'react'
import { AlertTriangle, Check, Heart, Pencil, Trash2 } from 'lucide-react'
import { db, MEALS, round1, scale, type Entry, type Food, type Meal } from '../db'
import { confirmDialog, fmt, NumInput, NutriScore, Ring, Segmented, Sheet } from './ui'
import { haptic } from '../lib/native'
import { checkNutrients } from '../lib/plausibility'

export function MealChips({ meal, onChange }: { meal: Meal; onChange: (m: Meal) => void }) {
  return (
    <div className="chips scroll">
      {MEALS.map((m) => (
        <button key={m.id} className={`chip ${meal === m.id ? 'active' : ''}`} onClick={() => { haptic('light'); onChange(m.id) }}>
          {m.icon} {m.label}
        </button>
      ))}
    </div>
  )
}

export function FoodThumb({ food, size = 46 }: { food: Pick<Food, 'imageUrl' | 'source' | 'name'>; size?: number }) {
  const [broken, setBroken] = useState(false)
  const emoji = food.source === 'recipe' ? '🍲' : food.source === 'custom' ? '✏️' : guessEmoji(food.name)
  return (
    <div className="thumb" style={{ width: size, height: size }}>
      {food.imageUrl && !broken ? <img src={food.imageUrl} alt="" loading="lazy" onError={() => setBroken(true)} /> : emoji}
    </div>
  )
}

const EMOJI: [RegExp, string][] = [
  [/brot|brötchen|toast|wrap/i, '🍞'], [/ei\b|eier/i, '🥚'], [/quark|skyr|joghurt|milch|käse|frischkäse|mozzarella|hüttenkäse|butter/i, '🥛'],
  [/hähnchen|pute|huhn|chicken/i, '🍗'], [/hack|rind|steak|fleisch|wurst|salami|schinken|leberkäse|döner/i, '🥩'],
  [/lachs|thunfisch|fisch/i, '🐟'], [/apfel/i, '🍎'], [/banane/i, '🍌'], [/orange|saft/i, '🍊'], [/beere|erdbeer/i, '🍓'], [/traube/i, '🍇'],
  [/tomate/i, '🍅'], [/gurke|salat|brokkoli|gemüse|paprika|karotte/i, '🥦'], [/kartoffel|pommes/i, '🥔'], [/reis/i, '🍚'], [/nudel|pasta/i, '🍝'],
  [/pizza/i, '🍕'], [/schoko|riegel/i, '🍫'], [/chips/i, '🥨'], [/gummi/i, '🍬'], [/nuss|erdnuss/i, '🥜'], [/öl/i, '🫒'],
  [/cola|energy|limo/i, '🥤'], [/bier/i, '🍺'], [/kaffee/i, '☕'], [/protein|whey|shake/i, '💪'], [/hafer|müsli/i, '🥣'],
]
function guessEmoji(name: string) {
  return EMOJI.find(([r]) => r.test(name))?.[1] ?? '🍽️'
}

function NutrientPreview({ food, grams }: { food: Food; grams: number }) {
  const v = scale(food, grams)
  const pk = v.protein * 4, ck = v.carbs * 4, fk = v.fat * 9
  const tot = pk + ck + fk || 1
  return (
    <div className="card flat tight" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 16 }}>
      <Ring value={v.kcal} max={Math.max(v.kcal, 1)} size={88} stroke={9}>
        <span className="display num" style={{ fontWeight: 800, fontSize: '1.25rem' }}>{fmt(v.kcal)}</span>
        <span className="tiny muted">kcal</span>
      </Ring>
      <div className="grow stack" style={{ gap: 8 }}>
        {[
          ['Protein', v.protein, pk / tot, 'var(--protein)'],
          ['Kohlenhydrate', v.carbs, ck / tot, 'var(--carbs)'],
          ['Fett', v.fat, fk / tot, 'var(--fat)'],
        ].map(([l, g, share, c]) => (
          <div key={l as string} className="spread small">
            <span className="row" style={{ gap: 8 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: c as string }} />{l as string}</span>
            <span className="num"><b>{fmt(g as number, 1)} g</b> <span className="muted tiny">{Math.round((share as number) * 100)}%</span></span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Menge wählen und eintragen */
const LIQUID = /getränk|saft|bier|wein|sekt|cola|limo|schorle|milch|drink|smoothie|likör|schnaps|\bml\b/i
export const isLiquid = (f: Pick<Food, 'name' | 'servingName'>) => LIQUID.test(f.name) || LIQUID.test(f.servingName ?? '')

/** Warnt, wenn Kalorien und Makros nicht zusammenpassen (z. B. kJ statt kcal). */
export function PlausibilityNote({ food, onChange, onEdit }: { food: Food; onChange: (patch: Partial<Food>) => void; onEdit?: () => void }) {
  if (food.checked || food.source === 'recipe' || food.source === 'base') return null
  const r = checkNutrients(food, { liquid: isLiquid(food) })
  if (r.ok) return null
  const persist = async (patch: Partial<Food>) => {
    haptic('success')
    onChange(patch)
    if (food.id != null) await db.foods.update(food.id, patch)
  }
  return (
    <div className="card tight" style={{ margin: 0, borderColor: r.level === 'error' ? 'rgba(255,93,93,0.4)' : 'rgba(255,190,107,0.35)', background: r.level === 'error' ? 'rgba(255,93,93,0.08)' : 'rgba(255,190,107,0.07)' }}>
      <div className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
        <AlertTriangle size={18} color={r.level === 'error' ? 'var(--danger)' : 'var(--warn)'} style={{ flexShrink: 0, marginTop: 2 }} />
        <div className="grow">
          <div className="small bold">{r.title}</div>
          <div className="tiny text-2" style={{ marginTop: 2, lineHeight: 1.45 }}>{r.message}</div>
          <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            {r.fixKcal != null && <button className="btn sm primary" onClick={() => persist({ kcal: r.fixKcal!, checked: true })}>Auf {fmt(r.fixKcal)} kcal korrigieren</button>}
            {onEdit && <button className="btn sm" onClick={onEdit}><Pencil size={14} /> Bearbeiten</button>}
            <button className="btn sm ghost" onClick={() => persist({ checked: true })}><Check size={14} /> Stimmt so</button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function AmountSheet({ food: foodIn, meal: initialMeal, onClose, onSave, onEdit, saveLabel = 'Eintragen', initialGrams }: {
  food: Food
  meal: Meal
  onClose: () => void
  onSave: (grams: number, meal: Meal) => void
  onEdit?: () => void
  saveLabel?: string
  initialGrams?: number
}) {
  const [patch, setPatch] = useState<Partial<Food>>({})
  const food = { ...foodIn, ...patch }
  const hasServing = !!food.servingG
  const [unit, setUnit] = useState<'g' | 'portion'>(hasServing && !initialGrams ? 'portion' : 'g')
  const [qty, setQty] = useState<number | undefined>(initialGrams ?? (hasServing ? 1 : 100))
  const [meal, setMeal] = useState(initialMeal)
  const [fav, setFav] = useState(!!food.favorite)

  const grams = unit === 'portion' ? (qty ?? 0) * (food.servingG ?? 0) : qty ?? 0

  const changeUnit = (u: 'g' | 'portion') => {
    if (u === unit) return
    if (u === 'portion' && food.servingG) setQty(round1(grams / food.servingG) || 1)
    if (u === 'g') setQty(Math.round(grams) || 100)
    setUnit(u)
  }

  const toggleFav = async () => {
    const next = !fav
    setFav(next)
    haptic(next ? 'success' : 'light')
    if (food.id != null) await db.foods.update(food.id, { favorite: next ? 1 : 0 })
    else food.favorite = next ? 1 : 0
  }

  const presets = unit === 'portion' ? [0.5, 1, 1.5, 2, 3] : [50, 100, 150, 200, 250, 300]

  return (
    <Sheet onClose={onClose}>
      <div className="stack" style={{ gap: 16 }}>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <FoodThumb food={food} size={56} />
          <div className="grow">
            <h2 style={{ lineHeight: 1.25 }}>{food.name}</h2>
            <div className="row small muted" style={{ gap: 6, marginTop: 3 }}>
              {food.brand && <span className="ellipsis">{food.brand}</span>}
              <NutriScore grade={food.nutriscore} />
              <span className="num">{fmt(food.kcal)} kcal/100 g</span>
            </div>
          </div>
          <button className="icon-btn" onClick={toggleFav} aria-label="Favorit" style={{ color: fav ? '#ff5f7e' : undefined }}>
            <Heart size={20} fill={fav ? '#ff5f7e' : 'none'} />
          </button>
          {onEdit && <button className="icon-btn" onClick={onEdit} aria-label="Bearbeiten"><Pencil size={18} /></button>}
        </div>

        <PlausibilityNote food={food} onChange={(p) => { Object.assign(foodIn, p); setPatch((o) => ({ ...o, ...p })) }} onEdit={onEdit} />

        {hasServing && (
          <Segmented value={unit} onChange={changeUnit} options={[['portion', food.servingName ?? 'Portion'], ['g', 'Gramm']]} />
        )}
        <div className="row" style={{ gap: 10 }}>
          <div className="grow"><NumInput value={qty} onChange={setQty} big autoFocus={!hasServing} /></div>
          <div className="display" style={{ fontWeight: 700, minWidth: 60, color: 'var(--muted)' }}>
            {unit === 'g' ? 'g' : `× ${fmt(food.servingG!)} g`}
          </div>
        </div>
        <div className="chips scroll">
          {presets.map((p) => (
            <button key={p} className={`chip ${qty === p ? 'active' : ''}`} onClick={() => { haptic('light'); setQty(p) }}>
              {unit === 'g' ? `${p} g` : `${fmt(p, 1)}×`}
            </button>
          ))}
        </div>

        <NutrientPreview food={food} grams={grams} />
        <MealChips meal={meal} onChange={setMeal} />
        <button className="btn primary block" disabled={!grams || grams <= 0} onClick={() => { haptic('success'); onSave(Math.round(grams * 10) / 10, meal) }}>
          {saveLabel} · {fmt(scale(food, grams).kcal)} kcal
        </button>
      </div>
    </Sheet>
  )
}

/** Vorhandenen Eintrag bearbeiten */
export function EntrySheet({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const remove = async () => {
    haptic('medium')
    await db.entries.delete(entry.id!)
    onClose()
  }

  if (entry.amountG <= 0) {
    return <QuickAddSheet date={entry.date} meal={entry.meal} entry={entry} onClose={onClose} onDelete={remove} />
  }
  const per100: Food = {
    name: entry.name,
    kcal: (entry.kcal / entry.amountG) * 100,
    protein: (entry.protein / entry.amountG) * 100,
    carbs: (entry.carbs / entry.amountG) * 100,
    fat: (entry.fat / entry.amountG) * 100,
    source: 'custom',
  }
  return <AmountEdit entry={entry} food={per100} onClose={onClose} onDelete={remove} />
}

function AmountEdit({ entry, food, onClose, onDelete }: { entry: Entry; food: Food; onClose: () => void; onDelete: () => void }) {
  const [grams, setGrams] = useState<number | undefined>(entry.amountG)
  const [meal, setMeal] = useState(entry.meal)
  const save = async () => {
    if (!grams) return
    const v = scale(food, grams)
    await db.entries.update(entry.id!, {
      amountG: grams, meal,
      kcal: Math.round(v.kcal), protein: round1(v.protein), carbs: round1(v.carbs), fat: round1(v.fat),
    })
    haptic('success')
    onClose()
  }
  return (
    <Sheet onClose={onClose}>
      <div className="stack" style={{ gap: 16 }}>
        <h2>{entry.name}</h2>
        <div className="row"><div className="grow"><NumInput value={grams} onChange={setGrams} big /></div><span className="display muted bold">g</span></div>
        <NutrientPreview food={food} grams={grams ?? 0} />
        <MealChips meal={meal} onChange={setMeal} />
        <div className="row">
          <button className="btn danger" onClick={onDelete} aria-label="Löschen"><Trash2 size={18} /></button>
          <button className="btn primary grow" disabled={!grams} onClick={save}>Speichern</button>
        </div>
      </div>
    </Sheet>
  )
}

/** Schnelleintrag nur mit Kalorien (und optional Makros) */
export function QuickAddSheet({ date, meal: initialMeal, entry, onClose, onDelete }: {
  date: string
  meal: Meal
  entry?: Entry
  onClose: () => void
  onDelete?: () => void
}) {
  const [name, setName] = useState(entry?.name ?? '')
  const [kcal, setKcal] = useState<number | undefined>(entry?.kcal)
  const [protein, setProtein] = useState<number | undefined>(entry?.protein || undefined)
  const [carbs, setCarbs] = useState<number | undefined>(entry?.carbs || undefined)
  const [fat, setFat] = useState<number | undefined>(entry?.fat || undefined)
  const [meal, setMeal] = useState(initialMeal)

  const save = async () => {
    if (!kcal) return
    const data = {
      date, meal, name: name.trim() || 'Schnelleintrag', amountG: 0,
      kcal: Math.round(kcal), protein: protein ?? 0, carbs: carbs ?? 0, fat: fat ?? 0,
    }
    if (entry?.id != null) await db.entries.update(entry.id, data)
    else await db.entries.add({ ...data, createdAt: Date.now() })
    haptic('success')
    onClose()
  }

  return (
    <Sheet onClose={onClose}>
      <div className="stack" style={{ gap: 14 }}>
        <h2>⚡ Schnelleintrag</h2>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Bezeichnung, z. B. Kuchen bei Oma" />
        <div className="row"><div className="grow"><NumInput value={kcal} onChange={setKcal} big autoFocus placeholder="0" /></div><span className="display muted bold">kcal</span></div>
        <div className="grid3">
          <div className="field"><label>Protein</label><NumInput value={protein} onChange={setProtein} suffix="g" /></div>
          <div className="field"><label>Kohlenh.</label><NumInput value={carbs} onChange={setCarbs} suffix="g" /></div>
          <div className="field"><label>Fett</label><NumInput value={fat} onChange={setFat} suffix="g" /></div>
        </div>
        <MealChips meal={meal} onChange={setMeal} />
        {onDelete ? (
          <div className="row">
            <button className="btn danger" onClick={async () => { if (await confirmDialog({ title: 'Eintrag löschen?', ok: 'Löschen', danger: true })) onDelete() }} aria-label="Löschen"><Trash2 size={18} /></button>
            <button className="btn primary grow" disabled={!kcal} onClick={save}>Speichern</button>
          </div>
        ) : (
          <button className="btn primary block" disabled={!kcal} onClick={save}>Eintragen</button>
        )}
      </div>
    </Sheet>
  )
}
