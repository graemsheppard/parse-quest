import { useEffect, useState } from 'react'
import type { StashDto } from '@parse-quest/shared'
import { stashApi } from './api'
import { ItemIcon } from './itemUi'
import { EditablePanel } from './prepareScreen'

const bag = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6 8h12l1.5 12h-15L6 8z" />
    <path d="M9 8V6a3 3 0 016 0v2" />
  </svg>
)

/** Home-page summary of the stash; click anywhere to open it. */
export function StashPanel({ onOpen }: { onOpen: () => void }) {
  const [stash, setStash] = useState<StashDto | null>(null)
  useEffect(() => {
    stashApi.list().then(setStash).catch(() => undefined)
  }, [])
  const best = [...(stash?.items ?? [])].sort((a, b) => b.item.itemLevel - a.item.itemLevel).slice(0, 12)
  return (
    <EditablePanel label="Open stash" onEdit={onOpen} icon={bag} className="stashPanel">
      <div className="prepHead">
        <h2>Stash</h2>
        {stash && <span className="muted">{stash.items.length} items</span>}
      </div>
      <p className="muted">Every item you own, shared by all your characters and classes.</p>
      <div className="stashPreview">
        {best.map((s) => (
          <ItemIcon key={s.id} icon={s.item.icon} quality={s.item.quality} size={44} />
        ))}
      </div>
    </EditablePanel>
  )
}
