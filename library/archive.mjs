// Each guide revision and every playtest is append-only. No queries touch the game.
import {readFileSync,existsSync,mkdirSync,readdirSync,writeFileSync,linkSync,unlinkSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {personalFolder,scopeId} from '../crew/home.mjs';
import {accountRecords,appendAccount} from '../crew/archive.mjs';
import {version,row,rows,project,reader,model} from '../catalog/db.mjs';
import {oneStage,oneEntity,dependencies,mapSummary,cap,decodeCell} from '../catalog/query.mjs';
import {contentId,ensure} from '../catalog/source.mjs';
import {makeRuntime,requestedNames,stageRuntime} from '../catalog/runtime.mjs';
import {replay,stress} from '../solver.js';
import {viewer} from '../src/viewer.js';
import {buildType} from '../catalog/indexer.mjs';
import {patriotData,fastPatriotData,PATRIOT_ID,PATRIOT_MODEL} from '../patriot/data.mjs';
import {certifiedFor} from './compatibility.mjs';
import {reuse,validStamp} from './fast.mjs';
import {validate718} from '../patriot/checks.js';
import {card718,page718} from '../patriot/guide.mjs';
import {FROST,FROST_MODEL} from '../frost/data.mjs';
import {FIRE,FIRE_MODEL,fireData} from '../starfire/data.mjs';
import {DYNAMIC,compileStage} from '../catalog/compile.mjs';
import {validateFire} from '../starfire/solver.mjs';
import {OPEN_FIRE,OPEN_PATRIOT,openScene} from '../starfire/roster.mjs';
import {validateOpen} from '../starfire/check-open.mjs';
import {publishTrack} from '../guideplay/shareable.mjs';
import {mobilePage} from '../guideplay/portable.mjs';
import {sceneForTrio} from '../frost/potential.mjs';
import {validateFrost} from '../frost/checks.mjs';
import {frostPage} from '../frost/replay.mjs';
import {H8,H8_MODEL,extractH8,dataH8} from '../erebus/data.mjs';
import {restoreH,validateH,summaryH} from '../erebus/adapter.mjs';
import {engineFor,verifySpecial,specialModel} from '../styles/api.mjs';
import {cardH,pageH} from '../erebus/page.mjs';

export const archiveRoot=()=>personalFolder('library',resolve(process.env.ARK_LIBRARY||join(project,'library','mine')));
const featured=join(project,'library','examples.json');
const encode=o=>JSON.stringify(o,null,2)+'\n';
const read=p=>JSON.parse(readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const validId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9_-]{0,95}$/.test(id);
const now=()=>new Date().toISOString();
function string(v,max,name,optional=true){
  if(v==null&&optional)return '';
  ensure(typeof v==='string'&&v.length<=max&&(optional||v.trim().length>0),name+' 应为不超过 '+max+' 字符的文本');
  return v.trim();
}
function only(obj,keys){
  ensure(obj&&typeof obj==='object'&&!Array.isArray(obj),'需要对象');
  for(const k of Object.keys(obj))ensure(keys.includes(k),'未知字段 '+k);
}
function textList(xs,max){
  ensure(Array.isArray(xs)&&xs.length<=max,'列表超过上限 '+max);
  return [...new Set(xs.map(v=>string(v,64,'列表项',false)))];
}
function contextOf(obj){
  ensure(obj&&typeof obj==='object'&&!Array.isArray(obj),'context 需要对象');
  const b=JSON.stringify(obj);ensure(b.length<=16000,'玩法条件过长');
  return JSON.parse(b);
}
function put(folder,name,body){
  ensure(typeof name==='string'&&/^[a-z0-9][a-z0-9_-]{0,126}$/.test(name),'记录名不合法');
  if(scopeId())return appendAccount(folder,name,body);
  mkdirSync(folder,{recursive:true});
  const dest=join(folder,name+'.json'),tmp=join(folder,'.'+randomUUID()+'.tmp');
  try{
    writeFileSync(tmp,encode(body),{flag:'wx'});
    // Linking a complete temporary file fails if another writer already owns this revision.
    try{linkSync(tmp,dest);}catch(e){
      if(!['ENOTSUP','EPERM','EXDEV'].includes(e.code))throw e;
      writeFileSync(dest,encode(body),{flag:'wx'});
    }
  }finally{if(existsSync(tmp))unlinkSync(tmp);}
  return dest;
}
export function examples(){
  const boss=join(project,'patriot','records.json');
  const challenges=join(project,'library','challenges.json');
  return [featured,boss,challenges,join(project,'erebus','records.json'),join(project,'frost','records.json'),join(project,'frost','classic-records.json'),join(project,'starfire','records.json')].flatMap(p=>existsSync(p)?read(p):[]);
}
function records(sub){
  if(scopeId())return accountRecords(sub);
  const path=join(archiveRoot(),sub);
  if(!existsSync(path))return [];
  return readdirSync(path,{withFileTypes:true}).filter(x=>x.isFile()&&x.name.endsWith('.json')).map(f=>{
    try{return read(join(path,f.name));}catch{throw Error('存档损坏，请检查 '+sub+'/'+f.name);}
  });
}
export {put as writeEntry,records as personal};
export function allGuides({history=false}={}){
  const data=examples().concat(records('guides'));
  const sorted=data.sort((a,b)=>b.revision-a.revision);
  const guides=history?sorted:[...new Map(sorted.slice().reverse().map(r=>[r.id,r])).values()];
  const priority=g=>[Number(g.tags.includes('需复核')),Number(g.mode!=='activity'),Number(g.mode!=='main')];
  return guides.sort((a,b)=>b.saved.localeCompare(a.saved)||priority(a).join('').localeCompare(priority(b).join(''))||
    b.stageId.localeCompare(a.stageId,'en',{numeric:true})||a.id.localeCompare(b.id));
}
export function getRecord(id,revision){
  ensure(validId(id),'攻略编号格式错误');
  const found=allGuides({history:true}).filter(r=>r.id===id&&(!revision||r.revision===revision));
  const guide=found.sort((a,b)=>b.revision-a.revision)[0];ensure(guide,'没有对应的攻略版本');
  return guide;
}
const resultBrief=sol=>({eligible:sol.eligible,perfect:sol.main.perfect,kills:sol.main.kills,total:sol.main.total,
  leaks:sol.main.leaks,casualties:sol.main.casualties,remaining:sol.main.remaining,time:sol.main.time,
  finish:sol.main.steps.at(-1)?.at??null,checks:[sol.held,sol.checkCount??sol.checks.length],grid:sol.grid?[sol.grid.held,sol.grid.total]:null,
  failed:sol.failed??sol.checks.filter(x=>!x.ok).map(x=>x.name),minHp:sol.minimum,manualActions:sol.manualActions??0});
export function buildRecord(db,s,input,sim=null){
  const title=string(input.title,180,'标题',false),tags=textList(input.tags??[],24);
  const notes=string(input.notes,24000,'攻略正文'),source=string(input.source,1024,'来源');
  const context=contextOf(input.context??{}),request=contextOf(input.request??{});
  let steps=[],plan=null,summary=null,kind='guide';
  if(sim){
    kind=sim.eligible?'simulation':'negative';summary=resultBrief(sim);plan=sim.plan;
    steps=sim.main.steps.map(p=>({...p}));
    if(sim.main.actions)Object.assign(summary,{actions:sim.main.actions,peakSlots:sim.main.peakSlots,damageEvents:sim.main.damageEvents,
      split:sim.main.units.map(u=>({name:u.name,kills:u.kills})),lastAction:sim.main.actions.at(-1)?.at??null});
    if(['relay','maneuver'].includes(request.challenge)&&sim.main.actions?.some(a=>a.action==='redeploy')){
      const again=sim.main.actions.filter(a=>a.action==='redeploy');
      Object.assign(summary,{team:new Set(plan.map(a=>a.name)).size,deployments:steps.length,redeployed:again.length,
        movements:again.filter(a=>a.from!==a.cell).length});
    }
    ensure(request.stage===s.code&&['approximate','compile'].includes(cap(s)),'模拟结果与关卡不匹配');
  }else{
    ensure(notes||input.steps?.length,'请提供攻略说明或步骤');
    ensure(Array.isArray(input.steps??[])&&(input.steps??[]).length<=200,'手工攻略最长 200 步');
    const shape=mapSummary(db,s)?.shape;const lookup=reader(db,s.rev);
    const map=shape?lookup.level(s.level):null;
    steps=(input.steps??[]).map((p,i)=>{
      only(p,['operatorId','name','at','cell','facing','action','skill','memo','elite','level','skillLevel','potential','module']);
      const action=p.action??'deploy',actor=p.operatorId??p.name;
      ensure(['deploy','redeploy','skill','stop','retreat','device','wait','note','select','shop'].includes(action),'无效攻略步骤类型');
      const step={n:i+1,action};
      if(actor){
        const o=oneEntity(db,s.rev,'operator',actor);
        step.operatorId=o.id;step.name=o.name;
        if(p.name)ensure(p.name===o.name,'姓名和唯一编号不匹配');
        const raw=o.category==='form'?lookup.table('char_patch_table').patchChars[o.id]:lookup.table('character_table')[o.id];
        if(p.skill!=null)ensure(Number.isInteger(p.skill)&&p.skill>=1&&p.skill<=(raw.skills??[]).length,'无效技能序号');
        if(p.elite!=null)ensure(Number.isInteger(p.elite)&&p.elite>=0&&p.elite<raw.phases.length,'精英阶段不合法');
        if(p.level!=null)ensure(Number.isInteger(p.level)&&p.level>0&&p.level<=(p.elite==null?90:raw.phases[p.elite].maxLevel),'等级越界');
        if(p.skillLevel!=null)ensure(Number.isInteger(p.skillLevel)&&p.skillLevel>=1&&p.skillLevel<=10,'技能等级越界');
        if(p.potential!=null)ensure(Number.isInteger(p.potential)&&p.potential>=1&&p.potential<=6,'潜能越界');
        if(p.module)ensure(oneEntity(db,s.rev,'module',p.module).owner===o.id,'模组与干员不符');
        for(const k of ['skill','elite','level','skillLevel','potential','module'])if(p[k]!=null)step[k]=p[k];
      }
      if(['deploy','redeploy','skill','stop','retreat'].includes(action))ensure(actor,'该操作需要指定干员');
      if(p.at!=null){ensure(Number.isFinite(p.at)&&p.at>=0&&p.at<=86400,'时间应为非负秒数');step.at=p.at;}
      if(p.cell){
        const {col,screenRow}=decodeCell(p.cell);
        if(map){
          const tile=map.mapData.tiles[map.mapData.map[screenRow]?.[col]];
          ensure(tile,'坐标越界 '+p.cell);
          if(['deploy','redeploy'].includes(action)&&['NONE','MELEE','RANGED','ALL'].includes(buildType(tile.buildableType))){
            const unit=lookup.table('character_table')[step.operatorId]??lookup.table('char_patch_table').patchChars[step.operatorId];
            ensure(['ALL',unit.position].includes(buildType(tile.buildableType)),'部署地块与角色位置不符 '+p.cell);
          }
        }
        step.cell=p.cell.toUpperCase();
      }
      if(p.facing){ensure(['N','S','E','W'].includes(p.facing),'朝向只能是 N/S/E/W');step.facing=p.facing;}
      if(p.memo)step.memo=string(p.memo,1200,'单步备注');
      return step;
    });
  }
  const extra=sim?.model===PATRIOT_MODEL,blackSnake=sim?.model===H8_MODEL;
  if(sim?.main?.style)summary.style=sim.main.style;
  ensure(!sim||(s.id===FIRE)===(sim.model===(request.freeSearch?OPEN_FIRE:FIRE_MODEL)),'星火行动模型与关卡不匹配');
  if([FIRE_MODEL,OPEN_FIRE,OPEN_PATRIOT].includes(sim?.model)){
    Object.assign(summary,{team:steps.length,deployments:steps.length,redeployed:0,headless:true,headline:sim.headline,
      phases:sim.main.phases,lowest:sim.main.lowHP,sensitivity:sim.sensitivity??null});
  }
  if(sim?.model===FROST_MODEL){
    Object.assign(summary,{team:3,deployments:3,redeployed:0,headless:true,headline:sim.headline});
    if(sim.sensitivity){
      summary.sensitivity=sim.sensitivity;
      if(sim.sensitivity.held<sim.sensitivity.total&&!tags.includes('需复核')){
        if(tags.length>=24)tags.pop();
        tags.push('需复核');
      }
    }
  }
  ensure(!sim||(s.id===FROST&&sim.model!==DYNAMIC)===(sim.model===FROST_MODEL),'冰狱模型与关卡不匹配');
  if(sim?.model===specialModel){
    const f=summary.style.facts;
    Object.assign(summary,{team:f.people,deployments:f.deployments,redeployed:f.redeploys,headless:true});
  }
  ensure(!sim||(s.id===H8)===blackSnake,'黑蛇模型与关卡不匹配');
  if(blackSnake)Object.assign(summary,summaryH(sim));
  ensure(!sim||(s.id===PATRIOT_ID)===(extra||sim.model===OPEN_PATRIOT),'专用模型和关卡 ID 不匹配');
  const ids=steps.map(p=>p.operatorId).filter(Boolean);
  if(extra){
    ids.push(...sim.reserve.map(u=>u.id));
    Object.assign(summary,{reserve:sim.reserve,team:sim.main.used,phases:sim.main.phases,baselineLow:sim.main.lowHP});
    if(sim.main.devices)Object.assign(summary,{devices:sim.main.devices,finish:sim.main.noInputAfter,manualActions:sim.main.manualActions});
  }
  if(sim&&(sim.model===DYNAMIC||cap(s)==='compile')){
    const scene=compileStage(db,s);
    if(scene.gaps.length){
      summary.gaps=scene.gaps;
      summary.provisional=true;
    }
  }
  const dep=dependencies(db,s,ids);
  const rec={format:1,kind,title,notes,tags,source,context,request,steps,plan,summary,
    stageId:s.id,stage:s.code,name:s.name,mode:s.mode,group:s.group_id,topic:s.topic,difficulty:s.difficulty,
    environment:s.environment,rev:s.rev,model:sim?(sim.model===DYNAMIC||cap(s)==='compile'?DYNAMIC:s.id===FIRE||sim.model===OPEN_PATRIOT?sim.model:extra?PATRIOT_MODEL:blackSnake?H8_MODEL:s.id===FROST?FROST_MODEL:engineFor(request)?specialModel:model):null,dependency:dep};
  return {...rec,digest:contentId(rec)};
}
export function storeRecord(rec,prior){
  const existing=allGuides({history:true});
  if(prior){
    ensure(validId(prior.id)&&Number.isSafeInteger(prior.revision),'修订需要 id 和 revision');
    const old=getRecord(prior.id);
    ensure(old.revision===prior.revision,'版本已变化，请重新读取后再修订');
    ensure(old.stageId===rec.stageId,'修订不能更换关卡 ID');
    if(old.digest===rec.digest)return {...old,duplicate:true};
  }else{
    const duplicate=existing.find(x=>x.digest===rec.digest);
    if(duplicate)return {...duplicate,duplicate:true};
  }
  const id=prior?.id??'g-'+rec.digest.slice(0,20);
  const next={...rec,id,revision:(prior?.revision??0)+1,saved:now()};
  if(prior)next.parent=prior;
  put(join(archiveRoot(),'guides'),id+'-v'+next.revision,next);
  return next;
}
export function saveGuide(db,opts){
  only(opts,['stage','mode','ref','difficulty','topic','group','environment','title','notes','tags','context','source','steps','prior']);
  const s=oneStage(db,opts);
  const rec=buildRecord(db,s,opts);
  return storeRecord(rec,opts.prior);
}
export function recordTrial(db,opts){
  only(opts,['id','revision','result','note','at','kills','leaks','ref','evidence']);
  const g=getRecord(opts.id,opts.revision);
  ensure(['passed','failed','inconclusive'].includes(opts.result),'实战结果应为 passed、failed 或 inconclusive');
  for(const k of ['kills','leaks'])if(opts[k]!=null)ensure(Number.isInteger(opts[k])&&opts[k]>=0,'数量必须为非负整数');
  if(opts.at!=null)ensure(Number.isFinite(opts.at)&&opts.at>=0,'时间应为非负秒数');
  if(opts.result==='passed'&&g.request.maxLeaks===0)ensure(!opts.leaks,'实测漏怪与零漏怪过关结论冲突');
  const note=string(opts.note,8000,'实战记录',false);
  const rec={id:g.id,revision:g.revision,result:opts.result,note,at:opts.at??null,kills:opts.kills??null,leaks:opts.leaks??null,
    evidence:string(opts.evidence,1600,'证据说明'),rev:version(db,opts.ref),recorded:now(),type:'user_report',trial:'t-'+randomUUID()};
  put(join(archiveRoot(),'trials'),rec.trial,rec);
  return rec;
}
export function freshness(db,g,ref){
  const rev=version(db,ref);
  const changes=[];
  if(g.model&&g.model!==DYNAMIC&&g.model!==(g.stageId===FIRE?(g.request.freeSearch?OPEN_FIRE:FIRE_MODEL):g.stageId===PATRIOT_ID?(g.request.freeSearch?OPEN_PATRIOT:PATRIOT_MODEL):g.stageId===H8?H8_MODEL:g.stageId===FROST?FROST_MODEL:engineFor(g.request)?specialModel:model))changes.push('solver');
  if(g.rev!==rev){
    const stage=row(db,'SELECT * FROM stages WHERE rev=? AND id=?',rev,g.stageId);
    if(!stage)return {rev,state:'missing',changes:['stage']};
    try{
      const dep=dependencies(db,stage,[...g.steps.map(x=>x.operatorId).filter(Boolean),...(g.summary?.reserve??[]).map(u=>u.id)]);
      const keys=new Set([...Object.keys(g.dependency.stamps),...Object.keys(dep.stamps)]);
      for(const key of keys)if(g.dependency.stamps[key]!==dep.stamps[key])changes.push(key);
      if(changes.length===1&&changes[0]==='rules'&&validStamp(g)&&certifiedFor(db,g,rev,dep)){
        return {rev,state:'revalidated',changes:[],checked:['rules'],source:g.rev};
      }
    }catch{changes.push('unresolved-dependency');}
    if(g.stageId!==H8&&g.stageId!==FROST&&g.stageId!==FIRE&&!['main','activity','daily'].includes(g.mode))changes.push('mode-review');
  }
  return {rev,state:changes.length?'review':g.rev===rev?'current':'same-inputs',changes};
}
export function canReplay(g){
  return g.kind==='simulation'&&([FIRE_MODEL,OPEN_FIRE,OPEN_PATRIOT].includes(g.model)||!g.summary?.headless||(g.stageId===FROST&&g.model===FROST_MODEL));
}
export function viewRecord(db,g,opts={},trials=records('trials')){
  const reports=trials.filter(t=>t.id===g.id&&t.revision===g.revision).sort((a,b)=>b.recorded.localeCompare(a.recorded));
  const {format,digest,dependency,notes,source,request,plan,steps,context,...card}=g;
  const data=freshness(db,g,opts.ref);
  const latest=reports.find(r=>r.rev===data.rev);
  const hasSource=!!row(db,'SELECT 1 AS ok FROM versions WHERE rev=?',g.rev);
  return {...card,operators:[...new Set([...steps.map(x=>x.name).filter(Boolean),...(g.summary?.reserve??[]).map(u=>u.name)])],freshness:data,
    hasSource,canReplay:hasSource&&canReplay(g),trialCount:reports.length,playtest:latest?.result??'unverified',
    ...(opts.full?{notes,source,context,request,plan,steps,digest,reports}:{} )};
}
export function listGuides(db,filter={}){
  const trials=records('trials'),all=allGuides({history:filter.history});
  const match=(x,t)=>String(x).toLowerCase().includes(String(t).toLowerCase());
  const found=all.filter(x=>(!filter.mine||!x.id.startsWith('example-')||x.revision>1)&&(!filter.stage||[x.stageId,x.stage,x.name].some(k=>k.toLowerCase()===filter.stage.toLowerCase()))&&
    (!filter.mode||x.mode===filter.mode)&&(!filter.tag||x.tags.includes(filter.tag))&&(!filter.kind||x.kind===filter.kind)&&
    (!filter.query||match([x.id,x.title,x.stageId,x.stage,x.topic,x.name,x.notes,x.tags.join(' '),JSON.stringify(x.context),...x.steps.map(t=>t.name),...(x.request?.bench??[])].join(' '),filter.query))&&
    (!filter.id||x.id===filter.id)).map(g=>viewRecord(db,g,{ref:filter.ref},trials)).filter(g=>
    (!filter.needsReview||['review','missing'].includes(g.freshness.state))&&(!filter.freshness||g.freshness.state===filter.freshness)&&(!filter.playtest||g.playtest===filter.playtest));
  const skip=filter.offset??0,n=filter.limit??15;
  ensure(Number.isInteger(skip)&&skip>=0&&Number.isInteger(n)&&n>0&&n<=100,'分页参数越界');
  return {total:found.length,offset:skip,items:found.slice(skip,skip+n)};
}
export function verifyRecord(db,g,{ref,save=false}={}){
  ensure(g.plan?.length,'文字攻略无可执行模拟计划');
  const s=oneStage(db,{stage:g.stageId,ref:ref??g.rev});
  let result;
  if(g.request.freeSearch)result=validateOpen(openScene(db,s.rev,s.id),g.request,g.plan);
  else if(s.id===FIRE)result=validateFire(fireData(db,s.rev),g.request,g.plan);
  else if(s.id===FROST&&g.model!==DYNAMIC)result=validateFrost(sceneForTrio(db,s.rev,g.request),g.request,g.plan);
  else if(engineFor(g.request))result=verifySpecial(db,s,g);
  else if(s.id===H8)result=validateH(extractH8(db,s.rev),g.request,g.plan,{n:g.summary?.sensitivity?.total,seed:g.summary?.sensitivity?.seed});
  else if(s.id===PATRIOT_ID)result=validate718(patriotData(db,s.rev),g.request,g.plan);
  else{
    const rd=stageRuntime(db,s,g.request);
    result=replay(rd,g.request,g.plan,!!g.summary?.style);
    result.grid=stress(rd,g.request,g.plan);
    if(g.model===DYNAMIC)result.model=DYNAMIC;
  }
  const next=buildRecord(db,s,{...g,request:g.request},result);
  const saved=save?storeRecord(next,{id:g.id,revision:g.revision}):null;
  return {guide:g.id,revision:g.revision,origin:g.rev,target:s.rev,previous:g.summary,actual:next.summary,
    changed:g.digest!==next.digest,saved:saved?{id:saved.id,revision:saved.revision,duplicate:!!saved.duplicate}:null};
}
export function recordViewer(db,g,options={}){
  ensure(g.plan?.length,'该记录是攻略笔记，没有可执行时间轴');
  ensure(validStamp(g),'攻略记录摘要错误，无法回放');
  if(g.model===DYNAMIC||g.request.freeSearch||g.stageId===FROST&&!g.request.noModules)return publishTrack(db,{id:g.id,revision:g.revision,potential:options.potential}).body;
  if(g.stageId===FIRE)return mobilePage(db,g,options.potential);
  ensure(!options.potential,'只有 H7-4 支持按三人潜能重新导出');
  if(g.stageId===FROST&&g.request.noModules)return frostPage(sceneForTrio(db,g.rev,g.request),g);
  ensure(g.stageId!==FROST&&!engineFor(g.request),'此专项仅保存数值操作轴，尚未接入回放。');
  const stage=oneStage(db,{stage:g.stageId,ref:g.rev});
  if(g.stageId===H8){
    const d=dataH8(db,g.rev);
    const sim=restoreH(d,g,g.request,{onlyRobust:false})??validateH(d,g.request,g.plan,{n:g.summary?.sensitivity?.total,seed:g.summary?.sensitivity?.seed});
    ensure(sim.eligible,'当前模型复算未通过，保留历史记录');
    return pageH(d,[cardH(g,sim)]);
  }
  if(g.stageId===PATRIOT_ID){
    const d=fastPatriotData(db,g.rev);
    const sim=reuse(stage,d,g.request,[g],1).picked[0]?.result??validate718(d,g.request,g.plan,{trials:g.request.devices?1024:256,adversarial:true});
    ensure(sim.eligible,'新模型复算未通过，保留历史记录');
    return page718(d,[card718(d,g,sim)]);
  }
  const data=stageRuntime(db,stage,g.request),s=data.stages[0];
  const result=reuse(stage,data,g.request,[g],1).picked[0]?.result??replay(data,g.request,g.plan);
  result.grid??=stress(data,g.request,g.plan);
  ensure(result.eligible,'新模型复算未通过，保留历史记录');
  return viewer(data,s,[{title:g.title.slice(0,18),description:g.notes,solution:result,request:g.request}]);
}
