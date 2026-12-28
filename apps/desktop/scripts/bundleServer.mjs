// Bundles the game server (and the shared package) into one file the desktop app can load: build/server.cjs
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = join(fileURLToPath(import.meta.url), '..', '..', '..', '..')

await build({
  entryPoints: [join(root, 'apps', 'server', 'src', 'start.ts')],
  outfile: join(root, 'apps', 'desktop', 'build', 'server.cjs'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  minify: false,
  sourcemap: false,
  logLevel: 'info',
})
