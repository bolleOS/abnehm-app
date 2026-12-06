import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Download, Sparkles } from 'lucide-react'
import { isNative, haptic } from '../lib/native'
import { applyNow, checkForUpdate, downloadWebUpdate, installApk, markNewsSeen, peekNews, type NewsEntry, type UpdateManifest } from '../lib/updater'
import { Sheet, toast } from './ui'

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
  showNews: (n: NewsEntry) => void
}

const UpdateCtx = createContext<Ctx>({ state: { s: 'idle' }, check: async () => {}, apply: async () => {}, showNews: () => {} })
export const useUpdate = () => useContext(UpdateCtx)

/** Höchstens so oft automatisch nachschauen */
const CHECK_EVERY = 30 * 60 * 1000
/** So lange muss die App weg gewesen sein, bevor ein fertiges Update beim Zurückkommen eingespielt wird */
const APPLY_AFTER_AWAY = 3 * 60 * 1000

export function UpdateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ s: 'idle' })
  const [news, setNews] = useState<NewsEntry | null>(null)
  const stateRef = useRef(state)
  stateRef.current = state
  const lastCheck = useRef(0)
  const busy = useRef(false)

  const check = useCallback(async (manual = false) => {
    if (busy.current) return
    busy.current = true
    lastCheck.current = Date.now()
    setState({ s: 'checking' })
    try {
      const res = await checkForUpdate()
      if (res.kind === 'none') {
        setState({ s: 'uptodate', manifest: res.manifest })
        if (manual) toast('Alles aktuell')
      } else if (res.kind === 'native') {
        setState({ s: 'native', manifest: res.manifest })
      } else if (!isNative) {
        setState({ s: 'uptodate', manifest: res.manifest })
        if (manual) toast(`Version ${res.manifest.version} ist verfügbar (Updates laufen in der Android-App)`)
      } else {
        // Web-Update leise im Hintergrund laden – eingespielt wird es beim nächsten Öffnen
        setState({ s: 'web-downloading', manifest: res.manifest, pct: 0 })
        const id = await downloadWebUpdate(res.manifest, (pct) => setState({ s: 'web-downloading', manifest: res.manifest, pct }))
        setState({ s: 'web-ready', manifest: res.manifest, id })
        if (manual) await applyNow(id) // von Hand gesucht → gleich einspielen
      }
    } catch (e) {
      setState({ s: 'error', message: e instanceof Error ? e.message : String(e) })
      if (manual) toast('Gerade kein Internet – ich versuche es später von allein noch einmal.', false)
    } finally {
      busy.current = false
    }
  }, [])

  const apply = useCallback(async () => {
    const st = stateRef.current
    if (st.s === 'web-ready') {
      await applyNow(st.id)
    } else if (st.s === 'native') {
      const m = st.manifest
      setState({ s: 'native-downloading', manifest: m, pct: 0 })
      try {
        await installApk(m, (pct) => setState({ s: 'native-downloading', manifest: m, pct }))
        setState({ s: 'native', manifest: m })
      } catch (e) {
        setState({ s: 'native', manifest: m })
        toast(e instanceof Error ? e.message : 'Download fehlgeschlagen', false)
      }
    }
  }, [])

  // „Das ist neu“ einmal nach einem eingespielten Update
  useEffect(() => {
    const n = peekNews()
    if (n) {
      const t = window.setTimeout(() => { markNewsSeen(n.version); setNews(n); haptic('success') }, 600)
      return () => window.clearTimeout(t)
    }
  }, [])

  // Beim Start und beim Zurückkommen nachschauen; fertige Updates beim Zurückkommen einspielen
  useEffect(() => {
    if (!isNative) return
    const t = window.setTimeout(() => check(false), 2500)
    let awaySince = 0
    let remove: (() => void) | undefined
    import('@capacitor/app').then(async ({ App }) => {
      const h = await App.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) {
          awaySince = Date.now()
          return
        }
        const away = awaySince ? Date.now() - awaySince : 0
        awaySince = 0
        const st = stateRef.current
        if (st.s === 'web-ready' && away >= APPLY_AFTER_AWAY) applyNow(st.id)
        else if (Date.now() - lastCheck.current > CHECK_EVERY) check(false)
      })
      remove = () => h.remove()
    })
    return () => {
      window.clearTimeout(t)
      remove?.()
    }
  }, [check])

  return (
    <UpdateCtx.Provider value={{ state, check, apply, showNews: setNews }}>
      {children}
      {news && <WhatsNew news={news} onClose={() => setNews(null)} />}
    </UpdateCtx.Provider>
  )
}

/** Großes Fenster „Das ist neu“ */
function WhatsNew({ news, onClose }: { news: NewsEntry; onClose: () => void }) {
  return (
    <Sheet onClose={onClose}>
      <div className="stack" style={{ alignItems: 'center', textAlign: 'center', gap: 10, paddingTop: 4 }}>
        <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 18 }}
          style={{ width: 72, height: 72, borderRadius: 24, background: 'var(--grad)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-ink)', boxShadow: 'var(--glow)' }}>
          <Sparkles size={36} />
        </motion.div>
        <div className="eyebrow">Version {news.version}</div>
        <h1 style={{ margin: 0 }}>Das ist neu</h1>
        <div className="small text-2">Die App hat sich gerade selbst auf den neuesten Stand gebracht. Deine Daten sind alle noch da.</div>
      </div>
      <div className="stack" style={{ gap: 10, margin: '20px 0' }}>
        {news.notes.map((n, i) => (
          <motion.div key={n} className="card tight row" style={{ gap: 12, margin: 0 }}
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.07 }}>
            <span style={{ width: 30, height: 30, borderRadius: 10, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--grad-soft)', color: 'var(--accent)' }}>✓</span>
            <span className="small bold" style={{ textAlign: 'left' }}>{n}</span>
          </motion.div>
        ))}
      </div>
      <button className="btn primary block" onClick={onClose}>Super, weiter</button>
    </Sheet>
  )
}

/** Hinweis oben auf der Startseite – nur für die seltenen Updates, die eine neue APK brauchen */
export function UpdateBanner() {
  const { state, apply } = useUpdate()
  const show = state.s === 'native' || state.s === 'native-downloading'
  return (
    <AnimatePresence>
      {show && (
        <motion.div className="update-banner" initial={{ opacity: 0, y: -10, height: 0 }} animate={{ opacity: 1, y: 0, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
          <div className="icon-btn accent" style={{ borderRadius: 14 }}><Sparkles size={20} /></div>
          <div className="grow">
            <div className="bold small">Großes Update {state.manifest.version}</div>
            <div className="tiny text-2 ellipsis">
              {state.s === 'native-downloading' ? `Wird geladen … ${state.pct} %` : state.manifest.notes[0] ?? 'Neue Funktionen und Verbesserungen'}
            </div>
          </div>
          {state.s === 'native' && <button className="btn sm primary" onClick={apply}><Download size={16} /> Installieren</button>}
          {state.s === 'native-downloading' && <span className="spinner" />}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

