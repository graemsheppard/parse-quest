import { existsSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { join } from 'node:path'
import express from 'express'
import { RoomManager } from './game/roomManager'
import { createApiRouter } from './http/apiRouter'
import { errorHandler } from './http/errorHandler'
import { attachSocketServer } from './ws/socketServer'

export interface ServerOptions {
  port: number
  /** Address to listen on; leave out for every interface (the container), or '127.0.0.1' to keep it to this computer (the desktop app). */
  host?: string
  /** Folder with the built client, so one address serves the page, the API and the socket. */
  clientDist?: string
  /** The desktop app: no shared rooms. */
  soloOnly?: boolean
}

/** Start the game server: the page, the API and the live-fight socket. Rejects if the port is taken. */
export function startServer({ port, host, clientDist, soloOnly }: ServerOptions): Promise<{ server: Server; port: number }> {
  const rooms = new RoomManager()

  const app = express()
  // the player's whole profile rides along with each request, so allow for a big stash
  app.use(express.json({ limit: '8mb' }))
  app.use('/api', createApiRouter(rooms, { soloOnly }))

  if (clientDist && existsSync(clientDist)) {
    app.use('/assets', express.static(join(clientDist, 'assets'), { immutable: true, maxAge: '1y' }))
    app.use(express.static(clientDist))
    app.get(/^(?!\/(api|ws)(\/|$)).*/, (_req, res) => res.sendFile(join(clientDist, 'index.html')))
  }

  app.use(errorHandler)

  const server = createServer(app)
  attachSocketServer(server, rooms)

  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => {
      server.off('error', reject)
      resolve({ server, port })
    })
  })
}
