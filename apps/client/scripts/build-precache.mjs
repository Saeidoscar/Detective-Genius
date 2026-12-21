#!/usr/bin/env node
/**
 * Writes dist/precache-manifest.json: the exact list of files the service worker
 * should cache on install.
 *
 * Generated rather than hand-written because the asset filenames contain content
 * hashes — a hand-maintained list would silently go stale on the first deploy and
 * the "offline" build would open to a blank screen.
 */
import { readdirSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = join(fileURLToPath(new URL('..', import.meta.url)), 'dist')

/** Files that should never be precached. */
const EXCLUDE = [
  /\.map$/, // source maps are for debugging, not for players
  /^precache-manifest\.json$/, // the list cannot list itself
  /^sw\.js$/, // the worker is fetched by the browser on its own terms
]

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name)
    return entry.isDirectory() ? walk(full) : [full]
  })
}

const files = walk(dist)
  .map((full) => '/' + relative(dist, full).split(sep).join('/'))
  .filter((url) => !EXCLUDE.some((pattern) => pattern.test(url.slice(1))))
  .sort()

writeFileSync(join(dist, 'precache-manifest.json'), JSON.stringify(files, null, 2) + '\n')
console.log(`precache manifest: ${files.length} file(s)`)
for (const file of files) console.log(`  ${file}`)
