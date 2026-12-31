import {answer,prompts,normalize} from './questions'
import {ledger,evidenceReply,sharedTopic} from './post'
import type { LocalTable } from '../engine/generated/engine.js'
import type { LocalEngineModule } from '../engine/localEngine'
import { parseHostView, type HostView } from '../transport/hostApi'
import { PORTRAITS } from '../state/profile'
import { readStored, writeStored } from '../state/storage'
import {buildContext, clauses, hintable, leadsFor, objects, personaOf, places, say, type Clause, type Context, type Lead} from './dialogue'
import {weights} from '../../../../scripts/campaign-lab/negotiation-policy.v1.json'
import model from '../../../../scripts/campaign-lab/rival-model.json'

export const mysteries = ['Q1_WHO_ANSWERED_MY_QUESTIONS','Q2_WHOSE_QUESTIONS_DID_I_ANSWER',
  'Q3_WHOSE_QUESTIONS_AM_I_HOLDING','Q4_WHOSE_ANSWERS_AM_I_HOLDING']
export const levels = [4,6,8,10,12,14,16,18,20]
const key = 'dg:campaign:1'
export type Move = {kind:'questions'|'answers', lines:string[]} |
  {kind:'next'} | {kind:'guess'|'joker'|'swap', peer:string, index:number}
export type Case = {level:number, seed:number, fa:boolean, moves:Move[],
  // Disclosure budget per speaker/listener pair. Optional: saves written before this
  // field existed replay with an empty ledger, which is the stricter reading.
  hints?:Record<string,number>, edition?:number,
  mail?:Record<string,{body:string,reply:string,matched:boolean}[]>}
export type Career = {won:number, contacts:Record<string,number>, active?:Case}
export function career():Career {
  const c=readStored(key) as Career|null
  if (!c || !Number.isInteger(c.won) || c.won<0 || c.won>9 || !c.contacts) return {won:0,contacts:{}}
  if (c.active && c.active.hints && Object.values(c.active.hints).some(n=>!Number.isInteger(n)||n<0)) delete c.active.hints
  return c
}
export const save=(c:Career)=>writeStored(key,c)

// Habits, regrets, hypotheticals and trust questions are answered from a stable
// fictional temperament, not from the case. Evidence is generated separately (the
// assigned question) and is immutable once submitted; this function only writes the
// reply to a question that was put to this witness.
const temperament = {
  regret: (fa:boolean)=>fa?'بیشتر از جایی که رفتم، از حرفی که نزدم پشیمونم.':'More than where I went, I regret what I did not say.',
  habit: (fa:boolean)=>fa?'معمولاً آخر شب پیاده برمی‌گردم؛ عادتمه.':'I usually walk back late. It is a habit.',
  hypothetical: (fa:boolean)=>fa?'اگه جای اون بودم، همون لحظه می‌رفتم بیرون.':'If it had been me, I would have walked out right then.',
  trust: (fa:boolean)=>fa?'به کسی که بدون مدرک قسم می‌خوره اعتماد نمی‌کنم.':'I trust the paper, not the person who swears on it.',
  unsupported: (fa:boolean)=>fa?'این رو نمی‌دونم؛ چیزی که ندیدم رو حدس نمی‌زنم.':'I do not know that. I will not guess at what I did not see.',
}

function personal(q:string, fa:boolean, slot:number, pick:(list:string[])=>string):string|null {
  const k = /regret|sorry|wish|change(d)? (my|your) mind|عوض کردی|نظرت|پشیمون|افسوس/i.test(q)?'regret'
    : /habit|usually|always|عادت|معمولاً|همیشه/i.test(q)?'habit'
      : /would you|if you|suppose|hypothetical|اگه|اگر|فرض/i.test(q)?'hypothetical'
        : /trust|believe|اعتماد|باور/i.test(q)?'trust'
          : null
  if(!k) return null
  void pick; void slot
  return temperament[k](fa)
}

export function reply(q:string, place:string, item:string, fa:boolean, slot:number, pick:(list:string[])=>string=(l)=>l[0]!) {
  const own = personal(q, fa, slot, pick)
  if (own) return own
  // Only a question this witness can actually answer about the night gets an
  // evidence line. A bare "what" used to be enough, which is how an unrelated object
  // ended up as the answer to a question about changing one's mind.
  if (/where (were|did|have) you|where did you go|کجا (بودی|رفتی|دیدی)/i.test(q)) return fa?'پشت '+place+'، کنار در پشتی.':'Behind '+place+', by the back door.'
  if (/what time|when did|چه ساعتی|چه وقت|کِی |کی بود/i.test(q)) return fa?'بعد از بسته شدن '+place+'.':'Just after '+place+' closed.'
  if (/who did you see|who was (there|last)|چه کسی|کی رو|کیو/i.test(q)) return fa?'نگهبان '+place+' رو دیدم.':'The guard from '+place+'.'
  if (/what did you see|what did you (find|have)|چه دیدی|چی دیدی|چه چیزی دیدی/i.test(q)) return fa?'یه '+item+'، روی زمین.':'I saw '+item+' on the floor.'
  // Anything the witness cannot honestly answer gets a short, explicit "I don't know"
  // rather than a stock place or object line, which is how an unrelated object used to
  // appear as an answer to a question about changing one's mind.
  return [fa?'دقیق یادم نیست.':'I cannot place it precisely.',
    fa?'این رو نمی‌دونم؛ چیزی که ندیدم رو حدس نمی‌زنم.':'I do not know that; I will not guess at what I did not see.'][slot===0?0:1]!
}

export function botEvidence(id:string,claims:Statement[],trades:Pick<ReturnType<typeof ledger>,"files">){
  const heard=claims.filter(c=>c.peer!==id)
  // A granted sheet is evidence, never a statement by the holder.
  for(const copy of trades.files(id)){
    const replies=heard.filter(c=>c.kind===2 && c.text===copy.answers[0])
    if(replies.length===1) heard.push({peer:replies[0]!.peer,kind:1,text:copy.questions[0]!})
  }
  return heard
}
type Statement = {peer:string, kind:number, text:string}
const facts=(v:HostView)=>[v.myQuestions[0]!,v.myAnswers[0]!.questionText,v.myAnswers[0]!.answerText]
const targets=(v:HostView)=>[v.myQuestions[0]!,v.myAnswers[0]!.questionText,
  v.receivedPackages[0]!.questions[0]!,v.receivedPackages[0]!.answers[0]!]
const kinds=[1,0,0,2]

// Same feature order as the lab. Only volunteered excerpts and the acting
// detective's own evidence are available here. IDs are used for grouping only.
export function scores(view:HostView, claims:Statement[], i:number) {
  const text=targets(view)[i], kind=kinds[i]
  return view.players.filter(p=>p.id!==view.playerId).map(({id})=>{
    const own=claims.filter(c=>c.peer===id), rest=claims.filter(c=>c.peer!==id)
    const x=[1,+own.some(c=>c.kind===kind && c.text===text),
      +own.some(c=>c.kind===kind && c.text!==text),
      +rest.some(c=>c.kind===kind && c.text===text),
      +own.some(c=>c.kind!==kind),+own.some(c=>rest.some(d=>d.kind===c.kind && d.text===c.text)),
      1/(view.players.length-1)]
    return {id,score:x.reduce((s,n,j)=>s+n*model.weights[j]!,0)}
  }).sort((a,b)=>b.score-a.score)
}

export function deal(engine:LocalEngineModule, file:Case, names:string[], contacts:Career['contacts']) {
  const {seed,level,fa}=file
  const count=levels[level]!
  if(!count || !Number.isInteger(seed) || !Array.isArray(file.moves)) throw Error('case')
  const table:LocalTable=new engine.LocalTable('1000','s0',seed)
  const ids=Array.from({length:count},(_,i)=>'s'+i)
  let state=seed
  function rand(){ state=(Math.imul(1664525,state)+1013904223)>>>0; return state/4294967296 }
  // Wording draws from its own stream: reading a line, re-asking a hint or reloading
  // must not advance the stream that decides guesses and trades.
  let voice=(seed^0x9e3779b9)>>>0
  function wrand(){ voice=(Math.imul(1103515245,voice)+12345)>>>0; return voice/4294967296 }
  const pick=(list:string[])=>list[Math.floor(wrand()*list.length)]??list[0]!
  function shuffle<T>(list:T[]) {
    for(let i=list.length-1;i>0;i--){
      const j=Math.floor(rand()*(i+1))
      const a=list[i]!;list[i]=list[j]!;list[j]=a
    }
    return list
  }
  const roster=shuffle([...Array.from({length:16},(_,i)=>16+i),1,2,3,4].slice(0,count))
  const sites=shuffle([...places]), items=shuffle([...objects])
  const at=(list:readonly (readonly [string,string])[],i:number)=>list[i%list.length]!
  const read=(id:string)=>{
    const v=parseHostView(JSON.parse(table.view(id)))
    if(!v) throw Error('view')
    return v
  }
  function accept(result:string|null){if(result)throw Error(result)}
  ids.forEach((id,i)=>{
    const k=roster[i]!
    accept(table.addPlayer(id,names[k]!,PORTRAITS[k]!))
    accept(table.setReady(id,true))
  })
  accept(table.start('s0'))
  // Rotate the human into a detective seat after the canonical role draw.
  const me=shuffle([...ids]).find(id=>!read(id).isJoker)!
  const peers=ids.filter(id=>id!==me)
  const person=(id:string)=>roster[ids.indexOf(id)]!
  const claims:Statement[]=[], copies:string[]=[], declined:string[]=[]
  // Both parties receive only the Q&A from the other original. No package IDs.
  if(!file.moves.length) file.edition=2
  const trades=ledger(ids,id=>{
    const {questions,answers}=read(id).receivedPackages[0]!
    return {questions,answers}
  },()=>Number(view().roundState?.currentRound.slice(-1)))
  const mail = file.mail ??= {}
  const relations=new Map<string,number>()
  const thread=(peer:string)=>mail[peer]??[]
  const affinity=(peer:string)=>thread(peer).some(m=>m.matched)?0.18:0
  const tried=new Set<string>()
  let turns=0
  const view=()=>read(me)
  const ended=()=>table.phase()==='FINISHED'||view().isEliminated
  function questions(lines:string[]) {
    if(file.edition && new Set(lines.map(normalize)).size!==3) throw Error('duplicate')
    accept(table.questions(me,lines))
    const draw=prompts(fa,lines,wrand)
    for(const id of peers) {
      const i=ids.indexOf(id), place=at(sites,i)[+fa]
      accept(table.questions(id,file.edition?draw(person(id)):fa?['نزدیک '+place+' چی دیدی؟','آخرین بار کی رو دیدی؟','ساعت چند رسیدی؟']:
        ['What did you see near '+place+'?','Who did you see last?','When did you arrive?']))
    }
  }
  function answers(lines:string[]) {
    for(const id of [me,...peers]){
      const qs=read(id).assignedQuestionsToAnswer
      const i=ids.indexOf(id)
      accept(table.answers(id,qs.map(q=>q.id),id===me?lines:qs.map((q,n)=>
        (file.edition?answer(q.text,fa,person(id)):null)??reply(q.text,at(sites,i+n)[+fa]!,at(items,i+n)[+fa]!,fa,n,pick))))
    }
    for(const peer of ids) {
      const v=read(peer)
      // One public statement per seat. Other excerpts require an interview.
      const kind=person(peer)%3
      claims.push({peer,kind,text:facts(v)[kind]!})
    }
  }
  // One private approach per move. Both decisions use only the acting
  // party's own sheet and a topic explicitly volunteered by the other.
  function approach(){
    if(!file.edition) return
    const active=peers.filter(id=>!read(id).isEliminated)
    const a=active[(seed+turns)%active.length]
    if(!a) return
    const b=active.find(id=>trades.eligible(a,id)&&!relations.has(a+id))
    if(!b) return
    const interested=sharedTopic(read(a).receivedPackages[0]!,read(b).receivedPackages[0]!) && (person(b)%3!==0 || trades.left(b)>1)
    const accepts=interested && (person(a)%3!==0 || trades.left(a)>1)
    relations.set(a+b,accepts?1:-1)
    relations.set(b+a,interested?1:-1)
    if(accepts) trades.grant(a,b)
  }
  function bots() {
    approach()
    const round=view().roundState?.currentRound
    for(const id of shuffle([...peers])) {
      if(ended()||view().roundState?.currentRound!==round) break
      const v=read(id)
      if(v.isJoker||v.isEliminated||rand()>0.34+level*0.065) continue
      // Only material this seat may legitimately use: public statements plus anything
      // an exchange put in its hands. Reading another seat's view here was the leak —
      // a bot could sample facts(read(other)) that nobody had told it.
      const heard=botEvidence(id,claims,trades)
      const options=mysteries.flatMap((m,i)=>v.solvedChallenges.includes(m)?[]:
        scores(v,heard,i).filter(x=>!tried.has(id+m+x.id)).map(x=>({...x,m})))
      const best=options.sort((a,b)=>b.score-a.score)[0]
      if(!best) continue
      const pick=best.score>0 ? best : rand()<(person(id)%3+1)*0.08? options[Math.floor(rand()*options.length)] : undefined
      if(!pick) continue
      accept(table.guess(id,pick.m,pick.id,null,null))
      tried.add(id+pick.m+pick.id)
      if(read(id).pendingWill) accept(table.skipWill(id))
    }
  }
  function act(move:Move) {
    if(ended()) throw Error('closed')
    if(move.kind==='questions') return questions(move.lines)
    if(move.kind==='answers') return answers(move.lines)
    if(move.kind==='next') {
      const deadline=view().roundState!.deadlineEpochMillis
      table.tick(deadline+1)
      for(const id of peers) if(read(id).pendingWill) accept(table.skipWill(id))
      return
    }
    if(!('peer' in move)||!peers.includes(move.peer)) throw Error('peer')
    const {peer,index}=move
    if(move.kind==='swap') {
      if(!trades.eligible(me,peer)||declined.includes(peer)||read(peer).isEliminated) throw Error('exchange')
      const familiar=contacts[PORTRAITS[person(peer)]!]??0
      // Compare the two legal responses. Shared state features cancel.
      const caution=(person(peer)%5)/4.0
      const advantage=weights['action=accept']-weights['action=decline']-weights.cautionXdecline*caution
      const willing=advantage+(file.edition?index/100:0)+Math.min(0.12,familiar*0.04)+(rand()-0.5)*0.6>0
      if(willing) {
        if(!trades.grant(me,peer)) throw Error("limit")
        copies.push(peer)
      }
      else declined.push(peer)
    } else if(move.kind==='joker') accept(table.accuseJoker(me,peer))
    else {
      const mystery=mysteries[index]!
      if(tried.has(me+mystery+peer)) throw Error('repeat')
      accept(table.guess(me,mystery,peer,null,null))
      tried.add(me+mystery+peer)
    }
    turns++
    if(!ended()) bots()
  }
  for(const move of file.moves) act(move)

  // --- Interviews -----------------------------------------------------------
  // Everything below is built from the speaking seat's own view plus the disclosure
  // ledger. `ref` values are session-local counters, so nothing here can learn who
  // wrote a line by parsing an id.
  const hints:Record<string,number>={...(file.hints??{})}
  const refOf=(i:string)=>`ref-${ids.indexOf(i)+1}`
  const pairsOf=(id:string)=>read(id).myAnswers.map(a=>({question:a.questionText,answer:a.answerText}))
  const sheetOf=(id:string)=>{const p=read(id).receivedPackages[0];return p?p.questions.map((q,i)=>({question:q,answer:p.answers[i]??''})):[]}
  const mine=()=>clauses([{question:'',answer:facts(view())[2]??''}],'shared',refOf(me))
  function contextFor(id:string):Context{
    return buildContext({speaker:refOf(id),listener:refOf(me),testimony:pairsOf(id),original:sheetOf(id),
      shared:copies.includes(id)?sheetOf(id):[],
      listenerHeard:claims.filter(c=>c.peer!==id).flatMap(c=>clauses([{question:'',answer:c.text}],'public',refOf(c.peer))),
      hints,consentGiven:copies.includes(id),limit:1})
  }
  const leads=(id:string,faOut:boolean):Lead[]=>peers.includes(id)?leadsFor(contextFor(id),faOut):[]
  // One volunteered detail per speaker/listener per case, through this function only:
  // repeated prompts, reopenings and reloads all share the persisted ledger.
  function hint(id:string,faOut:boolean){
    if(!peers.includes(id)) return {text:'',withheld:true}
    const ctx=contextFor(id), used=hints[`${refOf(id)}>${refOf(me)}`]??0
    const candidate=ctx.allowed.find(c=>hintable(c)&&!ctx.listenerHeard.some(h=>h.quote===c.quote))
    const p=personaOf(person(id))
    if(!candidate||used>=1) return {text:say(p,'hold',faOut),withheld:true}
    hints[`${refOf(id)}>${refOf(me)}`]=used+1; file.hints=hints
    return {text:say(p,'stood-out',faOut,candidate),quote:candidate.quote,withheld:false}
  }
  function compare(id:string,kind:Clause['kind'],faOut:boolean){
    const ctx=contextFor(id), lead=leadsFor(ctx,faOut).find(l=>l.clause.kind===kind)
    const ok=!!lead&&mine().some(c=>c.kind===kind)
    return {text:ok?say(personaOf(person(id)),'compare',faOut,lead.clause):'',enabled:ok}
  }
  function speak(id:string,action:'stood-out'|'why'|'exchange',leadId:string|undefined,faOut:boolean){
    if(!peers.includes(id)) return {text:''}
    const ctx=contextFor(id), lead=leadsFor(ctx,faOut).find(l=>l.id===leadId), p=personaOf(person(id))
    return lead&&action!=='exchange' ? {text:say(p,action,faOut,lead.clause),clause:lead.clause} : {text:say(p,action==='exchange'?'exchange':'hold',faOut)}
  }
  function send(peer:string,body:string){
    if(!peers.includes(peer)||ended()||read(peer).isEliminated||!body.trim()||body.length>400||thread(peer).length>=24) throw Error('letter')
    const key=refOf(peer)+'>'+refOf(me)
    const reply=evidenceReply(read(peer).receivedPackages[0]!,body,person(peer),fa,!!hints[key])
    if(reply.relevant){hints[key]=1;file.hints=hints}
    ;(mail[peer]??=[]).push({body,reply:reply.text,matched:reply.relevant})
  }
  return {view,me,person,ended,claims,copies,declined,thread,send,
    remaining:()=>trades.left(me),canTrade:(id:string)=>trades.eligible(me,id),
    turns:()=>turns,
    interview:(id:string)=>peers.includes(id)?facts(read(id)):[],
    leads, hint, compare, speak,
    hints:()=>({...hints}),
    copy:(id:string)=>copies.includes(id)?read(id).receivedPackages[0]:undefined,
    play(move:Move){
      const action=move.kind==='swap'?{...move,index:Math.round(affinity(move.peer)*100)}:move
      act(action);file.moves.push(action)
    }}
}
