import type { ReactNode } from 'react'
import type { Mode } from '../game/course.ts'
import { routes } from '../game/course.ts'
import { colors } from '../game/colors.ts'
import { personalBest } from '../game/ranking.ts'
import { LAPS, clock } from '../game/race.ts'
import { Fullscreen } from './Fullscreen.tsx'
import { Icon } from './Brand.tsx'

type Props = {
  mode:Mode, setMode:(mode:Mode)=>void, color:number, setColor:(n:number)=>void,
  back:()=>void, start:()=>void, volumeControl:ReactNode
}
export function Setup({mode,setMode,color,setColor,back,start,volumeControl}:Props) {
  return <main className="sheet setup">
    <header className="sheet-head">
      <button className="glass square" onClick={back} aria-label="タイトルに戻る"><Icon name="back"/></button>
      <h2>コース選択</h2>
      <div className="tools"><Fullscreen/>{volumeControl}</div>
    </header>
    <div className="setup-body">
      <div className="courses">
        {(['mountain','circuit'] as const).map(key=>{
          const route = routes[key]
          const best = personalBest(key)
          return <button key={key} className={'route '+key} aria-pressed={mode===key} onClick={()=>setMode(key)}>
            {route.downhill && <small><Icon name="mountain"/> DOWNHILL</small>}
            <strong>{route.downhill?'山下りレース':'サーキット練習'}</strong>
            <span>{route.downhill ? (route.length/1000).toFixed(2)+' km　・　標高差 '+Math.round(-route.height(route.length))+' m'
              : Math.round(route.length)+' m　・　'+LAPS+'周タイムアタック'}</span>
            {Number.isFinite(best) && <em>BEST　{clock(best)}</em>}
            <b aria-hidden="true">{mode===key?'✓':''}</b>
          </button>
        })}
      </div>
      <section className="garage">
        <div className="paint-label"><small>KART COLOR</small>ブラック ＋ {colors[color].name}</div>
        <div className="showroom">
          <div className="kart-preview" role="img" aria-label={'黒と'+colors[color].name+'のカート'} style={{backgroundPosition:colors[color].position}}/>
        </div>
        <div className="swatches">
          {colors.map((c,i)=><button key={c.name} aria-label={c.name} aria-pressed={i===color} onClick={()=>setColor(i)}><i style={{backgroundColor:c.swatch}}/></button>)}
        </div>
        <button className="primary go" onClick={start}><Icon name="play"/>{mode==='circuit'?'練習スタート':'山下りスタート'}</button>
      </section>
    </div>
  </main>
}
