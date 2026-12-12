import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { Race, encode, replay, HZ, LAPS, clock } from '../src/game/race.ts'
import { pointAt, LENGTH, TURNS, ROAD } from '../src/game/course.ts'
import worker from '../worker/index.ts'
import { sqliteAdapter } from '../worker/local.ts'

import { drive } from './driver.mjs'

test('閉じたコースと各コーナーの接線', () => {
  for (const s of [0, ...TURNS.map(t => t.start)]) {
    const p = pointAt(s - 0.001), q = pointAt(s + 0.001)
    assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.00201)
    assert.ok(Math.cos(p.a - q.a) > 0.99999)
  }
  assert.equal(pointAt(LENGTH).x, 0)
})

test('静止、加速、制動と異常入力、バリア接触', () => {
  const car = new Race()
  const gas = encode({ steer: NaN, gas: true })
  car.step(encode({ steer: Infinity, brake: true }))
  assert.equal(car.speed, 0)
  for (let i = 0; i < HZ * 3; i++) car.step(gas)
  assert.ok(car.speed > 7)
  for (let i = 0; i < HZ * 2; i++) car.step(encode({ steer: 0, brake: true }))
  assert.equal(car.speed, 0)
  let collision = false
  for (let i = 0; i < HZ * 18; i++) {
    car.step(gas)
    assert.ok(Math.abs(car.offset) < ROAD.wall)
    if (car.impact > 0) collision = true
  }
  assert.ok(collision)
  assert.equal(clock(61009), '01:01.009')
})

test('5周×2、最速ラップ・速度記録・リプレイ検証・ランキング登録', async () => {
  const db = new DatabaseSync(':memory:')
  const DB = sqliteAdapter(db)
  async function request(data,mode='circuit',method='POST') {
    const json = JSON.stringify(data)
    return worker.fetch(new Request('https://test.local/api/ranking?mode='+mode, !json ? {} : {
      method, body: json,
      headers: { 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(json)) }
    }), { DB })
  }
  assert.deepEqual(await (await request()).json(), [])
  assert.equal((await request({ name: '<script>', run: 'AA==' })).status, 400)
  assert.equal((await request({ name: 'テスト', driver:'a'.repeat(32), run: 'AA==' })).status, 422)
  const times = []
  for (const limit of [12, 17]) {
    const car = drive(limit)
    console.log('lap times', car.laps.map(clock), car.ticks)
    assert.equal(car.laps.length, LAPS)
    assert.equal(car.best, Math.min(...car.laps))
    assert.ok(car.bestTrace.length > 370)
    assert.ok(car.bestTrace.some(s => s.brake))
    const bytes = car.inputs.slice(0, car.ticks)
    assert.equal(replay(bytes), car.best)
    assert.equal(replay(bytes.slice(0,-1)), null)
    assert.equal(replay(Uint8Array.of(254)), null)
    times.push(car.best)
    const record = { driver: String(limit).repeat(16), name: 'カート' + limit, run: Buffer.from(bytes).toString('base64'), ms: 1 }
    for (let i = 0; i < 2; i++) assert.equal((await (await request(record)).json()).ms, car.best)
  }
  const board = await (await request()).json()
  assert.deepEqual(board.map(row => row.ms), times.sort((a,b) => a-b))
  const driver = '12'.repeat(16)
  const post = async (car, mode) => {
    const res = await request({driver,name:'カート12',run:Buffer.from(car.inputs.slice(0,car.ticks)).toString('base64')}, mode)
    assert.equal(res.status,200)
    return (await res.json()).ms
  }
  const fast = drive(16)
  assert.equal(await post(fast),fast.best)
  assert.equal(await post(drive(11)),fast.best)
  assert.equal((await (await request()).json()).length,2)
  // 改名前のリクエストが遅れても、他コースへは新しい名前を引き継ぐ。
  const change = (name,id=driver) => request({driver:id,name},'circuit','PATCH')
  assert.equal((await change('カート17')).status,409)
  assert.equal((await change('  ')).status,400)
  assert.equal((await change('<script>')).status,400)
  assert.equal((await change('改名','broken')).status,400)
  assert.equal((await change('改名','b'.repeat(32))).status,404)
  assert.deepEqual(await (await change(' ヒルクライム ')).json(),{name:'ヒルクライム'})
  const descent = drive(17,'mountain')
  assert.equal(descent.laps.length,1)
  assert.equal(await post(descent,'mountain'),descent.best)
  assert.deepEqual(await (await request(undefined,'mountain')).json(),[{name:'ヒルクライム',ms:descent.best}])
  assert.equal((await (await request()).json()).length,2)
  assert.equal((await change('新しい名前')).status,200)
  assert.equal(await post(drive(10)),fast.best)
  assert.deepEqual(await (await request(undefined,'mountain')).json(),[{name:'新しい名前',ms:descent.best}])
  const renamed = await (await request()).json()
  assert.deepEqual(renamed.find(row=>row.name==='新しい名前'),{name:'新しい名前',ms:fast.best})
  assert.ok(renamed.some(row=>row.name==='カート17'))
  assert.equal(renamed.length,2)
  const invalid = Buffer.alloc(fast.ticks,encode({steer:0,gas:true})).toString('base64')
  assert.equal((await request({driver,name:'新しい名前',run:invalid})).status,422)
  db.exec("INSERT INTO times(run,name,ms) VALUES ('v1','旧記録',58500),('v2','旧記録',57600)")
  assert.equal((await (await request()).json()).filter(row=>row.name==='旧記録')[0].ms,57600)
  db.close()
})


for (const mode of ['mountain','circuit']) {
  test(mode+'の縁石は通過でき、壁への接触で走行が終了する',()=>{
    const car = new Race(true,mode)
    const gas = encode({steer:0,gas:true})
    car.offset = ROAD.halfWidth
    car.step(gas)
    assert.ok(car.onCurb)
    assert.ok(!car.ended)
    for (let i=0;i<HZ*25 && !car.ended;i++) car.step(gas)
    assert.ok(car.crashed && car.ended && !car.finished)
    const ticks = car.ticks, distance = car.distance
    car.step(gas)
    assert.equal(car.speed,0)
    assert.equal(car.ticks,ticks)
    assert.equal(car.distance,distance)
    assert.equal(car.laps.length,0)
    assert.equal(replay(new Uint8Array(HZ*300).fill(gas),mode),null)
    assert.ok(drive(16,mode).finished)
  })

  test(mode+'でフィニッシュと衝突が同フレームなら記録をつけない',()=>{
    const car = new Race(true,mode)
    if (mode==='circuit') car.laps = Array(LAPS-1).fill(60000)
    car.distance = car.route.length-0.001
    car.offset = -ROAD.wall + ROAD.kartHalfWidth + 0.001
    car.speed = 15
    car.heading = -0.1
    car.step(encode({steer:0,gas:true}))
    assert.ok(car.crashed && !car.finished)
  })
}
