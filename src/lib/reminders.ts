import type { Reminders } from '../db'
import { isNative } from './native'

export const DEFAULT_REMINDERS: Reminders = {
  weigh: { on: true, time: '07:00' },
  meals: { on: true },
  water: { on: false },
}

const IDS = { weigh: 1, waist: 2, lunch: 3, dinner: 4, water: [5, 6, 7, 8], fast: 50 }

async function plugin() {
  if (!isNative) return null
  return (await import('@capacitor/local-notifications')).LocalNotifications
}

export async function ensurePermission(): Promise<boolean> {
  const LN = await plugin()
  if (!LN) return false
  let p = await LN.checkPermissions()
  if (p.display !== 'granted') p = await LN.requestPermissions()
  return p.display === 'granted'
}

/** Plant alle täglichen Erinnerungen passend zu den Einstellungen neu. */
export async function syncReminders(r: Reminders) {
  const LN = await plugin()
  if (!LN) return
  const all = [IDS.weigh, IDS.waist, IDS.lunch, IDS.dinner, ...IDS.water]
  await LN.cancel({ notifications: all.map((id) => ({ id })) })
  if (!r.weigh.on && !r.meals.on && !r.water.on) return
  if (!(await ensurePermission())) return

  const [wh, wm] = r.weigh.time.split(':').map(Number)
  const list: Parameters<typeof LN.schedule>[0]['notifications'] = []
  if (r.weigh.on) {
    list.push({ id: IDS.weigh, title: 'Guten Morgen ⚖️', body: 'Kurz wiegen – vor dem Frühstück, nach dem Klo. Dauert 10 Sekunden.', schedule: { on: { hour: wh, minute: wm }, allowWhileIdle: true } })
    list.push({ id: IDS.waist, title: 'Bauch-Check 📏', body: 'Einmal pro Woche den Bauchumfang messen – da siehst du den echten Fortschritt.', schedule: { on: { weekday: 1, hour: wh, minute: wm + 5 }, allowWhileIdle: true } })
  }
  if (r.meals.on) {
    list.push({ id: IDS.lunch, title: 'Mittagessen eingetragen? 🍝', body: 'Trag dein Mittagessen ein, solange du es noch weißt.', schedule: { on: { hour: 13, minute: 30 }, allowWhileIdle: true } })
    list.push({ id: IDS.dinner, title: 'Tag abschließen 🌙', body: 'Abendessen eintragen und schauen, wie dein Tag lief.', schedule: { on: { hour: 20, minute: 0 }, allowWhileIdle: true } })
  }
  if (r.water.on) {
    ;[10, 13, 16, 19].forEach((h, i) =>
      list.push({ id: IDS.water[i], title: 'Wasser 💧', body: 'Zeit für ein Glas Wasser.', schedule: { on: { hour: h, minute: 0 }, allowWhileIdle: true } }),
    )
  }
  await LN.schedule({ notifications: list })
}

export async function scheduleFastEnd(at: Date | null) {
  const LN = await plugin()
  if (!LN) return
  await LN.cancel({ notifications: [{ id: IDS.fast }] })
  if (!at || at.getTime() <= Date.now()) return
  if (!(await ensurePermission())) return
  await LN.schedule({ notifications: [{ id: IDS.fast, title: 'Fasten geschafft! 🎉', body: 'Dein Fastenziel ist erreicht. Gönn dir eine eiweißreiche Mahlzeit.', schedule: { at, allowWhileIdle: true } }] })
}
