// Buildings of a Konkan town, in metres: x to the side, y up, the front faces +z and the floor is y = 0.
// Every maker takes `far` and then leaves out what nobody sees from a distance.
// Walls and roofs carry texture coordinates in metres (kinds plaster, laterite, tile, tin, concrete).
import {Model, V, ball, rod, pipe, lathe, sheet, facing} from './shapes.mjs'

const SOLID = new Set(['plaster', 'laterite', 'tile', 'tin', 'concrete'])
const WOOD = {c: 0x5a3a22, r: .7}, DARKWOOD = {c: 0x33221a, r: .7}, CREAM = {c: 0xe9dfc6}, WHITE = {c: 0xeceae2}, STEEL = {c: 0x8d9294, m: .7, r: .4}, IRON = {c: 0x2b2e30, m: .4, r: .5}, GLASS = {c: 0x18211f, r: .07}, DARK = {c: 0x0d0c0b, r: .9}, STONE = {c: 0x9a948a}, PAVING = {c: 0x857c70}
export const deep = 2.6 // foundations reach this far down
const rand = seed => { let a = seed * 7919 + 17; return () => { a = Math.imul(a ^ a >>> 15, 2246822519) + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 13, 3266489917); return ((t ^ t >>> 16) >>> 0) / 4294967296 } }

// A flat polygon (3 or 4 corners) that shows its face towards n.
export function face(m, kind, pts, n, look, uv) {
  const a = V(...pts[0]), b = V(...pts[1]).sub(a), c = V(...pts[2]).sub(a), turn = b.cross(c).dot(V(...n)) < 0, l = Math.hypot(...n)
  const i = pts.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]
  if (turn) for (let k = 0; k < i.length; k += 3) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]]
  const g = {p: pts.flat(), n: pts.flatMap(() => n.map(v => v / l)), i}
  if (SOLID.has(kind)) g.uv = (uv || pts.map(([x, y, z]) => Math.abs(n[1]) > .7 * l ? [x, z] : Math.abs(n[0]) > Math.abs(n[2]) ? [z, y] : [x, y])).flat()
  m.add(kind, g, look)
}
// A plain box: x, z in the middle, y at its foot.
export function slab(m, kind, x, y, z, w, h, d, look, sides = 'fblrtu') {
  const X = [x - w / 2, x + w / 2], Y = [y, y + h], Z = [z - d / 2, z + d / 2]
  const q = {f: [[X[0], Y[0], Z[1]], [X[1], Y[0], Z[1]], [X[1], Y[1], Z[1]], [X[0], Y[1], Z[1]], [0, 0, 1]], b: [[X[0], Y[0], Z[0]], [X[1], Y[0], Z[0]], [X[1], Y[1], Z[0]], [X[0], Y[1], Z[0]], [0, 0, -1]],
    r: [[X[1], Y[0], Z[0]], [X[1], Y[0], Z[1]], [X[1], Y[1], Z[1]], [X[1], Y[1], Z[0]], [1, 0, 0]], l: [[X[0], Y[0], Z[0]], [X[0], Y[0], Z[1]], [X[0], Y[1], Z[1]], [X[0], Y[1], Z[0]], [-1, 0, 0]],
    t: [[X[0], Y[1], Z[0]], [X[1], Y[1], Z[0]], [X[1], Y[1], Z[1]], [X[0], Y[1], Z[1]], [0, 1, 0]], u: [[X[0], Y[0], Z[0]], [X[1], Y[0], Z[0]], [X[1], Y[0], Z[1]], [X[0], Y[0], Z[1]], [0, -1, 0]]}
  for (const s of sides) face(m, kind, q[s].slice(0, 4), q[s][4], look)
}

// What closes an opening. Local: x along the wall, y from its foot, z = 0 the outer face.
const fills = {
  door(m, h, tone) {
    slab(m, 'surface', 0, 0, -.13, h.w, h.h, .05, {c: tone, r: .55}, 'f')
    for (const s of [1, -1]) { slab(m, 'surface', s * (h.w / 2 - .04), 0, -.06, .08, h.h, .14, DARKWOOD, 'flr'); for (const y of [.12, .54]) slab(m, 'surface', s * h.w * .23, h.h * y, -.1, h.w * .33, h.h * .34, .02, {c: tone, r: .4}, 'flrtu') }
    slab(m, 'surface', 0, h.h - .08, -.06, h.w, .08, .14, DARKWOOD, 'fu'); slab(m, 'surface', 0, 0, -.095, .03, h.h, .03, DARKWOOD, 'flr')
  },
  win(m, h, tone) {
    slab(m, h.lit ? 'window' : 'surface', 0, 0, -.15, h.w, h.h, .02, GLASS, 'f')
    for (const s of [1, -1]) slab(m, 'surface', s * (h.w / 2 - .035), 0, -.11, .07, h.h, .06, {c: tone, r: .6}, 'flr')
    for (const y of [0, h.h * .64, h.h - .07]) slab(m, 'surface', 0, y, -.11, h.w, .06, .06, {c: tone, r: .6}, 'ftu')
    slab(m, 'surface', 0, 0, -.11, .05, h.h, .05, {c: tone, r: .6}, 'flr')
    // Iron bars, and wooden leaves folded back against the wall.
    for (let k = 1; k < 6; k++) if (k !== 3) slab(m, 'surface', (k / 6 - .5) * h.w, .05, -.07, .018, h.h - .1, .018, IRON, 'flr')
    if (h.leaves) for (const s of [1, -1]) { const o = h.trim ? .05 : 0; slab(m, 'surface', s * (h.w * .75 + .02), 0, .03 + o, h.w * .48, h.h, .035, {c: tone, r: .6}, 'flrtu'); for (let k = 0; k < 6; k++) slab(m, 'surface', s * (h.w * .75 + .02), h.h * (.06 + k * .15), .055 + o, h.w * .4, .05, .02, {c: tone, r: .5}, 'ftu') }
    if (h.shade !== false) slab(m, 'concrete', 0, h.h + .1, .22, h.w + .5, .07, .5, STONE)
  },
  pane(m, h, tone) { slab(m, h.lit ? 'window' : 'surface', 0, 0, -.13, h.w, h.h, .02, GLASS, 'f'); const n = Math.max(1, Math.round(h.w / .9)); for (let k = 0; k <= n; k++) slab(m, 'surface', (k / n - .5) * (h.w - .05), 0, -.1, .05, h.h, .05, {c: tone, r: .4}, 'flr'); for (const y of [0, h.h * .7, h.h - .05]) slab(m, 'surface', 0, y, -.1, h.w, .05, .05, {c: tone, r: .4}, 'ftu') },
  shutter(m, h, tone) { const n = Math.round(h.h / .11); for (let k = 0; k < n; k++) { const y = k * h.h / n, t = h.h / n; face(m, 'surface', [[-h.w / 2, y, -.12], [h.w / 2, y, -.12], [h.w / 2, y + t * .5, -.085], [-h.w / 2, y + t * .5, -.085]], [0, -.3, 1], {c: tone, m: .3, r: .5}); face(m, 'surface', [[-h.w / 2, y + t * .5, -.085], [h.w / 2, y + t * .5, -.085], [h.w / 2, y + t, -.12], [-h.w / 2, y + t, -.12]], [0, .3, 1], {c: tone, m: .3, r: .5}) } },
  void() {},
}
// A wall from a to b ([x, z]); the outside is to the left hand when looking down on it from a to b.
export function wall(m, kind, a, b, y0, y1, look, holes = [], far = false, thick = .22) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-d[1], 0, d[0]]
  const at = (u, y, o = 0) => [a[0] + d[0] * u + n[0] * o, y, a[1] + d[1] * u + n[2] * o]
  const flat = (u0, u1, v0, v1, k = kind, o = 0, l = look) => face(m, k, [at(u0, v0, o), at(u1, v0, o), at(u1, v1, o), at(u0, v1, o)], n, l, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]])
  const dark = {door: h => ({c: h.tone ?? 0x4a2f1d, r: .7}), shutter: h => ({c: h.tone ?? 0x7c8487, r: .6}), void: () => ({c: 0x2a211a, r: .95})}
  if (far) { flat(0, L, y0, y1); for (const h of holes) flat(h.x - h.w / 2, h.x + h.w / 2, h.y, h.y + h.h, h.lit ? 'window' : 'surface', .03, (dark[h.kind] || (() => ({c: 0x1d2422, r: .3})))(h)); return }
  const cut = (lo, hi, list) => [...new Set([lo, hi, ...list.filter(v => v > lo + .001 && v < hi - .001)].map(v => +v.toFixed(4)))].sort((p, q) => p - q)
  const us = cut(0, L, holes.flatMap(h => [h.x - h.w / 2, h.x + h.w / 2])), vs = cut(y0, y1, holes.flatMap(h => [h.y, h.y + h.h]))
  for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) {
    const u = (us[i] + us[i + 1]) / 2, v = (vs[j] + vs[j + 1]) / 2
    if (!holes.some(h => Math.abs(u - h.x) < h.w / 2 && v > h.y && v < h.y + h.h)) flat(us[i], us[i + 1], vs[j], vs[j + 1])
  }
  const turn = Math.atan2(n[0], n[2])
  for (const h of holes) {
    const u0 = h.x - h.w / 2, u1 = h.x + h.w / 2, r = h.arch ? h.w / 2 : 0, rise = h.arch ? h.rise ?? r : 0, spring = h.y + h.h - rise, side = h.trim || look
    const jamb = (p, q, nn) => face(m, h.trim ? 'plaster' : kind, [at(...p), at(...q), at(q[0], q[1], -thick), at(p[0], p[1], -thick)], nn, side, [[0, p[1]], [0, q[1]], [thick, q[1]], [thick, p[1]]])
    jamb([u0, h.y], [u0, spring], [d[0], 0, d[1]]); jamb([u1, h.y], [u1, spring], [-d[0], 0, -d[1]]); jamb([u0, h.y], [u1, h.y], [0, 1, 0])
    if (h.arch) {
      const N = 10
      for (let k = 0; k < N; k++) {
        const p = [h.x - r * Math.cos(Math.PI * k / N), spring + rise * Math.sin(Math.PI * k / N)], q = [h.x - r * Math.cos(Math.PI * (k + 1) / N), spring + rise * Math.sin(Math.PI * (k + 1) / N)], top = h.y + h.h
        face(m, kind, [at(p[0], p[1]), at(q[0], q[1]), at(q[0], top), at(p[0], top)], n, look, [p, q, [q[0], top], [p[0], top]])
        const c = Math.PI * (k + .5) / N; jamb(p, q, [d[0] * Math.cos(c), -Math.sin(c), d[1] * Math.cos(c)])
        if (h.trim) { const o = (s, e) => at(h.x - (r + e) * Math.cos(Math.PI * s / N), spring + (rise + e) * Math.sin(Math.PI * s / N), .05); face(m, 'plaster', [o(k, 0), o(k + 1, 0), o(k + 1, .2), o(k, .2)], n, h.trim) }
      }
    } else jamb([u0, h.y + h.h], [u1, h.y + h.h], [0, -1, 0])
    const f = new Model(); (fills[h.kind] || fills.void)(f, {...h, h: h.arch ? spring - h.y + rise * .3 : h.h}, h.tone ?? 0x5a3a22)
    if (h.trim) for (const s of [1, -1]) slab(f, 'plaster', s * (h.w / 2 + .1), 0, .025, .2, spring - h.y, .05, h.trim, 'flrt')
    const [px, , pz] = at(h.x, 0); m.take(f, px, h.y, pz, turn)
  }
}
// The four walls of a house: holes = {f, r, b, l}, x of each hole from the middle of its side.
export function shell(m, kind, x, z, w, d, y0, y1, look, holes = {}, far) {
  const X = [x - w / 2, x + w / 2], Z = [z - d / 2, z + d / 2], from = (l, L) => (l || []).map(h => ({...h, x: h.x + L / 2}))
  wall(m, kind, [X[0], Z[1]], [X[1], Z[1]], y0, y1, look, from(holes.f, w), far); wall(m, kind, [X[1], Z[1]], [X[1], Z[0]], y0, y1, look, from(holes.r, d), far)
  wall(m, kind, [X[1], Z[0]], [X[0], Z[0]], y0, y1, look, from(holes.b, w), far); wall(m, kind, [X[0], Z[0]], [X[0], Z[1]], y0, y1, look, from(holes.l, d), far)
}
// Roofs of clay tiles. y: top of the walls.
function slope(m, kind, a, b, c, e, look, far) { // a-b the eave, c above b, e above a
  const A = V(...a), u = V(...b).sub(A), L = u.length(); u.normalize()
  const n = V(...b).sub(A).cross(V(...e).sub(A)).normalize(); if (n.y < 0) n.negate()
  const down = V(0, 0, 0).crossVectors(u, n).normalize(); if (down.y > 0) down.negate()
  const top = Math.max(-V(...c).sub(A).dot(down), -V(...e).sub(A).dot(down)), uv = p => { const q = V(...p).sub(A); return [q.dot(u), top + q.dot(down)] }
  const same = Math.hypot(c[0] - e[0], c[1] - e[1], c[2] - e[2]) < .01, pts = same ? [a, b, c] : [a, b, c, e]
  face(m, kind, pts, [n.x, n.y, n.z], look, pts.map(uv))
  if (far) return
  const lift = p => [p[0] - n.x * .09, p[1] - n.y * .09, p[2] - n.z * .09]
  face(m, 'surface', pts.map(lift), [-n.x, -n.y, -n.z], {c: 0x3d2a1e, r: .9}); face(m, 'surface', [a, b, lift(b), lift(a)], [down.x, down.y, down.z], {c: 0x6d3a26, r: .9})
  // Round tile ends along the eave.
  if (kind === 'tile') { const N = Math.min(48, Math.round(L / .3)); for (let k = 0; k < N; k++) { const p = A.clone().addScaledVector(u, (k + .5) * L / N); slab(m, 'surface', p.x, p.y - .06, p.z, .13, .09, .13, {c: 0x8a4a30, r: .9}, 'fblru') } }
}
export function gable(m, x, z, w, d, y, rise, over, wallKind, wallLook, tint, far, kind = 'tile') {
  const k = rise / (d / 2), X = [x - w / 2 - over * .7, x + w / 2 + over * .7], drop = y - over * k, top = y + rise
  slope(m, kind, [X[0], drop, z + d / 2 + over], [X[1], drop, z + d / 2 + over], [X[1], top, z], [X[0], top, z], tint, far); slope(m, kind, [X[1], drop, z - d / 2 - over], [X[0], drop, z - d / 2 - over], [X[0], top, z], [X[1], top, z], tint, far)
  for (const s of [1, -1]) {
    face(m, wallKind, [[x + s * w / 2, y, z + d / 2], [x + s * w / 2, y, z - d / 2], [x + s * w / 2, top, z]], [s, 0, 0], wallLook)
    if (!far) for (const t of [1, -1]) { const e = x + s * (w / 2 + over * .7); face(m, 'surface', [[e, drop - .2, z + t * (d / 2 + over)], [e, drop, z + t * (d / 2 + over)], [e, top, z], [e, top - .2, z]], [s, 0, 0], DARKWOOD) }
  }
  if (!far) m.add('surface', rod(x, top + .02, z, .1, X[1] - X[0], 'x', 8), {c: 0x8f4c33, r: .9})
}
export function hip(m, x, z, w, d, y, rise, over, tint, far, kind = 'tile') {
  const W = w / 2 + over, D = d / 2 + over, k = rise / Math.min(w, d) * 2, drop = y - over * k, top = y + rise, R = Math.max(0, w - d) / 2, Q = Math.max(0, d - w) / 2
  const c = [[x - W, drop, z + D], [x + W, drop, z + D], [x + W, drop, z - D], [x - W, drop, z - D]], a = [x - R, top, z + Q], b = [x + R, top, z + Q], e = [x + R, top, z - Q], f = [x - R, top, z - Q]
  slope(m, kind, c[0], c[1], b, a, tint, far); slope(m, kind, c[1], c[2], e, b, tint, far); slope(m, kind, c[2], c[3], f, e, tint, far); slope(m, kind, c[3], c[0], a, f, tint, far)
  if (far) return
  const line = (p, q) => m.add('surface', pipe([p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], q], .09, 6, 2), {c: 0x8f4c33, r: .9})
  line(c[0], a); line(c[1], b); line(c[2], e); line(c[3], f); if (R + Q > .1) line(R ? a : a, R ? b : f)
}
function lean(m, x, w, z0, y0, z1, y1, tint, far, kind = 'tile') { slope(m, kind, [x - w / 2, y1, z1], [x + w / 2, y1, z1], [x + w / 2, y0, z0], [x - w / 2, y0, z0], tint, far) }
const plinth = (m, x, z, w, d, h = .42, kind = 'laterite', look = {c: 0xffffff}) => slab(m, kind, x, h - deep, z, w, deep, d, look, 'fblrt')
const steps = (m, x, z, w, n, h, look = STONE) => { for (let k = 0; k < n; k++) slab(m, 'concrete', x, -.6, z + (n - k - .5) * .3, w, .6 + h * (k + 1) / (n + 1), .3 * 1, look, 'flrt') }
const pillar = (m, x, z, y0, y1, r, look, far) => far ? slab(m, 'plaster', x, y0, z, r * 1.8, y1 - y0, r * 1.8, look, 'fblr') : (m.add('surface', rod(x, (y0 + y1) / 2, z, r, y1 - y0, 'y', 12), {r: .8, ...look}), slab(m, 'surface', x, y0, z, r * 3, .16, r * 3, {r: .8, ...look}, 'fblrt'), slab(m, 'surface', x, y1 - .14, z, r * 3, .14, r * 3, {r: .8, ...look}, 'fblru'))
const tank = (m, x, y, z, far) => far ? slab(m, 'surface', x, y, z, 1, 1.2, 1, {c: 0x17191a, r: .5}, 'fblrt') : (m.add('surface', lathe([[0, 0], [.52, 0], [.55, .08], [.55, .95], [.4, 1.18], [.2, 1.22], [.2, 1.3], [0, 1.3]], 16, 'y', x, y, z), {c: 0x17191a, r: .45}), slab(m, 'concrete', x, y - .3, z, 1.2, .3, 1.2, STONE, 'fblr'))
// The basil plant in its painted stand, in front of nearly every house.
function tulsi(m, x, z, tone, far) {
  slab(m, 'plaster', x, -.5, z, .95, .75, .95, CREAM, 'fblrt'); slab(m, 'plaster', x, .25, z, .55, .75, .55, {c: tone}, 'fblr'); slab(m, 'plaster', x, 1, z, .72, .12, .72, CREAM)
  if (far) return
  slab(m, 'surface', x, .45, z + .285, .2, .28, .02, DARK, 'f'); const r = rand(3); for (let k = 0; k < 16; k++) m.add('surface', ball(x + (r() - .5) * .34, 1.22 + r() * .4, z + (r() - .5) * .34, .09, .11, .09, 6), {c: k % 3 ? 0x3c5c25 : 0x5a7a35, r: .9})
}

const WALLS = [0xf0e2b8, 0xdfe9ea, 0xf0cfb4, 0xcfe0c0, 0xf2f0e6, 0xe9b98a, 0xbcd4e0, 0xe8c7cc], TRIM = [0x2f5b46, 0x7a3b22, 0x274b6b, 0x6b2a24]
const ROOF = [0xffffff, 0xe6d2c6, 0xd9c9bd, 0xfff0e4]

// ---- houses
export function house(k, far) {
  const m = new Model(), r = rand(k + 11), w = [8.4, 10.2, 7.6, 9.4, 11.2, 8.8, 7.2, 10][k % 8], d = [6.4, 7.2, 6, 6.8, 7.4, 6.2, 5.8, 7][k % 8], red = k % 3 === 1, kind = red ? 'laterite' : 'plaster', look = red ? {c: 0xffffff} : {c: WALLS[k % 8]}, tone = TRIM[k % 4], tint = {c: ROOF[k % 4]}, H = 3.1, porch = 2.2
  plinth(m, 0, 0, w + .3, d + .3); plinth(m, 0, d / 2 + porch / 2, w + .3, porch, .36)
  const win = (x, lit) => ({x, w: 1.05, y: 1.25, h: 1.25, kind: 'win', tone, lit, leaves: true, shade: false, trim: red ? CREAM : undefined}), door = {x: 0, w: 1.15, y: .42, h: 2.1, kind: 'door', tone, trim: red ? CREAM : undefined}
  shell(m, kind, 0, 0, w, d, .42, H, look, {f: [win(-w * .32, k % 2), door, win(w * .32, 1)], r: [win(-d * .2), win(d * .22, k % 2)], l: [win(-d * .2, 1), win(d * .22)], b: [win(-w * .3), {...door, x: w * .1}]}, far)
  if (!far && !red) shell(m, 'surface', 0, 0, w + .04, d + .04, .42, .95, {c: tone, r: .85}, {f: [{...door, kind: 'void', w: 1.2}]}, false)
  if (k % 2) hip(m, 0, 0, w, d, H, d * .36, .55, tint, far); else gable(m, 0, 0, w, d, H, d * .36, .6, kind, look, tint, far)
  lean(m, 0, w + .7, d / 2 + .02, H - .18, d / 2 + porch + .4, 2.35, tint, far)
  const n = 4; for (let i = 0; i < n; i++) pillar(m, (i / (n - 1) - .5) * (w - .4), d / 2 + porch - .15, .36, 2.5, .1, k % 2 ? CREAM : WOOD, far)
  // A low wall to sit on, with the way in left open.
  for (const s of [1, -1]) slab(m, kind, s * w * .3, .36, d / 2 + porch - .15, w * .36, .5, .26, look, 'fbt')
  steps(m, 0, d / 2 + porch, 1.8, 2, .36); tulsi(m, -w * .28, d / 2 + porch + 2.3, [0xc2502e, 0x2d7a6c, 0x3a6ea5][k % 3], far)
  if (far) return m
  // On the porch: a bench, pots, washing, a lamp; some keep a bicycle there.
  slab(m, 'surface', w * .28, .76, d / 2 + .45, 1.6, .05, .4, WOOD); for (const s of [-.7, .7]) slab(m, 'surface', w * .28 + s, .36, d / 2 + .45, .06, .4, .34, WOOD, 'fblr')
  for (let q = 0; q < 5; q++) { const x = -w * .45 + q * .42; m.add('surface', lathe([[0, 0], [.1, 0], [.15, .22], [.16, .24], [0, .24]], 10, 'y', x, .36, d / 2 + porch + .32 - .1), {c: 0xa4552f, r: .9}); for (let j = 0; j < 7; j++) m.add('surface', ball(x + (r() - .5) * .3, .68 + r() * .3, d / 2 + porch + .22 + (r() - .5) * .3, .08, .1, .08, 6), {c: [0x3f6a2a, 0x567d32, 0xc23a56, 0xd9a02c][(q + j * (j > 4 ? 1 : 0)) % 4], r: .9}) }
  m.add('glow', ball(0, 2.62, d / 2 + .35, .06, .08, .06, 10), {c: 0xfff0c8})
  if (k % 2) { m.add('surface', pipe([[-w / 2 - .1, 2.2, d / 2 - .4], [-w / 2 - .9, 2.08, 0], [-w / 2 - .1, 2.2, -d / 2 + .4]], .008, 4), IRON); }
  return m
}
// A bigger house or an old wada: two floors, a wooden balcony over the verandah.
export function wada(k, far) {
  const m = new Model(), w = [11, 12.6, 9.6, 13.4][k % 4], d = [8, 8.6, 7.4, 9][k % 4], red = k % 2 === 1, kind = red ? 'laterite' : 'plaster', look = red ? {c: 0xffffff} : {c: WALLS[(k * 3 + 2) % 8]}, tone = TRIM[(k + 1) % 4], tint = {c: ROOF[(k + 1) % 4]}, trim = red ? CREAM : undefined, F = 3.3, H = 6.3
  plinth(m, 0, .9, w + .3, d + 2.1, .45)
  const win = (x, y, lit) => ({x, w: 1.1, y, h: 1.35, kind: 'win', tone, lit, leaves: true, shade: false, trim}), n = w > 11.5 ? 2 : 1, row = (y, skip) => { const l = []; for (let i = -n; i <= n; i++) if (i || !skip) l.push(win(i * w * .4 / n, y, (i + k + (y | 0)) % 2)); return l }
  shell(m, kind, 0, 0, w, d, .45, H, look, {f: [...row(1.3, true), {x: 0, w: 1.5, y: .45, h: 2.3, kind: 'door', tone, trim}, ...row(4.1, true), {x: 0, w: 1.2, y: 3.45, h: 2.1, kind: 'door', tone, trim}], r: [win(-d * .25, 1.3), win(d * .25, 1.3, 1), win(-d * .25, 4.1, 1), win(d * .25, 4.1)], l: [win(-d * .25, 1.3, 1), win(d * .25, 1.3), win(-d * .25, 4.1), win(d * .25, 4.1, 1)], b: [win(-w * .3, 1.3), win(w * .3, 1.3), win(-w * .3, 4.1), win(w * .3, 4.1)]}, far)
  hip(m, 0, 0, w, d, H, d * .33, .75, tint, far)
  const z = d / 2 + 1.75, posts = 5
  slab(m, 'surface', 0, F - .12, d / 2 + .95, w + .2, .14, 1.9, WOOD); lean(m, 0, w + 1, d / 2 + .02, H - .25, z + .55, 5.25, tint, far)
  for (let i = 0; i < posts; i++) { const x = (i / (posts - 1) - .5) * (w - .2); pillar(m, x, z, .45, F - .12, .12, red ? CREAM : WOOD, far); slab(m, 'surface', x, F, z, .13, 2.4, .13, WOOD, 'fblr') }
  slab(m, 'surface', 0, F + .95, z, w, .07, .09, WOOD); if (!far) for (let q = 0; q <= w / .19; q++) slab(m, 'surface', -w / 2 + q * .19, F, z, .045, .95, .045, WOOD, 'fblr'); else slab(m, 'surface', 0, F + .05, z, w, .85, .03, {c: 0x4c3422, r: .8}, 'fb')
  steps(m, 0, z + .2, 2.4, 2, .45); tulsi(m, w * .3, z + 2.4, 0xc2502e, far)
  if (!far) for (const x of [-w * .25, w * .25]) m.add('glow', ball(x, 2.75, d / 2 + .5, .06, .08, .06, 10), {c: 0xfff0c8})
  return m
}

// ---- the bazaar
const GOODS = [0xc0392b, 0xd99016, 0x5c8a28, 0x2452a0, 0xe6e0cc, 0x8e3b8a, 0xd8602a, 0x2a8a80]
export const SHOPS = 14
function shopfront(m, marks, k, x, w, z, far, r) { // one shop: opening at z, sign above, awning, goods
  const kindOf = k % 7, tone = [0x1c5f5a, 0x9e2f22, 0x24507a, 0xb0761b, 0x59306b, 0x2c6b33, 0x8b4a26][kindOf]
  m.sign('shop' + k, x, 3.02, z + .14, w - .25, .74); if (far) { slab(m, 'surface', x, .3, z - .3, w - .4, 2.25, .02, {c: 0x3b3027, r: .9}, 'f'); slab(m, 'surface', x, .3, z - .1, w - .6, .8, .3, {c: GOODS[k % 8], r: .8}, 'ft') }
  else {
    slab(m, 'surface', x, 2.62, z + .06, w - .2, .8, .1, IRON, 'fblrtu')
    // Inside: shelves full of things, a counter, a tube light.
    const back = z - 2.6; slab(m, 'plaster', x, .3, back, w - .3, 2.5, .05, {c: 0xe6dcc2}, 'f'); for (const s of [1, -1]) slab(m, 'plaster', x + s * (w / 2 - .14), .3, z - 1.3, .05, 2.5, 2.6, {c: 0xd8ceb4}, 'lr'); slab(m, 'concrete', x, .2, z - 1.3, w - .2, .11, 2.8, STONE, 'ft'); slab(m, 'plaster', x, 2.62, z - 1.3, w - .2, .05, 2.7, WHITE, 'u')
    for (const y of [.9, 1.4, 1.9]) { slab(m, 'surface', x, y, back + .22, w - .5, .03, .36, WOOD, 'ftu'); for (let q = 0; q < (w - .7) / .24; q++) if (r() > .12) slab(m, 'surface', x - w / 2 + .4 + q * .24, y + .03, back + .22, .13 + r() * .08, .2 + r() * .17, .2, {c: GOODS[r() * 8 | 0], r: .5}, 'flrt') }
    slab(m, 'glow', x, 2.5, back + .5, 1.2, .04, .05, {c: 0xf4f6ff}, 'fblru')
    slab(m, 'surface', x + w * .12, .3, z - .75, w * .55, .85, .5, {c: tone, r: .6}, 'fblr'); slab(m, 'surface', x + w * .12, 1.15, z - .75, w * .58, .04, .56, {c: 0xc9c4b6, r: .25})
    if (kindOf === 0 || kindOf === 5) { // fruit and vegetables in baskets at the front
      for (let q = 0; q < 4; q++) { const bx = x + (q - 1.5) * w * .21, bz = z + .55; m.add('surface', lathe([[0, 0], [.26, 0], [.34, .2], [.31, .2], [.25, .05]], 12, 'y', bx, .22, bz), {c: 0x9a7038, r: .9}); for (let j = 0; j < 14; j++) { const a = r() * 6.3, e = r() * .22; m.add('surface', ball(bx + Math.cos(a) * e, .42 + r() * .1, bz + Math.sin(a) * e, .065, .06, .065, 7), {c: [0xd98a1c, 0x4f7d2a, 0xb52a20, 0x9a4f8a][q], r: .6}) } }
    } else if (kindOf === 1 || kindOf === 4) { // cloth hanging
      for (let q = 0; q < 7; q++) { const c = GOODS[(q * 3 + k) % 8]; m.add('surface', facing(sheet(4, 3, (u, v) => [x - w / 2 + .45 + q * (w - .9) / 6 + (u - .5) * .38, 2.45 - v * 1.05, z - .1 + .05 * Math.sin(u * 9 + q)]), 0, 0, 1), {c, r: .9}); m.add('surface', facing(sheet(4, 3, (u, v) => [x - w / 2 + .45 + q * (w - .9) / 6 + (u - .5) * .38, 2.45 - v * 1.05, z - .11 + .05 * Math.sin(u * 9 + q)]), 0, 0, -1), {c, r: .9}) }
    } else if (kindOf === 3) { for (let q = 0; q < 12; q++) m.add('surface', lathe([[0, 0], [.1, .0], [.15, .1], [.15, .2], [.09, .28], [.11, .33], [0, .33]], 12, 'y', x - w * .38 + (q % 6) * .3, .22 + (q > 5 ? .33 : 0), z + .42), {c: [0xc9a24a, 0xb9bcbc, 0xb87333][q % 3], m: .8, r: .3}) }
    else { for (let q = 0; q < 5; q++) slab(m, 'surface', x - w * .36 + q * .46, .2, z + .4, .4, .32 + (q % 2) * .3, .36, {c: [0xb08a55, 0x9c7a48, 0xc8c2b0][q % 3], r: .9}, 'flrt') }
  }
  // Striped cloth over the pavement.
  if (!far) {
    // Pendant lamps, tied canopy supports and warm under-awning bulbs.
    for (const side of [-1,1]) {
      const u=x+side*(w*.5-.18)
      m.add('surface',pipe([[u,1.88,z+.04],[u,2.25,z+1.04],[u,2.61,z+.13]],.018,5,4),IRON)
    }
    if (k%3===0) {
      const u=x-w*.44
      slab(m,'surface',u,3.51,z+.41,.035,.04,.82,IRON)
      slab(m,'surface',u,3.35,z+.77,.018,.18,.018,IRON)
      m.add('surface',lathe([[.15,0],[.055,.13],[0,.13]],10,'y',u,3.28,z+.77),{c:0x633628,r:.5})
      m.add('glow',ball(u,3.26,z+.77,.061,.068,.061,8),{c:0xffc78d})
    }
    for (let j=-2;j<=2;j++) m.add('glow',ball(x+j*w*.17,2.16+.035*j*j,z+.9,.047,.064,.047,6),{c:j%2 ? 0xffad54:0xffe4b5})
  }
  const n = far ? 1 : [12,6,1,3,8,1,5][kindOf], y1 = 2.62, y2 = 2.14+(k%3)*.1, out = 1.12+.17*(k%4); for (let q = 0; q < n; q++) { const x0 = x - w / 2 + .1 + q * (w - .2) / n, x1 = x0 + (w - .2) / n, c = {c: q % 2 ? 0xe9e2cf : tone, r: .9}, p = [[x0, y1, z + .16], [x1, y1, z + .16], [x1, y2, z + out], [x0, y2, z + out]]; face(m, 'surface', p, [0, 1, .4], far ? {c: tone, r: .9} : c); face(m, 'surface', p.map(v => [v[0], v[1] - .01, v[2]]), [0, -1, -.4], c); if (!far) face(m, 'surface', [p[3], p[2], [x1, y2 - .2, z + out], [x0, y2 - .2, z + out]], [0, 0, 1], c) }
}
export function shop(marks, k, far) {
  const m = new Model(marks), r = rand(k + 71), two = k % 3 !== 2, wide = k % 4 === 1 ? 3 : 2, bay = [3.5, 3.2, 3.8][k % 3], w = wide * bay, d = 7.5, H = two ? 6.5 : 3.7, look = {c: WALLS[(k * 5 + 1) % 8]}, tone = TRIM[k % 4], tiled = k % 5 !== 4
  plinth(m, 0, -d / 2 + .3, w + .1, d + .9, .3, 'concrete', STONE); slab(m, 'concrete', 0, -1.2, 1.7, w + .3, 1.25, 2.1, PAVING, 'flrt')
  const open = [], at = i => (i - (wide - 1) / 2) * bay
  for (let i = 0; i < wide; i++) { const shut = (k * 2 + i) % 7 === 3; open.push({x: at(i), w: bay - .4, y: .3, h: 2.35, kind: shut ? 'shutter' : 'void', tone: [0x5b7f8c, 0x7d8386, 0x6b8a5a][k % 3], shut}) }
  const ups = []; if (two) for (let i = 0; i < wide * 2; i++) ups.push({x: (i - wide + .5) * bay / 2, w: .95, y: 4.35, h: 1.4, kind: 'win', tone, lit: (i + k) % 3 === 0, leaves: k % 2 === 0, shade: !tiled})
  if(two && !far) {
    // Window boxes, flowering vines, exposed AC grilles and brightly dyed washing.
    for(let i=0;i<wide;i++) {
      const x=at(i)
      if ((i+k)%3===0) {
        slab(m,'surface',x,3.83,.22,.92,.46,.4,{c:0xe1dbca,r:.5})
        for(let row=0;row<6;row++) slab(m,'surface',x-.09,3.91+row*.05,.43,.58,.022,.018,IRON)
        m.add('surface',pipe([[x+.44,4,.18],[x+.62,4,.18],[x+.62,3.6,.06]],.025,5,4),WHITE)
      } else {
        slab(m,'surface',x,4.03,.23,2.45,.25,.39,{c:k%2?0xad5833:0x695344,r:.8})
        for(let j=0;j<10;j++){
          const u=x-1.08+.24*j,y=4.3+.12*Math.sin(j*5+k)
          m.add('surface',ball(u,y,.38,.22,.16,.21,6),{c:[0x285a29,0x458238,0x699238][j%3],r:.9})
          m.add('surface',ball(u,y+.08,.56,.065,.078,.07,5),{c:[0xffaa37,0xe34663,0xffe8ad][k%3],r:.7})
        }
      }
    }
    if (k%2===1) {
      slab(m,'surface',0,5.94,.39,w-.25,.02,.02,IRON)
      for(let j=0;j<5;j++) slab(m,'surface',-w*.32+j*.54,5.94-(.5+j%3*.21),.4,.43,.5+j%3*.21,.02,{c:GOODS[(j+k)%8],r:.99})
    }
  }
  const sides = two ? [{x: 0, w: 1, y: 4.4, h: 1.3, kind: 'win', tone, lit: k % 2, shade: false}] : []
  shell(m, 'plaster', 0, -d / 2, w, d, .3, H, look, {f: [...open, ...ups], l: sides, r: sides, b: [{x: 0, w: 1.1, y: .3, h: 2.1, kind: 'door', tone}]}, far)
  for (let i = 0; i < wide; i++) if (!open[i].shut) shopfront(m, marks, (k * 3 + i * 5) % SHOPS, at(i), bay, 0, far, r); else m.sign('shop' + (k * 3 + i * 5) % SHOPS, at(i), 3.02, .06, bay - .25, .74)
  slab(m, 'concrete', 0, 3.48, .22, w + .1, .1, .5, STONE)
  if (tiled) gable(m, 0, -d / 2, w, d, H, d * .27, .65, 'plaster', look, {c: ROOF[k % 4]}, far)
  else { slab(m, 'concrete', 0, H, -d / 2, w + .5, .16, d + .6, STONE); for (const [x, z, ww, dd] of [[0, 0, w + .3, .14], [0, -d, w + .3, .14], [w / 2, -d / 2, .14, d], [-w / 2, -d / 2, .14, d]]) slab(m, 'plaster', x, H + .16, z, ww, .8, dd, look, 'fblrt'); tank(m, w * .25, H + .46, -d * .7, far) }
  if (!far) { // wires, a meter box, a drain pipe
    m.add('surface', rod(w / 2 - .12, H / 2, .06, .05, H - .3, 'y', 8), {c: 0x6f7c80, r: .5}); slab(m, 'surface', -w / 2 + .2, 1.9, .07, .3, .42, .14, {c: 0x59636a, r: .5})
    if (two && k % 2) { slab(m, 'surface', w * .2, 3.75, .32, .8, .5, .34, {c: 0xd8d8d0, r: .4}); m.add('surface', rod(w * .2, 4, .5, .19, .02, 'z', 14), IRON) }
  }
  return m
}
// Three or four floors of flats or offices over shops, with balconies.
export function block(marks, k, far) {
  const m = new Model(marks), r = rand(k + 31), w = [13, 15.4, 11.6][k % 3], d = 11, floors = 3 + k % 2, F = 3.05, H = .3 + 3.35 + (floors - 1) * F, look = {c: [0xead9b4, 0xd8dfe0, 0xe8c3a4][k % 3]}, band = {c: [0x9c4a30, 0x2e6476, 0x6d7a45][k % 3]}, bays = Math.round(w / 3.8), bay = w / bays
  plinth(m, 0, -d / 2 + .3, w + .1, d + .9, .3, 'concrete', STONE); slab(m, 'concrete', 0, -1.2, 1.7, w + .3, 1.25, 2.1, PAVING, 'flrt')
  const f = [], s = []; for (let i = 0; i < bays; i++) { const x = (i - (bays - 1) / 2) * bay; f.push({x, w: bay - .4, y: .3, h: 2.35, kind: 'void'}); for (let j = 1; j < floors; j++) f.push({x: x - bay * .2, w: .95, y: .3 + 3.35 + (j - 1) * F + .05, h: 2.15, kind: 'pane', tone: 0x5a4a3a, lit: (i * 3 + j + k) % 3 === 0}, {x: x + bay * .24, w: 1.2, y: 3.65 + (j - 1) * F + .95, h: 1.25, kind: 'pane', tone: 0xd8d4c8, lit: (i + j * 2) % 4 === 0}) }
  for (let j = 1; j < floors; j++) for (const x of [-d * .28, d * .22]) s.push({x, w: 1.3, y: 3.65 + (j - 1) * F + .95, h: 1.25, kind: 'win', tone: 0xd8d4c8, lit: (j + k) % 2})
  shell(m, 'plaster', 0, -d / 2, w, d, .3, H, look, {f, r: s, l: s, b: s}, far)
  for (let i = 0; i < bays; i++) shopfront(m, marks, (k * 5 + i * 3 + 2) % SHOPS, (i - (bays - 1) / 2) * bay, bay, 0, far, r)
  for (let j = 1; j < floors; j++) { const y = 3.65 + (j - 1) * F; slab(m, 'concrete', 0, y - .14, .5, w + .1, .16, 1.15, STONE); slab(m, 'plaster', 0, y, 1.02, w + .1, .3, .1, band, 'fbt'); if (!far) { slab(m, 'surface', 0, y + .95, 1.02, w, .05, .05, STEEL); for (let q = 0; q <= w / .24; q++) slab(m, 'surface', -w / 2 + q * .24, y + .3, 1.02, .022, .66, .022, IRON, 'fblr'); for (let q = 0; q < bays; q++) if (r() > .35) { const x = (q - (bays - 1) / 2) * bay + r() - .5; for (let j2 = 0; j2 < 4; j2++) m.add('surface', facing(sheet(3, 2, (u, v) => [x + j2 * .42 + (u - .5) * .36, y + 2.1 - v * (.6 + .3 * (j2 % 2)), .85 + .03 * Math.sin(u * 8)]), 0, 0, 1), {c: GOODS[(q + j2 * 3) % 8], r: .9}) } } }
  slab(m, 'concrete', 0, H, -d / 2 + .3, w + .5, .16, d + 1, STONE); for (const [x, z, ww, dd] of [[0, .7, w + .3, .14], [0, -d, w + .3, .14], [w / 2 + .1, -d / 2, .14, d + 1], [-w / 2 - .1, -d / 2, .14, d + 1]]) slab(m, 'plaster', x, H + .16, z, ww, .85, dd, band, 'fblrt')
  slab(m, 'plaster', w * .25, H + .16, -d * .65, 3.4, 2.4, 3.6, look, 'fblrt'); tank(m, w * .25, H + 2.85, -d * .65, far); tank(m, -w * .25, H + .46, -d * .7, far); tank(m, -w * .25 - 1.4, H + .46, -d * .7, far)
  return m
}
// Wooden toys, what Chitar Ali is known for.
export function toys(marks, k, far) {
  const m = shop(marks, k ? 6 : 0, far); m.pieces.push(...(() => { const t = new Model(marks); t.sign('toys' + k, 0, 3.05, .24, 5.2, .95); slab(t, 'surface', 0, 2.55, .19, 5.3, 1, .08, WOOD, 'fblrtu')
    if (far) return t.pieces
    const w = 2.9; for (let s = 0; s < 3; s++) { slab(t, 'surface', 0, .3 + s * .38, 1.5 - s * .4, w * 2, .06, .42, WOOD); slab(t, 'surface', 0, .2, 1.3 - s * .4, w * 2, .1 + s * .38, .04, DARKWOOD, 'f') }
    for (let q = 0; q < 33; q++) { const x = -w + .25 + (q % 11) * .52, s = q / 11 | 0, y = .36 + s * .38, z = 1.5 - s * .4, c = {c: [0xc92a20, 0xe0a81c, 0x2a7a3a, 0x2457a5, 0xd8602a, 0x8a2f86][(q * 5) % 6], r: .25}, c2 = {c: [0xf0d060, 0xf0ead8, 0xd42a1c][q % 3], r: .25}
      if (q % 4 === 0) { t.add('surface', lathe([[0, 0], [.02, .02], [.09, .1], [.1, .14], [.03, .17], [.02, .24], [0, .24]], 14, 'y', x, y, z), c); t.add('surface', lathe([[.095, .115], [.104, .14], [.09, .15]], 14, 'y', x, y, z), c2) }
      else if (q % 4 === 1) { for (let j = 0; j < 5; j++) t.add('surface', lathe([[.04, 0], [.1 - j * .014, .02], [.1 - j * .014, .04], [.04, .05]], 14, 'y', x, y + j * .05, z), j % 2 ? c : c2) }
      else if (q % 4 === 2) { slab(t, 'surface', x, y + .06, z, .3, .08, .13, c); slab(t, 'surface', x - .04, y + .14, z, .15, .08, .11, c2); for (const a of [-.09, .09]) t.add('surface', rod(x + a, y + .05, z, .05, .16, 'z', 10), IRON) }
      else { t.add('surface', ball(x, y + .1, z, .08, .1, .08, 10), c); t.add('surface', ball(x, y + .24, z, .06, .065, .06, 10), {c: 0xe8b88a, r: .3}); t.add('surface', lathe([[.065, .26], [.05, .31], [0, .33]], 10, 'y', x, y, z), c2) } }
    return t.pieces })()); return m
}
// The open market: poles, a tarpaulin, heaps of vegetables on sacking.
export function market(k, far) {
  const m = new Model(), r = rand(k + 5), c = [0x2a62a8, 0xd8a21c, 0x2d7d55][k % 3], w = 3.6, d = 3
  const f = (u, v) => [(u - .5) * (w + .7), 2.35 + .32 * Math.cos((v - .5) * 2.4) - .14 * Math.sin(u * Math.PI) - .1 * Math.sin(v * 7 + u * 5) * .3, (v - .5) * (d + .8)], g = sheet(far ? 2 : 10, far ? 2 : 8, f)
  m.add('surface', facing(g, 0, 1, 0), {c, r: .55}); m.add('surface', facing(sheet(far ? 2 : 10, far ? 2 : 8, (u, v) => { const p = f(u, v); p[1] -= .01; return p }), 0, -1, 0), {c, r: .8})
  for (const x of [-1, 1]) for (const z of [-1, 1]) far ? slab(m, 'surface', x * w / 2, -.3, z * d / 2, .07, 2.8, .07, WOOD, 'fblr') : m.add('surface', pipe([[x * w / 2, -.4, z * d / 2], [x * (w / 2 - .03), 1.2, z * d / 2], [x * w / 2, 2.45, z * d / 2]], .035, 6), WOOD)
  slab(m, 'surface', 0, -.3, 0, w - .2, .4, d - .7, {c: 0x9c8a62, r: .95}, 'fblrt')
  const heap = [0xd98a1c, 0x4f7d2a, 0xb52a20, 0x6d2f6a, 0xe4dcc0, 0x7fa03a]; if (far) { for (let q = 0; q < 3; q++) slab(m, 'surface', (q - 1) * 1.05, .1, .3, .8, .25, .9, {c: heap[(q * 2 + k) % 6], r: .8}, 'fblrt'); return m }
  for (let q = 0; q < 6; q++) { const x = (q % 3 - 1) * 1.08, z = (q / 3 | 0) * .85 - .1, n = 34; for (let j = 0; j < n; j++) { const e = Math.sqrt(r()) * .42, a = r() * 6.3, s = q % 2 ? .05 : .065; m.add('surface', ball(x + Math.cos(a) * e, .13 + (.44 - e) * .55, z + Math.sin(a) * e * .8, s, s * (q === 1 ? 2 : .9), s, 6), {c: heap[(q + k) % 6], r: .6}) } }
  slab(m, 'surface', 0, .1, -.9, .5, .35, .4, {c: 0x7a5a34, r: .9}); slab(m, 'surface', .1, .45, -.9, .34, .05, .3, STEEL)
  return m
}

// ---- landmarks
export function temple(marks, far) { // Aatmeshwar: a hall with a tiled roof, the tower behind, a lamp pillar in front
  const m = new Model(marks), look = {c: 0xf3ead0}, red = {c: 0xc05a34}
  plinth(m, 0, 0, 10, 15.5, .75, 'laterite'); steps(m, 0, 7.75, 3.4, 3, .75)
  const arch = x => ({x, w: 1.7, y: .75, h: 2.7, kind: 'void', arch: true, trim: red})
  shell(m, 'plaster', 0, 2.4, 8.6, 9, .75, 3.9, look, {f: [arch(-2.7), arch(0), arch(2.7)], l: [arch(-2.8), arch(0), arch(2.8)], r: [arch(-2.8), arch(0), arch(2.8)]}, far)
  slab(m, 'surface', 0, .76, 2.4, 8.2, .02, 8.6, {c: 0x6d5a4a, r: .25}, 't'); gable(m, 0, 2.4, 8.6, 9, 3.9, 2.6, .8, 'plaster', look, {c: 0xffffff}, far)
  // The sanctum and its tower of shrinking rings.
  shell(m, 'plaster', 0, -4.6, 5.6, 5.4, .75, 5, look, {}, far)
  if (!far) { shell(m, 'plaster', 0, -1.98, 5, .1, .75, 3.8, {c: 0x7a3a26}, {f: [{x: 0, w: 1.6, y: .75, h: 2.3, kind: 'void'}]}); slab(m, 'glow', 0, 1.6, -2.6, .5, .6, .1, {c: 0xffc070}, 'f'); for (const s of [1, -1]) m.add('surface', ball(s * 1.5, 1.1, -.9, .3, .35, .45, 14), {c: 0x2a2826, r: .4}); m.add('surface', lathe([[.0, 0], [.2, .02], [.17, .1], [.1, .2], [.03, .24]], 16, 'y', 0, 3.1, 5.6), {c: 0xb08a3a, m: .8, r: .3}) }
  const seg = far ? 8 : 24, prof = [[2.75, 5], [2.9, 5.15], [2.75, 5.35]]; for (let k = 0; k < 7; k++) { const R = 2.6 * (1 - (k / 7.6) ** 1.7), y = 5.4 + k * .72; prof.push([R, y], [R + .1, y + .06], [R + .02, y + .5], [R * .93, y + .66]) } prof.push([.75, 10.5], [1.05, 10.75], [.8, 11.1], [.3, 11.3], [.34, 11.5], [.12, 11.8], [.04, 12.4], [0, 12.4])
  m.add('surface', lathe(prof.filter((_, k) => !far || k % 2 === 0 || k > prof.length - 5), seg, 'y', 0, 0, -4.6), {c: 0xe8d6b0, r: .8}); if (!far) { m.add('surface', lathe([[.36, 11.48], [.13, 11.8], [.045, 12.42], [0, 12.42]], 16, 'y', 0, .01, -4.6), {c: 0xd9a83a, m: .9, r: .25}); m.add('surface', rod(.6, 12.2, -4.6, .02, 2.4, 'y', 6), IRON); m.add('surface', facing(sheet(4, 1, (u, v) => [.62 + u * .9, 13.3 - v * .5 * (1 - u), -4.6 + .05 * Math.sin(u * 5)]), 0, 0, 1), {c: 0xe06a1a, r: .9}); m.add('surface', facing(sheet(4, 1, (u, v) => [.62 + u * .9, 13.3 - v * .5 * (1 - u), -4.61 + .05 * Math.sin(u * 5)]), 0, 0, -1), {c: 0xe06a1a, r: .9}) }
  // Deepmala.
  const dz = 11.8; m.add('surface', lathe([[1.1, -1], [1.1, .4], [.85, .45], [.62, .5], [.5, 1.2], [.55, 1.25], [.42, 3.4], [.5, 3.5], [.34, 5.2], [.45, 5.3], [.2, 5.5], [0, 5.5]], far ? 8 : 20, 'y', 2.8, 0, dz), {c: 0xefe6cc, r: .85}); if (!far) for (let k = 0; k < 30; k++) { const a = k * 1.05, y = 1.5 + (k / 5 | 0) * .6; m.add('surface', ball(2.8 + Math.cos(a) * .56, y, dz + Math.sin(a) * .56, .16, .05, .09, 6), {c: 0xd8cba8, r: .9}); m.add('glow', ball(2.8 + Math.cos(a) * .66, y + .07, dz + Math.sin(a) * .66, .025, .04, .025, 5), {c: 0xffc878}) }
  m.sign('temple', 0, 3.12, 7.74, 4.4, .61); tulsi(m, -2.8, dz, 0xc05a34, far)
  return m
}
export function palace(marks, far) { // two floors of red laterite behind rows of round arches
  const m = new Model(marks), look = {c: 0xffffff}, trim = {c: 0xeee4cc}, W = 46, D = 12, F = 4.8, H = 9.4, n = 13, bay = W / n
  plinth(m, 0, 0, W + 7, D + 8, .8); steps(m, 0, D / 2 + 7, 7, 4, .8)
  const rows = (y, h) => Array.from({length: n}, (_, i) => ({x: (i - (n - 1) / 2) * bay, w: 2.3, y, h, kind: 'void', arch: true, trim})), inner = y => Array.from({length: n}, (_, i) => ({x: (i - (n - 1) / 2) * bay, w: 1.2, y, h: 2.4, kind: i % 3 ? 'win' : 'door', tone: 0x2f4f3a, shade: false, lit: i % 3 === 1, trim}))
  // The arcade in front, the rooms behind it.
  const z = D / 2 + 3; wall(m, 'laterite', [-W / 2, z], [W / 2, z], .8, H, look, [...rows(.8, 3.6), ...rows(F + .75, 3.2)].map(h => ({...h, x: h.x + W / 2})), far, .5)
  shell(m, 'laterite', 0, 0, W, D, .8, H, look, {f: [...inner(.85), ...inner(F + .3)], l: [-3, 0, 3].flatMap(x => [{x, w: 1.3, y: 1.7, h: 2.2, kind: 'win', arch: true, trim, tone: 0x2f4f3a}, {x, w: 1.3, y: 6, h: 2.2, kind: 'win', arch: true, trim, tone: 0x2f4f3a}]), r: [-3, 0, 3].flatMap(x => [{x, w: 1.3, y: 1.7, h: 2.2, kind: 'win', arch: true, trim, tone: 0x2f4f3a}, {x, w: 1.3, y: 6, h: 2.2, kind: 'win', arch: true, trim, tone: 0x2f4f3a}])}, far)
  slab(m, 'concrete', 0, F, D / 2 + 1.5, W, .25, 3, STONE); for (const y of [F + .15, H - .3]) slab(m, 'plaster', 0, y, z + .08, W, .3, .3, trim); for (const s of [1, -1]) wall(m, 'laterite', s > 0 ? [W / 2, z] : [-W / 2, D / 2], s > 0 ? [W / 2, D / 2] : [-W / 2, z], .8, H, look, [{x: 1.5, w: 1.8, y: .8, h: 3.4, kind: 'void', arch: true, trim}, {x: 1.5, w: 1.8, y: F + .9, h: 3, kind: 'void', arch: true, trim}], far)
  if (!far) for (let i = 0; i < n; i++) for (let q = -4; q <= 4; q++) slab(m, 'plaster', (i - (n - 1) / 2) * bay + q * .25, F + .3, z - .2, .1, .75, .1, trim, 'fblr')
  hip(m, 0, 1.5, W, D + 3, H, 4.1, .9, {c: 0xffffff}, far)
  // Towers at both ends and a gabled porch in the middle for the carriages.
  for (const s of [1, -1]) { const x = s * (W / 2 + .4); shell(m, 'laterite', x, 2.6, 6.2, 11.6, .8, 10.8, look, {f: [{x: 0, w: 2, y: 1.6, h: 2.8, kind: 'win', arch: true, trim, tone: 0x2f4f3a, lit: 1}, {x: 0, w: 2, y: 6, h: 2.8, kind: 'win', arch: true, trim, tone: 0x2f4f3a}], [s > 0 ? 'r' : 'l']: [-2.5, 2.5].map(q => ({x: q, w: 1.4, y: 6, h: 2.4, kind: 'win', arch: true, trim, tone: 0x2f4f3a}))}, far); for (const y of [F + .15, 10.5]) slab(m, 'plaster', x, y, 2.6, 6.5, .3, 11.9, trim); hip(m, x, 2.6, 6.2, 11.6, 10.8, 2.9, .7, {c: 0xffffff}, far) }
  const pz = z + 3; shell(m, 'laterite', 0, pz - .4, 8.6, 5.4, .1, 6, look, {f: [{x: 0, w: 4, y: .1, h: 4.5, kind: 'void', arch: true, trim}], l: [{x: 0, w: 3, y: .1, h: 4, kind: 'void', arch: true, trim}], r: [{x: 0, w: 3, y: .1, h: 4, kind: 'void', arch: true, trim}]}, far); slab(m, 'plaster', 0, 5.7, pz - .4, 8.9, .35, 5.7, trim)
  face(m, 'laterite', [[-4.3, 6, pz + 2.3], [4.3, 6, pz + 2.3], [0, 8.4, pz + 2.3]], [0, 0, 1], look); slope(m, 'tile', [4.8, 5.75, pz + 2.6], [4.8, 5.75, pz - 3.6], [0, 8.5, pz - 3.6], [0, 8.5, pz + 2.6], {c: 0xffffff}, far); slope(m, 'tile', [-4.8, 5.75, pz - 3.6], [-4.8, 5.75, pz + 2.6], [0, 8.5, pz + 2.6], [0, 8.5, pz - 3.6], {c: 0xffffff}, far)
  m.add('surface', rod(0, 10.4, pz + 2.2, .05, 4, 'y', 8), WHITE); m.add('surface', facing(sheet(6, 1, (u, v) => [.05 + u * 1.7, 12.3 - v * 1.1 * (1 - u * .6) - u * .2, pz + 2.2 + .1 * Math.sin(u * 6)]), 0, 0, 1), {c: 0xe06a1a, r: .9}); m.add('surface', facing(sheet(6, 1, (u, v) => [.05 + u * 1.7, 12.3 - v * 1.1 * (1 - u * .6) - u * .2, pz + 2.19 + .1 * Math.sin(u * 6)]), 0, 0, -1), {c: 0xe06a1a, r: .9})
  m.sign('palace', 0, 5.15, pz + 2.36, 4.6, .62)
  return m
}
export function gate(marks, far) { // Lester Gate, 1895
  const m = new Model(marks), look = {c: 0xffffff}, trim = {c: 0xeee4cc}
  slab(m, 'laterite', 0, -deep, 0, 13.6, deep + .15, 3.4, look, 'fblr')
  for (const z of [1, -1]) wall(m, 'laterite', [z * -6.4, z * 1.5], [z * 6.4, z * 1.5], 0, 7.4, look, [{x: 6.4, w: 4.6, y: 0, h: 5.4, kind: 'void', arch: true, trim}, {x: 1.8, w: 1.5, y: 0, h: 2.9, kind: 'void', arch: true, trim}, {x: 11, w: 1.5, y: 0, h: 2.9, kind: 'void', arch: true, trim}, {x: 1.8, w: 1.1, y: 4.1, h: 1.9, kind: 'win', arch: true, trim, shade: false}, {x: 11, w: 1.1, y: 4.1, h: 1.9, kind: 'win', arch: true, trim, shade: false}], far, 1.5)
  for (const s of [1, -1]) { wall(m, 'laterite', [s * 6.4, s * 1.5], [s * 6.4, s * -1.5], 0, 7.4, look, [], far); slab(m, 'laterite', s * 5, 7.4, 0, 2.9, 1.6, 3.1, look, 'fblrt'); hip(m, s * 5, 0, 2.9, 3.1, 9, 1.7, .35, {c: 0xffffff}, far); slab(m, 'plaster', s * 5, 8.85, 0, 3.2, .2, 3.4, trim) }
  for (const y of [3.35, 7.2]) for (const z of [1, -1]) slab(m, 'plaster', 0, y, z * 1.56, y > 4 ? 13 : 0, .28, .2, trim); slab(m, 'laterite', 0, 7.4, 0, 7, .9, 3, look, 'fbt'); if (!far) for (let q = 0; q < 6; q++) slab(m, 'laterite', -2.75 + q * 1.1, 8.3, 0, .6, .5, 3, look, 'fblrt')
  m.sign('gate', 0, 6.35, 1.62, 4.4, .7)
  return m
}
export function busstand(marks, far) { // the ST stand: a long shed with numbered bays
  const m = new Model(marks), W = 36, D = 11, look = {c: 0xe8dcc0}, band = {c: 0xa8261c}
  slab(m, 'concrete', 0, -deep, 0, W + 2, deep + .22, D + 3, STONE, 'fblrt')
  const holes = []; for (let k = 0; k < 9; k++) holes.push({x: (k - 4) * 3.9, w: k % 3 === 1 ? 1.4 : 2.2, y: k % 3 === 1 ? .22 : 1.3, h: k % 3 === 1 ? 2.3 : 1.4, kind: k % 3 === 1 ? 'door' : 'pane', tone: 0x4a5a60, lit: k % 2})
  shell(m, 'plaster', 0, -D / 2 + 2, W, 4, .22, 4.6, look, {f: holes, b: holes.filter((_, k) => k % 3 !== 1)}, far)
  slab(m, 'concrete', 0, 4.6, 0, W + 2.4, .22, D + 2.6, STONE); slab(m, 'plaster', 0, 4.2, D / 2 + 1.2, W + 2.4, 1, .16, band); for (const s of [1, -1]) slab(m, 'plaster', s * (W / 2 + 1.12), 4.2, 0, .16, 1, D + 2.4, band)
  m.sign('busstand', 0, 5.75, D / 2 + 1.2, 13, 1.5); slab(m, 'surface', 0, 4.95, D / 2 + 1.1, 13.3, 1.62, .1, IRON); slab(m, 'plaster', 0, 4.8, -D / 2 + 2, 12, 2.6, 4, look, 'fblrt')
  for (let k = 0; k < 9; k++) { const x = (k - 4) * 4.4; slab(m, 'plaster', x, .22, D / 2 + .6, .42, 4.4, .42, look, 'fblr'); if (!far) { slab(m, 'plaster', x, .22, D / 2 + .6, .46, 1.1, .46, band, 'fblr'); m.sign('bay' + k, x, 3.35, D / 2 + .84, .5, .5); if (k < 8) { slab(m, 'surface', x + 2.2, .68, .6, 2.6, .06, .5, {c: 0x9a9488, r: .5}); for (const s of [-1, 1]) slab(m, 'surface', x + 2.2 + s, .22, .6, .1, .46, .42, STEEL, 'fblr'); slab(m, 'glow', x + 2.2, 4.5, .6, 1.2, .06, .12, {c: 0xf4f6ff}, 'fblru') } } }
  return m
}
export function pump(marks, far) { // an invented brand
  const m = new Model(marks), red = {c: 0xc8421c, r: .4}, w = {c: 0xe9e8e2, r: .4}
  slab(m, 'concrete', 0, -deep, 2, 24, deep + .1, 17, STONE, 'fblrt'); slab(m, 'surface', 0, 5, 4, 15, .85, 9.4, w, 'fblru'); slab(m, 'surface', 0, 5.12, 4, 15.1, .3, 9.5, red, 'fblr'); slab(m, 'tin', 0, 5.85, 4, 15, .04, 9.4, {c: 0xb8bcbc}, 't')
  for (const x of [-4.6, 4.6]) {
    slab(m, 'concrete', x, .1, 4, 1.5, .2, 6, STONE); for (const z of [1.6, 6.4]) slab(m, 'surface', x, .3, z, .4, 4.7, .4, w, 'fblr')
    for (const z of [2.9, 5.1]) { slab(m, 'surface', x, .3, z, .62, 1.55, .8, red); slab(m, 'surface', x, 1.4, z, .66, .5, .7, w); if (!far) for (const s of [1, -1]) { slab(m, 'surface', x + s * .335, 1.5, z, .01, .28, .46, DARK, 'lr'); m.add('surface', pipe([[x + s * .34, 1.35, z + .2], [x + s * .62, .7, z + .34], [x + s * .4, .5, z + .1], [x + s * .36, 1.05, z - .2]], .02, 6), IRON) } }
    if (!far) for (const z of [2, 6]) slab(m, 'glow', x, 4.95, z, 1.4, .06, .5, {c: 0xf4f6ff}, 'fblru')
  }
  shell(m, 'plaster', 0, -4, 12, 5, .1, 3.8, {c: 0xe9e4d4}, {f: [{x: -3.4, w: 3.4, y: .9, h: 1.8, kind: 'pane', tone: 0xc8421c, lit: 1}, {x: 0, w: 1.4, y: .1, h: 2.5, kind: 'pane', tone: 0xc8421c}, {x: 3.4, w: 3.4, y: .9, h: 1.8, kind: 'pane', tone: 0xc8421c, lit: 1}]}, far); slab(m, 'concrete', 0, 3.8, -3.8, 12.8, .3, 6, STONE); m.sign('pump', 0, 3.4, -1.42, 5.5, .62)
  m.sign('pump', 0, 5.43, 8.77, 6, .68); slab(m, 'surface', 10.4, 0, 9.2, .3, 3.9, .3, w, 'fblr'); slab(m, 'surface', 10.4, 3.9, 9.2, 2.3, 2.4, .2, red); m.sign('price', 10.4, 5.1, 9.33, 2, 2.1); m.sign('price', 10.4, 5.1, 9.07, 2, 2.1, Math.PI)
  return m
}
// Schools, colleges and the hospital: long galleries under a tiled roof.
export function hall(marks, k, far) {
  const m = new Model(marks), W = [34, 42, 32, 30][k], D = 9, floors = [2, 2, 3, 2][k], F = 3.6, H = .6 + floors * F, red = k === 1, kind = red ? 'laterite' : 'plaster', look = red ? {c: 0xffffff} : {c: [0xf0deac, 0, 0xe4e6e0, 0xf0cba0][k]}, trim = {c: 0xeee4cc}, tone = [0x2f5b46, 0x2f4f3a, 0x3a6a86, 0x7a3b22][k], n = Math.round(W / 3.4), bay = W / n, z = D / 2 + 2.2
  plinth(m, 0, 1.1, W + .4, D + 2.6, .6); steps(m, 0, z + .2, 5, 3, .6)
  const f = [], b = []; for (let i = 0; i < n; i++) for (let j = 0; j < floors; j++) { const x = (i - (n - 1) / 2) * bay, y = .6 + j * F; f.push(i % 3 === 1 ? {x, w: 1.2, y, h: 2.3, kind: 'door', tone, trim: red ? trim : undefined} : {x, w: 1.6, y: y + .9, h: 1.5, kind: 'win', tone, lit: (i + j) % 3 === 0, shade: false, trim: red ? trim : undefined}); b.push({x, w: 1.5, y: y + .9, h: 1.5, kind: 'win', tone, lit: (i + j) % 4 === 0}) }
  shell(m, kind, 0, 0, W, D, .6, H, look, {f, b}, far)
  const arches = []; for (let j = 0; j < floors; j++) for (let i = 0; i < n; i++) arches.push({x: (i + .5) * bay, w: bay - .75, y: .6 + j * F, h: 2.95, kind: 'void', arch: k !== 2, rise: .8, trim: red ? trim : undefined})
  wall(m, kind, [-W / 2, z], [W / 2, z], .6, H, look, arches, far, .35); for (const s of [1, -1]) wall(m, kind, s > 0 ? [W / 2, z] : [-W / 2, D / 2], s > 0 ? [W / 2, D / 2] : [-W / 2, z], .6, H, look, [], far)
  for (let j = 1; j < floors; j++) { slab(m, 'concrete', 0, .6 + j * F - .15, D / 2 + 1.1, W, .15, 2.2, STONE); slab(m, 'plaster', 0, .6 + j * F - .2, z + .06, W, .22, .2, trim); if (!far) for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * bay; slab(m, 'surface', x, .6 + j * F + .9, z - .15, bay - .75, .06, .06, {c: tone, r: .5}); for (let q = -5; q <= 5; q++) slab(m, 'surface', x + q * (bay - .8) / 11, .6 + j * F, z - .15, .03, .9, .03, {c: tone, r: .5}, 'fblr') } }
  if (k === 2) { slab(m, 'concrete', 0, H, 1.1, W + 1, .2, D + 3.2, STONE); slab(m, 'plaster', 0, H + .2, z + .2, W + 1, .9, .15, trim, 'fbt'); tank(m, W * .3, H + .5, -1, far); tank(m, W * .3 + 1.5, H + .5, -1, far) } else hip(m, 0, 1.1, W, D + 2.2, H, 3.4, .8, {c: 0xffffff}, far)
  // The middle stands out and carries the name.
  shell(m, kind, 0, z + .5, 6.4, 1.6, .6, H + .9, look, {f: [{x: 0, w: 3, y: .6, h: 3.1, kind: 'void', arch: k !== 2, trim: red ? trim : undefined, rise: 1}]}, far); if (k === 2) slab(m, 'concrete', 0, H + .9, z + .5, 6.8, .2, 2, STONE); else gable(m, 0, z + .5, 6.4, 1.6, H + .9, .8, .3, kind, look, {c: 0xffffff}, far)
  m.sign('hall' + k, 0, H - .5, z + 1.34, 5.9, 1); if (k === 2) { slab(m, 'surface', 0, H + 1.2, z + 1.3, .5, 1.5, .1, {c: 0xc8201c, r: .5}); slab(m, 'surface', 0, H + 1.7, z + 1.31, 1.5, .5, .1, {c: 0xc8201c, r: .5}) }
  return m
}
export function jail(marks, far) { // the old jail: high laterite walls, a guarded door, sheds inside
  const m = new Model(marks), W = 44, D = 36, look = {c: 0xf2e6da}, trim = {c: 0xeee4cc}
  shell(m, 'laterite', 0, 0, W, D, -deep, 5, look, {f: [{x: 0, w: 3.2, y: 0, h: 3.9, kind: 'door', tone: 0x2c3a33, arch: true, trim}]}, far); shell(m, 'laterite', 0, 0, W - .9, D - .9, 4, 5, look, {}, true)
  slab(m, 'plaster', 0, 5, D / 2 - .22, W + .3, .22, .8, trim); slab(m, 'plaster', 0, 5, -D / 2 + .22, W + .3, .22, .8, trim); for (const s of [1, -1]) { slab(m, 'plaster', s * (W / 2 - .22), 5, 0, .8, .22, D, trim); shell(m, 'laterite', s * (W / 2 - 1), D / 2 - 1, 3.4, 3.4, -deep, 7, look, {f: [{x: 0, w: 1.2, y: 5.2, h: 1.2, kind: 'pane', tone: 0x33383a}]}, far); hip(m, s * (W / 2 - 1), D / 2 - 1, 3.4, 3.4, 7, 1.6, .5, {c: 0xffffff}, far) }
  for (const z of [-9, 4]) { shell(m, 'laterite', 0, z, 32, 7, -1, 4.4, look, {}, true); gable(m, 0, z, 32, 7, 4.4, 2.5, .6, 'laterite', look, {c: 0xffffff}, true) }
  m.sign('jail', 0, 4.55, D / 2 + .08, 5, .6)
  return m
}
export function stand(marks, far) { // one side of the Gymkhana ground
  const m = new Model(marks), W = 34
  for (let k = 0; k < 6; k++) slab(m, 'concrete', 0, -1, -k * .8, W, 1.4 + k * .42, .8, STONE, far ? 'flrt' : 'flrt'); for (let k = 0; k < 8; k++) slab(m, 'surface', (k - 3.5) * 4.7, 0, -4.7, .18, 6.4, .18, STEEL, 'fblr')
  slope(m, 'tin', [-W / 2 - .5, 5.6, 1.2], [W / 2 + .5, 5.6, 1.2], [W / 2 + .5, 6.7, -5.2], [-W / 2 - .5, 6.7, -5.2], {c: 0x9fb4b8}, far); shell(m, 'plaster', 0, -4.9, W, .2, -1, 3, {c: 0xe4d9ba}, {}, true)
  m.sign('stadium', 0, 6.2, 1.25, 9, .95); slab(m, 'surface', 0, 5.68, 1.18, 9.2, 1.05, .08, IRON)
  return m
}
export function garden(marks, far) { // Shiv Udyan's gate
  const m = new Model(marks), trim = {c: 0xeee4cc}
  for (const s of [1, -1]) { slab(m, 'laterite', s * 2.6, -deep, 0, 1, deep + 3.4, 1, {c: 0xffffff}, 'fblr'); slab(m, 'plaster', s * 2.6, 3.4, 0, 1.3, .25, 1.3, trim); m.add('surface', ball(s * 2.6, 3.95, 0, .34, .34, .34, far ? 6 : 14), {c: 0xeee4cc, r: .8}); if (!far) for (let q = 0; q < 12; q++) slab(m, 'surface', s * (.12 + q * .18), .05, 0, .035, 1.9 + .3 * Math.sin(q / 11 * Math.PI), .035, {c: 0x1f5a3a, r: .5}, 'fblr') }
  if (!far) m.add('surface', pipe([[-2.6, 3.5, 0], [-1.5, 4.5, 0], [0, 4.9, 0], [1.5, 4.5, 0], [2.6, 3.5, 0]], .06, 8), {c: 0x1f5a3a, r: .5}); m.sign('garden', 0, 3.6, .06, 4.2, .8); slab(m, 'surface', 0, 3.17, 0, 4.3, .86, .08, {c: 0x1f5a3a, r: .5})
  return m
}
// Seven metres of garden wall.
export function fence(k, far) { const m = new Model(), red = k === 0; slab(m, red ? 'laterite' : 'plaster', 0, -1.4, 0, 6.96, red ? 2.5 : 2.3, .3, red ? {c: 0xffffff} : {c: 0xe8dcc0}, 'fblr'); slab(m, 'plaster', 0, red ? 1.1 : .9, 0, 6.98, .1, .42, CREAM); if (!far) for (const s of [1, -1]) slab(m, red ? 'laterite' : 'plaster', s * 3.3, -1, 0, .42, red ? 2.35 : 2.2, .42, red ? {c: 0xffffff} : {c: 0xe8dcc0}, 'fblrt'); return m }

// ---- what stands along the streets
export function palm(k, far) { // coconut
  const m = new Model(), r = rand(k + 91), H = [9.5, 11.5, 8][k], lx = [.9, -1.4, .5][k], seg = far ? 5 : 9, pts = [0, .25, .5, .75, 1].map(t => [lx * t * t, -1 + (H + 1) * t, .5 * Math.sin(t * 3 + k) * t])
  m.add('surface', pipe(pts, far ? [.2, .13, .11] : [.27, .19, .15, .135, .13, .12], seg, far ? 4 : 12), {c: 0x7d7264, r: .95}); const [cx, , cz] = pts[4]
  const n = far ? 9 : 19; for (let f = 0; f < n; f++) {
    const a = f * 2.4 + r() * .3, up = 1.15 - 1.75 * (f / n), L = 3.5 + r() * .7, bend = 1.1 + r() * .3, N = far ? 3 : 13, spine = t => { const e = up - bend * t; return [L * t * Math.cos(up - bend * t * .5), L * t * Math.sin(up - bend * t * .55)] }
    const p = [], nn = [], ix = [], col = [], ca = Math.cos(a), sa = Math.sin(a), put = (o, h, s, c) => { p.push(cx + ca * o - sa * s, H + h, cz + sa * o + ca * s); nn.push(ca * .15, .95, sa * .15); col.push(...c); return p.length / 3 - 1 }, dry = f > n - 3, G = dry ? [.17, .11, .045] : [.045 + r() * .02, .1 + r() * .035, .018], tip = G.map(v => v * 1.6)
    if (far) { for (let k2 = 0; k2 < N; k2++) { const [o, h] = spine(k2 / N), [o2, h2] = spine((k2 + 1) / N), w0 = .5 * Math.sin(Math.PI * Math.min(.95, k2 / N + .18)), w1 = .5 * Math.sin(Math.PI * Math.min(.97, (k2 + 1) / N + .1)); for (const s of [1, -1]) { const b = put(o, h, 0, G), c = put(o2, h2, 0, G), d = put(o2 + .1, h2 - w1 * .5, s * w1, tip), e = put(o + .1, h - w0 * .5, s * w0, tip); ix.push(b, c, d, b, d, e) } } }
    else for (let q = 0; q < N * 2; q++) { const t = .1 + .9 * q / (N * 2), [o, h] = spine(t), [o2, h2] = spine(Math.min(1, t + .03)), w = .78 * Math.sin(Math.PI * Math.min(.96, t * .82 + .16)); for (const s of [1, -1]) { const b = put(o, h, 0, G), c = put(o2 + .04, h2, 0, G), d = put(o2 + w * .42, h2 - w * .5, s * w, tip); ix.push(b, c, d) } }
    // Both faces.
    const both = [...ix]; for (let q = 0; q < ix.length; q += 3) both.push(ix[q], ix[q + 2], ix[q + 1]); m.add('surface', {p, n: nn, i: both, c: col}, {r: .6})
  }
  if (!far) for (let q = 0; q < 7; q++) m.add('surface', ball(cx + Math.cos(q * .9) * .3, H - .25 - (q % 2) * .12, cz + Math.sin(q * .9) * .3, .13, .16, .13, 8), {c: q % 3 ? 0x5e7a2c : 0x8a6a34, r: .6})
  return m
}
export function banana(k, far) { const m = new Model(), r = rand(k + 7); for (let c = 0; c < 3; c++) { const x = (c - 1) * .8 + r() * .3, z = r() * .8, H = 1.7 + r() * .9; m.add('surface', rod(x, H / 2 - .2, z, .11, H + .4, 'y', far ? 5 : 8, .07), {c: 0x7d8a4a, r: .8}); for (let f = 0; f < 7; f++) { const a = f * .95 + r(), L = 1.5 + r() * .5, g = (u, v) => { const o = L * v * .85, h = H + 1.1 * v * (1.35 - v * 1.25), w = (u - .5) * .52 * Math.sin(Math.PI * Math.min(.97, v * .9 + .07)); return [x + Math.cos(a) * o - Math.sin(a) * w, h - Math.abs(u - .5) * .14, z + Math.sin(a) * o + Math.cos(a) * w] }, N = far ? 2 : 6; for (const s of [1, -1]) m.add('surface', facing(sheet(2, N, g), 0, s, 0), {c: s > 0 ? 0x5d8a2c : 0x46702a, r: .5}) } } return m }
export function lamp(far) { const m = new Model(); m.add('surface', rod(0, 3.4, 0, .08, 8, 'y', far ? 5 : 10, .05), STEEL); if (!far) slab(m, 'concrete', 0, -.6, 0, .4, .85, .4, STONE, 'fblrt'); m.add('surface', pipe([[0, 7.35, 0], [0, 7.75, .5], [0, 7.8, 1.7]], .035, far ? 4 : 8, 6), STEEL); slab(m, 'surface', 0, 7.78, 2, .3, .1, .75, STEEL); slab(m, 'glow', 0, 7.76, 2, .24, .02, .6, {c: 0xfff0d0}, 'u'); return m }
export function pole(far) { // concrete electricity pole; the wires are hung in the game
  const m = new Model(); slab(m, 'concrete', 0, -1, 0, .24, 9.2, .2, STONE, 'fblrt'); for (const y of [7.2, 7.8]) { slab(m, 'surface', 0, y, .13, 1.7, .08, .08, IRON); if (!far) for (const x of [-.75, 0, .75]) m.add('surface', lathe([[0, 0], [.05, 0], [.07, .05], [.04, .08], [.06, .12], [0, .15]], 8, 'y', x, y + .08, .13), {c: 0xe8e4da, r: .3}) } return m }
export function board(marks, id, w, h, far) { const m = new Model(marks); m.sign(id, 0, 2.6, .05, w, h); slab(m, 'surface', 0, 2.6 - h / 2 - .05, 0, w + .1, h + .1, .06, STEEL); for (const s of [1, -1]) slab(m, 'surface', s * w * .36, -.8, -.06, .09, 3.4 + h / 2, .06, STEEL, 'fblr'); return m }
export function bench(far) { const m = new Model()
  if (!far) {
    for(const x of [-1.22]){
      m.add('surface',lathe([[.18,0],[.26,.4],[.29,.44],[.29,.49],[0,.49]],10,'y',x,0,0),{c:0xb45a39,r:.75})
      for(let i=0;i<9;i++) {
        const a=i*2.4, u=x+.23*Math.cos(a),v=.23*Math.sin(a)
        m.add('surface',ball(u,.55+.1*Math.sin(i*5),v,.125,.175,.13,6),{c:i%2?0x689236:0x387040,r:.8})
        if(i%2) m.add('surface',ball(u,.72,v,.058,.054,.064,6),{c:0xf09c24,r:.72})
      }
    }
    for(let i=0;i<4;i++) slab(m,'surface',0,.51,-.13+i*.1,1.8,.03,.088,WOOD)
  }
   slab(m, 'concrete', 0, .42, 0, 1.8, .08, .45, STONE); slab(m, 'concrete', 0, .5, -.2, 1.8, .45, .07, STONE); for (const s of [1, -1]) slab(m, 'concrete', s * .7, -.4, 0, .14, .82, .4, STONE, 'fblr'); return m }
// Paving, laid piece by piece: the yard of the bus stand and the drive to the palace.
export function paving(w, d, red) { const m = new Model(); slab(m, red ? 'laterite' : 'concrete', 0, -1.4, 0, w, 1.44, d, red ? {c: 0xe8dccf} : PAVING, 'fblrt'); return m }
