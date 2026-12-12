import { LAPS } from '../game/race.ts'
import type { Mode } from '../game/course.ts'
import { Icon } from './Brand.tsx'

type Props = { mode:Mode, progress:number, retry:()=>void, select:()=>void }

export function GameOver({mode,progress,retry,select}:Props) {
  const downhill = mode==='mountain'
  return <main className="game-over">
    <div className="incident">
      <small>{downhill ? 'DOWNHILL　/　'+progress+' m' : 'CIRCUIT　/　LAP '+progress+' OF '+LAPS}</small>
      <h2>GAME OVER</h2>
      <p>{downhill?'ガードレール':'バリア'}に接触しました</p>
      <div className="tools">
        <button className="glass" onClick={select}>コース選択</button>
        <button className="primary retry" onClick={retry}><Icon name="retry"/>もう一度走る</button>
      </div>
    </div>
  </main>
}
