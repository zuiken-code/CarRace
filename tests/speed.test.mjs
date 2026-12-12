import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Race, encode, replay, KART, KMH_PER_MPS, HZ } from '../src/game/race.ts'
import { ROAD } from '../src/game/course.ts'
import { drive, steerAlongCourse } from './driver.mjs'

const EXPECTED_KMH = 100

for (const mode of ['mountain','circuit']) {
  test(mode+'の'+EXPECTED_KMH+' km/h上限・制動・低グリップ時の再加速',()=>{
    const car = new Race(false,mode)
    car.speed = (EXPECTED_KMH - 1) / KMH_PER_MPS
    const gas = encode({steer:0,gas:true})
    for (let tick=0;tick<HZ;tick++) {
      car.step(gas)
      assert.ok(car.speed * KMH_PER_MPS <= EXPECTED_KMH)
    }
    assert.ok(Math.abs(car.speed * KMH_PER_MPS - EXPECTED_KMH) < 1e-6)
    car.step(encode({steer:0,brake:true}))
    assert.ok(car.speed < KART.maxSpeed)
    const verge = new Race(false,mode)
    verge.offset = ROAD.halfWidth + ROAD.curb
    verge.step(gas)
    assert.ok(Number.isFinite(verge.heading) && verge.speed > 0)
  })

  test(mode+'は全開だと最初のカーブで衝突し、減速すれば完走・再検証できる',()=>{
    const fast = new Race(false,mode)
    for(let i=0;i<15*HZ && !fast.ended;i++) {
      fast.step(encode({steer:steerAlongCourse(fast),gas:true}))
    }
    assert.ok(fast.crashed)
    assert.ok(fast.distance >= fast.route.turns[0].start && fast.distance < fast.route.turns[1].start)
    const car = drive(KART.maxSpeed,mode)
    assert.ok(car.finished && car.bestTrace.some(point=>point.brake))
    const peak = Math.max(...car.bestTrace.map(point=>point.speed)) * KMH_PER_MPS
    assert.ok(peak <= EXPECTED_KMH)
    if (mode==='mountain') assert.ok(Math.round(peak) === EXPECTED_KMH)
    assert.equal(replay(car.inputs.slice(0,car.ticks),mode),car.best)
  })
}
