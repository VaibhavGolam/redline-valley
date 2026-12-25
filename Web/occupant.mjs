import * as T from 'three'
import {follow} from './drive.mjs'
export function occupant(cab,box,trim,chrome,feet){
 // Lap belt and shoulder strap over the driver.
 const strap=box(cab,0x1d222a,-.4,.86,-.2,.05,.62,.012);strap.rotation.set(-.12,0,.62)
 box(cab,0x252932,-.39,.446,.563,.694,.313,.027)
 const pedals=[]
 for(const [j,x] of [-.199,-.376,-.57].entries()){
  const lever=new T.Group();cab.add(lever);lever.position.set(x,.603,.494)
  box(lever,trim,0,-.079,-.038,.022,.168,.024).rotation.x=.42
  const h=j===2?.159:.088,w=j===2?.069:.104
  box(lever,chrome,0,-.157,-.082,w,h,.025)
  for(let k=-2;k<=2;k++)box(lever,0x171c23,0,-.157+k*h*.17,-.098,w*.82,.009,.007)
  pedals.push(lever)
 }
 let clutch=0,brake=0,gas=0
 return (p,dt)=>{
  clutch=follow(clutch,p.shift>.078||p.preview!=null||p.clutch?1:0,20,dt)
  brake=follow(brake,p.brake,18,dt)
  gas=follow(gas,(1-brake)*p.gas,16,dt)
  const values=[clutch,brake,gas]
  pedals.forEach((m,i)=>m.rotation.x=-values[i]*.399)
  const press=brake>.4?brake:gas
  feet.L.at[2]=.275+clutch*.045;feet.L.pitch=-.52+clutch*.16
  feet.R.at[0]=-.56+.18*brake;feet.R.at[2]=.275+press*.04;feet.R.pitch=-.52+press*.16
 }
}
