#!/usr/bin/env node
/**
 * Is the committed offline engine built from the engine sources in this tree?
 *
 * The pass-the-phone mode runs `packages/engine-core` compiled to JavaScript, and
 * that build is committed (see apps/client/src/engine/generated/ENGINE_BUILD.md)
 * so the client can be built without a JVM. The cost of committing a build output
 * is exactly one risk: sources change, nobody rebuilds, and the offline game keeps
 * playing last week's rules. This gate closes it.
 *
 * On failure the message names the fix, because "stale artifact" is only useful if
 * the reader knows the one command that resolves it.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { engineSourceFingerprint } from './local-engine-fingerprint.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const ARTIFACT = 'apps/client/src/engine/generated/engine.js'
const RECORD = 'apps/client/src/engine/generated/ENGINE_BUILD.md'

let record
try {
  record = readFileSync(join(ROOT, RECORD), 'utf8')
} catch {
  console.error(`FAIL: ${RECORD} is missing. Run ./scripts/build-local-engine.sh`)
  process.exit(1)
}

let artifact
try {
  artifact = readFileSync(join(ROOT, ARTIFACT), 'utf8')
} catch {
  console.error(`FAIL: ${ARTIFACT} is missing. Run ./scripts/build-local-engine.sh`)
  process.exit(1)
}

const errors = []

if (!artifact.includes('LocalTable as LocalTable')) {
  errors.push(`${ARTIFACT} does not export LocalTable — it is not a usable build`)
}

const recorded = /\|\s*Sources\s*\|\s*`([0-9a-f]{64})`\s*\|/.exec(record)?.[1] ?? null
const actual = engineSourceFingerprint()

if (recorded === null) {
  errors.push(`${RECORD} records no source fingerprint`)
} else if (recorded !== actual.fingerprint) {
  errors.push(
    `the engine sources changed since ${ARTIFACT} was built\n` +
      `      recorded: ${recorded}\n` +
      `      sources:  ${actual.fingerprint} (${actual.files} files)`,
  )
}

if (errors.length > 0) {
  for (const message of errors) console.error(`FAIL: ${message}`)
  console.error('\n      Run ./scripts/build-local-engine.sh and commit the result.')
  process.exit(1)
}

console.log(
  `PASS: the offline engine matches ${actual.files} engine sources (${actual.fingerprint.slice(0, 12)}…).`,
)
