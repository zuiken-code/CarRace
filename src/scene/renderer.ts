import * as T from 'three'
import { type Mode } from '../game/course.ts'
import { KART, type Race } from '../game/race.ts'
import { landscape, surfaces } from './surfaces.ts'
import { makePass } from './mountain.ts'
import { trackside } from './trackside.ts'
import { buildKart } from './kart.ts'

export function createRenderer(canvas: HTMLCanvasElement, mode:Mode) {
  const downhill = mode==='mountain'
  const renderer = new T.WebGLRenderer({ canvas, antialias:true, alpha:false, powerPreference:'high-performance' })
  const scene = new T.Scene()
  scene.background = new T.Color(0x9fc6df)
  scene.fog = downhill ? new T.Fog(0x7a8082,62,231) : new T.FogExp2(0xced9df,0.0041)
  const camera = new T.PerspectiveCamera(60,1,0.075,460)
  const body = new T.Group()
  scene.add(body)
  body.add(camera)
  const turn = buildKart(body)
  const sun = new T.DirectionalLight(0xffebc6,2.6)
  sun.position.set(87,106,148)
  sun.target.position.set(-5,0,42)
  sun.castShadow = !downhill
  Object.assign(sun.shadow.camera,{left:-124,right:124,bottom:-109,top:109,near:1,far:340})
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.bias = -0.00027
  sun.shadow.normalBias = 0.036
  renderer.shadowMap.enabled = !downhill
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  scene.add(new T.HemisphereLight(0xe1edff,0xffdfc1,1.84),sun,sun.target)
  const pending:Promise<T.Texture>[] = []
  const loader = new T.TextureLoader()
  function load(file:string) {
    let texture!:T.Texture
    pending.push(new Promise((resolve,reject)=>{
      texture = loader.load('/track/'+file,resolve,undefined,reject)
    }))
    texture.colorSpace = T.SRGBColorSpace
    return texture
  }
  const sky = landscape(load(downhill?'valley.jpg':'hills.jpg'),downhill)
  scene.add(sky)
  const asphalt = load('asphalt.jpg')
  const pass = downhill ? makePass(scene,asphalt,load('rock.jpg'),load('trees.png')) : undefined
  if (!downhill) {
    surfaces(scene,asphalt)
    trackside(scene)
  }

  // 端末の高いDPRに合わせすぎない。重いフレームが続く時だけ画素数を下げる。
  let budget = 1280000, slowFrames = 0
  function resize() {
    const w = Math.max(1,canvas.clientWidth), h = Math.max(1,canvas.clientHeight)
    camera.aspect = w / h
    camera.fov = Math.min(72,Math.max(54,60 - (camera.aspect - 1.85) * 8))
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2,Math.sqrt(budget / (w*h))))
    renderer.setSize(w,h,false)
  }
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  return {
    ready:Promise.all(pending),
    draw(car: Race, delta: number, paint:number) {
      pass?.(car.distance)
      if (delta > 0.029) slowFrames++
      else slowFrames = Math.max(0,slowFrames-1)
      if (slowFrames > 45 && budget > 600000) {
        budget *= 0.72
        slowFrames = 0
        resize()
      }
      const { x,y,z,a } = car.route.pointAt(car.distance,car.offset)
      const lateral = car.lateral / KART.grip
      const bump = (car.onCurb ? 0.009 : 0.0013) * Math.min(1,car.speed / 8) * Math.sin(car.distance * 8)
      body.position.set(x,y+0.805+bump,z)
      const grade = car.route.grade(car.distance)
      body.rotation.set(Math.atan(grade*Math.cos(car.heading)),-Math.PI/2-a-car.heading,Math.atan(-grade*Math.sin(car.heading)),'YXZ')
      camera.rotation.set(-0.149 + car.acceleration * 0.00135 + car.impact * 0.025,-lateral*0.055,lateral*0.025,'YXZ')
      camera.position.set(-lateral*0.019, bump * 0.53, 0)
      sky.position.set(x,y,z)
      turn(car,paint)
      renderer.render(scene,camera)
    },
    dispose() {
      observer.disconnect()
      const assets = new Set<{dispose():void}>()
      scene.traverse(obj => {
        if (obj instanceof T.Mesh) {
          assets.add(obj.geometry)
          assets.add(obj.material)
          if (obj.material.map) assets.add(obj.material.map)
          if (obj instanceof T.InstancedMesh) assets.add(obj)
        }
      })
      assets.forEach(a => a.dispose())
      sun.shadow.dispose()
      renderer.dispose()
    },
  }
}
