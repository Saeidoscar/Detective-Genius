import { useState, type CSSProperties } from 'react'
import { isShahnameh, portraitIndex } from '../../state/profile'
import { atlasPosition, Atmosphere, useCopy } from './Society'
import '../../styles/briefing.css'

interface Guest {
  nickname: string
  ready?: boolean
  avatarId?: string | undefined
  seat?: number | undefined
  mine?: boolean
  waiting?: boolean
}

export function Briefing({seats,capacity=seats.length,club=false,onPick,onMove,selected=-1}:{
  seats: readonly Guest[]
  capacity?: number
  club?: boolean
  onPick?: (i:number)=>void
  onMove?: (seat:number)=>void
  selected?: number
}) {
  const l=useCopy()
  const [unfold,setUnfold]=useState(false)
  const [focus,setFocus]=useState(-1)
  const used=new Set(seats.map(p=>p.seat).filter(n=>n!==undefined))
  const positions=seats.map(p=>{
    if(p.seat) return p.seat
    let n=1
    while(used.has(n)) n++
    used.add(n)
    return n
  })
  const count=Math.max(4,seats.length,...positions)
  const size=unfold ? Math.max(count,capacity) : Math.min(Math.max(count,capacity),count+count%2)
  const columns=size<=4 ? 2 : size<=9 ? 3 : 4
  const lines=1+Math.floor((size-1)/columns)
  const change=!!onMove && capacity>seats.length
  const activePosition=positions[selected>=0?selected:focus]
  const pan=activePosition ? ((activePosition-1)%columns)/(columns-1)-.5 : 0
  const title=club ? l('Common Room','سالن عمومی') :
    size<=4 ? l('The Study','اتاق مطالعه') : size<=9 ? l('The Library','کتابخانه') : l('Grand Assembly','تالار بزرگ')
  return <section className={'briefing'+(club?' in-club':'')} aria-label={title} data-size={columns}>
    <div className="salon-art" style={{translate:(-pan*5)+"% 0"}}/><Atmosphere/>
    <div className="salon-heading"><strong>{title}</strong><bdi>{seats.length} / {capacity}</bdi></div>
    <div className="salon-rows" dir="ltr">
      {Array.from({length:lines},(_,row)=>{
        const offset=row*columns
        const depth=(row+1)/lines
        return <div key={row} className="salon-tier" style={{width:(87+13*depth)+'%', translate:(pan*(1-depth)*4)+'% 0', '--columns':columns} as CSSProperties}>
          {Array.from({length:Math.min(columns,size-offset)},(_,j)=>{
            const number=offset+j+1
            const i=positions.indexOf(number)
            const p=seats[i]
            const k=portraitIndex(p?.avatarId,i)
            const name=p?.nickname || l('Seat ','صندلی ')+number
            const chosen=selected>=0 ? selected===i : focus===i && i>=0
            return <button type="button" className={'salon-seat'+(!p?' vacant':'')} key={number}
              data-seat={number} data-mine={p?.mine} data-ready={p?.ready}
              aria-pressed={chosen} disabled={p?!onPick:!onMove}
              aria-label={p ? name+' · '+number+(p.waiting?l(' · New letter',' · نامه تازه'):'') : l('Take seat ','انتخاب صندلی ')+number}
              onClick={()=>{
                if(!p) {onMove?.(number);setUnfold(false);return}
                setFocus(i);onPick?.(i)
              }}>
              {p ? <i className="salon-actor" data-epic={isShahnameh(k)} style={{backgroundPosition:atlasPosition(k)}}/> :
                <i className="vacancy">{onMove?'+':'◇'}</i>}
              <span><small>{number}</small><bdi>{p ? name:l('Free','آزاد')}</bdi>{p?.ready && ' ✓'}</span>
              {p?.waiting && <sup>✉</sup>}
            </button>
          })}
        </div>
      })}
    </div>
    {change && <button className="salon-expand" onClick={()=>setUnfold(!unfold)} aria-expanded={unfold}>
      {unfold?l('Close seating plan','بستن نقشهٔ صندلی‌ها'):l('Choose a seat','انتخاب صندلی')}
    </button>}
  </section>
}
