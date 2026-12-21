import type { Server } from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'
import { z } from 'zod'
import { ABILITY_IDS, type Profile, type ServerMessage } from '@parse-quest/shared'
import type { RoomManager } from '../game/roomManager'
import { HttpError } from '../http/httpError'

const clientMessage = z.discriminatedUnion('type', [
  z.object({ type: z.literal('cast'), abilityId: z.enum(ABILITY_IDS) }),
  z.object({ type: z.literal('start_fight') }),
  z.object({ type: z.literal('cancel_pull') }),
  z.object({ type: z.literal('select_boss'), bossId: z.string().min(1) }),
  z.object({
    type: z.literal('hello'),
    characterId: z.string(),
    profile: z.object({ characters: z.array(z.unknown()), stash: z.array(z.unknown()).nullable() }),
  }),
])

function send(socket: WebSocket, message: ServerMessage): void {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
}

export function attachSocketServer(server: Server, rooms: RoomManager): void {
  const wss = new WebSocketServer({ server, path: '/ws' })

  wss.on('connection', (socket, request) => {
    const params = new URL(request.url ?? '', 'http://localhost').searchParams
    const room = rooms.find(params.get('room') ?? '')
    if (!room) {
      socket.close(4404, 'Room not found')
      return
    }

    // the first message says who is joining and brings their saved progress (it lives in their browser)
    let characterId: string | null = null

    socket.on('message', (data) => {
      let parsed: ReturnType<typeof clientMessage.safeParse>
      try {
        parsed = clientMessage.safeParse(JSON.parse(data.toString()))
      } catch {
        send(socket, { type: 'error', code: 'bad_json', message: 'Message must be valid JSON' })
        return
      }
      if (!parsed.success) {
        send(socket, { type: 'error', code: 'bad_message', message: 'Unrecognised message' })
        return
      }

      try {
        const message = parsed.data
        if (message.type === 'hello') {
          if (characterId) return
          characterId = room.join(message.characterId, message.profile as Profile, socket).id
          return
        }
        if (!characterId) return
        if (message.type === 'cast') room.cast(characterId, message.abilityId)
        else if (message.type === 'cancel_pull') room.cancelPull(characterId)
        else if (message.type === 'select_boss') room.selectBoss(characterId, message.bossId)
        else room.start(characterId)
      } catch (error) {
        const text = error instanceof HttpError ? error.message : 'Request failed'
        if (!characterId) {
          socket.close(4409, text)
          return
        }
        send(socket, { type: 'error', code: 'rejected', message: text })
      }
    })

    socket.on('close', () => {
      if (characterId) room.removeHuman(characterId, socket)
    })
  })
}
