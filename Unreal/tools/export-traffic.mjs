// Makes Content/Data/Cars/traffic.rvc: light versions of the game's cars, the bus, truck, rickshaw and two-wheelers,
// the people in and around them, tea stalls and animals. Same file format as export-vehicles.mjs.
// Run from the Gamedev folder, after export-vehicles.mjs: node Unreal/tools/export-traffic.mjs [--look name ...]
//   --look saves pictures of the named models to RV_LOOK (a folder) and writes nothing else.
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import * as T from 'three'
import {Model, join, thin, moved} from './shapes.mjs'
import * as M from './traffic-models.mjs'

const root = process.cwd(), data = path.join(root, 'Unreal/RedlineValley/Content/Data/Cars')
const engine = process.env.RV_ENGINE || path.join(os.homedir(), 'Epic Games/UE_5.9')
const looks = process.argv.includes('--look') ? process.argv.slice(process.argv.indexOf('--look') + 1) : null

// ---- signs and plates, drawn in a browser because it knows Devanagari
const stalls = [['सह्याद्री चहा', 'चहा  •  पोहे  •  वडापाव', '#16605d'], ['कोकण कट्टा', 'कोकम सरबत  •  मिसळ पाव', '#a33222'], ['घाटमाथा', 'कांदा भजी  •  गरम चहा', '#20527a'], ['आंबोली नाश्ता', 'मका  •  भजी  •  चहा', '#91452f'],
  ['धबधबा चहा', 'आले चहा  •  वडापाव', '#137362'], ['माऊली उपाहारगृह', 'गरम भजी  •  पोहे', '#9b3a20'], ['कोकण मेवा', 'काजू  •  आंबा पोळी', '#245e77']]
const signs = [
  ...stalls.map(([a, b, c], k) => ({id: 'stall' + k, w: 1010, h: 160, bg: c, edge: '#ffda81', lines: [[a, 84, '#fff8dd', 62], [b, 40, '#ffe289', 126]]})),
  {id: 'view', w: 760, h: 234, bg: '#17534c', edge: '#ffda81', lines: [['निसर्ग दर्शन', 92, '#fff8dd', 88], ['आंबोली घाट', 56, '#ffe289', 182]]},
  {id: 'menu', w: 640, h: 168, bg: '#23282a', edge: '#8a7a52', lines: [['चहा १०   वडापाव २०', 50, '#f3ecd6', 54], ['कांदा भजी ४०   मिसळ ६०', 50, '#f3ecd6', 116]]},
  {id: 'bus_board', w: 620, h: 100, bg: '#101213', lines: [['सावंतवाडी - आंबोली', 62, '#ffb52e', 52]]},
  {id: 'bus_logo', w: 160, h: 160, round: true, ring: '#d92a20', bg: '#f0c232', lines: [['एस.टी.', 52, '#9c1218', 82]]},
  {id: 'truck_front', w: 640, h: 84, bg: '#f0c21f', lines: [['जय महाराष्ट्र', 62, '#8c1414', 44]]},
  {id: 'truck_board', w: 760, h: 112, bg: '#8c1414', edge: '#f0c21f', lines: [['सह्याद्री ट्रान्सपोर्ट', 70, '#ffe9a8', 58]]},
  {id: 'horn_ok', w: 1000, h: 152, bg: '#f0c21f', edge: '#14529a', lines: [['HORN  OK  PLEASE', 100, '#b01818', 80]]},
  {id: 'truck_back', w: 860, h: 96, bg: '#1b5f8a', lines: [['पुन्हा भेटू  •  शुभ प्रवास', 62, '#ffe9a8', 50]]},
  {id: 'auto_back', w: 560, h: 88, bg: '#e9b016', lines: [['सावकाश जा', 62, '#151515', 46]]},
  {id: 'plate_bus', w: 240, h: 146, bg: '#f2c319', edge: '#111', lines: [['MH-07', 58, '#111', 48], ['C-4418', 60, '#111', 102]]}, {id: 'plate_bus_mr', w: 240, h: 146, bg: '#f2c319', edge: '#111', lines: [['एमएच-०७', 54, '#111', 50], ['सी-४४१८', 56, '#111', 104]]},
  {id: 'bus_service', w: 520, h: 100, bg: '#efece4', lines: [['परिवर्तन २×२', 72, '#b5141a', 54]]}, {id: 'bus_badge', w: 300, h: 62, bg: '#2c3134', lines: [['SAHYADRI', 48, '#c9ccc8', 33]]},
  {id: 'bus_back', w: 560, h: 82, bg: '#d92a20', lines: [['सुरक्षित अंतर ठेवा', 62, '#f1e6dc', 46]]}, {id: 'bus_depot', w: 270, h: 90, bg: '#d92a20', edge: '#f1e6dc', lines: [['सावंतवाडी', 48, '#f1e6dc', 50]]},
  {id: 'plate_truck', w: 380, h: 90, bg: '#f2c319', edge: '#111', lines: [['MH 09 BC 731', 58, '#111', 48]]},
  {id: 'plate_auto', w: 300, h: 100, bg: '#f2c319', edge: '#111', lines: [['MH 07', 42, '#111', 32], ['J 2046', 46, '#111', 74]]}, {id: 'plate_bike', w: 200, h: 100, bg: '#f4f4f0', edge: '#111', lines: [['MH 07', 38, '#111', 32], ['AB 5190', 42, '#111', 74]]},
  {id: 'plate_car', w: 400, h: 88, bg: '#f4f4f0', edge: '#111', lines: [['MH 07 Q 3852', 58, '#111', 47]]}]
const marks = {}
{ let x = 4, y = 4, row = 0; for (const s of signs) { if (x + s.w > 2044) { x = 4; y += row + 6; row = 0 } s.x = x; s.y = y; x += s.w + 6; row = Math.max(row, s.h); marks[s.id] = [s.x / 2048, s.y / 2048, (s.x + s.w) / 2048, (s.y + s.h) / 2048] } if (y + row > 2044) throw new Error('signs do not fit') }

// ---- people: posed by the game's own driver figure
const D = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l] }
const grip = (at, s) => ({at, thumb: D(-s, 0, -.1), fingers: D(0, -.35, 1), palm: D(0, -1, -.3), open: 0})
const hang = (at, s, open = .35) => ({at, thumb: D(0, -.15, 1), fingers: D(0, -1, .1), palm: D(-s, 0, 0), open})
const cup = (at, s) => ({at, thumb: D(0, 1, 0), fingers: D(-s * .8, 0, .6), palm: D(-s * .6, 0, -.8), open: 0})
const stand = (o = {}) => ({hip: [0, .938, -.0126], bFeet: true, feet: [[.12, .0897, -.03], [-.13, .0897, .06]], pitch: [0, 0], knee: .12, hands: [hang([.3, .83, .05], 1), hang([-.3, .83, .08], -1)], ...o})
const sitOnBench = (o = {}) => ({hip: [0, .565, 0], lean: .04, curl: .16, feet: [[.13, .0897, .42], [-.15, .0897, .38]], pitch: [0, 0], knee: .25, hands: [hang([.14, .62, .4], 1), hang([-.15, .62, .38], -1)], ...o})
const poses = {
  man_tea: stand({look: {skin: 3, beard: 1, hair: 3, top: 1, jacket: 15, trousers: 3, shoes: 2}, hands: [hang([.3, .83, .05], 1), cup([-.16, 1.18, .3], -1)], nod: .08}),
  woman: stand({look: {skin: 2, hair: 5, top: 1, jacket: 12, trousers: 5, shoes: 2, mood: 1}, yaw: .35, hip: [.02, .938, -.0126]}),
  boy: stand({look: {skin: 0, hair: 12, top: 2, jacket: 1, accent: 0, trousers: 4, glasses: 2}, yaw: -.4, hands: [hang([.29, .83, .06], 1), cup([-.12, 1.22, .3], -1)], nod: .2}),
  vendor: stand({look: {skin: 1, beard: 1, hair: 0, hairTint: 4, top: 1, jacket: 5, trousers: 1, shoes: 2, hat: 0}, curl: .14, hands: [grip([.26, 1.05, .36], 1), grip([-.22, 1.1, .38], -1)], nod: .18}),
  sit_man: sitOnBench({look: {skin: 1, beard: 4, hair: 3, hairTint: 4, top: 1, jacket: 14, trousers: 3, shoes: 2}, hands: [hang([.15, .63, .4], 1), cup([-.14, .92, .32], -1)], nod: .1}),
  sit_woman: sitOnBench({look: {skin: 4, hair: 2, top: 1, jacket: 13, trousers: 0, shoes: 2, mood: 1}, yaw: .5, hip: [0, .565, 0]}),
  lean_man: stand({look: {skin: 0, beard: 2, hair: 4, top: 3, jacket: 6, trousers: 0}, curl: .22, hands: [grip([.24, 1.07, .33], 1), grip([-.24, 1.07, .33], -1)], yaw: .3}),
  lean_woman: stand({look: {skin: 2, hair: 6, top: 0, jacket: 7, trousers: 2, mood: 1}, curl: .18, hands: [grip([.22, 1.07, .33], 1), grip([-.22, 1.07, .33], -1)], yaw: -.5}),
}
const STEPS = 10, walkers = [{skin: 3, beard: 1, hair: 3, top: 1, jacket: 15, trousers: 3, shoes: 2}, {skin: 2, hair: 6, top: 1, jacket: 12, trousers: 5, shoes: 2}, {skin: 0, hair: 12, top: 2, jacket: 7, trousers: 4, shoes: 0}]
walkers.forEach((look, w) => { for (let k = 0; k < STEPS; k++) {
  const a = 2 * Math.PI * k / STEPS, foot = i => { const t = a + i * Math.PI, up = Math.max(0, -Math.sin(t)); return [[(i ? -1 : 1) * .1, .0897 + .1 * up + .035 * Math.max(0, -Math.cos(t)) ** 2, .3 * Math.cos(t) + .02], -.3 * Math.max(0, Math.cos(t)) ** 3 + .55 * Math.max(0, -Math.cos(t)) ** 2] }
  const [L, R] = [foot(0), foot(1)], arm = i => { const t = a + (1 - i) * Math.PI; return hang([(i ? -1 : 1) * .27, .86 + .05 * Math.abs(Math.cos(t)), .02 + .24 * Math.cos(t)], i ? -1 : 1) }
  poses[`walk${w}_${k}`] = {look, hip: [0, .912 + .018 * Math.abs(Math.sin(a)), -.01], lean: -.03, curl: .04, bFeet: true, feet: [L[0], R[0]], pitch: [L[1], R[1]], knee: .08, hands: [arm(0), arm(1)], nod: .05}
} })
// Drivers. The game's cars know where theirs sits.
const cars = {hatch: [0x8f1d1a, 0xc9c6bd, 0x2a4c7a, 0x3a3d40], sedan: [0xb9b6ac, 0x23262a, 0x5c1720, 0x35506b], suv: [0xd4d2ca, 0x1d2023, 0x4a4f42], taxi: [null], pravas: [0xd9d7cf, 0x9fa4a6, 0x2c3b52], bhaar: [0xd9d6cc, 0x3f6d8a, 0xb0552a], chimni: [0xc23a2a, 0xd8b13a, 0x6f9a8c, 0xe3e0d6], gadh: [0x4a5236, 0x8d2a20, 0x2a2c2e]}
const faces = [{skin: 0, hair: 0, top: 1, jacket: 1}, {skin: 3, beard: 1, hair: 3, top: 1, jacket: 5}, {skin: 2, hair: 5, top: 0, jacket: 11}, {skin: 1, beard: 2, hair: 12, top: 1, jacket: 3}]

function read(file) {
  const b = fs.readFileSync(file), n = b.readInt32LE(4), head = JSON.parse(b.subarray(8, 8 + n).toString('utf8')), body = b.subarray(8 + n)
  const get = (ref, C) => { const c = body.subarray(ref[0], ref[0] + ref[1]); return new C(c.buffer.slice(c.byteOffset, c.byteOffset + c.length)) }
  return {head, get}
}
function decode({get}, s) {
  const P = get(s.pos, Uint16Array), N = get(s.nrm, Int16Array), count = P.length / 3, p = new Float32Array(P.length), n = new Float32Array(P.length), c = new Float32Array(P.length), shine = new Float32Array(count * 2), C = s.col ? get(s.col, Float32Array) : null
  for (let k = 0; k < count; k++) {
    let x = N[k * 2] / 32767, y = N[k * 2 + 1] / 32767; const z = 1 - Math.abs(x) - Math.abs(y)
    if (z < 0) { const a = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), b = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = a; y = b }
    const l = Math.hypot(x, y, z) || 1; n[k * 3] = x / l; n[k * 3 + 1] = y / l; n[k * 3 + 2] = z / l
    for (let j = 0; j < 3; j++) { p[k * 3 + j] = s.lo[j] + s.size[j] * P[k * 3 + j] / 65535; c[k * 3 + j] = s.color[j] * (C ? C[k * 3 + j] : 1) }
    shine[k * 2] = s.metal; shine[k * 2 + 1] = Math.max(.08, s.rough)
  }
  // The web game draws both sides of every panel; here each triangle must face the way its normals do.
  const i = Uint32Array.from(get(s.idx, s.wide ? Uint32Array : Uint16Array)), a = new T.Vector3(), b = new T.Vector3(), d = new T.Vector3(), m = new T.Vector3()
  for (let k = 0; k < i.length; k += 3) { a.fromArray(p, i[k] * 3); b.fromArray(p, i[k + 1] * 3).sub(a); d.fromArray(p, i[k + 2] * 3).sub(a); b.cross(d); m.set(0, 0, 0); for (let j = 0; j < 3; j++) { m.x += n[i[k + j] * 3]; m.y += n[i[k + j] * 3 + 1]; m.z += n[i[k + j] * 3 + 2] } if (b.dot(m) < 0) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]] }
  return {p, n, c, s: shine, i}
}
const carFiles = Object.fromEntries(Object.keys(cars).map(k => [k, read(path.join(data, k + '.rvc'))]))
Object.entries(carFiles).forEach(([k, {head}], i) => { const s = head.seat; poses['driver_' + k] = {look: faces[i % faces.length], seat: {hip: s.hip, wheel: s.wheel, lean: s.lean, low: s.low}} })
const made = {bus: M.bus(marks), truck: M.truck(marks), rickshaw: M.rickshaw(marks), bike: M.bike(marks), scooter: M.scooter(marks)}
for (const [k, v] of Object.entries(made)) {
  const d = v.driver; if (!d) continue
  poses['driver_' + k] = d.wheel ? {look: d.look, seat: d} : {look: d.look, hip: d.hip, lean: d.lean, curl: d.curl || 0, knee: d.knee ?? .3, feet: d.feet, pitch: [0, 0], hands: [grip(d.bars, 1), grip([-d.bars[0], d.bars[1], d.bars[2]], -1)]}
}

// The game bends the figures and writes them down; the answer is kept until a pose changes.
function people() {
  const text = JSON.stringify(poses), dir = path.join(root, 'Unreal/Intermediate-people'), id = createHash('sha1').update(text).digest('hex').slice(0, 10), out = path.join(dir, id + '.bin')
  if (!fs.existsSync(out)) {
    fs.mkdirSync(dir, {recursive: true}); for (const f of fs.readdirSync(dir)) if (/^[0-9a-f]{10}\.(bin|json)$/.test(f)) fs.unlinkSync(path.join(dir, f))
    const ask = path.join(dir, id + '.json'); fs.writeFileSync(ask, text)
    spawnSync(path.join(engine, 'Engine/Binaries/Win64/UnrealEditor.exe'), [path.join(root, 'Unreal/RedlineValley/RedlineValley.uproject'), '-game', '-nullrhi', '-NoSound', '-unattended', '-nosplash', `-rvpeople=${ask.replaceAll('\\', '/')}`, `-rvpeopleout=${out.replaceAll('\\', '/')}`, `-save=${path.join(dir, 'nobody.json').replaceAll('\\', '/')}`], {timeout: 170000})
    if (!fs.existsSync(out)) throw new Error('the game did not write the people')
  }
  const b = fs.readFileSync(out), list = {}; let o = 0
  const int = () => { o += 4; return b.readInt32LE(o - 4) }, arr = (n, C) => { const s = n * C.BYTES_PER_ELEMENT, r = new C(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + s)); o += s; return r }
  while (o < b.length) {
    const n = int(), name = b.subarray(o, o + n).toString('utf8'); o += n
    const eye = [...arr(3, Float32Array)], nv = int(), ni = int(), p = arr(nv * 3, Float32Array), nn = arr(nv * 3, Float32Array), rgb = arr(nv * 4, Uint8Array), s = arr(nv * 2, Float32Array), i = arr(ni, Uint32Array), c = new Float32Array(nv * 3), t = new T.Color()
    for (let k = 0; k < nv; k++) t.setRGB(rgb[k * 4] / 255, rgb[k * 4 + 1] / 255, rgb[k * 4 + 2] / 255, T.SRGBColorSpace).toArray(c, k * 3)
    list[name] = {eye, piece: {kind: 'surface', p, n: nn, c, s, i}}
  }
  return list
}
const folk = people()
const person = (name, most) => { const m = new Model(marks); m.pieces.push(thin(join([folk[name].piece]), most, .006, .012, true)); return m }

// ---- cars, thinned
function carModel(name) {
  const file = carFiles[name], {head} = file, m = new Model(marks), usual = s => Object.values(s.when || {}).every(v => v.includes(0))
  const put = (part, at) => { for (const s of head.parts[part] || []) {
    if (!usual(s) || s.kind === 'picture') continue
    let q = decode(file, s); const place = at ? new T.Matrix4().fromArray(at) : null
    if (place) q = moved(q, place)
    const k = q.p.length / 3
    q.kind = s.lamp === 'brake' ? 'brake' : s.lamp === 'head' ? 'head' : s.kind === 'paint' ? 'paint' : s.kind === 'glass' ? 'glass' : 'surface'
    if (q.kind === 'paint' && cars[name][0] !== null) q.c.fill(1)
    else if (q.kind === 'paint') m.own = [...s.color]
    if (q.kind === 'paint') q.c.fill(1)
    if (s.kind === 'plate') for (let j = 0; j < k; j++) { q.c[j * 3] = q.c[j * 3 + 1] = q.c[j * 3 + 2] = .75; q.s[j * 2 + 1] = .5 }
    m.pieces.push(q)
  } }
  put('body'); put('mirrors'); put('lid', head.spots.lid); put('rimOut', head.spots.rimOut)
  const wheelOf = left => { const k = head.wheels.slice(0, 4).findIndex(w => w.x > 0 === left), w = new Model(marks); for (const s of head.parts['wheel' + k]) if (usual(s)) w.pieces.push({kind: 'surface', ...decode(file, s)}); return w }
  const xs = Array.from(m.pieces.filter(q => q.kind === 'paint').flatMap(q => { let w = 0, f = 0, b = 0; for (let k = 0; k < q.p.length; k += 3) { w = Math.max(w, Math.abs(q.p[k])); f = Math.max(f, q.p[k + 2]); b = Math.min(b, q.p[k + 2]) } return [[w, f, b]] }))
  const wide = Math.max(...xs.map(v => v[0])), long = Math.max(...xs.map(v => Math.max(v[1], -v[2])))
  return {model: m, left: wheelOf(true), right: wheelOf(false), wheels: head.wheels.slice(0, 4).map(w => [w.x, w.y, w.z, w.z > 0 ? 1 : 0]), radius: head.wheels[0].y, half: [wide, long], beams: [wide * .7, .72, long], paint: m.own ? [null] : cars[name], own: m.own}
}

const KINDS = ['paint', 'glass', 'surface', 'picture', 'brake', 'head', 'glow']
const groups = m => Object.fromEntries(KINDS.map(k => [k, m.pieces.filter(q => q.kind === k)]).filter(([, l]) => l.length).map(([k, l]) => [k, join(l)]))
// Near and far shapes of a model, `budget` triangles for the near one.
function levels(m, budget, far, wheels, error = .004, force = false) {
  const g = groups(m), total = Object.values(g).reduce((n, q) => n + q.i.length / 3, 0), near = [], away = []
  for (const q of Object.values(g)) near.push(thin(q, Math.max(200, Math.round(budget * q.i.length / 3 / total)), error, .25, force))
  if (far) {
    const all = new Model(marks); all.take(m); for (const [w, at] of wheels || []) all.take(w, ...at)
    const h = groups(all); if (h.glass) { h.glass.kind = 'surface'; for (let k = 0; k < h.glass.c.length; k++) h.glass.c[k] = Math.min(h.glass.c[k], .012); for (let k = 0; k < h.glass.s.length; k += 2) h.glass.s[k + 1] = .1; h.surface = h.surface ? join([{...h.surface, uv: undefined}, h.glass]) : h.glass; delete h.glass }
    const sum = Object.values(h).reduce((n, q) => n + q.i.length / 3, 0)
    for (const q of Object.values(h)) if (q.kind !== 'picture') away.push(thin(q, Math.max(60, Math.round(far * q.i.length / 3 / sum)), .035, .02))
  }
  return {near, far: away}
}
const mirror = m => { const o = new Model(marks), f = new T.Matrix4().makeScale(-1, 1, 1); for (const q of m.pieces) o.pieces.push(moved(q, f)); return o }

const vehicles = [], props = {}
for (const name of Object.keys(cars)) made[name] = carModel(name)
const light = {bus: 26000, truck: 16000, rickshaw: 13000, bike: 13000, scooter: 11000}
const small = {bike: 2400, scooter: 2200}
for (const [name, v] of Object.entries(made)) {
  if (looks && !looks.includes(name)) continue
  const left = v.left || v.wheel, right = v.right || mirror(v.wheel)
  const body = new Model(marks); body.take(v.model)
  if (folk['driver_' + name]) {
    const who = person('driver_' + name, small[name] ? 6500 : name === 'bus' ? 5500 : 3000); body.take(who)
    // Travellers: only what shows above the window sill.
    for (const [who, x, y, z] of v.riders || []) { const all = new Model(marks); all.take(person(who, 1100), x, y, z); for (const q of all.pieces) body.pieces.push({...q, i: q.i.filter((_, k) => { const f = k - k % 3; return Math.max(q.p[q.i[f] * 3 + 1], q.p[q.i[f + 1] * 3 + 1], q.p[q.i[f + 2] * 3 + 1]) > 1.55 })}) }
    if (v.driver?.helmet) { const [x, y, z] = folk['driver_' + name].eye; body.take(M.helmet([x, y + .045, z - .01], v.driver.helmet)) }
  }
  const at = v.wheels.map(w => [w[0] >= 0 ? left : right, w.slice(0, 3)])
  const l = levels(body, light[name] || 15000, small[name] || (name === 'bus' ? 7500 : 4200), at, light[name] ? .004 : .009)
  const spin = w => levels(w, name === 'bike' ? 2600 : 1600, 0, null, .008, true).near
  vehicles.push({name, half: v.half, radius: v.radius, wheels: v.wheels, beams: v.beams, paint: v.paint.map(c => c === null ? v.own : new T.Color(c).toArray()), near: l.near, far: l.far, wheelL: spin(left), wheelR: spin(right)})
}
const prop = (name, make, budget, far) => { if (!looks || looks.includes(name)) { const m = make(); props[name] = levels(m, budget, far) } }
stalls.forEach((_, k) => prop('stall' + k, () => M.stall(marks, k), 26000, 5000))
prop('viewpoint', () => M.viewpoint(marks), 6000, 1200)
for (const k of [0, 1, 2]) prop('cow' + k, () => M.cow(k), 5000, 900)
prop('cowlie', M.cowLying, 4500, 800); prop('dog', M.dog, 3000, 500); prop('langur', M.langur, 3200, 500); prop('bird', M.bird, 400, 0)
for (const name of Object.keys(poses)) if (!name.startsWith('driver_')) prop(name, () => person(name, name.startsWith('walk') ? 3600 : 5200), name.startsWith('walk') ? 3600 : 5200, 600)

// ---- write
class Pack {
  blobs = []; at = 0; seen = new Map()
  put(b) { b = Buffer.isBuffer(b) ? b : Buffer.from(b.buffer, b.byteOffset, b.byteLength); const id = createHash('sha1').update(b).digest('hex'); if (this.seen.has(id)) return this.seen.get(id); const r = [this.at, b.length], pad = (4 - b.length % 4) % 4; this.blobs.push(b, Buffer.alloc(pad)); this.at += b.length + pad; this.seen.set(id, r); return r }
}
const pk = new Pack()
const cut = v => Math.round(v * 10000) / 10000
function section(q) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], count = q.p.length / 3; for (let k = 0; k < q.p.length; k++) { lo[k % 3] = Math.min(lo[k % 3], q.p[k]); hi[k % 3] = Math.max(hi[k % 3], q.p[k]) }
  const size = hi.map((h, j) => Math.max(1e-6, h - lo[j])), P = Uint16Array.from(q.p, (v, k) => Math.round((v - lo[k % 3]) / size[k % 3] * 65535)), N = new Int16Array(count * 2), col = new Uint8Array(count * 4), t = new T.Color()
  for (let k = 0; k < count; k++) {
    let x = q.n[k * 3], y = q.n[k * 3 + 1]; const z = q.n[k * 3 + 2], l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l
    if (z < 0) { const a = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), b = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = a; y = b }
    N[k * 2] = Math.round(x * 32767); N[k * 2 + 1] = Math.round(y * 32767)
    t.setRGB(...[0, 1, 2].map(j => Math.min(1, Math.max(0, q.c[k * 3 + j])))); t.convertLinearToSRGB(); col[k * 4] = Math.round(t.r * 255); col[k * 4 + 1] = Math.round(t.g * 255); col[k * 4 + 2] = Math.round(t.b * 255)
  }
  const wide = count > 65535, r = {kind: q.kind, lo, size, pos: pk.put(P), nrm: pk.put(N), rgb: pk.put(col), shine: pk.put(Uint8Array.from(q.s, v => Math.round(Math.min(1, v) * 255))), wide, idx: pk.put(wide ? q.i : Uint16Array.from(q.i))}
  if (q.uv) r.uv = pk.put(q.uv); return r
}
const tris = l => l.reduce((n, q) => n + q.i.length / 3, 0)
const report = () => { for (const v of vehicles) console.log(`${v.name}: near ${tris(v.near)} (${v.near.map(q => q.kind + ' ' + q.i.length / 3).join(', ')}), far ${tris(v.far)}, wheel ${tris(v.wheelL)}, half ${v.half.map(cut)}`); console.log('props: ' + Object.entries(props).filter(([k]) => !/^walk\d_[1-9]/.test(k)).map(([k, v]) => `${k} ${tris(v.near)}/${tris(v.far)}`).join(', ')) }

const browser = await chromium.launch({channel: 'chrome', headless: true, args: ['--use-angle=d3d11']})
try {
  const page = await browser.newPage({viewport: {width: 1500, height: 820}})
  await page.setContent('<body style="margin:0"><canvas id=a width=2048 height=2048></canvas></body>')
  const atlas = await page.evaluate(async list => {
    await document.fonts.ready; const c = document.getElementById('a').getContext('2d'); c.fillStyle = '#777'; c.fillRect(0, 0, 2048, 2048)
    for (const s of list) {
      c.save(); c.translate(s.x, s.y); c.fillStyle = s.bg; if (s.round) { c.fillStyle = s.ring || '#b5141a'; c.fillRect(-3, -3, s.w + 6, s.h + 6); c.beginPath(); c.arc(s.w / 2, s.h / 2, s.w / 2 - 6, 0, 7); c.fillStyle = s.bg; c.fill() } else c.fillRect(-3, -3, s.w + 6, s.h + 6)
      if (s.edge) { c.strokeStyle = s.edge; c.lineWidth = Math.max(3, s.h * .04); c.strokeRect(s.h * .06, s.h * .06, s.w - s.h * .12, s.h * .88) }
      c.textAlign = 'center'; c.textBaseline = 'middle'
      for (const [t, z, k, y] of s.lines) { c.font = `bold ${z}px "Nirmala UI", Mangal, "Segoe UI", sans-serif`; c.fillStyle = k; c.fillText(t, s.w / 2, y, s.w * .92) }
      c.restore()
    }
    return document.getElementById('a').toDataURL('image/png').split(',')[1]
  }, signs)
  if (looks) {
    const dir = process.env.RV_LOOK || os.tmpdir(); fs.mkdirSync(dir, {recursive: true})
    const js = (await build({stdin: {contents: `
      import * as T from 'three';import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
      const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(1500,820);r.toneMapping=T.ACESFilmicToneMapping;document.body.replaceChildren(r.domElement)
      const env=new T.PMREMGenerator(r).fromScene(new RoomEnvironment()).texture
      window.show=async(list,atlas,paint,span,close)=>{const s=new T.Scene();s.background=new T.Color(0x8fa3a8);s.environment=env;s.environmentIntensity=.6;const sun=new T.DirectionalLight(0xffffff,2.6);sun.position.set(4,7,6);s.add(sun);const g0=new T.Mesh(new T.PlaneGeometry(60,60).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x55595a}));g0.position.y=-.002;s.add(g0)
       const img=new Image();img.src='data:image/png;base64,'+atlas;await img.decode();const map=new T.Texture(img);map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true
       for(const q of list){const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(Float32Array.from(q.p),3));g.setAttribute('normal',new T.BufferAttribute(Float32Array.from(q.n),3));g.setAttribute('color',new T.BufferAttribute(Float32Array.from(q.c),3));if(q.uv)g.setAttribute('uv',new T.BufferAttribute(Float32Array.from(q.uv),2));g.setIndex(q.i)
        const rough=q.s.reduce((a,b,i)=>i%2?a+b:a,0)/(q.s.length/2),m=q.kind==='picture'?new T.MeshStandardMaterial({map,roughness:.5}):new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,color:q.kind==='paint'?new T.Color(...paint):0xffffff,roughness:q.kind==='paint'?.3:q.kind==='glass'?.08:rough,transparent:q.kind==='glass',opacity:q.kind==='glass'?.55:1})
        const o=new T.Mesh(g,m);o.position.set(...(q.at||[0,0,0]));s.add(o)}
       const c=new T.PerspectiveCamera(30,1500/820,.05,200);close?(c.position.set(2.6,1.9,span+3.4),c.lookAt(.1,1.7,span-1)):(c.position.set(span*2.2,span*1.1,span*3),c.lookAt(0,span*.5,0));r.setViewport(0,0,1500,820);r.setScissorTest(true);r.setScissor(0,0,750,820);r.setViewport(0,0,750,820);c.aspect=750/820;c.updateProjectionMatrix();r.render(s,c)
       close?(c.position.set(2.2,2.2,-span-3.6),c.lookAt(.1,1.75,-span+1)):(c.position.set(-span*2.4,span*.9,-span*2.8),c.lookAt(0,span*.5,0));r.setScissor(750,0,750,820);r.setViewport(750,0,750,820);r.render(s,c)}`, resolveDir: root}, bundle: true, write: false, format: 'iife'})).outputFiles[0].text
    await page.addScriptTag({content: js})
    const flat = (l, at) => l.map(q => ({kind: q.kind, p: [...q.p], n: [...q.n], c: [...q.c], s: [...q.s], i: [...q.i], uv: q.uv && [...q.uv], at}))
    for (const v of vehicles) for (const [far, close, tag] of [[false, false, ''], [true, false, '-far'], [false, true, '-close']]) { await page.evaluate(a => window.show(...a), [far ? flat(v.far) : [...flat(v.near), ...v.wheels.flatMap(w => flat(w[0] >= 0 ? v.wheelL : v.wheelR, w.slice(0, 3)))], atlas, v.paint[0], close ? v.half[1] : Math.max(1.35, v.half[1] * 1.15), close]); await page.screenshot({path: path.join(dir, v.name + tag + '.jpg'), type: 'jpeg', quality: 85}) }
    for (const [k, p] of Object.entries(props)) { const l = p.near; let span = .3; for (const q of l) for (const v of q.p) span = Math.max(span, Math.abs(v)); await page.evaluate(a => window.show(...a), [flat(l), atlas, [1, 1, 1], span * 1.05]); await page.screenshot({path: path.join(dir, k + '.jpg'), type: 'jpeg', quality: 85}) }
    report()
  } else {
    const list = l => l.map(section)
    const head = Buffer.from(JSON.stringify({steps: STEPS, image: pk.put(Buffer.from(atlas, 'base64')), vehicles: vehicles.map(v => ({...v, near: list(v.near), far: list(v.far), wheelL: list(v.wheelL), wheelR: list(v.wheelR)})), props: Object.fromEntries(Object.entries(props).map(([k, p]) => [k, {near: list(p.near), far: list(p.far)}]))}))
    const full = Buffer.concat([head, Buffer.alloc((4 - head.length % 4) % 4, 32)]), size = Buffer.alloc(4); size.writeInt32LE(full.length)
    fs.writeFileSync(path.join(data, 'traffic.rvc'), Buffer.concat([Buffer.from('RVC2'), size, full, ...pk.blobs])); report(); console.log('traffic.rvc ' + (fs.statSync(path.join(data, 'traffic.rvc')).size / 1e6).toFixed(1) + ' MB')
  }
} finally { await browser.close() }
