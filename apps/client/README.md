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
src/transport/   MatchTransport seam; OnlineTransport (`/api/v1` + socket),
                 LocalHostTransport (pass-the-phone), InMemoryTransport (dev/test)
src/ui/          three screens and two components
src/styles/      noir design tokens carried over from V1
src/test/        language purity, screen rendering, no-rules guard
```

## Modes: Online, Local, Campaign

Home offers exactly three modes. **Online** is internet multiplayer through the
backend in `backend/server` (`/api/v1`): create a room, browse public rooms, or
join with a Room ID, using the saved profile identity automatically — no name,
avatar, server address, or IP is ever asked for (set `VITE_ONLINE_API` to point
at a deployed backend; unset defaults to loopback for local development).
**Local** is the same-device pass-the-phone game, fully offline. **Campaign**
is a Coming Soon placeholder with no gameplay yet. LAN/Wi-Fi/hotspot
multiplayer was retired; there is no manual-IP or gateway join flow.

## Deliberately absent

Routing, a UI framework, and fake match data. Online play uses the backend's
HTTP + socket transport (`/api/v1/ws`); Local play runs the engine on-device.

Design decisions and the remaining localisation debt are recorded in
`docs/architecture/decisions/ADR-0008-react-client-foundation.md`.
