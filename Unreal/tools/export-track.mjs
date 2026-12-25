// Exports the Amboli ascent for the Unreal build.
// Run from the Gamedev folder: node Unreal/tools/export-track.mjs
//
// amboli_road.bin  float32 [x, z, y] per point, 2 m apart, metres, web-game axes.
//                  This is the same road that track.mjs builds: the first 14 km
//                  are trimmed so the drive starts in the foothills.
// amboli_dem.bin   header int32 [cols, rows], float32 [x0, z0, step],
//                  then float32 heights in metres, row-major (z rows, x columns).
//                  Sampled straight from the SRTM tile (N15E073.hgt.gz).
import fs from 'node:fs'
import path from 'node:path'
import {gunzipSync} from 'node:zlib'

const root = process.cwd()
const out = path.join(root, 'Unreal/RedlineValley/Content/Data')
fs.mkdirSync(out, {recursive: true})

// Road, matching track.mjs exactly.
const data = JSON.parse(fs.readFileSync(path.join(root, 'Assets/Tracks/amboli.json'), 'utf8'))
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t)
let points = data.path
let remaining = 14000
for (let i = 1; i < data.path.length; i++) {
  const a = data.path[i - 1], b = data.path[i], d = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (remaining < d) { points = [mix(a, b, remaining / d), ...data.path.slice(i)]; break }
  remaining -= d
}
const road = new Float32Array(points.length * 3)
points.forEach((p, i) => road.set([p[0], p[1], p[2]], i * 3))
fs.writeFileSync(path.join(out, 'amboli_road.bin'), Buffer.from(road.buffer))
let length = 0
for (let i = 1; i < points.length; i++) length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])

// Terrain, same projection as prepare-ghat.mjs.
const dem = gunzipSync(fs.readFileSync(path.join(root, 'Assets/Tracks/N15E073.hgt.gz')))
const X = 107060, Z = 110658, lerp = (a, b, t) => a + t * (b - a)
function terrain(x, z) {
  const u = Math.min(3599.99, Math.max(0, (.82 - x / X) * 3600)), v = Math.min(3599.99, Math.max(0, (.1 - z / Z) * 3600))
  const i = Math.floor(u), j = Math.floor(v)
  const read = k => lerp(dem.readInt16BE(2 * k), dem.readInt16BE(2 * k + 2), u - i)
  return lerp(read(j * 3601 + i), read((j + 1) * 3601 + i), v - j)
}
const x0 = -21000, z0 = -2500, step = 20, cols = 1201, rows = 701
const header = Buffer.alloc(20)
header.writeInt32LE(cols, 0); header.writeInt32LE(rows, 4)
header.writeFloatLE(x0, 8); header.writeFloatLE(z0, 12); header.writeFloatLE(step, 16)
const heights = new Float32Array(cols * rows)
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) heights[r * cols + c] = terrain(x0 + c * step, z0 + r * step)
fs.writeFileSync(path.join(out, 'amboli_dem.bin'), Buffer.concat([header, Buffer.from(heights.buffer)]))

console.log(`road: ${points.length} points, ${(length / 1000).toFixed(2)} km, climbs ${points[0][2].toFixed(0)} m -> ${points.at(-1)[2].toFixed(0)} m`)
console.log(`dem: ${cols} x ${rows} at ${step} m, ${heights.reduce((a, b) => Math.min(a, b)).toFixed(0)}..${heights.reduce((a, b) => Math.max(a, b)).toFixed(0)} m`)
