import {instruments,trim as dashTrim} from './cabins/trim.mjs'
// Bundled by export-vehicles.mjs and run inside headless Chrome. Builds a car exactly as
// the web game does, then flattens each part into per-material triangle lists.
import * as T from 'three'
import {vehicle} from '../../Web/car.mjs'
import {fields, options, clean, models, factory, colors, seatColors, lampColors} from '../../Web/parts.mjs'
import {fleet, liftOf, wheelOf, ratings} from '../../Web/fleet.mjs'
import {prices, wallet} from '../../Web/Street/wallet.mjs'
import {titles, tabs, details, focus, shot} from '../../Web/garage.mjs' // opened up by export-vehicles.mjs while bundling
import {start} from '../../Web/drive.mjs'
import {makeDriver, outfit} from '../../Web/driver-model.mjs'
import {cabinOf} from '../../Web/cabin.mjs'
import {namesOf, TITLES} from './kits/catalogue.mjs'
import human from '../../Assets/Blender/human.mesh.json' with {type: 'json'}

const b64 = typed => {
  const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength)
  let s = ''
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(s)
}
const visibleWithin = (obj, top) => { for (let o = obj; o && o !== top; o = o.parent) if (!o.visible) return false; return true }

// Pictures drawn by the game: badges, dials. Number plates are drawn by the Unreal game itself.
let images, imageIds
function imageOf(map) {
  const im = map?.image
  if (!im || map.isRenderTargetTexture || !(im.width > 0) || im.data) return -1
  if (!imageIds.has(im)) {
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height
    c.getContext('2d').drawImage(im, 0, 0)
    imageIds.set(im, images.length); images.push(c.toDataURL('image/png').split(',')[1])
  }
  return imageIds.get(im)
}

function describe(obj, paint) {
  const m = Array.isArray(obj.material) ? obj.material[0] : obj.material
  if (m.isShaderMaterial || m.colorWrite === false) return null
  const basic = !!m.isMeshBasicMaterial
  const mirror = !!(m.map && m.map.isRenderTargetTexture)
  const glass = !!(m.transparent && m.isMeshStandardMaterial)
  if (m.transparent && !glass) return null // painted shadows, glows and rain
  const plate = !mirror && m.map?.image?.width === 640 && m.map.image.height === 144
  const e = m.emissive || new T.Color(0, 0, 0), lit = Math.max(e.r, e.g, e.b) > .3
  const c = m.color || new T.Color(1, 1, 1), image = mirror || plate ? -1 : imageOf(m.map)
  const key = typeof m.customProgramCacheKey === 'function' ? String(m.customProgramCacheKey()) : ''
  return {
    kind: mirror ? 'mirror' : plate ? 'plate' : glass ? 'glass' : image >= 0 ? 'picture' : m === paint ? 'paint' : key.startsWith('figure-') ? key.slice(7) : 'solid',
    lamp: lit ? (e.r > .5 && e.g < .2 ? 'brake' : 'head') : '',
    color: [c.r, c.g, c.b], emit: [e.r, e.g, e.b],
    metal: basic ? 0 : m.metalness ?? 0, rough: basic ? .5 : m.roughness ?? .5,
    coat: m.clearcoat ?? 0, opacity: glass ? m.opacity : 1, image, vertexColors: !!m.vertexColors
  }
}

// Every garage option is tried once. What it shows, hides, moves or recolours is stored
// with the parts, so the Unreal garage can rebuild any combination.
//   when: {row: [choices that show this piece]}, tint: {row: a finish for every choice}
const RECOLOUR = [0, 10, 11, 13]
const OUTSIDE = [0, 1, 2, 3, 9, 10, 11, 12, 13, 14, 15, 16, 17], INSIDE = [0, 4, 11, 12]
const choicesOf = slot => options[fields[slot]].length
const look = p => [...p.color, ...p.emit, p.metal, p.rough].map(v => +v.toFixed(4))

function survey(car, top, slots, {skip = [], base = top} = {}) {
  const from = clean(), seen = new Map(), inverse = new T.Matrix4()
  const state = (slot, v) => {
    const spec = from.slice(); if (slot >= 0) spec[slot] = v
    car.apply(spec); base.updateWorldMatrix(true, true); top.updateWorldMatrix(true, true)
    inverse.copy(base.matrixWorld).invert()
    top.traverse(o => {
      if (!o.isMesh) return
      for (let q = o; q && q !== top; q = q.parent) if (skip.includes(q)) return
      const on = visibleWithin(o, top), props = describe(o, car.paint)
      if (!props) return
      if (props.kind === 'mirror') { const x = o.getWorldPosition(new T.Vector3()).x; props.lens = x > .5 ? 'left' : x < -.5 ? 'right' : 'centre' }
      const matrix = new T.Matrix4().multiplyMatrices(inverse, o.matrixWorld)
      if (!seen.has(o)) seen.set(o, {})
      seen.get(o)[slot + ':' + v] = {on, props, matrix, sig: matrix.elements.map(e => e.toFixed(5)).join()}
    })
  }
  for (const s of slots) for (let v = 0; v < choicesOf(s); v++) state(s, v) // builds the optional parts
  seen.clear(); state(-1, 0)
  for (const s of slots) for (let v = 0; v < choicesOf(s); v++) state(s, v)
  car.apply(from)
  const out = []
  for (const [obj, at] of seen) {
    const stock = at['-1:0']
    let copies = stock.on ? [{when: {}, state: stock}] : []
    for (const s of slots) {
      if (RECOLOUR.includes(s)) continue
      const kinds = new Map()
      for (let v = 0; v < choicesOf(s); v++) {
        const q = at[s + ':' + v], key = q.on ? q.sig + JSON.stringify(q.props) : 'off'
        if (!kinds.has(key)) kinds.set(key, {q, list: []})
        kinds.get(key).list.push(v)
      }
      if (kinds.size < 2) continue
      const next = stock.on ? [] : copies
      for (const {q, list} of kinds.values()) {
        if (!q.on) continue
        if (stock.on) for (const c of copies) next.push({when: {...c.when, [s]: list}, state: list.includes(0) ? c.state : q})
        else next.push({when: {[s]: list}, state: q})
      }
      copies = next
    }
    const tint = {}
    for (const s of slots.filter(s => RECOLOUR.includes(s))) {
      const list = Array.from({length: choicesOf(s)}, (_, v) => look(at[s + ':' + v].props))
      if (list.some(l => l.join() !== list[0].join())) tint[s] = list
    }
    for (const c of copies) out.push({obj, when: c.when, props: c.state.props, matrix: c.state.matrix, tint})
  }
  return out
}

function flatten(list, shape = true) {
  const sections = new Map(), n = new T.Matrix3(), m = new T.Matrix4(), one = new T.Matrix4(), v = new T.Vector3(), w = new T.Vector3(), q = new T.Vector3()
  for (const {obj, when, props, matrix, tint} of list) {
    // three.js refreshes this only while rendering; without it the millimetre-scale figure shrinks twice.
    if (obj.isSkinnedMesh) { obj.bindMatrixInverse.copy(obj.matrixWorld).invert(); obj.skeleton.update() }
    const key = JSON.stringify([props, when, tint], (k, x) => typeof x === 'number' ? +x.toFixed(3) : x)
    if (!sections.has(key)) sections.set(key, {...props, when, tint, pos: [], nrm: [], uv: [], col: [], idx: []})
    const s = sections.get(key), g = obj.geometry
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color
    for (let inst = 0; inst < (obj.isInstancedMesh ? obj.count : 1); inst++) {
      m.copy(matrix)
      if (obj.isInstancedMesh) { obj.getMatrixAt(inst, one); m.multiply(one) }
      n.getNormalMatrix(m)
      const base = s.pos.length / 3, flip = m.determinant() < 0
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i)
        if (N) w.fromBufferAttribute(N, i); else w.set(0, 1, 0)
        if (obj.isSkinnedMesh) { q.copy(v).add(w); obj.applyBoneTransform(i, v); obj.applyBoneTransform(i, q); w.copy(q).sub(v) }
        v.applyMatrix4(m); w.applyMatrix3(n).normalize()
        s.pos.push(v.x, v.y, v.z); s.nrm.push(w.x, w.y, w.z)
        if (props.image >= 0 || props.kind === 'mirror' || props.kind === 'plate') s.uv.push(U ? U.getX(i) : 0, U ? 1 - U.getY(i) : 0)
        if (props.vertexColors) s.col.push(C ? C.getX(i) : 1, C ? C.getY(i) : 1, C ? C.getZ(i) : 1)
      }
      if (!shape) continue
      const count = g.index ? g.index.count : P.count, at = i => base + (g.index ? g.index.getX(i) : i)
      for (let i = 0; i + 2 < count; i += 3) flip ? s.idx.push(at(i), at(i + 2), at(i + 1)) : s.idx.push(at(i), at(i + 1), at(i + 2))
    }
  }
  return [...sections.values()].filter(s => s.pos.length)
}
// What is visible right now, with nothing optional.
function asIs(top, skip = []) {
  top.updateWorldMatrix(true, true)
  const inverse = top.matrixWorld.clone().invert(), list = []
  top.traverse(obj => {
    if (!obj.isMesh || !visibleWithin(obj, top)) return
    for (let o = obj; o && o !== top; o = o.parent) if (skip.includes(o)) return
    const props = describe(obj, null)
    if (props) list.push({obj, when: {}, tint: {}, props, matrix: new T.Matrix4().multiplyMatrices(inverse, obj.matrixWorld)})
  })
  return list
}
const pack = list => list.map(s => ({
  ...s, pos: b64(new Float32Array(s.pos)), nrm: b64(new Float32Array(s.nrm)), idx: b64(new Uint32Array(s.idx)),
  uv: s.uv.length ? b64(new Float32Array(s.uv)) : '', col: s.col.length ? b64(new Float32Array(s.col)) : ''
}))
const place = (o, top) => { o.updateWorldMatrix(true, false); return top.matrixWorld.clone().invert().multiply(o.matrixWorld).elements.slice() }

// The driver, in every outfit: skinned pieces with the choices that show them and a role that takes a colour.
const LOOKS = {mood: 3, beard: 5, hair: 13, hat: 3, glasses: 5, top: 4, trousers: 6, shoes: 6}
window.exportPeople = async () => {
  const plain = {skin: 0, eyes: 0, hairTint: 0, jacket: 0, accent: 0, gloves: 0, trousers: 0, shoes: 0, top: 0, hair: 0, beard: 0, hat: 0, glasses: 0, mood: 0}
  const man = makeDriver(), seen = new Map(), ids = new Map(), id = o => { if (!ids.has(o)) ids.set(o, ids.size); return ids.get(o) }
  const wear = look => {
    outfit.raw = []; man.apply({...plain, ...look})
    const now = new Map()
    for (const r of outfit.raw) now.set(id(r.o) + '|' + outfit.roles.get(r.m), r)
    for (const [k, r] of now) if (!seen.has(k)) seen.set(k, r)
    outfit.raw = null; return now
  }
  const base = wear({}), at = {}
  for (const f in LOOKS) at[f] = Array.from({length: LOOKS[f]}, (_, v) => v ? wear({[f]: v}) : base)
  const sig = r => { let h = 0; for (const n of ['position', 'color']) { const a = r.g.attributes[n]?.array; if (a) for (let i = 0; i < a.length; i += 7) h = (h * 31 + Math.round(a[i] * 1000)) | 0 } return h }
  const out = [], emit = (r, when) => {
    const g = r.g, scale = a => { const o = new Float32Array(a.length); for (let i = 0; i < o.length; i++) o[i] = a[i] * .001; return o }
    const n = g.attributes.position.count, bone = new Uint8Array(n * 2), weight = new Uint8Array(n), si = g.attributes.skinIndex, sw = g.attributes.skinWeight
    for (let i = 0; i < n; i++) { bone[i * 2] = si.getX(i); bone[i * 2 + 1] = si.getY(i); weight[i] = Math.round(sw.getY(i) * 255) }
    const c = r.m.color, grain = String(r.m.customProgramCacheKey?.() ?? '')
    out.push({role: outfit.roles.get(r.m) || '', part: r.kind, grain: grain.startsWith('figure-') ? grain.slice(7) : '', opacity: r.m.transparent ? r.m.opacity : 1, color: [c.r, c.g, c.b], metal: r.m.metalness, rough: r.m.roughness, when,
      pos: b64(scale(g.attributes.position.array)), nrm: b64(new Float32Array(g.attributes.normal.array)), idx: b64(new Uint32Array(g.index.array)), col: r.m.vertexColors ? b64(new Float32Array(g.attributes.color.array)) : '', uv: '', bone: b64(bone), weight: b64(weight)})
  }
  const all = v => Array.from({length: v}, (_, i) => i)
  for (const k of [...seen.keys()]) {
    const shown = f => all(LOOKS[f]).filter(v => at[f][v].has(k))
    if (base.has(k)) {
      const when = {}
      for (const f in LOOKS) { const l = shown(f); if (l.length < LOOKS[f]) when[f] = l }
      // The face changes shape with the mood and shade with a beard.
      const changes = f => !when[f] && new Set(all(LOOKS[f]).map(v => sig(at[f][v].get(k)))).size > 1
      const moods = changes('mood') ? all(LOOKS.mood) : [-1], beards = changes('beard') ? all(LOOKS.beard) : [-1]
      for (const m of moods) for (const b of beards) {
        const now = m < 0 && b < 0 ? base : wear({...(m < 0 ? {} : {mood: m}), ...(b < 0 ? {} : {beard: b})})
        emit(now.get(k), {...when, ...(m < 0 ? {} : {mood: [m]}), ...(b < 0 ? {} : {beard: [b]})})
      }
      continue
    }
    for (const f in LOOKS) {
      const l = shown(f); if (!l.length) continue
      const when = {[f]: l}, first = at[f][l[0]].get(k)
      for (const o in LOOKS) if (o !== f) { const ok = all(LOOKS[o]).filter(v => (v ? wear({[f]: l[0], [o]: v}) : at[f][l[0]]).has(k)); if (ok.length < LOOKS[o]) when[o] = ok }
      emit(first, when)
    }
  }
  return {bones: [...human.bones, 'gripL', 'gripR'], joints: human.joints, pieces: out}
}

window.exportCar = async style => {
  // Cars seat a driver as they are built, so one has to be dressed first.
  if (!outfit.parts?.length) makeDriver().apply({skin: 0, eyes: 0, hairTint: 0, jacket: 0, accent: 0, gloves: 0, trousers: 0, shoes: 0, top: 0, hair: 0, beard: 0, hat: 0, glasses: 0, mood: 0})
  images = []; imageIds = new Map()
  await new Promise(r => setTimeout(r, 200)) // the mesh simplifier loads in the background
  const scene = new T.Scene(), car = vehicle(scene, style), p = {...start(0), vehicle: style, x: 0, y: 0, z: 0, a: 0, slope: 0, showroom: true}
  car.apply(clean())
  const root = car.root, shell = root.children[0], [outside, cab] = shell.children
  car.update(p, false, 0, 0, 0, .016, 0)
  outside.visible = cab.visible = true
  const tyres = root.children.filter(c => c !== shell && c.isGroup && c.visible && Math.abs(c.position.x) > .5 && c.position.y > .2 && c.position.y < .6)
  const wheels = tyres.map(w => ({x: w.position.x, y: w.position.y, z: w.position.z}))
  // Door mirrors are seen from the driver's seat too, so they are kept apart from the body.
  // The seated driver is a separate jointed figure; the outer steering wheel turns; the bonnet opens.
  const seated = outside.userData.seated, inner = seated.parent
  const outerRim = inner.children.find(c => c.isGroup && Math.abs(c.rotation.x - .36) < 1e-6).children[0]
  car.inspect(1, 0, 0, 0, 0, 'full')
  const lid = outside.children.find(c => c.isGroup && (Math.abs(c.rotation.x + 1.155) < 1e-3 || Math.abs(c.rotation.x + 2.35) < 1e-3)), open = lid.rotation.x
  const lining = lid.children.at(-1), well = outside.children.at(-1)
  car.inspect(0, 0, 0, 0, 0, 'full'); lid.rotation.x = 0
  // Door mirrors are seen from the driver's seat too, so they are kept apart from the body.
  const parts = {body: pack(flatten(survey(car, outside, OUTSIDE, {base: shell, skip: [seated, outerRim, lid, well]}))), mirrors: pack(flatten(survey(car, shell, OUTSIDE, {skip: [outside, cab]})))}
  parts.lid = pack(flatten(survey(car, lid, OUTSIDE, {skip: [lining]})))
  outerRim.rotation.z = 0
  parts.rimOut = pack(flatten(asIs(outerRim)))
  const spots = {lid: place(lid, shell), rimOut: place(outerRim, shell), well: place(well, shell)}
  // Each wheel on its own: the rear pair can be wider than the front. Its scale belongs to the shape.
  tyres.forEach((w, i) => {
    const at = w.position.clone(); w.position.set(0, 0, 0); w.rotation.set(0, 0, 0)
    parts['wheel' + i] = pack(flatten(survey(car, w, [0, 1, 9, 10], {base: root}))); w.position.copy(at)
  })
  const box = new T.Box3().setFromObject(outside)

  // The cockpit: fixed parts, the steering rim, and the driver's arms at several steering angles.
  const calm = {...p, showroom: false}
  for (let i = 0; i < 3; i++) car.update(calm, true, 0, 0, 0, 1, 0)
  const man = cab.children.find(c => c.name === 'driver')
  const wheel = cab.children.find(c => c.isGroup && Math.abs(c.position.x + .36) < .01 && Math.abs(c.position.z - .259) < .01), rim = wheel.children[0]
  let gauges = null; const needles = []
  cab.traverse(o => { if (o.isMesh && o.material.isMeshBasicMaterial && o.material.color.getHex() === 0xff6525) { needles.push(o); gauges = o.parent } })
  const turn = rim.rotation.z; rim.rotation.z = 0
  // The gear lever, the handbrake and the three pedals move.
  const stick = car.lever, brake = cab.children.find(c => c.name === 'handbrake')
  const pedals = [-.199, -.376, -.57].map(x => cab.children.find(c => c.isGroup && Math.abs(c.position.x - x) < 1e-6 && Math.abs(c.position.y - .603) < 1e-6))
  const loose = {stick, handbrake: brake, pedal0: pedals[0], pedal1: pedals[1], pedal2: pedals[2]}
  for (const [name, o] of Object.entries(loose)) { o.rotation.set(0, 0, 0); parts[name] = pack(flatten(asIs(o))); spots[name] = place(o, cab) }
  // The seats on their own, for the upholstery view in the garage.
  const seats = cab.children.filter(c => c.name === 'seatBase' || c.isGroup && Math.abs(c.rotation.x + .142) < .001 && Math.abs(Math.abs(c.position.x) - .407) < .001)
  dashTrim(style,cab,parts,spots,g=>pack(flatten(asIs(g))),place,rim)
  parts.cabin = pack(flatten(survey(car, cab, INSIDE, {skip: [man, rim, gauges, ...seats, ...Object.values(loose)]})))
  parts.seats = pack(flatten(survey(car, cab, INSIDE, {skip: cab.children.filter(c => !seats.includes(c))})))
  parts.rim = pack(flatten(asIs(rim))); const rimAt = place(rim, cab)
  parts.gauges = pack(flatten(asIs(gauges, needles)))
  parts.needle = pack(flatten(asIs(needles[0])))
  rim.rotation.z = turn
  const needleAt = needles.map(o => { const r = o.rotation.z; o.rotation.z = 0; const m = place(o, cab); o.rotation.z = r; return m }), gaugesAt = place(gauges, cab)
  // What shows when a car is opened up in the garage: the engine bay, the gearbox on its stand, the springs.
  const carImages = images; images = []; imageIds = new Map() // these parts keep their own labels
  const works = {}, stage = spec => { car.apply(spec); car.inspect(1, 1, 1, 0, 0, 'engine') }
  stage(clean())
  const loners = root.children.filter(c => c.isGroup && c !== shell && !tyres.includes(c))
  const stand = loners.find(c => Math.abs(c.position.z - .475) < 1e-6 && Math.abs(c.position.x - 1.99) < 1e-6)
  const struts = loners.filter(c => c !== stand && Math.abs(Math.abs(c.position.x) - 1.092) < .01)
  parts.lining = pack(flatten(asIs(lining)))
  const own = [], rotors = []
  const steps = (holder, slot, count, first) => {
    const list = []
    for (let v = 0; v < count; v++) {
      const spec = clean(), old = new Set(holder.children); spec[slot] = v; stage(spec)
      const g = v ? holder.children.find(c => c.isGroup && !old.has(c)) : first
      own.push(g)
      // The turbo's compressor wheel turns on its own.
      const spin = []; g.traverse(o => { if (o.isGroup && Math.abs(o.rotation.x + .73) < 1e-6 && Math.abs(o.position.y - .049) < 1e-6) spin.push(o) })
      if (spin.length) { rotors.push({when: v, at: spin.map(o => place(o, holder))}); works.rotor ??= pack(flatten(asIs(spin[0]))) }
      const base = g.position.toArray()
      if (slot === 7) g.rotation.set(0, 0, 0)
      list.push(...flatten(asIs(g, spin)).map(s => ({...s, when: {[slot]: [v]}})))
      if (v === 0) spots['w' + slot] = base
    }
    stage(clean()); return pack(list)
  }
  const groups = well.children.filter(c => c.isGroup)
  works.motor = steps(well, 5, 4, groups[0]); works.blower = steps(well, 6, 3, groups[1])
  works.gearbox = steps(stand, 7, 4, stand.children.find(c => c.isGroup))
  works.well = pack(flatten(asIs(well, own))); works.stand = pack(flatten(asIs(stand, own)))
  const springs = [0x8596a8, 0xf22a31, 0x43b7ff, 0xffac32].map(c => { const q = new T.Color(c); return [q.r, q.g, q.b, 0, 0, 0, .32, .33] })
  struts[0].scale.set(1, 1, 1)
  const coil = flatten(asIs(struts[0])), widest = Math.max(...coil.map(s => s.pos.length))
  works.strut = pack(coil.map(s => s.pos.length === widest ? {...s, tint: {8: springs}} : s))
  car.apply(clean()); car.inspect(0, 0, 0, 0, 0, 'full')
  const seat = cabinOf(style), worksImages = images; images = carImages
  const dials = {}
  for (const manual of [false, true]) for (let gear = -1; gear <= 6; gear++) {
    if (manual && gear > 5) continue
    car.update({...calm, manual, gear}, true, 0, 0, 0, .016, 0)
    dials[gear < 0 ? 'N' : gear === 0 ? 'R' : (manual ? 'M' : 'D') + gear] = instruments(style,gauges.material.map.image).toDataURL('image/png').split(',')[1]
  }
  return {style, wheels, cabinOffset: cab.position.toArray(), rimAt, needleAt, gaugesAt, bounds: [...box.min.toArray(), ...box.max.toArray()], parts, images, dials, spots, works, worksImages, rotors, open,
    seat: {hip: seat.hip, lean: seat.lean, wheel: seat.wheel, low: seat.low}, cabWheel: wheel.position.toArray()}
}

// Everything about the cars that is not a shape: names, prices, handling, garage rows and cameras.
window.exportFleet = () => {
  const sizes = {skynix: [.925, 2.18], sedan: [.89, 1.98], suv: [1.02, 2.19], hatch: [.89, 1.69]} // drive.mjs
  const cars = Object.keys(models).filter(id => id !== 'bike').map(id => {
    const c = fleet[id], electric = c?.voice === 'electric', labels = namesOf(id)
    if (electric) labels[6] = ['Factory', 'Single inverter', 'Dual inverter']
    return {
      id, name: models[id], colour: factory[id], price: prices[id] || 0, ratings: ratings(id), size: c?.size || sizes[id] || sizes.sedan,
      pull: c?.pull || 0, turn: c?.turn || 0, hold: c?.hold || 0, stop: c?.stop || 0, max: c?.max || 0, wheel: wheelOf(id), lift: liftOf(id),
      voice: c?.voice || id, pitch: c?.pitch || 1, plate: id === 'skynix' ? 'MH 07 0034' : id === 'e30' ? 'MH 07 1181' : id === 'taxi' ? 'MH 01 5500' : 'MH 07 2103',
      labels, titles: {...(electric ? {5: 'Motor', 6: 'Power boost'} : {}), ...TITLES[id]}, hidden: electric ? [15] : [],
      shots: Object.fromEntries(['full', ...new Set(focus)].map(n => [n, shot(n, id)]))
    }
  })
  const cost = fields.map((f, i) => Array.from({length: options[f]?.length || 0}, (_, v) => { const s = clean(); s[i] = v; return wallet.quote('export', s, clean()) }))
  cost[4]=[0,0,0,0,0]
  return {cars, fields, titles, options: fields.map(f => f==='ornament'?['Spring duck','None','Lucky cat','Little racer','Cactus']:options[f] || []), cost, colors, seatColors, lampColors, focus,
    tabs: tabs.map(([name, title, rows, help]) => ({name, title, rows, help})), details: fields.map((_, i) => details[i] || '')}
}
