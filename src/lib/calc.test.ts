import { describe, expect, it } from 'vitest'
import { bmr, calculate, movingAverage } from './calc'

describe('calc', () => {
  it('Mifflin-St-Jeor für Mann, 35 J., 180 cm, 100 kg', () => {
    expect(bmr({ sex: 'm', age: 35, heightCm: 180, weightKg: 100 })).toBeCloseTo(1955, 0)
  })

  it('liefert plausibles Ziel mit 0,5 kg/Woche', () => {
    const r = calculate({
      sex: 'm', age: 35, heightCm: 180, weightKg: 100, goalWeight: 85,
      activity: 'stehend', sessionsPerWeek: 3, paceKg: 0.5,
    })
    expect(r.tdee).toBeGreaterThan(2900)
    expect(r.tdee).toBeLessThan(3400)
    expect(r.kcal).toBeGreaterThan(2400)
    expect(r.kcal).toBeLessThan(2800)
    expect(r.protein).toBe(170)
    expect(r.capped).toBe(false)
    // Makros ergeben ungefähr die Kalorien
    const sum = r.protein * 4 + r.carbs * 4 + r.fat * 9
    expect(Math.abs(sum - r.kcal)).toBeLessThan(30)
  })

  it('geht nie unter den Grundumsatz', () => {
    const r = calculate({
      sex: 'w', age: 30, heightCm: 160, weightKg: 60, goalWeight: 55,
      activity: 'sitzend', sessionsPerWeek: 0, paceKg: 0.75,
    })
    expect(r.kcal).toBeGreaterThanOrEqual(r.bmr - 10)
    expect(r.capped).toBe(true)
  })

  it('gleitender Durchschnitt', () => {
    const r = movingAverage([
      { date: '2026-01-01', value: 100 },
      { date: '2026-01-02', value: 102 },
      { date: '2026-01-20', value: 90 },
    ])
    expect(r[1].avg).toBe(101)
    expect(r[2].avg).toBe(90)
  })
})
