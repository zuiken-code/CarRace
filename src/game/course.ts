// コースはメートル単位。直線と一定半径の円弧を接線でつなぐ。
const SCALE = 0.8
export const ROAD = { halfWidth: 4.15, curb: 0.72, wall: 5.85, kartHalfWidth: 0.63 }
const corners = [
  [87, 0, 21], [87, 46, 14], [38, 46, 12], [38, 82, 13],
  [74, 82, 11], [74, 108, 11], [-3, 108, 24], [-32, 77, 23],
  [-68, 107, 15], [-102, 107, 17], [-102, 65, 17], [-40, 65, 12],
  [-40, 37, 12], [-93, 37, 14], [-93, 0, 18],
].map(([x, z, radius]) => ({ x: x * SCALE, z: z * SCALE, radius: radius * SCALE }))

type Section = { start: number, x: number, z: number, angle: number, bend: number }

export type Mode = 'circuit' | 'mountain'
const mountainCorners = [
  [100,0,55], [155,-54,47], [245,-54,64], [323,30,49],
  [430,30,24], [430,86,24], [245,86,42], [193,144,32],
  [105,144,25], [105,208,25], [220,208,55], [280,254,35],
  [367,207,32], [467,237,36], [494,315,38], [416,380,46],
  [270,380,46], [198,325,39], [84,325,29], [84,400,30],
  [196,465,57], [338,465,82], [414,504,65],
].map(([x,z,radius])=>({x,z,radius}))

// 山の縦断線形。標高の微分を勾配としてカメラと加減速で共有する。
const elevation = (s:number) => -0.097*s - 2.4*Math.sin(s/58) - 0.6*Math.sin(s/21)
const incline = (s:number) => -0.097 - (2.4/58)*Math.cos(s/58) - (0.6/21)*Math.cos(s/21)

function buildRoute(mode:Mode, corners:typeof mountainCorners, end:{x:number,z:number}) {
  const downhill = mode === 'mountain'
  const sections: Section[] = []
  let length = 0
  let x = 0, z = 0
  const origin = { x, z }
  for (const [i, corner] of corners.entries()) {
    const prev = corners[i - 1] ?? origin
    const next = corners[i + 1] ?? end
    const angle = Math.atan2(corner.z - prev.z, corner.x - prev.x)
    const exit = Math.atan2(next.z - corner.z, next.x - corner.x)
    const turn = Math.atan2(Math.sin(exit - angle), Math.cos(exit - angle))
    const lead = corner.radius * Math.tan(Math.abs(turn) / 2)
    const straight = Math.hypot(corner.x - x, corner.z - z) - lead
    if (straight < 0) throw new Error('コーナーの半径が大きすぎます')
    sections.push({ start: length, x, z, angle, bend: 0 })
    length += straight
    x = corner.x - lead * Math.cos(angle)
    z = corner.z - lead * Math.sin(angle)
    sections.push({ start: length, x, z, angle, bend: Math.sign(turn) / corner.radius })
    length += corner.radius * Math.abs(turn)
    x = corner.x + lead * Math.cos(exit)
    z = corner.z + lead * Math.sin(exit)
  }
  sections.push({ start: length, x, z, angle: 0, bend: 0 })
  length += end.x - x
  const turns = sections.filter(section => section.bend !== 0)
  const wrap = downhill ? (s:number)=>s : (s:number) => s - length * Math.floor(s / length)
  const height = downhill ? elevation : () => 0
  const grade = downhill ? incline : () => 0

  // 物理計算と描画で同じコース定義を参照する。
  function sectionAt(s: number) {
    let lo = 0, hi = sections.length
    while (hi - lo > 1) {
      const mid = (hi + lo) >> 1
      if (sections[mid].start <= s) lo = mid
      else hi = mid
    }
    return sections[lo]
  }

  function pointAt(distance: number, offset = 0) {
    const s = wrap(distance)
    const { start, x, z, angle, bend } = sectionAt(s)
    const d = s - start
    const a = angle + bend * d
    const dx = bend ? (Math.sin(a) - Math.sin(angle)) / bend : d * Math.cos(a)
    const dz = bend ? (Math.cos(angle) - Math.cos(a)) / bend : d * Math.sin(a)
    return { x: x + dx - offset * Math.sin(a), z: z + dz + offset * Math.cos(a), y:height(s), a, bend }
  }
  const outline = Array.from({length:361},(_,i)=>pointAt(i*length/360))
  return { mode, length, turns, wrap, sectionAt, pointAt, grade, height, outline, downhill }
}

export const circuit = buildRoute('circuit', corners, { x:0,z:0 })
export const mountain = buildRoute('mountain', mountainCorners, { x:552,z:504 })
export const routes = { circuit, mountain }
export const { length:LENGTH, turns:TURNS, pointAt } = circuit
