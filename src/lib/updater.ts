import { CapacitorHttp } from '@capacitor/core'
import { isNative } from './native'

/**
 * In-App-Updates über GitHub Releases.
 *
 * Jede Veröffentlichung (scripts/release.mjs) hängt an ein Release:
 *  - update.json  (Manifest, siehe UpdateManifest)
 *  - bundle-<version>.zip  (Web-Code, wird ohne neue APK eingespielt)
 *  - Abnehm-App.apk  (nur nötig, wenn sich nativer Code geändert hat)
 */
export const REPO = 'bolleOS/abnehm-app'
const MANIFEST_URL = `https://github.com/${REPO}/releases/latest/download/update.json`

export const APP_VERSION: string = __APP_VERSION__
/** Native Build-Nummer, mit der dieser Web-Code gebaut wurde */
export const BUILT_FOR_NATIVE: number = __NATIVE_BUILD__

export interface UpdateManifest {
  version: string
  build: number
  date: string
  notes: string[]
  bundle: string
  /** SHA-256 des Bundle-Zips (vom Update-Plugin verlangt) */
  checksum?: string
  apk: string
}

export type UpdateCheck =
  | { kind: 'none'; manifest?: UpdateManifest }
  | { kind: 'web'; manifest: UpdateManifest }
  | { kind: 'native'; manifest: UpdateManifest }

export function compareVersions(a: string, b: string) {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d > 0 ? 1 : -1
  }
  return 0
}

export async function nativeBuild(): Promise<number> {
  if (!isNative) return BUILT_FOR_NATIVE
  const { App } = await import('@capacitor/app')
  return Number((await App.getInfo()).build) || 0
}

async function fetchManifest(): Promise<UpdateManifest> {
  const url = `${MANIFEST_URL}?t=${Date.now()}`
  if (isNative) {
    const res = await CapacitorHttp.get({ url, responseType: 'json', connectTimeout: 10000, readTimeout: 10000 })
    if (res.status !== 200) throw new Error(`Update-Server antwortet nicht (${res.status})`)
    return typeof res.data === 'string' ? JSON.parse(res.data) : res.data
  }
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Update-Server antwortet nicht (${res.status})`)
  return res.json()
}

export async function checkForUpdate(): Promise<UpdateCheck> {
  const m = await fetchManifest()
  const build = await nativeBuild()
  if (m.build > build) return { kind: 'native', manifest: m }
  if (compareVersions(m.version, APP_VERSION) > 0) return { kind: 'web', manifest: m }
  return { kind: 'none', manifest: m }
}

/** Muss bei jedem Start aufgerufen werden, sonst rollt das Plugin ein neues Update als fehlerhaft zurück. */
export async function markAppReady() {
  if (!isNative) return
  try {
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater')
    await CapacitorUpdater.notifyAppReady()
  } catch {
    /* Plugin nicht vorhanden */
  }
}

/**
 * Lädt das Web-Update herunter. Eingespielt wird es erst beim nächsten Kaltstart
 * oder wenn die App mindestens 3 Minuten weg war (siehe UpdateProvider) – oder sofort mit applyNow().
 * Bewusst kein CapacitorUpdater.next(): das würde schon beim kurzen App-Wechsel neu laden.
 */
export async function downloadWebUpdate(m: UpdateManifest, onProgress?: (pct: number) => void) {
  const { CapacitorUpdater } = await import('@capgo/capacitor-updater')
  const existing = (await CapacitorUpdater.list()).bundles.find((b) => b.version === m.version && b.status !== 'error')
  rememberPending(m)
  if (existing) return existing.id
  const sub = onProgress ? await CapacitorUpdater.addListener('download', (e) => onProgress(e.percent)) : null
  try {
    const bundle = await CapacitorUpdater.download({ url: m.bundle, version: m.version, checksum: m.checksum })
    return bundle.id
  } finally {
    await sub?.remove()
  }
}

export async function applyNow(id: string) {
  const { CapacitorUpdater } = await import('@capgo/capacitor-updater')
  await CapacitorUpdater.set({ id })
}

/**
 * Beim Kaltstart: Liegt ein fertig geladenes Update bereit, wird es sofort aktiviert,
 * bevor die Oberfläche erscheint. Gibt true zurück, wenn die App gleich neu lädt.
 */
export async function applyPendingOnStart(): Promise<boolean> {
  if (!isNative) return false
  try {
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater')
    const ready = (await CapacitorUpdater.list()).bundles
      .filter((b) => b.status !== 'error' && compareVersions(b.version, APP_VERSION) > 0)
      .sort((a, b) => compareVersions(b.version, a.version))[0]
    if (!ready) return false
    await CapacitorUpdater.set({ id: ready.id })
    return true
  } catch {
    return false
  }
}

/* ---------- „Das ist neu“ ---------- */
export interface NewsEntry { version: string; date: string; notes: string[] }
const PENDING = 'update.pending'
const SEEN = 'update.seen'
const CURRENT = 'update.current'

/** Merkt sich die Neuerungen eines geladenen Updates, damit sie nach dem Einspielen gezeigt werden können. */
export function rememberPending(m: UpdateManifest) {
  localStorage.setItem(PENDING, JSON.stringify({ version: m.version, date: m.date, notes: m.notes }))
}

/** Neuerungen des gerade aktiv gewordenen Updates, falls noch nicht gezeigt (ohne Nebenwirkung) */
export function peekNews(): NewsEntry | null {
  try {
    const p: NewsEntry | null = JSON.parse(localStorage.getItem(PENDING) ?? 'null')
    if (!p || p.version !== APP_VERSION) return null
    localStorage.setItem(CURRENT, JSON.stringify(p))
    return localStorage.getItem(SEEN) === p.version ? null : p
  } catch {
    return null
  }
}

export function markNewsSeen(version: string) {
  localStorage.setItem(SEEN, version)
}

/** Das zuletzt eingespielte Update (für „Was ist neu?“ und das Datum in den Einstellungen) */
export function currentNews(): NewsEntry | null {
  try {
    const c: NewsEntry | null = JSON.parse(localStorage.getItem(CURRENT) ?? 'null')
    return c && c.version === APP_VERSION ? c : null
  } catch {
    return null
  }
}

/** Lädt die neue APK und öffnet den Android-Installer. */
export async function installApk(m: UpdateManifest, onProgress?: (pct: number) => void) {
  const { Filesystem, Directory } = await import('@capacitor/filesystem')
  const { FileOpener } = await import('@capawesome-team/capacitor-file-opener')
  const sub = onProgress
    ? await Filesystem.addListener('progress', (p) => p.contentLength > 0 && onProgress(Math.round((p.bytes / p.contentLength) * 100)))
    : null
  try {
    const res = await Filesystem.downloadFile({
      url: m.apk,
      path: `Abnehm-App-${m.version}.apk`,
      directory: Directory.Cache,
      progress: !!onProgress,
    })
    if (!res.path) throw new Error('Download fehlgeschlagen')
    await FileOpener.openFile({ path: res.path, mimeType: 'application/vnd.android.package-archive' })
  } finally {
    await sub?.remove()
  }
}
