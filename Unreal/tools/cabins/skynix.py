# The Skynix's interior, modelled in Blender. Run from the Gamedev folder:
#   blender -b --factory-startup --python Unreal/tools/cabins/skynix.py
# writes Unreal/tools/cabins/skynix.json, which export-vehicles.mjs puts in place of the web game's cabin.
# Space: the web game's. +x is the car's left, +y up, +z forward, metres; the driver sits at x = -.36.
import bpy, bmesh, json, base64, os, sys, array
from math import sin, cos, pi, sqrt, exp, atan2
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
pieces = []  # part, role, when, verts, faces, angle


def smooth(a, b, x):
    t = max(0, min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def curve(keys, t):
    """Smooth line through (t, value) pairs."""
    if t <= keys[0][0]:
        return keys[0][1]
    for (a, p), (b, q) in zip(keys, keys[1:]):
        if t <= b:
            return p + (q - p) * smooth(a, b, t)
    return keys[-1][1]


def spline(pts, n):
    """n + 1 points along a Catmull-Rom line."""
    p = [Vector(q) for q in pts]
    p = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]
    out = []
    for i in range(n + 1):
        s = i / n * (len(p) - 3)
        k = min(int(s), len(p) - 4)
        t = s - k
        a, b, c, d = p[k:k + 4]
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out


def add(part, role, verts, faces, when=None, angle=.7, away=None, toward=None):
    if away is not None or toward is not None:
        # Open sheets: turn them so they face away from (or toward) a point.
        o = Vector(away if away is not None else toward)
        s = 0
        for f in faces:
            a, b, c = (Vector(verts[i]) for i in f[:3])
            s += (b - a).cross(c - a).dot(a - o)
        if (s < 0) == (away is not None):
            faces = [tuple(reversed(f)) for f in faces]
    pieces.append((part, role, when or {}, [tuple(v) for v in verts], faces, angle))


def solid(part, role, bm, when=None, angle=.7, m=None):
    if m:
        bm.transform(m)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.verts.index_update()
    pieces.append((part, role, when or {}, [tuple(v.co) for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces], angle))
    bm.free()


def grid(part, role, f, nu, nv, when=None, angle=.7, **face):
    """f(u, v) -> point. role may be a function of (u, v)."""
    v = [f(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
    sets = {}
    for j in range(nv):
        for i in range(nu):
            r = role((i + .5) / nu, (j + .5) / nv) if callable(role) else role
            if r:
                a = j * (nu + 1) + i
                sets.setdefault(r, []).append((a, a + 1, a + nu + 2, a + nu + 1))
    for r, faces in sets.items():
        add(part, r, v, faces, when, angle, **face)


def loft(part, role, rings, when=None, angle=.7, caps=True, m=None, close=False):
    n = len(rings[0])
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in r] for r in rings]
    pairs = list(zip(vs, vs[1:])) + ([(vs[-1], vs[0])] if close else [])
    for a, b in pairs:
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if caps and not close:
        bm.faces.new(vs[0])
        bm.faces.new(vs[-1])
    solid(part, role, bm, when, angle, m)


def tube(part, role, pts, r, n=10, steps=None, when=None, closed=False, flat=1.0, m=None):
    """A rod along points. r may be a function of 0..1; flat squashes it."""
    line = spline(pts, steps or len(pts) * 6) if len(pts) > 2 else [Vector(p) for p in pts]
    side, rings = None, []
    for i, p in enumerate(line):
        d = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        if side is None:
            side = d.cross(Vector((0, 1, 0)) if abs(d.y) < .9 else Vector((1, 0, 0)))
        side = (side - d * side.dot(d)).normalized()
        up = d.cross(side)
        k = r(i / (len(line) - 1)) if callable(r) else r
        rings.append([p + side * (cos(a) * k) + up * (sin(a) * k * flat) for a in (2 * pi * j / n for j in range(n))])
    loft(part, role, rings, when, 1.2, m=m)


def box(part, role, c, size, bevel=.008, seg=3, m=None, when=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    b = min(bevel, min(size) * .49)
    if b > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, profile=.5, affect='EDGES')
    t = Matrix.Translation(c)
    solid(part, role, bm, when, .9, (m @ t) if m else t)


def ring(part, role, c, R, r, n=40, k=8, turn=None, m=None, arc=None):
    """A torus facing the driver (axis z), or turned by a matrix."""
    a0, a1 = arc or (0, 2 * pi)
    rings = []
    count = n if not arc else max(3, int(n * (a1 - a0) / (2 * pi)))
    for i in range(count + (1 if arc else 0)):
        a = a0 + (a1 - a0) * i / count
        rings.append([Vector((cos(a) * (R + r * cos(b)), sin(a) * (R + r * cos(b)), r * sin(b))) for b in (2 * pi * j / k for j in range(k))])
    t = Matrix.Translation(c) @ (turn or Matrix())
    loft(part, role, rings, None, 1.3, bool(arc), (m @ t) if m else t, close=not arc)


def lathe(part, role, c, prof, n=28, turn=None, m=None, angle=.6):
    """Turned shape: profile of (radius, along the axis); the axis is z before turning."""
    rings = [[Vector((cos(2 * pi * j / n) * r, sin(2 * pi * j / n) * r, z)) for j in range(n)] for r, z in prof]
    t = Matrix.Translation(c) @ (turn or Matrix())
    loft(part, role, rings, None, angle, True, (m @ t) if m else t)


def oblong(w, h, r, n=5):
    """Corners of a rounded rectangle in x, y."""
    out = []
    for q, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(n + 1):
            a = q * pi / 2 + i / n * pi / 2
            out.append((sx * (w / 2 - r) + cos(a) * r, sy * (h / 2 - r) + sin(a) * r))
    return out


def frame(part, role, c, w, h, r, wide=.007, deep=.01, m=None):
    """A bezel round a screen or a vent, facing the driver (-z)."""
    shape = lambda g, z: [Vector((x, y, z)) for x, y in oblong(w + g * 2, h + g * 2, r + g)]
    t = Matrix.Translation(c)
    loft(part, role, [shape(0, .004), shape(0, -deep * .6), shape(wide * .25, -deep), shape(wide * .75, -deep), shape(wide, -deep * .6), shape(wide, .004)], None, .9, False, (m @ t) if m else t)


def panel(part, role, S, u0, u1, v0, v1, lift, nu, nv, edge=.12, when=None, bump=None, away=None, toward=None):
    """A pad raised from the sheet S(u, v), its edges tucked in."""
    def f(u, v):
        U, V = u0 + (u1 - u0) * u, v0 + (v1 - v0) * v
        e = 1e-3
        p = Vector(S(U, V))
        a, b = Vector(S(U + e, V)) - Vector(S(U - e, V)), Vector(S(U, V + e)) - Vector(S(U, V - e))
        n = a.cross(b).normalized()
        o = Vector(away or toward)
        if (n.dot(p - o) < 0) == (away is not None):
            n = -n
        k = min(min(u, 1 - u) * abs(u1 - u0) / edge, min(v, 1 - v) * abs(v1 - v0) / edge, 1)
        k = sqrt(max(0, 1 - (1 - k) ** 2))
        return p + n * (lift * k - .003 * (1 - k) + (bump(u, v) * k if bump else 0))
    grid(part, role, f, nu, nv, when, 1.0, away=away, toward=toward)


def stitch(part, path, n, role='stitch', length=.0065, thick=.0011, when=None, m=None):
    """A row of thread. path(t) -> point."""
    for i in range(n):
        t = (i + .5) / n
        p, d = Vector(path(t)), (Vector(path(min(1, t + .5 / n))) - Vector(path(max(0, t - .5 / n)))).normalized()
        box(part, role, (0, 0, 0), (thick * 1.6, thick * 1.4, length), 0, 1, (m or Matrix()) @ (Matrix.Translation(p) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()), when)


def vent(part, c, w, h, slats=4):
    frame(part, 'satin', c, w, h, .012, .006, .01)
    x, y, z = c
    box(part, 'black', (x, y, z + .012), (w + .004, h + .004, .012), .002, 1)
    for i in range(slats):
        k = y + h * ((i + .5) / slats - .5)
        box(part, 'plastic', (x, k, z - .001), (w * .97, .003, .02), .0012, 2, Matrix.Translation((x, k, z)) @ Matrix.Rotation(.35, 4, 'X') @ Matrix.Translation((-x, -k, -z)))
    box(part, 'satin', (x, y, z - .009), (.012, .011, .008), .002, 2)


# ------------------------------------------------------------------ dashboard
TOP = [(.912, 1.12), (.932, .96), (.944, .78), (.945, .64), (.936, .565), (.914, .531), (.888, .526), (.868, .54)]
MID = [(.868, .545), (.856, .53), (.80, .524), (.742, .528), (.726, .545)]
LOW = [(.728, .552), (.706, .54), (.62, .566), (.52, .625), (.40, .70), (.30, .82)]


def dash(prof):
    line = spline([(0, y, z) for y, z in prof], 60)

    def S(u, v):
        x = u * 2 - 1
        p = line[0].lerp(line[0], 0)
        s = max(0, min(60, v * 60))
        k = min(int(s), 59)
        p = line[k].lerp(line[k + 1], s - k)
        return (.846 * x, p.y - .017 * x ** 4, p.z + .086 * x * x)
    return S


top, mid, low = dash(TOP), dash(MID), dash(LOW)
under = (0, .7, 1.0)
grid('cabin', 'suede', top, 56, 26, away=under)
grid('cabin', 'leather', mid, 56, 10, away=under)
grid('cabin', 'plastic', low, 48, 14, away=under)
U = lambda x: (x / .846 + 1) / 2
stitch('cabin', lambda t: Vector(top(.02 + .96 * t, .80)) + Vector((0, .0012, -.0012)), 150)
stitch('cabin', lambda t: Vector(top(.02 + .96 * t, .775)) + Vector((0, .0012, -.0012)), 150)
# Carbon along the passenger's side with a line of light under it, and a short piece by the driver's door.
panel('cabin', 'carbon', mid, U(.285), U(.625), .2, .84, .006, 26, 8, .06, away=under)
panel('cabin', 'carbon', mid, U(-.835), U(-.775), .2, .84, .006, 6, 8, .06, away=under)
tube('cabin', 'glow', [Vector(mid(U(x), .93)) + Vector((0, 0, -.003)) for x in (.28, .4, .52, .64, .76, .835)], .0022, 6)
tube('cabin', 'glow', [Vector(mid(U(x), .93)) + Vector((0, 0, -.003)) for x in (-.835, -.76, -.69, -.61)], .0022, 6)
for x in (.7, -.7):
    vent('cabin', (x, .797 - .017 * (x / .846) ** 4, .52 + .086 * (x / .846) ** 2), .115, .062)
# Glovebox.
panel('cabin', 'leather', low, U(.29), U(.80), .12, .52, .011, 24, 12, .05, away=under)
box('cabin', 'satin', (.545, .672, .545), (.085, .014, .012), .004)
stitch('cabin', lambda t: Vector(low(U(.31 + .47 * t), .165)) + Vector((0, 0, -.0125)), 42)
# Demister slot at the foot of the glass, and a speaker in each corner.
box('cabin', 'black', (0, .934, .985), (1.1, .006, .02), .002, 1)
for i in range(45):
    box('cabin', 'plastic', (-.54 + i * .0245, .936, .985), (.004, .006, .022), 0, 1)

# ------------------------------------------------------------------ dials
gx, gy = -.36, .882


def hood(k, z, drop=0):
    """Arch round the dials: flat bottom, round shoulders."""
    out = []
    for i in range(40):
        a = 2 * pi * i / 40
        c, s = cos(a), sin(a)
        p = 3.4 if s > 0 else 5
        r = (abs(c) ** p + abs(s) ** p) ** (-1 / p)
        out.append(Vector((gx + c * r * .222 * k, gy - .004 + s * r * (.103 if s > 0 else .088) * k - drop, z)))
    return out


loft('cabin', 'suede', [hood(.90, .400), hood(.93, .372), hood(.955, .355), hood(.985, .352), hood(1.01, .362), hood(1.02, .40), hood(1.0, .52, .004), hood(.94, .66, .02), hood(.86, .78, .05)], angle=1.2, caps=False)
stitch('cabin', lambda t: hood(1.022, .385)[int(round(1 + t * 18)) % 40].lerp(hood(1.022, .385)[int(round(1 + t * 18) + 1) % 40], .5), 17, length=.008)
grid('cabin', 'black', lambda u, v: (gx + (u * 2 - 1) * .215, gy + (v * 2 - 1) * .1, .396), 2, 2, toward=(gx, gy, 0))
for x in (-.4773, -.2427):
    lathe('cabin', 'satin', (x, gy, .392), [(.0775, 0), (.0775, -.008), (.0795, -.011), (.083, -.0085), (.085, 0)], 48)
# Steering column with its two stalks.
way = Vector((0, -.3986, .9171))
hub = Vector((-.36, .881, .259))
up = Vector((0, .9171, .3986))


def shroud(t, w, h):
    c = hub + way * t
    return [c + Vector((x, 0, 0)) + up * y for x, y in oblong(w, h, min(w, h) * .4, 4)]


loft('cabin', 'plastic', [shroud(.03, .066, .05), shroud(.04, .078, .062), shroud(.10, .10, .078), shroud(.22, .12, .095), shroud(.34, .13, .10)], angle=.9)
for s in (-1, 1):
    a = hub + way * .085 + Vector((s * .045, .012, 0))
    tube('cabin', 'plastic', [a, a + Vector((s * .06, .014, -.004)), a + Vector((s * .125, .032, -.012))], lambda t: .0052 + .003 * smooth(.55, .7, t), 10, 14)
    e = a + Vector((s * .127, .0325, -.012))
    lathe('cabin', 'satin', e, [(.0055, -.003), (.0075, -.002), (.0075, .002), (.0055, .003)], 14, Matrix.Rotation(pi / 2, 4, 'Y'))

# ------------------------------------------------------------------ the stack in the middle
sx = .12


def stack(z, w, y0, y1, r=.022):
    return [Vector((sx + x, (y0 + y1) / 2 + y, z)) for x, y in oblong(w, y1 - y0, r)]


loft('cabin', 'plastic', [stack(.60, .31, .54, .845), stack(.475, .30, .545, .84), stack(.462, .29, .551, .834), stack(.4595, .28, .558, .828, .018)], angle=.8)
# Hooded screen on top: the boost gauge.
sy = .876
loft('cabin', 'suede', [[Vector((sx + x, sy + .004 + y, z)) for x, y in oblong(w, h, r)] for z, w, h, r in ((.452, .236, .096, .012), (.428, .240, .100, .014), (.422, .25, .110, .018), (.428, .262, .122, .022), (.46, .268, .128, .024), (.60, .27, .12, .03))], angle=1.1, caps=False)
grid('cabin', 'black', lambda u, v: (sx + (u * 2 - 1) * .12, sy + .004 + (v * 2 - 1) * .05, .447), 2, 2, toward=(sx, sy, 0))
for x in (sx - .064, sx + .064):
    vent('cabin', (x, .785, .459), .105, .046, 3)
frame('cabin', 'satin', (sx, .700, .4585), .238, .09, .008, .005, .008)
box('cabin', 'black', (sx, .700, .461), (.24, .092, .006), .001, 1)
for i in (-1, 0, 1):
    turn = Matrix()
    lathe('cabin', 'rubber', (sx + i * .078, .608, .459), [(.027, 0), (.027, -.004), (.0225, -.006), (.0215, -.022), (.019, -.025), (.001, -.025)], 32)
    lathe('cabin', 'satin', (sx + i * .078, .608, .4545), [(.0225, 0), (.0262, 0), (.0262, -.0025), (.0225, -.0035)], 32)
    box('cabin', 'glow', (sx + i * .078, .623, .4335), (.0022, .012, .0015), 0, 1)
for i in range(5):
    box('cabin', 'rubber', (sx - .092 + i * .046, .655, .4575), (.036, .013, .008), .0025, 2)
# Red start button, by the driver's knee.
lathe('cabin', 'satin', (-.60, .80, .548), [(.019, .01), (.019, -.006), (.0165, -.008), (.0155, -.006)], 28)
lathe('cabin', 'red', (-.60, .80, .548), [(.0155, 0), (.0155, -.007), (.013, -.0085), (.001, -.0085)], 28)

# ------------------------------------------------------------------ tunnel, lever gate, armrest
tx = -.026


def hump(z):
    t = curve([(-1.0, .40), (-.62, .56), (-.5, .655), (0, .665), (.30, .664), (.42, .655), (.62, .60)], z)
    w = curve([(-.6, .118), (0, .122), (.38, .124), (.55, .15)], z)
    return [Vector((tx + x, y, z)) for x, y in ((w + .03, .19), (w + .012, t - .10), (w + .003, t - .03), (w - .006, t - .008), (w - .022, t), (w * .4, t + .002), (-w * .4, t + .002), (-w + .022, t), (-w + .006, t - .008), (-w - .003, t - .03), (-w - .012, t - .10), (-w - .03, .19))]


loft('cabin', 'leather', [hump(-1.0 + i * 1.62 / 40) for i in range(41)], angle=.6)
for s in (-1, 1):
    stitch('cabin', lambda t: Vector((tx + s * .094, .6675, -.16 + .54 * t)), 48)
box('cabin', 'carbon', (-.02, .668, .262), (.178, .012, .236), .005)
frame('cabin', 'satin', (0, 0, 0), .098, .118, .02, .006, .008, Matrix.Translation((-.018, .674, .274)) @ Matrix.Rotation(pi / 2, 4, 'X'))
frame('cabin', 'satin', (0, 0, 0), .05, .12, .02, .004, .006, Matrix.Translation((-.126, .674, -.085)) @ Matrix.Rotation(pi / 2, 4, 'X'))
for i in range(2):
    lathe('cabin', 'satin', (.062, .669, .045 - i * .088), [(.042, 0), (.042, .006), (.0395, .0085), (.037, .006), (.036, -.05), (.001, -.05)], 32, Matrix.Rotation(-pi / 2, 4, 'X'))
box('cabin', 'leather', (.03, .715, -.34), (.17, .075, .30), .028, 4)
stitch('cabin', lambda t: Vector((-.032, .7525, -.46 + .24 * t)), 21)
stitch('cabin', lambda t: Vector((.092, .7525, -.46 + .24 * t)), 21)

# ------------------------------------------------------------------ floor and shell
grid('cabin', 'carpet', lambda u, v: ((u * 2 - 1) * .83, curve([(-1.7, .34), (-1.05, .34), (-.85, .205), (.55, .205), (.98, .56)], -1.7 + 2.75 * v), -1.7 + 2.75 * v), 8, 44, away=(0, -2, 0))
for s in (-1, 1):
    box('cabin', 'carpet', (s * .43, .213, .16), (.46, .014, .66), .006, 2)
    e = .222
    tube('cabin', 'accent', [(s * .43 + x, .221, .16 + y) for x, y in ((.225, .32), (.225, 0), (.225, -.32))], .003, 6, 8)
    tube('cabin', 'accent', [(s * .43 + x, .221, .16 + y) for x, y in ((-.225, .32), (-.225, 0), (-.225, -.32))], .003, 6, 8)
    box('cabin', 'rubber', (s * .43, .222, .06), (.24, .006, .2), .003, 2)
    for i in range(9):
        box('cabin', 'rubber', (s * .43, .2265, -.02 + i * .02), (.21, .004, .007), .0015, 1)

for s in (-1, 1):
    inside = (0, .8, 0)

    def door(u, v, s=s):
        z, y = -1.55 + 2.65 * u, .22 + .715 * v
        x = .836 - .03 * smooth(.45, .62, y) + .022 * smooth(.86, .93, y) - .035 * exp(-((y - .5) / .07) ** 2) * smooth(-.5, -.35, z) * (1 - smooth(.42, .6, z))
        return (s * x, y, z)

    def V(y):
        return (y - .22) / .715

    def Z(z):
        return (z + 1.55) / 2.65
    grid('cabin', lambda u, v: 'suede' if v > .87 else 'leather' if v > .55 else 'plastic', door, 60, 32, toward=inside)
    # Padded sill the elbow rests on.
    tube('cabin', 'suede', [(s * .846, .925, -1.5), (s * .846, .932, -.8), (s * .846, .934, 0), (s * .84, .934, .6), (s * .825, .93, 1.09)], .024, 14, 40, flat=.8)
    stitch('cabin', lambda t: Vector(door(Z(-.50 + 1.4 * t), V(.862))) + Vector((-s * .0015, 0, 0)), 120)
    panel('cabin', 'insert', door, Z(-.44), Z(.46), V(.715), V(.85), .012, 40, 16, .03, toward=inside)
    panel('cabin', 'carbon', door, Z(.50), Z(.80), V(.725), V(.84), .005, 14, 8, .03, toward=inside)
    tube('cabin', 'glow', [Vector(door(Z(z), V(.7))) + Vector((-s * .004, 0, 0)) for z in (-.46, -.2, .1, .4, .8)], .0022, 6)
    # Armrest with the window switches, the pull and the release.
    arm = [[Vector((s * (.812 - x), y + .652, z)) for x, y in ((-.01, -.05), (w * .75, -.034), (w * .96, -.018), (w, 0), (w * .96, .016), (w * .8, .024), (.02, .026), (-.01, .026))]
           for z, w in ((-.46, .02), (-.44, .06), (-.38, .078), (-.1, .082), (.2, .078), (.34, .06), (.40, .03), (.42, .008))]
    fine = []
    for a, b in zip(arm, arm[1:]):
        for i in range(5):
            fine.append([p.lerp(q, i / 5) for p, q in zip(a, b)])
    loft('cabin', 'leather', fine + [arm[-1]], angle=1.1)
    stitch('cabin', lambda t: Vector((s * .748, .6775, -.36 + .52 * t)), 46)
    box('cabin', 'plastic', (s * .772, .678, .2), (.05, .008, .13), .003, 2)
    for i in range(2):
        box('cabin', 'satin', (s * .772, .683, .17 + i * .05), (.022, .007, .034), .003, 2)
    tube('cabin', 'satin', [(s * .80, .735, .05), (s * .768, .738, .075), (s * .764, .74, .16), (s * .768, .742, .245), (s * .80, .745, .27)], .0085, 12, 24, flat=.8)
    box('cabin', 'black', (s * .802, .795, .40), (.012, .045, .10), .005, 2)
    box('cabin', 'satin', (s * .793, .797, .392), (.008, .02, .075), .004, 3)
    # Speaker and pocket.
    q = Matrix.Rotation(-s * pi / 2, 4, 'Y')
    lathe('cabin', 'satin', (s * .826, .43, .66), [(.082, 0), (.082, .010), (.078, .013), (.074, .010)], 40, q)
    lathe('cabin', 'black', (s * .826, .43, .66), [(.074, .002), (.074, .007), (.03, .004), (.012, .012), (.001, .012)], 40, q)
    for r in (.022, .034, .046, .058, .069):
        ring('cabin', 'plastic', (s * .817, .43, .66), r, .0018, 36, 6, q)
    box('cabin', 'plastic', (s * .795, .37, .06), (.05, .15, .74), .02, 3)
    # Pillars and the rail over the doors.
    front = [(s * .845, .91, 1.088), (s * .813, 1.009, .991), (s * .745, 1.28, .704), (s * .667, 1.48, .46), (s * .626, 1.595, .393)]
    tube('cabin', 'suede', front, .047, 16, 30, flat=.72)
    tube('cabin', 'rubber', [(x * .945, y + .004, z - .018) for x, y, z in front], .006, 8, 30)
    tube('cabin', 'suede', [(s * .655, 1.505, .46), (s * .735, 1.515, .2), (s * .757, 1.515, -.2), (s * .74, 1.505, -.7), (s * .65, 1.46, -1.02)], .036, 14, 30)
    tube('cabin', 'suede', [(s * .85, .90, -.56), (s * .81, 1.2, -.535), (s * .75, 1.51, -.49)], .05, 16, 16, flat=.6)
    tube('cabin', 'suede', [(s * .83, .90, -1.52), (s * .76, 1.16, -1.32), (s * .65, 1.46, -1.02), (s * .60, 1.54, -.93)], .075, 16, 20, flat=.7)
    tube('cabin', 'satin', [(s * .70, 1.49, -.10), (s * .672, 1.462, -.075), (s * .67, 1.458, 0), (s * .672, 1.462, .075), (s * .70, 1.49, .10)], .008, 10, 20, flat=.7)
    # Belts: down the pillar, and the buckle by the tunnel.
    tube('cabin', 'belt', [(s * .738, 1.36, -.50), (s * .752, 1.1, -.52), (s * .765, .62, -.54), (s * .77, .34, -.55)], .022, 6, 20, flat=.09)
    box('cabin', 'satin', (s * .737, 1.37, -.50), (.018, .034, .05), .006, 2)
    box('cabin', 'black', (s * .136 + (-.012 if s < 0 else 0), .60, -.33), (.022, .085, .036), .006, 2)
    box('cabin', 'red', (s * .136 + (-.012 if s < 0 else 0), .6435, -.33), (.014, .005, .024), .0015, 1)

# Roof lining with visors, a lamp and the mirror's housing.
def roof(u, v):
    x = u * 2 - 1
    z = .432 - .053 * x * x - .27 * abs(x) ** 10 - 1.42 * v
    return (.84 * x, 1.566 - .05 * x ** 4 + .035 * sin(pi * min(1, v * 1.15)) - .10 * smooth(.8, 1, v), z)


grid('cabin', 'lining', roof, 40, 24, toward=(0, .5, 0))
tube('cabin', 'suede', [Vector(roof(i / 12, 0)) + Vector((0, 0, .004)) for i in range(1, 12)], .021, 12, 50)
for s in (-1, 1):
    q = Matrix.Translation((s * .36, 1.538, .325)) @ Matrix.Rotation(-.12, 4, 'X')
    box('cabin', 'suede', (0, 0, 0), (.36, .018, .15), .008, 3, q)
    box('cabin', 'black', (0, -.0095, 0), (.13, .003, .07), .001, 1, q)
box('cabin', 'plastic', (0, 1.556, .30), (.13, .024, .13), .01, 3)
for s in (-1, 1):
    box('cabin', 'lamp', (s * .03, 1.5435, .30), (.04, .003, .06), .001, 1)
view = Matrix.Translation((-.05, 1.473, .547)) @ Matrix.Rotation(.21, 4, 'Y')
loft('cabin', 'plastic', [[view @ Vector((x, y, z)) for x, y in oblong(w, h, r)] for z, w, h, r in ((-.0215, .306, .079, .012), (-.022, .316, .089, .017), (-.012, .322, .095, .02), (.012, .30, .082, .02), (.024, .2, .05, .02))], angle=.8)
tube('cabin', 'plastic', [(-.05, 1.49, .565), (-.05, 1.54, .55), (-.05, 1.59, .50)], .011, 10, 10)

# Behind the seats: the bench, the shelf and the back wall.
grid('cabin', 'carpet', lambda u, v: ((u * 2 - 1) * .83, .30 + .65 * v, -1.62), 4, 4, toward=(0, .8, 0))
grid('cabin', 'suede', lambda u, v: ((u * 2 - 1) * .82, .955 - .012 * (u * 2 - 1) ** 4, -1.62 + .42 * v), 12, 6, away=(0, 0, -1.4))
for s in (-1, 1):
    lean = Matrix.Translation((s * .385, .50, -1.20)) @ Matrix.Rotation(-.30, 4, 'X')
    box('cabin', 'leather', (0, .24, 0), (.66, .52, .15), .06, 5, lean)
    box('cabin', 'leather', (0, .55, -.01), (.30, .13, .11), .045, 4, lean)
    box('cabin', 'leather', (s * .385, .455, -.96), (.66, .15, .50), .055, 5)
    for i in range(6):
        box('cabin', 'insert', (0, .08 + i * .062, .076), (.40, .058, .024), .011, 3, lean)
        box('cabin', 'insert', (s * .385, .53, -1.09 + i * .062), (.40, .024, .058), .011, 3)

# ------------------------------------------------------------------ front seats
def back_half(h):
    return curve([(0, .215), (.25, .238), (.58, .258), (.80, .225), (1, .165)], h)


def back_front(u, h):
    """Depth of the front face: a flat middle between tall bolsters."""
    a = abs(u)
    b = curve([(0, .045), (.3, .088), (.6, .080), (.85, .04), (1, .012)], h)
    return .082 + .016 * sin(pi * min(1, h * 1.6)) + b * smooth(.56, .82, a) - (b * .55 + .012) * smooth(.88, 1.0, a) ** 1.5 - .05 * smooth(.92, 1, h) - .02 * (1 - smooth(0, .06, h))


def base_top(u, t):
    a = abs(u)
    return .553 + .012 * t + .046 * smooth(.58, .84, a) * (1 - .35 * t) - .055 * smooth(.88, 1, a) ** 1.5 - .06 * smooth(.88, 1, t) ** 1.6


def ribs(kind):
    if kind == 0:
        return lambda u, v: .0085 * sqrt(abs(sin(v * pi * 9)))
    if kind == 2:
        return lambda u, v: .009 * (abs(sin((u * 5 + v * 7) * pi)) * abs(sin((u * 5 - v * 7) * pi))) ** .45
    return lambda u, v: .003 * sin(pi * u) * sin(pi * v)


for s in (-1, 1):
    x0 = s * .407
    B = Matrix.Translation((x0, .485, -.538)) @ Matrix.Rotation(-.142, 4, 'X')
    H = lambda h: -.02 + .70 * h

    rings, nf = [], 34
    for i in range(33):
        h = i / 32
        w = back_half(h)
        r = [Vector((w * u, H(h), back_front(u, h))) for u in (sin((j / nf - .5) * pi) * .35 + (j / nf * 2 - 1) * .65 for j in range(nf + 1))]
        r += [Vector((w * u * 1.0, H(h), -.035 - .035 * (1 - u * u))) for u in (.98, .8, .5, .2, -.2, -.5, -.8, -.98)]
        rings.append(r)
    n = len(rings[0])
    vs = [B @ p for r in rings for p in r]
    pad, shell = [], []
    for i in range(32):
        for j in range(n):
            f = (i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j)
            (pad if j < nf else shell).append(f)
    mid_ = B @ Vector((0, .33, .01))
    add('seats', 'leather', vs, pad, None, 1.1, away=mid_)
    add('seats', 'carbon', vs, shell + [tuple(range(n))[::-1], tuple(range(32 * n, 33 * n))], None, .9, away=mid_)

    def face(u, v):
        h = .06 + .82 * v
        k = (u * 2 - 1) * .56
        return B @ Vector((back_half(h) * k, H(h), back_front(k, h)))

    def seat(u, v):
        k = (u * 2 - 1) * .57
        return Vector((x0 + .262 * k, base_top(k, v), -.46 + .47 * v))
    # Seat cushion.
    rows = []
    for i in range(25):
        t = i / 24
        z = -.50 + .56 * t
        r = [Vector((x0 + .262 * u, base_top(u, t), z)) for u in (j / nf * 2 - 1 for j in range(nf + 1))]
        r += [Vector((x0 + u * .25, .375 + .03 * smooth(.8, 1, t), z)) for u in (1, .5, 0, -.5, -1)]
        rows.append(r)
    loft('seats', 'leather', rows, angle=1.0)
    for kind in range(4):
        w = {12: [kind]}
        nv = 72 if kind in (0, 2) else 20
        nu = 40 if kind == 2 else 18
        panel('seats', 'insert', face, 0, 1, 0, 1, .004, nu, nv, .07, w, ribs(kind), toward=B @ Vector((0, .4, 2)))
        panel('seats', 'insert', seat, 0, 1, 0, 1, .004, nu, nv, .07, w, ribs(kind), away=(x0, .2, -.2))
        if kind == 3:
            for a in (.38, .56):
                panel('seats', 'stitch', face, a, a + .06, .02, .98, .0095, 4, 30, .03, w, toward=B @ Vector((0, .4, 2)))
                panel('seats', 'stitch', seat, a, a + .06, .02, .98, .0095, 4, 24, .03, w, away=(x0, .2, -.2))
    # Seams along the bolsters.
    for k in (-1, 1):
        stitch('seats', lambda t: B @ Vector((back_half(.05 + .85 * t) * k * .63, H(.05 + .85 * t), back_front(k * .63, .05 + .85 * t) + .001)), 52)
        stitch('seats', lambda t: Vector((x0 + .262 * k * .66, base_top(k * .66, .04 + .84 * t) + .001, -.478 + .47 * t)), 42)
        tube('seats', 'accent', [B @ Vector((back_half(h) * k * .985, H(h), back_front(k * .985, h) + .001)) for h in (.06, .2, .4, .6, .75, .88)], .0032, 6, 26)
        tube('seats', 'satin', [B @ Vector((k * .07, .62, .02)), B @ Vector((k * .07, .74, .015))], .0062, 10)
    box('seats', 'leather', (0, .775, .03), (.27, .165, .115), .048, 5, B)
    box('seats', 'insert', (0, .775, .086), (.17, .10, .012), .005, 3, B)
    box('seats', 'badge', (0, .775, .0935), (.07, .012, .002), .0008, 1, B)
    for k in (-1, 1):
        box('seats', 'black', (x0 + k * .19, .30, -.2), (.03, .15, .5), .008, 2)
    # A lever and a turning knob low on the door side.
    lathe('seats', 'black', (x0 + s * .258, .43, -.40), [(.03, 0), (.03, .012), (.026, .016), (.001, .016)], 24, Matrix.Rotation(s * pi / 2, 4, 'Y'))

# ------------------------------------------------------------------ steering wheel, in its own space; -z faces the driver
def swell(a):
    d = min(abs(((a - q + pi) % (2 * pi)) - pi) for q in (.42, pi - .42))
    return .0162 + .0032 * exp(-(d / .2) ** 2)


rr = [[Vector((cos(a) * (.174 + r * cos(b)), sin(a) * (.174 + r * cos(b)), r * 1.05 * sin(b))) for b in (2 * pi * j / 14 for j in range(14))] for a, r in ((2 * pi * i / 96, swell(2 * pi * i / 96)) for i in range(96))]
nv = 14
for role, test in (('accent', lambda a: abs(a - pi / 2) < .055), ('suede', lambda a: (min(a, 2 * pi - a) < .62 or abs(a - pi) < .62)), ('leather', lambda a: True)):
    faces = []
    for i in range(96):
        a = 2 * pi * (i + .5) / 96
        first = 'accent' if abs(a - pi / 2) < .055 else 'suede' if (min(a, 2 * pi - a) < .62 or abs(a - pi) < .62) else 'leather'
        if first != role:
            continue
        for j in range(nv):
            faces.append((i * nv + j, ((i + 1) % 96) * nv + j, ((i + 1) % 96) * nv + (j + 1) % nv, i * nv + (j + 1) % nv))
    vs = [p for r in rr for p in r]
    # The ring's own middle line is what the faces turn away from.
    a, b, c = (vs[k] for k in faces[0][:3])
    m0 = sum((vs[faces[0][0] // nv * nv + k] for k in range(nv)), Vector()) / nv
    if (b - a).cross(c - a).dot(a - m0) < 0:
        faces = [tuple(reversed(f)) for f in faces]
    add('rim', role, vs, faces, None, 1.3)
stitch('rim', lambda t: Vector((cos(2 * pi * t) * .1575, sin(2 * pi * t) * .1575, -.004)), 92, length=.007)
for a in (.10, pi - .10, -pi / 2):
    d, e = Vector((cos(a), sin(a), 0)), Vector((-sin(a), cos(a), 0))
    for o in ((-1, 1) if a > -1 else (-1, 1)):
        row = []
        for i in range(9):
            t = i / 8
            c = d * (.045 + .118 * t) + e * o * (.021 - .006 * t) + Vector((0, 0, .006 - .014 * sin(pi * t * .5) + .012 * t))
            wd, th = .0085 + .002 * abs(t - .5), .0042
            row.append([c + e * x + Vector((0, 0, y)) for x, y in oblong(wd * 2 * .8, th * 2, .0035, 3)])
        loft('rim', 'satin', row, angle=.9)
    if a > -1:
        c = d * .088 + Vector((0, 0, -.004))
        box('rim', 'plastic', (0, 0, 0), (.036, .03, .012), .005, 3, Matrix.Translation(c) @ Matrix.Rotation(a if a < 1 else a - pi, 4, 'Z'))
        for i, role in enumerate(('red' if a < 1 else 'accent', 'rubber')):
            lathe('rim', role, c + Vector(((i - .5) * .017, 0, -.005)), [(.0062, 0), (.0062, -.0035), (.005, -.005), (.0005, -.005)], 16)
lathe('rim', 'leather', (0, 0, 0), [(.040, .022), (.052, .014), (.0565, 0), (.055, -.012), (.047, -.021), (.034, -.0265), (.028, -.0275)], 48, angle=1.2)
ring('rim', 'satin', (0, 0, -.0275), .0275, .0026, 40, 8)
lathe('rim', 'badge', (0, 0, -.0272), [(.026, 0), (.026, -.0008), (.001, -.0008)], 40)
box('rim', 'satin', (0, 0, -.029), (.036, .006, .002), .0008, 1)
stitch('rim', lambda t: Vector((cos(2 * pi * t) * .049, sin(2 * pi * t) * .049, -.0205)), 34, length=.006)

# ------------------------------------------------------------------ gear lever and handbrake, about their pivots
boot = []
for i in range(17):
    t = i / 16
    y = -.02 + .125 * t
    r = curve([(0, 1), (.12, .98), (1, .24)], t) * (1 + .07 * sin(t * pi * 7))
    boot.append([Vector((x * r, y, z * r)) for x, z in oblong(.098, .118, .03, 4)])
loft('stick', 'leather', boot, angle=1.2)
tube('stick', 'satin', [(0, .09, 0), (0, .20, 0)], .0062, 14)
lathe('stick', 'satin', (0, .106, 0), [(.0115, -.008), (.013, -.004), (.013, .004), (.0115, .008)], 20, Matrix.Rotation(-pi / 2, 4, 'X'))
lathe('stick', 'leather', (0, .222, 0), [(.010, -.040), (.017, -.034), (.0255, -.018), (.0305, 0), (.031, .010), (.029, .019)], 32, Matrix.Rotation(-pi / 2, 4, 'X'), angle=1.2)
lathe('stick', 'satin', (0, .222, 0), [(.0295, .0175), (.0292, .021), (.026, .0245), (.021, .026)], 32, Matrix.Rotation(-pi / 2, 4, 'X'))
lathe('stick', 'accent', (0, .222, 0), [(.0212, .0245), (.0208, .0265), (.001, .0275)], 32, Matrix.Rotation(-pi / 2, 4, 'X'))
stitch('stick', lambda t: Vector((0, .191 + .05 * t, -(curve([(0, .021), (.35, .031), (1, .032)], t)))), 6, length=.0055)
tube('handbrake', 'satin', [(0, 0, 0), (0, 0, .2), (0, 0, .25)], .0105, 14, 6)
tube('handbrake', 'leather', [(0, 0, .19), (0, .001, .26), (0, .001, .33), (0, 0, .392)], lambda t: .0165 + .0045 * sin(pi * t) ** .6, 18, 26)
lathe('handbrake', 'satin', (0, 0, .392), [(.0172, -.004), (.018, 0), (.0172, .006), (.012, .009), (.0085, .0095)], 24)
lathe('handbrake', 'red', (0, 0, .40), [(.0082, 0), (.0082, .012), (.0065, .0145), (.001, .0145)], 20)
stitch('handbrake', lambda t: Vector((0, .0212, .21 + .165 * t)), 15)
loft('handbrake', 'leather', [[Vector((x * r, y * r - .024 * (1 - t), -.05 + .165 * t)) for x, y in oblong(.048, .05, .018, 4)] for t, r in ((i / 12, (1 - .52 * i / 12) * (1 + .07 * sin(i / 12 * pi * 6))) for i in range(13))], angle=1.2)

# ------------------------------------------------------------------ shading in the corners, then out
MOVES = {'rim', 'stick', 'handbrake'}


def tree(want):
    v, f = [], []
    for part, role, when, verts, faces, angle in pieces:
        if part in want and (12 not in when or when[12] == [1]):
            o = len(v)
            v += verts
            f += [tuple(i + o for i in q) for q in faces]
    return BVHTree.FromPolygons(v, f)


trees = {p: tree([p]) for p in MOVES}
trees['cabin'] = trees['seats'] = tree(['cabin', 'seats'])
DIRS = []
for i in range(40):
    r, a = sqrt((i + .5) / 40), i * 2.399963
    DIRS.append((r * cos(a), r * sin(a), sqrt(1 - r * r)))


def light(t, p, n, reach):
    q = n.to_track_quat('Z', 'Y')
    o, s = p + n * .0012, 0
    for d in DIRS:
        hit = t.ray_cast(o, q @ Vector(d), reach)
        s += 1 if hit[3] is None else (hit[3] / reach) ** .8
    return s / len(DIRS)


groups, tris = {}, 0
for part, role, when, verts, faces, angle in pieces:
    me = bpy.data.meshes.new('m')
    me.from_pydata(verts, [], faces)
    me.shade_smooth()
    me.set_sharp_from_angle(angle=angle)
    me.calc_loop_triangles()
    g = groups.setdefault((part, role, json.dumps(when)), [array.array('f') for _ in range(3)])
    cn, seen = me.corner_normals, {}
    small = len(verts) <= 8  # thread and slats: not worth the time
    for t in me.loop_triangles:
        if t.area < 1e-10:
            continue
        tris += 1
        for l in t.loops:
            i = me.loops[l].vertex_index
            n = cn[l].vector.normalized()
            key = (i, round(n.x, 1), round(n.y, 1), round(n.z, 1))
            if key not in seen:
                a = 1 if small else light(trees[part], me.vertices[i].co, n, .03 if part in MOVES else .22)
                seen[key] = round((.26 + .74 * a) * 40) / 40
            g[0].extend(me.vertices[i].co)
            g[1].extend(n)
            g[2].extend((seen[key],) * 3)
    bpy.data.meshes.remove(me)

b64 = lambda a: base64.b64encode(a.tobytes()).decode()
out = [{"part": p, "role": r, "when": json.loads(w), "pos": b64(g[0]), "nrm": b64(g[1]), "col": b64(g[2])} for (p, r, w), g in groups.items()]
json.dump({"pieces": out, "screen": [sx, sy + .003, .4455, .222, .084]}, open(os.path.join(HERE, 'skynix.json'), 'w'))
print('CABIN triangles', tris, {f"{p}/{r}{w if w != '{}' else ''}": len(g[0]) // 9 for (p, r, w), g in groups.items()})
