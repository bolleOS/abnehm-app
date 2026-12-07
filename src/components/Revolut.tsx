import { createContext, useContext, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { Search } from 'lucide-react'
import type { Profile } from '../db'
import { haptic } from '../lib/native'

/**
 * Bausteine im Stil der Revolut-App: Kopfzeile mit Profilbild und Suchfeld,
 * große Hauptzahl auf weichem Farbverlauf, runde Schnellaktionen, saubere Listen.
 */

export type NavTab = 'heute' | 'statistik' | 'koerper' | 'profil'
export const NavContext = createContext<{ go: (t: NavTab) => void; search: () => void }>({ go: () => {}, search: () => {} })
export const useNav = () => useContext(NavContext)

/** Farbstimmungen für den Hintergrund-Verlauf */
export const TONES = {
  blue: ['#2f5bff', '#7a5cff', '#1fb6ff'],
  green: ['#1fbf8f', '#2f7bff', '#7be0a8'],
  violet: ['#7a5cff', '#c25cff', '#3b6bff'],
  red: ['#ff4d4d', '#ff8a3d', '#c2387a'],
  teal: ['#14b8a6', '#3b82f6', '#22d3ee'],
} as const
export type Tone = keyof typeof TONES

export function Avatar({ name, size = 36 }: { name?: string; size?: number }) {
  return (
    <span className="rv-avatar" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {(name?.trim()?.[0] ?? '·').toUpperCase()}
    </span>
  )
}

/** Kopfzeile: Profilbild · Suchfeld · rechte Aktion */
export function TopBar({ profile, right }: { profile: Profile; right?: ReactNode }) {
  const nav = useNav()
  return (
    <div className="rv-top">
      <button className="rv-avatar-btn" onClick={() => { haptic('light'); nav.go('profil') }} aria-label="Profil">
        <Avatar name={profile.name} />
      </button>
      <button className="rv-search" onClick={() => { haptic('light'); nav.search() }}>
        <Search size={17} strokeWidth={2.2} />
        <span>Lebensmittel suchen</span>
      </button>
      {right}
    </div>
  )
}

/** Weicher, langsam fließender Farbverlauf hinter dem oberen Bereich – läuft nach unten ins Schwarz aus */
export function HeroGlow({ tone = 'blue' }: { tone?: Tone }) {
  const [a, b, c] = TONES[tone]
  return (
    <div className="rv-glow" aria-hidden style={{ ['--g1' as string]: a, ['--g2' as string]: b, ['--g3' as string]: c }}>
      <i /><i /><i />
    </div>
  )
}

/** Große Hauptzahl wie der Kontostand bei Revolut */
export function Balance({ label, value, unit, sub, onSub }: { label: ReactNode; value: ReactNode; unit?: string; sub?: ReactNode; onSub?: () => void }) {
  return (
    <div className="rv-balance">
      <div className="rv-balance-label">{label}</div>
      <div className="rv-balance-value">
        {value}
        {unit && <span className="rv-unit">{unit}</span>}
      </div>
      {sub && (
        <button className="rv-pill" onClick={onSub} disabled={!onSub}>{sub}</button>
      )}
    </div>
  )
}

export function Actions({ items }: { items: { Icon: React.ComponentType<{ size?: number; strokeWidth?: number }>; label: string; onClick: () => void }[] }) {
  return (
    <div className="rv-actions">
      {items.map(({ Icon, label, onClick }) => (
        <motion.button key={label} whileTap={{ scale: 0.92 }} className="rv-action" onClick={() => { haptic('light'); onClick() }}>
          <span className="rv-action-ico"><Icon size={21} strokeWidth={2.1} /></span>
          <span>{label}</span>
        </motion.button>
      ))}
    </div>
  )
}

/** Karte mit Titelzeile wie „Transaktionen · Alle anzeigen“ */
export function Section({ title, action, onAction, children, flush }: { title?: ReactNode; action?: string; onAction?: () => void; children: ReactNode; flush?: boolean }) {
  return (
    <div className={`card rv-section ${flush ? 'flush' : ''}`}>
      {title && (
        <div className="rv-section-head">
          <span>{title}</span>
          {action && <button onClick={onAction}>{action}</button>}
        </div>
      )}
      {children}
    </div>
  )
}

export function IconCircle({ Icon, color, size = 40 }: { Icon: React.ComponentType<{ size?: number; strokeWidth?: number }>; color: string; size?: number }) {
  return (
    <span className="rv-ico" style={{ width: size, height: size, background: `color-mix(in srgb, ${color} 22%, transparent)`, color }}>
      <Icon size={size * 0.48} strokeWidth={2.2} />
    </span>
  )
}
