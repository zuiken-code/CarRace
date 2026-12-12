import type { ReactNode } from 'react'
import { mountain } from '../game/course.ts'
import { Fullscreen } from './Fullscreen.tsx'
import { Brand,Icon } from './Brand.tsx'
import { CourseMap } from './Map.tsx'

type Props = { start:()=>void, ranking:()=>void, volumeControl:ReactNode }
export function Home({start,ranking,volumeControl}:Props) {
  return <main className="home" onClick={start}>
    <header className="topline">
      <div className="mode"><Icon name="mountain"/>DOWNHILL <i/>山下りレース</div>
      <div className="tools" onClick={e=>e.stopPropagation()}>
        <button className="glass" onClick={ranking}><Icon name="trophy"/>ランキング</button>
        <Fullscreen/>
        {volumeControl}
      </div>
    </header>
    <div className="intro">
      <Brand/>
      <button className="start"><Icon name="play"/>タップでスタート<b aria-hidden="true"/></button>
    </div>
    <div className="course-info">
      <CourseMap mode="mountain"/>
      <span><small>TRACK LENGTH</small>{(mountain.length/1000).toFixed(2)} <em>km</em></span>
      <span><small>DROP</small>{Math.round(-mountain.height(mountain.length))} <em>m</em></span>
      <span><small>CORNERS</small>{mountain.turns.length}</span>
    </div>
  </main>
}
