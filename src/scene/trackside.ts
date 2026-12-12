import * as T from 'three'
import { pointAt, ROAD, LENGTH, TURNS } from '../game/course.ts'
import { paint } from './surfaces.ts'

// 反復する構造物をインスタンス化して描画コールを抑える。
export function trackside(scene: T.Scene) {
  const blocks: { matrix: T.Matrix4, color: T.Color }[] = []
  const dummy = new T.Object3D()
  function block(x: number, y: number, z: number, w: number, h: number, d: number, color: number, a = 0, roll = 0) {
    dummy.position.set(x,y,z)
    dummy.scale.set(w,h,d)
    dummy.rotation.set(0,-a,roll,'YXZ')
    dummy.updateMatrix()
    blocks.push({ matrix:dummy.matrix.clone(), color:new T.Color(color) })
  }
  const black = 0x202328, metal = 0xafb2b0, ivory = 0xe8e5da, red = 0xce2824, yellow = 0xffc907
  const n = Math.ceil(LENGTH / 1.5)
  for (let i = 0; i < n; i++) {
    for (const sign of [-1,1]) {
      const s = LENGTH * i / n
      const p = pointAt(s, sign * (ROAD.wall + 0.23))
      const q = pointAt(s + LENGTH / n,sign * (ROAD.wall + 0.23))
      const x = (p.x + q.x) / 2, z = (p.z + q.z) / 2
      const a = Math.atan2(q.z - p.z, q.x - p.x)
      const len = Math.hypot(p.x - q.x, p.z - q.z)
      const tint = (Math.floor(i / 3) % 2 ? ivory : red)
      block(x,0.23,z,len + 0.025,0.53,0.48,tint,a)
      block(x,0.513,z,len - 0.02,0.075,0.32,tint,a)
      block(x,0.05,z,len + 0.02,0.105,0.51,black,a)
    }
  }

  const quad = new T.PlaneGeometry(1,1)
  function sign(texture: T.Texture,x: number,y: number,z: number,w: number,h: number,yaw: number,alpha = false) {
    const mesh = new T.Mesh(quad, new T.MeshBasicMaterial({
      map:texture, side:T.DoubleSide, transparent:alpha, depthWrite:!alpha,
    }))
    mesh.scale.set(w,h,1)
    mesh.rotation.y = yaw
    mesh.position.set(x,y,z)
    mesh.castShadow = !alpha
    scene.add(mesh)
  }
  const banner = paint(1024,128,c => {
    c.fillStyle = '#101319'
    c.fillRect(0,0,1024,128)
    c.fillStyle = '#ffda09'
    c.fillRect(0,121,1024,7)
    c.font = 'italic 1000 96px Arial'
    c.fillStyle = 'white'
    c.fillText('CIRCUIT',183,98)
    c.fillStyle = '#ffda09'
    c.fillText('LAB',607,98)
    for (const start of [12,883]) {
      for (let i = 0; i < 24; i++) if ((i + Math.floor(i/6)) % 2) {
        c.fillStyle = '#f6f6f2'
        c.fillRect(start + (i%6)*22,17 + Math.floor(i/6)*22,22,22)
      }
    }
  })
  // ホームストレート。計測線手前からも見えるスタートゲートとピット棟。
  for (const s of [0, 26]) {
    for (const side of [-1,1]) {
      for (const x of [s-0.35,s+0.35]) block(x,2.6,side*6.53,0.18,5.2,0.28,metal)
      for (let i = 0; i < 6; i++) block(s,0.5+i*0.79,side*6.53,1.1,0.09,0.11,metal,0,i%2?0.87:-0.87)
    }
    block(s,4.62,0,0.52,1.7,13.5,black)
    sign(banner,s-0.28,4.62,0,13.45,1.67,-Math.PI/2)
    block(s,3.43,0,0.37,0.68,3.62,black)
    for (let j = -2; j <= 2; j++) block(s-0.2,3.45,j*0.69,0.09,0.37,0.38,0x2bc56b)
  }
  block(-4,1.84,-14,79,3.7,8,0x909594)
  block(-4,3.93,-13,81,0.39,10.5,ivory)
  block(-4,3.7,-8.02,81,0.26,0.24,red)
  block(-4,3.54,-8.04,81,0.09,0.25,black)
  for (let i = 0; i < 13; i++) {
    const x = -40 + i*6
    block(x,1.58,-9.95,5.51,3.1,0.18,0x34393c)
    block(x-2.91,1.8,-8.26,0.2,3.6,0.2,ivory)
    for (let j = 0; j < 10; j++) block(x,0.27+j*0.28,-9.84,5.5,0.025,0.085,0x687071)
  }
  block(7,5.44,-13.3,22,2.7,7.4,ivory)
  block(7,5.57,-9.54,22,1.47,0.16,0x354855)
  for (let j = 0; j < 12; j++) block(-4 + j * 2,5.6,-9.41,0.08,1.7,0.12,metal)
  block(7,6.93,-12.75,23,0.24,9,black)
  sign(banner,7,4.47,-9.44,6.1,0.76,0)
  const meshWire = paint(64,64,c => {
    c.strokeStyle = '#424748aa'
    c.lineWidth = 2.5
    c.beginPath()
    c.moveTo(0,0); c.lineTo(64,64); c.moveTo(64,0); c.lineTo(0,64); c.stroke()
  })
  meshWire.wrapS = meshWire.wrapT = T.RepeatWrapping
  meshWire.repeat.set(600,14)
  for (const z of [-7,94]) {
    sign(meshWire,-5,1.67,z,132,3.34,0,true)
    block(-5,3.34,z,132,0.075,0.075,metal)
    for (let i = -71; i <= 61; i += 4) block(i,1.69,z,0.092,3.42,0.092,metal)
  }

  const arrows = [-1,1].map(side => paint(512,128,c => {
    c.fillStyle = '#121519'
    c.fillRect(0,0,512,128)
    c.strokeStyle = '#ffda00'
    c.lineWidth = 29
    for (let i = 0; i < 5; i++) {
      c.beginPath()
      c.moveTo(50+i*103-side*23,0)
      c.lineTo(50+i*103+side*23,64)
      c.lineTo(50+i*103-side*23,128)
      c.stroke()
    }
  }))
  const marker = (label: string) => paint(128,128,c => {
    c.fillStyle = '#fff'
    c.fillRect(0,0,128,128)
    c.fillStyle = '#151719'
    c.font = '900 87px Arial'
    c.textAlign = 'center'
    c.fillText(label,64,96)
    c.fillStyle = '#dd2626'
    c.fillRect(0,110,128,18)
  })
  const distanceSigns = [marker('30'),marker('15')]
  TURNS.forEach(({start,bend}, i) => {
    const dir = Math.sign(bend)
    const p = pointAt(start+Math.min(9,0.66/Math.abs(bend)),-dir*6.53)
    sign(arrows[dir > 0 ? 1 : 0],p.x,1.14,p.z,3.92,0.95,-p.a - (dir > 0 ? 0 : Math.PI))
    for (const b of [-1.48,1.48]) block(p.x + b*Math.cos(p.a),0.59,p.z+b*Math.sin(p.a),0.08,1.16,0.08,metal)
    const q = pointAt(start,dir*5.26)
    block(q.x,0.19,q.z,0.2,0.42,0.2,0xff5913)
    block(q.x,0.27,q.z,0.21,0.08,0.21,ivory)
    const previous = i > 0 ? TURNS[i-1].start : -100
    if (start - previous > 31) {
      for (const [j, distance] of [30,15].entries()) {
        if (distance === 30 && start - previous < 45) continue
        const m = pointAt(start-distance,-dir*6.27)
        sign(distanceSigns[j],m.x,1.1,m.z,0.82,0.82,-Math.PI/2-m.a)
        block(m.x,0.35,m.z,0.09,0.73,0.09,metal)
      }
    }
  })

  // 周囲の照明、観覧席とカラーののぼり
  for (const z of [-19,99]) {
    for (let x = -88; x < 94; x+=29) {
      block(x,5.6,z,0.17,11.35,0.17,0x7c8283)
      block(x,11.35,z,2.52,0.84,0.24,black)
      for (let j = -1; j <= 1; j++) block(x+j*0.8,11.35,z+Math.sign(42-z)*0.14,0.72,0.63,0.08,ivory)
    }
  }
  for (let i = 0; i < 8; i++) {
    block(0,0.26+i*0.43,97+i*0.8,58,0.49,1.1,0x747677)
    for (let j = 0; j < 19; j++) block(j*3-27,0.61+i*0.43,97+i*0.8,2.94,0.34,0.61,(i+j)%3 ? 0x25466a : 0x818d9c)
  }
  block(0,7.1,100,60,0.28,11,ivory)
  for (let x = -28; x <= 28; x+=7) block(x,3.5,104,0.24,7,0.24,metal)
  for (let i = 0; i < 10; i++) {
    const z = i * 8
    for (const x of [-92, 79]) {
      block(x,2.5,z,0.057,5.05,0.057,ivory)
      block(x,3.61,z+0.55,0.036,2.71,1.06,i%2 ? black : yellow)
      block(x,3.16,z+0.55,0.046,0.19,1.06,ivory)
    }
  }
  for (const x of [-62,-39,-16,7,30,53]) sign(banner,x,1.15,93.75,10,1.24,Math.PI)
  const instances = new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),blocks.length)
  blocks.forEach(({matrix,color},i) => {
    instances.setMatrixAt(i,matrix)
    instances.setColorAt(i,color)
  })
  instances.castShadow = instances.receiveShadow = true
  scene.add(instances)
}
