"""Paints thick tufts of Poly Haven grass (CC0) onto cards: 14 triangles instead of 100,000.

  blender -b --factory-startup -P prepare_grass.py -- <asset folder> <out folder>

Writes <out>/grass/: colour.png (cut-out in alpha), normal.png, grass_0..2.glb
"""
import bpy, sys, os, math
import numpy as np
from mathutils import Matrix, Vector

src, dest = sys.argv[sys.argv.index('--') + 1:]
ID = 'grass_medium_01'
out = os.path.join(dest, 'grass'); os.makedirs(out, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=os.path.join(src, ID, ID + '.blend'), use_scripts=False)
scene = bpy.context.scene; rng = np.random.default_rng(5)
stems = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.endswith('_LOD0') and 'geonodes' not in o.name and any(k in o.name for k in ('large', 'mid', 'tall', 'small'))]
pic = lambda *w: next(i for i in bpy.data.images if i.size[0] and all(q in i.name for q in w) and ('dry' in i.name) == ('dry' in w))
for o in bpy.data.objects: o.hide_render = True


def paint(kind, dry):
    m = bpy.data.materials.new(kind); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear()
    o, e, mix, clear = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeEmission'), n.new('ShaderNodeMixShader'), n.new('ShaderNodeBsdfTransparent')
    t = n.new('ShaderNodeTexImage')
    if kind == 'colour': t.image = pic('diff', 'dry') if dry else pic('diff'); l.new(t.outputs[0], e.inputs[0])
    else:
        t.image = pic('nor'); t.image.colorspace_settings.name = 'Non-Color'
        nm, vt, ma, ad = n.new('ShaderNodeNormalMap'), n.new('ShaderNodeVectorTransform'), n.new('ShaderNodeVectorMath'), n.new('ShaderNodeVectorMath')
        vt.vector_type, vt.convert_from, vt.convert_to = 'NORMAL', 'WORLD', 'CAMERA'; ma.operation, ad.operation = 'MULTIPLY', 'ADD'
        ma.inputs[1].default_value, ad.inputs[1].default_value = (.5, -.5, -.5), (.5, .5, .5)
        l.new(t.outputs[0], nm.inputs['Color']); l.new(nm.outputs[0], vt.inputs[0]); l.new(vt.outputs[0], ma.inputs[0]); l.new(ma.outputs[0], ad.inputs[0]); l.new(ad.outputs[0], e.inputs[0])
    a = n.new('ShaderNodeTexImage'); a.image = pic('alpha'); a.image.colorspace_settings.name = 'Non-Color'
    l.new(a.outputs[0], mix.inputs[0]); l.new(clear.outputs[0], mix.inputs[1]); l.new(e.outputs[0], mix.inputs[2]); l.new(mix.outputs[0], o.inputs[0]); return m


looks = {k: [paint(k, d) for d in (False, True)] for k in ('colour', 'normal')}
tiles = []
for tile in range(2):
    made = []
    for i in range(130):
        o = stems[rng.integers(len(stems))]; dry = rng.random() < (.04, .3)[tile]
        q = bpy.data.objects.new('tuft', o.data.copy()); scene.collection.objects.link(q); q['dry'] = int(dry)
        s = (.34 + .34 * rng.random()) / max(.05, o.dimensions.z) * (1 - .45 * abs(rng.random() - .5))
        s = min(s, 5.5); x = (rng.random() - .5) * .86
        q.matrix_world = Matrix.Translation((x, (rng.random() - .5) * .3, -.015)) @ Matrix.Rotation(rng.random() * 6.28, 4, 'Z') @ Matrix.Rotation((rng.random() - .5) * .5, 4, 'X') @ Matrix.Scale(s, 4)
        q.hide_render = True; made.append(q)
    tiles.append(made)
scene.render.engine = 'CYCLES'; scene.cycles.samples = 32; scene.cycles.use_denoising = False; scene.cycles.max_bounces = 0; scene.cycles.transparent_max_bounces = 64
scene.render.film_transparent = True; scene.render.resolution_percentage = 100; scene.render.resolution_x = scene.render.resolution_y = 1024
scene.render.image_settings.file_format = 'PNG'; scene.render.image_settings.color_mode = 'RGBA'
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1; cam.matrix_world = Matrix.Translation((0, -10, .5)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
tmp = os.path.join(out, 'tmp.png')
for kind, name in (('colour', 'colour.png'), ('normal', 'normal.png')):
    sheet = np.zeros((1024, 2048, 4), np.float32)
    for n, made in enumerate(tiles):
        for q in made:
            q.hide_render = False; q.data.materials.clear(); q.data.materials.append(looks[kind][q['dry']])
        scene.view_settings.view_transform = 'Standard' if kind == 'colour' else 'Raw'
        scene.render.filepath = tmp; bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(tmp, check_existing=False); a = np.empty(1024 * 1024 * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(1024, 1024, 4)
        full = a[..., 3] > .7; mean = a[full][:, :3].mean(0) if full.any() else np.array([.3, .4, .2])
        a[..., :3] = np.where(a[..., 3:] > .35, a[..., :3], mean if kind == 'colour' else np.array([.5, .5, 1])); sheet[:, n * 1024:(n + 1) * 1024] = a
        for q in made: q.hide_render = True
    print('cover', round(float((sheet[..., 3] > .4).mean()), 3))
    if kind == 'normal': sheet[..., 3] = 1
    w = bpy.data.images.new(name, 2048, 1024, alpha=True); w.alpha_mode = 'CHANNEL_PACKED'; w.colorspace_settings.name = 'Non-Color'
    w.pixels.foreach_set(sheet.ravel()); w.filepath_raw = os.path.join(out, name); w.file_format = 'PNG'; w.save()
os.remove(tmp)
for c in range(3):
    v, f, uv, nr = [], [], [], []
    for k in range(7):
        a = k * 2.4 + c; r = (0, .34, .42, .3, .46, .4, .36)[k]; at = Vector((r * math.cos(a * 1.7), r * math.sin(a * 1.7), 0))
        x = Vector((math.cos(a), math.sin(a), 0)); lean = Vector((-x.y, x.x, 0)) * .2 * (rng.random() - .3); w, h = .52 + .12 * rng.random(), .8 + .35 * rng.random()
        t = int(rng.random() < (.15, .4, .7)[c]); flip = rng.random() < .5; s = len(v)
        for j in (0, 1):
            for i in (0, 1):
                v.append(at + x * (i * 2 - 1) * w + (Vector((0, 0, h)) + lean) * j); uv.append(((t + .004 + (1 - i if flip else i) * .992) / 2, .004 + j * .992))
                nr.append((Vector((0, 0, 1)) + at * .5 + x * (i - .5) * .3).normalized())
        f.append((s, s + 1, s + 3, s + 2))
    m = bpy.data.meshes.new(f'grass_{c}'); m.from_pydata(v, [], f); m.materials.append(bpy.data.materials.get('plant') or bpy.data.materials.new('plant'))
    l = m.uv_layers.new(name='UVMap')
    for p in m.polygons:
        p.use_smooth = True
        for i in p.loop_indices: l.data[i].uv = uv[m.loops[i].vertex_index]
    m.normals_split_custom_set_from_vertices(nr); o = bpy.data.objects.new(f'grass_{c}', m); scene.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, f'grass_{c}.glb'), use_selection=True, export_format='GLB', export_materials='EXPORT', export_image_format='NONE', export_yup=True)
print('finished grass')
