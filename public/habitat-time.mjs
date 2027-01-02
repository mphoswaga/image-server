// The habitat is a round-local replay. Banked work and leaderboard points
// always use the original quiet milliseconds, including on returning classes.
import { construction } from './class-cup-growth.mjs';

export function habitatTime(earned,length){
 const water=length*.05, founding=length*.65;
 if(earned<water)return earned*10000/water;
 if(earned<founding)return 10000+(earned-water)*40000/(founding-water);
 return 50000+(earned-founding);
}
export function quietAt(stage,length){
 if(stage<=10000)return stage/10000*(length*.05);
 if(stage<=50000)return length*(.05+(stage-10000)/40000*.60);
 return length*.65+(stage-50000);
}
export function roundHabitat(earned,length){
 const quiet=habitatTime(earned,length);
 return {...construction({},quiet),quiet};
}
export function untilArrival(work,remaining,earned,length){
 // Restoration returns rounded-up seconds. Each checkpoint is a whole second.
 const stage=Math.floor(work/1000+1e-9)*1000+remaining*1000;
 return Math.max(1,Math.ceil((quietAt(stage,length)-earned)/1000-1e-9));
}
