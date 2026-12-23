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
  installs *alongside* this one instead of replacing it. It now renders the whole game loop and
  **cannot host** — it can only join a V1 room. Its APK is built by CI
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

## 3. Host from the laptop (what works, and what does not)

Short version: **a laptop can host a room today, but not a whole game.** The
lobby, joining and chat work; guest questions and answers do not reach a
browser-based host. That is measured, not assumed — see the table below.

### 3.1 Start the host server

The repository ships a small Node server that serves the V1 UI and speaks the
room protocol (`web-preview/server.js`, port 3000):

```bash
cd ~/Detective-Genius          # wherever you cloned it
node web-preview/server.js
# Detective Genius Portrait Preview Server running on http://0.0.0.0:3000
```

Find the laptop's LAN address (PowerShell): `ipconfig | findstr /i "IPv4"` →
e.g. `192.168.1.20`.

Now — **on the laptop** — open `http://192.168.1.20:3000` (your own LAN address,
not `localhost`: the app writes the address it is loaded from into the room card,
and `localhost` would show a useless one). Create a room there
(**«ساخت پرونده جدید (میزبانی)»** / *Host a new case*). The lobby shows the room
id, and the network card shows the address the phones should type. Leave the
terminal running; it is the server.

### 3.2 Make the laptop reachable from the phones (WSL2)

WSL2 has its own NAT address that phones cannot route to, so forward the port
from Windows. **In PowerShell as Administrator:**

```powershell
# 1. WSL's current address (it changes after `wsl --shutdown`)
wsl hostname -I          # e.g. 172.28.145.33  -> take the FIRST address

# 2. Forward Windows:3000 to WSL:3000
netsh interface portproxy add v4tov4 listenaddress=0.0.0.0 listenport=3000 `
      connectaddress=172.28.145.33 connectport=3000

# 3. Let the LAN in (Private profile only — do not open this on public Wi-Fi)
New-NetFirewallRule -DisplayName "Detective Genius 3000" -Direction Inbound `
  -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private -RemoteAddress LocalSubnet

# 4. Your laptop's LAN address — this is what guests type
ipconfig | findstr /i "IPv4"
```

Then on each guest phone, in the V1 app's join screen, enter
`LAPTOP_IP:3000` (for example `192.168.1.20:3000`) and the room id.

To undo the forwarding later:

```powershell
netsh interface portproxy delete v4tov4 listenaddress=0.0.0.0 listenport=3000
Remove-NetFirewallRule -DisplayName "Detective Genius 3000"
```

*Alternative:* Windows 11 22H2+ can use **mirrored networking**
(`%UserProfile%\.wslconfig` → `[wsl2] networkingMode=mirrored`, then
`wsl --shutdown`). With that, WSL shares the laptop's interfaces and step 2 is
unnecessary — the phone reaches the laptop's IP directly. If port forwarding
misbehaves, this is the cleaner path.

### 3.3 What actually works

Measured on 2026-12-17 against `web-preview/server.js` (join → poll → action):

| Action | Result |
| --- | --- |
| Host publishes its state (`POST /api/sync`) | ✅ 200 |
| Guest joins (`POST /api/join`) | ✅ 200, and the guest appears in the host's poll |
| Guest sends chat | ✅ appears in the room state for everyone |
| Guest reveals a package / advances a round | ✅ applied by the server |
| **Guest submits a question or an answer** | ❌ accepted with 200 but **never appears in the state** — silently dropped |

Why: the browser host drains guest actions through the *native* bridge
(`window.DetectiveNative.drainPendingActions`), which does not exist in a
browser, and the Node preview keeps no pending-action queue for question/answer
payloads. So a laptop-hosted room is good for **join flow, lobby, chat and UI
testing**, and will stall when the game needs questions and answers.

This file (`web-preview/server.js`) is scheduled for deletion at M8 (REPO-1,
SEC-07): it is a third implementation of the room protocol. The fix is not to
extend it, it is the V2 host — see [§5](#5-what-is-coming).

### 3.4 Can a laptop join a phone-hosted room instead?

No. The phone's host server (`EmbeddedHttpServer`) serves only the API, not the
app's files, and its UI lives inside the app. A laptop browser has nothing to
load. Use the phone app, or the V2 preview (which can join but not host).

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

The laptop story becomes first-class when the **V2 host** lands (register item
B1, in progress): an engine-backed host on the same HTTP contract, publishing a
guest-visible projection, with authoritative elimination and timers. At that
point "host from a laptop" is a supported role rather than a preview, and the V2
client already speaks the protocol today — it can join a V1 room right now.

Until then: **the phone is the host.** That is not a limitation of the network,
it is where the authoritative server lives in the shipped version.
