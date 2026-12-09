import { checkNutrients } from '../lib/plausibility'
import { useState } from 'react'
import { db, round1, type Food } from '../db'
import { confirmDialog, NumInput, Screen, Segmented, toast } from '../components/ui'
import { haptic } from '../lib/native'

/** Eigenes Lebensmittel anlegen oder bearbeiten. Werte können pro 100 g oder pro Portion eingegeben werden. */
export default function FoodEditor({ food, barcode, prefill, onClose, onSaved }: {
  food?: Food
  barcode?: string
  /** Name, Marke, Bild aus Open Food Facts, wenn dort Nährwerte fehlen */
  prefill?: { name: string; brand?: string; barcode?: string; imageUrl?: string }
  onClose: () => void
  onSaved?: (f: Food) => void
}) {
  const [name, setName] = useState(food?.name ?? prefill?.name ?? '')
  const [brand, setBrand] = useState(food?.brand ?? prefill?.brand ?? '')
  const [mode, setMode] = useState<'100g' | 'portion'>('100g')
  const [servingG, setServingG] = useState<number | undefined>(food?.servingG)
  const [servingName, setServingName] = useState(food?.servingName ?? '')
  const [kcal, setKcal] = useState<number | undefined>(food?.kcal)
  const [protein, setProtein] = useState<number | undefined>(food?.protein)
  const [carbs, setCarbs] = useState<number | undefined>(food?.carbs)
  const [fat, setFat] = useState<number | undefined>(food?.fat)

  const canSave = name.trim() && kcal != null && (mode === '100g' || (servingG && servingG > 0))

  const save = async () => {
    if (!canSave) return
    const f = mode === 'portion' ? 100 / servingG! : 1
    const data: Food = {
      ...(food ?? {}),
      name: name.trim(),
      brand: brand.trim() || undefined,
      barcode: food?.barcode ?? barcode ?? prefill?.barcode,
      imageUrl: food?.imageUrl ?? prefill?.imageUrl,
      kcal: Math.round(kcal! * f),
      protein: round1((protein ?? 0) * f),
      carbs: round1((carbs ?? 0) * f),
      fat: round1((fat ?? 0) * f),
      servingG: servingG || undefined,
      servingName: servingG ? servingName.trim() || 'Portion' : undefined,
      checked: true,
      source: food?.source === 'off' || food?.source === 'base' ? food.source : food?.source ?? 'custom',
    }
    if (food?.id != null) {
      await db.foods.put({ ...data, id: food.id })
      data.id = food.id
    } else {
      data.id = await db.foods.add(data)
    }
    haptic('success')
    toast('Gespeichert')
    onSaved?.(data)
    onClose()
  }

  const remove = async () => {
    if (food?.id == null) return
    if (!(await confirmDialog({ title: `„${food.name}“ löschen?`, text: 'Bereits eingetragene Mahlzeiten bleiben erhalten.', ok: 'Löschen', danger: true }))) return
    await db.foods.delete(food.id)
    onClose()
  }

  const unit = mode === '100g' ? 'pro 100 g' : 'pro Portion'

  return (
    <Screen title={food?.id != null ? 'Lebensmittel bearbeiten' : 'Neues Lebensmittel'} onClose={onClose}>
      <div className="stack">
        {barcode && <div className="card tight small text-2">📦 Barcode {barcode} wurde online nicht gefunden. Trag die Werte von der Verpackung ein – beim nächsten Scan kennt die App das Produkt.</div>}
        <div className="field"><label>Name</label><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Protein-Pudding" /></div>
        <div className="field"><label>Marke (optional)</label><input className="input" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="z. B. Gut&Günstig" /></div>

        <div className="grid2">
          <div className="field"><label>Portionsgröße (optional)</label><NumInput value={servingG} onChange={setServingG} placeholder="z. B. 200" suffix="g" /></div>
          <div className="field"><label>Portionsname</label><input className="input" value={servingName} onChange={(e) => setServingName(e.target.value)} placeholder="z. B. 1 Becher" /></div>
        </div>

        <div className="card stack">
          <div className="spread">
            <h2 style={{ margin: 0 }}>Nährwerte</h2>
            <div style={{ width: 200 }}>
              <Segmented value={mode} onChange={(m) => (m === 'portion' && !servingG ? toast('Erst Portionsgröße eintragen', false) : setMode(m))} options={[['100g', '100 g'], ['portion', 'Portion']]} />
            </div>
          </div>
          <div className="field"><label>Kalorien (kcal) {unit}</label><NumInput value={kcal} onChange={setKcal} /></div>
          <LiveCheck kcal={kcal} protein={protein} carbs={carbs} fat={fat} factor={mode === 'portion' && servingG ? 100 / servingG : 1} />
          <div className="grid3">
            <div className="field"><label>Protein</label><NumInput value={protein} onChange={setProtein} suffix="g" /></div>
            <div className="field"><label>Kohlenh.</label><NumInput value={carbs} onChange={setCarbs} suffix="g" /></div>
            <div className="field"><label>Fett</label><NumInput value={fat} onChange={setFat} suffix="g" /></div>
          </div>
        </div>

        <button className="btn primary block" disabled={!canSave} onClick={save}>Speichern</button>
        {food?.id != null && <button className="btn danger block" onClick={remove}>Lebensmittel löschen</button>}
      </div>
    </Screen>
  )
}

function LiveCheck({ kcal, protein, carbs, fat, factor }: { kcal?: number; protein?: number; carbs?: number; fat?: number; factor: number }) {
  if (kcal == null || protein == null || carbs == null || fat == null) return null
  const r = checkNutrients({ kcal: kcal * factor, protein: protein * factor, carbs: carbs * factor, fat: fat * factor })
  if (r.ok) return <div className="tiny" style={{ color: 'var(--accent)' }}>✓ Kalorien passen zu den Makros (≈ {r.expected} kcal)</div>
  return <div className="tiny" style={{ color: r.level === 'error' ? 'var(--danger)' : 'var(--warn)', lineHeight: 1.45 }}><b>{r.title}.</b> {r.message}</div>
}
