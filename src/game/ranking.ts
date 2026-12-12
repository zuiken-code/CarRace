import type { Mode } from './course.ts'
import type { Result } from './race.ts'

export type Entry = { name:string, ms:number }
type Submission = Entry & { run:string, driver:string }
const prefix = 'circuit-lab:'
const ram = new Map<string,string>()

// HTTPのLANプレビューでも使える乱数を使用。プライベートモード等ではメモリーに退避する。
export function read(key:string) {
  try { return localStorage.getItem(prefix+key) ?? ram.get(key) ?? '' }
  catch { return ram.get(key) ?? '' }
}
export function write(key:string, value:string) {
  ram.set(key,value)
  try {
    if (value) localStorage.setItem(prefix+key,value)
    else localStorage.removeItem(prefix+key)
  } catch { /* 保存できないブラウザでもプレイは継続 */ }
}
function driverId() {
  let id = read('driver')
  if (!/^[a-f0-9]{32}$/.test(id)) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')
    write('driver',id)
  }
  return id
}
export const endpoint = (mode:Mode) => '/api/ranking?mode='+mode
export function personalBest(mode:Mode) {
  const ms = Number(read('best:'+mode))
  return Number.isSafeInteger(ms) && ms>0 ? ms : Infinity
}
export const driverName = () => read('name')

const NAME_CHANGED = 'circuit-lab:profile'
export function subscribeName(refresh:()=>void) {
  window.addEventListener('storage',refresh)
  window.addEventListener(NAME_CHANGED,refresh)
  return ()=>{
    window.removeEventListener('storage',refresh)
    window.removeEventListener(NAME_CHANGED,refresh)
  }
}
function saveName(name:string) {
  write('name',name)
  window.dispatchEvent(new Event(NAME_CHANGED))
}

async function send(url:string,method:'PATCH'|'POST',body:object) {
  const abort = new AbortController()
  const timeout = setTimeout(()=>abort.abort(),12000)
  try {
    const response = await fetch(url,{
      method,headers:{'Content-Type':'application/json'},
      body:JSON.stringify(body),signal:abort.signal,
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error ?? '登録できませんでした')
    if (typeof data.name !== 'string' || !data.name) throw new Error('登録名を確認できません')
    return data
  } finally {
    clearTimeout(timeout)
  }
}

export async function renameDriver(name:string) {
  const driver = read('driver')
  const data = await send('/api/ranking','PATCH',{name,driver})
  if (read('driver')!==driver) return
  saveName(data.name)
  for (const mode of ['mountain','circuit'] as const) {
    const queued = pending(mode)
    if (queued) write('pending:'+mode, JSON.stringify({...queued,name:data.name}))
  }
}

async function upload(mode:Mode, entry:Submission) {
  const before = driverName()
  const data:Entry = await send(endpoint(mode),'POST',entry)
  if (!Number.isSafeInteger(data.ms) || data.ms<=0 || data.ms>entry.ms) throw new Error('タイムが一致しません')
  if (read('driver')!==entry.driver) return data
  // 古いリクエストの応答で改名を巻き戻さない。
  if (driverName()===before && before!==data.name) saveName(data.name)
  write('best:'+mode,String(Math.min(data.ms,personalBest(mode))))
  const queued = pending(mode)
  if (queued && queued.ms >= data.ms) write('pending:'+mode,'')
  return data
}

function pending(mode:Mode):Submission | undefined {
  try {
    const value = JSON.parse(read('pending:'+mode) || 'null')
    if (value && Number.isSafeInteger(value.ms) && typeof value.run==='string' && value.driver===read('driver')) return value
  } catch { /* 壊れたキャッシュは無視 */ }
}

export function resync() {
  for (const mode of ['mountain','circuit'] as const) {
    const item = pending(mode)
    if (item && item.ms < personalBest(mode)) void upload(mode,item).catch(()=>{})
  }
}

// 初回のみ明示的に登録。以降は最速の未送信記録を残し、通信回復時にも再試行。
export function submit(result:Result, name:string) {
  const mode = result.mode
  const ms = Math.min(...result.laps)
  const old = pending(mode)
  if (old && old.ms <= ms) return upload(mode,old)
  let raw = ''
  for (let i=0;i<result.inputs.length;i+=8192) raw += String.fromCharCode(...result.inputs.subarray(i,i+8192))
  const item = { name,ms,driver:driverId(),run:btoa(raw) }
  if (driverName()) write('pending:'+mode, JSON.stringify(item))
  return upload(mode,item)
}


export function message(error:unknown,fallback:string) {
  return error instanceof Error && /[ぁ-んァ-ン]/.test(error.message) ? error.message : fallback
}
