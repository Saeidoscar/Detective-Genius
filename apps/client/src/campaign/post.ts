import limits from '../../../../packages/engine-core/src/jvmMain/resources/exchange-limits.json'
import {personaOf} from './dialogue'

type Sheet={questions:readonly string[],answers:readonly string[]}
export const cap=(n:number,r:number)=>(limits as Record<string,number[]>)[n]?.[r-1]??0

// A trade holds two access rights. Resolve the original only for its grantee.
export function ledger(ids:string[],original:(id:string)=>Sheet,round:()=>number){
  const rights=new Map(ids.map(id=>[id,new Set<string>()]))
  function left(id:string){return Math.max(0,cap(ids.length,round())-(rights.get(id)?.size??0))}
  function eligible(a:string,b:string){
    return a!==b&&rights.has(a)&&rights.has(b)&&!rights.get(a)!.has(b)&&left(a)>0&&left(b)>0
  }
  function grant(a:string,b:string){
    if(!eligible(a,b)) return false
    rights.get(a)!.add(b)
    rights.get(b)!.add(a)
    return true
  }
  return {left,eligible,grant,files:(id:string)=>Array.from(rights.get(id)??[],original)}
}

const topics:[RegExp,string,string][]=[
  [/family|relative|grandma|grandmother|grandpa|mother|father|sister|brother|خانواد|مادر|پدر|خواهر|برادر|مامان|بابا/i,'family','خانواده'],
  [/hero|admire|respect|قهرمان|تحسین|احترام/i,'admiration','تحسین'],
  [/train|station|bus|journey|قطار|ایستگاه|اتوبوس|سفر/i,'travel','سفر'],
  [/letter|note|envelope|نامه|یادداشت|پاکت/i,'correspondence','نامه‌نگاری'],
  [/time|clock|hour|late|when|before|after|ساعت|زمان|بعد|قبل|دیر/i,'timing','زمان'],
  [/guard|witness|نگهبان|شاهد/i,'a witness','شاهد'],
  [/trust|honest|promise|lie\b|اعتماد|صداقت|قول|دروغ/i,'trust','اعتماد'],
  [/child|memory|remember|school|بچگی|کودک|خاطره|مدرسه/i,'memories','خاطره'],
  [/door|window|key|کلید|پنجره|خروج/i,'access','راه ورود'],
  [/money|cash|coin|پول|سکه/i,'money','پول'],
  [/photo|camera|عکس|دوربین/i,'a picture','عکس'],
  [/rain|fog|باران|بارون|مه\b/i,'weather','هوا'],
  [/sound|hear|voice|listen|صدا|شنید|گوش/i,'sound','صدا'],
  [/book|paper|diary|کتاب|کاغذ|دفتر/i,'writing','نوشته'],
]
export function sharedTopic(a:Sheet,b:Sheet){
  const matches=([re]:typeof topics[number],s:Sheet)=>[...s.answers,...s.questions].some(line=>re.test(clean(line)))
  const volunteered=topics.find(t=>matches(t,a))
  return !!volunteered && matches(volunteered,b)
}
const clean=(s:string)=>s.replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/\u200c/g,' ')
export function evidenceReply(sheet:Sheet,body:string,style:number,fa:boolean,spent:boolean){
  const p=personaOf(style), inquiry=clean(body)
  const lines=[...sheet.answers,...sheet.questions].map(clean)
  const lead=topics.find(([re])=>(!body||re.test(inquiry))&&lines.some(line=>re.test(line)))
  const result=(text:string,relevant=false)=>({text,relevant})
  if(spent) return result(fa?'همون یک سرنخ رو دادم. برای جزئیات بیشتر باید پرونده عوض کنیم.':'You have my one hint. For details we’d have to trade.')
  if(!lead) return result(fa?'ربطی به برگه‌م پیدا نکردم. دنبال چه کسی یا چه اتفاقی می‌گردی؟':'I can’t place that in my file. Which person or event do you mean?')
  const topic=lead[fa?2:1]
  return result(fa?
    p==='cautious'?'فقط همین‌قدر بگم که پای «'+topic+'» وسطه. اسم کسی رو نمی‌برم.':
    p==='direct'?'توی پرونده‌م ردّی از «'+topic+'» هست. حاضری تبادل کنیم؟':
    '«'+topic+'» به برگه‌م می‌خوره. سرنخ دیگه‌ای هم داری که تأییدش کنه؟':
    p==='cautious'?'One hint. My file touches on '+topic+'. I’m keeping the rest back.':
    p==='direct'?'There’s something about '+topic+' in my file. Shall we trade?':
    'I see a link to '+topic+'. What else backs it up?',true)
}
