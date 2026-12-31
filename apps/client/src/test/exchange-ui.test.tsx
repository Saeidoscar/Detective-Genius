import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { sendHostIntent } from '../state/activeHost'
import { parseHostView } from '../transport/hostApi'
import Exchange from '../ui/components/Exchange'

vi.mock('../state/activeHost',()=>({sendHostIntent:vi.fn(async()=>true)}))
vi.mock('../ui/components/Society',()=>({useCopy:()=> (english:string)=>english}))
afterEach(()=>{cleanup(); vi.clearAllMocks()})

const host = parseHostView({playerId:'a',phase:'INVESTIGATION',players:[
  {id:'a',nickname:'Ada'},{id:'b',nickname:'Bea'},
]})!
const desk = {match:'case',offers:[],files:[]}
const offer = {id:'one',peer:'b',until:Date.now()+60000,incoming:true}

it('explains consent before sending and allows backing out', async()=>{
  render(<Exchange host={host} desk={desk} contact="b"/>)
  fireEvent.click(screen.getByText('Propose an exchange'))
  fireEvent.click(screen.getByText('Cancel'))
  expect(sendHostIntent).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Propose an exchange'))
  fireEvent.click(screen.getByText(/Offer my original/))
  await waitFor(()=>expect(sendHostIntent).toHaveBeenCalledWith(expect.objectContaining({action:'offer',targetPlayerId:'b'})))
})

it('allows negotiation without consent and handles a stale offer', async()=>{
  const letter = vi.fn()
  render(<Exchange host={host} desk={{...desk,offers:[offer]}} onLetter={letter}/>)
  fireEvent.click(screen.getByText('Write privately'))
  expect(letter).toHaveBeenCalledWith('b')
  expect(sendHostIntent).not.toHaveBeenCalled()
  vi.mocked(sendHostIntent).mockResolvedValueOnce(false)
  fireEvent.click(screen.getByText('Accept and share mine'))
  await screen.findByRole('alert')
  expect(sendHostIntent).toHaveBeenCalledWith(expect.objectContaining({action:'accept',exchangeId:'one'}))
})

it('limits withdrawals to outgoing offers and shows receipts',async()=>{
  const {rerender}=render(<Exchange host={host} desk={{...desk,offers:[{...offer,incoming:false}]}}/>)
  fireEvent.click(screen.getByText('Withdraw'))
  await waitFor(()=>expect(sendHostIntent).toHaveBeenCalledWith(expect.objectContaining({action:'withdraw'})))
  rerender(<Exchange host={host} contact="b" desk={{...desk,files:[{peer:'b',questions:[],answers:[]}]}}/>)
  expect(screen.queryByText('Propose an exchange')).toBeNull()
  expect(screen.getByRole('status').textContent).toContain('Bea')
})

it('opens incoming offers from the desk and ignores expired ones',()=>{
  const open=vi.fn()
  const {rerender}=render(<Exchange host={host} desk={{...desk,offers:[offer]}} onOpen={open}/>)
  fireEvent.click(screen.getByText('Review exchange offer'))
  expect(open).toHaveBeenCalledOnce()
  rerender(<Exchange host={host} desk={{...desk,offers:[{...offer,until:0}]}} onOpen={open}/>)
  expect(screen.queryByRole('status')).toBeNull()
})

// --- the gap E02-A found: decline on screen, no copy before consent, no onward offer

it('declines an incoming offer without filing anything', async()=>{
  render(<Exchange host={host} desk={{...desk,offers:[offer]}}/>)
  expect(screen.queryByText(/Filed under Evidence/)).toBeNull()
  fireEvent.click(screen.getByText('Decline'))
  await waitFor(()=>expect(sendHostIntent).toHaveBeenCalledWith(expect.objectContaining({
    action:'decline', targetPlayerId:'b', exchangeId:'one',
  })))
  // Declining is not accepting: nothing says a dossier was shared.
  expect(screen.queryByText(/Filed under Evidence/)).toBeNull()
})

it('files a copy once, and offers no way to pass it on', async()=>{
  const file = {peer:'b',questions:['q','q2','q3'],answers:['a','a2','a3']}
  const {rerender} = render(<Exchange host={host} desk={desk}/>)
  expect(screen.queryByText(/Filed under Evidence/)).toBeNull()

  rerender(<Exchange host={host} contact="b" desk={{...desk,files:[file]}}/>)
  expect(screen.getByText(/Filed under Evidence/)).toBeTruthy()
  // The only exchange left to propose is an original; a filed copy is not an offer.
  expect(screen.queryByText('Propose an exchange')).toBeNull()
  for (const wording of [/forward/i, /send .*copy/i, /pass .*on/i, /share .*again/i])
    expect(screen.queryByText(wording)).toBeNull()
})

it('gives the Joker the same exchange, with nothing about the role in the intent', async()=>{
  const joker = parseHostView({playerId:'a',phase:'INVESTIGATION',isJoker:true,players:[
    {id:'a',nickname:'Ada'},{id:'b',nickname:'Bea'},
  ]})!
  render(<Exchange host={joker} desk={desk} contact="b"/>)
  fireEvent.click(screen.getByText('Propose an exchange'))
  fireEvent.click(screen.getByText(/Offer my original/))
  await waitFor(()=>expect(sendHostIntent).toHaveBeenCalledWith(expect.objectContaining({action:'offer',targetPlayerId:'b'})))
  const sent = vi.mocked(sendHostIntent).mock.calls[0]![0]
  // `exchangeId` is carried by the component for every action; on an offer it is
  // undefined and disappears in JSON. Nothing else is in the envelope.
  expect(Object.keys(sent).sort()).toEqual(['action','exchangeId','exchangeMatch','targetPlayerId','type'])
  expect(JSON.stringify(sent)).not.toMatch(/joker|role|answerKey/i)
})
