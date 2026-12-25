// Small sculpting kit for the traffic, people and animals. Space: x left, y up, z forward, metres.
// A model is a list of pieces {kind, p, n, i, c, s, uv}: kind is paint, glass, surface, brake, head, glow or picture;
// c holds a colour and s metalness and roughness for every point.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {MeshoptSimplifier as mesher} from 'three/addons/libs/meshopt_simplifier.module.js'
await mesher.ready
export const V = (x, y, z) => new T.Vector3(x, y, z)
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export {smooth}

export class Model {
  pieces = []
  constructor(marks) { this.marks = marks }
  // look: {c: 0xrrggbb, m: metalness, r: roughness}
  add(kind, g, look = {}) {
    const p = Float32Array.from(g.p), n = Float32Array.from(g.n), i = Uint32Array.from(g.i), count = p.length / 3
    const tone = new T.Color(look.c ?? 0xffffff), c = g.c ? Float32Array.from(g.c) : new Float32Array(count * 3), s = new Float32Array(count * 2)
    for (let k = 0; k < count; k++) { if (!g.c) tone.toArray(c, k * 3); s[k * 2] = look.m ?? 0; s[k * 2 + 1] = look.r ?? .6 }
    const piece = {kind, p, n, i, c, s}
    if (g.uv) piece.uv = Float32Array.from(g.uv)
    this.pieces.push(piece); return this
  }
  // The same on both sides.
  both(kind, make, look) { for (const side of [1, -1]) this.add(kind, make(side), look); return this }
  take(other, x = 0, y = 0, z = 0, turn = 0, scale = 1) {
    const m = new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromAxisAngle(V(0, 1, 0), turn), V(scale, scale, scale))
    for (const q of other.pieces) this.pieces.push(moved(q, m))
    return this
  }
  // A picture from the atlas on a flat plate: centre, size, and which way it faces.
  sign(id, x, y, z, w, h, yaw = 0, pitch = 0) {
    const [u0, v0, u1, v1] = this.marks[id], m = new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, 0, 'YXZ')), V(1, 1, 1))
    const q = {kind: 'picture', p: [], n: [], i: [0, 1, 2, 0, 2, 3], c: [], s: [], uv: []}
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { q.p.push((a - .5) * w, (b - .5) * h, 0); q.n.push(0, 0, 1); q.c.push(1, 1, 1); q.s.push(0, .5); q.uv.push(u0 + (u1 - u0) * a, v1 + (v0 - v1) * b) }
    this.pieces.push(moved({...q, p: Float32Array.from(q.p), n: Float32Array.from(q.n), i: Uint32Array.from(q.i), c: Float32Array.from(q.c), s: Float32Array.from(q.s), uv: Float32Array.from(q.uv)}, m)); return this
  }
}
export function moved(q, m) {
  const p = new Float32Array(q.p.length), n = new Float32Array(q.n.length), a = V(0, 0, 0), N = new T.Matrix3().getNormalMatrix(m), flip = m.determinant() < 0
  for (let k = 0; k < p.length; k += 3) { a.fromArray(q.p, k).applyMatrix4(m).toArray(p, k); a.fromArray(q.n, k).applyMatrix3(N).normalize().toArray(n, k) }
  const i = Uint32Array.from(q.i); if (flip) for (let k = 0; k < i.length; k += 3) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]]
  return {...q, p, n, i}
}

function plain(g) {
  if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()])
  return {p: g.attributes.position.array, n: g.attributes.normal.array, i: g.index.array}
}
export function place(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z); return plain(g)
}
export const box = (x, y, z, w, h, d, r = .02, rx = 0, ry = 0, rz = 0) => place(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), x, y, z, rx, ry, rz)
export const ball = (x, y, z, a, b = a, c = a, seg = 20) => place(new T.SphereGeometry(1, seg, Math.round(seg * .65)).scale(a, b, c), x, y, z)
export const rod = (x, y, z, r, len, axis = 'y', seg = 16, r2 = r) => place(new T.CylinderGeometry(r2, r, len, seg), x, y, z, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0)
// A profile of [radius, along] turned about the x axis (wheels) or y.
export function lathe(profile, seg = 32, axis = 'x', x = 0, y = 0, z = 0) {
  const g = new T.LatheGeometry(profile.map(([r, a]) => new T.Vector2(r, a)), seg), q = place(g, 0, 0, 0, 0, 0, axis === 'x' ? -Math.PI / 2 : 0)
  return shut(place(g, x, y, z))
}
// A pipe through points; radius is a number or one per point.
export function pipe(points, radius, seg = 10, steps = points.length * 5) {
  const line = new T.CatmullRomCurve3(points.map(p => V(...p)), false, 'centripetal'), many = Array.isArray(radius)
  const g = new T.TubeGeometry(line, steps, 1, seg), pos = g.attributes.position, mid = V(0, 0, 0), a = V(0, 0, 0)
  for (let s = 0; s <= steps; s++) {
    const t = s / steps; let r = radius
    if (many) { const f = t * (radius.length - 1), k = Math.min(radius.length - 2, Math.floor(f)); r = radius[k] + (radius[k + 1] - radius[k]) * (f - k) }
    line.getPointAt(t, mid)
    for (let j = 0; j <= seg; j++) { const k = s * (seg + 1) + j; a.fromBufferAttribute(pos, k).sub(mid).multiplyScalar(r).add(mid); pos.setXYZ(k, a.x, a.y, a.z) }
  }
  return plain(g)
}
// A grid of points f(u, v); wrap joins the last column to the first.
export function sheet(nx, ny, f, wrap = false) {
  const p = [], i = [], w = wrap ? nx : nx + 1
  for (let y = 0; y <= ny; y++) for (let x = 0; x < w; x++) p.push(...f(x / nx, y / ny))
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const a = y * w + x, b = y * w + (x + 1) % w, c = a + w, d = b + w; i.push(a, b, d, a, d, c) }
  return {p, i, n: normals(p, i)}
}
export function normals(p, i) {
  const n = new Float32Array(p.length), a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0)
  for (let k = 0; k < i.length; k += 3) {
    a.fromArray(p, i[k] * 3); b.fromArray(p, i[k + 1] * 3).sub(a); c.fromArray(p, i[k + 2] * 3).sub(a); b.cross(c)
    for (let j = 0; j < 3; j++) { n[i[k + j] * 3] += b.x; n[i[k + j] * 3 + 1] += b.y; n[i[k + j] * 3 + 2] += b.z }
  }
  for (let k = 0; k < n.length; k += 3) { const l = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1; n[k] /= l; n[k + 1] /= l; n[k + 2] /= l }
  return n
}
const turned = g => { const i = Array.from(g.i); for (let k = 0; k < i.length; k += 3) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]]; return {...g, i, n: Array.from(g.n, v => -v)} }
// Closed shapes: make the outside the outside.
export function shut(g) {
  let vol = 0; const {p, i} = g
  for (let k = 0; k < i.length; k += 3) {
    const [a, b, c] = [i[k] * 3, i[k + 1] * 3, i[k + 2] * 3]
    vol += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])
  }
  const g2 = {...g, n: normals(p, i)}; return vol < 0 ? turned(g2) : g2
}
export function facing(g, x, y, z) {
  let d = 0; for (let k = 0; k < g.n.length; k += 3) d += g.n[k] * x + g.n[k + 1] * y + g.n[k + 2] * z
  return d < 0 ? turned(g) : g
}

// Coachwork. Rows are [height, half width, rear, front]; the plan is a rounded rectangle whose corners are set by `power`.
// The same rules give the surface under a window or a stripe, so those lie exactly on the body.
export class Hull {
  constructor(rows, power = 7) { this.rows = rows; this.power = power }
  row(y) {
    const R = this.rows; if (y <= R[0][0]) return R[0]; if (y >= R.at(-1)[0]) return R.at(-1)
    const k = R.findIndex(r => r[0] >= y) - 1, a = R[Math.max(0, k - 1)], b = R[k], c = R[k + 1], d = R[Math.min(R.length - 1, k + 2)], h = c[0] - b[0], t = (y - b[0]) / h
    return b.map((v, j) => {
      if (!j) return y
      // Monotone cubic: no waves between the rows.
      const s1 = (c[j] - b[j]) / h, s0 = b[0] > a[0] ? (b[j] - a[j]) / (b[0] - a[0]) : s1, s2 = d[0] > c[0] ? (d[j] - c[j]) / (d[0] - c[0]) : s1
      const m0 = s0 * s1 <= 0 ? 0 : 2 * s0 * s1 / (s0 + s1), m1 = s1 * s2 <= 0 ? 0 : 2 * s1 * s2 / (s1 + s2)
      return v * (2 * t ** 3 - 3 * t * t + 1) + m0 * h * (t ** 3 - 2 * t * t + t) + c[j] * (3 * t * t - 2 * t ** 3) + m1 * h * (t ** 3 - t * t)
    })
  }
  mesh(around = 72, up = 34, cap = true) {
    const R = this.rows, lo = R[0][0], hi = R.at(-1)[0], levels = [...new Set([...R.map(r => r[0]), ...Array.from({length: up}, (_, k) => lo + (hi - lo) * k / (up - 1))])].sort((a, b) => a - b)
    const p = [], i = [], N = around
    const ring = (y, shrink = 1) => { const [, w, b, f] = this.row(y), e = 2 / this.power, m = (b + f) / 2, l = (f - b) / 2
      for (let k = 0; k < N; k++) { // points crowd at the corners, where the bend is
        const a = 2 * Math.PI * k / N, c = Math.cos(a), s = Math.sin(a), q = v => Math.sign(v) * Math.abs(v) ** e, X = q(c), Z = q(s)
        p.push(w * X * shrink, y, m + l * Z * shrink) } }
    for (const y of levels) ring(y)
    const rows = levels.length
    for (let y = 0; y + 1 < rows; y++) for (let k = 0; k < N; k++) { const a = y * N + k, b = y * N + (k + 1) % N; i.push(a, b, b + N, a, b + N, a + N) }
    if (cap) for (const [y, base] of [[lo, 0], [hi, (rows - 1) * N]]) { const [, , b, f] = this.row(y), at = p.length / 3; p.push(0, y, (b + f) / 2); for (let k = 0; k < N; k++) { const a = base + k, c = base + (k + 1) % N; base ? i.push(at, a, c) : i.push(at, c, a) } }
    return shut({p, i, n: []})
  }
  sideAt(y, z) { const [, w, b, f] = this.row(y), t = Math.min(.9999, Math.abs((z - (b + f) / 2) / ((f - b) / 2))); return w * (1 - t ** this.power) ** (1 / this.power) }
  endAt(x, y, front) { const [, w, b, f] = this.row(y), t = Math.min(.9999, Math.abs(x / w)), l = (f - b) / 2 * (1 - t ** this.power) ** (1 / this.power); return (b + f) / 2 + (front ? l : -l) }
  // A panel lying on the side or an end, `lift` metres proud, with rounded corners. Give its two corners.
  side(side, z0, z1, y0, y1, r = .04, lift = .006, n = 14) {
    return facing(sheet(n, 10, (u, v) => { const [z, y] = rounded(u, v, z0, z1, y0, y1, r); return [side * (this.sideAt(y, z) + lift), y, z] }), side, 0, 0)
  }
  end(front, x0, x1, y0, y1, r = .04, lift = .006, n = 22) {
    return facing(sheet(n, 10, (u, v) => { const [x, y] = rounded(u, v, x0, x1, y0, y1, r); return [x, y, this.endAt(x, y, front) + (front ? lift : -lift)] }), 0, 0, front ? 1 : -1)
  }
}
// The unit square onto a rectangle with round corners.
function rounded(u, v, x0, x1, y0, y1, r) {
  const w = (x1 - x0) / 2, h = (y1 - y0) / 2, b = v * 2 - 1, edge = Math.max(0, Math.abs(b) * h - (h - r)), cut = r - Math.sqrt(Math.max(0, r * r - edge * edge))
  return [(x0 + x1) / 2 + (u * 2 - 1) * (w - cut), (y0 + y1) / 2 + b * h]
}

// ---- living things: soft blobs melted together, then skinned with a mesh
export const cone = (a, b, ra, rb) => ({a, b, ra, rb})
export function flesh(parts, melt, step, paint) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
  for (const q of parts) for (const [e, r] of q.b ? [[q.a, q.ra], [q.b, q.rb]] : [[q.at, Math.max(...q.size)]]) for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], e[j] - r); hi[j] = Math.max(hi[j], e[j] + r) }
  const n = lo.map((l, j) => Math.ceil((hi[j] - l) / step) + 5), at = (k, j) => lo[j] + (k - 2) * step
  const field = (x, y, z) => {
    let d = 1e9
    for (const q of parts) {
      let e
      if (q.b) {
        const [ax, ay, az] = q.a, bx = q.b[0] - ax, by = q.b[1] - ay, bz = q.b[2] - az, L = bx * bx + by * by + bz * bz || 1e-9, t = Math.min(1, Math.max(0, ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / L))
        e = Math.hypot(x - ax - bx * t, y - ay - by * t, z - az - bz * t) - (q.ra + (q.rb - q.ra) * t)
      } else {
        let X = x - q.at[0], Y = y - q.at[1], Z = z - q.at[2]
        if (q.pitch) { const c = Math.cos(q.pitch), s = Math.sin(q.pitch); [Y, Z] = [Y * c + Z * s, Z * c - Y * s] }
        if (q.roll) { const c = Math.cos(q.roll), s = Math.sin(q.roll); [X, Y] = [X * c + Y * s, Y * c - X * s] }
        const [a, b, c] = q.size, k = Math.hypot(X / a, Y / b, Z / c), g = Math.hypot(X / a / a, Y / b / b, Z / c / c)
        e = g > 1e-6 ? k * (k - 1) / g : -Math.min(a, b, c)
      }
      const m = q.melt ?? melt, h = Math.max(0, m - Math.abs(d - e)) / m; d = Math.min(d, e) - h * h * m * .25
    }
    return d
  }
  const F = new Float32Array(n[0] * n[1] * n[2]), id = (x, y, z) => (z * n[1] + y) * n[0] + x
  for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) F[id(x, y, z)] = field(at(x, 0), at(y, 1), at(z, 2))
  // Surface nets: one point per cell the skin passes through.
  const own = new Int32Array(F.length).fill(-1), p = [], i = []
  for (let z = 0; z + 1 < n[2]; z++) for (let y = 0; y + 1 < n[1]; y++) for (let x = 0; x + 1 < n[0]; x++) {
    let sx = 0, sy = 0, sz = 0, c = 0
    for (let e = 0; e < 12; e++) {
      const axis = e >> 2, a = e & 1, b = e >> 1 & 1, A = axis === 0 ? [0, a, b] : axis === 1 ? [a, 0, b] : [a, b, 0], B = [...A]; B[axis] = 1
      const f = F[id(x + A[0], y + A[1], z + A[2])], g = F[id(x + B[0], y + B[1], z + B[2])]
      if (f < 0 === g < 0) continue
      const t = f / (f - g); sx += A[0] + (B[0] - A[0]) * t; sy += A[1] + (B[1] - A[1]) * t; sz += A[2] + (B[2] - A[2]) * t; c++
    }
    if (!c) continue
    own[id(x, y, z)] = p.length / 3; p.push(at(x, 0) + sx / c * step, at(y, 1) + sy / c * step, at(z, 2) + sz / c * step)
  }
  const quad = (a, b, c, d, flip) => flip ? i.push(a, c, b, a, d, c) : i.push(a, b, c, a, c, d)
  for (let z = 1; z + 1 < n[2]; z++) for (let y = 1; y + 1 < n[1]; y++) for (let x = 1; x + 1 < n[0]; x++) {
    const f = F[id(x, y, z)] < 0
    if (f !== F[id(x + 1, y, z)] < 0) quad(own[id(x, y - 1, z - 1)], own[id(x, y, z - 1)], own[id(x, y, z)], own[id(x, y - 1, z)], !f)
    if (f !== F[id(x, y + 1, z)] < 0) quad(own[id(x - 1, y, z - 1)], own[id(x - 1, y, z)], own[id(x, y, z)], own[id(x, y, z - 1)], !f)
    if (f !== F[id(x, y, z + 1)] < 0) quad(own[id(x - 1, y - 1, z)], own[id(x, y - 1, z)], own[id(x, y, z)], own[id(x - 1, y, z)], !f)
  }
  const g = shut({p, i, n: []}), e = step * .7, c = []
  for (let k = 0; k < p.length; k += 3) {
    const [x, y, z] = [p[k], p[k + 1], p[k + 2]], N = V(field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)).normalize()
    N.toArray(g.n, k); new T.Color(...paint(x, y, z, N.x, N.y, N.z)).toArray(c, k)
  }
  g.c = c; return g
}
export const hex = h => new T.Color(h).toArray()
export const blend = (a, b, t) => a.map((v, k) => v + (b[k] - v) * Math.min(1, Math.max(0, t)))

// ---- fewer triangles
// Joins pieces of one kind; corners that are alike become one.
export function join(list) {
  const p = [], n = [], c = [], s = [], uv = [], i = [], seen = new Map(), r = v => Math.round(v * 4000)
  for (const q of list) {
    const own = new Uint32Array(q.p.length / 3)
    for (let k = 0; k < own.length; k++) {
      const key = [r(q.p[k * 3]), r(q.p[k * 3 + 1]), r(q.p[k * 3 + 2]), Math.round(q.n[k * 3] * 24), Math.round(q.n[k * 3 + 1] * 24), Math.round(q.n[k * 3 + 2] * 24), Math.round(q.c[k * 3] * 200), Math.round(q.c[k * 3 + 1] * 200), Math.round(q.c[k * 3 + 2] * 200), Math.round(q.s[k * 2 + 1] * 20), ...(q.uv ? [r(q.uv[k * 2]), r(q.uv[k * 2 + 1])] : [])].join()
      let at = seen.get(key)
      if (at === undefined) { at = p.length / 3; seen.set(key, at); p.push(q.p[k * 3], q.p[k * 3 + 1], q.p[k * 3 + 2]); n.push(q.n[k * 3], q.n[k * 3 + 1], q.n[k * 3 + 2]); c.push(q.c[k * 3], q.c[k * 3 + 1], q.c[k * 3 + 2]); s.push(q.s[k * 2], q.s[k * 2 + 1]); if (q.uv) uv.push(q.uv[k * 2], q.uv[k * 2 + 1]) }
      own[k] = at
    }
    for (let k = 0; k < q.i.length; k += 3) { const [a, b, d] = [own[q.i[k]], own[q.i[k + 1]], own[q.i[k + 2]]]; if (a !== b && b !== d && a !== d) i.push(a, b, d) }
  }
  const out = {kind: list[0].kind, p: Float32Array.from(p), n: Float32Array.from(n), c: Float32Array.from(c), s: Float32Array.from(s), i: Uint32Array.from(i)}
  if (uv.length) out.uv = Float32Array.from(uv)
  return out
}
export function thin(q, most, error, facing = .25, force = false) {
  if (q.i.length / 3 <= most || q.uv) return q
  const count = q.p.length / 3, look = new Float32Array(count * 6)
  for (let k = 0; k < count; k++) for (let j = 0; j < 3; j++) { look[k * 6 + j] = q.n[k * 3 + j]; look[k * 6 + 3 + j] = Math.sqrt(Math.max(0, q.c[k * 3 + j])) }
  let index = mesher.simplifyWithAttributes(q.i, q.p, 3, look, 6, [facing, facing, facing, .6, .6, .6], null, most * 3, error, ['Prune', 'ErrorAbsolute'])[0]
  // Many small loose parts: the outline alone has to do.
  if (index.length > most * 4.5 && (error > .03 || force)) index = mesher.simplifyWithAttributes(q.i, q.p, 3, look, 6, [facing / 4, facing / 4, facing / 4, .3, .3, .3], null, most * 3, error * 2, ['Prune', 'ErrorAbsolute', 'Permissive'])[0]
  const own = new Int32Array(count).fill(-1), kept = []
  for (let k = 0; k < index.length; k++) { const v = index[k]; if (own[v] < 0) { own[v] = kept.length; kept.push(v) } index[k] = own[v] }
  const pick = (a, w) => { const r = new Float32Array(kept.length * w); kept.forEach((v, k) => { for (let j = 0; j < w; j++) r[k * w + j] = a[v * w + j] }); return r }
  return {...q, p: pick(q.p, 3), n: pick(q.n, 3), c: pick(q.c, 3), s: pick(q.s, 2), i: Uint32Array.from(index)}
}
