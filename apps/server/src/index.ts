import { startServer } from './start'

const PORT = Number(process.env.PORT ?? 3001)

// In a container the built client sits next to the server, so one address serves the page, the API and the socket.
startServer({ port: PORT, clientDist: process.env.CLIENT_DIST }).then(
  () => console.log(`Server running on http://localhost:${PORT}`),
  (error) => {
    console.error(error)
    process.exit(1)
  },
)
