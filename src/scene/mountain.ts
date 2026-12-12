import * as T from 'three'
import { mountain, ROAD } from '../game/course.ts'
import { paint } from './surfaces.ts'

const { pointAt, length, turns } = mountain
type Point = ReturnType<typeof pointAt>
const SEGMENT = 75
const guard = ROAD.wall
const verge = ROAD.halfWidth

// 山道は区間ごとにまとめ、現在地の前後だけを描画する。
class Strips {
  xyz:number[] = []
  uv:number[] = []
  tint:number[] = []
  triangles:number[] = []
  vertex(p:Point, height:number, u:number,v:number,color:T.Color) {
    this.xyz.push(p.x,p.y+height,p.z)
    this.uv.push(u,v)
    this.tint.push(color.r,color.g,color.b)
  }
  join() {
    const n = this.xyz.length / 3
    this.triangles.push(n-4,n-3,n-2,n-2,n-3,n-1)
  }
  mesh(material:T.Material) {
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setAttribute('color',new T.Float32BufferAttribute(this.tint,3))
    g.setIndex(this.triangles)
    g.computeVertexNormals()
    return new T.Mesh(g,material)
  }
}

const white = new T.Color(0xfbf4de)
const gold = new T.Color(0xffae27)
function slopeAt(s:number,side:number) {
  const { a } = pointAt(s)
  return Math.tanh(-side*2.2*Math.cos(a) + 0.49*Math.sin(s/31))
}

// 林の間から差し込む光。路面と区画線を同じ座標でサンプリング。
function sunlight(s:number,d:number) {
  const phase = s+d*0.83
  const leaves = Math.sin(phase*3.3)+Math.sin(s*4.8-d*1.7)*0.47+Math.cos(phase*1.74)
  const cover = Math.max(0, Math.sin(phase*0.44)+0.37*Math.sin(s*0.13)+0.35*leaves)
  return 1 - Math.min(0.6,cover*0.44) * (0.65+0.35*Math.cos(s/38))
}

export function makePass(scene:T.Scene, asphalt:T.Texture, rock:T.Texture, atlas:T.Texture) {
  let seed = 4329
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (const tex of [asphalt,rock]) {
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.anisotropy = 4
  }
  const roadMat = new T.MeshPhongMaterial({map:asphalt,vertexColors:true,side:T.DoubleSide,specular:0x191614,shininess:18})
  const cliffMat = new T.MeshLambertMaterial({map:rock,vertexColors:true,side:T.DoubleSide})
  const trimMat = new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  const leavesMat = new T.MeshBasicMaterial({map:atlas,alphaTest:0.48,side:T.DoubleSide,vertexColors:true})
  const steel = new T.MeshLambertMaterial()
  const unitBox = new T.BoxGeometry()
  const signShape = new T.PlaneGeometry(1,1)
  const groupList:{center:number,group:T.Group}[] = []
  const arrows = [1,-1].map(dir => new T.MeshBasicMaterial({side:T.DoubleSide,map:paint(512,128,c=>{
    c.fillStyle = '#f6a309'; c.fillRect(0,0,512,128)
    c.strokeStyle = '#28211d'; c.lineWidth = 30
    for(let i=0;i<4;i++) {
      const x = i*128+64
      c.beginPath()
      c.moveTo(x-dir*31,0); c.lineTo(x+dir*30,64); c.lineTo(x-dir*31,128); c.stroke()
    }
  })}))
  for(let start=-15;start<length+32;start+=SEGMENT) {
    const end = start + SEGMENT
    const group = new T.Group()
    scene.add(group)
    groupList.push({center:start+SEGMENT/2,group})
    const road = new Strips(), cliff = new Strips(), detail = new Strips(), trees = new Strips()
    const parts:{matrix:T.Matrix4,color:T.Color}[] = []
    const temp = new T.Object3D()
    function box(s:number,d:number,y:number,w:number,h:number,depth:number,color:number) {
      const p = pointAt(s,d)
      temp.position.set(p.x,p.y+y,p.z)
      temp.scale.set(w,h,depth)
      temp.rotation.y = -p.a
      temp.updateMatrix()
      parts.push({matrix:temp.matrix.clone(),color:new T.Color(color)})
    }
    // 二本の境界線の間を連続した三角形で埋める。
    function band(s0:number,s1:number,d0:number,d1:number,h0:number,h1:number,color:T.Color,shade=1,step=0.75) {
      const n = Math.ceil((s1-s0)/step)
      for (let i=0;i<=n;i++) {
        const s = s0 + (s1-s0)*i/n
        const light = sunlight(s,d0)
        detail.vertex(pointAt(s,d0),h0,0,0,color.clone().multiplyScalar(light))
        detail.vertex(pointAt(s,d1),h1,0,0,color.clone().multiplyScalar(shade*light))
        if(i) detail.join()
      }
    }
    const span = guard + 0.34
    for (let j=-10;j<10;j++) {
      for (let i=0;i<=150;i++) {
        const s = start + 0.5*i
        for (const d of [j*span/10,(j+1)*span/10]) {
          const p = pointAt(s,d)
          const lane = Math.abs(d)
          const wear = Math.exp(-((lane-1.7)**2))*0.19
          const shade = (1.1 - wear - Math.max(0,lane-verge)*0.21)*sunlight(s,d)
          const tint = new T.Color(1.07,0.97,0.9).multiplyScalar(shade)
          road.vertex(p,0,p.x/4,p.z/4,tint)
        }
        if (i) road.join()
      }
    }
    band(start,end,-0.069,0.069,0.012,0.012,gold)
    for (const side of [-1,1]) {
      band(start,end,side*verge,side*(verge+0.13),0.012,0.012,white)
      const rail = side*guard
      // 波形ガードレールの山・谷・縁と路肩の落ち影。
      const ribs = [[0.415,0,0x6b6967],[0.49,0.075,0xddd8c9],[0.57,0,0x939295],
        [0.64,0.075,0xf3eee0],[0.73,0,0xb8b7b3],[0.738,-0.09,0xfff7e3]]
      for(let j=1;j<ribs.length;j++) {
        const [y0,d0] = ribs[j-1], [y1,d1,tint] = ribs[j]
        band(start,end,rail-d0*side,rail-d1*side,y0,y1,new T.Color(tint),0.82,1.5)
      }
      band(start,end,rail,rail-side*0.25,0.009,0.009,new T.Color(0x242527))
      for(let s=start;s<end;s+=3.75) {
        box(s,rail+side*0.1,0.34,0.12,0.81,0.12,0xb2b3ac)
        box(s,rail-side*0.07,0.595,0.059,0.06,0.04,0x565752)
        if ((s-start)%15===0) {
          box(s,rail,0.855,0.09,0.31,0.1,0xe2ddd2)
          box(s-0.03,rail,0.969,0.13,0.13,0.14,side>0?0xff8813:0xffeeaa)
        }
      }
      // 山側を削った岩盤と谷側の法面。下端を深くして折り返しからも路床が見えるようにする。
      function rockProfile(s:number,k:number) {
        const t = slopeAt(s,side)
        const rugged = Math.sin(2.7*s+k)*0.12 + Math.cos(s*0.23 + 2*k)*0.29
        const h = (7+1.6*Math.cos(s/9))*t
        const heights = [-0.06,h*0.26,h*0.69,h,h+1,-65]
        const offsets = [6.05,6.9,7.6,9,13,14]
        return { d:side*(offsets[k] + (k ? rugged : 0)), y:heights[k] }
      }
      for (let k=0;k<5;k++) {
        for(let i=0;i<=75;i++) {
          const s = start+i
          for (const level of [k,k+1]) {
            const { d,y } = rockProfile(s,level)
            const tint = new T.Color(level>=3 ? 0x778b53 : 0xd3c6b7)
            if (level===0 || k===4) tint.multiplyScalar(0.48)
            cliff.vertex(pointAt(s,d),y,s/5,(y+Math.abs(d)*0.27)/5,tint)
          }
          if(i) cliff.join()
        }
      }
      function tree(p:Point,base:number,h:number,type:number) {
        const width = h * (type===1 ? 0.64 : 0.94)
        const u = [0,0.346,0.63,1]
        const angle = random()*Math.PI
        const shade = 0.66+0.43*random()
        const tint = new T.Color(1,0.94,0.85).multiplyScalar(shade)
        for (const a of [angle,angle+Math.PI/2]) {
          for(const b of [-1,1]) {
            const pos = { ...p,x:p.x+b*width*0.5*Math.cos(a),z:p.z+b*width*0.5*Math.sin(a) }
            const texU = b<0 ? u[type]+0.001 : u[type+1]-0.001
            trees.vertex(pos,base,texU,0.004,tint.clone().multiplyScalar(0.52))
            trees.vertex(pos,base+h,texU,0.996,tint)
          }
          trees.join()
        }
      }
      for (let s=start+0.7;s<end;s+=2.4+random()*3.1) {
        const hill = slopeAt(s,side)
        const opening = hill < 0 && (Math.sin(s/39)>-0.36 || s<60)
        if (opening && random()>0.18) continue
        const row = rockProfile(s,3)
        const type = random()<0.43 ? 2 : random()<0.48?0:1
        const height = opening ? 4.5 : 9+random()*9
        // 低い谷側の木は、樹冠の半径ぶん路肩から後退させる。
        const setback = row.y<3 ? Math.max(Math.abs(row.d),6.6+height*0.49) : Math.abs(row.d)
        tree(pointAt(s,side*setback),row.y-1,height,type)
        if (hill>0.24) {
          const q = pointAt(s,side*7.72)
          tree(q,1.3,5.5+random()*5,random()<0.45?2:0)
          tree(pointAt(s,side*12.5),row.y-0.6,13+random()*8,1)
        }
      }
    }
    for(const turn of turns) {
      const dir = Math.sign(turn.bend)
      const at = turn.start+0.59/Math.abs(turn.bend)
      if(at>=start && at<end) {
        const p = pointAt(at,-dir*6.12)
        const board = new T.Mesh(signShape,arrows[dir>0?0:1])
        board.position.set(p.x,p.y+1.42,p.z)
        board.scale.set(3.72,0.88,1)
        board.rotation.y = -p.a - (dir>0?0:Math.PI) - dir*0.18
        group.add(board)
        for (const n of [-1,1]) box(at+n*1.1,-dir*6.12,0.77,0.075,1.55,0.075,0x8e8985)
      }
      if (Math.abs(turn.bend)>=1/36) {
        for (let j=0;j<5;j++) {
          const s = turn.start-32 + j*4
          if (s>=start && s<end) {
            for(const b of [-1,1]) band(s,s+0.42,b*3.12,b*4.15,0.015,0.015,white)
          }
        }
      }
    }
    if (start<length && end>=length) {
      for (let i=-10;i<10;i++) for(let j=0;j<3;j++) {
        band(length+j*0.4,length+(j+1)*0.4,i*0.4,(i+1)*0.4,0.018,0.018,(i+j)%2 ? white : new T.Color(0x101216))
      }
      for(const side of [-1,1]) box(length,side*5.95,2.9,0.18,5.8,0.18,0x303033)
      const flag = paint(1024,128,c=>{
        c.fillStyle='#15161b'; c.fillRect(0,0,1024,128)
        c.fillStyle='#ffda12'; c.font='italic 1000 98px Arial'
        c.textAlign='center'; c.fillText('FINISH',512,98)
        for (let x=0;x<32;x++) for (let y=0;y<4;y++) if((x<7||x>24)&&(x+y)%2) c.fillRect(x*32,y*32,32,32)
      })
      const gate = new T.Mesh(signShape,new T.MeshBasicMaterial({map:flag,side:T.DoubleSide}))
      const p = pointAt(length)
      gate.position.set(p.x,p.y+5,p.z)
      gate.scale.set(12.3,1.55,1)
      gate.rotation.y = -Math.PI/2
      group.add(gate)
    }
    const posts = new T.InstancedMesh(unitBox,steel,parts.length)
    parts.forEach(({matrix,color},i)=>{posts.setMatrixAt(i,matrix);posts.setColorAt(i,color)})
    group.add(road.mesh(roadMat),cliff.mesh(cliffMat),detail.mesh(trimMat),posts,trees.mesh(leavesMat))
  }
  return (s:number) => {
    for (const {center,group} of groupList) group.visible = Math.abs(s-center)<235
  }
}
