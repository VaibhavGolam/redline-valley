"""V25 nature kit. Renders a leaf atlas in Cycles, then builds card trees, shrubs,
grass and rocks which share it. Run: blender -b -P nature.py"""
import bpy, math, random, json, pathlib, base64
import numpy as np
from mathutils import Vector, Matrix, noise

out = pathlib.Path(__file__).parent
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(25)
R = random.random
TAU = math.tau
scene = bpy.context.scene

# ---------------------------------------------------------------- leaf atlas
def leafmat(name, color, rough=.6):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    return m

def add_mesh(name, verts, faces, mats, idx):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    for m in mats:
        me.materials.append(m)
    me.polygons.foreach_set('material_index', idx)
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob

greens = [leafmat('g%d' % i, c) for i, c in enumerate([(.13, .27, .045), (.19, .36, .06), (.27, .44, .085), (.36, .50, .12)])]
needles = [leafmat('n%d' % i, c) for i, c in enumerate([(.045, .16, .07), (.07, .22, .095), (.11, .29, .12), (.16, .36, .15)])]
straw = [leafmat('s%d' % i, c) for i, c in enumerate([(.14, .28, .05), (.24, .40, .08), (.36, .50, .13), (.48, .54, .2)])]
wood = [leafmat('w%d' % i, c, .95) for i, c in enumerate([(.10, .06, .035), (.17, .11, .066), (.23, .155, .10), (.29, .205, .14)])]

class Sheet:
    def __init__(self, mats):
        self.v, self.f, self.i, self.mats = [], [], [], mats
    def leaf(self, x, y, ang, length, width, z, m, fold=.25):
        d = Vector((math.cos(ang), math.sin(ang), 0)); s = Vector((-d.y, d.x, 0))
        o = Vector((x, y, z)); n = len(self.v)
        prof = [(0, .03), (.22, .8), (.5, 1), (.78, .62), (1, .02)]
        for t, w in prof:
            c = o + d * length * t + Vector((0, 0, .06 * math.sin(t * math.pi)))
            self.v += [c - s * width * w * .5 + Vector((0, 0, fold * width * w * .5)), c, c + s * width * w * .5 + Vector((0, 0, fold * width * w * .5))]
        for k in range(4):
            a = n + k * 3
            self.f += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
            self.i += [m, min(m + (R() < .3), 3)]
    def stick(self, x, y, X, Y, r, r2, z, m):
        d = Vector((X - x, Y - y, 0)).normalized(); s = Vector((-d.y, d.x, 0)); n = len(self.v)
        a, b = Vector((x, y, z)), Vector((X, Y, z))
        self.v += [a - s * r, a + Vector((0, 0, r)), a + s * r, b - s * r2, b + Vector((0, 0, r2)), b + s * r2]
        self.f += [(n, n + 1, n + 4, n + 3), (n + 1, n + 2, n + 5, n + 4)]; self.i += [m, m]
    def done(self, name):
        return add_mesh(name, self.v, self.f, self.mats, self.i)

# Every tile is a unit square. The sheet is 4 x 4 units, tiles span 2 or 1.
def broad(cx, cy):
    s = Sheet(greens + wood)
    tips = []
    for k in range(9):
        a = k * 2.4 + .3; r = .62 * math.sqrt((k + .6) / 9)
        x, y = cx + r * math.cos(a), cy + r * math.sin(a)
        s.stick(cx, cy, x, y, .02, .008, -.25, 4); tips.append((x, y))
    for k in range(430):
        x, y = tips[k % 9]; a = R() * TAU; d = .33 * R() ** .5
        u, v = x + d * math.cos(a), y + d * math.sin(a)
        if math.hypot(u - cx, v - cy) > .84: continue
        z = k / 430 * .45 - .2
        s.leaf(u, v, a + (R() - .5) * 1.5, .13 + R() * .075, .06 + R() * .035, z, min(3, int(z * 4 + 1 + R() * 1.7)))
    s.done('broad')
def bough(cx, cy):
    s = Sheet(needles + wood)
    s.stick(cx, cy - .97, cx, cy + .9, .022, .006, 0, 5)
    for k in range(27):
        t = k / 27; y = cy - .9 + t * 1.72
        w = .83 * (1 - t) ** .75 * (.55 + .45 * min(1, t * 5)) + .06
        for side in (-1, 1):
            X, Y = cx + side * w * (.86 + R() * .2), y + w * .52
            z = -.05 + R() * .1
            s.stick(cx, y, X, Y, .010, .004, z, 5)
            n = int(11 + w * 34)
            for j in range(n):
                q = (j + .6) / n; px, py = cx + (X - cx) * q, y + (Y - y) * q
                base = math.atan2(Y - y, X - cx)
                for sd in (-1, 1):
                    s.leaf(px, py, base + sd * (.55 + R() * .45), .085 + R() * .05, .017, z + .02 + R() * .05, min(3, int(R() * 2.6 + q * 1.5)))
    s.done('bough')
def frond(cx, cy):
    s = Sheet(straw + wood)
    s.stick(cx, cy - .98, cx, cy + .93, .026, .006, .05, 2)
    for k in range(62):
        t = k / 62; y = cy - .82 + t * 1.76
        l = (.80 * math.sin(math.pi * min(1, t * .93 + .10)) ** .6 + .05)
        for side in (-1, 1):
            a = math.pi / 2 - side * (1.12 - .62 * t + (R() - .5) * .12)
            s.leaf(cx, y, a, l * (.9 + R() * .15), .046, R() * .1, min(3, int(R() * 3.2)), .5)
    s.done('frond')
def grass(cx, cy):
    s = Sheet(straw)
    for k in range(58):
        x = cx + (R() - .5) * .62; lean = (x - cx) * 1.25 + (R() - .5) * .5; l = .5 + R() * .43
        s.leaf(x, cy - .49, math.pi / 2 - lean, l * (1 - abs(x - cx) * .5), .024 + R() * .018, k * .004, min(3, int(R() * 3.6)))
    s.done('grass')
def fern(cx, cy):
    s = Sheet(greens)
    for k in range(9):
        a0 = math.pi / 2 + (k - 4) * .29; l = .86 - abs(k - 4) * .055; z = R() * .2
        for j in range(1, 24):
            t = j / 24; bend = a0 + (k - 4) * .10 * t
            x, y = cx + math.cos(bend) * l * t, cy - .47 + math.sin(bend) * l * t
            w = .15 * math.sin(math.pi * (t * .87 + .12))
            for sd in (-1, 1): s.leaf(x, y, bend + sd * 1.05, w, .036, z + t * .1, min(3, int(t * 2.4 + R() * 1.3)))
    s.done('fern')
def bark(cx, cy):
    s = Sheet(wood)
    s.v += [Vector((cx - .52, cy - .52, -.4)), Vector((cx + .52, cy - .52, -.4)), Vector((cx + .52, cy + .52, -.4)), Vector((cx - .52, cy + .52, -.4))]
    s.f.append((0, 1, 2, 3)); s.i.append(1)
    for k in range(230):
        x, y = cx + (R() - .5) * 1.02, cy - .55 + R() * 1.1; l = .1 + R() * .25
        s.leaf(x, y, math.pi / 2 + (R() - .5) * .14, l, .03 + R() * .035, -.3 + R() * .1, int(R() * 4), -.5)
    s.done('bark')
def blossom(cx, cy):
    s = Sheet(greens)
    for k in range(60):
        a = R() * TAU; d = .3 * R() ** .5
        s.leaf(cx + d * math.cos(a), cy + d * math.sin(a), a, .12, .06, 0, int(R() * 4))
    s.done('blossom')

broad(1, 3); bough(3, 3); frond(1, 1)
grass(2.5, 1.5); fern(3.5, 1.5); bark(2.5, .5); blossom(3.5, .5)

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam)
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 4; cam.location = (2, 2, 6); scene.camera = cam
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); scene.collection.objects.link(sun)
sun.data.energy = 2.6; sun.data.angle = .3; sun.rotation_euler = (-.55, .35, 0)
world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (.85, .93, 1, 1)
world.node_tree.nodes['Background'].inputs[1].default_value = .85
scene.render.engine = 'CYCLES'; scene.cycles.samples = 40; scene.cycles.use_denoising = False
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = 1024
scene.view_settings.view_transform = 'Standard'
scene.render.image_settings.file_format = 'PNG'; scene.render.image_settings.color_mode = 'RGBA'
scene.render.filepath = str(out / 'nature-atlas.png')
bpy.ops.render.render(write_still=True)

# Bleed leaf colour into the transparent area so mipmaps have no dark fringe.
img = bpy.data.images.load(str(out / 'nature-atlas.png')); img.alpha_mode = 'CHANNEL_PACKED'
n = 1024
px = np.array(img.pixels[:], dtype=np.float32).reshape(n, n, 4)
a = px[..., 3:4]; col = np.where(a > .02, px[..., :3], 0)
levels = [(col * a, a)]
while levels[-1][0].shape[0] > 4:
    c, w = levels[-1]; m = c.shape[0] // 2
    levels.append((c.reshape(m, 2, m, 2, 3).mean((1, 3)), w.reshape(m, 2, m, 2, 1).mean((1, 3))))
fill = levels[-1][0] / np.maximum(levels[-1][1], 1e-4)
for c, w in reversed(levels[:-1]):
    up = fill.repeat(2, 0).repeat(2, 1); fill = np.where(w > .004, c / np.maximum(w, 1e-4), up)
px[..., :3] = np.clip(np.where(a > .5, px[..., :3], fill), 0, 1)
img.pixels.foreach_set(px.ravel()); img.filepath_raw = str(out / 'nature-atlas.png'); img.file_format = 'PNG'; img.save()

# ---------------------------------------------------------------- meshes
# Game space: x, y up, z. UV rectangles inside the atlas, v up.
UV = dict(broad=(0, .5, .5, 1), bough=(.5, .5, 1, 1), frond=(0, 0, .5, .5), grass=(.505, .255, .715, .5), fern=(.75, .25, 1, .5), bark=(.51, .01, .74, .24), blossom=(.75, 0, 1, .25))
assets = {}
class Build:
    def __init__(self): self.p, self.n, self.u, self.c, self.i = [], [], [], [], []
    def vert(self, p, n, u, c):
        self.p += [round(k, 3) for k in p]; self.n += [round(k, 2) for k in Vector(n).normalized()]
        self.u += [round(k, 4) for k in u]; self.c.append(round(max(0, min(1, c)), 2)); return len(self.c) - 1
    def quad(self, pts, normals, tile, shade):
        a, b, c, d = UV[tile]; e = .004
        k = [self.vert(p, m, t, s) for p, m, t, s in zip(pts, normals, [(a + e, b + e), (c - e, b + e), (c - e, d - e), (a + e, d - e)], shade)]
        self.i += [k[0], k[1], k[2], k[0], k[2], k[3]]
    def tube(self, path, radii, sides=6):
        a, b, c, d = UV['bark']; rows = []
        for j, (p, r) in enumerate(zip(path, radii)):
            q = Vector(path[min(j + 1, len(path) - 1)]) - Vector(path[max(0, j - 1)]); q.normalize()
            s = q.cross(Vector((0, 0, 1) if abs(q.z) < .9 else (1, 0, 0))).normalized(); t = q.cross(s); row = []
            for k in range(sides + 1):
                g = k / sides * TAU; m = s * math.cos(g) + t * math.sin(g)
                row.append(self.vert(Vector(p) + m * r, m, (a + (c - a) * k / sides, b + (d - b) * (j % 2)), .62 + .3 * min(1, j / 2)))
            rows.append(row)
        for r0, r1 in zip(rows, rows[1:]):
            for k in range(sides): self.i += [r0[k], r0[k + 1], r1[k + 1], r0[k], r1[k + 1], r1[k]]
    def done(self, name):
        assets[name] = dict(p=self.p, n=self.n, u=self.u, c=self.c, i=self.i); print(name, len(self.i) // 3, 'tris')

def canopy(b, centre, radii, count, size, low=.42, seed=0):
    rnd = random.Random(seed); C = Vector(centre)
    for k in range(count):
        y = 1 - 2 * (k + .5) / count; r = math.sqrt(1 - y * y); g = k * 2.39996 + seed
        depth = .62 + .38 * rnd.random() ** .5
        d = Vector((r * math.cos(g), y, r * math.sin(g)))
        lump = 1 + .16 * math.sin(d.x * 5 + seed) * math.cos(d.z * 4 + d.y * 3)
        o = C + Vector((d.x * radii[0], d.y * radii[1], d.z * radii[2])) * depth * lump
        face = (d + Vector((rnd.random() - .5, rnd.random() - .5, rnd.random() - .5)) * 1.1).normalized()
        s = face.cross(Vector((0, 1, 0)))
        s = s.normalized() if s.length > .1 else Vector((1, 0, 0)); t = s.cross(face)
        spin = rnd.random() * TAU; s, t = s * math.cos(spin) + t * math.sin(spin), t * math.cos(spin) - s * math.sin(spin)
        h = size * (.8 + .45 * rnd.random()) * .5
        pts = [o - s * h - t * h, o + s * h - t * h, o + s * h + t * h, o - s * h + t * h]
        nor = [((p - C) * .8 + Vector((0, .5, 0)) + d) for p in pts]
        shade = []
        for p in pts:
            q = (p - C); e = min(1, math.sqrt((q.x / radii[0]) ** 2 + (q.y / radii[1]) ** 2 + (q.z / radii[2]) ** 2))
            shade.append((low + (1 - low) * (.35 + .65 * (.5 + .5 * q.y / radii[1]))) * (.62 + .38 * e))
        b.quad(pts, nor, 'broad', shade)

def leafy(name, height, centre, radii, cards, size, seed, trunk=.24, limbs=5):
    b = Build(); rnd = random.Random(seed); c = Vector(centre)
    if limbs:
        lean = Vector((rnd.random() - .5, 0, rnd.random() - .5)) * .7
        path = [Vector((0, -.35, 0)), Vector((0, .5, 0)), Vector((0, c.y * .45, 0)) + lean * .5, Vector((c.x, c.y * .85, c.z)) + lean * .3]
        b.tube(path, [trunk * 1.5, trunk, trunk * .82, trunk * .45], 7)
        for k in range(limbs):
            g = k * TAU / limbs + rnd.random(); q = path[2]
            b.tube([q, q.lerp(c, .5) + Vector((math.cos(g) * radii[0] * .4, 0, math.sin(g) * radii[2] * .4)), c + Vector((math.cos(g) * radii[0] * .7, radii[1] * .1, math.sin(g) * radii[2] * .7))], [trunk * .5, trunk * .33, trunk * .12], 4)
    else: b.tube([Vector((0, -.3, 0)), Vector((c.x, c.y, c.z))], [trunk * 1.2, trunk * .7], 4)
    canopy(b, centre, radii, cards, size, seed=seed)
    b.done(name)
leafy('oak', 10, (0, 6.5, 0), (3.5, 2.95, 3.5), 96, 2.7, 3)
leafy('oakFar', 10, (0, 6.5, 0), (3.1, 2.6, 3.1), 17, 4.7, 3, .3, 0)
leafy('poplar', 10, (0, 6.2, 0), (2.15, 3.5, 2.15), 84, 2.1, 8, .17, 4)
leafy('poplarFar', 10, (0, 6.2, 0), (1.9, 3.1, 1.9), 15, 3.7, 8, .22, 0)
leafy('acacia', 10, (0, 7.3, 0), (4.4, 1.35, 4.4), 72, 2.5, 12, .2, 6)
leafy('acaciaFar', 10, (0, 7.3, 0), (3.9, 1.2, 3.9), 14, 4.1, 12, .26, 0)

def conifer(name, tiers, boughs, scale=1, droop=.42, sides=6):
    b = Build(); rnd = random.Random(5)
    b.tube([Vector((0, -.2, 0)), Vector((0, 4, 0)), Vector((0, 11, 0))], [.27, .19, .03], sides)
    for i in range(tiers):
        t = i / (tiers - 1); y = 1.75 + 9.2 * t ** .93; l = (2.75 * (1 - t) ** .82 + .42) * scale
        for k in range(boughs if t < .8 else max(4, boughs - 2)):
            g = k * TAU / boughs + i * 1.13 + rnd.random() * .3; e = Vector((math.cos(g), 0, math.sin(g))); s = Vector((-e.z, 0, e.x))
            dr = droop * (1.15 - .9 * t) + (rnd.random() - .5) * .14; L = l * (.88 + rnd.random() * .24)
            tip = Vector((0, y, 0)) + e * L * math.cos(dr) - Vector((0, 1, 0)) * L * math.sin(dr); root = Vector((0, y, 0)); w = L * .52
            for sd in (-1, 1):
                a, bb, c, d = UV['bough']; mid = (a + c) / 2; x = a + .004 if sd < 0 else c - .004
                side = s * sd * w - Vector((0, w * .42, 0)); up = e * .55 + Vector((0, 1, 0)) + s * sd * .45
                q = [b.vert(root, up, (mid, bb + .004), .34), b.vert(root + side, up, (x, bb + .004), .42), b.vert(tip + side, up, (x, d - .004), .84 + .1 * t), b.vert(tip, up, (mid, d - .004), 1)]
                b.i += [q[0], q[1], q[2], q[0], q[2], q[3]]
    for k in range(2):
        g = k * math.pi / 2; e = Vector((math.cos(g), 0, math.sin(g))) * .62
        b.quad([Vector((0, 10, 0)) - e, Vector((0, 10, 0)) + e, Vector((0, 11.9, 0)) + e, Vector((0, 11.9, 0)) - e], [(0, 1, .3)] * 4, 'bough', [.7, .7, 1, 1])
    b.done(name)
conifer('cedar', 17, 8, 1.08, .62); conifer('pineTree', 14, 8, 1.2, .5); conifer('cedarFar', 8, 5, 1.3, .7, 3); conifer('pineTreeFar', 7, 5, 1.42, .58, 3)

def palm(name, fronds, segs):
    b = Build(); rnd = random.Random(9); top = Vector((.9, 8, .3))
    path = [Vector((0, -.4, 0)), Vector((.05, 1.6, 0)), Vector((.25, 4, .06)), Vector((.55, 6.2, .18)), top]
    b.tube(path if segs > 2 else [path[0], path[2], top], [.34, .24, .2, .18, .15] if segs > 2 else [.3, .2, .15], 7 if segs > 2 else 4)
    for k in range(fronds):
        g = k * 2.39996; e = Vector((math.cos(g), 0, math.sin(g))); s = Vector((-e.z, 0, e.x)); rise = .95 - 1.25 * (k / fronds) + rnd.random() * .15; L = 3.7 + rnd.random() * .6
        pts = []
        for j in range(segs + 1):
            t = j / segs; pts.append(top + e * L * t * (1 - .12 * t) + Vector((0, 1, 0)) * L * (rise * t - 1.05 * t * t * (.75 + .35 * k / fronds)))
        a, bb, c, d = UV['frond']; mid = (a + c) / 2
        for sd in (-1, 1):
            row = []
            for j, p in enumerate(pts):
                t = j / segs; w = 1.05; off = s * sd * w - Vector((0, .38 * w, 0)); v = bb + .004 + (d - bb - .008) * t; up = Vector((0, 1, 0)) + e * .3 + s * sd * .4
                row.append((b.vert(p, up, (mid, v), .55 + .4 * t), b.vert(p + off, up, (a + .004 if sd < 0 else c - .004, v), .6 + .4 * t)))
            for (m0, o0), (m1, o1) in zip(row, row[1:]): b.i += [m0, o0, o1, m0, o1, m1]
    b.done(name)
palm('palm', 17, 5); palm('palmFar', 9, 2)

# Shrubs replace the old unit crowns, so they stay inside the same .59 radius.
b = Build(); canopy(b, (0, .02, 0), (.44, .42, .44), 22, .52, .4, 4); b.done('shrub')
b = Build(); canopy(b, (0, .02, 0), (.38, .36, .38), 6, .86, .4, 4); b.done('shrubFar')
def tuft(name, tile, count, w, h, spread):
    b = Build()
    for k in range(count):
        g = k * math.pi / count + .2; e = Vector((math.cos(g), 0, math.sin(g))); o = Vector((-e.z, 0, e.x)) * spread * (k % 2 - .5)
        b.quad([o - e * w - Vector((0, .04, 0)), o + e * w - Vector((0, .04, 0)), o + e * w + Vector((0, h, 0)), o - e * w + Vector((0, h, 0))], [(0, 1, 0)] * 4, tile, [.5, .5, 1, 1])
    b.done(name)
tuft('grass', 'grass', 3, .42, .62, .2); tuft('fern', 'fern', 4, .62, .86, .16)

# Weathered boulders: broken facets, a flat base and baked cavity shading.
def rock(name, sub, seed):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=1); ob = bpy.context.object; me = ob.data
    rnd = random.Random(seed)
    cuts = [(Vector((rnd.random() - .5, (rnd.random() - .35), rnd.random() - .5)).normalized(), .5 + rnd.random() * .3) for _ in range(17)]
    P = []
    for v in me.vertices:
        p = Vector((v.co.x, v.co.z, -v.co.y)); p *= 1 + .16 * noise.noise(p * 1.7 + Vector((seed, 0, 0))) + .07 * noise.noise(p * 4.3)
        for d, h in cuts:
            e = p.dot(d) - h
            if e > 0: p -= d * e * .98
        p += p.normalized() * .025 * noise.noise(p * 9); P.append(p)
    far = max(p.length for p in P); P = [p * .56 / far for p in P]; f = [tuple(q.vertices) for q in me.polygons]
    N = [Vector() for _ in P]
    for t in f:
        k = (P[t[1]] - P[t[0]]).cross(P[t[2]] - P[t[0]]);
        for q in t: N[q] += k
    near = [[] for _ in P]
    for e in me.edges: near[e.vertices[0]].append(e.vertices[1]); near[e.vertices[1]].append(e.vertices[0])
    b = Build()
    for t in f:
        k = (P[t[1]] - P[t[0]]).cross(P[t[2]] - P[t[0]]).normalized()
        for q in t:
            nn = N[q].normalized(); cav = sum((P[j] - P[q]).normalized().dot(nn) for j in near[q]) / len(near[q])
            b.i.append(b.vert(P[q], k * .9 + nn * .1, (0, 0), 1.0 - 1.1 * cav * .5 + .16 * nn.y + min(0, P[q].y) * .5))
    b.done(name); bpy.data.objects.remove(ob)
rock('rock', 3, 7)

assets['atlas'] = 'data:image/png;base64,' + base64.b64encode((out / 'nature-atlas.png').read_bytes()).decode()
(out / 'nature.mesh.json').write_text(json.dumps(assets, separators=(',', ':')))
bpy.ops.wm.save_as_mainfile(filepath=str(out / 'Nature.blend'))
print('atlas', (out / 'nature-atlas.png').stat().st_size // 1024, 'KB  json', (out / 'nature.mesh.json').stat().st_size // 1024, 'KB')
