import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { tables } from './agent.mjs'
import { observe, profiles, simulate, stage } from './simulation.mjs'

test('the 20-level design is a projection, separate from the engine deal',()=>{
  const plan=Array.from({length:20},(_,i)=>stage(i+1))
  assert.deepEqual(plan.slice(0,9).map(s=>s.seats),tables)
  assert.ok(plan.slice(9).every(s=>s.seats===20))
  assert.deepEqual(plan.flatMap((s,i)=>s.role==='joker'?[i+1]:[]),[4,11,14,20])
  assert.equal(new Set(profiles.map(({skill,openness,risk,bluff})=>[skill,openness,risk,bluff].join())).size,50)
  for(const n of [-1,0,1.5,21]) assert.throws(()=>stage(n),RangeError)
  for(const n of [2,3,7,22]) assert.throws(()=>simulate(0,n),RangeError)
  for(const n of [-1,NaN,2**31]) assert.throws(()=>simulate(n),RangeError)
})

test('the observation boundary strips transport metadata, roles, private text and the key',()=>{
  const hidden='HIDDEN'
  const view={
    playerId:'s0',players:[{id:'s0'},{id:'s1',role:hidden}],jokerCompleteDatabase:hidden,
    isJoker:true,isEliminated:false,solvedChallenges:[],
    myQuestions:[{text:'A',id:hidden}],myAnswers:[{questionText:'B',answerText:'C'}],
    receivedPackages:[{id:hidden,questions:['D'],answers:['E'],authorId:hidden}],
    chatMessages:[
      {senderId:'s1',recipientId:'s0',text:hidden},
      {senderId:'s0',recipientId:null,text:hidden},
      {senderId:'s1',recipientId:null,id:hidden,text:'public'},
    ],
  }
  assert.deepEqual(observe(view),{
    joker:true,out:false,solved:[],others:['s1'],asked:'A',answered:'B',reply:'C',
    question:'D',answer:'E',claims:[{from:'s1',text:'public'}],
  })
})

test('replays are stable, bounded and omit raw player views',()=>{
  const outcomes=new Set()
  for (const [seed,size] of tables.entries()) {
    const record=simulate(seed,size)
    assert.deepEqual(record,simulate(seed,size))
    assert.equal(new Set(record.profiles).size,size)
    assert.equal(record.synthetic,true)
    assert.equal(record.schema,1)
    assert.doesNotMatch(JSON.stringify(record),/jokerCompleteDatabase|pkg_|q_s|chatMessages|myQuestions|platform |timestamp/)
    assert.equal(record.events.filter(e=>e.claims!==undefined).length,size)
    assert.ok(record.events.some(e=>e.mystery))
    outcomes.add(record.winner)
  }
  assert.deepEqual(outcomes,new Set(['JOKER','REGULAR']))
})

test('tournament separates parseable records and summary and resumes by seed',()=>{
  const file=fileURLToPath(new URL('./tournament.mjs',import.meta.url))
  const run=(n,seed)=>execFileSync(process.execPath,[file,String(n),String(seed)],{
    encoding:'utf8',stdio:['ignore','pipe','pipe'],
  })
  const output=run(2,7)
  assert.equal(output,run(1,7)+run(1,8))
  assert.deepEqual(output.trim().split('\n').map(s=>JSON.parse(s).seed),[7,8])
  assert.throws(()=>run(0,0))
})
