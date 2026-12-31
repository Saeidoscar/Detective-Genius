// One compact JSON record per line on stdout. Pipe to gzip to keep a compressed archive.
import { readFileSync } from 'node:fs'
import { fields, ranker } from './ranking.mjs'
import { once } from 'node:events'
import { tables } from './agent.mjs'
import { simulate } from './simulation.mjs'

const count = Number(process.argv[2] ?? 9)
const first = Number(process.argv[3] ?? 0)
if (!Number.isInteger(count) || count<1 || count>10000 ||
    !Number.isInteger(first) || first<0 || first+count>0x80000000) {
  throw new RangeError('Expected 1–10000 cases and a nonnegative signed 32-bit seed range')
}
const trained = process.argv[4]==='--trained'
if (process.argv[4] && !trained) throw new Error('Unknown tournament option')
const options = {}
if (trained) {
  const model=JSON.parse(readFileSync(new URL('./rival-model.json',import.meta.url),'utf8'))
  if (JSON.stringify(model.fields)!==JSON.stringify(fields) ||
      model.weights.length!==fields.length || !model.weights.every(Number.isFinite))
    throw new Error('Invalid ranking model')
  options.rank=ranker(model.weights)
  options.focus='all'
}
const totals = {}
for (let seed=first; seed<first+count; seed++) {
  const size=tables[seed%tables.length]
  const record=simulate(seed,size,options)
  if (trained) record.policy="rival-v1"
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
