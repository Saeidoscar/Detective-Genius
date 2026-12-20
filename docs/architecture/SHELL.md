# The native shell (M5)

The Capacitor wrapper around `apps/client`. It exists because of
[ADR-0009](decisions/ADR-0009-lan-join-is-native-first.md): a browser cannot reach
a plain-HTTP LAN host, so the one thing the web build cannot do is the thing the
product most needs. Native HTTP is not subject to mixed-content or
Private-Network-Access rules.

| | |
|---|---|
| Package | **`com.detectivegenius.online`** — never `com.detectivegenius` |
| Launcher label | `Detective Genius V2` / `کارآگاه نابغه ۲` — distinct so both apps are identifiable on one home screen |
| Web root | `apps/client/dist`, produced by `npm run build:shell` (`VITE_LAN_JOIN=true`) |
| Config | `apps/client/capacitor.config.ts` |
| Native project | `apps/client/android/` (committed; build outputs ignored) |

## Three decisions that are not defaults

### 1. The WebView origin is `http`, not `https`

Capacitor 6 defaults `androidScheme` to `https`, which makes the WebView origin
`https://localhost`. The app's core request — `http://192.168.x.x:8099` — would
then be **mixed content inside the WebView**, and Capacitor's answer to that
(`allowMixedContent: true`) relaxes the rule for every request in the app.

Instead the origin is `http://localhost`. No mismatch, no relaxed WebView.
`http://localhost` is still a *secure context* per spec, so secure-context APIs
keep working. `allowMixedContent` stays `false`.

### 2. Cleartext is granted by a network security config, and it explains itself

Android has blocked cleartext by default since API 28 (`targetSdk 34` here). The
grant lives in `android/app/src/main/res/xml/network_security_config.xml`, **not**
in a `usesCleartextTraffic` manifest flag — one place, with the justification
written in the file. Android's config cannot express "private ranges only"
(`domain-config` takes hostnames; the host address is discovered at runtime), so
a blanket permit is the only mechanism. Mitigations, in the order they matter:

1. The app makes no other cleartext request: everything else is bundled assets.
2. When an online backend exists, its domain gets an explicit
   `cleartextTrafficPermitted="false"` entry, pinning HTTPS for the internet and
   keeping cleartext confined to LAN hosts.
3. The policy is asserted by `npm run check:shell`, so it cannot drift silently.

This is a deliberate, documented risk — not an oversight.

### 3. Signing comes from the environment, never the repository

SEC-01 is that V1 committed its keystore and hardcoded the password. V2 does not.
`android/app/build.gradle` reads `DG_UPLOAD_STORE_FILE`,
`DG_UPLOAD_STORE_PASSWORD`, `DG_UPLOAD_KEY_ALIAS`, `DG_UPLOAD_KEY_PASSWORD`; if
they are absent the release build is simply unsigned. No fallback key, no literal.
`check:shell` fails if any keystore appears in the tree.

`android:allowBackup="false"` is also deliberate: V2 is a different app with
different data, and the plan forbids migrating V1 storage. Backup is one more way
two apps' data could end up entangled.

## The LAN transport

`HttpPollTransport` (M4) speaks the host's real endpoints. `joinLanRoom()` in
`src/state/lanJoin.ts` is what the shell shares with the web build — except the
web build never renders the entry point.

`normaliseHostAddress()` accepts what people type (`192.168.1.5`,
`192.168.1.5:8099`, `http://192.168.1.5:8099/`) and defaults the port to `8099`.
It rejects rather than guesses: `999.1.1.1` is a typo, not a hostname.

## What CI proves, and what it does not

`npm run check:shell` (9 invariants) + the `shell` CI job, which assembles a real
debug APK and reads the package name out of the artifact with `aapt`.

| Claim | How it is verified |
|---|---|
| Package is `com.detectivegenius.online` | `aapt dump badging` on the built APK, in CI |
| It cannot collide with V1 | the same check fails on `com.detectivegenius`; the invariant script is negative-tested |
| Cleartext policy is present and documented | `check:shell` |
| No signing material committed | `check:shell` |
| The web build hides LAN join; the shell build shows it | vitest, both directions (`vi.stubEnv`) |
| It compiles and packages | CI `shell` job |

**Not verified, and must not be claimed:**

- That both APKs install side by side on a real device.
- That V1 data survives installing and uninstalling V2.
- That native HTTP actually reaches a host phone on a real Wi-Fi network.

Those need a device. They are the M5 gate's remaining items and are listed as open
in [`../KNOWN_ISSUES.md`](../KNOWN_ISSUES.md) (M5-1).
