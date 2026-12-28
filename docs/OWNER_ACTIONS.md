# What is left, and who can do it

Written 2026-12-17, after the session that closed thirteen register items. This is
the answer to "fix what you can, guide me through the rest".

**40 issues are open.** They split cleanly:

- **Part A — only you can do these** (14 items). They need a phone in your hand,
  a Play Console account, a signing secret, or a decision that costs money or
  time. Every one has an exact command or console path below.
- **Part B — engineering that is mine** (~15 register items). Sequenced, with the
  acceptance check for each. Say the batch number and it gets built.
- **Part C — housekeeping** (trackers, the closure mechanism, how to hand work
  back).

Anything not listed is a tracker issue (#30–#34 phase plans, #92 the index).

---

## Part D — gameplay decisions waiting on you

The gameplay upgrade (guess economy, handwriting clues, evidence escrow) has its own
decision list, because each answer changes what players see rather than what ships:

- `docs/gameplay/GAMEPLAY_UPGRADE_IMPACT.md` — the audit, what shipped, what did not, and
  the impact map for the two features that are blocked.
- `docs/gameplay/OPEN_RULE_DECISIONS.md` — **ORD-03** (the balance change: one tolerated
  mistake more than the old flat rule, at every table above four), ORD-04…ORD-07 (boundaries
  and preserved penalties), **ORD-11** (the forfeiture rule cannot fire), **ORD-08** and
  **ORD-09** (the font pool and the escrow semantics that block §2 and §3), ORD-10 (frozen V1
  copy still states the old arithmetic).

One word per item is enough; ORD-03 is the only one that changes a match already in flight.

---

## Part A — owner actions, in the order that matters

### A1. Play target API 36 — you cannot publish *anything* until this is done `blocker`

Android requires new apps **and updates** to target API 36 since **2026-08-31**;
the extension window closed **2026-11-01**. Both apps in this repository target
**34**:

- V1 `com.detectivegenius` 1.0.1 — `app/build.gradle.kts:15`
- V2 `com.detectivegenius.online` 2.0.0 — `apps/client/android/variables.gradle:4`

Consequence, stated plainly: if you submit an update today, the Play Console
rejects it. Nothing else in this document matters for publishing until this
moves.

What it takes (not a one-line edit — that is why it is here and not in a commit):

1. `compileSdkVersion`/`targetSdkVersion` 34 → 36 in the V2 shell, which needs
   the Capacitor 6 Android template's AGP bumped (AGP 8.2 does not accept
   compileSdk 36; you need 8.9+), and `capacitor-android` kept compatible.
2. The same bump for V1 — which means touching the frozen product. V1's build
   here does not use Gradle (it is `build-apk.sh` + `aapt2`), so its manifest's
   `targetSdk` is a one-line change, but the *behaviour* change (scoped storage,
   foreground service rules, exact alarms, WebView cleartext policy) is untested
   on a device.
3. An Android 15/16 device in hand, because API 36 changes what the WebView
   bridge and the LAN sockets are allowed to do.

Verify after the bump:

```bash
# V2 shell artifact from the "Android shell (Capacitor)" CI job
aapt2 dump badging app-release.apk | grep -E "package:|targetSdkVersion"
# expect targetSdkVersion:'36'
adb shell dumpsys package com.detectivegenius.online | grep -i targetSdk
```

**Decision to make:** do you intend to publish *V1* again, or is V1 finished and
only V2 will ship? If V1 is finished, its targetSdk matters only for the pipeline
that already published it, and the work halves. Tell me which, and I will prepare
the V2 bump as a branch for you to build; I cannot verify it without a device.

### A2. V1's signing key is public — rotation has a deadline `blocker`

Register item SEC-01, decision **D-2**. The keystore is in the index and its
password is in `build-apk.sh`. Anyone who has ever cloned this repository can
sign an APK that Android accepts as an update to the shipped app. The register
waives it to **2027-01-31**; that waiver is a date, not a fix.

You cannot "just re-key" a published app: the update must be signed with the same
app-signing key unless Play App Signing holds it. The path is:

1. Play Console → your app → **Setup → App integrity → Play App Signing**.
   Enrol if you have not. From then on Google holds the app-signing key and CI
   holds only an upload key, which *can* be reset.
2. **Request an upload key reset** (App integrity → *Upload key certificate* →
   *Request upload key reset*). This is the step that neutralises the leaked
   keystore: the old key stops being accepted for uploads.
3. Follow `docs/RELEASE.md` §1–§3 to generate the new upload key and set the five
   `DG_UPLOAD_*` secrets.
4. Tell users nothing: their installed app keeps verifying against Google's
   app-signing certificate, not against the leaked key.

Full reasoning and the alternative (revoke-and-republish under a new package id,
which loses your installs): `docs/security/KEY_ROTATION.md`.

### A3. V2 has never produced a signed release `high`

The mechanism is proven — `release.yml` plus a dry-run job that signs with a
throwaway key on every PR touching the shell — but no key exists, so the workflow
correctly refuses to publish. This is `docs/RELEASE.md` §1–§5, in short:

```bash
# 1. Offline, on a machine you trust. Never in the repo.
keytool -genkeypair -v -keystore dg-upload-v2.jks \
  -alias dg-upload-v2 -keyalg RSA -keysize 4096 -validity 10000 \
  -dname "CN=Detective Genius, O=Detective Genius, C=FI"

# 2. The digest CI will compare against (lowercase, no colons)
keytool -list -v -keystore dg-upload-v2.jks -alias dg-upload-v2 | grep SHA256

# 3. Secrets (repository → Settings → Secrets → Actions)
gh secret set DG_UPLOAD_STORE_BASE64   < <(base64 -w0 dg-upload-v2.jks)
gh secret set DG_UPLOAD_STORE_PASSWORD
gh secret set DG_UPLOAD_KEY_ALIAS      --body dg-upload-v2
gh secret set DG_UPLOAD_KEY_PASSWORD
gh secret set DG_UPLOAD_CERT_SHA256

# 4. Tag = versionName in apps/client/android/app/build.gradle (2.0.0)
git tag -a v2.0.0 -m "Detective Genius 2.0.0" && git push origin v2.0.0
```

Do this **after** A1, or the signed artifact will be rejected by Play anyway.

### A4. One device session closes three claims `blocker`

Register items **V-2** (the shell has never run on a device), **M5-1** and
**PAR-1** (0 of 26 parity rows played). One ~90-minute session with two phones
moves all three. The procedure is [`docs/qa/PARITY_RUNBOOK.md`](qa/PARITY_RUNBOOK.md);
do not improvise it, the point is that each row has a recorded pass condition.

Setup on WSL (Windows + Ubuntu), the parts that actually bite:

```bash
# 1. Get USB into WSL (Windows PowerShell, admin):
winget install --interactive --exact dorssel.usbipd-win
usbipd list                       # find your phone's BUSID
usbipd bind --busid 2-1           # once, admin
usbipd attach --wsl --busid 2-1   # after every replug

# 2. In WSL:
adb devices                       # must show your phone as "device", not "unauthorized"
sudo apt-get install -y adb       # if adb is missing

# 3. Install both apps side by side (they have different package ids on purpose)
adb install -r release/DetectiveGenius-release.apk                       # V1 1.0.1
adb install -r shell-apk-<sha>.apk                                       # V2, from CI artifacts

# 4. Confirm they did not replace each other
adb shell pm list packages | grep detectivegenius
#   package:com.detectivegenius
#   package:com.detectivegenius.online
```

Alternative when USB handoff is being difficult: enable wireless debugging on the
phone and `adb pair <ip>:<port>` then `adb connect <ip>:<port>` — this is usually
faster than usbipd.

Record results as you go, one command per row:

```bash
node scripts/record-parity-run.mjs --row INSTALL-1 --result pass --notes "two icons, both launched"
```

Capture two extra pieces of evidence while you are there, because they close
other items:

```bash
# V-6: what a 20-minute session costs the battery
adb shell dumpsys batterystats --reset
# ... play a full 8-player match for 20 minutes ...
adb shell dumpsys batterystats | grep -A3 "com.detectivegenius"

# A1: what the installed app actually targets
adb shell dumpsys package com.detectivegenius | grep -i targetSdk
```

### A5. Decisions only you can take

| # | Decision | Recommended answer | What it changes |
|---|---|---|---|
| **D-3** (#53, #56) | iOS: build it, or drop it from the V2 promise? | ✅ **Answered 2026-12-17: dropped.** [ADR-0011](architecture/decisions/ADR-0011-ios-and-desktop-scope.md) | V-3 and PLAT-1 are parked as "not planned for 2.0". The client stays platform-neutral, so this costs nothing if you revisit it. |
| **D-5** (#54) | Is Persian really the default for a device whose browser says English? | ✅ **Answered 2026-12-17: kept Persian-first.** Recorded in ADR-0011 §4 | No code change; the behaviour was already implemented and tested. It is no longer an open question. |
| **D-6** (#102) | May M8 step 4 delete `app/`'s WebView UI? | No — not while the parity gate is red | The retirement script prints the deletion list; it must not run until PAR-1 is 21/21. |
| #51 follow-up | i18next has a **moderate** advisory (`< 26.3.4`, deepExtend DoS); the fix is a 23 → 27 major bump | Take it, in its own PR, with the client suite as the check | I can do the bump; it is a breaking major and needs your go-ahead because it touches the shipped client's runtime dependency. Nothing else in the shipped tree is flagged. |

### A6. What I could not verify, and what that costs

Stated so nobody assumes otherwise:

- **No device, no emulator, no adb in this environment.** V-2, PAR-1, TEST-2,
  the battery half of V-6, and every "it works on a phone" claim are yours.
- **No Play Console, no signing key.** A1–A3.
- **The GitHub token here can create issues but not edit, comment on or close
  them** (HTTP 403). That is why closures go through a workflow (Part C), and why
  labels are applied by Actions rather than by hand.
- **No Mac.** iOS is unverifiable here in principle, not just in practice.

---

## Part B — engineering that is mine, in the order I would do it

Each batch is one or two sessions and ends with an evidence line like the ones
in `docs/KNOWN_ISSUES.md`. Say "do B1" (or any batch) and it starts.

### B1 — Make a real match renderable (highest value) · **in progress**

**Done 2026-12-17 (first slice):** the server now has a guest view — a host can
publish the projection guests are allowed to see (`POST /api/sync/public`), and
after that no guest-facing endpoint can reach the private state, proven by a test
whose private state contains `jokerPlayerId`. Conditional polling (`ETag`/`304`)
shipped with it, so an unchanged board costs a header instead of ~9 KB. Wire
contract: `docs/architecture/API_CONTRACTS.md` §0.1–§0.2.
**Not done:** V1 does not publish a projection (it is frozen), so the leak lives
on in V1 rooms until retirement; the V2 host that publishes one is the next step,
together with ENG-3/ENG-4.
- **ENG-3** (#62): authoritative elimination and timer fields in the host state,
  so the table can show a countdown and a dead player without the client
  computing either.
- **HOST-01** (#98): stop broadcasting `jokerPlayerId` to every guest — the host
  state is currently one string for everybody, so the Joker's identity leaks to
  everyone who polls. Needs a per-recipient view or a redacted broadcast.
- **ENG-4** (#63): finish the phase contract by observing the host emit
  `investigation`/`answering`/`finished` (needs B1's fields to exist).
- **Done when:** a V2 host publishes a projection that omits the Joker id until
  the match is finished, the table renders an eliminated player and a countdown
  that came from the host, and no `Math.ceil` appears anywhere in the client.

### B2 — Pass-the-phone and the core loop
- **CLI-6** (#70), **CLI-3** (#67): load the Wasm engine in the client, then build
  question authoring → answering → handoff gate → mystery board → package viewer →
  secret accusation → will → victory. Twelve of the fifteen missing screens.
- **Done when:** one phone, three players, a full match to a winner, driven by the
  canonical engine, with every screen bilingual and the language purity test
  extended to each new screen.

### B3 — Client hardening and the remaining client items
- **CLI-1** (#65) routing (before deep links exist), **CLI-9** (#73) remainder
  (contrast + focus order, needs a screenshot pass), **TEST-1** (#84) an end-to-end
  flow test once B2 exists, **TEST-6** (#89) visual/RTL regression via Playwright
  screenshots of every screen in both languages.
- **CLI-8** (#72): keep the budget honest as screens land — the numbers are in the
  register, the Wasm module is the risk.

### B4 — Only if you want web multiplayer
- **V-4** (#57) needs a relay backend that does not exist, and **#30** (WebSocket
  server + room lifecycle) is a project, not a task. The web build deliberately
  has no multiplayer today (ADR-0009). Recommend: not before B1 and B2 are green.

### B5 — Small, cheap, do them anytime
- **CLI-5** (#69) remove/rename `InMemoryTransport` usage notes; **V-6** (#59)
  `ETag`/`304` on `/api/poll` — the measured model says this takes a full table
  from 252 MB/hour to under 5, and it is safe for V1 (it ignores an `ETag`).

---

## Part C — how work gets handed back

### Closing issues

The token in this environment cannot close issues, so closures are applied by a
workflow when `main` changes:

1. `docs/qa/issue-closures.tsv` — one line per issue: `number<TAB>register-id<TAB>evidence`.
2. On merge to `main`, `Triage` runs `.github/scripts/close-issues.sh`, closes
   each one with a comment pointing at the register entry, and skips ones already
   closed.
3. The register entry is marked `✅ CLOSED (date)` with the command that proves it,
   in the same commit.

This session added thirteen entries to that file (SEC-04, ENG-2, CLI-2, CLI-4,
CLI-7, CLI-10, I18N-1, I18N-3, I18N-4, REPO-3, REPO-5, TEST-5, PLAT-2). They close
when this merges; if the workflow cannot run, close them by hand from that list.

### Handing me a task

The useful form is one line: `do B1`, `bump i18next`, `A1: V1 is finished, prep
the V2 targetSdk bump`. Vague is fine too — the register is the index, and the
acceptance check for each item is written down.

### Handing me evidence

When you run a device session, paste back:

- the `record-parity-run.mjs` lines (or just the resulting
  `docs/qa/parity-evidence/` files),
- `adb shell dumpsys package … | grep -i targetSdk` for both apps,
- the battery line from A4.

These are the only things that can turn a red claim green; nothing else in this
repository can stand in for them.
