import {useState} from 'react'
import {useTranslation} from 'react-i18next'
import {loadLocalEngine} from '../engine/localEngine'
import {PORTRAITS} from '../state/profile'
import {useLanguage} from '../i18n/useLanguage'
import {Portrait,useCopy} from '../ui/components/Society'
import {career,deal,levels,mysteries,save,type Case,type Career,type Move} from './case'
import './campaign.css'

export default function Campaign({exit}:{exit:()=>void}){
  const l=useCopy(), fa=useLanguage()==='fa'
  const {t}=useTranslation()
  const [book,setBook]=useState(career)
  const [game,setGame]=useState<ReturnType<typeof deal>>()
  const [busy,setBusy]=useState(false)
  const [error,warn]=useState('')
  const [notice,say]=useState('')
  const [saved,written]=useState(true)
  const [peer,select]=useState('')
  const [index,choose]=useState(0)
  const [tab,open]=useState(0)
  const [lead,pickLead]=useState<string|undefined>(undefined)
  const [talk,addTalk]=useState<{mine:boolean,text:string}[]>([])
  const [spent,markSpent]=useState<string[]>([])
  const [lines,write]=useState(['','',''])
  const names=PORTRAITS.map(id=>String(t('avatar_name_'+id)))
  function commit(b:Career){written(save(b));setBook({...b})}
  async function start(file:Case){
    setBusy(true)
    try {
      const session=deal(await loadLocalEngine(),file,names,book.contacts)
      setGame(session)
      select(session.view().players.find(p=>p.id!==session.me)!.id)
      open(0);choose(0);say('');warn('');write(['','',''])
      pickLead(undefined);addTalk([]);markSpent([])
      commit({...book,active:file})
    }catch{warn(l('Could not open this file. Start a new case.','پرونده باز نشد. یک بازی تازه شروع کن.'))}
    finally{setBusy(false)}
  }
  const v=game?.view()
  const finished=game?.ended()
  const won=!!game && v?.winnerPlayerId===game.me
  const name=(id:string)=>v?.players.find(p=>p.id===id)?.nickname
  const back=()=>{setGame(undefined);warn('');say('')}
  function play(move:Move){
    if(!game||!v||!book.active) return
    try{
      game.play(move)
      const next=game.view()
      warn('')
      let message=''
      if(move.kind==='guess') {
        const ok=next.solvedChallenges.includes(mysteries[index]!)
        message=ok?l('Confirmed','درست بود'):l('Wrong lead','حدست اشتباه بود')
        if(ok) choose(Math.max(0,mysteries.findIndex(m=>!next.solvedChallenges.includes(m))))
      }
      if(move.kind==='swap') message=game.copies.includes(peer)?l('Copy filed under Evidence.','رونوشت به مدارک اضافه شد.'):l('They declined.','پیشنهادت رو رد کرد.')
      if(move.kind==='joker') message=next.hasCorrectlyIdentifiedJoker?l('Joker identified.','جوکر رو پیدا کردی.'):l('Wrong accusation.','اتهامت اشتباه بود.')
      if(move.kind==='questions'||move.kind==='answers') {write(['','','']);document.documentElement.scrollTop=0}
      say(message)
      if(game.ended()){
        const contacts={...book.contacts}
        for(const id of game.copies){
          const avatar=PORTRAITS[game.person(id)]!
          contacts[avatar]=(contacts[avatar]??0)+1
        }
        commit({contacts,won:next.winnerPlayerId===game.me?Math.max(book.won,book.active.level+1):book.won})
      }else commit(book)
    }catch(e){
      warn(e instanceof Error && e.message==='repeat'?l('Already ruled out.','این حدس رو قبلاً رد کردی.'):
        l('Check your entry and try again.','ورودی رو بررسی کن و دوباره امتحان کن.'))
    }
  }
  const leads=game&&peer?game.leads(peer,fa):[]
  const chosen=leads.find(l=>l.id===lead)
  function converse(action:'stood-out'|'why'|'exchange'){
    if(!game||!peer) return
    const said=game.speak(peer,action,lead,fa)
    addTalk(t=>[...t,{mine:false,text:said.text}])
    if(action!=='exchange'&&lead) markSpent(s=>s.includes(lead)?s:[...s,lead])
  }
  function volunteer(){
    if(!game||!peer) return
    const hinted=game.hint(peer,fa)
    addTalk(t=>[...t,{mine:false,text:hinted.text}])
    const shown=leads.find(x=>x.clause.quote===hinted.quote)?.id
    markSpent(s=>[...(s.includes('hint')?s:[...s,'hint']),...(shown&&!s.includes(shown)?[shown]:[])])
  }
  const canCompare=!!(game&&peer&&chosen&&game.compare(peer,chosen.clause.kind,fa).enabled)
  const traded=!!game&&(game.copies.includes(peer)||game.declined.includes(peer))
  function compare(){
    if(!game||!peer||!chosen) return
    const out=game.compare(peer,chosen.clause.kind,fa)
    if(out.enabled) addTalk(t=>[...t,{mine:false,text:out.text}])
  }
  const asking=v?.phase==='QUESTION_CREATION'
  const titles=[l('The last train','آخرین قطار'),l('The silent witness','شاهد خاموش'),l('A missing page','صفحهٔ گمشده'),
    l('Midnight call','تماس نیمه‌شب'),l('The second key','کلید دوم'),l('Behind the curtain','پشت پرده'),
    l('The empty chair','صندلی خالی'),l('The double seal','دو مهر'),l('The inner circle','حلقهٔ داخلی')]
  const level=book.active?.level??Math.min(book.won,8)
  const facts=[l('I asked','پرسیدم'),l('They asked me','ازم پرسیدن'),l('My reply','جوابم')]
  const suspects=v?.players.filter(p=>p.id!==game?.me)??[]
  const suspect=suspects.find(p=>p.id===peer)
  const packet=(title:string,p:{questions:readonly string[],answers:readonly string[]})=>
    <article className="folio" key={title}><h3>{title}</h3>{p.questions.map((q,i)=>
      <div key={i}><p dir="auto">{q}</p><strong dir="auto">{p.answers[i]}</strong></div>)}</article>
  return <main className="dg-screen campaign">
    <header><button onClick={game?back:exit}>{game&&!finished?l('Save & leave','ذخیره و خروج'):l('Back','بازگشت')}</button>
      <b>{l('Reputation','اعتبار')} · {book.won}/9</b></header>
    {!saved&&<p role="alert">{l('Storage unavailable. Progress is temporary.','پیشرفت بازی فقط تا وقتی برنامه بازه می‌مونه.')}</p>}
    {error&&<p role="alert">{error}</p>}
    {!game||!v ? <>
      <h1>{l('Society cases','پرونده‌های انجمن')}</h1>
      <p>{l('Play offline. Win each case to unlock the next. Your progress stays on this device.','آفلاین بازی کن. هر برد، پروندهٔ بعدی رو باز می‌کنه. پیشرفتت روی همین دستگاه ذخیره می‌شه.')}</p>
      {book.active&&<div className="resume">
        <button className="ticket" disabled={busy} onClick={()=>start(book.active!)}>{l('Resume','ادامه')} · {titles[level]}</button>
        <button disabled={busy} onClick={()=>{if(confirm(l('Discard this unfinished case?','این پروندهٔ ناتمام پاک بشه؟')))commit({contacts:book.contacts,won:book.won})}}>{l('Abandon case','رها کردن پرونده')}</button>
      </div>}
      <ol>{levels.map((n,i)=><li key={n}>
        <button className="chapter" disabled={busy||!!book.active||i>book.won} onClick={()=>start({level:i,seed:Math.floor(Math.random()*2147483647),moves:[],fa})}>
          <Portrait index={16+i}/><span><small>{l('Case','پرونده')} {i+1} · {n} {l('players','نفر')}</small><br/>{titles[i]}</span>
          <b>{i<book.won?'✓':i===book.won?l('Play','شروع'):l('Locked','قفل')}</b>
        </button></li>)}</ol></>
    :finished?<>
      <h1>{won?l('Case solved','پرونده حل شد'):v.isEliminated?l('You’re out','حذف شدی'):l('Case closed','پرونده بسته شد')}</h1>
      <p>{v.solvedChallenges.length}/4 · {v.gameWinnerType==='JOKER'?l('The Joker wins','جوکر برنده شد'):name(v.winnerPlayerId??'')}</p>
      <button className="ticket" onClick={back}>{l('Case files','فهرست پرونده‌ها')}</button>
    </>:<>
      <h1>{titles[level]}</h1>
      {asking||v.phase==='ANSWERING'?<form onSubmit={e=>{e.preventDefault();play({kind:asking?'questions':'answers',lines:lines.map(x=>x.trim())})}}>
        <h2>{asking?l('Write three distinct questions','سه سؤال متفاوت بنویس'):l('Answer the anonymous letter','به نامهٔ بی‌نام جواب بده')}</h2>
        <p>{l('The first question and reply become interview clues. Rivals can ask about yours too.','سؤال و جواب اول، سرنخ‌های گفت‌وگو می‌شن. بقیه هم می‌تونن دربارهٔ جواب تو بپرسن.')}</p>
        {lines.map((line,i)=><label key={i}>{asking?l('Question','سؤال')+' '+(i+1):v.assignedQuestionsToAnswer[i]?.text}
          <textarea required minLength={asking?5:1} maxLength={asking?300:500} value={line} dir="auto"
            onChange={e=>write(lines.map((s,j)=>j===i?e.target.value:s))}/></label>)}
        {asking&&<button type="button" onClick={()=>write(fa?['نزدیک در خروجی چی دیدی؟','آخرین نفر کی بود؟','ساعت چند رفتی؟']:['What did you see by the exit?','Who was last to leave?','When did you leave?'])}>{l('Use suggested questions','سؤال‌های پیشنهادی')}</button>}
        <button type="submit" className="ticket">{asking?l('Seal questions','مهر و موم سؤال‌ها'):l('Open the case','باز کردن پرونده')}</button>
      </form>:<>
        <div className="ledger">{l('Round','دور')} {v.roundState?.currentRound.slice(-1)} · {v.solvedChallenges.length}/4 · {l('Mistakes left','خطای مجاز')} {v.remainingMistakes}</div>
        <nav>{[l('Evidence','مدارک'),l('Interviews','گفت‌وگو'),l('Deduce','استنتاج')].map((title,i)=>
          <button key={i} aria-pressed={tab===i} onClick={()=>{open(i);say('');warn('')}}>{title}</button>)}</nav>
        <p role="status">{notice}</p>
        {tab===0?<>
          <p>{l('Compare first lines with interviews. Rivals move after a guess, accusation or offer. End the round manually.','خط اول هر مدرک رو با حرف‌های بقیه مقایسه کن. بعد از هر حدس، اتهام یا پیشنهاد، نوبت رقیب‌هاست. پایان دور دست توئه.')}</p>
          <details><summary>{l('Witness statements','گفته‌های شاهدها')}</summary>
            {game.claims.filter(c=>c.peer!==game.me).map(c=><p key={c.peer}><b>{name(c.peer)}</b> · {facts[c.kind]} — <bdi>{c.text}</bdi></p>)}
          </details>
          {packet(l('My dossier','پروندهٔ من'),v.receivedPackages[0]!)}
          {packet(l('My answers','جواب‌های من'),{questions:v.myAnswers.map(a=>a.questionText),answers:v.myAnswers.map(a=>a.answerText)})}
          <article className="folio"><h3>{l('My questions','سؤال‌های من')}</h3>{v.myQuestions.map(q=><p key={q}>{q}</p>)}</article>
          {game.copies.map(id=>packet(l('Copy · ','رونوشت · ')+name(id),game.copy(id)!))}
          {v.publiclyRevealedPackages.map(p=>packet(p.eliminatedPlayerNickname,p))}
        </>:<>
          <label>{l('Detective','کارآگاه')}<select value={peer} onChange={e=>{select(e.target.value);warn('');say('');pickLead(undefined);addTalk([]);markSpent([])}}>
            {suspects.map(p=><option key={p.id} value={p.id}>{p.nickname} · {p.solvedChallengesCount}/4 {p.isEliminated?l('out','حذف‌شده'):''}</option>)}</select></label>
          {tab===1?<>
            <article className="folio"><Portrait index={game.person(peer)}/><h3>{name(peer)} · {l('Past trades','تبادل‌های قبلی')} {book.contacts[suspect!.avatarId]??0}</h3>
              {game.interview(peer).map((s,i)=><div key={i}><small>{facts[i]}</small><p dir="auto">{s}</p></div>)}</article>
            <section aria-label={l('Follow-up','پیگیری')}>
              {leads.map((entry,i)=><button key={entry.id} aria-pressed={lead===entry.id} disabled={spent.includes(entry.id)}
                onClick={()=>pickLead(entry.id)}>{i+1}. {entry.question}</button>)}
              <div className="talk">
                <button disabled={!chosen||spent.includes(lead??'')} onClick={()=>converse('stood-out')}>{l('What stood out?','چی برات عجیب بود؟')}</button>
                <button disabled={!chosen||spent.includes(lead??'')} onClick={()=>converse('why')}>{l('Why?','از کجا می‌گی؟')}</button>
                <button disabled={!canCompare} onClick={compare}>{l('Compare','مقایسه کن')}</button>
              </div>
              <button disabled={spent.includes('hint')||traded} onClick={volunteer}>{l('What would you share?','چی می‌تونی بگی؟')}</button>
              {talk.length>0&&<ol className="talk" role="log" aria-live="polite">
                {talk.map((line,i)=><li key={i}><b>{line.mine?l('You','تو'):name(peer)}</b> <bdi dir="auto">{line.text}</bdi></li>)}
              </ol>}
            </section>
            <p>{l('Offer a copy of your original for theirs. Both keep the originals. Copies cannot be passed on.','اگه هر دو موافق باشید، از اصل پرونده‌ها به هم رونوشت می‌دید. رونوشت قابل انتقال نیست.')}</p>
            <button disabled={suspect?.isEliminated||traded} onClick={()=>play({kind:'swap',index,peer})}>{l('Offer exchange','پیشنهاد تبادل')}</button>
            <button onClick={()=>open(2)}>{l('Review deductions','بررسی حدس‌ها')}</button>
          </>:<>
            {mysteries.map((m,i)=><button key={m} aria-pressed={index===i} disabled={v.solvedChallenges.includes(m)} onClick={()=>choose(i)}>
              {t('v2_mystery_q'+(i+1))} {v.solvedChallenges.includes(m)&&'✓ '+v.solvedSuspects[m]}</button>)}
            <button className="ticket" onClick={()=>play({kind:'guess',peer,index})}>{l('Name','ثبت حدس')} · {name(peer)}</button>
            <button disabled={v.hasCorrectlyIdentifiedJoker} onClick={()=>{if(confirm(l('Accuse this detective of being the Joker?','این کارآگاه رو به جوکر بودن متهم می‌کنی؟')))play({kind:'joker',peer,index})}}>{l('Accuse Joker','اتهام جوکر')}</button>
            <button onClick={()=>{if(confirm(l('End this round and apply eliminations?','دور تموم بشه و حذف‌ها اعمال بشه؟')))play({kind:'next'})}}>{l('End round','پایان دور')}</button>
          </>}
        </>}
      </>}
    </>}
  </main>
}
