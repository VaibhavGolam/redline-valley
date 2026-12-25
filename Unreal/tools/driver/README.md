# The driver

Everything the driver wears is made here and packed into one file the game reads:
`RedlineValley/Content/Data/Cars/people.rvc`.

The bodies, heads and face masks start from the MetaHuman content that is installed with Unreal Engine 5.9.
That content may be used in the Unreal game only, never in the browser game.

## Steps

| Step | What it does |
| --- | --- |
| `people.py`, `gather.py` | Collect the two bodies, four heads each, joints and skin weights into `people.npz` (already done) |
| `build.py <M or F> <folder> only=<part>` | Blender: drapes and cuts the clothes, shapes the shoes and gloves, thins the heads. Parts: jacket, hoodie, leather, suit, slim, loose, shoes, hands, head |
| `export-driver.mjs <folder>` | Adds hair (`hair.mjs`), brows, beards, hats and glasses, then writes `people.rvc`. Takes about two seconds |
| `face.py <pictures> <SourceArt/driver>` | Blender: packs the face masks into four small pictures |

Run a Blender script like this:

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup -P build.py -- M D:\drv only=jacket
```

After new face pictures, import them with `setup_content.py -RVMaterialsOnly -RVFace`.

## Where things are decided

- Choices and names in the wardrobe: `RVLook::List()` in `Source/RedlineValley/RVFigure.cpp`.
  A piece is shown when its `when` lists (gender, face, hair, hat, top ...) match the numbers of those choices.
- Hairstyles: `styles` in `hair.mjs`. Only the middle line of each lock is stored; the game makes the ribbon.
- Materials: `M_RV_Figure` (cloth, leather, hands), `M_RV_Face`, `M_RV_Eye`, `M_RV_Strand`, `M_RV_Lash` in `Tools/setup_content.py`.
