import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { activeHostTransport } from '../../state/activeHost'
import { useSession } from '../../state/session'
import { portraitIndex } from '../../state/profile'
import { cue, vibrate } from '../feedback'
import { Portrait, useCopy } from './Society'

type Phase = 'ring'|'dial'|'connecting'|'live'
interface Line {
  id:string
  peer:string
  phase:Phase
  pc?:RTCPeerConnection
  stream?:MediaStream
  timer?:ReturnType<typeof setTimeout>
}

interface PhoneProps {
  host: {playerId:string; players: readonly {id:string;nickname:string;avatarId:string}[]} | undefined
  visible:boolean
  hide:()=>void
  target?: string
  lobby?: {
    signal:(peer:string,text:string)=>void
    onSignal:(fn:(from:string,text:string)=>void)=>()=>void
  }
}
export function Telephone({host,visible,hide,target,lobby}:PhoneProps) {
  const l = useCopy()
  const transport = lobby ?? (host ? activeHostTransport() : null)
  const connection = useSession(s=>s.connection)
  const line = useRef<Line|null>(null)
  const audio = useRef<HTMLAudioElement>(null)
  const [phase,setPhase] = useState<Phase|null>(null)
  const [muted,mute] = useState(false)
  const [notice,report] = useState('')
  const players = host?.players
  const lost = l('Call unavailable. Check microphone access and network.','تماس برقرار نشد. میکروفون و شبکه را بررسی کنید.')
  function send(call:Line,kind:string,sdp?:string) {
    transport?.signal?.(call.peer,JSON.stringify({id:call.id,kind,sdp}))
  }
  function stop(message='',notify=true) {
    const call=line.current
    if(!call) return
    accepted.current=null
    line.current=null
    if(notify) try { send(call,'end') } catch { /* disconnected */ }
    clearTimeout(call.timer)
    call.stream?.getTracks().forEach(t=>t.stop())
    call.pc?.close()
    if(audio.current) audio.current.srcObject=null
    setPhase(null); mute(false); report(message)
  }
  function update(c:Line,next:Phase) {
    if(line.current!==c) return
    c.phase=next
    setPhase(next)
    clearTimeout(c.timer)
    if(next!=='live') c.timer=setTimeout(()=>{if(line.current===c) stop(lost)},35000)
  }
  function start(c:Line) {
    line.current=c; report(''); update(c,c.phase)
    if(c.phase==='ring') {cue('success'); vibrate(130)}
    else try {send(c,'ring')} catch {stop(lost)}
  }
  async function connect(c:Line,offer?:string) {
    update(c,'connecting')
    try {
      const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false})
      if(line.current!==c) {stream.getTracks().forEach(t=>t.stop());return}
      c.stream=stream
      const pc=new RTCPeerConnection()
      c.pc=pc
      pc.ontrack=event=>{
        if(audio.current && line.current===c) {
          audio.current.srcObject=new MediaStream([event.track])
          void audio.current.play().catch(()=>{if(line.current===c) stop(lost)})
        }
      }
      pc.onconnectionstatechange=()=>{
        if(line.current!==c)return
        if(pc.connectionState==='connected')update(c,'live')
        if(['failed','disconnected','closed'].includes(pc.connectionState))stop(lost)
      }
      pc.onicecandidate=event=>{
        if(event.candidate || line.current!==c || !pc.localDescription)return
        try {send(c,pc.localDescription.type,pc.localDescription.sdp)}catch {stop(lost)}
      }
      stream.getAudioTracks().forEach(t=>pc.addTrack(t,stream))
      if(offer) await pc.setRemoteDescription({type:'offer',sdp:offer})
      await pc.setLocalDescription(offer ? await pc.createAnswer():await pc.createOffer())
    } catch {if(line.current===c)stop(lost)}
  }
  useEffect(()=>{
    if(!transport?.onSignal || !players)return
    return transport.onSignal((peer,text)=>{
      if(!players.some(p=>p.id===peer && peer!==host?.playerId))return
      try {
        const {id,kind,sdp}=JSON.parse(text)
        if(typeof id!=='string'||!id||id.length>64)return
        const c=line.current
        if(kind==='ring'&&!c) {start({peer,id,phase:'ring'});return}
        if(!c||peer!==c.peer||id!==c.id)return
        if(kind==='end') stop(l('Call ended','تماس پایان یافت'),false)
        if(kind==='accept' && c.phase==='dial')void connect(c)
        if(kind==='offer' && c.phase==='connecting' && !c.pc && typeof sdp==='string' && sdp) {
          // Only an explicitly accepted incoming call may open a microphone.
          if(c.stream===undefined && accepted.current===id) {accepted.current=null;void connect(c,sdp)}
        }
        if(kind==='answer' && c.pc?.signalingState==='have-local-offer' && typeof sdp==='string') {
          void c.pc.setRemoteDescription({type:'answer',sdp}).catch(()=>{if(line.current===c)stop(lost)})
        }
      } catch { /* malformed peer signal */ }
    })
  })
  const accepted=useRef<string|null>(null)
  useEffect(()=>()=>{stop()},[transport,host?.playerId,connection])
  useEffect(()=>{
    if(line.current && !players?.some(p=>p.id===line.current?.peer)) stop(lost,false)
  },[players])
  const c=line.current
  const status=phase==='ring'?l('Incoming call','تماس ورودی'):phase==='live'?l('On call','در حال مکالمه'):phase==='dial'?l('Calling…','در حال تماس…'):l('Connecting…','در حال اتصال…')
  const controls=(c||notice) && <div className="call-strip" role="status">{c ? <>
    <bdi>{players?.find(p=>p.id===c.peer)?.nickname} · {status}</bdi>
    {phase==='ring' && <button onClick={()=>{accepted.current=c.id;update(c,'connecting');try{send(c,'accept')}catch{stop(lost)}}}>{l('Accept','پاسخ')}</button>}
    {phase==='live' && <button onClick={()=>{c.stream?.getAudioTracks().forEach(t=>t.enabled=muted);mute(!muted)}}>{muted?l('Unmute','وصل صدا'):l('Mute','قطع صدا')}</button>}
    <button onClick={()=>stop()}>{phase==='ring'?l('Decline','رد'):l('Hang up','پایان')}</button>
  </>:<button onClick={()=>report('')}>{notice} ×</button>}</div>
  const modal=useRef<HTMLSpanElement>(null)
  return <>
    <span ref={modal}/>
    <audio ref={audio} autoPlay/>
    {controls && createPortal(controls,modal.current?.closest('dialog')?.open ? modal.current : document.body)}
    {visible && (!transport?.signal ? <p>{l('Voice calls need two devices in an online case.','تماس صوتی به دو دستگاه در پروندهٔ آنلاین نیاز دارد.')}</p> : <>
      <p>{l('Direct voice calls work best on the same Wi-Fi. Both players must agree.','تماس مستقیم با رضایت هر دو نفر و ترجیحاً روی یک شبکهٔ وای‌فای برقرار می‌شود.')}</p>
      {players?.map((p,i)=>p.id!==host?.playerId && (!target || target===p.id) && <button className="directory" key={p.id} disabled={!!c} onClick={()=>{
        hide()
        start({peer:p.id,id:crypto.getRandomValues(new Uint32Array(4)).join('-'),phase:'dial'})
      }}><Portrait index={portraitIndex(p.avatarId,i)}/>{target && l('Call ','تماس با ')}{p.nickname}</button>)}
    </>)}
  </>
}
