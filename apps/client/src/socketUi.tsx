import { metaRequirementText, type GemInfo, type ProfessionId, type SocketColor, type Stats } from '@parse-quest/shared'
import { iconUrl } from './abilityUi'
import { qualityColor, statFullName } from './format'

/** Which gem colours a socket takes for its bonus (the same rule the server uses). */
const ACCEPTS: Record<SocketColor, GemInfo['color'][]> = {
  meta: ['meta'],
  red: ['red', 'orange', 'purple'],
  blue: ['blue', 'green', 'purple'],
  yellow: ['yellow', 'orange', 'green'],
  prismatic: ['red', 'blue', 'yellow', 'orange', 'purple', 'green', 'prismatic'],
  cogwheel: ['cogwheel'],
  other: [],
}
export const gemMatches = (socket: SocketColor, gem: GemInfo) => ACCEPTS[socket].includes(gem.color)
/** Any gem can sit in a non-meta socket; meta gems only in meta sockets. */
export const gemFitsAnywhere = (socket: SocketColor, gem: GemInfo) => (socket === 'cogwheel' ? gem.color === 'cogwheel' : socket === 'meta' ? gem.color === 'meta' : gem.color !== 'meta' && gem.color !== 'cogwheel')

const USEFUL: (keyof Stats)[] = ['strength', 'hitRating', 'expertiseRating', 'critRating', 'hasteRating', 'masteryRating']

/**
 * The gems worth showing for a warrior: the standard Cataclysm gems up to Firelands (the rare-quality Inferno Ruby tier;
 * nothing from Dragon Soul, no epics), cut for stats a warrior uses and nothing else. Red, blue and yellow gems carry one
 * stat, orange, green and purple carry two, and only the best of each colour and stat combination is kept.
 */
/** The gems a character's professions open up on top of the standard ones: cut Chimera's Eyes for jewelcrafters, cogwheels for engineers. */
export function professionGems(gems: GemInfo[], professions: ProfessionId[]): GemInfo[] {
  const useful = (g: GemInfo) => {
    const stats = Object.entries(g.stats).filter(([, v]) => v) as [keyof Stats, number][]
    return stats.length > 0 && stats.every(([k]) => USEFUL.includes(k))
  }
  return gems
    .filter((g) => g.requiredProfession && professions.includes(g.requiredProfession) && g.id < 70000 && useful(g))
    .sort((a, b) => Object.values(b.stats).reduce((t, v) => t + (v ?? 0), 0) - Object.values(a.stats).reduce((t, v) => t + (v ?? 0), 0))
}

export function bestGems(gems: GemInfo[]): GemInfo[] {
  const best = new Map<string, GemInfo>()
  const total = (g: GemInfo) => Object.values(g.stats).reduce((t, v) => t + (v ?? 0), 0)
  const hybrid = (g: GemInfo) => g.color === 'orange' || g.color === 'green' || g.color === 'purple'
  for (const g of gems) {
    if (g.id >= 70000 || g.quality !== 3 || g.name.includes('Cogwheel')) continue
    const stats = Object.entries(g.stats).filter(([, v]) => v) as [keyof Stats, number][]
    if (stats.length === 0 || stats.some(([k]) => !USEFUL.includes(k))) continue
    if (hybrid(g) && stats.length < 2) continue
    const key = `${g.color}:${stats.map(([k]) => k).sort().join(',')}`
    const current = best.get(key)
    if (!current || total(g) > total(current)) best.set(key, g)
  }
  return [...best.values()].sort((a, b) => total(b) - total(a))
}

/** A gem's bonus as one line, the way the game words it: "+54 Strength and 3% Increased Critical Effect". */
export function gemBonusText(gem: GemInfo): string {
  const stats = statLines(gem.stats).join(', ')
  return gem.effect ? `${stats}${stats ? ' and ' : ''}${gem.effect}` : stats
}

const statLines = (stats: Partial<Stats>) => (Object.entries(stats) as [keyof Stats, number][]).filter(([, v]) => v).map(([k, v]) => `+${v} ${statFullName(k)}`)

interface SocketProps {
  color: SocketColor
  gem?: GemInfo
  size?: number
  selected?: boolean
  onClick?: () => void
  onHover?: (e: React.MouseEvent<HTMLElement> | null) => void
}

/** A gem socket as the game draws it: a coloured ring, with the gem's icon in it when one is set. */
export function Socket({ color, gem, size = 30, selected, onClick, onHover }: SocketProps) {
  const src = gem ? iconUrl(gem.icon, 'medium') : undefined
  const Tag = onClick ? 'button' : 'span'
  return (
    <Tag
      className={`socket3 ${color} ${gem ? 'filled' : ''} ${selected ? 'selected' : ''}`}
      style={{ width: size, height: size }}
      onClick={onClick}
      onMouseEnter={onHover}
      onMouseLeave={() => onHover?.(null)}
    >
      {src && <img src={src} alt="" draggable={false} />}
    </Tag>
  )
}

/** metaActive: for a meta gem that is socketed, whether its requirement is met (unknown, so left plain, when only browsing gems). */
export function GemTooltip({ color, gem, x, y, metaActive }: { color: SocketColor; gem?: GemInfo; x: number; y: number; metaActive?: boolean }) {
  return (
    <div className="tooltip" style={{ left: Math.min(x, window.innerWidth - 330), top: Math.max(8, y) }}>
      {gem ? (
        <>
          <div className="ttName" style={{ color: qualityColor(gem.quality) }}>
            {gem.name}
          </div>
          <div className="ttWhite">{gemBonusText(gem)}</div>
          {gem.metaRequires?.map((r) => (
            <div key={r.color} className={metaActive === false ? 'ttReq' : 'ttMuted'}>
              {metaRequirementText(r)}
            </div>
          ))}
          {metaActive === false && <div className="ttReq">Inactive: it gives nothing until the requirement is met</div>}
          <div className="ttMuted">{color === 'meta' ? 'Meta socket' : `${color[0].toUpperCase()}${color.slice(1)} socket`}</div>
        </>
      ) : (
        <div className="ttMuted">Empty {color} socket</div>
      )}
    </div>
  )
}
