import { useRef, useState, type FormEvent } from 'react'
import { renameDriver, message } from '../game/ranking.ts'
import { Icon } from './Brand.tsx'

export function EditName({name}:{name:string}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [error,setError] = useState('')
  const [saving,setSaving] = useState(false)
  async function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (saving) return
    const input = String(new FormData(e.currentTarget).get('name') ?? '').trim()
    if (!input) { setError('名前を入力してください'); return }
    setSaving(true)
    try {
      if (input!==name) await renameDriver(input)
      dialog.current?.close()
    } catch (err) {
      setError(message(err,'変更できませんでした。通信状態を確認してください'))
    } finally {
      setSaving(false)
    }
  }
  return <>
    <button className="glass edit-name" onClick={()=>{
      setError('')
      dialog.current?.querySelector('form')?.reset()
      dialog.current?.showModal()
    }}><Icon name="edit"/>名前変更</button>
    <dialog ref={dialog} className="popup rename" aria-label="登録名の変更" onCancel={e=>{ if (saving) e.preventDefault() }}>
      <form onSubmit={save}>
        <header><Icon name="edit"/>登録名の変更</header>
        <p>両コースの記録はそのまま残ります。</p>
        <input name="name" defaultValue={name} aria-label="新しいドライバー名" placeholder="12文字以内" required maxLength={12} autoComplete="off" onChange={()=>setError('')}/>
        {error && <div role="alert">{error}</div>}
        <footer>
          <button className="glass" type="button" onClick={()=>dialog.current?.close()} disabled={saving}>キャンセル</button>
          <button className="primary" disabled={saving}>{saving?'保存中…':'変更を保存'}</button>
        </footer>
      </form>
    </dialog>
  </>
}
