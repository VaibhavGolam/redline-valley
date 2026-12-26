// Draws the building surfaces of the Konkan towns: clay roof tiles, laterite blocks (chira), limewashed
// plaster and corrugated iron. Own work, so nothing has to be downloaded.
// Run from the Gamedev folder: node Unreal/tools/make-walls.mjs
// Each is a colour picture (_d) and a bump picture (_n) whose red and green lean along +u and +v.
import fs from 'node:fs'
import path from 'node:path'
import {deflateSync} from 'node:zlib'

const out = path.join(process.cwd(), 'Unreal/RedlineValley/SourceArt/ground'), N = 1024
const crc = (() => { const t = Array.from({length: 256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 }); return b => { let c = ~0; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0 } })()
function png(name, rgb) {
  const raw = Buffer.alloc(N * (N * 3 + 1))
  for (let y = 0; y < N; y++) for (let x = 0; x < N * 3; x++) raw[y * (N * 3 + 1) + 1 + x] = Math.max(0, Math.min(255, Math.round(rgb[y * N * 3 + x])))
  const part = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b }
  const head = Buffer.alloc(13); head.writeUInt32BE(N, 0); head.writeUInt32BE(N, 4); head[8] = 8; head[9] = 2
  fs.writeFileSync(path.join(out, name + '.png'), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(raw, {level: 9})), part('IEND', Buffer.alloc(0))]))
}
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295 }
const mod = (a, n) => ((a % n) + n) % n, ss = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), step = (a, b, x) => ss(clamp((x - a) / (b - a)))
// Noise that repeats at the edge of the picture; f cells across.
const noise = (u, v, f, s = 0) => { const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y), a = ss(x - i), b = ss(y - j), h = (p, q) => hash(mod(p, f), mod(q, f), s); return mix(mix(h(i, j), h(i + 1, j), a), mix(h(i, j + 1), h(i + 1, j + 1), a), b) }
const cloud = (u, v, f, s = 0, n = 5) => { let t = 0, w = 0, k = .5; for (let i = 0; i < n; i++) { t += k * noise(u, v, f << i, s + i * 17); w += k; k *= .55 } return t / w }
// Pits: the distance to the nearest of many scattered points.
const pits = (u, v, f, s) => { const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y); let d = 9; for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) { const a = mod(i + p, f), b = mod(j + q, f), r = .35 + .65 * hash(a, b, s + 2); d = Math.min(d, Math.hypot(i + p + hash(a, b, s) - x, j + q + hash(a, b, s + 1) - y) / r) } return d }

// at(u, v) gives [height in metres, red, green, blue]; size is how many metres the picture covers.
function make(name, size, at) {
  const h = new Float32Array(N * N), c = new Float32Array(N * N * 3), n = new Float32Array(N * N * 3)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const [e, r, g, b] = at(x / N, y / N); h[y * N + x] = e; c.set([r, g, b], (y * N + x) * 3) }
  const gap = [size[0] / N, size[1] / N]
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (h[y * N + (x + 1) % N] - h[y * N + mod(x - 1, N)]) / (2 * gap[0]), dy = (h[((y + 1) % N) * N + x] - h[mod(y - 1, N) * N + x]) / (2 * gap[1]), l = Math.hypot(dx, dy, 1)
    n.set([127.5 - 127.5 * dx / l, 127.5 - 127.5 * dy / l, 127.5 + 127.5 / l], (y * N + x) * 3)
  }
  png(name + '_d', c); png(name + '_n', n); console.log(name)
}

// Mangalore tiles: 8 across, 6 down in 1.92 x 1.92 m; v runs down the roof.
make('roof_tile', [1.92, 1.92], (u, v) => {
  const row = Math.floor(v * 6), a = u * 8 + (row % 2) * .5, col = Math.floor(a), x = a - col, y = v * 6 - row, id = mod(col, 8) + row * 8
  const roll = (c, w) => Math.sqrt(Math.max(0, 1 - ((x - c) / w) ** 2))
  let e = .012 * roll(.1, .11) + .009 * roll(.5, .1) + .005 * roll(.88, .07) - .008 * step(.94, .99, x)
  e += .016 * y                                   // each lies over the one below
  e -= .012 * step(.965, 1, y)
  e += .0016 * (cloud(u, v, 24, 3) - .5) + .003 * (hash(id, 1, 5) - .5)
  const tone = .72 + .42 * hash(id, 2, 5), grime = step(.45, .72, cloud(u, v, 5, 9)) * .55 + step(.55, .8, cloud(u, v, 14, 21)) * .35, deep = step(.93, 1, y) * .5 + step(.93, .99, x) * .45
  const dark = (1 - .62 * clamp(grime)) * (1 - deep) * (.86 + .28 * cloud(u, v, 40, 33))
  const moss = step(.6, .78, cloud(u, v, 7, 71)) * .4
  return [e, mix(176 * tone, 70, moss) * dark, mix(84 * tone, 74, moss) * dark * mix(1, 1.08, grime), mix(54 * tone, 44, moss) * dark * mix(1, 1.2, grime)]
})
// Laterite: 5 blocks of 0.384 m, 8 courses of 0.2 m, in 1.92 x 1.6 m.
make('laterite', [1.92, 1.6], (u, v) => {
  const row = Math.floor(v * 8), w = .5 * (cloud(u, v, 12, 4) - .5) * .06, a = u * 5 + (row % 2) * .5 + w, col = Math.floor(a), x = a - col, y = v * 8 - row, id = mod(col, 5) + row * 5
  const edge = Math.min(Math.min(x, 1 - x) * .384, Math.min(y, 1 - y) * .2) - .004 * cloud(u, v, 30, 8), stone = step(.004, .011, edge)
  const p = pits(u, v, 46, 12), q = pits(u, v, 100, 40), hole = 1 - step(.16, .42, p), fine = 1 - step(.15, .4, q)
  const e = stone * (.012 + .004 * hash(id, 1, 3)) - stone * (.007 * hole + .003 * fine) + .003 * cloud(u, v, 20, 6)
  const tone = .74 + .4 * hash(id, 2, 3) + .3 * (cloud(u, v, 16, 15) - .5), yellow = step(.5, .75, cloud(u, v, 9, 27)) * .6, dark = (1 - .55 * hole) * (1 - .35 * fine)
  const s = [mix(158, 186, yellow) * tone * dark, mix(74, 118, yellow) * tone * dark, mix(48, 66, yellow) * tone * dark], m = .8 + .3 * cloud(u, v, 60, 50)
  return [e, mix(138 * m, s[0], stone), mix(122 * m, s[1], stone), mix(104 * m, s[2], stone)]
})
// Limewash over plaster, nearly white: the game tints it. 2.4 x 2.4 m.
make('plaster', [2.4, 2.4], (u, v) => {
  const big = cloud(u, v, 4, 2), fine = cloud(u, v, 60, 5), brush = noise(u, v * .25 + .5, 128, 7), peel = .22 * step(.5, .85, cloud(u, v, 3, 31, 6)), line = Math.abs(cloud(u + .03 * cloud(u, v, 9, 90), v, 3, 60) - .5), crack = (1 - step(.0008, .0035, line)) * step(.45, .6, cloud(u, v, 3, 77))
  const e = .0022 * cloud(u, v, 14, 11) + .0009 * fine - .0022 * peel - .002 * crack
  const t = (.86 + .16 * big) * (.95 + .08 * brush) * (.95 + .09 * fine) * (1 - .5 * crack), k = [mix(238, 172, peel), mix(236, 160, peel), mix(230, 146, peel)]
  return [e, ...k.map(c => c * t)]
})
// Corrugated iron: 24 waves in 1.92 m, sheets of 0.64 m, 1.92 m long. Tinted too.
make('tin', [1.92, 1.92], (u, v) => {
  const wave = Math.cos(u * 24 * 2 * Math.PI), sheet = u * 3 - Math.floor(u * 3), lap = 1 - step(0, .02, sheet), rust = step(.52, .74, cloud(u, v * .4 + .2, 7, 3, 6) + .1 * (1 - step(0, .12, v)) + .12 * lap)
  const nail = 1 - step(.004, .009, Math.hypot(mod(u * 24, 4) / 24 * 1.92 - .04, (mod(v * 3, 1) - .5) / 3 * 1.92))
  const e = .008 * wave + .002 * lap + .004 * nail, t = .82 + .2 * cloud(u, v, 12, 9), k = .7 + .5 * cloud(u, v, 30, 41)
  return [e, mix(206 * t, 118 * k, rust), mix(210 * t, 62 * k, rust), mix(212 * t, 36 * k, rust)]
})
