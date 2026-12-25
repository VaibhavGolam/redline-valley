"""Author a linked, flat-shaded street kit with baked ambient shading, one mesh per prop."""
import bpy,bmesh,math,random,json,pathlib
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
out=pathlib.Path(__file__).parent
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(24)
materials={}
assets={}
def mat(c):
 if c not in materials:
  m=bpy.data.materials.new(c)
  m.diffuse_color=tuple((int(c[i:i+2],16)/255)**2.2 for i in [0,2,4])+(1,)
  materials[c]=m
 return materials[c]
def start():
 global bm,palette
 bm=bmesh.new();palette=[]
def shape(c,x,y,z,w,h,d,kind='',angle=0,tilt=0):
 if c not in palette:palette.append(c)
 transform=Matrix.Translation((x,-z,y))@Matrix.Rotation(angle,4,'Y')@Matrix.Rotation(tilt,4,'X')@Matrix.Diagonal((w,d,h,1))
 if kind=='ball':v=bmesh.ops.create_icosphere(bm,subdivisions=1,radius=.56,matrix=transform)['verts']
 elif kind:v=bmesh.ops.create_cone(bm,cap_ends=True,segments=9,radius1=.5,radius2=.5 if kind=='tube' else .035,depth=1,matrix=transform)['verts']
 else:v=bmesh.ops.create_cube(bm,size=1,matrix=transform)['verts']
 for vert in v:
  for f in vert.link_faces:f.material_index=palette.index(c)
def finish(name):
 if name not in ['pine','cedar']:
  for _ in range(2):
   big=[e for e in bm.edges if e.calc_length()>2.6 and max((f.calc_area() for f in e.link_faces),default=0)>5]
   if big:bmesh.ops.subdivide_edges(bm,edges=big,cuts=1,use_grid_fill=True)
 bm.normal_update()
 mesh=bpy.data.meshes.new(name)
 bm.to_mesh(mesh);bm.free()
 for c in palette:mesh.materials.append(mat(c))
 obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj)
 obj.location=(len(assets)%5*26,len(assets)//5*29,0)
 mesh.calc_loop_triangles()
 tree=BVHTree.FromPolygons([v.co for v in mesh.vertices],[tuple(p.vertices) for p in mesh.polygons])
 rays=[]
 for i in range(40):
  y=(i+.5)/40;r=math.sqrt(1-y*y);t=i*2.39996
  rays.append(Vector((r*math.cos(t),r*math.sin(t),y)))
 standing=name not in ['board']
 cache={}
 def light(co,n):
  key=(round(co.x,2),round(co.y,2),round(co.z,2),round(n.x,1),round(n.y,1),round(n.z,1))
  if key not in cache:
   total=hit=0
   for d in rays:
    for d in (d,Vector((d.x,d.y,-d.z*.6)).normalized()):
     w=d.dot(n)
     if w<=.05:continue
     total+=w
     p=co+n*.03
     if tree.ray_cast(p,d,3.4)[0] is not None:hit+=w
     elif standing and d.z<0 and -p.z/d.z<2.6:hit+=w*.55
   cache[key]=1-.78*(hit/max(total,.01))**.85
  return round(cache[key]*12)/12
 points=[];indices=[];colors=[];lookup={}
 for face in mesh.loop_triangles:
  c=palette[face.material_index]
  middle=sum((mesh.vertices[v].co for v in face.vertices),Vector())/3
  for v in face.vertices:
   # Sample just inside the corner, clear of the pieces it touches.
   ao=light(mesh.vertices[v].co.lerp(middle,.07),face.normal)
   key=(v,c,ao)
   if key not in lookup:
    lookup[key]=len(colors)
    x,y,z=mesh.vertices[v].co
    points.extend(round(a,4) for a in (x,z,-y))
    lin=lambda k:int((((int(c[k:k+2],16)/255)**2.2*ao)**(1/2.2))*255+.5)
    colors.append(lin(0)<<16|lin(2)<<8|lin(4))
   indices.append(lookup[key])
 assets[name]=[points,colors,indices]
white='fff1cc';steel='233142';timber='764631';pane='153449';gold='ffb33e'
for style,wall,roof,awning in [('chalet','bd7747','393240','db4932'),('villa','ecca93','b24127','198077'),('shop','ca693e','38434a','dd3839'),('inn','e9c582','235457','277993')]:
 start()
 shape(wall,0,2.9,0,11,6,9)
 for s in [-1,1]:
  shape(roof,s*2.93,7.06,0,6.54,.35,10.2,angle=s*.38)
  for i in range(8):shape(wall,0,6+i*.25,s*4.37,10.98-i*1.29,.27,.18)
  shape(timber,s*5.32,3,4.56,.27,6,.26)
  for z in [-2.75,0,2.75]:
   for y in [1.85,4.65]:shape(pane,s*5.51,y,z,.12,1.44,1.61)
 shape(roof,3.73,7.3,-2,.86,3,.89)
 shape(white,0,3.13,4.65,11.5,.29,.65)
 for x in [-3.5,0,3.5]:
  shape(timber,x,4.66,4.55,2.4,1.93,.19)
  shape(pane,x,4.66,4.67,2.1,1.61,.16)
  shape(white,x,4.66,4.8,.088,1.65,.09)
  shape(white,x,3.7,4.7,2.66,.14,.45)
  shape('243241',x,1.49,4.53,3.32,2.98,.22)
  shape('3d6880',x,1.75,4.67,2.96,2.07,.16)
  shape(gold,x,2.6,4.77,2.92,.09,.05)
 for i in range(17):shape(awning if i%2==0 else white,(i-8)*.645,2.91,5.32,.65,.17,1.69,tilt=.26)
 # Tile courses, ridge, gutters and a chimney cap.
 dark={'393240':'2d2834','b24127':'94331e','38434a':'2c353b','235457':'1b4346'}[roof]
 for s in [-1,1]:
  for i in range(9):
   u=.45+i*.7
   shape(dark if i%2 else roof,s*(u*math.cos(.38)),8.36-u*math.sin(.38),0,.74,.09,10.32,angle=s*.42)
  shape(white,s*5.98,5.98,0,.17,.2,10.3)
  shape(white,s*5.6,2.95,4.62,.12,5.9,.12)
 shape(dark,0,8.42,0,.5,.2,10.4)
 shape('5b4a44',3.73,8.84,-2,1.1,.2,1.12)
 for x in [3.55,3.92]:shape('a5573a',x,9.05,-2,.22,.32,.22,'tube')
 # Framed windows on the side and rear walls.
 for s in [-1,1]:
  for z in [-2.75,0,2.75]:
   for y in [1.85,4.65]:
    shape(white,s*5.54,y-.8,z,.3,.12,1.94);shape(white,s*5.53,y+.78,z,.2,.13,1.86)
    for k in [-.86,0,.86]:shape(white,s*5.55,y,z+k,.12,1.5,.085)
 for x in [-3.5,0,3.5]:
  shape(pane,x,4.4,-4.52,1.9,1.5,.12)
  for k in [-1,0,1]:shape(white,x+k*.98,4.4,-4.57,.1,1.56,.12)
  shape(white,x,3.58,-4.6,2.2,.12,.28)
 # A stone plinth, door and wall lanterns.
 shape('7d7468',0,.22,0,11.24,.5,9.24)
 shape(timber,0,1.32,4.71,1.16,2.6,.1);shape(pane,0,1.75,4.77,.84,1.3,.07);shape(gold,.42,1.12,4.82,.07,.26,.08)
 for x in [-1.72,1.72,-5.2,5.2]:shape(steel,x,2.05,4.78,.16,.34,.2);shape('ffe2a0',x,2.02,4.84,.12,.22,.16)
 if style in ['villa','shop']:
  for x in [-3.5,0,3.5]:
   shape('74452c',x,3.86,4.96,2.2,.26,.34)
   for k in range(5):shape(['4e8a3b','d8443f','6ba046','f0b43c','4b7f36'][k],x-.88+k*.44,4.08,4.98,.46,.36,.42,'ball')
 if style in ['inn','chalet']:
  shape(timber,0,3.48,5.18,11.5,.23,1.6)
  shape(timber,0,4.48,5.91,11.5,.11,.14)
  for j in range(-12,13):shape(timber,j*.46,3.95,5.91,.08,.99,.08)
 finish(style)
for name,c in [('pine','1b593a'),('cedar','215849')]:
 start()
 shape('594129',0,4.15,0,.48,8.3,.48,'tube')
 for i in range(6):
  r=5.1-.56*i
  shape(c,0,3.7+i*1.19,0,r,3.86,r,'cone')
  for j in range(4):
   t=j*1.57+i*1.18
   shape(random.choice([c,'387746','236042','437b41']),math.cos(t)*r*.22,3.06+i*1.18,math.sin(t)*r*.22,r*.53,2.42,r*.53,'cone')
 finish(name)
start()
for x in [-2.3,2.3]:
 for z in [-1,1]:shape(steel,x,1.41,z,.105,2.82,.105)
shape('2d5358',0,1.35,-1,4.7,2.61,.1)
shape(steel,0,2.82,0,5.4,.24,2.7)
shape(gold,0,2.84,1.36,5.44,.22,.06)
shape(white,1.68,1.64,-.91,1.01,1.52,.05)
for j in range(6):shape('247983',1.68,1.24+j*.17,-.87,.81,.06,.04)
shape(timber,-.48,.58,-.38,3.4,.14,.7)
for x in [-1.87,.87]:shape(steel,x,.28,-.38,.12,.56,.45)
finish('shelter')
start()
shape('247573',0,.57,0,2.45,1.1,1.33)
for x in [-1.1,1.1]:
 shape(steel,x,1.35,-.42,.08,2.7,.08)
for i in range(11):shape('dd3c24' if i%2 else white,(i-5)*.254,2.55,0,.258,.17,2.1,tilt=.18)
for i in range(18):shape(random.choice([gold,'d14025','94ab35']),i%6*.36-.91,1.23,i//6*.37-.37,.32,.27,.31,'ball')
finish('stall')
start()
shape('9a542f',0,.38,0,1.12,.76,1.12,'tube')
for i in range(15):
 t=i*2.4;x=math.cos(t)*.51;z=math.sin(t)*.51
 shape('367235',x,.92,z,.73,.66,.61,'ball')
 shape(random.choice(['f43a51','ffb136','ffedc4']),x,1.16+random.random()*.18,z,.28,.26,.26,'ball')
finish('flowers')
start()
for s in [-1,1]:
 shape(steel,s*1.9,0,0,.18,3.55,.18)
shape('245949',0,0,0,3.8,3.42,.11)
for i in range(6):shape(white,0,1.21-i*.43,.08,2.94,.055,.04)
finish('board')
# Regional streetscape modules, local +Z faces the street in the game.
start()
shape('b0764c',0,2.64,0,11,5.48,9)
for x in [-4,-2,0,2,4]:
 shape('ac4225',x,5.72,0,1.9,.91,9)
 shape('c99863',x,2.69,4.55,.18,5.52,.32)
for x in [-3,0,3]:
 shape('5a312b',x,2.1,4.63,2.36,3.36,.17)
 shape(pane,x,2.2,4.77,1.93,2.86,.09)
 shape(white,x,2.4,4.87,2.03,.09,.08)
for x in [-5,-1.7,1.7,5]:
 shape(timber,x,1.54,6.52,.24,3.3,.24)
 shape(timber,x,2.8,5.7,.16,.18,1.8)
shape('d9a873',0,6.28,0,11.5,.26,9.4);shape('8a4a2c',0,.2,0,11.2,.44,9.2)
for i in range(9):shape(timber,-4.8+i*1.2,4.75,4.78,.2,.2,.62,'tube',tilt=1.57)
for s in [-1,1]:
 for z in [-2.4,1]:
  shape(pane,s*5.52,2.6,z,.1,1.6,1.4);shape(white,s*5.56,1.75,z,.2,.14,1.7);shape(white,s*5.56,3.45,z,.2,.14,1.7)
shape('94362e',0,3.01,5.71,11.8,.27,2.75,tilt=.11)
shape(white,0,3.02,7.04,11.8,.21,.13)
finish('cantina')
start()
shape('4a6470',0,3.99,0,11,8.1,9)
for i in range(3):
 shape('1f3349',0,1.5+2.66*i,4.55,10.91,2.16,.16)
 shape('98bece',0,2.32+2.66*i,4.64,10.91,.21,.07)
 for x in range(-5,6,2):shape('91a7b4',x,1.5+2.66*i,4.68,.11,2.4,.24)
for y in [2.75,5.41,8.1]:shape('2f4350',0,y,0,11.3,.22,9.3)
for s in [-1,1]:
 for i in range(3):
  shape('1f3349',s*5.53,1.5+2.66*i,0,.1,1.9,7.6)
  for z in range(-3,4):shape('91a7b4',s*5.57,1.5+2.66*i,z*1.2,.14,2.1,.1)
shape('3a4a55',-2,8.7,-1,2.6,1.1,2.2);shape('8a9aa4',2.4,8.5,-1.6,1.5,.8,1.5)
shape('12706a',0,3.11,5.4,11.4,.35,2.2)
shape(gold,0,3.15,6.5,11.45,.14,.1)
finish('arcade')
start()
shape('753d2c',0,2.88,0,11,5.9,9)
for s in [-1,1]:
 shape('33424f',s*2.89,7.04,0,6.6,.29,10.31,angle=s*.39)
 for i in range(8):shape('944b30',0,5.89+i*.26,s*4.4,11-i*1.35,.26,.23)
shape('5f6468',0,.25,0,11.24,.5,9.24)
for s in [-1,1]:
 for i in range(9):shape('2a3743' if i%2 else '33424f',s*(.45+i*.7)*.925,8.33-(.45+i*.7)*.38,0,.74,.09,10.4,angle=s*.43)
 for z in [-2.8,0,2.8]:
  shape('496277',s*5.53,3.3,z,.1,1.5,1.7)
  for k in [-.85,0,.85]:shape('c9b9a0',s*5.57,3.3,z+k,.12,1.6,.1)
  shape('c9b9a0',s*5.57,2.5,z,.24,.14,2)
for x in [-4,0,4]:
 shape('402c25',x,2.28,4.58,3,4.6,.22)
 for y in range(5):shape('73574a',x,.5+y*.86,4.7,2.78,.69,.15)
 shape('496277',x,3.08,4.85,2.4,.39,.15)
finish('depot')
start()
for s in [-1,1]:
 shape(steel,.79*s,.38,0,.085,.8,.52)
for j in range(4):
 shape(timber,0,.52,j*.14-.2,2.08,.08,.123)
 shape('ad693f',0,.61+j*.145,-.27,2.08,.124,.082)
finish('bench')
start()
for s in [-1,1]:shape('bb8643',s*.64,1.35,0,.17,3.1,.17)
for i in range(4):shape('e6bb70',0,.57+i*.38,0,2.14,.18,.1)
finish('fence')
start()
shape('1b593d',0,.26,0,.14,.58,.16)
for i in range(9):
 t=i*2.4
 shape(random.choice(['628d36','647932','a5bd51']),math.cos(t)*.27,.36,math.sin(t)*.27,.31,.86,.29,'cone',math.cos(t)*.61,math.sin(t)*.63)
finish('agave')
start()
shape('38543a',0,1.42,0,.33,3.11,.31,'tube')
for s in [-1,1]:
 shape('548449',s*.4,1.42+s*.36,0,.81,.25,.26)
 shape('548449',s*.72,1.95+s*.36,0,.28,1.1,.27,'tube')
 shape('c34028',s*.72,2.59+s*.36,0,.21,.17,.18,'ball')
finish('cactus')
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Valleys.blend'))
(out/'valleys.mesh.json').write_text(json.dumps(assets,separators=(',',':')))
print(list(assets))
