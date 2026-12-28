import {openRun,validateOpen,diagnose} from './check-open.mjs';
// Workers only receive numerical state and temporary formation data. They
// cannot load, save or rank library entries. A failed screen is evidence
// for that particular plan, not a proof that a stage is impossible.
export function trial(d,q,{id,plan},mode){
  if(mode==='validate')return {id,sim:validateOpen(d,q,plan)};
  const z=openRun(d,q,plan,{stopEarly:true});
  const success=z.eligible,r=z.style.facts;
  const rates=plan.map(a=>z.units.find(o=>o.name===a.name));
  const unneeded=rates.filter(u=>!u.dealt&&!u.healed&&!u.peak&&!['乌尔比安','斯卡蒂','归溟幽灵鲨','歌蕾蒂娅','幽灵鲨','安哲拉','凛冬','德克萨斯'].includes(u.name));
  const inputSpacings=z.actions.slice(1).map((a,i)=>a.at-z.actions[i].at);
  return {id,success,risk:z.min,seconds:z.time,people:plan.length,actions:z.actions.length,random:!z.measurements.noRng,
    stars:r.stars,finish:z.steps.at(-1)?.at??Infinity,hands:Math.min(4,...inputSpacings),
    down:z.casualties[0],empty:unneeded.map(o=>o.name),kills:z.kills,boss:z.damage1+z.damage2,
    display:z.phases.firstCell===z.phases.finalCell&&z.phases.firstCell?1:0,why:success?null:diagnose(z)};
}
