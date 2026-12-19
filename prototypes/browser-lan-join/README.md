# Prototype: can a browser join a LAN host?

**Throwaway.** This directory answers one question for M4 and is not part of the
product build. Findings live in
[`docs/architecture/prototypes/BROWSER_LAN_JOIN.md`](../../docs/architecture/prototypes/BROWSER_LAN_JOIN.md).

## What it does

- `HostMain.kt` — starts the **real** `EmbeddedHttpServer` (the one that ships in
  the APK) outside Android, listening on `0.0.0.0:8099`.
- `harness.mjs` — runs a real Chromium against it from two origins: a secure
  `https://` origin and a plain `http://` LAN origin.
- `flow.mjs` — drives the real protocol from inside the browser: `/api/join`,
  `/api/poll`, `/api/action`, `/api/ping`.

## Reproduce

```bash
# 1. compile and start the real host (needs the pinned toolchain)
kotlinc $(find ../../packages/engine-core/src/commonMain ../../networking/src/main/kotlin -name '*.kt') \
  HostMain.kt -d /tmp/hostcls
java -cp "/tmp/hostcls:$KOTLIN_LIB/kotlin-stdlib.jar" HostMainKt 8099

# 2. run the browser side
npm install
node harness.mjs
node flow.mjs
```

`harness.mjs` expects the host address in `HOST` to match the machine's
non-loopback interface. Chromium comes from `@sparticuz/chromium`; on a minimal
container extract its `al2023.tar.br` to `/tmp/al2023x` and set
`LD_LIBRARY_PATH=/tmp/al2023x/lib:/usr/lib:/lib`.
