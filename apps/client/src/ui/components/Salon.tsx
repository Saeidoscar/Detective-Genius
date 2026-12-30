import { usesReducedMotion } from '../../state/settings'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useOnline } from '../../state/online'
import { salonRequest, type SalonMessage, type OnlineCredentials } from '../../transport/onlineApi'
import { Briefing } from './Briefing'
import { useCopy } from './Society'
import { Telephone } from './Telephone'
import '../../styles/office.css'

export function Salon({code,credentials}:{code:string;credentials:OnlineCredentials}) {
  const {address,members,capacity,seats}=useOnline()
  const me=credentials.accountId
  const l=useCopy()
  const contact=useRef<HTMLDivElement>(null)
  const [error,warn]=useState(false)
  const [offline,lost]=useState(false)
  const [peer,select]=useState('')
  const [draft,write]=useState('')
  const [pending,sending]=useState(false)
  const [letters,show]=useState<SalonMessage[]>([])
  const [read,seen]=useState<Record<string,number>>({})
  const listener=useRef<((from:string,text:string)=>void)|null>(null)
  const partner=members.find(p=>p.accountId===peer && peer!==me)
  useEffect(()=>{
    if(partner) contact.current?.scrollIntoView?.({block:'nearest',behavior:usesReducedMotion()?'auto':'smooth'})
  },[peer,!!partner])
  const incoming=(id:string)=>letters.filter(m=>m.from===id).length
  const count=incoming(peer)
  useEffect(()=>{
    if(peer) seen(old=>({...old,[peer]:count}))
  },[peer,count])
  const channel=useMemo(()=>({
    signal(to:string,text:string){
      void salonRequest(address,credentials,code,{kind:'call',to,text}).catch(()=>warn(true))
    },
    onSignal(fn:(from:string,text:string)=>void) {
      listener.current=fn
      return ()=>{listener.current=null}
    }
  }),[address,credentials,code])
  useEffect(()=>{
    let active=true
    let timer:ReturnType<typeof setTimeout>
    async function poll(){
      try {
        const snap=await salonRequest(address,credentials,code,{kind:'poll'})
        if(!active)return
        lost(false)
        useOnline.setState({seats:snap.seats})
        show(snap.letters)
        for(const m of snap.signals) listener.current?.(m.from,m.text)
      } catch { if(active) lost(true) }
      if(active) timer=setTimeout(()=>void poll(),1100)
    }
    void poll()
    return ()=>{active=false;clearTimeout(timer)}
  },[address,credentials,code])
  async function send(){
    if(!partner || pending || !draft.trim())return
    sending(true)
    try{
      await salonRequest(address,credentials,code,{kind:'letter',to:peer,text:draft})
      write('');warn(false)
    }catch{warn(true)}finally{sending(false)}
  }
  const players=members.map(p=>({...p,id:p.accountId,mine:p.accountId===me,
    seat:seats[p.accountId],waiting:incoming(p.accountId)>(read[p.accountId]??0)}))
  return <>
    <Briefing seats={players} capacity={capacity || members.length}
      selected={players.findIndex(p=>p.id===peer)}
      onPick={i=>{if(!pending){write('');select(players[i]?.id===peer?'':players[i]?.id??'')}}}
      onMove={n=>{
        warn(false)
        void salonRequest(address,credentials,code,{kind:'seat',seat:n})
          .then(s=>{if(useOnline.getState().code===code)useOnline.setState({seats:s.seats})})
          .catch(()=>warn(true))
      }}/>
    <div ref={contact} className="salon-contact">
      {partner ? <>
        <strong><bdi>{partner.nickname}</bdi> · {l('Private · 10 min','خصوصی · ۱۰ دقیقه')}</strong>
        <div aria-live="polite" className="salon-mail">
          {letters.filter(m=>m.from===peer||m.to===peer).slice(-12).reverse().map((m,i)=>
            <p key={i}><bdi>{m.from===me?l('To ','به ')+partner.nickname:partner.nickname}</bdi> · <bdi>{m.text}</bdi></p>)}
        </div>
        <form onSubmit={e=>{e.preventDefault();void send()}}>
          <input dir="auto" aria-label={l('Private message','پیام خصوصی')} maxLength={200} disabled={pending}
            className="dg-input" placeholder={l('Write a private message…','پیام خصوصی بنویس…')}
            value={draft} onChange={e=>write(e.target.value)}/>
          <button type="submit" className="dg-btn" disabled={pending||!draft.trim()}>{l('Send','ارسال')}</button>
        </form>
      </>:<span>{l('Select a detective to write or call.','برای پیام یا تماس، کارآگاهی را انتخاب کن.')}</span>}
      <Telephone host={{playerId:me,players}} target={peer} visible={!!partner} lobby={channel} hide={()=>{}}/>
      {(offline||error) && <p role="alert">{l('Lobby action unavailable. Check your connection or try again.','درخواست انجام نشد. اتصال را بررسی کن یا دوباره تلاش کن.')}</p>}
    </div>
  </>
}
