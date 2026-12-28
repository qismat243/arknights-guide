import {readFileSync} from 'node:fs';
import {ensure} from '../catalog/source.mjs';
import {readTrio,validateFrost} from './checks.mjs';
import {frameCheck} from './frame-check.mjs';
import {isDeepStrictEqual} from 'node:util';

// Store a sparse per-enemy track and the actual projectile schedule. Avoid
// allocating full board snapshots on every frame or during regular hunts.
export function frostTimeline(d,g){
  ensure(d.noModules&&g.request.noModules&&g.rev===d.rev&&g.model===d.model,'回放需要匹配的零模组存档与数值版本');
  const p=readTrio(d,g.plan),v=validateFrost(d,g.request,g.plan);
  ensure(v.eligible&&v.checks.at(-1).ok&&isDeepStrictEqual(v.main.actions,g.summary.actions),'存档与模拟结果不一致，请先复算');
  const tracks=d.events.map((e,i)=>({id:i+1,kind:e.id,tag:d.foes[e.id].name,max:d.foes[e.id].hp,from:-1,points:[]}));
  const seen=new WeakSet(),shots=[],fund=[],labels=[],hz=30;
  const events=v.main.actions.map(a=>({...a}));
  const units=p.map((a,i)=>{
    const u=d.pool[a.code];
    return {name:u.name,slot:i,at:a.at,cell:a.cell,col:a.cell.charCodeAt(0)-65,row:+a.cell.slice(1)-1,face:a.facing,level:u.level,
      potential:u.potential,skill:u.skill,skillName:u.skillName,initial:u.initial,sp:u.sp,duration:u.duration,cost:u.cost};
  });
  let last=0;
  const f=frameCheck(d,p,{hz,allHits:true,captureFrame:(tick,dp,party,alive,kills,projectiles)=>{
    last=tick;
    if(!fund.length||fund.at(-1)[1]!==dp)fund.push([tick,dp]);
    if(!tick)for(const a of party)Object.assign(units[a.id],{normal:a.idle,active:a.active});
    for(const e of alive){
      if(e.done)continue;
      const t=tracks[e.i];
      if(t.from<0)t.from=tick;
      t.points.push(Math.round(e.x*1000),Math.round(e.y*1000),Math.ceil(e.hp));
    }
    for(const x of projectiles){
      if(seen.has(x))continue;
      seen.add(x);
      const start=Math.min(x.due-1,tick+Math.round(.32*hz)+x.k);
      shots.push([start,x.due,x.a.id,x.e.i,x.strong?1:0]);
    }
  }});
  ensure(f.ok&&!f.caught.length&&f.kills===d.events.length,'逐帧模拟未通过，不能导出');
  units.forEach((u,i)=>u.triggers=f.spans[i].trigger);
  const deaths=f.final;
  const ends=tracks.map(track=>track.from+track.points.length/3);
  ensure(ends.every(t=>t<=last)&&Math.max(...ends)===last,'轨迹发生偏移');
  for(const a of events){
    a.count=ends.filter(t=>t<=Math.round(a.at*hz)).length;
    if(a.action==='skill'){
      const k=units[a.index].triggers.find(t=>Math.abs(t-a.at)<.04);
      ensure(k!=null,'手动技能实测时间与操作轴不同');
    }
  }
  for(const t of tracks){
    const end=ends[t.id-1],endEvent=deaths.find(z=>z.id===t.id);
    if(endEvent)ensure(Math.abs(endEvent.at-end/hz)<.001,'轨迹与击杀时刻不一致');
  }
  const left=deaths.find(o=>o.id===29),right=deaths.find(o=>o.id===34);
  const hit=f.trace.findLast(x=>x.id===29);
  if(right&&left&&hit?.src==='白金'&&left.by==='自身流失'&&hit.hp>0&&right.by==='蓝毒'&&Math.abs(left.at-right.at)<1){
    labels.push({at:hit.at,end:left.at,other:right.at,hp:hit.hp,from:Math.max(0,right.at-3)});
  }
  return {code:d.code,name:d.name,rev:g.rev.slice(0,8),hz,last,grid:d.grid,units,events,tracks,shots,fund,ends,labels,
    total:f.kills,holdout:v.sensitivity?[v.sensitivity.held,v.sensitivity.total]:null};
}
export function frostPage(d,g){
  const data=frostTimeline(d,g);
  const read=n=>readFileSync(new URL(n,import.meta.url),'utf8').replaceAll('\r\n','\n');
  return read('replay.html').replace('/*STYLE*/',()=>read('replay.css'))
    .replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
    .replace('/*SCRIPT*/',()=>read('replay.js'));
}
