import {expect,it,describe} from 'vitest'
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react'
import {I18nextProvider} from 'react-i18next'
import i18n,{setLanguage} from '../i18n'
import Campaign from '../campaign/Campaign'
import {career,deal,levels,mysteries,type Case} from '../campaign/case'
import {PORTRAITS} from '../state/profile'
import {loadLocalEngine} from '../engine/localEngine'
import {buildContext,clauses,hintable,leadsFor,say} from '../campaign/dialogue'
import {createElement} from 'react'

// Fixtures written for this test only. They are not shipped lines: the mission's
// shutter/timing example lives here as an unseen fixture, not as a universal template.
const fixtures = [
  {lang:'en',pairs:[
    {question:'When did you leave the theatre?',answer:'The shutters were already down when I got there.'},
    {question:'Who did you speak to?',answer:'Nobody. I saw the guard at the station, and the station was empty.'},
    {question:'What did you carry?',answer:'A brass key.'}]},
  {lang:'fa',pairs:[
    {question:'چه ساعتی از سالن تئاتر رفتی؟',answer:'وقتی رسیدم، کرکره‌ها پایین بود.'},
    {question:'با کی حرف زدی؟',answer:'هیچ‌کس. نگهبان ایستگاه رو دیدم، ولی ایستگاه خالی بود.'},
    {question:'چی همراهت بود؟',answer:'کلید برنجی.'}]},
]

describe('clue extraction',()=>{
  it('finds a timing mismatch in the wording, in both languages',()=>{
    const en=clauses(fixtures[0]!.pairs,'testimony','t-ref-1')
    expect(en.some(c=>c.kind==='time'&&c.quote.includes('shutters'))).toBe(true)
    const fa=clauses(fixtures[1]!.pairs,'testimony','t-ref-2')
    expect(fa.some(c=>c.kind==='time')).toBe(true)
  })

  it('keeps negation instead of dropping the "not"',()=>{
    const out=clauses([{question:'Did you see anyone?',answer:'I did not see anyone before midnight.'}],'testimony','t-ref-3')
    const denial=out.find(c=>c.quote.includes('did not'))
    expect(denial?.kind).toBe('denial')
    expect(denial?.quote).toContain('not')
  })

  it('only quotes substrings that exist verbatim in the answer',()=>{
    for(const set of fixtures) for(const clause of clauses(set.pairs,'testimony','t-ref-4')){
      expect(set.pairs.some(p=>p.answer.includes(clause.quote))).toBe(true)
    }
  })

  it('does not quote a one-word answer in full',()=>{
    const out=clauses([{question:'Anything else?',answer:'No.'}],'testimony','t-ref-5')
    expect(out).toEqual([])
  })

  it('survives malicious markup and mixed scripts without inventing content',()=>{
    const out=clauses([{question:'Where?',answer:'<img src=x onerror=alert(1)> near the pier, ۳ بامداد'}],'testimony','t-ref-6')
    expect(out.length).toBeGreaterThan(0)
    for(const clause of out) expect(clause.quote).toContain('<img src=x onerror=alert(1)>')
  })

  it('is deterministic for a repeated call',()=>{
    expect(clauses(fixtures[0]!.pairs,'testimony','t-ref-7')).toEqual(clauses(fixtures[0]!.pairs,'testimony','t-ref-7'))
  })
})

describe('disclosure bounds',()=>{
  const ledger={}
  const base={speaker:'ref-2',listener:'ref-1',testimony:fixtures[0]!.pairs,original:[{question:'Q',answer:'A second sheet with a blue pen and 11 pm'}],shared:[],listenerHeard:[],hints:ledger,consentGiven:false,limit:1}

  it('withholds the assigned original before any consent',()=>{
    const context=buildContext(base)
    expect(context.allowed.every(c=>c.relation!=='original')).toBe(true)
    expect(context.withheld.some(c=>c.relation==='original')).toBe(true)
  })

  it('allows the original only after a completed exchange',()=>{
    const context=buildContext({...base,consentGiven:true,shared:base.original})
    expect(context.sharesFile).toBe(true)
    expect(context.allowed.some(c=>c.relation==='shared')).toBe(true)
  })

  it('volunteers at most one small detail, and never a denial or a fragment',()=>{
    const context=buildContext(base)
    const candidates=context.allowed.filter(hintable)
    for(const clause of candidates){
      expect(clause.kind).not.toBe('denial')
      const words=clause.quote.split(/\s+/).length
      expect(words).toBeGreaterThanOrEqual(3)
      expect(words).toBeLessThanOrEqual(18)
    }
  })

  it('marks an inference as uncertain and a fact as certain',()=>{
    const [certain]=clauses([{question:'q',answer:'Just after the theatre closed.'}],'testimony','t-ref-8')
    const [vague]=clauses([{question:'q',answer:'Something felt wrong to me.'}],'testimony','t-ref-9')
    expect(certain?.certain).toBe(true)
    expect(vague?.certain).toBe(false)
  })
})

describe('counterfactuals',()=>{
  const testimony=fixtures[0]!.pairs
  const base={speaker:'ref-2',listener:'ref-1',testimony,original:[{question:'Q',answer:'A blue pen at 11 pm near the bank'}],shared:[],listenerHeard:[],hints:{},consentGiven:false,limit:1}

  it('ignores hidden roles, other dossiers and third-party messages',()=>{
    const plain=buildContext(base)
    const noisy=buildContext({...base,
      original:[{question:'Q',answer:'A different hidden sheet entirely: the hotel, 3 am, a red scarf'}],
      listenerHeard:clauses([{question:'',answer:'Someone said the courthouse was open.'}],'public','ref-9')})
    const lead=leadsFor(plain,false)[0]!
    expect(say('cautious','stood-out',false,lead.clause)).toBe(say('cautious','stood-out',false,leadsFor(noisy,false)[0]!.clause))
  })

  it('changes when the selected visible detail changes',()=>{
    const first=leadsFor(buildContext(base),false)[0]!
    const second=leadsFor(buildContext({...base,testimony:[fixtures[0]!.pairs[2]!]}),false)[0]!
    expect(first.clause.quote).not.toBe(second.clause.quote)
    expect(say('direct','stood-out',false,first.clause)).not.toBe(say('direct','stood-out',false,second.clause))
  })

  it('offers a comparison only when both sides hold that kind of detail',async()=>{
    const engine=await loadLocalEngine()
    const game=deal(engine,{level:0,seed:404,fa:false,moves:[
      {kind:'questions',lines:['Where were you?','When was that?','Who did you see?']},
      {kind:'answers',lines:['Behind the pier, just after midnight.','It was cold.','A guard, briefly.']}]},PORTRAITS,{})
    const peer=game.view().players.find(p=>p.id!==game.me)!.id
    const kinds=['time','place','object','person','number','denial','other'] as const
    const open=kinds.map(k=>[k,game.compare(peer,k,false)] as const)
    expect(open.some(([,r])=>r.enabled)).toBe(true)
    // my own first answer has no denial in it, so that comparison stays shut even if the peer has one
    expect(game.compare(peer,'denial',false).enabled).toBe(false)
    for(const [kind,r] of open){
      if(!r.enabled) expect(r.text).toBe('')
      else expect(r.text).toContain('a '+
        ({time:'time',place:'place',object:'an object',person:'person',number:'number',denial:'denial',other:'detail'}[kind]).replace('a an','an'))
    }
  },30000)

  it('asks for one volunteer detail per pair and never repeats it',async()=>{
    const engine=await loadLocalEngine()
    const game=deal(engine,{level:0,seed:512,fa:false,moves:[
      {kind:'questions',lines:['Where did you go?','When was this?','Who was there?']},
      {kind:'answers',lines:['Behind the pier, just after midnight.','It was cold.','A guard, briefly.']}]},PORTRAITS,{})
    const peer=game.view().players.find(p=>p.id!==game.me)!.id
    const leads=game.leads(peer,false)
    expect(leads.length).toBeGreaterThan(0)
    expect(leads.length).toBeLessThanOrEqual(3)
    const first=game.hint(peer,false)
    const second=game.hint(peer,false)
    expect(first.withheld).toBe(false)
    expect(second.withheld).toBe(true)
    expect(game.hints()).toEqual({[Object.keys(game.hints())[0]!]:1})
    const said=game.speak(peer,'stood-out',leads[0]!.id,false)
    expect(said.clause!.quote).toContain(leads[0]!.clause.quote)
  },30000)

  it('keeps the hint bound across a save and reload',async()=>{
    const engine=await loadLocalEngine()
    const file:Case={level:0,seed:512,fa:false,moves:['questions','answers'] as never}
    const first=deal(engine,{level:0,seed:512,fa:false,moves:[
      {kind:'questions',lines:['Where did you go?','When was this?','Who was there?']},
      {kind:'answers',lines:['East','Yesterday','Nobody']}]},PORTRAITS,{})
    const peer=first.view().players.find(p=>p.id!==first.me)!.id
    first.hint(peer,false)
    const saved={level:0,seed:512,fa:false,moves:[
      {kind:'questions',lines:['Where did you go?','When was this?','Who was there?']},
      {kind:'answers',lines:['East','Yesterday','Nobody']}] as Case['moves'],hints:first.hints()}
    const reloaded=deal(engine,saved,PORTRAITS,{})
    const other=reloaded.view().players.find(p=>p.id!==reloaded.me)!.id
    expect(other).toBe(peer)
    expect(reloaded.hint(peer,false).withheld).toBe(true)
    void file
  },30000)

  it('keeps every table size playable and private',async()=>{
    const engine=await loadLocalEngine()
    for(const level of levels.keys()){
      const game=deal(engine,{level,seed:700+level,fa:level%2===1,moves:[]},PORTRAITS,{})
      game.play({kind:'questions',lines:['Which door?','What time?','Who was there?']})
      game.play({kind:'answers',lines:['A','B','C']})
      const peer=game.view().players.find(p=>p.id!==game.me)!.id
      expect(game.copy(peer)).toBeUndefined()
      const leads=game.leads(peer,level%2===1)
      for(const lead of leads) expect(lead.clause.relation).toBe('testimony')
      // A comparison is a sentence about two disclosed details or it is nothing.
      for(const kind of ['time','place','object','person'] as const){
        const out=game.compare(peer,kind,level%2===1)
        if(out.enabled) expect(out.text.length).toBeGreaterThan(0)
        else expect(out.text).toBe('')
        expect(out.text).not.toMatch(/ref-\d+/)
      }
    }
  },60000)

  it('keeps personal testimony available for all four mysteries',async()=>{
    const engine=await loadLocalEngine()
    const game=deal(engine,{level:0,seed:801,fa:false,moves:[]},PORTRAITS,{})
    game.play({kind:'questions',lines:['What did you see near the station?','Who did you see last?','When did you arrive?']})
    game.play({kind:'answers',lines:['By the door','The guard','Just after nine']})
    expect(mysteries.length).toBe(4)
    for(const mystery of mysteries) expect(game.view().solvedChallenges).not.toContain(mystery)
  },30000)
})

describe('privacy in the playable UI',()=>{
  it('never renders another seat dossier, and never leaks a ref or a seat id',async()=>{
    localStorage.clear()
    await setLanguage('en')
    render(createElement(I18nextProvider,{i18n},createElement(Campaign,{exit:()=>{}})))
    fireEvent.click(screen.getByRole('button',{name:/Case 1 /}))
    await screen.findByText('Seal questions',{}, {timeout:15000})
    fireEvent.click(screen.getByRole('button',{name:/Use suggested/}))
    fireEvent.click(screen.getByRole('button',{name:/Seal questions/}))
    screen.getAllByRole('textbox').forEach((el,i)=>fireEvent.change(el,{target:{value:'Witness '+i}}))
    fireEvent.click(screen.getByRole('button',{name:/Open the case/}))
    fireEvent.click(document.querySelector('.office .p-letters')!)
    const body=document.body.textContent??''
    expect(body).not.toMatch(/ref-\d+/)
    expect(body).not.toMatch(/\bseed\b/i)
    const panel=screen.getByLabelText('Correspondence')
    fireEvent.change(within(panel).getByRole('textbox'),{target:{value:'Any family connection?'}})
    fireEvent.click(within(panel).getByRole('button',{name:/Send letter/}))
    await waitFor(()=>expect(within(panel).getByRole('log')).toBeInTheDocument())
    const logEl=within(panel).getByRole('log')
    const log=logEl.textContent??''
    expect(log.length).toBeGreaterThan(0)
    expect(log).not.toMatch(/ref-\d+/)
    // mixed-script lines are isolated so a Persian quote cannot reorder the Latin sentence
    expect(logEl.querySelector('p[dir="auto"]')).toBeTruthy()
    const offers=screen.getAllByRole('button',{name:/Send letter/})
    expect(offers[0]).toBeDisabled()
  },30000)

  it('ships no hint text into the saved case',async()=>{
    localStorage.clear()
    const engine=await loadLocalEngine()
    const file:Case={level:0,seed:913,fa:true,moves:[]}
    const game=deal(engine,file,PORTRAITS,{})
    game.play({kind:'questions',lines:['کجا بودی؟','کی بود؟','چه ساعتی؟']})
    game.play({kind:'answers',lines:['شرق','هیچ‌کس','دیر']})
    const peer=game.view().players.find(p=>p.id!==game.me)!.id
    game.hint(peer,true)
    const stored=JSON.stringify(file)
    expect(stored).not.toMatch(/quote|shutters|کرکره/)
    expect(career().won).toBe(0)
  },30000)
})
