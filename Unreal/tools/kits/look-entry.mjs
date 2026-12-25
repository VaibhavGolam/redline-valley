// Bundled by look.mjs: draws a car wearing given parts.
import * as T from 'three'
import {vehicle} from '../../../Web/car.mjs'
import {clean} from '../../../Web/parts.mjs'
import {start} from '../../../Web/drive.mjs'
import {makeDriver} from '../../../Web/driver-model.mjs'
import {shot} from '../../../Web/garage.mjs'
let r, scene, cam, car, now
window.look = (style, row, choice, view, more = {}) => {
  if (!r) {
    makeDriver().apply({skin: 0, eyes: 0, hairTint: 0, jacket: 0, accent: 0, gloves: 0, trousers: 0, shoes: 0, top: 0, hair: 0, beard: 0, hat: 0, glasses: 0, mood: 0})
    r = new T.WebGLRenderer({antialias: true, preserveDrawingBuffer: true}); r.setSize(480, 300); r.shadowMap.enabled = true; r.toneMapping = T.ACESFilmicToneMapping; document.body.append(r.domElement); cam = new T.PerspectiveCamera(33, 1.6, .05, 60)
  }
  if (now !== style) {
    now = style; scene = new T.Scene(); scene.background = new T.Color(0x8d97a3)
    scene.add(new T.HemisphereLight(0xffffff, 0x8a8a90, 2.2)); for (const [x, y, z, i] of [[4, 6, 5, 2.6], [-5, 5, -4, 2], [5, 3, -5, 1.4]]) { const l = new T.DirectionalLight(0xffffff, i); l.position.set(x, y, z); scene.add(l) }
    const f = new T.Mesh(new T.CircleGeometry(12, 48), new T.MeshStandardMaterial({color: 0x6d747c, roughness: .9})); f.rotation.x = -Math.PI / 2; scene.add(f)
    car = vehicle(scene, style); car.update({...start(0), vehicle: style, x: 0, y: 0, z: 0, a: 0, slope: 0, showroom: true}, false, 0, 0, 0, .016, 0)
  }
  const spec = clean(); if (row >= 0) spec[row] = choice; for (const k in more) spec[k] = more[k]
  car.apply(spec); const [x, y, z, yaw, pitch, d] = shot(view, style), a = yaw * Math.PI / 180, b = pitch * Math.PI / 180
  if (view === 'engine') car.inspect(1, 0, 0, 0, 0, 'engine'); else car.inspect(0, 0, 0, 0, 0, 'full')
  cam.position.set(x + d * 1.15 * Math.sin(a) * Math.cos(b), y + d * 1.15 * Math.sin(b), z + d * 1.15 * Math.cos(a) * Math.cos(b)); cam.lookAt(x, y, z)
  r.render(scene, cam); return r.domElement.toDataURL('image/jpeg', .9)
}
window.sheet = async (style, cells, across = 5) => {
  const c = document.createElement('canvas'); c.width = 480 * across; c.height = 300 * Math.ceil(cells.length / across); const g = c.getContext('2d')
  for (let i = 0; i < cells.length; i++) { const im = new Image(); im.src = window.look(cells[i][4] || style, ...cells[i].slice(0, 4)); await im.decode(); const x = i % across * 480, y = Math.floor(i / across) * 300; g.drawImage(im, x, y); g.fillStyle = '#fff'; g.font = '18px Arial'; g.fillText((cells[i][4] || style) + ' ' + cells[i][0] + '=' + cells[i][1], x + 8, y + 20) }
  return c.toDataURL('image/jpeg', .86)
}
