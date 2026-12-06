import { db, shiftDate, todayStr, type Entry, type Profile } from '../db'

export interface DayTotal {
  date: string
  kcal: number
  protein: number
  carbs: number
  fat: number
  count: number
}

export function sumEntries(entries: Entry[]) {
  return entries.reduce(
    (s, e) => ({ kcal: s.kcal + e.kcal, protein: s.protein + e.protein, carbs: s.carbs + e.carbs, fat: s.fat + e.fat }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  )
}

/** Tagessummen für die letzten `days` Tage (inkl. heute), älteste zuerst. */
export async function dailyTotals(days: number, end = todayStr()): Promise<DayTotal[]> {
  const start = shiftDate(end, -(days - 1))
  const entries = await db.entries.where('date').between(start, end, true, true).toArray()
  const map = new Map<string, DayTotal>()
  for (let i = 0; i < days; i++) {
    const d = shiftDate(start, i)
    map.set(d, { date: d, kcal: 0, protein: 0, carbs: 0, fat: 0, count: 0 })
  }
  for (const e of entries) {
    const t = map.get(e.date)
    if (!t) continue
    t.kcal += e.kcal
    t.protein += e.protein
    t.carbs += e.carbs
    t.fat += e.fat
    t.count++
  }
  return [...map.values()]
}

/** Anzahl aufeinanderfolgender Tage mit Einträgen (heute zählt, muss aber noch nicht erfüllt sein). */
export async function currentStreak(): Promise<number> {
  const dates = new Set((await db.entries.orderBy('date').uniqueKeys()) as string[])
  let d = todayStr()
  if (!dates.has(d)) d = shiftDate(d, -1)
  let n = 0
  while (dates.has(d)) {
    n++
    d = shiftDate(d, -1)
  }
  return n
}

export async function longestStreak(): Promise<number> {
  const dates = ((await db.entries.orderBy('date').uniqueKeys()) as string[]).sort()
  let best = 0
  let run = 0
  let prev = ''
  for (const d of dates) {
    run = prev && shiftDate(prev, 1) === d ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

export interface Achievement {
  id: string
  icon: string
  title: string
  desc: string
  on: boolean
  progress?: number
}

export async function achievements(profile: Profile): Promise<Achievement[]> {
  const [entryCount, streak, best, weights, waists, scanned, recipes, photos, fasts, totals] = await Promise.all([
    db.entries.count(),
    currentStreak(),
    longestStreak(),
    db.weights.orderBy('date').toArray(),
    db.waists.orderBy('date').toArray(),
    db.foods.where('source').equals('off').count(),
    db.foods.where('source').equals('recipe').count(),
    db.photos.count(),
    db.fasts.filter((f) => !!f.end && (f.end - f.start) / 3600000 >= f.goalH).count(),
    dailyTotals(60),
  ])
  const current = weights.at(-1)?.value ?? profile.startWeight
  const lost = profile.startWeight - current
  const waistStart = profile.startWaist ?? waists[0]?.value
  const waistLost = waistStart && waists.length ? waistStart - waists.at(-1)!.value : 0
  const proteinDays = totals.filter((t) => t.protein >= profile.targets.protein * 0.95).length
  const onTargetDays = totals.filter((t) => t.count > 0 && Math.abs(t.kcal - profile.targets.kcal) <= profile.targets.kcal * 0.1).length
  const goalLoss = profile.startWeight - profile.goalWeight
  const ratio = (v: number, of: number) => Math.min(1, Math.max(0, v / of))

  return [
    { id: 'first', icon: '🚀', title: 'Erster Eintrag', desc: 'Die erste Mahlzeit eingetragen', on: entryCount > 0, progress: ratio(entryCount, 1) },
    { id: 'streak3', icon: '🔥', title: '3 Tage am Stück', desc: '3 Tage hintereinander getrackt', on: best >= 3, progress: ratio(Math.max(best, streak), 3) },
    { id: 'streak7', icon: '⚡', title: 'Eine Woche', desc: '7 Tage am Stück getrackt', on: best >= 7, progress: ratio(Math.max(best, streak), 7) },
    { id: 'streak30', icon: '👑', title: '30-Tage-Serie', desc: 'Einen Monat lang jeden Tag getrackt', on: best >= 30, progress: ratio(Math.max(best, streak), 30) },
    { id: 'kg2', icon: '🎯', title: '−2 kg', desc: 'Die ersten 2 kg sind weg', on: lost >= 2, progress: ratio(lost, 2) },
    { id: 'kg5', icon: '💪', title: '−5 kg', desc: '5 kg abgenommen', on: lost >= 5, progress: ratio(lost, 5) },
    { id: 'kg10', icon: '🏆', title: '−10 kg', desc: '10 kg abgenommen', on: lost >= 10, progress: ratio(lost, 10) },
    { id: 'kg20', icon: '🦁', title: '−20 kg', desc: '20 kg abgenommen', on: lost >= 20, progress: ratio(lost, 20) },
    { id: 'goal', icon: '🥇', title: 'Ziel erreicht', desc: 'Dein Zielgewicht erreicht', on: goalLoss > 0 && lost >= goalLoss, progress: ratio(lost, goalLoss) },
    { id: 'waist3', icon: '📏', title: 'Bauch −3 cm', desc: '3 cm weniger Bauchumfang', on: waistLost >= 3, progress: ratio(waistLost, 3) },
    { id: 'waist10', icon: '🔱', title: 'Bauch −10 cm', desc: '10 cm weniger Bauchumfang', on: waistLost >= 10, progress: ratio(waistLost, 10) },
    { id: 'protein7', icon: '🥩', title: 'Protein-Profi', desc: 'An 7 Tagen das Proteinziel erreicht', on: proteinDays >= 7, progress: ratio(proteinDays, 7) },
    { id: 'ontarget14', icon: '🎯', title: 'Punktlandung', desc: '14 Tage im Kalorienziel (±10 %)', on: onTargetDays >= 14, progress: ratio(onTargetDays, 14) },
    { id: 'scan10', icon: '📷', title: 'Scanner', desc: '10 Produkte gescannt oder gefunden', on: scanned >= 10, progress: ratio(scanned, 10) },
    { id: 'recipe', icon: '👨‍🍳', title: 'Koch', desc: 'Ein eigenes Rezept angelegt', on: recipes >= 1, progress: ratio(recipes, 1) },
    { id: 'fast', icon: '⏳', title: 'Fasten geschafft', desc: 'Ein Fasten bis zum Ziel durchgezogen', on: fasts >= 1, progress: ratio(fasts, 1) },
    { id: 'photo', icon: '📸', title: 'Vorher-Foto', desc: 'Ein Fortschrittsfoto gemacht', on: photos >= 1, progress: ratio(photos, 1) },
    { id: 'weigh10', icon: '⚖️', title: 'Dranbleiber', desc: '10-mal gewogen', on: weights.length >= 10, progress: ratio(weights.length, 10) },
  ]
}

/** Lineare Prognose, wann das Zielgewicht erreicht wird (aus den letzten 28 Tagen). */
export function forecastGoal(weights: { date: string; value: number }[], goal: number): Date | null {
  if (weights.length < 3) return null
  const last = weights.at(-1)!
  const from = shiftDate(last.date, -28)
  const pts = weights.filter((w) => w.date >= from)
  if (pts.length < 3) return null
  const t0 = new Date(pts[0].date).getTime()
  const xs = pts.map((p) => (new Date(p.date).getTime() - t0) / 86400000)
  const ys = pts.map((p) => p.value)
  const n = xs.length
  const mx = xs.reduce((a, b) => a + b, 0) / n
  const my = ys.reduce((a, b) => a + b, 0) / n
  const slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0)
  if (!isFinite(slope) || slope >= -0.005) return null
  const days = (goal - last.value) / slope
  if (days < 0 || days > 3 * 365) return null
  return new Date(new Date(last.date).getTime() + days * 86400000)
}

export function greeting(name?: string) {
  const h = new Date().getHours()
  const g = h < 11 ? 'Guten Morgen' : h < 17 ? 'Hallo' : 'Guten Abend'
  return name ? `${g}, ${name}` : g
}
