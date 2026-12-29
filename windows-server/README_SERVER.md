# Detective Genius • Windows internet test

## First installation

1. Open https://github.com/Saeidoscar/Detective-Genius/actions/workflows/pc-test.yml while signed in to GitHub. Choose the successful run on codex/laptop-online-v2. Download Detective-Genius-Windows and Detective-Genius-Android-test from Artifacts. Extract the whole Windows ZIP to C:\Games\DetectiveGenius. The source ZIP alone lacks Java, backend jars and web assets.
2. Start Docker Desktop using Linux containers. If missing, run these commands from PowerShell for the missing programs only. Restart Windows if asked, then open a new PowerShell window.

~~~powershell
winget install -e --id Docker.DockerDesktop
winget install -e --id Cloudflare.cloudflared
docker info --format '{{.ServerVersion}}'
cloudflared --version
~~~

3. Keep the laptop plugged in, online and awake. Use the same ordinary Windows account each time. Leave ports 8080 and 55433 free on loopback. No inbound router forwarding. The launcher starts Java and PostgreSQL 17 in Docker (first run downloads the image). Java itself runs on Windows. Do not install another database or expose PostgreSQL.
4. Double-click START-ONLINE.bat. Wait for **Verified game link**. The launcher checks readiness, a unique web marker, room directory and WebSocket upgrade. Keep its window open. Share only that HTTPS URL with trusted testers. A Quick Tunnel is temporary and internet reachable. Use invented names and test data.

## Playing

Open the HTTPS link in a browser or extract debug.apk and install it on Android. Allow installation from your chosen file manager temporarily. A signing conflict with another test build may require uninstalling that build, which erases its local data. Export history first.

Choose English or Persian, read seven cards, choose a handwriting sample and start. A blank profile gets an editable Jack name. Local uses one phone passed around. The first seat uses that phone's profile. Fill the other names manually.

For Online in the APK paste the current verified link into Server address. A complete link ending in /#room=ABC123 fills the ID too. Browser players use the page host. Everybody needs the same host. No account screen.

- Public: create a listed room with a blank password. Other players open Browse and tap the room.
- Locked public: choose public and enter at least eight characters. Share the password separately. Others select the room and enter it.
- Private: choose private. Send the assigned ID directly. Others enter the ID and join. If prompted enter the password. A mistyped ID may also prompt.
- Everyone can host. Use four players for a first test. Ready the seats, then have the host start. Check private evidence on separate phones and reconnect one player before relying on a long game.

## Stop and restart

Double-click STOP-ONLINE.bat before closing Windows or changing networks. Wait for shutdown. PostgreSQL stays available. To free memory after stopping use docker stop dg-internet-postgres. The next START-ONLINE.bat restarts it. Send the new link and replace the APK server address. A new browser origin has separate device storage and cannot recover the previous tab's credentials. Finish games before switching links.

Data lives in Docker volume dg-internet-data. The database secret is protected under %LOCALAPPDATA%\DetectiveGenius\Internet for this Windows user. Preserve both. Never post that folder or remove the volume as a troubleshooting step. For a database backup while Docker is running, use PowerShell in a private folder and check each command succeeds.

~~~powershell
docker exec dg-internet-postgres pg_dump -U dg -d postgres -Fc -f /tmp/dg.dump
docker cp dg-internet-postgres:/tmp/dg.dump .\dg-backup.dump
docker exec dg-internet-postgres pg_restore -l /tmp/dg.dump
~~~

## If something fails

- Docker permission denied or no server version: open Docker Desktop from the same Windows login and wait for Engine running. Check wsl --status and docker info. A browser proxy cannot give a process Docker permissions.
- Already running or stale tunnel: STOP-ONLINE.bat then START-ONLINE.bat. CHECK_SERVER.bat and START_SERVER.bat are developer loopback tools with a separate native database. They do not control this internet session.
- During startup check docker ps and Invoke-RestMethod http://127.0.0.1:8080/health/ready. If local health is ready but public verification fails, inspect the newest cf log under %LOCALAPPDATA%\DetectiveGenius\Internet\logs privately. Test Resolve-DnsName with the new hostname and open the link from cellular data. A Chrome extension does not route Windows PowerShell or cloudflared. START-ONLINE requests HTTP/2 for networks blocking UDP. If TCP or DNS is blocked too, use a working connection or a system tunnel that covers both processes and DNS. Keep loopback direct. The original start-local-server.bat uses automatic transport.
- For a stable hostname with an existing named Cloudflare tunnel, configure its ingress to http://127.0.0.1:8080 and its DNS first. Set DG_PUBLIC_URL to the HTTPS origin and DG_TUNNEL_ID to the tunnel UUID in the same shell before running START-ONLINE.bat. Keep tunnel credentials outside the game folder.
- A verified host still needs a real four-device test. If the address works in a browser but the APK fails, confirm the current HTTPS host, app version and exact room ID. Test the same link over cellular.
