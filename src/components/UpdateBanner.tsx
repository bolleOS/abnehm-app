import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Download, RefreshCw, Sparkles } from 'lucide-react'
import { isNative, haptic } from '../lib/native'
import { applyNow, checkForUpdate, downloadWebUpdate, installApk, type UpdateManifest } from '../lib/updater'
import { toast } from './ui'

type State =
  | { s: 'idle' }
  | { s: 'checking' }
  | { s: 'uptodate'; manifest?: UpdateManifest }
  | { s: 'web-downloading'; manifest: UpdateManifest; pct: number }
  | { s: 'web-ready'; manifest: UpdateManifest; id: string }
  | { s: 'native'; manifest: UpdateManifest }
  | { s: 'native-downloading'; manifest: UpdateManifest; pct: number }
  | { s: 'error'; message: string }

interface Ctx {
  state: State
  check: (manual?: boolean) => Promise<void>
  apply: () => Promise<void>
}

const UpdateCtx = createContext<Ctx>({ state: { s: 'idle' }, check: async () => {}, apply: async () => {} })
export const useUpdate = () => useContext(UpdateCtx)

export function UpdateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ s: 'idle' })

  const check = useCallback(async (manual = false) => {
    setState({ s: 'checking' })
    try {
      const res = await checkForUpdate()
      if (res.kind === 'none') {
        setState({ s: 'uptodate', manifest: res.manifest })
        if (manual) toast('Du hast die neueste Version')
      } else if (res.kind === 'native') {
        setState({ s: 'native', manifest: res.manifest })
      } else if (!isNative) {
        setState({ s: 'uptodate', manifest: res.manifest })
        if (manual) toast(`Version ${res.manifest.version} ist verfügbar (Updates laufen in der Android-App)`)
      } else {
        // Web-Update leise im Hintergrund laden
        setState({ s: 'web-downloading', manifest: res.manifest, pct: 0 })
        const id = await downloadWebUpdate(res.manifest, (pct) => setState({ s: 'web-downloading', manifest: res.manifest, pct }))
        setState({ s: 'web-ready', manifest: res.manifest, id })
        haptic('success')
      }
    } catch (e) {
      setState({ s: 'error', message: e instanceof Error ? e.message : String(e) })
      if (manual) toast('Update-Prüfung fehlgeschlagen – bist du online?', false)
    }
  }, [])

  const apply = useCallback(async () => {
    if (state.s === 'web-ready') {
      await applyNow(state.id)
    } else if (state.s === 'native') {
      const m = state.manifest
      setState({ s: 'native-downloading', manifest: m, pct: 0 })
      try {
        await installApk(m, (pct) => setState({ s: 'native-downloading', manifest: m, pct }))
        setState({ s: 'native', manifest: m })
      } catch (e) {
        setState({ s: 'native', manifest: m })
        toast(e instanceof Error ? e.message : 'Download fehlgeschlagen', false)
      }
    }
  }, [state])

  useEffect(() => {
    if (!isNative) return
    const t = window.setTimeout(() => check(false), 2500)
    return () => window.clearTimeout(t)
  }, [check])

  return <UpdateCtx.Provider value={{ state, check, apply }}>{children}</UpdateCtx.Provider>
}

/** Banner oben auf der Startseite, wenn ein Update bereitliegt */
export function UpdateBanner() {
  const { state, apply } = useUpdate()
  const show = state.s === 'web-ready' || state.s === 'native' || state.s === 'native-downloading'
  return (
    <AnimatePresence>
      {show && (
        <motion.div className="update-banner" initial={{ opacity: 0, y: -10, height: 0 }} animate={{ opacity: 1, y: 0, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
          <div className="icon-btn accent" style={{ borderRadius: 14 }}><Sparkles size={20} /></div>
          <div className="grow">
            <div className="bold small">Version {state.manifest.version} ist da</div>
            <div className="tiny text-2 ellipsis">
              {state.s === 'native-downloading' ? `Wird geladen … ${state.pct} %` : state.manifest.notes[0] ?? 'Neue Funktionen und Verbesserungen'}
            </div>
          </div>
          {state.s === 'web-ready' && <button className="btn sm primary" onClick={apply}><RefreshCw size={16} /> Neu starten</button>}
          {state.s === 'native' && <button className="btn sm primary" onClick={apply}><Download size={16} /> Installieren</button>}
          {state.s === 'native-downloading' && <span className="spinner" />}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
