import type { LocalTable } from '../engine/generated/engine.js'
import type { LocalEngineModule } from '../engine/localEngine'
import { parseHostView, type HostView } from '../transport/hostApi'
import { PORTRAITS } from '../state/profile'
import { readStored, writeStored } from '../state/storage'
import {weights} from '../../../../scripts/campaign-lab/negotiation-policy.v1.json'
import model from '../../../../scripts/campaign-lab/rival-model.json'

export const mysteries = ['Q1_WHO_ANSWERED_MY_QUESTIONS','Q2_WHOSE_QUESTIONS_DID_I_ANSWER',
  'Q3_WHOSE_QUESTIONS_AM_I_HOLDING','Q4_WHOSE_ANSWERS_AM_I_HOLDING']
export const levels = [4,6,8,10,12,14,16,18,20]
const key = 'dg:campaign:1'
export type Move = {kind:'questions'|'answers', lines:string[]} |
  {kind:'next'} | {kind:'guess'|'joker'|'swap', peer:string, index:number}
export type Case = {level:number, seed:number, fa:boolean, moves:Move[]}
export type Career = {won:number, contacts:Record<string,number>, active?:Case}
export function career():Career {
  const c=readStored(key) as Career|null
  if (!c || !Number.isInteger(c.won) || c.won<0 || c.won>9 || !c.contacts) return {won:0,contacts:{}}
  return c
}
export const save=(c:Career)=>writeStored(key,c)

const places=[
  ['the station','ایستگاه'],['the theatre','سالن تئاتر'],['the pier','اسکله'],['the bakery','نانوایی'],
  ['the courthouse','دادگاه'],['the hotel','هتل'],['the park','پارک'],['the pharmacy','داروخانه'],
  ['the gallery','گالری'],['the café','کافه'],['the library','کتابخانه'],['the bridge','پل'],
  ['the market','بازار'],['the museum','موزه'],['the bank','بانک'],['the cinema','سینما'],
  ['the clock tower','برج ساعت'],['the square','میدان'],['the harbour','بندر'],['the school','مدرسه'],
]
const objects=[
  ['a torn ticket','بلیت پاره'],['a silver ring','انگشتر نقره'],['a red scarf','شال قرمز'],['a brass key','کلید برنجی'],
  ['a wet coat','پالتوی خیس'],['a dusty camera','دوربین خاک‌گرفته'],['a blue pen','خودکار آبی'],['a family photo','عکس خانوادگی'],
  ['a torn map','نقشهٔ پاره'],['a chess piece','مهرهٔ شطرنج'],['a paper crane','درنای کاغذی'],['a folded note','یادداشت تاشده'],
  ['a broken watch','ساعت شکسته'],['a black glove','دستکش سیاه'],['a wax seal','مهر مومی'],['a gold coin','سکهٔ طلا'],
  ['a burnt match','کبریت سوخته'],['a blank postcard','کارت‌پستال سفید'],['a glass bead','مهرهٔ شیشه‌ای'],['a violet','گل بنفشه'],
]
function reply(q:string, place:string, item:string, fa:boolean, slot:number) {
  if (/where|کجا/i.test(q)) return fa?'پشت '+place+'، کنار در پشتی.':'Behind '+place+', by the back door.'
  if (/when|time|کی بود|ساعت|چه وقت/i.test(q)) return fa?'بعد از بسته شدن '+place+'.':'Just after '+place+' closed.'
  if (/who|چه کسی|کی رو|کیو/i.test(q)) return fa?'نگهبان '+place+' رو دیدم.':'The guard from '+place+'.'
  if (/what|چی|چه چیزی/i.test(q)) return fa?'یه '+item+'، روی زمین.':'I saw '+item+' on the floor.'
  return (fa?['دقیق یادم نیست. آخرین چیزی که یادمه '+place+' بود.','مطمئن نیستم. فقط یه '+item+' یادمه.','ترجیح می‌دم حدس نزنم.']:
    ['I can only place myself near '+place+'.','All I remember is '+item+'.','I’d rather not guess.'])[slot]!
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
  function shuffle<T>(list:T[]) {
    for(let i=list.length-1;i>0;i--){
      const j=Math.floor(rand()*(i+1))
      const a=list[i]!;list[i]=list[j]!;list[j]=a
    }
    return list
  }
  const roster=shuffle([...Array.from({length:16},(_,i)=>16+i),1,2,3,4].slice(0,count))
  const sites=shuffle([...places]), items=shuffle([...objects])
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
  const shared = new Map<string, {questions:readonly string[],answers:readonly string[]}>()
  const tried=new Set<string>()
  let turns=0
  const view=()=>read(me)
  const ended=()=>table.phase()==='FINISHED'||view().isEliminated
  function questions(lines:string[]) {
    accept(table.questions(me,lines))
    for(const id of peers) {
      const i=ids.indexOf(id), place=sites[i]![+fa]
      accept(table.questions(id,fa?['نزدیک '+place+' چی دیدی؟','آخرین بار کی رو دیدی؟','ساعت چند رسیدی؟']:
        ['What did you see near '+place+'?','Who did you see last?','When did you arrive?']))
    }
  }
  function answers(lines:string[]) {
    for(const id of [me,...peers]){
      const qs=read(id).assignedQuestionsToAnswer
      const i=ids.indexOf(id)
      accept(table.answers(id,qs.map(q=>q.id),id===me?lines:qs.map((q,n)=>
        reply(q.text,sites[i]![+fa]!,items[i]![+fa]!,fa,n))))
    }
    for(const peer of ids) {
      const v=read(peer)
      // One public statement per seat. Other excerpts require an interview.
      const kind=person(peer)%3
      claims.push({peer,kind,text:facts(v)[kind]!})
    }
  }
  function bots() {
    const round=view().roundState?.currentRound
    for(const id of shuffle([...peers])) {
      if(ended()||view().roundState?.currentRound!==round) break
      const v=read(id)
      if(v.isJoker||v.isEliminated||rand()>0.34+level*0.065) continue
      const heard=claims.filter(c=>c.peer!==id)
      for(const other of ids.filter(x=>x!==id)) {
        if(rand()<0.12+level*0.055) facts(read(other)).forEach((text,kind)=>heard.push({peer:other,kind,text}))
      }
      // A shared sheet can link a volunteered reply to its corresponding
      // question. Derive that link only for a unique match in heard testimony.
      const copy=shared.get(id)
      if(copy){
        const replies=heard.filter(c=>c.kind===2 && c.text===copy.answers[0])
        if(replies.length===1) heard.push({peer:replies[0]!.peer,kind:1,text:copy.questions[0]!})
      }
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
      if(copies.includes(peer)||declined.includes(peer)||read(peer).isEliminated) throw Error('exchange')
      const familiar=contacts[PORTRAITS[person(peer)]!]??0
      // Compare the two legal responses. Shared state features cancel.
      const caution=(person(peer)%5)/4.0
      const advantage=weights['action=accept']-weights['action=decline']-weights.cautionXdecline*caution
      const willing=advantage+Math.min(0.12,familiar*0.04)+(rand()-0.5)*0.6>0
      if(willing) {
        const {questions,answers}=view().receivedPackages[0]!
        shared.set(peer,{questions,answers})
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
  return {view,me,person,ended,claims,copies,declined,turns:()=>turns,
    interview:(id:string)=>peers.includes(id)?facts(read(id)):[],
    copy:(id:string)=>copies.includes(id)?read(id).receivedPackages[0]:undefined,
    play(move:Move){act(move);file.moves.push(move)}}
}
