import * as T from 'three'
import type { Race } from '../game/race.ts'
import { paint } from './surfaces.ts'

// カメラのローカル座標で前輪・フレーム・ステアリングを組み立てる。
export function buildKart(root: T.Group) {
  const finish = (color: number, gloss: number) => new T.MeshPhongMaterial({
    color, specular: new T.Color(gloss,gloss,gloss), shininess: 32,
  })
  const rubber = finish(0x18191c,0.032)
  const alloy = finish(0x83858b,0.6)
  const dark = finish(0x21242a,0.14)
  const suit = finish(0x191a20,0.016)
  const accent = finish(0xffd310,0.26)
  const ivory = finish(0xdddedd,0.15)
  const grip = finish(0x181819,0.023)
  grip.map = paint(128,128,c => {
    c.fillStyle = '#efefef'
    c.fillRect(0,0,128,128)
    c.fillStyle = '#555'
    for (let y=0;y<128;y+=8) for (let x=0;x<128;x+=8) {
      c.beginPath(); c.arc(x + (y%16?4:0),y,2,0,Math.PI*2); c.fill()
    }
  })
  grip.map.wrapS = grip.map.wrapT = T.RepeatWrapping
  grip.map.repeat.set(12,1)
  const cube = new T.BoxGeometry()
  const orb = new T.SphereGeometry(1,16,12)
  const rod = new T.CylinderGeometry(1,1,1,18)
  function part(parent:T.Object3D, shape:T.BufferGeometry, mat:T.Material, x:number,y:number,z:number, w=1,h=1,d=1) {
    const mesh = new T.Mesh(shape,mat)
    mesh.position.set(x,y,z)
    mesh.scale.set(w,h,d)
    parent.add(mesh)
    return mesh
  }
  function tube(parent:T.Object3D, mat:T.Material, radius:number, a:number[], b:number[]) {
    const start = new T.Vector3(...a)
    const end = new T.Vector3(...b)
    const c = start.clone().lerp(end,0.5)
    const mesh = part(parent,rod,mat,c.x,c.y,c.z,radius,start.distanceTo(end),radius)
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize())
  }
  const rim = new T.Group()
  rim.position.set(0,-0.342,-0.481)
  rim.rotation.x = -0.39
  root.add(rim)
  const wheel = new T.Group()
  rim.add(wheel)
  part(wheel,new T.TorusGeometry(0.182,0.022,16,80),grip,0,0,0)
  for (const [width,mat] of [[0.215,accent],[0.14,suit],[0.094,accent]] as const) {
    const band = part(wheel,new T.TorusGeometry(0.182,0.0235-width*0.004,16,12,width),mat,0,0,0)
    band.rotation.z = (Math.PI-width)/2
  }
  part(wheel,rod,dark,0,0,0,0.079,0.033,0.079).rotation.x = Math.PI/2
  for (let i=0;i<6;i++) {
    part(wheel,rod,alloy,0.059*Math.cos(i*Math.PI/3),0.059*Math.sin(i*Math.PI/3),0.019,0.006,0.009,0.006).rotation.x = Math.PI/2
  }
  const tires:T.Group[] = []
  for (const b of [-1,1]) {
    const tire = new T.Group()
    tire.position.set(b*0.504,-0.633,-1.125)
    root.add(tire)
    tires.push(tire)
    const tread = new T.LatheGeometry([
      [0.076,-0.085],[0.125,-0.081],[0.137,-0.073],[0.14,-0.05],
      [0.14,0.05],[0.137,0.073],[0.125,0.081],[0.076,0.085],
    ].map(([x,y])=>new T.Vector2(x,y)),40)
    part(tire,tread,rubber,0,0,0).rotation.z = Math.PI/2
    tube(tire,alloy,0.081,[-0.086,0,0],[0.086,0,0])
    tube(tire,dark,0.065,[-0.09,0,0],[0.09,0,0])
    for (const sign of [-1,1]) {
      part(tire,new T.TorusGeometry(0.111,0.0022,5,40),dark,sign*0.084,0,0).rotation.y = Math.PI/2
    }
    tube(root,alloy,0.018,[0,-0.624,-1.11],[b*0.453,-0.618,-1.125])
    tube(root,alloy,0.008,[0,-0.566,-0.85],[b*0.391,-0.605,-1.06])
    tube(root,accent,0.025,[b*0.31,-0.643,-0.59],[b*0.32,-0.648,-1.32])
    tube(root,dark,0.019,[b*0.32,-0.648,-1.32],[b*0.396,-0.618,-1.125])
    part(root,rod,alloy,b*0.386,-0.61,-1.12,0.021,0.084,0.021)
    part(root,rod,dark,b*0.386,-0.565,-1.12,0.013,0.012,0.013)
    part(root,cube,accent,0.416*b,-0.622,-1.385,0.38,0.11,0.146).rotation.y = -b*0.32
    part(root,cube,dark,0.421*b,-0.624,-1.384,0.322,0.118,0.109).rotation.y = -b*0.32
    part(root,orb,suit,b*0.218,-0.575,-0.709,0.123,0.114,0.33)
    part(root,orb,grip,b*0.243,-0.533,-1.088,0.074,0.11,0.123)
    part(root,orb,accent,b*0.243,-0.538,-1.087,0.075,0.115,0.026)
    part(wheel,cube,dark,0.104*b,0.012,0,0.143,0.05,0.018).rotation.z = b*0.149
    part(wheel,cube,alloy,0.09*b,0.016,0.01,0.052,0.004,0.002).rotation.z = b*0.149
    // 手袋はハンドルの回転に追従。指と手首は別々の曲面にする。
    const glove = new T.Group()
    glove.position.set(0.182*b,0.019,0)
    glove.rotation.z = b*0.21
    wheel.add(glove)
    part(glove,orb,suit,0.012*b,0,0.005,0.055,0.067,0.044)
    part(glove,orb,grip,0.01*b,0.013,0.017,0.052,0.054,0.037)
    part(glove,orb,accent,0.001*b,0.018,0.036,0.043,0.041,0.02)
    part(glove,orb,suit,0.005*b,0.025,0.036,0.042,0.039,0.021)
    for (let j = 0;j < 4;j++) {
      part(glove,orb,grip,-b*0.006,0.047-j*0.023,-0.016,0.045,0.014,0.025)
      part(glove,orb,j===0 ? accent : suit,-b*0.026,0.047-j*0.023,-0.012,0.019,0.013,0.02)
    }
    part(glove,orb,suit,-b*0.03,0.031,0.025,0.023,0.044,0.021).rotation.z = b*0.56
    for (let j=0;j<3;j++) {
      part(glove,cube,j===1?ivory:accent,b*(0.005+j*0.008),0.028,0.058,0.004,0.022,0.002).rotation.z = -b*0.48
    }
    tube(glove,suit,0.055,[b*0.007,-0.018,0.014],[b*0.08,-0.31,0.22])
    tube(glove,accent,0.056,[b*0.016,-0.055,0.04],[b*0.019,-0.067,0.049])
  }
  part(root,cube,dark,0,-0.655,-1.415,1.15,0.122,0.124)
  part(root,cube,accent,0,-0.59,-1.405,0.684,0.032,0.19)
  for (const [width,mat] of [[0.20,accent],[0.165,dark],[0.092,ivory],[0.07,accent]] as const) {
    const nose = part(root,cube,mat,0,-0.508+0.04*(0.2-width),-1.104,width,0.064,0.69)
    nose.rotation.x = -0.34
  }
  return (car: Race, paint:number) => {
    accent.color.setHex(paint)
    wheel.rotation.z = -car.steer * 1.05
    for (const tire of tires) tire.rotation.y = -car.steer * 0.22
  }
}
