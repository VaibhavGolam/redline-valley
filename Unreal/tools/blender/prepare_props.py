"""Turns Poly Haven plants and rocks (CC0) into light game meshes.

  blender -b --factory-startup -P prepare_props.py -- <asset folder> <out folder> <id> [id ...]

Writes <out>/<id>/<piece>.glb with colour.png (cut-out in alpha) and normal.png.
Plants become clumps of several stems; rocks are simplified one by one.
"""
import bpy, sys, os, math, re
import numpy as np
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index('--') + 1:]
src, dest, ids = args[0], args[1], args[2:]

# clumps, stems in each, radius of a clump (m), size of a stem, triangles per clump
PLANTS = {
    'grass_medium_01': (3, 15, .62, 2.1, 1300),
    'fern_02': (2, 3, .45, 1.25, 1500),
    'nettle_plant': (2, 12, .42, 4.2, 1500),
    'weed_plant_02': (2, 7, .5, 2.4, 1300),
    'shrub_01': (2, 9, .5, 2.8, 2400),
    'shrub_04': (2, 9, .5, 3.4, 2400),
    'pachira_aquatica_01': (2, 2, .5, 1.7, 2600),
}
ROCKS = {'boulder_01': 700, 'rock_face_02': 1500, 'mountainside': 2200, 'rock_moss_set_02': 500, 'rock_07': 160}


def picture(ID, words, name, out, flip=False, alpha=None):
    im = next(i for i in bpy.data.images if i.size[0] and any(w in i.name for w in words) and 'dry' not in i.name and 'bark' not in i.name)
    im.colorspace_settings.name = 'Non-Color'; w, h = im.size
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4); a[..., 3] = 1
    if flip: a[..., 1] = 1 - a[..., 1]
    if alpha:
        b = np.empty(w * h * 4, np.float32); alpha.colorspace_settings.name = 'Non-Color'; alpha.pixels.foreach_get(b); a[..., 3] = b.reshape(h, w, 4)[..., 0]
    n = bpy.data.images.new(name, w, h, alpha=True); n.alpha_mode = 'CHANNEL_PACKED'; n.colorspace_settings.name = 'Non-Color'
    n.pixels.foreach_set(a.ravel()); n.filepath_raw = os.path.join(out, name); n.file_format = 'PNG'; n.save()


def export(objs, name, out, budget, mat):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.data.calc_loop_triangles(); before = len(o.data.loop_triangles)
    if before > budget:
        m = o.modifiers.new('d', 'DECIMATE'); m.ratio = budget / before; bpy.ops.object.modifier_apply(modifier='d')
    o.data.materials.clear(); o.data.materials.append(mat); o.name = o.data.name = name
    o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, name + '.glb'), use_selection=True, export_format='GLB', export_materials='EXPORT', export_image_format='NONE', export_yup=True)
    o.data.calc_loop_triangles(); print('##', name, before, '->', len(o.data.loop_triangles), 'size', [round(d, 2) for d in o.dimensions])


for ID in ids:
    rng = np.random.default_rng(11)
    out = os.path.join(dest, ID); os.makedirs(out, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=os.path.join(src, ID, ID + '.blend'), use_scripts=False)
    scene = bpy.context.scene
    groups = {}
    for o in bpy.data.objects:
        if o.type != 'MESH' or 'geometry_nodes' in o.name or 'bark' in o.name or 'dead' in o.name: continue
        m = re.match(r'(.*?)(?:_LOD(\d))?$', o.name); groups.setdefault(m[1], {})[int(m[2] or 0)] = o
    cut = next((i for i in bpy.data.images if 'alpha' in i.name and i.size[0]), None)
    picture(ID, ['diff'], 'colour.png', out, alpha=cut); picture(ID, ['nor'], 'normal.png', out, flip=True)
    mat = bpy.data.materials.new('plant' if ID in PLANTS else 'rock')

    def copy(o, matrix):
        d = o.data.copy(); q = bpy.data.objects.new('copy', d); d.transform(o.matrix_world.to_3x3().to_4x4()); q.data.transform(matrix); scene.collection.objects.link(q); return q

    for o in list(bpy.data.objects): o.hide_set(False) if o.name in bpy.context.view_layer.objects else None
    if ID in PLANTS:
        clumps, stems, radius, size, budget = PLANTS[ID]
        stem = [g[max(g)] for g in groups.values()]; print('##', ID, [(o.name, len(o.data.polygons)) for o in stem])
        stem = sorted(stem, key=lambda o: -o.dimensions.z)[:max(3, len(stem) * 2 // 3)]
        for c in range(clumps):
            made = []
            for i in range(stems):
                r = radius * math.sqrt((i + .3) / stems); a = i * 2.4 + c
                s = size * (.75 + rng.random() * .5)
                made.append(copy(stem[(i + c) % len(stem)], Matrix.Translation((r * math.cos(a), r * math.sin(a), -.02)) @ Matrix.Rotation(rng.random() * 6.28, 4, 'Z') @ Matrix.Rotation((rng.random() - .5) * .3, 4, 'X') @ Matrix.Scale(s, 4)))
            export(made, f'{ID}_{c}', out, budget, mat)
    else:
        for i, g in enumerate(groups.values()):
            o = g[max(g)] if len(g[max(g)].data.polygons) >= ROCKS[ID] else g[0]
            export([copy(o, Matrix.Identity(4))], f'{ID}_{i}', out, ROCKS[ID], mat)
print('finished')
