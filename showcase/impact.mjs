// Compare the same deployment choices with a simpler policy. No credit
// for a re-entry if keeping the same operator and still casting works.
import {layoutH,runH} from '../erebus/core.js';
import {measure} from './metrics.mjs';
import {showChain} from './chain.mjs';
import {rulesFor,usingStyles} from '../styles/rules.js';
export const impactVersion='impact/3';
const round=x=>Math.round(x*100)/100;
const cap=x=>Math.min(1,Math.max(0,x));
export const lanes=['mechanism','rescue','restriction','chain'];
export const angleNames={mechanism:'机制反转',rescue:'极限救场',restriction:'极端自限',chain:'连锁清场'};
export function simpleReturn(plan,i){
  const x=structuredClone(plan),b=x[i],a=x.slice(0,i).findLast(v=>v.name===b?.name);
  if(!a||!b)return null;
  a.retire=b.retire;
  a.casts=[...a.casts??[],...b.casts??[]];x.splice(i,1);
  return x;
}
function compare(d,q,p,opt={}){
  // Counterfactuals can violate the requested action count. Never count
  // that violation as a failure of combat.
  const {level,training,elite,trust,skillLevel}=q;
  try{
    const tm=layoutH(d,p,{level,training,elite,trust,skillLevel});
    const r=runH(d,tm,{...opt,stopLoss:true,measure:true,trace:true});
    const event=r.civHit?'平民受伤':r.leaks?'漏怪':r.deaths.length?'干员倒下':null;
    return {moves:r.actions.filter(a=>a.kind==='redeploy').map(a=>({index:a.index,at:a.at})),
      ok:r.eligible,at:event?r.time:null,event,first:r.phases.first,second:r.phases.second,
      fire:r.events.some(x=>x.key==='平民受伤'&&x.detail.startsWith('火雨')),
      volley:r.rain[1]&&round(r.rain[1].first),
      skill:r.actions.findLast(a=>a.code==='L'&&a.kind==='skill')?.at,
      burst:r.eligible?measure(r).burst.value:null};
  }catch(e){if(e instanceof TypeError||e instanceof ReferenceError)throw e;return null;}
}
// A late redeployment may be caused by a voluntary delay. Check the
// operator's previous job before crediting a last-second rescue.
export function rescheduleReturn(p,a,diff){
  const y=structuredClone(p),step=y[a.index];
  const old=y.slice(0,a.index).findLast(t=>t.name===a.name);
  if(!step||!old?.retire||step.deployAfter||(old.retire.after??'start')!=='start')return null;
  const time=round(a.at+diff);
  if(time<=0||y[a.index-1]?.earliest>=time||y[a.index+1]?.earliest<=time)return null;
  step.earliest=time;
  if(diff<0)old.retire.at=Math.min(old.retire.at,round(time-a.cooldown));
  return y;
}
function earlierDamage(p){
  const y=structuredClone(p);
  const top=y.findLast(a=>a.name==='斩业星熊');
  if(!top)return null;
  const hit=top.casts?.find(a=>a.after==='open');
  if(hit){if(hit.at===0)return null;hit.at=0;}
  else if(!top.casts?.length)top.casts=[{after:'open',at:0}];
  else return null;
  return y;
}
export function inspectImpact(d,q,p,z){
  const m=measure(z),examples=[],oversold=[],signatures=new Set();
  for(const a of z.actions.filter(a=>a.kind==='redeploy')){
    const old=p.slice(0,a.index).findLast(t=>t.name===a.name);
    if(!old||a.cell===old.cell)continue;
    const back=structuredClone(p);back[a.index].cell=old.cell;back[a.index].facing=old.facing;
    const fixed=compare(d,q,back);
    const stay=compare(d,q,simpleReturn(p,a.index));
    if(stay?.ok)oversold.push({code:a.code,at:a.at,reason:'留场并保留技能也能过',second:stay.second,burst:stay.burst});
    if(!(fixed?.event&&stay?.event))continue;
    const laterPlan=rescheduleReturn(p,a,2);
    const late=laterPlan?compare(d,q,laterPlan):null;
    const lastMoment=late?.event&&late.at>=a.at&&late.at<=a.at+8;
    let earlier=null,deadline=null;
    if(lastMoment){
      for(const window of [6,3]){
        const prior=rescheduleReturn(p,a,-window);
        const trial=prior?compare(d,q,prior):null;
        const when=trial?.moves.find(v=>v.index===a.index)?.at;
        if(trial?.ok&&when<=a.at-2.9){earlier=when;break;}
        if(trial?.event)deadline=late.at;
      }
      if(earlier!=null)deadline=null;
    }
    const key='换位/'+a.code+'/'+a.from+'/'+a.cell;
    if(signatures.has(key))continue;signatures.add(key);
    examples.push({kind:'move',code:a.code,at:a.at,from:a.from,to:a.cell,
      earlier:stay.event,back:fixed.event,first:fixed.at,deadline,...(earlier!=null?{safeEarlier:earlier,lateLoss:late.at}:{})});
  }
  const y=earlierDamage(p);
  if(y){
    const spike=compare(d,q,y);
    const shield=z.actions.findLast(a=>a.code==='L'&&a.kind==='skill');
    if(spike?.event==='平民受伤'&&spike.fire&&spike.second!=null&&Math.abs(spike.first-z.phases.first)<.1&&
       z.phases.second-spike.second>=.5&&spike.volley<spike.skill&&z.rain[1]&&
       spike.at>spike.second&&shield&&Math.abs(spike.skill-shield.at)<.1){
      examples.push({kind:'clock',fasterBy:round(z.phases.second-spike.second),earlyKill:spike.second,
        patientKill:z.phases.second,firstHurt:spike.at,sameDefense:shield.at,
        rushBall:spike.volley,patientBall:round(z.rain[1].first)});
    }
  }
  const {level,training,elite,trust,skillLevel}=q;
  const chains=showChain(d,{level,training,elite,trust,skillLevel},p,z);
  examples.push(...chains);
  const protectedRows=z.rain.length===2&&z.rain.every(v=>v.clean===50&&v.blocked===10);
  const roleChange=examples.some(v=>v.kind==='move'&&v.code==='H')&&protectedRows;
  const clock=examples.find(v=>v.kind==='clock');
  const switches=examples.filter(v=>v.kind==='move').length;
  const rare=usingStyles(q)?rulesFor(q).ids.filter(k=>['ninja','one_slot','one_second','skills_only','one_hit','no_basics','no_a_team','island','fast_only'].includes(k)): [];
  // Keep separate leaderboards. A high combined score cannot promote
  // several weak indicators above one demonstrable interaction.
  const axes={
    mechanism:clock?96:roleChange?84:switches?58:0,
    rescue:examples.some(x=>x.deadline)?95:0,
    restriction:Math.round(100*cap((6-z.used)*.32+Math.min(rare.length,2)*.28)),
    chain:Math.max(0,...chains.map(x=>Math.min(100,63+5*x.affected.length+2*x.crowd)))
  };
  const leading=lanes.slice().sort((a,b)=>axes[b]-axes[a])[0];
  const premium=Math.max(...Object.values(axes))+.08*Object.values(axes).filter(v=>v>=75).length;
  const score=round(premium-oversold.length*9-.08*m.count);
  return {version:impactVersion,axes,leading,score,examples,oversold,ready:score>=66,oldScore:m.base};
}
export function byAngle(entries,limit){
  const groups=lanes.map(k=>entries.filter(r=>r.impact?.axes[k]>0).sort((a,b)=>b.impact.axes[k]-a.impact.axes[k]||b.score-a.score||a.key.localeCompare(b.key)));
  // A strong whole-stage challenge is enough, even with no flashy inputs.
  groups.push(entries.filter(x=>x.headline?.ok).sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key)));
  const selected=[],picked=new Set(),groupsSeen=new Set();
  for(let rank=0;rank<entries.length;rank++)for(const group of groups){
    const row=group[rank];if(!row||picked.has(row.key)||selected.length>=limit)continue;
    const shape=JSON.stringify([row.headline?.topics.map(t=>t.label),row.impact.leading,row.impact.examples.map(v=>[v.kind,v.code,v.earlier,v.back,v.setup,v.finish]),row.metrics.used]);
    if(groupsSeen.has(shape))continue;
    picked.add(row.key);groupsSeen.add(shape);selected.push(row);
  }
  return selected;
}
