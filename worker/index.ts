import type { Mode } from '../src/game/course.ts'
import { replay, MAX_TICKS } from '../src/game/race.ts'

// D1 と LAN テスト用 SQLite が共有する最小限のインターフェース
export interface Database {
  prepare(sql: string): {
    bind(...args: (string | number)[]): { run(): Promise<unknown>, all(): Promise<{ results: unknown[] }> }
    all(): Promise<{ results: unknown[] }>
    run(): Promise<unknown>
  }
}
const schema = 'CREATE TABLE IF NOT EXISTS times (id INTEGER PRIMARY KEY, run TEXT NOT NULL UNIQUE, name TEXT NOT NULL, ms INTEGER NOT NULL CHECK(ms>0))'
// 旧版の times はそのまま残す。新規記録はドライバーとコースで一意にする。
const personal = `CREATE TABLE IF NOT EXISTS personal (
  mode TEXT NOT NULL, driver TEXT NOT NULL, name TEXT NOT NULL,
  run TEXT NOT NULL UNIQUE, ms INTEGER NOT NULL CHECK(ms>0),
  PRIMARY KEY(mode,driver)
)`
// ほかのコースへの初登録や、改名前に保存した操作データの再送でも現在の名前を優先する。
const update = `INSERT OR IGNORE INTO personal(mode,driver,name,run,ms)
  VALUES(?,?,COALESCE((SELECT name FROM personal WHERE driver=? LIMIT 1),?),?,?)
  ON CONFLICT(mode,driver) DO UPDATE SET ms=excluded.ms, run=excluded.run
  WHERE excluded.ms < personal.ms`
const rename = `UPDATE personal SET name=? WHERE driver=?
  AND NOT EXISTS (SELECT 1 FROM personal WHERE name=? COLLATE NOCASE AND driver<>?)
  RETURNING name`
const leaders = `WITH scores AS (
  SELECT name,ms FROM times WHERE ?='circuit'
  UNION ALL SELECT name,ms FROM personal WHERE mode=?
) SELECT name,min(ms) AS ms FROM scores GROUP BY name COLLATE NOCASE ORDER BY ms,name LIMIT 50`
async function digest(bytes:Uint8Array<ArrayBuffer>) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
  return btoa(String.fromCharCode(...hash))
}
const ready = new WeakMap<Database, Promise<unknown>>()
export const MAX_BODY = Math.ceil(MAX_TICKS / 3) * 4 + 512

const reply = (body: unknown, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
})

async function register(request: Request, db: Database, mode:Mode) {
  const size = Number(request.headers.get('content-length'))
  if (!size || size > MAX_BODY || !request.headers.get('content-type')?.startsWith('application/json')) {
    return reply({ error: '送信データを確認してください' }, 400)
  }
  const data = await request.json().catch(() => null) as { name?: unknown, run?: unknown, driver?:unknown } | null
  const name = typeof data?.name === 'string' ? data.name.trim().normalize('NFC') : ''
  if (!/^[\p{L}\p{M}\p{N} ー・_.-]{1,12}$/u.test(name) || !/[\p{L}\p{N}]/u.test(name)) {
    return reply({ error: '名前は文字・数字を含む12文字以内で入力してください' }, 400)
  }
  if (typeof data?.driver !== 'string' || !/^[a-f0-9]{32}$/.test(data.driver)) {
    return reply({error:'ドライバーIDが不正です'},400)
  }
  const driver = await digest(new TextEncoder().encode(data.driver))
  if (request.method==='PATCH') {
    const { results } = await db.prepare(rename).bind(name,driver,name,driver).all()
    if (results.length) return reply(results[0])
    const current = await db.prepare('SELECT 1 FROM personal WHERE driver=? LIMIT 1').bind(driver).all()
    return current.results.length ? reply({error:'この名前は使用されています'},409)
      : reply({error:'この端末の登録が見つかりません'},404)
  }
  if (typeof data.run !== 'string' || data.run.length > MAX_BODY) return reply({ error: '走行記録がありません' }, 400)
  let bytes: Uint8Array<ArrayBuffer>
  try {
    bytes = Uint8Array.from(atob(data.run), char => char.charCodeAt(0))
  } catch {
    return reply({ error: '走行記録が不正です' }, 400)
  }
  const ms = replay(bytes,mode)
  if (!ms) return reply({ error: '完走記録を確認できませんでした' }, 422)
  const run = await digest(bytes)
  await db.prepare(update).bind(mode,driver,driver,name,run,ms).run()
  const { results } = await db.prepare('SELECT name,ms FROM personal WHERE mode=? AND driver=?').bind(mode,driver).all()
  return results[0] ? reply(results[0]) : reply({error:'同じ走行記録は送信済みです'},409)
}

export default {
  async fetch(request: Request, { DB }: { DB: Database }) {
    if (new URL(request.url).pathname !== '/api/ranking') return reply({}, 404)
    if (!['GET','POST','PATCH'].includes(request.method)) return reply({}, 405)
    const mode = new URL(request.url).searchParams.get('mode') ?? 'circuit'
    if (mode!=='circuit' && mode!=='mountain') return reply({},400)
    const origin = request.headers.get('origin')
    if (origin && origin !== new URL(request.url).origin) return reply({}, 403)
    try {
      if (!ready.has(DB)) {
        ready.set(DB, DB.prepare(schema).run().then(() => DB.prepare(personal).run()))
      }
      await ready.get(DB)
      if (request.method !== 'GET') return await register(request, DB, mode)
      const { results } = await DB.prepare(leaders).bind(mode,mode).all()
      return reply(results)
    } catch (err) {
      ready.delete(DB)
      console.error('ランキング処理に失敗しました', err)
      return reply({ error: 'ランキングに接続できません' }, 503)
    }
  },
}
