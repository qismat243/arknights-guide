import {layoutH,runH} from '../erebus/core.js';
import {measure} from './metrics.mjs';

export const opposite=()=>['all','first','second','odd','even','mob','boss'].flatMap(proc=>
  ['earliest','latest','front','back','boss'].map(target=>({proc,target,includeBonus:true})));
export const coreTrials=()=>[{}, {hz:60}, {includeBonus:true,proc:'all',target:'front'},
  {includeBonus:true,proc:'all',target:'back'},{includeBonus:true,proc:'all',target:'boss'},{includeBonus:true,proc:'odd',target:'earliest'},
  {includeBonus:true,proc:'even',target:'latest'}, {includeBonus:true,proc:'second',target:'front'}];
export function seeds(n,seed=0x5ab13){
  let v=seed>>>0;
  return Array.from({length:n},()=>{
    v=(v+0x9e3779b9)>>>0;
    let t=Math.imul(v^(v>>>16),0x21f0aaad);
    t=Math.imul(t^(t>>>15),0x735a2d97);
    return {includeBonus:true,seed:(t^(t>>>15))>>>0};
  });
}
export function rngTrials(d,q,p,trials,{firstFailure=true,observe=false}={}){
  const team=layoutH(d,p,q);
  let passed=0,low=1,worst=null,aMin=Infinity,aMax=-Infinity,bMin=Infinity,bMax=-Infinity,procMin=Infinity,procMax=-Infinity;
  const fails=[],winners={},ballTotals={},signature=new Set(),times=[],minDps={value:Infinity},maxDps={value:-Infinity};
  for(const [i,opts] of trials.entries()){
    const z=runH(d,team,{stopLoss:true,measure:observe,...opts});
    if(!z.eligible){
      if(fails.length<6)fails.push({index:i,opts,at:z.time,dead:z.deaths[0]?.name,leaks:z.leaks,civ:z.civHit,branch:z.stats.remnant,
        missing:z.missing});
      if(firstFailure)break;
      continue;
    }
    passed++;aMin=Math.min(aMin,z.phases.first);aMax=Math.max(aMax,z.phases.first);bMin=Math.min(bMin,z.phases.second);bMax=Math.max(bMax,z.phases.second);
    if(z.low<low||!worst){low=z.low;worst=z.lowInfo;}
    if(observe){
      const m=measure(z);
      if(m.burst.value<minDps.value)Object.assign(minDps,m.burst);
      if(m.burst.value>maxDps.value)Object.assign(maxDps,m.burst);
      procMin=Math.min(procMin,z.procCount);procMax=Math.max(procMax,z.procCount);
      winners[m.finisher]=(winners[m.finisher]??0)+1;
      ballTotals[m.clears.join('/')]=(ballTotals[m.clears.join('/')]??0)+1;
      signature.add(z.phases.first+'@'+z.phases.second+'@'+z.procCount);
      times.push(m.active);
    }
  }
  return {total:trials.length,passed,ok:passed===trials.length,fails,low,worst,first:[aMin,aMax],second:[bMin,bMax],
    ...(observe&&passed?{proc:[procMin,procMax],winners,ballTotals,unique:signature.size,burst:[minDps.value,maxDps.value],seconds:[Math.min(...times),Math.max(...times)]}:{})};
}
export function timingBand(d,q,p){
  const tm=layoutH(d,p,q),z=runH(d,tm,{measure:true});
  const pivot=z.phases.second;
  const gap=Number((pivot-z.phases.open).toFixed(2));
  return {active:gap,lag:z.stats.castDelay,health:z.low,impact:measure(z)};
}
