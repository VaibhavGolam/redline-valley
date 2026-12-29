"""Creates the editor assets the game needs, headlessly, from SourceArt:

  /Game/RV/Textures    ground, bark, leaf and rock textures
  /Game/RV/Meshes      trees (three levels of detail), plants, grass, rocks
  /Game/RV/Materials   road, land, stone, foliage, sky and car materials
  /Game/Maps/Amboli    an empty level; ARVGameMode builds the ghat at load time

Run through Build-RedlineValley.ps1, or by hand:
  UnrealEditor-Cmd.exe RedlineValley.uproject -run=pythonscript -script="<this file>" -AllowCommandletRendering
Add -RVMaterialsOnly to keep the imported textures and meshes (and -RVTrees or -RVSkies to redo those).
"""
import os
import unreal

tools = unreal.AssetToolsHelpers.get_asset_tools()
lib = unreal.MaterialEditingLibrary
assets = unreal.EditorAssetLibrary
ART = os.path.join(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()), "SourceArt").replace("\\", "/")
ROOT = "/Game/RV"
FOLDER = ROOT + "/Materials"
COMMAND = unreal.SystemLibrary.get_command_line().lower()
QUICK = "-rvmaterialsonly" in COMMAND
# -rvonly=m_rv_land,m_rv_road rebuilds just those materials (and any instances).
ONLY = next((w[8:].split(",") for w in COMMAND.replace('"', " ").split() if w.startswith("-rvonly=")), None)
problems = []

TREES = ["jacaranda_tree", "island_tree_01", "island_tree_02", "tree_small_02"]
PLANTS = ["grass", "fern_02", "nettle_plant", "shrub_01", "shrub_04", "pachira_aquatica_01"]
SKIES = ["sunrise", "morning", "afternoon", "evening", "night"]
ROCKS = ["boulder_01", "rock_face_02", "mountainside", "rock_moss_set_02"]


# --- Textures and meshes ------------------------------------------------------
def run_import(jobs):
    tasks = []
    for path, folder, name in jobs:
        t = unreal.AssetImportTask()
        t.filename, t.destination_path, t.destination_name = path, folder, name
        t.automated, t.save, t.replace_existing = True, False, True
        tasks.append(t)
    tools.import_asset_tasks(tasks)
    return tasks


def kind_of(name):
    if name.startswith("T_sky_"):
        return "sky"
    if name.endswith("_n") or name.endswith("normal"):
        return "normal"
    if name.endswith("_a") or name == "T_noise":
        return "data"
    return "cut" if any(name.endswith(k) for k in ("leaves", "far")) or any(name == f"T_{p}_colour" for p in PLANTS) else "colour"


TOWN = ["roof_tile", "laterite", "plaster", "tin"]


def import_textures(skies_only=False, driver_only=False, town_only=False):
    skies = [] if driver_only else SKIES
    skies_only = skies_only or driver_only
    jobs = [] if skies_only else [(f"{ART}/ground/{f}", ROOT + "/Textures", "T_" + os.path.splitext(f)[0]) for f in sorted(os.listdir(ART + "/ground"))]
    for t in [] if skies_only else TREES:
        jobs += [(f"{ART}/{t}/{f}.png", ROOT + "/Textures", f"T_{t}_{f}") for f in ("leaves", "leaves_n", "far", "far_n", "bark", "bark_n")]
    for t in [] if skies_only else PLANTS + ROCKS:
        jobs += [(f"{ART}/{t}/{f}.png", ROOT + "/Textures", f"T_{t}_{f}") for f in ("colour", "normal")]
    jobs += [(f"{ART}/sky/{f}.exr", ROOT + "/Textures", f"T_sky_{f}") for f in skies]
    if driver_only or not skies_only:
        jobs += [(f"{ART}/driver/{f}.png", ROOT + "/Textures", f"T_{f}") for f in ("face1_a", "face2_a", "face_n", "lash_a")]
    if town_only:
        jobs = [(f"{ART}/ground/{t}_{k}.png", ROOT + "/Textures", f"T_{t}_{k}") for t in TOWN for k in "dn"]
    run_import(jobs)
    for _, folder, name in jobs:
        tex = unreal.load_asset(f"{folder}/{name}")
        if not tex:
            problems.append("texture " + name)
            continue
        k = kind_of(name)
        tex.set_editor_property("srgb", k in ("colour", "cut"))
        tex.set_editor_property("compression_settings", {
            "normal": unreal.TextureCompressionSettings.TC_NORMALMAP, "data": unreal.TextureCompressionSettings.TC_MASKS, "sky": unreal.TextureCompressionSettings.TC_HDR_COMPRESSED,
        }.get(k, unreal.TextureCompressionSettings.TC_DEFAULT))
        if k == "sky":
            # One is loaded at a time; it fills the screen, so always at full size.
            tex.set_editor_property("never_stream", True)
            tex.set_editor_property("lod_group", unreal.TextureGroup.TEXTUREGROUP_SKYBOX)
            tex.set_editor_property("address_y", unreal.TextureAddress.TA_CLAMP)
        if k == "normal":
            tex.set_editor_property("lod_group", unreal.TextureGroup.TEXTUREGROUP_WORLD_NORMAL_MAP)
        if k == "cut":
            # Keep leaves from thinning out in the distance.
            tex.set_editor_property("do_scale_mips_for_alpha_coverage", True)
            tex.set_editor_property("alpha_coverage_thresholds", unreal.Vector4(0, 0, 0, .4))
        assets.save_loaded_asset(tex)


def import_meshes(trees_only=False):
    jobs = [(f"{ART}/{t}/lod{i}.glb", f"{ROOT}/Import/{t}_{i}", f"{t}_{i}") for t in TREES for i in range(3)]
    for t in [] if trees_only else PLANTS + ROCKS:
        jobs += [(f"{ART}/{t}/{f}", f"{ROOT}/Import/{f[:-4]}", f[:-4]) for f in sorted(os.listdir(f"{ART}/{t}")) if f.endswith(".glb")]
    for task, (_, _, name) in zip(run_import(jobs), jobs):
        mesh = next((m for m in (unreal.load_asset(str(p)) for p in task.imported_object_paths) if isinstance(m, unreal.StaticMesh)), None)
        if not mesh:
            problems.append("mesh " + name)
            continue
        target = f"{ROOT}/Meshes/SM_{name}"
        if assets.does_asset_exist(target):
            assets.delete_asset(target)
        assets.rename_loaded_asset(mesh, target)
    assets.delete_directory(ROOT + "/Import")


def tex(name):
    t = unreal.load_asset(f"{ROOT}/Textures/T_{name}")
    if not t:
        problems.append("missing texture " + name)
    return t


# --- Material helpers -----------------------------------------------------------
def node(mat, cls, x=0, y=0, **props):
    expr = lib.create_material_expression(mat, cls, x, y)
    for key, value in props.items():
        expr.set_editor_property(key, value)
    return expr


def scalar(mat, name, value):
    return node(mat, unreal.MaterialExpressionScalarParameter, parameter_name=name, default_value=value)


def vector(mat, name, value):
    return node(mat, unreal.MaterialExpressionVectorParameter, parameter_name=name, default_value=unreal.LinearColor(*value))


def texture(mat, name, default):
    t = tex(default)
    kinds = {"normal": unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL, "data": unreal.MaterialSamplerType.SAMPLERTYPE_MASKS, "sky": unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR}
    kind = kinds.get(kind_of("T_" + default), unreal.MaterialSamplerType.SAMPLERTYPE_COLOR)
    return node(mat, unreal.MaterialExpressionTextureObjectParameter, parameter_name=name, texture=t, sampler_type=kind)


def link(a, out, b, into):
    if not lib.connect_material_expressions(a, out, b, into):
        problems.append(f"link {a.get_name()}.{out} -> {b.get_name()}.{into}")


SIZE = {1: unreal.CustomMaterialOutputType.CMOT_FLOAT1, 2: unreal.CustomMaterialOutputType.CMOT_FLOAT2, 3: unreal.CustomMaterialOutputType.CMOT_FLOAT3}


def custom(mat, code, inputs, outputs=None, size=3):
    e = node(mat, unreal.MaterialExpressionCustom, code=code, output_type=SIZE[size])
    pins = []
    for name in inputs:
        pin = unreal.CustomInput()
        pin.set_editor_property("input_name", name)
        pins.append(pin)
    e.set_editor_property("inputs", pins)
    extra = []
    for name, n in (outputs or {}).items():
        pin = unreal.CustomOutput()
        pin.set_editor_property("output_name", name)
        pin.set_editor_property("output_type", SIZE[n])
        extra.append(pin)
    e.set_editor_property("additional_outputs", extra)
    for name, src in inputs.items():
        src, out = src if isinstance(src, tuple) else (src, "")
        link(src, out, e, name)
    return e


def new_material(name, two_sided=False, **props):
    path = f"{FOLDER}/{name}"
    if assets.does_asset_exist(path):
        # Rebuild in place, so instances and meshes keep pointing at it.
        mat = unreal.load_asset(path)
        lib.delete_all_material_expressions(mat)
    else:
        mat = tools.create_asset(name, FOLDER, unreal.Material, unreal.MaterialFactoryNew())
    mat.set_editor_property("two_sided", two_sided)
    for k, v in props.items():
        mat.set_editor_property(k, v)
    return mat


P = unreal.MaterialProperty

# What the weather tells every material: how wet things are, and how hard it rains.
_weather = None


def weather(mat, name):
    global _weather
    if not _weather:
        path = FOLDER + "/MPC_RV"
        _weather = unreal.load_asset(path) if assets.does_asset_exist(path) else tools.create_asset("MPC_RV", FOLDER, unreal.MaterialParameterCollection, unreal.MaterialParameterCollectionFactoryNew())
        have = [str(p.get_editor_property("parameter_name")) for p in _weather.get_editor_property("scalar_parameters")]
        if not {"Wet", "Rain", "Snow"}.issubset(have):
            rows = list(_weather.get_editor_property("scalar_parameters"))
            for n in ("Wet", "Rain", "Snow"):
                if n in have:
                    continue
                p = unreal.CollectionScalarParameter()
                p.set_editor_property("parameter_name", n)
                p.set_editor_property("default_value", 0.0)
                rows.append(p)
            _weather.set_editor_property("scalar_parameters", rows)
            assets.save_loaded_asset(_weather)
        if not _weather.get_editor_property("vector_parameters"):
            p = unreal.CollectionVectorParameter()
            p.set_editor_property("parameter_name", "Rim")
            p.set_editor_property("default_value", unreal.LinearColor(.3, .32, .35, 1))
            _weather.set_editor_property("vector_parameters", [p])
            assets.save_loaded_asset(_weather)
    e = node(mat, unreal.MaterialExpressionCollectionParameter)
    e.set_editor_property("collection", _weather)
    e.set_editor_property("parameter_name", name)
    return e


def finish(mat, **pins):
    where = {"colour": P.MP_BASE_COLOR, "metal": P.MP_METALLIC, "rough": P.MP_ROUGHNESS, "normal": P.MP_NORMAL, "glow": P.MP_EMISSIVE_COLOR, "spec": P.MP_SPECULAR,
             "opacity": P.MP_OPACITY, "mask": P.MP_OPACITY_MASK, "sub": P.MP_SUBSURFACE_COLOR, "coat": P.MP_CUSTOM_DATA0, "coat_rough": P.MP_CUSTOM_DATA1, "move": P.MP_WORLD_POSITION_OFFSET, "ao": P.MP_AMBIENT_OCCLUSION}
    for pin, src in pins.items():
        src, out = src if isinstance(src, tuple) else (src, "")
        if not lib.connect_material_property(src, out, where[pin]):
            problems.append(f"{mat.get_name()} pin {pin}")
    if ONLY and mat.get_name().lower() not in ONLY:
        return
    lib.recompile_material(mat)
    assets.save_loaded_asset(mat)
    unreal.log(f"Redline: material {mat.get_name()}")


def instance(name, parent, textures=None, scalars=None, vectors=None):
    path = f"{FOLDER}/{name}"
    mi = unreal.load_asset(path) if assets.does_asset_exist(path) else tools.create_asset(name, FOLDER, unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
    lib.set_material_instance_parent(mi, parent)
    for k, v in (textures or {}).items():
        lib.set_material_instance_texture_parameter_value(mi, k, tex(v))
    for k, v in (scalars or {}).items():
        lib.set_material_instance_scalar_parameter_value(mi, k, v)
    for k, v in (vectors or {}).items():
        lib.set_material_instance_vector_parameter_value(mi, k, unreal.LinearColor(*v))
    assets.save_loaded_asset(mi)
    return mi


def ground_inputs(mat):
    """World position in centimetres, with smooth derivatives taken from the camera-relative one."""
    small = node(mat, unreal.MaterialExpressionWorldPosition)
    near = node(mat, unreal.MaterialExpressionWorldPosition, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE)
    return {"Pos": small, "Rel": near, "Nrm": node(mat, unreal.MaterialExpressionVertexNormalWS), "Col": (node(mat, unreal.MaterialExpressionVertexColor), "")}


SAMPLE = """
#define SS View.MaterialTextureBilinearWrapedSampler
float3 q=Pos*.01,gx=ddx(Rel)*.01,gy=ddy(Rel)*.01;
#define TEX(T,uv,m) T.SampleGrad(SS,q.uv/(m),gx.uv/(m),gy.uv/(m))
#define BUMP(T,uv,m) UnpackNormalMap(TEX(T,uv,m)).xyz
float3 N=normalize(Nrm);
"""

# Grass, leaf litter, red soil, cut earth and basalt, blended by slope and by what the
# game stores per vertex: red = rock, green = forest, blue = bare soil, alpha = near the road.
LAND = SAMPLE + """
// Each point takes its texture from the side it faces; blurred over time, so no seams and
// no smearing down steep banks, for the price of a single projection.
float3 aw=pow(abs(N)+.001,5);aw/=aw.x+aw.y+aw.z;
float die=InterleavedGradientNoise(Parameters.SvPosition.xy,View.StateFrameIndexMod8);
float2 p,px,py;int ax;
if(die<aw.z){p=q.xy;px=gx.xy;py=gy.xy;ax=2;}else if(die<aw.z+aw.x){p=q.yz;px=gx.yz;py=gy.yz;ax=0;}else{p=q.xz;px=gx.xz;py=gy.xz;ax=1;}
#define ON(T,m) T.SampleGrad(SS,p/(m),px/(m),py/(m))
#define TURN(T,m) T.SampleGrad(SS,p.yx/(m),px.yx/(m),py.yx/(m))
#define LIFT(b) (ax==2?float3(b.xy,0):ax==0?float3(0,b.xy):float3(b.x,0,b.y))
float2 big=TEX(Noise,xy,128.0).rg,mid=TEX(Noise,yx,16.0).rg;
float near=VCol.a;
float slope=1-N.z+(mid.g-.5)*.14+VCol.r*.22;
float wall=smoothstep(.24,.42,slope);
float forest=smoothstep(.35,.65,VCol.g+(mid.r-.5)*.8);
float soil=smoothstep(.42,.6,VCol.b+(mid.g-.5)*.7);
float3 c=0;float3 n=N;float r=.92;float hollow=1;
[branch] if(near>.01){
 [branch] if(wall<.99){
  float3 g=lerp(ON(Grass,3.2).rgb,TURN(Grass,11.0).rgb,.4)*GrassTint.rgb*lerp(.7,1.3,big.r);
  float3 f=lerp(ON(Litter,4.0).rgb,TURN(Litter,15.0).rgb,.35)*LitterTint.rgb;
  f=lerp(f,g,.3);
  float3 s=lerp(ON(Soil,3.2).rgb,TURN(Soil,9.0).rgb,.35)*SoilTint.rgb;
  c=lerp(lerp(g,f,forest),s,soil);
  float lum=dot(c,float3(.6,1.2,.5));r=lerp(.98,.74,saturate(lum*4.5));hollow=saturate(.35+lum*7);
  float3 b=lerp(UnpackNormalMap(ON(GrassN,3.2)).xyz,UnpackNormalMap(ON(SoilN,3.2)).xyz,soil);
  n=normalize(N+LIFT(b));
 }
 [branch] if(wall>.01){
  float basalt=smoothstep(.42,.58,VCol.r*.55+big.r*.6);
  float3 m=lerp(ON(Cut,4.0).rgb*CutTint.rgb,ON(Rock,7.0).rgb*RockTint.rgb,basalt);
  m=lerp(m,ON(Grass,3.2).rgb*GrassTint.rgb,smoothstep(.45,.7,N.z+(mid.g-.5)*.7)*.75);
  float3 b=UnpackNormalMap(ON(RockN,7.0)).xyz;
  float ml=dot(m,.34);hollow=lerp(hollow,saturate(.3+ml*6),wall);r=lerp(r,lerp(.95,.66,saturate(ml*5)),wall);c=lerp(c,m*lerp(.75,1.2,big.g),wall);n=normalize(lerp(n,normalize(N+LIFT(b)*1.2),wall));
 }
}
// Far away the forest is a picture of the game's own treetops, laid twice so it never repeats.
[branch] if(near<.99){
 float pick=smoothstep(.4,.6,TEX(Noise,xy,900.0).r);
 float3 t0=TEX(Canopy,xy,160.0).rgb,t1=TEX(Canopy,yx,213.0).rgb;
 float3 b0=BUMP(CanopyN,xy,160.0),b1=BUMP(CanopyN,yx,213.0);
 float3 t=lerp(t0,t1,pick)*CanopyTint.rgb*lerp(.75,1.25,big.g);
 float2 tb=lerp(b0.xy,b1.yx,pick);
 float open=smoothstep(.5,.25,VCol.g+(mid.r-.5)*.5)*.75;
 float bare=smoothstep(.3,.5,1-N.z+(big.g-.5)*.2);
 float3 dry=TEX(Grass,xy,40.0).rgb*GrassTint.rgb*1.1;
 float3 crag=lerp(CutTint.rgb,RockTint.rgb,.6)*(.16+.2*mid.g);
 float3 fc=lerp(lerp(t,dry,open),crag,bare*.8);
 float3 fn=normalize(N+float3(tb,0)*(1-open)*(1-bare));
 c=lerp(fc,c,near);n=normalize(lerp(fn,n,near));
}
// Moss collects on upward shelves, exposed rock on steep cuts.
float moss=smoothstep(.42,.68,mid.g*.7+big.g*.3)*smoothstep(.2,.72,N.z)*VCol.r;
c*=lerp(float3(1,1,1),float3(.59,.87,.44),moss*.67);
float frost=smoothstep(.15,.86,N.z+.23*(mid.r-.5))*smoothstep(.05,.95,Snow);
OutA=lerp(1,hollow,near);c*=1-.38*Wet;OutN=normalize(lerp(n,N,.56*frost));OutR=lerp(lerp(r,.55,Wet*.8),.88,frost);
c=lerp(c,float3(.56,.64,.71)*(.77+.35*mid.g),frost);
return c;
"""
# Asphalt with wheel tracks, repairs, dusty edges and worn paint. uv.x = metres from the
# centre line, uv.y = metres along; vertex red = solid centre line, blue = no paint.
ROAD = SAMPLE + """
float2 big=TEX(Noise,xy,64.0).rg,mid=TEX(Noise,yx,8.0).rg;
float U=RoadUV.x,V=RoadUV.y,edge=abs(U);
float3 a=TEX(Asphalt,xy,2.56).rgb,a2=TEX(Asphalt,yx,10.24).rgb;
float3 rough=TEX(AsphaltR,xy,2.56).rgb;
float3 b=BUMP(AsphaltN,xy,2.56);
float3 c=lerp(a,a2,.35)*Tint.rgb*lerp(.82,1.16,big.r);
float r=lerp(.62,.95,rough.g);
float tarmac=smoothstep(.6,.8,big.g);
c*=lerp(1.06,.84,tarmac);
float track=exp(-pow((abs(edge-2.15)-.76)/.27,2));
c*=1-.2*track;r-=.08*track;
float dust=smoothstep(4.0,5.0,edge+(mid.g-.5)*1.1);
c=lerp(c,TEX(Soil,xy,3.2).rgb*SoilTint.rgb,dust*.85);r=lerp(r,.95,dust);
float aa=max(fwidth(U),.004);
float side=1-smoothstep(.06-aa,.06+aa,abs(edge-4.36));
float dash=smoothstep(0,.05,frac(V/9.0)-.02)*(1-smoothstep(.33,.36,frac(V/9.0)));
float mid0=(1-smoothstep(.055-aa,.055+aa,edge))*dash*(1-VCol.r);
float twin=(1-smoothstep(.045-aa,.045+aa,abs(edge-.11)))*VCol.r;
float wear=smoothstep(.12,.45,mid.r*.7+dot(a,float3(.8,.8,.8)));
float paint=max(side,max(mid0,twin))*lerp(.45,.93,wear)*(1-dust*.7)*(1-VCol.b);
c=lerp(c,lerp(float3(.62,.6,.55),float3(.6,.44,.13),step(edge,1)),paint);
r=lerp(r,.55,paint);
float crack=(1-smoothstep(.0,.012,abs(TEX(Noise,xy,7.0).b-.5)))*smoothstep(.45,.7,big.r)*(1-dust);
// Irregular bitumen seams and warm eroded aggregate at the edge.
float seam=(1-smoothstep(.004,.021,abs(frac(V*.057+mid.r*.06+U*.011)-.5)))*smoothstep(.34,.55,big.g);
c*=1-.61*crack-.27*seam;
r=lerp(r,.43,seam);
c=lerp(c,TEX(Soil,xy,2.8).rgb*SoilTint.rgb,smoothstep(3.1,5.1,edge+mid.g*.89)*.45*(1-paint));
float fallen=smoothstep(3.9,5.2,edge+(mid.r-.5)*1.6)*smoothstep(.5,.62,TEX(Noise,yx,3.0).g);
c=lerp(c,TEX(Litter,xy,2.4).rgb*float3(.36,.36,.32),fallen*.7);r=lerp(r,.95,fallen);
// Water lies in the wheel tracks and dips; the crown and the grit between stay merely damp.
float low=big.g*.42+mid.g*.4+track*.3+(TEX(Noise,xy,2.3).r-.5)*.22;
// Shallow sheet flow collects in tyre channels and along both shoulders.
float gutter=smoothstep(2.6,4.45,edge)*(1-dust);
float pool=smoothstep(.64-.21*Wet,.72-.19*Wet,low+.11*gutter+.045*track)*smoothstep(.12,.72,Wet)*(1-fallen);
pool=saturate(pool*PuddleDepth)*(1-.8*dust);
// Finer exposed aggregate in the verge, with a mip-filtered high frequency normal.
float detail=(1-smoothstep(7.,24.,length(Rel)*.01))*Aggregate;
float2 chip=BUMP(AsphaltN,yx,.83).yx;
b.xy+=detail*chip*(.26+.48*dust);
float fissure=abs(mid.g-.52+.026*(a.r-a.g));
float split=(1-smoothstep(.001,.007+fwidth(fissure),fissure))*detail*smoothstep(.49,.7,big.g)*(1-paint);
c*=1-.58*split;
r=lerp(r,.92,split);
float sheen=Wet*(.45+.55*pool)*(1-.52*dust);
float film=Wet*(1-pool);
c*=lerp(float3(1,1,1),float3(.32,.42,.52),Wet*(1-.52*paint));c*=1-.42*pool;
r=lerp(r,lerp(.235,.105,rough.g),film*(1-.4*dust));r=lerp(r,.058,pool);
float2 rn=0;
[branch] if(Rain>.01){
 // Rings from drops, in three sizes of tile, only near the camera where they can be seen.
 float far=length(Rel)*.01,seen=1-smoothstep(12,34,far);
 [branch] if(seen>0)for(int k=0;k<3;k++){
  float2 g=q.xy*(2.6+k*1.7)+k*7.31,i=floor(g),f=frac(g)-.5;
  float h=frac(sin(dot(i,float2(21.51,59.13)))*16877.2),beat=T*(1.2+.5*k)+h*9,age=frac(beat),go=frac(sin(dot(i+floor(beat),float2(11.7,91.3)))*4517.3);
  float2 o=f-(float2(go,frac(go*17.3))-.5)*.5;float d=length(o),w=d-age*.42;
  rn+=o/max(d,.001)*sin(w*62)*exp(-w*w*420)*(1-age)*step(go,.25+Rain*.75)*seen;
 }
 // Wind ruffles the wider pools.
 rn+=(float2(TEX(Noise,xy,1.7).r,TEX(Noise,yx,2.1).g)-.5)*.05*Rain;
}
OutN=normalize(N+float3(b.xy,0)*lerp(.78,.18,Wet)*(1-.92*pool)+float3(rn,0)*lerp(.07,.19,pool));OutR=r;OutA=lerp(saturate(.25+rough.r*.85),1,pool);
float slush=Snow*smoothstep(.23,.86,mid.r*.5+.45*dust+.22*big.r+.24)*(1-.91*track)*(1-.72*paint);
c=lerp(c,float3(.51,.57,.63)*(.8+.28*rough.r),slush);
OutR=lerp(OutR,.84,slush);OutA*=1-.4*split;
float grazing=pow(1-saturate(dot(normalize(-Rel),OutN)),4);
c+=float3(.032,.054,.078)*sheen*grazing*(.72+.28*mid.g);
return c;
"""

# Any stone or concrete surface, projected from three sides.
STONE = SAMPLE + """
float3 w=pow(abs(N)+.001,4);w/=w.x+w.y+w.z;
float s=Size;
float3 c=TEX(Map,yz,s).rgb*w.x+TEX(Map,xz,s).rgb*w.y+TEX(Map,xy,s).rgb*w.z;
float3 bx=BUMP(MapN,yz,s),by=BUMP(MapN,xz,s),bz=BUMP(MapN,xy,s);
float2 mid=TEX(Noise,xy,8.0).rg;
OutN=normalize(N+(float3(0,bx.xy)*w.x+float3(by.x,0,by.y)*w.y+float3(bz.xy,0)*w.z)*.9);float lum=dot(c,.33);OutA=saturate(.3+lum*2.6);OutR=lerp(lerp(.97,.7,saturate(lum*1.7)),.42,Wet);
return (1-.42*Wet)*c*Tint.rgb*lerp(.75,1.2,mid.r)*pow(VCol.rgb,2.2);
"""


# Galvanised steel: mottled zinc, dirt from the road below and a little rust.
STEEL = SAMPLE + """
float2 a=TEX(Noise,xz,1.3).rg,b=TEX(Noise,yz,.45).rg,big=TEX(Noise,xy,24.0).rg;
float3 c=pow(VCol.rgb,2.2)*lerp(.68,1.12,a.r*.6+b.g*.4);
float rust=smoothstep(.62,.8,big.r*.6+a.g*.45);
c=lerp(c,float3(.16,.062,.026)*lerp(.6,1.3,b.r),rust*.75);
OutA=1;OutN=N;OutR=lerp(lerp(lerp(.34,.58,a.r),.9,rust),.22,Wet*.7);
return c*(1-.3*Wet);
"""


def world_material(name, code, textures, params, uv=False, **props):
    mat = new_material(name, tangent_space_normal=False, **props)
    inputs = ground_inputs(mat)
    inputs["VCol"] = inputs.pop("Col")
    # The vertex colour pin gives rgb only, so join the alpha back on.
    vc = inputs["VCol"][0]
    join = node(mat, unreal.MaterialExpressionAppendVector)
    link(vc, "", join, "A")
    link(vc, "A", join, "B")
    inputs["VCol"] = join
    inputs["Wet"] = weather(mat, "Wet")
    if name in ("M_RV_Land", "M_RV_Road"):
        inputs["Snow"] = weather(mat, "Snow")
    if uv:
        inputs["PuddleDepth"] = scalar(mat, "PuddleDepth", 1.)
        inputs["Aggregate"] = scalar(mat, "Aggregate", 1.)
        inputs["RoadUV"] = node(mat, unreal.MaterialExpressionTextureCoordinate)
        inputs["Rain"] = weather(mat, "Rain")
        inputs["T"] = node(mat, unreal.MaterialExpressionTime)
    for k, v in textures.items():
        inputs[k] = texture(mat, k, v)
    for k, v in params.items():
        inputs[k] = scalar(mat, k, v) if isinstance(v, (int, float)) else vector(mat, k, v)
    e = custom(mat, code, inputs, {"OutN": 3, "OutR": 1, "OutA": 1})
    # Earth and plants hardly shine; without this, hills facing the sun turn white.
    finish(mat, colour=e, normal=(e, "OutN"), rough=(e, "OutR"), ao=(e, "OutA"), spec=node(mat, unreal.MaterialExpressionConstant, r={"M_RV_Land": .04, "M_RV_Road": .46, "M_RV_Lake": .5, "M_RV_Steel": .6}.get(name, .2)), metal=node(mat, unreal.MaterialExpressionConstant, r=.45 if name == "M_RV_Steel" else 0))
    return mat


def foliage(name, wind):
    """Cut-out leaves lit from both sides, with a colour of their own per plant."""
    mat = new_material(name, True, blend_mode=unreal.BlendMode.BLEND_MASKED, shading_model=unreal.MaterialShadingModel.MSM_TWO_SIDED_FOLIAGE,
                       tangent_space_normal=False, opacity_mask_clip_value=.38, used_with_instanced_static_meshes=True)
    uv = node(mat, unreal.MaterialExpressionTextureCoordinate)
    map_ = node(mat, unreal.MaterialExpressionTextureSampleParameter2D, parameter_name="Map", texture=tex("grass_colour"), sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_COLOR)
    link(uv, "", map_, "UVs")
    bump = node(mat, unreal.MaterialExpressionTextureSampleParameter2D, parameter_name="MapN", texture=tex("grass_normal"), sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL)
    link(uv, "", bump, "UVs")
    # The picture knows which way every leaf faces; turn that into the world.
    flat = custom(mat, "return float3(B.xy,0);", {"B": (bump, "RGB")})
    turn = node(mat, unreal.MaterialExpressionTransform, transform_source_type=unreal.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_TANGENT, transform_type=unreal.MaterialVectorCoordTransform.TRANSFORM_WORLD)
    link(flat, "", turn, "")
    inputs = {"C": (map_, "RGB"), "Leaf": turn, "Bump": scalar(mat, "Bump", .9), "Own": node(mat, unreal.MaterialExpressionPerInstanceRandom), "Tint": vector(mat, "Tint", (1, 1, 1, 1)), "Warm": vector(mat, "Warm", (1.25, 1.02, .6, 1)),
              "N": node(mat, unreal.MaterialExpressionVertexNormalWS), "Vary": scalar(mat, "Vary", .3), "UV": uv, "Root": scalar(mat, "Root", 0.0)}
    inputs["Glow"] = (inputs["Tint"], "A")
    inputs.update(Wet=weather(mat, "Wet"), Rough=scalar(mat, "Rough", .75), Specular=scalar(mat, "Specular", .06))
    e = custom(mat, "float3 c=C*lerp(Tint.rgb,Tint.rgb*Warm.rgb,Own*Own)*lerp(1-Vary,1+Vary,frac(Own*7.13));\n"
                    "c*=lerp(1,saturate(.35+(1-UV.y)*1.6),Root);c*=1-.3*Wet;OutN=normalize(normalize(N)+Leaf*Bump);OutS=c*Glow;OutR=lerp(Rough,.5,Wet*.8);OutP=lerp(Specular,.13,Wet*.8);return c;", inputs, {"OutN": 3, "OutS": 3, "OutR": 1, "OutP": 1})
    # Grass melts into the ground at its foot, so its straight bottom never shows on a slope.
    cut = custom(mat, "float die=InterleavedGradientNoise(Parameters.SvPosition.xy,View.StateFrameIndexMod8);return A*(1-Root*step(saturate((1-UV.y)*4.5),die));", {"A": (map_, "A"), "UV": uv, "Root": inputs["Root"]}, size=1)
    pins = dict(colour=e, normal=(e, "OutN"), sub=(e, "OutS"), mask=cut, rough=(e, "OutR"), spec=(e, "OutP"))
    if wind:
        time = node(mat, unreal.MaterialExpressionTime)
        world = node(mat, unreal.MaterialExpressionWorldPosition, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_EXCLUDE_ALL_SHADER_OFFSETS)
        local = node(mat, unreal.MaterialExpressionVertexColor)
        move = custom(mat, "float2 p=W.xy*.01;float g=.6+.4*sin(T*.7+p.x*.05+p.y*.04);\n"
                           "float a=g*(sin(T*1.9+p.x*.55+p.y*.4)+.5*sin(T*4.3+p.x*1.7+p.y*1.3));\n"
                           "return float3(a,a*.6,-abs(a)*.2)*Sway*(1+1.3*Rain)*lerp(1,1-UV.y,Root);", {"Rain": weather(mat, "Rain"), "T": time, "W": world, "UV": uv, "Sway": scalar(mat, "Sway", 4.0), "Root": inputs["Root"]})
        pins["move"] = move
    finish(mat, **pins)
    return mat


def prop(name):
    """Bark and rocks: an ordinary textured surface."""
    mat = new_material(name, used_with_instanced_static_meshes=True)
    uv = node(mat, unreal.MaterialExpressionTextureCoordinate)
    c = node(mat, unreal.MaterialExpressionTextureSampleParameter2D, parameter_name="Map", texture=tex("boulder_01_colour"), sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_COLOR)
    n = node(mat, unreal.MaterialExpressionTextureSampleParameter2D, parameter_name="MapN", texture=tex("boulder_01_normal"), sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL)
    link(uv, "", c, "UVs")
    link(uv, "", n, "UVs")
    moss = vector(mat, "Moss", (.5, .75, .2, 0))
    e = custom(mat, "float3 c=C*Tint.rgb*lerp(.8,1.15,Own);return lerp(c,dot(c,.6)*Moss.rgb,saturate((N.z-.45)*2.2)*MossAmount);",
               {"C": (c, "RGB"), "Own": node(mat, unreal.MaterialExpressionPerInstanceRandom), "Tint": vector(mat, "Tint", (1, 1, 1, 1)), "Moss": moss, "MossAmount": (moss, "A"), "N": node(mat, unreal.MaterialExpressionVertexNormalWS)})
    finish(mat, colour=e, normal=(n, "RGB"), rough=scalar(mat, "Rough", .85), spec=scalar(mat, "Specular", .3))
    return mat


BEADS = """
float3 n=normalize(N)*Facing; // some bodies are built inside out
[branch] if(Wet<.02)return n;
float px=length(fwidth(L));float fine=1-smoothstep(.12,.45,px);
[branch] if(fine<=0)return n;
float up=step(.55,abs(n.z));float2 p=lerp(float2(L.x+L.y,L.z),L.xy,up);float hgt=0;
for(int k=0;k<3;k++){
 float s=k==0?.55:k==1?.95:1.9;float2 g=p/s+k*13.7;
 // On the sides the bigger drops run down.
 if(k==2&&up<.5)g.y+=T*(.25+.5*frac(sin(floor(g.x)*91.7)*431.3));
 float2 i=floor(g);float3 h=frac(sin(float3(dot(i,float2(127.1,311.7)),dot(i,float2(269.5,183.3)),dot(i,float2(419.2,371.9))))*43758.5453);
 float r=.16+.26*h.x;float2 o=frac(g)-.5-(h.xy-.5)*(1-2*r);
 float l=length(o)/r;hgt=max(hgt,step(h.z,Wet*(k==2?.45:.8))*r*s*sqrt(saturate(1-l*l)));
}
float3 a=ddx(Rel),b=ddy(Rel),r1=cross(b,n),r2=cross(n,a);float d=dot(a,r1);
return normalize(abs(d)*n-sign(d)*(ddx(hgt)*r1+ddy(hgt)*r2)*.8*fine);
"""


# Designs over the paint, by number, in the order of RVLivery::List(). Everything is worked out from where a point
# sits on the car: q.x forward, q.y to the side, q.z up, in cm. z is the height as a part of the car's own.
LIVERY = """
#define AA(v) saturate((v)/max(fwidth(v),1e-3)+.5)
int k=(int)round(Livery);
if(k<=0) return C;
struct FH{float h(float2 p){return frac(sin(dot(p,float2(41.3,289.1)))*43758.55);}}H;
float3 q=L+At.xyz;float side=abs(q.y),z=q.z/max(Size.z,1)*100,x=q.x/max(Size.x,1);
float a=0,b=0;
if(k==1){a=AA(min(side-8,24-side));b=AA(min(side-27,29-side));}
else if(k==2){float l=z-(44+11*x);a=AA(8.5-3.5*x-abs(l));b=AA(1.5-abs(l-14+3*x));}
else if(k==3){float l=z-62-34*x;a=AA(-l);b=AA(3.2-abs(l-5.5));}
else if(k==4){float w=4.5*sin(q.x*.052),v=5*sin(q.x*.052+1.3);a=AA(40+w-z);b=max(AA(1.5-abs(z-44-w)),AA(1.1-abs(z-52-v)));}
else if(k==5){float3 n0=cross(ddx(L),ddy(L));float up=step(.62,abs(n0.z)/max(length(n0),1e-6));float u=lerp(q.x+q.z*.55,q.y+q.x*.3+500,up);z=lerp(z,frac((q.x+400)/140)*100,up);float n=floor(u/9),h=H.h(float2(n,3)),g=H.h(float2(n,7));float f=abs(frac(u/9)-.5)*9;
 float lo=8+34*h,hi=lo+22+46*g;a=AA(1.7*h+.5-f)*AA(z-lo)*AA(hi-z)*step(.3,g);b=AA(1.2*g+.4-f)*AA(z-lo+9)*AA(lo+8-z)*step(h,.62);}
else if(k==6){float3 c=floor(float3(q.x+400,q.y+400.5,q.z)/11.5);float s=fmod(c.x+c.y+c.z,2);float far=(-x-.12)*1.35;float on=step(H.h(c.xy+c.z*3.7),far);a=on*(1-s);b=on*s;}
else if(k==7){float2 u=float2(q.x+.35*q.z,q.y*.8+q.z)*.0145;float v=sin(u.x*2.1+1.1*sin(u.y*1.7))+.8*sin(u.y*2.9+1.4*sin(u.x*1.3))+.4*sin(u.x*4.3-u.y*3.1);
 float t=v*3.2;float r=abs(frac(t)-.5);a=saturate((.075-r)/max(fwidth(t),1e-3)+.5);}
else if(k==8){a=max(AA(27-side),AA(22-z));b=max(AA(1.6-abs(side-30.5)),AA(1.5-abs(z-25.5)));}
else if(k==9){float u=q.x*.078+1.5*sin(z*.055+1.7*sin(q.x*.019))+.7*sin(side*.05+q.x*.03);float v=sin(u*3.1416)-(.18+.62*abs(z-66)/66);a=AA(v);b=AA(-v)*.86;}
else if(k==10){a=AA(z-71);b=max(AA(1.7-abs(z-67)),AA(z-71)*AA(1.4-abs(side-12)));}
return lerp(lerp(C,A.rgb,a),B.rgb,b);
"""

# The player's own design, drawn by RVVinyl::Paint onto one sheet: left side, right side, top. The same numbers are there.
VINYL = """
if(On<.5) return C;
float3 q=L+At.xyz;float2 u=float2(q.x/(2*Size.x)+.5,saturate(1-q.z/Size.z)),t=float2(u.x,saturate(q.y/(2*Size.y)+.5));
float2 side=float2(q.y<0?1-u.x:u.x,((q.y<0?0:488)+clamp(u.y*488,1.5,486.5))/1648),top=float2(t.x,(976+clamp(t.y*672,1.5,670.5))/1648);
float2 sx=ddx(u),sy=ddy(u),tx=ddx(t),ty=ddy(t);sx.y*=488./1648;sy.y*=488./1648;tx.y*=672./1648;ty.y*=672./1648;
float3 n=normalize(NL);bool up=n.z>.8;
float4 v=up?Vinyl.SampleGrad(VinylSampler,top,tx,ty):Vinyl.SampleGrad(VinylSampler,side,sx,sy)*(1-smoothstep(.72,.86,abs(n.x)));
return C*(1-v.a)+v.rgb;
"""

def surface(name, **props):
    """Vertex colour (sRGB) x Tint. The second uv set carries metalness and roughness."""
    if name == "M_RV_Surface":
        surface("M_RV_Tyre")
    coat = props.pop("coat", False)
    mat = new_material(name, True, **props)
    e = custom(mat, ("OutM=min(M.x+Metallic,.58);" if coat else "OutM=saturate(M.x+Metallic);") + "OutR=clamp(M.y+Roughness,.05,1);return pow(V,2.2)*Tint.rgb;",
               {"V": node(mat, unreal.MaterialExpressionVertexColor), "M": node(mat, unreal.MaterialExpressionTextureCoordinate, coordinate_index=1),
                "Tint": vector(mat, "Tint", (1, 1, 1, 1)), "Metallic": scalar(mat, "Metallic", 0), "Roughness": scalar(mat, "Roughness", .6)}, {"OutM": 1, "OutR": 1})
    pins = dict(colour=e, metal=(e, "OutM"), rough=(e, "OutR"), glow=vector(mat, "Emissive", (0, 0, 0, 1)))
    if name == "M_RV_Tyre":
        # The hub rotates. Project offsets into the world before testing the lower sidewall.
        tyre_local = node(mat, unreal.MaterialExpressionLocalPosition)
        tyre_dir = node(mat, unreal.MaterialExpressionTransform, transform_source_type=unreal.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_LOCAL, transform_type=unreal.MaterialVectorCoordTransform.TRANSFORM_WORLD)
        link(tyre_local, "", tyre_dir, "")
        pins["move"] = custom(mat, """
float3 rotated=W*(length(L)/max(.001,length(W)));
float reach=saturate(-rotated.z/max(Radius,1.));
float sidewall=smoothstep(.74,.98,reach);
float3 axle=normalize(float3(rotated.xy,.01));
float3 bulge=axle*sidewall*.49*smoothstep(3.,8.,abs(L.y));
return bulge+float3(0,0,max(0.,-rotated.z-.977*Radius)-.023*Radius);
""", {"W":tyre_dir,"L":tyre_local,"Radius":scalar(mat,"TyreRadius",33.7)})
    if coat:
        # Metal flakes in the colour, and a Fresnel rim of sky light along the edges.
        local = node(mat, unreal.MaterialExpressionLocalPosition)
        at, size = vector(mat, "LiveryAt", (0, 0, 0, 0)), vector(mat, "LiverySize", (200, 85, 140, 0))
        livery = custom(mat, LIVERY, {"C": e, "L": local, "Livery": scalar(mat, "Livery", 0), "A": vector(mat, "LiveryA", (1, 1, 1, 1)), "B": vector(mat, "LiveryB", (1, 1, 1, 1)), "At": at, "Size": size})
        sheet = node(mat, unreal.MaterialExpressionTextureObjectParameter, parameter_name="Vinyl", texture=unreal.load_asset("/Engine/EngineResources/WhiteSquareTexture"), sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_COLOR)
        body = node(mat, unreal.MaterialExpressionTransform, transform_source_type=unreal.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_WORLD, transform_type=unreal.MaterialVectorCoordTransform.TRANSFORM_LOCAL)
        link(node(mat, unreal.MaterialExpressionVertexNormalWS), "", body, "")
        vinyl = custom(mat, VINYL, {"C": livery, "L": local, "NL": body, "On": scalar(mat, "VinylOn", 0), "At": at, "Size": size, "Vinyl": sheet})
        pins["colour"] = custom(mat, "float3 p=L*7.;float fine=1-smoothstep(.35,1.1,length(fwidth(p)));float3 i=floor(p);float h=frac(sin(dot(i,float3(12.99,78.23,37.72)))*43758.55);return C*(1+(h-.5)*.34*fine);", {"C": vinyl, "L": local})
        pins["glow"] = custom(mat, "float f=pow(1-saturate(abs(dot(normalize(N),normalize(Cam)))),3.6);float3 r=reflect(-normalize(Cam),normalize(N));float horizon=exp(-abs(r.z+.035)*11.);return E+Rim*(f*(.35+.65*saturate(N.z*Facing*.5+.6))*.4+horizon*(.045+.17*f));",
                              {"E": pins["glow"], "Facing": node(mat, unreal.MaterialExpressionTwoSidedSign), "Rim": weather(mat, "Rim"), "N": node(mat, unreal.MaterialExpressionVertexNormalWS), "Cam": node(mat, unreal.MaterialExpressionCameraVectorWS)})
        pins["colour"] = custom(mat, """
float2 d=float2(L.x>0?D.y:D.x,L.x>0?E.y:E.x);
float hit=lerp(d.y,d.x,smoothstep(-20,20,L.y))*smoothstep(42,84,abs(L.y))*smoothstep(12,110,abs(L.x));
float scoreLine=abs(frac(L.z*.23+L.x*.009+.075*sin(L.x*.37))-.5);
float marks=(1-smoothstep(.0,.085,scoreLine))*smoothstep(.34,.84,hit)*saturate(1-abs(L.z-61+L.x*.046)/21);
float grit=frac(sin(dot(floor(L*1.35),float3(17.22,7.24,31.17)))*411.81);
float splash=saturate(1-(L.z+grit*13-11*sin(.14*L.x))/56)*smoothstep(43,75,abs(L.y));
float mud=SoilLoad*splash*lerp(.32,1,grit);
float3 base=lerp(C*(1-.26*hit),float3(.34,.32,.30),marks);
return lerp(base,float3(.116,.063,.032),mud);
""", {"C":pins["colour"], "L":local, "SoilLoad":scalar(mat,"RoadGrime",0.), "D":vector(mat,"RightDamage",(0,0,0,0)), "E":vector(mat,"LeftDamage",(0,0,0,0))})
        pins.update(coat=scalar(mat, "Coat", 1.0), coat_rough=custom(mat, "return clamp(R+.14*G-.027*W,.045,.36);", {"R":scalar(mat,"CoatRoughness",.095),"G":scalar(mat,"RoadGrime",0.),"W":weather(mat,"Wet")},size=1))
        mat.set_editor_property("tangent_space_normal", False)
        pins["normal"] = custom(mat, BEADS, {"Facing": node(mat, unreal.MaterialExpressionTwoSidedSign), "L": node(mat, unreal.MaterialExpressionLocalPosition), "N": node(mat, unreal.MaterialExpressionVertexNormalWS), "Wet": weather(mat, "Wet"), "T": node(mat, unreal.MaterialExpressionTime),
                                             "Rel": node(mat, unreal.MaterialExpressionWorldPosition, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE)})
    finish(mat, **pins)
    return mat


# The driver: cloth, denim, leather, skin and hair, all worked out from where a point sits on the resting
# body (driver-model.mjs). Third uv set: depth, and which kind it is.
FIGURE = """
struct FN{
 float h(float3 p){p=frac(p*.3183099+.1);p*=17.;return frac(p.x*p.y*p.z*(p.x+p.y+p.z));}
 float n(float3 x){float3 i=floor(x),f=frac(x);f=f*f*(3.-2.*f);return lerp(lerp(lerp(h(i),h(i+float3(1,0,0)),f.x),lerp(h(i+float3(0,1,0)),h(i+float3(1,1,0)),f.x),f.y),lerp(lerp(h(i+float3(0,0,1)),h(i+float3(1,0,1)),f.x),lerp(h(i+float3(0,1,1)),h(i+float3(1,1,1)),f.x),f.y),f.z);}
}F;
float3 p=float3(A.x,A.y,B.x)*1000.;int kind=(int)round(B.y);
float fine=1-smoothstep(.35,1.3,length(fwidth(p)));
float3 c=pow(V,2.2);float hgt=0,r=M.y;OutS=.5;OutK=0;
if(kind==1){float w=sin(p.x*2.1+p.z*1.3)*sin(p.y*2.1);hgt=.4*w*fine+F.n(p*.05)*1.1;c*=.9+.2*F.n(p*.05)+.07*w*fine;OutS=.25;}
else if(kind==2){float w=sin((p.x+p.z)*1.15);hgt=w*1.1*fine;c*=.9+.18*w*fine;OutS=.25;}
else if(kind==3){float w=sin((p.x+p.z+p.y)*2.6);hgt=.4*w*fine+F.n(p*.06)*1.4;float f=F.n(p*float3(.03,.012,.03));c=lerp(c*(.84+.2*w*fine),c*1.5+.03,.42*smoothstep(.45,.85,f));OutS=.25;}
else if(kind==4){hgt=F.n(p*.42)*.25*fine+F.n(p*.09)*.7;c*=.86+.28*F.n(p*.09);}
else if(kind==5){hgt=(F.n(p*1.5)*.34+F.n(p*.7)*.22)*fine;float m=F.n(p*.11);c*=1.22*lerp(float3(.93,.9,.89),float3(1.05,1.02,1.),m);c=lerp(dot(c,float3(.3,.5,.2)),c,.86);c*=.96+.08*F.n(p*.9)*fine;
 float nv=1-saturate(dot(normalize(N),normalize(Cam)));OutS=.42;OutK=c*float3(.8,.4,.3)*.22;}
else if(kind==6){c*=.72+.56*F.n(p*float3(1.6,.12,1.6));OutS=.35;}
else if(kind==7){c=lerp(c*.7,c*1.15+.003,lerp(.4,smoothstep(.35,.8,F.n(p*2.3)),fine));OutS=.2;}
// Bend the light with the height, whatever the scale on screen.
float3 q=Rel*10.,a=ddx(q),b=ddy(q),n=normalize(N),r1=cross(b,n),r2=cross(n,a);
float d=dot(a,r1);float3 g=sign(d)*(ddx(hgt)*r1+ddy(hgt)*r2);
OutN=normalize(abs(d)*n-g*.8);OutM=M.x;OutR=clamp(r,.08,1);
OutG=Rim*pow(1-saturate(dot(OutN,normalize(Cam))),3.4)*(.35+.65*saturate(n.z*.5+.6))*(kind==5?.30:.22);
return c;
"""


def figure():
    mat = new_material("M_RV_Figure", True, tangent_space_normal=False, shading_model=unreal.MaterialShadingModel.MSM_SUBSURFACE)
    uv = [node(mat, unreal.MaterialExpressionTextureCoordinate, coordinate_index=i) for i in range(3)]
    e = custom(mat, FIGURE, {"Rim": weather(mat, "Rim"), "V": node(mat, unreal.MaterialExpressionVertexColor), "A": uv[0], "M": uv[1], "B": uv[2], "N": node(mat, unreal.MaterialExpressionVertexNormalWS), "Cam": node(mat, unreal.MaterialExpressionCameraVectorWS),
               "Rel": node(mat, unreal.MaterialExpressionWorldPosition, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE)}, {"OutN": 3, "OutM": 1, "OutR": 1, "OutS": 1, "OutK": 3, "OutG": 3})
    finish(mat, colour=e, normal=(e, "OutN"), metal=(e, "OutM"), rough=(e, "OutR"), spec=(e, "OutS"), sub=(e, "OutK"), glow=(e, "OutG"), opacity=node(mat, unreal.MaterialExpressionConstant, r=.35))


# The face: skin like the body's, with lips, redness, creases and stubble painted where they belong.
# Vertex alpha: how much hair grows there. Fourth uv set: the face's own.
FACE = """
struct FN{
 float h(float3 p){p=frac(p*.3183099+.1);p*=17.;return frac(p.x*p.y*p.z*(p.x+p.y+p.z));}
 float n(float3 x){float3 i=floor(x),f=frac(x);f=f*f*(3.-2.*f);return lerp(lerp(lerp(h(i),h(i+float3(1,0,0)),f.x),lerp(h(i+float3(0,1,0)),h(i+float3(1,1,0)),f.x),f.y),lerp(lerp(h(i+float3(0,0,1)),h(i+float3(1,0,1)),f.x),lerp(h(i+float3(0,1,1)),h(i+float3(1,1,1)),f.x),f.y),f.z);}
}F;
float3 p=float3(A.x,A.y,B.x)*1000.;
float fine=1-smoothstep(.35,1.3,length(fwidth(p)));
float3 c=pow(V,2.2),m1=M1.Sample(M1Sampler,T).rgb,m2=M2.Sample(M2Sampler,T).rgb;
float m=F.n(p*.11);c*=1.22*lerp(float3(.93,.9,.89),float3(1.05,1.02,1.),m);c*=.95+.1*F.n(p*.9)*fine;
c*=lerp(float3(1,1,1),float3(1.07,.8,.76),m1.g*.55);
c*=lerp(float3(1,1,1),float3(.86,.78,.8),m2.b*.5);
float lip=m1.r;c=lerp(c,c*float3(.98,.6,.58)*lerp(1,float3(.98,.6,.62),Lips),lip*.85);
c=lerp(c,float3(.012,.009,.008),saturate(m2.g*1.3)*Liner);
c*=lerp(.22,1.,smoothstep(.15,.85,m1.b));c=lerp(dot(c,float3(.3,.5,.2)),c,.86);
// No light reaches between the lips, nor inside the mouth.
float side=saturate(abs(T.x-.5)/.088),gap=smoothstep(.019,.0135,abs(1-T.y-.4125-side*side*.0075)+side*side*.007)*step(abs(T.x-.5),.09);
gap=max(gap,step(.958,1-T.y));c*=1-.93*gap;m1.b*=1-gap;
float grow=saturate(Va);float dots=lerp(.62,smoothstep(.3,.72,F.n(p*2.6)),fine);
c=lerp(c,HairC*.6+.002,grow*lerp(dots,1,smoothstep(.55,.95,grow)*.9));
float hgt=(F.n(p*1.5)*.3+F.n(p*.7)*.2+lip*F.n(p*float3(.35,2.2,2.2))*.5)*fine;
float3 q=Rel*10.,a=ddx(q),b=ddy(q),n=normalize(N),r1=cross(b,n),r2=cross(n,a);
float d=dot(a,r1);float3 g=sign(d)*(ddx(hgt)*r1+ddy(hgt)*r2);
n=normalize(abs(d)*n-g*.8);
// The creases, in the plane of the face's own uv.
float2 ta=ddx(T),tb=ddy(T);float3 s1=r1*ta.x+r2*tb.x,s2=r1*ta.y+r2*tb.y;float l=max(dot(s1,s1),dot(s2,s2));
float2 k=MN.Sample(MNSampler,T).rg*2-1;if(l>0)n=normalize(n+(s1*k.x+s2*k.y)*rsqrt(l)*sign(d)*.9);
OutN=n*Parameters.TwoSidedSign;OutR=clamp(lerp(m2.r*.95-.02,.36,lip*.8)+.12*grow,.1,1);OutS=lerp(.42,.5,lip)*(1-gap);OutK=c*float3(.8,.4,.3)*.22*(1-grow*.7)*m1.b;OutA=saturate(m1.b*1.1);
OutG=Rim*pow(1-saturate(dot(n,normalize(Cam))),3.4)*(.35+.65*saturate(n.z*.5+.6))*.26*saturate(m1.b*1.4-.4);
return c;
"""

# The eye: uv in eye radii from the middle of the pupil.
EYE = """
float h=0;float r=length(T),a=atan2(T.y,T.x);float3 tint=pow(V,2.2);
float w=frac(sin(floor(a*30.)*12.9898)*43758.5),w2=frac(sin(floor((a+30.)*30.)*12.9898)*43758.5),f=lerp(w,w2,frac(a*30.));
float3 white=lerp(float3(.72,.69,.66),float3(.62,.4,.36),smoothstep(.5,.95,r)*.55);
float3 ring=tint*(.7+1.3*f)*lerp(1.9,.55,smoothstep(.19,.41,r))+tint*.5*pow(saturate(dot(normalize(T+1e-4),normalize(float2(.4,-1)))),3);
float3 c=lerp(ring,white,smoothstep(.405,.455,r));c=lerp(float3(.003,.003,.003),c,smoothstep(.165,.195,r));
// Shade from the lids.
c*=lerp(.42,1,smoothstep(.62,.05,T.y))*lerp(.7,1,smoothstep(-.7,-.2,T.y));
OutR=lerp(.035,.12,smoothstep(.45,.7,r));return c;
"""

# Hair: ribbons painted with strands that end one by one. uv: across (a lock's number x 4, -1..1), and root to tip.
STRAND = """
float id=round(T.x/4),e=T.x-id*4,s=(e*.5+.5)*6,k=floor(s);
float h=frac(sin(k*12.9898+id*78.233)*43758.5453),h2=frac(h*57.31+.37),far=smoothstep(.45,1.2,fwidth(s));
float tip=T.y/(.6+.4*h),thin=lerp(1.2,.25,smoothstep(.2,1,tip)),mid=abs(frac(s)-.5)*2;
OutM=lerp(step(tip,1)*step(mid,thin)*step(h2*.09,T.y+.02),step(abs(e),1.15-T.y*.9),far);
float3 c=pow(V,2.2)*lerp((.5+.9*h)*(1-.45*mid*mid),1,far*.8);
// Which way the strands run, from how the uv lies on the screen.
float3 a=ddx(Rel),b=ddy(Rel);float2 ta=ddx(T),tb=ddy(T);float det=ta.x*tb.y-ta.y*tb.x;
float3 along=(b*ta.x-a*tb.x)*sign(det);// Every strand is a thin round thread: its normal turns from one side to the other.
float3 n=normalize(N);n=dot(n,Cam)<0?-n:n;float3 w=normalize(cross(along+float3(0,0,1e-6),n));
OutT=normalize(n+w*((frac(s)-.5)*1.5*(1-far)+(h-.5)*.5)+normalize(along+float3(0,0,1e-6))*(h2-.5)*.45)*Parameters.TwoSidedSign;
OutR=.44+.2*h2;return c+(.004+c*.35)*pow(1-saturate(dot(n,normalize(Cam))),3);
"""


def person():
    def base(mat):
        return dict(V=node(mat, unreal.MaterialExpressionVertexColor), N=node(mat, unreal.MaterialExpressionVertexNormalWS), Cam=node(mat, unreal.MaterialExpressionCameraVectorWS),
                    Rel=node(mat, unreal.MaterialExpressionWorldPosition, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE))
    def uv(mat, i):
        return node(mat, unreal.MaterialExpressionTextureCoordinate, coordinate_index=i)
    mat = new_material("M_RV_Face", True, tangent_space_normal=False, shading_model=unreal.MaterialShadingModel.MSM_SUBSURFACE)
    pins = base(mat)
    e = custom(mat, FACE, {**pins, "Va": (pins["V"], "A"), "A": uv(mat, 0), "B": uv(mat, 2), "T": uv(mat, 3), "Rim": weather(mat, "Rim"), "M1": texture(mat, "Mask1", "face1_a"), "M2": texture(mat, "Mask2", "face2_a"), "MN": texture(mat, "Crease", "face_n"),
                           "HairC": vector(mat, "Hair", (.01, .008, .006, 1)), "Lips": scalar(mat, "Lips", 0), "Liner": scalar(mat, "Liner", .3)}, {"OutN": 3, "OutR": 1, "OutS": 1, "OutK": 3, "OutG": 3, "OutA": 1})
    finish(mat, colour=e, normal=(e, "OutN"), rough=(e, "OutR"), spec=(e, "OutS"), sub=(e, "OutK"), glow=(e, "OutG"), ao=(e, "OutA"), opacity=node(mat, unreal.MaterialExpressionConstant, r=.92))
    mat = new_material("M_RV_Eye", False)
    e = custom(mat, EYE, {"V": node(mat, unreal.MaterialExpressionVertexColor), "T": uv(mat, 3)}, {"OutR": 1})
    finish(mat, colour=e, rough=(e, "OutR"), spec=node(mat, unreal.MaterialExpressionConstant, r=.6))
    mat = new_material("M_RV_Strand", True, tangent_space_normal=False, blend_mode=unreal.BlendMode.BLEND_MASKED, shading_model=unreal.MaterialShadingModel.MSM_DEFAULT_LIT)
    pins = base(mat)
    e = custom(mat, STRAND, {"V": pins["V"], "N": pins["N"], "Cam": pins["Cam"], "Rel": pins["Rel"], "T": uv(mat, 3)}, {"OutM": 1, "OutT": 3, "OutR": 1})
    finish(mat, colour=e, normal=(e, "OutT"), rough=(e, "OutR"), mask=(e, "OutM"), spec=node(mat, unreal.MaterialExpressionConstant, r=.3))
    mat = new_material("M_RV_Lash", True, blend_mode=unreal.BlendMode.BLEND_MASKED)
    e = custom(mat, "float2 c=M1.Sample(M1Sampler,T).rg;return saturate(lerp(c.r,c.g,Long)*1.5);", {"T": uv(mat, 3), "M1": texture(mat, "Mask1", "lash_a"), "Long": scalar(mat, "Long", 0)}, size=1)
    finish(mat, colour=node(mat, unreal.MaterialExpressionConstant3Vector, constant=unreal.LinearColor(.008, .006, .005, 1)), rough=node(mat, unreal.MaterialExpressionConstant, r=.6), mask=e)


# Car interiors. First uv: which grain; the height bends the light the same way as on the driver.
CABIN = """
struct FN{
 float h(float3 p){p=frac(p*.3183099+.1);p*=17.;return frac(p.x*p.y*p.z*(p.x+p.y+p.z));}
 float n(float3 x){float3 i=floor(x),f=frac(x);f=f*f*(3.-2.*f);return lerp(lerp(lerp(h(i),h(i+float3(1,0,0)),f.x),lerp(h(i+float3(0,1,0)),h(i+float3(1,1,0)),f.x),f.y),lerp(lerp(h(i+float3(0,0,1)),h(i+float3(1,0,1)),f.x),lerp(h(i+float3(0,1,1)),h(i+float3(1,1,1)),f.x),f.y),f.z);}
}F;
int kind=(int)round(G.x);float3 c=pow(V,2.2),p=L*10.;float r=M.y,hgt=0;OutS=.5;
float px=length(fwidth(p)),fine=1-smoothstep(.5,1.8,px),mid=1-smoothstep(1.5,5,px);
if(kind==1){float a=F.n(p*.75),b=F.n(p*.42+7);hgt=(-pow(1-abs(a*2-1),5)*.13-pow(1-abs(b*2-1),6)*.16)*fine;float w=F.n(p*.03);r+=(w-.5)*.14+.05*a*fine;c*=.92+.16*w;OutS=.42;}
else if(kind==2){float a=F.n(p*1.3),w=F.n(p*float3(.05,.035,.05));hgt=a*.12*fine;c*=.72+.4*w+.3*(a-.5)*fine;float nv=1-saturate(dot(normalize(N),normalize(Cam)));c+=(c+.004)*nv*nv*1.3;OutS=.16;}
else if(kind==3){float3 f=abs(cross(ddx(L),ddy(L)));float2 q=(f.x>f.y&&f.x>f.z)?p.yz:(f.y>f.z?p.xz:p.xy);q/=2.2;
 float2 i=floor(q);float o=fmod(fmod(i.x-i.y,4)+4,4)<2;float2 t=frac(q);float s=o>.5?t.y:t.x;
 float3 v=normalize(Cam);float sheen=o>.5?.55+.45*abs(v.z):.5+.5*abs(v.x+v.y)*.7;c*=lerp(1,(.35+1.5*sheen*(1-.5*abs(s*2-1)))*(o>.5?1.3:.6),mid);OutS=.6;}
else if(kind==4){float a=F.n(p*1.05);hgt=a*.13*fine;c*=.94+.12*a;OutS=.35;}
else if(kind==5){float a=F.n(p*float3(.9,.9,.9)),b=F.n(p*.12);hgt=a*.8*fine;c*=.45+.9*lerp(.5,a,fine)+.35*b;OutS=.1;}
else if(kind==6){float w=sin(p.z*3.1);hgt=w*.1*fine;c*=.85+.2*w*fine;OutS=.3;}
float3 q=Rel*10.,a=ddx(q),b=ddy(q),n=normalize(N),r1=cross(b,n),r2=cross(n,a);
float d=dot(a,r1);float3 g=sign(d)*(ddx(hgt)*r1+ddy(hgt)*r2);
OutN=normalize(abs(d)*n-g*.8);OutM=M.x;OutR=clamp(r,.08,1);
return c;
"""


def cabin():
    mat = new_material("M_RV_Cabin", True, tangent_space_normal=False)
    uv = [node(mat, unreal.MaterialExpressionTextureCoordinate, coordinate_index=i) for i in range(2)]
    e = custom(mat, CABIN, {"V": node(mat, unreal.MaterialExpressionVertexColor), "G": uv[0], "M": uv[1], "L": node(mat, unreal.MaterialExpressionLocalPosition), "N": node(mat, unreal.MaterialExpressionVertexNormalWS), "Cam": node(mat, unreal.MaterialExpressionCameraVectorWS),
               "Rel": node(mat, unreal.MaterialExpressionWorldPosition, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE)}, {"OutN": 3, "OutM": 1, "OutR": 1, "OutS": 1})
    finish(mat, colour=e, normal=(e, "OutN"), metal=(e, "OutM"), rough=(e, "OutR"), spec=(e, "OutS"))


# Walls and roofs. The picture lies along the uv (metres), the bump is turned with it; rain leaves black
# streaks, and the first half metre above the ground is splashed with red earth.
WALL = SAMPLE + """
float2 uv=RoadUV;
float3 dx=ddx(Rel),dy=ddy(Rel);float2 ux=ddx(uv),uy=ddy(uv);
float3 e2=cross(dy,N),e1=cross(N,dx);
float3 Tu=e2*ux.x+e1*uy.x,Tv=e2*ux.y+e1*uy.y;float inv=rsqrt(max(max(dot(Tu,Tu),dot(Tv,Tv)),1e-9));
float2 at=uv/Cover.xy;
float3 c=Map.Sample(SS,at).rgb*pow(VCol.rgb,2.2)*Tint.rgb;
float3 b=UnpackNormalMap(MapN.Sample(SS,at)).xyz;
float2 big=TEX(Noise,xy,24.0).rg;float run=Noise.Sample(SS,float2((q.x+q.y)*.31,q.z*.045)).r,spot=Noise.Sample(SS,float2(q.x+q.y,q.z)*.31).g;
float age=smoothstep(.5,.78,run*.6+spot*.5)*Age;
c*=lerp(1,float3(.36,.37,.33),age*.8);
float foot=(1-smoothstep(.05,.75,uv.y+(spot-.5)*.5))*Splash;
c=lerp(c,c*float3(.75,.5,.36),foot*.75);
c*=lerp(.88,1.1,big.r);
float lum=dot(c,.34);
OutN=normalize(N+(Tu*b.x+Tv*b.y)*inv*Bump);OutR=lerp(Rough,.42,Wet*.8);OutA=saturate(.55+b.z*.45);
return c*(1-.34*Wet);
"""
# A town lake: dark green, ruffled in patches by the wind, still enough to mirror the sky.
LAKE = SAMPLE + """
float2 w=q.xy;float t=T;
float calm=smoothstep(.35,.62,TEX(Noise,xy,190.0).r*.7+Noise.Sample(SS,w/70+t*.004).g*.45);
float2 n=(Noise.Sample(SS,w*.17+t*float2(.011,.017)).rg+Noise.Sample(SS,w.yx*.41-t*float2(.021,.013)).gr+Noise.Sample(SS,w*1.13+t*float2(.05,-.031)).rg*.7-1.35);
float far=length(Rel)*.01;
n*=lerp(.035,.12,calm)*(1+1.4*Rain)*lerp(1,.35,smoothstep(60,400,far));
[branch] if(Rain>.01&&far<40)for(int k=0;k<2;k++){float2 g=w*(1.9+k*1.4)+k*7.31,i=floor(g),f=frac(g)-.5;float h=frac(sin(dot(i,float2(21.51,59.13)))*16877.2),beat=t*(1.1+.4*k)+h*9,a=frac(beat);float d=length(f),r=d-a*.45;n+=f/max(d,.001)*sin(r*50)*exp(-r*r*300)*(1-a)*.3*Rain;}
OutN=normalize(float3(n,1));OutR=lerp(.045,.09,calm);OutA=1;
return lerp(float3(.010,.026,.018),float3(.02,.036,.022),Noise.Sample(SS,w/45).r);
"""


def town_materials():
    wall = world_material("M_RV_Wall", WALL, dict(Noise="noise", Map="plaster_d", MapN="plaster_n"), dict(Tint=(1, 1, 1, 1), Cover=(2.4, 2.4, 0, 0), Age=.9, Splash=1.0, Bump=1.0, Rough=.88), uv=True, used_with_instanced_static_meshes=True)
    instance("MI_Plaster", wall, dict(Map="plaster_d", MapN="plaster_n"), dict(Age=.42, Splash=.8), dict(Cover=(2.4, 2.4, 0, 0), Tint=(.9, .9, .9, 1)))
    instance("MI_Laterite", wall, dict(Map="laterite_d", MapN="laterite_n"), dict(Age=.7, Splash=.4, Rough=.93, Bump=1.2), dict(Cover=(1.92, 1.6, 0, 0)))
    instance("MI_Tile", wall, dict(Map="roof_tile_d", MapN="roof_tile_n"), dict(Age=.35, Splash=0, Rough=.82, Bump=1.3), dict(Cover=(1.92, 1.92, 0, 0)))
    instance("MI_Tin", wall, dict(Map="tin_d", MapN="tin_n"), dict(Age=.3, Splash=0, Rough=.52), dict(Cover=(1.92, 1.92, 0, 0)))
    world_material("M_RV_Lake", LAKE, dict(Noise="noise"), {}, uv=True)


def materials():
    town_materials()
    figure()
    person()
    cabin()
    surface("M_RV_Surface", used_with_instanced_static_meshes=True)
    surface("M_RV_Paint", coat=True, shading_model=unreal.MaterialShadingModel.MSM_CLEAR_COAT)
    world_material("M_RV_Land", LAND, dict(Noise="noise", Grass="leafy_grass_d", GrassN="leafy_grass_n", Litter="forest_leaves_02_d", Soil="red_laterite_soil_stones_d", SoilN="red_laterite_soil_stones_n",
                   Cut="excavated_soil_wall_d", Rock="rock_face_03_d", RockN="rock_face_03_n", Canopy="canopy_d", CanopyN="canopy_n"),
                   dict(GrassTint=(.235, .38, .19, 1), LitterTint=(.27, .3, .24, 1), SoilTint=(.52, .41, .34, 1), CutTint=(.6, .43, .34, 1), RockTint=(.42, .42, .43, 1), CanopyTint=(.75, .95, 1.5, 1)))
    road = world_material("M_RV_Road", ROAD, dict(Noise="noise", Asphalt="asphalt_04_d", AsphaltN="asphalt_04_n", AsphaltR="asphalt_04_a", Soil="red_laterite_soil_stones_d", Litter="forest_leaves_02_d"),
                   dict(Tint=(.26, .265, .28, 1), SoilTint=(.5, .4, .33, 1)), uv=True)
    stone = world_material("M_RV_Stone", STONE, dict(Noise="noise", Map="mossy_stone_wall_d", MapN="mossy_stone_wall_n"), dict(Tint=(.9, .9, .9, 1), Size=2.56))
    instance("MI_Concrete", stone, dict(Map="concrete_wall_008_d", MapN="concrete_wall_008_n"), dict(Size=3.2))

    world_material("M_RV_Steel", STEEL, dict(Noise="noise"), {})

    # The soft dark patch a car leaves on the road under it.
    mat = new_material("M_RV_Shade", True, blend_mode=unreal.BlendMode.BLEND_TRANSLUCENT, shading_model=unreal.MaterialShadingModel.MSM_UNLIT)
    e = custom(mat, "float2 p=abs(UV*2-1);float2 q=max(p-float2(.45,.6),0)/float2(.55,.4);return Strength*(1-smoothstep(0,1,length(q)));", {"UV": node(mat, unreal.MaterialExpressionTextureCoordinate), "Strength": scalar(mat, "Strength", .8)}, size=1)
    finish(mat, glow=vector(mat, "Tint", (.002, .002, .003, 1)), opacity=e)

    # See-through glass that mirrors the sky at a shallow angle.
    mat = new_material("M_RV_Glass", True, blend_mode=unreal.BlendMode.BLEND_TRANSLUCENT, translucency_lighting_mode=unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
    edge = node(mat, unreal.MaterialExpressionFresnel)
    e = custom(mat, "return saturate(Opacity+(1-Opacity)*pow(saturate(F),1.24)*.87);", {"F": edge, "Opacity": scalar(mat, "Opacity", .4)}, size=1)
    finish(mat, colour=vector(mat, "Tint", (.01, .015, .02, 1)), metal=scalar(mat, "Metallic", 0), rough=scalar(mat, "Roughness", .06), spec=scalar(mat, "Specular", 1.0), opacity=e, glow=vector(mat, "Emissive", (0, 0, 0, 1)))

    # Pictures drawn by the web game: number plates, badges, dials.
    mat = new_material("M_RV_Picture", True, used_with_instanced_static_meshes=True)
    t = node(mat, unreal.MaterialExpressionTextureSampleParameter2D, parameter_name="Map", texture=unreal.load_asset("/Engine/EngineResources/WhiteSquareTexture"), sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_COLOR)
    e = custom(mat, "OutG=C*Tint.rgb*Glow+Emissive.rgb;return C*Tint.rgb;", {"C": (t, "RGB"), "Tint": vector(mat, "Tint", (1, 1, 1, 1)), "Glow": scalar(mat, "Glow", 0), "Emissive": vector(mat, "Emissive", (0, 0, 0, 1))}, {"OutG": 3})
    finish(mat, colour=e, glow=(e, "OutG"), rough=scalar(mat, "Roughness", .4))

    leaf = foliage("M_RV_Leaf", True)
    far = foliage("M_RV_Far", False)
    solid = prop("M_RV_Prop")
    tint = {"jacaranda_tree": (.62, .8, .42, .55), "island_tree_01": (.6, .8, .42, .5), "island_tree_02": (.55, .75, .4, .5), "tree_small_02": (.7, .85, .5, .55)}
    for t in TREES:
        instance(f"MI_{t}_leaves", leaf, dict(Map=f"{t}_leaves", MapN=f"{t}_leaves_n"), dict(Vary=.28, Sway=5), dict(Tint=tint[t], Warm=(1.35, 1.08, .7, 1)))
        instance(f"MI_{t}_far", far, dict(Map=f"{t}_far", MapN=f"{t}_far_n"), dict(Vary=.28), dict(Tint=tint[t], Warm=(1.35, 1.08, .7, 1)))
        instance(f"MI_{t}_bark", solid, dict(Map=f"{t}_bark", MapN=f"{t}_bark_n"), None, dict(Tint=(.62, .56, .5, 1)))
    look = {"grass": (.85, 1.05, .55, .6), "fern_02": (.75, 1.0, .55, .6), "nettle_plant": (.85, 1.05, .65, .45), "shrub_01": (.62, .8, .5, .45), "shrub_04": (.6, .75, .45, .4), "pachira_aquatica_01": (.8, 1.0, .6, .45)}
    for t in PLANTS:
        instance(f"MI_{t}", leaf, dict(Map=f"{t}_colour", MapN=f"{t}_normal"), dict(Vary=.3, Sway=3, Root=1 if t == "grass" else 0), dict(Tint=look[t]))
    for t in ROCKS:
        instance(f"MI_{t}", solid, dict(Map=f"{t}_colour", MapN=f"{t}_normal"), None, dict(Tint=(.62, .6, .58, 1), Moss=(.42, .7, .18, .55)))

    # Sky: a photograph, turned so its sun stands where the game's does. The real atmosphere
    # still hazes the hills and meets the picture at the horizon.
    mat = new_material("M_RV_Sky", True, shading_model=unreal.MaterialShadingModel.MSM_UNLIT, is_sky=True)
    ray = node(mat, unreal.MaterialExpressionCameraVectorWS)
    e = custom(mat, """
float3 d=-normalize(Ray),s=normalize(SunDir);
float round_=atan2(d.y,d.x)/6.2831853,lod=View.RealTimeReflectionCapture>0?4:0;
float2 uv=float2(frac(round_-Turn+Across+2),1-clamp(asin(saturate(d.z))/1.5707963,.002,.998));
float3 c=Sky.SampleLevel(View.MaterialTextureBilinearWrapedSampler,uv,lod).rgb*Tint.rgb;
[branch] if(Mix>.001)c=lerp(c,SkyB.SampleLevel(View.MaterialTextureBilinearWrapedSampler,float2(frac(round_-TurnB+AcrossB+2),uv.y),lod).rgb*TintB.rgb,Mix);
float2 hz=float2(smoothstep(.16,-.01,d.z),0);
c=lerp(c,Air,hz.x*Meet);
if(View.RealTimeReflectionCapture<=0)c+=SunLight*pow(saturate(dot(d,s)),9000)*SunDisk*(1-Cloud);
[branch] if(Cloud>.001){
 // Two decks of cloud drifting at different speeds, thicker and darker underneath.
 float2 g=d.xy/(max(d.z,0)+.16);
 #define CL(u) Noise.SampleLevel(View.MaterialTextureBilinearWrapedSampler,u,0)
 float a=CL(g*.045+T*.0011).r*.6+CL(g*.13+float2(T*.0024,3.1)).g*.28+CL(g*.41+float2(7.7,T*.004)).r*.12;
 float b=CL(g*.028-T*.0007+.37).g;
 float3 grey=CloudLit.rgb*lerp(.5,1.28,smoothstep(.22,.78,a))*lerp(.82,1.12,b);
 grey=lerp(grey,CloudLit.rgb*.98,smoothstep(.2,.0,d.z));
 c=lerp(c,grey,Cloud);
 c+=float3(.75,.85,1)*Flash*(.35+.9*pow(saturate(1-abs(frac((atan2(d.y,d.x)/6.2831853)-FlashAt+.5)-.5)*5),2)*smoothstep(.2,.7,a));
}
[branch] if(Bolt>.01&&View.RealTimeReflectionCapture<=0){
 struct Z{
  float n(float x){return frac(sin(x*127.1+3.7)*43758.5453);}
  float w(float e,float s){float r=0,f=11,a=.07;for(int i=0;i<5;i++){float q=e*f+s*7.31+i*3.17,k=floor(q);r+=(lerp(n(k),n(k+1),frac(q))-.5)*a;f*=2.35;a*=.52;}return r;}
  float l(float az,float el,float x0,float top,float low,float s,float slope,float thick){
   float x=x0+(top-el)*slope+w(el,s)-w(top,s);
   return step(low,el)*step(el,top)*saturate((el-low)*9+.25)*thick/(abs(az-x)+.0002);}
 }z;
 float az=(frac(round_-FlashAt+.5)-.5)*6.2831853,el=asin(saturate(d.z));
 [branch] if(abs(az)<.5&&el<.55){
  float t=z.l(az,el,0,.5,-1,Seed,0,.0016);
  for(int i=0;i<4;i++){float e=.44-.085*i-.05*z.n(Seed+i);t+=z.l(az,el,z.w(e,Seed)-z.w(.5,Seed),e,e-.1-.12*z.n(Seed+i+9),Seed+5+i,(i%2?-1:1)*(.45+.5*z.n(Seed+i+4)),.00065);}
  c+=float3(.78,.87,1)*Bolt*(min(t*t,5)+.16*t)*smoothstep(.52,.4,el);
 }
}
return c;
""", {"Ray": ray, "Sky": texture(mat, "Sky", "sky_morning"), "Across": scalar(mat, "Across", .6006), "Tint": vector(mat, "Tint", (.8, .8, .8, 1)), "Meet": scalar(mat, "Meet", .55), "SkyB": texture(mat, "SkyB", "sky_morning"), "AcrossB": scalar(mat, "AcrossB", .6006), "TintB": vector(mat, "TintB", (.8, .8, .8, 1)), "Turn": scalar(mat, "Turn", .6), "TurnB": scalar(mat, "TurnB", .6), "Mix": scalar(mat, "Mix", 0.0),
      "Bolt": scalar(mat, "Bolt", 0.0), "Seed": scalar(mat, "Seed", 0.0), "Cloud": scalar(mat, "Cloud", 0.0), "CloudLit": vector(mat, "CloudLit", (.5, .54, .58, 1)), "Flash": scalar(mat, "Flash", 0.0), "FlashAt": scalar(mat, "FlashAt", .2),
      "Noise": texture(mat, "Noise", "noise"), "T": node(mat, unreal.MaterialExpressionTime), "SunDisk": scalar(mat, "SunDisk", 6.0),
      "SunDir": node(mat, unreal.MaterialExpressionSkyAtmosphereLightDirection), "SunLight": node(mat, unreal.MaterialExpressionSkyAtmosphereLightIlluminanceOnGround),
      "Air": node(mat, unreal.MaterialExpressionSkyAtmosphereViewLuminance)})
    finish(mat, glow=e)
    rain_materials()
    effect_materials()
    water_materials()


# Everything below moves in the vertex shader: the game only tells it where the camera and the car are.
# uv0 = corner of the little square, uv1 and uv2 = four random numbers.
STREAK = """
float3 box=float3(4400,4400,1900),v=float3(Wind.xy,-1250-650*B.y);
float flake=step(B.x,Wind.z);
v=lerp(v,float3(54,32,-90-145*B.y),flake);
float3 p=box*(frac(float3(A,B.x)+frac(Clock*v/box)-Eye.rgb/box+4)-.5);p.z+=500;
p.xy+=flake*float2(33*sin(Clock*1.7+32*A.x),21*cos(Clock+22*A.y));
float3 u=v-Ride.rgb;float fast=max(.1,length(u));float3 dir=u/fast;
float dist=length(p+.001),w=max(.24,dist*.00085)*step(B.y,Amount);
w=lerp(w,step(B.y,Amount)*(.65+1.25*A.x+dist*.0007),flake);
p+=dir*(UV.y-.5)*lerp(clamp(fast*.021,22,120),w*2.3+min(fast*.002,5.),flake)+normalize(cross(dir,p+.001))*(UV.x*2-1)*w;
return p-Rel;
"""
STREAK_INK = """
float3 o=Rel-CarAt.rgb,f=CarWay.rgb,s=float3(-f.y,f.x,0);
float in_=step(abs(dot(o,f)),CarAt.a)*step(abs(dot(o,s)),CarWay.a)*step(o.z,Roof);
float d=length(Rel),x=1-abs(UV.x*2-1);
float near=smoothstep(45,190,d)*(1-smoothstep(1500,2200,d));
// Headlights pick out the drops in front of the car.
float3 h=o-f*CarAt.a;float cone=smoothstep(.9,.985,dot(normalize(h),f))*exp(-length(h)*.0016);
OutG=Lit.rgb*(1+Beam*cone);
return saturate(sqrt(x)*sin(UV.y*3.14159)*near*(1-in_)*(Lit.a*1.7+Beam*.02*cone));
"""
SPLASH = """
float beat=Clock*2.7+B.x,n=floor(beat),age=frac(beat);
float2 r=frac(A+n*float2(.754877,.569840)+B.xy);
float3 f=RoadWay.rgb,s=normalize(float3(-f.y,f.x,0));
float3 p=RoadAt.rgb+f*(r.x*2600-700)+s*(r.y*2-1)*430;
float big=lerp(2.2,5.5,B.y)*step(B.y,Amount);
float3 to=normalize(p),side=normalize(cross(float3(0,0,1),to));
p+=side*(UV.x*2-1)*big*(.5+age)+float3(0,0,1)*UV.y*big*1.5*sin(saturate(age*1.25)*3.14159);
return p-Rel;
"""
SPLASH_INK = """
float age=frac(Clock*2.7+B.x);float x=UV.x*2-1,y=UV.y;
float crown=exp(-pow((abs(x)-.25-.6*y)*5,2))*(1-y)+.5*exp(-dot(float2(x,y-.75),float2(x,y-.75))*40);
return saturate(crown*(1-age)*Lit.a*2.2*(1-smoothstep(900,2300,length(Rel))));
"""
SPRAY = """
// Independent ribbons of wheel water: dense, short kick-up and a drifting wake.
float v=saturate(abs(Speed)/34),go=Speed<0?-1:1;
float mist=step(.48,A.y),f=frac(B.y+Clock*(1.14+.034*abs(Speed))*(1.74-.87*mist));
float lane=UV2.x,front=UV2.y;
float3 w=CarWay.rgb,s=float3(-w.y,w.x,0);
float run=(28+v*(front>.5?195:505))*(.38+.72*mist)*(.77+.36*A.x);
float back=(front>.5?Axles.x:Axles.y)-go*(10+f*run);
float h=5+v*(front>.5?.55:1.)*(mist*(26+60*B.x)*f+(16+42*A.y)*4*f*(1-f));
float3 p=CarAt.rgb+w*back+s*lane*(Axles.z+(10+f*(30+55*mist))*(A.x-.27))+float3(0,0,h);
float r=lerp(3.6+9*f,9+f*(27+50*v),mist)*(.49+v*.74)*step(B.x,Amount);
float3 to=normalize(p),side=normalize(cross(float3(0,0,1),to)),up=cross(to,side);
float a=mist*(A.x*6.28+f*1.6);float2 c=UV*2-1;c=float2(c.x*cos(a)-c.y*sin(a),c.x*sin(a)+c.y*cos(a));
return p+(side*c.x+up*c.y*(.57+.28*mist))*r-Rel;
"""
SPRAY_INK = """
float v=saturate(abs(Speed)/34),mist=step(.48,A.y);
float f=frac(B.y+Clock*(1.14+.034*abs(Speed))*(1.74-.87*mist));float2 c=UV*2-1;
float puff=saturate(1-dot(c,c));
float n=Noise.Sample(View.MaterialTextureBilinearWrapedSampler,UV*lerp(.92,.32,mist)+A+float2(.11*f,0)).r;
float ink=lerp(.51*smoothstep(.49,.74,n),.142*smoothstep(.18,.77,n+.12*puff),mist);
return saturate(puff*puff*ink*smoothstep(0,.085,f)*(1-f)*(1-f)*smoothstep(.08,.7,v)*Lit.a*Wet*smoothstep(60,220,length(Rel)));
"""
# Water on the windscreen. uv is metres across and up the glass. The water is a height field: beads that sit still, drops that
# run and leave a wet track with smaller beads, and a thin film in heavy rain. xy = its slope, which bends the view.
GLASS = """
struct G{
 float3 h(float2 p){float3 q=frac(float3(p.xyx)*float3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return frac((q.xxy+q.yzz)*q.zyx);}
 float cap(float2 d,float r){return r*sqrt(saturate(1-dot(d,d)/max(r*r,1e-9)));}
 float water(float2 uv,float age,float A,float T,float F,float W){
  float z=0,wiped=0;
  for(int k=0;k<2;k++){
   float s=k?.047:.079,g=uv.x/s+k*.37,c=floor(g);float3 r=h(float2(c+50,k+9));
   float L=.3+.34*r.x,y=uv.y/L+F*(.35+1.3*r.y)/L+r.z*17+40,j=floor(y),f=y-j;float3 q=h(float2(c+50,j+k*57));
   float on=step(q.y,A*(k?.72:.62))*smoothstep(.1,.45+q.z,age);
   // It clings, then lets go.
   float dy=(f-.5-.16*sin(T*(.7+1.6*q.x)+q.z*6.28))*L;
   float x=(g-c-.5)*s-(sin(uv.y*23+r.y*6.3)+.55*sin(uv.y*51+r.x*9))*s*.12-(q.z-.5)*s*.35;
   float R=lerp(.0026,.0066,q.x*q.x)*(k?.85:1.15),behind=dy*W;
   z=max(z,on*cap(float2(x,behind>0?dy*.6:dy),R));
   float tail=on*step(0,behind)*saturate(1-abs(dy)/(L*.46))*saturate(abs(W)*4);
   wiped=max(wiped,tail*smoothstep(R*1.7,R*.7,abs(x)));
   float gap=.0125+.006*r.y,b=frac(uv.y/gap)-.5,bn=h(float2(floor(uv.y/gap)+90,c+70)).x;
   z=max(z,step(.12,tail)*cap(float2(x+(bn-.5)*R*.7,b*gap),R*(.2+.36*bn)*sqrt(tail)));
   z=max(z,cap(float2(x,0),R*.6*tail)*.2);
  }
  for(int m=0;m<3;m++){
   float s=m==0?.0062:m==1?.0108:.0187;float2 g=uv/s+m*11.3+60,i=floor(g);float3 q=h(i+m*31);
   float life=m<2?floor(T*(.1+.17*q.x)+q.y*7):floor(T*.05+q.y*7);q=h(i+m*31+life*3.7);
   float r=.12+.3*q.x*q.x;float2 d=(g-i-.5-(q.yz-.5)*(1-2*r)*.9)*float2(1,.9+.2*q.y);
   float on=step(q.z,A*(m==2?.46:.8)*(1-wiped))*smoothstep(0,.2+q.x*2.2,age);
   z=max(z,on*s*cap(d,r)*.8);
  }
  return z;
 }
}Q;
// How long ago a blade last went over this spot.
float age=60;
for(int w=0;w<2;w++){
 float2 o=UV-float2(w?-.6:.0,0);float l=length(o),a=atan2(o.y,o.x),k=(a-.05)/1.85;
 if(l>.1&&l<(w?.57:.655)&&k>0&&k<1){float u=acos(1-2*k)/6.2831853;age=min(age,min(frac(Phase-u),frac(Phase+u))*Period+Still);}
}
float e=.00055,z=Q.water(UV,age,Amount,T,Flow,Way);
float2 n=float2(Q.water(UV+float2(e,0),age,Amount,T,Flow,Way),Q.water(UV+float2(0,e),age,Amount,T,Flow,Way))-z;n/=e;
// Heavy rain never quite leaves the glass: a wavy film between the drops, and a smear behind the blade.
float2 p=UV*float2(13,7)+float2(0,Flow*9);
float2 wave=float2(Noise.SampleLevel(View.MaterialTextureBilinearWrapedSampler,p*.11,0).r,Noise.SampleLevel(View.MaterialTextureBilinearWrapedSampler,p*.11+.43,0).r)-.5;
float film=saturate(Amount*1.25-.2)*smoothstep(.05,1.2,age)*.3+exp(-age*8)*Amount*.5;
float drop=saturate(z*1500);
OutE=length(n)*drop;
n=n/sqrt(1+dot(n,n))*drop+wave*film*(1-drop)*.28;
return float3(n,max(drop,saturate(film*1.6)));
"""


def flat(name, move, ink, uses, uses_ink, **extra):
    mat = new_material(name, True, blend_mode=unreal.BlendMode.BLEND_TRANSLUCENT, shading_model=unreal.MaterialShadingModel.MSM_UNLIT, enable_responsive_aa=True)
    uv = [node(mat, unreal.MaterialExpressionTextureCoordinate, coordinate_index=i) for i in range(4)]
    rest = node(mat, unreal.MaterialExpressionWorldPosition, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE_NO_OFFSETS)
    real = node(mat, unreal.MaterialExpressionWorldPosition, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE)
    made = {"UV": uv[0], "A": uv[1], "B": uv[2], "UV2": uv[3]}

    def get(k):
        if k not in made:
            if k == "Wet":
                made[k] = weather(mat, "Wet")
            elif k == "Noise":
                made[k] = texture(mat, "Noise", "noise")
            elif k in ("Clock", "Amount", "Speed", "Roof", "Beam"):
                made[k] = scalar(mat, k, 0.0)
            else:
                made[k] = vector(mat, k, (0, 0, 0, 0))
        return made[k]

    def pin(k):
        # Vector parameters give rgb; join the alpha back on where it is used.
        e = get(k)
        if k not in ("CarAt", "CarWay", "Lit", "Eye", "Ride", "Wind", "RoadAt", "RoadWay", "Axles"):
            return e
        if k + "+" not in made:
            j = node(mat, unreal.MaterialExpressionAppendVector)
            link(e, "", j, "A")
            link(e, "A", j, "B")
            made[k + "+"] = j
        return made[k + "+"]

    go = custom(mat, move, dict({k: pin(k) for k in uses}, Rel=rest))
    a = custom(mat, ink, dict({k: pin(k) for k in uses_ink}, Rel=real), {"OutG": 3} if "OutG" in ink else None, size=1)
    fade = node(mat, unreal.MaterialExpressionDepthFade, fade_distance_default=extra.get("fade", 4.0))
    link(a, "", fade, "")
    finish(mat, glow=(a, "OutG") if "OutG" in ink else (get("Lit"), ""), opacity=fade, move=go)


def effect_materials():
    """Tyre smoke, skid marks and exhaust flames (RVEffects.cpp)."""
    def corner(mat, i=0):
        return node(mat, unreal.MaterialExpressionTextureCoordinate, coordinate_index=i)

    def shade(mat):
        vc = node(mat, unreal.MaterialExpressionVertexColor)
        return {"V": (vc, ""), "Al": (vc, "A")}

    unlit = dict(shading_model=unreal.MaterialShadingModel.MSM_UNLIT)
    mat = new_material("M_RV_Puff", True, blend_mode=unreal.BlendMode.BLEND_TRANSLUCENT, enable_responsive_aa=True, **unlit)
    e = custom(mat, """
float2 c=UV*2-1;float d=dot(c,c);
#define NS(u) Noise.Sample(View.MaterialTextureBilinearWrapedSampler,u).r
float n=NS(UV*.21+S.x*7+float2(0,S.y*.03))*.65+NS(UV*.55+S.x*3-S.y*.05)*.35;
float body=smoothstep(1,.05,d+(n-.5)*1.1);
// Lit from above, darker underneath and in the hollows.
OutC=Lit.rgb*V*lerp(.62,1.12,saturate(.5-c.y*.32+(n-.5)*.9));
return saturate(body*body*Al*1.25);
""", {"UV": corner(mat), "S": corner(mat, 1), "Noise": texture(mat, "Noise", "noise"), "Lit": vector(mat, "Lit", (.6, .62, .65, 1)), **shade(mat)}, {"OutC": 3}, size=1)
    fade = node(mat, unreal.MaterialExpressionDepthFade, fade_distance_default=45.0)
    link(e, "", fade, "")
    finish(mat, glow=(e, "OutC"), opacity=fade)

    mat = new_material("M_RV_Skid", True, blend_mode=unreal.BlendMode.BLEND_TRANSLUCENT, **unlit)
    e = custom(mat, """
float x=abs(UV.x*2-1);float n=Noise.Sample(View.MaterialTextureBilinearWrapedSampler,float2(UV.x*.12,UV.y*.7)).r,g=Noise.Sample(View.MaterialTextureBilinearWrapedSampler,float2(UV.x*.3,UV.y*1.9)).g;
float ribs=.72+.28*smoothstep(.1,.3,abs(frac(UV.x*4)-.5));
return saturate(Al*(1-smoothstep(.72,1,x))*ribs*lerp(.6,1,n)*lerp(.8,1,g)*.97*(1-smoothstep(22,38,Clock-S.x)));
""", {"UV": corner(mat), "S": corner(mat, 1), "Noise": texture(mat, "Noise", "noise"), "Clock": scalar(mat, "Clock", 0.0), "Al": shade(mat)["Al"]}, size=1)
    finish(mat, glow=vector(mat, "Tint", (.004, .004, .0045, 1)), opacity=e)

    # A jet of burning fuel: blue at the pipe, white-hot, then orange. uv1.x = 1 is the round burst seen from behind.
    mat = new_material("M_RV_Flame", True, blend_mode=unreal.BlendMode.BLEND_ADDITIVE, enable_responsive_aa=True, **unlit)
    e = custom(mat, """
float k=V.r,s=V.g*17;float2 c=float2(UV.x*2-1,UV.y);
#define NS(u) Noise.Sample(View.MaterialTextureBilinearWrapedSampler,u).r
float n=NS(float2(UV.x*.22+s,UV.y*.3-k*.5+s))-.5,m=NS(float2(UV.x*.6-s,UV.y*.9-k*1.3))-.5;
float3 blue=float3(.12,.3,1.6),hot=float3(2.6,1.9,1.1),warm=float3(2.2,.62,.09);
float f;float3 col;
if(S.x<.5){
 float wide=lerp(.38,.9,sqrt(saturate(c.y*2.4)))*sqrt(saturate(1.05-c.y));
 f=saturate(1-abs(c.x+n*.9*c.y)/max(wide+m*.5,.02));f*=smoothstep(0,.05,c.y)*smoothstep(1,.45,c.y+n*.7);
 col=lerp(blue,lerp(hot,warm,smoothstep(.25,.8,c.y+(1-f)*.35)),smoothstep(.02,.24,c.y));
}else{
 float2 q=UV*2-1;float d=length(q)+n*.8+m*.3;f=saturate(1-d);
 col=lerp(warm,hot,smoothstep(.25,.75,f));f=f*f*1.3+.10*saturate(1-length(q))*saturate(1-length(q));
}
return col*f*f*Al*(1-k*k)*14;
""", {"UV": corner(mat), "S": corner(mat, 1), "Noise": texture(mat, "Noise", "noise"), **shade(mat)})
    finish(mat, glow=e)


# A pool: the bed seen through the moving surface, sunlight gathered into bright nets on it (caustics),
# and over that what the mirror picture shows, stronger at a shallow angle.
WATER = """
struct W0{
 float2 h(float2 p){float3 q=frac(float3(p.xyx)*float3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return frac((q.xx+q.yz)*q.zy);}
 float cell(float2 p,float t){float2 i=floor(p),f=frac(p);float d=9;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){float2 g=float2(x,y),o=h(i+g);o=.5+.46*sin(t+6.2831*o);float2 r=g+o-f;d=min(d,dot(r,r));}return sqrt(d);}
 float net(float2 p,float t){p+=.22*sin(p.yx*1.9+t*.7);float a=cell(p*1.35,t*1.15),b=cell(p*1.35*1.31+7.3,-t*.95);return pow(saturate(min(a,b)*1.28),4.2);}
}F;
#define NS(u) Noise.Sample(View.MaterialTextureBilinearWrapedSampler,u)
float2 q=Pos.xy*.01;float3 v=normalize(Cam);float in_=smoothstep(0,.62,VCol.r);
float d=length(q-Impact.xy);float2 way=(q-Impact.xy)/max(d,.05);
float2 n=(NS(q*.21+T*.031).rg+NS(q*.57-T*.047).gr-1)*.5+way*sin(d*8.5-T*7.5)*exp(-d*.6)*.35;
float3 N=normalize(float3(n*.34,1));
float deep=.12+.75*in_;
float2 b=q-v.xy/max(v.z,.28)*deep*.72+n*.16*deep;
float3 bed=Bed.Sample(View.MaterialTextureBilinearWrapedSampler,b/1.9).rgb*float3(.62,.72,.7);
float3 c=bed*exp(-deep*float3(1.9,.62,.7)*1.15)+float3(.004,.017,.016)*in_;
float light=F.net(b*1.15,T)*(1-.6*in_*0)*smoothstep(.05,.3,deep);
c*=.75+3.4*light;
float froth=NS(q*.9+way*T*-.12).r*.6+NS(q*2.3-T*.2).g*.4;
float foam=saturate(smoothstep(1.7,.2,d+(froth-.5)*1.6)+smoothstep(.16,.0,VCol.r+(froth-.5)*.13)*.16);
c=lerp(c,float3(.62,.68,.7),foam);
float f=.025+.975*pow(1-saturate(dot(N,v)),5);
float2 uv=float2(1-SP.x,SP.y)+n*float2(.05,.03);
OutE=Planar*Mirror.SampleLevel(View.MaterialTextureBilinearClampedSampler,uv,.7).rgb*f*(1-foam);
OutN=N;OutR=lerp(.05,.8,foam);OutS=lerp(.45,.1,Planar);
return c;
"""
FALLS = """
#define NS(u) Noise.Sample(View.MaterialTextureBilinearWrapedSampler,u).r
float x=abs(frac(UV.x)*2-1),k=S.x;
float a=NS(float2(UV.x*.9,UV.y*.34-T*.52)),b=NS(float2(UV.x*2.3+.4,UV.y*.8-T*.93)),c=NS(float2(UV.x*.35,UV.y*.12-T*.21));
float strand=a*.5+b*.35+c*.3;
float body=smoothstep(.38,.72,strand+.16*(1-k))*(1-smoothstep(.55,1,x+(b-.5)*.7))*smoothstep(0,.06,k);
OutC=Lit.rgb*Lit.rgb*1.35*lerp(float3(.72,.88,1),1.1,saturate(strand*1.5-.3));
return saturate(body*lerp(.62,.9,k)*(S.y>.5?.55:.72));
"""


# Water that runs across the tarmac: a thin film with ripples drawn along its way, foam at its head and edges.
FLOW = """
#define NS(u) Noise.Sample(View.MaterialTextureBilinearWrapedSampler,u)
float2 q=UV;float e=VCol.r,head=VCol.g;
float2 a=NS(float2(q.x*.34,q.y*.12-T*.21)).rg,b=NS(float2(q.x*.9+.3,q.y*.33-T*.47)).gr,c=NS(float2(q.x*2.3,q.y*.8-T*1.05)).rg;
float strand=a.r*.45+b.r*.35+c.r*.3;
float foam=smoothstep(.70,.92,strand+.36*pow(head,3.5));
float2 n=(a+b*.8+c*.6-1.2)*.33;float2 side=float2(-Way.y,Way.x);
OutN=normalize(float3(Way.xy*n.y+side*n.x,1));
OutR=lerp(.045,.6,foam);
float body=smoothstep(.12,.5,e+(strand-.5)*1.3)*saturate(e*6);
OutO=saturate(body*lerp(.42,.8,foam));
return lerp(float3(.034,.03,.024),float3(.42,.45,.46),foam);
"""
# A hole in the tarmac on a flat patch: the picture is shifted with depth, the sides are lit by their own
# slope, and rain collects at the bottom.
HOLE = """
#define NS(u) Noise.Sample(View.MaterialTextureBilinearWrapedSampler,u).r
struct H0{
 float edge(float2 p,float s,Texture2D N,SamplerState m){float a=atan2(p.y,p.x)/6.2831853;float2 d=normalize(p+1e-4);
  float w=N.SampleLevel(m,d*.17+s*3.1,0).r-.5,z=N.SampleLevel(m,d*.55+s*1.7,0).r-.5;return length(p)*(1-w*.75-z*.36);}
}F;
#define MS View.MaterialTextureBilinearWrapedSampler
float s=VCol.r,deep=.05+.05*VCol.g;float2 p=UV;float3 v=normalize(Cam);float size=1.75*VCol.g;
float2 way=v.xy/max(v.z,.22)/max(size,.3);
float hgt=0;float2 q=p;
for(int i=0;i<6;i++){float r=F.edge(q,s,Noise,MS);hgt=deep*(1-smoothstep(.40,.60,r))*(.82+.36*NS(q*.6+s));q=p-way*hgt;}
float r=F.edge(q,s,Noise,MS),r0=F.edge(p,s,Noise,MS);
float in_=1-smoothstep(.50,.60,r);
float e=.02;float hx=(1-smoothstep(.40,.60,F.edge(q+float2(e,0),s,Noise,MS)))-(1-smoothstep(.40,.60,F.edge(q-float2(e,0),s,Noise,MS)));
float hy=(1-smoothstep(.40,.60,F.edge(q+float2(0,e),s,Noise,MS)))-(1-smoothstep(.40,.60,F.edge(q-float2(0,e),s,Noise,MS)));
float2 w=Pos.xy*.01;
float3 soil=Soil.Sample(MS,(w-way*size*hgt)*.9).rgb,tar=Tar.Sample(MS,w*.55).rgb;
float3 inner=lerp(soil*float3(.34,.29,.25),tar*.32,.35+.4*NS(w*1.7));
float crack=smoothstep(.10,.0,abs(NS(w*.9+s)-.5)*1.3)*smoothstep(1.0,.62,r0);
float3 rim=tar*float3(.235,.24,.25)*(1-.55*crack);
float3 c=lerp(rim,inner,in_);
float side=saturate(length(float2(hx,hy))*1.1);
c*=lerp(1,.52,in_*saturate(1-(.60-r)*3.2))*lerp(1,.62,side);
float pool=smoothstep(.15,.55,Wet)*smoothstep(.46,.33,r+(NS(w*.8)-.5)*.1);
c=lerp(c*(1-.35*Wet),float3(.02,.017,.013),pool);
float3 n=normalize(float3(float2(hx,hy)*deep/(2*e*max(size,.3))*1.5+(NS(w*7)-.5)*.35*in_,1));
OutN=normalize(lerp(n,float3(0,0,1),pool));OutR=lerp(lerp(.93,.5,Wet),.04,pool);
OutM=step(r0+(NS(w*2.7)-.5)*.34+.12*frac(sin(dot(Parameters.SvPosition.xy,float2(12.99,78.23)))*43758.5),.86);
return c;
"""


def water_materials():
    pos = lambda mat: node(mat, unreal.MaterialExpressionWorldPosition)
    cam = lambda mat: node(mat, unreal.MaterialExpressionCameraVectorWS)
    screen = lambda mat: (node(mat, unreal.MaterialExpressionScreenPosition), "ViewportUV")
    mat = new_material("M_RV_Water", tangent_space_normal=False)
    e = custom(mat, WATER, {"Pos": pos(mat), "Cam": cam(mat), "VCol": node(mat, unreal.MaterialExpressionVertexColor), "SP": screen(mat), "T": node(mat, unreal.MaterialExpressionTime), "Impact": vector(mat, "Impact", (0, 0, 0, 0)),
                            "Planar": scalar(mat, "Planar", 0.0), "Noise": texture(mat, "Noise", "noise"), "Bed": texture(mat, "Bed", "red_laterite_soil_stones_d"), "Mirror": texture(mat, "Mirror", "noise")}, {"OutE": 3, "OutN": 3, "OutR": 1, "OutS": 1})
    finish(mat, colour=e, glow=(e, "OutE"), normal=(e, "OutN"), rough=(e, "OutR"), spec=(e, "OutS"))

    mat = new_material("M_RV_Falls", True, blend_mode=unreal.BlendMode.BLEND_TRANSLUCENT, shading_model=unreal.MaterialShadingModel.MSM_UNLIT, enable_responsive_aa=True)
    e = custom(mat, FALLS, {"UV": node(mat, unreal.MaterialExpressionTextureCoordinate), "S": node(mat, unreal.MaterialExpressionTextureCoordinate, coordinate_index=1), "T": node(mat, unreal.MaterialExpressionTime),
                            "Noise": texture(mat, "Noise", "noise"), "Lit": vector(mat, "Lit", (.6, .62, .65, 1))}, {"OutC": 3}, size=1)
    fade = node(mat, unreal.MaterialExpressionDepthFade, fade_distance_default=25.0)
    link(e, "", fade, "")
    finish(mat, glow=(e, "OutC"), opacity=fade)

    mat = new_material("M_RV_Flow", False, blend_mode=unreal.BlendMode.BLEND_TRANSLUCENT, translucency_lighting_mode=unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING, tangent_space_normal=False)
    e = custom(mat, FLOW, {"UV": node(mat, unreal.MaterialExpressionTextureCoordinate), "VCol": node(mat, unreal.MaterialExpressionVertexColor), "T": node(mat, unreal.MaterialExpressionTime), "Way": vector(mat, "Way", (1, 0, 0, 0)),
                           "Noise": texture(mat, "Noise", "noise")}, {"OutN": 3, "OutR": 1, "OutO": 1})
    finish(mat, colour=e, normal=(e, "OutN"), rough=(e, "OutR"), opacity=(e, "OutO"), spec=node(mat, unreal.MaterialExpressionConstant, r=.5))

    mat = new_material("M_RV_Hole", False, blend_mode=unreal.BlendMode.BLEND_MASKED, tangent_space_normal=False, opacity_mask_clip_value=.5)
    e = custom(mat, HOLE, {"UV": node(mat, unreal.MaterialExpressionTextureCoordinate), "VCol": node(mat, unreal.MaterialExpressionVertexColor), "Pos": pos(mat), "Cam": cam(mat), "Wet": weather(mat, "Wet"),
                           "Noise": texture(mat, "Noise", "noise"), "Soil": texture(mat, "Soil", "red_laterite_soil_stones_d"), "Tar": texture(mat, "Tar", "asphalt_04_d")}, {"OutN": 3, "OutR": 1, "OutM": 1})
    finish(mat, colour=e, normal=(e, "OutN"), rough=(e, "OutR"), mask=(e, "OutM"), spec=node(mat, unreal.MaterialExpressionConstant, r=.3))

    # The garage floor: dark resin with a little unevenness over a true mirror.
    mat = new_material("M_RV_Floor")
    e = custom(mat, """
float2 q=Pos.xy*.01;
#define NS(u) Noise.Sample(View.MaterialTextureBilinearWrapedSampler,u)
float2 a=NS(q*.17).rg,b=NS(q*1.3).gr;float worn=saturate(a.r*.7+b.r*.5-.35);
float f=.045+.955*pow(1-saturate(normalize(Cam).z),5);
float2 uv=float2(1-SP.x,SP.y)+(b-.5)*.006;
float3 m=0;float lod=1.2+2.2*worn;
for(int k=0;k<4;k++){float s=k*1.5708+.6;m+=Mirror.SampleLevel(View.MaterialTextureBilinearClampedSampler,uv+float2(cos(s),sin(s)*1.7)*.0022*(1+worn),lod).rgb*.25;}
OutE=Planar*m*saturate(f*2.1+.035)*lerp(1,.6,worn);
OutR=lerp(.24,.5,worn);
return float3(.046,.051,.058)*lerp(.8,1.25,a.g);
""", {"Pos": pos(mat), "Cam": cam(mat), "SP": screen(mat), "Planar": scalar(mat, "Planar", 0.0), "Noise": texture(mat, "Noise", "noise"), "Mirror": texture(mat, "Mirror", "noise")}, {"OutE": 3, "OutR": 1})
    finish(mat, colour=e, glow=(e, "OutE"), rough=(e, "OutR"), spec=node(mat, unreal.MaterialExpressionConstant, r=.3))


def rain_materials():
    flat("M_RV_Rain", STREAK, STREAK_INK, ("UV", "A", "B", "Clock", "Eye", "Ride", "Wind", "Amount"), ("UV", "CarAt", "CarWay", "Roof", "Lit", "Beam"))
    flat("M_RV_Splash", SPLASH, SPLASH_INK, ("UV", "A", "B", "Clock", "RoadAt", "RoadWay", "Amount"), ("UV", "B", "Clock", "Lit"), fade=1.0)
    flat("M_RV_Spray", SPRAY, SPRAY_INK, ("UV", "A", "B", "UV2", "Clock", "Speed", "CarAt", "CarWay", "Axles", "Amount"), ("UV", "A", "B", "Clock", "Speed", "Lit", "Noise", "Wet"), fade=30.0)
    mat = new_material("M_RV_Drops", True, blend_mode=unreal.BlendMode.BLEND_TRANSLUCENT, shading_model=unreal.MaterialShadingModel.MSM_UNLIT, enable_responsive_aa=True)
    e = custom(mat, GLASS, {"UV": node(mat, unreal.MaterialExpressionTextureCoordinate), "T": scalar(mat, "Clock", 0.0), "Amount": scalar(mat, "Amount", 0.0), "Phase": scalar(mat, "Phase", 0.0),
                            "Period": scalar(mat, "Period", 1.4), "Still": scalar(mat, "Still", 0.0), "Flow": scalar(mat, "Flow", 0.0), "Way": scalar(mat, "Way", 1.0), "Noise": texture(mat, "Noise", "noise")}, {"OutE": 1})
    # A drop is a tiny lens: it shows the view upside down, with a dark rim and a glint of sky.
    bend = custom(mat, "return float2(-B.x,B.y)*.061*step(.01,B.z);", {"B": e}, size=2)
    seen = node(mat, unreal.MaterialExpressionSceneColor)
    link(bend, "", seen, "")
    look = custom(mat, "float l=length(B.xy),k=saturate(E*2);float rim=smoothstep(.55,1,l);float glint=smoothstep(.24,.0,length(B.xy-float2(-.36,-.5)));float low=saturate(B.y);return S*(1+.16*k-.62*rim*k)+Lit.rgb*k*(glint*1.15+low*low*.22+.03);",
                  {"S": seen, "B": e, "E": (e, "OutE"), "Lit": vector(mat, "Lit", (.4, .43, .46, 1))})
    finish(mat, glow=look, opacity=custom(mat, "return saturate(B.z)*.97;", {"B": e}, size=1))


def dress():
    """Give every mesh its materials and join the trees' levels of detail."""
    # Editor subsystems are not started in a commandlet; their default object does the work.
    sizes = unreal.get_default_object(unreal.StaticMeshEditorSubsystem)

    def mesh(name):
        m = unreal.load_asset(f"{ROOT}/Meshes/SM_{name}")
        if not m:
            problems.append("mesh " + name)
        return m

    def put(m, choose):
        for i, slot in enumerate(m.static_materials):
            m.set_material(i, unreal.load_asset(f"{FOLDER}/{choose(str(slot.material_slot_name))}"))

    for t in TREES:
        lods = [mesh(f"{t}_{i}") for i in range(3) if assets.does_asset_exist(f"{ROOT}/Meshes/SM_{t}_{i}")]
        if len(lods) == 3:
            for m in lods:
                put(m, lambda slot: f"MI_{t}_{slot}")
            for i in (1, 2):
                if sizes.set_lod_from_static_mesh(lods[0], i, lods[i], 0, True) != i:
                    problems.append(f"{t} level {i}")
            sizes.set_lod_screen_sizes(lods[0], [1.0, .34, .12])
            assets.save_loaded_asset(lods[0])
            for i in (1, 2):
                assets.delete_asset(f"{ROOT}/Meshes/SM_{t}_{i}")
        elif lods:
            put(lods[0], lambda slot: f"MI_{t}_{slot}")
            assets.save_loaded_asset(lods[0])
        if lods:
            unreal.log(f"Redline: {t} levels {lods[0].get_num_lods()} sizes {list(sizes.get_lod_screen_sizes(lods[0]))} slots {[(str(s.material_slot_name), s.material_interface.get_name()) for s in lods[0].static_materials]}")
    for path in assets.list_assets(ROOT + "/Meshes", False):
        name = path.split(".")[-1][3:]
        owner = next((t for t in PLANTS + ROCKS if name.startswith(t)), None)
        if owner:
            m = unreal.load_asset(path)
            put(m, lambda slot: f"MI_{owner}")
            assets.save_loaded_asset(m)


if not QUICK:
    import_textures()
    import_meshes()
elif "-rvskies" in COMMAND:
    import_textures(True)
elif "-rvtrees" in COMMAND:
    import_meshes(True)
elif "-rvface" in COMMAND:
    import_textures(driver_only=True)
elif "-rvtown" in COMMAND:
    import_textures(town_only=True)
if "-rvtown" in COMMAND:
    town_materials()
    surface("M_RV_Surface", used_with_instanced_static_meshes=True)
    picture = unreal.load_asset(f"{FOLDER}/M_RV_Picture")
    picture.set_editor_property("used_with_instanced_static_meshes", True)
    lib.recompile_material(picture)
    assets.save_asset(f"{FOLDER}/M_RV_Picture")
elif "-rvtyre" in COMMAND:
    surface("M_RV_Tyre")
elif "-rv022" in COMMAND:
    surface("M_RV_Tyre")
    world_material("M_RV_Land", LAND, dict(Noise="noise", Grass="leafy_grass_d", GrassN="leafy_grass_n", Litter="forest_leaves_02_d", Soil="red_laterite_soil_stones_d", SoilN="red_laterite_soil_stones_n",
                   Cut="excavated_soil_wall_d", Rock="rock_face_03_d", RockN="rock_face_03_n", Canopy="canopy_d", CanopyN="canopy_n"),
                   dict(GrassTint=(.235, .38, .19, 1), LitterTint=(.27, .3, .24, 1), SoilTint=(.52, .41, .34, 1), CutTint=(.6, .43, .34, 1), RockTint=(.42, .42, .43, 1), CanopyTint=(.75, .95, 1.5, 1)))
    road = world_material("M_RV_Road", ROAD, dict(Noise="noise", Asphalt="asphalt_04_d", AsphaltN="asphalt_04_n", AsphaltR="asphalt_04_a", Soil="red_laterite_soil_stones_d", Litter="forest_leaves_02_d"),
                   dict(Tint=(.26, .265, .28, 1), SoilTint=(.5, .4, .33, 1)), uv=True)
    instance("MI_RV_Cloud", unreal.load_asset("/Engine/EngineSky/VolumetricClouds/m_SimpleVolumetricCloud_Inst"))
    instance("MI_RV_Asphalt", road, scalars={"PuddleDepth":1.0,"Aggregate":1.0})
    surface("M_RV_Paint", coat=True, shading_model=unreal.MaterialShadingModel.MSM_CLEAR_COAT)
    mat = new_material("M_RV_Glass", True, blend_mode=unreal.BlendMode.BLEND_TRANSLUCENT, translucency_lighting_mode=unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
    edge = node(mat, unreal.MaterialExpressionFresnel)
    e = custom(mat, "return saturate(Opacity+(1-Opacity)*pow(saturate(F),1.24)*.87);", {"F": edge, "Opacity": scalar(mat, "Opacity", .4)}, size=1)
    finish(mat, colour=vector(mat, "Tint", (.01, .015, .02, 1)), metal=scalar(mat, "Metallic", 0), rough=scalar(mat, "Roughness", .06), spec=scalar(mat, "Specular", 1.0), opacity=e, glow=vector(mat, "Emissive", (0, 0, 0, 1)))

    flat("M_RV_Rain", STREAK, STREAK_INK, ("UV", "A", "B", "Clock", "Eye", "Ride", "Wind", "Amount"), ("UV", "CarAt", "CarWay", "Roof", "Lit", "Beam"))
elif "-rvroad20" in COMMAND:
    world_material("M_RV_Road", ROAD, dict(Noise="noise", Asphalt="asphalt_04_d", AsphaltN="asphalt_04_n", AsphaltR="asphalt_04_a", Soil="red_laterite_soil_stones_d", Litter="forest_leaves_02_d"),
                   dict(Tint=(.26, .265, .28, 1), SoilTint=(.5, .4, .33, 1)), uv=True)
elif "-rv010materials" in COMMAND:
    surface("M_RV_Paint", coat=True, shading_model=unreal.MaterialShadingModel.MSM_CLEAR_COAT)
    world_material("M_RV_Road", ROAD, dict(Noise="noise", Asphalt="asphalt_04_d", AsphaltN="asphalt_04_n", AsphaltR="asphalt_04_a", Soil="red_laterite_soil_stones_d", Litter="forest_leaves_02_d"),
                   dict(Tint=(.26, .265, .28, 1), SoilTint=(.5, .4, .33, 1)), uv=True)
    rain_materials()
else:
    materials()
if not QUICK or "-rvroad20" in COMMAND or "-rv010materials" in COMMAND:
    instance("MI_RV_Asphalt", unreal.load_asset(f"{FOLDER}/M_RV_Road"), scalars={"PuddleDepth":1.0,"Aggregate":1.0})
    instance("MI_RV_Cloud", unreal.load_asset("/Engine/EngineSky/VolumetricClouds/m_SimpleVolumetricCloud_Inst"))
if not QUICK or "-rvtrees" in COMMAND:
    dress()
if not assets.does_asset_exist("/Game/Maps/Amboli"):
    world = tools.create_asset("Amboli", "/Game/Maps", unreal.World, unreal.WorldFactory())
    assets.save_loaded_asset(world)
    unreal.log("Redline: created /Game/Maps/Amboli")
for old in ("M_RV_Ground",):
    if "-rvtyre" not in COMMAND and "-rv022" not in COMMAND and "-rvroad20" not in COMMAND and assets.does_asset_exist(f"{FOLDER}/{old}"):
        assets.delete_asset(f"{FOLDER}/{old}")
for p in sorted(set(problems)):
    unreal.log_error("Redline problem: " + p)
unreal.log(f"Redline: content setup finished, {len(set(problems))} problems")
