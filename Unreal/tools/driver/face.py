"""Packs the face masks (exported from the MetaHuman content that comes with Unreal) into four small pictures:
face1_a  lips, redness, ambient shade     face2_a  roughness, lash line, under the eyes
face_n   creases round the eyes and lips  lash_a   lashes: short, long
blender -b --factory-startup -P face.py -- <folder with the exported pngs> <SourceArt/driver>"""
import bpy, sys, os, numpy as np
src, out = sys.argv[sys.argv.index('--') + 1:]; os.makedirs(out, exist_ok=True)
def load(name, size=1024):
    i = bpy.data.images.load(f'{src}/{name}.png'); i.colorspace_settings.name = 'Non-Color'; w, h = i.size; a = np.zeros(w * h * i.channels, np.float32); i.pixels.foreach_get(a); a = a.reshape(h, w, i.channels); bpy.data.images.remove(i)
    if a.shape[2] == 1: a = np.repeat(a, 4, 2)
    if w > size: k = w // size; a = a.reshape(size, k, size, k, -1).mean((1, 3))
    elif w < size: k = size // w; a = a.repeat(k, 0).repeat(k, 1)
    return a
def save(name, *c):
    a = np.stack([*c, np.ones_like(c[0])], 2).astype(np.float32); i = bpy.data.images.new(name, a.shape[1], a.shape[0]); i.colorspace_settings.name = 'Non-Color'; i.pixels.foreach_set(np.clip(a, 0, 1).ravel()); i.filepath_raw = f'{out}/{name}.png'; i.file_format = 'PNG'; i.save(); print('SAVED', name, a.mean((0, 1)).round(3))
def blur(a, n):
    for _ in range(n): a = (a * 2 + np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 6
    return a
yy, xx = np.mgrid[0:1024, 0:1024] / 1023.; img = 1 - yy   # image height, from the top
spot = lambda x, y, a, b: np.exp(-((xx - x) / a) ** 2 - ((img - y) / b) ** 2)
lips = load('T_LipsMakeup_Natural')[..., 0]; blush = load('T_BlushMakeup_Apple')[..., 0]; bent = load('T_MH_BentNormal_AO')
ao = bent[..., 3] if bent[..., 3].std() > .01 else np.clip(bent[..., 2] * 2 - 1, 0, 1)
red = np.clip(blush * .7 + spot(.494, .475, .05, .05) * .8 + spot(.494, .66, .07, .03) * .35 + (spot(.135, .46, .05, .1) + spot(.855, .46, .05, .1)) * .7, 0, 1)
save('face1_a', blur(lips, 2), blur(red, 6), ao)
save('face2_a', load('T_RoughnessBake')[..., 0], load('T_EyeMakeup_FullThinLiner')[..., 1], blur(load('T_FoundationConcealer_001')[..., 1], 3))
n = load('T_Chr0000_Chest_Underwear_N'); save('face_n', n[..., 0], n[..., 1], n[..., 2])
save('lash_a', load('T_Eyelashes_S_Thin_Coverage')[..., 0], load('T_Eyelashes_L_SlightCurl_Coverage')[..., 0], load('T_Eyelashes_S_Thin_Coverage')[..., 0] * 0)
