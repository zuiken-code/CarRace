import { memo } from 'react'
import { routes, type Mode } from '../game/course.ts'
import { KMH_PER_MPS, MAX_KMH, type Sample } from '../game/race.ts'

export const SLOW_KMH = 20

function points(mode:Mode) {
  return routes[mode].outline.map(({x,z})=>x+','+z).join(' ')
}
const tracks = { mountain:points('mountain'), circuit:points('circuit') }

export const CourseMap = memo(function CourseMap({ mode, distance, trace }: { mode:Mode, distance?:number, trace?:Sample[] }) {
  const { downhill,pointAt,length } = routes[mode]
  const outline = tracks[mode]
  const position = pointAt(distance ?? 0)
  const scale = downhill ? 4.85 : 1
  const end = pointAt(length)
  const path = trace?.map(s => pointAt(s.distance,s.offset))
  const segments = trace?.reduce<{color:string,coordinates:string}[]>((lines,s,i)=>{
    const p = path![i], q = path![i+1] ?? (downhill ? end : path![0])
    const hue = Math.round(Math.max(0,Math.min(127,(s.speed*KMH_PER_MPS-SLOW_KMH)*127/(MAX_KMH-SLOW_KMH)))/6)*6
    const color = 'hsl('+hue+' 90% 56%)'
    if (lines.at(-1)?.color !== color) lines.push({color,coordinates:'M'+p.x+' '+p.z})
    lines[lines.length-1].coordinates += 'L'+q.x+' '+q.z
    return lines
  },[])
  return <svg className={'map '+mode} viewBox={downhill?'-40 -93 640 636':'-92 -12 172 111'} fill="none" strokeLinejoin="round" strokeLinecap="round" aria-label={trace?'走行ラインの速度とブレーキ位置':'コース図'}>
    <polyline points={outline} stroke="#0008" strokeWidth={(trace?10:7)*scale}/>
    <polyline points={outline} stroke={trace?'#353b41':'#fafafa'} strokeWidth={(trace?8:3.8)*scale}/>
    {segments?.map((s,i)=><path key={i} d={s.coordinates} strokeWidth={4.6*scale} stroke={s.color}/>)}
    {path?.map((p,i)=>trace![i].brake && !trace![i-1]?.brake && <circle key={i} cx={p.x} cy={p.z} r={2*scale} fill="white" stroke="#090b10" strokeWidth={0.7*scale}/>)}
    {downhill && <rect x={end.x-18} y={end.z-18} width="36" height="36" fill="#ffda08" stroke="#141417" strokeWidth="6"/>}
    {trace && <path d="M-5 -10H4L10 -7L4 -4H-5Z" transform={'scale('+scale+')'} fill="white" stroke="#171a20" strokeWidth="0.9"/>}
    {!trace && <circle cx={position.x} cy={position.z} r={7*scale} fill="var(--yellow)" stroke="#18191a" strokeWidth={2.5*scale}/>}
  </svg>
})
