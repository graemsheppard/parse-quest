// yarn package: builds the page, bundles the server and wraps both in an installer (apps/desktop/release).
// Pass --dir for an unpacked app folder only (quicker, for trying it out).
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const desktop = join(fileURLToPath(import.meta.url), '..', '..')
const root = join(desktop, '..', '..')
const dirOnly = process.argv.includes('--dir')

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' })
  if (result.status !== 0) process.exit(result.status ?? 1)
}

run('yarn', ['workspace', '@parse-quest/client', 'build'], root)
const targets = dirOnly ? ['--dir'] : process.platform === 'win32' ? ['--win'] : process.platform === 'darwin' ? ['--mac'] : ['--linux']
run('npx', ['electron-builder', ...targets, '--publish', 'never'], desktop)
