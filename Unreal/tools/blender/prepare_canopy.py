"""Photographs the game's own trees from above: a seamless forest for the far hills.

  blender -b --factory-startup -P prepare_canopy.py -- <folder with the made trees> <out folder>

Writes <out>/canopy_d.png (shaded colour) and canopy_n.png. One picture covers 160 m.
"""
import bpy, sys, os, math
import numpy as np
from mathutils import Matrix, Vector

made, out = sys.argv[sys.argv.index('--') + 1:]
TILE, PX = 160.0, 2048
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; rng = np.random.default_rng(4)
# scale range, share, tint: the same mix the game plants
TREES = {'jacaranda_tree': (.55, .95, .2, (.62, .8, .42)), 'tree_small_02': (2.0, 3.3, .3, (.7, .85, .5)), 'island_tree_01': (1.7, 2.8, .3, (.6, .8, .42)), 'island_tree_02': (2.1, 3.3, .2, (.55, .75, .4))}


def look(kind, picture, cut, tint):
    m = bpy.data.materials.new(kind); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear()
    o, mix, clear = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeMixShader'), n.new('ShaderNodeBsdfTransparent')
    t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(picture, check_existing=True); t.image.alpha_mode = 'CHANNEL_PACKED'
    if kind == 'shade': e = n.new('ShaderNodeBsdfDiffuse'); e.inputs[0].default_value = (1, 1, 1, 1)
    else:
        e = n.new('ShaderNodeEmission')
        if kind == 'height':
            p, s, d = n.new('ShaderNodeNewGeometry'), n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeMath'); d.operation = 'DIVIDE'; d.inputs[1].default_value = 20
            l.new(p.outputs['Position'], s.inputs[0]); l.new(s.outputs[2], d.inputs[0]); l.new(d.outputs[0], e.inputs[0])
        else:
            own, hue, warm = n.new('ShaderNodeObjectInfo'), n.new('ShaderNodeMix'), n.new('ShaderNodeMix')
            hue.data_type = warm.data_type = 'RGBA'; hue.blend_type = 'MULTIPLY'; hue.inputs[0].default_value = 1
            warm.inputs[6].default_value = (*[c * .72 for c in tint], 1); warm.inputs[7].default_value = (tint[0] * 1.45, tint[1] * 1.2, tint[2] * .95, 1)
            l.new(own.outputs['Random'], warm.inputs[0]); l.new(t.outputs[0], hue.inputs[6]); l.new(warm.outputs[2], hue.inputs[7]); l.new(hue.outputs[2], e.inputs[0])
    if cut:
        k = n.new('ShaderNodeMath'); k.operation = 'GREATER_THAN'; k.inputs[1].default_value = .4; l.new(t.outputs[1], k.inputs[0])
        l.new(k.outputs[0], mix.inputs[0]); l.new(clear.outputs[0], mix.inputs[1]); l.new(e.outputs[0], mix.inputs[2]); l.new(mix.outputs[0], o.inputs[0])
    else: l.new(e.outputs[0], o.inputs[0])
    return m


kinds = []
for ID, (lo, hi, share, tint) in TREES.items():
    bpy.ops.import_scene.gltf(filepath=f'{made}/{ID}/lod0.glb'); o = bpy.context.selected_objects[0]; o.hide_render = True
    names = [m.name for m in o.data.materials]
    sets = {k: [look(k, f"{made}/{ID}/{'leaves' if 'leaves' in q else 'bark'}.png", 'leaves' in q, tint) for q in names] for k in ('colour', 'shade', 'height')}
    kinds.append((o, sets, lo, hi, share)); print('##', ID, names, [round(d, 1) for d in o.dimensions])
chance = np.array([k[4] for k in kinds]); chance = chance / chance.sum()
N = 24; step = TILE / N; count = 0
for i in range(N):
    for j in range(N):
        if rng.random() < .1: continue
        o, _, lo, hi, _ = kinds[rng.choice(len(kinds), p=chance)]
        x, y = (i + rng.random()) * step - TILE / 2, (j + rng.random()) * step - TILE / 2; s, turn = lo + (hi - lo) * rng.random(), rng.random() * 6.28
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                px, py = x + a * TILE, y + b * TILE
                if max(abs(px), abs(py)) > TILE / 2 + 14: continue
                q = bpy.data.objects.new(f't{i}_{j}', o.data); scene.collection.objects.link(q); count += 1
                q.matrix_world = Matrix.Translation((px, py, 0)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(s, 4) @ o.matrix_world.to_3x3().to_4x4()
bpy.ops.mesh.primitive_plane_add(size=TILE * 1.4); floor = bpy.context.object
print('trees', count)
scene.render.engine = 'CYCLES'; scene.cycles.samples = 24; scene.cycles.use_denoising = False; scene.cycles.max_bounces = 0; scene.cycles.transparent_max_bounces = 32
try:
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = True
    scene.cycles.device = 'GPU'
except Exception as e: print('processor', e)
scene.world = bpy.data.worlds.new('sky'); scene.world.use_nodes = True
bg = next(n for n in scene.world.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1
scene.render.resolution_x = scene.render.resolution_y = PX; scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'OPEN_EXR'; scene.render.image_settings.color_mode = 'RGB'; scene.render.image_settings.color_depth = '32'
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = TILE; cam.location = (0, 0, 60)
got = {}; tmp = os.path.join(out, 'tmp.exr')
for kind in ('colour', 'shade', 'height'):
    for o, sets, *_ in kinds:
        for i, m in enumerate(sets[kind]): o.data.materials[i] = m
    f = bpy.data.materials.new('floor'); f.use_nodes = True; n, l = f.node_tree.nodes, f.node_tree.links; n.clear()
    e = n.new('ShaderNodeBsdfDiffuse' if kind == 'shade' else 'ShaderNodeEmission'); e.inputs[0].default_value = {'colour': (.035, .04, .015, 1), 'shade': (1, 1, 1, 1), 'height': (0, 0, 0, 1)}[kind]
    w = n.new('ShaderNodeOutputMaterial'); l.new(e.outputs[0], w.inputs[0]); floor.data.materials.clear(); floor.data.materials.append(f)
    scene.render.filepath = tmp; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(tmp, check_existing=False); im.colorspace_settings.name = 'Non-Color'; a = np.empty(PX * PX * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); got[kind] = a.reshape(PX, PX, 4)[..., :3]
os.remove(tmp)


def soft(a, r):
    for ax in (0, 1): a = sum(np.roll(a, k, ax) for k in range(-r, r + 1)) / (2 * r + 1)
    return a


H = got['height'].mean(-1) * 20; m = PX / TILE; h = soft(H, 2) * .6 + soft(H, 9) * .4
gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * m / 2; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * m / 2
nrm = np.stack([-gx * .5, gy * .5, np.ones_like(gx)], -1); nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)   # green down, as Unreal wants
shade = np.clip(got['shade'].mean(-1, keepdims=True) * 1.2, 0, 1); c = got['colour'] * (.12 + .88 * shade)
print('mean colour', c.mean((0, 1)), 'height', H.mean(), H.max())
srgb = lambda x: np.where(x < .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-6) ** (1 / 2.4) - .055)
for a, name in ((srgb(np.clip(c * 2, 0, 1)), 'canopy_d.png'), (nrm * .5 + .5, 'canopy_n.png')):
    w = bpy.data.images.new(name, PX, PX, alpha=False); w.colorspace_settings.name = 'Non-Color'
    w.pixels.foreach_set(np.concatenate([np.clip(a, 0, 1), np.ones((PX, PX, 1))], -1).astype(np.float32).ravel()); w.filepath_raw = os.path.join(out, name); w.file_format = 'PNG'; w.save()
print('finished canopy')
