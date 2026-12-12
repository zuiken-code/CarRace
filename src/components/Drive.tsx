import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent, ReactNode } from 'react'
import { clamp, clock, DT, encode, KMH_PER_MPS, LAPS, MAX_KMH, neutral, Race, type Result } from '../game/race.ts'
import type { startSound } from '../game/sound.ts'
import type { createRenderer } from '../scene/renderer.ts'
import { Icon } from './Brand.tsx'
import type { Mode } from '../game/course.ts'
import { Fullscreen } from './Fullscreen.tsx'
import { CourseMap } from './Map.tsx'

type Props = {
  mode:Mode, paint:number
  renderer: ReturnType<typeof createRenderer> | null
  audio: ReturnType<typeof startSound> | null
  finish: (result:Result) => void
  home: () => void
  crash: (progress:number) => void
  volumeControl: ReactNode
}

function hud(car: Race) {
  return { lap: car.laps.length+1, time: car.elapsed, best: car.best, speed: Math.round(car.speed*KMH_PER_MPS),
    distance:car.distance, steer:car.steer, gas:car.gas, brake:car.braking,
    last:car.laps.at(-1), wrong:Math.cos(car.heading)<-0.35 }
}
const keys = ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyD','KeyW','KeyS','Space']
export function Drive({ mode, paint, renderer, audio, finish, home, crash, volumeControl }: Props) {
  const [car] = useState(()=>new Race(true,mode))
  const [view, setView] = useState(()=>hud(car))
  const [paused,setPaused] = useState(false)
  const control = useRef(neutral())
  const keyboard = useRef(new Set<string>())
  const contacts = useRef({ steer:-1, pedals:-1 })

  function clear() {
    control.current = neutral()
    contacts.current = { steer:-1, pedals:-1 }
    keyboard.current.clear()
  }
  const pause = useCallback(() => {
    clear()
    audio?.pause()
    setPaused(true)
  },[audio])

  useEffect(() => {
    const hide = () => {
      if (document.hidden || matchMedia('(orientation: portrait)').matches) pause()
    }
    const key = (e:KeyboardEvent) => {
      if (!keys.includes(e.code)) return
      e.preventDefault()
      if (e.type==='keydown') keyboard.current.add(e.code)
      else keyboard.current.delete(e.code)
    }
    window.addEventListener('blur',pause)
    window.addEventListener('resize',hide)
    document.addEventListener('visibilitychange',hide)
    window.addEventListener('keydown',key)
    window.addEventListener('keyup',key)
    return () => {
      window.removeEventListener('blur',pause)
      window.removeEventListener('resize',hide)
      document.removeEventListener('visibilitychange',hide)
      window.removeEventListener('keydown',key)
      window.removeEventListener('keyup',key)
    }
  },[pause])

  useEffect(()=>{
    if (!renderer || paused) return
    let id = 0, last = performance.now(), lastHud = 0, lag = 0
    const down = (a:string,b:string)=>keyboard.current.has(a) || keyboard.current.has(b)
    const frame = (now:number) => {
      const dt = clamp((now-last)/1000,0,0.25)
      lag += dt
      last = now
      const touch = control.current
      const input = encode({
        steer:touch.steer || Number(down('KeyD','ArrowRight'))-Number(down('KeyA','ArrowLeft')),
        gas:touch.gas || down('KeyW','ArrowUp'),
        brake:touch.brake || down('KeyS','ArrowDown') || keyboard.current.has('Space'),
      })
      while (lag >= DT && !car.ended) {
        car.step(input)
        lag -= DT
      }
      renderer.draw(car,dt,paint)
      if (car.crashed) {
        clear()
        audio?.crash()
        crash(car.route.downhill ? Math.floor(car.distance) : car.laps.length+1)
        return
      }
      if (car.finished) {
        finish({ mode, laps:car.laps, trace:car.bestTrace, inputs:car.ticks>car.inputs!.length ? new Uint8Array() : car.inputs!.slice(0,car.ticks) })
        return
      }
      if (now-lastHud>44) {
        setView(hud(car))
        audio?.update(car)
        lastHud = now
      }
      id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return ()=>cancelAnimationFrame(id)
  },[renderer, audio, car, paused, finish, crash, mode, paint])

  // 左右の指を独立追跡。範囲外へ滑っても離した瞬間に必ず入力を戻す。
  function bind(field:keyof typeof contacts.current) {
    function move(e:PointerEvent<HTMLElement>) {
      if (contacts.current[field]!==e.pointerId) return
      if (field==='pedals') {
        // 右親指を持ち上げずに踏み替えられるよう、追跡中も左右を判定。
        const bounds = e.currentTarget.getBoundingClientRect()
        const inside = e.clientY > bounds.top - 28 && e.clientY < bounds.bottom + 35 &&
          e.clientX > bounds.left - 18 && e.clientX < bounds.right + 35
        const gas = e.clientX > bounds.left + bounds.width / 2
        control.current.gas = inside && gas
        control.current.brake = inside && !gas
        return
      }
      const { left,width } = e.currentTarget.getBoundingClientRect()
      const ratio = clamp(((e.clientX-left)/width - 0.5)*2.65,-1,1)
      control.current.steer = Math.sign(ratio)*Math.max(0,(Math.abs(ratio)-0.045)/0.955)
    }
    function up(e:PointerEvent<HTMLElement>) {
      if (contacts.current[field]!==e.pointerId) return
      contacts.current[field] = -1
      if (field==='steer') control.current.steer = 0
      else control.current.gas = control.current.brake = false
    }
    return {
      onPointerDown(e:PointerEvent<HTMLElement>) {
        if (contacts.current[field]!==-1) return
        e.currentTarget.setPointerCapture(e.pointerId)
        contacts.current[field] = e.pointerId
        move(e)
      },
      onPointerMove:move, onPointerUp:up, onPointerCancel:up, onLostPointerCapture:up,
    }
  }
  return <main className="drive" onContextMenu={e=>e.preventDefault()}>
    <div className="timing">
      {car.route.downhill ? <span>あと <b>{Math.max(0,Math.ceil(car.route.length-view.distance))}</b> m</span> : <span>LAP <b>{view.lap}</b> / {LAPS}</span>}
      <strong>{clock(view.time)}</strong>
      {car.route.downhill ? <small>標高差　↓ {Math.round(-car.route.height(view.distance))} m</small> : <small>BEST　{clock(view.best)}</small>}
    </div>
    <div className="right-hud">
      <CourseMap mode={mode} distance={view.distance}/>
      <button className="glass square" onClick={pause} aria-label="一時停止"><Icon name="pause"/></button>
    </div>
    {view.wrong ? <div className="split">逆走しています</div> :
      view.last && view.time<2500 ? <div className="split">LAP {view.lap-1}　{clock(view.last)}</div> : null}
    <div className="steer" role="slider" aria-label="ハンドル" aria-valuenow={Math.round(view.steer*100)} aria-valuemin={-100} aria-valuemax={100} {...bind('steer')}>
      <div className="rail"><span>‹</span><i/><span>›</span></div>
      <div className="knob" style={{left:50+view.steer*37+'%',transform:'translate(-50%,-50%) rotate('+view.steer*68+'deg)'}}><Icon name="steering"/></div>
    </div>
    <div className="speed"><strong>{view.speed}</strong><small>km/h</small><div><i style={{transform:'scaleX('+view.speed/MAX_KMH+')'}}/></div></div>
    <div className="pedals" {...bind('pedals')}>
      <button className={'brake'+(view.brake?' pressed':'')}><b/>ブレーキ</button>
      <button className={'gas'+(view.gas?' pressed':'')}><b/>アクセル</button>
    </div>
    {!renderer && <div className="veil">コースを準備中…</div>}
    {paused && <div className="veil">
      <h2>PAUSE</h2>
      <div className="tools"><Fullscreen/>{volumeControl}</div>
      <button className="primary" onClick={()=>{ clear(); audio?.resume(); setPaused(false) }}><Icon name="play"/>走行を再開</button>
      <button className="glass" onClick={home}>タイトルに戻る</button>
    </div>}
  </main>
}
