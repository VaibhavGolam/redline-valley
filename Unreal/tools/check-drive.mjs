// Compares the Unreal driving model with the web game's, using the same scripted drives.
//   RedlineValley.exe -rvtrace=C:/path/trace.csv
//   node Unreal/tools/check-drive.mjs C:/path/trace.csv
import fs from 'node:fs'
globalThis.STORY_ENABLED = false
globalThis.location = {hash: '#up', search: '', pathname: '/', href: 'http://localhost/#up'}
globalThis.history = {replaceState() {}}
const {start, step, selectGear, automatic, wrap} = await import('../../Web/drive.mjs')
const {angle, L} = await import('../../Web/track.mjs')

const {models, clean, buildStats} = await import('../../Web/parts.mjs')

const rows = [], limit = v => Math.max(-1, Math.min(1, v)), cars = Object.keys(models).filter(id => id !== 'bike')
// Every car, the odd ones with upgrades fitted.
const parts = car => {
  const s = clean()
  if (car % 2) { s[5] = 1 + car % 3; s[6] = 1 + (car >> 1) % 2; s[7] = 1 + car % 3; s[8] = 1 + (car >> 1) % 3; s[9] = 1 + car % 3 }
  return buildStats(s)
}
const lane = p => wrap(angle(p.s + 5 + Math.abs(p.v) * .45) - p.a) - ((p.side || 0) - 1.5) * .1
const row = (run, t, p) => rows.push([run, t, p.s, p.side, p.v, p.lat, p.yaw, p.gear, p.rpm, p.slip, p.damage, p.drift])
// These two drives are RVDrive::Trace, step for step.
cars.forEach((vehicle, car) => {
  const p = {...start(0), vehicle, tune: parts(car)}
  for (let i = 0; i < 120 * 90; i++) {
    const t = i / 120, k = {axis: limit(-lane(p) * 1.5), w: p.v < 9}
    if (t > 30 && t < 33) { k.w = false; k.s = true }
    if (t > 33 && t < 34) k.w = k.s = true
    if (t > 50 && t < 56) { k.w = false; k.s = true }
    if (i === 60 * 120) selectGear(p, 2)
    if (i === 66 * 120) selectGear(p, 3)
    if (t > 70 && t < 71) k.shift = true
    if (i === 75 * 120) automatic(p)
    step(p, k, 1 / 120)
    if (i % 60 === 59) row(car, t, p)
  }
})
// Since 0.8 the handbrake and drifts are Unreal's own, so those are judged by numbers instead.
for (let run = 0; run < 0; run++) {
  const p = {...start(200 + 235 * run), vehicle: cars[run % cars.length], tune: parts(run % cars.length), v: 14 + run % 5 * 3}, flick = run % 2 ? 1 : -1
  for (let i = 0; i < 480; i++) {
    const t = i / 120
    step(p, {axis: t < 1.4 ? flick : t < 2 ? -flick : limit(-lane(p) * 1.5), w: true, ' ': t > .2 && t < .7}, 1 / 120)
    if (i % 30 === 29) row(100 + run, t, p)
  }
}
const lines = fs.readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/)
const own = lines.filter(l => /^[a-z]/.test(l)).map(l => l.split(','))
const theirs = lines.filter(l => !/^[a-z]/.test(l)).map(l => l.split(',').map(Number)).filter(r => r[0] < 100)
const names = ['run', 't', 'distance', 'side', 'speed', 'sideways', 'yaw', 'gear', 'rpm', 'slip', 'damage', 'drift']
console.log(`web road ${L.toFixed(2)} m, ${rows.length} rows here, ${theirs.length} from Unreal`)
let bad = 0
const compare = run => {
  const mine = rows.filter(r => r[0] === run), other = theirs.filter(r => r[0] === run)
  return {mine, worst: names.map((_, k) => mine.reduce((m, r, i) => Math.max(m, Math.abs(r[k] - (other[i]?.[k] ?? NaN))), 0))}
}
cars.forEach((name, car) => {
  const {mine, worst} = compare(car)
  console.log(name, 'largest differences:', names.slice(2).map((n, k) => `${n} ${worst[k + 2].toFixed(4)}`).join(', '), `| ended ${mine.at(-1)[2].toFixed(1)} m, damage ${mine.at(-1)[10].toFixed(2)}`)
  // This line never touches a barrier: after a hit even the web game parts from itself by metres when its start moves 1 mm.
  if (mine.at(-1)[10] > 0 || !(worst[2] < .25) || !(worst[4] < .1) || worst[7] > 1) bad++
})
let most = 0; const off = []
for (let run = 100; run < 100; run++) {
  const {mine, worst} = compare(run)
  most = Math.max(most, ...mine.map(r => r[9]))
  if (!(worst[2] < .5) || !(worst[4] < .3)) off.push(`${run - 100} (${cars[(run - 100) % cars.length]}: distance ${worst[2].toFixed(2)} m, speed ${worst[4].toFixed(2)}, slip ${worst[9].toFixed(3)}, damage ${mine.at(-1)[10].toFixed(2)})`)
}
for (const r of own.filter(r => r[0] === 'stop')) console.log(['handbrake', 'foot brake', 'rolling'][r[1]], 'from 100 km/h on the straight:', r[2], 's,', r[3], 'm')
const pins = own.filter(r => r[0] === 'hairpin'), mean = k => (pins.reduce((a, r) => a + +r[k], 0) / pins.length).toFixed(2)
console.log(`${pins.length} hairpin drifts: ${mean(2)} s sideways, ${mean(3)} degrees at most, ${mean(4)} s still sliding after the bend, slowest ${mean(5)} km/h, ${mean(6)} km/h at the end, ${pins.filter(r => +r[7] > 0).length} hit a barrier`)
if (process.argv.includes('all')) for (const r of pins) console.log(r.join(' '))
for (const r of own.filter(r => r[0] === 'bot')) console.log('computer driver:', r.slice(1).join(' ').slice(0, 700))
if (+own.find(r => r[0] === 'stop')?.[3] > 60 || pins.filter(r => +r[7] > 0).length > pins.length / 3) bad++
console.log(bad ? 'DIFFERENT' : 'MATCH')
process.exitCode = bad ? 1 : 0
