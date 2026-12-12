import { read } from './ranking.ts'
import { KART, type Race } from './race.ts'

export const DEFAULT_VOLUME = 80
export function savedVolume() {
  const value = read('volume')
  return /^\d{1,3}$/.test(value) && Number(value)<=100 ? Number(value) : DEFAULT_VOLUME
}

// 単気筒4ストロークの燃焼周期に合わせた倍音に、吸気音・風切り音を重ねる。
export function startSound(volume:number) {
  const ctx = new AudioContext()
  const mix = ctx.createGain()
  mix.gain.value = 0.0001
  const compressor = ctx.createDynamicsCompressor()
  const master = ctx.createGain()
  master.gain.value = volume / 100
  mix.connect(compressor).connect(master).connect(ctx.destination)
  const motor = ctx.createOscillator()
  const real = new Float32Array(80), imag = new Float32Array(80)
  for (let i = 1; i < imag.length; i++) {
    const strength = (i%2 === 0 ? 1 : 0.66) * Math.exp(-i*0.08)
    real[i] = Math.cos(i * 0.21 + i*i*0.004) * strength
    imag[i] = Math.sin(i * 0.21 + i*i*0.004) * strength
  }
  motor.setPeriodicWave(ctx.createPeriodicWave(real,imag))
  const exhaust = ctx.createBiquadFilter()
  exhaust.type = 'lowpass'
  exhaust.Q.value = 2
  motor.connect(exhaust).connect(mix)
  motor.start()
  const noise = ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
  const channel = noise.getChannelData(0)
  for (let i=0;i<channel.length;i++) channel[i] = Math.random()*2-1
  const random = ctx.createBufferSource()
  random.buffer = noise
  random.loop = true
  function layer(hz:number, q:number) {
    const filter = ctx.createBiquadFilter(), gain = ctx.createGain()
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = q
    gain.gain.value = 0
    random.connect(filter).connect(gain).connect(mix)
    return { filter, gain:gain.gain }
  }
  const wind = layer(510,0.8), scrub = layer(1130,14), bump = layer(92,1.6)
  random.start()
  void ctx.resume().catch(()=>{})
  let closeTimer:number|undefined
  function close() {
    window.clearTimeout(closeTimer)
    if (ctx.state!=='closed') void ctx.close().catch(()=>{})
  }
  return {
    setVolume(value:number) {
      master.gain.setTargetAtTime(value/100,ctx.currentTime,0.012)
    },
    crash() {
      const now = ctx.currentTime
      motor.stop(now + 0.02)
      bump.gain.setValueAtTime(4,now)
      mix.gain.setTargetAtTime(0,now,0.055)
      random.stop(now + 0.32)
      closeTimer = window.setTimeout(close,450)
    },
    update(car: Race) {
      const now = ctx.currentTime
      const speed = car.speed / KART.maxSpeed
      const throttle = car.gas ? 1 : 0
      const rpm = Math.max(1550+throttle*1050, speed*7150) + 145*throttle + 29*Math.sin(now*23)
      motor.frequency.setTargetAtTime(rpm/120,now,0.065)
      exhaust.frequency.setTargetAtTime(380+rpm*0.108+throttle*1350,now,0.06)
      mix.gain.setTargetAtTime(0.23+speed*0.16+throttle*0.31,now,0.05)
      wind.gain.setTargetAtTime(0.21*speed*speed,now,0.1)
      scrub.gain.setTargetAtTime(car.slip*0.67,now,0.035)
      scrub.filter.frequency.setTargetAtTime(930+280*car.slip+60*Math.sin(now*18),now,0.025)
      bump.gain.setTargetAtTime(car.onCurb ? speed*1.3 : 0,now,0.02)
    },
    pause() { void ctx.suspend().catch(()=>{}) },
    resume() { void ctx.resume().catch(()=>{}) },
    close,
  }
}
