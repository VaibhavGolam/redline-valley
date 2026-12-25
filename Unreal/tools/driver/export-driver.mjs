// Packs the driver for the game: the clothes, hands and heads made by build.py, plus hair, brows, beards, hats and
// glasses fitted to those heads. Writes Content/Data/Cars/people.rvc ('RVC2', see export-vehicles.mjs).
// Run from the Gamedev folder: node Unreal/tools/driver/export-driver.mjs <build.py's out folder> [-preview]
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {barber, ramp} from './hair.mjs'
const {PI, sin, cos, abs, min, max, hypot, sign, round} = Math
const from = process.argv[2], preview = process.argv.includes('-preview'), out = path.join(process.cwd(), 'Unreal/RedlineValley/Content/Data/Cars/people.rvc')

class Pack {
  blobs = []; at = 0; seen = new Map()
  put(b) {
    b = Buffer.from(b.buffer, b.byteOffset, b.byteLength); const id = createHash('sha1').update(b).digest('hex'); if (this.seen.has(id)) return this.seen.get(id)
    const r = [this.at, b.length], pad = (4 - b.length % 4) % 4; this.blobs.push(b, Buffer.alloc(pad)); this.at += b.length + pad; this.seen.set(id, r); return r
  }
  write(file, head) {
    head = Buffer.from(JSON.stringify(head)); head = Buffer.concat([head, Buffer.alloc((4 - head.length % 4) % 4, 32)]); const size = Buffer.alloc(4); size.writeInt32LE(head.length)
    fs.writeFileSync(file, Buffer.concat([Buffer.from('RVC2'), size, head, ...this.blobs])); return fs.statSync(file).size
  }
}
const pk = new Pack()
function shape(pos, nrm) {
  const n = pos.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { lo[j] = min(lo[j], pos[i * 3 + j]); hi[j] = max(hi[j], pos[i * 3 + j]) }
  const size = hi.map((h, j) => max(1e-6, h - lo[j])), P = new Uint16Array(n * 3), N = new Int16Array(n * 2)
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 3; j++) P[i * 3 + j] = round((pos[i * 3 + j] - lo[j]) / size[j] * 65535)
    let x = nrm[i * 3], y = nrm[i * 3 + 1]; const z = nrm[i * 3 + 2], l = abs(x) + abs(y) + abs(z) || 1; x /= l; y /= l
    if (z < 0) { const a = (1 - abs(y)) * (x < 0 ? -1 : 1), b = (1 - abs(x)) * (y < 0 ? -1 : 1); x = a; y = b }
    N[i * 2] = round(x * 32767); N[i * 2 + 1] = round(y * 32767)
  }
  return {lo, size, pos: pk.put(P), nrm: pk.put(N)}
}
const B8 = (a, k = 200) => Uint8Array.from(a, v => max(0, min(255, round(v * k))))
const pieces = [], joints = {}, grips = {}, eyes = {}, marks = {}, tally = {}
/** An ordinary piece. pos, nrm in metres. col: three per point, 1 = as it is. masks: six bytes per point. */
function put(p, pos, nrm, idx, {bone, weight, col, uv, masks} = {}) {
  const wide = pos.length / 3 > 65535, q = {role: p.role, part: p.part, grain: p.grain || '', when: p.when, metal: p.metal || 0, rough: p.rough ?? .7, opacity: p.opacity ?? 1, color: p.color || [1, 1, 1], ...shape(pos, nrm), wide, idx: pk.put(wide ? Uint32Array.from(idx) : Uint16Array.from(idx))}
  if (bone) { q.bone = pk.put(bone); q.weight = pk.put(weight) }
  if (col) q.shade = pk.put(B8(col, 200)); if (uv) q.uv = pk.put(Int16Array.from(uv, v => max(-32767, min(32767, round(v * 8192))))); if (masks) q.masks = pk.put(masks)
  pieces.push(q)
  const k = p.part + ' ' + p.role; tally[k] = (tally[k] || 0) + pos.length / 3
}

for (const [g, G] of ['M', 'F'].entries()) {
  const files = fs.readdirSync(from).filter(f => f.startsWith(G + '_') && f.endsWith('.json')); if (!files.length) throw new Error('no ' + G + '_*.json in ' + from)
  let lines, heads = []; const raw = [], shown = []
  for (const f of files) {
    const J = JSON.parse(fs.readFileSync(path.join(from, f))), B = fs.readFileSync(path.join(from, f.replace('.json', '.bin'))), get = (r, T) => { if (!r) return; const b = B.subarray(r[0], r[0] + r[1]); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }
    joints[G] = J.joints; if (f.includes('_hands')) grips[G] = J.grip
    J.pieces.forEach((p, i) => { const q = {...p, pos: get(p.pos, Float32Array), nrm: get(p.nrm, Float32Array), idx: get(p.idx, Uint32Array), bone: get(p.bone, Uint8Array), weight: get(p.weight, Uint8Array), col: get(p.col, Float32Array), uv: get(p.uv, Float32Array)}; if (Object.keys(J.lines).length) { lines = J.lines; for (let k = 0; k < 4; k++) if (J.lines['head' + k] === i) heads[k] = q } if (p.part !== 'source') raw.push(q) })
  }
  eyes[G] = [0, 1].map(s => lines.eye0[s])
  // Head space: millimetres, x left, y up, z forward, eyes at y -4.6, z 69.9.
  const e = lines.eye0, dy = (e[0][1] + e[1][1]) * 500 + 4.6, dz = (e[0][2] + e[1][2]) * 500 - 69.9, K = g ? .925 : 1   // a woman's face is a little smaller
  const local = a => { const r = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) { r[i] = a[i] * 1000; r[i + 1] = a[i + 1] * 1000 - dy; r[i + 2] = a[i + 2] * 1000 - dz } return r }
  const world = a => { const r = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) { r[i] = a[i] / 1000; r[i + 1] = (a[i + 1] + dy) / 1000; r[i + 2] = (a[i + 2] + dz) / 1000 } return r }
  const H = heads.map(h => ({pos: local(h.pos), nrm: h.nrm, idx: h.idx})), cut = H.map(h => barber(h, !!g)), top = H[0].pos.reduce((m, v, i) => i % 3 === 1 ? max(m, v) : m, 0)
  const extra = (p, m) => { if (!p.when.gender) p.when = {gender: [g], ...p.when}; put(p, world(m.pos), m.nrm, m.idx, {col: m.col}); if (preview) shown.push([p, m]) }
  /** Hair: only the middle line of each lock is kept; the game makes the ribbon. */
  const strands = (p, m) => {
    const pos = [], nrm = [], wide = [], locks = []; let run = 0, last = -1
    const n = m.pos.length / 9
    for (let i = 0; i < n; i++) {
      const id = round((m.uv[i * 6 + 2]) / 4), t = m.uv[i * 6 + 3], P = k => [m.pos[i * 9 + k * 3], m.pos[i * 9 + k * 3 + 1], m.pos[i * 9 + k * 3 + 2]], a = P(0), b = P(1), c = P(2), mid = a.map((v, k) => (v + c[k]) / 2), half = hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) / 2
      if (t === 0) { if (run) locks[locks.length - 4] = run; run = 0; const rise = hypot(b[0] - mid[0], b[1] - mid[1], b[2] - mid[2]) / max(.01, half); locks.push(0, round(min(1.4, m.col[i * 9] / .45) * 180), round(min(1.2, rise) * 200), id) }
      run++; pos.push(...mid); const l = hypot(m.nrm[i * 9 + 3], m.nrm[i * 9 + 4], m.nrm[i * 9 + 5]) || 1; nrm.push(m.nrm[i * 9 + 3] / l, m.nrm[i * 9 + 4] / l, m.nrm[i * 9 + 5] / l); wide.push(min(255, round(half * 25)))
    }
    if (run) locks[locks.length - 4] = run
    if (!pos.length) return
    pieces.push({role: 'hair', part: 'head', grain: 'strand', when: {gender: [g], ...p.when}, metal: 0, rough: .45, opacity: 1, color: [1, 1, 1], ...shape(world(pos), nrm), wide: false, idx: [0, 0], half: pk.put(Uint8Array.from(wide)), locks: pk.put(Uint8Array.from(locks))})
    tally['strand points'] = (tally['strand points'] || 0) + wide.length; if (preview) shown.push([{...p, role: 'hair', color: [.05, .03, .02], rough: .5}, m])
  }

  // ---- where a face has hair: the shade of the scalp, and of each beard
  const chin = -136, lips = (x, y) => 1 - hypot(abs(x) / 35, (y + 81) / 13.5), face = f => (x, y, z) => f(x / K, (y + 4.6) / K - 4.6, z)
  const tache = (x, y, z) => min(31 - abs(x), y + 71 + .18 * abs(x), -53 - y, z - 30), jaw = (x, y, z, a, b) => min(a + b * abs(x) ** 2 - y, z + 18 - .1 * y, y + 134, -lips(x, y) * 30, 78 - abs(x) + (y < -40 ? 9 : 0))
  const growth = [null, tache, (x, y, z) => max(tache(x, y, z), jaw(x, y, z, -88, .0062)), (x, y, z) => min(-89 - y, 25 - abs(x), z - 20, y + 131, -lips(x, y) * 30), (x, y, z) => max(tache(x, y, z), jaw(x, y, z, -82, .0088), min(10 - y, z + 12, abs(x) - 66, 34 - z, y + 90))]
  const thick = g ? 2.3 : 3.9, midway = g ? 19.5 : 18.5, x0 = 9.5, x1 = g ? 49 : 52, line = u => midway + (g ? 4.6 : 2.6) * sin(PI * min(1, u * 1.02) ** 1.25) - 5.5 * max(0, u - .62) ** 1.4 * 2
  const browAt = (x, y) => { const u = (abs(x) / K - x0) / (x1 - x0); return u < 0 || u > 1 ? -9 : thick * (.55 + .6 * sin(PI * min(1, u * 1.25 + .16)) ** .7) * (1 - .55 * u) * 1.25 - abs((y + 4.6) / K - line(u)) }
  for (const p of raw) {
    // Every top reaches below the waistband: what is hidden there can only poke through.
    if (p.when.trousers && !p.when.trousers.includes(6) && p.part === 'body') { const y = joints[G].hips[1] + .035, I = []; for (let i = 0; i < p.idx.length; i += 3) if ([0, 1, 2].some(k => p.pos[p.idx[i + k] * 3 + 1] < y)) I.push(p.idx[i], p.idx[i + 1], p.idx[i + 2]); if (!I.length) continue; const used = new Map(), at = []; const idx = I.map(i => { if (!used.has(i)) { used.set(i, used.size); at.push(i) } return used.get(i) }); const pick = (a, n) => a && a.constructor.from(at.flatMap(i => Array.from(a.slice(i * n, i * n + n)))); p.pos = pick(p.pos, 3); p.nrm = pick(p.nrm, 3); p.col = pick(p.col, 3); p.uv = pick(p.uv, 2); p.weight = pick(p.weight, p.weight ? p.weight.length / (p.bone.length / 2) : 1); p.bone = pick(p.bone, 2); p.idx = Uint32Array.from(idx) }
    let masks
    if (p.part === 'head' && p.grain === 'face') {
      const k = p.when.face[0], P = local(p.pos), n = P.length / 3; masks = new Uint8Array(n * 6)
      for (let i = 0; i < n; i++) {
        const [x, y, z] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], ear = abs(x) > 79 * K && y < 10
        masks[i * 6] = ear ? 0 : 255 * ramp(-7, 9, y - cut[k].hairline(x, z))
        masks[i * 6 + 5] = z > 40 ? 255 * ramp(-2.5, 1.5, browAt(x, y)) : 0
        if (!g) for (let b = 1; b < 5; b++) masks[i * 6 + b] = 255 * ramp(-5, 6, face(growth[b])(x, y, z))
      }
      // What lies behind its surroundings sees no light: the rims of the eyelids.
      const hollow = (inside, r, from, to, dark) => {
        const near = []; for (let i = 0; i < n; i++) if (inside(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])) near.push(i)
        const deep = near.map(i => { let above = -1e9, below = -1e9; for (const j of near) if (hypot(P[j * 3] - P[i * 3], P[j * 3 + 1] - P[i * 3 + 1]) < r) { if (P[j * 3 + 1] >= P[i * 3 + 1] - .3) above = max(above, P[j * 3 + 2]); if (P[j * 3 + 1] <= P[i * 3 + 1] + .3) below = max(below, P[j * 3 + 2]) } return min(above, below) - P[i * 3 + 2] })
        near.forEach((i, q) => { const f = 1 - dark * ramp(from, to, deep[q]); for (let c = 0; c < 3; c++) p.col[i * 3 + c] *= f })
      }
      hollow((x, y, z) => abs(abs(x) - 32 * K) < 19 * K && y > -20 * K && y < 10 * K && z > 40, 3, 1.2, 3.5, .6)
      // Where the lips meet, for the expressions.
      let best = 1e9; for (let i = 0; i < n; i++) { const d = (p.uv[i * 2] - .4125) ** 2 + (p.uv[i * 2 + 1] - .42) ** 2; if (d < best) { best = d; marks[G + k] = [abs(p.pos[i * 3]), p.pos[i * 3 + 1], p.pos[i * 3 + 2]] } }
    }
    put(p, p.pos, p.nrm, p.idx, p.part === 'head' && p.grain !== 'face' ? {uv: p.uv, col: p.col} : {...p, masks})
  }

  // ---- hair
  const names = cut[0].names, low = 35
  for (let i = 0; i < names; i++) {
    strands({when: {hair: [i], hat: [0]}}, cut[0].style(i)); for (const b of cut[0].band(i)) extra({role: 'stripe', part: 'head', grain: 'knit', when: {hair: [i], hat: [0]}}, b)
    if (cut[0].shows.includes(i) && i !== 6 && i !== 20) strands({when: {hair: [i], hat: [1, 2, 3]}}, cut[0].style(i, low))
  }
  strands({when: {hair: [6, 2, 17, 20], hat: [1, 2, 3]}}, cut[0].low(low)); strands({when: {hair: [0, 1, 4, 7, 8, 12, 19, 21], hat: [1, 2]}}, cut[0].under(low))
  // Brows: short hairs along the ridge.
  for (let k = 0; k < 4; k++) {
    const at = browAt
    strands({when: {face: [k]}}, cut[k].fuzz((x, y, z) => z > 40 && at(x, y) > -2.2, {length: g ? 7 : 8.5, width: g ? .42 : .55, lift: .55, limit: g ? 620 : 760, shade: .9, tip: .25, keep: q => at(q[0], q[1]) > 0, flow: q => { const u = (abs(q[0]) / K - x0) / (x1 - x0), s = sign(q[0]); return [s * (.35 + 1.0 * u), .95 - 1.5 * u + ((q[1] + 4.6) / K > line(u) ? -.35 : .25), -.35 * u] }}))
    if (!g) for (let b = 1; b < 5; b++) { const f = face(growth[b]); strands({when: {face: [k], beard: [b]}}, cut[k].fuzz((x, y, z) => f(x, y, z) > -3, {length: [0, 9, 7, 12, 14][b], width: [0, .8, .8, .9, 1.1][b], lift: [0, .35, .35, .45, .42][b], limit: [0, 700, 2300, 800, 3000][b], shade: .85, keep: q => f(...q) > 1.2, flow: q => [q[0] * (q[1] > -72 ? .03 : .008), -1, .3]})) }
  }

  // ---- hats: shells that follow the skull
  const {reach, cy, cz} = cut[0]
  /** A shell round the head: rows of [height at front, side, back, how far off the skull]; closed at the top. */
  const shell = (rows, {n = 72, peak = 0, dents = 0, inside = 0} = {}) => {
    const pos = [], idx = []
    rows.forEach(([f, s, b, off], j) => {
      for (let i = 0; i < n; i++) {
        const a = i / n * 2 * PI, c = cos(a), t = c > 0 ? c * c : 0, u = c < 0 ? c * c : 0, y = f * t + b * u + s * (1 - t - u)
        // Along the ray that leaves the middle at this height.
        let r = 95; for (let k = 0; k < 7; k++) { const l = hypot(r, y - cy); r = max(.5, Math.sqrt(max(0, (reach(sin(a) * r, y - cy, c * r) + off) ** 2 - (y - cy) ** 2))) * .7 + r * .3 }
        if (peak && j === rows.length - 1) r = .01
        r += dents * sin(a * 40) * (j > 0 ? 1 : 0); pos.push(sin(a) * r, y, cz + c * r)
      }
      if (j) for (let i = 0; i < n; i++) { const p = (j - 1) * n + i, q = (j - 1) * n + (i + 1) % n; idx.push(p, q, q + n, p, q + n, p + n) }
    })
    return even({pos, idx, n, rows: rows.length}, inside)
  }
  function even(m, inside, smooth = 3) {
    // Evened out along the rings, so the skull's lumps do not show; then normals.
    const {pos, n, rows} = m
    if (n) for (let k = 0; k < smooth; k++) for (let j = 0; j < rows; j++) { const o = pos.slice(j * n * 3, (j + 1) * n * 3); for (let i = 0; i < n; i++) for (const a of [0, 2]) pos[(j * n + i) * 3 + a] = (o[i * 3 + a] * 2 + o[(i + 1) % n * 3 + a] + o[(i + n - 1) % n * 3 + a]) / 4 }
    const nrm = new Array(pos.length).fill(0), I = m.idx
    for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], u = [0, 1, 2].map(k => pos[b + k] - pos[a + k]), v = [0, 1, 2].map(k => pos[c + k] - pos[a + k]), w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [a, b, c]) for (let k = 0; k < 3; k++) nrm[q + k] += w[k] }
    for (let i = 0; i < nrm.length; i += 3) { const l = hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1; for (let k = 0; k < 3; k++) nrm[i + k] /= l }
    // Facing out.
    let s = 0; for (let i = 0; i < pos.length; i += 3) s += nrm[i] * pos[i] + nrm[i + 1] * (pos[i + 1] - cy) + nrm[i + 2] * (pos[i + 2] - cz)
    if (s < 0 !== !!inside) { for (let i = 0; i < nrm.length; i++) nrm[i] *= -1; for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]] }
    return {pos, nrm, idx: I}
  }
  const sheet = (rows, wrap = false) => { const pos = [], idx = [], n = rows[0].length; rows.forEach((r, j) => { r.forEach(p => pos.push(...p)); if (j) for (let i = 0; i < n - (wrap ? 0 : 1); i++) { const p = (j - 1) * n + i, q = (j - 1) * n + (i + 1) % n; idx.push(p, q, q + n, p, q + n, p + n) } }); return {pos, idx} }
  const both = m => { const k = m.pos.length / 3; return {pos: [...m.pos, ...m.pos.map((v, i) => i % 3 === 1 ? v - .6 : v)], nrm: [...m.nrm, ...m.nrm.map(v => -v)], idx: [...m.idx, ...Array.from({length: m.idx.length / 3}, (_, i) => [m.idx[i * 3 + 1] + k, m.idx[i * 3] + k, m.idx[i * 3 + 2] + k]).flat()], col: m.col} }
  const tube = (points, r, sides = 8, shut = false) => {
    const rows = points.map((p, i) => { const a = points[shut ? (i + points.length - 1) % points.length : max(0, i - 1)], b = points[shut ? (i + 1) % points.length : min(points.length - 1, i + 1)], d = b.map((v, k) => v - a[k]), l = hypot(...d) || 1, t = d.map(v => v / l), u0 = abs(t[1]) > .9 ? [0, 0, 1] : [0, 1, 0], s = [t[1] * u0[2] - t[2] * u0[1], t[2] * u0[0] - t[0] * u0[2], t[0] * u0[1] - t[1] * u0[0]], q = hypot(...s), S = s.map(v => v / q), U = [S[1] * t[2] - S[2] * t[1], S[2] * t[0] - S[0] * t[2], S[0] * t[1] - S[1] * t[0]], R = Array.isArray(r) ? r : [r, r]; return Array.from({length: sides}, (_, j) => { const w = j / sides * 2 * PI; return {p: p.map((v, k) => v + S[k] * cos(w) * R[0] + U[k] * sin(w) * R[1]), n: S.map((v, k) => v * cos(w) / R[0] + U[k] * sin(w) / R[1])} }) })
    if (shut) rows.push(rows[0]); const m = sheet(rows.map(r => r.map(v => v.p)), true), nrm = []; for (const r of rows) for (const {n} of r) { const l = hypot(...n) || 1; nrm.push(n[0] / l, n[1] / l, n[2] / l) }
    // Triangles that face the way of the normals.
    for (let i = 0; i < m.idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => m.idx[i + k] * 3), P = m.pos, u = [0, 1, 2].map(k => P[b + k] - P[a + k]), v = [0, 1, 2].map(k => P[c + k] - P[a + k]), w = (u[1] * v[2] - u[2] * v[1]) * nrm[a] + (u[2] * v[0] - u[0] * v[2]) * nrm[a + 1] + (u[0] * v[1] - u[1] * v[0]) * nrm[a + 2]; if (w < 0) [m.idx[i], m.idx[i + 1]] = [m.idx[i + 1], m.idx[i]] }
    return {pos: m.pos, nrm, idx: m.idx}
  }
  const hem = g ? -3 : 0, T = top
  // 1 Racing cap
  const capRows = [[44 + hem, 24, 2, 5.5], [50 + hem, 31, 9, 7.5], [62, 44, 24, 9.5], [76, 62, 46, 10], [90, 80, 68, 10.5], [T - 2, T - 7, T - 13, 10.5], [T + 6, T + 5, T + 3, 10.5], [T + 9.5, T + 9.5, T + 9.5, 10]]
  const crown = shell(capRows, {peak: 1}), seam = i => { const a = (i % 72) / 72 * 6; return min(1, .72 + 9 * abs(a - round(a)) * .4) }
  crown.col = Array.from({length: crown.pos.length / 3}, (_, i) => { const v = seam(i); return [v, v, v] }).flat(); extra({role: 'cap', part: 'head', grain: 'cloth', when: {hat: [1]}, rough: .8}, crown)
  extra({role: 'lining', part: 'head', grain: 'knit', when: {hat: [1]}, color: [.02, .022, .03], rough: .9}, shell([[45 + hem, 25, 3, 4.5], [60, 40, 20, 5]], {inside: 1}))
  {
    const rows = [], under = []; const edge = i => { const a = (i / 24 - .5) * 2.35, r = Math.sqrt(max(1, (reach(sin(a) * 90, 44 + hem - cy, cos(a) * 90) + 7) ** 2 - (44 + hem - cy) ** 2)); return [sin(a) * r, 44.5 + hem - 3 * (1 - cos(a)) * 6, cz + cos(a) * r, a] }
    for (const t of [0, .15, .35, .55, .75, .92, 1]) rows.push(Array.from({length: 25}, (_, i) => { const [x, y, z, a] = edge(i), out = 66 * cos(a * .8) ** .8 * t; return [x * (1 - .06 * t), y + 5 * (1 - t) * .5 - .0022 * x * x * t - 9 * t, z + out] }))
    const m = even(sheet(rows)); if (m.nrm[12 * 3 + 1] < 0) { m.nrm = m.nrm.map(v => -v); for (let i = 0; i < m.idx.length; i += 3) [m.idx[i], m.idx[i + 1]] = [m.idx[i + 1], m.idx[i]] }
    extra({role: 'cap', part: 'head', grain: 'cloth', when: {hat: [1]}, rough: .8}, m); const k = {pos: m.pos.map((v, i) => i % 3 === 1 ? v - 2.2 : v), nrm: m.nrm.map(v => -v), idx: m.idx.slice()}; for (let i = 0; i < k.idx.length; i += 3) [k.idx[i], k.idx[i + 1]] = [k.idx[i + 1], k.idx[i]]
    extra({role: 'lining', part: 'head', grain: 'cloth', when: {hat: [1]}, color: [.05, .05, .06], rough: .9}, k); extra({role: 'stripe', part: 'head', grain: 'cloth', when: {hat: [1]}, rough: .8}, tube(rows.at(-1).map(p => [p[0], p[1] - 1.1, p[2]]), [1.2, 1.7], 6))
    // A badge on the front.
    const badge = (x0, x1, y0, y1, lift, lean = 0) => { const at = (x, y) => { const l = hypot(x, y - cy); let r = 90; for (let q = 0; q < 6; q++) r = Math.sqrt(max(1, (reach(x, y - cy, r) + 10.4 + lift) ** 2 - l * l)); return [x, y, cz + r] }, n = 6, m = sheet(Array.from({length: 5}, (_, j) => Array.from({length: n + 1}, (_, i) => at(x0 + (x1 - x0) * i / n + lean * j / 4, y0 + (y1 - y0) * j / 4)))); return even(m) }
    extra({role: 'stripe', part: 'head', grain: 'cloth', when: {hat: [1]}, rough: .8}, badge(-19, 13, 68, 74, .7, 5)); extra({role: 'stripe', part: 'head', grain: 'cloth', when: {hat: [1]}, rough: .8}, badge(-15, 7, 60, 64.5, .7, 4))
    const knob = shell([[T + 9.2, T + 9.2, T + 9.2, 0]], {}), kn = []; for (let j = 0; j < 4; j++) kn.push(Array.from({length: 12}, (_, i) => { const a = i / 12 * 2 * PI, r = [6, 5.6, 3.6, .01][j]; return [sin(a) * r, T + [9, 10.5, 12, 12.4][j], cz + cos(a) * r] })); extra({role: 'cap', part: 'head', grain: 'cloth', when: {hat: [1]}, rough: .8}, even(sheet(kn, true)))
  }
  // 2 Beanie: ribbed, with a turned-up cuff
  const bn = shell([[56, 34, 12, 8], [70, 52, 34, 9.5], [84, 72, 58, 11], [T - 6, T - 12, T - 20, 13], [T + 9, T + 6, T, 14.5], [T + 17, T + 16, T + 13, 15], [T + 20, T + 20, T + 20, 14]], {n: 160, peak: 1, dents: .9}); extra({role: 'beanie', part: 'head', grain: 'knit', when: {hat: [2]}, rough: .92}, bn)
  extra({role: 'beanie', part: 'head', grain: 'knit', when: {hat: [2]}, rough: .92, color: [.82, .82, .82]}, shell([[32 + hem, 12, -12, 5], [31 + hem, 11, -13, 9], [36 + hem, 16, -8, 12], [48 + hem, 28, 5, 13], [58 + hem, 38, 16, 12.5], [62 + hem, 42, 20, 10.5], [60 + hem, 40, 18, 7.5]], {n: 160, dents: .8}))
  // 3 Racing helmet: shell, chin bar, dark visor, stripes
  {
    const c = [0, 4, 8], R = [g ? 113 : 119, g ? 127 : 131, g ? 137 : 143], N = 96, at = (a, el, off = 0) => { const s = cos(el), x = sin(a) * s, y = sin(el), z = cos(a) * s, k = (abs(x) ** 2.35 + abs(y) ** 2.35 + abs(z) ** 2.35) ** (-1 / 2.35), chinOut = el < -.1 && z > 0 ? 9 * ramp(.1, .8, -el) * z : 0; return [c[0] + x * k * (R[0] + off), c[1] + y * k * (R[1] + off), c[2] + z * k * (R[2] + off) + chinOut] }
    const EL = [-.98, -.86, -.72, -.58, -.44, -.30, -.17, -.02, .12, .25, .37, .5, .65, .8, .95, 1.1, 1.25, 1.4, 1.5707], hole = (i, j) => { const a = abs(((i + .5) / N * 2 * PI + PI) % (2 * PI) - PI); return a < 1.18 && j >= 6 && j < 10 }
    const pos = [], shellI = [], bandI = []
    for (const el of EL) for (let i = 0; i < N; i++) pos.push(...at(i / N * 2 * PI, el))
    for (let j = 0; j + 1 < EL.length; j++) for (let i = 0; i < N; i++) { if (hole(i, j)) continue; const p = j * N + i, q = j * N + (i + 1) % N, a = ((i + .5) / N * 2 * PI + PI) % (2 * PI) - PI, stripe = j >= 11 && (abs(abs(a) - .42) < .1 || abs(abs(a) - (PI - .42)) < .1) || j === 3 || j === 11 && abs(a) > 1.3; (stripe ? bandI : shellI).push(p, q, q + N, p, q + N, p + N) }
    const all = even({pos, idx: [...shellI, ...bandI], n: 0}), flip = all.idx[0] !== shellI[0]; for (const I of [shellI, bandI]) if (flip) for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]
    extra({role: 'cap', part: 'head', when: {hat: [3]}, rough: .16}, {pos: all.pos, nrm: all.nrm, idx: shellI}); extra({role: 'stripe', part: 'head', when: {hat: [3]}, rough: .16}, {pos: all.pos, nrm: all.nrm, idx: bandI})
    const inner = {pos: [], idx: []}; for (const el of EL) for (let i = 0; i < N; i++) inner.pos.push(...at(i / N * 2 * PI, el, -6)); inner.idx = [...shellI, ...bandI].slice(); for (let i = 0; i < inner.idx.length; i += 3) [inner.idx[i], inner.idx[i + 1]] = [inner.idx[i + 1], inner.idx[i]]; extra({role: 'lining', part: 'head', grain: 'knit', when: {hat: [3]}, color: [.02, .02, .023], rough: .95}, {pos: inner.pos, nrm: all.nrm.map(v => -v), idx: inner.idx})
    const V = (off, w, lo, hi) => sheet(Array.from({length: 13}, (_, j) => Array.from({length: 49}, (_, i) => { const u = i / 24 - 1, v = j / 6 - 1, k = (abs(u) ** 5 + abs(v) ** 5 + 1e-9) ** (-1 / 5) * max(abs(u), abs(v)); return at(u * k * w, (lo + hi) / 2 + v * k * (hi - lo) / 2, off) })))
    extra({role: 'visor', part: 'head', when: {hat: [3]}, rough: .05, metal: 0, opacity: .8, color: [.012, .014, .02]}, even(V(3.2, 1.32, -.215, .395)))
    const ring = []; for (let i = 0; i < 90; i++) { const w = i / 90 * 2 * PI, u = cos(w), v = sin(w), k = (abs(u) ** 5 + abs(v) ** 5) ** (-1 / 5); ring.push(at(u * k * 1.33, .09 + v * k * .31, 2)) } extra({role: 'black', part: 'head', when: {hat: [3]}, color: [.012, .012, .014], rough: .5}, tube(ring, [2.2, 2.2], 6, true))
    for (const s of [-1, 1]) { const p = at(s * 1.36, .1, 3), disc = []; for (const [r, o] of [[13, -3], [13, 2.4], [11, 4], [.01, 4]]) disc.push(Array.from({length: 22}, (_, i) => { const w = i / 22 * 2 * PI; return [p[0] + s * o, p[1] + sin(w) * r, p[2] + cos(w) * r] })); const m = even(sheet(disc, true)); extra({role: 'black', part: 'head', when: {hat: [3]}, color: [.03, .03, .034], rough: .35}, m) }
    for (const s of [-1, 1]) for (const [a, el] of [[.2, -.5], [.27, 1.0]]) { const P = Array.from({length: 7}, (_, i) => at(s * (a + (i / 6 - .5) * .17), el + .02 * s * 0, .8)); extra({role: 'black', part: 'head', when: {hat: [3]}, color: [.008, .008, .009], rough: .8}, tube(P, [3.4, 1.6], 8)) }
    const rim = Array.from({length: 72}, (_, i) => at(i / 72 * 2 * PI, EL[0], -2.5)); extra({role: 'black', part: 'head', when: {hat: [3]}, color: [.015, .015, .017], rough: .8}, tube(rim, [5, 4], 8, true))
  }

  // ---- glasses: at the eyes, down to the ears
  const S = K, eyeX = abs(e[0][0]) * 1000, side = y => { let w = 0; for (let i = 0; i < H[0].pos.length; i += 3) if (abs(H[0].pos[i + 1] - y) < 5 && H[0].pos[i + 2] > 5 && H[0].pos[i + 2] < 40) w = max(w, H[0].pos[i]); return w }, temple = side(4) + 2.5
  const nose = H[0].pos.reduce((m, v, i, P) => i % 3 === 2 && abs(P[i - 2]) < 5 && abs(P[i - 1] + 3) < 5 ? max(m, v) : m, 0), Z = nose + 3.5
  const specs = [null, ['shell', 27.5, 20.5, 3.2, .86, [.012, .013, .016]], ['silver', 24, 23, 2, .22, [.5, .52, .56]], ['gold', 24, 23, 2, .5, [.62, .4, .13]], ['shell', 33, 18, 4.2, .74, [.012, .013, .016]], ['gold', 28.5, 25, 2.3, .8, [.62, .4, .13]]]
  const lens = [null, [.012, .02, .035], [.6, .7, .75], [.35, .12, .03], [.5, .11, .02], [.05, .07, .05]], drop = [0, -1, -1, -1, -2, -4]
  for (let k = 1; k < specs.length; k++) {
    const [role, w, h, pw, dark, tone] = specs[k], met = role === 'shell' ? 0 : .9, r = role === 'shell' ? [2.1, 1.7] : [.95, .95], when = {glasses: [k]}
    for (const s of [-1, 1]) {
      const cx = s * (k === 4 ? eyeX + 1 : eyeX) * 1.0, cyE = -4.6 + drop[k], put3 = (x, y, o = 0) => { const X = cx + x * S, f = abs(X); return [X, cyE + y * S, Z + o - .0042 * f * f * (k === 4 ? 1.25 : .8)] }, out = a => { const c = cos(a), v = sin(a), q = (abs(c) ** pw + abs(v) ** pw) ** (-1 / pw), y = v * q; return [c * q * w * (k === 5 ? 1 - .16 * max(0, -y) * (c * s < 0 ? 1.6 : .3) : 1 + .05 * y), y * h * (k === 5 && y < 0 ? 1.12 : 1) + (role === 'shell' ? c * s * q * 1.8 : 0)] }
      const rim = Array.from({length: 48}, (_, i) => put3(...out(i / 48 * 2 * PI))); extra({role, part: 'head', when, color: tone, metal: met, rough: met ? .22 : .28}, tube(rim, r, 8, true))
      const rows = [0, .35, .7, .97].map(q => Array.from({length: 40}, (_, i) => { const [x, y] = out(i / 40 * 2 * PI); return put3(x * q, y * q, .6 + 1.6 * (1 - q * q)) })), m = even(sheet(rows, true)); if (m.nrm[2] < 0) { m.nrm = m.nrm.map(v => -v); for (let i = 0; i < m.idx.length; i += 3) [m.idx[i], m.idx[i + 1]] = [m.idx[i + 1], m.idx[i]] }
      extra({role: 'lens', part: 'head', when, color: lens[k], rough: .05, opacity: dark}, m)
      const a = put3(s * (w - .5), h * .42), x1 = temple; extra({role, part: 'head', when, color: tone, metal: met, rough: met ? .22 : .28}, tube([a, [s * max(abs(a[0]) + 2, x1 - 2), a[1] + .5, a[2] - 9], [s * (x1 + 1), a[1] + 1, a[2] - 32], [s * (x1 + 2), a[1] + 1, 22], [s * (x1 + 3), a[1] - 1, -4], [s * (x1 + 2), a[1] - 9, -16], [s * (x1 + 1), a[1] - 20, -22]], role === 'shell' ? [1.3, 2.6] : [.9, .9], 8))
      if (role !== 'shell') extra({role: 'black', part: 'head', when, color: [.3, .27, .24], rough: .4}, tube([put3(-s * (w - 4), -7, -2), put3(-s * (w - 1), -11, -4.5), put3(-s * (w - 3), -14, -5)], [1.6, 1.1], 6))
    }
    const x = (eyeX - w * S) + 1.2, y = -4.6 + drop[k] + (k === 5 ? 6 : 4) * S, br = [[-x, y - .6, Z - .4], [-x * .5, y + 1.6, Z + 1], [0, y + 2.2, Z + 1.3], [x * .5, y + 1.6, Z + 1], [x, y - .6, Z - .4]]; extra({role, part: 'head', when, color: tone, metal: met, rough: met ? .22 : .28}, tube(br, r, 8)); if (k === 5) extra({role, part: 'head', when, color: tone, metal: met, rough: .22}, tube(br.map(([a, b, c]) => [a * 1.9, b + 10, c - abs(a) * .1]), r, 8))
  }

  if (preview) {
    const blob = [], man = []; let at = 0; const add = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), r = [at, b.length]; at += b.length; blob.push(b); return r }
    for (const [p, m] of shown) man.push({role: p.role, part: 'head', grain: 'lash', when: {gender: [g], ...p.when}, metal: p.metal || 0, rough: p.rough ?? .7, color: p.color || [1, 1, 1], pos: add(world(m.pos)), nrm: add(Float32Array.from(m.nrm)), idx: add(Uint32Array.from(m.idx)), ...(m.col ? {col: add(Float32Array.from(m.col))} : {})})
    const dir = path.join(from, 'hair'); fs.mkdirSync(dir, {recursive: true}); fs.writeFileSync(path.join(dir, G + '_hair.json'), JSON.stringify({pieces: man})); fs.writeFileSync(path.join(dir, G + '_hair.bin'), Buffer.concat(blob))
  }
}
const bytes = pk.write(out, {joints, grips, eyes, marks, pieces})
console.log((bytes / 1e6).toFixed(1) + ' MB, ' + pieces.length + ' pieces; marks ' + JSON.stringify(marks.M0) + ' ' + JSON.stringify(marks.F0)); console.log(Object.entries(tally).map(([k, v]) => k + ' ' + v).join(', '))
