// Tools that make garage parts which follow a car's own bodywork. Axes as in the web game:
// +x left, +y up, +z nose, metres. Used by catalogue.mjs while export-vehicles.mjs builds the cars.
import * as T from 'three'
import {ROOFED} from './newcars.mjs'
const {sin, cos, PI, abs, min, max, hypot, sign, sqrt} = Math
const mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t)

// Measures the finished body by looking at its triangles.
export function probe(outside, skip = []) {
  outside.updateWorldMatrix(true, true)
  const inv = outside.matrixWorld.clone().invert(), m = new T.Matrix4(), v = new T.Vector3(), list = []
  outside.traverse(o => {
    if (!o.isMesh || !o.visible || o.material.transparent && !o.material.isMeshStandardMaterial) return
    for (let q = o; q && q !== outside; q = q.parent) if (skip.includes(q) || !q.visible) return
    m.multiplyMatrices(inv, o.matrixWorld)
    const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count
    for (let i = 0; i + 2 < n; i += 3) for (let k = 0; k < 3; k++) { v.fromBufferAttribute(P, I ? I.getX(i + k) : i + k).applyMatrix4(m); list.push(v.x, v.y, v.z) }
  })
  const t = new Float32Array(list), N = t.length / 9
  // Every crossing of a line along axis c through (a, b) in the other two axes.
  const cast = (ia, ib, ic, a, b, pick, limit = 9) => {
    let best = null
    for (let i = 0, j = 0; i < N; i++, j += 9) {
      const a0 = t[j + ia] - a, a1 = t[j + 3 + ia] - a, a2 = t[j + 6 + ia] - a
      if (a0 > 0 && a1 > 0 && a2 > 0 || a0 < 0 && a1 < 0 && a2 < 0) continue
      const b0 = t[j + ib] - b, b1 = t[j + 3 + ib] - b, b2 = t[j + 6 + ib] - b
      if (b0 > 0 && b1 > 0 && b2 > 0 || b0 < 0 && b1 < 0 && b2 < 0) continue
      const w0 = a1 * b2 - a2 * b1, w1 = a2 * b0 - a0 * b2, w2 = a0 * b1 - a1 * b0, s = w0 + w1 + w2
      if (abs(s) < 1e-12 || w0 / s < -1e-6 || w1 / s < -1e-6 || w2 / s < -1e-6) continue
      const c = (t[j + ic] * w0 + t[j + 3 + ic] * w1 + t[j + 6 + ic] * w2) / s
      if (c > limit) continue
      if (best === null || (c - best) * pick > 0) best = c
    }
    return best
  }
  const near = (fn, a, b, da, db) => { for (const k of [0, 1, -1, 2, -2, 3, -3, 5]) { const r = fn(a + k * da, b + k * db); if (r !== null) return r } return null }
  const body = {
    top: (x, z, limit) => near((a, b) => cast(0, 2, 1, a, b, 1, limit), x, z, -sign(x || 1) * .012, .004),
    nose: (x, y) => near((a, b) => cast(0, 1, 2, a, b, 1), x, y, -sign(x || 1) * .006, .012),
    tail: (x, y) => near((a, b) => cast(0, 1, 2, a, b, -1), x, y, -sign(x || 1) * .006, .012),
    side: (z, y) => near((a, b) => cast(2, 1, 0, a, b, 1), z, y, .004, .012),
    // The outline at height y, from beside one wheel arch round the end to the other side.
    outline(y, zc, e, n = 88) {
      let segs = []
      for (let go = 0; go < 8 && segs.length < 40; go++, y += .015) {
        segs = []
        for (let i = 0, j = 0; i < N; i++, j += 9) {
          const h = [t[j + 1] - y, t[j + 4] - y, t[j + 7] - y], p = []
          for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) if (h[a] > 0 !== h[b] > 0) { const k = h[a] / (h[a] - h[b]); p.push(mix(t[j + a * 3], t[j + b * 3], k), mix(t[j + a * 3 + 2], t[j + b * 3 + 2], k)) }
          if (p.length === 4) segs.push(p)
        }
      }
      const far = Array.from({length: n + 1}, (_, i) => {
        const a = (i / n - .5) * PI * .985, dx = sin(a), dz = cos(a) * e; let r = 0
        for (const [x0, z0, x1, z1] of segs) {
          const ex = x1 - x0, ez = z1 - z0, d = dx * ez - dz * ex; if (abs(d) < 1e-9) continue
          const q = x0, w = z0 - zc, u = (q * ez - w * ex) / d, k = (q * dz - w * dx) / d
          if (k >= -1e-6 && k <= 1 + 1e-6 && u > r) r = u
        }
        return r
      })
      const good = far.filter(r => r > .2).sort((a, b) => a - b), mid = good[good.length >> 1] || 1
      let R = far.map((r, i) => r > .2 ? r : far.slice(i).find(q => q > .2) || [...far.slice(0, i)].reverse().find(q => q > .2) || mid)
      R = R.map((_, i) => (R[i] + R[n - i]) / 2) // the same on both sides
      R = R.map((_, i) => { const w = R.slice(max(0, i - 2), i + 3).sort((a, b) => a - b); return w[w.length >> 1] })
      for (let k = 0; k < 2; k++) R = R.map((r, i) => (R[max(0, i - 1)] + 2 * r + R[min(n, i + 1)]) / 4)
      const raw = R.map((r, i) => { const a = (i / n - .5) * PI * .985; return [r * sin(a), zc + r * cos(a) * e] })
      // Even steps along the line, with the way out of the body at each.
      const L = [0]; for (let i = 1; i <= n; i++) L.push(L[i - 1] + hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]))
      const pts = []; for (let i = 0, k = 0; i <= n; i++) { const d = L[n] * i / n; while (k < n - 1 && L[k + 1] < d) k++; const u = (d - L[k]) / (L[k + 1] - L[k] || 1); pts.push([mix(raw[k][0], raw[k + 1][0], u), mix(raw[k][1], raw[k + 1][1], u)]) }
      return pts.map((p, i) => { const a = pts[max(0, i - 2)], b = pts[min(n, i + 2)], dx = b[0] - a[0], dz = b[1] - a[1], l = hypot(dx, dz) || 1; return {x: p[0], z: p[1], nx: -dz / l * e, nz: dx / l * e, u: i / n} })
    }
  }
  return body
}

export function geometry(pos, idx) {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g
}
// A grid of points: fn(u, v) for u, v from 0 to 1.
export function sheet(nu, nv, fn) {
  const pos = [], idx = []
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...fn(i / nu, j / nv))
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) }
  return geometry(pos, idx)
}
// Pushes a cross-section [[out, y], ...] along rows of {x, z, nx, nz, u}. Its corners stay crisp, the length stays smooth.
export function sweep(path, section, thin = () => 1) {
  const pos = [], idx = [], n = section.length, at = (p, [o, y, own]) => { const k = thin(p.u); if (own) p = p.high; return [p.x + p.nx * o * k, y, p.z + p.nz * o * k] }
  for (let i = 0; i < n; i++) {
    const a = section[i], b = section[(i + 1) % n], base = pos.length / 3
    for (const p of path) pos.push(...at(p, a), ...at(p, b))
    for (let k = 0; k + 1 < path.length; k++) { const q = base + k * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2) }
  }
  for (const p of [path[0], path.at(-1)]) { const base = pos.length / 3; for (const s of section) pos.push(...at(p, s)); for (let i = 1; i + 1 < n; i++) idx.push(base, base + i, base + i + 1) }
  return geometry(pos, idx)
}
// A plate cut from an outline, with softened edges. Lies in the x-y plane, `deep` thick around z = 0.
export function plate(points, deep, bevel = .003, holes = []) {
  const shape = points instanceof T.Shape ? points : new T.Shape(points.map(p => new T.Vector2(...p))); shape.holes.push(...holes)
  const g = new T.ExtrudeGeometry(shape, {depth: max(.001, deep - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 14})
  g.translate(0, 0, -deep / 2 + bevel); return g
}

export function shop({id, outside, tools, paint, trim, chrome, tyres, fit, frame, curve, mats, bulbs, accent}) {
  const {mesh, box, ring, oval} = tools, [front, rear, base, z0, low, wide] = frame
  const body = probe(outside, [outside.userData.factoryWing, outside.userData.seated, outside.userData.stopLight].filter(Boolean))
  const {black, carbon, silver, red, titanium, gold, rubber, smoke, bronze} = mats
  const wheels = tyres.map(w => w.position), R = wheels[0].y, arch = R + .075
  const zf = max(...wheels.map(w => w.z)), zr = min(...wheels.map(w => w.z))
  const boxy = ['suv', 'hatch', 'chimni', 'gadh', 'pravas', ...ROOFED].includes(id)
  const add = (g, q, m) => mesh(g, q, m, 0, 0, 0), both = fn => { for (const s of [-1, 1]) fn(s) }
  const tube = (g, m, pts, r) => add(g, curve(pts, r), m)
  const lines = new Map(), outline = (y, e) => { const k = y.toFixed(3) + e; if (!lines.has(k)) lines.set(k, body.outline(y, e > 0 ? zf + arch : zr - arch, e)); return lines.get(k) }
  const roofY = body.top(0, (zf + zr) / 2 - .35), deckY = body.top(0, rear + .16, roofY - .03) ?? base
  const cap = base + .05, topY = boxy ? Math.min(roofY ?? base, body.top(0, z0 + .5, cap) ?? base) : deckY
  // Where the roof or the boot ends, across the car.
  let brink
  const edgeRow = () => brink ??= (() => {
    const half = boxy ? (body.side(z0 + .25, roofY - .13) ?? wide * .8) * .93 : wide * .87, n = 28
    let row = Array.from({length: n + 1}, (_, i) => { const x = half * (2 * i / n - 1); const z = body.tail(x, topY - (boxy ? .055 : .05)) ?? z0; return [x, max(z, rear - .3)] })
    const z = row.map(p => p[1]); let sm = z.map((_, i) => (z[i] + z[n - i]) / 2)
    sm = sm.map((_, i) => { const w = sm.slice(max(0, i - 2), i + 3).sort((a, b) => a - b); return w[w.length >> 1] })
    for (let k = 0; k < 3; k++) sm = sm.map((q, i) => (sm[max(0, i - 1)] + 2 * q + sm[min(n, i + 1)]) / 4)
    let y = row.map(([x], i) => body.top(x, sm[i] + .1, boxy ? cap : roofY - .02) ?? topY)
    y = y.map((_, i) => { const w = y.slice(max(0, i - 2), i + 3).sort((a, b) => a - b); return w[w.length >> 1] })
    for (let k = 0; k < 2; k++) y = y.map((q, i) => (y[max(0, i - 1)] + 2 * q + y[min(n, i + 1)]) / 4)
    return {half, at: x => { const f = min(1, max(0, (x / half + 1) / 2)) * n, i = min(n - 1, f | 0), t = f - i; return [mix(y[i], y[i + 1], t), mix(sm[i], sm[i + 1], t)] }}
  })()
  const k = {body, front, rear, low, wide, base, R, zf, zr, arch, roofY, deckY, topY, boxy, add, both, tube, box, ring, oval, mesh, paint, trim, chrome, ...mats, accent, bulbs, outline, edgeRow}

  // ---- tail and roof
  // One piece rising out of the bodywork: small for a lip, large for a ducktail or roof spoiler.
  k.kick = (g, m, {rise = .06, reach = .03, deep = .2, wide: w = 1, drop = 0, tip = null, split = 0, dip = 0} = {}) => {
    const {half, at} = edgeRow(), H = half * w
    const line = (x, v) => {
      const [y, z] = at(x), f = abs(x) / H, up = rise * (1 - drop * f ** 4) * (1 - dip * Math.exp(-((x / .16) ** 2))) * (1 - .9 * f ** 9)
      if (v < .7) { const t = v / .7; return [x, y + .003 + up * t ** 1.9, mix(z + deep, z - reach, t)] }
      if (v < .8) { const t = (v - .7) / .1; return [x, y + up * (1 - .16 * t) + .003, z - reach - .004 * t] }
      const t = (v - .8) / .2; return [x, mix(y + up * .84, y - .035, t), mix(z - reach, z + .012, t)]
    }
    if (split) both(s => add(g, sheet(26, 22, (u, v) => line(s * mix(split, H, u), v)), m)); else add(g, sheet(60, 22, (u, v) => line((2 * u - 1) * H, v)), m)
    if (tip) both(s => { const a = split || 0; tube(g, tip, Array.from({length: 15}, (_, i) => { const p = line(s * mix(a || -.0, H * .985, i / 14), .71); return [p[0], p[1] + .004, p[2]] }), .006) })
  }
  // A real aerofoil on stands. posts: plate, swan, side, twin. ends: box, fin, round, none.
  k.wing = (g, m, {half = .8, chord = .24, high = .24, back = .06, posts = 'plate', at: px = .5, ends = 'box', plateM = carbon, postM = carbon, tilt = .16, sag = 0, second = 0, gurney = null, thick = .13, sweep: sw = 0} = {}) => {
    const {at} = edgeRow(), [y0, zEdge] = at(0), Y = y0 + high, Z = zEdge + back
    const section = (u, v, c, dy, dz, tl) => {
      const x = 2 * u - 1, a = 2 * PI * v, q = (1 - cos(a)) / 2 // 0 at the nose of the wing, 1 at its tail
      const th = thick * c * (1.48 * sqrt(q) - .63 * q - 1.76 * q * q + 1.42 * q ** 3 - .51 * q ** 4) * 1.4, up = (v < .5 ? .45 : -1) * th - .05 * c * sin(PI * q)
      const zz = c * (.5 - q), y = up + sag * -(x * x) + sag
      return [x * half, Y + dy + y + -zz * sin(tl), Z + dz + zz * cos(tl) - sw * x * x]
    }
    add(g, sheet(48, 28, (u, v) => section(u, v, chord, 0, 0, tilt)), m)
    if (second) add(g, sheet(48, 20, (u, v) => section(u, v, chord * .45, chord * .3, -chord * .62, tilt + .45)), second === true ? m : second)
    if (gurney) { const p = i => section(i, .5, chord, .006, -.002, tilt); tube(g, gurney, Array.from({length: 21}, (_, i) => p(i / 20)), .006) }
    both(s => {
      if (ends !== 'none') {
        const c = chord * (second ? 1.55 : 1.18), shapes = {
          box: [[-.5, -.38], [.42, -.38], [.5, -.2], [.5, .32], [-.38, .32], [-.5, .2]], fin: [[-.62, -.5], [-.3, -.62], [.5, -.12], [.5, .16], [-.4, .5], [-.62, .4]],
          round: Array.from({length: 24}, (_, i) => { const a = i * PI / 12; return [.5 * sign(cos(a)) * abs(cos(a)) ** .6, .33 * sign(sin(a)) * abs(sin(a)) ** .7] }), blade: [[-.56, -.95], [-.3, -.95], [.5, -.05], [.46, .2], [-.56, .24]]}
        const q = plate(shapes[ends].map(([a, b]) => [a * c, b * c * .72]), .014); q.rotateY(-PI / 2)
        mesh(g, q, plateM, s * half, Y + (second ? .02 : 0), Z - (second ? chord * .16 : 0) - sw)
      }
      for (const X of posts === 'twin' ? [px, px * .55] : [px]) {
        const zb = Z + .05, yb = (body.top(s * X, zb, boxy ? cap : roofY - .02) ?? y0) - .012
        if (posts === 'swan') {
          const yb2 = (body.top(s * X, Z + .2, boxy ? cap : roofY - .02) ?? y0) - .012
          const pts = [[Z + .22, yb2], [Z + .235, yb2 + (Y - yb2) * .55], [Z + .17, Y + .085], [Z + .02, Y + .09], [Z - .05, Y + .03]]
          for (const d of [-.007, .007]) tube(g, postM, pts.map(([z, y]) => [s * X + d, y, z]), .016)
        } else {
          const lean = posts === 'side' ? -.02 : .05
          const q = plate([[zb - .075, yb], [zb + .085, yb], [Z + .05, Y - .012], [Z - .06, Y - .018]].map(([z, y]) => [z + lean * 0, y]), .016); q.rotateY(-PI / 2)
          mesh(g, q, postM, s * X, 0, 0); box(g, black, s * X, yb + .012, zb, .06, .018, .2)
        }
      }
    })
  }
  // Slats down the rear window.
  k.louvres = (g, m, n = 6) => {
    const {at} = edgeRow(), zt = at(0)[1]
    let a = null, b = null
    for (let z = zr - .3; z < zf; z += .03) { const y = body.top(0, z); if (y > deckY + .07 && a === null) a = z; if (y > roofY - .035) { b = z; break } }
    if (a === null || b === null) { a = zt + .2; b = a + .6 }
    const halfAt = t => mix(.58, .5, t) * wide / .9
    for (let i = 0; i < n; i++) {
      const t = (i + .35) / n, z = mix(a, b, t), h = halfAt(t), len = (b - a) / n * 1.05
      add(g, sheet(20, 4, (u, v) => { const x = (2 * u - 1) * h, zz = z + len * (.5 - v); return [x, (body.top(x, z + len * .5) ?? roofY) + .018 + .02 * v * 1.6, zz] }), m)
      both(s => box(g, black, s * h, (body.top(s * h, z) ?? roofY) + .018, z, .016, .03, len))
    }
  }
  // Rails and slats on the roof or boot lid; returns the height to load things on.
  k.rack = (g, m, {a, b, half = .5, high = .09, slats = 5, basket = 0, r = .014, limit = 9} = {}) => {
    const y = max(...[a, (a + b) / 2, b].map(z => body.top(half * .8, z, limit) ?? topY), ...[a, b].map(z => body.top(0, z, limit) ?? topY)) + high
    both(s => {
      tube(g, m, Array.from({length: 9}, (_, i) => [s * half, y, mix(a, b, i / 8)]), r)
      if (basket) tube(g, m, Array.from({length: 9}, (_, i) => [s * half, y + basket, mix(a, b, i / 8)]), r)
      for (const z of [a + .06, (a + b) / 2, b - .06]) { const f = (body.top(s * half, z, limit) ?? topY) - .01; box(g, black, s * half, f + .01, z, .06, .022, .08); tube(g, m, [[s * half, f, z], [s * half, (f + y) / 2, z], [s * half, y + basket, z]], r * .9) }
    })
    for (let i = 0; i < slats; i++) { const z = mix(a, b, i / (slats - 1)); tube(g, m, [[-half, y, z], [0, y, z], [half, y, z]], r * .8) }
    if (basket) for (const z of [a, b]) tube(g, m, [[-half, y + basket, z], [0, y + basket, z], [half, y + basket, z]], r)
    return y + r
  }
  k.can = (g, m, x, y, z, turn = 0) => { const q = new T.Group(); g.add(q); q.position.set(x, y, z); q.rotation.y = turn; box(q, m, 0, .2, 0, .16, .4, .32); box(q, black, 0, .42, -.02, .03, .03, .2); box(q, black, 0, .42, .11, .05, .05, .05); for (const s of [-1, 1]) for (const r of [-.6, .6]) box(q, m, s * .083, .2, 0, .008, .035, .34).rotation.x = r }
  k.pod = (g, x, y, z, r, glow = bulbs, shell = black, e = 1) => { const q = new T.CylinderGeometry(r, r * .72, r * .9, 28); q.rotateX(e * PI / 2); mesh(g, q, shell, x, y, z); const c = new T.CircleGeometry(r * .9, 28); if (e < 0) c.rotateY(PI); mesh(g, c, glow, x, y, z + e * (r * .45 + .003)); ring(g, shell === chrome ? chrome : silver, x, y, z + e * r * .45, r * .95, r * .07) }

  // ---- ends of the car
  const ends = u => min(1, .25 + min(u, 1 - u) * 14)
  k.band = (g, e, m, y, section, {part = 1, thin = ends, top = null} = {}) => {
    let p = outline(y, e); if (top !== null) { const h = outline(top, e); p = p.map((q, i) => ({...q, high: h[i]})) } const cut = (1 - part) / 2, n = p.length - 1
    p = p.slice(Math.round(cut * n), n + 1 - Math.round(cut * n)).map((q, i, l) => ({...q, u: i / (l.length - 1)}))
    add(g, sweep(p, section, thin), m); return p
  }
  // A chin: a rounded lip that follows the bumper round to the wheels.
  k.chin = (g, e, m, {out = .03, high = .09, y = low, edge = null, part = 1} = {}) => {
    k.band(g, e, m, y + .03, [[-.03, y + high, 1], [.007, y + high, 1], [out * .55, y + high * .45], [out, y], [out * .92, y - .016], [-.05, y - .016]], {part, top: y + high})
    if (edge) k.band(g, e, edge, y + .03, [[-.02, y - .015], [out + .006, y - .015], [out + .006, y - .026], [-.02, y - .026]], {part})
  }
  // A flat blade, with rods up to the bumper and fences at its ends.
  k.blade = (g, e, m, {out = .1, y = low - .02, thick = .013, rods = 0, rodAt = .36, fence = 0, edge = null, part = 1} = {}) => {
    const p = k.band(g, e, m, y + .05, [[-.12, y + thick], [out - .01, y + thick], [out, y + thick / 2], [out - .01, y], [-.12, y]], {part, thin: u => min(1, .35 + min(u, 1 - u) * 7)})
    if (edge) k.band(g, e, edge, y + .05, [[out - .012, y + thick + .002], [out + .003, y + thick + .002], [out + .003, y - .002], [out - .012, y - .002]], {part, thin: u => min(1, .35 + min(u, 1 - u) * 7)})
    for (let i = 0; i < rods; i++) both(s => { const x = s * rodAt * (i + 1) / rods, z = e > 0 ? body.nose(x, y + .2) : body.tail(x, y + .2), q = p.reduce((a, b) => abs(b.x - x) < abs(a.x - x) ? b : a); tube(g, silver, [[x, y + .02, q.z + e * out * .75], [x, y + .11, mix(q.z + e * out * .75, z ?? q.z, .5)], [x, y + .2, z ?? q.z]], .0065); oval(g, black, x, y + .02, q.z + e * out * .75, .012, .012, .012) })
    if (fence) both(s => { const q = p.reduce((a, b) => abs(b.u - (s > 0 ? .9 : .1)) < abs(a.u - (s > 0 ? .9 : .1)) ? b : a); const f = plate([[-.12, 0], [.1, 0], [.1, fence * .5], [-.12, fence]], .01); f.rotateY(-PI / 2); mesh(g, f, m, q.x + q.nx * out * .55, y, q.z) })
  }
  // Small winglets on the corners.
  k.canards = (g, m, {n = 2, y = low + .16, gap = .1, out = .1, long = .3, e = 1} = {}) => {
    for (let i = 0; i < n; i++) both(s => {
      const Y = y + i * gap, p = outline(Y, e), n0 = p.length - 1, a = .1 + .015 * i, b = a + long / 3.2, half = .006
      const at = (u, o, dy) => { const f = mix(a, b, u) * n0, i0 = f | 0, q0 = p[s > 0 ? n0 - i0 : i0], q1 = p[s > 0 ? n0 - i0 - 1 : i0 + 1], t = f - i0; return [mix(q0.x, q1.x, t) + q0.nx * o, Y + .07 * (1 - u) ** 1.4 + dy, mix(q0.z, q1.z, t) + q0.nz * o] }
      const reach = u => out * (.35 + .65 * (1 - u)) * min(1, u * 12 + .25)
      const ring = [[-.02, half], [0, half], [1, half * .5], [1, -half * .5], [0, -half], [-.02, -half]]
      add(g, sheet(18, 5, (u, v) => { const [o, dy] = ring[Math.round(v * 5)], w = reach(u); return at(u, o > 0 ? w : o - .012, dy + (o > 0 ? .012 : 0)) }), m)
      tube(g, m, Array.from({length: 9}, (_, j) => { const q = at(j / 8, reach(j / 8), .016); return q }), .0055)
    })
  }
  // A dark opening moulded to the bumper, with bars, mesh or teeth in it.
  k.mouth = (g, e, {x = 0, y, w, h, m = black, bars = 0, barM = silver, frame: fr = null, mesh: net = 0, lean = 0} = {}) => {
    const surf = (a, b, d) => { const X = x + a * w + lean * b * h * sign(x), Y = y + b * h, z = e > 0 ? body.nose(X, Y) : body.tail(X, Y); return [X, Y, (z ?? (e > 0 ? front : rear)) + e * d] }
    const grid = [], nx = 22, ny = 6; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) grid.push(surf(2 * i / nx - 1, 2 * j / ny - 1, 0))
    const f = (a, b, d) => { const u = (a + 1) / 2 * nx, v = (b + 1) / 2 * ny, i = min(nx - 1, u | 0), j = min(ny - 1, v | 0), s = u - i, t = v - j, q = (I, J, c) => grid[J * (nx + 1) + I][c]; const at = c => mix(mix(q(i, j, c), q(i + 1, j, c), s), mix(q(i, j + 1, c), q(i + 1, j + 1, c), s), t); return [at(0), at(1), at(2) + e * d] }
    const soft = (a, b) => [a * (1 - .1 * b ** 6), b * (1 - .12 * a ** 8)]
    add(g, sheet(nx, ny, (u, v) => f(...soft(2 * u - 1, 2 * v - 1), .008)), m)
    for (let i = 0; i < bars; i++) { const b = bars === 1 ? 0 : mix(-.72, .72, i / (bars - 1)); tube(g, barM, Array.from({length: 13}, (_, j) => f(...soft(mix(-.97, .97, j / 12), b), .014)), .0055) }
    if (net) for (let i = 0; i < net; i++) for (const d of [-1, 1]) { const a = mix(-.9, .9, i / (net - 1)); tube(g, barM, [f(max(-.95, min(.95, a - d * h / w * .8)), -.86, .012), f(a, 0, .012), f(max(-.95, min(.95, a + d * h / w * .8)), .86, .012)], .0032) }
    if (fr) tube(g, fr, Array.from({length: 49}, (_, i) => { const a = i / 48 * 2 * PI, c = cos(a), s = sin(a), r = (abs(c) ** 7 + abs(s) ** 7) ** (-1 / 7); return f(max(-1, min(1, c * r)), max(-1, min(1, s * r)), .012) }), .0095)
  }
  // Under-tail panel: a dark insert that follows the bumper, with fins standing out of it and a floor lip below.
  k.diffuser = (g, m, {fins = 5, w = .56, high = .17, finM = m, tunnels = false, long = .3, lamp = false, y = low, over = id === 'skynix' ? .065 : 0} = {}) => {
    const y0 = y - .012, y1 = y + high, N = 28, H = 8, top = [], grid = []
    for (let i = 0; i <= N; i++) { const x = (2 * i / N - 1) * w; top.push(body.tail(x, y1) ?? rear) }
    for (let j = 0; j <= H; j++) for (let i = 0; i <= N; i++) { const yy = mix(y1, y0, j / H), x = (2 * i / N - 1) * w, z = body.tail(x, yy), up = j ? grid[(j - 1) * (N + 1) + i] : top[i]; grid.push(z === null ? up + .004 : min(z, up + .03)) }
    // Factory fins under the bumper must not show through.
    for (let j = 0; j <= H; j++) { const r = grid.slice(j * (N + 1), (j + 1) * (N + 1)); r.forEach((_, i) => { const w = r.slice(max(0, i - 3), i + 4).sort((a, b) => a - b); grid[j * (N + 1) + i] = w[w.length >> 1] - over }) }
    const zAt = (x, yy) => { const u = min(N, max(0, (x / w + 1) / 2 * N)), v = min(H, max(0, (y1 - yy) / (y1 - y0) * H)), i = min(N - 1, u | 0), j = min(H - 1, v | 0), s = u - i, q = v - j, G = (a, b) => grid[b * (N + 1) + a]; return mix(mix(G(i, j), G(i + 1, j), s), mix(G(i, j + 1), G(i + 1, j + 1), s), q) }
    const narrow = v => 1 - .1 * v ** 3 // v: 0 at the bottom, 1 at the top
    const P = (u, v, o) => { const x = (2 * u - 1) * w * narrow(v), yy = mix(y0, y1, v * (1 - .16 * abs(2 * u - 1) ** 6)); return [x, yy, zAt(x, yy) - o] }
    add(g, sheet(40, 8, (u, v) => P(u, v, .009)), fins ? black : m)
    // The frame round it.
    tube(g, m, [...Array.from({length: 7}, (_, i) => P(0, i / 6, .012)), ...Array.from({length: 25}, (_, i) => P((i + 1) / 26, 1, .012)), ...Array.from({length: 7}, (_, i) => P(1, 1 - i / 6, .012))], .0095)
    if (tunnels) both(s => { const c = .27, r = .2; tube(g, finM, Array.from({length: 25}, (_, i) => { const a = PI * i / 24; return P(.5 + s * (c - .02) + r * Math.cos(a) * .98, max(.02, .8 * sin(a) ** .55), .02) }), .009) })
    // The floor sticks out a little below.
    const floor = [[-.05, .004], [.03 + long * .08, .004], [.03 + long * .08, -.012], [-.05, -.012]]
    const path = Array.from({length: 33}, (_, i) => { const x = (2 * i / 32 - 1) * w; return {x, z: zAt(x, y0), nx: 0, nz: -1, u: i / 32} })
    add(g, sweep(path, floor.map(([o, h]) => [o, y0 + h]), u => min(1, .4 + min(u, 1 - u) * 8)), m)
    for (let i = 0; i < fins; i++) {
      const x = fins === 1 ? 0 : mix(-w * .84, w * .84, i / (fins - 1)); if (lamp && abs(x) < .05) continue
      const pts = [], reach = v => (.075 - .055 * v ** .8)
      for (let j = 0; j <= 6; j++) pts.push([zAt(x, mix(y0, y1, j / 6 * .9)) + .01, mix(y0 - .01, y1, j / 6 * .9)])
      for (let j = 6; j >= 0; j--) pts.push([zAt(x, mix(y0, y1, j / 6 * .9)) - reach(j / 6), mix(y0 - .01, y1, j / 6 * .9)])
      const q = plate(pts, .011, .002); q.rotateY(-PI / 2); q.translate(x, 0, 0); add(g, q, finM)
    }
    if (lamp) { const z = zAt(0, y0 + high * .5); box(g, black, 0, y0 + high * .5, z - .02, .12, .07, .05); box(g, mats.glow, 0, y0 + high * .5, z - .047, .09, .044, .008) }
  }
  // Tubes across the nose or tail. hoop: height of the loop over the grille.
  k.bar = (g, e, m, {y = low + .28, out = .1, r = .032, w = .92, hoop = 0, hoopW = .42, uprights = 2, rings = 0, skid = null, mounts = true} = {}) => {
    const zAt = x => { let b = null; for (const h of [0, .08, -.08]) { const q = e > 0 ? body.nose(x, y + h) : body.tail(x, y + h); if (q !== null && (b === null || (q - b) * e > 0)) b = q } return (b ?? (e > 0 ? front : rear)) }
    const mid = zAt(0) + e * out, half = wide * w, line = t => { const x = (2 * t - 1) * half, f = abs(2 * t - 1); return [x, y, mid - e * .13 * f ** 5 - e * .05 * f * f] }
    tube(g, m, Array.from({length: 25}, (_, i) => line(i / 24)), r)
    if (hoop) tube(g, m, Array.from({length: 25}, (_, i) => { const t = 2 * i / 24 - 1; return [t * hoopW, y + hoop * (1 - abs(t) ** 6), mid + e * (.012 - .05 * (1 - abs(t) ** 6))] }), r * .86)
    for (let i = 0; i < uprights; i++) both(s => { const x = s * hoopW * (i + 1) / (uprights + (hoop ? .7 : 0)), h = hoop || -.18; tube(g, m, [[x, y, mid], [x, y + h * .5, mid - e * .02], [x, y + h * .97, mid - e * (hoop ? .035 : .06)]], r * .7) })
    if (rings) both(s => { const q = ring(g, m, s * wide * .66, y + rings, mid - e * .09, .125, r * .5); q.rotation.y = s * .12 })
    if (mounts) both(s => box(g, black, s * .34, y - .02, mid - e * out * .55, .05, .09, out * 1.1 + .08))
    if (skid) { add(g, sheet(16, 8, (u, v) => { const x = (2 * u - 1) * (.44 - .1 * v); return [x, mix(y - .03, low - .02, v), mid - e * (.01 + .3 * v ** 1.6)] }), skid); for (let i = -2; i <= 2; i++) box(g, black, i * .13, y - .12, mid - e * .055, .03, .1, .012).rotation.x = e * .35 }
  }
  k.over = (g, e, m, {y, x = .34, h = .2, out = .05} = {}) => both(s => { const z = (e > 0 ? body.nose(s * x, y) : body.tail(s * x, y)) + e * out; box(g, m, s * x, y, z, .06, h, .07); box(g, black, s * x, y, z + e * .037, .026, h * .8, .012) })
  k.flaps = (g, m, {rearOnly = false, w = .24, h = .28, mark = null} = {}) => { for (const z of rearOnly ? [zr] : [zr, zf]) both(s => { const X = s * (wide - .1), q = box(g, m, X, low + h * .36, z - R - .1, w, h, .012); q.rotation.x = .06; if (mark) box(g, mark, X, low + .03, z - R - .108, w * .8, .03, .012) }) }

  // ---- flanks, between the wheels
  const a = zr + arch + .02, b = zf - arch - .02, sideX = (z, y) => body.side(z, y) ?? wide
  let flankRow; const flank = () => flankRow ??= Array.from({length: 25}, (_, i) => { const z = mix(a, b, i / 24); return {x: max(...[-.03, 0, .03, .06, .09].map(h => sideX(z, low + h)), sideX(z, low + .13) - .02), z, nx: 1, nz: 0, u: i / 24} })
  const flip = (p, s) => p.map(q => ({...q, x: q.x * s, nx: s}))
  Object.assign(k, {a, b, sideX})
  k.sill = (g, m, section, {thin = u => min(1, .3 + min(u, 1 - u) * 9)} = {}) => both(s => add(g, sweep(flip(flank(), s), section, thin), m))
  k.skirt = (g, m, {out = .045, high = .12, y = low, edge = null, kick = 0} = {}) => {
    k.sill(g, m, [[-.03, y + high], [.004, y + high], [out * .5, y + high * .5], [out, y - .005], [out * .9, y - .022], [-.05, y - .022]], {thin: u => (kick ? 1 + kick * (1 - ease(min(1, u * 3.4))) : 1) * min(1, .3 + min(u, 1 - u) * 9)})
    if (edge) k.sill(g, edge, [[-.02, y - .021], [out + .007, y - .021], [out + .007, y - .033], [-.02, y - .033]])
  }
  k.board = (g, m, {out = .1, y = low - .02, thick = .013, fence = 0, edge = null, rods = 0} = {}) => {
    k.sill(g, m, [[-.1, y + thick], [out, y + thick], [out, y], [-.1, y]], {thin: u => min(1, .55 + (1 - u) * 1.2, .4 + (1 - u) * 6)})
    if (edge) k.sill(g, edge, [[out - .012, y + thick + .002], [out + .003, y + thick + .002], [out + .003, y - .002], [out - .012, y - .002]], {thin: u => min(1, .55 + (1 - u) * 1.2, .4 + (1 - u) * 6)})
    const q0 = flank()
    if (fence) both(s => { const q = q0[2], f = plate([[-.13, 0], [.16, 0], [.02, fence * .7], [-.13, fence]], .01); f.rotateY(-PI / 2); mesh(g, f, m, s * (q.x + out * .8), y, q.z) })
    for (let i = 0; i < rods; i++) both(s => { const q = q0[Math.round(mix(5, 20, rods === 1 ? .5 : i / (rods - 1)))]; tube(g, silver, [[s * (q.x + out * .75), y + .012, q.z], [s * (q.x + out * .35), y + .06, q.z], [s * (q.x - .006), y + .11, q.z]], .0055) })
  }
  k.fins = (g, m, {n = 3, h = .13, out = .05, at: t0 = 0, gap = .085} = {}) => both(s => { for (let i = 0; i < n; i++) { const z = a + .05 + t0 + i * gap, q = plate([[-.03, 0], [.045, 0], [.015, h], [-.045, h]], .012); q.rotateY(0); const f = mesh(g, plate([[0, 0], [out, .015], [out * .8, h], [0, h + .02]].map(([x, y]) => [x * s, y]), .012), m, s * (sideX(z, low + .1) - .006), low - .01, z); f.rotation.x = -.35 } })
  // Tubes to step on, or to slide over rocks.
  k.steps = (g, m, {r = .04, out = .1, y = low, twin = false, pads = 0, drop = .02} = {}) => both(s => {
    const X = max(...flank().slice(8, 17).map(q => q.x)) + out
    const rail = (o, h, q) => tube(g, m, [[s * (X - out), h, a + .02], [s * (X + o - .012), h, a + .1], ...Array.from({length: 5}, (_, i) => [s * (X + o), h, mix(a + .2, b - .2, i / 4)]), [s * (X + o - .012), h, b - .1], [s * (X - out), h, b - .02]], q)
    rail(0, y - drop, r); if (twin) rail(-.075, y - drop + .012, r * .7)
    for (const t of [.2, .5, .8]) { const z = mix(a, b, t); tube(g, black, [[s * (X - out - .06), y + .07, z], [s * (X - out * .5), y + .01, z], [s * X, y - drop, z]], r * .5) }
    for (let i = 0; i < pads; i++) { const z = mix(a + .32, b - .3, pads === 1 ? .5 : i / (pads - 1)); box(g, black, s * (X - .02), y - drop + r * .86, z, .13, .016, .3); for (let j = -3; j <= 3; j++) box(g, silver, s * (X - .02), y - drop + r * .86 + .009, z + j * .036, .1, .005, .009) }
  })
  // Exhausts that run along the sill.
  k.sidepipes = (g, m, {r = .038, n = 1, shield = true, y = low + .03} = {}) => both(s => { const X = max(...flank().slice(8, 17).map(q => q.x)) + r + .004
    for (let i = 0; i < n; i++) { const yy = y + i * r * 2.1; tube(g, m, [[s * (X - .09), yy + .05, b - .02], [s * (X - .01), yy + .01, b - .13], ...Array.from({length: 6}, (_, j) => [s * X, yy, mix(b - .25, a + .22, j / 5)]), [s * (X + .012), yy, a + .13], [s * (X + .055), yy - .005, a + .06]], r); const e = ring(g, chrome, s * (X + .055), yy - .005, a + .058, r, .005); e.rotation.y = s * -.75; const c = mesh(g, new T.CircleGeometry(r * .9, 20), black, s * (X + .056), yy - .005, a + .057); c.rotation.y = s * -.75 + PI }
    if (shield) for (let j = 0; j < 9; j++) box(g, silver, s * (X + r * .72), y + (n - 1) * r, mix(a + .32, b - .36, j / 8), .012, r * 1.2 * n, .05)
  })

  // ---- exhaust ends
  k.tip = (g, x, y, z, {r = .05, shape = 'round', m = silver, long = .16, cut = 0, up = 0, out = 0, rim = chrome} = {}) => {
    const n = {round: 32, hex: 6, square: 4, oval: 32, flat: 32}[shape] || 32, sq = shape === 'square', wide = shape === 'oval' ? 1.5 : shape === 'flat' ? 2.1 : sq ? 1.35 : 1, tall = shape === 'oval' ? .84 : shape === 'flat' ? .62 : 1
    const at = (a, rr, d) => { let c = cos(a), s = sin(a); if (sq) { const q = (abs(c) ** 6 + abs(s) ** 6) ** (-1 / 6); c *= q; s *= q } return [c * rr * wide, s * rr * tall, d - cut * s * rr * 1.1] }
    const q = new T.Group(); g.add(q); q.position.set(x, y, z); q.rotation.set(up, out, 0)
    const N = shape === 'hex' ? 6 : 32, wall = (r0, r1, d0, d1, mm) => mesh(q, sheet(N, 1, (u, v) => at(2 * PI * u + (shape === 'hex' ? PI / 6 : 0), v ? r1 : r0, v ? d1 : d0)), mm, 0, 0, 0)
    wall(r * .86, r, long, long * .35, m); wall(r, r * 1.03, long * .35, -.02, m); wall(r * 1.03, r * .86, -.02, -.012, rim); wall(r * .86, r * .8, -.012, .05, black)
    mesh(q, sheet(N, 1, (u, v) => at(2 * PI * u + (shape === 'hex' ? PI / 6 : 0), v ? .0001 : r * .82, .046)), black, 0, 0, 0)
  }

  // ---- wheels. s: which side; the face looks along +x * s. Radii are for a wheel of .337 m.
  k.wheel = (g, s, spec, main) => {
    const {kind, n = 5, w = .05, w1 = w * .7, twist = 0, dish = .02, lip = main, bolts = 0, cap = 'cone', capM = black, second = main, face = .142, hub = .052} = spec
    // Sunk towards the middle; a deep wheel keeps its spokes back behind a wide polished barrel.
    const {deep: sunk} = spec, Ro = sunk ? .177 : .2125, X = r => sunk ? face - .02 + .006 * r / Ro : face - dish * ease(min(1, max(0, 1 - (r - .03) / .2)))
    // One spoke: a bar that tapers, twists and has bevelled shoulders.
    const bar = (a, r0, r1, wa, wb, tw = 0, m = main, deep = .034, lift = 0, bow = 0) => {
      const S = 8, pos = [], idx = [], cs = [[-.5, -1], [-.5, -.25], [-.3, 0], [.3, 0], [.5, -.25], [.5, -1]]
      for (let i = 0; i <= S; i++) { const t = i / S, r = mix(r0, r1, t), ang = a + tw * t + bow * sin(PI * t), ww = mix(wa, wb, t) + .3 * wb * max(0, t - .85) / .15 + .006 * max(0, .16 - t) / .16, x = X(r) + lift
        for (const [c, d] of cs) { const o = c * ww, xx = x + d * deep; pos.push(s * xx, r * cos(ang) - o * sin(ang), r * sin(ang) + o * cos(ang)) } }
      const p2 = [], K = cs.length
      for (let c = 0; c + 1 < K; c++) { const base = p2.length / 3; for (let i = 0; i <= S; i++) for (const q of [c, c + 1]) p2.push(...pos.slice((i * K + q) * 3, (i * K + q) * 3 + 3)); for (let i = 0; i < S; i++) { const q = base + i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3) } }
      add(g, geometry(p2, idx), m)
    }
    const lathe = (rows, m, seg = 48) => add(g, sheet(seg, rows.length - 1, (u, v) => { const [r, x] = rows[Math.round(v * (rows.length - 1))], q = 2 * PI * u; return [s * x, r * cos(q), r * sin(q)] }), m)
    const disc = (holes, m, x, deep = .012, r = .205) => { const sh = new T.Shape(); sh.absarc(0, 0, r, 0, 2 * PI); const q = plate(sh, deep, .002, holes); q.rotateY(s * PI / 2); mesh(g, q, m, s * x, 0, 0) }
    const hole = (r, a, rx, ry = rx) => { const p = new T.Path(); p.absellipse(r * cos(a), r * sin(a), rx, ry, 0, 2 * PI, true, a); return p }
    const J = Array.from({length: n}, (_, i) => 2 * PI * i / n)
    if (kind === 'star' || kind === 'convex') for (const a of J) bar(a, hub * .7, Ro, w, w1, twist)
    if (kind === 'twin') for (const a of J) for (const d of [-1, 1]) bar(a + d * (spec.gap ?? .13), hub * .7, Ro, w * .55, w1 * .55, d * twist)
    if (kind === 'fork') for (const a of J) { bar(a, hub * .7, .125, w, w * .9); for (const d of [-1, 1]) bar(a, .112, Ro, w * .62, w1 * .6, d * (spec.spread ?? .3)) }
    if (kind === 'mesh') for (const a of J) for (const d of [-1, 1]) bar(a, hub * .8, Ro, w, w1, d * (spec.spread ?? .5), main, .022, d > 0 ? 0 : -.006)
    if (kind === 'turbine') for (const a of J) bar(a, hub * .8, Ro, w, w1, twist, main, .03, 0, spec.bow ?? .14)
    if (kind === 'wire') { for (const a of J) for (const d of [-1, 1]) { const b = a + d * .5; tube(g, main, [[s * (face - .002 - (d > 0 ? .02 : 0)), .038 * cos(a), .038 * sin(a)], [s * (face - .02), .205 * cos(b), .205 * sin(b)]], .0026) } }
    if (kind === 'steel') { disc(J.map(a => hole(.158, a, spec.hole ?? .024, spec.hole1 ?? spec.hole ?? .024)), main, face - .014, .012); lathe([[.06, face - .008], [.075, face + .001], [.1, face + .001], [.115, face - .008]], main) }
    if (kind === 'aero') { disc(J.map(a => { const p = new T.Path(), r0 = spec.in ?? .11, r1 = .19, h = (spec.open ?? .3) * PI / n, q = twist; p.moveTo(r0 * cos(a - h * .6), r0 * sin(a - h * .6)); p.lineTo(r0 * cos(a + h * .6), r0 * sin(a + h * .6)); p.lineTo(r1 * cos(a + h + q), r1 * sin(a + h + q)); p.lineTo(r1 * cos(a - h + q), r1 * sin(a - h + q)); p.closePath(); return p }), main, face - .014, .014, .212) }
    if (kind === 'petal') { disc(J.map(a => hole(.135, a, .052, spec.petal ?? .034)), main, face - .015, .016, .21) }
    if (kind === 'cover') { lathe([[.0, face + .004], [.05, face + .004], [.07, face - .006], [.12, face - .012], [.165, face - .004], [.2, face - .016], [.215, face - .02]], main); for (const a of J) tube(g, second, [[s * (face - .006), .135 * cos(a), .135 * sin(a)], [s * (face - .003), .165 * cos(a), .165 * sin(a)], [s * (face - .012), .192 * cos(a), .192 * sin(a)]], .0055) }
    if (kind === 'none') lathe([[.0, face - .05], [.214, face - .05]], black)
    // The barrel edge, polished or painted.
    if (sunk) lathe([[.172, face - .034], [.176, face - .016], [.186, face - .014], [.192, face - .026], [.206, face - .024], [.2125, face - .004], [.2175, face - .001], [.223, face - .006], [.225, face - .02]], lip)
    else lathe([[.2, face - .05], [.2055, face - .02], [.2125, face - .006], [.2175, face - .003], [.223, face - .008], [.225, face - .022]], lip)
    if (bolts) for (let i = 0; i < bolts; i++) { const q = 2 * PI * i / bolts, c = new T.CylinderGeometry(.0048, .0048, .009, 6); c.rotateZ(PI / 2); mesh(g, c, spec.boltM || silver, s * (sunk ? face - .013 : face - .002), (sunk ? .181 : .2115) * cos(q), (sunk ? .181 : .2115) * sin(q)) }
    if (cap === 'cone') lathe([[.0, X(.0) + .014], [.022, X(0) + .012], [.031, X(0) + .002], [.033, X(0) - .02]], capM, 28)
    if (cap === 'nut') { const c = new T.CylinderGeometry(.026, .03, .03, 6); c.rotateZ(PI / 2); mesh(g, c, capM, s * (X(0) + .012), 0, 0) }
    if (cap === 'spinner') { lathe([[.0, X(0) + .034], [.012, X(0) + .032], [.024, X(0) + .012], [.04, X(0) - .01]], capM, 28); for (const q of [0, PI]) { const c = mesh(g, plate([[-.01, 0], [.01, 0], [.007, .062], [-.007, .062]], .012), capM, s * (X(0) + .018), 0, 0); c.rotation.set(q + .4, PI / 2, 0, 'XYZ') } }
    if (cap === 'dome') lathe([[.0, X(0) + .03], [.03, X(0) + .026], [.052, X(0) + .008], [.056, X(0) - .02]].map(([r, x]) => [r * (spec.big || 1), x]), capM, 32)
    if (cap === 'hub') { lathe([[.0, X(0) + .03], [.028, X(0) + .03], [.034, X(0) + .022], [.036, X(0) - .02]], capM, 28); for (let i = 0; i < 6; i++) { const q = i * PI / 3, c = new T.CylinderGeometry(.007, .007, .016, 6); c.rotateZ(PI / 2); mesh(g, c, silver, s * (X(0) + .004), .05 * cos(q), .05 * sin(q)) } }
    if (spec.wall) add(g, sheet(64, 1, (u, v) => { const r = v ? spec.wall[1] : spec.wall[0], q = 2 * PI * u; return [s * .1288, r * cos(q), r * sin(q)] }), spec.wallM || mats.white)
    if (hub && !['wire', 'cover', 'steel', 'none'].includes(kind)) lathe([[.036, X(.03) + .003], [hub * .92, X(.03) - .002], [hub, X(.03) - .03]], main, 32)
  }
  return k
}
