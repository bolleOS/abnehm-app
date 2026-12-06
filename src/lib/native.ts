import { Capacitor } from '@capacitor/core'
import { db, todayStr } from '../db'

export const isNative = Capacitor.isNativePlatform()

/* ---------- Haptik ---------- */

export function haptic(kind: 'light' | 'medium' | 'heavy' | 'success' | 'warning' = 'light') {
  if (!isNative) return
  import('@capacitor/haptics').then(({ Haptics, ImpactStyle, NotificationType }) => {
    if (kind === 'success') Haptics.notification({ type: NotificationType.Success })
    else if (kind === 'warning') Haptics.notification({ type: NotificationType.Warning })
    else Haptics.impact({ style: kind === 'heavy' ? ImpactStyle.Heavy : kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light })
  }).catch(() => {})
}

/* ---------- Zurück-Taste (Android) ---------- */

const backHandlers: (() => void)[] = []

export function pushBack(handler: () => void) {
  backHandlers.push(handler)
  return () => {
    const i = backHandlers.lastIndexOf(handler)
    if (i >= 0) backHandlers.splice(i, 1)
  }
}

export async function initBackButton(onRoot: () => boolean) {
  if (!isNative) return
  const { App } = await import('@capacitor/app')
  App.addListener('backButton', () => {
    const h = backHandlers[backHandlers.length - 1]
    if (h) h()
    else if (!onRoot()) App.minimizeApp()
  })
}

/* ---------- Backup ---------- */

const TABLES = ['profile', 'foods', 'entries', 'weights', 'waists', 'water', 'photos', 'fasts'] as const

export async function exportBackup() {
  const data: Record<string, unknown> = { app: 'abnehm-app', version: 2, exportedAt: new Date().toISOString() }
  for (const t of TABLES) data[t] = await db.table(t).toArray()
  const json = JSON.stringify(data)
  const name = `abnehm-backup-${todayStr()}.json`

  if (isNative) {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
    const { Share } = await import('@capacitor/share')
    const res = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 })
    await Share.share({ title: 'Abnehm-App Backup', url: res.uri, dialogTitle: 'Backup speichern oder senden' })
  } else {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    URL.revokeObjectURL(url)
  }
}

export async function importBackup(file: File) {
  const data = JSON.parse(await file.text())
  if (data?.app !== 'abnehm-app') throw new Error('Das ist keine Backup-Datei dieser App.')
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear()
      if (Array.isArray(data[t])) await db.table(t).bulkAdd(data[t])
    }
  })
}

/* ---------- Bilder ---------- */

/** Verkleinert ein Foto und gibt es als JPEG-DataURL zurück (spart Speicher). */
export function resizeImage(file: File, maxSize = 1080, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', quality))
    }
    img.onerror = () => reject(new Error('Bild konnte nicht geladen werden'))
    img.src = url
  })
}
