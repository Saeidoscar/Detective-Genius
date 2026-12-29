# Internet play from a Windows PC

## Host setup

Download the **Detective-Genius-Windows** artifact from the branch's **PC and Android test builds** run. Extract the entire ZIP into a writable folder such as C:\Games\DetectiveGenius. The distribution includes the game, Java runtime and web client. Use a standard Windows login. No Android SDK, cloud VM, inbound firewall rule or router change is needed.

Install missing prerequisites in PowerShell, then restart if Docker requests it.

```powershell
winget install -e --id Docker.DockerDesktop
winget install -e --id Cloudflare.cloudflared
```

Open Docker Desktop with Linux containers. Wait for the engine. Double-click **start-local-server.bat**. Or run the following in a fresh PowerShell window.

```powershell
Set-Location C:\Games\DetectiveGenius
docker info --format '{{.ServerVersion}}'
cloudflared --version
.\start-local-server.bat
```

Keep the PC awake and the launcher open. Allow time for the first image download. The launcher checks Ktor locally, then checks the remote readiness response, a unique marker for this copy of the game and a WSS upgrade. Only share the **Verified game link**. The second address is for diagnostics. A successful upgrade alone does not test a player's authenticated game session.

Use **stop-local-server.bat** to disconnect the dedicated connector and request orderly JVM shutdown. The database continues running. After shutdown you can use `docker stop dg-internet-postgres` to release memory. The next launch starts it again. Never remove the volume to troubleshoot a connection. A Quick Tunnel normally has a different URL after relaunch. Same-tab recovery cannot move credentials between origins.

**Local play remains separate.** START_SERVER.bat, CHECK_SERVER.bat and STOP_SERVER.bat control LAN mode with native PostgreSQL. Stop that mode before using the internet launcher. The two modes have separate databases and cannot share rooms. Neither launcher changes Windows startup.

## Players

Open the verified HTTPS link in a modern browser on any network. Complete onboarding, choose Play online and pick a nickname. The web client uses the page's origin. In a test APK you can paste the complete HTTPS invitation into the room-code field. Check the displayed host before continuing. For the simplest test use a browser.

- Quick Match selects a waiting public table with the selected language, common protocol and a free seat. Locked tables are excluded. When there is no match, choose a name and open a public room. Cancel requests a leave if a seat was just assigned.
- Browse refreshes every five seconds. Filter by language and sort by occupancy or free seats. Only waiting rooms are listed. For a locked table, select it, enter the password and press Join.
- Open a room privately by default. Expand the room options for a name, seat limit and public listing. Choose an optional 8–96 character password and send it separately. The invitation includes a six-character code in its fragment, never a password or session token.
- Each player, including the owner, marks ready. The owner starts with an even number of 4–20 players as allowed by the engine. Leaving as owner closes a waiting room. Temporarily losing a connection is different from leaving. Keep the same tab and use the resume offer after a reload.

## Connection failures

Review %LOCALAPPDATA%\DetectiveGenius\Internet\logs locally. Do not send complete logs or Docker inspection output to other players. If Docker is down, open Docker Desktop. If the launcher rejects an existing container, check the loopback binding and label without deleting the data. A Windows login change can prevent DPAPI key access. Keep the original account and a database backup.

An unavailable public route with a healthy local /health/ready points to the connector, DNS, a proxy or outbound network restrictions. Check cloudflared access on the PC. A Quick Tunnel can conflict with existing .cloudflared configuration. Do not overwrite another application's configuration. Stop the launcher before retrying. Friends should use the current verified link. Keep this test to invited players. Anyone knowing the public site can obtain a guest account and see listed rooms. Private chat over the public table transport is blocked.

## Stable address (optional)

A locally managed named tunnel requires a domain in your Cloudflare account. Replace the sample hostname and UUID. Keep credentials outside the repository. Use a dedicated tunnel and configuration, never another service's connector.

```powershell
cloudflared tunnel login
cloudflared tunnel create detective-test
cloudflared tunnel route dns detective-test game.example.com
```

Set %USERPROFILE%\.cloudflared\config.yml for that tunnel, using the credentials path printed by create. If a config already exists, preserve it and isolate this setup in another Windows profile.

```yaml
tunnel: YOUR-UUID
credentials-file: C:\Users\YOUR-LOGIN\.cloudflared\YOUR-UUID.json
ingress:
  - hostname: game.example.com
    service: http://127.0.0.1:8080
  - service: http_status:404
```

```powershell
cloudflared tunnel ingress validate
$env:DG_PUBLIC_URL = 'https://game.example.com'
$env:DG_TUNNEL_ID = 'YOUR-UUID'
.\start-local-server.bat
```

For double-click use, set those two non-secret user environment variables in Windows and sign in again. Clear both to return to Quick Tunnels. See [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) and [WebSocket support](https://developers.cloudflare.com/network/websockets/).

## Design and operational boundaries

Ktor serves the built V2 web directory and the existing API from one origin. cloudflared forwards HTTPS and WSS to loopback. Only this local proxy is trusted for forwarded addresses. Docker publishes PostgreSQL on 127.0.0.1:55433 with volume dg-internet-data. The JVM reads DATABASE_URL, DATABASE_USER and DATABASE_PASSWORD at startup. The launcher stores a per-user DPAPI-protected credential. Local Docker administrators can inspect container environment values.

Public discovery uses GET /api/v1/desk. POST /api/v1/desk/create, /join and /quick require an authenticated seat identity. The allowlist carries code, name, language, capacity, count and lock state. Room settings store opt-in listing and a salted PBKDF2 verifier. The original code route enforces the same gate. Quick Match serializes seat selection per account with a PostgreSQL transaction lock and checks live capacity under the existing room lock. No game rules moved to the browser. The first 100 waiting tables are returned. The browser polls the directory, while private game updates use one authenticated socket per seat.

## Verification and migration

The PC workflow runs browser checks at 360, 768 and 1280 pixels in English and Persian. The independent-client harness checks protected entry, language filtering, simultaneous joins, a full table, four per-player views and the Joker boundary. CI uses ephemeral test infrastructure. No public game is hosted there.

Before inviting a larger group, test one phone on cellular and a second on unrelated broadband, plus two independent clients. Confirm the same room and player count, play through evidence and elimination, drop and restore one connection, verify the same seat, finish a case and test a restart. Record local, tunnel and cross-network results separately. An interrupted tunnel and a disconnected handset are different failures.

For a future deployment, retain Ktor and the same schema. Back up PostgreSQL and rehearse a restore on isolated infrastructure. Configure APP_ENV=production, PUBLIC_BASE_URL, APP_HOST, APP_PORT, explicit CORS_ALLOWED_ORIGINS, TRUSTED_PROXIES, DATABASE_URL, DATABASE_USER, DATABASE_PASSWORD and DB_MIGRATE_ON_START per [DEPLOY](https://github.com/Saeidoscar/Detective-Genius/blob/codex/windows-case-room/docs/online/DEPLOY.md). Serve the client at the same HTTPS origin or set VITE_ONLINE_API at build time. WSS follows that HTTPS origin at /api/v1/ws. Keep the database private. Verify TLS, proxy upgrade forwarding, guest and IP limits, backups and recovery before changing DNS. No paid deployment is part of this test.
