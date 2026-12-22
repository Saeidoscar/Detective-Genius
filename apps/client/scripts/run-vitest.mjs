import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const args = process.argv.slice(2)
const env = { ...process.env }
const major = Number.parseInt(process.versions.node.split('.')[0], 10)

if (major >= 22) {
  const storageFile = join(tmpdir(), 'dg-vitest-localstorage')
  const existing = env.NODE_OPTIONS?.trim() ?? ''
  env.NODE_OPTIONS = [existing, `--localstorage-file=${storageFile}`].filter(Boolean).join(' ')
}

const result = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', ...args], {
  env,
  stdio: 'inherit',
})

if (result.error) {
  console.error(result.error)
  process.exit(1)
}

process.exit(result.status ?? 1)
