import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * The architectural rule of the project, enforced mechanically:
 *
 *   No game rules may live in the client.
 *
 * V1 shipped the same rules twice — once in the Kotlin engine, once inside a
 * 10,678-line index.html — and they only stayed in agreement by luck. V2 makes
 * the duplication structurally impossible: the rules are compiled from
 * `packages/engine-core`, and this test fails if rule-shaped logic appears here.
 */

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..')

/** Rule constants and formulas that must never be re-derived in the client. */
const FORBIDDEN = [
  /maxMistakes/i,
  /allowedWrongGuesses/i,
  /jokerTarget/i,
  /eligibleElimination/i,
  /collectivePenalty/i,
  /\*\s*0\.25/, // the V2 proportional allowance formula
  /Math\.ceil\(/, // elimination thresholds are powers of 3/4
  /\/\s*4\s*\)/, // (N + 3) / 4
]

/** Test files may quote the forbidden strings (this one does). */
const ALLOWED_FILES = ['test/no-rules.test.ts']

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) return sourceFiles(full)
    if (!/\.(ts|tsx)$/.test(entry)) return []
    return [full]
  })
}

describe('client contains no game rules', () => {
  it('never re-implements a rule constant or formula', () => {
    const offenders: string[] = []

    for (const file of sourceFiles(SRC)) {
      const relative = file.slice(SRC.length + 1).replaceAll('\\', '/')
      if (ALLOWED_FILES.some((allowed) => relative.endsWith(allowed))) continue

      const lines = readFileSync(file, 'utf8').split('\n')
      lines.forEach((line, index) => {
        for (const pattern of FORBIDDEN) {
          if (pattern.test(line)) {
            offenders.push(`${relative}:${index + 1} matches ${pattern} -> ${line.trim()}`)
          }
        }
      })
    }

    expect(offenders, `rule logic found in the client:\n${offenders.join('\n')}`).toEqual([])
  })
})
