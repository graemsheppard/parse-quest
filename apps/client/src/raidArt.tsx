import { useState } from 'react'

/** Original illustrations for each raid panel: simple layered scenes drawn in SVG. */
const scenes: Record<string, JSX.Element> = {
  'blackwing-descent': (
    <>
      <defs>
        <linearGradient id="bwdSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a0d0a" />
          <stop offset="1" stopColor="#6b2208" />
        </linearGradient>
        <radialGradient id="bwdGlow" cx=".5" cy="1" r=".7">
          <stop offset="0" stopColor="#ff8a1f" stopOpacity=".85" />
          <stop offset="1" stopColor="#ff4a00" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="400" height="220" fill="url(#bwdSky)" />
      <rect width="400" height="220" fill="url(#bwdGlow)" />
      <path d="M0 150 L50 95 L85 130 L140 70 L190 125 L240 85 L300 135 L350 90 L400 140 V220 H0Z" fill="#120806" />
      <path d="M0 185 L70 150 L130 178 L210 140 L290 175 L360 148 L400 170 V220 H0Z" fill="#060302" />
      <path d="M200 108 C170 80 160 50 180 28 C186 48 196 58 206 48 C214 62 232 66 244 56 C232 86 224 100 200 108Z" fill="#26110c" stroke="#ff7a1a" strokeWidth="1.5" opacity=".9" />
      <circle cx="193" cy="52" r="2.5" fill="#ffcf5a" />
    </>
  ),
  'throne-of-the-four-winds': (
    <>
      <defs>
        <linearGradient id="tfwSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1f5fa8" />
          <stop offset="1" stopColor="#bfe6f5" />
        </linearGradient>
      </defs>
      <rect width="400" height="220" fill="url(#tfwSky)" />
      <g fill="#fff" opacity=".75">
        <ellipse cx="70" cy="170" rx="90" ry="22" />
        <ellipse cx="330" cy="185" rx="100" ry="26" />
        <ellipse cx="220" cy="200" rx="120" ry="24" />
      </g>
      <path d="M110 138 H290 L270 158 H130Z" fill="#6a7787" />
      <path d="M130 138 V104 H150 V86 H168 V104 H232 V86 H250 V104 H270 V138Z" fill="#8795a6" />
      <path d="M185 104 V74 H215 V104Z" fill="#a4b2c2" />
      <g fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity=".9">
        <path d="M20 40 C80 20 110 60 170 38" />
        <path d="M240 56 C300 30 340 78 390 44" />
        <path d="M40 80 C90 66 120 96 160 84" />
      </g>
    </>
  ),
  'bastion-of-twilight': (
    <>
      <defs>
        <linearGradient id="botSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a0f3a" />
          <stop offset="1" stopColor="#7a3c8c" />
        </linearGradient>
      </defs>
      <rect width="400" height="220" fill="url(#botSky)" />
      <circle cx="300" cy="60" r="26" fill="#f4d9ff" opacity=".9" />
      <circle cx="310" cy="54" r="24" fill="#2a1750" />
      <g fill="#0e0820">
        <path d="M0 170 L60 140 L110 165 L170 125 L230 160 L300 130 L360 158 L400 140 V220 H0Z" />
        <path d="M168 152 V62 L178 30 L188 62 V152Z" />
        <path d="M205 152 V84 L214 58 L223 84 V152Z" />
        <path d="M140 158 V96 L148 74 L156 96 V158Z" />
      </g>
      <g fill="#c084ff">
        <circle cx="178" cy="78" r="2.4" />
        <circle cx="214" cy="100" r="2" />
        <circle cx="148" cy="108" r="2" />
      </g>
    </>
  ),
  firelands: (
    <>
      <defs>
        <linearGradient id="flSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3b0a05" />
          <stop offset="1" stopColor="#d4430c" />
        </linearGradient>
      </defs>
      <rect width="400" height="220" fill="url(#flSky)" />
      <path d="M0 160 L80 120 L150 150 L220 100 L290 145 L400 110 V220 H0Z" fill="#240805" />
      <path d="M0 200 Q100 170 200 195 T400 185 V220 H0Z" fill="#ff7a1a" />
      <circle cx="205" cy="92" r="30" fill="#ffb347" opacity=".85" />
    </>
  ),
  'dragon-soul': (
    <>
      <defs>
        <linearGradient id="dsSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0c2a30" />
          <stop offset="1" stopColor="#8a6a2a" />
        </linearGradient>
      </defs>
      <rect width="400" height="220" fill="url(#dsSky)" />
      <circle cx="200" cy="100" r="54" fill="none" stroke="#f0c35a" strokeWidth="3" opacity=".8" />
      <circle cx="200" cy="100" r="34" fill="none" stroke="#5fd0c8" strokeWidth="2" opacity=".8" />
      <path d="M0 170 L90 140 L160 160 L240 130 L320 158 L400 138 V220 H0Z" fill="#0a1a1c" />
    </>
  ),
}

/** Image file for a raid in public/raids, named after the raid in camelCase (blackwingDescent.jpg, ...). */
const WEBP_RAIDS = new Set(['bastionOfTwilight', 'firelands'])
const artFile = (id: string) => {
  const name = id.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())
  return `/raids/${name}.${WEBP_RAIDS.has(name) ? 'webp' : 'jpg'}`
}

/** Uses a picture from public/raids when there is one, and the drawn scene otherwise. */
export function RaidArt({ id }: { id: string }) {
  const [hasImage, setHasImage] = useState(true)
  return (
    <>
      <svg className="raidArt" viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {scenes[id]}
      </svg>
      {hasImage && <img className="raidArt raidPhoto" src={artFile(id)} alt="" draggable={false} onError={() => setHasImage(false)} />}
    </>
  )
}
