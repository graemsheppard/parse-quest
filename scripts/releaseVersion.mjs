// Keeps release tags and package.json versions in step.
//   node scripts/releaseVersion.mjs check v0.3.0   fails unless the tag is v<version> and all package.json files carry that version
//   node scripts/releaseVersion.mjs tag            tags HEAD as v<version> (locally; pushing is left to you)
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = join(fileURLToPath(import.meta.url), '..', '..')
const FILES = ['package.json', 'apps/client/package.json', 'apps/server/package.json', 'apps/desktop/package.json', 'packages/shared/package.json']

const versions = FILES.map((file) => ({ file, version: JSON.parse(readFileSync(join(root, file), 'utf8')).version }))
const fail = (message) => {
  console.error(message)
  process.exit(1)
}

const differing = versions.filter((v) => v.version !== versions[0].version)
if (differing.length) fail(`The package.json versions differ:\n${versions.map((v) => `  ${v.file}: ${v.version}`).join('\n')}`)
const version = versions[0].version
if (!/^\d+\.\d+\.\d+$/.test(version)) fail(`"${version}" is not a MAJOR.MINOR.PATCH version`)

const [command, tag] = process.argv.slice(2)

if (command === 'check') {
  if (!tag) fail('Usage: releaseVersion.mjs check <tag>')
  if (tag !== `v${version}`) fail(`The tag is ${tag} but the package.json version is ${version}, so it should be v${version}.`)
  console.log(`Tag ${tag} matches the package.json version ${version}`)
} else if (command === 'tag') {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  const name = `v${version}`
  if (git('status', '--porcelain')) fail('There are uncommitted changes: commit the version bump first.')
  if (git('tag', '--list', name)) fail(`The tag ${name} already exists.`)
  git('tag', '-a', name, '-m', `Parse Quest ${version}`)
  console.log(`Tagged HEAD as ${name}. Push it to start the release build:\n  git push origin ${name}`)
} else {
  fail('Usage: releaseVersion.mjs check <tag> | tag')
}
