import {valleys,district} from './valleys.mjs'

// These optional comparisons use things the player can actually read in the dossier.
export const leads=[
 [1,'The second payment','The dispatch slip bills a courier at 17:33. A second payment went out at 18:15, exactly when you crossed the checkpoint. Which recipient was paid to look the other way?',['17:33   /   Carter Transport','18:15   /   Patrol relief fund','19:30   /   Jake’s Garage'],1,'Checkpoint ledger · patrol payoff'],
 [5,'Two plates, one car','The dashcam catches a silver car leaving Pine, chassis 241. Auctions in Silver use a different plate. Which lot proves the car was re-registered?',['Lot 9   /   Silver · 214','Lot 4   /   Red · 2411','Lot 7   /   Silver · 241'],2,'Chassis 241 · stolen vehicle trail'],
 [10,'The missing minute','Isabella paid a police account at 23:30. The dispatch log shows one patrol cancelled sixty seconds earlier. Who authorised it?',['23:29   /   D. Morgan','23:31   /   B. Nolan','23:20   /   D. Cross'],0,'Morgan · diverted patrol order']
]
export const caches=valleys.map(([name,,,,,site],i)=>({
 s:i*3600+(i===4?2520:2770),site,file:name+' · '+['Yard inventory','Vault deposit slips','Quarry weighbill','Transmitter log','Pit security reel'][i]
}))
export function investigate(s,i,answer){
 const lead=leads[i]
 if(!lead||s.ch<lead[0]||s.files.includes(lead[5])||s.ending!==null)return
 if(lead[4]!==answer)return false
 s.files.push(lead[5]);s.heat=Math.max(0,s.heat-4)
 return true
}
export function collect(s,p){
 const item=caches[district(p.s)]
 if(s.ending!==null||s.files.includes(item.file)||Math.abs(p.s-item.s)>23||Math.abs(p.v)>=3.33)return
 s.files.push(item.file);s.cash+=110
 return item
}
export const transmissions={
 'Last pickup':[[1,'Late shift again? Your delivery van just passed me. Who’s driving it?'],[0,'Dispatch says I’m the only one on tonight. Keep your phone on.']],
 'Three in the mirror':[[0,'They\'re right on my bumper. I can\'t shake them.'],[1,'Checkpoint ahead. Keep moving until you cross the gate.']],
 'The mechanic':[[1,'Jake knows engines. Don’t try to bluff him with a stolen story.']],
 'Shop regulars':[[2,'Bring it home in first and I’ll make the call myself.']],
 'Time trial':[[3,'It took me three winters to learn that climb. You get one shot.']],
 'Downhill run':[[3,'Get your braking done before you turn in.']],
 'Escape run':[[1,'Those cars aren’t Wolves. Someone else wants the crate.']],
 'Over the pass':[[3,'Silver on the far side. No questions at the gate.']],
 'Race the Ghost':[[3,'They called me the Ghost because nobody saw me cross the line.']],
 'Silent witness':[[1,'I’ve got the plate. Keep the gold car in sight.'],[0,'That patrol just turned off its lights. Are you recording this?']],
 'The buy-in':[[4,'The prize money is only half the deal.']],
 'Sterling Cup':[[1,'The cars on the auction list all share one bank account.']],
 'A borrowed name':[[2,'Victor’s been asking about my family. Call when you’re clear.']],
 'Quarry Six':[[5,'Listen to the tyres. It’s loose all the way to the next ridge.']],
 'Dead drop':[[1,'The recorder is still transmitting. Get it before they do.']],
 'Neon qualifying':[[6,'The relay tower is my finish line. Nobody else sets the rules here.']],
 'Midnight audit':[[1,'The payments line up with patrol shifts. I just need a name.']],
 'Badge number 47':[[8,'Every unit on the pass has your description.'],[1,'Alex, stay off the police band. I can hear them tracking you.']],
 'A neutral table':[[3,'I’ll come to the meeting. I’m not promising anything.'],[4,'Tell the others to come alone. We have one chance.']],
 'Restricted access':[[1,'The archive is in the service tunnel. Watch for the amber gate.']],
 'Follow the money':[[7,'You think Morgan works for me? We built this together.']],
 'The champion':[[7,'A trophy for the winner. A clean slate for me.']],
 'Before the fire':[[1,'The vault is open. Get the tapes and get out.']],
 'Break the cordon':[[8,'The road is closed, Carter. You’re out of friends.'],[1,'The safehouse is up ahead. Whatever you decide, we finish it together.']]
}

