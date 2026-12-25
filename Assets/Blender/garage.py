"""Rebuild the V22 body shells with Blender in background mode."""
import bpy, math, json, base64, struct
from pathlib import Path
out = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
data = {}
def pack(data,fmt):
    return base64.b64encode(struct.pack('<'+str(len(data))+fmt,*data)).decode('ascii')

def loft(name, rows, count, power, contour, offset):
    verts, quads = [],[]
    for j,(y,w,b,f) in enumerate(rows):
        for i in range(count):
            t = 2*math.pi*i/count
            a,c = math.sin(t),math.cos(t)
            scale = (abs(a)**power+abs(c)**power)**(-1/power)
            k = a*scale
            z = (b+f+c*scale*(f-b))/2
            x = k*(w+contour(y,z,k))
            h=y
            if name=='Sahyadri':
                # Stamp a continuous crown and twin folds in the bonnet patch.
                crown=ease((z-.93)/.30)*ease((y-1.11)/.088)
                h+=crown*(.048*(1-(x/.89)**2)+.029*math.exp(-((abs(x)-.472)/.107)**2)-.021*ease((z-1.52)/.46))
            verts.append((x,-z,h))
            if j:
                m = j*count+i
                n = j*count+(i+1)%count
                quads.append((m-count,n-count,n,m))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],quads)
    mesh.update()
    ob=bpy.data.objects.new(name,mesh)
    bpy.context.scene.collection.objects.link(ob)
    ob.location.x = offset
    for face in mesh.polygons: face.use_smooth=True
    mat=bpy.data.materials.new(name+' enamel')
    mat.diffuse_color=((.014,.115,.81,1) if offset>0 else (.048,.065,.097,1))
    mat.metallic=.46
    mat.roughness=.18
    ob.data.materials.append(mat)
    mod=ob.modifiers.new('Continuous shoulders','SUBSURF')
    mod.levels=2
    mod.render_levels=2
    bpy.context.view_layer.update()
    ev=ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    g=ev.to_mesh()
    g.calc_loop_triangles()
    pos=[round(v*10000) for p in g.vertices for v in (p.co.x,p.co.z,-p.co.y)]
    ix=[i for face in g.loop_triangles for i in face.vertices]
    assert max(ix)<65536
    data[name]=[pack(pos,'h'),pack(ix,'H')]
    print(name,len(g.vertices),len(ix)//3)
    ev.to_mesh_clear()

def ease(v):
    v=max(0,min(1,v))
    return v*v*(3-2*v)

def suv(y,z,k):
    d=math.hypot(min(abs(z+1.34),abs(z-1.31)),max(0,y-.373))
    return (.058*(1-ease((d-.443)/.202))+.026*(1-ease((y-.56)/.25)))*ease((abs(k)-.68)/.2)
# The chin, belt and tailgate are cross-sections of the same skin. Tight
# support loops only at the crease and the lower edge of the door.
loft('Sahyadri',[
 (.254,.712,-2.116,1.915),(.272,.798,-2.201,2.017),(.321,.848,-2.249,2.092),
 (.402,.889,-2.27,2.121),(.48,.907,-2.274,2.131),(.534,.918,-2.263,2.128),
 (.583,.923,-2.235,2.125),(.682,.918,-2.226,2.128),(.732,.911,-2.231,2.12),
 (.769,.902,-2.234,2.10),(.813,.894,-2.227,2.093),(.949,.884,-2.229,2.091),
 (1.035,.885,-2.214,2.071),(1.099,.886,-2.204,2.046),
 (1.144,.871,-2.184,2.016),(1.177,.847,-2.164,1.985),
 (1.193,.795,-2.14,1.937),(1.197,.697,-2.108,1.869),
 (1.199,.582,-1.966,1.653),(1.198,.493,-1.692,1.351),
 (1.19,.329,-1.37,1.154),(1.18,.07,-.95,.971)],92,6.45,suv,-1.6)
loft('Sahyadri roof',[
 (1.766,.755,-2.083,.493),(1.795,.77,-2.107,.513),
 (1.823,.763,-2.097,.49),(1.861,.72,-2.045,.42),
 (1.89,.612,-1.942,.338),(1.91,.392,-1.783,.158),
 (1.923,.102,-1.217,-.295),(1.924,.005,-.804,-.788)],48,6.42,lambda *x:0,-1.6)
def arch(y,z,k):
    swell=math.exp(-((min(abs(z+1.34),abs(z-1.31))/.59)**4))
    return .063*swell*ease((y-.19)/.20)*(1-ease((y-.59)/.307))*abs(k)**4
loft('Skynix',[
 (.124,.786,-2.182,2.218),(.135,.859,-2.211,2.264),(.173,.886,-2.236,2.266),
 (.226,.877,-2.211,2.224),(.284,.875,-2.208,2.209),(.41,.879,-2.234,2.213),
 (.48,.872,-2.237,2.22),(.508,.867,-2.225,2.20),(.528,.868,-2.198,2.193),
 (.564,.875,-2.199,2.179),(.689,.886,-2.197,2.167),(.755,.889,-2.19,2.149),
 (.788,.888,-2.185,2.144),(.814,.884,-2.176,2.098),(.851,.87,-2.172,1.781),
 (.898,.858,-2.153,1.346),(.938,.839,-2.127,1.063),(.957,.807,-2.078,1.015),
 (.969,.74,-1.987,.976),(.973,.53,-1.717,.824),(.97,.05,-.8,.1)],100,8.3,arch,1.6)
loft('Skynix roof',[(1.352,.667,-.902,.382),(1.38,.663,-.86,.347),
 (1.41,.628,-.802,.301),(1.427,.564,-.72,.216),(1.442,.426,-.604,.077),
 (1.45,.177,-.474,-.088),(1.451,.008,-.29,-.284)],44,5.7,lambda *x:0,1.6)
(out/'garage.mesh.json').write_text(json.dumps(data,separators=(',',':')))
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Garage.blend'))
