import { useEffect, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Search, X, Globe, Plus } from 'lucide-react'
import { db, type Food } from '../db'
import { searchProducts } from '../lib/openfoodfacts'
import { fmt, NutriScore } from './ui'
import { FoodThumb } from './Sheets'

type ListTab = 'zuletzt' | 'haeufig' | 'favoriten' | 'eigene' | 'basis'

const LIST_TABS: { id: ListTab; label: string }[] = [
  { id: 'zuletzt', label: 'Zuletzt' },
  { id: 'haeufig', label: 'Häufig' },
  { id: 'favoriten', label: 'Favoriten' },
  { id: 'eigene', label: 'Meine & Rezepte' },
  { id: 'basis', label: 'Grundnahrungsmittel' },
]

export function FoodRow({ food, onClick, onQuickAdd }: { food: Food; onClick: () => void; onQuickAdd?: () => void }) {
  return (
    <div className="list-item" onClick={onClick} role="button">
      <FoodThumb food={food} />
      <div className="grow">
        <div className="ellipsis" style={{ fontWeight: 650 }}>{food.name}</div>
        <div className="row tiny muted" style={{ gap: 6, marginTop: 2 }}>
          {food.brand && <span className="ellipsis" style={{ maxWidth: '45%' }}>{food.brand}</span>}
          {food.source === 'recipe' && <span className="badge accent">Rezept</span>}
          <NutriScore grade={food.nutriscore} />
          <span className="num">{food.servingG ? `${food.servingName ?? 'Portion'} · ${fmt((food.kcal * food.servingG) / 100)} kcal` : `${fmt(food.kcal)} kcal / 100 g`}</span>
        </div>
      </div>
      {onQuickAdd ? (
        <button className="icon-btn sm round" onClick={(e) => { e.stopPropagation(); onQuickAdd() }} aria-label="Schnell hinzufügen"><Plus size={18} /></button>
      ) : null}
    </div>
  )
}

export default function FoodSearch({ onPick, onQuickAdd, browse }: { onPick: (f: Food) => void; onQuickAdd?: (f: Food) => void; browse?: ReactNode }) {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<ListTab>('zuletzt')
  const [online, setOnline] = useState<Food[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const q = query.trim().toLowerCase()

  const local = useLiveQuery(async () => {
    if (q) {
      const words = q.split(/\s+/)
      const all = await db.foods
        .filter((f) => words.every((w) => `${f.name} ${f.brand ?? ''}`.toLowerCase().includes(w)))
        .toArray()
      return all.sort((a, b) => (b.useCount ?? 0) - (a.useCount ?? 0)).slice(0, 30)
    }
    switch (tab) {
      case 'zuletzt':
        return (await db.foods.orderBy('lastUsed').reverse().limit(30).toArray()).filter((f) => f.lastUsed)
      case 'haeufig':
        return (await db.foods.filter((f) => (f.useCount ?? 0) > 0).toArray()).sort((a, b) => (b.useCount ?? 0) - (a.useCount ?? 0)).slice(0, 30)
      case 'favoriten':
        return db.foods.where('favorite').equals(1).sortBy('name')
      case 'eigene':
        return db.foods.where('source').anyOf('custom', 'recipe').sortBy('name')
      case 'basis':
        return db.foods.where('source').equals('base').sortBy('name')
    }
  }, [q, tab])

  useEffect(() => {
    setOnline(null)
    setError(null)
    if (q.length < 3) return
    const ctrl = new AbortController()
    const t = window.setTimeout(async () => {
      setLoading(true)
      try {
        setOnline(await searchProducts(q, ctrl.signal))
      } catch {
        if (!ctrl.signal.aborted) setError('Online-Suche nicht möglich – bist du mit dem Internet verbunden?')
      } finally {
        if (!ctrl.signal.aborted) setLoading(false)
      }
    }, 450)
    return () => {
      ctrl.abort()
      window.clearTimeout(t)
      setLoading(false)
    }
  }, [q])

  const onlineFiltered = online?.filter((f) => !local?.some((l) => l.barcode && l.barcode === f.barcode)) ?? null

  return (
    <div>
      <div className="search" style={{ marginBottom: 14 }}>
        <Search size={20} strokeWidth={2.4} />
        <input type="search" placeholder="Was hast du gegessen?" value={query} onChange={(e) => setQuery(e.target.value)} enterKeyHint="search" />
        {query && <button className="icon-btn sm round" style={{ border: 'none' }} onClick={() => setQuery('')} aria-label="Leeren"><X size={18} /></button>}
      </div>

      {!q && browse}

      {!q && (
        <div className="chips scroll" style={{ marginBottom: 14 }}>
          {LIST_TABS.map((t) => (
            <button key={t.id} className={`chip ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </div>
      )}

      {q && local && local.length > 0 && <h2 style={{ margin: '4px 0 6px' }}>Gespeichert</h2>}
      {local?.map((f) => <FoodRow key={f.id} food={f} onClick={() => onPick(f)} onQuickAdd={onQuickAdd && f.servingG ? () => onQuickAdd(f) : undefined} />)}
      {!q && local && local.length === 0 && (
        <div className="empty">
          <div className="big-emoji">{tab === 'favoriten' ? '❤️' : tab === 'eigene' ? '👨‍🍳' : '🔎'}</div>
          {tab === 'favoriten' ? 'Noch keine Favoriten. Tippe beim Eintragen aufs Herz.' : tab === 'eigene' ? 'Noch keine eigenen Lebensmittel oder Rezepte.' : 'Such oben nach einem Lebensmittel oder scanne einen Barcode.'}
        </div>
      )}

      {q && (
        <>
          <div className="row" style={{ margin: '18px 0 6px', gap: 8 }}>
            <h2>Online</h2><span className="tiny muted row" style={{ gap: 4 }}><Globe size={12} /> Open Food Facts</span> {loading && <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />}
          </div>
          {q.length < 3 && <div className="empty small">Mindestens 3 Buchstaben für die Online-Suche.</div>}
          {error && <div className="empty small">{error}</div>}
          {loading && !onlineFiltered && [0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 56, marginBottom: 8 }} />)}
          {onlineFiltered?.map((f, i) => <FoodRow key={`${f.barcode}-${i}`} food={f} onClick={() => onPick(f)} />)}
          {onlineFiltered && onlineFiltered.length === 0 && !loading && <div className="empty small">Keine Online-Treffer. Leg es unter „Eigenes“ selbst an.</div>}
        </>
      )}
    </div>
  )
}
