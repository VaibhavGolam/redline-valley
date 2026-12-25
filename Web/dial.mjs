export function speedometer(){
 const rad=a=>Math.PI*a/180
 const pos=(a,r)=>[120+Math.cos(rad(a))*r,120+Math.sin(rad(a))*r]
 const arc=(r,a,b)=>'M'+pos(a,r)+' A'+r+' '+r+' 0 '+(b-a>180?1:0)+' 1 '+pos(b,r)
 let marks=''
 for(let i=0;i<=44;i++){
  const a=138+i*6,major=i%4===0
  marks+='<path d="M'+pos(a,101)+' L'+pos(a,major?89:i%2?96:93)+'" stroke="'+(i>=36?'#ff4858':'#f5f2ea')+'" stroke-width="'+(major?3:1.2)+'"/>'
  if(major){
   const [x,y]=pos(a,77)
   marks+='<text x="'+x+'" y="'+(y+4)+'" fill="'+(i>=36?'#ff6874':'white')+'">'+(i*5)+'</text>'
  }
 }
 const el=document.getElementById('dial')
 el.innerHTML=`<circle cx="120" cy="120" r="116" stroke="#ffffff4d" stroke-width="1.4" fill="#090e16df"/>
 <path d="${arc(108,138,402)}" fill="none" stroke="#59626c" stroke-width="5"/>
 <path id="rpm" d="${arc(108,138,402)}" fill="none" stroke="#ff3147" stroke-width="6" pathLength="100" stroke-dasharray="100"/>
 ${marks}
 <path id="needle" d="M178 117 L225 120 L178 123Z" fill="#ff253d"/>`
 const needle=document.getElementById('needle'),rpm=document.getElementById('rpm')
 return p=>{
  needle.setAttribute('transform','rotate('+(138+1.2*Math.min(220,(p.skid?Math.hypot(p.v,p.lat):Math.abs(p.v))*3.6))+' 120 120)')
  rpm.setAttribute('stroke-dashoffset',100-Math.min(100,p.rpm/65))
 }
}
