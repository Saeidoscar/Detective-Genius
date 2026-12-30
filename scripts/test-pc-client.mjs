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
const letters = [[],[],[],[]], signals = [[],[],[],[]]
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
  async function desk(seat, path, body, expected = 200) {
    const response = await fetch(base + '/api/v1/' + path, { method:'POST',
      headers:{ Authorization:'Bearer ' + seat.accessToken, 'Content-Type':'application/json' },
      body: JSON.stringify(body) })
    assert.equal(response.status, expected, path + ' returned ' + response.status)
    return expected === 200 ? response.json() : null
  }
  const browse = () => fetch(base + '/api/v1/desk').then(r => r.json())
  const extra = await api.signInGuest(base, {nickname:'Reserve'})
  const password = crypto.randomUUID()
  const hidden = await desk(extra,'desk/create',{name:'Secret',password})
  assert.ok(!(await browse()).some(r => r.code === hidden.code))
  await desk(seats[0], 'rooms/' + hidden.code + '/join', {}, 404)
  await desk(seats[0], 'desk/join', {code:hidden.code,password:'incorrect'},404)
  await desk(seats[0], 'desk/join', {code:hidden.code,password})
  await api.leaveRoom(base,seats[0],hidden.code)
  await api.leaveRoom(base,extra,hidden.code)
  const { code } = await desk(seats[0],'desk/create',{name:'Night watch',listed:true,capacity:4})
  const salon = (s, action = {kind:'poll'}, status=200) => desk(s, 'rooms/'+code+'/salon', action, status)
  const moved = await salon(seats[0],{kind:'seat',seat:4})
  assert.equal(moved.seats[seats[0].accountId],4)
  await salon(extra,{kind:'poll'},404)
  await salon(seats[0],{kind:'letter',to:extra.accountId,text:'outsider'},404)
  const listing = (await browse()).find(r=>r.code===code)
  assert.deepEqual(Object.keys(listing).sort(),['capacity','code','count','language','locked','name'])
  await desk(extra,'desk/quick',{language:'fa'},204)
  const guests = await Promise.all(seats.slice(1).map(seat=>desk(seat,'desk/quick',{language:'en'})))
  assert.ok(guests.every(room=>room.code===code))
  const occupied = await salon(seats[1])
  assert.equal(new Set(Object.values(occupied.seats)).size,4)
  assert.equal(occupied.seats[seats[0].accountId],4)
  await salon(seats[1],{kind:'seat',seat:4},400)
  const recipient=seats[2].accountId
  await salon(seats[1],{kind:'letter',to:recipient,text:'private'})
  await salon(seats[1],{kind:'call',to:recipient,text:'ring'})
  const bystander=await salon(seats[3])
  assert.deepEqual(bystander.letters,[])
  assert.deepEqual(bystander.signals,[])
  const inbox=await salon(seats[2])
  assert.equal(inbox.letters[0].from,seats[1].accountId)
  assert.equal(inbox.signals[0].text,'ring')
  assert.deepEqual((await salon(seats[2])).signals,[])
  console.log('PASS assigned seating, blocked collisions and private pre-game letters and calls')
  await desk(extra,'desk/quick',{language:'en'},204)
  await desk(extra,'desk/join',{code},409)
  console.log('PASS directory privacy, password enforcement, concurrent quick match, full and incompatible rooms')
  for (const seat of seats) await api.setReady(base, seat, code, true)
  for (const seat of seats.slice(1)) await api.readRoom(base, seat, code)
  const room = await api.readRoom(base, seats[0], code)
  assert.equal(room.members.filter(x => x.ready).length, 4)
  assert.equal(room.members.filter(x => x.isConnected).length, 4)
  assert.ok(seats.every(s => room.members.some(m => m.nickname === s.nickname)))
  await api.startMatch(base, seats[0], code)
  await salon(seats[0],{kind:'poll'},404)
  for (const [i, credentials] of seats.entries()) {
    const link = new api.OnlineTransport({ baseUrl: base, credentials, code })
    links.push(link)
    link.subscribeHost({ onView: v => { views[i] = v }, onEvents(events) { letters[i].push(...events) }, onStatus() {} })
    link.onSignal((from, text)=>signals[i].push({from,text}))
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
  await links[0].sendIntent({type:'chat', text:'Private', to:views[1].playerId})
  links[0].signal(views[1].playerId,'signal')
  await links[0].sendIntent({type:'chat', text:'Public'})
  for(let tries=0; tries<50 && letters.some(messages=>!messages.some(m=>m.text==='Public')); tries++) await wait(100)
  assert.deepEqual(letters.map(messages=>messages.map(m=>m.text)),[['Private','Public'],['Private','Public'],['Public'],['Public']])
  assert.equal(letters[1][0].recipientId,views[1].playerId)
  assert.deepEqual(signals,[[],[{from:views[0].playerId,text:'signal'}],[],[]])
  console.log('PASS recipient isolation for letters and calls')
  const joker = views.findIndex(v => v.isJoker)
  const target = (joker + 1) % 4
  const third = (joker + 2) % 4
  const exchange = (i, j, action, exchangeId) => links[i].sendIntent({
    type:'exchange', action, targetPlayerId:views[j].playerId, exchangeId,
    exchangeMatch:views[i].exchange.match,
  })
  async function until(predicate) {
    for(let i=0; i<80 && !predicate(); i++) await wait(50)
    assert.ok(predicate(), 'missing exchange update')
  }
  const originals = views.map(v => v.receivedPackages[0])
  await exchange(joker, target, 'offer')
  await until(() => views[target].exchange.offers.length === 1)
  const offer = views[target].exchange.offers[0]
  assert.equal(offer.incoming, true)
  assert.equal(views[third].exchange.offers.length, 0)
  assert.ok(views.every(v => !v.exchange.files.length))
  await assert.rejects(exchange(third, joker, 'accept', offer.id))
  await exchange(target, joker, 'accept', offer.id)
  await until(() => views[joker].exchange.files.length === 1)
  await assert.rejects(exchange(target, joker, 'accept', offer.id))
  assert.deepEqual(views[target].exchange.files[0].answers, originals[joker].answers)
  assert.deepEqual(views[joker].exchange.files[0].questions, originals[target].questions)
  assert.equal(views[target].jokerCompleteDatabase, null)
  await exchange(target, third, 'offer')
  await until(() => views[third].exchange.offers.length === 1)
  await exchange(third, target, 'accept', views[third].exchange.offers[0].id)
  assert.deepEqual(views[third].exchange.files.map(f => f.answers), [originals[target].answers])
  assert.deepEqual(views.map(v => v.receivedPackages[0]), originals)
  console.log('PASS reciprocal consent, Joker isolation, originals only')
  console.log('PASS profile, readiness, seat isolation, question and evidence flow')
} catch (err) {
  // Avoid frame dumps, credentials, private projections or embedded module source in logs.
  console.error('Client integration failed:', err.code || err.name, err.message.slice(0,120))
  process.exitCode = 1
} finally {
  for (const link of links) link.close()
}
