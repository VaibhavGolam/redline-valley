// Real tyres in place of the web game's plain drum: a sculpted tread with rain grooves, shoulder blocks,
// a bulging sidewall with rim guard and raised lettering. One section per wheel, in the web game's axes (x = axle).
import {ROUGH, SPORT} from './kits/newcars.mjs'
const {sin, cos, PI, abs, hypot, sign, max, min} = Math

// across: rain grooves (centre, half width). n: blocks around. cut: how much of a block is gap, for the centre, middle and
// shoulder. lean: how far the gaps slant. deep: groove depth. All for a tyre of .337 m.
const KINDS = {
  road: {n: 58, across: [[.03, .0045], [.066, .0042]], cut: [.07, .1, .2], lean: [0, 7, 1.5], deep: .0075, half: [0, .5, 0], letters: 3.2},
  sport: {n: 40, across: [[.021, .0048], [.062, .0055]], cut: [0, .085, .12], lean: [0, 13, 5], deep: .0065, half: [0, 0, .5], letters: 16},
  rough: {n: 32, across: [[.027, .0055], [.068, .006]], cut: [.2, .24, .33], lean: [5, 9, 2], deep: .0125, half: [0, .5, .25], letters: 13}
}
const kindOf = style => ['suv', 'gadh', 'bhaar', ...ROUGH].includes(style) ? 'rough' : ['skynix', 'vayu', 'toofan', 'kaze', 'rudra', 'bijli', ...SPORT].includes(style) ? 'sport' : 'road'

// Strokes on a 4 x 6 grid.
const FONT = {
  R: [[0, 0, 0, 6], [0, 6, 3, 6], [3, 6, 4, 5], [4, 5, 4, 4], [4, 4, 3, 3], [3, 3, 0, 3], [2, 3, 4, 0]], E: [[0, 0, 0, 6], [0, 6, 4, 6], [0, 3, 3, 3], [0, 0, 4, 0]],
  D: [[0, 0, 0, 6], [0, 6, 3, 6], [3, 6, 4, 5], [4, 5, 4, 1], [4, 1, 3, 0], [3, 0, 0, 0]], L: [[0, 0, 0, 6], [0, 0, 4, 0]], I: [[2, 0, 2, 6]],
  N: [[0, 0, 0, 6], [0, 6, 4, 0], [4, 0, 4, 6]], A: [[0, 0, 2, 6], [2, 6, 4, 0], [1, 2, 3, 2]], T: [[2, 0, 2, 6], [0, 6, 4, 6]], G: [[4, 5, 3, 6], [3, 6, 1, 6], [1, 6, 0, 5], [0, 5, 0, 1], [0, 1, 1, 0], [1, 0, 4, 0], [4, 0, 4, 3], [4, 3, 2, 3]],
  H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]], 2: [[0, 5, 1, 6], [1, 6, 3, 6], [3, 6, 4, 5], [4, 5, 4, 4], [4, 4, 0, 0], [0, 0, 4, 0]], 5: [[4, 6, 0, 6], [0, 6, 0, 3], [0, 3, 3, 3], [3, 3, 4, 2], [4, 2, 4, 1], [4, 1, 3, 0], [3, 0, 0, 0]],
  1: [[1, 5, 2, 6], [2, 6, 2, 0]], 7: [[0, 6, 4, 6], [4, 6, 1, 0]], '/': [[0, 0, 4, 6]]
}
// The sidewall, from the rim to the shoulder: half width, radius, shade.
const WALL = [[.088, .226, .5], [.109, .2345, .6], [.117, .244, .75], [.1235, .2525, 1], [.1235, .2575, 1], [.1205, .2625, .7], [.1232, .272, .8], [.1255, .2855, .9], [.1262, .2985, .9], [.1262, .3005, .6], [.1272, .3015, 1.05], [.1266, .305, 1.05], [.1256, .3065, .7], [.1225, .3155, .9]]

export function tyre(style, W, R, lods = 1) {
  const k = KINDS[kindOf(style)], quads = [], P = [], shade = []
  const sx = W / .1262, grow = R / .337
  const rim = style === 'suv' ? 1 : grow // the off-roader keeps its small wheel in a tall tyre
  const radius = r => r <= .2625 ? r * rim : .2625 * rim + (r - .2625) * (R - .2625 * rim) / (.337 - .2625)
  const put = (x, r, a, c) => { P.push([x * sx, radius(r) * cos(a), radius(r) * sin(a)]); shade.push(c); return P.length - 1 }
  // Tread columns on one half: [x, 1 when at the bottom of a rain groove, zone].
  const cols = [[0, 0, 0]]
  k.across.forEach(([c, w], i) => cols.push([c - w, 0, i], [c - w + .0013, 1, i], [c + w - .0013, 1, i + 1], [c + w, 0, i + 1]))
  cols.push([.088, 0, 2], [.1005, 0, 2], [.1095, 0, 2], [.1175, 0, 3], [.1228, 0, 4])
  const crown = x => .337 - .28 * x * x - (x > .1 ? min(.0225, 9.5 * (x - .1) ** 1.62) : 0)
  const all = [...cols.slice(1).reverse().map(([x, g, z]) => [-x, g, z]), ...cols], n = k.n
  const grid = all.map(([x, g, z]) => {
    const zone = min(z, 2), cut = k.cut[zone], e = min(.05, cut * .3), slip = (k.lean[zone] * abs(x) + (x < 0 && kindOf(style) !== 'sport' ? .5 : 0) + k.half[zone]) / 1, row = []
    for (let i = 0; i < n; i++) for (const [t, d] of [[0, 0], [e, 1], [max(e, cut - e), 1], [max(e * 1.5, cut), 0]]) {
      const fade = z === 4 ? 0 : z === 3 ? .55 : 1, down = max(g, cut ? d * fade * (zone === 1 ? .8 : 1) : 0)
      row.push(put(x, crown(abs(x)) - down * k.deep, (i + t + slip) * 2 * PI / n, down > .4 ? .3 : z >= 3 ? .85 : 1.12))
    }
    return row
  })
  // Columns of different zones start at different blocks: line them up again.
  const ang = i => Math.atan2(P[i][2], P[i][1]), line = grid.map(r => { const m = r.length; let best = 0, at = 9; for (let j = 0; j < m; j += 4) { const a = (ang(r[j]) + 2 * PI) % (2 * PI); if (a < at) { at = a; best = j } } return r.map((_, j) => r[(j + best) % m]) })
  for (let c = 0; c + 1 < line.length; c++) for (let j = 0; j < 4 * n; j++) { const q = (j + 1) % (4 * n); quads.push([line[c][j], line[c + 1][j], line[c + 1][q], line[c][q]]) }
  const m = 72
  for (const s of [-1, 1]) {
    const wall = WALL.map(([x, r, c]) => Array.from({length: m}, (_, i) => put(s * x, r, i * 2 * PI / m, c)))
    for (let j = 0; j + 1 < wall.length; j++) for (let i = 0; i < m; i++) { const q = (i + 1) % m, a = [wall[j][i], wall[j + 1][i], wall[j + 1][q], wall[j][q]]; quads.push(s < 0 ? a : a.reverse()) }
  }
  const tris = quads.flatMap(([a, b, c, d]) => [[a, b, c], [a, c, d]])
  const pos = [], nrm = [], col = [], idx = []
  // Corners share a normal only where the surface is smooth, so the block edges stay crisp.
  const face = tris.map(t => { const [a, b, c] = t.map(i => P[i]), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] })
  const unit = v => { const l = hypot(...v) || 1; return v.map(a => a / l) }, flat = face.map(unit)
  let out = 0; tris.forEach((t, i) => { const p = P[t[0]], r = hypot(p[1], p[2]) || 1, h = 1 - .28 * grow / r; out += face[i][0] * p[0] + (face[i][1] * p[1] + face[i][2] * p[2]) * h })
  const turn = out < 0 ? -1 : 1, near = Array.from(P, () => [])
  tris.forEach((t, i) => t.forEach(v => near[v].push(i)))
  tris.forEach((t, i) => {
    if (hypot(...face[i]) < 1e-12) return
    const mine = t.map(v => { const s = [0, 0, 0]; for (const j of near[v]) if (flat[i][0] * flat[j][0] + flat[i][1] * flat[j][1] + flat[i][2] * flat[j][2] > .74) for (let q = 0; q < 3; q++) s[q] += face[j][q]; return unit(s).map(a => a * turn) })
    for (const q of turn > 0 ? [0, 1, 2] : [0, 2, 1]) { idx.push(pos.length / 3); pos.push(...P[t[q]]); nrm.push(...mine[q]); col.push(shade[t[q]], shade[t[q]], shade[t[q]]) }
  })
  // Raised letters on both faces.
  const faceAt = r => { for (let i = 6; i < WALL.length; i++) if (r <= WALL[i][1]) { const [a, b] = [WALL[i - 1], WALL[i]], t = (r - a[1]) / (b[1] - a[1]); return a[0] + (b[0] - a[0]) * t } return .1225 }
  for (const s of [-1, 1]) for (const [word, at, size, bright] of [['REDLINE', 0, .0034, k.letters], ['REDLINE', PI, .0034, k.letters], ['225/55R17', PI / 2, .0017, 2.2], ['GHAT', -PI / 2, .0034, k.letters]]) {
    const wide = 5.6 * size, mid = .2815, from = at - (word.length * wide - 1.6 * size) / 2 / mid
    ;[...word].forEach((ch, c) => { for (const [x0, y0, x1, y1] of FONT[ch] || []) {
      const l = hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / l * .42, uy = (y1 - y0) / l * .42, base = pos.length / 3
      for (const [x, y] of [[x0 - ux - uy, y0 - uy + ux], [x1 + ux - uy, y1 + uy + ux], [x1 + ux + uy, y1 + uy - ux], [x0 - ux + uy, y0 - uy - ux]]) {
        const r = mid + (y - 3) * size, a = from + (c * wide + x * size) / mid
        pos.push(s * (faceAt(r) + .0009) * sx, radius(r) * cos(a), -s * radius(r) * sin(a)); nrm.push(s, 0, 0); col.push(bright, bright, bright)
      }
      idx.push(...(s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).map(i => base + i))
    } })
  }
  return {pos, nrm, col, idx}
}

// Swaps every tyre of an exported car. A spare wheel on the tail lies the other way round.
export function fitTyres(car, style) {
  const floats = s => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }
  const b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64')
  const old = s => s.metal === 0 && s.kind === 'solid' && !Object.keys(s.when).length && (Math.abs(s.rough - .68) < .01 && s.color[0] < .006 || style === 'suv' && s.rough > .87 && s.color[0] < .007)
  let made = 0
  for (const [name, list] of Object.entries(car.parts)) {
    if (!/^wheel\d$/.test(name) && !(name === 'body' && style === 'gadh')) continue
    const tyres = list.filter(old); if (!tyres.length) continue
    const lo = [9, 9, 9], hi = [-9, -9, -9]
    for (const s of tyres) floats(s.pos).forEach((v, i) => { lo[i % 3] = min(lo[i % 3], v); hi[i % 3] = max(hi[i % 3], v) })
    const mid = lo.map((v, i) => (v + hi[i]) / 2), size = lo.map((v, i) => (hi[i] - v) / 2), spare = name === 'body'
    if (spare && !(size[1] > .3 && size[1] < .5 && abs(size[0] - size[1]) < .02)) { console.log(style + ': no spare found', size); continue }
    const t = tyre(style, spare ? size[2] : size[0], size[1])
    for (let i = 0; i < t.pos.length; i += 3) {
      if (spare) for (const a of [t.pos, t.nrm]) { const x = a[i]; a[i] = a[i + 2]; a[i + 2] = -x }
      if (spare) for (let j = 0; j < 3; j++) t.pos[i + j] += mid[j]
    }
    const keep = list.filter(s => !tyres.includes(s))
    keep.push({...tyres[0], color: [.021, .021, .0225], rough: .8, vertexColors: true, uv: '', pos: b64(new Float32Array(t.pos)), nrm: b64(new Float32Array(t.nrm)), col: b64(new Float32Array(t.col)), idx: b64(new Uint32Array(t.idx))})
    car.parts[name] = keep; made++
  }
  return made
}
