"""Condenses the FBX files from people.py into people.npz: metres, x left, y back, z up (Blender's axes).
blender -b --factory-startup -P gather.py -- <folder with the FBX files>"""
import bpy, sys, os, numpy as np
src = sys.argv[sys.argv.index('--') + 1]; here = os.path.dirname(os.path.abspath(__file__))
NAMES = ['hips', 'chest', 'head'] + [k + s for s in 'LR' for k in ('arm', 'fore', 'hand', 'thigh', 'shin', 'foot')]
FINGERS = [f + '_0%d' % i for f in ('thumb', 'index', 'middle', 'ring', 'pinky') for i in (1, 2, 3)]
def bone(name):
    """My joints that one of theirs stands for: [(joint, share)]."""
    n = name.lower(); s = 'L' if n.endswith('_l') else 'R' if n.endswith('_r') else ''
    if n.startswith('facial') or n == 'head': return [('head', 1)]
    if n.startswith('neck_02'): return [('head', .62), ('chest', .38)]
    if n.startswith('neck'): return [('head', .22), ('chest', .78)]
    if n.startswith('spine_01'): return [('hips', .78), ('chest', .22)]
    if n.startswith('spine_02'): return [('hips', .42), ('chest', .58)]
    if n.startswith('spine') or n.startswith('clavicle'): return [('chest', 1)]
    if n.startswith('upperarm'): return [('arm' + s, 1)]
    if n.startswith('lowerarm'): return [('fore' + s, 1)]
    if n.startswith('thigh'): return [('thigh' + s, 1)]
    if n.startswith('calf'): return [('shin' + s, 1)]
    if n.startswith(('foot', 'ball', 'ankle')) or 'toe' in n: return [('foot' + s, 1)]
    if s and n.startswith(('hand', 'wrist', 'thumb', 'index', 'middle', 'ring', 'pinky')): return [('hand' + s, 1)]
    return [('hips', 1)]
def load(file):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=os.path.join(src, file))
    o = next(o for o in bpy.data.objects if o.type == 'MESH'); a = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    me = o.data; me.calc_loop_triangles(); n = len(me.vertices)
    co = np.zeros(n * 3, np.float32); me.vertices.foreach_get('co', co); W = np.array(o.matrix_world)
    co = co.reshape(-1, 3) @ W[:3, :3].T + W[:3, 3]
    t = np.array([q.vertices for q in me.loop_triangles], np.int32); m = np.array([q.material_index for q in me.loop_triangles], np.int32)
    global loops, uv; loops = np.array([q.loops for q in me.loop_triangles], np.int32); u = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', u); uv = u.reshape(-1, 2)
    return o, a, co, t, m
out = {}
for tag in 'MF':
    o, a, co, t, m = load(tag + 'body.fbx')
    A = np.array(a.matrix_world); at = {b.name: (A @ np.array([*b.head_local, 1]))[:3] for b in a.data.bones}
    J = dict(hips=at['pelvis'], chest=at['spine_02'], head=at['neck_02'])
    for s in 'LR':
        l = '_' + s.lower()
        for k, b in (('arm', 'upperarm'), ('fore', 'lowerarm'), ('hand', 'hand'), ('thigh', 'thigh'), ('shin', 'calf'), ('foot', 'foot')): J[k + s] = at[b + l]
    W = np.zeros((len(co), len(NAMES)), np.float32); F = np.zeros((len(co), 16), np.float32)   # left hand: palm, then the fingers
    maps = {}
    for g in o.vertex_groups:
        q = bone(g.name); f = 0; low = g.name.lower()
        if low.endswith('_l'):
            for i, k in enumerate(FINGERS):
                if low.startswith(k): f = i + 1
        maps[g.index] = ([(NAMES.index(k), w) for k, w in q], f)
    for v in o.data.vertices:
        for g in v.groups:
            q, f = maps[g.group]
            for k, w in q: W[v.index, k] += w * g.weight
            F[v.index, f] += g.weight
    out[tag + '_body'] = co.astype(np.float32); out[tag + '_bodyt'] = t; out[tag + '_w'] = W / W.sum(1, keepdims=True); out[tag + '_f'] = F / F.sum(1, keepdims=True)
    out[tag + '_j'] = np.array([J[k] for k in NAMES]); out[tag + '_fj'] = np.array([at[k + '_l'] for k in FINGERS])
    print('JOINTS', tag, {k: [round(float(x), 3) for x in v] for k, v in J.items() if not k.endswith('R')})
    heads = []
    for k in range(4):
        o, a, co, t, m = load(tag + 'head%d.fbx' % k); heads.append(co)
        if k == 0:
            out[tag + '_headt'] = t; out[tag + '_headm'] = m; out[tag + '_headuv'] = uv[loops]
            W = np.zeros((len(co), 2), np.float32); maps = {g.index: dict(bone(g.name)) for g in o.vertex_groups}
            for v in o.data.vertices:
                for g in v.groups: q = maps[g.group]; W[v.index, 1] += q.get('head', 0) * g.weight; W[v.index, 0] += (1 - q.get('head', 0)) * g.weight
            out[tag + '_headw'] = W / np.maximum(1e-6, W.sum(1, keepdims=True)); names = [x.name for x in o.data.materials]
    out[tag + '_heads'] = np.array(heads, np.float32)
    H = heads[0]; e = [H[np.unique(t[m == i])] for i in (3, 4)]
    c = [(q.min(0) + q.max(0)) / 2 for q in e]; r = [(q.max(0) - q.min(0)).max() / 2 for q in e]
    print('EYES', tag, c, r, names[:9])
    out[tag + '_top'] = H[:, 2].max()
np.savez_compressed(os.path.join(here, 'people.npz'), **out)
print('SAVED', os.path.getsize(os.path.join(here, 'people.npz')) // 1024, 'KB')
