"""Mesh helpers for the driver: cutting along a line, hems, draping, shading, thinning.
A mesh is positions, triangles and any per-point extras (weights, where the point was on the body, colour)."""
import bpy, bmesh, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def unit(v): return v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))
def ramp(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


class Mesh:
    def __init__(self, V, T, **A):
        self.V = np.asarray(V, float).reshape(-1, 3); self.T = np.asarray(T, np.int64).reshape(-1, 3); self.A = {k: np.asarray(a, float) for k, a in A.items()}

    def copy(self): return Mesh(self.V.copy(), self.T.copy(), **{k: a.copy() for k, a in self.A.items()})

    def tidy(self):
        """Drops points no triangle uses."""
        used = np.unique(self.T); at = np.full(len(self.V), -1); at[used] = np.arange(len(used))
        return Mesh(self.V[used], at[self.T], **{k: a[used] for k, a in self.A.items()})

    def normals(self, weld=False):
        V, T = self.V, self.T
        n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); N = np.zeros_like(V)
        for k in range(3): np.add.at(N, T[:, k], n)
        if weld:
            _, at = np.unique(np.round(V * 2e4).astype(np.int64), axis=0, return_inverse=True); at = at.ravel(); S = np.zeros((at.max() + 1, 3)); np.add.at(S, at, N); N = S[at]
        return unit(N)

    def edges(self): return np.sort(np.concatenate([self.T[:, [0, 1]], self.T[:, [1, 2]], self.T[:, [2, 0]]]), axis=1)

    def smooth(self, x, times, amount=.5, where=None):
        """Averages a value (or the points themselves) with the neighbours."""
        e = np.unique(self.edges(), axis=0); n = np.zeros(len(self.V)); np.add.at(n, e[:, 0], 1); np.add.at(n, e[:, 1], 1)
        x = np.array(x, float); one = x.ndim == 1
        if one: x = x[:, None]
        w = amount if where is None else amount * np.asarray(where)[:, None]
        for _ in range(times):
            s = np.zeros_like(x); np.add.at(s, e[:, 0], x[e[:, 1]]); np.add.at(s, e[:, 1], x[e[:, 0]])
            x = x + (s / np.maximum(1, n)[:, None] - x) * w
        return x[:, 0] if one else x

    def tree(self): return BVHTree.FromPolygons([Vector(v) for v in self.V], [tuple(map(int, t)) for t in self.T])

    def object(self, name='m'):
        me = bpy.data.meshes.new(name); me.from_pydata(self.V.tolist(), [], self.T.tolist()); me.update()
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def join(*ms):
    ms = [m for m in ms if m is not None and len(m.T)]; keys = set(ms[0].A); at = 0; T = []
    for m in ms: keys &= set(m.A)
    for m in ms: T.append(m.T + at); at += len(m.V)
    return Mesh(np.concatenate([m.V for m in ms]), np.concatenate(T), **{k: np.concatenate([m.A[k] for m in ms]) for k in keys})


def clip(M, d):
    """Cuts along d = 0. Returns (the part where d >= 0, the rest); the cut is a clean line."""
    d = np.asarray(d, float).copy(); d[np.abs(d) < 1e-5] = 1e-5
    s = d > 0; k = s[M.T].sum(1); inn, out = [M.T[k == 3]], [M.T[k == 0]]
    V, A = M.V, dict(M.A)
    mix = M.T[(k == 1) | (k == 2)]
    if len(mix):
        c = s[mix]; lone = np.where(c.sum(1)[:, None] == 1, c, ~c).argmax(1); r = np.arange(len(mix))
        a, b, e = mix[r, lone], mix[r, (lone + 1) % 3], mix[r, (lone + 2) % 3]
        pair = np.sort(np.concatenate([np.stack([a, b], 1), np.stack([a, e], 1)]), axis=1); u, at = np.unique(pair, axis=0, return_inverse=True); at = at.ravel() + len(V)
        t = d[u[:, 0]] / (d[u[:, 0]] - d[u[:, 1]]); put = lambda x: np.concatenate([x, x[u[:, 0]] + (x[u[:, 1]] - x[u[:, 0]]) * t.reshape((-1,) + (1,) * (x.ndim - 1))])
        V = put(V); A = {q: put(x) for q, x in A.items()}
        ab, ae = at[:len(mix)], at[len(mix):]; tip = np.stack([a, ab, ae], 1); q1 = np.stack([ab, b, e], 1); q2 = np.stack([ab, e, ae], 1); up = s[a]
        inn += [tip[up], q1[~up], q2[~up]]; out += [tip[~up], q1[up], q2[up]]
    return tuple(Mesh(V, np.concatenate(x), **A).tidy() for x in (inn, out))


def rims(M):
    """The open edges, in the direction of their triangle."""
    e = np.concatenate([M.T[:, [0, 1]], M.T[:, [1, 2]], M.T[:, [2, 0]]]); o = np.concatenate([M.T[:, 2], M.T[:, 0], M.T[:, 1]])
    _, at, n = np.unique(np.sort(e, 1), axis=0, return_inverse=True, return_counts=True); one = n[at.ravel()] == 1
    return e[one], o[one]


def loops(M):
    e, _ = rims(M); nxt = {int(a): int(b) for a, b in e}; out = []
    while nxt:
        a = next(iter(nxt)); L = [a]
        while L[-1] in nxt:
            b = nxt.pop(L[-1])
            if b == L[0]: break
            L.append(b)
        if len(L) > 8: out.append(L)
    return out


def hem(M, thick=.0025, deep=.016, where=None):
    """Gives open edges a thickness: over the edge and a little way back inside."""
    e, opp = rims(M)
    if where is not None: ok = where(M.V[e[:, 0]]) & where(M.V[e[:, 1]]); e, opp = e[ok], opp[ok]
    if not len(e): return M
    N = M.normals(); v = np.unique(e); at = np.full(len(M.V), -1); at[v] = np.arange(len(v)); inn = np.zeros((len(M.V), 3)); n = np.zeros(len(M.V))
    for k in (0, 1): np.add.at(inn, e[:, k], M.V[opp] - M.V[e[:, k]]); np.add.at(n, e[:, k], 1)
    inn = unit(inn[v]); L = len(M.V); p = M.V[v]
    V = [M.V, p, p - N[v] * thick, p - N[v] * thick * 1.3 + inn * deep]; T = [M.T]
    a, b = at[e[:, 0]], at[e[:, 1]]; m = len(v)
    for r in range(2): i, j = L + r * m + a, L + r * m + b; T += [np.stack([j, i, i + m], 1), np.stack([j, i + m, j + m], 1)]
    A = {k: np.concatenate([x] + [x[v]] * 3) for k, x in M.A.items()}
    if 'c' in A: A['c'][L + 2 * m:] *= .35
    return Mesh(np.concatenate(V), np.concatenate(T), **A)


def lift(M, high):
    """Raises a patch off the cloth, with sides."""
    if not len(M.T): return M
    e, _ = rims(M); v = np.unique(e); at = np.full(len(M.V), -1); at[v] = np.arange(len(v)); L = len(M.V); low = M.V[v] - M.A['n'][v] * .0004
    a, b = at[e[:, 0]] + L, at[e[:, 1]] + L; T = np.concatenate([M.T, np.stack([e[:, 1], e[:, 0], a], 1), np.stack([e[:, 1], a, b], 1)])
    return Mesh(np.concatenate([M.V + M.A['n'] * high, low]), T, **{q: np.concatenate([x, x[v]]) for q, x in M.A.items()})


def drape(M, body, pin, grow=.05, frames=26, gap=.004, bend=.4, stiff=14, gravity=1.0, sew=False):
    """Lets the cloth hang on the body. `grow` is how much bigger the cloth is than the body: that is what makes folds."""
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    b = body.object('body'); c = b.modifiers.new('c', 'COLLISION'); b.collision.thickness_outer = gap; b.collision.thickness_inner = .02; b.collision.cloth_friction = 12
    o = M.object('cloth'); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.join_triangles(bm, faces=bm.faces, angle_face_threshold=.8, angle_shape_threshold=1.2); bm.to_mesh(o.data); bm.free()
    g = o.vertex_groups.new(name='pin')
    for i, w in enumerate(pin):
        if w > .01: g.add([i], float(min(1, w)), 'REPLACE')
    m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 7; s.mass = .25; s.tension_stiffness = s.compression_stiffness = stiff; s.shear_stiffness = stiff * .5; s.bending_stiffness = bend; s.air_damping = 3
    s.tension_damping = s.compression_damping = 12; s.vertex_group_mass = 'pin'; s.pin_stiffness = 1; s.shrink_min = -grow; s.effector_weights.gravity = gravity
    m.collision_settings.distance_min = gap; m.collision_settings.collision_quality = 3; m.collision_settings.use_self_collision = False
    m.point_cache.frame_start = 1; m.point_cache.frame_end = frames
    sc = bpy.context.scene
    for f in range(1, frames + 1): sc.frame_set(f)
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); V = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', V); ev.to_mesh_clear()
    R = M.copy(); V = V.reshape(-1, 3)
    if len(V) == len(M.V) and np.isfinite(V).all(): R.V = V
    else: print('DRAPE FAILED')
    return R


def push_out(M, tree, gap):
    """No point nearer to the body than `gap`."""
    V = M.V.copy(); gaps = np.broadcast_to(gap, (len(V),))
    for i, v in enumerate(V):
        gap = gaps[i]; p, n, _, _ = tree.find_nearest(Vector(v))
        if p is None: continue
        d = (Vector(v) - p).dot(n)
        if d < gap: V[i] = v + np.array(n) * (gap - d)
    M.V = V; return M


def thin(M, points, keep=None):
    """Fewer triangles, same shape; the extras come along."""
    if len(M.V) <= points * 1.05: return M
    o = M.object('thin'); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = points / len(M.V)
    if keep is not None:
        g = o.vertex_groups.new(name='k')
        for i, w in enumerate(keep): g.add([i], float(w), 'REPLACE')
        m.vertex_group = 'k'; m.vertex_group_factor = 1
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); me.calc_loop_triangles()
    V = np.array([v.co for v in me.vertices]); T = np.array([t.vertices for t in me.loop_triangles]); ev.to_mesh_clear(); bpy.data.objects.remove(o)
    return Mesh(V, T, **carry(M, V, M.A))


def carry(M, V, A):
    """Values at the nearest spot of another mesh."""
    tree = M.tree(); I = np.zeros((len(V), 3), np.int64); W = np.zeros((len(V), 3))
    for i, v in enumerate(V):
        p, _, f, _ = tree.find_nearest(Vector(v)); t = M.T[f]; a, b, c = M.V[t]; p = np.array(p)
        e0, e1, e2 = b - a, c - a, p - a; d00, d01, d11, d20, d21 = e0 @ e0, e0 @ e1, e1 @ e1, e2 @ e0, e2 @ e1; k = d00 * d11 - d01 * d01
        v1 = (d11 * d20 - d01 * d21) / k if abs(k) > 1e-20 else 0; w1 = (d00 * d21 - d01 * d20) / k if abs(k) > 1e-20 else 0
        I[i] = t; W[i] = np.clip([1 - v1 - w1, v1, w1], 0, 1)
    W /= W.sum(1, keepdims=True)
    return {k: (x[I] * W.reshape(W.shape + (1,) * (x.ndim - 1))).sum(1) for k, x in A.items()}


_rng = np.random.default_rng(5)
RAYS = unit(_rng.normal(size=(26, 3)))
def shade(M, trees, reach=.09, dark=.75):
    """How much light the folds let in: 1 open, less in a crease."""
    N = M.normals(True); out = np.ones(len(M.V))
    for i, (v, n) in enumerate(zip(M.V, N)):
        s = 0; o = Vector(v + n * .0015)
        for r in RAYS:
            d = unit(n * 1.02 + r)
            for t in trees:
                h = t.ray_cast(o, Vector(d), reach)
                if h[0] is not None: s += 1 - h[3] / reach * .6; break
        out[i] = 1 - dark * s / len(RAYS)
    return M.smooth(out, 1)


def tube(points, r, sides=6, closed=False):
    """A round cord along a line."""
    P = np.asarray(points, float); n = len(P); D = unit(np.roll(P, -1, 0) - np.roll(P, 1, 0)) if closed else unit(np.gradient(P, axis=0)); r = np.broadcast_to(r, (n,))
    up = np.array([0, 0, 1.]) if abs(D[0] @ [0, 0, 1]) < .9 else np.array([1., 0, 0]); V = []
    s = unit(np.cross(D[0], up))
    for i in range(n):
        s = unit(s - D[i] * (s @ D[i])); q = np.cross(D[i], s)
        for k in range(sides): a = 2 * np.pi * k / sides; V.append(P[i] + (s * np.cos(a) + q * np.sin(a)) * r[i])
    T = []
    for i in range(n if closed else n - 1):
        for k in range(sides):
            a, b, c, d = i * sides + k, i * sides + (k + 1) % sides, (i + 1) % n * sides + k, (i + 1) % n * sides + (k + 1) % sides; T += [(a, b, d), (a, d, c)]
    return Mesh(V, T)


def grid(P, wrap=False):
    """A sheet from rows of points [rows, columns, 3]."""
    r, c = P.shape[:2]; T = []
    for i in range(r - 1):
        for j in range(c if wrap else c - 1): a, b = i * c + j, i * c + (j + 1) % c; T += [(a, b, b + c), (a, b + c, a + c)]
    return Mesh(P.reshape(-1, 3), T)


def outward(M, middle):
    """Turns the triangles so that they look away from `middle` (a point, or one per triangle)."""
    a, b, c = (M.V[M.T[:, k]] for k in range(3)); n = np.cross(b - a, c - a); m = (a + b + c) / 3 - middle
    if np.sum(np.einsum('ij,ij->i', n, m)) < 0: M.T = M.T[:, ::-1]
    return M


def noise(p, seed=0):
    """Smooth random bumps, -1..1."""
    p = np.asarray(p, float) + seed * 17.3; i = np.floor(p).astype(np.int64); f = p - i; f = f * f * (3 - 2 * f); out = 0
    for x in (0, 1):
        for y in (0, 1):
            for z in (0, 1):
                h = np.sin((i[:, 0] + x) * 127.1 + (i[:, 1] + y) * 311.7 + (i[:, 2] + z) * 74.7) * 43758.5453
                out = out + (h - np.floor(h)) * (f[:, 0] if x else 1 - f[:, 0]) * (f[:, 1] if y else 1 - f[:, 1]) * (f[:, 2] if z else 1 - f[:, 2])
    return out * 2 - 1
