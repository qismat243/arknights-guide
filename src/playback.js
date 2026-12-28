import {prepareStage} from './stage.js';
import {roster} from './roster.js';
import {simulate,planUnits} from '../battle-sim.js';

// Seeking is stateless. One snapshot per simulation tick, including index zero.
export function recording(db,request,plan){
  const ctx=prepareStage(db,request.stage), {ops}=roster(db,ctx.s,request);
  const track=simulate(ctx,ops,plan,{capture:true,trace:true});
  const units=planUnits(ctx,ops,plan);
  const duration=(track.frames.length-1)/track.hz;
  return {ctx,track,units,duration};
}
// Keep all unmodified actions and recompute DP for three counterfactuals.
// Only offer these comparisons when the returns are at the end and no
// intermediate deployment reuses a vacated tile.
export function moveControls(plan){
  const first=new Map(),back=[];
  for(const [i,p] of plan.entries()){
    if(!first.has(p.name)){first.set(p.name,p);continue;}
    back.push(i);
  }
  if(!back.length||back[0]!==first.size||new Set([...first.values()].map(a=>a.row+'@'+a.col)).size!==first.size||
    new Set(back.map(i=>plan[i].name)).size!==back.length)return [];
  const active=plan.slice(0,first.size);
  const at=plan[back[0]].earliest;
  const same=plan.map((p,i)=>{
    if(i<first.size)return p;
    const {row,col,facing}=first.get(p.name);
    return {...p,row,col,facing};
  });
  const wait=active.map(({retreatAt,...p})=>p);
  return [{name:'留在原地',plan:wait,at},{name:'撤后回原格',plan:same,at},{name:'撤后不回',plan:active,at}];
}
export function frameAt(movie,seconds){
  const tick=Math.floor(Math.min(Math.max(seconds,0),movie.duration)*movie.track.hz+1e-6);
  return movie.track.frames[tick];
}
export function parseTime(text){
  const str=String(text).trim().replace('：',':').replace(/秒$/,'');
  if(/^\d+(?:\.\d+)?$/.test(str))return Number(str);
  const m=str.match(/^(\d+):([0-5]?\d(?:\.\d+)?)$/);
  return m?Number(m[1])*60+Number(m[2]):NaN;
}
export function clockText(t){
  const n=Math.floor(t+1e-6);
  return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
}
