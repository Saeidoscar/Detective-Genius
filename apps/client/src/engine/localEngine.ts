import type { LocalTable, Rulebook } from './generated/engine.js'

/**
 * Loading the canonical engine into the browser.
 *
 * `packages/engine-core` is the only implementation of the rules in this
 * project. For the LAN game it runs on a JVM host; for pass-the-phone it is
 * compiled to JavaScript and runs inside the app. Both use the same sources, so
 * "offline" cannot drift into a second rule set.
 *
 * The import is dynamic on purpose: the compiled engine is a few hundred
 * kilobytes, and a guest who only ever joins a room over the LAN should not
 * download it. Vite puts it in its own chunk, fetched the first time somebody
 * deals a local case — and the budget check in `scripts/check-budget.mjs` keeps
 * that chunk honest.
 *
 * A failed load is reported, not swallowed: the setup screen says the engine
 * could not start rather than opening a table that cannot deal a case.
 */
export type LocalEngineModule = {
  readonly LocalTable: new (pin: string, hostId: string, seed: number) => LocalTable
  /** The rules as data: the numbers the rules screen prints, never derived here. */
  readonly Rulebook: new () => Rulebook
}

let pending: Promise<LocalEngineModule> | null = null

export function loadLocalEngine(): Promise<LocalEngineModule> {
  pending ??= import('./generated/engine.js').then((module) => ({
    LocalTable: module.LocalTable,
    Rulebook: module.Rulebook,
  }))
  return pending
}

/** Test seam: forget the module so a suite can re-load it in isolation. */
export function resetLocalEngineCache(): void {
  pending = null
}
