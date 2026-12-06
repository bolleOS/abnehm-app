import { db, todayStr, type Profile } from '../db'
import { bmr, calculate } from './calc'
import { estimateTdee, nextTarget, type AdaptiveResult } from './adaptive'
import { dailyTotals } from './stats'

export interface CheckIn {
  result: AdaptiveResult
  formulaTdee: number
  current: number
  proposed: number
  /** fällig = letzter Check-in mindestens 7 Tage her und genug Daten */
  due: boolean
  daysSinceStart: number
}

const DAY = 86400000

/** Sammelt Essen + Gewicht und berechnet den echten Verbrauch und ein neues Ziel. */
export async function computeCheckIn(profile: Profile): Promise<CheckIn> {
  const today = todayStr()
  const intake = await dailyTotals(42, today)
  const weights = await db.weights.orderBy('date').toArray()
  const latest = weights[weights.length - 1]?.value ?? profile.startWeight
  const calcIn = {
    sex: profile.sex, age: profile.age, heightCm: profile.heightCm, weightKg: latest, goalWeight: profile.goalWeight,
    activity: profile.activity, sessionsPerWeek: profile.sessionsPerWeek, paceKg: profile.paceKg,
  }
  const formulaTdee = calculate(calcIn).tdee
  const result = estimateTdee({ intake, weights, formulaTdee, startDate: profile.createdAt.slice(0, 10), today })
  const floor = Math.max(bmr(calcIn), profile.sex === 'm' ? 1500 : 1200)
  const current = profile.targets.kcal
  const proposed = result.ready ? nextTarget({ tdee: result.tdee, paceKg: profile.paceKg, current, floor }) : current
  const last = profile.adaptive?.lastCheck
  const sinceLast = last ? (Date.parse(today) - Date.parse(last)) / DAY : Infinity
  const daysSinceStart = Math.floor((Date.parse(today) - Date.parse(profile.createdAt.slice(0, 10))) / DAY)
  return { result, formulaTdee, current, proposed, due: result.ready && sinceLast >= 7, daysSinceStart }
}

/** Übernimmt ein neues Kalorienziel; Protein bleibt, Fett 27 %, Rest Kohlenhydrate. */
export async function applyCheckIn(profile: Profile, c: CheckIn, accept: boolean) {
  const kcal = accept ? c.proposed : c.current
  const protein = profile.targets.protein
  const fat = Math.round((kcal * 0.27) / 9)
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4))
  const history = [...(profile.adaptive?.history ?? []), { date: todayStr(), tdee: c.result.tdee, kcal, measured: c.result.measuredTdee }].slice(-52)
  await db.profile.update(1, {
    targets: accept ? { kcal, protein, carbs, fat } : profile.targets,
    adaptive: { lastCheck: todayStr(), history },
  })
}
