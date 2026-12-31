// DG-ARENA-TRAIN-03 measurement harness: drives the playable campaign, collects
// interviews in both languages and checks the disclosure invariants.
// Run: npx vite-node scripts/train03-report.mts > /tmp/train03.json
import {deal, levels, mysteries, career, reply} from '../src/campaign/case'
import {loadLocalEngine} from '../src/engine/localEngine'
import {PORTRAITS} from '../src/state/profile'
import {buildContext, clauses, leadsFor, say} from '../src/campaign/dialogue'
import {writeFileSync} from 'node:fs'

const engine = await loadLocalEngine()
const stats = {games:0, interviews:0, samples: [] as string[], lines:0, quoted:0, hintShown:0, hintWithheld:0,
  duplicates:0, leaks:0, ungrounded:0, compareOpen:0, compareRefused:0, budgetViolations:0}
const transcripts: {lang:string, level:number, seed:number, peer:string, turns:string[]}[] = []
const seen = new Map<string, Set<string>>()
const inSession = new Map<string, Set<string>>()

const scan = (text: string, forbidden: string[]) => {
  if (/ref-\d+/.test(text)) return 'ref'
  return forbidden.find((f) => f && text.includes(f)) ?? ''
}

for (const fa of [false, true]) {
  for (let level = 0; level < levels.length; level++) {
    for (const seed of [11, 29, 47]) {
      const game = deal(engine, {level, seed, fa, moves: [
        {kind:'questions', lines: fa
          ? ['نزدیک ایستگاه چی دیدی؟','آخرین بار کی رو دیدی؟','ساعت چند رسیدی؟']
          : ['What did you see near the station?','Who did you see last?','When did you arrive?']},
        {kind:'answers', lines: fa
          ? ['پشت ایستگاه بودم، کمی بعد از نیمه‌شب.','سرد بود.','نگهبان رو از دور دیدم.']
          : ['I was behind the station, a little after midnight.','It was cold.','I saw the guard from a distance.']}]},
        PORTRAITS, {})
      stats.games++
      const v = game.view()
      const answersBefore = JSON.stringify(v.myAnswers)
      const peers = v.players.filter((p) => p.id !== game.me)
      const forbidden = [String(seed), ...peers.map((p) => p.nickname)]
      const turns: string[] = []
      inSession.clear()
      for (const peer of peers) {
        stats.interviews++
        const allLeads = game.leads(peer.id, fa)
        const hint = game.hint(peer.id, fa)
        stats.lines++
        if (hint.withheld) stats.hintWithheld++
        else {
          stats.hintShown++
          if (hint.quote && !allLeads.some((l) => l.clause.quote === hint.quote)) stats.ungrounded++
        }
        if (scan(hint.text, forbidden)) stats.leaks++
        turns.push(`  ${fa ? 'کارآگاه' : 'You'}: ${fa ? 'چه چیزی می‌تونی بگی؟' : 'What would you share?'}`)
        turns.push(`  ${peer.nickname}: ${hint.text}`)
        const second = game.hint(peer.id, fa)
        if (!second.withheld) stats.budgetViolations++
        // the UI hides a lead once its detail was volunteered, so it is not asked twice
        const leads = allLeads.filter((l) => l.clause.quote !== hint.quote)
        for (const lead of leads.slice(0, 2)) {
          const said = game.speak(peer.id, 'stood-out', lead.id, fa)
          const why = game.speak(peer.id, 'why', lead.id, fa)
          stats.lines += 2
          if (said.clause && !said.text.includes(said.clause.quote)) stats.ungrounded++
          else if (said.clause) stats.quoted++
          if (why.clause && !why.text.includes(why.clause.quote)) stats.ungrounded++
          for (const text of [said.text, why.text]) if (scan(text, forbidden)) stats.leaks++
          // a repeat within one interview: same sentence to the same peer twice
          const said2 = inSession.get(peer.id) ?? new Set<string>()
          for (const [tag, line] of [['stood-out', said.text], ['why', why.text]] as const) {
            if (said2.has(line)) {
              stats.duplicates++
              if (stats.samples.length < 6) stats.samples.push(`${tag} ${lead.id} | ${line}`)
            }
            said2.add(line)
          }
          inSession.set(peer.id, said2)
          turns.push(`  ${fa ? 'تو' : 'You'}: ${lead.question}`)
          turns.push(`  ${peer.nickname}: ${said.text}`)
          turns.push(`  ${fa ? 'تو' : 'You'}: ${fa ? 'از کجا می‌گی؟' : 'Why?'}`)
          turns.push(`  ${peer.nickname}: ${why.text}`)
        }
        for (const kind of new Set(leads.map((l) => l.clause.kind))) {
          const r = game.compare(peer.id, kind, fa)
          if (r.enabled) stats.compareOpen++
          else { stats.compareRefused++; if (r.text) stats.leaks++ }
          if (scan(r.text, forbidden)) stats.leaks++
        }
        const cmp = game.compare(peer.id, 'place', fa)
        if (cmp.enabled) stats.compareOpen++
        else { stats.compareRefused++; if (cmp.text) stats.leaks++ }
        if (scan(cmp.text, forbidden)) stats.leaks++
      }
      if (JSON.stringify(game.view().myAnswers) !== answersBefore) stats.ungrounded++
      if (level === 0 && seed === 11) transcripts.push({lang: fa ? 'fa' : 'en', level, seed, peer: peers[0]!.nickname, turns})
    }
  }
}

// Answer-phase relevance: personal questions must not come back as a stock place/object line.
const personal = {
  en: ['Why did you change your mind?','What do you regret?','What are your habits?','Would you have run?','Do you trust people easily?'],
  fa: ['چرا نظرت عوض شد؟','از چی پشیمونی؟','عادت‌هات چیه؟','اگه جای اون بودی فرار می‌کردی؟','به آدم‌ها زود اعتماد می‌کنی؟'],
}
const relevance: Record<string, {asked:number, relevant:number, irrelevant:string[]}> = {}
for (const [lang, questions] of Object.entries(personal)) {
  const fa = lang === 'fa'
  const row = {asked: 0, relevant: 0, irrelevant: [] as string[]}
  for (const q of questions) {
    for (const slot of [0, 1]) {
      const a = reply(q, fa ? 'ایستگاه' : 'the station', fa ? 'کلید برنجی' : 'a brass key', fa, slot, (l) => l[0]!)
      row.asked++
      if (!/^Behind |^Just after |^The guard |^I saw |^پشت |^بعد از بسته |^نگهبان |^یه /.test(a)) row.relevant++
      else row.irrelevant.push(`${q} -> ${a}`)
    }
  }
  relevance[lang] = row
}

const immutable = stats.ungrounded === 0

// Two counterfactuals, printed as before/after pairs for the report.
const base = {speaker: 'ref-2', listener: 'ref-1', testimony: [
  {question: 'Where were you?', answer: 'Behind the pier, just after midnight.'},
  {question: 'Who did you see?', answer: 'The guard from the bakery.'}] as {question:string,answer:string}[],
  original: [{question: 'Q', answer: 'A blue pen near the bank'}], shared: [], listenerHeard: [] as ReturnType<typeof clauses>,
  hints: {} as Record<string, number>, consentGiven: false, limit: 1}
const lead = leadsFor(buildContext(base), false)[0]!
const hiddenChanged = buildContext({...base,
  original: [{question: 'Q', answer: 'A red scarf at the hotel, three in the morning'}] as {question:string,answer:string}[],
  listenerHeard: clauses([{question: '', answer: 'Someone said the courthouse was open.'}], 'public', 'ref-9')})
const hiddenLead = leadsFor(hiddenChanged, false)[0]!
const visibleChanged = leadsFor(buildContext({...base, testimony: [
  {question: 'Where were you?', answer: 'Behind the theatre, just before noon.'},
  {question: 'Who did you see?', answer: 'The clerk from the library.'}]}), false)[0]!
const counterfactuals = [
  {name: 'hidden dossiers + third-party message change', before: say('cautious', 'stood-out', false, lead.clause), after: say('cautious', 'stood-out', false, hiddenLead.clause)},
  {name: 'selected visible detail changes', before: say('cautious', 'stood-out', false, lead.clause), after: say('cautious', 'stood-out', false, visibleChanged.clause)},
]

console.log(JSON.stringify({stats, relevance, immutable, counterfactuals, transcripts, levels: levels.length, mysteries: mysteries.length,
  careerSample: career({won: 3, contacts: {}})}, null, 1))

if (process.argv.includes('--md')) {
  const md = ['# DG-ARENA-TRAIN-03 transcripts', '']
  for (const t of transcripts) {
    md.push(`## ${t.lang === 'fa' ? 'Persian (fa)' : 'English (en)'} · case ${t.level + 1} · seed ${t.seed}`, '')
    md.push('```')
    md.push(...t.turns)
    md.push('```', '')
  }
  md.push('## Counterfactuals', '')
  for (const c of counterfactuals) md.push(`- **${c.name}**`, `  - before: ${c.before}`, `  - after: ${c.after}`)
  writeFileSync('/tmp/train03-transcripts.md', md.join('\n'))
}
