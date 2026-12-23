#!/usr/bin/env node
/**
 * A fingerprint of the engine sources the offline build is made from.
 *
 * `apps/client/src/engine/generated/engine.js` is a committed build artifact: the
 * canonical rules compiled to JavaScript so a phone can play a case with no host.
 * A stale copy would mean the offline game enforcing yesterday's rules while the
 * LAN host enforces today's — the exact duplication the architecture exists to
 * prevent.
 *
 * This fingerprint is the cheap, toolchain-free way to notice: hash the sorted
 * relative paths and bytes of every source that goes into the build. It is
 * recorded in `ENGINE_BUILD.md` by `scripts/build-local-engine.sh` and compared
 * by `scripts/check-local-engine.mjs`. No JDK, no Kotlin, no Gradle.
 */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE_ROOTS = ['packages/engine-core/src/commonMain', 'packages/engine-core/src/jsMain']

function walk(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

export function engineSourceFingerprint() {
  const files = SOURCE_ROOTS.flatMap((root) => walk(join(ROOT, root)))
    .filter((file) => file.endsWith('.kt'))
    .map((file) => relative(ROOT, file))
    .sort()
  const hash = createHash('sha256')
  for (const file of files) {
    hash.update(file)
    hash.update('\0')
    hash.update(readFileSync(join(ROOT, file)))
    hash.update('\0')
  }
  return { fingerprint: hash.digest('hex'), files: files.length }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.stdout.write(engineSourceFingerprint().fingerprint)
}
