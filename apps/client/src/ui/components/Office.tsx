import { Briefing } from './Briefing'
import { useOnline } from '../../state/online'
import { portraitIndex } from '../../state/profile'
import { readStored, writeStored } from '../../state/storage'
import { usesReducedMotion } from '../../state/settings'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HostView } from '../../transport/hostApi'
import { localCaseCode } from '../../state/localGame'
import { useSession } from '../../state/session'
import { equippedAsset, readInventory } from '../../state/cosmetics'
import { ArtIcon, Atmosphere, Portrait, useCopy } from './Society'
import { Telephone } from './Telephone'
import { cue, vibrate } from '../feedback'
import '../../styles/office.css'

const ChatPanel=lazy(()=>import('./ChatPanel').then(m=>({default:m.ChatPanel})))
const Exchange = lazy(() => import('./Exchange'))

type Panel = 'board'|'files'|'notes'|'phone'|'letters'|'club'|'desk'
type Links = Record<string, string[]>
type Mark = 'red' | 'green' | 'yellow' | 'blue'
const marks: Mark[] = ['red','green','yellow','blue']
const symbols = {red:'!',green:'×',yellow:'?',blue:'◆'}
interface Journal { notes: string; links: Links; colors?: Record<string, Mark> }
const blank = (): Journal => ({notes:'',links:{}})
const officeKey = 'dg:v2:office'
const prefix = 'dg:society:'
function read(key:string): Journal {
  try {
    const data = JSON.parse(sessionStorage.getItem(key) || 'null')
    if (typeof data?.notes === 'string' && data?.links && Object.values(data.links).every(v=>Array.isArray(v)&&v.every(x=>typeof x==='string'))) return data
  } catch { /* Memory still works in a restricted browser. */ }
  return blank()
}

export function Office({host, clock, exit, campaign}:{campaign?:(tab:number, peer:string)=>void;host?:HostView; clock?:string; exit?:()=>void}) {
  const l = useCopy()
  const { t } = useTranslation()
  const [panel, setPanel] = useState<Panel|null>(null)
  const contactActions = useRef<HTMLDivElement>(null)
  const [contact,selectContact] = useState('')
  useEffect(()=>{
    if(contact && panel==='club') contactActions.current?.scrollIntoView?.({block:'nearest',behavior:usesReducedMotion()?'auto':'smooth'})
  },[contact,panel])
  const onlineSeats=useOnline(s=>s.seats)
  const seats:Record<string,number>=campaign?{}:onlineSeats
  const [armed,arm]=useState<Panel>()
  const [simorgh, setSimorgh] = useState(() => readStored(officeKey) === 'simorgh')
  const [temporary, setTemporary] = useState(false)
  const [wide,setWide] = useState(false)
  const [file,selectFile] = useState(0)
  const [side,setSide] = useState(1)
  const [ink,setInk] = useState<Mark>('red')
  const meanings = {
    red:l('Suspect','مظنون'),green:l('Ruled out','منتفی'),
    yellow:l('Unsure','نامطمئن'),blue:l('Lead','سرنخ')
  }
  const [hints,setHints] = useState(true)
  const dialog = useRef<HTMLDialogElement>(null)
  const letters = useSession(s=>s.chat.filter(c=>c.recipientId===host?.playerId).length)
  const [seen,setSeen] = useState(0)
  const actionError = useSession(s=>s.actionError)
  const people = host?.players ?? ['Cyrus','Laleh','Jules','Rose','Han','Vera','Arjun','Nora'].map((nickname,i)=>({nickname,id:String(i),isEliminated:false,avatarId:undefined}))
  const key = prefix+JSON.stringify([localCaseCode() ?? host?.roomPin,host?.playerId,host?.receivedPackages[0]?.id])
  const [book, write] = useState(()=>host ? read(key):blank())
  const [unsaved, warn] = useState(false)
  const hand = equippedAsset('signature-style', readInventory())
  const files = host ? [
    ...host.receivedPackages.map(p=>({...p,title:l('My dossier','پروندهٔ من')})),
    ...(host.exchange?.files ?? []).map(p=>({...p,id:'shared:'+p.peer,
      title:l('Shared by ','از طرف ')+(people.find(person=>person.id===p.peer)?.nickname ?? '…')})),
    ...host.publiclyRevealedPackages.map(p=>({...p,id:p.packageId,title:p.eliminatedPlayerNickname})),
  ] : [{
    title:l('The midnight train','قطار نیمه‌شب'),id:'demo',
    questions:[l('What did you leave on the train?','در قطار چه چیزی جا گذاشتی؟'),l('Who has the other key?','کلید دوم دست کیست؟')],
    answers:[l('A green umbrella. It was dry.','یک چتر سبز. خشک بود.'),l('The pianist at the club.','پیانیست باشگاه.')]
  }]
  const current = files[file] ?? files[0]
  // Preserve old writer and answerer links at slots 0 and 1 of each dossier.
  const tag = JSON.stringify(side <= 2 ? ['personal',-side] : [current?.id,side-3])
  const colorKey = (id:string) => JSON.stringify([tag,id])
  function color(id:string): Mark {
    const old = book.colors?.[colorKey(id)]
    return old && marks.includes(old) ? old : 'red'
  }
  const pins = book.links[tag] ?? []
  const labels = {
    board:l('Case board','تابلوی سرنخ‌ها'), files:l('Evidence','مدارک'), desk:l('Terminal','رایانه'),
    phone:campaign?l('Call desk · leave a letter','تماس · ارسال نامه'):l('Telephone','تلفن'), notes:l('Notebook','دفترچه'),letters:l('Letters','نامه‌ها'),club:l('Common Room','سالن عمومی')
  }
  const channels = ['board','files','desk','phone','letters','notes','club'] as const
  const head = l('Office tour','بازدید از دفتر')
  function save(next:Journal) {
    write(next)
    if (host) try {sessionStorage.setItem(key,JSON.stringify(next));warn(false)} catch {warn(true)}
  }
  function toggle(id:string) {
    if (side > 2 && !current) return
    const colors = {...book.colors}
    const next = pins.filter(p=>p!==id)
    if (pins.includes(id) && color(id)===ink) delete colors[colorKey(id)]
    else { next.push(id); colors[colorKey(id)]=ink }
    save({...book,colors,links:{...book.links,[tag]:next}})
    cue(); vibrate()
  }
  function open(next:Panel, peer='') {
    selectContact(peer)
    cue()
    if(campaign && (next==='letters'||next==='phone'||next==='desk')){
      dialog.current?.close?.()
      campaign(next==='desk'?2:1,peer)
      return
    }
    if(next==='desk' && host) {
      dialog.current?.close?.()
      document.getElementById('terminal')?.scrollIntoView({behavior:usesReducedMotion()?'auto':'smooth'})
      return
    }
    setPanel(next)
    if(next==='letters') setSeen(letters)
  }
  useEffect(()=>{
    if(panel) {
      if(!dialog.current?.open) dialog.current?.showModal?.()
      if(dialog.current) {
        if(!dialog.current.open) dialog.current.open=true
        dialog.current.scrollTop=0
      }
    }
  },[panel])
  useEffect(()=>{
    if(host?.pendingWill) {
      dialog.current?.close?.()
      document.getElementById('will-heading')?.scrollIntoView?.({block:'center'})
    }
  },[host?.pendingWill != null])
  const ncol = people.length <= 6 ? 3 : 4
  const rows = 1 + Math.floor((people.length-1) / ncol)
  const board = <div className="pinboard" style={{gridTemplateColumns:'repeat('+ncol+',minmax(0,1fr))'}}>
    <svg aria-hidden="true" viewBox={'0 0 100 '+(rows*100+36)} preserveAspectRatio="none">
      {people.map((p,i)=>pins.includes(p.id) && <line data-pin={color(p.id)} key={p.id+color(p.id)} x1={50} y1={rows*100+27} x2={(i%ncol+.5)*100/ncol} y2={Math.floor(i/ncol)*100+6} vectorEffect="non-scaling-stroke" />)}
    </svg>
    {people.map((p,i)=><button key={p.id} className="photo" data-pin={pins.includes(p.id)?color(p.id):undefined}
      aria-label={p.nickname} aria-description={pins.includes(p.id)?meanings[color(p.id)]:undefined}
      aria-pressed={pins.includes(p.id)} disabled={side>2&&!current} onClick={()=>toggle(p.id)}>
      <Portrait index={portraitIndex(p.avatarId,i)}/>
      {pins.includes(p.id) && <em aria-hidden="true">{symbols[color(p.id)]}</em>}<bdi>{p.nickname}</bdi>{p.isEliminated && <s/>}
    </button>)}
  </div>
  const pages = <>
    {files.length>1 && <div className="dg-row dossier-tabs">{files.map((f,i)=><button key={f.id} className="dg-btn" aria-pressed={file===i} onClick={()=>selectFile(i)}><bdi>{f.title}</bdi></button>)}</div>}
    {!current ? <p>{t('v2_evidence_empty')}</p>:<article key={current.id} className="case-paper" data-signature={hand || undefined}>
      <strong>{current.title}</strong>
      {current.questions.map((q,i)=><div key={i}><p dir="auto" data-signature={host?.hands?.[current.id]?.[0]}>{q}</p><p dir="auto" data-signature={host?.hands?.[current.id]?.[1]}>{current.answers[i]}</p></div>)}
    </article>}
  </>
  return <section className="office" id="office" aria-label={l('Private office','دفتر شخصی')}>
    <div data-simorgh={simorgh} className={'room-art'+(wide?' expanded':'')}>
      <div className="desk-layer" aria-hidden="true"/><Atmosphere/>
      {channels.map(id=><button type="button" className={'point p-'+id} key={id} onClick={()=>open(id)} aria-label={labels[id]}>
        <i/>{hints && <span>{labels[id]}{id==='letters' && letters>seen ? ' •':''}</span>}
      </button>)}
    </div>
    <div className="office-head">
      {exit && <button aria-label={t('nav_home')} onClick={exit}><ArtIcon name="back"/></button>}
      <div>{host ? <><bdi>{people.find(p=>p.id===host.playerId)?.nickname}</bdi> · {t('v2_round_label')} {host.roundState?.currentRound.slice(-1)} <bdi>{clock}</bdi></>:head}</div>
      <button onClick={()=>setHints(!hints)} aria-pressed={hints} aria-label={l('Object labels','نام اشیا')}><ArtIcon name="eye"/></button>
      <button onClick={()=>setWide(!wide)} aria-pressed={wide} aria-label={l('Wide view','نمای باز')}><ArtIcon name="zoom"/></button>
    </div>
    <div className="office-foot">
      {exit && <div className="office-picker" role="group" aria-label={l('Office style','سبک دفتر')}>
        {[l('Society','انجمن'),l('Simorgh','سیمرغ')].map((name,i) =>
          <button key={name} aria-pressed={simorgh === (i===1)} onClick={()=>{
            setSimorgh(i===1)
            setTemporary(!writeStored(officeKey,i===1?'simorgh':'society'))
          }}>{name}</button>)}
        {temporary && <span role="alert">{l('Preview only. Could not save.','فقط پیش‌نمایش. ذخیره نشد.')}</span>}
      </div>}
      {host && <button className="case-status" onClick={()=>open('desk')}>{host.isJoker ? t('joker_letter_title') : host.isEliminated ? t('local_pass_cant_act') : t('v2_solved')+' '+host.solvedChallenges.length+'/4'} · {l('View report','مشاهدهٔ گزارش')}</button>}
      {armed&&<strong role="status">{labels[armed]}</strong>}
      <div className="shortcuts">{channels.map(id=><button key={id} onClick={()=>campaign&&armed!==id?arm(id):(arm(undefined),open(id))} title={labels[id]} aria-label={labels[id]}><ArtIcon name={id}/>{id==='letters' && letters>seen && <sup>●</sup>}</button>)}</div>
    {!campaign && host?.exchange && !host.isEliminated && <Suspense fallback={null}>
      <Exchange host={host} desk={host.exchange} onOpen={()=>open('club')}/>
    </Suspense>}
    </div>
    <dialog ref={dialog} onClose={()=>setPanel(null)} className={'office-panel view-'+panel}>
      {panel && <>
        <header><button onClick={()=>dialog.current?.close?.()} aria-label={l('Back to office','بازگشت به دفتر')}><ArtIcon name="back"/></button>
          <h2>{labels[panel]}</h2><bdi>{clock}</bdi></header>
        {panel==='board' && <>
          <div className="roles">{[1,2,3,4].map(n=>
            <button key={n} aria-pressed={side===n} onClick={()=>{setSide(n);selectFile(0)}}>
              <b aria-hidden="true">{n}</b>{t('v2_mystery_q'+n)}
            </button>)}</div>
          <div className="inks">{marks.map(m=><button key={m} data-pin={m} aria-label={meanings[m]} aria-pressed={ink===m} onClick={()=>setInk(m)}>
            <em aria-hidden="true">{symbols[m]}</em>{meanings[m]}
          </button>)}</div>
          <p className="pin-help">{l('Tap a portrait to pin a theory. Tap again to clear it. This costs no guesses.','روی عکس بزن تا نشانه بگذاری. دوباره بزن تا پاک شود. از حدس‌هایت کم نمی‌شود.')}</p>
          {side>2 && file>0 && <strong>{l('Evidence','مدارک')} · {current?.title} · {side===3?l('Question writer','پرسشگر'):l('Answer writer','پاسخ‌دهنده')}</strong>}
          {board}
          <div className="threads" aria-live="polite">{marks.map(m=>{
            const names=people.filter(p=>pins.includes(p.id)&&color(p.id)===m)
            return names.length>0 && <div className="thread-key" data-pin={m} key={m}>
              <strong>{meanings[m]}</strong> · {names.map(p=>p.nickname).join(' / ')}
            </div>
          })}</div>
          {host && host.solvedChallenges.map(type=><p className="verified" key={type}>✓ {t('v2_solved')} · {t('v2_mystery_q'+type.charAt(1))} · {host.solvedSuspects[type]}</p>)}
          {side>2 ? pages : <article className="case-paper">
            <strong>{t(side===1?'notebook_my_questions':'notebook_my_answers')}</strong>
            {side===1 ? (host?.myQuestions??[l('Who was still at the station?','چه کسی هنوز در ایستگاه بود؟')]).map((q,i)=><p key={i} dir="auto">{q}</p>)
              : (host?.myAnswers??[{questionText:l('When did you leave?','کی رفتی؟'),answerText:l('At midnight.','نیمه‌شب.')}]).map((a,i)=><div key={i}><p dir="auto">{a.questionText}</p><p dir="auto">{a.answerText}</p></div>)}
          </article>}
        </>}
        {panel==='files' && <>{!campaign && host?.exchange && !host.isEliminated && <button className="ticket" onClick={()=>open('club')}>{l('Exchange evidence','تبادل مدارک')}</button>}{pages}<button className="ticket" onClick={()=>{setSide(3);open('board')}}>{labels.board}</button></>}
        {panel==='notes' && <>
          <label>{l('Only you can see these notes.','این یادداشت‌ها را فقط خودت می‌بینی.')}
            <textarea dir="auto" maxLength={5000} className="case-paper" value={book.notes} onChange={e=>save({...book,notes:e.target.value})} placeholder={l('Who knew about the key?','چه کسی از کلید خبر داشت؟')}/>
          </label>
          {host && <><h3>{t('notebook_my_questions')}</h3>{host.myQuestions.map((q,i)=><p key={i}>{q}</p>)}<h3>{t('notebook_my_answers')}</h3>{host.myAnswers.map((a,i)=><p key={i}>{a.questionText} — {a.answerText}</p>)}</>}
        </>}
        {panel==='desk' && <><p>{l('During a case, this terminal holds your timer, guesses, reports and official deductions.','در بازی، زمان، حدس‌ها، گزارش‌ها و ثبت پاسخ نهایی اینجاست.')}</p><button className="ticket" onClick={()=>{setSide(3);open('board')}}>{labels.board}</button></>}
        {(panel==='club'||panel==='letters') && <>
          {panel==='club' && <>
            <Briefing club seats={people.map(p=>({nickname:p.nickname,avatarId:p.avatarId,mine:p.id===host?.playerId,seat:seats[p.id]}))}
              capacity={Math.max(people.length,...people.map(p=>seats[p.id]??0))}
              selected={people.findIndex(p=>p.id===contact)}
              onPick={i=>selectContact(people[i]?.id??'')}/>
            {contact && host && contact!==host.playerId && <div ref={contactActions} className="dg-row">
              <bdi>{people.find(p=>p.id===contact)?.nickname}</bdi>
              {campaign&&<small>{[l('Prefers corroboration','دنبال تأیید دومه'),l('Likes a direct offer','پیشنهاد روشن رو ترجیح می‌ده'),l('Questions first impressions','به برداشت اول شک می‌کنه')][portraitIndex(people.find(p=>p.id===contact)?.avatarId)%3]}</small>}
              <button className="dg-btn" onClick={()=>open('letters',contact)}>{labels.letters}</button>
              <button className="dg-btn" onClick={()=>open('phone',contact)}>{labels.phone}</button>
            </div>}
          </>}
          {!campaign && host?.exchange && !host.isEliminated && <Suspense fallback={null}>
            <Exchange host={host} desk={host.exchange} contact={contact}
              onLetter={id=>open('letters',id)} />
          </Suspense>}
          {campaign ? null : host ? <Suspense fallback={<p>{t('common_loading')}</p>}><ChatPanel key={panel} partner={panel==='letters'?contact:''} initial={panel==='club'?'public':'private'}/></Suspense> : <p>{l('Start a case to talk to other players.','برای گفت‌وگو با دیگران، یک پرونده باز کن.')}</p>}
          {!campaign && actionError && <p role="alert">{actionError}</p>}
        </>}
        {unsaved && <p role="alert">{l('Storage unavailable. Changes last only until you leave this view.','ذخیره‌سازی در دسترس نیست. تغییرات فقط تا خروج از این صفحه می‌ماند.')}</p>}
      </>}
      {!campaign && <Telephone host={host} target={contact} visible={panel==='phone'} hide={()=>dialog.current?.close?.()} />}
    </dialog>
  </section>
}
