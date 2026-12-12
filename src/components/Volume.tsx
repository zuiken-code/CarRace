import { useRef } from 'react'
import { DEFAULT_VOLUME } from '../game/sound.ts'
import { Icon } from './Brand.tsx'

const STEP = 10
const soundHint = 'iPhoneで音を出すには消音モードをオフにしてください'

export function Volume({value,change,showHint}:{value:number,change:(n:number)=>void,showHint:boolean}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const previous = useRef(DEFAULT_VOLUME)
  function adjust(level:number) {
    if (value>0) previous.current = value
    change(Math.max(0,Math.min(100,level)))
  }
  return <>
    <button className="glass square" aria-label="音量設定" onClick={()=>dialog.current?.showModal()}>
      <Icon name={value?'volume':'muted'}/>
    </button>
    {showHint && <button className="sound-hint" onClick={()=>dialog.current?.showModal()}>
      <Icon name={value?'volume':'muted'}/>{soundHint}
    </button>}
    <dialog ref={dialog} className="popup volume" aria-label="音量設定">
      <header><Icon name={value?'volume':'muted'}/>ゲーム音量 <strong>{value}%</strong></header>
      <div className="level">
        <button className="glass square" aria-label="音量を下げる" onClick={()=>adjust(value-STEP)}>−</button>
        <input type="range" aria-label="ゲーム音量" min="0" max="100" value={value} onChange={e=>adjust(e.target.valueAsNumber)}/>
        <button className="glass square" aria-label="音量を上げる" onClick={()=>adjust(value+STEP)}>＋</button>
      </div>
      <p>{soundHint}。</p>
      <footer>
        <button className="glass" onClick={()=>adjust(value?0:previous.current)}><Icon name={value?'muted':'volume'}/>{value?'ミュート':'ミュート解除'}</button>
        <button className="primary" onClick={()=>dialog.current?.close()}>完了</button>
      </footer>
    </dialog>
  </>
}
