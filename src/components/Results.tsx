import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { clock, KMH_PER_MPS, MAX_KMH, type Result } from '../game/race.ts'
import { EditName } from './EditName.tsx'
import { Icon } from './Brand.tsx'
import { CourseMap, SLOW_KMH } from './Map.tsx'

import { mountain, type Mode } from '../game/course.ts'
import { endpoint, driverName, message, subscribeName, personalBest, submit, type Entry } from '../game/ranking.ts'

const useDriverName = () => useSyncExternalStore(subscribeName,driverName)

function Retry({retry}:{retry:()=>void}) {
  return <button className="primary retry" onClick={retry}><Icon name="retry"/>もう一度走る</button>
}

export function Ranking({back,initial,retry}:{back:()=>void,initial:Mode,retry?:()=>void}) {
  const name = useDriverName()
  const [mode,setMode] = useState(initial)
  return <section className="sheet board" role="dialog" aria-label="ランキング" aria-modal="true">
    <div className="sheet-head">
      <button className="glass square" onClick={back} aria-label="戻る"><Icon name="back"/></button>
      <h2><Icon name="trophy"/>ランキング</h2>
      <div className="board-tabs">
        <button aria-pressed={mode==='mountain'} onClick={()=>setMode('mountain')}>山下り</button>
        <button aria-pressed={mode==='circuit'} onClick={()=>setMode('circuit')}>サーキット</button>
      </div>
    </div>
    <Leaders key={mode+':'+name} mode={mode}/>
    {(name || retry) && <div className="board-actions">
      {name && <><strong>{name}</strong><EditName name={name}/></>}
      {retry && <Retry retry={retry}/>}
    </div>}
  </section>
}
function Leaders({mode}:{mode:Mode}) {
  const [rows,setRows] = useState<Entry[]>()
  const [error,setError] = useState(false)
  const [retry,setRetry] = useState(0)
  useEffect(()=>{
    const controller = new AbortController()
    let current = true
    const timer = window.setTimeout(()=>controller.abort(),10000)
    fetch(endpoint(mode),{ signal:controller.signal }).then(async response=>{
      if (!response.ok) throw new Error()
      const data = await response.json()
      if (!Array.isArray(data)) throw new Error()
      if (!controller.signal.aborted) setRows(data)
    }).catch(()=>{ if(current) setError(true) }).finally(()=>clearTimeout(timer))
    return ()=>{current=false; clearTimeout(timer); controller.abort()}
  },[retry,mode])
  return <div className="list">
      <div className="board-label">{mode==='mountain'?'ゴールタイム':'ベストラップ'}　/　TOP 50</div>
      {error ? <div className="empty">ランキングを取得できませんでした<button className="glass" onClick={()=>{setError(false);setRetry(n=>n+1)}}>再読み込み</button></div>
        : !rows ? <div className="empty">読み込み中…</div>
        : !rows.length ? <div className="empty"><Icon name="flag"/>まだ記録がありません。<br/>完走して最初のタイムを登録しよう。</div>
        : <ol>{rows.map(({name,ms},i)=><li key={i}><b>{String(i+1).padStart(2,'0')}</b><span>{name}</span><strong>{clock(ms)}</strong></li>)}</ol>}
    </div>
}

type Props = { result:Result, home:()=>void, retry:()=>void, ranking:()=>void }
export function Results({result,home,retry,ranking}:Props) {
  const best = Math.min(...result.laps)
  const down = result.mode==='mountain'
  const [previous] = useState(()=>personalBest(result.mode))
  const [initialName] = useState(driverName)
  const name = useDriverName()
  const [error,setError] = useState('')
  const [stored,setStored] = useState<Entry>()
  const [pending,setPending] = useState(false)
  const once = useRef(false)
  const mounted = useRef(true)
  async function save(input:string) {
    setPending(true)
    setError('')
    try {
      const data = await submit(result,input)
      if (!mounted.current) return
      setStored(data)
    } catch (e) {
      if (mounted.current) setError(message(e,'送信できませんでした'))
    } finally {
      if (mounted.current) setPending(false)
    }
  }
  useEffect(()=>{
    mounted.current = true
    if (initialName && best < previous && result.inputs.length && !once.current) {
      once.current = true
      void submit(result,initialName).then(entry=>{
        if (mounted.current) setStored(entry)
      }).catch(()=>{ if (mounted.current) setError('自動更新できませんでした') })
    }
    return ()=>{mounted.current = false}
  },[result,initialName,best,previous])

  function register(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const input = String(new FormData(e.currentTarget).get('name') ?? '').trim()
    if (!input) { setError('名前を入力してください'); return }
    if (!pending) void save(input)
  }

  const sending = pending || (!!initialName && best<previous && !stored && !error && !!result.inputs.length)
  return <section className="sheet results">
    <div className="sheet-head">
      <button className="glass square" onClick={home} aria-label="タイトルに戻る"><Icon name="back"/></button>
      <h2>{down?'山下り 完走':'サーキット 走行結果'}</h2>
      <button className="glass" onClick={ranking} disabled={sending}><Icon name="trophy"/>ランキング</button>
    </div>
    <div className="analysis">
      <div className="lap-list">
        <div className="winner"><small>{down?'FINISH':'BEST LAP'}</small><strong>{clock(best)}</strong></div>
        {down ? <>
          <div><span>コース全長</span><strong>{(mountain.length/1000).toFixed(2)} km</strong></div>
          <div><span>標高差</span><strong>{Math.round(-mountain.height(mountain.length))} m</strong></div>
          <div><span>最高速度</span><strong>{Math.round(KMH_PER_MPS*Math.max(...result.trace.map(p=>p.speed)))} km/h</strong></div>
          <div><span>自己ベスト</span><strong>{clock(Math.min(previous,best))}</strong></div>
        </> : result.laps.map((lap,i)=><div key={i} className={best===lap?'fastest':''}><span>LAP 0{i+1}</span><strong>{clock(lap)}</strong></div>)}
      </div>
      <div className="telemetry">
        <h3>{down?'山下りの走行ライン':'ベストラップの走行ライン'}</h3>
        <CourseMap mode={result.mode} trace={result.trace}/>
        <div className="scale">{SLOW_KMH} <b/> {MAX_KMH} km/h <span>● 制動開始</span></div>
      </div>
    </div>
    <div className="actions">
      {result.inputs.length===0 ? <span>30分を超える記録は送信できません</span>
        : name ? <div className="auto-status">
          {error ? <><span>{error}</span><button className="glass" onClick={()=>void save(name)}>再送</button></> :
            sending ? 'ランキングを更新中…' :
            <>
              <div role="status">
                <strong>{name}</strong>
                <span>{!initialName && stored ? '✓ ランキングに登録しました'
                  : stored?.ms===best ? '✓ 自己ベストを更新しました'
                  : '自己ベスト　'+clock(stored?.ms ?? previous)}</span>
              </div>
              <EditName name={name}/>
            </>}
        </div>
        : <form onSubmit={register}>
          <input name="name" aria-label="ドライバー名" placeholder="ドライバー名（12文字以内）" required maxLength={12} autoComplete="off" onChange={()=>setError('')}/>
          <button className="glass register" disabled={pending}>{pending?'送信中…':'ランキング登録'}</button>
          {error && <p role="alert">{error}</p>}
        </form>}
      <Retry retry={retry}/>
    </div>
  </section>
}
