# Detective Genius V2 — install and test the build on an Android phone

This file ships beside every CI build. The APK it describes is **built and
statically verified by CI**, not by a phone: nobody has run this build on a real
device yet, and the parity matrix still says 0 of 21 rows played. Please treat it
as a test build and report what you see.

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
| 6 | Join by IP | With a **V1 host** on the same Wi-Fi: type `ip:port` + room code → lobby appears |
| 7 | Lobby roster | Players joining on V1 appear in V2's lobby, readiness included |
| 8 | Reconnect | Leave the app in the background 1 minute, come back: state returns |
| 9 | Process death | Swipe the app away, relaunch: it offers the resume path, not a blank table |

Rows 6–7 need a real V1 host on the same network. V2 **cannot host** yet: there is
no native host service in the shell, so the "Host a room" path is unavailable by
design and must not appear to work.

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
- It is **not** a V1 replacement: 0 of 21 parity rows have been played on a device.
- It has **no host** and **no in-app game loop** yet — see
  `docs/qa/ANDROID_TEST_RELEASE_AUDIT.md` for exactly what is real and what is not.
