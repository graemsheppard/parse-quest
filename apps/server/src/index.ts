import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import express from 'express'
import { RoomManager } from './game/roomManager'
import { createApiRouter } from './http/apiRouter'
import { errorHandler } from './http/errorHandler'
import { attachSocketServer } from './ws/socketServer'

const PORT = Number(process.env.PORT ?? 3001)

const rooms = new RoomManager()

const app = express()
// the player's whole profile rides along with each request, so allow for a big stash
app.use(express.json({ limit: '8mb' }))
app.use('/api', createApiRouter(rooms))

// In a container the built client sits next to the server, so one address serves the page, the API and the socket.
const CLIENT_DIST = process.env.CLIENT_DIST
if (CLIENT_DIST && existsSync(CLIENT_DIST)) {
  app.use('/assets', express.static(join(CLIENT_DIST, 'assets'), { immutable: true, maxAge: '1y' }))
  app.use(express.static(CLIENT_DIST))
  app.get(/^(?!\/(api|ws)(\/|$)).*/, (_req, res) => res.sendFile(join(CLIENT_DIST, 'index.html')))
}

app.use(errorHandler)

const server = createServer(app)
attachSocketServer(server, rooms)

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
})
