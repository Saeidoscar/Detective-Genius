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
