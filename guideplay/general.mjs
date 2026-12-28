// Keep the simulation clock independent of playback speed. The default view
// plays continuously. Step mode uses the frame before each input.
import {ensure} from '../catalog/source.mjs';
import {getStage,oneStage} from '../catalog/query.mjs';
import {stageRuntime} from '../catalog/runtime.mjs';
import {recording} from '../src/playback.js';
import {columnName,rangeCells} from '../src/stage.js';

const compact=x=>Math.round(x*100)/100;
const cell=(x,y)=>columnName(Math.round(x))+(1+Math.round(y));
export function commonSeries(db,g){
  ensure(!g.summary.headless,'这类专项目前只有数值记录');
  const stage=oneStage(db,{stage:g.stageId,ref:g.rev});
  const runtime=stageRuntime(db,stage,g.request),{ctx,track,units:people,duration}=recording(runtime,g.request,g.plan);
  ensure(track.perfect&&!track.leaks&&!track.casualties.length&&track.kills===g.summary.total&&
    track.steps.length===g.steps.length&&track.steps.every((a,i)=>a.at===g.steps[i].at&&a.cell===g.steps[i].cell&&a.name===g.steps[i].name&&a.dp===g.steps[i].dp),
    '本次复算与存档操作不一致，先复核数值');
  const grid=getStage(db,{stage:g.stageId,ref:g.rev,view:'all'}).map.symbols;
  const low=y=>compact(grid.length-1-y),W=grid[0].length;
  const enemies=Object.fromEntries(ctx.events.map(e=>[e.id,{name:e.enemy.name,max:e.enemy.maxHp}]));
  const units=track.steps.map((op,i)=>{
    const u=people[i],range=[];
    for(const [pos,inside]of u.mask.entries())if(inside)range.push([pos%W,low(Math.floor(pos/W))]);
    const activeArea=u.permanent&&u.skill.range?[...rangeCells(ctx.s,ctx.ranges[u.skill.range],u.row,u.col,u.facing)]
      .map(p=>[p%W,low(Math.floor(p/W))]):null;
    return {...op,job:u.profession,range,activeArea,skill:op.skillId?(u.slot??1):null};
  });
  const frames=track.frames.filter((f,i,v)=>i%3===0||i===v.length-1).map(f=>[
    f.tick/track.hz,f.dp,f.kills,null,
    f.foes.map(([idx,col,row,hp])=>[idx,ctx.events[idx-1].id,compact(col),low(row),hp]),
    f.allies.map((v,i)=>v?[Math.max(0,v[0]),v[5]??people[i].stats.hp,v[4]==='buff'?1:0,v[1],...(v[0]<=0&&people[i].kind==='retaliate'&&v[4]!=='retired'&&v[4]!=null?[v[0]]:[])]:null)]);
  const raw=track.actions??units.map((u,i)=>({name:u.name,cell:u.cell,facing:u.facing,cost:u.cost,index:i,at:u.at,action:'deploy'}));
  const actions=[],annotations=[];
  for(const t of raw){
    const start=Math.round(t.at*track.hz),f=track.frames[Math.max(0,start-1)];
    const u=units[t.index],place=t.action==='deploy'||t.action==='redeploy';
    const dp=place?u.dp:f.dp,kills=t.kills??f.kills;
    const a={...t,kills,dp};actions.push(a);
    const route=f.foes.filter(p=>p[3]>0).map(([idx,x,y])=>({id:idx,x,y:low(y),distance:Math.hypot(x-u.col,y-u.row)})).sort((a,b)=>a.distance-b.distance||a.id-b.id);
    const near=route[0],where=near?cell(near.x,near.y):null;
    const witness=near?ctx.events[near.id-1].enemy.name+'在 '+where+' 附近。':'';
    const label=t.action==='redeploy'?'返场':place?'费用':t.action==='retreat'?'撤退':'开技';
    const hint=place?(t.action==='redeploy'?'等再部署冷却结束，从 '+(u.from??'原位')+' 转到 '+u.cell+'。':'站到 '+u.cell+'，按箭头确认朝向。'):
      t.action==='retreat'?'选中 '+t.name+' 后点撤退，回收约 '+t.refund+' 费。':'等技能标志亮起，确认目标进入范围再开。';
    const timing=place&&dp<99?'部署前 '+dp+' 费':dp<99?'约 '+dp+' 费，已清 '+kills+' 只':'已清约 '+kills+' 只，确认敌人位置';
    annotations.push({kind:label,trigger:timing,detail:hint+witness,key:place&&dp<99?dp+' 费':kills+'/'+track.total,
      target:place&&dp<99?'落地前':'参考击杀',focus:[u.cell,...(where?[where]:[])],
      caution:place?'部署消耗 '+u.cost+' 费。击杀数和走位用于核对进度。':'回费和击杀数可能连续多秒不变，可点「看示范」确认时机。',
      start:Math.max(0,t.at-3.3)});
  }
  const relay=g.request.challenge==='relay',manual=actions.some(a=>a.action!=='deploy');
  const labels=(g.summary?.provisional?'草稿 · ':'')+(stage.difficulty==='FOUR_STAR'?'突袭 · ':'')+(relay?'自忍接力':manual?'手动换位':g.request.challenge==='solo'?'单人':g.request.challenge==='single_core'?'单核':'摆完挂机');
  const timing=track.log.filter(a=>a.what==='技能自动开启').map(a=>({at:a.at,label:a.detail.split(' ')[0]+' · 技能生效'}));
  if(frames.length&&duration>120){
    const peak=frames.reduce((a,b)=>a[4].length<b[4].length?b:a);
    if(peak[4].length>=5)timing.push({at:peak[0],label:'同场 '+peak[4].length+' 个敌人'});
  }
  return {id:g.id,revision:g.revision,code:stage.code,name:stage.name,title:g.title,grid,rev:g.rev,model:g.model,labels,
    hits:track.hits.map(([t,x,y,a,b,k])=>[compact(t),compact(x),low(y),compact(a),low(b),k]),units,actions,frames,time:duration,enemies,total:track.total,kills:track.kills,leaks:0,down:[],warnings:[],eligible:true,annotations,contacts:[],
    highlights:actions.flatMap((a,i)=>a.action==='deploy'?[]:[{label:(i+1)+' · '+({skill:'开技',retreat:'撤退',redeploy:'返场'})[a.action],at:a.at}]).concat(timing).sort((a,b)=>a.at-b.at).slice(0,12),
    note:relay?'同一时间只占一个部署位，先撤后下。':manual?'留意撤退和再部署冷却，费用按实际编队计算。':'依次部署，无需手动开技能。',
    ...(g.summary?.provisional?{gaps:g.summary.gaps}:{}),
    modelRisk:[g.context?.checkNote,'按阵容页切换技能和模组。地形、投射物和同帧判定为数值近似。'].filter(Boolean).join(' ')};
}
