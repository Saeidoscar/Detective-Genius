import {expect,it} from 'vitest'
import {evidenceReply,ledger,cap} from '../campaign/post'
import {normalize,prompts,answer} from '../campaign/questions'
import {loadLocalEngine} from "../engine/localEngine"
import {PORTRAITS} from "../state/profile"
import {botEvidence,deal,levels} from '../campaign/case'

it('resolves only the originals granted to each viewer and counts both parties',()=>{
  let round=1
  const original=(id:string)=>({questions:['question'],answers:[id]})
  const book=ledger(['a','b','c','d'],original,()=>round)
  expect(book.grant('a','b')).toBe(true)
  expect(book.files('c')).toEqual([])
  expect(book.files('d')).toEqual([])
  expect(book.grant('b','a')).toBe(false)
  expect(book.grant('b','c')).toBe(true)
  expect(book.files('c')).toEqual([original('b')])
  expect(book.left('b')).toBe(0)
  expect(book.left('a')).toBe(1)
  expect(book.grant('d','b')).toBe(false)
  round++
  expect(book.grant('d','b')).toBe(true)
  expect(book.files('d')).toEqual([original('b')])
  for(const size of levels)for(const r of [1,2,3])
    expect(cap(size,r)).toBe(Math.min(size-1,Math.ceil(size*(40+r*10)/100)))
})

it('samples unique bilingual questions with relevant authored responses',()=>{
  for(const fa of [true,false])for(const n of levels)for(let seed=1;seed<=3;seed++){
    let x=seed
    const draw=prompts(fa,['Who gets the last slice?'],()=>((x=x*16807%2147483647)/2147483647))
    const lines=Array.from({length:n-1},(_,i)=>draw(i)).flat()
    expect(new Set(lines.map(normalize)).size).toBe(3*(n-1))
    expect(lines.every(q=>answer(q,fa,0)&&answer(q,fa,1))).toBe(true)
  }
  expect(normalize('يک‌ كليد؟')).toBe(normalize('یک کلید'))
})

it('uses all three original pairs, ignores unrelated inquiries and never quotes the private answer',()=>{
  for(const i of [0,1,2])for(const fa of [true,false])for(const style of [0,1,2]){
    const a=['east','west','north']
    const ask=fa?'کسی از خانواده؟':'A relative?'
    const file={questions:['A','B','C'],answers:a}
    expect(evidenceReply(file,ask,style,fa,false).relevant).toBe(false)
    a[i]=fa?'مادربزرگم قهرمان من بود':'My grandmother was my hero'
    const hit=evidenceReply(file,ask,style,fa,false)
    expect(hit.relevant).toBe(true)
    expect(hit.text).not.toContain(a[i])
    expect(evidenceReply(file,'train',style,fa,false).relevant).toBe(false)
    expect(evidenceReply(file,ask,style,fa,true).relevant).toBe(false)
  }
})


it.each([5,8,12])('isolates private exchanges on deal %i',async seed=>{
  const g=deal(await loadLocalEngine(),{level:0,seed,fa:false,moves:[]},PORTRAITS,{})
  g.play({kind:'questions',lines:['One?','Two?','Three?']})
  g.play({kind:'answers',lines:['First','Second','Last']})
  const ids=g.view().players.map(p=>p.id)
  const [partner,observer]=ids.filter(id=>id!==g.me)
  const book=ledger(ids,()=>{throw Error('ungranted read')},()=>1)
  const before=botEvidence(observer!,g.claims,book)
  expect(book.grant(g.me,partner!)).toBe(true)
  expect(botEvidence(observer!,g.claims,book)).toEqual(before)
})
