#!/usr/bin/env node
/**
 * Poll cost, half of register item V-6.
 *
 * V-6 says: "Every poll is a new TCP connection (`Connection: close` on the
 * host's responses) at 1 Hz per player. For 8 players over a phone hotspot this
 * is unquantified in battery and radio wake-ups. Measure before choosing an
 * interval."
 *
 * This script measures the half that can be measured without a phone: the bytes
 * and the request count. It builds a state object shaped like the host's real
 * one — the fields are copied from `initialGameState` in
 * `app/src/main/assets/www/index.html`, which is what V1 actually puts on the
 * wire — and reports what each guest pulls per hour at a given interval.
 *
 * It does NOT measure battery, radio wake-ups or the cost of a TCP handshake on
 * a phone. Those need a device and remain open in V-6; the numbers here are the
 * input to that decision, not a substitute for it.
 *
 * Usage: node scripts/measure-poll-cost.mjs [--json]
 */

const HTTP_HEADER_BYTES = 168 // status line + Content-Type/Length/Connection/CORS on a real response
const REQUEST_LINE_BYTES = 96 // "GET /api/poll?playerId=... HTTP/1.1" + Host + accept + connection

/** The player object the host sends (see `realPlayers` in index.html). */
function player(index, phase) {
  return {
    id: `p${index}`,
    nickname: index === 1 ? 'کارآگاه (میزبان)' : `Player ${index}`,
    avatar: 'detective',
    isHost: index === 1,
    isReady: phase !== 'lobby' || index % 2 === 0,
    badgeId: `det_${String(index).padStart(4, '0')}`,
    rightGuesses: phase === 'lobby' ? 0 : index % 3,
    wrongGuesses: phase === 'lobby' ? 0 : index % 2,
    mistakes: phase === 'lobby' ? 0 : index % 2,
    maxMistakes: 3,
  };
}

/** A 60-ish character Persian sentence, the size of a real question. */
const LONG_TEXT = 'کدام کارآگاه در شب بارانی، پاکت را از پنجرهٔ طبقهٔ دوم به داخل حیاط انداخت؟'
const SHORT_TEXT = 'پاکت زرین در کتابخانه پنهان شده بود و کسی آن را ندید.'

function state(n, phase) {
  const ids = Array.from({ length: n }, (_, i) => `p${i + 1}`)
  const filled = phase !== 'lobby'

  const submittedQuestions = {}
  const submittedAnswers = {}
  const assignedQuestions = {}
  const playerPackages = {}
  const playerSolutions = {}

  if (filled) {
    for (const id of ids) {
      submittedQuestions[id] = [LONG_TEXT]
      submittedAnswers[id] = [SHORT_TEXT]
      assignedQuestions[id] = { [ids[0]]: LONG_TEXT }
      playerPackages[id] = {
        clues: [LONG_TEXT, SHORT_TEXT, LONG_TEXT],
        revealed: 1,
      }
      playerSolutions[id] = { suspect: 'p2', author: 'p3', answerer: 'p1' }
    }
  }

  return {
    roomId: 'DG-4829',
    roomName: 'پروندهٔ پاکت زرین',
    roomPassword: '',
    hostNickname: 'کارآگاه (میزبان)',
    hostIp: '192.168.43.1',
    hostPort: 8080,
    phase,
    realPlayers: ids.map((_, i) => player(i + 1, phase)),
    submittedQuestions,
    submittedAnswers,
    assignedQuestions,
    playerPackages,
    playerSolutions,
    chats: filled ? [['p2', 'شروع شد!'], ['p3', 'آماده‌ام']] : [],
    publishedWills: [],
    playerScores: filled ? Object.fromEntries(ids.map((id, i) => [id, i * 5])) : {},
    jokerPlayerId: filled ? 'p2' : '',
    jokerTarget: 3,
    updatedAt: 1766000000000,
  }
}

const utf8 = (value) => Buffer.byteLength(JSON.stringify(value), 'utf8')
const kb = (bytes) => (bytes / 1024).toFixed(1)
const mb = (bytes) => (bytes / (1024 * 1024)).toFixed(2)

function measure() {
  const rows = []
  for (const phase of ['lobby', 'investigation']) {
    for (const n of [2, 4, 6, 8]) {
      const body = JSON.stringify({
        status: 'ok',
        roomId: 'DG-4829',
        roomName: 'پروندهٔ پاکت زرین',
        hostIp: '192.168.43.1',
        timestamp: 1766000000000,
        gameState: state(n, phase),
      })
      const responseBytes = utf8(JSON.parse(body)) + HTTP_HEADER_BYTES
      rows.push({
        phase,
        players: n,
        stateBytes: utf8(state(n, phase)),
        responseBytes,
        perGuestPerHourAt1Hz: responseBytes * 3600,
        hostPerHourAt1Hz: (responseBytes + REQUEST_LINE_BYTES) * 3600 * n,
      })
    }
  }
  return rows
}

const rows = measure()

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(rows, null, 2))
} else {
  console.log('Poll cost model — bytes on the wire, per guest, 1 Hz (state shape from index.html)')
  console.log('')
  console.log('phase          players  state B  response B  guest/hour   host/hour (all guests)')
  console.log('-------------  -------  -------  ----------  -----------  ----------------------')
  for (const row of rows) {
    console.log(
      `${row.phase.padEnd(13)}  ${String(row.players).padStart(7)}  ${String(row.stateBytes).padStart(7)}  ` +
        `${String(row.responseBytes).padStart(10)}  ${(kb(row.perGuestPerHourAt1Hz) + ' KB').padStart(11)}  ` +
        `${(mb(row.hostPerHourAt1Hz) + ' MB').padStart(22)}`,
    )
  }
  console.log('')
  const worst = rows.reduce((a, b) => (a.hostPerHourAt1Hz > b.hostPerHourAt1Hz ? a : b))
  console.log(
    `Worst case: ${worst.players} players mid-investigation → ${mb(worst.hostPerHourAt1Hz)} MB/hour through the host.`,
  )
  for (const interval of [2, 3]) {
    console.log(
      `At one poll every ${interval} s the same table costs ${mb(worst.hostPerHourAt1Hz / interval)} MB/hour.`,
    )
  }
  console.log('')
  console.log(
    'Not measured here: battery, radio wake-ups, TCP setup cost per poll (the host sends\n' +
      '`Connection: close`, so every poll is a new connection). Those need a device — V-6.',
  )
}
