// Hair for the Unreal driver: ribbons of strands that follow the head. Head space, millimetres:
// x left, y up, z forward, the eyes at y -4.6, z 69.9. Every ribbon has a uv: across (-1..1), and root (0) to tip (1).
const {PI, sin, cos, abs, min, max, sqrt, atan2, hypot} = Math
export const ramp = (a, b, v) => { const t = max(0, min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const unit = v => { const l = hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

// Lowest hair from the forehead (0) round to the nape (180 degrees); women's a little lower at the temples.
const edges = [
  [[0, 62], [18, 65], [32, 58], [46, 44], [57, 22], [64, 2], [70, -16], [78, -14], [84, 8], [98, 17], [112, 10], [122, -22], [140, -46], [160, -56], [180, -58]],
  [[0, 60], [18, 60], [32, 52], [46, 36], [57, 17], [64, 2], [70, -8], [78, -8], [84, 8], [98, 17], [112, 10], [122, -22], [140, -48], [160, -60], [180, -62]]]

export function barber(head, woman) {
  const pos = head.pos, nor = head.nrm, idx = head.idx, count = pos.length / 3, edge = edges[woman ? 1 : 0]
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const hairline = (x, z) => {
    const a = abs(atan2(x, z + 8)) * 180 / PI
    for (let i = 1; i < edge.length; i++) if (a <= edge[i][0]) { const [p, q] = [edge[i - 1], edge[i]]; return p[1] + (q[1] - p[1]) * (a - p[0]) / (q[0] - p[0]) }
    return edge.at(-1)[1]
  }
  // Distance from the middle of the skull to the scalp in every direction.
  const cy = 8, cz = -12, U = 72, V = 44, far = new Float32Array(U * V)
  const mark = (x, y, z) => {
    if (abs(x) > 76 && y < 14 && y > -66 && z < 30 && z > -50 || y < -130) return
    const r = hypot(x, y, z), u = ((atan2(x, z) / (2 * PI) + 1) % 1 * U | 0) % U, v = min(V - 1, (y / r + 1) / 2 * V | 0)
    far[v * U + u] = max(far[v * U + u], r)
  }
  // The whole surface counts, not only its corners.
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], big = max(...[[a, b], [b, c], [c, a]].map(([p, q]) => hypot(pos[p] - pos[q], pos[p + 1] - pos[q + 1], pos[p + 2] - pos[q + 2]))), n = max(1, Math.ceil(big / 2))
    for (let j = 0; j <= n; j++) for (let k = 0; k <= n - j; k++) { const u = j / n, v = k / n, w = 1 - u - v; mark(pos[a] * w + pos[b] * u + pos[c] * v, pos[a + 1] * w + pos[b + 1] * u + pos[c + 1] * v - cy, pos[a + 2] * w + pos[b + 2] * u + pos[c + 2] * v - cz) }
  }
  for (let k = 0; k < 14; k++) { const old = far.slice(); for (let v = 0; v < V; v++) for (let u = 0; u < U; u++) if (!old[v * U + u]) {
    let s = 0, n = 0; for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const w = v + b; if (w < 0 || w >= V) continue; const f = old[w * U + (u + a + U) % U]; if (f) { s += f; n++ } }
    if (n) far[v * U + u] = s / n
  } }
  const reach = (x, y, z) => {
    const r = hypot(x, y, z) || 1, u = ((atan2(x, z) / (2 * PI) + 1) % 1) * U - .5, v = max(0, min(V - 1.001, (y / r + 1) / 2 * V - .5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j
    const at = (i, j) => far[min(V - 1, j) * U + (i + U) % U]
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
  }
  // One ribbon: three points across, bent round the head, narrow at both ends. `press` lies flat under a hat above that height.
  function salon(press = 1e9) {
    const xyz = [], nrm = [], tone = [], uv = [], tri = []
    function lock(root, {length, segs = 6, width = 7, flow, lift = 6, settle = 4, follow = true, shade = 1, wave = 0, spread = 0, thick = .3, tip = .3}) {
      const p = [...root], start = xyz.length / 3, own = (.78 + .4 * rnd()) * shade, ph = rnd() * 6.28, step = length / segs, id = Math.floor(rnd() * 64)
      let d = null
      for (let i = 0; i <= segs; i++) {
        const t = i / segs; let n = [p[0], p[1] - cy, p[2] - cz]
        if (follow) {
          const r = hypot(...n), flat = ramp(press - 14, press + 6, p[1]), base = reach(...n), want = base + 1 + (lift * sin(min(1, t * 1.5) * PI / 2) * (1 - t * .25) + settle * (1 - t) * .2) * (1 - .8 * flat)
          if (r < want || t < .8 && r > want + lift * .5 + 3 || flat > .5 && r > want) for (let k = 0; k < 3; k++) p[k] = n[k] * want / r + (k === 1 ? cy : k === 2 ? cz : 0)
        }
        n = unit(n); const q = unit(flow(p, t, n)); d = d ? unit(d.map((v, k) => v * .4 + q[k] * .6)) : q
        if (follow && t < .75) { const k = dot(d, n) * .85; d = unit(d.map((v, j) => v - n[j] * k)) }
        const s = unit(cross(d, n)), up = unit(cross(s, d)), w = width * (.62 + .38 * sin(PI * min(1, t * 1.1 + .1))) * (1 - (1 - tip) * t * t), bend = wave * sin(t * 8 + ph)
        for (const e of [-1, 0, 1]) {
          for (let k = 0; k < 3; k++) xyz.push(p[k] + s[k] * (e * w + bend) + up[k] * (e ? 0 : w * thick)), nrm.push(up[k] * .85 + s[k] * e * .5)
          const c = own * (.45 + .55 * ramp(0, .45, t)); tone.push(c, c, c); uv.push(id * 4 + e, t)
        }
        if (i) { const a = start + i * 3; for (const k of [0, 1]) tri.push(a + k, a + k + 1, a + k - 2, a + k, a + k - 2, a + k - 3) }
        for (let k = 0; k < 3; k++) p[k] += d[k] * step
        if (spread) { p[0] += (rnd() - .5) * spread; p[2] += (rnd() - .5) * spread }
      }
    }
    return {lock, done: () => ({pos: xyz, nrm, col: tone, uv, idx: tri})}
  }
  // Evenly spread points on the scalp, above the hairline.
  function roots(n, test = () => true, low = 0) {
    const list = []
    for (let i = 0; i < n; i++) {
      const y = 1 - (i + .5) / n * 1.62, r = sqrt(max(0, 1 - y * y)), a = i * 2.39996, x = r * sin(a), z = r * cos(a), k = reach(x, y, z), q = [x * k, cy + y * k, cz + z * k]
      if (q[1] > hairline(q[0], q[2]) + low + (rnd() - .5) * 7 && test(q)) list.push(q)
    }
    return list
  }
  // The scalp under the hair, faded in at the edge.
  function cap(pad, low = 0, cut = null, dark = 1) {
    const xyz = [], tone = [], nrm = [], out = [], map = new Map(), d = []
    for (let i = 0; i < count; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], ear = abs(x) > 80 && y < 12; d[i] = ear ? -1 : cut ? cut(x, y, z) : y - hairline(x, z) - low }
    const put = (a, b) => {
      const key = a < b ? a + '_' + b : b + '_' + a; if (map.has(key)) return map.get(key)
      const t = a === b ? 0 : d[a] / (d[a] - d[b]), m = (q, k) => q[a * 3 + k] * (1 - t) + q[b * 3 + k] * t, e = a === b ? d[a] : 0, h = pad * ramp(-2, 9, e) + .3
      for (let k = 0; k < 3; k++) xyz.push(m(pos, k) + m(nor, k) * h), nrm.push(m(nor, k))
      const c = (.62 + .1 * rnd()) * dark; tone.push(c, c, c); map.set(key, xyz.length / 3 - 1); return xyz.length / 3 - 1
    }
    for (let i = 0; i < idx.length; i += 3) {
      const v = [idx[i], idx[i + 1], idx[i + 2]]; if (v.every(k => d[k] < 0)) continue
      const poly = []; for (let j = 0; j < 3; j++) { const a = v[j], b = v[(j + 1) % 3]; if (d[a] >= 0) poly.push(put(a, a)); if (d[a] >= 0 !== d[b] >= 0) poly.push(put(a, b)) }
      for (let j = 2; j < poly.length; j++) out.push(poly[0], poly[j - 1], poly[j])
    }
    return {pos: xyz, nrm, col: tone, idx: out}
  }
  const crown = q => ramp(48, 76, q[1])
  const fall = (p, r0, pull = 0) => { const r = hypot(p[0], p[2] + 32), near = max(0, r0 - r); return [p[0] * .002 + p[0] / r * near * .06, -1, pull + (p[2] + 32) / r * near * .06] }
  // Hair that goes down the sides and back and then hangs. `part`: where it is parted. `clear`: how far from the face it stays.
  const long = (s, {n = 1300, length, vary = 40, part = 0, wave = 0, lift = 7, width = 8.5, wide = 86, behind = .06, front = 0, segs = 12, spread = 0, tip = .3}) => {
    for (const q of roots(n)) {
      const side = q[0] - part > 0 ? 1 : -1, top = crown(q), L = length + vary * rnd() + (q[1] - 20) * .5
      s.lock(q, {length: L, segs, width, wave, lift: lift * (.7 + .6 * rnd()), spread, tip, flow: (p, t) => {
        if (p[1] < cy - 6 || t > .5) return fall(p, wide, (p[2] > 4 ? (front - .7) : behind))
        return [side * (.95 - .3 * (1 - top)), -.42 - .4 * (1 - top), -.42 + (q[2] > 34 ? -.32 : 0)]
      }})
    }
  }
  // Tied hair: everything runs to one spot.
  const tied = (s, b, n = 950, lift = 3) => { for (const q of roots(n)) { const d = hypot(q[0] - b[0], q[1] - b[1], q[2] - b[2]); s.lock(q, {length: max(10, d * 1.12), segs: 8, width: 6.6, lift, tip: .6, flow: p => [b[0] - p[0], b[1] - p[1], b[2] - p[2] - 8]}) } }
  const ball = (s, c, R, n, flat = .85) => {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, h = ((i + .5) / n - .5) * 1.88 * R, r = sqrt(max(0, R * R - h * h)), tilt = .4 * sin(i * 1.7)
      s.lock([c[0] + cos(a) * r, c[1] + h * flat, c[2] + sin(a) * r], {length: R * 1.4, segs: 7, width: 7.4, follow: false, flow: p => { const x = p[0] - c[0], y = (p[1] - c[1]) / flat, z = p[2] - c[2], l = hypot(x, y, z) || 1, k = (R - l) * .09; return [-z / R + x / l * k, tilt + y / l * k, x / R + z / l * k] }})
    }
  }
  const tail = (s, b, {length, n = 170, r = 12, out = -1.1, wave = 3, wide = 1}) => { for (let i = 0; i < n; i++) { const a = i * 2.4, q = r * sqrt(i / n); s.lock([b[0] + cos(a) * q, b[1] + sin(a) * q, b[2]], {length: length + 45 * rnd(), segs: 13, width: 7, wave, follow: false, tip: .25, flow: (p, t) => [cos(a) * q * .02 * wide * (1 - t) + b[0] * .004, .5 - t * 7, out + t * 1.9 - (p[1] < -60 ? .12 : 0)]}) } }
  // A plait: three thick strands that cross.
  const plait = (s, path, r, turns) => {
    const N = 46
    for (let k = 0; k < 3; k++) for (let j = 0; j < 16; j++) {
      const a = j / 16 * 2 * PI, pts = i => { const t = i / N, [x, y, z] = path(t), f = t * turns * 2 * PI + k * 2 * PI / 3, w = r * (1 - .45 * t) * (t > .93 ? 1.1 : 1); return [x + sin(f) * w * .95 + cos(a) * w * .55, y, z + sin(2 * f) * w * .5 + sin(a) * w * .55] }
      let at = 0; s.lock(pts(0), {length: hypot(...path(1).map((v, i) => v - path(0)[i])) * 1.22, segs: N, width: r * .42, follow: false, thick: .5, tip: .8, flow: (p, t) => { const q = pts(min(N, ++at)); return [q[0] - p[0], q[1] - p[1], q[2] - p[2]] }})
    }
  }
  const sides = (s, len, wide = 5.2, test = () => true, n = 1500) => { for (const q of roots(n, q => q[1] < 66 && test(q))) s.lock(q, {length: len * (.7 + .5 * rnd()), segs: 4, width: wide, lift: 2, flow: p => [p[0] * .004, -1, q[2] > 0 ? -.55 : -.12]}) }
  const topped = (s, n, make, low = 50) => { for (const q of roots(n, q => q[1] > low)) make(q, ramp(low, low + 22, q[1]), ramp(-20, 60, q[2])) }

  const styles = [
    // 0 Side sweep
    s => { sides(s, 26); topped(s, 1500, (q, top) => { const left = q[0] > 28 ? 1 : -1; s.lock(q, {length: 34 + top * (44 + 22 * rnd()), segs: 7, width: 7, lift: 4 + top * (9 + 7 * rnd()), flow: () => [left * .95, -.12 - .6 * (1 - top), -.35 + (q[2] > 50 ? .5 : 0) * top]}) }) },
    // 1 Curls
    s => { for (const q of roots(1500)) { const ph = rnd() * 6.28, turn = rnd() < .5 ? -1 : 1, k = 4.5 + 2.5 * rnd(); s.lock(q, {length: 62 + 22 * rnd(), segs: 10, width: 5.4, thick: .6, lift: 8 + 14 * rnd() * ramp(0, 70, q[1]), tip: .6, flow: (p, t, n) => { const a = ph + turn * t * 10, l = hypot(n[2], n[0]) || 1; return [n[0] * .35 + n[2] / l * cos(a), n[1] * .35 + sin(a) - .1, n[2] * .35 - n[0] / l * cos(a)].map(v => v * k) }}) } },
    // 2 High bun
    s => { const y = woman ? -10 : 0; tied(s, [0, 112 + y, -52]); ball(s, [0, 126 + y, -57], 33, 420) },
    // 3 Buzz cut
    s => { for (const q of roots(5200)) s.lock(q, {length: 5, segs: 2, width: 2.6, lift: 1.2, follow: false, tip: .7, flow: (p, t, n) => [n[0] + (rnd() - .5) * .5, n[1] - .2, n[2] + .1]}) },
    // 4 Quiff
    s => { sides(s, 20); topped(s, 1500, (q, top, f) => { f *= top; s.lock(q, {length: 26 + top * 34 + f * 26 * (.7 + .5 * rnd()), segs: 7, width: 6.8, lift: 3.4 + top * 7 + f * (20 + 9 * rnd()), flow: (p, t) => [.12 * sin(q[1]), f * (1.25 - t * 1.9) - .7 * (1 - top), -.45 - .5 * top + (f > .5 ? .5 * (1 - t) : 0)]}) }) },
    // 5 Long waves
    s => long(s, {length: 265, vary: 55, part: -14, wave: 5, lift: 9}),
    // 6 Ponytail
    s => { tied(s, [0, 58, -112]); tail(s, [0, 58, -114], {length: 215}) },
    // 7 Slick back
    s => { sides(s, 24); topped(s, 1500, (q, top) => s.lock(q, {length: 30 + top * (66 + 22 * rnd()), segs: 8, width: 6.4, lift: 2.8 + top * (5 + 4 * rnd()), flow: (p, t) => [p[0] * .004, (q[2] > 40 ? .35 * (1 - t * 2) : 0) - .55 * (1 - top) - .25 * t, -1]}), 44) },
    // 8 Afro
    s => { for (const q of roots(2300)) { const ph = rnd() * 6.28, turn = rnd() < .5 ? -1 : 1, f = .4 + .6 * rnd(); s.lock(q, {length: 74 * f + 16, segs: 9, width: 6.4, thick: .7, follow: false, tip: .8, flow: (p, t, n) => { const a = ph + turn * t * 13, l = hypot(n[2], n[0]) || 1; return [n[0] + n[2] / l * cos(a) * .95, n[1] + sin(a) * .95, n[2] - n[0] / l * cos(a) * .95] }}) } },
    // 9 Dreadlocks
    s => { for (const q of roots(230)) { const side = q[0] > 0 ? 1 : -1, L = 190 + 55 * rnd(); for (let k = 0; k < 4; k++) s.lock(q.map(v => v + (rnd() - .5) * 6), {length: L, segs: 13, width: 5.4, wave: 1.4, lift: 7 + 2.4 * k, thick: 1, tip: .8, flow: (p, t) => p[1] < cy - 6 || t > .4 ? fall(p, 90, p[2] > -6 ? -.75 : .04) : [side * .75, -.45, -.75]}) } },
    // 10 Bob
    s => long(s, {n: 1500, length: 130, vary: 14, part: -8, lift: 8, segs: 9, wide: 88, front: .1, tip: .7}),
    // 11 Mohawk
    s => { for (const q of roots(3000, q => abs(q[0]) < 25 && q[2] > -108)) { const up = ramp(27, 8, abs(q[0])); s.lock(q, {length: 36 + 44 * up * (.8 + .4 * rnd()), segs: 6, width: 6, follow: false, flow: (p, t, n) => [-p[0] * .03, n[1] * .9 + .55, n[2] * .8 - .28 - .35 * t]}) } for (const q of roots(4200, q => abs(q[0]) >= 23)) s.lock(q, {length: 4.5, segs: 2, width: 2.4, follow: false, tip: .7, flow: (p, t, n) => [n[0], n[1] - .3, n[2]]}) },
    // 12 French crop
    s => { sides(s, 14); topped(s, 1700, (q, top) => s.lock(q, {length: 18 + top * (24 + 12 * rnd()), segs: 5, width: 6, lift: 3 + top * (6 + 6 * rnd()), flow: () => [(rnd() - .5) * .5, -.75 * (1 - top) - .18, top * (q[2] > 10 ? 1 : .55) - .45 * (1 - top)]}), 44) },
    // 13 Straight, to the shoulders
    s => long(s, {n: 1500, length: 200, vary: 20, part: 0, wave: 0, lift: 5, width: 8.5, wide: 84, tip: .6}),
    // 14 Fade with a textured top
    s => { for (const q of roots(4600, q => q[1] < 60)) s.lock(q, {length: 4 + 5 * ramp(-20, 60, q[1]), segs: 2, width: 2.2, follow: false, tip: .7, flow: (p, t, n) => [n[0] * .3, -1, n[2] * .3 - .35]}); topped(s, 1700, (q, top, f) => s.lock(q, {length: 26 + 24 * rnd() * top, segs: 6, width: 5.8, lift: 8 + 12 * rnd() * top, tip: .2, flow: (p, t) => [(rnd() - .5) * 1.3, .5 - t * 1.1, .15 + .75 * f - .5 * (1 - f)]}), 54) },
    // 15 One long plait
    s => { tied(s, [0, -6, -104], 1000); plait(s, t => [0, -8 - 260 * t, -112 + 26 * sin(t * 3) - 6 * t], 17, 5) },
    // 16 Two plaits
    s => { for (const q of roots(1100)) { const side = q[0] > 0 ? 1 : -1, b = [side * 74, -34, -46], d = hypot(q[0] - b[0], q[1] - b[1], q[2] - b[2]); s.lock(q, {length: max(10, d * 1.15), segs: 8, width: 6.6, lift: 3, tip: .6, flow: p => [b[0] - p[0], b[1] - p[1], b[2] - p[2]]}) } for (const e of [-1, 1]) plait(s, t => [e * (76 + 18 * sin(t * 2.6)), -36 - 200 * t, -44 + 58 * t], 13, 5) },
    // 17 Man bun
    s => { sides(s, 12, 4.4, q => q[1] < 40); for (const q of roots(1200, q => q[1] > 34)) { const b = [0, 92, -84], d = hypot(q[0] - b[0], q[1] - b[1], q[2] - b[2]); s.lock(q, {length: max(10, d * 1.12), segs: 8, width: 6.6, lift: 3.4, tip: .6, flow: p => [b[0] - p[0], b[1] - p[1], b[2] - p[2] - 6]}) } ball(s, [0, 102, -92], 22, 260) },
    // 18 Mullet
    s => { topped(s, 1300, (q, top, f) => s.lock(q, {length: 34 + 26 * rnd(), segs: 6, width: 6.4, lift: 7 + 10 * rnd() * top, tip: .2, flow: () => [(q[0] > 0 ? 1 : -1) * .5 + (rnd() - .5) * .6, -.3, q[2] > 20 ? .5 : -.6]})); for (const q of roots(1300, q => q[1] < 66)) { const back = ramp(10, -50, q[2]); s.lock(q, {length: 20 + back * (105 + 30 * rnd()), segs: 9, width: 7, wave: 2 * back, lift: 5, tip: .25, flow: p => p[1] < 0 ? fall(p, 82, .0) : [p[0] * .003, -1, -.4]}) } },
    // 19 Pixie
    s => { for (const q of roots(1900)) { const top = crown(q), side = q[0] + 18 > 0 ? 1 : -1; s.lock(q, {length: 26 + 34 * top + 8 * rnd(), segs: 6, width: 6, lift: 4 + 8 * top * rnd(), tip: .2, flow: () => [side * (.35 + .6 * top), -.7 + .3 * top, q[2] > 24 ? .35 : -.35]}) } },
    // 20 Half up
    s => { long(s, {n: 1000, length: 210, vary: 40, part: 0, wave: 4, lift: 5}); for (const q of roots(1100, q => q[1] > 38)) { const b = [0, 70, -104], d = hypot(q[0] - b[0], q[1] - b[1], q[2] - b[2]); s.lock(q, {length: max(10, d * 1.12), segs: 8, width: 6.8, lift: 8, tip: .6, flow: p => [b[0] - p[0], b[1] - p[1], b[2] - p[2] - 8]}) } tail(s, [0, 70, -108], {length: 120, n: 90, r: 8}) },
    // 21 Messy, over the forehead
    s => { sides(s, 28, 5.6); topped(s, 1700, (q, top, f) => { const a = rnd() * 6.28; s.lock(q, {length: 40 + 26 * rnd(), segs: 7, width: 6.4, wave: 2, lift: 8 + 13 * rnd() * top, tip: .15, flow: (p, t) => [cos(a) * .5 + .3 * (q[0] > 0 ? 1 : -1), -.15 - .5 * t, f > .4 ? .8 : -.4 + sin(a) * .5]}) }, 44) },
  ]
  // Which styles still show below a hat, and the bands that hold them.
  const shows = [5, 6, 9, 10, 13, 15, 16, 18, 20]
  const bands = {2: [[0, woman ? 103 : 113, -54, 26, 1.32]], 6: [[0, 57, -115, 13, .15]], 15: [[0, -10, -112, 14, 1.5], [0, -246, -116, 10, 1.5]], 16: [[77, -38, -43, 11, 1.4], [-77, -38, -43, 11, 1.4], [85, -218, 5, 8, 1.4], [-85, -218, 5, 8, 1.4]], 17: [[0, 95, -84, 12, .9]], 20: [[0, 69, -108, 9, .15]]}
  const torus = ([x, y, z, R, tilt], r = 3.4) => { const P = [], N = [], I = [], a = 26, b = 7; for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const u = i / a * 2 * PI, v = j / b * 2 * PI, c = cos(tilt), s = sin(tilt), q = [cos(u) * (R + r * cos(v)), sin(u) * (R + r * cos(v)), r * sin(v)], n = [cos(u) * cos(v), sin(u) * cos(v), sin(v)], turn = ([x, y, z]) => [x, y * c - z * s, y * s + z * c]; const Q = turn(q); P.push(Q[0] + x, Q[1] + y, Q[2] + z); N.push(...turn(n)); const k = (i, j) => (i % a) * b + j % b; I.push(k(i, j), k(i + 1, j), k(i + 1, j + 1), k(i, j), k(i + 1, j + 1), k(i, j + 1)) } return {pos: P, nrm: N, idx: I} }
  // Short hair on the face: every point that passes the test grows some.
  function fuzz(test, {keep, length, width = 2.2, lift = 1.5, limit = 900, flow, shade = 1, tip = .3}) {
    const s = salon(), list = []
    for (let i = 0; i < idx.length; i += 3) { const [a0, b0, c0] = [0, 1, 2].map(j => [0, 1, 2].map(k => pos[idx[i + j] * 3 + k])), mix = (u, v) => a0.map((w, k) => w * (1 - u - v) + b0[k] * u + c0[k] * v); if (![[.33, .33], [0, 0], [1, 0], [0, 1], [.5, 0], [0, .5], [.5, .5], [.2, .2], [.6, .2], [.2, .6]].some(q => test(...mix(...q)))) continue; const [a, b, c] = [0, 1, 2].map(j => [0, 1, 2].map(k => pos[idx[i + j] * 3 + k])); const area = hypot(...cross(b.map((v, k) => v - a[k]), c.map((v, k) => v - a[k]))) / 2; list.push([area, a, b, c, i]) }
    const all = list.reduce((s, l) => s + l[0], 0)
    let grown = 0
    for (let round = 0; round < 14 && grown < limit; round++) for (const [area, a, b, c, i] of list) for (let k = area / all * limit; k > 0 && (k >= 1 || rnd() < k); k--) {
      let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v }
      const m = unit([0, 1, 2].map(k => nor[idx[i] * 3 + k] * (1 - u - v) + nor[idx[i + 1] * 3 + k] * u + nor[idx[i + 2] * 3 + k] * v)), q = a.map((w, k) => w * (1 - u - v) + b[k] * u + c[k] * v - m[k] * .1)
      if (keep && !keep(q) || grown >= limit * 1.15) continue
      grown++
      s.lock(q, {length: length * (.7 + .6 * rnd()), segs: 3, width: width * (.8 + .5 * rnd()), follow: false, shade, tip, flow: (p, t) => { const f = flow(q), k = dot(f, m), l = lift * (1 - t) - k * .94; return f.map((w, j) => w + m[j] * l) }})
      if (s.done().idx.length > 6e5) return s.done()
    }
    return s.done()
  }
  return {
    names: styles.length, shows, bands,
    style(i, press) { seed = 7 + i; const s = salon(press); styles[i](s); return s.done() },
    band: i => (bands[i] || []).map(b => torus(b)),
    low(press) { seed = 9; const s = salon(press), b = [0, -26, -92]; tied(s, b, 950, 3); tail(s, [0, -28, -98], {length: 150, n: 130, out: -.5, wide: .6}); return s.done() },
    under(press) { seed = 5; const s = salon(press); sides(s, 24); return s.done() },
    cap, fuzz, hairline, reach, cy, cz, roots
  }
}
