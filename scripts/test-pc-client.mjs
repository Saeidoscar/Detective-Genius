// Exercise the real V2 parsers and wire protocol against an isolated loopback server.
// Node 24, no application or test dependencies required.
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'

async function source(name) {
  const text = await readFile(new URL('../apps/client/src/transport/' + name + '.ts', import.meta.url), 'utf8')
  return 'data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(text, { mode: 'transform' })
    .replace("'./hostApi'", () => JSON.stringify(host))).toString('base64')
}
const host = await source('hostApi')
const api = await import(await source('onlineApi'))
const base = 'http://127.0.0.1:8080'
const links = []
const views = []
async function phase(name) {
  for (let i = 0; i < 150; i++) {
    if (links.length === 4 && links.every((_, seat) => views[seat]?.phase === name)) {
      console.log('Four distinct clients reached', name)
      return
    }
    await wait(100)
  }
  throw Error('Timed out waiting for ' + name)
}
try {
  const seats = []
  for (let i = 0; i < 4; i++) seats.push(await api.signInGuest(base, { nickname: 'Player ' + i }))
  const { code } = await api.createRoom(base, seats[0])
  for (const seat of seats.slice(1)) await api.joinRoom(base, seat, code)
  for (const seat of seats) await api.setReady(base, seat, code, true)
  for (const seat of seats.slice(1)) await api.readRoom(base, seat, code)
  const room = await api.readRoom(base, seats[0], code)
  assert.equal(room.members.filter(x => x.ready).length, 4)
  assert.equal(room.members.filter(x => x.isConnected).length, 4)
  assert.ok(seats.every(s => room.members.some(m => m.nickname === s.nickname)))
  await api.startMatch(base, seats[0], code)
  for (const [i, credentials] of seats.entries()) {
    const link = new api.OnlineTransport({ baseUrl: base, credentials, code })
    links.push(link)
    link.subscribeHost({ onView: v => { views[i] = v }, onEvents() {}, onStatus() {} })
    await link.connect()
  }
  await phase('QUESTION_CREATION')
  assert.equal(new Set(views.map(v => v.playerId)).size, 4)
  for (const [i, link] of links.entries()) {
    await link.sendIntent({type:'questions', questions:[1,2,3].map(n => 'Question ' + i + ' number ' + n + '?')})
  }
  await phase('ANSWERING')
  for (const [i, link] of links.entries()) {
    const questions = views[i].assignedQuestionsToAnswer
    assert.equal(questions.length, 3)
    const answers = Object.fromEntries(questions.map((q,n) => [q.id, 'Answer ' + i + ' number ' + n]))
    await link.sendIntent({type:'answers', answers})
  }
  await phase('INVESTIGATION')
  assert.equal(views.filter(v => v.isJoker).length, 1)
  for (const view of views.filter(v => !v.isJoker)) {
    assert.equal(view.jokerCompleteDatabase, null)
    assert.equal(view.receivedPackages.length, 1)
    assert.equal(view.receivedPackages[0].answers.length, 3)
  }
  console.log('PASS profile, readiness, seat isolation, question and evidence flow')
} catch (err) {
  // Avoid frame dumps, credentials, private projections or embedded module source in logs.
  console.error('Client integration failed:', err.code || err.name, err.message.slice(0,120))
  process.exitCode = 1
} finally {
  for (const link of links) link.close()
}
