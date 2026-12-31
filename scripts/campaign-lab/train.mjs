import { tables } from './agent.mjs'
import { simulate } from './simulation.mjs'
import { fields, features, fit, ranker } from './ranking.mjs'

const rows=[]
const collect=(seat,{i,id},correct)=>rows.push({x:features(seat,i,id),y:+correct})
for(let n=0;n<450;n++) simulate(10000+n,tables[n%tables.length],{collect})
const weights=fit(rows)
const rank=ranker(weights)
const results=[]
for (const [index,seats] of tables.entries()) {
  const row={seats,pairs:0,baselineWins:0,trainedWins:0,guesses:0,baselineCorrect:0,trainedCorrect:0}
  for(let n=0;n<60;n++) {
    const seed=50000+index*60+n
    const focus='s'+(n%seats)
    const base=simulate(seed,seats)
    const trained=simulate(seed,seats,{rank,focus})
    row.pairs++
    // Score only detective victories. A Joker in the focus seat plays unchanged.
    for (const [name,game] of [['baseline',base],['trained',trained]]) {
      if (game.winner==='REGULAR' && game.winningSeat===focus) row[name+'Wins']++
      const first=game.events.find(e=>e.seat===focus && e.basis==='speculation')
      if (first?.correct) row[name+'Correct']++
      if (name==='baseline' && first) row.guesses++
    }
  }
  results.push(row)
  console.error(row)
}
console.log(JSON.stringify({fields,weights,examples:rows.length,results},null,2))
