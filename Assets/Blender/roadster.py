"""Build V06's roadster shell. Blender Z is up, +Y points forwards."""
import bpy, math, pathlib, json
from math import sin,cos,pi
bpy.ops.wm.read_factory_settings(use_empty=True)
folder=pathlib.Path(__file__).parent
def surface(name,rows,material):
    verts=[];faces=[];n=32
    for j,(y,z,w,h) in enumerate(rows):
        for i in range(n):
            a=2*pi*i/n
            verts.append((w*cos(a),y,z+h*sin(a)))
            if j:
                k=j*n+i;u=j*n+(i+1)%n
                faces.append((k-n,k,u,u-n))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    m=bpy.data.materials.get(material) or bpy.data.materials.new(material)
    m.diffuse_color=tuple((x/255)**2.2 for x in bytes.fromhex(material))+(1,)
    mesh.materials.append(m)
    sub=obj.modifiers.new('Contour','SUBSURF');sub.levels=1;sub.render_levels=2
    for poly in mesh.polygons: poly.use_smooth=True
surface('Sculpted fuel tank',[(-.22,.82,.003,.002),(-.17,.86,.117,.084),(-.08,.92,.159,.131),(.12,.949,.229,.174),(.265,.957,.212,.162),(.384,.953,.124,.115),(.421,.99,.003,.003)],'bf391f')
surface('Leather saddle',[(-.904,.923,.004,.004),(-.802,.924,.131,.047),(-.557,.90,.165,.069),(-.365,.845,.159,.061),(-.202,.813,.132,.053),(-.084,.833,.139,.076),(.028,.836,.001,.001)],'382526')
surface('Tail cowl',[(-.961,.848,.001,.001),(-.862,.847,.15,.074),(-.633,.821,.172,.084),(-.352,.757,.148,.076),(-.104,.719,.104,.043),(-.035,.717,.001,.001)],'bd391f')
surface('Chain guard',[(-.692,.518,.002,.002),(-.53,.545,.104,.044),(-.33,.547,.127,.091),(-.11,.567,.135,.142),(.066,.577,.006,.006)],'202630')
surface('Front fender',[(.395,.542,.002,.002),(.487,.665,.081,.047),(.719,.717,.111,.047),(.883,.68,.091,.038),(1.036,.595,.002,.002)],'bd391f')
surface('Engine sump',[(-.26,.361,.003,.002),(-.119,.39,.178,.097),(.153,.406,.171,.116),(.27,.416,.128,.087),(.322,.466,.002,.002)],'262c31')
bpy.context.view_layer.update()
graph=bpy.context.evaluated_depsgraph_get()
parts=[]
for ob in bpy.context.scene.objects:
    geo=ob.evaluated_get(graph).data
    parts.append(dict(name=ob.name,paint=ob.data.materials[0].name,
        xyz=[round(x,5) for v in geo.vertices for x in (v.co.x,v.co.z,v.co.y)],
        indices=[i for tri in geo.loop_triangles for i in reversed(tri.vertices[:])]))
assert all(p['indices'] for p in parts)
(folder/'roadster.json').write_text(json.dumps(parts,separators=(',',':')))
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Roadster.blend'))
