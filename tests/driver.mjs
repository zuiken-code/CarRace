import { encode, Race, MAX_TICKS } from '../src/game/race.ts'
import { ROAD } from '../src/game/course.ts'

// コース中央を追う。全開走行と減速走行で同じ操舵を使用する。
export function steerAlongCourse(car) {
  const p = car.route.pointAt(car.distance, car.offset)
  const target = car.route.pointAt(car.distance + 6.5)
  const angle = Math.atan2(target.z - p.z, target.x - p.x) - p.a - car.heading
  return Math.sin(angle) * 2.2
}

// テスト専用ドライバー。先の地点へ向けて舵を取り、カーブ手前で減速する。
export function drive(limit, mode = 'circuit') {
  const car = new Race(true,mode)
  const { pointAt } = car.route
  // 上限速度からの制動距離に合わせて、次のコーナーを探す。
  const deceleration = 6
  const margin = 3
  const lookAhead = limit ** 2 / (2 * deceleration) + margin
  let maxOffset = 0
  while (!car.ended && car.ticks < MAX_TICKS) {
    const steer = steerAlongCourse(car)
    let desired = limit
    for (let d = 0; d <= lookAhead; d += 2) {
      const k = pointAt(car.distance + d).bend
      if (k) desired = Math.min(desired, Math.sqrt(8 / Math.abs(k) + 2 * deceleration * Math.max(0, d - margin)))
    }
    car.step(encode({ steer, gas: car.speed < desired, brake: car.speed > desired + 0.6 }))
    maxOffset = Math.max(maxOffset, Math.abs(car.offset))
  }
  if (!car.finished || maxOffset >= ROAD.halfWidth) throw new Error('テスト走行失敗 ' + maxOffset)
  return car
}
