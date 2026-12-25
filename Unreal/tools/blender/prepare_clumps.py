"""Photographs full-detail Poly Haven plants (CC0) onto crossed cards.

  blender -b --factory-startup -P prepare_clumps.py -- <asset folder> <out folder> <id> [id ...]

Two clumps per plant, each seen from two sides: 2048 px sheets instead of crushed geometry.
Writes <out>/<id>/: colour.png (shaded, cut-out in alpha), normal.png, <id>_0.glb, <id>_1.glb
"""
import bpy, sys, os, math, re
import numpy as np
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index('--') + 1:]
src, dest, ids = args[0], args[1], args[2:]
# stems in a clump, clump radius (m), stem size
PLANTS = {
    'nettle_plant': (18, .55, 4.2), 'shrub_01': (16, .7, 2.8),
    'shrub_04': (16, .7, 3.4), 'pachira_aquatica_01': (5, .7, 1.5),
}
PX = 1024


def look(kind, ID, name):
    """Plain colour, direction, or how much sky a leaf sees."""
    m = bpy.data.materials.new(kind); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear()
    bark = 'bark' in name
    pic = lambda w: next((i for i in bpy.data.images if i.size[0] and w in i.name and 'dry' not in i.name and ('bark' in i.name) == bark), None)
    o, mix, clear = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeMixShader'), n.new('ShaderNodeBsdfTransparent')
    if kind == 'shade': e = n.new('ShaderNodeBsdfDiffuse'); e.inputs[0].default_value = (1, 1, 1, 1)
    else:
        e = n.new('ShaderNodeEmission'); t = n.new('ShaderNodeTexImage')
        if kind == 'colour': t.image = pic('diff'); l.new(t.outputs[0], e.inputs[0])
        else:
            t.image = pic('nor'); t.image.colorspace_settings.name = 'Non-Color'
            nm, vt, ma, ad = n.new('ShaderNodeNormalMap'), n.new('ShaderNodeVectorTransform'), n.new('ShaderNodeVectorMath'), n.new('ShaderNodeVectorMath')
            vt.vector_type, vt.convert_from, vt.convert_to = 'NORMAL', 'WORLD', 'CAMERA'; ma.operation, ad.operation = 'MULTIPLY', 'ADD'
            ma.inputs[1].default_value, ad.inputs[1].default_value = (.5, -.5, -.5), (.5, .5, .5)
            l.new(t.outputs[0], nm.inputs['Color']); l.new(nm.outputs[0], vt.inputs[0]); l.new(vt.outputs[0], ma.inputs[0]); l.new(ma.outputs[0], ad.inputs[0]); l.new(ad.outputs[0], e.inputs[0])
    a = pic('alpha')
    if a:
        t = n.new('ShaderNodeTexImage'); t.image = a; a.colorspace_settings.name = 'Non-Color'
        l.new(t.outputs[0], mix.inputs[0]); l.new(clear.outputs[0], mix.inputs[1]); l.new(e.outputs[0], mix.inputs[2]); l.new(mix.outputs[0], o.inputs[0])
    else: l.new(e.outputs[0], o.inputs[0])
    return m


def fill(a, blank):
    """Carry colour past the cut-out edge so it leaves no fringe."""
    c, w = a[..., :3] * a[..., 3:], a[..., 3:].copy(); levels = [(c, w)]
    while levels[-1][0].shape[0] > 1:
        f = lambda q: (q[0::2, 0::2] + q[1::2, 0::2] + q[0::2, 1::2] + q[1::2, 1::2]) / 4
        levels.append((f(levels[-1][0]), f(levels[-1][1])))
    under = np.full_like(levels[-1][0], 0) + blank
    for c, w in reversed(levels):
        up = under if under.shape == c.shape else np.repeat(np.repeat(under, 2, 0), 2, 1)
        k = np.minimum(1, w * 3); under = np.where(w > 1e-4, c / np.maximum(w, 1e-4), up) * k + up * (1 - k)
    r = a.copy(); r[..., :3] = np.where(a[..., 3:] > .6, a[..., :3], under); return r


def save(a, path):
    h, w = a.shape[:2]; im = bpy.data.images.new(os.path.basename(path), w, h, alpha=True); im.alpha_mode = 'CHANNEL_PACKED'; im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.clip(a, 0, 1).astype(np.float32).ravel()); im.filepath_raw = path; im.file_format = 'PNG'; im.save()


for ID in ids:
    stems, radius, size = PLANTS[ID]
    rng = np.random.default_rng(11); out = os.path.join(dest, ID); os.makedirs(out, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=os.path.join(src, ID, ID + '.blend'), use_scripts=False); scene = bpy.context.scene
    groups = {}
    for o in bpy.data.objects:
        o.hide_render = True
        if o.type != 'MESH' or 'geometry_nodes' in o.name or 'geonodes' in o.name or 'dead' in o.name or 'dry' in o.name: continue
        m = re.match(r'(.*?)(?:_LOD(\d))?$', o.name); groups.setdefault(m[1], {})[int(m[2] or 0)] = o
    stem = [g[min(g)] for g in groups.values()]
    # Bare stalks and seed heads are what made the old clumps look like sticks.
    stem = [o for o in stem if len(o.data.polygons) > 20 and o.dimensions.z > .03]
    stem = sorted(stem, key=lambda o: -len(o.data.polygons) * min(1, max(o.dimensions.x, o.dimensions.y) / max(.01, o.dimensions.z) * 2))[:max(2, len(stem) * 3 // 4)]
    if 'pachira' in ID: stem = [o for o in stem if 'leaves' in o.name and o.dimensions.z > .6]
    print('##', ID, [(o.name, len(o.data.polygons), [round(d, 2) for d in o.dimensions]) for o in stem])
    looks = {k: {m.name: look(k, ID, m.name) for m in bpy.data.materials if m.node_tree and m.users and k not in m.name} for k in ('colour', 'normal', 'shade')}
    scene.render.engine = 'CYCLES'; scene.cycles.samples = 32; scene.cycles.use_denoising = False; scene.cycles.max_bounces = 0; scene.cycles.transparent_max_bounces = 48
    try:
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
        for d in p.devices: d.use = True
        scene.cycles.device = 'GPU'
    except Exception as e: print('processor', e)
    scene.render.film_transparent = True; scene.render.resolution_percentage = 100; scene.render.resolution_x = scene.render.resolution_y = PX
    scene.render.image_settings.file_format = 'PNG'; scene.render.image_settings.color_mode = 'RGBA'
    scene.world = bpy.data.worlds.new('sky'); scene.world.use_nodes = True
    bg = next(n for n in scene.world.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam; cam.data.type = 'ORTHO'; cam.data.clip_end = 100
    sheet = {k: np.zeros((PX * 2, PX * 2, 4), np.float32) for k in ('colour', 'normal')}; tmp = os.path.join(out, 'tmp.png'); spans = []
    for c in range(2):
        made = []
        for i in range(stems):
            o = stem[(i + c * 2) % len(stem)]; wood = bpy.data.objects.get(o.name.replace('leaves', 'bark')) if 'leaves' in o.name else None; r = radius * math.sqrt((i + .3) / stems); a = i * 2.4 + c; s = size * (.7 + rng.random() * .6) * (1.1 - .35 * r / radius)
            spot = Matrix.Translation((r * math.cos(a), r * math.sin(a), -.02)) @ Matrix.Rotation(rng.random() * 6.28, 4, 'Z') @ Matrix.Rotation(.1 + .3 * r / radius, 4, 'Y') @ Matrix.Scale(s, 4)
            for part in (o, wood):
                if not part: continue
                q = bpy.data.objects.new('stem', part.data.copy()); scene.collection.objects.link(q); made.append((q, [m.name for m in part.data.materials])); q.matrix_world = spot @ part.matrix_world.to_3x3().to_4x4()
        bpy.context.view_layer.update()
        pts = []
        for q, _ in made:
            a = np.empty(len(q.data.vertices) * 3, np.float32); q.data.vertices.foreach_get('co', a); w = np.array(q.matrix_world); pts.append(a.reshape(-1, 3) @ w[:3, :3].T + w[:3, 3])
        pts = np.concatenate(pts); wide, tall = float(np.abs(pts[:, :2]).max() * 2), float(pts[:, 2].max()); S = max(wide, tall) * 1.02; spans.append((S, min(1, wide * 1.02 / S), min(1, tall * 1.02 / S)))
        for view, away in enumerate([Vector((0, -1, 0)), Vector((1, 0, 0))]):
            x = Vector((0, 0, 1)).cross(away); y = Vector((0, 0, 1))
            cam.matrix_world = Matrix.Translation(away * 30 + Vector((0, 0, S / 2))) @ Matrix((x, y, away)).transposed().to_4x4(); cam.data.ortho_scale = S
            got = {}
            for kind in ('colour', 'normal', 'shade'):
                for q, mats in made:
                    q.hide_render = False
                    for i, m in enumerate(mats): q.data.materials[i] = looks[kind][m]
                scene.view_settings.view_transform = 'Standard' if kind == 'colour' else 'Raw'; scene.render.filepath = tmp; bpy.ops.render.render(write_still=True)
                im = bpy.data.images.load(tmp, check_existing=False); a = np.empty(PX * PX * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); got[kind] = a.reshape(PX, PX, 4)
            # Leaves inside the clump sit in the shade of the others.
            shade = np.clip(got['shade'][..., :3].mean(-1, keepdims=True) * 1.25, 0, 1)
            got['colour'][..., :3] *= .42 + .58 * shade
            yy, xx = c * PX, view * PX
            sheet['colour'][yy:yy + PX, xx:xx + PX] = fill(got['colour'], np.array([.25, .33, .14]))
            sheet['normal'][yy:yy + PX, xx:xx + PX] = fill(got['normal'], np.array([.5, .5, 1.]))
        for q, _ in made: bpy.data.objects.remove(q)
    print('cover', round(float((sheet['colour'][..., 3] > .4).mean()), 3), 'span', [[round(q, 2) for q in s] for s in spans])
    sheet['normal'][..., 3] = 1; save(sheet['colour'], os.path.join(out, 'colour.png')); save(sheet['normal'], os.path.join(out, 'normal.png')); os.remove(tmp)
    mat = bpy.data.materials.new('plant_card')
    for c, (S, wide, tall) in enumerate(spans):
        v, f, uv, nr = [], [], [], []
        # Two views crossed, and both again turned half way, smaller, so no side looks flat.
        for k, (turn, grow, view) in enumerate([(0, 1, 0), (90, 1, 1), (45, .86, 0), (135, .86, 1)]):
            a = math.radians(turn); x = Vector((math.cos(a), math.sin(a), 0)); face = Vector((-x.y, x.x, 0)); s = len(v); w = S * grow
            for j in range(3):
                for i in range(3):
                    u, h = i / 2, j / 2
                    v.append(x * (u - .5) * w * wide + Vector((0, 0, h * w * tall)) + face * w * .1 * ((1 - (2 * u - 1) ** 2) - .5)); e = .004
                    uv.append(((view + e + (.5 + (u - .5) * wide) * (1 - 2 * e)) / 2, (c + e + h * tall * (1 - 2 * e)) / 2))
                    nr.append((Vector((0, 0, .55 + .5 * h)) + x * (u - .5) * 1.3).normalized())
            for j in range(2):
                for i in range(2): f.append((s + j * 3 + i, s + j * 3 + i + 1, s + j * 3 + i + 4, s + j * 3 + i + 3))
        m = bpy.data.meshes.new(f'{ID}_{c}'); m.from_pydata(v, [], f); m.materials.append(mat); l = m.uv_layers.new(name='UVMap')
        for p in m.polygons:
            p.use_smooth = True
            for i in p.loop_indices: l.data[i].uv = uv[m.loops[i].vertex_index]
        m.normals_split_custom_set_from_vertices(nr); o = bpy.data.objects.new(f'{ID}_{c}', m); scene.collection.objects.link(o)
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.export_scene.gltf(filepath=os.path.join(out, f'{ID}_{c}.glb'), use_selection=True, export_format='GLB', export_materials='EXPORT', export_image_format='NONE', export_yup=True)
print('finished clumps')
