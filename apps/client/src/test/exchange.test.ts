import { expect, it } from 'vitest'
import { parseHostView } from '../transport/hostApi'
import { toServerIntent } from '../transport/onlineApi'
import en from '../i18n/locales/en.json'
import fa from '../i18n/locales/fa.json'

it('offers only a seat and case, never the displayed file', () => {
  expect(toServerIntent({ type:'exchange', action:'offer', targetPlayerId:'b', exchangeMatch:'case' }))
    .toEqual({ type:'EXCHANGE', action:'offer', targetPlayerId:'b', exchangeMatch:'case' })
})

it('rejects broken dossiers and strips unrelated fields', () => {
  const file = { peer:'b', questions:['q','q2','q3'], answers:['a','a2','a3'] }
  const view = parseHostView({ phase:'INVESTIGATION', playerId:'a', exchange:{
    match:'case', offers:[null,{}], files:[null, {...file, answers:[]}, {...file, role:'joker'}],
  }})
  expect(view?.exchange?.files).toEqual([file])
  expect(view?.exchange?.offers).toEqual([])
})

it('can ask every suggestion before any player has acted', () => {
  for (const locale of [en,fa]) for (const [k,v] of Object.entries(locale)) {
    if (k.startsWith('suggest_q_')) {
      expect(v).not.toMatch(/joker|round|whose answer|which mystery|players|جوکر|بازیکن|این دور/i)
      expect(v.length).toBeLessThanOrEqual(120)
    }
  }
})

// --- the gap E02-A found: decline, the absence of a copy, and what a grant may carry

it('declines an incoming offer with the same envelope as every other exchange action', () => {
  expect(toServerIntent({ type:'exchange', action:'decline', targetPlayerId:'b', exchangeMatch:'case', exchangeId:'one' }))
    .toEqual({ type:'EXCHANGE', action:'decline', targetPlayerId:'b', exchangeMatch:'case', exchangeId:'one' })
})

it('grants no copy while an offer is only an offer', () => {
  const view = parseHostView({ phase:'INVESTIGATION', playerId:'a', exchange:{
    match:'case', offers:[{ peer:'b', id:'one', incoming:true, remainingMs:30_000 }], files:[],
  }})
  expect(view?.exchange?.offers).toHaveLength(1)
  expect(view?.exchange?.files).toEqual([])
})

it('carries a seat, a case and a dossier — never a role, an answer key or a third party', () => {
  // A grant is the peer's original dossier. Anything else in the same object is
  // dropped, including the fields that would leak what a role knows. The server
  // builds this object itself (`Exchange.kt`: peer, questions, answers only), so
  // this test is the client's half of the same promise.
  const dossier = { peer:'b', questions:['q','q2','q3'], answers:['a','a2','a3'] }
  const view = parseHostView({ phase:'INVESTIGATION', playerId:'a', exchange:{
    match:'case', offers:[],
    files:[
      { ...dossier, role:'JOKER', isJoker:true, answerKey:['Rose'], hiddenAnswers:['x'], notes:'private' },
      { peer:'b', questions:['q'], answers:['a'] },                        // not a dossier shape
      { peer:'b', questions:['q','q2','q3'], answers:['a','a2','a3'], extra:{ thirdParty:'c' } },
    ],
  }})
  const files = view?.exchange?.files ?? []
  expect(files).toHaveLength(2)                                  // the two dossiers; the stub is dropped
  for (const file of files) expect(Object.keys(file).sort()).toEqual(['answers','peer','questions'])
  expect(JSON.stringify(files)).not.toMatch(/JOKER|answerKey|hiddenAnswers|thirdParty|notes/)

  // And the intent that asks for one carries no field a role could be smuggled in.
  const offer = toServerIntent({ type:'exchange', action:'offer', targetPlayerId:'b', exchangeMatch:'case' })
  expect(Object.keys(offer ?? {}).sort()).toEqual(['action','exchangeMatch','targetPlayerId','type'])
})

it('keeps the original after a copy is granted — a copy is an addition, not a swap', () => {
  const original = { id:'mine', questions:['q','q2','q3'], answers:['a','a2','a3'] }
  const view = parseHostView({
    phase:'INVESTIGATION', playerId:'a',
    receivedPackages:[original],
    exchange:{ match:'case', offers:[], files:[{ peer:'b', questions:['q','q2','q3'], answers:['a','a2','a3'] }] },
  })
  expect(view?.receivedPackages).toHaveLength(1)
  expect(view?.receivedPackages[0]?.id).toBe('mine')
  expect(view?.exchange?.files?.[0]?.peer).toBe('b')
})
