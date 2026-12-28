// A finite grid for a deterministic play: Logos is deployed after all
// regular enemies have left, and the boss is blocked outside his normal range.
// An attack can never roll for its random bonus if no attack even starts.
import {windowsH} from '../erebus/search.mjs';
import {layoutH,runH} from '../erebus/core.js';
import {measure} from './metrics.mjs';
import {indexOf} from './generate.mjs';

export const zeroVersion='late-logos/1';
const event=(at,after='start')=>({after,at});
export function* zeroPlans(d){
  const w=windowsH(d);
  const cd=d.pool.T.stats[0].respawnTime;
  const roster=(k,cell,facing,earliest,casts=[],retreat)=>({
    name:d.pool[k].name,cell,facing,earliest,casts,...(retreat!=null?{retire:event(retreat)}:{})
  });
  let id=0;
  const u=w.t+d.pool.U.stats[0].cost,e=u+d.pool.E.stats[0].cost,h=e+d.pool.H.stats[0].cost;
  const make=(lower,cast,exit,up,close,echo,push,trigger,facing='W')=>{
    const p=[
      roster('T','J4','W',w.t,[event(w.t1)],w.tOff),
      roster('U','H4','W',u),
      roster('E','K3','W',e),
      roster('H',lower,'W',h,[event(w.h1+2)],w.hOff),
      roster('T','J5','W',w.t2,[event(cast)],exit),
      roster('H',up,'S',w.h2,[event(push,'open')]),
      roster('L','I5','W',w.last+32,[event(1,'first'),event(trigger,'second')]),
      roster('T',close,facing,exit+cd+2,[event(echo,'return')])
    ];
    return {id:id++,family:'endgame',key:indexOf(p),p};
  };
  // Interleave multiple phases of re-entry. Avoid schedules with two
  // simultaneous commands, and extra operations that cannot alter combat.
  for(const [exit,cast] of [[199,172],[193,172],[202,172],[196,169],[193,175],[201,175],[192,165],[202,161]])
  for(const lower of ['H6','I6','J6'])
  for(const up of ['H2','I2','J2'])
  for(const [close,facing] of [['J4','W'],['J4','N'],['J3','W'],['I4','W'],['H5','N']])
  for(const push of [21,19,17,15,12,9,5,1,23])
  for(const echo of [10,7,12,4,13,1])
    yield make(lower,cast,exit,up,close,echo,push,2,facing);
}
// Raw measurements only. All shortlisted rows use the reference time step.
export function assessZero(d,q,p,hz=30,options={}){
  const team=layoutH(d,p,q);
  const z=runH(d,team,{measure:true,includeBonus:true,proc:'all',target:'front',stopLoss:true,hz,...options});
  const attacks=z.details.find(u=>u.code==='L')?.attacks;
  if(!z.eligible)return {failure:z.deaths.length?'death':z.leaks?'leak':z.civHit?'civil':z.stats.remnant?'branch':'unplayed'};
  if(z.rolls||attacks!==0)return {failure:'randomEligible'};
  if(z.stats.swallowed!==100||z.stats.hitAlly!==20)return {failure:'shield'};
  const m=measure(z);
  if(m.finisher!==d.pool.T.name)return {failure:'finisher'};
  const gap=Math.min(...z.actions.slice(1).map((a,i)=>a.at-z.actions[i].at));
  if(gap<.45||z.stats.castDelay>1.1)return {failure:'timing'};
  // A return has to perform work on both stints and each of the three
  // offensive units has to deal a meaningful amount of second-phase damage.
  const boss=z.details.map(a=>a.boss[1]),contribution=boss.filter(v=>v>=7500).length;
  if(!m.relief.every(x=>x.useful)||contribution<3)return {failure:'inactive'};
  return {moves:m.relief.length,finisher:m.finisher,burst:m.burst,crowd:m.crowd,low:z.low,rolls:z.rolls,
    casts:z.actions.length,gap:Math.round(100*gap)/100,late:z.stats.castDelay,attacks,
    first:m.first,active:m.active,second:m.second,fire:m.clears,boss};
}
export function zeroScore(v){
  return Math.round(100*(v.burst.value/1000+v.crowd.value*2.25-v.active*.42+Math.min(.25,v.low)*7-v.late*1.5))/100;
}
