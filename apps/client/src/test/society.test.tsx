import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onlineApiDefault, serverOrigin } from '../config'
import i18n, { setLanguage } from '../i18n'
import { useSession } from '../state/session'
import { Briefing } from '../ui/components/Briefing'
import { Telephone } from '../ui/components/Telephone'
import { salonRequest, type OnlineCredentials } from '../transport/onlineApi'

const credentials: OnlineCredentials = {
  accountId: 'me', nickname: 'Ada', accessToken: 'test-token', refreshToken: 'test-refresh', accessExpiresAt: 0,
}
const address = 'https://test.example'
const json = (body: unknown, status=200) => new Response(JSON.stringify(body), {status, headers:{'Content-Type':'application/json'}})

beforeEach(async () => { await setLanguage('en'); useSession.setState({connection:'connected'}) })
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks() })

function mount(element: React.ReactElement) {
  return render(<I18nextProvider i18n={i18n}>{element}</I18nextProvider>)
}

describe('Society server configuration and lobby replies', () => {
  it('accepts only HTTPS origins or private-network HTTP origins', () => {
    for (const url of ['http://localhost:8181', 'http://127.0.0.1:8181', 'http://10.0.0.1', 'http://192.168.0.5', 'http://172.31.0.7', 'https://example.test/']) {
      expect(serverOrigin(url)).toBe(new URL(url).origin)
    }
    for (const url of ['not a URL', 'ftp://example.test', 'http://example.test', 'http://172.32.0.1', 'https://example.test/path', 'https://example.test/?q=1', 'https://example.test/#q', 'https://user@example.test', 'https://user:pass@example.test']) {
      expect(serverOrigin(url)).toBeNull()
    }
    vi.stubEnv('VITE_ONLINE_API', ' https://configured.example/ ')
    localStorage.setItem('dg:v2:server', 'http://untrusted.example')
    expect(onlineApiDefault()).toBe('https://configured.example')
    localStorage.setItem('dg:v2:server', 'http://192.168.1.12:8181')
    expect(onlineApiDefault()).toBe('http://192.168.1.12:8181')
  })

  it('authenticates salon requests and discards malformed seats and messages', async () => {
    const valid = {from:'a', to:'me', text:'one clue'}
    const fetch = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => json({
      seats:{a:1, b:20, c:0, d:21, e:1.5, f:'2'},
      letters:[valid, null, {from:2,to:'me',text:'bad'}, {from:'a',text:'bad'}, {from:'a',to:'me',text:4}],
      signals:[valid, 4],
    }))
    vi.stubGlobal('fetch', fetch)
    const snap = await salonRequest(address, credentials, 'A B', {kind:'poll'})
    expect(snap).toEqual({seats:{a:1,b:20},letters:[valid],signals:[valid]})
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe(address+'/api/v1/rooms/A%20B/salon')
    expect(init?.headers).toMatchObject({Authorization:'Bearer test-token'})
    expect(JSON.parse(String(init?.body))).toEqual({kind:'poll'})
  })

  it('rejects invalid snapshots and server refusals rather than inventing seats', async () => {
    for (const body of [null, {seats:{},letters:null,signals:[]}, {seats:{},letters:[],signals:null}]) {
      vi.stubGlobal('fetch', async () => json(body))
      await expect(salonRequest(address, credentials, 'CASE', {kind:'poll'})).rejects.toThrow('Invalid lobby response')
    }
    vi.stubGlobal('fetch', async () => json({error:{code:'NOT_FOUND',message:'Room unavailable'}},404))
    await expect(salonRequest(address, credentials, 'CASE', {kind:'poll'})).rejects.toMatchObject({status:404})
  })
})

describe('Society seating and private phone', () => {
  it('expands to twenty seats, selects a player and requests an unused chair', () => {
    const pick=vi.fn(), move=vi.fn()
    mount(<Briefing capacity={20} seats={[{nickname:'Ada',seat:4,mine:true,ready:true},{nickname:'Bea',waiting:true},{nickname:'Cy'}]} onPick={pick} onMove={move}/>)
    expect(screen.getByRole('region',{name:'The Study'})).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button',{name:'Choose a seat'}))
    expect(screen.getByRole('region',{name:'Grand Assembly'})).toBeInTheDocument()
    expect(screen.getByRole('button',{name:'Bea · 1 · New letter'})).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button',{name:'Bea · 1 · New letter'}))
    expect(pick).toHaveBeenCalledWith(1)
    fireEvent.click(screen.getByRole('button',{name:'Take seat 20'}))
    expect(move).toHaveBeenCalledWith(20)
    expect(screen.queryByRole('button',{name:'Take seat 20'})).not.toBeInTheDocument()
  })

  const host={playerId:'me',players:[{id:'me',nickname:'Ada',avatarId:'detective'},{id:'a',nickname:'Bea',avatarId:'owl'},{id:'b',nickname:'Cy',avatarId:'doctor'}]}
  function channel() {
    let receive: ((from:string,text:string)=>void)|undefined
    const signal=vi.fn()
    return {signal, onSignal(fn:(from:string,text:string)=>void) { receive=fn; return ()=>{receive=undefined} },
      emit(from:string, id:unknown, kind:string, sdp?:string) {act(()=>receive?.(from,JSON.stringify({id,kind,sdp})))},
      malformed() {act(()=>receive?.('a','{'))}}
  }
  function microphone() {
    const getUserMedia=vi.fn().mockRejectedValue(new Error('Permission denied'))
    const original=Object.getOwnPropertyDescriptor(navigator,'mediaDevices')
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia}})
    return {getUserMedia,restore(){if(original) Object.defineProperty(navigator,'mediaDevices',original);else Reflect.deleteProperty(navigator,'mediaDevices')}}
  }
  it('never accesses a microphone for strangers, unsolicited offers or a declined ring', () => {
    const lobby=channel(), mic=microphone()
    try {
      mount(<Telephone host={host} visible hide={()=>{}} lobby={lobby}/>)
      lobby.emit('stranger','1','ring'); lobby.emit('me','1','ring'); lobby.emit('a',null,'ring'); lobby.malformed()
      lobby.emit('a','1','offer','dummy')
      expect(screen.queryByText(/Incoming call/)).not.toBeInTheDocument()
      lobby.emit('a','1','ring')
      expect(screen.getByText(/Incoming call/)).toBeInTheDocument()
      lobby.emit('a','1','offer','dummy'); lobby.emit('b','1','end'); lobby.emit('a','wrong','end')
      expect(mic.getUserMedia).not.toHaveBeenCalled()
      fireEvent.click(screen.getByRole('button',{name:'Decline'}))
      expect(lobby.signal).toHaveBeenCalledWith('a',expect.stringContaining('"kind":"end"'))
      expect(mic.getUserMedia).not.toHaveBeenCalled()
    } finally {mic.restore()}
  })
  it('requests audio only after an accepted ring and reports denied permission', async () => {
    const lobby=channel(), mic=microphone()
    try {
      mount(<Telephone host={host} visible hide={()=>{}} lobby={lobby}/>)
      lobby.emit('a','2','ring')
      fireEvent.click(screen.getByRole('button',{name:'Accept'}))
      expect(lobby.signal).toHaveBeenCalledWith('a',expect.stringContaining('"kind":"accept"'))
      expect(mic.getUserMedia).not.toHaveBeenCalled()
      lobby.emit('a','2','offer','dummy')
      await waitFor(()=>expect(screen.getByText(/Call unavailable/)).toBeInTheDocument())
      expect(mic.getUserMedia).toHaveBeenCalledWith({audio:true,video:false})
      expect(lobby.signal).toHaveBeenCalledWith('a',expect.stringContaining('"kind":"end"'))
      fireEvent.click(screen.getByText(/Call unavailable/))
      expect(screen.queryByText(/Call unavailable/)).not.toBeInTheDocument()
    } finally {mic.restore()}
  })
  it('restricts outgoing targets, waits for acceptance and ends on the peer signal', () => {
    const lobby=channel(), mic=microphone(), hide=vi.fn()
    try {
      mount(<Telephone host={host} visible target='a' hide={hide} lobby={lobby}/>)
      expect(screen.queryByRole('button',{name:'Call Cy'})).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button',{name:'Call Bea'}))
      expect(hide).toHaveBeenCalled()
      const sent=JSON.parse(lobby.signal.mock.calls[0]![1])
      expect(sent.kind).toBe('ring')
      expect(mic.getUserMedia).not.toHaveBeenCalled()
      lobby.emit('a',sent.id,'end')
      expect(screen.getByText(/Call ended/)).toBeInTheDocument()
      expect(mic.getUserMedia).not.toHaveBeenCalled()
    } finally {mic.restore()}
  })
  it('uses the actual assigned seats in the Common Room and disables vacant chairs', () => {
    const pick=vi.fn()
    mount(<Briefing club capacity={10} selected={1} seats={[{nickname:'Ada',seat:8},{nickname:'Bea',seat:3}]} onPick={pick}/>)
    expect(screen.getByRole('region',{name:'Common Room'})).toBeInTheDocument()
    expect(screen.getByRole('button',{name:'Bea · 3'})).toHaveAttribute('aria-pressed','true')
    expect(screen.getByRole('button',{name:'Take seat 1'})).toBeDisabled()
    fireEvent.click(screen.getByRole('button',{name:'Ada · 8'}))
    expect(pick).toHaveBeenCalledWith(0)
    expect(screen.queryByRole('button',{name:'Choose a seat'})).not.toBeInTheDocument()
  })

  it('establishes a call only after the peer accepts, and mute/hang-up stop the local audio', async () => {
    const lobby=channel(), mic=microphone()
    const track={enabled:true,stop:vi.fn()}
    const stream={getTracks:()=>[track],getAudioTracks:()=>[track]}
    mic.getUserMedia.mockResolvedValue(stream)
    class Peer {
      static last:Peer
      connectionState='new'
      signalingState='have-local-offer'
      localDescription: {type:string,sdp:string}|null=null
      onconnectionstatechange?:()=>void
      onicecandidate?:(e:{candidate:unknown})=>void
      addTrack=vi.fn()
      close=vi.fn()
      createOffer=vi.fn(async()=>({type:'offer',sdp:'offer-sdp'}))
      setLocalDescription=vi.fn(async (offer:{type:string,sdp:string})=>{this.localDescription=offer})
      setRemoteDescription=vi.fn(async(_answer:unknown)=>{})
      constructor(){Peer.last=this}
    }
    vi.stubGlobal('RTCPeerConnection',Peer)
    try {
      mount(<Telephone host={host} visible target='a' hide={()=>{}} lobby={lobby}/>)
      fireEvent.click(screen.getByRole('button',{name:'Call Bea'}))
      const sent=JSON.parse(lobby.signal.mock.calls[0]![1])
      expect(mic.getUserMedia).not.toHaveBeenCalled()
      lobby.emit('a',sent.id,'accept')
      await waitFor(()=>expect(Peer.last?.localDescription).toEqual({type:'offer',sdp:'offer-sdp'}))
      const pc=Peer.last
      act(()=>pc.onicecandidate?.({candidate:{}}))
      expect(lobby.signal).toHaveBeenCalledTimes(1)
      act(()=>pc.onicecandidate?.({candidate:null}))
      expect(lobby.signal).toHaveBeenLastCalledWith('a',expect.stringContaining('offer-sdp'))
      lobby.emit('a',sent.id,'answer','answer-sdp')
      expect(pc.setRemoteDescription).toHaveBeenCalledWith({type:'answer',sdp:'answer-sdp'})
      act(()=>{pc.connectionState='connected';pc.onconnectionstatechange?.()})
      expect(screen.getByText(/On call/)).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button',{name:'Mute'}))
      expect(track.enabled).toBe(false)
      fireEvent.click(screen.getByRole('button',{name:'Unmute'}))
      expect(track.enabled).toBe(true)
      fireEvent.click(screen.getByRole('button',{name:'Hang up'}))
      expect(track.stop).toHaveBeenCalledTimes(1)
      expect(pc.close).toHaveBeenCalledTimes(1)
      expect(screen.queryByText(/On call/)).not.toBeInTheDocument()
    } finally {mic.restore()}
  })

})
