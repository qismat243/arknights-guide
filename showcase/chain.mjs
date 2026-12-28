// Trace only the shortlisted schedules. A high-density kill window may
// be several unrelated battles. Require shared target IDs, different
// operators, and a second run without the setup cast.
import {layoutH,runH} from '../erebus/core.js';

export function setups(contacts){
  if(!contacts?.length)return [];
  const result=new Map(),kills=contacts.filter(h=>h.lethal);
  for(const first of kills){
    const end=first.at+3;
    const window=kills.filter(k=>k.at>=first.at&&k.at<=end);
    if(new Set(window.map(h=>h.id)).size<4)continue;
    const support=new Map();
    for(const k of window){
      for(const h of contacts){
        if(h.id!==k.id||h.lethal||h.code===k.code||h.cast==null||h.at>k.at||k.at-h.at>8)continue;
        const key=[h.index,h.cast,k.code].join('/');
        if(!support.has(key))support.set(key,{index:h.index,cast:h.cast,setup:h.code,finish:k.code,
          start:first.at,end:window.at(-1).at,crowd:window.length,targets:new Map()});
        support.get(key).targets.set(k.id,k);
      }
    }
    for(const [key,item] of support){
      if(item.targets.size<2)continue;
      const old=result.get(key);
      if(!old||old.targets.length<item.targets.size||old.targets.length===item.targets.size&&old.crowd<item.crowd)
        result.set(key,{...item,targets:[...item.targets.values()]});
    }
  }
  return [...result.values()].sort((a,b)=>b.targets.length-a.targets.length||b.crowd-a.crowd);
}
export function lostTargets(item,other){
  // A shifted wave, a map branch or a premature failure is inconclusive.
  if(!other||other.invalid||other.stats?.remnant||other.time<item.end+.5||
     [other.losses,other.deaths].some(list=>list?.some(x=>x.at<=item.end)))return [];
  const already=new Set(other.outcomes.filter(h=>h.at<=item.end+.5).map(h=>h.id));
  return item.targets.filter(h=>!already.has(h.id)).map(h=>h.id);
}
export function showChain(d,training,p,z){
  const evidence=[];
  for(const item of setups(z.contacts)){
    if(!p[item.index]?.casts?.[item.cast])continue;
    const alt=structuredClone(p);
    alt[item.index].casts.splice(item.cast,1);
    const other=runH(d,layoutH(d,alt,training),{trace:true});
    const affected=lostTargets(item,other);
    if(affected.length<2)continue;
    const {targets,...rest}=item;
    evidence.push({kind:'chain',...rest,affected,locations:targets.filter(t=>affected.includes(t.id)).map(t=>t.cell)});
  }
  return evidence;
}
