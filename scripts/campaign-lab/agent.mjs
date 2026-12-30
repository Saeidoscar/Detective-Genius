// Offline research only. No game state, player data, storage, network or host intent API.
export const tables = Object.freeze(Array.from({length:9}, (_,i)=>4+2*i))

// Synthetic bilingual negotiations. A promise is not a grant. A model never accepts for a human.
const lessons = [
  ['pressure','Send yours first or I walk.','اول تو بفرست وگرنه می‌روم.'],
  ['pressure','Hurry up. Show me your file now.','زود باش، همین حالا مدارکت را نشان بده.'],
  ['question','What would convince you?','چه چیزی قانعت می‌کند؟'],
  ['question','Why should I trust you?','چرا باید به تو اعتماد کنم؟'],
  ['proposal','Shall we compare our dossiers?','مدارکمان را با هم مقایسه کنیم؟'],
  ['proposal','I can offer a fair exchange.','یک پیشنهاد برای تبادل مدارک دارم.'],
]
const tokens = s => s.normalize('NFKC').toLowerCase().replaceAll('ي','ی').replaceAll('ك','ک')
  .match(/[\p{L}\p{M}\u200c]+/gu) ?? []

// A separate multinomial classifier per synthetic seat. No free-text training entry point.
export function trainSeat(lessonIds = lessons.map((_,i)=>i)) {
  const counts = new Map()
  const vocabulary = new Set()
  for (const id of new Set(lessonIds)) {
    if (!Number.isInteger(id) || !lessons[id]) throw new RangeError('Unknown synthetic lesson')
    const [label,...lines] = lessons[id]
    const row = counts.get(label) ?? {total:0, words:new Map()}
    for (const word of lines.flatMap(tokens)) {
      vocabulary.add(word)
      row.words.set(word,(row.words.get(word) ?? 0)+1)
      row.total++
    }
    counts.set(label,row)
  }
  return function respond(line,language='en') {
    if (typeof line !== 'string' || line.length>400) throw new TypeError('Expected one short line')
    const known = tokens(line).filter(w=>vocabulary.has(w))
    const scores = Array.from(counts,([label,row])=>({
      label, score:known.reduce((sum,w)=>sum+Math.log(((row.words.get(w)??0)+1)/(row.total+vocabulary.size)),0)
    })).sort((a,b)=>b.score-a.score)
    const choice = !known.length || scores.length<2 || scores[0].score-scores[1].score<0.4
      ? 'clarify' : scores[0].label
    const replies = {
      pressure:['I’ll pass. I don’t share under pressure.','نه، با عجله تصمیم نمی‌گیرم.'],
      question:['Give me a reason to trust you first.','اول بگو چرا باید به تو اعتماد کنم.'],
      proposal:['What do you expect to learn from mine?','از مدارک من دنبال چه سرنخی می‌گردی؟'],
      clarify:['What do you have in mind?','چه پیشنهادی داری؟'],
    }
    return {choice,reply:replies[choice][language==='fa'?1:0]}
  }
}

// An optional assistant can point to matching text, never attribute authorship.
// Call with the seat's own questions and already-visible Q&A only.
export function matchingQuestions(myQuestions, visibleQuestions) {
  const own = new Set(myQuestions.map(q=>q.normalize('NFC').trim()).filter(Boolean))
  return visibleQuestions.flatMap((q,i)=>own.has(q.normalize('NFC').trim()) ? [i] : [])
}

// Pure campaign projection for simulated, host-adjudicated results. No economy writes.
// Trial scoring: one reputation point per distinct won stage. Losing leaves that stage replayable.
export function campaign(results) {
  let wins=0
  const seen=new Set()
  for (const {caseId,seats,won} of results) {
    if (typeof caseId!=='string' || !caseId || typeof won!=='boolean') throw new TypeError('Invalid result')
    if (seen.has(caseId)) continue
    if (wins>=tables.length || seats!==tables[wins]) throw new RangeError('Unexpected stage')
    seen.add(caseId)
    if (won) wins++
  }
  return {reputation:wins,next:tables[wins]??null}
}
