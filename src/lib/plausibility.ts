import type { Nutrients } from '../db'

export interface PlausibilityResult {
  ok: boolean
  level?: 'warn' | 'error'
  title?: string
  message?: string
  /** Vorschlag für korrigierte Kalorien (z. B. kJ → kcal) */
  fixKcal?: number
  /** Aus den Makros berechnete Kalorien */
  expected: number
}

const KJ = 4.184

/**
 * Prüft, ob Kalorien und Makros (pro 100 g) zusammenpassen.
 * Protein 4 kcal/g, Kohlenhydrate 4 kcal/g, Fett 9 kcal/g, Ballaststoffe 2 kcal/g.
 * Typische Fehler in Datenbanken: kJ statt kcal, Werte pro Portion, Tippfehler.
 */
export function checkNutrients(n: Nutrients, opts: { liquid?: boolean } = {}): PlausibilityResult {
  const p = n.protein || 0
  const c = n.carbs || 0
  const f = n.fat || 0
  const fiber = n.fiber || 0
  const expected = Math.round(p * 4 + c * 4 + f * 9 + fiber * 2)
  const kcal = n.kcal || 0

  if ([kcal, p, c, f].some((v) => v < 0)) {
    return { ok: false, level: 'error', title: 'Unmögliche Werte', message: 'Negative Nährwerte gibt es nicht.', expected }
  }
  if (p + c + f > 101) {
    return { ok: false, level: 'error', title: 'Mehr als 100 g Nährstoffe', message: `Protein, Kohlenhydrate und Fett ergeben zusammen ${Math.round(p + c + f)} g – in 100 g geht das nicht. Wahrscheinlich sind es Werte pro Portion.`, expected }
  }
  if (kcal > 900) {
    // reines Fett hat 900 kcal/100 g – mehr geht nicht
    const asKcal = Math.round(kcal / KJ)
    const looksLikeKj = Math.abs(asKcal - expected) <= Math.max(25, expected * 0.2)
    return {
      ok: false, level: 'error',
      title: looksLikeKj ? 'Das sind wohl kJ, nicht kcal' : 'Zu viele Kalorien',
      message: looksLikeKj ? `${kcal} kJ sind ${asKcal} kcal. Das passt zu den Makros.` : 'Mehr als 900 kcal pro 100 g gibt es nicht (reines Öl hat 900).',
      fixKcal: looksLikeKj ? asKcal : undefined,
      expected,
    }
  }
  // fast nichts drin (Wasser, Kaffee, Light-Getränke): keine Prüfung nötig
  if (kcal < 25 && expected < 25) return { ok: true, expected }

  const diff = kcal - expected
  const rel = Math.abs(diff) / Math.max(expected, kcal, 1)

  // kJ-Verwechslung bei normalen Werten (z. B. 1500 → wäre oben schon erwischt; hier 300 kJ statt 72 kcal)
  if (diff > 30 && Math.abs(kcal / KJ - expected) <= Math.max(15, expected * 0.2) && rel > 0.4) {
    const fixKcal = Math.round(kcal / KJ)
    return { ok: false, level: 'warn', title: 'Vermutlich kJ statt kcal', message: `Laut Makros wären es etwa ${expected} kcal. ${kcal} kJ entsprechen ${fixKcal} kcal.`, fixKcal, expected }
  }

  if (rel > 0.25 && Math.abs(diff) > 30) {
    // Alkohol (7 kcal/g) erklärt bei Getränken zu hohe Kalorien
    if (diff > 0 && opts.liquid) {
      return { ok: true, expected }
    }
    return {
      ok: false, level: 'warn',
      title: diff > 0 ? 'Kalorien wirken zu hoch' : 'Kalorien wirken zu niedrig',
      message: `Aus Protein, Kohlenhydraten und Fett ergeben sich etwa ${expected} kcal, eingetragen sind ${kcal}. Kurz mit der Packung vergleichen.`,
      expected,
    }
  }
  return { ok: true, expected }
}
