import { useState } from 'react'
import { db, round1, scale, upsertFood, type Food, type Ingredient } from '../db'
import FoodSearch from '../components/FoodSearch'
import { AmountSheet } from '../components/Sheets'
import { AnimatePresence } from 'motion/react'
import { Plus, X } from 'lucide-react'
import { confirmDialog, fmt, NumInput, Screen, toast } from '../components/ui'
import { FoodThumb } from '../components/Sheets'

/** Rezept aus mehreren Zutaten. Wird als Lebensmittel (pro 100 g) mit Portionsgröße gespeichert. */
export default function RecipeEditor({ recipe, onClose }: { recipe?: Food; onClose: () => void }) {
  const [name, setName] = useState(recipe?.name ?? '')
  const [items, setItems] = useState<Ingredient[]>(recipe?.ingredients ?? [])
  const [portions, setPortions] = useState<number | undefined>(
    recipe?.servingG && recipe.ingredients ? Math.round(sumG(recipe.ingredients) / recipe.servingG) || 1 : 1,
  )
  const [cookedG, setCookedG] = useState<number | undefined>(undefined)
  const [picking, setPicking] = useState(false)
  const [picked, setPicked] = useState<Food | null>(null)

  const totalRaw = sumG(items)
  const total = items.reduce(
    (s, i) => ({ kcal: s.kcal + i.kcal, protein: s.protein + i.protein, carbs: s.carbs + i.carbs, fat: s.fat + i.fat }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  )
  const weight = cookedG || totalRaw
  const p = portions && portions > 0 ? portions : 1

  const save = async () => {
    if (!name.trim() || items.length === 0 || weight <= 0) return
    const f = 100 / weight
    const data: Food = {
      ...(recipe ?? {}),
      name: name.trim(),
      kcal: Math.round(total.kcal * f),
      protein: round1(total.protein * f),
      carbs: round1(total.carbs * f),
      fat: round1(total.fat * f),
      servingG: Math.round(weight / p),
      servingName: '1 Portion',
      source: 'recipe',
      ingredients: items,
    }
    if (recipe?.id != null) await db.foods.put({ ...data, id: recipe.id })
    else await db.foods.add(data)
    toast('Rezept gespeichert')
    onClose()
  }

  return (
    <>
      <Screen title={recipe ? 'Rezept bearbeiten' : 'Neues Rezept'} onClose={onClose}>
        <div className="stack">
          <div className="field"><label>Name</label><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Chili con Carne" /></div>

          <div className="card">
            <div className="spread" style={{ marginBottom: 8 }}>
              <h2 style={{ margin: 0 }}>Zutaten</h2>
              <button className="btn sm primary" onClick={() => setPicking(true)}><Plus size={16} /> Zutat</button>
            </div>
            {items.length === 0 && <div className="empty small">Noch keine Zutaten.</div>}
            {items.map((i, idx) => (
              <div key={idx} className="entry" style={{ cursor: 'default' }}>
                <FoodThumb food={{ name: i.name, source: 'base' }} size={38} />
                <div className="grow">
                  <div className="ellipsis">{i.name}</div>
                  <div className="small muted">{fmt(i.amountG)} g · {fmt(i.kcal)} kcal</div>
                </div>
                <button className="icon-btn sm" onClick={() => setItems(items.filter((_, j) => j !== idx))} aria-label="Entfernen"><X size={16} /></button>
              </div>
            ))}
          </div>

          <div className="grid2">
            <div className="field"><label>Anzahl Portionen</label><NumInput value={portions} onChange={setPortions} /></div>
            <div className="field"><label>Gewicht fertig (g, optional)</label><NumInput value={cookedG} onChange={setCookedG} placeholder={fmt(totalRaw)} /></div>
          </div>

          {items.length > 0 && (
            <div className="card small">
              <div>Gesamt: <strong>{fmt(total.kcal)} kcal</strong> · E {fmt(total.protein)} g · K {fmt(total.carbs)} g · F {fmt(total.fat)} g</div>
              <div style={{ marginTop: 6 }}>
                Pro Portion ({fmt(weight / p)} g): <strong>{fmt(total.kcal / p)} kcal</strong> · E {fmt(total.protein / p)} g · K {fmt(total.carbs / p)} g · F {fmt(total.fat / p)} g
              </div>
            </div>
          )}

          <button className="btn primary block" disabled={!name.trim() || items.length === 0} onClick={save}>Rezept speichern</button>
          {recipe?.id != null && (
            <button className="btn danger block" onClick={async () => {
              if (await confirmDialog({ title: 'Rezept löschen?', ok: 'Löschen', danger: true })) { await db.foods.delete(recipe.id!); onClose() }
            }}>Rezept löschen</button>
          )}
        </div>
      </Screen>

      {picking && (
        <Screen title="Zutat wählen" onClose={() => setPicking(false)}>
          <FoodSearch onPick={setPicked} />
        </Screen>
      )}
      <AnimatePresence>{picked && (
        <AmountSheet
          food={picked}
          meal="mittag"
          saveLabel="Zutat hinzufügen"
          onClose={() => setPicked(null)}
          onSave={async (grams) => {
            const f = await upsertFood(picked)
            const v = scale(f, grams)
            setItems((xs) => [...xs, { foodId: f.id, name: f.name, amountG: grams, kcal: v.kcal, protein: v.protein, carbs: v.carbs, fat: v.fat }])
            setPicked(null)
            setPicking(false)
          }}
        />
      )}</AnimatePresence>
    </>
  )
}

function sumG(items: Ingredient[]) {
  return items.reduce((s, i) => s + i.amountG, 0)
}
