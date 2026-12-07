import { db, shiftDate, todayStr, type Entry, type Profile } from '../db'
import { weightTrend } from './adaptive'

export interface EaterType {
  id: string
  emoji: string
  name: string
  text: string
  /** Akzentfarbe & Thermal-Palette im Wrapped-Stil */
  accent: string
  palette: 'classic' | 'violet' | 'lime' | 'ember'
}

export const EATER_TYPES: Record<string, EaterType> = {
  praezise: { id: 'praezise', emoji: '🎯', name: 'Der Präzisions-Profi', text: 'Du triffst dein Ziel wie ein Elfmeterschütze. Fast jeden Tag im grünen Bereich.', accent: '#cdf564', palette: 'lime' },
  protein: { id: 'protein', emoji: '💪', name: 'Das Protein-Monster', text: 'Deine Muskeln danken dir. Du hast dein Protein-Ziel richtig ernst genommen.', accent: '#b39dff', palette: 'violet' },
  konstant: { id: 'konstant', emoji: '🧱', name: 'Der Fels', text: 'Kaum Ausreißer – jeder Tag sieht ähnlich aus. Genau so funktioniert Abnehmen.', accent: '#8de8e6', palette: 'classic' },
  entdecker: { id: 'entdecker', emoji: '🧭', name: 'Der Entdecker', text: 'So viele verschiedene Lebensmittel! Abwechslung hält dich dran.', accent: '#f5d56b', palette: 'lime' },
  wochenende: { id: 'wochenende', emoji: '🎉', name: 'Der Wochenend-Rebell', text: 'Unter der Woche top, am Wochenende wird’s lockerer. Kleiner Plan fürs Wochenende = großer Unterschied.', accent: '#ff8473', palette: 'ember' },
  starter: { id: 'starter', emoji: '🚀', name: 'Der Neustarter', text: 'Jeder Profi hat mal angefangen. Diese Woche war dein Fundament.', accent: '#b39dff', palette: 'classic' },
}

export interface WeekWrap {
  from: string
  to: string
  daysLogged: number
  avgKcal: number
  target: number
  daysInTarget: number
  avgProtein: number
  proteinGoal: number
  proteinDays: number
  entries: number
  distinctFoods: number
  topFood?: { name: string; count: number }
  topFoods: { name: string; count: number }[]
  topMeal?: { label: string; kcal: number }
  /** Defizit der Woche in kcal (positiv = weniger gegessen als verbraucht) */
  deficit: number
  fatGrams: number
  trendChange?: number
  water?: number
  type: EaterType
}

const MEAL_LABEL: Record<string, string> = { fruehstueck: 'Frühstück', mittag: 'Mittagessen', abend: 'Abendessen', snack: 'Snacks' }

/** Rückblick über die 7 Tage bis einschließlich `to` (Standard: gestern). */
export async function computeWeekWrap(profile: Profile, tdee: number, to = shiftDate(todayStr(), -1)): Promise<WeekWrap> {
  const from = shiftDate(to, -6)
  const entries = await db.entries.where('date').between(from, to, true, true).toArray()
  const byDay = new Map<string, Entry[]>()
  for (const e of entries) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e])
  const days = [...byDay.entries()].map(([date, list]) => ({
    date,
    kcal: list.reduce((s, e) => s + e.kcal, 0),
    protein: list.reduce((s, e) => s + e.protein, 0),
  })).filter((d) => d.kcal >= 600)

  const t = profile.targets
  const n = days.length || 1
  const avgKcal = days.reduce((s, d) => s + d.kcal, 0) / n
  const avgProtein = days.reduce((s, d) => s + d.protein, 0) / n
  const daysInTarget = days.filter((d) => Math.abs(d.kcal - t.kcal) <= t.kcal * 0.1).length
  const proteinDays = days.filter((d) => d.protein >= t.protein * 0.9).length
  const deficit = days.reduce((s, d) => s + (tdee - d.kcal), 0)

  // Hits
  const counts = new Map<string, number>()
  for (const e of entries) if (e.name !== 'Schnelleintrag') counts.set(e.name, (counts.get(e.name) ?? 0) + 1)
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1])
  const top = ranked[0]
  const mealKcal = new Map<string, number>()
  for (const e of entries) mealKcal.set(e.meal, (mealKcal.get(e.meal) ?? 0) + e.kcal)
  const topMeal = [...mealKcal.entries()].sort((a, b) => b[1] - a[1])[0]

  // Gewichtstrend dieser Woche
  const weights = await db.weights.orderBy('date').toArray()
  const trend = weightTrend(weights)
  const tStart = trend.filter((p) => p.date <= from).pop() ?? trend.find((p) => p.date >= from)
  const tEnd = trend.filter((p) => p.date <= to).pop()
  const trendChange = tStart && tEnd && tEnd.date > tStart.date ? tEnd.value - tStart.value : undefined

  const water = (await db.water.where('date').between(from, to, true, true).toArray()).reduce((s, w) => s + w.value, 0)

  // Ess-Typ
  const kcals = days.map((d) => d.kcal)
  const sd = Math.sqrt(kcals.reduce((s, k) => s + (k - avgKcal) ** 2, 0) / n)
  const isWeekend = (d: string) => [0, 6].includes(new Date(d + 'T12:00').getDay())
  const we = days.filter((d) => isWeekend(d.date))
  const wd = days.filter((d) => !isWeekend(d.date))
  const avg = (a: { kcal: number }[]) => a.reduce((s, d) => s + d.kcal, 0) / (a.length || 1)
  let type = EATER_TYPES.starter
  if (days.length >= 4) {
    if (we.length && wd.length && avg(we) > avg(wd) + 450) type = EATER_TYPES.wochenende
    else if (daysInTarget >= 5) type = EATER_TYPES.praezise
    else if (proteinDays >= 5) type = EATER_TYPES.protein
    else if (sd < 220) type = EATER_TYPES.konstant
    else if (counts.size >= 22) type = EATER_TYPES.entdecker
    else type = EATER_TYPES.konstant
  }

  return {
    from, to,
    daysLogged: days.length,
    avgKcal: Math.round(avgKcal),
    target: t.kcal,
    daysInTarget,
    avgProtein: Math.round(avgProtein),
    proteinGoal: t.protein,
    proteinDays,
    entries: entries.length,
    distinctFoods: counts.size,
    topFood: top ? { name: top[0], count: top[1] } : undefined,
    topFoods: ranked.slice(0, 5).map(([name, count]) => ({ name, count })),
    topMeal: topMeal ? { label: MEAL_LABEL[topMeal[0]] ?? topMeal[0], kcal: Math.round(topMeal[1]) } : undefined,
    deficit: Math.round(deficit),
    fatGrams: Math.max(0, Math.round((deficit / 7700) * 1000)),
    trendChange,
    water,
    type,
  }
}

/** Kalenderwoche als Schlüssel, damit der Rückblick einmal pro Woche angeboten wird */
export function weekKey(d = todayStr()) {
  const date = new Date(d + 'T12:00')
  const day = (date.getDay() + 6) % 7
  date.setDate(date.getDate() - day)
  return todayStr(date)
}
