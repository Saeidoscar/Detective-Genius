# ADR-0008: React client foundation — corpus, language policy, and the no-rules guard

**Status:** Accepted (M3, 2026-12-19)
**Constrained by:** decision D-1 (KMP → Wasm), the standing rule that neither language may ever be mixed.

---

## Context

V1's entire UI is a 10,678-line `index.html` with a global-mutable state machine and the game rules re-implemented in JavaScript. M3 begins the replacement: a React + TypeScript client with **no** game logic, rendering whatever the host sends.

Four questions had to be settled to build even three screens.

## Decisions

### 1. The translation corpus is extracted, not rewritten

`apps/client/src/i18n/locales/{fa,en}.json` are generated from the `const i18n = {...}` literal in V1's `index.html`:

```
fa: 524 keys   en: 524 keys   parity: 524/524, 0 one-sided keys
```

1,048 translated strings represent real work and real product decisions. Retyping them would have introduced errors for no gain, and the parity check proves nothing was lost in transit. M3 added 15 `v2_*` keys to both languages (539 each) for strings V1 never needed.

### 2. Persian-first, and **no fallback language**

```ts
lng: resolveInitialLanguage(stored, navigator.language)   // stored → 'en*' browser → 'fa'
fallbackLng: false
```

Decision **D-5, resolved as Persian-first** (the V2 plan's recommendation): the product is Persian by origin, so `fa` is the default rather than the fallback. A stored choice wins; a clearly English browser gets English.

`fallbackLng: false` is the load-bearing part. Falling back is *how mixed-language screens happen*: a missing key quietly renders the other language and nobody notices until a user does. With fallbacks disabled a missing key is loud, and two tests enforce the result.

### 3. Endonyms are the only sanctioned exception

Language pickers must name each language in its own script — a Persian speaker should not have to find "Persian" written in Latin. So `فارسی` appears in English mode and `English` in Persian mode, declared explicitly in an allowlist rather than excused by a loose regex.

Everything else is asserted strictly, per screen, in both directions.

### 4. Design tokens as CSS variables, not Tailwind

The plan said "Tailwind tokens from the noir CSS". Implemented as CSS custom properties carried over verbatim from V1's `dg/tokens.css` (same palette, same type stack, same names).

Same outcome — one place where a colour is defined — with one fewer build-time dependency while the component set is three screens. Revisit when components multiply past a dozen; this is a styling choice, not an architectural one.

### 5. The client cannot contain rules, and that is tested

`src/test/no-rules.test.ts` scans every non-test source file for rule shapes: `maxMistakes`, `allowedWrongGuesses`, `jokerTarget`, `eligibleElimination`, `* 0.25`, `Math.ceil(`, `(N+3)/4`. Verified to fail when a rule is deliberately introduced into `state/session.ts`.

This is the mechanical answer to V1's central defect: the same rules existed twice, in the Kotlin engine and inside `index.html`, and stayed in agreement only by luck. Discipline would not have saved it; a failing test will.

### 6. The live transport throws instead of pretending

`WebSocketTransport.connect()` raises "not implemented yet (M4)". There is no fake opponent, no simulated timer, no placeholder match. The project rules forbid mock game data in production paths, and a convincing fake would hide exactly the integration risk M4 exists to measure.

`InMemoryTransport` — which replays recorded views — lives beside it for tests and development only.

## Consequences

**Good**

- 539/539 key parity, verified by test rather than by hope.
- 12 tests covering language purity in both directions on all three screens, snapshot-driven rendering, and the rules guard. All pass; each guard was checked to fail when broken.
- 95.5 KB gzipped against a 150 KB budget that CI enforces.
- Strict TypeScript (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) from the first commit, not retrofitted.

**Costly / to watch**

- **Legacy corpus debt: 29 Persian strings still contain Latin tokens.** Categories: technical terms that are standard in Persian UI (`IP`, `JSON`, `VPN`, `UDP`), product/data values (`DG-4829`, `DET-XXXX`, `Poco M5s`), the endonyms (`English`), and — the ones that actually matter — **rule formulas left in user-facing copy** (`ceil(N/2)`, `G = ceil(0.25 × N)` in five onboarding/help strings). One genuine mixed label, `host_room_id_label` ("شناسه پرونده (Room ID):"), was found by the new test and fixed. The rest are not rendered by M3's screens; they must be triaged before those screens ship, not after.
- The whole corpus is bundled (both languages). At 95 KB gzipped this is acceptable; if the budget tightens, lazy-load the inactive locale rather than dropping translations.
- No routing library: screen state is a small Zustand enum. Fine at three screens, will need revisiting when deep links and back-button behaviour matter (M5/M6).

## Alternatives rejected

| Alternative | Why not |
|---|---|
| Retranslate the corpus | 1,048 strings already reviewed by the owner; retyping risks silent regressions. |
| `fallbackLng: 'en'` | This is precisely how mixed-language UI appears. |
| Tailwind | Extra dependency for three screens; CSS variables give the same single source of palette truth. |
| Silencing the rules test with an allowlist | The point is that the guard cannot be waived quietly. |
| A fake WebSocket for the demo | Would violate the no-mock-data rule and hide real integration cost. |
