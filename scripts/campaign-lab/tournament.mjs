// One compact JSON record per line on stdout. Pipe to gzip to keep a compressed archive.
import { once } from 'node:events'
import { tables } from './agent.mjs'
import { simulate } from './simulation.mjs'

const count = Number(process.argv[2] ?? 9)
const first = Number(process.argv[3] ?? 0)
if (!Number.isInteger(count) || count<1 || count>10000 ||
    !Number.isInteger(first) || first<0 || first+count>0x80000000) {
  throw new RangeError('Expected 1–10000 cases and a nonnegative signed 32-bit seed range')
}
const totals = {}
for (let seed=first; seed<first+count; seed++) {
  const size=tables[seed%tables.length]
  const record=simulate(seed,size)
  const row=totals[size] ??= {cases:0, detectives:0, joker:0, guesses:0, correct:0}
  row.cases++
  if (record.winner==='JOKER') row.joker++
  else if (record.winner==='REGULAR') row.detectives++
  else throw new Error('Unrecognised engine verdict')
  for (const e of record.events) if (e.mystery) {
    row.guesses++
    if (e.correct) row.correct++
  }
  if (!process.stdout.write(JSON.stringify(record)+'\n')) await once(process.stdout,'drain')
}
console.error(JSON.stringify(totals))
