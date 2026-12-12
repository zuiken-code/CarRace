import * as T from 'three'
import { LENGTH, ROAD, pointAt } from '../game/course.ts'

// 遠景は円筒に投影し、手前のコースだけに視差を付ける。
export function landscape(texture: T.Texture, valley=false) {
  const positions: number[] = [], uv: number[] = [], index: number[] = []
  const count = 160
  for (let i = 0; i <= count; i++) {
    const t = i / count
    const angle = (t - 0.455) * Math.PI * 2 + (valley ? 1.15 : 0.88)
    for (const top of [0, 1]) {
      positions.push(265 * Math.cos(angle), valley ? (top ? 153 : -128) : (top ? 278 : -6), 265 * Math.sin(angle))
      uv.push(t, top)
    }
    if (i) {
      const j = i * 2
      index.push(j-2,j-1,j,j,j-1,j+1)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  // 太陽が重複しないよう、裏側だけ山の部分を折り返し、境界をなじませる。
  const sky = new T.MeshBasicMaterial({ map: texture, side: T.DoubleSide, fog: false })
  sky.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      float t = vMapUv.x;
      vec4 front = texture2D(map, vec2(t / 0.54, vMapUv.y));
      vec4 back = texture2D(map, vec2((1.0 - t) * ${valley ? '1.055' : '1.45'}, vMapUv.y));
      diffuseColor *= mix(front, back, smoothstep(0.50, 0.54, t));
    `)
  }
  return new T.Mesh(geometry, sky)
}

export function paint(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function grass() {
  const texture = paint(512, 512, ctx => {
    const pixels = ctx.createImageData(512, 512)
    for (let i = 0; i < 512 * 512; i++) {
      const x = i % 512, y = Math.floor(i / 512)
      const grain = Math.random() * 62 - 31 + 9 * Math.sin(0.06136 * x + Math.cos(0.03682 * y))
      pixels.data.set([108 + grain, 119 + grain, 53 + grain * 0.6, 255], i * 4)
    }
    ctx.putImageData(pixels, 0, 0)
    for (let i = 0; i < 22000; i++) {
      ctx.fillStyle = i % 2 ? '#343d1580' : '#bcc25388'
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 0.7, 3)
    }
  })
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.repeat.set(90, 90)
  return texture
}

// 路面と縁石は帯ごとに連結。タイヤ跡やバリア下の陰影は頂点色で表現。
export function surfaces(scene: T.Scene, asphalt: T.Texture) {
  const field = new T.Mesh(new T.PlaneGeometry(540, 540), new T.MeshLambertMaterial({ map: grass() }))
  field.rotation.x = -Math.PI / 2
  field.position.set(0, -0.032, 42)
  field.receiveShadow = true
  scene.add(field)
  asphalt.wrapS = asphalt.wrapT = T.RepeatWrapping
  asphalt.anisotropy = 8
  const n = Math.ceil(LENGTH / 0.65)
  const road: number[] = [], colors: number[] = [], uv: number[] = [], indices: number[] = []
  const h = ROAD.halfWidth
  const columns = [-h,-3.88,-3.2,-2.6,-2,-1.4,-0.85,-0.63,-0.45,-0.25,0,0.25,0.45,0.63,0.85,1.4,2,2.6,3.2,3.88,h]
  for (let i = 0; i <= n; i++) {
    const s = LENGTH * i / n
    const p = pointAt(s)
    const apex = Math.sign(p.bend) * 1.85
    for (const [j, offset] of columns.entries()) {
      const x = p.x - offset * Math.sin(p.a), z = p.z + offset * Math.cos(p.a)
      const line = Math.abs(offset - apex - Math.sin(s * 0.15) * 0.35)
      const wear = Math.exp(-line * line / 3) * 0.21 + Math.exp(-((line - 0.56) ** 2) * 22) * 0.16
      const shade = 1.12 - wear + Math.cos(s * 0.19) * 0.025 + Math.random() * 0.038
      road.push(x, 0, z)
      colors.push(shade, shade, shade)
      uv.push(x / 4, z / 4)
      if (i && j) {
        const b = i * columns.length + j
        const a = b - columns.length
        indices.push(a-1,a,b,b,b-1,a-1)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(road, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const track = new T.Mesh(geo, new T.MeshPhongMaterial({
    map: asphalt, vertexColors: true, specular: 0x181714, shininess: 13,
  }))
  track.receiveShadow = true
  scene.add(track)

  const vertices: number[] = [], tints: number[] = []
  function strip(s: number, end: number, inner: number, outer: number, y: number, height: number, tint: number, dim = 1) {
    const color = new T.Color(tint)
    const points = [pointAt(s, inner),pointAt(s, outer),pointAt(end, inner),pointAt(end, outer)]
    for (const j of [0,1,2,2,1,3]) {
      const p = points[j]
      const value = j % 2 ? dim : 1
      vertices.push(p.x, j % 2 ? height : y, p.z)
      tints.push(color.r * value, color.g * value, color.b * value)
    }
  }
  const white = 0xf2f0df, red = 0xc32824
  for (let i = 0; i < n; i++) {
    const s = i * LENGTH / n, end = (i + 1) * LENGTH / n
    const turn = pointAt(s).bend || pointAt(s + 3).bend || pointAt(s - 3).bend
    for (const sign of [-1, 1]) {
      strip(s, end, sign * (h - 0.17), sign * h, 0.009, 0.009, white)
      if (turn) {
        const paint = Math.floor(i / 2) % 2 ? red : white
        strip(s,end,sign*h,sign*(h + 0.56),0,0.053,paint,0.83)
        strip(s,end,sign*(h+0.56),sign*(h + ROAD.curb),0.053,-0.02,paint,0.48)
      }
      strip(s,end,sign*(h+ROAD.curb),sign*ROAD.wall,-0.015,-0.01,0x727338,0.26)
    }
  }
  for (let i = -10; i < 10; i++) {
    for (let j = -1; j <= 1; j++) {
      strip(j * 0.4,(j + 1) * 0.4,i * 0.4,(i + 1) * 0.4,0.012,0.012,(i+j)%2 ? white : 0x13151b)
    }
  }
  for (let i = 0; i < 12; i++) {
    const s = 19 - 5.9 * i, offset = i % 2 ? 2 : -2
    strip(s, s+0.11, offset-0.91, offset+0.91, 0.011,0.011,white)
    for (const b of [-0.86,0.86]) strip(s-1.75,s,offset+b-0.05,offset+b+0.05,0.011,0.011,white)
  }
  const markings = new T.BufferGeometry()
  markings.setAttribute('position', new T.Float32BufferAttribute(vertices,3))
  markings.setAttribute('color', new T.Float32BufferAttribute(tints,3))
  markings.computeVertexNormals()
  const mesh = new T.Mesh(markings, new T.MeshLambertMaterial({ vertexColors:true, side:T.DoubleSide }))
  mesh.receiveShadow = true
  scene.add(mesh)
}
