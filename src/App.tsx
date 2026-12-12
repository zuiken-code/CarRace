import { useCallback, useEffect, useRef, useState } from 'react'
import { Home } from './components/Home.tsx'
import { Setup } from './components/Setup.tsx'
import { Icon } from './components/Brand.tsx'
import { GameOver } from './components/GameOver.tsx'
import { Volume } from './components/Volume.tsx'
import { Drive } from './components/Drive.tsx'
import { Results, Ranking } from './components/Results.tsx'
import { Race, type Result } from './game/race.ts'
import { colors } from './game/colors.ts'
import type { Mode } from './game/course.ts'
import { read, write, resync } from './game/ranking.ts'
import { startSound, savedVolume } from './game/sound.ts'
import type { createRenderer } from './scene/renderer.ts'
import './App.css'
import './selection.css'

type View = 'home' | 'setup' | 'driving' | 'result' | 'crash'
type Renderer = ReturnType<typeof createRenderer>
type Engine = { mode:Mode, game:Renderer }
const loadEngine = () => import('./scene/renderer.ts')

export default function App({initialResult}:{initialResult?:Result}) {
  const [screen,setScreen] = useState<View>(initialResult?'result':'home')
  const [mode,setMode] = useState<Mode>(()=>initialResult?.mode ?? (read('course')==='circuit'?'circuit':'mountain'))
  const [color,setColor] = useState(()=>Math.max(0,colors.findIndex(c=>c.name===read('color'))))
  const [volume,setVolume] = useState(savedVolume)
  const [progress,setProgress] = useState(0)
  const [board,setBoard] = useState(false)
  const [result,setResult] = useState(initialResult)
  const [failed,setFailed] = useState(false)
  const [renderer,setRenderer] = useState<Renderer|null>(null)
  const engine = useRef<Engine|null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [audio,setAudio] = useState<ReturnType<typeof startSound> | null>(null)
  const sound = useRef<ReturnType<typeof startSound> | null>(null)
  const paint = colors[color].hex

  const exit = useCallback((record?:Result)=>{
    sound.current?.close()
    sound.current = null
    setAudio(null)
    setResult(record)
    setScreen(record?'result':'home')
  },[])
  useEffect(()=>{
    const target = canvas.current!
    function fail() { exit(); setFailed(true) }
    target.addEventListener('webglcontextlost',fail)
    void loadEngine().catch(()=>{})
    resync()
    window.addEventListener('online',resync)
    return ()=>{
      target.removeEventListener('webglcontextlost',fail)
      window.removeEventListener('online',resync)
      engine.current?.game.dispose()
      engine.current = null
      sound.current?.close()
    }
  },[exit])

  // コース変更時のみ作り直し、同時に二つのコースをGPUに載せない。
  useEffect(()=>{
    if (screen!=='driving') return
    let canceled = false
    async function prepare() {
      const { createRenderer } = await loadEngine()
      if (canceled) return
      if (engine.current?.mode !== mode) {
        engine.current?.game.dispose()
        engine.current = { mode,game:createRenderer(canvas.current!,mode) }
      }
      const { game } = engine.current
      await game.ready
      if (canceled) return
      game.draw(new Race(false,mode),0,paint)
      setRenderer(game)
    }
    prepare().catch(err=>{
      if (canceled) return
      console.error(err)
      exit()
      setFailed(true)
    })
    return ()=>{ canceled = true }
  },[mode,screen,paint,exit])

  const crash = useCallback((distanceOrLap:number)=>{
    setProgress(distanceOrLap)
    setScreen('crash')
  },[])
  function changeVolume(value:number) {
    setVolume(value)
    write('volume',String(value))
    sound.current?.setVolume(value)
  }
  const volumeControl = <Volume showHint={screen==='home'} value={volume} change={changeVolume}/>
  function start() {
    if (screen==='driving') return
    setBoard(false)
    sound.current?.close()
    sound.current = null
    write('course',mode)
    write('color',colors[color].name)
    try { sound.current = startSound(volume) } catch { setVolume(0) }
    setAudio(sound.current)
    setResult(undefined)
    setRenderer(null)
    setScreen('driving')
  }
  const home = () => exit()
  const ranking = () => setBoard(true)
  return <>
    <canvas ref={canvas} className={(screen==='driving' || screen==='crash') && renderer?'world live':'world'} aria-hidden="true"/>
    {screen==='driving' && <Drive mode={mode} paint={paint} renderer={renderer} audio={audio} finish={exit} home={home} crash={crash} volumeControl={volumeControl}/>}
    {screen==='crash' && <GameOver mode={mode} progress={progress} retry={start} select={()=>{ exit(); setScreen('setup') }}/>}
    {screen==='home' && !board && <Home volumeControl={volumeControl} start={()=>setScreen('setup')} ranking={ranking}/>}
    {screen==='setup' && <Setup volumeControl={volumeControl} mode={mode} setMode={setMode} color={color} setColor={setColor} back={home} start={start}/>}
    {screen==='result' && result && <div hidden={board}><Results result={result} home={home} retry={start} ranking={ranking}/></div>}
    {board && <Ranking initial={screen==='result'?mode:'mountain'} retry={screen==='result'?start:undefined} back={()=>setBoard(false)}/>}
    {failed && <div className="veil">3D描画を開始できません。通信状態とWebGL 2をご確認ください。<button className="primary" onClick={()=>location.reload()}>再読み込み</button></div>}
    <aside className="portrait"><Icon name="rotate"/>画面を横向きにしてください</aside>
  </>
}
