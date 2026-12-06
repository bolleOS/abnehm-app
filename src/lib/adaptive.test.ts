import { describe, expect, it } from 'vitest'
import { estimateTdee, nextTarget, weightTrend, type DayIntake, type Weigh } from './adaptive'
import { checkNutrients } from './plausibility'

const day = (start: string, i: number) => {
  const d = new Date(start + 'T12:00')
  d.setDate(d.getDate() + i)
  return d.toISOString().slice(0, 10)
}

/** Simuliert jemanden mit echtem Verbrauch `real`, der täglich `eat` isst, mit Wasserschwankungen */
function simulate(real: number, eat: number, days = 35, start = '2026-01-01') {
  const intake: DayIntake[] = []
  const weights: Weigh[] = []
  let w = 100
  for (let i = 0; i < days; i++) {
    w += (eat - real) / 7700
    intake.push({ date: day(start, i), kcal: eat, count: 4 })
    const noise = Math.sin(i * 1.7) * 0.8 // ±0,8 kg Wasser
    if (i % 2 === 0) weights.push({ date: day(start, i), value: w + noise })
  }
  return { intake, weights, today: day(start, days), startDate: start }
}

describe('adaptives Kalorienziel', () => {
  it('findet den echten Verbrauch trotz Wasserschwankungen', () => {
    const s = simulate(3100, 2500)
    const r = estimateTdee({ ...s, formulaTdee: 2800 })
    expect(r.ready).toBe(true)
    expect(r.measuredTdee!).toBeGreaterThan(2950)
    expect(r.measuredTdee!).toBeLessThan(3250)
    // gemischt mit der Formel, aber deutlich Richtung Messung
    expect(r.tdee).toBeGreaterThan(2950)
    expect(r.trendKgWeek).toBeLessThan(-0.4)
  })

  it('erkennt, wenn die Formel zu hoch schätzt', () => {
    const s = simulate(2600, 2500)
    const r = estimateTdee({ ...s, formulaTdee: 3000 })
    expect(r.tdee).toBeLessThan(2800)
  })

  it('wartet, bis genug Daten da sind', () => {
    const s = simulate(3000, 2500, 9)
    const r = estimateTdee({ ...s, formulaTdee: 2900 })
    expect(r.ready).toBe(false)
    expect(r.tdee).toBe(2900)
    expect(r.missing!.days).toBeGreaterThan(0)
  })

  it('ändert das Ziel höchstens um 200 kcal pro Woche', () => {
    expect(nextTarget({ tdee: 3500, paceKg: 0.5, current: 2400, floor: 1800 })).toBe(2600)
    expect(nextTarget({ tdee: 2000, paceKg: 0.5, current: 2400, floor: 1800 })).toBe(2200)
    expect(nextTarget({ tdee: 3000, paceKg: 0.5, current: 2450, floor: 1800 })).toBe(2450)
    expect(nextTarget({ tdee: 1500, paceKg: 0.5, current: 1900, floor: 1800 })).toBe(1800)
  })

  it('glättet den Gewichtstrend', () => {
    const t = weightTrend([{ date: '2026-01-01', value: 100 }, { date: '2026-01-05', value: 102 }])
    expect(t).toHaveLength(5)
    expect(t[4].value).toBeLessThan(101)
  })
})

describe('Plausibilität', () => {
  it('akzeptiert normale Werte', () => {
    expect(checkNutrients({ kcal: 370, protein: 13, carbs: 60, fat: 7 }).ok).toBe(true) // Haferflocken
    expect(checkNutrients({ kcal: 0, protein: 0, carbs: 0, fat: 0 }).ok).toBe(true)
  })
  it('erkennt kJ statt kcal', () => {
    const r = checkNutrients({ kcal: 1548, protein: 13, carbs: 60, fat: 7 })
    expect(r.ok).toBe(false)
    expect(r.fixKcal).toBe(370)
    const r2 = checkNutrients({ kcal: 195, protein: 3.4, carbs: 4.8, fat: 1.5 }) // fettarme Milch in kJ
    expect(r2.ok).toBe(false)
    expect(r2.fixKcal).toBe(47)
  })
  it('erkennt unpassende Kalorien', () => {
    expect(checkNutrients({ kcal: 150, protein: 20, carbs: 50, fat: 20 }).ok).toBe(false)
  })
  it('erkennt Werte pro Portion', () => {
    expect(checkNutrients({ kcal: 500, protein: 40, carbs: 60, fat: 10 }).ok).toBe(false)
  })
  it('lässt Alkohol bei Getränken durch', () => {
    expect(checkNutrients({ kcal: 43, protein: 0.5, carbs: 3, fat: 0 }, { liquid: true }).ok).toBe(true)
  })
})

describe('Grundnahrungsmittel', () => {
  it('haben alle plausible Werte', async () => {
    const { BASE_FOODS } = await import('./baseFoods')
    const bad = BASE_FOODS.filter((f) => !checkNutrients(f, { liquid: /bier|wein|sekt|schnaps/i.test(f.name) }).ok)
      .map((f) => `${f.name}: ${f.kcal} kcal vs ${checkNutrients(f).expected}`)
    expect(bad).toEqual([])
  })
})
