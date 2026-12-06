export type Sex = 'm' | 'w'
export type Activity = 'sitzend' | 'stehend' | 'koerperlich'

export const ACTIVITIES: { id: Activity; label: string; hint: string; factor: number }[] = [
  { id: 'sitzend', label: 'Überwiegend sitzend', hint: 'Kasse, Büro', factor: 1.3 },
  { id: 'stehend', label: 'Viel stehen & laufen', hint: 'Regale einräumen, Theke, Verkauf', factor: 1.45 },
  { id: 'koerperlich', label: 'Körperlich schwer', hint: 'Lager, Paletten, viel Heben', factor: 1.6 },
]

export interface CalcInput {
  sex: Sex
  age: number
  heightCm: number
  weightKg: number
  goalWeight: number
  activity: Activity
  /** Fußball-Training + Spiele pro Woche */
  sessionsPerWeek: number
  /** gewünschte Abnahme in kg pro Woche */
  paceKg: number
}

export interface CalcResult {
  bmr: number
  tdee: number
  sportPerDay: number
  deficit: number
  kcal: number
  protein: number
  carbs: number
  fat: number
  /** true, wenn das Defizit wegen Untergrenze reduziert wurde */
  capped: boolean
}

/** Grundumsatz nach Mifflin-St-Jeor */
export function bmr({ sex, age, heightCm, weightKg }: Pick<CalcInput, 'sex' | 'age' | 'heightCm' | 'weightKg'>) {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'm' ? 5 : -161)
}

/**
 * Zusätzlicher Verbrauch durch Fußball, als Tagesdurchschnitt.
 * Annahme: ~90 min pro Einheit, netto ~5 MET (Training mit Pausen, eher konservativ).
 */
export function sportKcalPerDay(weightKg: number, sessionsPerWeek: number) {
  return (sessionsPerWeek * weightKg * 1.5 * 5) / 7
}

export function calculate(i: CalcInput): CalcResult {
  const base = bmr({ ...i, weightKg: i.weightKg })
  const factor = ACTIVITIES.find((a) => a.id === i.activity)?.factor ?? 1.4
  const sport = sportKcalPerDay(i.weightKg, i.sessionsPerWeek)
  const tdee = base * factor + sport

  // 1 kg Körperfett ≈ 7700 kcal
  const wanted = (i.paceKg * 7700) / 7
  const floor = Math.max(base, i.sex === 'm' ? 1500 : 1200)
  const kcal = Math.max(floor, tdee - wanted)
  const deficit = tdee - kcal

  // Protein: 2 g pro kg Zielgewicht (sättigt, schützt Muskeln beim Abnehmen)
  const protein = Math.round(2 * Math.min(i.goalWeight, i.weightKg))
  // Fett: 27 % der Kalorien
  const fat = Math.round((kcal * 0.27) / 9)
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4))

  return {
    bmr: Math.round(base),
    tdee: Math.round(tdee),
    sportPerDay: Math.round(sport),
    deficit: Math.round(deficit),
    kcal: Math.round(kcal / 10) * 10,
    protein,
    carbs,
    fat,
    capped: deficit < wanted - 1,
  }
}

export function bmi(weightKg: number, heightCm: number) {
  const m = heightCm / 100
  return weightKg / (m * m)
}

export function bmiLabel(b: number) {
  if (b < 18.5) return 'Untergewicht'
  if (b < 25) return 'Normalgewicht'
  if (b < 30) return 'Übergewicht'
  if (b < 35) return 'Adipositas Grad I'
  if (b < 40) return 'Adipositas Grad II'
  return 'Adipositas Grad III'
}

/** Taille-zu-Größe-Verhältnis: unter 0,5 gilt als gesund (wenig Bauchfett). */
export function waistToHeight(waistCm: number, heightCm: number) {
  return waistCm / heightCm
}

export function whtrLabel(r: number) {
  if (r < 0.5) return 'gesund'
  if (r < 0.6) return 'erhöht'
  return 'stark erhöht'
}

/** Gleitender Durchschnitt über die letzten `days` Kalendertage (je Messpunkt). */
export function movingAverage(points: { date: string; value: number }[], days = 7) {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date))
  const toMs = (d: string) => {
    const [y, m, dd] = d.split('-').map(Number)
    return new Date(y, m - 1, dd).getTime()
  }
  return sorted.map((p) => {
    const end = toMs(p.date)
    const start = end - (days - 1) * 86400000
    const window = sorted.filter((q) => {
      const t = toMs(q.date)
      return t >= start && t <= end
    })
    const avg = window.reduce((s, q) => s + q.value, 0) / window.length
    return { date: p.date, value: p.value, avg: Math.round(avg * 10) / 10 }
  })
}
