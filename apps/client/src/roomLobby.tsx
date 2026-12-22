import { useState } from 'react'
import type { CharacterDto, RoomDto } from '@parse-quest/shared'
import { FightSelect } from './fightSelect'
import { averageItemLevel } from './format'
import { PageHeader } from './pageHeader'
import { RaidSelect } from './raidSelect'
import { bossName, raidOfBoss } from './raids'

interface Props {
  room: RoomDto
  me: CharacterDto
  error: string | null
  onView: (id: string, name: string) => void
  onSelectBoss: (bossId: string) => void
  /** Back to the waiting card when a boss is already locked in. */
  onCancel?: () => void
  onLeave: () => void
}

/** The room before a boss is locked in: who is here, and the host picking a raid and boss on the usual pages. */
export function RoomLobby({ room, me, error, onView, onSelectBoss, onCancel, onLeave }: Props) {
  const isHost = room.hostId === me.id
  const [raid, setRaid] = useState<string | null>(null)
  const humans = room.members.filter((m) => m.kind === 'human').length

  const header = isHost
    ? raid
      ? { title: ['Choose your', 'boss'] as [string, string], lede: 'Picking a boss locks it in for everyone in the room.' }
      : { title: ['Choose your', 'raid'] as [string, string], lede: 'Wait for your players to join, then pick the raid. Every player needs it unlocked.' }
    : { title: ['Waiting for', 'the host'] as [string, string], lede: 'The host picks the raid and boss once everyone has joined.' }

  return (
    <main className="content lobbyPage">
      <PageHeader kicker={`Room ${room.code}`} title={header.title} lede={header.lede} onBack={raid ? () => setRaid(null) : onCancel ?? onLeave} />
      <section className="panel wide prepPanel lobbyRoom">
        <div className="lobbyTop">
          <div className="lobbyCode">
            <small>Room code</small>
            <b>{room.code}</b>
            <button onClick={() => void navigator.clipboard?.writeText(room.code)}>Copy</button>
          </div>
          <div className="lobbyRules">
            <span className={room.rules.sameGear ? 'on' : ''}>{room.rules.sameGear ? 'Same gear for all' : 'Own gear'}</span>
            <span className={room.rules.sameTalents ? 'on' : ''}>{room.rules.sameTalents ? 'Same talents for all' : 'Own talents'}</span>
          </div>
          {room.bossId && (
            <span className="lobbyBoss">
              Locked in: <b>{bossName(room.bossId)}</b> · {raidOfBoss(room.bossId)?.name}
            </span>
          )}
          <button className="lobbyLeave" onClick={onLeave}>
            Leave room
          </button>
        </div>
        <ul className="lobbyMembers">
          {room.members.map((m) => (
            <li key={m.id}>
              <span className="lobbyMemberName">
                {m.name}
                {m.id === me.id && <em> (you)</em>}
              </span>
              <span className="lobbyMemberTag">{m.kind === 'bot' ? 'Bot' : m.id === room.hostId ? 'Host' : ''}</span>
              <button onClick={() => onView(m.id, m.name)}>View gear</button>
            </li>
          ))}
        </ul>
        {(room.rules.sameGear || room.rules.sameTalents) && !isHost && (
          <p className="muted">You fight with the host's {[room.rules.sameGear && 'gear', room.rules.sameTalents && 'talents'].filter(Boolean).join(' and ')}.</p>
        )}
        {error && <p className="error">{error}</p>}
        {isHost && humans < 2 && !raid && <p className="muted">Share the code with your friends. You can pick a boss now or when they have joined.</p>}
      </section>
      {isHost && !raid && <RaidSelect cleared={me.cleared} onSelect={setRaid} />}
      {isHost && raid && <FightSelect raidId={raid} equippedIlvl={averageItemLevel(me)} wowClass={me.class} onSelect={(boss) => { setRaid(null); onSelectBoss(boss) }} />}
    </main>
  )
}
