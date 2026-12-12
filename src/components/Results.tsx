import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { clock, KMH_PER_MPS, MAX_KMH, type Result } from '../game/race.ts'
import { EditName } from './EditName.tsx'
import { Icon } from './Brand.tsx'
import { CourseMap, SLOW_KMH } from './Map.tsx'

import { mountain, type Mode } from '../game/course.ts'
import { endpoint, driverName, message, subscribeName, personalBest, submit, type Entry } from '../game/ranking.ts'

const useDriverName = () => useSyncExternalStore(subscribeName,driverName)

function Retry({retry,secondary=false,disabled=false}:{retry:()=>void,secondary?:boolean,disabled?:boolean}) {
  return <button className={secondary?'glass retry':'primary retry'} onClick={retry} disabled={disabled}><Icon name="retry"/>もう一度走る</button>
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
    if (!input) {
      setError('名前を入力してください')
      e.currentTarget.querySelector('input')?.focus()
      return
    }
    if (!pending) void save(input)
  }

  const sending = pending || (!!initialName && best<previous && !stored && !error && !!result.inputs.length)
  const first = !name && result.inputs.length>0
  return <section className="sheet results">
    <div className="sheet-head">
      <button className="glass square" onClick={home} disabled={pending} aria-label="タイトルに戻る"><Icon name="back"/></button>
      <h2>{down?'山下り 完走':'サーキット 走行結果'}</h2>
      <button className="glass" onClick={ranking} disabled={sending}>順位表を見る</button>
    </div>
    <div className="record-bar">
      <div className="winner">
        <small>{down?'FINISH TIME':'BEST LAP'}</small>
        <strong>{clock(best)}</strong>
      </div>
      {first ? <form className="registration" onSubmit={register} noValidate>
        <input name="name" aria-label="ドライバー名" placeholder="ドライバー名（12文字以内）"
          required maxLength={12} autoComplete="off" enterKeyHint="send" readOnly={pending}
          aria-invalid={!!error} aria-describedby={error?'register-error':undefined} onChange={()=>setError('')}/>
        <button className="primary register" disabled={pending}>
          <Icon name="trophy"/>{pending?'登録中…':'ランキングに登録'}
        </button>
        {error && <p id="register-error" role="alert">{error}</p>}
      </form> : result.inputs.length===0 ? <span>30分を超える記録は送信できません</span> :
        <div className="auto-status">
          {error ? <><span role="alert">{error}</span><button className="glass" onClick={()=>void save(name)}>再送</button></> :
            sending ? <span role="status">ランキングを更新中…</span> :
            <>
              <div role="status">
                <strong>{!initialName && stored ? '✓ ランキングに登録しました'
                  : stored?.ms===best ? '✓ 自己ベストを更新しました'
                  : '自己ベスト　'+clock(stored?.ms ?? previous)}</strong>
                <span>{name}</span>
              </div>
              <EditName name={name}/>
            </>}
        </div>}
    </div>
    <div className="analysis">
      <div className="lap-list">
        {down ? <>
          <div><span>コース全長</span><strong>{(mountain.length/1000).toFixed(2)} km</strong></div>
          <div><span>標高差</span><strong>{Math.round(-mountain.height(mountain.length))} m</strong></div>
          <div><span>最高速度</span><strong>{Math.round(KMH_PER_MPS*Math.max(...result.trace.map(p=>p.speed)))} km/h</strong></div>
          <div><span>自己ベスト</span><strong>{clock(Math.min(previous,best))}</strong></div>
        </> : result.laps.map((lap,i)=><div key={i} className={best===lap?'fastest':''}><span>LAP 0{i+1}</span><strong>{clock(lap)}</strong></div>)}
        <Retry retry={retry} secondary={first} disabled={pending}/>
      </div>
      <div className="telemetry">
        <h3>{down?'山下りの走行ライン':'ベストラップの走行ライン'}</h3>
        <CourseMap mode={result.mode} trace={result.trace}/>
        <div className="scale">{SLOW_KMH} <b/> {MAX_KMH} km/h <span>● 制動開始</span></div>
      </div>
    </div>
  </section>
}
