import {courses,traceFor} from '../routes.mjs'
// The land between the towns on the world map: hills, forest, fields, rivers, the sea,
// villages, a railway and the Konkan passes. Metres, north up, west on the left.
const {hypot,min,max,abs,sin,cos,PI}=Math
const ramp=(a,b,v)=>{const t=max(0,min(1,(v-a)/(b-a)));return t*t*(3-2*t)}
const rivers=[
 {name:'Savitri River',at:[10080,6900],w:150,pts:[[10600,-2600],[10250,900],[10420,3000],[9980,5300],[10180,7700],[9650,9600],[9420,11900],[9700,14600],[9300,18600]]},
 {name:'Tillari River',at:[4560,6900],w:130,pts:[[5700,-2600],[5350,900],[5620,2900],[4780,5000],[4560,6900],[3700,8500],[1500,9350],[-1100,9250],[-3200,9500]]},
 {w:70,pts:[[14900,2400],[13500,3300],[11600,3800],[10300,4300]]},
 {w:60,pts:[[8300,9600],[8900,9300],[9650,9600]]}
]
const lakes=[['Mirror Lake',5150,3950,560,330,.4],['Tilak Reservoir',9800,8900,430,300,-.5],['Heron Lake',14900,8300,520,360,.9],['Lotus Lake',4300,8250,360,240,.2]]
const villages=[['Devkund',5250,1250],['Shirgaon',10150,1650],['Kasarde',5150,5700],['Matheran Halt',6350,5250],['Phondaghat',3250,5650],['Nivali',10420,6450],['Bhalawali',9750,10500],['Rajapeth',11500,7900],['Dapoli',150,5350],['Harnai',-450,6000],['Wadgaon',8900,9750],['Lonand',14400,7600],['Morgaon',9150,13200],['Panchvati',14750,11700],['Talere',2900,8950]]
export const summits=[['Trikut Peak',10950,2050,1420],['Kalsubai Ridge',4950,2300,1180],['Harishchandra',11250,4100,1290],['Vulture Rock',8900,11250,960],['Red Butte',14900,9700,870],['Torna Hill',6050,6500,1010]]
const rail=[[3000,-2600],[4900,-400],[5150,1700],[4950,4500],[5700,6100],[5850,8200],[7600,9500],[8700,9800],[10350,9300],[10500,7850],[10650,5400],[10250,4000],[11600,1500],[13800,-900],[15200,-2600]]
// The passes stand together in the south-west, each at its own scale.
export const passes=courses.map((q,i)=>{
 const x=380+i%3*1800,y=10350+Math.floor(i/3)*1300,pts=q.circuit?Array.from({length:60},(_,i)=>{const t=i/30*PI;return [cos(t)*(1+.16*sin(t*2)),sin(t)*(.6+.1*cos(t*3))]}):traceFor(q.key),X=pts.map(p=>p[0]),Y=pts.map(p=>p[1])
 const x0=min(...X),x1=max(...X),y0=min(...Y),y1=max(...Y),k=min(1250/(x1-x0||1),760/(y1-y0||1))
 return {id:q.variants[0].id,name:q.name,km:q.km,rise:q.rise,circuit:q.circuit,x,y,pts:pts.map(p=>[x+(p[0]-(x0+x1)/2)*k,y+(p[1]-(y0+y1)/2)*k])}
})
// A smooth line through all the points.
function flow(c,pts){
 c.moveTo(...pts[0])
 for(let i=0;i<pts.length-1;i++){
  const a=pts[i-1]||pts[i],b=pts[i],d=pts[i+1],e=pts[i+2]||d
  c.bezierCurveTo(b[0]+(d[0]-a[0])/6,b[1]+(d[1]-a[1])/6,d[0]-(e[0]-b[0])/6,d[1]-(e[1]-b[1])/6,...d)
 }
}
const line=pts=>{const p=new Path2D();flow(p,pts);return p}
const shoreX=y=>-1750+520*sin(y/2300+.6)+260*sin(y/870)
export function paintLand(land,towns){
 const nx=1000,ny=Math.round(nx*land.h/land.w),c=document.createElement('canvas');c.width=nx;c.height=ny
 const g=c.getContext('2d'),img=g.createImageData(nx,ny),data=img.data,step=land.w/nx
 const S=256,cells=new Float32Array(S*S);let seed=5381;for(let i=0;i<cells.length;i++)cells[i]=(seed=seed*16807%2147483647)/2147483647
 const noise=(x,y)=>{x+=4096;y+=4096;const i=Math.floor(x),j=Math.floor(y);let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);const a=(j&255)*S,b=(j+1&255)*S,p=i&255,q=i+1&255;return (cells[a+p]*(1-u)+cells[a+q]*u)*(1-v)+(cells[b+p]*(1-u)+cells[b+q]*u)*v}
 const fold=(x,y)=>1-abs(noise(x,y)*2-1)
 const high=new Float32Array(nx*ny),wild=new Float32Array(nx*ny)
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const wx=land.x+(x+.5)*step,wy=land.y+(y+.5)*step
  let near=Infinity;for(const t of towns)near=min(near,max(abs(wx-t[3]),abs(wy-t[4])))
  // Hill country rises away from the towns, and stands tall among the passes.
  const pass=ramp(1700,300,max(abs(wx-2150)-1700,abs(wy-11650)-900,0))
  const k=ramp(1450,2700,near)*(.25+.75*ramp(.42,.66,noise(wx/4300,wy/4300)))*(1-pass)+pass*.75
  const i=y*nx+x;wild[i]=near
  high[i]=k*(fold(wx/1500,wy/1500)**2*.62+fold(wx/640+7,wy/640)**2*.26+noise(wx/260,wy/260)*.12)+.05*noise(wx/420,wy/420)
 }
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const i=y*nx+x,wx=land.x+(x+.5)*step,wy=land.y+(y+.5)*step
  let r=0,G=0,b=0,w=0
  for(const t of towns){const k=1/(hypot(wx-t[3],wy-t[4])/900+.4)**4;r+=t[0]*k;G+=t[1]*k;b+=t[2]*k;w+=k}
  r/=w;G/=w;b/=w
  const h=high[i],dry=ramp(0,40,r-G),a=high[i-(x?1:0)-(y?nx:0)],d=high[i+(x<nx-1?1:0)+(y<ny-1?nx:0)],slope=d-a
  let tone=.74+.3*noise(wx/900,wy/900)
  // Woods on the lower slopes, fields round the towns, bare rock on top.
  const wood=ramp(.52,.62,noise(wx/1150+40,wy/1150)+h*.25)*(1-dry*.85)*(1-ramp(.42,.6,h))
  if(wood>0){const s=.62+.2*cells[(y&255)*S+(x&255)];r*=1-wood*(1-s*.9);G*=1-wood*(1-s);b*=1-wood*(1-s*.85)}
  const farm=ramp(3000,1700,wild[i])*ramp(.13,.05,h)*(1-wood)
  if(farm>0){const u=wx*.93+wy*.37,v=wy*.93-wx*.37,f=noise(Math.floor(u/310)*3.7,Math.floor(v/190)*5.3),edge=(u/310%1+1)%1<.09||(v/190%1+1)%1<.13?.8:1;tone*=1+farm*((.82+.42*f)*edge-1);r+=farm*(f>.55?28:4);G+=farm*(f>.55?16:4)}
  const rock=ramp(.4,.62,h);r+=(150-r)*rock*.75;G+=(134-G)*rock*.75;b+=(112-b)*rock*.75
  tone*=max(.42,min(1.55,1-slope*5.2))
  const sea=shoreX(wy)+90*noise(wx/300,wy/300)-wx
  if(sea>0){const deep=ramp(0,2600,sea),s=.94+.08*noise(wx/210,wy/90);r=(74-52*deep)*s;G=(142-72*deep)*s;b=(150-38*deep)*s;tone=1;if(sea<70){r=196;G=214;b=205}}
  else if(sea>-150){r=214;G=196;b=150;tone=.96}
  data[i*4]=r*tone;data[i*4+1]=G*tone;data[i*4+2]=b*tone;data[i*4+3]=255
 }
 g.putImageData(img,0,0)
 g.setTransform(1/step,0,0,1/step,-land.x/step,-land.y/step);g.lineCap=g.lineJoin='round'
 for(const q of rivers){const p=line(q.pts);g.strokeStyle='#5c6b3f';g.lineWidth=q.w*1.7;g.stroke(p);g.strokeStyle='#2c7688';g.lineWidth=q.w;g.stroke(p)}
 for(const [,x,y,rx,ry,a] of lakes){
  g.beginPath();for(let i=0;i<=40;i++){const t=i/40*2*PI,k=1+.13*sin(t*3+x)+.08*sin(t*5+y),u=cos(t)*rx*k,v=sin(t)*ry*k;g.lineTo(x+u*cos(a)-v*sin(a),y+u*sin(a)+v*cos(a))}
  g.closePath();g.lineWidth=70;g.strokeStyle='#8b8a5c';g.stroke();g.fillStyle='#2a7386';g.fill()
 }
 return c
}
let lines
// Railway, village lanes and houses, drawn fresh so they stay sharp at any zoom.
export function details(c,ratio,k){
 if(!lines){
  lines={rail:line(rail),lanes:new Path2D(),homes:new Path2D(),passes:passes.map(q=>{const p=new Path2D();flow(p,q.pts.filter((_,i)=>i%2===0||i===q.pts.length-1));if(q.circuit)p.closePath();return p})}
  villages.forEach(([,x,y],n)=>{
   for(let i=0;i<9;i++){const a=i*2.4+n,r=60+i*21;lines.homes.rect(x+cos(a)*r-22,y+sin(a)*r-17,44,34)}
   // A lane to the nearest other village.
   const [,u,v]=villages.filter(q=>q[1]!==x).sort((a,b)=>hypot(a[1]-x,a[2]-y)-hypot(b[1]-x,b[2]-y))[0]
   if(hypot(u-x,v-y)<3000){lines.lanes.moveTo(x,y);lines.lanes.quadraticCurveTo((x+u)/2+(v-y)*.16,(y+v)/2-(u-x)*.16,u,v)}
  })
 }
 const px=n=>n*ratio/k
 c.setLineDash([]);c.strokeStyle='#d9c79a';c.lineWidth=max(px(1.1),9);c.stroke(lines.lanes)
 c.lineCap='butt';c.strokeStyle='#1c2329';c.lineWidth=max(px(3),16);c.stroke(lines.rail);c.strokeStyle='#e8e6de';c.lineWidth=max(px(1.6),9);c.setLineDash([px(7),px(7)]);c.stroke(lines.rail);c.setLineDash([]);c.lineCap='round'
 c.fillStyle='#b4563c';c.fill(lines.homes);c.strokeStyle='#4a2a20';c.lineWidth=5;c.stroke(lines.homes)
 for(const p of lines.passes){c.strokeStyle='#0d161c';c.lineWidth=max(px(5),30);c.stroke(p);c.strokeStyle='#ff9d5c';c.lineWidth=max(px(2.6),16);c.stroke(p)}
}
export const names={villages,rivers:rivers.filter(q=>q.name).map(q=>[q.name,...q.at]).concat(lakes.map(q=>q.slice(0,3)),[['ARABIAN SEA',-2700,7300]])}
