import { fireEvent,render,screen,waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { expect,it,vi } from 'vitest'
import i18n,{setLanguage} from '../i18n'
import Campaign from '../campaign/Campaign'
import {career} from '../campaign/case'

it('starts, pauses, resumes and closes a case without giving credit for a loss',async()=>{
  localStorage.clear()
  await setLanguage('en')
  const click=(name:RegExp)=>fireEvent.click(screen.getByRole('button',{name}))
  render(<I18nextProvider i18n={i18n}><Campaign exit={vi.fn()}/></I18nextProvider>)
  click(/Case 1 /)
  await screen.findByText('Seal questions',{}, {timeout:15000})
  click(/Use suggested/)
  click(/Seal questions/)
  screen.getAllByRole('textbox').forEach((el,i)=>fireEvent.change(el,{target:{value:'Witness '+i}}))
  click(/Open the case/)
  fireEvent.click(document.querySelectorAll(".campaign nav button")[1]!)
  click(/Offer exchange/)
  click(/Save & leave/)
  click(/Resume/)
  await waitFor(()=>expect(screen.getByText('My dossier')).toBeInTheDocument())
  click(/Deduce/)
  const confirm=vi.spyOn(window,'confirm').mockReturnValue(true)
  try {
    click(/End round/)
    expect(screen.getByText(/You’re out|Case closed/)).toBeInTheDocument()
    expect(career().won).toBe(0)
    expect(career().active).toBeUndefined()
  }finally{confirm.mockRestore()}
},30000)

it('solves a real deal from the interview excerpts and unlocks the next case',async()=>{
  localStorage.clear()
  await setLanguage('en')
  const {save,deal,scores,mysteries}=await import('../campaign/case')
  const {PORTRAITS}=await import('../state/profile')
  const {loadLocalEngine}=await import('../engine/localEngine')
  const file={level:0,seed:329,fa:false,moves:[]}
  const game=deal(await loadLocalEngine(),file,PORTRAITS,{})
  game.play({kind:'questions',lines:['Which bus?','Where are you?','When was this?']})
  game.play({kind:'answers',lines:['First','Second','Third']})
  save({won:0,contacts:{},active:file})
  const v=game.view()
  const claims=v.players.filter(p=>p.id!==game.me).flatMap(p=>game.interview(p.id).map((text,kind)=>({peer:p.id,kind,text})))
  const click=(name:RegExp)=>fireEvent.click(screen.getByRole('button',{name}))
  render(<I18nextProvider i18n={i18n}><Campaign exit={vi.fn()}/></I18nextProvider>)
  click(/Resume/)
  await screen.findByText('Deduce')
  click(/Deduce/)
  for (const i of mysteries.keys()){
    fireEvent.change(screen.getByRole('combobox'),{target:{value:scores(v,claims,i)[0]!.id}})
    click(/^Name/)
  }
  expect(screen.getByText('Case solved')).toBeInTheDocument()
  click(/Case files/)
  expect(screen.getByRole('button',{name:/Case 2 /})).toBeEnabled()
  expect(career().won).toBe(1)
},20000)
