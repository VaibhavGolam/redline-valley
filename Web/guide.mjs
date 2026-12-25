import * as T from 'three'
const {sin,cos,atan2,hypot,min,max,abs,PI}=Math
const $=id=>document.getElementById(id)
const wrap=a=>atan2(sin(a),cos(a))
// The arrow above the car and the turn card at the top. Both follow a list of points ahead.
export function guide(scene){
 const s=new T.Shape();s.moveTo(0,.62);s.lineTo(.56,-.34);s.quadraticCurveTo(.5,-.5,.32,-.42);s.lineTo(0,-.2);s.lineTo(-.32,-.42);s.quadraticCurveTo(-.5,-.5,-.56,-.34);s.closePath()
 const g=new T.ExtrudeGeometry(s,{depth:.1,bevelEnabled:true,bevelThickness:.05,bevelSize:.05,bevelSegments:3,curveSegments:8}).rotateX(PI/2)
 const face=new T.MeshBasicMaterial({color:0x35f0da,fog:false,transparent:true,opacity:.95}),side=new T.MeshBasicMaterial({color:0x0b6f6a,fog:false,transparent:true,opacity:.95})
 const arrow=new T.Mesh(g,[face,side]);arrow.visible=false;arrow.renderOrder=70;arrow.rotation.order='YXZ';arrow.layers.set(1);scene.add(arrow) // Only the main camera sees it, not the reflections.
 let turn=null,time=0,shown=''
 // A place `far` metres along the points.
 function along(p,list,far){
  let x=p.x,z=p.z,left=far
  for(const q of list){const d=hypot(q.x-x,q.z-z);if(d>=left)return {x:x+(q.x-x)*left/d,z:z+(q.z-z)*left/d};left-=d;x=q.x;z=q.z}
  return {x,z}
 }
 // The next junction where the way bends off.
 function bend(p,list){
  let x=p.x,z=p.z,run=0
  for(let i=0;i<list.length-1&&run<520;i++){
   const q=list[i];run+=hypot(q.x-x,q.z-z);x=q.x;z=q.z
   if(!q.fork)continue
   const a=i?list[i-1]:p;if(hypot(q.x-a.x,q.z-a.z)<1)continue
   const c=along(q,list.slice(i+1),16),b=wrap(atan2(c.x-q.x,c.z-q.z)-atan2(q.x-a.x,q.z-a.z))
   if(abs(b)>.5)return {run,b,name:list[i+1].road||''}
  }
  return null
 }
 function hide(){arrow.visible=false;if(shown){shown='';$('guide').hidden=true}}
 return {hide,update(p,way,{inside,height=1.5,race=false},dt){
  if(!way||!way.list.length||p.indoors)return hide()
  time+=dt
  const aim=along(p,way.list,max(16,min(42,12+abs(p.v)*.9))),want=atan2(aim.x-p.x,aim.z-p.z)
  turn=turn===null?want:turn+wrap(want-turn)*(1-Math.exp(-7*dt))
  arrow.visible=!inside
  arrow.position.set(p.x+sin(p.a)*.5,p.y+height+.95+.05*sin(time*3.2),p.z+cos(p.a)*.5)
  arrow.rotation.set(-.42-p.slope*cos(turn-p.a),turn,0)
  const off=abs(wrap(turn-p.a)),tone=race?0xffa22b:off>2?0xff5463:0x35f0da
  face.color.setHex(tone);side.color.setHex(tone).multiplyScalar(.36)
  if(race){if(shown){shown='';$('guide').hidden=true}return}
  const next=off>2?null:bend(p,way.list)
  const deg=off>2?180:next?-(max(35,min(120,abs(next.b)*57.3))*Math.sign(next.b)):0
  const main=off>2?'Turn around':next?(next.run<18?'Now':next.run<1000?Math.round(next.run/10)*10+' m':(next.run/1000).toFixed(1)+' km'):'Straight on'
  const small=(next?.name?'Into '+next.name:way.label||'')+(way.left?(next?.name||way.label?'  ·  ':'')+(way.left<950?Math.round(way.left/10)*10+' m':(way.left/1000).toFixed(1)+' km')+' to go':'')
  const text=[deg|0,main,small].join('|')
  if(text===shown)return
  shown=text;$('guide').hidden=false;$('guideTurn').style.transform='rotate('+deg+'deg)';$('guideMain').textContent=main;$('guideMore').textContent=small
 }}
}
// Shows the name of a new street or town for a few seconds.
export function signpost(){
 let last='',seen=0
 return (street,town,quiet)=>{
  const now=performance.now(),key=street+'|'+town
  if(key!==last){last=key;$('placeRoad').textContent=street;$('placeTown').textContent=town;seen=now}
  $('place').classList.toggle('on',!quiet&&now-seen<3600)
 }
}
