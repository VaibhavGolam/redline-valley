"""Dresses the bodies in people.npz: clothes draped with a cloth simulation, shoes shaped over the foot, hands
closed round the steering wheel, faces, eyes and lashes. Writes <out>/<M|F>_<part>.json + .bin for export-driver.mjs.
blender -b --factory-startup -P build.py -- <M|F> <out folder> [only=part,part]"""
import bpy, sys, os, json, time, numpy as np
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
argv = sys.argv[sys.argv.index('--') + 1:]; G, OUT = argv[0], argv[1]; only = next((a[5:].split(',') for a in argv if a.startswith('only=')), None)
want = lambda k: only is None or k in only
D = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'people.npz')); t0 = time.time()
MAN = G == 'M'; LIFT = .024   # the sole under the foot
BONES = ['hips', 'chest', 'head', 'armL', 'foreL', 'handL', 'thighL', 'shinL', 'footL', 'armR', 'foreR', 'handR', 'thighR', 'shinR', 'footR', 'gripL', 'gripR']
J = {k: D[G + '_j'][i] for i, k in enumerate(BONES[:15])}
J['chest'] = J['hips'] + np.array([0, .004, .205 if MAN else .198]); J['head'][1] = .006
H = 1.0 if MAN else .955
pieces = []
def put(role, part, M, grain='', when=None, metal=0, rough=.7, color=(1, 1, 1), n=None, opacity=1):
    """One finished piece. M.A: w (weights), c (light), n (normals), uv."""
    if M is None or len(M.T) == 0: return
    N = M.A['n'] if n is None and 'n' in M.A else M.normals(True) if n is None else n
    pieces.append(dict(role=role, part=part, grain=grain, when={'gender': [0 if MAN else 1], **(when or {})}, metal=metal, rough=rough, color=list(color), opacity=opacity, M=M, N=unit(N)))
def stiff(M, bone):
    w = np.zeros((len(M.V), 17)); w[:, BONES.index(bone)] = 1; M.A['w'] = w; return M
def light(M, c): M.A['c'] = np.repeat(np.asarray(c, float).reshape(-1, 1), 3, 1); return M

# ---- the body, and where each point sits on it
w15 = D[G + '_w'].astype(float); V = D[G + '_body'].astype(float); T = D[G + '_bodyt']
W = np.zeros((len(V), 17)); W[:, :15] = w15; Fw = D[G + '_f'].astype(float)
# The head's mesh carries the neck and the tops of the shoulders: sew them on.
from scipy_free import nearest
hv = D[G + '_heads'][0].astype(float); ht = D[G + '_headt'][D[G + '_headm'] == 0]; ht = ht[hv[ht][:, :, 2].max(1) < J['head'][2] + .012]; use = np.unique(ht); at_ = np.full(len(hv), -1); far, who = nearest(hv[use], V); at_[use] = np.where(far < .0009, who, len(V) + np.cumsum(far >= .0009) - 1); new = use[far >= .0009]
hw_ = D[G + '_headw'][new].astype(float); n0 = len(V); V = np.concatenate([V, hv[new]]); T = np.concatenate([T, at_[ht]]); T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]; add_ = np.zeros((len(new), 17)); add_[:, 1] = 1; W = np.concatenate([W, add_]); fresh = np.arange(len(V)) >= n0
keepf = os.path.join(OUT, 'sewn_%s.npy' % G)
if os.path.exists(keepf) and os.path.getmtime(keepf) > os.path.getmtime(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'people.npz')) and np.load(keepf).shape == W.shape: W = np.load(keepf)
else: W = Mesh(V, T).smooth(W, 260, .5, fresh); np.save(keepf, W)
W[n0:, 2] = 0; W /= W.sum(1, keepdims=True); W[n0:] *= hw_[:, :1]; W[n0:, 2] = hw_[:, 1]; Fw = np.concatenate([Fw, np.eye(16)[np.zeros(len(new), int)]]); print('SEWN', len(new), 'open edges', len(rims(Mesh(V, T))[0]))
z = V[:, 2]; torso = W[:, 0] + W[:, 1]; up = ramp(J['hips'][2] + .06, J['chest'][2] + .07, z); W[:, 0] = torso * (1 - up); W[:, 1] = torso * up
B = Mesh(V, T, w=W); BN = B.normals()
def along(p, a, b, c):
    """0..1 on the first bone, 1..2 on the second; and the direction from the bone to the point."""
    out = []
    for i, (u, v) in enumerate(((a, b), (b, c))):
        d = v - u; t = (p - u) @ d / (d @ d); q = np.clip(t, 0 if i else -9, 1 if not i else 9); e = p - (u + q[:, None] * d); out.append((np.linalg.norm(e, axis=1), t + i, e, unit(d[None])[0]))
    k = out[0][0] < out[1][0]; return np.where(k, out[0][1], out[1][1]), np.where(k[:, None], out[0][2], out[1][2]), np.where(k[:, None], out[0][3], out[1][3])
S = np.where(V[:, 0] >= 0, 1., -1.); mirror = V * np.stack([S, np.ones(len(V)), np.ones(len(V))], 1)
def limb(names, out, front, P=None):
    s, e, d = along(mirror if P is None else P, *(J[n] for n in names)); o = np.array(out, float) - d * (d @ out)[:, None]; o = unit(o); f = np.cross(o, d); f *= np.sign(f @ np.array(front, float) + 1e-9)[:, None]; e = unit(e); return s, np.einsum('ij,ij->i', e, o), np.einsum('ij,ij->i', e, f)
aw = W[:, 3:6].sum(1) + W[:, 9:12].sum(1); lw = W[:, 6:9].sum(1) + W[:, 12:15].sum(1)
As, Ac, Af = limb(('armL', 'foreL', 'handL'), (.6, 0, 1), (0, -1, 0)); Ls, Lc, Lf = limb(('thighL', 'shinL', 'footL'), (1, 0, 0), (0, -1, 0))
As = np.where(aw > .3, As, -1); Ls = np.where((lw > .3) & (z < J['thighL'][2]), Ls, -1)
B.A.update(w0=W.copy(), o=V.copy(), arm=np.stack([As, Ac, Af], 1), leg=np.stack([Ls, Lc, Lf], 1), c=np.ones((len(V), 3)), n=BN)
btree = B.tree(); neckZ = J['head'][2] - .066 * H
axis = unit(np.array([[0, -.30, 1.]]))[0]; base = np.array([0, .012, neckZ])
def neckline(o, low=0):
    """How far outside a tube round the neck."""
    e = o - base; h = e @ axis; e = e - h[:, None] * axis; return np.minimum(np.maximum(np.hypot(e[:, 0] * .94, e[:, 1]) - (.071 * (1 if MAN else .93) + low), -.045 - h), .03 - h)
def locate(M):
    """Where the points are now: along the arms and legs, and in space."""
    P = M.V; m = P * np.stack([np.where(P[:, 0] >= 0, 1., -1.), np.ones(len(P)), np.ones(len(P))], 1); w = M.A['w']
    a = limb(('armL', 'foreL', 'handL'), (.6, 0, 1), (0, -1, 0), m); l = limb(('thighL', 'shinL', 'footL'), (1, 0, 0), (0, -1, 0), m)
    M.A['arm'] = np.stack([np.where(w[:, 3:6].sum(1) + w[:, 9:12].sum(1) > .3, a[0], -1), a[1], a[2]], 1); M.A['leg'] = np.stack([np.where((M.A['w0'][:, 6:9].sum(1) + M.A['w0'][:, 12:15].sum(1) > .3) & (P[:, 2] < J['thighL'][2]), l[0], -1), l[1], l[2]], 1); M.A['o'] = P.copy()
    for q in ('arm', 'leg'): M.A[q][:, 1:] = M.smooth(M.A[q][:, 1:], 10, .5, ramp(.3, .15, np.abs(M.A[q][:, 0] - 1)))
    return M
def armhole(M):
    """Where a sleeve is sewn on: straight down from the shoulder, then out along the underside of the arm."""
    o = M.A['o']; s = J['armL']; return np.abs(o[:, 0]) - s[0] - .008 - .6 * np.maximum(0, s[2] - .105 - o[:, 2])
def arm_angle(M): return np.arctan2(M.A['arm'][:, 2], M.A['arm'][:, 1])
def leg_angle(M): return np.arctan2(M.A['leg'][:, 2], M.A['leg'][:, 1])

def cloth(edge, thick, grow, points, clear=None, drop=0, cuff=0, bend=.4, settle=2, frames=24, gap=.005, detail=None, stiffness=14, bridge=30):
    """A garment: the body inside `edge` >= 0, moved out by `thick`, evened over the hollows, then draped."""
    d = edge(B); keep = d[T].min(1) > -.045; M = Mesh(V, T[keep], **B.A, e=d, th=thick(B)).tidy()
    N = M.smooth(M.A['n'], 6); M.V = M.V + unit(N) * M.A['th'][:, None]
    trunk = ramp(.25, .0, np.maximum(M.A['arm'][:, 0], 0)) * ramp(.5, .1, np.maximum(M.A['leg'][:, 0], 0)) if bridge else np.zeros(len(M.V)); free = ramp(.0, .03, M.A['e'])
    for _ in range(3 if bridge else 0): M.V = M.smooth(M.V, bridge, .5, trunk * free); push_out(M, btree, gap + .002)
    M.V = M.smooth(M.V, 3)
    if frames: M = drape(M, B, 1 - ramp(.006, .035, M.A['e']), grow, frames, gap, bend, stiffness); M.V = M.smooth(M.V, settle, .5)
    push_out(M, btree, gap * .6 if clear is None else np.maximum(gap * .6, clear(M))); M.V = M.smooth(M.V, 1)
    if drop: M.V[:, 2] -= drop * ramp(1.72, 1.97, M.A['leg'][:, 0])
    M.A['n'] = M.normals(); light(M, shade(M, [M.tree(), btree], .07, .62)); full = M
    M = thin(M, points); M.A['n'] = unit(M.A['n']); locate(M)
    if cuff: gather(M, ramp(cuff - .07, cuff + .02, M.A['arm'][:, 0])); locate(M)
    M = clip(M, edge(M) if not drop else np.minimum(edge(M) + 9 * (M.A['leg'][:, 0] > .5), np.where(M.A['leg'][:, 0] > .5, M.V[:, 2] - (J['footL'][2] + .010 - drop) + .38 * (M.V[:, 1] - J['footL'][1]), 1)))[0]; n = len(M.V); M = hem(M, .0022, .009); g = M.normals(); M.A['n'][n:] = g[n:]
    print('CLOTH', points, len(M.V), round(time.time() - t0, 1), 's', flush=True); return M
def cut(M, d): return clip(M, d(M))
def gather(M, k, gap=.0055):
    """Elastic: draws the cloth in to the skin."""
    i = np.where(k > .01)[0]; P = M.V.copy()
    for q in i: h = btree.find_nearest(Vector(M.V[q])); P[q] = np.array(h[0]) + np.array(h[1]) * gap
    M.V = M.V + (P - M.V) * k[:, None]; M.V[i] = M.smooth(M.V, 2)[i]; M.A['n'] = unit(M.A['n'] * (1 - k)[:, None] + M.normals(True) * k[:, None]); return M
def ray(tree, x, z, front=True):
    h = tree.ray_cast(Vector((x, -1 if front else 1, z)), Vector((0, 1 if front else -1, 0)))
    return np.array(h[0]) if h[0] is not None else np.array([x, 0, z])
def raised(M, d, high, soft=.012):
    """A patch lying on the cloth: a pocket, a pad, a badge."""
    P = clip(M, d)[0]
    if not len(P.T): return None
    e = clip(M, d)[0]; P.V = P.V + P.A['n'] * high; n = len(P.V); P = hem(P, high * 1.1, .0); P.A['n'] = P.normals(); return P
def follow(tree, M, points, r, lift=.001, front=True, sides=6):
    P = np.array([ray(tree, x, y, front) for x, y in points]); P[:, 1] += -lift if front else lift; C = tube(P, r, sides); A = carry(M, C.V, {'w': M.A['w'], 'c': M.A['c']}); C.A.update(A); return C
def patch(tree, M, x0, x1, z0, z1, lift=.0012, slant=0, n=7):
    """A printed badge on the chest."""
    P = np.array([[ray(tree, x0 + (x1 - x0) * i / n + slant * (j / 4), z0 + (z1 - z0) * j / 4) for i in range(n + 1)] for j in range(5)]); P[..., 1] -= lift; Q = grid(P)
    f = np.cross(Q.V[Q.T[0, 1]] - Q.V[Q.T[0, 0]], Q.V[Q.T[0, 2]] - Q.V[Q.T[0, 0]])
    if f[1] > 0: Q.T = Q.T[:, ::-1]
    Q.A.update(carry(M, Q.V, {'w': M.A['w'], 'c': M.A['c']})); return Q

# ---- collars: rings that follow the neck
htree = Mesh(D[G + '_heads'][0].astype(float), D[G + '_headt'][D[G + '_headm'] == 0]).tree()
def ring(profile, over, count=72, gap=0., tilt=0., role=None, front=0):
    """profile: rows of (height along the neck, distance from the skin). gap: half width left open in front."""
    A = np.linspace(-np.pi, np.pi, count, endpoint=False) if not gap else np.linspace(gap, 2 * np.pi - gap, count); rows = []
    # Where the garment ends round the neck: how high, and how far out.
    P = over.V; near = np.abs(neckline(P)) < .012; e = P[near] - base; eh = e @ axis; e = e - eh[:, None] * axis; up_ = eh > -.06; e, eh = e[up_], eh[up_]; ea = np.arctan2(e[:, 0], -e[:, 1]); er = np.linalg.norm(e, axis=1); wv = np.exp(-(((A[:, None] - ea + np.pi) % (2 * np.pi) - np.pi) / .16) ** 2) + 1e-9; h0 = wv @ eh / wv.sum(1); r0 = wv @ er / wv.sum(1)
    # The collar itself runs evenly round the neck, however the cloth below it ends.
    fit_ = np.stack([np.ones(len(A)), np.cos(A)], 1); even_ = fit_ @ np.linalg.lstsq(fit_, h0, rcond=None)[0]; even_ += max(0, (h0 - even_).max() - .004); up = lambda ia, h: h0[ia] + (even_[ia] - h0[ia]) * ramp(-.004, .012, h)
    for h, out in profile:
        row = []
        for ia, a in enumerate(A):
            d = np.array([np.sin(a), -np.cos(a), 0]); d = unit((d - axis * (d @ axis))[None])[0]
            hh = up(ia, h) + h * (1 - front * (.5 + .5 * np.cos(a))); c = base + axis * hh; p = c + d * .16; q = None
            for tr in (htree, btree):
                r = tr.ray_cast(Vector(p), Vector(-d), .16)
                if r[0] is not None: k = .16 - r[3]; q = k if q is None else max(q, k)
            q = .06 if q is None else q; t = ramp(-.002, .022, h); row.append(min(q, r0[ia]) * t + max(r0[ia] - .010, 0) * (1 - t))
        row = np.minimum(np.array(row), .098)
        for _ in range(5): row = (row * 2 + np.roll(row, 1) + np.roll(row, -1)) / 4 if not gap else np.convolve(np.pad(row, 1, 'edge'), [.25, .5, .25], 'valid')
        rows.append([base + axis * (up(ia, h) + h * (1 - front * (.5 + .5 * np.cos(a)))) + unit((np.array([np.sin(a), -np.cos(a), 0]) - axis * (np.array([np.sin(a), -np.cos(a), 0]) @ axis))[None])[0] * (r + out) for ia, (a, r) in enumerate(zip(A, row))])
    M = grid(np.array(rows), wrap=not gap); M.A['c'] = np.ones((len(M.V), 3)); stiff(M, 'chest'); h = ramp(-.01, .06, (M.V - base) @ axis) * .35; M.A['w'][:, 1] = 1 - h; M.A['w'][:, 2] = h
    outward(M, base); return M

def chest_only(M):
    """A jacket does not follow the thighs."""
    w = M.A['w']; legs = w[:, 6:9].sum(1) + w[:, 12:15].sum(1); w[:, 0] += legs; w[:, 6:9] = 0; w[:, 12:15] = 0; return M

hemZ = J['hips'][2] - (.005 if MAN else .0)
waist = J['hips'][2] + (.075 if MAN else .085)
def top_edge(low, bottom, wrist=2.03): return lambda M: np.minimum.reduce([M.A['o'][:, 2] - bottom, neckline(M.A['o'], low), np.where(M.A['arm'][:, 0] > 0, (wrist - M.A['arm'][:, 0]) * .2, 1)])
def bands(M, hem_high=.055, cuff=1.80):
    cuffs, rest = cut(M, lambda M: M.A['arm'][:, 0] - cuff); band, rest = cut(rest, lambda M: bottomZ + hem_high - M.A['o'][:, 2]); return cuffs, band, rest
def zipper(M, tr, z0, z1, when, dark=(.03, .03, .035)):
    P = [(0, z) for z in np.linspace(z0, z1, 34)]; put('lining', 'body', follow(tr, M, P, .0034, .0002), 'knit', when, color=dark); put('silver', 'body', follow(tr, M, P, .0013, .0034, sides=4), '', when, .8, .3, (.55, .56, .58))
    a = ray(tr, 0, z1 - .012); q = tube([a + [0, -.004, 0], a + [0, -.006, -.026]], [.003, .0045], 6); q.A.update(carry(M, q.V, {'w': M.A['w'], 'c': M.A['c']})); put('silver', 'body', q, '', when, .8, .28, (.6, .6, .62))
def top_of(M): q = M.V[(np.abs(M.V[:, 0]) < .012) & (M.V[:, 1] < base[1])]; return q[:, 2].max() - .003
def pockets(M, tr, when, role='black'):
    for s in (-1, 1): put(role, 'body', follow(tr, M, [(s * x, zz) for x, zz in ((.085 * H, bottomZ + .085), (.105 * H, bottomZ + .12), (.12 * H, bottomZ + .165))], .0022, .0002), 'knit', when, color=(.02, .02, .025))

low_room = lambda M: .007 * ramp(waist + .05, waist - .02, M.A['o'][:, 2])
boots = lambda M: .0125 * ramp(1.5, 1.68, M.A['leg'][:, 0])
room = lambda M: .015 * ramp(waist + .05, waist, M.A['o'][:, 2]) * (M.A['arm'][:, 0] < 0)
bottomZ = hemZ
if want('jacket'):   # 0 track jacket, 2 varsity
    M = chest_only(cloth(top_edge(0, hemZ), lambda M: .013 + low_room(M) + .004 * ramp(1.0, 1.4, M.A['arm'][:, 0]) * ramp(1.95, 1.7, M.A['arm'][:, 0]), .075, 7600, room, cuff=1.82, bend=.5)); tr = M.tree(); zt = top_of(M)
    cuffs, band, rest = bands(M); sleeve, body = cut(rest, armhole)
    line, plain = cut(sleeve, lambda M: .0125 - np.abs(np.abs(arm_angle(M)) - .2) * .05 / 1.0 + np.where(M.A['arm'][:, 1] < 0, -1, 0)); yoke, low = cut(body, lambda M: M.A['o'][:, 2] - (neckZ - .155) - .35 * np.abs(M.A['o'][:, 0])); trim, yoke = cut(yoke, lambda M: .011 - (M.A['o'][:, 2] - (neckZ - .155) - .35 * np.abs(M.A['o'][:, 0])))
    k = {'top': [0]}; put('lining', 'body', cuffs, 'knit', k, color=(.02, .022, .028)); put('lining', 'body', band, 'knit', k, color=(.02, .022, .028)); put('stripe', 'body', line, 'cloth', k); put('stripe', 'body', trim, 'cloth', k); put('arm', 'body', plain, 'cloth', k); put('coat', 'body', yoke, 'cloth', k); put('coat', 'body', low, 'cloth', k)
    C = ring([(-.008, .0145), (.004, .0135), (.018, .0125), (.036, .0125), (.043, .011), (.043, .0085), (.03, .008), (-.006, .008)], M, front=.25); put('coat', 'body', C, 'cloth', k); C2 = ring([(.022, .0132), (.028, .0134), (.034, .0133)], M, front=.25); put('stripe', 'body', C2, 'knit', k)
    zipper(M, tr, hemZ + .002, zt, k); pockets(M, tr, k); put('stripe', 'body', patch(tr, M, .05 * H, .105 * H, neckZ - .205, neckZ - .19, slant=.004), 'cloth', k); put('stripe', 'body', patch(tr, M, .05 * H, .09 * H, neckZ - .222, neckZ - .212, slant=.003), 'cloth', k)
    k = {'top': [2]}
    def rib(P, val):   # two lines round the cuffs and the waist
        l, r = clip(P, val(P)); return l, r
    for P, val, at_ in ((cuffs, lambda M: M.A['arm'][:, 0], (1.86, 1.89, 1.93, 1.96)), (band, lambda M: M.A['o'][:, 2] - hemZ, (.012, .021, .033, .042))):
        for i, e in enumerate(at_): a, P = clip(P, e - val(P)); put('stripe' if i % 2 else 'coat', 'body', a, 'knit', k)
        put('coat', 'body', P, 'knit', k)
    put('arm', 'body', sleeve, 'leather', k); put('coat', 'body', body, 'cloth', k)
    R = ring([(-.008, .0145), (.004, .0135), (.015, .012), (.022, .0105), (.022, .008), (.0, .008), (-.006, .008)], M, front=.2); put('coat', 'body', R, 'knit', k); put('stripe', 'body', ring([(.008, .0141), (.011, .0137), (.014, .0131)], M, front=.2), 'knit', k)
    put('lining', 'body', follow(tr, M, [(0, z) for z in np.linspace(hemZ + .002, zt - .004, 30)], .0014, .0), 'knit', k, color=(.02, .02, .02))
    for i in range(6):
        p = ray(tr, .012, hemZ + .02 + (zt - hemZ - .045) * i / 5); q = grid(np.array([[p + np.array([np.sin(a) * r, -y, np.cos(a) * r]) for a in np.linspace(0, 2 * np.pi, 14, endpoint=False)] for r, y in ((.0085, 0), (.0085, .003), (.006, .0045), (.0001, .0045))]), True); outward(q, p); q.A.update(carry(M, q.V, {'w': M.A['w'], 'c': M.A['c']})); put('silver', 'body', q, '', k, .7, .3, (.75, .74, .7))
    put('stripe', 'body', patch(tr, M, .055 * H, .066 * H, neckZ - .22, neckZ - .165), 'knit', k); put('stripe', 'body', patch(tr, M, .066 * H, .096 * H, neckZ - .22, neckZ - .209), 'knit', k)

if want('hoodie'):
    M = chest_only(cloth(top_edge(-.004, hemZ - .015), lambda M: .017 + low_room(M) + .006 * ramp(.9, 1.5, M.A['arm'][:, 0]) * ramp(1.95, 1.75, M.A['arm'][:, 0]), .10, 7600, lambda M: room(M) * 1.35, cuff=1.82, bend=1.4)); tr = M.tree(); bottomZ = hemZ - .015; k = {'top': [1]}
    cuffs, band, rest = bands(M, .06, 1.8); sleeve, body = cut(rest, lambda M: M.A['arm'][:, 0] - .1); put('arm', 'body', cuffs, 'knit', k); put('coat', 'body', band, 'knit', k); put('arm', 'body', sleeve, 'cloth', k); body = clip(body, neckline(body.V, .012))[0]; put('coat', 'body', body, 'cloth', k)   # its edge ends under the hood
    # A hood lying on the shoulders: a soft roll, thin in front, heavy behind.
    A = np.linspace(-np.pi, np.pi, 60, endpoint=False); rows = []
    for u in np.linspace(0, 2 * np.pi, 15, endpoint=False):
        row = []
        for a in A:
            f = .5 - .5 * np.cos(a); d = np.array([np.sin(a), -np.cos(a), 0]); r = .0125 + .026 * f ** 1.5; c = base + np.array([0, 0, .000 + .012 * f - .010 * (1 - f)]) + d * np.array([.074, .066, 0]) * (H if MAN else .92) + d * (.018 + .030 * f ** 1.4)
            p = c + d * np.cos(u) * r * 1.15 + np.array([0, 0, 1]) * np.sin(u) * r * (1 + .35 * f) + np.array([0, .035, -.045]) * f ** 3 * ramp(.2, -1, np.sin(u)); row.append(p)
        rows.append(row)
    P = grid(np.array(rows + [rows[0]]), True); n = P.normals(True); cen = base; C = np.array(rows).mean(0); outward(P, np.tile(C, (len(rows) + 1, 1))[P.T[:, 0]]); n = P.normals(True); P.V = P.V + n * (noise(P.V * 38, 3) * .0045 + noise(P.V * 80, 4) * .0015)[:, None]; stiff(P, 'chest'); light(P, 1 - .45 * ramp(.3, -1, n[:, 2]) - .2 * ramp(-.1, -.7, noise(P.V * 38, 3))); put('coat', 'body', P, 'cloth', k, n=P.normals(True))
    inner = ring([(-.010, .006), (.002, .007), (.014, .010), (.014, .013)], M); put('lining', 'body', inner, 'knit', k, color=(.03, .03, .035))
    pouch = lambda M: np.minimum.reduce([M.A['o'][:, 2] - (hemZ + .06), hemZ + .235 - M.A['o'][:, 2], .135 * H - np.abs(M.A['o'][:, 0]) - .28 * np.maximum(0, M.A['o'][:, 2] - hemZ - .12), -M.A['o'][:, 1] - .02]); P = raised(M, np.where(M.A['arm'][:, 0] > 0, -1, pouch(M)), .006); put('coat', 'body', P, 'cloth', k)
    for s in (-1, 1):
        L = follow(tr, M, [(s * x, zz) for x, zz in zip(np.linspace(.030, .036, 14) + .003 * np.sin(np.linspace(0, 5, 14)), np.linspace(top_of(M) - .004, neckZ - (.20 if s > 0 else .17), 14))], .0024, .0035); put('stripe', 'body', L, 'cloth', k); e = L.V[-6:].mean(0); q = tube([e + [0, 0, .008], e + [0, 0, -.012]], .0031, 7); q.A.update(carry(M, q.V, {'w': M.A['w'], 'c': M.A['c']})); put('silver', 'body', q, '', k, .8, .3, (.6, .6, .62))
    bottomZ = hemZ

if want('leather'):
    M = chest_only(cloth(top_edge(.004, hemZ + .02), lambda M: .0115 + low_room(M) + .003 * ramp(1.0, 1.5, M.A['arm'][:, 0]) * ramp(1.95, 1.7, M.A['arm'][:, 0]), .055, 7600, room, bend=3.5, gap=.006)); tr = M.tree(); k = {'top': [3]}; lo = hemZ + .02
    sleeve, body = cut(M, lambda M: M.A['arm'][:, 0] - .1 - .08 * M.A['arm'][:, 1]); pad = lambda M: np.minimum.reduce([M.A['arm'][:, 0] - .12, .52 - M.A['arm'][:, 0], (.62 - np.abs(arm_angle(M))) * .1]); padded, sleeve = clip(sleeve, pad(sleeve)); quilt = .5 + .5 * np.cos(padded.A['arm'][:, 0] * 2 * np.pi / .057); padded.V = padded.V + padded.A['n'] * (.0035 * quilt ** .5)[:, None]; padded.A['n'] = padded.normals(); light(padded, padded.A['c'][:, 0] * (.55 + .45 * quilt)); put('arm', 'body', padded, 'leather', k); put('arm', 'body', sleeve, 'leather', k); put('coat', 'body', body, 'leather', k)
    f = lambda a: 1.0; C = ring([(-.008, .014), (.004, .013), (.030, .013), (.038, .017), (.032, .024), (.012, .030), (-.010, .036), (-.012, .033), (.010, .027), (.028, .019)], M, gap=.34, count=64, front=.3); put('coat', 'body', C, 'leather', k)
    # Lapels: two pointed flaps folded out over the chest.
    for s in (-1, 1):
        rows = []
        for t in np.linspace(0, 1, 11):
            z0 = neckZ - .046 - .15 * t; wide = .062 * H * np.sin(np.pi * min(1, .32 + .68 * t)) ** .8 * (1 - .12 * t); rows.append([ray(tr, s * (.012 + .012 * (1 - t) + wide * u), z0 + .018 * u) + np.array([0, -.004 - .0055 * np.sin(np.pi * min(1, .15 + u)) - .001, 0]) for u in np.linspace(0, 1, 7)])
        P = grid(np.array(rows)); P.A['c'] = np.ones((len(P.V), 3)); outward(P, np.array([0, .2, neckZ - .1])); P = hem(P, .003, .0); P.A.update(carry(M, P.V, {'w': M.A['w']})); put('coat', 'body', P, 'leather', k)
    diag = [(.004 + .058 * H * t ** .7, zz) for t, zz in zip(np.linspace(0, 1, 26), np.linspace(lo + .004, neckZ - .2, 26))]; put('lining', 'body', follow(tr, M, diag, .0036, .0002), 'knit', k, color=(.02, .02, .02)); put('silver', 'body', follow(tr, M, diag, .0019, .0032, sides=4), '', k, .9, .25, (.62, .62, .64))
    for pts in ([(-.05, neckZ - .235), (-.115, neckZ - .205)], [(-.07, lo + .07), (-.118, lo + .125)], [(.088, lo + .07), (.13, lo + .125)]):
        a, b_ = np.array(pts) * [H, 1]; put('silver', 'body', follow(tr, M, [a + (b_ - a) * t for t in np.linspace(0, 1, 9)], .0017, .0012, sides=4), '', k, .9, .25, (.62, .62, .64))
    belt = lambda M: np.where(M.A['arm'][:, 0] > 0, -1, .017 - np.abs(M.A['o'][:, 2] - lo - .024)); put('coat', 'body', raised(M, belt(M), .0035), 'leather', k); p = ray(tr, .03, lo + .024); r = np.array([[np.sin(a) * .017, -.006, np.cos(a) * .019] for a in np.linspace(0, 2 * np.pi, 20, endpoint=False)]); q = tube(p + np.sign(r) * np.abs(r) ** .8 * np.abs(r).max() ** .2, .0022, 6, True); q.A.update(carry(M, q.V, {'w': M.A['w'], 'c': M.A['c']})); put('silver', 'body', q, '', k, .9, .22, (.65, .65, .67))
    inner = ring([(-.010, .003), (.004, .0035), (.014, .004), (.020, .0035), (.020, .0015), (-.006, .001)], M); put('lining', 'body', inner, 'knit', k, color=(.62, .60, .56))

if want('suit'):   # the racing suit, both halves
    M = cloth(top_edge(-.006, J['hips'][2] + .035, 2.02), lambda M: .0085 + .002 * ramp(1.0, 1.5, M.A['arm'][:, 0]), .055, 7800, cuff=1.88, bend=1.0, gap=.005); chest_only(M); tr = M.tree(); k = {'top': [4]}; hips = J['hips'][2] + .035
    cuffs, rest = cut(M, lambda M: M.A['arm'][:, 0] - 1.86); put('lining', 'body', cuffs, 'knit', k, color=(.02, .02, .025)); sleeve, body = cut(rest, armhole)
    under, over = cut(sleeve, lambda M: -.55 - M.A['arm'][:, 1]); a, over = cut(over, lambda M: .06 - np.abs(M.A['arm'][:, 0] - .56)); pad = lambda M: .30 - M.A['arm'][:, 0]; ep, over = clip(over, pad(over))
    put('stripe', 'body', under, 'cloth', k); put('stripe', 'body', a, 'cloth', k); put('stripe', 'body', ep, 'cloth', k); put('coat', 'body', over, 'cloth', k)
    side = lambda M: np.abs(M.A['o'][:, 0]) - (.118 if MAN else .098) - .10 * np.maximum(0, M.A['o'][:, 2] - J['chest'][2]) - .05 * np.maximum(0, J['chest'][2] - M.A['o'][:, 2]); s_, mid = cut(body, side); belt, mid = cut(mid, lambda M: .021 - np.abs(M.A['o'][:, 2] - waist)); belt2, s_ = cut(s_, lambda M: .021 - np.abs(M.A['o'][:, 2] - waist))
    put('stripe', 'body', s_, 'cloth', k); put('coat', 'body', mid, 'cloth', k)
    for q in (belt, belt2): q = lift(q, .0022); put('coat', 'body', q, 'cloth', k, color=(.72, .72, .72))
    C = ring([(-.008, .0145), (.004, .0125), (.018, .0085), (.036, .0085), (.040, .007), (.038, .005), (.02, .005), (-.006, .006)], M, front=.2); put('coat', 'body', C, 'cloth', k); tab = ring([(.014, .0095), (.016, .0110), (.032, .0106), (.035, .0092)], M, front=.2); th = np.arctan2(tab.V[:, 0], -(tab.V[:, 1] - base[1])); tab = clip(tab, .42 - np.abs(th - .18))[0]; put('stripe', 'body', tab, 'cloth', k)
    zipper(M, tr, hips + .004, top_of(M), k);
    put('stripe', 'body', patch(tr, M, .035 * H, .10 * H, neckZ - .165, neckZ - .137), 'cloth', k); put('coat', 'body', patch(tr, M, .042 * H, .093 * H, neckZ - .157, neckZ - .145, .0018), 'cloth', k); put('stripe', 'body', patch(tr, M, -.10 * H, -.045 * H, neckZ - .16, neckZ - .143, slant=.006), 'cloth', k); put('stripe', 'body', patch(tr, M, -.095 * H, -.055 * H, neckZ - .175, neckZ - .167, slant=.003), 'cloth', k); put('stripe', 'body', patch(tr, M, -.07 * H, .07 * H, J['chest'][2] + .055, J['chest'][2] + .09, slant=.0), 'cloth', k)
    put('coat', 'body', patch(tr, M, -.055 * H, .055 * H, J['chest'][2] + .064, J['chest'][2] + .081, .002), 'cloth', k)

def legs_edge(top, ankle): return lambda M: np.minimum.reduce([top - M.A['o'][:, 2] - .25 * M.A['o'][:, 1], np.where(M.A['leg'][:, 0] > 0, (ankle - M.A['leg'][:, 0]) * .4, 1), np.where(M.A['arm'][:, 0] > 0, -1, 1)])
def waistband(M, k, role, grain): b_, r = cut(M, lambda M: M.A['o'][:, 2] + .25 * M.A['o'][:, 1] - (waist - .04)); b_ = lift(b_, .002); put(role, 'body', b_, grain, k, color=(.82, .82, .82)); return r
if want('slim'):   # 0 jeans, 3 chinos, 4 washed jeans, 5 burgundy
    M = cloth(legs_edge(waist, 1.985), lambda M: .0055 + .006 * ramp(.1, .9, M.A['leg'][:, 0]) + .016 * ramp(1.2, 1.8, M.A['leg'][:, 0]), .045, 5600, boots, drop=.035, bend=1.2, gap=.004); k = {'trousers': [0, 3, 4, 5]}; tr = M.tree(); r = waistband(M, k, 'denim', 'denim')
    seam, r = cut(r, lambda M: np.where((M.A['leg'][:, 0] > 0) & (M.A['leg'][:, 1] > 0), .0016 - np.abs(M.A['leg'][:, 2]) * .075, -1)); put('denim', 'body', seam, 'denim', k, color=(1.25, 1.2, 1.15)); put('denim', 'body', r, 'denim', k)
    for s in (-1, 1): put('denim', 'body', follow(tr, M, [(s * x, waist - y) for x, y in ((.055, .04), (.062, .065), (.082, .085), (.108, .092))], .0017, .0002, sides=5), 'denim', k, color=(.5, .5, .5))
    back = lambda M: np.minimum.reduce([M.A['o'][:, 1] - .03, .058 * 1 - np.abs(np.abs(M.A['o'][:, 0]) - .083), waist - .075 - M.A['o'][:, 2], M.A['o'][:, 2] - (waist - .205) - .3 * np.maximum(0, .035 - np.abs(np.abs(M.A['o'][:, 0]) - .083) * -1 - .07)]); put('denim', 'body', raised(M, back(M), .0022), 'denim', k, color=(.95, .95, .95))
if want('loose'):   # 1 cargo, 2 joggers
    M = cloth(legs_edge(waist, 1.99), lambda M: .006 + .015 * ramp(.0, .7, M.A['leg'][:, 0]) + .012 * ramp(1.2, 1.8, M.A['leg'][:, 0]), .085, 5600, boots, drop=.03, bend=.8, gap=.004); k = {'trousers': [1]}; r = waistband(M, k, 'denim', 'cloth'); put('denim', 'body', r, 'cloth', k); tr = M.tree()
    for lo, hi, high in ((.42, .86, .011), (.74, .88, .015)): put('denim', 'body', raised(M, np.where(M.A['leg'][:, 0] > 0, np.minimum((M.A['leg'][:, 0] - lo) * .42, np.minimum((hi - M.A['leg'][:, 0]) * .42 if hi < .87 else (.86 - M.A['leg'][:, 0]) * .42, (.72 - np.abs(leg_angle(M))) * .085)), -1), high) if high < .012 else raised(M, np.where(M.A['leg'][:, 0] > 0, np.minimum((M.A['leg'][:, 0] - .40) * .42, np.minimum((.53 - M.A['leg'][:, 0]) * .42, (.76 - np.abs(leg_angle(M))) * .085)), -1), high), 'cloth', k, color=(.95, .95, .95) if high < .012 else (.88, .88, .88))
    k = {'trousers': [2]}; r = waistband(M, k, 'denim', 'knit'); J2 = r.copy(); sq = ramp(1.68, 1.84, J2.A['leg'][:, 0])   # gathered at the ankle
    gather(J2, sq * .9, .0135); c_, r = cut(J2, lambda M: M.A['leg'][:, 0] - 1.83); put('denim', 'body', c_, 'knit', k, color=(.8, .8, .8)); st, r = cut(r, lambda M: np.where((M.A['leg'][:, 0] > 0) & (M.A['leg'][:, 1] > 0), .011 - np.abs(M.A['leg'][:, 2]) * .075, -1)); put('stripe', 'body', st, 'cloth', k); put('denim', 'body', r, 'cloth', k)
if want('suit'):
    M = cloth(legs_edge(waist + .02, 1.97), lambda M: .0055 + .006 * ramp(.1, .9, M.A['leg'][:, 0]) + .009 * ramp(1.4, 1.9, M.A['leg'][:, 0]), .055, 5600, boots, drop=.02, bend=1.0, gap=.004); k = {'trousers': [6]}
    side, r = cut(M, lambda M: np.where(M.A['leg'][:, 0] > 0, (M.A['leg'][:, 1] - .74) * .08, np.abs(M.A['o'][:, 0]) - .152 + .040 * ramp(J['thighL'][2], waist, M.A['o'][:, 2]))); kn = lambda M: np.where(M.A['leg'][:, 0] > 0, np.minimum((M.A['leg'][:, 2] - .45) * .08, .055 - np.abs(M.A['leg'][:, 0] - .97) * .42), -1); pad, r = clip(r, kn(r)); pad = lift(pad, .002)
    put('stripe', 'body', side, 'cloth', k); put('coat', 'body', r, 'cloth', k); put('coat', 'body', pad, 'cloth', k, color=(.7, .7, .7))

# ---- shoes, shaped over the left foot and mirrored
def mirrored(M):
    R = M.copy(); R.V = R.V * [-1, 1, 1]; R.T = R.T[:, ::-1]
    if 'n' in R.A: R.A['n'] = R.A['n'] * [-1, 1, 1]
    w = R.A['w']; R.A['w'] = np.concatenate([w[:, :3], w[:, 9:15], w[:, 3:9], w[:, [16, 15]]], 1); return R
def both(role, part, M, *a, **k): put(role, part, M, *a, **k); put(role, part, mirrored(M), *a, **k)
F0 = Mesh(V, T[(V[T][:, :, 2].max(1) < .3) & (V[T][:, :, 0].min(1) > 0)], w=W, n=BN).tidy(); low = F0.V[F0.V[:, 2] < .05]; ank = J['footL']; toe = low[low[:, 1].argmin()]; heel = low[low[:, 1].argmax()]
fwd = unit(np.array([[toe[0] - heel[0] - .012, toe[1] - heel[1], 0]]))[0]; lat = np.array([-fwd[1], fwd[0], 0.]); lat *= np.sign(lat[0]); L = (low @ fwd).max() - (low @ fwd).min(); t00 = (low @ fwd).min(); mid = ((low @ lat).max() + (low @ lat).min()) / 2
def foot(P): return np.stack([(P @ fwd - t00) / L, P @ lat - mid, P[:, 2]], 1)      # 0 heel .. 1 toe, sideways (+ outside), up
def world(f): f = np.atleast_2d(np.asarray(f, float)); return np.outer(f[:, 0] * L + t00, fwd) + np.outer(f[:, 1] + mid, lat) + np.outer(f[:, 2], [0, 0, 1])
def upper(top, fat, points=1500, shaft=0):
    """The foot, grown, toes closed into one, cut open at the ankle."""
    M = Mesh(F0.V, F0.T, n=F0.A['n']); f = foot(M.V); M.V = M.V + M.A['n'] * (fat + .003 * ramp(.6, .95, f[:, 0]))[:, None]; M = clip(M, top + .03 - M.V[:, 2])[0]
    o = M.object('u'); import bmesh; bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = .0045; me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles(); M = Mesh([v.co[:] for v in me.vertices], [t.vertices[:] for t in me.loop_triangles]); bpy.data.objects.remove(o)
    f = foot(M.V); toes = ramp(.55, .8, f[:, 0]); M.V = M.smooth(M.V, 26, .5, .12 + .88 * toes); f = foot(M.V); f[:, 0] += .035 * ramp(.6, 1, f[:, 0]) - .012 * ramp(.12, 0, f[:, 0]); f[:, 2] += .008 * ramp(.7, .95, f[:, 0]) * ramp(.0, .03, f[:, 2]); f[:, 2] = np.maximum(f[:, 2], .001); M.V = world(f); M.V = M.smooth(M.V, 3)
    M = thin(clip(M, top + .012 - M.V[:, 2])[0], points); M.A['c'] = np.ones((len(M.V), 3)); w = np.zeros((len(M.V), 17)); s = ramp(J['footL'][2] + .005, J['footL'][2] + .07, M.V[:, 2]); w[:, 8] = 1 - s; w[:, 7] = s; M.A['w'] = w; return M
def sole(U, rows, tread=0, spring=.010, points=72, lug=26):
    f = foot(U.V); f = f[f[:, 2] < .032]; a = np.arctan2(f[:, 1], (f[:, 0] - .5) * L); r = np.hypot(f[:, 1], (f[:, 0] - .5) * L); A = np.linspace(-np.pi, np.pi, points, endpoint=False); R = np.array([r[np.abs((a - q + np.pi) % (2 * np.pi) - np.pi) < .09].max() for q in A])
    for _ in range(3): R = (R * 2 + np.roll(R, 1) + np.roll(R, -1)) / 4
    out = []
    for i, (e, h) in enumerate(rows):
        t = .5 + np.cos(A) * (R + e) / L; g = tread * (np.sin(A * lug) > 0) if i < 2 else 0; out.append(world(np.stack([t, np.sin(A) * (R + e + g), h + spring * ramp(.72, 1.04, t)], 1)))
    out = [world(np.stack([.5 + np.cos(A) * .02, np.sin(A) * .004, np.full(points, rows[0][1])], 1))] + out; M = grid(np.array(out), True); outward(M, world([[.5, 0, 0]])[0]); M.A['c'] = np.ones((len(M.V), 3)); return stiff(M, 'footL')
def laces(U, tr, k, t0_, t1, n, role='stripe', wide=.019, color=(1, 1, 1)):
    for i in range(n):
        t = t0_ + (t1 - t0_) * i / (n - 1); P = []
        for u in np.linspace(-1, 1, 9):
            x = world([[t + .018 * u * (1 if i % 2 else -1), u * wide * (1 + .2 * i / n), .25]])[0]; h = tr.ray_cast(Vector(x), Vector((0, 0, -1))); P.append(np.array(h[0]) + [0, 0, .0022] if h[0] is not None else x)
        both(role, 'feet', stiff(light(tube(P, .0024, 6), np.ones(9 * 6)), 'footL'), 'cloth', k, color=color)
def shoe(k, top, fat, rows, sole_color, panels, **s):
    U = upper(top, fat); Q = sole(U, rows, **s); Uf = foot(U.V); U.V = U.V + np.array([0, 0, 1]) * (.010 * ramp(.72, 1.04, Uf[:, 0]) * ramp(.05, 0, Uf[:, 2]))[:, None]; U = clip(U, top - U.V[:, 2] + .16 * (foot(U.V)[:, 0] - .2) * (foot(U.V)[:, 0] < .5) * (top < .11) + .04 * (top < .11) * ramp(.45, .35, foot(U.V)[:, 0]) * 0)[0]
    U.A['n'] = U.normals(True); n = len(U.V); U = hem(U, .005, .02, lambda P: P[:, 2] > .035); U.A['n'][n:] = U.normals()[n:]; light(U, 1 - .35 * ramp(.03, .0, U.V[:, 2])); U.A['f'] = foot(U.V); both('sole', 'feet', Q, 'leather', k, rough=.75, color=sole_color); return U, U.tree()
if want('shoes'):
    white, black = (.80, .79, .76), (.03, .03, .034)
    # trainers: white, red, blue
    k = {'shoes': [0, 3, 5]}; U, tr = shoe(k, .082, .0062, [(-.004, -.024), (.002, -.022), (.0045, -.014), (.004, -.002), (.0015, .004), (-.004, .005)], white, 0)
    f = lambda M: M.A['f']; tongue, r = cut(U, lambda M: np.minimum.reduce([.017 + .006 * (.62 - f(M)[:, 0]) - np.abs(f(M)[:, 1]), .70 - f(M)[:, 0], f(M)[:, 0] - .2, f(M)[:, 2] - .045])); back, r = cut(r, lambda M: np.minimum(.20 - f(M)[:, 0] - .35 * np.maximum(0, .05 - f(M)[:, 2]), f(M)[:, 2] - .012)); cap, r = cut(r, lambda M: f(M)[:, 0] - .84 + 1.6 * np.maximum(0, f(M)[:, 2] - .035)); sw, r = cut(r, lambda M: np.minimum(.0065 - np.abs(f(M)[:, 2] - .030 - .10 * (.62 - f(M)[:, 0])), np.minimum(.68 - f(M)[:, 0], f(M)[:, 0] - .26) * .1)); eye, r = cut(r, lambda M: np.minimum.reduce([.027 + .008 * (.62 - f(M)[:, 0]) - np.abs(f(M)[:, 1]), .73 - f(M)[:, 0], f(M)[:, 2] - .045]))
    sw = lift(sw, .0009); both('lining', 'feet', tongue, 'knit', k, color=(.10, .10, .11)); both('lining', 'feet', back, 'leather', k, color=(.06, .06, .07)); both('shoe', 'feet', cap, 'leather', k, color=(.86, .86, .86)); both('stripe', 'feet', sw, 'leather', k); both('shoe', 'feet', eye, 'leather', k, color=(.8, .8, .8)); both('shoe', 'feet', r, 'cloth', k); laces(U, tr, k, .47, .68, 5, 'sole', color=(.82, .81, .78))
    # everyday racing boots: ankle high, thin sole, strap
    k = {'shoes': [1]}; U, tr = shoe(k, .150, .0052, [(-.004, -.024), (0, -.022), (.002, -.010), (.002, .003), (-.001, .007), (-.005, .008)], black, 0, spring=.012)
    strap, r = cut(U, lambda M: .013 - np.abs(f(M)[:, 2] - .118)); tongue, r = cut(r, lambda M: np.minimum.reduce([.014 - np.abs(f(M)[:, 1]), .64 - f(M)[:, 0], f(M)[:, 0] - .2, f(M)[:, 2] - .045])); lo, r = cut(r, lambda M: np.maximum(.024 - f(M)[:, 2], (f(M)[:, 0] - .80) * .2)); strap = lift(strap, .003); both('stripe', 'feet', strap, 'leather', k); both('lining', 'feet', tongue, 'knit', k, color=(.05, .05, .055)); both('shoe', 'feet', lo, 'leather', k, color=(.7, .7, .7)); both('shoe', 'feet', r, 'leather', k); laces(U, tr, k, .45, .63, 5, 'lining', .014, (.12, .12, .13))
    # loafers
    k = {'shoes': [2]}; U, tr = shoe(k, .060, .0048, [(-.004, -.024), (.001, -.023), (.0025, -.014), (.0025, .001), (-.001, .004), (-.005, .005)], (.05, .035, .025), 0, spring=.006)
    U2, _ = cut(U, lambda M: np.maximum(.052 + .02 * ramp(.1, 0, f(M)[:, 0]) - f(M)[:, 2], (f(M)[:, 0] - .56) * .2)); band, r = cut(U2, lambda M: np.minimum(.018 - np.abs(f(M)[:, 0] - .625) * L * .42, 1 + 0 * M.V[:, 0])); band = lift(band, .0015); moc, r = cut(r, lambda M: .0012 - np.abs(np.hypot((f(M)[:, 0] - .70) * L * .55, f(M)[:, 1]) - .031) * (f(M)[:, 0] > .64) - 1 * (f(M)[:, 0] <= .64)); both('shoe', 'feet', band, 'leather', k, color=(.75, .75, .75)); both('shoe', 'feet', moc, 'leather', k, color=(.35, .35, .35)); both('shoe', 'feet', r, 'leather', k)
    # hiking boots
    k = {'shoes': [4]}; U, tr = shoe(k, .158, .0088, [(-.004, -.026), (.004, -.025), (.006, -.010), (.0065, .006), (.004, .014), (-.003, .016)], (.045, .04, .036), 0, tread=.0035, spring=.008)
    tongue, r = cut(U, lambda M: np.minimum.reduce([.015 - np.abs(f(M)[:, 1]), .66 - f(M)[:, 0], f(M)[:, 0] - .2, f(M)[:, 2] - .045])); cap, r = cut(r, lambda M: np.maximum(f(M)[:, 0] - .84 + 1.2 * np.maximum(0, f(M)[:, 2] - .04), (.026 - f(M)[:, 2]) * 3)); collar, r = cut(r, lambda M: f(M)[:, 2] - .135); collar = lift(collar, .002); both('lining', 'feet', tongue, 'knit', k, color=(.07, .06, .05)); both('lining', 'feet', cap, 'leather', k, color=(.06, .05, .045)); both('lining', 'feet', collar, 'knit', k, color=(.08, .07, .06)); both('shoe', 'feet', r, 'leather', k); laces(U, tr, k, .45, .65, 5, 'stripe', .017)
    # professional racing shoes: in the suit's colours
    k = {'shoes': [6]}; U, tr = shoe(k, .160, .0045, [(-.004, -.024), (0, -.022), (.0018, -.012), (.0018, .001), (-.002, .005), (-.005, .006)], black, 0, spring=.014)
    side, r = cut(U, lambda M: np.minimum.reduce([f(M)[:, 1] * np.sign(f(M)[:, 1]) - .014, .024 + .10 * (.72 - f(M)[:, 0]) - f(M)[:, 2], .80 - f(M)[:, 0]])); strap, r = cut(r, lambda M: .012 - np.abs(f(M)[:, 2] - .126 - .10 * (f(M)[:, 0] - .3))); tongue, r = cut(r, lambda M: np.minimum.reduce([.013 - np.abs(f(M)[:, 1]), .60 - f(M)[:, 0], f(M)[:, 0] - .2, f(M)[:, 2] - .045])); toe_, r = cut(r, lambda M: f(M)[:, 0] - .80 + .9 * np.maximum(0, f(M)[:, 2] - .03)); strap = lift(strap, .0025)
    both('stripe', 'feet', side, 'leather', k); both('stripe', 'feet', strap, 'cloth', k); both('lining', 'feet', tongue, 'knit', k, color=(.03, .03, .033)); both('coat', 'feet', toe_, 'leather', k, color=(.6, .6, .6)); both('coat', 'feet', r, 'leather', k); laces(U, tr, k, .45, .60, 4, 'lining', .013, (.6, .6, .6))
    S_ = Mesh(F0.V + F0.A['n'] * .0022, F0.T, w=F0.A['w'], n=F0.A['n']); S_ = thin(clip(S_, np.minimum(S_.V[:, 2] - .035, .20 - S_.V[:, 2]) - .3 * np.maximum(0, foot(S_.V)[:, 0] - .62))[0], 420); S_.A['n'] = S_.normals(); light(S_, np.ones(len(S_.V))); both('lining', 'feet', S_, 'knit', {'shoes': [0, 2, 3, 5]}, color=(.055, .055, .06))

# ---- hands: one open, one closed round the rim (radius 1.5 cm, along x, through the origin)
def quat(axis_, a): s = np.sin(a / 2); return np.array([np.cos(a / 2), *(np.asarray(axis_) * s)])
def qmul(a, b): w1, x1, y1, z1 = a; w2, x2, y2, z2 = b; return np.array([w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2, w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2, w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2])
def qrot(q, v): v = np.asarray(v, float); u = q[1:]; t = 2 * np.cross(np.broadcast_to(u, v.shape), v); return v + q[0] * t + np.cross(np.broadcast_to(u, v.shape), t)
def between(a, b): a, b = unit(np.array([a]))[0], unit(np.array([b]))[0]; q = np.array([1 + a @ b, *np.cross(a, b)]); return q / np.linalg.norm(q)
FJ = D[G + '_fj'].astype(float); hand = (W[:, 5] > .02) | ((As > 1.72) & (V[:, 0] > 0)); HM = Mesh(V, T[hand[T].all(1)], f=Fw, n=BN, o=V, arm=B.A['arm'], w=W).tidy()
wr, idx, midk, pinky = J['handL'], FJ[3], FJ[6], FJ[12]; Fd = unit((midk * .6 + (idx + pinky) * .2 - wr)[None])[0]; X = -unit((idx - pinky - Fd * ((idx - pinky) @ Fd))[None])[0]; Y = -Fd; Z = np.cross(X, Y); R3 = np.stack([X, Y, Z])   # rows: into the hand's own axes
def own(P): return (np.asarray(P) - wr) @ R3.T
rest = own(HM.V); JF = own(FJ).reshape(5, 3, 3); nrm = HM.A['n'] @ R3.T
tips = []
for k in range(5): m = Fw_ = HM.A['f'][:, 1 + k * 3 + 2] > .8; e = JF[k][2] - JF[k][1]; q = rest[m]; tips.append(q[(q @ e).argmax()] * .82 + JF[k][2] * .18)
print('HAND wrist->knuckles', JF[:, 0].round(3).tolist(), 'palm looks', nrm[(HM.A['f'][:, 0] > .95)].mean(0).round(2), flush=True)
def pose(place, bend):
    """Turns every finger bone; bend(k, joints) gives the new joints of a finger. Dual quaternions keep the knuckles round."""
    off = place - np.array([0, 0, 0]); Q = [np.array([1., 0, 0, 0])]; P0 = [np.zeros(3)]; P1 = [off]
    for k in range(5):
        old = np.array([*JF[k], tips[k]]); new = bend(k, old + off)
        for i in range(3): Q.append(between(old[i + 1] - old[i], new[i + 1] - new[i])); P0.append(old[i]); P1.append(new[i])
    Q = np.array(Q); Q[Q[:, 0] < 0] *= -1; t = np.array([b_ - qrot(q, a) for q, a, b_ in zip(Q, P0, P1)]); Dq = np.array([.5 * qmul(np.array([0, *u]), q) for q, u in zip(Q, t)]); f = HM.A['f']; a, d = f @ Q, f @ Dq; n = np.linalg.norm(a, axis=1, keepdims=True); a /= n; d /= n
    def rot(v): u = a[:, 1:]; t_ = 2 * np.cross(u, v); return v + a[:, :1] * t_ + np.cross(u, t_)
    return rot(rest) + 2 * (a[:, :1] * d[:, 1:] - d[:, :1] * a[:, 1:] + np.cross(a[:, 1:], d[:, 1:])), rot(nrm)
def circle(p, l, r, lower=True):
    """The point at distance l from p and r from the bar, further round."""
    d = np.hypot(p[1], p[2]); a0 = np.arctan2(-p[1], p[2]); c = np.clip((d * d + r * r - l * l) / (2 * d * r), -1, 1); a = a0 + np.arccos(c); return np.array([p[0], -np.sin(a) * r, np.cos(a) * r])
def wrap(k, j):
    if k == 0:   # the thumb goes over the bar from the other side
        a = j[0]; l = [np.linalg.norm(j[i + 1] - j[i]) for i in range(3)]; b_ = a + unit((np.array([-.026, -.030, -.016]) - 0 * a)[None])[0] * l[0]; goal = np.array([b_[0] - .030, -.008, -.0245]); c = b_ + unit((goal - b_)[None])[0] * l[1]; e = c + unit((np.array([c[0] - .012, -.024, -.020]) - c)[None])[0] * l[2]; return np.array([a, b_, c, e])
    l = [np.linalg.norm(j[i + 1] - j[i]) for i in range(3)]; out = [j[0]]
    for i, r in enumerate((.0262, .0245, .0225)): p = circle(out[-1], l[i], r); p[0] = out[-1][0] + (j[0][0] * -.10 - 0) * (i == 0) * .5; out.append(p)
    return np.array(out)
def relax(k, j):
    out = [j[0]]; a = 0
    for i in range(3): a += (.20, .26, .18)[i] * (1 + .12 * k) * (.35 if k == 0 else 1); d = j[i + 1] - j[i]; q = quat([1., 0, 0], a); out.append(out[-1] + qrot(q, d))
    return np.array(out)
mean = JF[1:, 0].mean(0); place = np.array([-mean[0], .016 - mean[1], .0275 - mean[2]]); WR = place.copy()
def web(P): return np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1)
def hands(P, Np, part, space):
    """Bare hands, plain gloves and racing gloves, both sides."""
    M0 = Mesh(P, HM.T, f=HM.A['f'], n=unit(Np), r=rest, arm=HM.A['arm'], w=HM.A['w']); light(M0, shade(M0, [M0.tree()], .03, .5)); s = M0.A['arm'][:, 0]
    def send(role, M, k, grain, color=(1, 1, 1), rough=.6):
        if not len(M.T): return
        for side in (0, 1):
            Q = M.copy()
            if side: Q.V = Q.V * [-1, 1, 1]; Q.A['n'] = Q.A['n'] * [-1, 1, 1]; Q.T = Q.T[:, ::-1]
            if part == 'grip': stiff(Q, 'gripR' if side else 'gripL'); Q.own = True
            elif side: w = Q.A['w']; Q.A['w'] = np.concatenate([w[:, :3], w[:, 9:15], w[:, 3:9], w[:, [16, 15]]], 1)
            put(role, part, Q, grain, k, rough=rough, color=color); pieces[-1]['own'] = part == 'grip'
    skin_ = thin(clip(M0, 2.10 - np.where(M0.A['f'][:, 0] > .999, 0, 0) - 0 * s)[0], 1750); skin_.A['n'] = unit(skin_.A['n'])
    tip = np.max([skin_.A['f'][:, 3 + 3 * k] for k in range(5)], 0); red = ramp(.3, 1, tip) * .10; kn = np.max([skin_.A['f'][:, 1 + 3 * k] * skin_.A['f'][:, 2 + 3 * k] * 4 for k in range(5)], 0) * .10; skin_.A['c'] = skin_.A['c'] * np.stack([1 - .3 * kn, 1 - red - kn, 1 - red - kn], 1); send('skin', skin_, {'gloves': [0]}, 'skin', rough=.52)
    def glove(fat, cuff, points):
        g = M0.copy(); g.V = g.V + g.A['n'] * (fat + .0035 * ramp(1.86, 1.80, s) * 0)[:, None] if np.ndim(fat) else g.V + g.A['n'] * fat; g = g if part == 'x' else g; g = Mesh(g.V, g.T, **g.A); g.V = g.smooth(g.V, 1); g = thin(g, points); g.A['n'] = unit(g.A['n']); g = clip(g, (g.A['arm'][:, 0] - cuff) * .2)[0]; n = len(g.V); g = hem(g, .002, .006); g.A['n'][n:] = g.normals()[n:]; return g
    palm = lambda M: -M.A['r'][:, 2]   # not used for cutting fingers
    fing = lambda M: M.A['f'][:, 1:].sum(1)
    g = glove(.0017, 1.87, 1900); k = {'gloves': [1, 2, 3, 4, 5]}; rim, r = cut(g, lambda M: 1.905 - M.A['arm'][:, 0]); send('glove', rim, k, 'knit', (.6, .6, .6)); strap, r = cut(r, lambda M: .022 - np.abs(M.A['arm'][:, 0] - 1.955)); strap = lift(strap, .0014); send('glove', strap, k, 'leather', (.72, .72, .72))
    back, r = cut(r, lambda M: np.minimum.reduce([M.A['r'][:, 2] - (JF[1:, 0, 2].mean() - .006), .034 - np.abs(M.A['r'][:, 0] - JF[1:, 0, 0].mean()), .070 - np.abs(M.A['r'][:, 1] + .052) * 1.6])); send('glove', back, k, 'cloth', (.85, .85, .85)); send('glove', r, k, 'leather')
    # Racing gloves: long cuff over the sleeve, dark suede palm, padded knuckles, a strap, outside seams.
    fat = .0021 + .010 * ramp(1.93, 1.80, s); g = glove(fat, 1.735, 3600); k = {'gloves': [6]}; rf = lambda M: M.A['r']; up_ = JF[1:, 0, 2].mean()
    pal, r = cut(g, lambda M: np.minimum((M.A['arm'][:, 0] - 1.99) * .2, -(M.A['inner'] if 'inner' in M.A else inner(M)))); send('lining', pal, k, 'leather', (.028, .028, .032), .9)
    edge, r = cut(r, lambda M: 1.775 - M.A['arm'][:, 0]); send('stripe', edge, k, 'cloth'); st, r = cut(r, lambda M: .030 - np.abs(M.A['arm'][:, 0] - 1.965)); st = lift(st, .0018); send('stripe', st, k, 'cloth'); pads = lambda M: np.max([.0095 - np.linalg.norm((M.A['r'] - (JF[q][0] + [0, .002, .010])) * [1, .62, .55], axis=1) for q in range(1, 5)], 0); pd, r = cut(r, pads); pd = lift(pd, .0016); send('coat', pd, k, 'leather', (.62, .62, .62)); bar, r = cut(r, lambda M: np.minimum(.0055 - np.abs(M.A['r'][:, 1] + .043 - .45 * M.A['r'][:, 0]), .030 - np.abs(M.A['r'][:, 0] - .004))); send('stripe', bar, k, 'cloth')
    send('coat', r, k, 'cloth')
def inner(M):
    """+ on the back of the hand and fingers, - on the palm side, in the hand's resting shape."""
    r = M.A['r']; f = M.A['f']; c = np.zeros((len(r), 3));
    for q in range(5):
        for i in range(3): a = JF[q][i]; b_ = JF[q][i + 1] if i < 2 else tips[q]; d = b_ - a; t = np.clip((r - a) @ d / (d @ d), 0, 1); c += f[:, [1 + q * 3 + i]] * (a + t[:, None] * d)
    pz = JF[1:, 0].mean(0) * np.clip(r[:, 1:2] / JF[1:, 0, 1].mean(), -1, 1.2); pz[:, 0] = r[:, 0]; pz[:, 1] = r[:, 1]; c += f[:, [0]] * pz; e = r - c; thumb = f[:, 1:4].sum(1); return (e[:, 2] - thumb * e[:, 0] * -.6) + .001
if want('hands'):
    P, Np = pose(place, wrap); hands(P, Np, 'grip', 'own'); P2, N2 = pose(np.zeros(3), relax); hands(P2 @ R3 + wr, N2 @ R3, 'open', 'body')

# ---- faces, eyes, lashes and the neck
lines = {}
if want('head'):
    HV, HT, HMt, HU = D[G + '_heads'].astype(float), D[G + '_headt'], D[G + '_headm'], D[G + '_headuv']; HW = D[G + '_headw']
    def split(tri, uv):
        """Points that sit on a seam of the texture become two."""
        key = np.concatenate([tri.reshape(-1, 1), np.round(uv.reshape(-1, 2) * 8192)], 1); u, first, at = np.unique(key, axis=0, return_index=True, return_inverse=True); return tri.reshape(-1)[first], at.ravel().reshape(-1, 3), uv.reshape(-1, 2)[first]
    sk = HMt == 0; o = Mesh(HV[0], HT[sk]).object('h'); me = o.data; ul = me.uv_layers.new(name='u'); ul.data.foreach_set('uv', HU[sk].reshape(-1).astype(np.float32)); y, z_ = HV[0][:, 1], HV[0][:, 2]
    g = o.vertex_groups.new(name='k'); keep = 1 - .75 * ramp(-.03, -.07, y) * ramp(J['head'][2] - .02, J['head'][2] + .02, z_)
    for i, q in enumerate(keep): g.add([i], float(q), 'REPLACE')
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = .20; m.vertex_group = 'k'; m.vertex_group_factor = .4; ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); me.calc_loop_triangles(); P = np.array([v.co for v in me.vertices]); tri = np.array([t.vertices for t in me.loop_triangles]); lu = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', lu); uv = lu.reshape(-1, 2)[np.array([t.loops for t in me.loop_triangles])]; ev.to_mesh_clear(); bpy.data.objects.remove(o)
    high = Mesh(HV[0], HT[sk]); at = carry(high, P, {**{'p%d' % k: HV[k] for k in range(4)}, **{'n%d' % k: Mesh(HV[k], HT[sk]).normals() for k in range(4)}, 'hw': HW.astype(float)}); print('HEAD', len(P), flush=True)
    src, tri, uv = split(tri, uv); cutZ = J['head'][2] - .012
    lipsm = bpy.data.images.load(argv[2]) if len(argv) > 2 and argv[2].endswith('.png') else None
    for k in range(4):
        M = Mesh(at['p%d' % k][src], tri, n=unit(at['n%d' % k][src]), uv=uv, hw=at['hw'][src]); plain = Mesh(at['p%d' % k], tri * 0 + src[tri]); light(M, shade(plain, [plain.tree()], .035, .55)[src])
        w = np.zeros((len(M.V), 17)); a = ramp(neckZ - .012, cutZ - .002, M.V[:, 2]) ; w[:, 2] = a; w[:, 1] = 1 - a; M.A['w'] = w; face, neck = clip(M, M.V[:, 2] - cutZ); neck = clip(neck, M_ := neck.V[:, 2] - (neckZ - .05) - .42 * neck.V[:, 1])[0]; put('skin', 'head', face, 'face', {'face': [k]}); put('skin', 'neck', neck, 'face', {'face': [k]})
        # Eyes: the white is a ball, the front bulges a little.
        lines['eye%d' % k] = []
        for q, mt in enumerate((3, 4)):
            tt = HT[HMt == mt]; E = Mesh(HV[k], tt).tidy(); b_ = E.V[E.V[:, 1] > np.median(E.V[:, 1])]; A_ = np.c_[2 * b_, np.ones(len(b_))]; s_ = np.linalg.lstsq(A_, (b_ ** 2).sum(1), rcond=None)[0]; c = s_[:3]; r = np.sqrt(s_[3] + c @ c); E = clip(E, c[1] + .002 - E.V[:, 1])[0]; E.A['uv'] = np.stack([(E.V[:, 0] - c[0]) / r, (E.V[:, 2] - c[2]) / r], 1); E.A['c'] = np.ones((len(E.V), 3)); lines['eye%d' % k].append([*(web(c[None])[0] + [0, LIFT, 0]).round(5).tolist(), round(float(r), 5)]); put('iris', 'head', stiff(E, 'head'), 'eye', {'face': [k]}, rough=.06)
        tt = HMt == 6; src2, tr2, uv2 = split(HT[tt], HU[tt]); Lm = Mesh(HV[k][src2], tr2, uv=uv2, c=np.ones((len(src2), 3))).tidy(); put('lash', 'head', stiff(Lm, 'head'), 'lash', {'face': [k]}, color=(.012, .01, .01))
        full = Mesh(at['p%d' % k], src[tri]); lines['head%d' % k] = len(pieces); pieces.append(dict(role='source', part='source', grain='', when={}, metal=0, rough=0, color=[0, 0, 0], opacity=1, M=stiff(full, 'head'), N=full.normals())); lines['head%d' % k] = len(pieces) - 1

# ---- write
blob, at, man = [], 0, []
def add(a):
    global at
    b_ = np.ascontiguousarray(a).tobytes(); blob.append(b_); r = [at, len(b_)]; at += len(b_); return r
for p in pieces:
    M = p.pop('M'); N = p.pop('N'); own_ = p.pop('own', False); P = M.V.copy() if own_ else web(M.V) + [0, LIFT, 0]; Nn = N if own_ else web(N); w = M.A.get('w', np.eye(17)[np.ones(len(M.V), int)]); o2 = np.argsort(-w, axis=1)[:, :2]; r = np.arange(len(w)); w0, w1 = w[r, o2[:, 0]], w[r, o2[:, 1]]
    p.update(pos=add(P.astype(np.float32)), nrm=add(Nn.astype(np.float32)), idx=add(M.T.astype(np.uint32)), bone=add(o2.astype(np.uint8)), weight=add(np.round(w1 / np.maximum(1e-6, w0 + w1) * 255).astype(np.uint8)), points=len(M.V))
    if 'c' in M.A: p['col'] = add(M.A['c'].astype(np.float32))
    if 'uv' in M.A: p['uv'] = add(M.A['uv'].astype(np.float32))
    man.append(p)
jo = {k: (web(v[None])[0] + [0, LIFT, 0]).round(5).tolist() for k, v in J.items()}
json.dump(dict(joints=jo, grip=[*WR.round(5).tolist(), *unit((R3 @ (J['foreL'] - wr))[None])[0].round(4).tolist()], lines=lines, pieces=man), open(os.path.join(OUT, G + '_' + ('all' if only is None else only[0]) + '.json'), 'w')); open(os.path.join(OUT, G + '_' + ('all' if only is None else only[0]) + '.bin'), 'wb').write(b''.join(blob))
print('DONE', G, len(man), 'pieces', at // 1024, 'KB', round(time.time() - t0, 1), 's; joints', {k: v for k, v in jo.items() if not k.endswith('R')}, 'grip', WR.round(3).tolist())
