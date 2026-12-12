import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mountain, circuit } from '../src/game/course.ts'
import { encode, HZ, Race, replay } from '../src/game/race.ts'
import { drive } from './driver.mjs'

test('山道は常に下り、ゴールが独立し、標高と勾配が一致する',()=>{
  for(let s=0;s<mountain.length;s+=2) {
    assert.ok(mountain.grade(s)<0)
    const p=mountain.pointAt(s)
    const q=mountain.pointAt(s+0.01)
    assert.ok(Math.abs((q.y-p.y)/0.01-mountain.grade(s))<0.0001)
    assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<=0.0101)
  }
  assert.equal(mountain.pointAt(mountain.length).z,504)
  assert.equal(circuit.pointAt(circuit.length).z,0)
  assert.equal(Math.round(mountain.height(mountain.length)),-229)
})

test('下りの惰性加速、制動、途中リプレイと異なるモードの拒否',()=>{
  const car=new Race(true,'mountain')
  const idle=encode({steer:0,gas:false,brake:false})
  for(let i=0;i<HZ*3;i++) car.step(idle)
  assert.ok(car.speed>1)
  const brake=encode({steer:0,gas:false,brake:true})
  for(let i=0;i<HZ;i++) car.step(brake)
  assert.equal(car.speed,0)
  const run=drive(18,'mountain')
  const data=run.inputs.slice(0,run.ticks)
  assert.equal(replay(data,'mountain'),run.best)
  assert.equal(replay(data.slice(0,-1),'mountain'),null)
  assert.equal(replay(data,'circuit'),null)
  assert.equal(replay(Uint8Array.from([...data,0]),'mountain'),null)
})
