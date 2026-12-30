import { useLanguage } from '../../i18n/useLanguage'

export function useCopy() {
  const fa = useLanguage() === 'fa'
  return (en: string, persian: string) => fa ? persian : en
}

const shapes = {
  home:'M2 21h20M4 18V9h16v9M2 7l10-5 10 5zM9 10v8m6-8v8',
  profile:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0z',
  settings:'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11M8 4h4v4H8zM14 10h4v4h-4zM6 16h4v4H6z',
  board:'M2 4h20v15H2zM5 7h5v5H5zM15 11h4v5h-4zM10 10l5 4',
  letters:'M2 5h20v14H2zM2 6l10 8L22 6M2 19l7-7m6 0 7 7',
  files:'M2 6V4h7l3 3h10v13H2zM2 10h20',
  desk:'M2 3h20v14H2zM12 17v4m-5 0h10M6 7l3 3-3 3m6 0h5',
  phone:'M3 9V6Q12-1 21 6v3h-5V7H8v2zM8 11h8l5 6v4H3v-4zM14 16a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  notes:'M6 3h14v18H6zM3 7h5m-5 5h5m-5 5h5m3-10h6m-6 4h6',
  club:'M3 21h18M6 21V3h12v18M6 3l8 3v15m-4-9v2',
  zoom:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  back:'M20 12H4m7-7-7 7 7 7',
  eye:'M2 12Q12 -2 22 12Q12 26 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
}
export function ArtIcon({ name }: { name: keyof typeof shapes }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={shapes[name]}/></svg>
}

export function Portrait({ index }: { index: number }) {
  const columns = 4
  return <span aria-hidden="true" className="portrait" style={{ backgroundPosition: (index%4)*100/3+'% '+(Math.floor(index/columns)%4)*100/3+'%' }} />
}

export function Atmosphere() {
  return <div className="weather" aria-hidden="true">
    <i className="rain"/><i className="bloom"/>
    {Array.from({ length: 14 }, (_,i) => <i className="mote" key={i} style={{left:(i*37)%99+'%', top:(i*19)%100+'%',animationDelay:-i*1.7+'s',animationDuration:(8+i%6)+'s'}}/>)}
  </div>
}

export function Briefing({ seats }: { seats: readonly { nickname: string; ready?: boolean }[] }) {
  const l = useCopy()
  return <div className="briefing">
    <strong>{l('Briefing Room','اتاق توجیه')}</strong>
    <div>{seats.map((s,i) => <span className={s.ready ? 'present' : ''} key={i}><Portrait index={i}/><bdi data-caption={s.nickname || "—"} /></span>)}</div>
  </div>
}
