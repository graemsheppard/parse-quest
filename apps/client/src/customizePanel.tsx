interface Props {
  onCustomize: () => void
}

export function CustomizePanel({ onCustomize }: Props) {
  return (
    <section className="panel customize">
      <h2>Interface</h2>
      <p className="muted">Build layout templates: move and add action bars, set their keybinds and place the DPS meter. Each character then picks a template and fills it with spells.</p>
      <button onClick={onCustomize}>Edit layout templates</button>
    </section>
  )
}
