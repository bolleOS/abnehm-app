import { createContext, useContext, type ComponentType, type CSSProperties, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { haptic } from '../lib/native'
import { Thermal, type ThermalEdge, type ThermalPalette } from './Art'

/**
 * Bausteine im Stil der Spotify-App – mit Wrapped-2026-Momenten:
 * Kopfzeile mit Profilbild, Filter-Chips, kompakte Kacheln, Listen wie Songs
 * und pro Seite genau eine große „Wrapped“-Karte.
 */

export type NavTab = 'heute' | 'statistik' | 'koerper' | 'profil'
export const NavContext = createContext<{ go: (t: NavTab) => void; search: () => void; fasting: () => void }>({ go: () => {}, search: () => {}, fasting: () => {} })
export const useNav = () => useContext(NavContext)

type IconT = ComponentType<{ size?: number; strokeWidth?: number }>

export function Avatar({ name, size = 32, color = '#b39dff' }: { name?: string; size?: number; color?: string }) {
  return (
    <span className="sp-avatar" style={{ width: size, height: size, fontSize: size * 0.44, background: color }}>
      {(name?.trim()?.[0] ?? '·').toUpperCase()}
    </span>
  )
}

/** Farbiger Verlauf hinter dem Seitenkopf – wie bei Spotify-Playlists */
export function HeaderTint({ color }: { color: string }) {
  return <div className="sp-tint" aria-hidden style={{ ['--tint' as string]: color }} />
}

/** Seitenkopf: Profilbild + Titel (oder Chips) + optional rechts */
export function PageHeader({ name, title, right, children, tint }: { name?: string; title?: ReactNode; right?: ReactNode; children?: ReactNode; tint: string }) {
  const nav = useNav()
  return (
    <>
      <HeaderTint color={tint} />
      <div className="sp-head">
        <button className="sp-avatar-btn" onClick={() => { haptic('light'); nav.go('profil') }} aria-label="Profil">
          <Avatar name={name} />
        </button>
        {title && <h1 className="sp-title">{title}</h1>}
        {children}
        {right && <div className="sp-head-right">{right}</div>}
      </div>
    </>
  )
}

export function Chips<T extends string | number>({ items, value, onChange, style }: { items: { id: T; label: ReactNode; icon?: boolean; aria?: string }[]; value: T; onChange: (v: T) => void; style?: CSSProperties }) {
  return (
    <div className="sp-chips" style={style}>
      {items.map((it) => (
        <button key={String(it.id)} className={`sp-chip ${it.icon ? 'icon' : ''} ${it.id === value ? 'active' : ''}`} aria-label={it.aria}
          onClick={() => { if (it.id !== value) haptic('light'); onChange(it.id) }}>
          {it.label}
        </button>
      ))}
    </div>
  )
}

/** Die eine große Karte pro Seite im Stil von Wrapped 2026 */
export function WrappedHero({ accent, palette = 'classic', edge = 'top', seed = 7, kicker, value, unit, sub, stats, children, live = true }: {
  accent: string
  palette?: ThermalPalette
  edge?: ThermalEdge
  seed?: number
  kicker: ReactNode
  value: ReactNode
  unit?: string
  sub?: ReactNode
  stats?: { label: string; value: ReactNode; progress?: number }[]
  children?: ReactNode
  live?: boolean
}) {
  return (
    <div className="sp-hero" style={{ ['--accent-h' as string]: accent }}>
      <Thermal seed={seed} edge={edge} palette={palette} reach={0.42} live={live} speed={0.6} />
      <div className="sp-hero-main">
        <div className="sp-hero-kicker">{kicker}</div>
        <div className="sp-hero-value">
          {value}
          {unit && <span className="sp-hero-unit">{unit}</span>}
        </div>
        {sub && <div className="sp-hero-sub">{sub}</div>}
      </div>
      {children && <div className="sp-hero-extra">{children}</div>}
      {stats && (
        <div className="sp-hero-stats">
          {stats.map((s) => (
            <div key={s.label}>
              <span>{s.label}</span>
              <b>{s.value}</b>
              {s.progress != null && <i><em style={{ width: `${Math.max(0, Math.min(1, s.progress)) * 100}%` }} /></i>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/** Farbiges Quadrat mit Icon – unser „Cover“ */
export function Cover({ color, Icon, size = 48, radius = 6, style }: { color: string; Icon: IconT; size?: number; radius?: number; style?: CSSProperties }) {
  return (
    <span className="sp-cover" style={{ width: size, height: size, borderRadius: radius, background: `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 55%, #000))`, ...style }}>
      <Icon size={Math.round(size * 0.44)} strokeWidth={2.3} />
    </span>
  )
}

/** Kompakte Kachel wie „Zuletzt gehört“ auf der Spotify-Startseite */
export function Tile({ color, Icon, title, sub, onClick }: { color: string; Icon: IconT; title: ReactNode; sub?: ReactNode; onClick: () => void }) {
  return (
    <motion.button whileTap={{ scale: 0.97 }} className="sp-tile" onClick={() => { haptic('light'); onClick() }}>
      <Cover color={color} Icon={Icon} size={56} radius={0} />
      <span className="sp-tile-text">
        <span className="t">{title}</span>
        {sub && <span className="s">{sub}</span>}
      </span>
    </motion.button>
  )
}

/** Listenzeile wie ein Song */
export function Row({ cover, title, sub, right, onClick }: { cover: ReactNode; title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void }) {
  return (
    <div className="sp-row" onClick={onClick} role={onClick ? 'button' : undefined}>
      {cover}
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="t ellipsis">{title}</div>
        {sub && <div className="s ellipsis">{sub}</div>}
      </div>
      {right != null && <div className="r">{right}</div>}
    </div>
  )
}

export function SectionTitle({ children, action, onAction, right }: { children: ReactNode; action?: string; onAction?: () => void; right?: ReactNode }) {
  return (
    <div className="sp-section">
      <h2>{children}</h2>
      {action && <button onClick={() => { haptic('light'); onAction?.() }}>{action}</button>}
      {right}
    </div>
  )
}

/** Kleines Wrapped-Cover mit Thermal-Bändern */
export function ArtTile({ seed, palette = 'classic', size = 52 }: { seed: number; palette?: ThermalPalette; size?: number }) {
  return (
    <span className="sp-art" style={{ width: size, height: size }}>
      <Thermal seed={seed} edge="full" palette={palette} reach={0.34} />
    </span>
  )
}
