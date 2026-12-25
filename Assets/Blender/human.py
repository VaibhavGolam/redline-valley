"""The Redline Valley driver, made from Blender Studio's Human Base Meshes (CC0).
https://www.blender.org/download/demo-files/  (human-base-meshes-bundle)
Run: blender -b --factory-startup --disable-autoexec <bundle.blend> -P human.py
Writes human.mesh.json: skin, clothes and shoes in tenths of a millimetre, with bones.
"""
import bpy, bmesh, json, math, base64
import numpy as np
from pathlib import Path
from mathutils import Vector, noise
root = Path(__file__).resolve().parent
K = 1.05                      # the base is 1.68 m tall
body = bpy.data.objects['GEO-body_male_realistic']
hand = bpy.data.objects['Hand  - Realistic']
CX = body.location.x
scene = bpy.context.scene
def show(l):
    l.exclude = False; l.hide_viewport = False
    for c in l.children: show(c)
show(bpy.context.view_layer.layer_collection)

def evaluated(o, level):
    for m in o.modifiers:
        if m.type == 'MULTIRES': m.levels = m.render_levels = min(level, m.total_levels)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    me.transform(o.matrix_world)
    return me

base = evaluated(body, 0)
for v in base.vertices: v.co.x -= CX
fine = evaluated(body, 1)
for v in fine.vertices: v.co.x -= CX

# ---------------------------------------------------------------- joints
P = np.array([v.co for v in base.vertices])
def centre(guess, axis, reach=.085, slab=.014):
    g = np.array(guess); a = np.array(axis, float); a /= np.linalg.norm(a)
    d = P - g; near = (abs(d @ a) < slab) & (np.linalg.norm(d, axis=1) < reach)
    q = P[near]; return (q.min(0) + q.max(0)) / 2
arm = (.2, -.06, -.46)
J = {'hips': np.array([0, .012, .90]), 'chest': np.array([0, .02, 1.10]), 'head': np.array([0, .0, 1.455])}
J['armL'] = np.array([.178, .022, 1.335])
J['foreL'] = centre((.312, .005, 1.09), arm); J['handL'] = centre((.378, -.062, .872), arm, .06)
J['thighL'] = np.array([.092, .005, .885]); J['shinL'] = centre((.135, .02, .445), (0, 0, 1), .1); J['footL'] = centre((.172, .06, .085), (0, 0, 1), .07)
tip = {'handL': J['handL'] + (J['handL'] - J['foreL']) * .4, 'footL': J['footL'] + np.array([.03, -.13, -.05]), 'head': np.array([0, 0, 1.68])}
names = ['hips', 'chest', 'head'] + [k + s for s in 'LR' for k in ('arm', 'fore', 'hand', 'thigh', 'shin', 'foot')]
for k in list(J):
    if k.endswith('L'): J[k[:-1] + 'R'] = J[k] * [-1, 1, 1]
for k in list(tip):
    if k.endswith('L'): tip[k[:-1] + 'R'] = tip[k] * [-1, 1, 1]
after = {'hips': 'chest', 'chest': 'head', 'arm': 'fore', 'fore': 'hand', 'thigh': 'shin', 'shin': 'foot'}
def end(k):
    if k in tip: return tip[k]
    return J[after[k]] if k in after else J[after[k[:-1]] + k[-1]]
for k in names: print('JOINT', k, [round(float(v), 3) for v in J[k]])

# ---------------------------------------------------------------- weights
skin = bpy.data.objects.new('Skin', base); scene.collection.objects.link(skin)
arma = bpy.data.objects.new('Rig', bpy.data.armatures.new('Rig')); scene.collection.objects.link(arma)
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = arma; arma.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for k in names:
    b = arma.data.edit_bones.new(k); b.head = J[k]; b.tail = end(k)
bpy.ops.object.mode_set(mode='OBJECT')
skin.select_set(True); bpy.context.view_layer.objects.active = arma
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
order = [skin.vertex_groups[k].index for k in names]
print('WEIGHTED', sum(1 for v in base.vertices if v.groups), len(base.vertices))

parts = {}
def b64(a): return base64.b64encode(a.tobytes()).decode()
def ship(name, slot, me, bone=None):
    me.calc_loop_triangles()
    co = np.array([v.co for v in me.vertices]); tri = np.array([t.vertices for t in me.loop_triangles])
    xyz = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1) * 10000 * K
    w = np.zeros((len(co), 3), np.uint8)
    if bone is not None: w[:, 0] = names.index(bone)
    else:
        for i, v in enumerate(me.vertices):
            g = sorted(((x.weight, order.index(x.group)) for x in v.groups if x.group in order), reverse=True)[:2]
            if not g: g = [(1, 1)]
            if len(g) < 2: g.append((0, g[0][1]))
            w[i] = [g[0][1], g[1][1], round(255 * g[1][0] / (g[0][0] + g[1][0]))]
    parts[name] = [slot, b64(np.round(xyz).astype('<i2')), b64(tri.astype('<u2')), b64(w)]
    assert len(co) < 65536
    print('PART', name, slot, len(co), len(tri))

# ---------------------------------------------------------------- cutting and tailoring
def piece(me=base):
    bm = bmesh.new(); bm.from_mesh(me); return bm
def cut(bm, co, no, where=lambda c: True):
    """Slice along a plane and drop what lies on the side the normal points to."""
    co, no = Vector(co), Vector(no).normalized()
    near = [f for f in bm.faces if where(f.calc_center_median())]
    es = {e for f in near for e in f.edges}; vs = {v for f in near for v in f.verts}
    bmesh.ops.bisect_plane(bm, geom=near + list(es) + list(vs), plane_co=co, plane_no=no, dist=.0002)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if where(f.calc_center_median()) and (f.calc_center_median() - co).dot(no) > 0], context='FACES')
def to_object(bm, name):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    for k in [g.name for g in skin.vertex_groups]: o.vertex_groups.new(name=k)
    return o
def arrays(me):
    co = np.array([v.co for v in me.vertices]); e = np.array([x.vertices for x in me.edges])
    count = {}
    for p in me.polygons:
        for k in p.edge_keys: count[k] = count.get(k, 0) + 1
    rim = np.zeros(len(co), bool)
    for (a, b), n in count.items():
        if n == 1: rim[a] = rim[b] = True
    return co, e, rim
def relax(me, rounds, keep=None):
    co, e, rim = arrays(me); both = rim[e[:, 0]] & rim[e[:, 1]]
    # Edges round an opening only follow the opening.
    use = [(e[both], rim), (e, ~rim)]
    for _ in range(rounds):
        new = co.copy()
        for ee, who in use:
            s = np.zeros_like(co); n = np.zeros(len(co))
            for a, b in ((0, 1), (1, 0)): np.add.at(s, ee[:, a], co[ee[:, b]]); np.add.at(n, ee[:, a], 1)
            ok = who & (n > 0); t = s[ok] / n[ok, None] - co[ok]
            new[ok] += t * (.55 if keep is None else .55 * keep[ok, None])
        co = new
    store(me, co)
def store(me, co):
    me.vertices.foreach_set('co', co.astype(np.float32).ravel()); me.update()
def normals(me): return np.array([v.normal for v in me.vertices])
def subdivide(o):
    m = o.modifiers.new('s', 'SUBSURF'); m.levels = 1
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.clear(); o.data = me; return me
def hem(o, depth=.012, inward=.006):
    """Turn every open edge in, so the cloth has a thickness."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    es = [e for e in bm.edges if e.is_boundary]
    r = bmesh.ops.extrude_edge_only(bm, edges=es)
    for v in [g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)]:
        near = [e.other_vert(v) for e in v.link_edges if e.other_vert(v) not in r['geom']]
        q = near[0] if near else v
        v.co = q.co - q.normal * inward
    bm.to_mesh(o.data); bm.free(); o.data.update()
smooth = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
bell = lambda v, c, s: np.exp(-((v - c) / s) ** 2)
def grain(co, k, seed=0): return np.array([noise.noise(Vector((p[0] * k[0] + seed, p[1] * k[1], p[2] * k[2]))) for p in co])
S, E, W = J['armL'], J['foreL'], J['handL']; L1, L2 = np.linalg.norm(E - S), np.linalg.norm(W - E)
def along(co):
    """0 at the shoulder, 1 at the elbow, 2 at the wrist."""
    q = co * [1, 1, 1]; q = np.stack([abs(q[:, 0]), q[:, 1], q[:, 2]], 1)
    a = (q - S) @ (E - S) / L1 ** 2; b = (q - E) @ (W - E) / L2 ** 2
    return np.where(a < 1, a, 1 + np.maximum(0, b))
isarm = lambda co: smooth(.17, .235, abs(co[:, 0]) + .28 * np.maximum(0, 1.33 - co[:, 2]) * .4)
side = lambda c: abs(c.x) > .245

# Jacket: waist to collar, sleeves to the wrist.
WAIST, NECK = .905, Vector((0, 0, 1.418)); up = Vector((0, -.38, 1))
bm = piece()
cut(bm, (0, 0, WAIST), (0, 0, -1), lambda c: not side(c))
wrist = W + (E - W) * .06
for s in (1, -1): cut(bm, wrist * [s, 1, 1], (W - E) * [s, 1, 1], lambda c: c.x * s > .245)
cut(bm, NECK, up, lambda c: abs(c.x) < .2 and c.z > 1.3)
jacket = to_object(bm, 'Jacket'); me = jacket.data
relax(me, 26)
co, n = arrays(me)[0], normals(me); t = along(co); A = isarm(co)
pad = .021 + .004 * bell(co[:, 2], 1.02, .06) - .009 * bell(co[:, 2], WAIST, .03) * (1 - A)
pad = pad * (1 - A) + A * (.0165 + .004 * bell(t, 1.75, .2) - .008 * smooth(1.82, 1.96, t))
store(me, co + n * pad[:, None]); relax(me, 3)
me = subdivide(jacket)
co, n = arrays(me)[0], normals(me); t = along(co); A = isarm(co)
warp = grain(co, (9, 9, 9)) * 2.4; turn = np.arctan2(co[:, 1] - .01, abs(co[:, 0]) - .3)
arms = (np.sin(t * L1 / .021 * 2 * math.pi * .5 + warp * 2.2 + turn * .8)) * (.0036 * bell(t, 1.03, .17) + .0026 * bell(t, 1.8, .12) + .0008)
body_ = np.sin(co[:, 2] / .026 * math.pi + warp * 2.6 + abs(co[:, 0]) * 26) * (.0024 * bell(co[:, 2], 1.0, .05) + .0007) + grain(co, (16, 16, 7), 5) * .0035
arms += grain(co, (12, 12, 12), 9) * .0022
store(me, co + n * (arms * A + body_ * (1 - A))[:, None]); hem(jacket)

def split(o, cuts):
    """Cut into named pieces: (name, slot, test on the face centre) after slicing the planes."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    for co, no, where in cuts['planes']:
        near = [f for f in bm.faces if where(f.calc_center_median())]
        geom = near + list({e for f in near for e in f.edges}) + list({v for f in near for v in f.verts})
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=Vector(co), plane_no=Vector(no).normalized(), dist=.0002)
    src = bpy.data.meshes.new('t'); bm.to_mesh(src); bm.free()
    centres = np.array([p.center for p in src.polygons])
    limb = [i for i, k in enumerate(order) if names[i][:3] in ('arm', 'for', 'han')]; limb = {order[i] for i in limb}
    pull = np.array([sum(g.weight for g in v.groups if g.group in limb) / max(1e-6, sum(g.weight for g in v.groups)) for v in src.vertices])
    owner = cuts['who'](centres, np.array([pull[list(p.vertices)].mean() for p in src.polygons]))
    for name, slot in cuts['names']:
        bm = bmesh.new(); bm.from_mesh(src); bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[i] for i in range(len(bm.faces)) if owner[i] != name], context='FACES')
        out = bpy.data.meshes.new(name); bm.to_mesh(out); bm.free(); ship(name, slot, out)
at = lambda f: S + (E - S) * f
planes = [((0, 0, WAIST + .038), (0, 0, 1), lambda c: not side(c))]
for s in (1, -1):
    m = np.array([s, 1, 1])
    for f in (.50, .56, .60, .76): planes.append((at(f) * m, (E - S) * m, lambda c, s=s: c.x * s > .17))
    planes.append(((W + (E - W) * .24) * m, (W - E) * m, lambda c, s=s: c.x * s > .245))
    planes.append(((.192 * s, 0, 1.33), (s, 0, .42), lambda c, s=s: c.x * s > .1 and c.z > 1.17))
def who(c, pull):
    t = along(c); out = np.full(len(c), 'jacket', object)
    sleeve = ((abs(c[:, 0]) - .192) + .42 * (c[:, 2] - 1.33) > 0) & (abs(c[:, 0]) > .15) | (abs(c[:, 0]) > .235)
    sleeve = np.where(t > .4, (pull > .5) & (abs(c[:, 0]) > .16), sleeve)
    out[(c[:, 2] < WAIST + .038) & ~sleeve] = 'waist'
    out[sleeve] = 'sleeves'
    out[sleeve & (t > .50) & (t < .56)] = 'underband'; out[sleeve & (t > .60) & (t < .76)] = 'band'
    out[sleeve & (((c * [1, 1, 1])[:, 0] * 0 + t) > 1.76)] = 'cuffs'
    return out
split(jacket, {'planes': planes, 'who': who, 'names': [('jacket', 'coat'), ('waist', 'hem'), ('sleeves', 'arm'), ('underband', 'trim'), ('band', 'stripe'), ('cuffs', 'hem')]})

# Collar that follows the neck opening.
co, e, rim = arrays(jacket.data)
bm = piece(); cut(bm, NECK, up, lambda c: abs(c.x) < .2 and c.z > 1.3); cut(bm, (0, 0, 1.3), (0, 0, -1));
bm.verts.ensure_lookup_table()
ring = [v.co.copy() for v in bm.verts if abs((v.co - NECK).dot(up.normalized())) < .0006]; bm.free()
mid = Vector((0, sum(v.y for v in ring) / len(ring), 0))
def neckline(a):
    d = Vector((math.sin(a), -math.cos(a), 0)); best = 0
    for v in ring:
        q = Vector((v.x, v.y - mid.y, 0))
        if q.length and q.normalized().dot(d) > .985: best = max(best, q.length)
    return best
N = 72; rad = np.array([neckline(2 * math.pi * i / N) for i in range(N)])
for i in range(N):
    if not rad[i]: rad[i] = max(rad[i - 1], rad[(i + 1) % N])
for _ in range(40): rad = (np.roll(rad, 1) + 2 * rad + np.roll(rad, -1)) / 4
# The neck itself, at the height the collar reaches.
q = P[(abs(P[:, 2] - 1.432) < .01) & (abs(P[:, 0]) < .1)]; NY = (q[:, 1].min() + q[:, 1].max()) / 2
neck = np.array([max([np.dot((v[0], v[1] - NY), (math.sin(2 * math.pi * i / N), -math.cos(2 * math.pi * i / N))) for v in q]) for i in range(N)])
neck = np.minimum(neck, .07)
print('NECK', NY, neck.min(), neck.max(), 'RAD', rad.min(), rad.max(), mid.y)
def rings(name, slot, rows, bone='chest', gap=0):
    """rows: (outward, upward) for a band round the neck, functions of the angle allowed."""
    vs, fs = [], []
    for out, high in rows:
        for i in range(N):
            a = 2 * math.pi * i / N; o = out(a) if callable(out) else out; h = high(a) if callable(high) else high
            k = float(smooth(.0, .036, h)) if name != 'hood' else float(smooth(.0, .05, h)) * .6
            r = (rad[i] + o) * (1 - k) + (neck[i] + .006 + o) * k; cy = mid.y * (1 - k) + NY * k
            x, y = r * math.sin(a), cy - r * math.cos(a)
            vs.append((x, y, NECK.z + .38 * (mid.y - rad[i] * math.cos(a)) * (1 - .45 * k) + h))
    for j in range(len(rows) - 1):
        for i in range(N):
            if gap and min(i, N - i) < gap: continue
            fs.append((j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i))
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(me); bm.free()
    ship(name, slot, me, bone)
rings('collar', 'trim', [(.012, -.03), (.0135, -.008), (.0105, .012), (.0065, .03), (.004, .038), (.0, .0385), (-.003, .034), (-.0025, .01), (-.002, -.02)])
back = lambda a: .5 - .5 * math.cos(a)
rings('hood', 'coat', [(.006, -.03), (lambda a: .02 + .016 * back(a), -.026), (lambda a: .032 + .05 * back(a) ** 2, lambda a: -.012 - .035 * back(a) ** 3), (lambda a: .03 + .062 * back(a) ** 2, lambda a: .014 - .03 * back(a) ** 3), (lambda a: .018 + .042 * back(a) ** 2, lambda a: .036 + .014 * back(a)), (lambda a: .006 + .016 * back(a), lambda a: .043 + .02 * back(a)), (lambda a: -.003 + .006 * back(a), lambda a: .036 + .012 * back(a)), (-.004, .0), (-.004, -.025)])
rings('lapel', 'coat', [(.013, -.028), (.017, -.004), (.012, .022), (.007, .034), (.01, .036), (.019, .018), (.03, -.004), (.034, -.012), (.03, -.0145), (.02, -.006)], gap=5)

# Trousers.
bm = piece()
cut(bm, (0, 0, .985), (0, 0, 1)); cut(bm, (0, 0, .088), (0, 0, -1))
bmesh.ops.delete(bm, geom=[f for f in bm.faces if side(f.calc_center_median())], context='FACES')
jeans = to_object(bm, 'Trousers'); me = jeans.data
relax(me, 22)
co, n = arrays(me)[0], normals(me); z = co[:, 2]
pad = .0125 + .004 * bell(z, .62, .2) + .013 * smooth(.48, .3, z) + .006 * smooth(.25, .1, z) - .0105 * smooth(.86, .93, z) + .004 * smooth(.5, .7, z)
store(me, co + n * pad[:, None]); relax(me, 3); me = subdivide(jeans)
co, n = arrays(me)[0], normals(me); z = co[:, 2]
warp = grain(co, (8, 8, 8), 3) * 2.6; behind = smooth(-.02, .06, co[:, 1])
f = np.sin(z / .03 * math.pi + warp * 2.4 + abs(co[:, 0]) * 20) * (.0036 * bell(z, .45, .055) * (.4 + .8 * behind) + .0042 * bell(z, .13, .045) + .002 * bell(z, .8, .05) * smooth(.12, .02, abs(co[:, 0])) + .0006)
f += grain(co, (14, 14, 5), 12) * .0035
store(me, co + n * f[:, None]); hem(jeans); ship('trousers', 'denim', jeans.data)

# ---------------------------------------------------------------- skin
def thinner(me, ratio, name):
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; m.use_symmetry = True; m.symmetry_axis = 'X'
    bpy.context.view_layer.update()
    return bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
bm = piece(fine); cut(bm, NECK - up.normalized() * .03, -up)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.calc_center_median().x) > .13 or f.calc_center_median().z < 1.33], context='FACES')
# Keep only the largest connected piece.
me = bpy.data.meshes.new('head'); bm.to_mesh(me); bm.free(); print('HEAD RAW', len(me.vertices))
ship('head', 'skin', thinner(me, min(1, 9500 / len(me.vertices)), 'headthin'), 'head')
for s, tag in ((1, 'L'), (-1, 'R')):
    eye = bpy.data.objects['GEO-body_male_realistic.eye.' + ('L' if s > 0 else 'R')]
    b = [eye.matrix_world @ Vector(c) for c in eye.bound_box]; c = sum(b, Vector()) / 8
    print('EYE', tag, [round((v - (CX if i == 0 else 0)) * 1000 * K, 2) for i, v in enumerate(c)], round((max(v.x for v in b) - min(v.x for v in b)) * 500 * K, 2))
    bm = piece(); cut(bm, (W + (E - W) * .16) * [s, 1, 1], (E - W) * [s, 1, 1], lambda c: c.x * s > .245)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().x * s < .28 or f.calc_center_median().z > 1], context='FACES')
    bm.normal_update()
    for v in bm.verts: v.co += v.normal * .0012
    me = bpy.data.meshes.new('h'); bm.to_mesh(me); bm.free(); ship('hand' + tag, 'glove', me, 'hand' + tag)
    bm = piece(); cut(bm, (0, 0, .15), (0, 0, 1)); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().x * s < 0], context='FACES')
    me = bpy.data.meshes.new('f'); bm.to_mesh(me); bm.free(); foot = np.array([v.co for v in me.vertices]); ship('foot' + tag, 'bare', me, 'foot' + tag)
    # Shoes keep the profiles of the first driver, fitted round this foot.
    low = foot[foot[:, 2] < .05]; heel, toe = low[low[:, 1].argmax()], low[low[:, 1].argmin()]
    d = (toe - heel)[:2]; size = np.linalg.norm(d); d = d / size; mid2 = (heel + toe)[:2] / 2; k = (size + .028) / .296
    def shoe(name, slot, rows, n, power):
        vs, fs = [], []
        for y, w, l, z, *_ in rows:
            for i in range(n):
                a = 2 * math.pi * i / n; q = lambda f: math.copysign(abs(f) ** power, f)
                # Narrow waist, wide ball of the foot.
                fwd = z + l * q(math.cos(a)) - 47; bend = 1 + .10 * math.sin((fwd + 30) / 100) if y < 75 else 1
                acr = w * q(math.sin(a)) * bend * .92
                p = mid2 + d * fwd * .001 * k + np.array([-d[1], d[0]]) * acr * .001 * k
                vs.append((p[0], p[1], y * .001 * k))
        fs += [tuple(range(n)), tuple(range(len(vs) - n, len(vs)))]
        for j in range(len(rows) - 1):
            for i in range(n): a, b = j * n + i, j * n + (i + 1) % n; fs.append((a, b, b + n, a + n))
        me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs)
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); ship(name + tag, slot, subdivide(o), 'foot' + tag)
    shoe('sole', 'sole', [(1, 50, 118, 47), (4, 66, 144, 47), (20, 69, 147, 47), (30, 68, 145, 47), (36, 63, 139, 47)], 24, .8)
    shoe('runner', 'shoe', [(24, 62, 136, 47), (34, 67, 143, 47), (50, 66, 140, 45), (64, 63, 131, 38), (76, 57, 112, 20), (92, 52, 88, -4), (108, 49, 72, -20), (124, 50, 64, -30), (127, 47, 61, -30), (112, 42, 56, -26)], 24, .84)
    shoe('boot', 'boot', [(60, 60, 122, 30), (80, 57, 108, 14), (100, 55, 86, -8), (125, 54, 70, -24), (160, 55, 66, -28), (196, 58, 67, -26), (210, 58, 67, -26), (212, 54, 63, -26), (196, 52, 60, -26)], 22, .9)

# ---------------------------------------------------------------- hand closed round a wheel rim
me = evaluated(hand, 0)
bm = bmesh.new(); bm.from_mesh(me)
layer = bm.faces.layers.int['.sculpt_face_set']
sets = {}
for f in bm.faces: sets.setdefault(f[layer], []).append(f)
info = {k: (len(v), np.mean([f.calc_center_median() for f in v], axis=0)) for k, v in sets.items()}
palm = max(info, key=lambda k: info[k][0])
links = {}
for ed in bm.edges:
    if len(ed.link_faces) == 2:
        a, b = (f[layer] for f in ed.link_faces)
        if a != b: links.setdefault((min(a, b), max(a, b)), set()).update(ed.verts)
chains = []
for (a, b), _ in links.items():
    if palm in (a, b):
        k = b if a == palm else a; chain = [k]; seen = {palm, k}
        while len(chain) < 3:
            nxt = [q for p in links for q in p if chain[-1] in p and q not in seen]
            nxt = [q for q in nxt if info[q][0] > 0]
            if not nxt: break
            nxt.sort(key=lambda q: -len(links[(min(q, chain[-1]), max(q, chain[-1]))])); chain.append(nxt[0]); seen.add(nxt[0])
        chains.append(chain)
print('PALM', palm, info[palm][0], 'CHAINS', [(c, [round(float(x), 3) for x in info[c[0]][1]]) for c in chains])
co = np.array([v.co for v in bm.verts]); bm.verts.index_update()
thumb = max(chains, key=lambda c: info[c[0]][1][0] + info[c[0]][1][2]); fingers = [c for c in chains if c is not thumb]
groups = [palm] + [k for c in chains for k in c]
weight = np.zeros((len(co), len(groups)))
for f in bm.faces:
    for v in f.verts: weight[v.index, groups.index(f[layer]) if f[layer] in groups else 0] += 1
weight /= weight.sum(1, keepdims=True)
E2 = np.array([[v.index for v in ed.verts] for ed in bm.edges])
for _ in range(3):
    s = weight.copy(); c = np.ones(len(co))
    for a, b in ((0, 1), (1, 0)): np.add.at(s, E2[:, a], weight[E2[:, b]]); np.add.at(c, E2[:, a], 1)
    weight = s / c[:, None]
def spin(axis, angle):
    x, y, z = np.array(axis) / np.linalg.norm(axis); c, s = math.cos(angle), math.sin(angle); t = 1 - c
    return np.array([[t*x*x+c, t*x*y-s*z, t*x*z+s*y], [t*x*y+s*z, t*y*y+c, t*y*z-s*x], [t*x*z-s*y, t*y*z+s*x, t*z*z+c]])
def closed(bends, tbends):
    move = [(np.eye(3), np.zeros(3))] + [None] * (len(groups) - 1)
    for chain in chains:
        R, T = np.eye(3), np.zeros(3); prev = palm
        for j, k in enumerate(chain):
            joint = np.mean([v.co for v in links[(min(prev, k), max(prev, k))]], axis=0)
            if chain is thumb: axis, ang = tbends[min(j, len(tbends) - 1)]
            else:
                # Fingers hang down (-Z) with the palm towards +Y: close towards the palm.
                axis, ang = (1, 0, 0), bends[min(j, len(bends) - 1)]
                if j == 0:
                    x = joint[0]; lean = (co[:, 0].mean() - x) * 3.2
                    R = R @ spin((0, 1, 0), lean)
                    T = joint - R @ joint
            Q = spin(axis, math.radians(ang)); R2 = R @ Q; T2 = R @ (joint - Q @ joint) + T
            R, T = R2, T2; move[groups.index(k)] = (R, T); prev = k
    out = np.zeros_like(co)
    for i, (R, T) in enumerate(move): out += weight[:, i:i + 1] * (co @ R.T + T)
    return out
grip = closed([50, 68, 44], [((.25, .55, 1), -38), ((.2, 1, .2), 22), ((.2, 1, .2), 30)])
knuckle = np.mean([np.mean([v.co for v in links[(min(palm, c[0]), max(palm, c[0]))]], axis=0) for c in fingers], axis=0)
wr = np.array([knuckle[0], knuckle[1], knuckle[2] + .105])
print('KNUCKLE', knuckle, 'HANDBOX', co.min(0), co.max(0))
o = knuckle + np.array([0, .029, -.001])      # the rim passes here, along X
store(me, grip); bm.free()
bm = bmesh.new(); bm.from_mesh(me); cut(bm, (0, 0, wr[2] + .03), (0, 0, 1)); bm.normal_update()
for v in bm.verts: v.co = (v.co + v.normal * .0012 - Vector(o)) / K
g = bpy.data.meshes.new('grip'); bm.to_mesh(g); bm.free()
gripo = bpy.data.objects.new('grip', g); scene.collection.objects.link(gripo)
ship('grip', 'glove', subdivide(gripo), 'handR')
joints = {k: [round(float(v), 2) for v in (J[k][0] * 1000 * K, J[k][2] * 1000 * K, -J[k][1] * 1000 * K)] for k in names}
wrist_ = (wr - o) * 1000; joints['grip'] = [round(float(v), 2) for v in (wrist_[0], wrist_[2], -wrist_[1])]
(root / 'human.mesh.json').write_text(json.dumps({'bones': names, 'joints': joints, 'parts': parts}, separators=(',', ':')))
print('TOTAL', sum(len(base64.b64decode(p[2])) // 6 for p in parts.values()), 'triangles', (root / 'human.mesh.json').stat().st_size // 1024, 'KB')
