import { useEffect, useRef, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { ScanLine, Zap, PenLine, ChefHat } from 'lucide-react'
import { addEntry, db, MEALS, upsertFood, type Food, type Meal } from '../db'
import FoodSearch from '../components/FoodSearch'
import { AmountSheet, QuickAddSheet } from '../components/Sheets'
import { openScanner } from '../components/Scanner'
import { Screen, toast } from '../components/ui'
import { lookupBarcode } from '../lib/openfoodfacts'
import { haptic } from '../lib/native'
import FoodEditor from './FoodEditor'
import RecipeEditor from './RecipeEditor'

export default function AddFood({ date, meal, onClose, startScan }: { date: string; meal: Meal; onClose: () => void; startScan?: boolean }) {
  const [picked, setPicked] = useState<Food | null>(null)
  const [quick, setQuick] = useState(false)
  const [editor, setEditor] = useState<{ food?: Food; barcode?: string } | null>(null)
  const [recipe, setRecipe] = useState<{ food?: Food } | null>(null)
  const [scanning, setScanning] = useState(false)
  const [added, setAdded] = useState({ n: 0, kcal: 0 })
  const autoScanned = useRef(false)

  const mealInfo = MEALS.find((m) => m.id === meal)

  const scan = async () => {
    const code = await openScanner()
    if (!code) return
    setScanning(true)
    try {
      const local = await db.foods.where('barcode').equals(code).first()
      if (local) return setPicked(local)
      const found = await lookupBarcode(code)
      if (found) setPicked(found)
      else {
        toast('Produkt nicht gefunden – leg es kurz selbst an', false)
        setEditor({ barcode: code })
      }
    } catch {
      toast('Keine Internetverbindung', false)
    } finally {
      setScanning(false)
    }
  }

  useEffect(() => {
    if (startScan && !autoScanned.current) {
      autoScanned.current = true
      scan()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startScan])

  const save = async (food: Food, grams: number, m: Meal) => {
    const f = await upsertFood(food)
    await addEntry(date, m, f, grams)
    const kcal = Math.round((f.kcal * grams) / 100)
    setAdded((a) => ({ n: a.n + 1, kcal: a.kcal + kcal }))
    haptic('success')
    toast(`${f.name} · ${kcal} kcal eingetragen`)
  }

  const openEdit = (f: Food) => {
    setPicked(null)
    if (f.source === 'recipe') setRecipe({ food: f })
    else setEditor({ food: f })
  }

  const actions = [
    { Icon: ScanLine, label: scanning ? 'Suche …' : 'Scannen', color: '#8de8e6', onClick: scan },
    { Icon: Zap, label: 'Schnell', color: '#8de8e6', onClick: () => setQuick(true) },
    { Icon: PenLine, label: 'Eigenes', color: '#b39dff', onClick: () => setEditor({}) },
    { Icon: ChefHat, label: 'Rezept', color: '#ff8473', onClick: () => setRecipe({}) },
  ]

  return (
    <>
      <Screen
        title={<span>{mealInfo?.icon} {mealInfo?.label}</span>}
        onClose={onClose}
        right={added.n > 0 ? <span className="badge accent num">+{added.kcal} kcal</span> : undefined}
      >
        <div className="grid4" style={{ marginBottom: 16 }}>
          {actions.map(({ Icon, label, color, onClick }) => (
            <button key={label} className="choice pressable" style={{ flexDirection: 'column', gap: 6, padding: '12px 4px', alignItems: 'center' }} onClick={() => { haptic('light'); onClick() }}>
              <span style={{ width: 40, height: 40, borderRadius: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `${color}20`, color }}><Icon size={21} /></span>
              <span className="tiny bold">{label}</span>
            </button>
          ))}
        </div>
        <FoodSearch onPick={setPicked} onQuickAdd={(f) => save(f, f.servingG!, meal)} />
      </Screen>

      <AnimatePresence>
        {picked && (
          <AmountSheet
            key="amount"
            food={picked}
            meal={meal}
            onClose={() => setPicked(null)}
            onEdit={picked.id != null && picked.source !== 'off' ? () => openEdit(picked) : undefined}
            onSave={async (grams, m) => {
              const f = picked
              setPicked(null)
              await save(f, grams, m)
            }}
          />
        )}
        {quick && <QuickAddSheet key="quick" date={date} meal={meal} onClose={() => setQuick(false)} />}
      </AnimatePresence>
      {editor && (
        <FoodEditor
          food={editor.food}
          barcode={editor.barcode}
          onClose={() => setEditor(null)}
          onSaved={(f) => { if (!editor.food) setPicked(f) }}
        />
      )}
      {recipe && <RecipeEditor recipe={recipe.food} onClose={() => setRecipe(null)} />}
    </>
  )
}
