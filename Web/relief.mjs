const {min,max,PI,sin,cos}=Math
// Aerial pictures are photographed from the finished 3D scenes. North (+Z) is up, west (+X) is left.
export function aerial(id,ready){
 const img=new Image()
 img.onload=()=>ready?.()
 img.src=document.getElementById('chart-'+id).content.textContent
 return img
}
// Draw a north-up picture in world metres, whichever way the canvas is turned.
export function lay(c,img,cx,cz,span){
 c.save();c.scale(-1,-1);c.drawImage(img,-cx-span/2,-cz-span/2,span,span);c.restore()
}
// Round heading-up window shared by every minimap.
export function disc(c,p,heading,zoom,cy,ground,overlay,guide){
 c.clearRect(0,0,360,420);c.save()
 c.beginPath();c.arc(180,208,174,0,2*PI);c.fillStyle='#10202a';c.fill();c.save();c.clip()
 c.translate(180,cy);c.scale(-zoom,-zoom);c.rotate(heading);c.translate(-p.x,-p.z)
 c.lineJoin=c.lineCap='round'
 ground?.(c);overlay(c)
 c.restore()
 c.lineWidth=5;c.strokeStyle='#0b1218e6';c.beginPath();c.arc(180,208,174,0,2*PI);c.stroke()
 c.lineWidth=2;c.strokeStyle='#ffffffb0';c.beginPath();c.arc(180,208,171,0,2*PI);c.stroke()
 c.save();c.translate(180,cy);c.rotate(heading-p.a);c.scale(1.24,1.24)
 c.beginPath();c.moveTo(0,-22);c.lineTo(16,17);c.lineTo(0,11);c.lineTo(-16,17);c.closePath()
 c.fillStyle='#ff354e';c.lineWidth=4;c.strokeStyle='#fff';c.stroke();c.fill();c.restore()
 const nx=180+155*sin(heading),ny=208-155*cos(heading)
 c.beginPath();c.arc(nx,ny,18,0,2*PI);c.fillStyle='#0c1920';c.fill()
 c.font='bold 23px Arial';c.textAlign='center';c.fillStyle='#fff';c.fillText('N',nx,ny+8)
 guide?.(c);c.restore()
}
// Home-screen card. Fit the drive with a true north-up scale, never stretched.
export function thumbnail(c,xs,zs,ground,overlay,{pad=.86,fill=false}={}){
 const {width:w,height:h}=c.canvas,x0=min(...xs),x1=max(...xs),z0=min(...zs),z1=max(...zs)
 const k=(fill?max:min)(w*pad/(x1-x0),h*pad/(z1-z0))
 c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,w,h);c.fillStyle='#14222b';c.fillRect(0,0,w,h)
 // A dim enlarged copy fills the sides when the route is tall and narrow.
 if(ground){
  c.save();c.translate(w/2,h/2);c.scale(-k*3.4,-k*3.4);c.translate(-(x0+x1)/2,-(z0+z1)/2);ground(c);c.restore()
  c.fillStyle='#0d1820b8';c.fillRect(0,0,w,h)
 }
 c.translate(w/2,h/2);c.scale(-k,-k);c.translate(-(x0+x1)/2,-(z0+z1)/2);c.lineJoin=c.lineCap='round'
 ground?.(c);overlay(c,1/k)
}
