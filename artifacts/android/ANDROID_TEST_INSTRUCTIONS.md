# Detective Genius V2 — install and test the build on an Android phone

This file ships beside every CI build. The APK it describes is **built and
statically verified by CI**, not by a phone: nobody has run this build on a real
device yet, and the parity matrix still says 0 of 26 rows played. Please treat it
as a test build and report what you see.

**What is new in this build:** the pass-the-phone mode now plays a whole case on
one phone with no host and no network — the canonical engine (the same Kotlin
source the online host runs) is compiled into the app. That is the check worth
doing first; everything else on this device already existed.

---

## 1. Get the build

1. Open this repository on GitHub → **Actions** → the newest green run of **CI**.
2. Scroll to the job **`Android shell (Capacitor)`** → **Artifacts**.
3. Download **`DetectiveGenius-V2-test-<commit>`** (30 days) and unzip it. You get:
   - `DetectiveGenius-V2-test.apk`
   - `DetectiveGenius-V2-test.apk.sha256`
   - this file

Check the download before installing:

```bash
sha256sum -c DetectiveGenius-V2-test.apk.sha256
# Windows PowerShell:
#   Get-FileHash .\DetectiveGenius-V2-test.apk -Algorithm SHA256
```

## 2. Install

**Over USB (adb), the reliable way:**

```bash
adb devices                      # the phone must appear as "device", not "unauthorized"
adb install -r DetectiveGenius-V2-test.apk
adb shell monkey -p com.detectivegenius.online 1     # launch it
```

If Android refuses with `INSTALL_FAILED_UPDATE_INCOMPATIBLE`, an older V2 debug
build signed with a different key is installed. Remove **only V2** — V1 is a
different package and is not touched:

```bash
adb uninstall com.detectivegenius.online        # deletes V2's local data only
adb install DetectiveGenius-V2-test.apk
```

**Without a cable:** copy the APK to the phone (download, USB, Drive), open it
in **Files → Downloads**, and allow installation from that app when Android asks.

- Package: `com.detectivegenius.online` — **installs beside V1** (`com.detectivegenius`).
- V1 1.0.1 remains the build you should use for a real match today.

## 3. What to check, in order

| # | Check | What "good" looks like |
|---|---|---|
| 1 | Cold launch | Opens without an error dialog; the noir home screen renders |
| 2 | Language switch | English ⇄ Persian flips the whole screen, RTL aligns right, no mixed script |
| 3 | Layout | Nothing clipped in portrait; keyboard does not cover the input |
| 4 | Back button | Android back returns from lobby/table to home, and exits from home |
| 5 | Offline | Airplane mode, then launch: an offline banner appears, nothing hangs |
| 6 | **Local play: deal a case** | Home → *Local play* → *Play on this phone*. Four call-signs → *Deal the case*. The screen becomes a cover naming the first detective, not a board with a sheet over it |
| 7 | **Local play: questions** | Tap *I am …* → three question fields. Write three, submit. The cover returns naming the **next** person, and nothing typed by the first is visible |
| 8 | **Local play: answers** | Each person answers three questions they did not write; after the last, the cover opens onto the investigation |
| 9 | **Local play: investigation** | Round, timer, remaining mistakes, the dealt package, the four mysteries. A wrong deduction is charged by the host; the bar at the bottom says who is holding the phone and passes it on |
| 10 | **Local play: ending** | Solve four mysteries as one detective → verdict screen with the Joker revealed. Or accuse the Joker and watch the Golden Envelope rule |
| 11 | **Local play: no network** | The whole of rows 6–10 in airplane mode. Nothing may hang or ask for a server |
| 12 | LAN join (optional) | With a **V2 laptop host** (`./scripts/run-v2-host.sh --pin DG-1234`): type `ip:8099`, pin, call-sign → lobby appears |
| 13 | Process death | Swipe the app away, relaunch: the hub returns cleanly (a *live* LAN room still cannot be resumed — RESUME-1) |

Rows 6–11 need **no** host, no Wi-Fi and no second device: that is the point of
this build. Row 12 needs a computer on the same network running the V2 host. V2
**cannot host from the phone** yet (no native host service in the shell), so
"Host a room" is disabled and says why; it must not appear to work.

## 4. Capture evidence

```bash
adb logcat -c
adb logcat | grep -iE 'detective|capacitor|chromium|AndroidRuntime|FATAL EXCEPTION'
# Windows PowerShell:
#   adb logcat | Select-String -Pattern 'detective|capacitor|chromium|AndroidRuntime|FATAL'
```

For a bug report please include: phone model, Android version, the commit SHA in
the artifact name, which row above failed, and the logcat excerpt. A screenshot
beats a description for layout and RTL problems.

## 5. What this build is not

- It is **not** a release: debug key, no signing secrets, never published.
- It is **not** a V1 replacement: 0 of 26 parity rows have been played on a device.
- It **has** a complete offline game loop (pass-the-phone, every rule), and a LAN
  client; it does **not** host from the phone, and the campaign has no engine in
  either version. See `docs/qa/ANDROID_TEST_RELEASE_AUDIT.md` for exactly what is
  real and what is not.
