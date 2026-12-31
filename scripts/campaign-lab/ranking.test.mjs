import { test } from 'node:test'
import assert from 'node:assert/strict'
import { simulate } from './simulation.mjs'
import { features, fit, ranker, probability } from './ranking.mjs'

const seat = {others:['x','y','z'],asked:'A',answered:'B',question:'C',answer:'D',
  claims:[{from:'x',text:'I answered A'},{from:'z',text:'I answered B'}]}

test('matching claims increase the score only after fitting labels',()=>{
  const x=features(seat,0,'x'), z=features(seat,0,'z')
  const rows=[{x,y:1},{x:z,y:0}]
  const w=fit(rows)
  assert.deepEqual(w,fit(rows))
  assert.ok(probability(w,x)>probability(w,z))
  assert.equal(ranker(w)(seat,0,seat.others,'y'),'x')
  assert.equal(ranker(w.map(()=>0))(seat,0,seat.others,'z'),'z')
  assert.throws(()=>fit([]))
})

test('candidate features ignore roles, secret metadata and seat names',()=>{
  const renamed={...seat,others:['a','b','c'],joker:true,jokerCompleteDatabase:'secret',
    claims:seat.claims.map(({from,text})=>({from:from==='x'?'a':'c',text}))}
  for(let i=0;i<4;i++) assert.deepEqual(features(seat,i,'x'),features(renamed,i,'a'))
})

test('training observers and an unchanged policy preserve full baseline replay',()=>{
  let samples=0
  for (let seed=0;seed<12;seed++) {
    const base=simulate(seed,6)
    const replay=simulate(seed,6,{focus:'s0',rank:(_,i,ids,id)=>id,
      collect(view,choice,correct){
        assert.equal(typeof correct,'boolean')
        assert.ok(!view.joker && !view.out)
        assert.ok(features(view,choice.i,choice.id).every(Number.isFinite))
        samples++
      }})
    assert.deepEqual(base,replay)
  }
  assert.ok(samples>0)
})

test('saved weights run an opt-in tournament across all nine sizes',async()=>{
  const {execFileSync}=await import('node:child_process')
  const {fileURLToPath}=await import('node:url')
  const output=execFileSync(process.execPath,[fileURLToPath(new URL('./tournament.mjs',import.meta.url)),
    '9','70000','--trained'],{encoding:'utf8',stdio:['ignore','pipe','pipe']})
  const games=output.trim().split('\n').map(line=>JSON.parse(line))
  assert.deepEqual(games.map(g=>g.profiles.length).sort((a,b)=>a-b),[4,6,8,10,12,14,16,18,20])
  assert.ok(games.every(g=>g.policy==='rival-v1' && ['REGULAR','JOKER'].includes(g.winner)))
})
