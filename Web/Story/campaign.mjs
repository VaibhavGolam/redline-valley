import {district,valleys} from './valleys.mjs'

export const key='redline.undercover.1'
export const names=['Alex Carter','Ryan Miller','Jake Wilson','Marcus Reed','Victor Hayes','Daniel Cross','Isabella Torres','Richard Blackwell','Daniel Morgan']
export const acts=['Getting Inside','The Underworld','The Final Race']
export const actsFor=i=>acts[Math.min(2,Math.floor(i/5))]
// Endpoints are metres on the same road. A descending pair starts the car facing back.
const run=(title,kind,from,to,who,line,after,opts={})=>({
 title,kind,from,to,who,line,after,hour:17,wet:0,count:kind==='race'?2:0,pace:21,...opts,
 dir:Math.sign(to-from),length:Math.abs(from-to),region:district(from)
})
const choice=(label,line,trust,heat,file='',ally=false)=>({label,line,trust,heat,file,ally})
const chapter=(title,crew,runs,question='',choices=[])=>({title,crew,runs,question,choices})
export const chapters=[
 chapter('The Package',0,[
  run('Last pickup','stop',100,3330,0,'I’m Alex Carter. My badge stays buried under a transport company ID. Dispatch just called. One last pickup at the top of Pine Pass. Nine minutes, forty seconds.','No sender. No signature. The parcel starts ticking as I turn the key. Three sets of headlights swing out behind me.',{limit:580,hour:17.55,marker:'PICKUP'}),
  run('Three in the mirror','escape',3310,640,1,'Alex, I can hear their horns through the phone. Head downhill. Get inside the police checkpoint and open that package.','Inside the parcel is a hard drive. Ryan pulls a blinking tracker from the casing. A payment ledger links five racing crews, drug shipments and a police account.',{count:3,hour:18.25,marker:'SAFE ZONE',file:'Tracked drive · five crew accounts'})
 ],'Ryan has decrypted the first folder. Where do you keep the copy?',[
  choice('Leave it with Ryan','Ryan keeps a clean copy away from the station.',0,-4,'Ryan’s backup · original timestamps'),
  choice('Log it at the precinct','Someone opens the report before I leave the building.',6,9)
 ]),
 chapter('First Connection',0,[
  run('The mechanic','stop',660,1780,1,'Jake Wilson repairs half the stolen cars in High Pines. Get to his garage. Tell him about the clutch you rebuilt in the company van. Leave the badge out of it.','Jake studies the oil under my nails. “Fine. A mechanic can talk. A driver can beat those three outside.”',{hour:9,marker:'JAKE’S GARAGE'}),
  run('Shop regulars','race',1810,3230,2,'Three locals. First to the ridge gets my introduction. Watch the second bend. It tightens past the trees.','Jake tosses me a key. “Someone important wants to meet you. We call him the Ghost.”',{count:3,pace:16,hour:10})
 ]),
 chapter('Prove Yourself',0,[
  run('Time trial','trial',740,3270,3,'Marcus Reed. I run the Wolves. Jake says you’re quick. Let’s see how quick when the clock starts.','Marcus checks his watch twice. Two drivers roll up for the descent.',{limit:178,hour:15}),
  run('Downhill run','race',3280,900,3,'My two best drivers know this road in the dark. Keep the lead all the way back to town.','There’s another car waiting at the line. Nobody here seems to know the driver.',{hour:17.8,pace:18}),
  run('Escape run','escape',920,2980,3,'Rivals are coming for you. Shake them and I’ll put a wolf on your door.','Marcus opens the Wolves’ garage to me. He wants a sealed crate taken to Silver Valley. The label has the same account number as the drive.',{count:3,hour:18.6}),
  run('Over the pass','delivery',2980,4240,3,'Get this crate to the bonded warehouse across the pass. Don’t break the seal. Don’t wreck the contents.','A warehouse guard steps out to answer a call. I have a few seconds alone with the crate.',{maxDamage:.58,hour:19.4})
 ],'The crate is unattended. What do you risk?',[
  choice('Follow the order','I leave it sealed. Marcus sends a personal invitation.',24,-12,'',true),
  choice('Check the address','A stolen registration leads back to the Wolves’ yard.',12,3,'Wolves · cloned registrations'),
  choice('Photograph the manifest','The shipment lists narcotics as spare parts. The guard notices the flash.',-5,17,'Signed drug manifest')
 ]),
 chapter('Blood and Asphalt',0,[
  run('Race the Ghost','race',3490,650,3,'A Wolf has to bring a car down this pass faster than I can. Win and I’ll tell you who bids on them.','Marcus finally shakes my hand. The winning bidder on every stolen car is a company in Silver Valley.',{count:1,pace:22,wet:.38,hour:6.7})
 ]),
 chapter('The First Secret',0,[
  run('Silent witness','tail',2230,4980,1,'Follow the gold courier through the pass. Stay back. I need to see where the stolen cars and the pills change hands.','A police escort waves the courier through. The duty log has been altered. Someone inside the department protects the network.',{file:'Dashcam · police escort at Silver Pass',hour:8.5,count:1,pace:15})
 ]),
 chapter('Silver Kings',1,[
  run('The buy-in','race',4300,5540,4,'Victor Hayes. I turn fast cars into clean money. Beat my buyers and you can take a seat at my table.','The entry fee comes back in a different company’s name. Victor wants a second heat.',{pace:20,hour:16}),
  run('Sterling Cup','race',5560,7000,4,'Win the championship for the Kings. I’ll even show you how we make a million disappear.','Victor runs the prize through three auction houses. The last receipt bears a police seal.',{count:3,hour:18.1,pace:22,file:'Auction receipts · three shell companies'})
 ]),
 chapter('No Way Back',1,[
  run('A borrowed name','delivery',6950,4300,4,'Get my account books to the vault before it closes. If the case takes a hit, so does our friendship.','A page inside lists families who owe the Kings money. Jake’s name is on it.',{limit:186,maxDamage:.46,hour:20.4,wet:.64})
 ],'Victor asks whether the debt book is intact.',[
  choice('Return every page','Victor gives me his private line. Jake won’t take my calls.',22,-10,'',true),
  choice('Send Jake a warning','Jake gets his family out. Victor starts asking questions.',-6,12,'Kings · witness statement from Jake')
 ]),
 chapter('Blackwood Run',2,[
  run('Quarry Six','race',7480,10270,5,'Daniel Cross. The Reapers own this quarry. Out here the road gives way long before the smuggling stops. Beat my convoy on dirt.','Cross hands me a pass to the mill. The underside carries a list of Viper number plates.',{pace:18,hour:11.5,wet:.38,count:3})
 ]),
 chapter('Double Cross',2,[
  run('Dead drop','stop',10150,8990,1,'Go back to Cinder Mill. Find the recorder inside the old weigh station before Cross sends a cleanup crew.','Cross plans to wipe out the Vipers at their next race. Isabella Torres is first on the list.',{hour:19,limit:108,file:'Mill recording · ambush orders',marker:'RECORDER'})
 ],'The Vipers have minutes left.',[
  choice('Warn Isabella','Isabella clears the grid. She owes me a favour.',-8,9,'Viper radio · evacuation call',3),
  choice('Give Cross a false route','The ambush misses its target. Cross still thinks I’m his man.',20,-6,'',true)
 ]),
 chapter('The Viper’s Game',3,[
  run('Neon qualifying','race',10980,12560,6,'You brought trouble to my door, Carter. Win both stages tonight and you can see who really pays the Vipers.','Isabella moves the second start under the relay towers. There’s a patrol at every exit.',{hour:21,count:2,pace:20}),
  run('Midnight audit','race',12570,14130,6,'Last heat. The winner gets the keys to the relay station and every distribution account we keep there.','Ryan calls. “It’s Deputy Police Chief Daniel Morgan. He signs every transfer. Alex, he just opened your undercover file.”',{file:'Viper ledger · Morgan’s authorisation',hour:23.5,count:1,pace:22,wet:.47})
 ]),
 chapter('Burned Identity',3,[
  run('Badge number 47','escape',14100,11240,8,'Officer Carter. Your cover is gone. Pull over and hand me the drive. Those patrols answer to me.','I cut the radio at the safe zone. Ryan has one plan left. Get the crews talking before Morgan buries us all.',{hour:4.6,count:4,police:true,wet:.9})
 ]),
 chapter('The Last Alliance',3,[
  run('A neutral table','delivery',11190,5400,6,'Carry this truce offer to the Kings. Get it through Blackwood without wrecking the car. We need all the witnesses we can get.','Four engines go quiet in the square. Everyone at the table wants protection from Blackwell.',{hour:7,maxDamage:.68})
 ],'Which crew gets your promise of protection?',[
  choice('Stand with the Wolves','Marcus clears the road into Dead Valley.',6,-8,'',0),
  choice('Back the Kings','Victor lends us his fastest scout.',6,-8,'',1),
  choice('Protect the Vipers','Isabella turns over the relay logs.',4,6,'Relay logs · witness protection',3)
 ]),
 chapter('Dead Valley',4,[
  run('Restricted access','stop',12920,15810,1,'The original drive was copied in a service tunnel. Stop at the entrance before Morgan locks it down.','Behind the fuse panel I find the master archive. Blackwell owns the championships. Morgan supplies the escorts.',{limit:188,hour:5.8,wet:.45,file:'Master archive · unedited contracts',marker:'ARCHIVE'})
 ]),
 chapter('The Syndicate',4,[
  run('Follow the money','tail',14600,17150,7,'I built every race you’ve won, Carter. Follow my escort to the grandstand if you want to know why.','Blackwell admits he bought the department to move drugs behind race convoys. The only remaining proof is set to burn after tonight’s championship.',{count:1,pace:19,hour:17.5,file:'Blackwell · recorded confession'})
 ]),
 chapter('Final Lap',4,[
  run('The champion','race',14550,17620,7,'The grandstands have been empty for years. One last championship. Beat my champion and the vault opens.','The champion coasts to a stop. Somewhere under the grandstand a shredder starts up.',{count:1,pace:24,hour:18.3}),
  run('Before the fire','stop',17610,16550,1,'Get back to the vault and stop under the gantry. The last dispatch tapes are still inside.','The last tape is in my jacket. Morgan orders every patrol on the mountain to close in.',{limit:86,hour:19,file:'Dispatch tape · Morgan’s orders',marker:'VAULT'}),
  run('Break the cordon','escape',16540,11440,8,'This is your last chance, Carter. Nobody leaves Crown with that tape.','I get to Ryan’s safe house just before dawn. The drive is on the table. The crews are waiting for my call.',{count:4,police:true,hour:5.2,wet:.58})
 ])
]
export const jobs=[
 [0,0,run('Street King','race',690,1750,2,'Win two local heats to take the street crown.','One down. The finalists are waiting.',{pace:17}),run('Street King II','race',1790,3100,2,'Take the final sprint.','The crown is yours.',{pace:19})],
 [1,0,run('The Collector','stop',4020,6560,2,'An abandoned classic is hidden beyond Sterling Quay. Stop beside it to claim it.','Jake rebuilds the classic for your garage.',{marker:'BARN FIND'})],
 [0,0,run('Time Attack','trial',500,2700,2,'Beat the mountain clock.','Your time is on the garage wall.',{limit:125})],
 [2,0,run('Drift Challenge','drift',7480,9900,5,'Turn and tap the handbrake above 30 km/h. Hold the slide and bank 250 points before the finish.','Even Cross likes the way you drive.',{score:250})],
 [3,0,run('Police Pursuit','escape',13400,11380,1,'Break contact and run to the safe zone to lower suspicion.','Ryan wipes the sighting from the radio log.',{count:3,police:true,hour:21})],
 [1,20,run('Rival Challenge','race',6850,4890,4,'Outrun my best driver for a place at the table.','The Kings offer an alliance.',{count:1,pace:22})],
 [0,0,run('Hidden Evidence','stop',930,2770,1,'Follow the beacon to a forgotten locker at the timber yard. Stop to retrieve the missing record.','A second copy of the police payroll is inside.',{marker:'LOCKER',file:'Hidden payroll · independent witness'})],
 [4,30,...[0,2,4].map((n,i)=>run(['Underground Championship','Quarry semi-final','Crown final'][i],'race',n*3600+610,n*3600+2900,2,'Win all three heats. Each finish saves your place.',i===2?'The trophy is yours.':'Through to the next round.',{pace:[21,19,24][i],count:3,hour:19}))]
]
export const endings=[
 ['The Hero','Submit the archive','The tapes go public. Morgan is arrested and the network falls apart. At the ceremony I ask them to read the witnesses’ names before mine.',0],
 ['The Kingpin','Take the empire','I turn my back on the badge. The crews vote Blackwell out. Five valleys, one set of keys. Nobody asks where the drive went.',7],
 ['Double Agent','Disappear with Ryan','The evidence burns with an empty car. The papers report my death. Ryan and I cross the ridge as the next convoy rolls into Pine. The network lives on.',1]
]
export const vehicles=[['sedan','Street sedan',0,0],['e30','Classic sedan',20,900],['hatch','Hatchback',12,650],['suv','Sahyadri',40,1500],['bike','Motorcycle',30,1050]]
export const fresh=()=>({ch:0,leg:0,pending:false,rep:0,heat:0,trust:[0,0,0,0,0],cash:0,car:'sedan',owned:['sedan'],damage:{},files:[],allies:[],history:[],last:'',side:jobs.map(()=>0),ending:null})
const add=(items,x)=>{if(x&&!items.includes(x))items.push(x)}
const clamp=n=>Math.min(100,Math.max(0,n))
export const territory=s=>Math.min(4,Math.max(0,...chapters.slice(0,s.ch+1).map(c=>c.crew)))
export const requirements=[0,10,0,18,20,35,0,100]
export const unlocked=(s,i)=>jobs[i][0]<=territory(s)&&s.trust[jobs[i][0]]>=jobs[i][1]&&s.rep>=requirements[i]
export const eligible=s=>[s.files.length>=10,s.allies.length>=2,true]
export const current=(s,i=-1)=>i<0?(!s.pending&&chapters[s.ch]?.runs[s.leg]):jobs[i][2+s.side[i]]
function ally(s,i){add(s.allies,valleys[i][1])}
function next(s){s.ch++;s.pending=false;s.leg=0}
export function decide(s,i){
 const c=chapters[s.ch],o=c?.choices[i]
 if(!s.pending||!o)return
 s.trust[c.crew]=clamp(s.trust[c.crew]+o.trust)
 s.heat=clamp(s.heat+o.heat)
 if(o.ally!==false)ally(s,o.ally===true?c.crew:o.ally)
 add(s.files,o.file)
 s.history.push([c.title,o.label]);s.last=o.line
 next(s)
}
export function complete(s,i=-1,damage=0){
 const r=current(s,i)
 if(!r)return
 const crew=i<0?chapters[s.ch].crew:jobs[i][0]
 s.damage[s.car]=Math.min(.42,damage)
 s.rep+=r.kind==='race'?12:5
 s.cash+=r.kind==='race'?460:270
 s.trust[crew]=clamp(s.trust[crew]+(r.kind==='race'?16:9))
 s.heat=clamp(s.heat+(i===4?-35:r.kind==='escape'?7:r.kind==='tail'?4:-1)+Math.round(damage*10))
 add(s.files,r.file);if(i===-1)s.last=r.after
 if(i>=0){
  s.side[i]++
  if(i===1)add(s.owned,'e30')
  if(i===5)ally(s,1)
 }else if(++s.leg===chapters[s.ch].runs.length){
  if(chapters[s.ch].choices.length)s.pending=true
  else next(s)
 }
}
export function load(raw){
 try{
  const s=JSON.parse(raw)
  if(!Number.isInteger(s.ch)||s.ch<0||s.ch>15||!Number.isInteger(s.leg)||s.leg<0||s.ch<15&&!(s.pending?chapters[s.ch].choices.length>0:current(s)))throw Error()
  if(![null,0,1,2].includes(s.ending)||s.ending!==null&&s.ch!==15||![s.rep,s.cash,s.heat,...s.trust,...s.side,...Object.values(s.damage)].every(Number.isFinite))throw Error()
  if(!vehicles.some(([id])=>id===s.car)||!s.owned.includes(s.car)||s.trust.length!==5||s.side.length!==jobs.length||!Array.isArray(s.files)||!Array.isArray(s.history)||!Array.isArray(s.allies)||!s.damage)throw Error()
  return s
 }catch{return fresh()}
}

