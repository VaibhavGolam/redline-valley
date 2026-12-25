// Pictures of the garage parts, without the game: node Unreal/tools/kits/look.mjs <folder> [car ...]
// Each car gets one sheet for wheels and tail, one for the rest.
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import fs from 'node:fs'
import {kits, openGarage} from './hook.mjs'
const out = process.argv[2], cars = process.argv.slice(3); fs.mkdirSync(out, {recursive: true})
const garage = {name: 'g', setup(b) { b.onLoad({filter: /Web.garage\.mjs$/}, openGarage('shot')) }}
const js = (await build({entryPoints: ['Unreal/tools/kits/look-entry.mjs'], bundle: true, write: false, format: 'iife', define: {STORY_ENABLED: 'false'}, plugins: [garage, kits]})).outputFiles[0].text
const browser = await chromium.launch({channel: 'chrome', headless: true, args: ['--use-angle=d3d11']})
try {
  const page = await browser.newPage(); page.on('pageerror', e => console.log('page error:', e.message, (e.stack || '').split('\n').slice(1, 3).join(' ')))
  await page.route('http://localhost:39252/**', r => r.fulfill({contentType: 'text/html', body: '<!doctype html><html><body></body></html>'})); await page.goto('http://localhost:39252/'); await page.addScriptTag({content: js})
  const run = (row, n, view) => Array.from({length: n}, (_, i) => [row, i + 1, view])
  const save = async (name, style, cells, across) => { try { const s = await page.evaluate(([a, b, c]) => window.sheet(a, b, c), [style, cells, across]); fs.writeFileSync(out + '/' + name + '.jpg', Buffer.from(s.split(',')[1], 'base64')) } catch (e) { console.log(name, 'FAILED', e.message.slice(0, 500)) } }
  // Whole cars side by side: look.mjs <folder> whole car car ...
  if (cars[0] === 'whole') { const all = cars.splice(0).slice(1); for (const [n, v] of [['front', 'full'], ['side', 'side'], ['nose', 'front'], ['back', 'back']]) await save('whole-' + n, all[0], all.map(c => [-1, 0, v, {}, c]), 5); await browser.close(); process.exit() }
  for (const c of cars.length ? cars : ['sedan', 'e30', 'skynix', 'hatch', 'suv', 'vayu', 'rudra', 'toofan', 'bijli', 'chimni', 'gadh', 'bhaar', 'pravas', 'kaze', 'taxi']) {
    await save(c + '-a', c, [...run(1, 6, 'wheel'), ...run(2, 5, 'wing'), ...run(3, 4, 'side')], 5)
    await save(c + '-b', c, [...run(16, 3, 'front'), ...run(17, 3, 'back'), ...(c === 'bijli' ? [] : run(15, 5, 'back')), [5, 0, 'engine'], [5, 2, 'engine'], [-1, 0, 'full']], 5)
  }
} finally { await browser.close() }
