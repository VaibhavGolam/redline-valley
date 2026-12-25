// Holds 60 frames per second. When the graphics chip falls behind, the picture is
// drawn a little smaller and with less in the distance. It sharpens again when there is room.
const steps=[1,.92,.84,.76,.68,.61,.54]
export function pacer(apply){
 let level=0,key='',n=0,sum=0,good=0,wait=6,raised=0,trail=[],hold=0,time=0,spare=false
 const read=()=>{try{return JSON.parse(localStorage.getItem('rlvPace')||'{}')}catch{return {}}}
 function set(v){
  v=Math.max(0,Math.min(steps.length-1,v))
  if(v===level)return
  level=v;n=sum=0
  try{localStorage.setItem('rlvPace',JSON.stringify({...read(),[key]:level}))}catch{}
  apply()
 }
 return {
  get level(){return level},get scale(){return steps[level]},get lean(){return level>1||spare},
  // Start where the last drive with the same graphics choice ended.
  begin(id,first=0){if(id===key)return;key=id;level=Math.min(steps.length-1,read()[id]??first);n=sum=good=hold=raised=0;wait=6;trail=[];spare=false},
  tick(dt){
   // A single long frame is loading, not a slow graphics chip.
   if(dt>.12)return
   time+=dt;n++;sum+=dt
   if(sum<.8||n<20)return
   const fps=n/sum;n=sum=0
   if(time<hold)return
   if(fps<56.5){
    good=0
    if(raised&&time-raised<5)wait=Math.min(120,wait*2.5)
    raised=0;trail.push([level,fps])
    // Drawing less did not help, so something else sets the pace, such as a 50 Hz screen.
    if(trail.length>3&&fps<trail[0][1]*1.06){const back=trail[0][0];trail=[];hold=time+60;spare=true;set(back);return apply()}
    set(level+(fps<43?2:1))
   }else{
    trail=[];good+=.8
    if(level&&good>wait&&fps>58.5){good=0;raised=time;set(level-1)}
    else if(spare&&!level&&good>60){spare=false;apply()}
   }
  }
 }
}
