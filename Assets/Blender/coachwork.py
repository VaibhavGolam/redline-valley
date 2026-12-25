import bpy, json, pathlib
bpy.ops.wm.read_factory_settings(use_empty=True)
out={}
# Cross sections in lateral, vertical, longitudinal game coordinates
def loft(color,sections,r):
    verts=[]
    for z,w,y,t,h in sections:
        for x,v in [(-w,y),(w,y),(t,h),(-t,h)]:
            verts.append((x,z,v))
    n=len(verts)
    faces=[(0,1,2,3),tuple(range(n-1,n-5,-1))]
    for i in range(0,n-4,4):
        for j in range(4):
            a,b=i+j,i+(j+1)%4
            faces.append((b,a,a+4,b+4))
    m=bpy.data.meshes.new(color)
    m.from_pydata(verts,[],faces)
    o=bpy.data.objects.new(color,m)
    bpy.context.collection.objects.link(o)
    b=o.modifiers.new('Edge highlights','BEVEL')
    b.width=r
    b.segments=3
    bpy.context.view_layer.update()
    mesh=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    mesh.calc_loop_triangles()
    data=out.setdefault(color,[])
    for tri in mesh.loop_triangles:
        for idx in tri.vertices:
            x,z,y=mesh.vertices[idx].co
            data.extend(round(v,5) for v in (x,y,z))
loft('fff0cd',[(-2.09,.83,.31,.86,.91),(-1.78,.91,.24,.89,.97),(-.7,.9,.24,.86,1.0),(.75,.9,.24,.86,.95),(1.7,.92,.26,.87,.86),(2.07,.8,.31,.8,.75)],.055)
loft('213746',[(-1.66,.824,.94,.82,.96),(-.88,.846,.95,.682,1.485),(.39,.84,.92,.68,1.47),(1.13,.827,.9,.816,.92)],.024)
loft('fff0cd',[(-.96,.70,1.44,.685,1.51),(-.61,.70,1.45,.68,1.55),(.44,.69,1.43,.67,1.51)],.03)
loft('202933',[(-2.15,.875,.29,.888,.48),(-1.97,.89,.28,.89,.48)],.038)
path=pathlib.Path(__file__).parent
(path/'body.json').write_text(json.dumps(out))
bpy.ops.wm.save_as_mainfile(filepath=str(path/'Talao.blend'))
