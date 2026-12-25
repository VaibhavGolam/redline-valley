import * as T from 'three'
const plain=T.Object3D.prototype.updateMatrixWorld
// Place everything once per frame. The mirrors, water and paint reflections then
// reuse the same matrices. Hidden groups and fixed scenery (`still`) are skipped.
export function place(object,force=false){
 if(!object.visible||object.still)return
 if(object.updateMatrixWorld!==plain){object.updateMatrixWorld(force);return}
 if(object.matrixAutoUpdate)object.updateMatrix()
 if(object.matrixWorldNeedsUpdate||force){
  if(object.parent)object.matrixWorld.multiplyMatrices(object.parent.matrixWorld,object.matrix)
  else object.matrixWorld.copy(object.matrix)
  object.matrixWorldNeedsUpdate=false;force=true
 }
 for(const child of object.children)place(child,force)
}
export function settle(object){
 object.updateMatrixWorld(true);object.still=true
}
