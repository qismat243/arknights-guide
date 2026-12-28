// Event summaries only. No frames, board, DOM or renderer in this module.
import {runH,layoutH,contrastH} from '../erebus/core.js';
import {headlineH,topicPolicy} from './entry.mjs';
import {briefH,variationsH,individualH,gridH} from '../erebus/checks.js';

const round=x=>Math.round(x*100)/100;
const limit=(v,cap)=>Math.min(1,Math.max(0,v)/cap);
export function densest(list,width,damage=false){
  let best=0,start=0,sum=0,peak=0,at=null,end=null;
  for(const [i,row] of list.entries()){
    sum+=damage?row[1]:1;
    while(start<i&&list[start][0]<row[0]-width-1e-6){sum-=damage?list[start][1]:1;start++;}
    if(sum>best){best=sum;at=list[start][0];end=row[0];peak=i-start+1;}
  }
  return {value:Math.round(best),at,end,hits:peak};
}
export function measure(z){
  const crowd=densest(z.killMoments,3),burst=densest(z.bursts[1],6,true);
  const bossSource=z.bursts[1].at(-1)?.[2],finisher=z.details[bossSource]?.name??'其他';
  const clears=z.rain.map(v=>v.clean);
  const relief=z.actions.filter(a=>a.kind==='redeploy').map(a=>{
    const old=z.actions.find(o=>o.code===a.code&&o.pass===a.pass-1&&['deploy','redeploy'].includes(o.kind));
    const u=z.details[a.index],prev=z.details[old.index];
    const first=prev.kills>0||prev.fire.some(Boolean)||prev.boss.some(v=>v>=3000);
    const next=u.kills>0||u.fire.some(Boolean)||u.boss.some(v=>v>=3000);
    const distance=Math.abs(old.cell.charCodeAt(0)-a.cell.charCodeAt(0))+Math.abs(old.cell[1]-a.cell[1]);
    return {name:a.name,code:a.code,at:a.at,from:a.from,cell:a.cell,distance,useful:first&&next&&distance>0,
      before:prev.kills,after:u.kills,fire:u.fire[0]+u.fire[1],boss:u.boss[0]+u.boss[1]};
  });
  const useful=relief.filter(d=>d.useful),leverage=useful.reduce((n,v)=>n+Math.min(5,v.distance),0);
  const combo=z.actions.filter(a=>a.kind==='skill'&&a.at>=z.phases.return&&a.at<=z.phases.second);
  const on=new Set(combo.filter(a=>z.details[a.index].boss[1]>=5000).map(a=>a.code));
  const erase=Math.max(0,...clears);
  const scoreParts={
    relocation:round(12*limit(useful.length,3)+6*limit(leverage,10)),
    sweep:round(14*limit(crowd.value,9)),burst:round(15*limit(burst.value,45000)),
    shield:round(5*limit(erase,50)+4*limit(z.stats.swallowed,100)),
    combo:round(6*limit(on.size,3)),small:round(9*limit(7-z.used,3)),
    duel:finisher==='塔露拉'?4:0,
    extra:round(-Math.min(6,2*(z.redeployed-useful.length)+Math.max(0,z.actions.length-20)*.6))
  };
  const base=round(Object.values(scoreParts).reduce((v,w)=>v+w,0));
  return {base,scoreParts,used:z.used,count:z.actions.length,low:z.low,first:z.phases.first,second:z.phases.second,
    active:round(z.phases.second-z.phases.open),finisher,clears,crowd,burst,relief,combined:on.size,lag:z.stats.castDelay};
}
export function scoreH(d,q,p,{hz=10,policy=topicPolicy(d.stageId)}={}){
  const units=layoutH(d,p,q);
  const z=runH(d,units,{hz,measure:true,stopLoss:true,audit:q});
  if(z.eligible){
    const headline=headlineH(d,p,z,policy);
    return {headline,metrics:headline.ok?measure(z):{used:z.used}};
  }
  return {failed:z.style?.complete&&!z.style.ok?'constraint':z.invalid?'invalid':z.civHit?'civil':z.leaks?'leak':z.deaths.length?'down':z.stats.remnant?'branch':z.missing.length?'missed':'timeout'};
}
function altPlan(p,code){
  if(code==='H'||code==='L'||code==='T')return contrastH(p,{H:'stayCellH',L:'stayCellL',T:'stayCellT'}[code]);
  const name='缄默德克萨斯',copy=structuredClone(p),[a,b]=copy.filter(v=>v.name===name);
  if(!b)return null;
  b.cell=a.cell;b.facing=a.facing;return copy;
}
export function causalH(d,q,p,metrics){
  const tested=[];
  for(const move of metrics.relief.filter(v=>v.useful)){
    const plan=altPlan(p,move.code);if(!plan)continue;
    let units;
    try{units=layoutH(d,plan,{...q,requireMove:false});}catch{continue;}
    const z=runH(d,units,{hz:30,stopLoss:true,trace:false});
    const failed=!z.eligible&&!!(z.leaks||z.deaths.length||z.civHit)&&!z.stats.remnant;
    const kind=z.civHit?'平民受伤':z.leaks?'漏怪':z.deaths.length?'干员倒下':z.eligible?'通过':'未定';
    tested.push({code:move.code,name:move.name,from:move.from,cell:move.cell,failed,kind,at:z.eligible?null:z.time});
  }
  const proven=tested.filter(t=>t.failed).length;
  const effect=round(15*limit(proven,2));
  return {tested,proven,effect,impact:round(metrics.base+effect)};
}
export function probeH(d,q,p,seed){
  const units=layoutH(d,p,q);
  const trials=[
    {raw:true,firstFire:80/30,includeBonus:true,seed:427},
    {enemyAtk:1.08},{enemyHp:1.08,speed:1.06},{heal:.9,regen:.9},{noFireAir:true},{noElement:true},
    {retreatDelay:6,triggerLag:1},{hz:60},
    ...variationsH(4,seed)
  ];
  let count=0,low=1;
  for(const a of trials){
    const z=runH(d,units,{...a,stopLoss:true});
    if(z.eligible){count++;low=Math.min(low,z.low);}
  }
  return {held:count,total:trials.length,low,seed};
}
export function verifyH(d,q,p,n,seed){
  const units=layoutH(d,p,q),base=runH(d,units,{measure:true});
  const validate=s=>briefH(runH(d,units,{...s,stopLoss:true}));
  const summary=arr=>({held:arr.filter(a=>a.ok).length,total:arr.length,
    low:Math.min(...arr.map(a=>a.low)),failed:arr.flatMap((a,i)=>a.ok?[]:[i]).slice(0,12)});
  const single=individualH().map(([name,s])=>({name,...validate(s)}));
  const checks=summary(single),grid=summary(gridH().map(validate));
  const sampled=summary(variationsH(n,seed).map(validate));
  const delays=summary([1,3,5,8,10].map(retreatDelay=>validate({retreatDelay})));
  const pass=base.eligible&&[checks,grid,sampled,delays].every(a=>a.held===a.total);
  return {pass,checks,grid,sampled,delays,seed,issues:single.filter(s=>!s.ok).map(a=>a.name),low:base.low};
}
