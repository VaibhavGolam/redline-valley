"""Cuts photographed skies (Poly Haven HDRIs, CC0) down to what the game needs.

  blender -b --factory-startup -P prepare_sky.py -- <in.hdr> <out.exr>

Keeps the upper half, dims the sun (the game has its own), sets the average brightness to 1
and prints where the sun stands, for the table in RVWorld.cpp.
"""
import bpy, sys, os, math
import numpy as np

src, dst = sys.argv[sys.argv.index('--') + 1:]
im = bpy.data.images.load(src); w, h = im.size; im.colorspace_settings.name = 'Non-Color'
a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im)
a = a.reshape(h, w, 4)[h // 2:, :, :3].copy(); h //= 2          # row 0 is the horizon, the last row straight up
lum = a @ np.array([.2126, .7152, .0722], np.float32); k = w // 512
small = lum[:h // k * k, :w // k * k].reshape(h // k, k, w // k, k).mean((1, 3))
r, c = np.unravel_index(small.argmax(), small.shape)
print('SUN', os.path.basename(src), 'across', round((c + .5) / small.shape[1], 4), 'height', round((r + .5) / small.shape[0] * 90, 1), 'peak', float(lum.max()))
area = np.cos(np.linspace(0, math.pi / 2, h))[:, None]; mean = lambda q: float((q * area).sum() / (area.sum() * w))
cap = 7 * float(np.median(lum)) + 1e-6
keep = np.where(lum > cap, cap * (1 + np.log(np.maximum(lum, cap) / cap) * .35) / np.maximum(lum, 1e-6), 1)[..., None]
a *= keep; lum = lum * keep[..., 0]; scale = 1 / mean(lum); a *= scale
print('average', [round(mean(a[..., i]), 3) for i in range(3)], 'max', float(a.max()))
o = bpy.data.images.new('sky', w, h, alpha=False, float_buffer=True); o.colorspace_settings.name = 'Non-Color'
o.pixels.foreach_set(np.concatenate([a, np.ones((h, w, 1), np.float32)], -1).ravel())
s = bpy.context.scene.render.image_settings; s.file_format = 'OPEN_EXR'; s.color_mode = 'RGB'; s.color_depth = '16'; s.exr_codec = 'ZIP'
bpy.context.scene.view_settings.view_transform = 'Raw'; o.save_render(dst)
print('finished sky', w, h)
