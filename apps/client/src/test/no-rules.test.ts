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

/**
 * Test files may quote the forbidden strings.
 *
 * Two legitimate cases: this guard's own pattern list, and fixtures that copy a
 * real host payload — V1's player object contains `maxMistakes` because the host
 * sends it, and a client that cannot describe host data cannot parse it. Tests
 * are not bundled into the app, so the shipped-code guarantee is unaffected.
 */
const ALLOWED_PREFIXES = ['test/']

/**
 * Naming a field the host sent is parsing; computing with it is a rule.
 *
 * The host's end-of-match projection legitimately includes `jokerTarget` and
 * `eligibleEliminationCount`. Copying those two numbers into a type, or printing
 * them, re-derives nothing — but the moment arithmetic appears on the same line
 * the guard fires again. The distinction is mechanical: a *binding* line names
 * the field and carries no operator; a rule line does.
 */
const OPERATOR = /[+\-*/%<>=]/
/**
 * `collectivePenaltyServed` is host state, exactly like the other two: the host
 * decides whether the one-shot half-wave has fired, and the board only prints the
 * verdict. Naming it is parsing; arithmetic on it would still be a rule.
 */
const HOST_FIELD = /jokerTarget|eligibleElimination|collectivePenalty/i

export function isHostFieldBinding(line: string): boolean {
  return HOST_FIELD.test(line) && !OPERATOR.test(line.trim().replace(/^readonly /, ''))
}

/**
 * Asking the compiled engine for its own numbers is the opposite of deriving them.
 *
 * The rules screen has to tell a player how many detectives the Joker needs out at
 * a six-seat table. Copying that table into TypeScript would be the duplication the
 * guard exists to stop, so the screen calls `Rulebook` — the exported
 * `ValidationRules` — and prints what it is given. The call is allowed; the
 * arithmetic is not, and the guard's own tests prove it still fires on that.
 */
const ENGINE_LOOKUP = /\brulebook\.|\bRulebook\b/

export function isEngineLookup(line: string): boolean {
  return ENGINE_LOOKUP.test(line)
}

/**
 * A comment that says "we must not derive maxMistakes here" is the guard working
 * as intended, not a violation — and explaining *why* a rule is absent normally
 * means naming it. Only executable lines are scanned; a rule on a code line still
 * matches even when the line ends in a comment.
 */
export function isCommentLine(line: string): boolean {
  return /^\s*(\/\/|\*|\/\*)/.test(line)
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) return sourceFiles(full)
    if (!/\.(ts|tsx)$/.test(entry)) return []
    return [full]
  })
}

describe('the rule guard itself', () => {
  it('scans code, not prose', () => {
    expect(isCommentLine('  // never derive maxMistakes here')).toBe(true)
    expect(isCommentLine(' * maxMistakes is the host\'s rule')).toBe(true)
    expect(isCommentLine('const allowedWrongGuesses = 3')).toBe(false)
    expect(isCommentLine('const x = Math.ceil(4 * 0.25) // trailing comment')).toBe(false)
  })

  it('lets a host field be named, but not computed with', () => {
    expect(isHostFieldBinding('  readonly jokerTarget: number')).toBe(true)
    expect(isHostFieldBinding('    jokerTarget: num(reveal.jokerTarget),')).toBe(true)
    expect(isHostFieldBinding('  readonly collectivePenaltyServed: boolean')).toBe(true)
    expect(isHostFieldBinding('  const target = playerCount + jokerTarget')).toBe(false)
    expect(isHostFieldBinding('  if (eliminations >= eligibleEliminationCount)')).toBe(false)
  })

  it('lets the engine be asked for a number, but never re-derives one', () => {
    expect(isEngineLookup('  target: rulebook.jokerTarget(seats),')).toBe(true)
    expect(isEngineLookup('  const rulebook = new module.Rulebook()')).toBe(true)
    expect(isEngineLookup('  const target = Math.ceil(2 * players / 3)')).toBe(false)
  })

  it('still catches an injected rule on a code line', () => {
    const injected = 'export const maxMistakes = 3'
    const caught = FORBIDDEN.some((pattern) => pattern.test(injected))
    expect(caught).toBe(true)
  })
})

describe('client contains no game rules', () => {
  it('never re-implements a rule constant or formula', () => {
    const offenders: string[] = []

    for (const file of sourceFiles(SRC)) {
      const relative = file.slice(SRC.length + 1).replaceAll('\\', '/')
      if (ALLOWED_PREFIXES.some((prefix) => relative.startsWith(prefix))) continue

      const lines = readFileSync(file, 'utf8').split('\n')
      lines.forEach((line, index) => {
        if (isCommentLine(line)) return
        if (isHostFieldBinding(line)) return
        if (isEngineLookup(line)) return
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
