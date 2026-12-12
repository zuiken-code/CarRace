import { useEffect, useState } from 'react'
import { Icon } from './Brand.tsx'

// iPhoneでページ全体の全画面化が使えない場合はホーム画面起動を案内。
const doc = document as Document & {webkitFullscreenElement?:Element, webkitExitFullscreen?:()=>void}
function active() {
  return !!(document.fullscreenElement || doc.webkitFullscreenElement)
}
export function Fullscreen() {
  const [full,setFull] = useState(active)
  const [help,setHelp] = useState(false)
  useEffect(()=>{
    function change() { setFull(active()) }
    document.addEventListener('fullscreenchange',change)
    document.addEventListener('webkitfullscreenchange',change)
    return ()=>{
      document.removeEventListener('fullscreenchange',change)
      document.removeEventListener('webkitfullscreenchange',change)
    }
  },[])
  async function toggle() {
    const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?:()=>void }
    try {
      if (active()) {
        if (document.exitFullscreen) await document.exitFullscreen()
        else doc.webkitExitFullscreen?.()
      } else if (root.requestFullscreen && document.fullscreenEnabled) await root.requestFullscreen()
      else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen()
      else setHelp(true)
    } catch { setHelp(true) }
  }
  if ((navigator as Navigator & {standalone?:boolean}).standalone || matchMedia('(display-mode: standalone)').matches) return null
  return <>
    <button className="glass square" onClick={toggle} aria-label={full?'全画面を解除':'全画面表示'}><Icon name={full?'shrink':'expand'}/></button>
    {help && <div className="fullscreen-help" role="dialog" aria-label="全画面表示の手順">
      <Icon name="expand"/>
      <h2>全画面でプレイするには</h2>
      <p>このブラウザでは全画面に切り替えられません。<br/>iPhoneのSafariでは「共有」→「ホーム画面に追加」を選び、<br/>ウェブアプリとして開いてください。</p>
      <button className="primary" onClick={()=>setHelp(false)}>閉じる</button>
    </div>}
  </>
}
