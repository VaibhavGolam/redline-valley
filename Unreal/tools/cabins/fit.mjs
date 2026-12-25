// Puts an interior made in Blender (cabins/<style>.py -> <style>.json) in place of the web game's own.
import fs from 'node:fs'
// grain: 1 leather, 2 suede, 3 carbon, 4 moulded plastic, 5 carpet, 6 webbing
const finish = {
  leather: {grain: 1, color: [.022, .023, .027], rough: .5}, insert: {grain: 2, color: [.02, .035, .075], rough: .8}, suede: {grain: 2, color: [.03, .031, .035], rough: .9},
  plastic: {grain: 4, color: [.022, .023, .026], rough: .6}, rubber: {grain: 4, color: [.008, .008, .009], rough: .7}, black: {color: [.004, .004, .005], rough: .6},
  carbon: {grain: 3, color: [.03, .032, .036], rough: .16, metal: .25}, satin: {color: [.42, .43, .45], rough: .3, metal: .95}, carpet: {grain: 5, color: [.014, .015, .018], rough: 1},
  lining: {grain: 2, color: [.05, .05, .055], rough: 1}, belt: {grain: 6, color: [.02, .02, .023], rough: .75}, badge: {color: [.3, .31, .33], rough: .22, metal: 1},
  accent: {color: [.02, .12, .75], rough: .45}, stitch: {color: [.04, .17, .6], rough: .7}, red: {color: [.5, .01, .008], rough: .3},
  glow: {kind: 'glow', color: [.02, .08, .3], emit: [.05, .3, 1.4], rough: .4}, lamp: {kind: 'glow', color: [.6, .58, .5], emit: [.12, .11, .09], rough: .4}
}
export async function fitCabin(car, style, page) {
  const at = `Unreal/tools/cabins/${style}.json`
  if (!fs.existsSync(at)) return false
  const made = JSON.parse(fs.readFileSync(at)), old = car.parts
  // The colours of the garage's upholstery choices carry over.
  const is = (s, list, rough) => s.tint?.[11] && JSON.stringify(s.when?.[12] || 0) === JSON.stringify(list) && Math.abs(s.rough - rough) < .01
  const tints = {leather: old.seats.find(s => is(s, 0, .72)), insert: old.seats.find(s => is(s, [0, 2, 3], .69)), stitch: old.seats.find(s => is(s, [0, 1, 2], .72))}
  for (const k in tints) if (!tints[k]) throw new Error('no upholstery colours for ' + k)
  const parts = {}
  for (const p of made.pieces) {
    const f = finish[p.role], s = {kind: 'solid', lamp: '', emit: [0, 0, 0], metal: 0, opacity: 1, image: -1, tint: {}, ...f, when: p.when, pos: p.pos, nrm: p.nrm, col: f.kind === 'glow' ? '' : p.col, uv: ''}
    const n = Buffer.from(p.pos, 'base64').length / 12
    s.idx = Buffer.from(Uint32Array.from({length: n}, (_, i) => i).buffer).toString('base64')
    const from = tints[p.role]
    // Only the seats, door pads and thread follow the seat colour; choice 0 is the car's own.
    if (from && (p.part === 'seats' || p.role !== 'leather')) s.tint = {11: from.tint[11].map((v, i) => i ? [...v.slice(0, 7), f.rough] : [...f.color, 0, 0, 0, 0, f.rough])}
    ;(parts[p.part] ??= []).push(s)
  }
  // Kept from before: the mirror's glass, the radio's screen, the bonnet ahead and the duck.
  const keep = old.cabin.filter(s => s.kind === 'mirror' || s.kind === 'picture' || s.kind === 'paint' || s.when?.[4])
  for (const s of keep) if (s.kind === 'picture') shift(s, [-.009, .065, .0215])
  // The screen on the dash: a boost dial with its own needle, and two temperatures that hold steady.
  const [x, y, z, w, h] = made.screen
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 768; c.height = 290
    const g = c.getContext('2d'), tau = Math.PI * 2
    g.fillStyle = '#05080d'; g.fillRect(0, 0, 768, 290)
    g.save(); g.translate(165, 145); g.textAlign = 'center'; g.font = 'bold 21px Arial'
    g.strokeStyle = '#ff5030'; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 128, 2.35 + 4.72 * .82, 2.35 + 4.72); g.stroke()
    for (let j = 0; j <= 30; j++) {
      const a = 2.35 + j * 4.72 / 30; g.fillStyle = j > 24 ? '#ff7046' : '#e8f1ff'
      g.save(); g.rotate(a); g.fillRect(106, -2, j % 5 ? 9 : 19, 4); g.restore()
      if (!(j % 5)) g.fillText((j * .05).toFixed(1).replace('0.0', '0'), Math.cos(a) * 82, Math.sin(a) * 82 + 7)
    }
    g.fillStyle = '#57a2ff'; g.font = 'bold 24px Arial'; g.fillText('BOOST', 0, 74); g.font = '17px Arial'; g.fillText('bar', 0, 98); g.restore()
    const row = (y, name, value, k) => {
      g.textAlign = 'left'; g.fillStyle = '#8aa0b8'; g.font = 'bold 24px Arial'; g.fillText(name, 350, y)
      g.textAlign = 'right'; g.fillStyle = '#f3f7ff'; g.font = 'bold 34px Arial'; g.fillText(value, 730, y + 3)
      g.fillStyle = '#1a2533'; g.fillRect(350, y + 16, 380, 12); g.fillStyle = '#3f8dff'; g.fillRect(350, y + 16, 380 * k, 12)
    }
    row(74, 'WATER', '88 °C', .58); row(150, 'OIL', '94 °C', .62); row(226, 'BATTERY', '14.1 V', .7)
    return c.toDataURL('image/png').split(',')[1]
  })
  const f32 = a => Buffer.from(new Float32Array(a).buffer).toString('base64'), idx = Buffer.from(Uint32Array.from([0, 2, 1, 0, 3, 2]).buffer).toString('base64')
  const quad = (x0, y0, x1, y1, z) => f32([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z]), back = f32([0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1])
  const flat = {lamp: '', emit: [0, 0, 0], metal: 0, opacity: 1, when: {}, tint: {}, col: '', nrm: back, idx}
  keep.push({...flat, kind: 'picture', color: [1, 1, 1], rough: .3, image: car.images.length, pos: quad(x + w / 2, y + h / 2, x - w / 2, y - h / 2, z), uv: f32([0, 0, 1, 0, 1, 1, 0, 1])})
  car.images.push(png)
  car.parts = {...old, ...parts, cabin: [...keep, ...parts.cabin], boost: [{...flat, kind: 'glow', color: [1, .13, .02], emit: [1.6, .2, .03], rough: .5, image: -1, uv: '', pos: quad(-.007, -.0009, .031, .0009, 0)}]}
  car.spots.boost = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, x + w / 2 - w * 165 / 768, y, z - .0012, 1]
  return true
}
function shift(s, by) {
  const b = Buffer.from(s.pos, 'base64'), a = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
  for (let i = 0; i < a.length; i++) a[i] += by[i % 3]
  s.pos = Buffer.from(a.buffer).toString('base64')
}
