/** Original emblem art for a boss panel: a themed backdrop with a symbol hinting at the encounter. */
type Glyph = 'flame' | 'gears' | 'flask' | 'waves' | 'twin' | 'wing' | 'wind' | 'eye' | 'web' | 'peak' | 'fang' | 'blade' | 'crystal' | 'hourglass' | 'crack' | 'orb' | 'tower' | 'ring'

const GLYPHS: Record<Glyph, JSX.Element> = {
  flame: <path d="M50 12C58 30 76 38 74 60C72 78 60 88 50 88C38 88 26 78 26 62C26 50 34 44 38 34C42 42 46 42 46 34C46 26 48 20 50 12Z" />,
  gears: (
    <>
      <circle cx="50" cy="50" r="22" fill="none" strokeWidth="9" strokeDasharray="7 6" />
      <circle cx="50" cy="50" r="11" fill="none" strokeWidth="5" />
    </>
  ),
  flask: <path d="M42 14H58V38L80 78C84 86 78 90 72 90H28C22 90 16 86 20 78L42 38Z M32 70H68" fill="none" strokeWidth="5" strokeLinejoin="round" />,
  waves: (
    <>
      <circle cx="50" cy="50" r="9" />
      <circle cx="50" cy="50" r="22" fill="none" strokeWidth="4" />
      <circle cx="50" cy="50" r="36" fill="none" strokeWidth="3" opacity=".7" />
    </>
  ),
  twin: (
    <>
      <circle cx="34" cy="50" r="18" />
      <circle cx="66" cy="50" r="18" opacity=".7" />
    </>
  ),
  wing: <path d="M14 70C30 30 60 16 90 22C76 30 70 40 72 50C62 44 54 46 50 54C46 50 38 52 34 60C28 58 20 62 14 70Z" />,
  wind: <path d="M12 36H62C74 36 74 22 62 22M12 54H78C90 54 90 70 78 70M12 72H48C58 72 58 84 48 84" fill="none" strokeWidth="6" strokeLinecap="round" />,
  eye: (
    <>
      <path d="M8 50C24 24 76 24 92 50C76 76 24 76 8 50Z" fill="none" strokeWidth="5" />
      <circle cx="50" cy="50" r="12" />
    </>
  ),
  web: <path d="M50 10V90M12 30L88 70M12 70L88 30M50 28L72 38L72 62L50 72L28 62L28 38ZM50 40L60 45V55L50 60L40 55V45Z" fill="none" strokeWidth="3.5" strokeLinejoin="round" />,
  peak: <path d="M6 84L36 30L50 52L64 24L94 84Z" />,
  fang: <path d="M18 24C34 40 66 40 82 24C80 52 64 72 50 90C36 72 20 52 18 24Z" />,
  blade: <path d="M50 8L60 62H40ZM30 68H70V76H30ZM46 76H54V92H46Z" />,
  crystal: <path d="M50 8L70 40L50 92L30 40ZM30 40H70" fill="none" strokeWidth="5" strokeLinejoin="round" />,
  hourglass: <path d="M26 12H74M26 88H74M30 12C30 40 46 44 50 50C54 56 70 60 70 88M70 12C70 40 54 44 50 50C46 56 30 60 30 88" fill="none" strokeWidth="5" strokeLinecap="round" />,
  crack: <path d="M56 6L40 38L62 46L36 94L44 56L24 48Z" />,
  orb: (
    <>
      <circle cx="50" cy="50" r="30" />
      <circle cx="40" cy="40" r="9" fill="#fff" opacity=".35" />
    </>
  ),
  tower: <path d="M34 90V46L42 18H58L66 46V90ZM42 46H58M40 66H60" fill="none" strokeWidth="5" strokeLinejoin="round" />,
  ring: (
    <>
      <circle cx="50" cy="50" r="30" fill="none" strokeWidth="7" />
      <circle cx="50" cy="50" r="12" />
    </>
  ),
}

/** [glyph, backdrop from, backdrop to, symbol colour] */
const LOOK: Record<string, [Glyph, string, string, string]> = {
  magmaw: ['fang', '#2a0d06', '#a63a0a', '#ffb347'],
  omnotron: ['gears', '#1b1f2a', '#5a4a1c', '#ffd75a'],
  maloriak: ['flask', '#14231a', '#2f6b3a', '#a6f0a0'],
  atramedes: ['waves', '#201510', '#6b4a2a', '#f0d6a8'],
  chimaeron: ['twin', '#1a1224', '#6b2a52', '#ff9ad0'],
  nefarian: ['wing', '#120808', '#6b1212', '#ff6a3a'],
  conclave: ['wind', '#12304f', '#6fb3d8', '#ffffff'],
  alakir: ['crack', '#0f2a55', '#5fa6e0', '#fff6a8'],
  halfus: ['fang', '#1a1020', '#4a2a6b', '#d9a6ff'],
  valiona: ['twin', '#120c2a', '#3a2a8a', '#9ad0ff'],
  'ascendant-council': ['ring', '#1e1020', '#7a2a2a', '#ffd0a0'],
  sinestra: ['wing', '#14081c', '#5a1a7a', '#ff9ae0'],
  chogall: ['eye', '#150a20', '#5a1a6b', '#ff7ad0'],
  bethtilac: ['web', '#1c0f0a', '#5a2a1a', '#f0c8a0'],
  rhyolith: ['peak', '#1a0a06', '#8a3a10', '#ffb066'],
  alysrazor: ['wing', '#2a0a04', '#c4560c', '#ffe08a'],
  shannox: ['fang', '#1a1008', '#6b3a14', '#ffd9a0'],
  baleroc: ['blade', '#180806', '#8a1c0a', '#ff9a5a'],
  staghelm: ['orb', '#0f2012', '#2a6b2a', '#ffb347'],
  ragnaros: ['flame', '#2a0804', '#d4430c', '#ffd27a'],
  morchok: ['peak', '#1a1a1e', '#5a5a66', '#d0d0e0'],
  zonozz: ['eye', '#0e0a1a', '#3a1a5a', '#b080ff'],
  yorsahj: ['orb', '#0a1a1a', '#1a5a5a', '#80ffe0'],
  hagara: ['crystal', '#0a1a30', '#2a6aa8', '#d0f0ff'],
  ultraxion: ['hourglass', '#18102a', '#6a4aa0', '#ffe08a'],
  blackhorn: ['blade', '#14161a', '#4a4030', '#e0c890'],
  deathwing: ['crack', '#0a0608', '#5a1018', '#ff4a3a'],
}

export function BossEmblem({ id }: { id: string }) {
  const [glyph, from, to, ink] = LOOK[id] ?? (['orb', '#14141a', '#3a3a48', '#d0d0e0'] as [Glyph, string, string, string])
  return (
    <svg className="bossEmblem" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`be-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={from} />
          <stop offset="1" stopColor={to} />
        </linearGradient>
        <radialGradient id={`bg-${id}`} cx=".5" cy=".45" r=".6">
          <stop offset="0" stopColor={ink} stopOpacity=".28" />
          <stop offset="1" stopColor={ink} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#be-${id})`} />
      <rect width="100" height="100" fill={`url(#bg-${id})`} />
      <g transform="translate(14 14) scale(.72)" fill={ink} stroke={ink} strokeLinecap="round">
        {GLYPHS[glyph]}
      </g>
    </svg>
  )
}
