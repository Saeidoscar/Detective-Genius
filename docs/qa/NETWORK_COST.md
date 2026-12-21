# Poll cost — measured bytes, unmeasured battery

**Register item V-6.** Written 2026-12-17. The register said the cost of the LAN
poll was "unquantified". Half of it is now quantified, and the half that is not
is named.

Reproduce:

```bash
node scripts/measure-poll-cost.mjs          # table below
node scripts/measure-poll-cost.mjs --json   # the same numbers, machine-readable
```

The script builds a state object with the same fields the host actually sends —
copied from `initialGameState` in `app/src/main/assets/www/index.html` — with
realistic Persian text in the question/answer slots (the expensive part of a
mid-round payload is text, not player objects).

---

## Result

Every guest polls `GET /api/poll?playerId=…` once a second, and the host's
response carries the **whole state** each time. Host responses are sent with
`Connection: close`, so every poll is also a new TCP connection.

| Phase | Players | State | Response (with headers) | Per guest / hour | Host total / hour |
| --- | --- | --- | --- | --- | --- |
| lobby | 2 | 782 B | 1,093 B | 3.8 MB | 8.2 MB |
| lobby | 4 | 1,121 B | 1,432 B | 5.0 MB | 21.0 MB |
| lobby | 6 | 1,460 B | 1,771 B | 6.2 MB | 38.5 MB |
| lobby | 8 | 1,799 B | 2,110 B | 7.4 MB | 60.6 MB |
| investigation | 2 | 2,565 B | 2,876 B | 10.1 MB | 20.4 MB |
| investigation | 4 | 4,635 B | 4,946 B | 17.4 MB | 69.2 MB |
| investigation | 6 | 6,705 B | 7,016 B | 24.7 MB | 146.5 MB |
| **investigation** | **8** | **8,775 B** | **9,086 B** | **31.9 MB** | **252.2 MB** |

At one poll every two seconds the worst case is 126 MB/hour; every three
seconds, 84 MB/hour.

## What this means

- **The host phone is the bottleneck.** It serves ~250 MB/hour through Wi-Fi at a
  full eight-player table mid-investigation, plus the per-poll TCP setup. A
  hotspot has to carry that for every guest.
- **The guest's own cost is not small either**: 32 MB/hour per guest, which is a
  real data-plan consideration if the "Wi-Fi" is a phone hotspot with mobile data
  behind it.
- **The payload is mostly redundant.** Between two polls in the same phase,
  nothing changes except `updatedAt` and, occasionally, a timer. Serving the
  same 8.8 KB to eight phones every second is the defect, not the interval.
- **A 2 s interval halves the cost and is invisible to players** in every phase
  except the lobby's "did my friend arrive" moment, where a second of delay is
  already imperceptible. The V2 client polls at 1 s
  (`HttpPollTransport`, `pollIntervalMs = 1000`).

## What to do about it (proposal, not done)

In order of leverage, cheapest first:

1. **`ETag` / `If-None-Match` on `/api/poll`.** The host already holds the state
   as one string; hashing it is free. An unchanged state answers `304 Not
   Modified` with no body — the whole 8.8 KB becomes ~150 bytes. This alone takes
   the worst case from ~252 MB/hour to under 5 MB/hour between changes.
2. **Poll at 2 s outside the lobby** and 1 s in it. One-line change in the
   client, halves everything that remains.
3. **Only if those are not enough:** a delta protocol (send changed fields). It
   is a wire change, needs `API_CONTRACTS.md`, and is not worth doing before 1
   and 2 are measured on a device.

Doing (1) or (2) requires touching `EmbeddedHttpServer`, which V1 also uses: an
`ETag` that V1 ignores is harmless (it still gets 200), so (1) is safe to add
without touching V1. It is not in this change set because it needs a device pass
to be worth claiming (V-2), and the register prefers a measured decision.

## What is still not measured

- **Battery.** Needs a real phone, a real table, and a one-hour session. No
  emulator can answer this.
- **Radio wake-ups.** Every poll currently wakes the radio and opens a TCP
  connection. `Connection: close` is the host's choice and may be the single
  biggest battery cost; measuring it means counting wake-ups with
  `adb shell dumpsys batterystats` on a device.
- **Hotspot throughput and latency** under eight guests, which is where a
  mid-range phone will show whether 1 Hz is sustainable at all.

These stay open in V-6. The numbers above are the input to that measurement, not
a substitute for it.
