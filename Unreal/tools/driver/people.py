# Shapes the driver's bodies and faces with the MetaHuman tools that come with Unreal, and writes them as FBX.
# Run by hand in an empty project with the MetaHumanCharacter plugin on (see README.md beside this file):
#   UnrealEditor.exe some.uproject -ExecutePythonScript=people.py   (RV_PEOPLE_OUT = folder for the files)
import unreal, traceback, os
OUT = os.environ["RV_PEOPLE_OUT"].rstrip("/\\") + "/"
log = open(OUT + "log.txt", "w")
def say(*a):
    log.write(" ".join(str(x) for x in a) + "\n"); log.flush()
BODY = {
    "M": {"Height": 176, "Masculine/Feminine": -1.15, "Muscularity": .1, "Fat": -.9, "Waist": 81, "Chest": 99, "Neck": 37.5},
    "F": {"Height": 169, "Masculine/Feminine": 1.3, "Muscularity": -.2, "Fat": -.5},
}
# Landmarks on the right half of the face; the left follows. Moves in cm: outward, forward, up.
SPOT = {"jaw": [28, 29, 21], "jawfront": [43], "under": [46], "chin": [62], "chinside": [30], "chinlow": [8], "cheekbone": [41], "cheek": [23], "brow": [24, 26, 25],
        "bridge": [6, 59], "bridgeside": [40], "tip": [64], "ala": [45], "base": [65], "corner": [32], "upper": [5, 31], "lower": [4, 16], "lid": [20], "underlid": [37],
        "outer": [18], "inner": [19], "forehead": [7, 27], "temple": [75]}
LEFT = {28: 1, 29: 2, 21: 55, 43: 63, 46: 68, 30: 3, 41: 58, 23: 66, 24: 77, 26: 10, 25: 78, 40: 57, 45: 67, 32: 48, 31: 47, 16: 9, 20: 44, 37: 53, 18: 22, 19: 33, 27: 0, 75: 71}
BASE = {
    "M": dict(jaw=(.30, .05, -.05), jawfront=(.18, .08, -.08), chin=(0, .16, -.2), chinside=(.16, .1, -.12), chinlow=(0, .1, -.2), brow=(0, .2, -.1), bridge=(0, .2, 0), bridgeside=(.03, .1, 0), tip=(0, .14, 0), ala=(.05, .05, 0),
              upper=(0, -.03, -.05), lower=(0, -.02, .05), cheek=(-.12, -.12, 0), lid=(0, 0, -.03)),
    "F": dict(jaw=(-.32, .0, .08), jawfront=(-.2, 0, .1), chin=(0, -.02, .16), chinside=(-.2, 0, .12), chinlow=(0, 0, .15), brow=(0, -.08, .16), bridge=(0, -.02, 0), tip=(0, -.08, .1), ala=(-.16, 0, .02),
              upper=(0, .08, .08), lower=(0, .1, -.07), lid=(0, 0, .09), outer=(.05, 0, .06), cheekbone=(.05, .06, .04), forehead=(0, .05, 0)),
}
FACE = {
    "M": [dict(),
          dict(jaw=(.12, .05, 0), cheek=(.22, .12, 0), ala=(.16, .05, 0), tip=(0, 0, -.05), upper=(0, .08, .08), lower=(0, .1, -.08), chin=(0, -.08, .1)),
          dict(jaw=(-.28, 0, 0), jawfront=(-.1, 0, -.1), chin=(0, .06, -.25), chinlow=(0, 0, -.2), bridge=(0, .22, .05), tip=(0, .2, -.12), base=(0, .05, -.05), ala=(-.08, 0, 0), cheekbone=(0, .05, .1), cheek=(-.15, -.12, 0)),
          dict(jaw=(.3, .08, -.1), jawfront=(.22, .1, -.05), chinside=(.2, .05, 0), brow=(0, .12, -.08), cheekbone=(.12, .08, 0), lid=(0, 0, -.05), corner=(.1, 0, -.03))],
    "F": [dict(),
          dict(jaw=(.2, .04, 0), cheek=(.2, .14, 0), jawfront=(.08, .05, 0), chin=(0, -.06, .08), ala=(.1, 0, 0), upper=(0, .05, .05), lower=(0, .05, -.04)),
          dict(jaw=(-.12, 0, 0), cheekbone=(.12, .12, .12), cheek=(-.16, -.14, 0), chin=(0, .1, -.12), bridge=(0, .12, 0), tip=(0, .1, 0), outer=(.05, 0, .06), brow=(0, .02, .06)),
          dict(jaw=(.14, .04, -.05), chinside=(.1, 0, 0), chin=(0, .06, -.05), corner=(.14, 0, .03), upper=(0, .08, .07), lower=(0, .1, -.08), inner=(.05, 0, 0), ala=(.06, 0, 0), brow=(0, .06, 0))],
}
def fbx(asset, name):
    t = unreal.AssetExportTask(); t.object = asset; t.filename = OUT + name + ".fbx"; t.automated = True; t.prompt = False; t.replace_identical = True
    o = unreal.FbxExportOption(); o.level_of_detail = False; o.export_morph_targets = False; t.options = o; t.exporter = unreal.SkeletalMeshExporterFBX()
    say(name, unreal.Exporter.run_asset_export_task(t), list(t.errors))
try:
    sub = unreal.get_editor_subsystem(unreal.MetaHumanCharacterEditorSubsystem)
    tools = unreal.AssetToolsHelpers.get_asset_tools()
    for tag in "MF":
        for k, extra in enumerate(FACE[tag]):
            ch = tools.create_asset("Ch%s%d" % (tag, k), "/Game/MH", unreal.MetaHumanCharacter, unreal.new_object(type=unreal.MetaHumanCharacterFactoryNew))
            sub.try_add_object_to_edit(ch)
            cs = list(sub.get_body_constraints(ch))
            for c in cs:
                if str(c.name) in BODY[tag]: c.is_active = True; c.target_measurement = BODY[tag][str(c.name)]
            sub.set_body_constraints(ch, cs); sub.commit_body_state(ch)
            move = {}
            for part in (BASE[tag], extra):
                for name, d in part.items():
                    for i in SPOT[name]:
                        q = move.setdefault(i, [0, 0, 0])
                        for j in range(3): q[j] += d[j]
            ids, deltas = [], []
            for i, (x, y, z) in move.items():
                ids.append(i); deltas.append(unreal.Vector(x if i in LEFT else 0, y, z))
                if i in LEFT: ids.append(LEFT[i]); deltas.append(unreal.Vector(-x, y, z))
            sub.translate_face_landmarks(ch, ids, deltas); sub.commit_face_state(ch)
            g = unreal.MetaHumanGeometryExportParams(); g.project_path = "/Game/MH/Out%s%d" % (tag, k); g.head_skeletal_mesh = True; g.body_skeletal_mesh = k == 0; g.full_body_skeletal_mesh = False
            unreal.MetaHumanCharacterExportBlueprintLibrary.export_geometry(ch, g)
            for a in unreal.EditorAssetLibrary.list_assets(g.project_path, True):
                o = unreal.load_asset(a)
                if isinstance(o, unreal.SkeletalMesh): fbx(o, tag + ("body" if "Body" in o.get_name() else "head%d" % k))
            sub.remove_object_to_edit(ch)
except Exception: say(traceback.format_exc())
say("END"); log.close()
unreal.SystemLibrary.quit_editor()
