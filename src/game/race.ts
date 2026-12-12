import { ROAD, routes, type Mode } from './course.ts'

export const LAPS = 5
export const HZ = 60
export const DT = 1 / HZ
export const MAX_TICKS = HZ * 60 * 30
// 走行計算は m/s、表示は km/h。コースとリプレイで同じ上限を参照する。
export const MAX_KMH = 100
export const KMH_PER_MPS = 3.6
export const KART = {
  maxSpeed: MAX_KMH / KMH_PER_MPS, acceleration: 7.2, braking: 9.1, grip: 12.1,
  powerFalloff: 0.01, airResistance: 0.00135, longitudinalGrip: 0.88,
  wheelbase: 1.08, maxSteering: 0.24, steeringRate: 3.9, rolling: 0.57,
}
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
export type Controls = { steer: number, gas: boolean, brake: boolean }
export type Sample = { distance: number, offset: number, speed: number, brake: boolean }
export type Result = { mode: Mode, laps: number[], trace: Sample[], inputs: Uint8Array }
export const neutral = (): Controls => ({ steer: 0, gas: false, brake: false })

// 1フレーム1バイト。端末とサーバーで同じ入力を再生する。
const STEPS = 40
const RANGE = STEPS * 2 + 1
export function encode({ steer, gas, brake }: Controls) {
  const axis = Number.isFinite(steer) ? clamp(steer, -1, 1) : 0
  return Math.round(axis * STEPS) + STEPS + (brake ? 2 : gas ? 1 : 0) * RANGE
}

const LIMIT = ROAD.wall - ROAD.kartHalfWidth
export class Race {
  distance = 0
  offset = 0
  heading = 0
  speed = 0
  steer = 0
  lateral = 0
  acceleration = 0
  slip = 0
  impact = 0
  crashed = false
  gas = false
  braking = false
  ticks = 0
  laps: number[] = []
  lapStart = 0
  best = Infinity
  trace: Sample[] = []
  bestTrace: Sample[] = []
  inputs: Uint8Array | undefined
  private lastSample = -1

  readonly route
  constructor(record = true, mode:Mode = 'circuit') {
    this.route = routes[mode]
    if (record) this.inputs = new Uint8Array(MAX_TICKS)
  }
  get elapsed() { return Math.max(0, this.ticks * 1000 / HZ - this.lapStart) }
  get finished() { return this.laps.length === (this.route.downhill ? 1 : LAPS) }
  get ended() { return this.crashed || this.finished }
  get onCurb() { return Math.abs(this.offset) > ROAD.halfWidth - 0.15 }

  // 縦・横のタイヤグリップを共有。強いブレーキ中や芝では旋回力が落ちる。
  step(input: number) {
    if (this.ended) return
    if (this.inputs && this.ticks < MAX_TICKS) this.inputs[this.ticks] = input
    this.gas = input >= RANGE && input < RANGE * 2
    this.braking = input >= RANGE * 2
    const target = (input % RANGE - STEPS) / STEPS
    const rate = KART.steeringRate * DT
    this.steer += clamp(target - this.steer, -rate, rate)
    const speed = this.speed
    const { length, sectionAt, wrap, downhill, grade } = this.route
    const slope = grade(this.distance)
    const gravity = -9.81 * slope * Math.cos(this.heading) / Math.sqrt(1 + slope*slope)
    const grass = Math.abs(this.offset) > ROAD.halfWidth + ROAD.curb - 0.18
    const grip = KART.grip * (grass ? 0.52 : this.onCurb ? 0.86 : 1)
    const power = this.gas ? KART.acceleration / (1 + KART.powerFalloff * speed) : 0
    const drag = KART.rolling + KART.airResistance * speed * speed + (grass ? 3.3 : this.onCurb ? 0.75 : 0)
    // 芝や縁石でも駆動・制動力がタイヤのグリップを超えないようにする。
    const traction = grip * KART.longitudinalGrip
    const force = this.braking ? -Math.min(KART.braking, traction) : Math.min(power, traction)
    const available = Math.sqrt(grip * grip - force * force)
    const steering = this.steer * KART.maxSteering / (1 + speed * 0.048)
    const desired = speed * speed * Math.tan(steering) / KART.wheelbase
    const cornering = clamp(desired, -available, available)
    this.lateral += (cornering - this.lateral) * 0.25
    this.slip = clamp((Math.abs(desired) - available) / grip, 0, 1)
    this.acceleration = force + gravity - drag - Math.abs(cornering) * 0.059 - this.slip * 2.35
    this.speed = clamp(speed + this.acceleration * DT, 0, KART.maxSpeed)
    const yaw = this.lateral / Math.max(speed, 2)
    const v = (this.speed + speed) * 0.5
    const angle = this.heading + yaw * DT * 0.5
    // 中心線上の距離と横ずれに分け、内側を走るほど走行距離が短くなる。
    const bend = sectionAt(wrap(this.distance)).bend
    const travel = v * DT * Math.cos(angle) / Math.hypot(1 - this.offset * bend, slope)
    this.offset += v * DT * Math.sin(angle)
    this.distance += travel
    if (downhill && this.distance < 0) {
      this.distance = this.speed = this.heading = 0
    }
    this.heading += yaw * DT - travel * bend
    // 接触したフレームはゴール判定をせず、以後の入力も受け付けない。
    if (Math.abs(this.offset) >= LIMIT) {
      this.offset = Math.sign(this.offset) * LIMIT
      this.impact = Math.min(1, Math.abs(Math.sin(angle)) * v * 0.14)
      this.crashed = true
      this.speed = this.lateral = 0
      this.gas = this.braking = false
      this.ticks++
      return
    }
    if (this.inputs && this.distance >= this.lastSample + 1) {
      this.trace.push({ distance: this.distance, offset: this.offset, speed: v, brake: this.braking })
      this.lastSample = this.distance
    }
    // Safari と Workers の三角関数の微差が周回中に累積しないようにする。
    this.distance = Math.round(this.distance * 1e8) / 1e8
    this.offset = Math.round(this.offset * 1e8) / 1e8
    this.heading = Math.round(this.heading * 1e8) / 1e8
    this.lateral = Math.round(this.lateral * 1e8) / 1e8
    this.speed = Math.min(KART.maxSpeed, Math.round(this.speed * 1e8) / 1e8)
    this.ticks++
    if (this.distance >= length) {
      this.distance -= length
      const split = (this.ticks - this.distance / travel) * 1000 / HZ
      const time = Math.round(split - this.lapStart)
      this.laps.push(time)
      if (time < this.best) {
        this.best = time
        this.bestTrace = this.trace
      }
      this.lapStart = split
      this.trace = []
      this.lastSample = -1
    }
  }
}

export function replay(bytes: Uint8Array, mode:Mode = 'circuit') {
  const route = routes[mode]
  const minimum = HZ * (route.downhill ? 1 : LAPS) * route.length * 0.35 / KART.maxSpeed
  if (bytes.length > MAX_TICKS || bytes.length < minimum) return null
  const race = new Race(false,mode)
  for (const byte of bytes) {
    if (byte >= RANGE * 3 || race.ended) return null
    race.step(byte)
  }
  return race.finished ? race.best : null
}

export function clock(ms: number) {
  if (!isFinite(ms)) return '--:--.---'
  const time = Math.floor(ms)
  return String(Math.floor(time / 60000)).padStart(2, '0') + ':' +
    String(Math.floor(time / 1000) % 60).padStart(2, '0') + '.' + String(time % 1000).padStart(3, '0')
}
