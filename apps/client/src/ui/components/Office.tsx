import { usesReducedMotion } from '../../state/settings'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HostView } from '../../transport/hostApi'
import { localCaseCode } from '../../state/localGame'
import { useSession } from '../../state/session'
import { equippedAsset, readInventory } from '../../state/cosmetics'
import { ChatPanel } from './ChatPanel'
import { ArtIcon, Atmosphere, Portrait, useCopy } from './Society'
import { Telephone } from './Telephone'
import { cue, vibrate } from '../feedback'
import '../../styles/office.css'

type Panel = 'board'|'files'|'notes'|'phone'|'letters'|'club'|'desk'
type Links = Record<string, string[]>
interface Journal { notes: string; links: Links }
const blank = (): Journal => ({notes:'',links:{}})
const prefix = 'dg:society:'
function read(key:string): Journal {
  try {
    const data = JSON.parse(sessionStorage.getItem(key) || 'null')
    if (typeof data?.notes === 'string' && data?.links && Object.values(data.links).every(v=>Array.isArray(v)&&v.every(x=>typeof x==='string'))) return data
  } catch { /* Memory still works in a restricted browser. */ }
  return blank()
}

export function Office({host, clock, exit}:{host?:HostView; clock?:string; exit?:()=>void}) {
  const l = useCopy()
  const { t } = useTranslation()
  const [panel, setPanel] = useState<Panel|null>(null)
  const [wide,setWide] = useState(false)
  const [file,selectFile] = useState(0)
  const [side,setSide] = useState(0)
  const [hints,setHints] = useState(true)
  const dialog = useRef<HTMLDialogElement>(null)
  const letters = useSession(s=>s.chat.filter(c=>c.recipientId===host?.playerId).length)
  const [seen,setSeen] = useState(0)
  const actionError = useSession(s=>s.actionError)
  const people = host?.players ?? ['Cyrus','Laleh','Jules','Rose','Han','Vera','Arjun','Nora'].map((nickname,i)=>({nickname,id:String(i),isEliminated:false}))
  const key = prefix+JSON.stringify([localCaseCode() ?? host?.roomPin,host?.playerId,host?.receivedPackages[0]?.id])
  const [book, write] = useState(()=>host ? read(key):blank())
  const [unsaved, warn] = useState(false)
  const hand = equippedAsset('signature-style', readInventory())
  const files = host ? [
    ...host.receivedPackages.map(p=>({...p,title:l('My dossier','پروندهٔ من')})),
    ...host.publiclyRevealedPackages.map(p=>({...p,id:p.packageId,title:p.eliminatedPlayerNickname})),
  ] : [{
    title:l('The midnight train','قطار نیمه‌شب'),id:'demo',
    questions:[l('What did you leave on the train?','در قطار چه چیزی جا گذاشتی؟'),l('Who has the other key?','کلید دوم دست کیست؟')],
    answers:[l('A green umbrella. It was dry.','یک چتر سبز. خشک بود.'),l('The pianist at the club.','پیانیست باشگاه.')]
  }]
  const current = files[file] ?? files[0]
  const tag = JSON.stringify([current?.id,side])
  const pins = book.links[tag] ?? []
  const labels = {
    board:l('Case board','تابلوی سرنخ‌ها'), files:l('Evidence','مدارک'), desk:l('Terminal','رایانه'),
    phone:l('Telephone','تلفن'), notes:l('Notebook','دفترچه'),letters:l('Letters','نامه‌ها'),club:l('Common Room','سالن عمومی')
  }
  const channels = ['board','files','desk','phone','letters','notes','club'] as const
  const head = l('Office tour','بازدید از دفتر')
  function save(next:Journal) {
    write(next)
    if (host) try {sessionStorage.setItem(key,JSON.stringify(next));warn(false)} catch {warn(true)}
  }
  function toggle(id:string) {
    if (!current) return
    const next = pins.includes(id) ? pins.filter(p=>p!==id) : [...pins,id]
    save({...book,links:{...book.links,[tag]:next}})
    cue(); vibrate()
  }
  function open(next:Panel) {
    cue()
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
      {people.map((p,i)=>pins.includes(p.id) && <line key={p.id} x1={50} y1={rows*100+27} x2={(i%ncol+.5)*100/ncol} y2={Math.floor(i/ncol)*100+6} vectorEffect="non-scaling-stroke" />)}
    </svg>
    {people.map((p,i)=><button key={p.id} className="photo" aria-pressed={pins.includes(p.id)} disabled={!current} onClick={()=>toggle(p.id)}>
      <Portrait index={i}/><bdi>{p.nickname}</bdi>{p.isEliminated && <s/>}
    </button>)}
  </div>
  const pages = <>
    {files.length>1 && <div className="dg-row">{files.map((f,i)=><button key={f.id} className="dg-btn" aria-pressed={file===i} onClick={()=>selectFile(i)}>{f.title}</button>)}</div>}
    {!current ? <p>{t('v2_evidence_empty')}</p>:<article className="case-paper" data-signature={hand || undefined}>
      <strong>{current.title}</strong>
      {current.questions.map((q,i)=><div key={i}><p dir="auto">{q}</p><p dir="auto">{current.answers[i]}</p></div>)}
    </article>}
  </>
  return <section className="office" id="office" aria-label={l('Private office','دفتر شخصی')}>
    <div className={'room-art'+(wide?' expanded':'')}>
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
      {host && <button className="case-status" onClick={()=>open('desk')}>{host.isJoker ? t('joker_letter_title') : host.isEliminated ? t('local_pass_cant_act') : t('v2_solved')+' '+host.solvedChallenges.length+'/4'} · {l('View report','مشاهدهٔ گزارش')}</button>}
      <div className="shortcuts">{channels.map(id=><button key={id} onClick={()=>open(id)} title={labels[id]} aria-label={labels[id]}><ArtIcon name={id}/>{id==='letters' && letters>seen && <sup>●</sup>}</button>)}</div>
    </div>
    <dialog ref={dialog} onClose={()=>setPanel(null)} className={'office-panel view-'+panel}>
      {panel && <>
        <header><button onClick={()=>dialog.current?.close?.()} aria-label={l('Back to office','بازگشت به دفتر')}><ArtIcon name="back"/></button>
          <h2>{labels[panel]}</h2><bdi>{clock}</bdi></header>
        {panel==='board' && <>
          <p>{l('Pick a role, then tap portraits to pin or remove a theory. No guesses spent.','نقش را انتخاب کن و روی عکس بزن تا نخ وصل یا جدا شود. از حدس‌هایت کم نمی‌شود.')}</p>
          <div className="roles">{[l('Question writer','پرسشگر'),l('Answer writer','پاسخ‌دهنده')].map((s,i)=><button key={i} aria-pressed={side===i} onClick={()=>setSide(i)}>{s}</button>)}</div>
          {board}
          <div className="thread-key">{l('Suspected','مظنون')} · {people.filter(p=>pins.includes(p.id)).map(p=>p.nickname).join(' / ')||'—'}</div>
          {host && host.solvedChallenges.map(type=><p className="verified" key={type}>✓ {t('v2_mystery_q'+type.charAt(1))} · {host.solvedSuspects[type]}</p>)}
          {pages}
        </>}
        {panel==='files' && <>{pages}<button className="ticket" onClick={()=>open('board')}>{labels.board}</button></>}
        {panel==='notes' && <>
          <label>{l('Private to this seat for this case','یادداشت خصوصی شما برای این پرونده')}
            <textarea dir="auto" maxLength={5000} className="case-paper" value={book.notes} onChange={e=>save({...book,notes:e.target.value})} placeholder={l('Who knew about the key?','چه کسی از کلید خبر داشت؟')}/>
          </label>
          {host && <><h3>{t('notebook_my_questions')}</h3>{host.myQuestions.map((q,i)=><p key={i}>{q}</p>)}<h3>{t('notebook_my_answers')}</h3>{host.myAnswers.map((a,i)=><p key={i}>{a.questionText} — {a.answerText}</p>)}</>}
        </>}
        {panel==='desk' && <><p>{l('During a case, this terminal holds your timer, guesses, reports and official deductions.','در بازی، زمان، حدس‌ها، گزارش‌ها و ثبت پاسخ نهایی اینجاست.')}</p><button className="ticket" onClick={()=>open('board')}>{labels.board}</button></>}
        {(panel==='club'||panel==='letters') && <>
          {panel==='club' && <div className="lounge"><Atmosphere/></div>}
          {host ? <ChatPanel key={panel} initial={panel==='club'?'public':'private'}/> : <p>{l('Start a case to talk to other players.','برای گفت‌وگو با دیگران، یک پرونده باز کن.')}</p>}
          {actionError && <p role="alert">{actionError}</p>}
        </>}
        {unsaved && <p role="alert">{l('Storage unavailable. Changes last only until you leave this view.','ذخیره‌سازی در دسترس نیست. تغییرات فقط تا خروج از این صفحه می‌ماند.')}</p>}
      </>}
      <Telephone host={host} visible={panel==='phone'} hide={()=>dialog.current?.close?.()} />
    </dialog>
  </section>
}
