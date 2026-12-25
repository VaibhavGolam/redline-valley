// What lives along the ghat besides the game's own cars: a state bus, a goods truck, an auto-rickshaw,
// a motorbike, a scooter, tea stalls, a viewpoint, cows, a dog, langurs and birds.
// Space: x left, y up, z forward, metres. Every vehicle stands on y = 0 and turns about the origin.
import {Model, Hull, box, ball, rod, lathe, pipe, sheet, facing, flesh, cone, hex, blend, smooth, shut, moved, place, V} from './shapes.mjs'
import {tyre} from './tyre.mjs'
import * as T from 'three'

const DARK = {c: 0x14171a, r: .75}, RUBBER = {c: 0x101011, r: .85}, STEEL = {c: 0x9aa0a4, m: .8, r: .38}, CHROME = {c: 0xc8ccd0, m: .95, r: .16}, GREY = {c: 0x3b4044, m: .3, r: .55}
const LENS = {c: 0xf4f2ea, r: .12}, AMBER = {c: 0xe8820e, r: .2}, RED = {c: 0xa80f0c, r: .2}, HIDE = {c: 0x1d1c1c, r: .62}

// ---- wheels, turning about x, outside towards +x
function wheel(R, W, rim, kind) {
  const m = new Model(), r = R * rim, h = W / 2
  // Tyre: rounded shoulders, a bulging wall and grooves round the tread.
  const tread = []; for (let k = 0; k <= 12; k++) { const t = k / 12 * 2 - 1, groove = k === 4 || k === 6 || k === 8; tread.push([R - Math.abs(t) ** 6 * R * .035 - (groove ? R * .025 : 0), t * h * .84]) }
  m.add('surface', lathe([[r, -h * .8], [r + (R - r) * .45, -h], [R - R * .045, -h * .95], ...tread, [R - R * .045, h * .95], [r + (R - r) * .45, h], [r, h * .8]], 40), RUBBER)
  if (kind === 'steel') {
    // Pressed steel, as on a truck or bus: a deep dish, hand holes, a hub and its nuts.
    const paint = {c: 0xb9bdb8, m: .35, r: .45}
    m.add('surface', lathe([[r * 1.02, h * .82], [r * .96, h * .84], [r * .93, h * .6], [r * .86, h * .12], [r * .6, h * .02], [r * .52, h * .3], [r * .3, h * .36], [r * .28, h * .7], [r * .2, h * .8], [0, h * .82]], 40), paint)
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; m.add('surface', ball(h * .09, Math.cos(a) * r * .72, Math.sin(a) * r * .72, .012, r * .1, r * .1, 10), DARK); m.add('surface', rod(h * .4, Math.cos(a + .39) * r * .41, Math.sin(a + .39) * r * .41, r * .045, h * .2, 'x', 6), STEEL) }
  } else if (kind === 'spoke') {
    for (const s of [1, -1]) m.add('surface', lathe([[r, h * .7 * s], [r * .93, h * .72 * s], [r * .9, h * .4 * s], [r * .93, 0]], 40), CHROME)
    m.add('surface', rod(0, 0, 0, r * .16, W * 1.15, 'x', 18), STEEL)
    m.add('surface', lathe([[r * .5, h * .55], [r * .5, h * .62], [r * .2, h * .62]], 30), STEEL)
    // Cast spokes, five pairs.
    for (let k = 0; k < 5; k++) { const a = k * 2 * Math.PI / 5; for (const d of [-.14, .14]) m.add('surface', pipe([[0, Math.cos(a) * r * .14, Math.sin(a) * r * .14], [0, Math.cos(a + d) * r * .92, Math.sin(a + d) * r * .92]], [.013, .009], 6, 2), DARK) }
  } else {
    m.add('surface', lathe([[r * 1.02, h * .8], [r * .95, h * .82], [r * .9, h * .45], [r * .5, h * .3], [r * .3, h * .55], [0, h * .6]], 36), {c: 0xc7cac6, m: .5, r: .4})
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; m.add('surface', ball(h * .4, Math.cos(a) * r * .68, Math.sin(a) * r * .68, .014, r * .1, r * .1, 8), DARK) }
  }
  return m
}
// Two walls that face each other, seen from below or through a gap.
const arch = (side, x0, x1, z, r) => facing(sheet(20, 1, (u, v) => { const a = Math.PI * u; return [side * (x0 + (x1 - x0) * v), .02 + r * .96 + r * Math.sin(a) * .98, z + r * Math.cos(a)] }), 0, -1, 0)

// ---- the red state bus of the Konkan depots: flat front, one big windscreen, a black window band and a domed roof
// Coachwork whose corners have the same radius all round, as sheet steel is bent.
class Coach extends Hull {
  round(y) { const [, w, b, f] = this.row(y); return Math.min(.17, w * .95, (f - b) * .4) }
  sideAt(y, z) { const [, w, b, f] = this.row(y), r = this.round(y), e = Math.max(0, Math.min(r, Math.abs(z - (b + f) / 2) - (f - b) / 2 + r)); return w - r + Math.sqrt(r * r - e * e) }
  endAt(x, y, front) { const [, w, b, f] = this.row(y), r = this.round(y), e = Math.max(0, Math.min(r, Math.abs(x) - w + r)), l = (f - b) / 2 - r + Math.sqrt(r * r - e * e); return (b + f) / 2 + (front ? l : -l) }
  corner(sx, front, a, y, lift = 0) { const [, w, b, f] = this.row(y), r = this.round(y), l = (f - b) / 2 - r; return [sx * (w - r + (r + lift) * Math.cos(a)), y, (b + f) / 2 + (front ? 1 : -1) * (l + (r + lift) * Math.sin(a))] }
  // The skin between two heights, all the way round.
  tube(y0, y1, up) {
    const at = []
    for (const [sx, front] of [[1, true], [-1, true], [-1, false], [1, false]]) { const go = sx > 0 === front; for (let k = 0; k <= 8; k++) at.push([sx, front, Math.PI / 2 * (go ? k : 8 - k) / 8]) }
    const g = sheet(at.length, up, (u, v) => { const [sx, front, a] = at[Math.round(u * at.length) % at.length]; return this.corner(sx, front, a, y0 + (y1 - y0) * v) }, true)
    let d = 0; for (let k = 0; k < g.n.length; k += 3) d += g.n[k] * g.p[k]
    return d < 0 ? facing(g, -g.n[0], -g.n[1], -g.n[2]) : g
  }
}
const bar = (x, y, z, w, h, d, rx = 0) => place(new T.BoxGeometry(w, h, d), x, y, z, rx)
export function bus(marks) {
  const m = new Model(marks), L = 4.6, red = {c: 0xffffff}, ALU = {c: 0xb9bcb8, m: .55, r: .42}, BLACK = {c: 0x17191a, r: .5}, INSIDE = {c: 0x15181a, r: .9}, TINT = {c: 0x26343a}
  const SILL = 1.62, HEAD = 2.64
  const hull = new Coach([[.5, 1.13, -L + .03, L - .05], [.58, 1.16, -L + .01, L - .02], [.9, 1.17, -L, L], [1.62, 1.17, -L, L - .01], [1.8, 1.168, -L, L - .035], [2.64, 1.15, -L + .02, L - .17], [2.76, 1.125, -L + .05, L - .15], [2.88, 1.03, -L + .11, L - .2], [2.98, .82, -L + .24, L - .36], [3.04, .52, -L + .5, L - .66], [3.07, .2, -L + .9, L - 1.1]])
  // Road dust climbs up the lower panels.
  const dusty = g => { g.c = []; for (let k = 0; k < g.p.length; k += 3) { const d = 1 - smooth(.5, 1.15, g.p[k + 1]); g.c.push(1 - .16 * d, 1 - .1 * d, 1 - .25 * d) } return g }
  m.add('paint', dusty(hull.tube(.5, SILL, 12)), red); m.add('paint', hull.tube(HEAD, 3.07, 14), red)
  m.add('paint', bar(0, 3.066, -.1, .42, .012, 2 * L - 2.1), red)
  m.add('surface', bar(0, .52, 0, 2.1, .06, 2 * L - .3), DARK); m.add('surface', bar(0, .42, -.3, .9, .2, 2 * L - 1.4), DARK)
  m.add('surface', bar(0, SILL - .07, 0, 2.24, .03, 2 * L - .22), INSIDE); m.add('surface', bar(0, HEAD + .02, -.05, 2.24, .03, 2 * L - .45), {c: 0x8f8c80, r: .9})
  // Corner posts and the back wall keep the colour of the body; both faces are there, since one looks in through the glass.
  const wall = (make, x, y, z) => { m.add('paint', facing(make(0), x, y, z), red); m.add('surface', facing(make(-.03), -x, -y, -z), INSIDE) }
  for (const s of [1, -1]) for (const front of [true, false]) wall(lift => sheet(8, 6, (u, v) => hull.corner(s, front, Math.PI / 2 * u, SILL - .01 + (HEAD - SILL + .02) * v, lift)), s, 0, front ? 1 : -1)
  wall(lift => hull.end(false, -.1, .1, SILL - .01, HEAD + .01, .002, lift, 2), 0, 0, -1); wall(lift => hull.end(false, -1, 1, 2.5, HEAD + .01, .002, lift, 6), 0, 0, -1)
  // Windows: nine bays, each with two aluminium sashes, some pushed open, and a small fixed light above.
  const Z = 4.41, bay = 2 * Z / 9, slid = [.1, .55, 1, .35, .8, 0, .6, 1, .25, .7, .15, .9]
  for (const s of [1, -1]) {
    const X = y => s * (hull.sideAt(y, 0) - .018)
    m.add('surface', hull.side(s, -Z, Z, 2.25, 2.34, .002, .004, 4), BLACK); m.add('surface', hull.side(s, -Z, Z, 2.56, HEAD + .015, .002, .004, 4), BLACK); m.add('surface', hull.side(s, -Z, Z, SILL - .03, SILL + .035, .002, .004, 4), BLACK)
    m.add('surface', bar(X(2.3), 2.295, 0, .035, .09, 2 * Z), BLACK); m.add('surface', bar(X(2.6), 2.6, 0, .035, .08, 2 * Z), BLACK)
    for (let k = 0; k <= 9; k++) { const z = Z - k * bay, w = k % 9 ? .075 : .06; m.add('surface', bar(s * 1.143, (SILL + HEAD) / 2, z, .044, HEAD - SILL, w), BLACK) }
    for (let k = 0; k < 9; k++) {
      const z1 = Z - k * bay - .045, z0 = z1 - bay + .09, mid = (z0 + z1) / 2, half = (z1 - z0) / 2
      const sash = (z, w, x) => { m.add('glass', bar(s * (x - .002), 1.947, z, .004, .57, w - .04), TINT); for (const e of [-1, 1]) { m.add('surface', bar(s * x, 1.947, z + e * (w / 2 - .016), .018, .6, .032), ALU); m.add('surface', bar(s * x, 1.947 + e * .287, z, .018, .028, w), ALU) } }
      sash(z1 - half / 2, half, 1.15); sash(z0 + half / 2 + slid[(k * 5 + (s > 0 ? 0 : 3)) % 12] * half * .92, half, 1.128)
      m.add('glass', bar(X(2.45), 2.45, mid, .006, .21, 2 * half), {c: 0x182226}); for (const e of [-1, 1]) m.add('surface', bar(X(2.45) + s * .012, 2.45 + e * .1, mid, .01, .012, 2 * half), GREY)
      m.add('surface', bar(X(2.45) + s * .012, 2.45, mid, .01, .2, .014), GREY)
    }
    // Panel joints with their rivet strips, the yellow line and the arches.
    for (const z of [-3.45, -2.72, -1.05, -.1, .85, 3.98]) m.add('surface', hull.side(s, z - .005, z + .005, .56, 1.58, .001, .003, 1), {c: 0x5c0f0b, r: .7})
    m.add('surface', hull.side(s, -L + .2, 4.4, .74, .75, .001, .003, 4), {c: 0x5c0f0b, r: .7})
    m.add('surface', hull.side(s, -L + .19, 4.4, 1.085, 1.135, .004, .005, 12), {c: 0xe7a51c, r: .45})
    for (const z of [3.3, -1.95]) { m.add('surface', facing(sheet(28, 5, (u, v) => { const a = Math.PI * u, r = .56 * v; return [s * 1.175, .44 + r * Math.sin(a) * 1.04, z + r * Math.cos(a)] }), s, 0, 0), {c: 0x060606, r: 1}); m.add('paint', facing(sheet(28, 3, (u, v) => { const a = Math.PI * u, r = .55 + .05 * v; return [s * (1.172 + .022 * Math.sin(v * Math.PI)), .44 + r * Math.sin(a) * 1.04, z + r * Math.cos(a)] }), s, 0, 0), {c: 0xd8d0cc}) }
    m.add('surface', bar(s * 1.02, .3, -2.62, .3, .4, .015), RUBBER)
    for (const z of [2.45, -.55, -4.2]) m.add('surface', hull.side(s, z - .045, z + .045, .92, .965, .01, .012, 2), AMBER)
    m.sign('bus_logo', s * (1.17 + .008), 1.36, s > 0 ? 2.72 : 2.2, .34, .34, s * Math.PI / 2)
    m.sign('plate_bus_mr', s * (1.17 + .006), .86, -4.22, .3, .2, s * Math.PI / 2)
    // Mirror on a bent arm at the front corner.
    m.add('surface', pipe([[s * 1.1, 2.5, 4.36], [s * 1.33, 2.52, 4.6], [s * 1.36, 2.3, 4.62], [s * 1.35, 1.86, 4.62], [s * 1.15, 1.74, 4.5]], .013, 6, 14), DARK)
    m.add('surface', box(s * 1.37, 2.12, 4.64, .19, .36, .06, .025), DARK); m.add('surface', bar(s * 1.37, 2.12, 4.607, .16, .32, .008), {c: 0x9fb0ba, m: 1, r: .06})
  }
  // Passenger door behind the front wheel on the kerb side: it hangs lower than the skirt, with a step and a grab rail.
  m.add('paint', dusty(hull.side(1, 1.5, 2.42, .37, 1.56, .02, .016, 8)), red)
  for (const z of [1.5, 2.42]) m.add('surface', bar(1.18, .97, z, .02, 1.2, .012), {c: 0x3a0a08, r: .8})
  m.add('surface', bar(1.05, .37, 1.96, .32, .03, .88), DARK); m.add('surface', pipe([[1.2, 1.02, 1.62], [1.235, 1.08, 1.62], [1.235, 1.42, 1.62], [1.2, 1.48, 1.62]], .011, 6, 8), ALU); m.add('surface', bar(1.2, 1.3, 2.33, .03, .035, .12), CHROME)
  m.add('surface', hull.side(1, 1.5, 2.42, 1.085, 1.135, .004, .021, 4), {c: 0xe7a51c, r: .45})
  // The low window by the front corner, for seeing the kerb, and the driver's door opposite.
  m.add('surface', hull.side(1, 4.08, 4.34, 1.16, 1.56, .04, .008, 4), ALU); m.add('surface', hull.side(1, 4.11, 4.31, 1.19, 1.53, .03, .013, 4), {c: 0x141b1e, r: .15})
  m.add('surface', bar(-1.185, 1.4, 4.02, .03, .035, .12), CHROME)
  // Windscreen: one sheet in a black rubber seal, wipers hung from the top, boards behind the glass.
  const seal = (x0, x1, y0, y1, front, wide, at) => { for (const e of [0, 1]) { m.add('surface', hull.end(front, x0, x1, e ? y1 - wide : y0, e ? y1 : y0 + wide, .002, at, 14), BLACK); m.add('surface', hull.end(front, e ? x1 - wide : x0, e ? x1 : x0 + wide, y0, y1, .002, at, 2), BLACK) } }
  const WY0 = 1.75, WY1 = 2.62
  m.add('paint', facing(hull.end(true, -1.0, 1.0, SILL - .01, WY0 + .02, .002, .001, 12), 0, 0, 1), red)
  seal(-1.0, 1.0, WY0, WY1, true, .04, .008); m.add('glass', hull.end(true, -.97, .97, WY0 + .03, WY1 - .03, .05, .003, 20), {c: 0x2a3b42})
  for (const [x, dx] of [[.5, -.12], [-.32, -.1]]) { const P = y => hull.endAt(0, y, true) + .03; m.add('surface', pipe([[x, 2.63, P(2.63)], [x + dx * .4, 2.35, P(2.35)], [x + dx, 2.0, P(2.0)]], .009, 5, 6), DARK); m.add('surface', bar(x + dx * .9, 2.14, P(2.14) - .008, .014, .46, .012, -.18), DARK) }
  const inner = (y, d = .055) => hull.endAt(0, y, true) - d
  m.sign('bus_service', -.55, 2.5, inner(2.5), .74, .142, 0, -.16); m.sign('bus_board', .42, 2.47, inner(2.47), .96, .155, 0, -.16)
  m.add('surface', bar(0, 1.68, 4.33, 2.1, .16, .34), {c: 0x23282b, r: .8})
  // The driver's wheel, flat as in every bus.
  const ring = Array.from({length: 17}, (_, k) => { const a = 2 * Math.PI * k / 16; return [-.55 + .22 * Math.cos(a), 1.8 + .22 * Math.sin(a) * .62, 3.94 - .22 * Math.sin(a) * -.78] })
  m.add('surface', pipe(ring, .013, 6, 32), DARK); m.add('surface', pipe([[-.55, 1.8, 3.94], [-.55, 1.58, 4.12]], .022, 6, 2), DARK); m.add('surface', bar(-.55, 1.8, 3.94, .42, .014, .03), DARK)
  // The face: a black grille with square lamps at its ends, red louvres, two yellow plates and a white line.
  const line = (x0, x1, y0, y1, look, lift = .006) => m.add('surface', hull.end(true, x0, x1, y0, y1, .003, lift, 10), look)
  line(-.98, .98, 1.565, 1.6, {c: 0xe8e2d6, r: .5})
  m.add('surface', hull.end(true, -.96, .96, .9, 1.3, .035, .006, 14), {c: 0x0e1011, r: .75})
  for (let k = 0; k < 7; k++) m.add('surface', bar(0, .945 + k * .052, L + .016, 1.28, .018, .022), {c: 0x25292b, r: .55})
  for (const x of [-.64, -.32, 0, .32, .64]) m.add('surface', bar(x, 1.1, L + .018, .022, .36, .026), {c: 0x25292b, r: .55})
  m.add('surface', bar(0, 1.12, L + .03, .4, .1, .02), {c: 0x2c3134, r: .4}); m.sign('bus_badge', 0, 1.12, L + .042, .36, .075)
  for (let k = 0; k < 3; k++) { line(-.36, .36, .78 + k * .036, .794 + k * .036, {c: 0x2a0806, r: .8}); line(-.34 + .22 * k, -.16 + .24 * k, 1.36, 1.385, {c: 0x2a0806, r: .8}) }
  m.sign('plate_bus', .7, 1.44, L + .012, .36, .22); m.sign('plate_bus_mr', -.7, 1.44, L + .012, .36, .22)
  for (const s of [1, -1]) {
    m.add('surface', box(s * .81, 1.05, L + .012, .27, .23, .04, .015), GREY); m.add('surface', bar(s * .81, 1.05, L + .034, .235, .195, .006), CHROME); m.add('head', box(s * .81, 1.05, L + .036, .215, .175, .022, .01), LENS)
    m.add('surface', bar(s * 1.02, 1.4, L - .012, .13, .06, .03), AMBER)
    m.add('surface', pipe([[s * .32, .62, L + .1], [s * .32, .5, L + .15], [s * .52, .47, L + .15], [s * .55, .56, L + .1]], .013, 6, 10), GREY)
  }
  m.add('surface', box(0, .64, L + .04, 2.34, .2, .17, .035), {c: 0x1b1e20, r: .55}); m.add('surface', box(0, .64, L + .13, .46, .1, .03, .012), GREY)
  // The back: two windows, a dark line, plates over the lamps, and a ladder up to the carrier.
  const back = -L
  for (const [x0, x1] of [[.09, 1.0], [-1.0, -.09]]) { seal(x0, x1, SILL - .012, 2.52, false, .03, .008); m.add('glass', hull.end(false, x0 + .02, x1 - .02, SILL + .04, 2.5, .05, .003, 8), TINT) }
  m.add('surface', hull.end(false, -1.0, 1.0, 1.44, 1.485, .003, .004, 8), {c: 0x7d100c, r: .5})
  for (const x of [-.55, .1, .62]) m.add('surface', bar(x, 1.05, back - .002, .008, .98, .008), {c: 0x5c0f0b, r: .7})
  m.sign('plate_bus', .78, .92, back - .012, .36, .22, Math.PI); m.sign('plate_bus_mr', -.78, .92, back - .012, .36, .22, Math.PI)
  for (const s of [1, -1]) { m.add('surface', box(s * .78, .73, back - .012, .34, .11, .05, .012), {c: 0xd9a514, r: .5}); m.add('brake', box(s * .84, .73, back - .034, .17, .085, .03, .01), RED); m.add('surface', box(s * .68, .73, back - .034, .09, .085, .03, .01), AMBER) }
  m.sign('bus_back', -.22, 1.0, back - .01, .62, .09, Math.PI); m.sign('bus_depot', -.72, 1.24, back - .01, .3, .1, Math.PI)
  m.add('surface', box(0, .56, back - .03, 2.3, .13, .13, .02), {c: 0x24282b, r: .55})
  const IRON = {c: 0x3a2320, m: .2, r: .6}, RACK = 3.24
  for (const x of [.28, .62]) m.add('surface', pipe([[x, .62, back - .06], [x, 1.6, back - .06], [x, 2.7, back - .05], [x, 3.12, back + .06], [x, RACK + .02, back + .34], [x, 3.1, back + .62]], .015, 6, 18), IRON)
  for (let k = 0; k < 8; k++) m.add('surface', rod(.45, .82 + k * .29, back - .06, .011, .34, 'x', 6), IRON)
  // The carrier over the back half, with its rails, slats and a few loads.
  const C0 = -3.95, C1 = .5
  for (const s of [1, -1]) { m.add('surface', rod(s * .8, RACK, (C0 + C1) / 2, .014, C1 - C0, 'z', 6), IRON); m.add('surface', rod(s * .8, RACK - .12, (C0 + C1) / 2, .01, C1 - C0, 'z', 5), IRON); for (let k = 0; k < 6; k++) m.add('surface', rod(s * .8, 3.11, C0 + k * (C1 - C0) / 5, .012, .28, 'y', 5), IRON) }
  for (const z of [C0, C1]) m.add('surface', rod(0, RACK, z, .014, 1.6, 'x', 6), IRON)
  for (let k = 0; k < 9; k++) m.add('surface', bar(0, 3.095, C0 + .1 + k * (C1 - C0 - .2) / 8, 1.58, .016, .07), IRON)
  m.add('surface', box(.2, 3.26, -2.9, .72, .3, .5, .08, 0, .2), {c: 0x5a3b24, r: .8}); m.add('surface', box(-.3, 3.24, -2.1, .6, .26, .66, .11, 0, -.3), {c: 0x31556e, r: .85}); m.add('surface', ball(.32, 3.24, -1.4, .32, .17, .28, 14), {c: 0xc7b48a, r: .95})
  // Seats two and two, and some travellers.
  for (let k = 0; k < 7; k++) for (const s of [1, -1]) if (s < 0 || k) m.add('surface', bar(s * .62, 1.79, 1.55 - k * .86, .92, .5, .09, -.12), {c: 0x2b4a63, r: .85})
  const riders = [['sit_woman', .82, 1.0], ['sit_man', .42, -.72], ['sit_man', .84, -1.58], ['sit_woman', .84, -3.3], ['sit_man', -.84, .98], ['sit_woman', -.84, -.74], ['sit_man', -.84, -2.46]].map(([who, x, z]) => [who, x, .88, z - .15])
  const R = .48
  return {model: m, riders, wheel: wheel(R, .28, .56, 'steel'), wheels: [[1.0, 3.3, 1], [-1.0, 3.3, 1], [.98, -1.95, 0], [-.98, -1.95, 0]].map(([x, z, f]) => [x, R, z, f]), radius: R, half: [1.18, 4.74], beams: [.81, 1.05, L],
    paint: [0xd41c0c], driver: {look: {skin: 3, beard: 1, top: 1, jacket: 13, trousers: 2, hair: 3, hat: 0}, hip: [-.55, 1.42, 3.42], wheel: [-.55, 1.8, 3.94], lean: .05, low: 1.1}}
}
// ---- the goods truck: a rounded cab, a wooden body with painted planks, a tarpaulin
export function truck(marks) {
  const m = new Model(marks), F = 3.05
  const cab = new Hull([[.62, 1.02, 1.52, F - .06], [.75, 1.07, 1.5, F], [1.3, 1.08, 1.5, F], [1.62, 1.07, 1.5, F - .03], [2.3, 1.0, 1.5, F - .26], [2.5, .93, 1.52, F - .36], [2.6, .78, 1.6, F - .5], [2.64, .4, 1.8, F - .85]], 9)
  m.add('paint', cab.mesh(80, 28))
  m.add('surface', box(0, .72, -.5, .86, .2, 6.2, .03), DARK)
  const stripe = {c: 0xf0c21f, r: .45}, white = {c: 0xe9e4d3, r: .5}
  m.add('surface', cab.end(true, -1.0, 1.0, 1.58, 2.32, .13, .012, 30), {c: 0x0a0c0d, r: .3}); m.add('glass', cab.end(true, -.95, .95, 1.62, 2.28, .1, .024, 30), {c: 0x22343c})
  m.add('surface', cab.end(true, -.62, .62, .98, 1.3, .06, .008, 20), DARK)
  for (let k = 0; k < 4; k++) m.add('surface', cab.end(true, -.57, .57, 1.02 + k * .07, 1.045 + k * .07, .01, .02, 20), CHROME)
  m.add('surface', cab.end(true, -.99, .99, 1.4, 1.5, .02, .006, 24), stripe); m.sign('truck_front', 0, 1.45, F + .02, .9, .12)
  // A sun visor, painted, with little flags of tinsel along it.
  m.add('paint', facing(sheet(24, 3, (u, v) => { const x = (u * 2 - 1) * .97; return [x, 2.42 - .1 * v, cab.endAt(x * .9, 2.4, true) + .02 + .26 * v] }), 0, 1, .4)); m.add('paint', facing(sheet(24, 3, (u, v) => { const x = (u * 2 - 1) * .97; return [x, 2.41 - .1 * v, cab.endAt(x * .9, 2.4, true) + .02 + .26 * v] }), 0, -1, -.4))
  m.sign('truck_board', 0, 2.7, F - .62, 1.5, .22, 0, -.12); m.add('surface', box(0, 2.7, F - .65, 1.58, .28, .05, .02, -.12), {c: 0x7a1010, r: .5})
  for (const s of [1, -1]) {
    m.add('surface', cab.side(s, 1.85, 2.72, 1.6, 2.24, .08, .012, 12), {c: 0x0a0c0d, r: .3}); m.add('glass', cab.side(s, 1.9, 2.67, 1.64, 2.2, .06, .023, 12), {c: 0x1c2a30})
    m.add('surface', cab.side(s, 1.56, 2.86, 1.38, 1.47, .02, .006, 16), stripe)
    m.add('surface', box(s * 1.09, 1.3, 1.92, .03, .03, .16, .012), CHROME)
    m.add('surface', pipe([[s * .98, 2.2, 2.6], [s * 1.26, 2.28, 2.78], [s * 1.32, 2.1, 2.8]], .015, 8), DARK); m.add('surface', box(s * 1.32, 1.92, 2.8, .18, .34, .06, .03), DARK); m.add('surface', box(s * 1.32, 1.92, 2.767, .155, .3, .01, .004), {c: 0x9fb0ba, m: 1, r: .06})
    const x = s * .82, z = cab.endAt(.82, .92, true)
    m.add('surface', cab.end(true, x - .15, x + .15, .8, 1.06, .05, .01, 10), CHROME); m.add('head', ball(x, .93, z - .01, .1, .1, .055, 18), LENS); m.add('surface', cab.end(true, x - .13, x + .13, 1.1, 1.17, .02, .012, 8), AMBER)
    // Wheel arches in front, mudguards behind.
    m.add('surface', facing(sheet(28, 6, (u, v) => { const a = Math.PI * u, r = .54 * v; return [s * 1.095, .5 + r * Math.sin(a), 2.2 + r * Math.cos(a)] }), s, 0, 0), {c: 0x050505, r: 1}); m.add('surface', facing(sheet(28, 3, (u, v) => { const a = Math.PI * u, r = .54 + .07 * v; return [s * 1.1, .5 + r * Math.sin(a), 2.2 + r * Math.cos(a)] }), s, 0, 0), DARK)
    m.add('surface', facing(sheet(24, 4, (u, v) => { const a = Math.PI * (.08 + .84 * u); return [s * (.62 + .46 * v), .47 + .56 * Math.sin(a), -1.75 + .56 * Math.cos(a)] }), 0, 1, 0), DARK)
    m.add('surface', box(s * .9, .3, -2.36, .4, .42, .02, .008), RUBBER)
    m.add('surface', rod(s * .82, .72, .15, .24, .9, 'z', 22), STEEL) // tank
    m.add('surface', box(s * 1.02, .62, 1.15, .06, .4, .34, .02), GREY)
  }
  m.add('surface', box(0, .62, F - .02, 2.16, .2, .22, .06), {c: 0xdedad0, r: .5}); for (let k = 0; k < 6; k++) m.add('surface', box(-.95 + k * .38, .62, F + .092, .15, .19, .012, .004, 0, 0, .5), {c: 0x15181a, r: .5})
  m.sign('plate_truck', 0, .8, F + .03, .46, .11)
  // The body: posts, planks with painted stripes, and a load under canvas.
  const Z0 = -3.35, Z1 = 1.36, mid = (Z0 + Z1) / 2, len = Z1 - Z0
  m.add('surface', box(0, .98, mid, 2.24, .14, len, .03), GREY)
  for (const s of [1, -1]) {
    for (let k = 0; k < 6; k++) m.add(k % 2 ? 'paint' : 'surface', box(s * 1.1, 1.13 + k * .15, mid, .04, .135, len, .01), k % 2 ? {} : k === 2 ? stripe : {c: 0x7b4a26, r: .75})
    for (let k = 0; k < 7; k++) m.add('surface', box(s * 1.135, 1.5, Z0 + .06 + k * (len - .12) / 6, .05, 1.0, .08, .012), {c: 0x272c30, r: .5})
    for (let k = 0; k < 4; k++) m.add('surface', box(s * 1.165, 1.2, Z0 + .5 + k * 1.2, .01, .07, .16, .003), k % 2 ? {c: 0xd02a1c, r: .2} : AMBER)
  }
  for (const [z, d] of [[Z0, -1], [Z1, 1]]) for (let k = 0; k < 6; k++) m.add(k % 2 ? 'paint' : 'surface', box(0, 1.13 + k * .15, z, 2.2, .135, .04, .01), k % 2 ? {} : k === 2 ? stripe : {c: 0x7b4a26, r: .75})
  const load = new Hull([[1.9, 1.09, Z0 + .02, Z1 - .02], [2.1, 1.08, Z0 + .03, Z1 - .03], [2.45, 1.0, Z0 + .12, Z1 - .1], [2.68, .8, Z0 + .3, Z1 - .28], [2.78, .45, Z0 + .6, Z1 - .6], [2.8, .15, Z0 + 1, Z1 - 1]], 8), g = load.mesh(96, 26)
  // Folds in the canvas between the ropes.
  for (let k = 0; k < g.p.length; k += 3) { const [x, y, z] = [g.p[k], g.p[k + 1], g.p[k + 2]], f = .018 * Math.sin(z * 9 + 3 * Math.sin(y * 3)) + .012 * Math.sin(z * 23 + y * 7); g.p[k] += Math.sign(x) * f; g.p[k + 1] += f * smooth(2.3, 2.7, y) }
  m.add('surface', shut({p: g.p, i: g.i, n: []}), {c: 0x2f5a4c, r: .88})
  for (let k = 0; k < 6; k++) { const z = Z0 + .45 + k * .76; m.add('surface', pipe([1, .97, .88, .7, .4, 0, -.4, -.7, -.88, -.97, -1].map(t => [Math.sign(t) * 1.13 * Math.abs(t) ** .8, 1.95 + .885 * (1 - Math.abs(t) ** 5), z + .05 * Math.sin(t * 5)]), .012, 6, 24), {c: 0xc9b78d, r: .9}) }
  m.sign('horn_ok', 0, 1.66, Z0 - .028, 1.7, .26, Math.PI); m.sign('truck_back', 0, 1.35, Z0 - .028, 1.5, .17, Math.PI)
  m.add('surface', box(0, .66, Z0 + .04, 2.1, .16, .1, .03), {c: 0xdedad0, r: .5}); m.sign('plate_truck', -.5, .85, Z0 - .012, .46, .11, Math.PI)
  for (const s of [1, -1]) { m.add('brake', box(s * .9, .86, Z0 - .02, .22, .11, .05, .02), RED); m.add('surface', box(s * .67, .86, Z0 - .02, .14, .11, .05, .02), AMBER) }
  const R = .47
  return {model: m, wheel: wheel(R, .27, .56, 'steel'), wheels: [[.95, 2.2, 1], [-.95, 2.2, 1], [.92, -1.75, 0], [-.92, -1.75, 0]].map(([x, z, f]) => [x, R, z, f]), radius: R, half: [1.13, 3.36], beams: [.82, .93, 3.05],
    paint: [0xc4571a, 0x1b5f8a, 0xb02a20, 0x2d7a4a], driver: {look: {skin: 1, beard: 1, top: 1, jacket: 5, trousers: 3, hair: 3, hat: 0}, hip: [-.52, 1.3, 2.05], wheel: [-.52, 1.62, 2.55], lean: .04, low: 1.0}}
}

// ---- the auto-rickshaw, open at the sides
export function rickshaw(marks) {
  const m = new Model(marks), yellow = {c: 0xe9b016, r: .38}, black = {c: 0x17181a, r: .8}
  // Nose and leg shield, one curved shell; behind it the floor and the tub under the bench.
  const nose = new Hull([[.3, .3, .5, 1.12], [.42, .43, .42, 1.24], [.65, .5, .52, 1.29], [.88, .53, .66, 1.22], [1.02, .53, .74, 1.12], [1.06, .5, .78, 1.06]], 3.4)
  m.add('paint', nose.mesh(72, 24))
  m.add('surface', box(0, .33, .1, 1.18, .06, 1.5, .025), black)
  const tub = new Hull([[.28, .58, -1.26, -.42], [.4, .65, -1.36, -.34], [.62, .68, -1.4, -.34], [.8, .67, -1.38, -.36], [.86, .63, -1.32, -.4]], 6)
  m.add('paint', tub.mesh(72, 18))
  // Seats: the driver's narrow one over the engine tunnel, the passengers' bench.
  m.add('surface', box(0, .5, -.02, .5, .3, .5, .06), black); m.add('surface', box(0, .72, -.02, .62, .12, .4, .05), {c: 0x6a1d1c, r: .6})
  m.add('surface', box(0, .9, -.72, 1.12, .14, .52, .06), {c: 0x6a1d1c, r: .6}); m.add('surface', box(0, 1.2, -1.05, 1.12, .52, .13, .06, -.14), {c: 0x6a1d1c, r: .6})
  // The hood: canvas over hoops, yellow on top, black behind, with small windows.
  const hood = (y, z) => { const t = Math.min(1, Math.max(0, (z + 1.34) / 1.94)); return 1.74 + .07 * Math.sin(Math.PI * Math.min(1, t * 1.05)) - .16 * smooth(.16, 0, t) - .1 * smooth(.8, 1, t) }
  const roof = (u, v, sink) => { const z = -1.36 + 1.96 * v, a = Math.PI * u, w = .67 - .05 * smooth(.7, 1, v), top = hood(0, z), c = Math.cos(a), s = Math.sin(a); return [(w - sink) * Math.sign(c) * Math.abs(c) ** .5, 1.42 + (top - 1.42 - sink) * Math.abs(s) ** .5, z] }
  m.add('surface', facing(sheet(36, 20, (u, v) => roof(u, v, 0)), 0, 1, 0), yellow); m.add('surface', facing(sheet(36, 20, (u, v) => roof(u, v, .02)), 0, -1, 0), black)
  m.add('surface', facing(sheet(18, 14, (u, v) => { const x = (u * 2 - 1) * .665, y = .84 + v * .9; const lim = roof(Math.acos(Math.sign(-(u * 2 - 1)) * Math.min(1, Math.abs(u * 2 - 1)) ** 2) / Math.PI, 0, 0)[1]; return [x, Math.min(y, lim), -1.36 - .05 * Math.sin(Math.PI * v) * (1 - (u * 2 - 1) ** 4)] }), 0, 0, -1), black)
  m.add('surface', facing(sheet(18, 14, (u, v) => { const x = (u * 2 - 1) * .65, y = .84 + v * .84; return [x, y, -1.33] }), 0, 0, 1), black)
  m.add('glass', facing(sheet(8, 4, (u, v) => [(u - .5) * .56, 1.24 + v * .24, -1.425]), 0, 0, -1), {c: 0x6d7a7a})
  for (const s of [1, -1]) {
    // Canvas side at the back, then open; hoops and posts.
    m.add('surface', facing(sheet(8, 8, (u, v) => [s * .664, .84 + v * .58, -1.36 + u * (.5 - .18 * v)]), s, 0, 0), black); m.add('surface', facing(sheet(8, 8, (u, v) => [s * .65, .84 + v * .58, -1.36 + u * (.5 - .18 * v)]), -s, 0, 0), black)
    m.add('surface', pipe([[s * .52, 1.0, .82], [s * .56, 1.45, .66], [s * .58, 1.68, .5]], .02, 8), black)
    m.add('surface', pipe([[s * .64, .34, -.36], [s * .65, .9, -.38], [s * .64, 1.5, -.4], [s * .55, 1.72, -.4]], .018, 8), black)
    m.add('surface', pipe([[s * .62, .72, -.36], [s * .62, .74, .3]], .014, 6, 3), CHROME)
    m.add('surface', facing(sheet(18, 3, (u, v) => { const a = Math.PI * u, r = .27 + .05 * v; return [s * (.69 + .03 * Math.sin(v * Math.PI)), .24 + r * Math.sin(a), -.86 + r * Math.cos(a)] }), s, 0, 0), black); m.add('surface', facing(sheet(18, 4, (u, v) => { const a = Math.PI * u, r = .27 * v; return [s * .688, .24 + r * Math.sin(a), -.86 + r * Math.cos(a)] }), s, 0, 0), {c: 0x050505, r: 1})
    m.add('head', ball(s * .3, .82, 1.2, .075, .075, .04, 16), LENS); m.add('surface', lathe([[.095, 0], [.09, .02], [.075, .022]], 20, 'y'), CHROME); m.pieces.push(moved(m.pieces.pop(), new T.Matrix4().makeRotationX(Math.PI / 2).setPosition(s * .3, .82, 1.2)))
    m.add('surface', ball(s * .43, .7, 1.14, .04, .03, .03, 10), AMBER)
    m.add('brake', box(s * .56, .7, -1.405, .1, .12, .04, .015), RED); m.add('surface', box(s * .56, .58, -1.4, .1, .06, .04, .015), AMBER)
    m.add('surface', pipe([[s * .54, 1.12, .8], [s * .74, 1.18, .86]], .01, 6, 3), DARK); m.add('surface', box(s * .78, 1.2, .86, .1, .14, .03, .014), DARK)
  }
  // Windscreen in a thin frame.
  const glass = (u, v) => { const x = (u * 2 - 1) * (.52 - .02 * v), y = 1.05 + v * .6; return [x, y, .98 - .38 * v - .16 * (u * 2 - 1) ** 2] }
  m.add('glass', facing(sheet(16, 6, glass), 0, 0, 1), {c: 0x7d8f94}); m.add('surface', pipe([0, .2, .4, .6, .8, 1].map(u => glass(u, 1)), .016, 6), black); m.add('surface', pipe([0, .2, .4, .6, .8, 1].map(u => glass(u, 0)), .016, 6), black)
  m.add('surface', pipe([[.05, 1.07, 1.0], [.2, 1.4, .8]], .008, 6, 3), DARK)
  // Handlebar, front fork and mudguard, bumpers, meter.
  m.add('surface', pipe([[.34, 1.0, .52], [.16, 1.03, .62], [-.16, 1.03, .62], [-.34, 1.0, .52]], .016, 8), DARK); for (const s of [1, -1]) m.add('surface', pipe([[s * .24, 1.01, .575], [s * .36, .995, .51]], .022, 8, 2), RUBBER)
  m.add('surface', rod(0, .8, .66, .03, .5, 'y'), DARK)
  m.add('surface', facing(sheet(16, 6, (u, v) => { const a = Math.PI * (.05 + .8 * u); return [(v - .5) * .16, .24 + (.27 - .5 * (v - .5) ** 2) * Math.sin(a), 1.0 + .27 * Math.cos(a)] }), 0, 1, 0), DARK)
  m.add('surface', pipe([[.42, .42, 1.18], [.2, .4, 1.36], [-.2, .4, 1.36], [-.42, .42, 1.18]], .018, 8), CHROME); m.add('surface', pipe([[.62, .4, -1.36], [.3, .4, -1.46], [-.3, .4, -1.46], [-.62, .4, -1.36]], .018, 8), CHROME)
  m.sign('plate_auto', 0, .62, 1.305, .3, .1, 0, -.06); m.sign('plate_auto', 0, .62, -1.412, .3, .1, Math.PI); m.sign('auto_back', 0, 1.04, -1.425, .9, .14, Math.PI)
  m.add('surface', box(.42, 1.12, .72, .12, .16, .1, .02), GREY)
  const R = .235
  return {model: m, wheel: wheel(R, .11, .55, 'plain'), wheels: [[0, R, 1.0, 1], [.6, R, -.86, 0], [-.6, R, -.86, 0]], radius: R, half: [.7, 1.42], beams: [.3, .82, 1.2],
    paint: [0xe9b016, 0x1a1b1d, 0xe9b016, 0x1e6b3c], driver: {look: {skin: 3, beard: 1, top: 1, jacket: 3, trousers: 3, hair: 0, hat: 0}, hip: [0, .86, -.02], lean: .02, bars: [.3, 1.0, .54], feet: [[.16, .38, .5], [-.16, .38, .5]]}}
}

// ---- two wheels
export function bike(marks) {
  const m = new Model(marks), fz = .7, rz = -.63, R = .305
  // Tank and seat as soft shapes, frame and engine between.
  m.add('paint', flesh([cone([0, .84, .06], [0, .88, .34], .11, .145), {at: [.075, .86, .24], size: [.08, .1, .17]}, {at: [-.075, .86, .24], size: [.08, .1, .17]}, cone([0, .82, -.1], [0, .8, -.02], .07, .09)], .09, .017, () => [1, 1, 1]))
  m.add('surface', flesh([cone([0, .83, -.02], [0, .86, -.3], .1, .125), cone([0, .87, -.3], [0, .93, -.72], .12, .1)], .1, .02, () => hex(0x1b1b1c)), HIDE)
  m.add('paint', flesh([cone([0, .8, -.3], [0, .88, -.86], .085, .055), {at: [.09, .72, -.3], size: [.035, .1, .19], pitch: .25}, {at: [-.09, .72, -.3], size: [.035, .1, .19], pitch: .25}], .06, .016, () => [1, 1, 1]))
  m.add('brake', box(0, .85, -.93, .15, .07, .05, .025), RED); for (const s of [1, -1]) { m.add('surface', ball(s * .15, .8, -.88, .035, .03, .03, 10), AMBER); m.add('surface', rod(s * .09, .8, -.87, .008, .1, 'x', 6), DARK) }
  m.add('surface', pipe([[.13, .97, -.5], [.14, .99, -.8], [.06, 1.0, -.92], [-.06, 1.0, -.92], [-.14, .99, -.8], [-.13, .97, -.5]], .012, 8), STEEL)
  m.add('surface', pipe([[0, .92, .42], [0, .72, .3], [0, .42, .22], [0, .32, .02], [0, .34, -.18], [0, .62, -.22]], .022, 8), DARK)
  m.add('surface', box(0, .4, .02, .22, .22, .3, .06), {c: 0x5e6366, m: .7, r: .45}); for (let k = 0; k < 6; k++) m.add('surface', box(0, .54 + k * .028, .12, .2, .012, .2, .005, .25), {c: 0x43484b, m: .6, r: .5})
  for (const s of [1, -1]) m.add('surface', rod(s * .13, .39, .0, .085, .04, 'x', 20), STEEL)
  m.add('surface', pipe([[-.06, .56, .22], [-.08, .46, .34], [-.1, .28, .22], [-.13, .27, -.2], [-.16, .34, -.4], [-.17, .42, -.8]], [.018, .018, .02, .024, .042, .046], 10), CHROME)
  for (const s of [1, -1]) {
    m.add('surface', pipe([[s * .085, .95, .46], [s * .085, .62, .59], [s * .08, R, fz]], [.022, .026, .02], 8), CHROME)
    m.add('surface', pipe([[s * .08, .36, -.2], [s * .085, R, rz]], .018, 8, 3), DARK); m.add('surface', pipe([[s * .11, .78, -.52], [s * .1, .36, rz + .06]], .02, 8, 3), CHROME)
    m.add('surface', rod(s * .17, .33, .02, .016, .12, 'x', 8), RUBBER); m.add('surface', rod(s * .17, .42, -.38, .014, .1, 'x', 8), RUBBER)
    m.add('surface', pipe([[s * .27, 1.08, .42], [s * .32, 1.2, .46]], .007, 6, 3), DARK); m.add('surface', ball(s * .33, 1.24, .46, .05, .035, .016, 12), DARK)
    m.add('surface', pipe([[s * .27, 1.06, .38], [s * .38, 1.045, .34]], .019, 8, 2), RUBBER); m.add('surface', ball(s * .14, .92, .54, .03, .028, .03, 10), AMBER)
  }
  m.add('surface', pipe([[.38, 1.045, .34], [.2, 1.08, .42], [0, 1.0, .46], [-.2, 1.08, .42], [-.38, 1.045, .34]], .013, 8), DARK)
  m.add('surface', ball(0, .96, .52, .1, .1, .09, 18), DARK); m.add('head', ball(0, .96, .565, .085, .085, .055, 18), LENS); m.add('surface', box(0, 1.07, .47, .16, .05, .09, .02, -.5), DARK)
  for (const [z, r, a0, a1] of [[fz, R + .035, .12, .75], [rz, R + .05, .3, .95]]) m.add(z > 0 ? 'paint' : 'surface', facing(sheet(18, 6, (u, v) => { const a = Math.PI * (a0 + (a1 - a0) * u); return [(v - .5) * .13, R + (r - .7 * (v - .5) ** 2 * .1) * Math.sin(a), z + r * Math.cos(a)] }), 0, 1, 0), z > 0 ? {} : DARK)
  m.sign('plate_bike', 0, .67, -.96, .2, .1, Math.PI, .2); m.add('surface', box(0, .67, -.95, .21, .11, .01, .004, .2), DARK)
  return {model: m, wheel: wheel(R, .1, .74, 'spoke'), wheels: [[0, R, fz, 1], [0, R, rz, 0]], radius: R, half: [.4, 1.0], beams: [0, .96, .6],
    paint: [0xa81016, 0x14161a, 0x123a86, 0xb9bcc0], driver: {look: {skin: 0, beard: 2, top: 3, jacket: 6, trousers: 0, hair: 3, hat: 2, gloves: 1, shoes: 4}, helmet: 0x1a1d22, hip: [0, .98, -.12], lean: -.16, curl: .1, bars: [.33, 1.05, .36], feet: [[.17, .4, .0], [-.17, .4, .0]], knee: .5}}
}
export function scooter(marks) {
  const m = new Model(marks), fz = .62, rz = -.58, R = .24
  m.add('paint', flesh([cone([0, .56, -.12], [0, .62, -.62], .12, .15), {at: [0, .56, -.5], size: [.19, .17, .32]}, cone([0, .66, -.6], [0, .7, -.82], .11, .06)], .12, .02, () => [1, 1, 1]))
  m.add('paint', flesh([cone([0, .4, .44], [0, .86, .34], .06, .07), {at: [0, .62, .4], size: [.21, .3, .06], pitch: -.2}, {at: [0, .9, .38], size: [.16, .08, .09]}, cone([0, .74, .46], [0, .52, .6], .09, .06)], .1, .019, () => [1, 1, 1]))
  m.add('paint', flesh([cone([0, .5, .66], [0, .51, .5], .07, .06), {at: [0, .44, .62], size: [.075, .09, .24]}], .06, .017, () => [1, 1, 1]))
  m.add('surface', box(0, .27, .12, .32, .07, .5, .03), DARK)
  m.add('surface', flesh([cone([0, .79, -.1], [0, .82, -.62], .1, .1), {at: [0, .8, -.36], size: [.15, .06, .36]}], .1, .02, () => hex(0x1b1b1c)), HIDE)
  m.add('surface', pipe([[.36, 1.0, .24], [.2, 1.02, .33], [-.2, 1.02, .33], [-.36, 1.0, .24]], .013, 8), DARK); m.add('paint', flesh([{at: [0, 1.0, .36], size: [.17, .075, .09]}], .05, .018, () => [1, 1, 1]))
  m.add('head', ball(0, 1.0, .435, .085, .05, .03, 16), LENS); m.add('brake', box(0, .68, -.88, .2, .07, .04, .02), RED)
  for (const s of [1, -1]) { m.add('surface', pipe([[s * .24, 1.015, .31], [s * .37, 1.0, .235]], .019, 8, 2), RUBBER); m.add('surface', pipe([[s * .2, 1.03, .33], [s * .27, 1.17, .34]], .007, 6, 3), DARK); m.add('surface', ball(s * .28, 1.2, .34, .055, .04, .016, 12), DARK); m.add('surface', ball(s * .13, .74, .47, .04, .022, .03, 10), AMBER); m.add('surface', ball(s * .15, .7, -.84, .03, .03, .03, 10), AMBER); m.add('surface', pipe([[s * .055, .52, .55], [s * .06, R, fz]], .016, 8, 3), DARK) }
  m.add('surface', pipe([[-.16, .32, -.3], [-.18, .3, -.5], [-.18, .34, -.84]], [.04, .055, .05], 10), GREY)
  m.add('surface', pipe([[.1, .78, -.7], [.1, .84, -.9], [-.1, .84, -.9], [-.1, .78, -.7]], .013, 8), CHROME)
  m.sign('plate_bike', 0, .53, -.86, .2, .1, Math.PI, .12); m.add('surface', box(0, .53, -.85, .21, .11, .01, .004, .12), DARK)
  return {model: m, wheel: wheel(R, .1, .6, 'plain'), wheels: [[0, R, fz, 1], [0, R, rz, 0]], radius: R, half: [.38, .93], beams: [0, 1, .5],
    paint: [0x8e1c2c, 0xd9d6cc, 0x2a5a8c, 0x3d4246, 0x1f7a78], driver: {look: {skin: 2, beard: 0, top: 1, jacket: 11, trousers: 4, hair: 6, hat: 0}, helmet: 0xc9ccd0, hip: [0, .94, -.26], lean: .02, curl: .02, bars: [.31, 1.0, .27], feet: [[.12, .32, .22], [-.12, .32, .22]], knee: .2}}
}
// A helmet for a head at rest around (0, 0, 0) of the head bone's box: centre and size are measured from the figure.
export function helmet(at, tone) {
  const m = new Model(), [x, y, z] = at
  m.add('surface', flesh([{at: [x, y + .02, z - .01], size: [.135, .155, .165]}, {at: [x, y - .08, z + .04], size: [.115, .08, .13]}], .06, .014, (X, Y, Z, nx, ny, nz) => Z > z + .06 && Y > y - .035 && Y < y + .07 ? hex(0x0b0d10) : Math.abs(X - x) < .018 && Y > y + .07 ? hex(0xd8d4c6) : hex(tone)), {r: .22})
  return m
}

// ---- roadside
const BRICK = {c: 0x8d5a41, r: .9}
export function stall(marks, k) {
  const m = new Model(marks), tint = [0x16605d, 0xa33222, 0x20527a, 0x91452f, 0x137362, 0x9b3a20, 0x245e77][k % 7], wood = {c: 0x6d4526, r: .7}
  m.add('surface', box(0, -.12, -.1, 6.6, .3, 4.6, .05), {c: 0x8a8076, r: .95})
  // Plastered walls, a painted band, shelves inside.
  m.add('surface', box(0, 1.35, -1.95, 5.6, 2.6, .14, .03), {c: 0xd9cba6, r: .9}); m.add('surface', box(0, .55, -1.86, 5.6, 1.0, .06, .02), {c: tint, r: .8})
  for (const s of [1, -1]) { m.add('surface', box(s * 2.74, 1.35, -.75, .14, 2.6, 2.5, .03), {c: 0xd9cba6, r: .9}); m.add('surface', box(s * 2.79, .55, -.75, .1, 1.0, 2.5, .02), {c: tint, r: .8}); m.add('surface', rod(s * 2.75, 1.2, 1.75, .045, 2.5, 'y', 14), {c: 0x4b5a5e, r: .5}) }
  // The tin roof: real waves, a little rust.
  const wave = (u, v) => { const x = (u - .5) * 6.5, z = -2.25 + v * 4.6; return [x, 2.98 - .1 * v * 4.6 + .022 * Math.sin(x * 2 * Math.PI / .125) + .01 * Math.sin(z * 2), z] }, tin = sheet(416, 6, wave)
  tin.c = []; for (let q = 0; q < tin.p.length; q += 3) { const r = Math.sin(tin.p[q] * 1.7 + 3) * Math.sin(tin.p[q + 2] * 1.3 + tin.p[q] * .4); tin.c.push(...blend(hex(0x7f8789), hex(0x7d4526), smooth(.15, .8, r) * .85)) }
  m.add('surface', facing(tin, 0, 1, 0), {m: .35, r: .55}); m.add('surface', {...facing(sheet(416, 1, (u, v) => { const p = wave(u, v); p[1] -= .012; return p }), 0, -1, 0)}, {c: 0x4a4e50, r: .7})
  for (const z of [-1.9, -.2, 1.75]) m.add('surface', rod(0, 2.9 - .1 * (z + 2.25), z, .04, 6.2, 'x', 10), wood)
  m.sign('stall' + k, 0, 2.99, 2.34, 4.6, .72); m.add('surface', box(0, 2.99, 2.3, 4.7, .82, .05, .02), {c: 0x33383b, r: .6})
  // An awning edge of cloth points.
  for (let q = 0; q < 16; q++) m.add('surface', facing(sheet(4, 4, (u, v) => [(q - 8 + u) * .39, 2.52 - v * .22 * Math.sin(Math.PI * Math.min(.999, Math.max(.001, u))) ** .6 - .02, 2.27 + .015 * Math.sin(u * 6 + q)]), 0, 0, 1), {c: q % 2 ? 0xeee0bd : tint, r: .85})
  // Counter with stove, kettle, glasses, jars and a tray of vada.
  m.add('surface', box(0, .47, .95, 4.6, .94, .62, .03), {c: tint, r: .75}); m.add('surface', box(0, .965, .97, 4.8, .06, .78, .02), {c: 0xcfc8b8, r: .3})
  m.sign('menu', .9, .5, 1.275, 1.9, .5)
  m.add('surface', box(-1.5, 1.05, .92, .7, .1, .42, .03), GREY); for (const x of [-1.68, -1.32]) m.add('surface', lathe([[.0, 0], [.11, 0], [.12, .02], [.1, .035], [.05, .03]], 20, 'y', x, 1.1, .92), DARK)
  m.add('surface', lathe([[0, 0], [.13, .0], [.155, .05], [.15, .13], [.11, .19], [.06, .21], [.03, .24], [0, .245]], 28, 'y', -1.68, 1.13, .92), {c: 0xb9bcbc, m: .85, r: .3}); m.add('surface', pipe([[-1.55, 1.2, .95], [-1.46, 1.27, .98], [-1.42, 1.32, 1.0]], [.025, .018, .013], 8), {c: 0xb9bcbc, m: .85, r: .3})
  m.add('surface', lathe([[0, .01], [.1, .01], [.13, .1], [.135, .1], [.105, 0]], 26, 'y', -1.32, 1.135, .92), {c: 0x6b6e6e, m: .7, r: .4})
  for (let q = 0; q < 7; q++) m.add('surface', lathe([[.022, 0], [.032, .09], [.029, .09], [.02, .006], [0, .006]], 12, 'y', -.85 + (q % 4) * .085, .995, .86 + (q >> 2) * .09), {c: q % 3 ? 0xa7642a : 0xc8d0cf, r: .12})
  for (let q = 0; q < 4; q++) { m.add('surface', lathe([[0, 0], [.09, 0], [.1, .03], [.1, .24], [.07, .28], [.07, .29]], 20, 'y', -.3 + q * .25, .995, .82), {c: [0xc98228, 0xd8b26a, 0x9a4a22, 0xb9ab8d][q], r: .15}); m.add('surface', lathe([[0, .04], [.075, .04], [.08, 0]], 20, 'y', -.3 + q * .25, 1.285, .82), {c: 0xa31f1d, r: .4}) }
  m.add('surface', box(1.35, 1.015, .95, .9, .04, .5, .015), STEEL); for (let q = 0; q < 26; q++) m.add('surface', ball(1.0 + (q % 9) * .09 + (q > 17 ? .05 : 0), 1.065 + (q > 17 ? .06 : 0), .8 + ((q / 9 | 0) % 3) * .12, .045, .038, .045, 10), {c: 0xb87422, r: .8})
  // Packets on strings, shelves with tins, a bulb.
  for (let q = 0; q < 22; q++) m.add('surface', box(-2.3 + (q % 11) * .22, 2.25 - (q / 11 | 0) * .26, .72, .17, .22, .02, .008, 0, .1 * Math.sin(q * 3), .05 * Math.sin(q * 5)), {c: [0xd99016, 0xa8201c, 0x5c8a28, 0x2452a0, 0xc9c4b2][(q * 7) % 5], r: .3})
  for (const y of [1.2, 1.6, 2.0]) { m.add('surface', box(0, y, -1.72, 4.6, .03, .3, .01), wood); for (let q = 0; q < 15; q++) m.add('surface', q % 3 ? box(-2.1 + q * .3, y + .12, -1.7, .16, .2, .14, .02) : lathe([[0, 0], [.07, 0], [.07, .2], [.05, .22], [0, .22]], 14, 'y', -2.1 + q * .3, y + .015, -1.7), {c: [0xb7702a, 0x9c2a22, 0x2f6b52, 0xd8c28a, 0x3a5c86][(q * 3 + Math.round(y * 5)) % 5], r: .45}) }
  m.add('surface', rod(-.8, 2.55, .9, .006, .5, 'y', 6), DARK); m.add('glow', ball(-.8, 2.26, .9, .05, .065, .05, 14), {c: 0xfff0c8}); m.add('surface', rod(1.2, 2.5, .9, .006, .5, 'y', 6), DARK); m.add('glow', ball(1.2, 2.21, .9, .05, .065, .05, 14), {c: 0xfff0c8})
  for (let q = 0; q < 24; q++) m.add('glow', ball(-2.9 + q * .252, 2.56 - .07 * Math.abs(Math.sin(q * Math.PI / 6)), 2.36, .02, .026, .02, 8), {c: [0xffd27a, 0xff8a5a, 0x9adf8a, 0x8ac4ff][q % 4]})
  // Benches, a clay pot of water on its stand, stools.
  for (const [x, z, a] of [[-1.7, 2.2, 0], [1.5, 2.35, .06]]) { m.add('surface', box(x, .44, z, 1.7, .05, .32, .015, 0, a), wood); for (const s of [-.7, .7]) m.add('surface', box(x + s, .21, z - s * a, .06, .42, .28, .01, 0, a), wood) }
  m.add('surface', lathe([[0, 0], [.1, .0], [.2, .12], [.21, .22], [.13, .34], [.08, .38], [.11, .43], [.09, .43]], 26, 'y', 2.35, .5, 1.6), {c: 0xa4552f, r: .9}); m.add('surface', box(2.35, .25, 1.6, .36, .5, .36, .03), wood)
  return m
}
export function viewpoint(marks) {
  const m = new Model(marks)
  m.add('surface', box(0, -.12, 0, 9, .3, 4.4, .05), {c: 0x8f8a80, r: .95})
  for (let k = 0; k <= 8; k++) m.add('surface', rod(-4.3 + k * 1.075, .52, -1.95, .035, 1.08, 'y', 14), {c: 0xd8d4c4, r: .5})
  for (const y of [.4, .72, 1.05]) m.add('surface', rod(0, y, -1.95, y > 1 ? .035 : .022, 8.7, 'x', 12), {c: 0xd8d4c4, r: .5})
  for (const x of [-2.6, 2.4]) { m.add('surface', box(x, .43, -.9, 1.7, .08, .42, .03), {c: 0xa9a49a, r: .9}); for (const s of [-.6, .6]) m.add('surface', box(x + s, .2, -.9, .14, .42, .36, .02), {c: 0xa9a49a, r: .9}) }
  m.sign('view', 0, 1.75, -1.86, 2.6, .8); m.add('surface', box(0, 1.75, -1.9, 2.7, .9, .05, .02), {c: 0x2b3a34, r: .6}); for (const s of [-1.1, 1.1]) m.add('surface', rod(s, .9, -1.93, .035, 1.8, 'y', 12), GREY)
  return m
}

// ---- animals
function finishCow(m, tone, head) {
  const [hx, hy, hz] = head
  for (const s of [1, -1]) {
    m.add('surface', pipe([[hx + s * .06, hy + .1, hz - .05], [hx + s * .15, hy + .2, hz - .07], [hx + s * .185, hy + .3, hz - .03], [hx + s * .165, hy + .36, hz + .02]], [.03, .026, .017, .004], 10), {c: 0x55483a, r: .45})
    m.add('surface', ball(hx + s * .098, hy + .015, hz + .06, .017, .019, .021, 10), {c: 0x0a0807, r: .1})
  }
}
export function cow(kind) {
  const m = new Model(), coat = hex([0xd8d2c4, 0x8a5a36, 0xb7ab98][kind]), dark = hex([0x8b8880, 0x4a2c1a, 0x6e675c][kind]), S = [1, -1]
  const legs = S.flatMap(s => [
    cone([s * .15, .86, .4], [s * .155, .5, .43], .12, .07), cone([s * .155, .5, .43], [s * .15, .1, .42 + s * .05], .062, .043), cone([s * .15, .1, .42 + s * .05], [s * .15, .03, .44 + s * .05], .05, .06),
    cone([s * .15, .9, -.56], [s * .17, .56, -.6], .17, .085), cone([s * .17, .56, -.6], [s * .16, .4, -.72], .08, .055), cone([s * .16, .4, -.72], [s * .15, .1, -.66 - s * .06], .05, .042), cone([s * .15, .1, -.66 - s * .06], [s * .15, .03, -.63 - s * .06], .048, .058)]).map(q => q.a[1] < .7 ? {...q, melt: .035} : q)
  m.add('surface', flesh([
    cone([0, 1.0, -.58], [0, .98, .3], .27, .29), {at: [0, .84, -.12], size: [.29, .28, .52]}, {at: [0, 1.17, -.66], size: [.17, .1, .2]}, {at: [0, 1.32, .33], size: [.1, .15, .16]},
    cone([0, 1.05, .45], [0, 1.24, .8], .2, .12), {at: [0, .84, .6], size: [.03, .2, .2], melt: .12}, cone([0, 1.29, .84], [0, 1.1, 1.13], .108, .066), {at: [0, 1.075, 1.16], size: [.07, .058, .055]},
    ...S.map(s => ({at: [s * .17, 1.27, .78], size: [.11, .035, .055], roll: s * -.35, melt: .03})), ...legs], .1, .026,
  (x, y, z, nx, ny) => { let c = blend(coat, dark, smooth(1.2, 1.4, y) * smooth(.1, .3, z) * smooth(.62, .45, z) * .8 + smooth(.55, .15, y) * .35 + smooth(1.02, 1.16, z) * .75); if (y < .065) c = hex(0x1c1713); return blend(c, blend(c, [0, 0, 0], .45), smooth(.3, -.9, ny) * .5) }), {r: .88})
  m.add('surface', pipe([[0, 1.14, -.84], [.01, 1.0, -.93], [.02, .7, -.93], [.0, .48, -.92]], [.035, .022, .017, .016], 8), {c: [0xcfc8b8, 0x7a4d2d, 0xaaa08e][kind], r: .9}); m.add('surface', ball(0, .42, -.92, .035, .1, .035, 12), {c: 0x2a201a, r: 1})
  finishCow(m, dark, [0, 1.29, .85]); return m
}
export function cowLying() {
  const m = new Model(), coat = hex(0xc9bda8), dark = hex(0x5c4a38), S = [1, -1]
  m.add('surface', flesh([cone([0, .38, -.58], [0, .42, .3], .28, .29), {at: [0, .3, -.12], size: [.36, .29, .55]}, {at: [0, .76, .33], size: [.1, .14, .15]}, cone([0, .5, .45], [.06, .76, .76], .2, .12), {at: [0, .36, .6], size: [.03, .18, .18], melt: .12},
    cone([.07, .81, .8], [.13, .64, 1.08], .106, .066), {at: [.135, .615, 1.1], size: [.07, .058, .055]}, ...S.map(s => ({at: [.07 + s * .17, .8, .75], size: [.11, .035, .055], roll: s * -.35, melt: .03})),
    ...S.flatMap(s => [cone([s * .22, .3, .42], [s * .27, .1, .62], .11, .07), cone([s * .27, .09, .62], [s * .2, .06, .3], .06, .045), cone([s * .26, .28, -.6], [s * .38, .13, -.22], .17, .09), cone([s * .38, .11, -.22], [s * .4, .06, -.62], .065, .045)])], .1, .026,
  (x, y, z, nx, ny) => { const c = blend(coat, dark, smooth(.62, .82, y) * smooth(.1, .3, z) * smooth(.62, .45, z) * .7 + smooth(.96, 1.1, z) * .7); return blend(c, blend(c, [0, 0, 0], .45), smooth(.3, -.9, ny) * .5) }), {r: .88})
  m.add('surface', pipe([[0, .5, -.84], [.1, .3, -.95], [.32, .06, -.9], [.5, .04, -.7]], [.035, .022, .017, .014], 8), {c: 0xb3a792, r: .9}); finishCow(m, dark, [.075, .81, .81]); return m
}
export function dog() {
  const m = new Model(), tan = hex(0xa87544), pale = hex(0xd8c3a0), S = [1, -1]
  m.add('surface', flesh([cone([0, .44, -.2], [0, .45, .14], .075, .1), {at: [0, .39, .13], size: [.085, .12, .12]}, cone([0, .48, .2], [0, .6, .32], .065, .055), cone([0, .64, .36], [0, .62, .46], .06, .034), {at: [0, .61, .5], size: [.028, .024, .035]},
    ...S.map(s => ({at: [s * .045, .72, .34], size: [.018, .05, .028], roll: s * -.2, melt: .015})), ...S.flatMap(s => [cone([s * .06, .38, .16], [s * .06, .2, .15], .045, .025), cone([s * .06, .2, .15], [s * .06, .025, .16], .022, .02), {at: [s * .06, .02, .18], size: [.024, .02, .036]},
      cone([s * .06, .4, -.22], [s * .065, .25, -.2], .065, .035), cone([s * .065, .25, -.2], [s * .065, .16, -.28], .03, .02), cone([s * .065, .16, -.28], [s * .065, .025, -.26], .019, .019), {at: [s * .065, .02, -.24], size: [.024, .02, .036]}]),
    cone([0, .48, -.26], [0, .62, -.36], .026, .02), cone([0, .62, -.36], [.03, .68, -.28], .02, .016)], .05, .013,
  (x, y, z, nx, ny) => { let c = blend(tan, pale, smooth(.2, -.6, ny) * .8 + smooth(.12, .04, y)); if (z > .515) c = hex(0x14100e); return c }), {r: .9})
  for (const s of S) m.add('surface', ball(s * .033, .652, .407, .009, .009, .009, 10), {c: 0x0a0807, r: .1})
  return m
}
export function langur() {
  const m = new Model(), fur = hex(0x9c958a), black = hex(0x17130f), S = [1, -1]
  m.add('surface', flesh([cone([0, .12, -.04], [0, .38, .03], .12, .085), cone([0, .42, .04], [0, .5, .05], .06, .06), {at: [0, .56, .06], size: [.075, .075, .07]}, {at: [0, .545, .115], size: [.045, .05, .035]},
    ...S.flatMap(s => [cone([s * .08, .1, .02], [s * .11, .26, .16], .07, .04), cone([s * .11, .26, .16], [s * .09, .03, .15], .032, .022), {at: [s * .09, .015, .19], size: [.024, .016, .05]}, cone([s * .085, .38, .04], [s * .13, .24, .14], .035, .024), cone([s * .13, .24, .14], [s * .06, .22, .2], .022, .018), {at: [s * .08, .57, .05], size: [.014, .025, .02], melt: .01}])], .05, .014,
  (x, y, z) => { let c = blend(fur, hex(0xc9c0ae), smooth(.3, .1, y)); const face = Math.hypot(x / .05, (y - .545) / .052) < 1 && z > .1; if (face || (z > .13 && y < .05) || (y > .2 && y < .24 && z > .17)) c = black; return c }), {r: .95})
  for (const s of S) m.add('surface', ball(s * .018, .558, .148, .007, .007, .007, 8), {c: 0x6b3b12, r: .1})
  // The long tail hangs down behind the wall it sits on.
  m.add('surface', pipe([[0, .1, -.15], [.02, .06, -.24], [.03, -.2, -.28], [.02, -.5, -.27], [.05, -.68, -.22]], [.025, .02, .017, .017, .024], 8), {c: 0x8a8378, r: .95}); return m
}
// Wings spread; the game beats them by squashing the height.
export function bird() {
  const m = new Model(), dark = {c: 0x1b1712, r: .9}
  m.add('surface', ball(0, 0, .02, .05, .045, .17, 10), dark)
  for (const s of [1, -1]) for (const d of [1, -1]) m.add('surface', facing(sheet(6, 3, (u, v) => { const l = u * .62, chord = .2 * (1 - u * u * .75); return [s * (.03 + l), .22 * u ** 1.4 + .001 * d, .1 - u * u * .1 - v * chord] }), 0, d, 0), dark)
  m.add('surface', facing(sheet(3, 3, (u, v) => [(u - .5) * (.06 + .16 * v), 0, -.12 - .18 * v]), 0, 1, 0), dark); m.add('surface', facing(sheet(3, 3, (u, v) => [(u - .5) * (.06 + .16 * v), -.002, -.12 - .18 * v]), 0, -1, 0), dark)
  return m
}
