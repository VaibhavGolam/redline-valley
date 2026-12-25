"""Redline Valley driver sculpt. Run with Blender in background mode.
Profiles use millimetres. The runtime swaps material slots and garment groups.
The .blend keeps the editable subdivision cages. Only evaluated meshes ship.
"""
import bpy,bmesh,json,math
from pathlib import Path
from math import sin,cos,pi
root=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
palette={'skin':'c58560','coat':'b81429','hem':'191924','trim':'2a2c39','stripe':'e8d7ba','denim':'293b52','sole':'191a21','shoe':'e4e0d8','boot':'302d31','bare':'c58560','glove':'201f26','arm':'b81429','jaw':'362524','hair':'201c24'}
parts={}
def piece(name,material,verts,faces,steps=1):
    geo=bpy.data.meshes.new(name)
    geo.from_pydata([(x*.001,-z*.001,y*.001) for x,y,z in verts],[],faces)
    bm=bmesh.new()
    bm.from_mesh(geo)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    bm.to_mesh(geo)
    bm.free()
    obj=bpy.data.objects.new(name,geo)
    bpy.context.collection.objects.link(obj)
    m=bpy.data.materials.get(material) or bpy.data.materials.new(material)
    m.diffuse_color=tuple((c/255)**2.2 for c in bytes.fromhex(palette[material]))+(1,)
    geo.materials.append(m)
    for p in geo.polygons:p.use_smooth=True
    sub=obj.modifiers.new('Tailored surface','SUBSURF')
    sub.levels=sub.render_levels=steps
    parts[name]=(obj,material)

def shell(name,mat,rows,N=16,steps=1,front=None,power=1):
    v=[]
    for j,row in enumerate(rows):
        y,w,d,z,x=(*row,0,0)[:5]
        for i in range(N):
            a=2*pi*i/N
            u,k=sin(a),cos(a)
            P=lambda f:math.copysign(abs(f)**power,f)
            point=(x+w*P(u),y,z+d*P(k))
            v.append(front(*point,k,j) if front else point)
    ring_mesh(name,mat,v,N,steps)

def ring_mesh(name,mat,v,N,steps):
    f=[tuple(range(N)),tuple(range(len(v)-N,len(v)))]
    for j in range(len(v)//N-1):
        for i in range(N):
            a=j*N+i;b=j*N+(i+1)%N
            f.append((a,b,b+N,a+N))
    piece(name,mat,v,f,steps)

# Contiguous face, temples, cheeks and nasal bridge. Head-local coordinates.
def face(x,y,z,k,j):
    if k<.4:return x,y,z
    def bump(cx,cy,sx,sy):
        return math.exp(-((abs(x)-cx)/sx)**2-((y-cy)/sy)**2)
    z+=9*bump(54,-33,29,23)-6*bump(43,-4,24,13)+5*bump(45,18,36,13)
    z+=16*bump(0,-22,14,36)+18*bump(0,-42,16,11)+8*bump(14,-45,12,7)
    z+=4*bump(0,-71,35,18)
    return x,y,z
head_profile=[(-135,19,22,59),(-132,37,40,55),(-122,55,58,38),(-109,73,76,21),(-93,82,85,12),(-74,91,94,8),(-59,98,98,4),(-49,102,101,1),(-44,104,103,0),(-38,106,104,0),(-30,108,108,-2),(-17,110,110,-5),(-5,110,111,-7),(7,109,112,-8),(20,108,113,-7),(37,109,113,-7),(62,107,114,-10),(85,101,107,-13),(114,84,94,-14),(134,51,62,-15),(143,20,26,-15)]
shell('head','skin',head_profile,56,1,face,.89)
shell('neck','skin',[(1370,94,78),(1420,72,74),(1490,60,65),(1565,62,66,-3),(1610,78,75,-10)])
shell('jacket','coat',[(930,156,100),(955,180,117),(1000,181,115),(1014,175,119,4),(1040,187,125,3),(1051,175,112),(1104,166,113),(1150,167,112),(1200,178,120),(1264,202,137),(1312,217,135),(1364,238,116),(1390,226,105),(1415,145,97),(1434,88,82)],24,2,power=.9)
shell('waist','hem',[(930,168,109),(940,182,118),(968,185,119),(977,179,116)],24,power=.9)
shell('collar','trim',[(1392,102,93),(1410,110,101),(1462,97,90),(1473,89,84),(1463,73,71),(1418,72,68)],24)
shell('piping','stripe',[(1446,98,90),(1446,104,97),(1450,104,97),(1450,98,90)],32)
shell('hips','denim',[(820,122,78),(853,175,108),(900,181,116),(958,161,105)],20)
for side in [-1,1]:
    tag='L' if side<0 else 'R'
    def pair(name,mat,rows,n=14,steps=1,power=1):
        shell(name+tag,mat,[(y,w,d,z,x*side) for y,w,d,z,x in rows],n,steps,power=power)
    pair('sleeve','arm',[(887,42,45,61,259),(926,54,55,51,267),(963,62,64,44,271),(1012,67,72,28,277),(1050,70,73,17,280),(1071,64,65,10,280),(1088,60,65,1,278),(1101,71,68,-6,275),(1114,63,59,-9,273),(1154,64,72,-12,267),(1220,75,86,-4,246),(1290,84,92,0,225),(1340,83,85,0,212),(1370,68,68,0,208),(1398,34,40,0,196)],16,2)
    pair('cuff','hem',[(880,44,44,66,258),(895,51,52,62,260),(929,56,57,52,267),(937,52,51,51,268)])
    pair('band','stripe',[(1229,76,86,-3,244),(1235,78,89,-3,242),(1269,82,93,-1,231),(1276,81,92,-1,229)])
    pair('underband','trim',[(1196,73,84,-6,254),(1203,75,85,-6,252),(1212,75,86,-5,249)])
    pair('hand','glove',[(795,23,31,85,245),(812,34,46,85,249),(838,34,51,76,252),(880,28,45,63,257),(910,29,32,59,261)])
    for j in range(4):
        Z=118-j*22;Y=[752,743,749,765][j]
        pair('finger'+str(j),'glove',[(Y,9,8,Z-11,228),(Y+7,12,12,Z-6,229),(Y+29,14,13,Z,243),(813,14,14,Z,256),(832,12,12,Z,253)],9)
    pair('thumb','glove',[(794,10,10,125,211),(804,15,16,126,213),(846,20,19,110,222),(878,15,19,87,244)],10)
    pair('leg','denim',[(83,51,49,-1,154),(119,56,56,-1,153),(156,66,64,-2,151),(170,60,58,1,151),(182,64,65,0,150),(229,58,59,0,149),(319,68,73,-7,145),(392,78,84,-4,139),(462,74,74,11,136),(483,78,81,16,134),(498,74,78,19,131),(515,82,88,17,130),(532,78,83,16,128),(555,81,78,12,126),(641,91,96,8,116),(738,99,107,4,106),(847,101,116,0,95),(907,87,102,-1,93),(942,67,79,-1,91)],16,2)
    # Shoes shaped around the toe cap and heel. Other styles use the same soles.
    pair('sole','sole',[(5,52,120,47,154),(7,68,146,47,154),(22,70,148,47,154),(31,70,146,47,154),(38,64,139,47,154)],20,1,.77)
    pair('runner','shoe',[(24,63,136,47,154),(34,69,145,47,154),(57,68,143,46,154),(71,67,137,42,154),(82,64,109,24,154),(107,62,87,-1,154),(133,63,72,-10,154),(146,61,66,-11,154)],20,1,.8)
    pair('boot','boot',[(92,60,78,-5,154),(133,69,80,-3,154),(177,69,73,-4,154),(213,73,74,-5,154),(224,70,68,-4,154)],16)
    pair('foot','bare',[(26,51,130,42,154),(44,65,140,46,154),(69,61,131,43,154),(96,52,64,-5,154),(122,49,54,-4,154)],20)
    pair('ear','skin',[(-64,8,9,-5,104),(-48,16,20,-5,111),(-11,18,21,-9,112),(7,16,14,-6,111),(15,6,8,-4,108)])
# Fit each ring to the skull at its own height, including the nape. Lowering
# a complete crown ring makes it intersect the wider back of the head.
def sample(rows, y):
    for a,b in zip(rows, rows[1:]):
        if y<=b[0]:
            t=(y-a[0])/(b[0]-a[0])
            return tuple(u+t*(v-u) for u,v in zip(a[1:],b[1:]))
    return rows[-1][1:]

def scalp():
    n=56
    # Degrees from the forehead. Turn above the ears and taper into the neck.
    edge=[(0,66),(13,70),(28,68),(43,58),(55,46),(60,20),(68,14),
          (71,-8),(77,-10),(82,11),(91,16),(101,4),(112,-30),
          (128,-49),(146,-59),(167,-65),(180,-63)]
    def point(a,y,pad):
        w,d,z=sample(head_profile,y)
        def curve(t): return math.copysign(abs(t)**.89,t)
        return ((w+pad)*curve(sin(a)),y,z+(d+pad)*curve(cos(a)))
    columns=[]
    for i in range(n):
        a=i*2*pi/n
        line,=sample(edge,math.degrees(min(a,2*pi-a)))
        # Roll the bottom under the skin to close the seam at grazing angles.
        column=[point(a,line+1,-5),point(a,line,2),point(a,line+3,4)]
        for j in range(1,13):
            t=j/12
            y=line+3+(85-line-3)*t
            pad=4+4*min(1,(y-line)/40)
            column.append(point(a,y,pad))
        for y,w,d,z in [(105,100,111,-13),(124,87,99,-14),(142,62,75,-15),(152,35,45,-15),(155,12,17,-15)]:
            column.append((w*sin(a),y,z+d*cos(a)))
        columns.append(column)
    v=[pt for ring in zip(*columns) for pt in ring]
    ring_mesh('scalp','hair',v,n,1)
scalp()
# Keep head assets editable in their local space for integration in the cockpit.
for name,(obj,mat) in parts.items():
    if name.startswith(('head','ear','scalp')):obj.location.z=1.64
    if name.startswith(('foot', 'boot')):obj.hide_set(True);obj.hide_render=True
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(root/'Driver.blend'),compress=True)
out={}
dg=bpy.context.evaluated_depsgraph_get()
for name,(obj,slot) in parts.items():
    evaluated=obj.evaluated_get(dg)
    mesh=evaluated.to_mesh()
    mesh.calc_loop_triangles()
    vertices=[round(f*10000) for v in mesh.vertices for f in (v.co.x,v.co.z,-v.co.y)]
    out[name]=[slot,vertices,[i for tri in mesh.loop_triangles for i in tri.vertices]]
    evaluated.to_mesh_clear()
(root/'driver.mesh.json').write_text(json.dumps(out,separators=(',',':')))
print('Driver export',len(out),'components',sum(len(m[2])//3 for m in out.values()),'triangles')
