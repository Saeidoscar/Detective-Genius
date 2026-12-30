import test from 'node:test'
import assert from 'node:assert/strict'
import {trainSeat, campaign, tables, matchingQuestions} from './agent.mjs'

test('each seat learns only from its selected synthetic examples',()=>{
  const all=trainSeat(), limited=trainSeat([0,1,2,3])
  assert.equal(all('A fair exchange').choice,'proposal')
  assert.equal(limited('A fair exchange').choice,'clarify')
  assert.equal(all('زود باش','fa').choice,'pressure')
  assert.equal(all('چرا باید اعتماد کنم؟','fa').choice,'question')
  assert.equal(all('🕵').choice,'clarify')
  assert.throws(()=>trainSeat(['private letter']))
  assert.throws(()=>all({jokerCompleteDatabase:[]}))
  assert.deepEqual(Object.keys(all('Send yours first')),['choice','reply'])
})
test('visible clues indicate overlap, never a solved mystery',()=>{
  assert.deepEqual(matchingQuestions(['Where?'],['Why?','Where?']),[1])
  assert.deepEqual(matchingQuestions(['Where?'],[]),[])
})
test('one distinct victory per even stage and no reward for replays',()=>{
  const results=tables.map((seats,i)=>({caseId:String(i),seats,won:true}))
  assert.deepEqual(campaign([{caseId:'loss',seats:4,won:false}]),{next:4,reputation:0})
  assert.deepEqual(campaign([results[0],...results]),{next:null,reputation:9})
  assert.throws(()=>campaign([results[1]]))
  assert.throws(()=>campaign([{caseId:'odd',seats:5,won:true}]))
  for(const size of tables) assert.equal(Array.from({length:size},()=>trainSeat()).length,size)
})
