"""Turns a multi-million triangle Poly Haven tree (CC0) into a game tree.

  blender -b --factory-startup -P prepare_tree.py -- <asset folder> <id> <out folder> [clusters] [leaf share]

Writes <out>/<id>/:
  lod0.glb lod1.glb   simplified trunk plus leaf clusters on bent cards
  lod2.glb            crossed pictures of the whole tree, for the distance
  leaves.png leaves_n.png   four leaf clusters (colour + cut-out, normals)
  far.png far_n.png         the whole tree from two sides
  bark.png bark_n.png
  preview.png
"""
import bpy, sys, os, math
import numpy as np
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index('--') + 1:]
src, ID, out = args[:3]
CLUSTERS = int(args[3]) if len(args) > 3 else 330
out = os.path.join(out, ID)
os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(7)
bpy.ops.wm.open_mainfile(filepath=os.path.join(src, ID, ID + '.blend'), use_scripts=False)
scene = bpy.context.scene


def find_tree():
    best = None
    for o in bpy.data.objects:
        if o.type == 'MESH' and '_LOD1' in o.name and len(o.data.materials) > 1 and o.dimensions.z > 1.5:
            if best is None or len(o.data.polygons) > len(best.data.polygons):
                best = o
    if best:
        return best.data, best.matrix_world.to_3x3().to_4x4()
    # Otherwise let the geometry nodes grow it and join the leaves they scatter.
    o = next(o for o in bpy.data.objects if o.name.endswith('geometry_nodes'))
    o.hide_viewport = o.hide_render = False
    dg = bpy.context.evaluated_depsgraph_get()
    parts = []
    for i in dg.object_instances:
        who = i.parent if i.is_instance else i.object
        if who and who.original == o and i.object.type == 'MESH':
            parts.append((i.object.data.copy(), i.matrix_world.copy()))
    objs = []
    for m, w in parts:
        q = bpy.data.objects.new('part', m); q.matrix_world = w; scene.collection.objects.link(q); objs.append(q)
    bpy.ops.object.select_all(action='DESELECT')
    for q in objs: q.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    return bpy.context.view_layer.objects.active.data, objs[0].matrix_world.copy()


mesh, world = find_tree()
mesh.calc_loop_triangles()
nv, nt = len(mesh.vertices), len(mesh.loop_triangles)
V = np.empty(nv * 3, np.float32); mesh.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
R = np.array(world.to_3x3()); V = V @ R.T
T = np.empty(nt * 3, np.int32); mesh.loop_triangles.foreach_get('vertices', T); T = T.reshape(-1, 3)
TL = np.empty(nt * 3, np.int32); mesh.loop_triangles.foreach_get('loops', TL); TL = TL.reshape(-1, 3)
TM = np.empty(nt, np.int32); mesh.loop_triangles.foreach_get('material_index', TM)
UV = np.empty(len(mesh.loops) * 2, np.float32); mesh.uv_layers[0].data.foreach_get('uv', UV); UV = UV.reshape(-1, 2)
names = [m.name if m else '' for m in mesh.materials]
base = V[:, 2].min()
low = V[V[:, 2] < base + .04 * np.ptp(V[:, 2])]
V -= np.array([low[:, 0].mean(), low[:, 1].mean(), base])
H = V[:, 2].max()
leafy = np.isin(TM, [i for i, n in enumerate(names) if 'leaves' in n])
twig = np.isin(TM, [i for i, n in enumerate(names) if 'branches' in n or 'twigs' in n])
C = V[T].mean(1)
print('tree', ID, 'height', round(float(H), 2), 'triangles', nt, 'leaf', int(leafy.sum()), 'twig', int(twig.sum()), names)


def sub(name, mask, mats=None):
    """A new object from some of the triangles."""
    t = T[mask]; ids, inv = np.unique(t.ravel(), return_inverse=True)
    m = bpy.data.meshes.new(name)
    m.from_pydata(V[ids].tolist(), [], inv.reshape(-1, 3).tolist())
    uv = m.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', UV[TL[mask].ravel()].ravel())
    for q in mats or mesh.materials: m.materials.append(q)
    m.polygons.foreach_set('material_index', TM[mask] if mats is None else np.zeros(mask.sum(), np.int32))
    m.polygons.foreach_set('use_smooth', np.ones(int(mask.sum()), bool))
    o = bpy.data.objects.new(name, m); scene.collection.objects.link(o); return o


# --- Pictures -------------------------------------------------------------
def image(mat, what):
    for n in mat.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image and what in n.image.name: return n.image


def painted(mat, mode):
    """The material's colour, or the direction its surface faces, as plain light."""
    m = bpy.data.materials.new(mat.name + mode); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links; n.clear()
    o, e, mix, clear = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeEmission'), n.new('ShaderNodeMixShader'), n.new('ShaderNodeBsdfTransparent')
    if mode == 'shade':
        e = n.new('ShaderNodeBsdfDiffuse'); e.inputs[0].default_value = (1, 1, 1, 1)
    elif mode == 'colour':
        t = n.new('ShaderNodeTexImage'); t.image = image(mat, 'diff'); l.new(t.outputs[0], e.inputs[0])
    else:
        t = n.new('ShaderNodeTexImage'); t.image = image(mat, 'nor'); t.image.colorspace_settings.name = 'Non-Color'
        nm, vt = n.new('ShaderNodeNormalMap'), n.new('ShaderNodeVectorTransform')
        vt.vector_type, vt.convert_from, vt.convert_to = 'NORMAL', 'WORLD', 'CAMERA'
        ma, ad = n.new('ShaderNodeVectorMath'), n.new('ShaderNodeVectorMath')
        ma.operation, ad.operation = 'MULTIPLY', 'ADD'
        ma.inputs[1].default_value, ad.inputs[1].default_value = (.5, -.5, -.5), (.5, .5, .5)
        l.new(t.outputs[0], nm.inputs['Color']); l.new(nm.outputs[0], vt.inputs[0]); l.new(vt.outputs[0], ma.inputs[0]); l.new(ma.outputs[0], ad.inputs[0]); l.new(ad.outputs[0], e.inputs[0])
    a = image(mat, 'alpha')
    if a:
        t = n.new('ShaderNodeTexImage'); t.image = a; a.colorspace_settings.name = 'Non-Color'
        l.new(t.outputs[0], mix.inputs[0]); l.new(clear.outputs[0], mix.inputs[1]); l.new(e.outputs[0], mix.inputs[2]); l.new(mix.outputs[0], o.inputs[0])
    else: l.new(e.outputs[0], o.inputs[0])
    return m


looks = {k: [painted(m, k) for m in mesh.materials] for k in ('colour', 'normal', 'shade')}
for o in list(scene.objects): o.hide_render = True
scene.render.engine = 'CYCLES'
scene.cycles.samples = 24
scene.cycles.use_denoising = False
scene.cycles.transparent_max_bounces = 48
scene.cycles.max_bounces = 0
try:
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = True
    scene.cycles.device = 'GPU'
except Exception as e: print('processor rendering', e)
scene.render.film_transparent = True
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.color_depth = '8'
scene.world = scene.world or bpy.data.worlds.new('w')
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
cam.data.type = 'ORTHO'
tmp = os.path.join(out, 'tmp.png')
# An even white sky, for the shade pass.
scene.world.use_nodes = True
for n in scene.world.node_tree.nodes:
    if n.type == 'BACKGROUND':
        for l in list(n.inputs[0].links): scene.world.node_tree.links.remove(l)
        n.inputs[0].default_value = (1, 1, 1, 1); n.inputs[1].default_value = 1


def shoot(o, centre, away, size, px, mode, up=(0, 0, 1)):
    o.hide_render = False
    for i, m in enumerate(looks[mode]): o.data.materials[i] = m
    z = Vector(away).normalized(); x = Vector(up).cross(z).normalized(); y = z.cross(x)
    cam.matrix_world = Matrix.Translation(Vector(centre) + z * 40) @ Matrix((x, y, z)).transposed().to_4x4()
    cam.data.ortho_scale = max(size) if isinstance(size, tuple) else size; cam.data.clip_end = 200
    scene.view_settings.view_transform = 'Standard' if mode == 'colour' else 'Raw'
    scene.render.resolution_x, scene.render.resolution_y = px if isinstance(px, tuple) else (px, px)
    scene.render.filepath = tmp
    bpy.ops.render.render(write_still=True)
    o.hide_render = True
    im = bpy.data.images.load(tmp, check_existing=False); w, h = im.size
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im)
    return a.reshape(h, w, 4)


def shaded(o, *where):
    """Colour, darker where other leaves hide the sky."""
    a = shoot(o, *where, 'colour'); s = shoot(o, *where, 'shade')[..., :3].mean(-1, keepdims=True)
    a[..., :3] *= .38 + .62 * np.clip(s * 1.3, 0, 1); return a


def fill(a, blank):
    """Carry colour past the cut-out edge so it leaves no dark fringe."""
    levels = [(a[..., :3] * a[..., 3:], a[..., 3:])]
    while min(levels[-1][0].shape[:2]) > 1:
        c, w = levels[-1]; h, k = c.shape[0] // 2 * 2, c.shape[1] // 2 * 2
        f = lambda q: (q[0:h:2, 0:k:2] + q[1:h:2, 0:k:2] + q[0:h:2, 1:k:2] + q[1:h:2, 1:k:2]) / 4
        levels.append((f(c), f(w)))
    c, w = levels[-1]; under = np.where(w > 1e-4, c / np.maximum(w, 1e-4), blank)
    for c, w in reversed(levels[:-1]):
        up = np.repeat(np.repeat(under, 2, 0), 2, 1); up = np.pad(up, ((0, max(0, c.shape[0] - up.shape[0])), (0, max(0, c.shape[1] - up.shape[1])), (0, 0)), 'edge')[:c.shape[0], :c.shape[1]]
        k = np.minimum(1, w * 3); under = np.where(w > 1e-4, c / np.maximum(w, 1e-4), up) * k + up * (1 - k)
    r = a.copy(); r[..., :3] = np.where(a[..., 3:] > .6, a[..., :3], under); return r


def save(a, name):
    h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=True); im.alpha_mode = 'CHANNEL_PACKED'
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.clip(a, 0, 1).astype(np.float32).ravel()); im.filepath_raw = os.path.join(out, name); im.file_format = 'PNG'; im.save(); return im


# --- Where the leaves are ---------------------------------------------------
P = C[leafy]; crown = P.mean(0); pick = P[rng.choice(len(P), min(len(P), 16000), replace=False)]


def centres(n, rounds=9):
    c = pick[rng.choice(len(pick), n, replace=False)].copy()
    for _ in range(rounds):
        d = ((pick[:, None] - c[None]) ** 2).sum(-1) if len(pick) * n < 6e6 else np.stack([((pick - q) ** 2).sum(-1) for q in c], 1)
        k = d.argmin(1)
        for i in range(n):
            q = pick[k == i]
            if len(q): c[i] = q.mean(0)
    d = np.sqrt(np.stack([((pick - q) ** 2).sum(-1) for q in c], 1)); k = d.argmin(1)
    size = np.array([np.percentile(d[k == i, i], 88) if (k == i).sum() > 3 else 0 for i in range(n)])
    return c[size > 0], size[size > 0]


near, near_size = centres(CLUSTERS)
mid, mid_size = centres(max(60, int(CLUSTERS * .36)))
span = float(np.median(near_size)) * 1.5
# Four full clusters from the outside of the crown become the cards.
count = np.array([(((P - c) ** 2).sum(-1) < span ** 2).sum() for c in near])
order = [i for i in np.argsort(-count)[:max(12, CLUSTERS // 3)]]
chosen = [order[0]]
while len(chosen) < 4: chosen.append(max(order, key=lambda i: min(np.linalg.norm(near[i] - near[j]) for j in chosen)))
PX = 1024
sheet = {k: np.zeros((PX * 2, PX * 2, 4), np.float32) for k in ('colour', 'normal')}
for n, i in enumerate(chosen):
    c = near[i]; d = np.sqrt((((C - c) / np.array([1, 1, .92])) ** 2).sum(-1)) + rng.random(1)[0] * 0
    # Whole sprigs drop out towards the rim, so the card has a ragged outline.
    cell = np.floor(C / (span / 6)).astype(np.int64); pick_ = ((cell[:, 0] * 73856093) ^ (cell[:, 1] * 19349663) ^ (cell[:, 2] * 83492791)) % 997 / 997
    edge = span * (.45 + .6 * pick_)
    o = sub('cluster', (leafy | twig) & (d < edge))
    away = c - crown; away[2] *= .3
    for k in sheet:
        where = (o, c, away if np.linalg.norm(away) > .01 else (1, 0, 0), span * 2.1, PX); a = shaded(*where) if k == 'colour' else shoot(*where, k)
        y, x = (n // 2) * PX, (n % 2) * PX; sheet[k][y:y + PX, x:x + PX] = fill(a, np.array([.3, .4, .15]) if k == 'colour' else np.array([.5, .5, 1.]))
    bpy.data.objects.remove(o)
cover = sheet['colour'][..., 3].copy(); sheet['normal'][..., 3] = 1
save(sheet['colour'], 'leaves.png'); save(sheet['normal'], 'leaves_n.png')
print('cards cover', round(float((cover > .4).mean()), 3))

# The whole tree from two sides.
whole = sub('whole', np.ones(nt, bool)); W = float(max(np.abs(V[:, 0]).max(), np.abs(V[:, 1]).max()) * 2); S = max(W, H) * 1.02
far = {k: np.zeros((PX, PX * 2, 4), np.float32) for k in sheet}
for n, away in enumerate([(0, -1, 0), (1, 0, 0)]):
    for k in far:
        where = (whole, (0, 0, S / 2), away, S, PX); a = shaded(*where) if k == 'colour' else shoot(*where, k); far[k][:, n * PX:(n + 1) * PX] = fill(a, np.array([.3, .4, .15]) if k == 'colour' else np.array([.5, .5, 1.]))
far['normal'][..., 3] = 1
save(far['colour'], 'far.png'); save(far['normal'], 'far_n.png')
bpy.data.objects.remove(whole)

# --- Shapes -----------------------------------------------------------------
wood = ~leafy & ~twig
if wood.sum() < 200: wood = ~leafy
bark_mat = next(m for i, m in enumerate(mesh.materials) if i == np.bincount(TM[wood]).argmax())
for what, name in (('diff', 'bark.png'), ('nor', 'bark_n.png')):
    im = image(bark_mat, what); im.colorspace_settings.name = 'Non-Color'; w, h = im.size
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4); a[..., 3] = 1
    if what == 'nor': a[..., 1] = 1 - a[..., 1]
    save(a, name)


def plain(name): m = bpy.data.materials.get(name) or bpy.data.materials.new(name); return m


def trunk(target):
    # Drop loose thin sticks: keep the connected wood that reaches a fair thickness.
    o = sub('trunk', wood, [plain('bark')])
    bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    m = o.modifiers.new('w', 'WELD'); m.merge_threshold = H * .0004
    n = len(o.data.polygons); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, target / n)
    bpy.ops.object.modifier_apply(modifier='w'); o.modifiers['d'].ratio = min(1, target / max(1, len(o.data.polygons))); bpy.ops.object.modifier_apply(modifier='d')
    return o


def cards(cs, sizes, planes, grow, bend):
    v, f, uv, nrm = [], [], [], []
    for c, s in zip(cs, sizes):
        s = max(s, span * .45) * grow; tile = int(rng.integers(4)); flip = rng.random() < .5
        out_ = c - crown * np.array([1, 1, .8]); out_ = out_ / (np.linalg.norm(out_) + 1e-6)
        yaw = rng.random() * math.pi
        for k in range(planes):
            a = yaw + k * math.pi / planes; tip = (rng.random() - .5) * .7
            x = np.array([math.cos(a), math.sin(a), 0]); z = np.array([-math.sin(a) * math.sin(tip), math.cos(a) * math.sin(tip), math.cos(tip)])
            if k == 2: z = np.array([math.cos(a + 1.57), math.sin(a + 1.57), .25]); z /= np.linalg.norm(z)
            facing = np.cross(x, z)
            cols = 3 if bend else 2; start = len(v)
            for j in range(2):
                for i in range(cols):
                    u = i / (cols - 1); q = c + x * (u * 2 - 1) * s + z * (j * 2 - 1) * s
                    if bend: q = q + facing * s * .3 * (1 - (u * 2 - 1) ** 2)
                    v.append(q); uu = 1 - u if flip else u; e = .004
                    uv.append(((tile % 2 + e + uu * (1 - 2 * e)) / 2, (tile // 2 + e + j * (1 - 2 * e)) / 2))
                    n = (q - crown) / np.array([1, 1, .8]); n = n / (np.linalg.norm(n) + 1e-6) + out_ * .4 + np.array([0, 0, .35]); nrm.append(n / np.linalg.norm(n))
            for i in range(cols - 1): f.append((start + i, start + i + 1, start + cols + i + 1, start + cols + i))
    return v, f, uv, nrm


def build(v, f, uv, nrm, mat, name):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(map(float, q)) for q in v], [], f); m.materials.append(plain(mat))
    l = m.uv_layers.new(name='UVMap')
    for p in m.polygons:
        p.use_smooth = True
        for i in p.loop_indices: l.data[i].uv = uv[m.loops[i].vertex_index]
    m.normals_split_custom_set_from_vertices([tuple(map(float, q)) for q in nrm])
    o = bpy.data.objects.new(name, m); scene.collection.objects.link(o); return o


def export(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = o.data.name = ID + '_' + name
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, name + '.glb'), use_selection=True, export_format='GLB', export_materials='EXPORT', export_image_format='NONE', export_normals=True, export_tangents=False, export_yup=True)
    o.data.calc_loop_triangles(); print(name, 'triangles', len(o.data.loop_triangles)); return o


lod0 = export([trunk(2600), build(*cards(near, near_size, 3, 1.42, True), 'leaves', 'l0')], 'lod0')
lod1 = export([trunk(500), build(*cards(mid, mid_size, 3, 1.38, False), 'leaves', 'l1')], 'lod1')
v, f, uv, nrm = [], [], [], []
for n, (x, facing) in enumerate([((1, 0, 0), (0, -1, 0)), ((0, 1, 0), (1, 0, 0))]):
    s = len(v); x = np.array(x, float)
    for j in range(2):
        for i in range(2):
            v.append(x * (i - .5) * S + np.array([0, 0, j * S])); uv.append(((n + .002 + i * .996) / 2, .002 + j * .996))
            q = x * (i - .5) + np.array(facing) * .15 + np.array([0, 0, .35 + j * .5]); nrm.append(q / np.linalg.norm(q))
    f.append((s, s + 1, s + 3, s + 2))
lod2 = export([build(v, f, uv, nrm, 'far', 'l2')], 'lod2')

# --- A look at the three versions beside each other --------------------------
def lit(name, colour, cut):
    m = plain(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear()
    o, b, t = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeBsdfDiffuse'), n.new('ShaderNodeTexImage')
    t.image = bpy.data.images.load(os.path.join(out, colour), check_existing=False); t.image.alpha_mode = 'CHANNEL_PACKED'; l.new(t.outputs[0], b.inputs[0])
    if cut:
        k, x, c = n.new('ShaderNodeMath'), n.new('ShaderNodeMixShader'), n.new('ShaderNodeBsdfTransparent'); k.operation = 'GREATER_THAN'; k.inputs[1].default_value = .4
        l.new(t.outputs[1], k.inputs[0]); l.new(k.outputs[0], x.inputs[0]); l.new(c.outputs[0], x.inputs[1]); l.new(b.outputs[0], x.inputs[2]); l.new(x.outputs[0], o.inputs[0])
    else: l.new(b.outputs[0], o.inputs[0])


lit('bark', 'bark.png', False); lit('leaves', 'leaves.png', True); lit('far', 'far.png', True)
real = sub('real', np.ones(nt, bool))
for i, m in enumerate(mesh.materials): real.data.materials[i] = m
for i, o in enumerate([real, lod0, lod1, lod2]): o.location = ((i - 1.5) * S * 1.02, 0, 0); o.hide_render = False
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 4; sun.rotation_euler = (.8, .2, .5); scene.collection.objects.link(sun)
scene.world.use_nodes = True
for n in scene.world.node_tree.nodes:
    if n.type == 'BACKGROUND':
        for l in list(n.inputs[0].links): scene.world.node_tree.links.remove(l)
        n.inputs[0].default_value = (.5, .62, .8, 1); n.inputs[1].default_value = .8
scene.cycles.max_bounces = 3; scene.render.film_transparent = False; scene.view_settings.view_transform = 'Standard'
cam.matrix_world = Matrix.Translation((0, -60, S / 2)) @ Matrix.Rotation(math.pi / 2, 4, 'X'); cam.data.ortho_scale = S * 4.1
scene.render.resolution_x, scene.render.resolution_y = 1600, 400; scene.render.filepath = os.path.join(out, 'preview.png'); bpy.ops.render.render(write_still=True)
os.remove(tmp)
print('finished', ID)
