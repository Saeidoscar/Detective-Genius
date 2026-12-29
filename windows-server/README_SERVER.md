# Detective Genius · Windows LAN host

## First game

1. Download **Detective-Genius-Windows** from the successful PC and Android test builds run on GitHub Actions. Extract the whole ZIP to a short path such as C:\Games\DetectiveGenius. Keep lib and runtime beside the three batch files. Windows x64, Java 21 included. A source checkout alone lacks the built libraries.
2. Install PostgreSQL 16 or 17 for Windows once if absent (server binaries and command-line tools in the default location). Your existing databases and passwords stay separate. This launcher creates its own local cluster under your Windows account. Use the same Windows account each time. Run as a regular user.
3. Connect the PC and phones to one trusted private Wi-Fi network. Double-click **START_SERVER.bat**. Wait for READY. If Windows prompts, allow only private networks. Do not forward ports. Run **CHECK_SERVER.bat** to test both the process and database readiness.
4. Extract **Detective-Genius-Android-test** from the same run. Install the debug APK on each phone. Test builds may have different signing keys. Back up local game history before uninstalling any prior test build. V1 is a different app.
5. On each phone choose **Play online** and enter the printed address. One player opens a room and shares the six-character room code privately. Everyone else enters that code and joins. Use 4–20 players in even numbers. Mark seats ready and have the owner start. The PC runs the game and takes no seat. The local modes remain separate.
6. If Wi-Fi drops, leave the app open while it reconnects. A reload in the same session may offer to resume. Clearing storage or killing the app can lose the seat. Finish the game and double-click **STOP_SERVER.bat** before shutting down the PC. Timers may advance during downtime.

## Troubleshooting

- In Command Prompt run `ipconfig`. Compare the Wi-Fi adapter IPv4 address to the printed address. On machines with VPNs, virtual adapters or hotspots, edit `server.json` while stopped. Replace auto with the exact private IPv4 address in quotes. The port defaults to 8080. Use a different unoccupied port above 1023 if needed. The database uses loopback port 55432. Keep it private.
- Open the printed address followed by `/health/ready` from the phone. Failure with a green local check suggests firewall, client isolation or hotspot routing. Use a private network rule restricted to the game port and local subnet. No internet is required to play once installed.
- The launcher writes logs under `%LOCALAPPDATA%\DetectiveGenius\Server\logs`. Do not share that folder. Stop before backing up the whole Server directory. The generated credential uses Windows account protection. Do not remove individual database files or switch PostgreSQL major versions without migration.
- Optional startup after sign-in: press Win+R, enter `shell:startup` and place a shortcut to START_SERVER.bat there. Delete that shortcut to disable. No settings are changed automatically.

## Architecture and limits

The Capacitor client uses the existing HTTP room API and authenticated WebSocket. An authenticated lobby poll marks that seat connected for eight seconds. The lobby polls, then each member subscribes to its own projection. The Kotlin engine decides assignments, guesses, round timing, elimination and winners. PostgreSQL holds server snapshots and sessions. The local stop file requests normal JVM shutdown before PostgreSQL stops. There is no remote shutdown route. One launcher per Windows account.

LAN HTTP/WS does not encrypt bearer tokens, chat or evidence in transit. Use only a trusted, isolated network. For remote use require a separately administered HTTPS/WSS endpoint. Directed chats are rejected on this public-chat transport. A second subscription replaces the older one for the same seat. No automatic discovery, public hosting, phone-hosted V2 service, payments or durable Android account recovery is added.

## Maintainers

The workflow builds the backend with Gradle 8.14 and JDK 21, copies the installed distribution's lib folder, creates a Java runtime with jlink, then checks startup, duplicate rejection, readiness, shutdown, restart and room persistence on loopback. Backend tests run separately with PostgreSQL. Build V2 with npm ci, npm run cap:sync and android/gradlew assembleDebug from its Android directory. Use a fresh upload key for release and follow docs/security/KEY_ROTATION.md for the exposed legacy key. Never reuse the old signing credentials.
