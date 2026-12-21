interface Props {
  kicker: string
  /** Plain first part and accent-coloured last part of the big title. */
  title: [string, string]
  lede?: string
  /** Shows a back arrow to the left of the title. */
  onBack?: () => void
}

/** Big condensed page title with a mono kicker above it, in the style of the reference handbook. */
export function PageHeader({ kicker, title, lede, onBack }: Props) {
  return (
    <header className="pageHeader">
      {onBack && (
        <button className="backButton" onClick={onBack} aria-label="Back" title="Back">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      )}
      <div className="kicker">{kicker}</div>
      <h1>
        {title[0]} <span>{title[1]}</span>
      </h1>
      {lede && <p className="lede">{lede}</p>}
    </header>
  )
}
