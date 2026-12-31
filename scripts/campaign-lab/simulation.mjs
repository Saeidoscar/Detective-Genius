// Synthetic research only. Only the referee touches LocalTable and transport IDs.
import { LocalTable, Rulebook } from '../../apps/client/src/engine/generated/engine.js'
import { tables } from './agent.mjs'

const mysteries = [
  'Q1_WHO_ANSWERED_MY_QUESTIONS', 'Q2_WHOSE_QUESTIONS_DID_I_ANSWER',
  'Q3_WHOSE_QUESTIONS_AM_I_HOLDING', 'Q4_WHOSE_ANSWERS_AM_I_HOLDING',
]

// Ten social styles at each of five skill levels. These are hypotheses to test.
export const profiles = Object.freeze(Array.from({length:50}, (_,id) => Object.freeze({
  id, skill: 1 + Math.floor(id / 10),
  openness: 0.3 + (id % 5) * 0.15,
  risk: id % 10 < 5 ? 0.08 : 0.45,
  bluff: 0.2 + ((id * 3) % 7) / 10,
})))

export function stage(level) {
  if (!Number.isInteger(level) || level < 1 || level > 20) throw new RangeError('Level must be 1–20')
  return {seats: tables[Math.min(level, tables.length)-1],
    role: [4,11,14,20].includes(level) ? 'joker' : 'detective',
    skill: 1 + Math.floor((level-1)/4)}
}

function randomStream(seed) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

// Explicit allowlist. Even the Joker policy gets no answer key. Neither question IDs
// nor package IDs are evidence. Local engine IDs can encode author information.
export function observe(view) {
  const dossier = view.receivedPackages[0]
  return {
    joker: view.isJoker, out: view.isEliminated, solved: [...view.solvedChallenges],
    others: view.players.filter(p=>p.id!==view.playerId).map(p=>p.id),
    asked: view.myQuestions[0].text, answered: view.myAnswers[0].questionText,
    reply: view.myAnswers[0].answerText, question: dossier.questions[0], answer: dossier.answers[0],
    claims: view.chatMessages.filter(m=>m.recipientId===null && m.senderId!==view.playerId)
      .map(m=>({from:m.senderId, text:m.text})),
  }
}

export const clues = ['I asked about ', 'I answered ', 'My reply was ']
function statements(seat, profile, random) {
  const honest = [seat.asked, seat.answered, seat.reply]
  const decoys = [seat.question, seat.question, seat.answer]
  return honest.flatMap((fact,i) => {
    if (random() >= profile.openness) return []
    const bluff = seat.joker && random() < profile.bluff
    return [clues[i] + (bluff ? decoys[i] : fact)]
  })
}

function decide(seat, profile, tried, random) {
  if (seat.joker || seat.out) return null
  const lines = [clues[1]+seat.asked, clues[0]+seat.answered, clues[0]+seat.question, clues[2]+seat.answer]
  const options = []
  for (const [i, mystery] of mysteries.entries()) {
    if (seat.solved.includes(mystery)) continue
    const candidates = seat.others.filter(id=>!tried[i].has(id))
    const matches = candidates.filter(id=>seat.claims.some(c=>c.from===id && c.text===lines[i]))
    if (matches.length===1 && random() < 0.45 + profile.skill * 0.11) return {i,id:matches[0],basis:'claim'}
    for (const id of candidates) options.push({i,id,basis:'speculation'})
  }
  return random() < profile.risk ? options[Math.floor(random()*options.length)] : null
}

const locations = ['the station','the theatre','the pier','the museum','the bakery','the park',
  'the archive','the hotel','the library','the bridge','the market','the studio','the airport',
  'the bank','the hospital','the gallery','the harbour','the embassy','the clock tower','the café']

export function simulate(seed, count=4, {collect, rank, focus} = {}) {
  if (!Number.isInteger(seed) || seed<0 || seed>0x7fffffff) throw new RangeError('Invalid seed')
  if (!tables.includes(count) || !new Rulebook().seatCounts().includes(count)) throw new RangeError('Invalid table')
  const table = new LocalTable('1000','s0',seed)
  const read = player => JSON.parse(table.view(player.id))
  const random = randomStream(seed)
  const draw = pool => pool.splice(Math.floor(random()*pool.length),1)[0]
  const roster = [...profiles], places = [...locations], times = locations.map((_,i)=>i+1)
  const seats = Array.from({length:count}, (_,i)=>({
    id:'s'+i, profile:draw(roster), random:randomStream(Math.floor(random()*2**32)),
    tried:mysteries.map(()=>new Set()), place:draw(places), time:draw(times),
  }))
  const events = []
  function accept(result) {
    if (result!==null) throw new Error('Engine refused synthetic action: '+result)
  }
  for (const p of seats) {
    accept(table.addPlayer(p.id, 'Agent '+p.profile.id, 'detective'))
    accept(table.setReady(p.id,true))
  }
  accept(table.start('s0'))
  for (const p of seats) accept(table.questions(p.id,[
    'Who was near '+p.place+'?', 'What did you notice first?', 'What was missing?',
  ]))
  for (const p of seats) {
    const ids = read(p).assignedQuestionsToAnswer.map(q=>q.id)
    accept(table.answers(p.id,ids,['A porter at platform '+p.time+'.','A blue bag.','The key.']))
  }
  if (table.phase()!=='INVESTIGATION') throw new Error('Incomplete deal')
  for (const p of seats) {
    const messages = statements(observe(read(p)),p.profile,p.random)
    for (const message of messages) accept(table.chat(p.id,null,message))
    events.push({seat:p.id,claims:messages.length})
  }
  // Alternate who starts. End a quiet round at its engine-provided deadline.
  let passes=0
  while (table.phase()==='INVESTIGATION') {
    if (++passes>100) throw new Error('Simulation did not converge')
    const offset=Math.floor(random()*count)
    const round=read(seats[0]).roundState
    let acted=false
    for (let i=0; i<count && table.phase()==='INVESTIGATION'; i++) {
      const p=seats[(i+offset)%count]
      const before=read(p)
      if (before.roundState.currentRound!==round.currentRound) break
      if (before.isEliminated) continue
      const seat=observe(before)
      let choice=decide(seat,p.profile,p.tried,p.random)
      // Keep the original risk, timing and choice of mystery. Only re-rank
      // speculative candidates, using the same seat-local evidence.
      if (rank && (focus==='all' || p.id===focus) && choice?.basis==='speculation') {
        const eligible=seat.others.filter(id=>!p.tried[choice.i].has(id))
        const id=rank(seat,choice.i,eligible,choice.id)
        if (!eligible.includes(id)) throw new Error('Ineligible candidate')
        choice={...choice,id}
      }
      if (!choice) continue
      acted=true
      p.tried[choice.i].add(choice.id)
      accept(table.guess(p.id,mysteries[choice.i],choice.id,null,null))
      const after=read(p)
      events.push({seat:p.id, round:round.currentRound, mystery:choice.i+1, basis:choice.basis,
        correct:after.solvedChallenges.includes(mysteries[choice.i]), out:after.isEliminated})
      if (collect) collect(seat, choice, events.at(-1).correct)
      if (after.pendingWill) accept(table.skipWill(p.id))
    }
    if (!acted) {
      table.tick(round.deadlineEpochMillis+1)
      events.push({expired:round.currentRound})
      for (const p of seats) if (read(p).pendingWill) accept(table.skipWill(p.id))
    }
  }
  const end=read(seats[0])
  if (table.phase()!=='FINISHED' || end.gameWinnerType==='NONE') throw new Error('Missing verdict')
  return {schema:1, synthetic:true, seed, profiles:seats.map(p=>p.profile.id), events,
    winner:end.gameWinnerType, winningSeat:end.winnerPlayerId}
}
