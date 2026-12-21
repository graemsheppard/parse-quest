import { useState } from 'react'

interface Props {
  label: string
  /** Shown in a tooltip while hovering (or focusing) the note. */
  text: string
}

/** A small "(i)" note: the explanation appears in a tooltip on hover instead of taking up space. */
export function InfoNote({ label, text }: Props) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const show = (el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    setPos({ x: Math.max(8, r.left - 326), y: r.top })
  }
  return (
    <div className="infoNote" tabIndex={0} onMouseEnter={(e) => show(e.currentTarget)} onMouseLeave={() => setPos(null)} onFocus={(e) => show(e.currentTarget)} onBlur={() => setPos(null)}>
      <span className="infoIcon" aria-hidden>
        i
      </span>
      <span>{label}</span>
      {pos && (
        <div className="tooltip infoTooltip" style={{ left: pos.x, top: pos.y }}>
          <p>{text}</p>
        </div>
      )}
    </div>
  )
}
