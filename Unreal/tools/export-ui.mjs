// Draws the round speedometer, map disc and badges used by the Unreal HUD.
// Run from the Gamedev folder: node Unreal/tools/export-ui.mjs
import {chromium} from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'

const out = path.join(process.cwd(), 'Unreal/RedlineValley/Content/Data/UI')
fs.mkdirSync(out, {recursive: true})
const browser = await chromium.launch({channel: 'chrome', headless: true})
try {
  const page = await browser.newPage()
  const pictures = await page.evaluate(() => {
    const made = {}
    const draw = (name, w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); made[name] = c.toDataURL('image/png').split(',')[1] }
    const at = v => (135 + v / 240 * 270) * Math.PI / 180 // 0 km/h lower left, 240 lower right
    draw('gauge', 768, 768, (g, w) => {
      const m = w / 2; g.translate(m, m)
      const face = g.createRadialGradient(0, -60, 40, 0, 0, 372)
      face.addColorStop(0, 'rgba(27,31,41,.93)'); face.addColorStop(.75, 'rgba(13,16,23,.93)'); face.addColorStop(1, 'rgba(7,9,14,.95)')
      g.fillStyle = face; g.beginPath(); g.arc(0, 0, 372, 0, 7); g.fill()
      g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.arc(0, 0, 370, 0, 7); g.stroke()
      g.lineCap = 'butt'; g.lineWidth = 15; g.strokeStyle = 'rgba(255,255,255,.13)'; g.beginPath(); g.arc(0, 0, 346, at(0), at(240)); g.stroke()
      for (let v = 0; v <= 240; v += 5) {
        const big = v % 20 === 0, mid = v % 10 === 0, a = at(v), r0 = 326, r1 = r0 - (big ? 34 : mid ? 21 : 12)
        g.strokeStyle = v >= 180 ? '#ff5a63' : big ? '#fff' : 'rgba(255,255,255,.62)'; g.lineWidth = big ? 7 : 3.4
        g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke()
        if (big) { g.fillStyle = v >= 180 ? '#ff757c' : '#f7f4ec'; g.font = '700 36px "Segoe UI",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(v, Math.cos(a) * 250, Math.sin(a) * 250 + 2) }
      }
    })
    draw('needle', 768, 768, (g, w) => { // points right; the HUD turns it
      g.translate(w / 2, w / 2); const s = g.createLinearGradient(170, 0, 332, 0); s.addColorStop(0, 'rgba(255,60,70,0)'); s.addColorStop(.3, '#ff2f3f'); s.addColorStop(1, '#ff4d58')
      g.fillStyle = s; g.shadowColor = 'rgba(255,40,60,.8)'; g.shadowBlur = 16; g.beginPath(); g.moveTo(170, -9); g.lineTo(332, -3); g.lineTo(332, 3); g.lineTo(170, 9); g.fill()
    })
    draw('badge', 256, 128, (g, w, h) => { const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#f23a4b'); s.addColorStop(1, '#d11f34'); g.fillStyle = s; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 22); g.fill() })
    draw('panel', 256, 256, (g, w) => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(0, 0, w, w, 32); g.fill() })
    draw('fade', 256, 16, (g, w, h) => { const s = g.createLinearGradient(0, 0, w, 0); s.addColorStop(0, 'rgba(255,255,255,1)'); s.addColorStop(.6, 'rgba(255,255,255,.75)'); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.fillRect(0, 0, w, h) })
    draw('map', 512, 512, (g, w) => {
      g.translate(w / 2, w / 2); const s = g.createRadialGradient(0, 0, 20, 0, 0, 246); s.addColorStop(0, 'rgba(62,98,52,.94)'); s.addColorStop(1, 'rgba(34,60,33,.95)')
      g.fillStyle = s; g.beginPath(); g.arc(0, 0, 246, 0, 7); g.fill()
    })
    draw('ring', 512, 512, (g, w) => { g.translate(w / 2, w / 2); g.strokeStyle = '#0e131b'; g.lineWidth = 16; g.beginPath(); g.arc(0, 0, 245, 0, 7); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3.5; g.beginPath(); g.arc(0, 0, 238, 0, 7); g.stroke() })
    draw('arrow', 128, 128, (g, w) => { g.translate(w / 2, w / 2); g.beginPath(); g.moveTo(0, -48); g.lineTo(34, 42); g.lineTo(0, 24); g.lineTo(-34, 42); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 11; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#ee2c40'; g.fill() })
    // The driving display: a rev counter whose lit part shows through a slot in the top layer.
    const turn = v => (140 + v / 8 * 260) * Math.PI / 180
    draw('tach', 768, 768, (g, w) => {
      g.translate(w / 2, w / 2); const s = g.createRadialGradient(0, 0, 60, 0, 0, 372)
      s.addColorStop(0, 'rgba(8,10,16,.86)'); s.addColorStop(.82, 'rgba(8,10,16,.72)'); s.addColorStop(1, 'rgba(8,10,16,0)')
      g.fillStyle = s; g.beginPath(); g.arc(0, 0, 372, 0, 7); g.fill()
      g.lineWidth = 34; g.strokeStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(0, 0, 315, turn(0), turn(6.4)); g.stroke()
      g.strokeStyle = 'rgba(255,45,65,.34)'; g.beginPath(); g.arc(0, 0, 315, turn(6.4), turn(8)); g.stroke()
    })
    draw('tachtop', 768, 768, (g, w) => {
      g.translate(w / 2, w / 2); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.55)'
      for (const r of [297, 333]) { g.beginPath(); g.arc(0, 0, r, turn(0), turn(8)); g.stroke() }
      for (let i = 0; i <= 40; i++) {
        const v = i / 5, big = i % 5 === 0, a = turn(v), hot = v >= 6.4, r0 = 290, r1 = big ? 262 : 277
        g.strokeStyle = hot ? '#ff5a66' : big ? '#fff' : 'rgba(255,255,255,.5)'; g.lineWidth = big ? 6 : 3
        g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke()
        if (big) { g.fillStyle = hot ? '#ff7681' : '#f7f4ec'; g.font = 'italic 800 34px "Segoe UI",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(v, Math.cos(a) * 234, Math.sin(a) * 234 + 2) }
      }
    })
    // Slanted menu bars, cut in three by the HUD: ends keep their shape, the middle stretches.
    draw('slab', 384, 128, (g, w, h) => { g.fillStyle = '#fff'; g.lineJoin = 'round'; g.lineWidth = 10; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(39, 7); g.lineTo(w - 7, 7); g.lineTo(w - 39, h - 7); g.lineTo(7, h - 7); g.closePath(); g.fill(); g.stroke() })
    draw('rise', 16, 256, (g, w, h) => { const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, 'rgba(255,255,255,0)'); s.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = s; g.fillRect(0, 0, w, h) })
    draw('dot', 64, 64, g => { g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 28, 0, 7); g.fill() })
    const icon = (name, f) => draw('i-' + name, 128, 128, g => { g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; g.translate(64, 64); f(g) })
    const line = (g, ...p) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke() }
    const ring = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke() }
    icon('drive', g => { ring(g, 0, 0, 42); ring(g, 0, 4, 10); line(g, [-41, -4], [-10, 2]); line(g, [41, -4], [10, 2]); line(g, [0, 14], [0, 41]) })
    icon('road', g => { g.beginPath(); g.moveTo(-30, 42); g.bezierCurveTo(-44, 6, 36, 14, 26, -10); g.bezierCurveTo(18, -28, -22, -18, -12, -42); g.stroke(); ring(g, -30, 42, 4); ring(g, -12, -42, 4) })
icon('rival', g => { line(g, [-30, 30], [-36, -22], [-14, -2], [0, -34], [14, -2], [36, -22], [30, 30], [-30, 30]) })
icon('radio', g => { g.strokeRect(-42, -18, 84, 54); line(g, [-26, -18], [22, -42]); ring(g, -16, 9, 13); line(g, [12, 2], [28, 2]); line(g, [12, 18], [28, 18]) })
icon('friends', g => { for (const [x, y, k] of [[-20, -4, 1], [24, 0, .84]]) { ring(g, x, y - 17 * k, 15 * k); g.beginPath(); g.arc(x, y + 34 * k, 25 * k, Math.PI * 1.04, Math.PI * 1.96); g.stroke() } })
    icon('car', g => { line(g, [-46, 20], [-46, 0], [-32, -6], [-20, -26], [16, -26], [32, -6], [46, 0], [46, 20], [-46, 20]); line(g, [-32, -6], [32, -6]); for (const x of [-25, 25]) { g.beginPath(); g.arc(x, 22, 11, 0, 7); g.fill() } })
    icon('garage', g => { g.rotate(Math.PI / 4); g.lineWidth = 17; line(g, [0, -12], [0, 40]); g.lineWidth = 12; g.beginPath(); g.arc(0, -30, 18, -Math.PI * .27, Math.PI * 1.27); g.stroke() })
    icon('driver', g => { g.beginPath(); g.arc(0, -2, 38, Math.PI * .86, Math.PI * 2.0); g.lineTo(38, 26); g.lineTo(-14, 34); g.lineTo(-34, 14); g.closePath(); g.stroke(); line(g, [38, -10], [2, -10], [2, 12], [38, 12]) })
    icon('settings', g => { ring(g, 0, 0, 15); ring(g, 0, 0, 32); g.lineWidth = 14; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; line(g, [Math.cos(a) * 36, Math.sin(a) * 36], [Math.cos(a) * 42, Math.sin(a) * 42]) } })
    icon('quit', g => { g.beginPath(); g.arc(0, 4, 36, -Math.PI * .3, Math.PI * 1.3); g.stroke(); line(g, [0, -42], [0, 0]) })
    icon('time', g => { ring(g, 0, 0, 20); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; line(g, [Math.cos(a) * 34, Math.sin(a) * 34], [Math.cos(a) * 43, Math.sin(a) * 43]) } })
    icon('rain', g => { g.beginPath(); g.arc(-18, -8, 18, Math.PI * .5, Math.PI * 1.45); g.arc(4, -22, 20, Math.PI * 1.1, Math.PI * 1.9); g.arc(26, -6, 16, Math.PI * 1.45, Math.PI * .5); g.closePath(); g.stroke(); for (const x of [-20, 2, 24]) line(g, [x, 24], [x - 7, 42]) })
    return made
  })
  for (const [name, data] of Object.entries(pictures)) fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(data, 'base64'))
  console.log('drew', Object.keys(pictures).join(', '))
} finally { await browser.close() }
