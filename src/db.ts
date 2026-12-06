import Dexie, { type Table } from 'dexie'
import type { Activity, Sex } from './lib/calc'

export type Meal = 'fruehstueck' | 'mittag' | 'abend' | 'snack'

export const MEALS: { id: Meal; label: string; icon: string; share: number }[] = [
  { id: 'fruehstueck', label: 'Frühstück', icon: '☕', share: 0.25 },
  { id: 'mittag', label: 'Mittagessen', icon: '🍝', share: 0.35 },
  { id: 'abend', label: 'Abendessen', icon: '🌙', share: 0.3 },
  { id: 'snack', label: 'Snacks', icon: '🍎', share: 0.1 },
]

export function mealForNow(): Meal {
  const h = new Date().getHours()
  if (h < 10) return 'fruehstueck'
  if (h < 14) return 'mittag'
  if (h < 17) return 'snack'
  return 'abend'
}

export interface Targets {
  kcal: number
  protein: number
  carbs: number
  fat: number
}

export interface Reminders {
  weigh: { on: boolean; time: string }
  meals: { on: boolean }
  water: { on: boolean }
}

export interface FastingSettings {
  hours: number
}

export interface Profile {
  id: 1
  name?: string
  reminders?: Reminders
  fasting?: FastingSettings
  sex: Sex
  age: number
  heightCm: number
  startWeight: number
  startWaist?: number
  goalWeight: number
  activity: Activity
  sessionsPerWeek: number
  paceKg: number
  targets: Targets
  customTargets: boolean
  waterGoalMl: number
  createdAt: string
  /** Adaptives Ziel: Verlauf der wöchentlichen Check-ins */
  adaptive?: AdaptiveState
}

export interface AdaptiveState {
  lastCheck?: string
  history?: { date: string; tdee: number; kcal: number; measured?: number }[]
}

/** Nährwerte immer pro 100 g (bzw. 100 ml). */
export interface Nutrients {
  kcal: number
  protein: number
  carbs: number
  fat: number
  sugar?: number
  fiber?: number
}

export interface Ingredient extends Nutrients {
  foodId?: number
  name: string
  amountG: number
}

export interface Food extends Nutrients {
  id?: number
  name: string
  brand?: string
  barcode?: string
  /** Optionale Portion, z. B. 1 Brötchen = 60 g */
  servingG?: number
  servingName?: string
  source: 'base' | 'off' | 'custom' | 'recipe'
  /** Bei Rezepten: Zutaten (absolute Werte) */
  ingredients?: Ingredient[]
  imageUrl?: string
  nutriscore?: string
  favorite?: 0 | 1
  lastUsed?: number
  useCount?: number
  /** vom Nutzer mit der Packung verglichen – keine Plausibilitäts-Warnung mehr */
  checked?: boolean
}

export interface Entry {
  id?: number
  date: string
  meal: Meal
  foodId?: number
  name: string
  amountG: number
  /** absolute Werte für die gegessene Menge */
  kcal: number
  protein: number
  carbs: number
  fat: number
  createdAt: number
}

export interface Photo {
  id?: number
  date: string
  dataUrl: string
  weight?: number
}

export interface Fast {
  id?: number
  start: number
  end?: number
  goalH: number
}

export interface DayValue {
  date: string
  value: number
}

class AppDB extends Dexie {
  profile!: Table<Profile, number>
  foods!: Table<Food, number>
  entries!: Table<Entry, number>
  weights!: Table<DayValue, string>
  waists!: Table<DayValue, string>
  water!: Table<DayValue, string>
  photos!: Table<Photo, number>
  fasts!: Table<Fast, number>

  constructor() {
    super('abnehm-app')
    this.version(1).stores({
      profile: 'id',
      foods: '++id, name, barcode, source, favorite, lastUsed',
      entries: '++id, date, meal, foodId',
      weights: 'date',
      waists: 'date',
      water: 'date',
    })
    this.version(2).stores({
      photos: '++id, date',
      fasts: '++id, start',
    })
  }
}

export const db = new AppDB()

export function scale(n: Nutrients, grams: number): Nutrients {
  const f = grams / 100
  return {
    kcal: n.kcal * f,
    protein: n.protein * f,
    carbs: n.carbs * f,
    fat: n.fat * f,
  }
}

export async function addEntry(date: string, meal: Meal, food: Food, amountG: number) {
  const v = scale(food, amountG)
  await db.entries.add({
    date,
    meal,
    foodId: food.id,
    name: food.brand ? `${food.name} (${food.brand})` : food.name,
    amountG,
    kcal: Math.round(v.kcal),
    protein: round1(v.protein),
    carbs: round1(v.carbs),
    fat: round1(v.fat),
    createdAt: Date.now(),
  })
  if (food.id != null) {
    await db.foods.update(food.id, { lastUsed: Date.now(), useCount: (food.useCount ?? 0) + 1 })
  }
}

/** Speichert ein Lebensmittel (z. B. aus Open Food Facts) oder gibt das vorhandene zurück. */
export async function upsertFood(food: Food): Promise<Food> {
  if (food.id != null) return food
  if (food.barcode) {
    const existing = await db.foods.where('barcode').equals(food.barcode).first()
    if (existing) return existing
  }
  const id = await db.foods.add(food)
  return { ...food, id }
}

export function round1(n: number) {
  return Math.round(n * 10) / 10
}

export function todayStr(d = new Date()) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function shiftDate(date: string, days: number) {
  const [y, m, d] = date.split('-').map(Number)
  return todayStr(new Date(y, m - 1, d + days))
}

export function formatDate(date: string) {
  const today = todayStr()
  if (date === today) return 'Heute'
  if (date === shiftDate(today, -1)) return 'Gestern'
  if (date === shiftDate(today, 1)) return 'Morgen'
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('de-DE', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  })
}
