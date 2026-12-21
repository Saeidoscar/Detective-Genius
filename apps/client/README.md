# Detective Genius — V2 client

React 18 + TypeScript (strict) + Vite + Zustand + i18next.

```bash
npm ci
npm run dev        # http://localhost:5173
npm test           # 12 tests: language purity, screens, no-rules guard
npm run build      # typecheck + production bundle
node scripts/check-budget.mjs
```

## The two rules this app enforces on itself

**No game rules live here.** The canonical rules are compiled from
`packages/engine-core`. This client renders what the host sends and never derives
a threshold, a score or an elimination. `src/test/no-rules.test.ts` scans the
source and fails the build if rule-shaped logic appears.

**Neither language is ever mixed.** `fallbackLng` is disabled, so a missing key
is loud instead of silently rendering the other language. `src/test/language.test.tsx`
asserts, per screen and in both directions, that the rendered output is entirely
one language. The only sanctioned exception is the language picker, which shows
each language in its own script.

## Where this sits

This client implements **3 of the 15 screens V1 ships**, and it is graded against V1 in
[`docs/qa/PARITY_MATRIX.md`](../../docs/qa/PARITY_MATRIX.md): 0 parity rows, 2 verified in
CI, 6 partial, 13 missing at the time of writing. `node scripts/check-parity.mjs` at the
repository root is the command that answers "does V2 do what V1 does?".

## Layout

```
src/i18n/        extracted V1 corpus (539 keys x 2) + language policy
src/state/       Zustand session state (screen, room, last host snapshot)
src/transport/   MatchTransport seam; HttpPollTransport (the real host protocol),
                 InMemoryTransport (dev/test)
src/ui/          three screens and two components
src/styles/      noir design tokens carried over from V1
src/test/        language purity, screen rendering, no-rules guard
```

## LAN join is native-only (ADR-0009)

The M4 prototype proved an HTTPS page cannot reach a plain-HTTP LAN host — the
browser blocks it as mixed content. So `HttpPollTransport` exists and is tested,
but the web build hides the join affordance entirely (`LAN_JOIN_ENABLED`,
`VITE_LAN_JOIN`). The Capacitor shell sets that flag; the web app never does.

## Deliberately absent

Routing, a UI framework, fake match data, and a WebSocket transport (the host
speaks HTTP polling; a WS server was never needed — see ADR-0009).

Design decisions and the remaining localisation debt are recorded in
`docs/architecture/decisions/ADR-0008-react-client-foundation.md`.
