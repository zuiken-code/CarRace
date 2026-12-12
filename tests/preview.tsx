import { createRoot } from 'react-dom/client'
import App from '../src/App.tsx'
import { drive } from './driver.mjs'
import '../src/index.css'

// 操作データで完走した直後から、実際のアプリで登録・改名・再走を検証。
const mode = location.search.includes('mountain')?'mountain':'circuit'
const car = drive(location.search.includes('slow')?12:17,mode)
const initialResult = { mode, laps:car.laps, trace:car.bestTrace, inputs:car.inputs.slice(0,car.ticks) }
const root = createRoot(document.getElementById('root')!)
root.render(<App initialResult={initialResult}/>)
if (import.meta.hot) import.meta.hot.dispose(()=>root.unmount())
