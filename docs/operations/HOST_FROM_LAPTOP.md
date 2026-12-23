# Install it, and host a game

Two things, in the order that gets you playing fastest:

1. [Get the APK on a phone](#1-get-the-apk-on-a-phone) — that is the release.
2. [Host from the phone](#2-host-from-the-phone-recommended-the-full-game) — the
   supported way to play with friends tonight.
3. [Host from the laptop](#3-host-from-the-laptop-what-works-and-what-does-not) —
   possible today, with limits that are measured below, not guessed.

---

## 1. Get the APK on a phone

**Download (3.2 MB):**
<https://raw.githubusercontent.com/Saeidoscar/Detective-Genius/main/release/DetectiveGenius-release.apk>

| | |
| --- | --- |
| Version | 1.0.1 (`versionCode` 2) — the shipped V1 app, the only one that can host and play a full match |
| Package | `com.detectivegenius` |
| Size | 3,369,389 bytes |
| SHA-256 | `43eac3f001c1dd445c1104a369c7e161013b06ba83ebff19138d740c5c4d0519` |
| Signing certificate (SHA-256) | `33:FD:75:5A:92:2D:AD:2E:26:F3:1A:4F:56:10:D1:D8:53:A0:55:45:50:F4:7E:4F:EC:92:40:DD:9F:2D:6B:F6` |
| Runs on | Android 8.0 (API 26) and newer, including Android 15/16 |
| Languages | Persian (default, RTL) and English |

Verified here with `keytool -printcert -jarfile release/DetectiveGenius-release.apk`:
the v1 JAR signature parses, the certificate is valid to 2054, and the digest is
the one above. Android 8+ installs v1-signed APKs.

### Install

**From the phone** (simplest): download the file on the phone, tap it in
Files/Downloads, allow *Install unknown apps* for the app doing the installing,
tap **Install**. Play Protect may say "unrecognised app developer" — that is what
sideloading looks like; choose *Install anyway*.

**From a computer with USB debugging:**

```bash
curl -LO https://raw.githubusercontent.com/Saeidoscar/Detective-Genius/main/release/DetectiveGenius-release.apk
sha256sum DetectiveGenius-release.apk      # must match 43eac3f0… above
adb install -r DetectiveGenius-release.apk
adb shell pm list packages | grep detectivegenius   # package:com.detectivegenius
```

Notes that matter:

- **Do not expect to update it from Play.** The signing key that produced this
  APK is committed to the repository (SEC-01, waived to 2027-01-31), and the app
  targets API 34, which Play no longer accepts for updates. Installing it by hand
  is fine; publishing an update from this repository is not (see
  [`docs/OWNER_ACTIONS.md`](../OWNER_ACTIONS.md) A1–A2).
- **The V2 preview is a different app** (`com.detectivegenius.online`), so it
  installs *alongside* this one instead of replacing it. It renders the whole game loop and
  **cannot host by itself** — host from a laptop (§3) and join from the phones. Its APK is built by CI
  (`shell-apk-<sha>` artifact under *Actions → CI → Android shell (Capacitor)*,
  kept 7 days). Install it only if you want to see the new client.

---

## 2. Host from the phone (recommended: the full game)

This is what the APK is for: one phone is the host and the authority, everyone
else joins over Wi-Fi or a hotspot.

1. **Same network.** Put every phone on the same Wi-Fi, or turn on one phone's
   hotspot and join the others to it. Turn **VPNs off** — a VPN routes traffic
   away from the LAN and the room becomes unreachable.
2. **Host.** On the host phone open the app and tap
   **«ساخت اتاق پرونده (میزبانی)»** / *Host a Fresh Case*.
3. **Read the address.** The lobby shows a network card with the host's IP and
   port (usually `192.168.x.x:8080`, or `192.168.43.1:8080` on an Android
   hotspot) and a room id (`DG-xxxx`). Guests need **both**.
4. **Guests install the same APK** and open
   **«پیوستن به پرونده»** / *Join room*.
5. **Type the host's address** into the IP field (`192.168.1.5:8080`), the room
   id into the PIN field, and connect. If the room has a password, enter it.
6. **Play.** Guests appear in the host's lobby as they join. Pass-the-phone
   (offline, one device) is also available from the home screen.

If a guest cannot connect, the app has a built-in troubleshooting page
(**راهنمای اتصال و رفع خطای هاتاسپات** / *Hotspot & Connection Troubleshooting*);
the usual causes are listed in [§4](#4-troubleshooting).

---

## 3. Host from the laptop (a V2 room, with the real engine)

**A laptop can now host a full V2 match.** `scripts/run-v2-host.sh` starts the same
authoritative host the tests drive — `DetectiveHostServer` (rules), `HostHttpGateway`
(per-player projections) and `EmbeddedHttpServer` (sockets) — and prints the address
and pin your phones need.

```bash
cd ~/Detective-Genius
./scripts/run-v2-host.sh --pin DG-1234
# ==> compiling the host (first run takes ~30 s)
# Detective Genius host
#   join address : 192.168.1.20
#   port         : 8099
#   room pin     : DG-1234
# DG_HOST_READY pin=DG-1234 port=8099 ip=192.168.1.20
```

On each phone: install the V2 test APK (release page, `v2.0.0-test.*`), enter the
address and the pin, and join. The laptop's own player joins like anyone else —
open the same address from the laptop with a browser? No: the V2 **web build**
cannot reach a plain-HTTP host (ADR-0009), so the laptop is the host and the phones
are the players.

What this gives you today:

| Flow | Works from a laptop-hosted room |
| --- | --- |
| Join, lobby, ready, start | ✅ |
| Three sealed questions each | ✅ validated by the engine |
| Anonymous answering | ✅ dealt by the engine |
| The case board, four mysteries, guesses | ✅ the host decides right/wrong |
| Joker accusation, elimination, wills | ✅ engine rules, 45 s will window |
| Public and private chat | ✅ host-delivered, private only to its recipient |
| Victory and the Joker reveal | ✅ |

Measured on 2026-12-17 in this repository: the shipped client transport
(`apps/client/src/transport/hostApi.ts`) joined a `HostMain` process, took four
seats through questions, answers, the board, a guess verdict and a private chat —
`apps/client/src/test/live-host-integration.test.ts`, run with
`DG_HOST_URL=http://127.0.0.1:8099 DG_HOST_PIN=DG-1234 npx vitest run src/test/live-host`.

Both machines must be on the same Wi-Fi (or the phone's hotspot), and the laptop
must allow inbound TCP on the port it printed. On WSL2, forward the port first —
the same `netsh` recipe as before, with your port instead of 3000:

```powershell
wsl hostname -I          # e.g. 172.28.145.33 — take the FIRST address
netsh interface portproxy add v4tov4 listenaddress=0.0.0.0 listenport=8099 `
      connectaddress=172.28.145.33 connectport=8099
New-NetFirewallRule -DisplayName "Detective Genius 8099" -Direction Inbound `
  -Protocol TCP -LocalPort 8099 -Action Allow -Profile Private -RemoteAddress LocalSubnet
```

### 3.1 Limits, stated plainly

- **The host does not survive a reboot of whoever started it.** Ctrl-C ends the room;
  the match is in memory only.
- **The V1 preview server (`web-preview/server.js`, port 3000) is not this.** It is a
  state relay with no rules, it drops guest questions and answers, and it is
  scheduled for deletion at M8. Use `run-v2-host.sh` for V2 clients.
- **A phone still cannot host** (`#125`): the client speaks the wire, the laptop runs
  the engine. Hosting from the phone needs a foreground service inside the APK.

---

## 4. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| Phone cannot reach `laptop:3000` | WSL NAT, or Windows Firewall | Redo §3.2; confirm the profile is **Private**; make sure the port proxy uses WSL's **current** IP |
| Works on the laptop, not on the phone | Phones on a different network (mobile data, guest Wi-Fi) | Same SSID/hotspot; disable mobile data on the guest if the phone prefers it |
| Guest Wi-Fi connects but nothing is reachable | Client isolation / AP isolation on guest and public Wi-Fi | Use a phone hotspot instead; most routers' guest networks block peer-to-peer traffic |
| Everything worked, then stopped after a reboot | `wsl --shutdown` changed WSL's IP; the port proxy still points at the old one | Re-run step 2 with the new `wsl hostname -I` |
| Native server binds but a second host cannot start | Port 8080 in use; `EmbeddedHttpServer` tries 8081/8888/9090 and finally an ephemeral port | Read the port shown in the lobby card; guards must use that one |
| VPN on | Traffic is routed away from the LAN | Turn the VPN off for the session |
| "Room not found" / stuck on connecting | Wrong room id (`DG-xxxx`), not the IP's | The room id is on the host's lobby card; it is not the password |

---

## 5. What is coming

The remaining gap is **hosting from the phone** (`#125`): a foreground service that
starts the same `DetectiveHostServer` inside the APK, so a match needs no laptop at
all. Everything the laptop host does today will move into the app unchanged —
the client, the wire and the rules are already the same code.

Until then: **the phone is the host.** That is not a limitation of the network,
it is where the authoritative server lives in the shipped version.
