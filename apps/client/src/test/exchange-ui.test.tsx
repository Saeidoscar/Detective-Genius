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
