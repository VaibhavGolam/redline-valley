// Compares the Unreal engine notes with the web game's, band by band.
//   RedlineValley.exe -rvsound=C:/folder      writes 0.f32 ... 7.f32
//   node Unreal/tools/check-sound.mjs C:/folder
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'

const folder = process.argv[2]
// The same list as in RVSynth.cpp: car, rpm, accelerator, speed, boost, motor, turbo, pipe, inside.
const cases = [['sedan', 900, .05, 0, 0, 0, 0, 0, false], ['sedan', 4500, 1, 25, 0, 0, 0, 0, false], ['hatch', 5500, 1, 25, 0, 0, 0, 0, false],
  ['suv', 3000, .6, 15, 0, 0, 0, 0, false], ['skynix', 6000, 1, 30, 0, 0, 0, 0, false], ['e30', 3500, 1, 20, .8, 2, 2, 3, false],
  ['bijli', 4000, 1, 25, 0, 0, 0, 0, false], ['vayu', 5000, 1, 40, 0, 0, 0, 0, true]]
const js = (await build({stdin: {contents: `import {engine} from './Web/engine.mjs'
window.play = async ([vehicle, rpm, gas, v, boost, motor, turbo, pipe, inside]) => {
  const ctx = new OfflineAudioContext(1, 48000 * 3, 48000), e = engine(ctx)
  const p = {vehicle, rpm, gas, v, boost, gear: 1, shift: 0, lift: 0, turbo: 'street', tune: {motor, turbo, pipe, shift: 1}}
  for (let t = 0; t < 3; t += .01) e.update(p, inside, .01, t)
  return Array.from((await ctx.startRendering()).getChannelData(0))
}`, resolveDir: process.cwd()}, bundle: true, write: false, format: 'iife', define: {STORY_ENABLED: 'false'}})).outputFiles[0].text

// Average power in eleven bands over the last two seconds, in decibels.
const edges = [30, 60, 120, 240, 400, 640, 1000, 1600, 2500, 4000, 7000, 14000], N = 8192
function bands(x) {
  const power = new Float64Array(N / 2)
  for (let at = 48000; at + N <= x.length; at += N / 2) {
    const re = new Float64Array(N), im = new Float64Array(N)
    for (let i = 0; i < N; i++) { let r = 0; for (let b = 0, k = i; b < 13; b++, k >>= 1) r = r << 1 | k & 1; re[r] = x[at + i] * (.5 - .5 * Math.cos(2 * Math.PI * i / N)) }
    for (let s = 2; s <= N; s *= 2) for (let i = 0; i < N; i += s) for (let k = 0; k < s / 2; k++) {
      const a = -2 * Math.PI * k / s, c = Math.cos(a), d = Math.sin(a), j = i + k + s / 2, u = re[j] * c - im[j] * d, w = re[j] * d + im[j] * c
      re[j] = re[i + k] - u; im[j] = im[i + k] - w; re[i + k] += u; im[i + k] += w
    }
    for (let k = 0; k < N / 2; k++) power[k] += re[k] ** 2 + im[k] ** 2
  }
  return edges.slice(1).map((hi, i) => { let s = 1e-12; for (let k = Math.ceil(edges[i] * N / 48000); k < hi * N / 48000; k++) s += power[k]; return 10 * Math.log10(s) })
}
const rms = x => Math.sqrt(x.slice(48000).reduce((s, v) => s + v * v, 0) / (x.length - 48000))

const exporter = fs.readFileSync('Unreal/tools/export-vehicles.mjs', 'utf8').match(/chromium\.launch\((.*?)\)\n/)
const browser = await chromium.launch(exporter ? Function('process', 'return ' + (exporter[1] || '{}'))(process) : {})
const page = await browser.newPage()
await page.addScriptTag({content: js})
let bad = 0
for (const [i, c] of cases.entries()) {
  const web = Float32Array.from(await page.evaluate(c => window.play(c), c)), b = fs.readFileSync(path.join(folder, i + '.f32'))
  const own = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), A = bands(web), B = bands(own), top = Math.max(...A)
  // Bands more than 45 dB under the loudest can't be heard next to it.
  const off = A.map((v, k) => v > top - 45 ? B[k] - v : 0), worst = Math.max(...off.map(Math.abs))
  if (worst > 3) bad++
  console.log(`${c[0]} ${c[1]} rpm${c[8] ? ' inside' : ''}: loudness web ${rms(web).toFixed(3)}, Unreal ${rms(own).toFixed(3)}; bands differ by ${off.map(v => v.toFixed(1)).join(' ')} dB`)
}
await browser.close()
console.log(bad ? `${bad} DIFFERENT` : 'MATCH: every band within 3 dB')
process.exitCode = bad ? 1 : 0
