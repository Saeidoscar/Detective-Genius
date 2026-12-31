import { useEffect, useState } from 'react'
import { sendHostIntent } from '../../state/activeHost'
import type { ExchangeView, HostIntent, HostView } from '../../transport/hostApi'
import { useCopy } from './Society'
import '../../styles/exchange.css'

type Action = Extract<HostIntent, {type:'exchange'}>['action']
type Props = {
  host:HostView
  desk:ExchangeView
  contact?:string
  onLetter?:(id:string)=>void
  onOpen?:()=>void
}

export default function Exchange({host,desk,contact,onLetter,onOpen}:Props) {
  const l = useCopy()
  const [now,tick] = useState(Date.now)
  const [busy,setBusy] = useState(false)
  const [failed,setFailed] = useState(false)
  const [confirm,setConfirm] = useState('')
  useEffect(()=>{
    if (!desk.offers.length) return
    const timer = setInterval(()=>tick(Date.now()), 1000)
    return ()=>clearInterval(timer)
  },[desk.offers])
  useEffect(()=>{setConfirm(''); setFailed(false)},[contact])
  const offers = desk.offers.filter(o=>o.until>now)
  const incoming = offers.filter(o=>o.incoming)
  if (onOpen) return incoming.length ? <div role="status" className="exchange-alert">
    <button className="ticket" onClick={onOpen}>{l('Review exchange offer','بررسی پیشنهاد تبادل')}</button>
  </div> : null

  async function act(action:Action, peer:string, exchangeId?:string) {
    setBusy(true)
    setFailed(false)
    const ok = await sendHostIntent({type:'exchange',action,targetPlayerId:peer,exchangeMatch:desk.match,exchangeId})
    setFailed(!ok)
    setConfirm('')
    setBusy(false)
  }
  const person = host.players.find(p=>p.id===contact && !p.isEliminated && p.id!==host.playerId)
  const shared = desk.files.some(f=>f.peer===contact)
  const terms = l('You each keep a copy of the other’s original dossier until the case ends. No forwarding.',
    'هر دو تا پایان بازی یک نسخه از مدارک اصلی همدیگر را دارید. نمی‌توانید این نسخه را برای کسی بفرستید.')
  return <section className="exchange">
    <h3>{l('Compare dossiers','تبادل مدارک')}</h3>
    {desk.remaining!==undefined && <p>{l('Exchanges left','تبادل باقی‌مانده')} · {desk.remaining}</p>}
    {!person && !offers.length && <p>{l('Pick a seat. Talk it over in a letter, then decide whether to share.',
      'یک نفر را انتخاب کن. اول با نامه حرف‌هایتان را بزنید، بعد تصمیم بگیر.')}</p>}
    {(offers.length>0 || (person && !shared)) && <p>{terms}</p>}
    {offers.map(o=><div key={o.id} className="exchange-slip">
      <bdi>{host.players.find(p=>p.id===o.peer)?.nickname}</bdi>
      {' · '}{o.incoming ? l('Wants to exchange','پیشنهاد تبادل داده') : l('Waiting for a reply','منتظر پاسخ')}
      {' · '}<bdi>{Math.max(1,Math.round((o.until-now)/1000)).toLocaleString(l('en','fa'))}</bdi> {l('sec','ثانیه')}
      <div className="dg-row">
        <button className="dg-btn" onClick={()=>onLetter?.(o.peer)}>{l('Write privately','نامهٔ خصوصی')}</button>
        {o.incoming && <button className="ticket" disabled={busy||desk.remaining===0} onClick={()=>act('accept',o.peer,o.id)}>
          {l('Accept and share mine','قبول و ارسال مدارکم')}</button>}
        <button className="dg-btn" disabled={busy} onClick={()=>act(o.incoming?'decline':'withdraw',o.peer,o.id)}>
          {o.incoming?l('Decline','رد پیشنهاد'):l('Withdraw','پس گرفتن پیشنهاد')}</button>
      </div>
    </div>)}
    {desk.remaining!==0 && person && !shared && !offers.some(o=>o.peer===person.id) && <div className="dg-row">
      {confirm===person.id ? <>
        <p>{l('If they accept, both dossiers open immediately.','اگر قبول کند، هر دو پرونده همان لحظه باز می‌شوند.')}</p>
        <button className="ticket" disabled={busy} onClick={()=>act('offer',person.id)}>
          {l('Offer my original to ','پیشنهاد تبادل به ')}<bdi>{person.nickname}</bdi></button>
        <button className="dg-btn" disabled={busy} onClick={()=>setConfirm('')}>{l('Cancel','انصراف')}</button>
      </> : <button className="ticket" onClick={()=>setConfirm(person.id)}>{l('Propose an exchange','پیشنهاد تبادل')}</button>}
    </div>}
    {desk.files.length>0 && <p role="status" key={desk.files.length} className="exchange-receipt">
      {l('Filed under Evidence','در بخش مدارک ثبت شد')} · {desk.files.map(f=>
        <bdi key={f.peer}>{host.players.find(p=>p.id===f.peer)?.nickname} </bdi>)}
    </p>}
    {failed && <p role="alert">{l('No exchange confirmed. Check the offer and both connections.',
      'تبادل تأیید نشد. پیشنهاد و اتصال هر دو نفر را بررسی کن.')}</p>}
  </section>
}
