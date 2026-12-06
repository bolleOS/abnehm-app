/**
 * Adaptives Kalorienziel – berechnet deinen echten Verbrauch aus dem, was du
 * gegessen hast, und dem, wie sich dein Gewicht tatsächlich entwickelt.
 *
 * Prinzip (Energiebilanz):  Verbrauch = Ø gegessen − Gewichtsänderung pro Tag × 7700 kcal
 * Nimmst du bei 2.500 kcal pro Woche 0,5 kg ab, liegt dein Verbrauch bei ~3.050 kcal.
 *
 * Damit Wasserschwankungen das Ergebnis nicht verfälschen:
 *  - es wird ein geglätteter Gewichtstrend verwendet (nicht einzelne Wiegungen),
 *  - die ersten 7 Tage nach dem Start zählen nicht (Wasserverlust am Anfang),
 *  - mit wenig Daten zählt die Formel mehr, mit vielen Daten die Messung,
 *  - das Ziel ändert sich pro Woche höchstens um 200 kcal.
 */

export interface DayIntake { date: string; kcal: number; count: number }
export interface Weigh { date: string; value: number }

export interface AdaptiveInput {
  intake: DayIntake[]
  weights: Weigh[]
  /** Verbrauch laut Formel (Mifflin-St-Jeor + Aktivität + Sport) */
  formulaTdee: number
  /** Startdatum (Profil angelegt) – die erste Woche wird ignoriert */
  startDate: string
  /** heute (YYYY-MM-DD) */
  today: string
}

export interface AdaptiveResult {
  /** genug Daten für eine Aussage? */
  ready: boolean
  /** geschätzter echter Verbrauch (gemischt aus Messung und Formel) */
  tdee: number
  /** reine Messung, ohne Formel */
  measuredTdee?: number
  /** 0–1: wie sehr wir der Messung trauen */
  confidence: number
  loggedDays: number
  weighIns: number
  windowDays: number
  /** Ø gegessen an getrackten Tagen */
  avgIntake: number
  /** Trend in kg pro Woche (negativ = Abnahme) */
  trendKgWeek: number
  /** was noch fehlt, damit es losgeht */
  missing?: { days: number; weighIns: number }
}

const DAY = 86400000
const KCAL_PER_KG = 7700
export const WINDOW = 21
const MIN_DAYS = 10
const MIN_WEIGH = 5

const toT = (d: string) => new Date(d + 'T12:00').getTime()

/** Exponentiell geglätteter Gewichtstrend (wie in „The Hacker's Diet“), täglich interpoliert. */
export function weightTrend(weights: Weigh[], alpha = 0.1): Weigh[] {
  const ws = [...weights].sort((a, b) => a.date.localeCompare(b.date))
  if (!ws.length) return []
  const out: Weigh[] = []
  let trend = ws[0].value
  let t = toT(ws[0].date)
  const end = toT(ws[ws.length - 1].date)
  let i = 0
  let last = ws[0].value
  while (t <= end + 1) {
    const d = new Date(t).toISOString().slice(0, 10)
    while (i < ws.length && ws[i].date <= d) last = ws[i++].value
    trend = trend + alpha * (last - trend)
    out.push({ date: d, value: trend })
    t += DAY
  }
  return out
}

/** Steigung (Einheit pro Tag) per linearer Regression */
function slopePerDay(points: Weigh[]) {
  if (points.length < 2) return 0
  const xs = points.map((p) => toT(p.date) / DAY)
  const ys = points.map((p) => p.value)
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length
  const my = ys.reduce((a, b) => a + b, 0) / ys.length
  let num = 0
  let den = 0
  for (let k = 0; k < xs.length; k++) {
    num += (xs[k] - mx) * (ys[k] - my)
    den += (xs[k] - mx) ** 2
  }
  return den ? num / den : 0
}

export function estimateTdee(inp: AdaptiveInput): AdaptiveResult {
  const earliest = new Date(toT(inp.startDate) + 7 * DAY).toISOString().slice(0, 10)
  const windowStart = new Date(toT(inp.today) - WINDOW * DAY).toISOString().slice(0, 10)
  const from = earliest > windowStart ? earliest : windowStart

  // nur abgeschlossene Tage mit realistischem Eintrag (kein halber Tag)
  const days = inp.intake.filter((d) => d.date >= from && d.date < inp.today && d.count > 0 && d.kcal >= 800)
  const ws = inp.weights.filter((w) => w.date >= from && w.date <= inp.today)
  const windowDays = Math.max(1, Math.round((toT(inp.today) - toT(from)) / DAY))

  const loggedDays = days.length
  const weighIns = ws.length
  const avgIntake = loggedDays ? days.reduce((s, d) => s + d.kcal, 0) / loggedDays : 0

  // Trend: geglättet über alle Wiegungen (auch ältere, damit der Trend „eingeschwungen“ ist), Steigung im Fenster
  const trend = weightTrend(inp.weights).filter((p) => p.date >= from)
  const slope = trend.length >= 2 ? slopePerDay(trend) : 0
  const trendKgWeek = slope * 7

  const ready = loggedDays >= MIN_DAYS && weighIns >= MIN_WEIGH
  if (!ready) {
    return {
      ready: false, tdee: inp.formulaTdee, confidence: 0, loggedDays, weighIns, windowDays,
      avgIntake: Math.round(avgIntake), trendKgWeek,
      missing: { days: Math.max(0, MIN_DAYS - loggedDays), weighIns: Math.max(0, MIN_WEIGH - weighIns) },
    }
  }

  const measured = avgIntake - slope * KCAL_PER_KG
  // Ausreißer begrenzen: höchstens ±35 % neben der Formel
  const clamped = Math.min(inp.formulaTdee * 1.35, Math.max(inp.formulaTdee * 0.65, measured))
  const confidence = Math.min(1, loggedDays / WINDOW) * Math.min(1, weighIns / 10)
  const tdee = confidence * clamped + (1 - confidence) * inp.formulaTdee

  return {
    ready: true,
    tdee: Math.round(tdee),
    measuredTdee: Math.round(measured),
    confidence,
    loggedDays, weighIns, windowDays,
    avgIntake: Math.round(avgIntake),
    trendKgWeek,
  }
}

/** Neues Tagesziel aus Verbrauch und Tempo – mit Untergrenze und höchstens ±200 kcal Änderung pro Check-in */
export function nextTarget(opts: { tdee: number; paceKg: number; current: number; floor: number }) {
  const wanted = opts.tdee - (opts.paceKg * KCAL_PER_KG) / 7
  const limited = Math.min(opts.current + 200, Math.max(opts.current - 200, wanted))
  return Math.round(Math.max(opts.floor, limited) / 10) * 10
}
