import {mkdirSync,writeFileSync,existsSync,readFileSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {personalFolder} from '../crew/home.mjs';
import {project,model,status,modeNames,row,rows,version} from '../catalog/db.mjs';
import {ensure,contentId} from '../catalog/source.mjs';
import {oneStage,cap,mapSummary,findStages,findEntities,decodeCell,getStage} from '../catalog/query.mjs';
import {stageRuntime} from '../catalog/runtime.mjs';
import {compileStage,dynamicRuntime,DYNAMIC} from '../catalog/compile.mjs';
import {canReplay,buildRecord,storeRecord,examples,getRecord,verifyRecord,listGuides,allGuides,recordViewer,personal} from '../library/archive.mjs';
import {reuse,skipFailed} from '../library/fast.mjs';
import {replay,stress,solve,compareSolutions} from '../solver.js';
import {interpret as parseRequest} from '../styles/parse.mjs';
import {usingStyles,rulesFor,styleNames} from '../styles/rules.js';
import {engineFor,routeStyle,runSpecial,specialModel} from '../styles/api.mjs';
import {viewer} from '../src/viewer.js';
import {PATRIOT_ID,fastPatriotData} from '../patriot/data.mjs';
import {settings718,search718} from '../patriot/search.mjs';
import {card718,page718,publication} from '../patriot/guide.mjs';
import {validate718} from '../patriot/checks.js';
import {dataH8,H8,H8_MODEL} from '../erebus/data.mjs';
import {validateH} from '../erebus/adapter.mjs';
import {settingsH,planH} from '../erebus/request.mjs';
import {searchH,reuseH} from '../erebus/search.mjs';
import {pageH,cardH} from '../erebus/page.mjs';
import {FROST,FROST_MODEL} from '../frost/data.mjs';
import {FIRE,FIRE_MODEL,fireData} from '../starfire/data.mjs';
import {fireSettings,validateFire,fireTitle,describeFire,fireTags,focusSignal,blueprint,resolveSignal,fireRun} from '../starfire/solver.mjs';
import {sceneForTrio} from '../frost/potential.mjs';
import {frostPage} from '../frost/replay.mjs';
import {lostCases} from '../frost/evidence.mjs';
import {makeShowGate} from '../showcase/quick.mjs';
import {mobilePage} from '../guideplay/portable.mjs';
import {settingsFrost} from '../frost/checks.mjs';
import {firstFrost,frostTags,frostTitle,tierNotes} from '../frost/planner.mjs';
import {solveClassic,classicTags,classicTitle,classicNotes} from '../frost/classic.mjs';

export function overview(db,{ref}={}){
  const info=status(db,ref),rev=info.rev;
  const latest=findEntities(db,{kind:'event',ref:rev,limit:100}).items.filter(x=>x.hasStage)
    .map(x=>({...x,records:row(db,"SELECT count(*) AS n FROM stages WHERE rev=? AND group_id=?",rev,x.id).n}))
    .filter(x=>x.records).slice(0,4);
  const sample=examples();
  const adapted=findStages(db,{adapted:true,ref:rev,limit:100}).items.filter(x=>x.support==='approximate')
    .map(x=>{
      const q=sample.find(g=>g.stageId===x.id&&g.kind==='simulation')?.request;
      return {id:x.id,code:x.code,name:x.name,mode:x.mode,topic:x.topic,
        sample:q?{maxOperators:q.maxOperators,elite:q.elite,level:q.level}:undefined};
    });
  const counts=rows(db,'SELECT kind,change,count(*) AS n FROM changes WHERE rev=? GROUP BY kind,change',rev);
  const diff={};
  for(const c of counts)(diff[c.kind]??={})[c.change]=c.n;
  const guides=allGuides(),review=listGuides(db,{ref:rev,freshness:'review',limit:1}).total;
  const missing=listGuides(db,{ref:rev,freshness:'missing',limit:1}).total;
  return {...info,latest,adapted,modeledOperators:findEntities(db,{ref:rev,kind:'operator',modeled:true,limit:1}).total,
    specialModels:{'H7-4':FIRE_MODEL,'H6-2':FROST_MODEL,'H8-4':H8_MODEL,drop:specialModel,phalanx:specialModel},
    challenges:{starfire:'H7-4 深海三人，三地面，按画面信号开技',frost:'H6-2 开服三速射手同排忍宗，零模组手动支持按需回放，带模组三步可在线跟打并通过 export_replay 导出',drop:'落地技能专项，纯数值',phalanx:'阵法术师无A组，纯数值',maneuver:'常规多人部署、撤退换位与部分手动一技能',rescue:'H8-4 平民无伤，多次开技、撤退与换位',idle:'指定挂机',solo:'单人编队',single_core:'精二六星带低星',relay:'高台自忍，允许部分手动一技能和换人',device:'7-18 双人使用关卡装置'},
    guides:{total:guides.length,playable:guides.filter(canReplay).length,review,missing},
    previous:row(db,'SELECT previous FROM changes WHERE rev=? LIMIT 1',rev)?.previous??null,diff,
    policy:'仅按需检查国服社区数据。时间为数据源记录，不代表 B 服的实时开放状态。adapted 为内置模型，另可按关卡数据即时建模。用 plan_check 检查缺失机制。'};
}
function scope(db,args,parsed){
  let req=parsed??(args.text?parseRequest(args.text):{...args.request});
  ensure(!(args.text&&args.request),'请在 text 和 request 中选择一种输入');
  const stage=args.stage??req.stage;
  const s=oneStage(db,{stage,ref:args.ref,group:args.group,topic:args.topic,mode:args.mode,difficulty:args.difficulty,environment:args.environment});
  if(req.stage)ensure([s.id,s.code,s.name].some(x=>x.toLowerCase()===req.stage.toLowerCase()),'文本或 request 与所选关卡不一致');
  const engine=cap(s,mapSummary(db,s));
  if(!['compile','approximate'].includes(engine)){
    const detail=getStage(db,{stage:s.id,ref:s.rev});
    return {blocked:{state:'unsupported',stageId:s.id,code:s.code,topic:s.topic,name:s.name,rev:s.rev,
      support:cap(s),note:detail.verification,flags:detail.summary?.flags,terrains:detail.summary?.terrains,
      actions:['stage_detail','guide_list','guide_save'],solutions:[]}};
  }
  req.stage=s.code;
  const unsupported=note=>({blocked:{state:'unsupported',stageId:s.id,code:s.code,rev:s.rev,note,solutions:[]}});
  if(engine==='compile'||args.scene?.dynamic){
    let stage;
    try{stage=args.scene??compileStage(db,s);}
    catch(err){if(err instanceof TypeError||err instanceof ReferenceError)throw err;return unsupported(err.message)}
    if(stage.gaps.length&&!args.previewUnmodeled)return {...unsupported('未包含'+stage.gaps.slice(0,3).join('、')+'。用 plan_solve 可继续计算临时战术草稿。'),stage};
    if(!!req.core&&req.challenge!=='single_core'||req.devices||req.maxDevices||req.bench?.length||req.fireSignal||req.faction||req.groundOnly||
      ['rescue','frost','starfire','device','drop','phalanx'].includes(req.challenge))return unsupported('该作战无法使用选定的专用战术。');
    if(req.noModules)delete req.noModules;
    if(usingStyles(req)){
      const route=routeStyle(db,s,req);
      if(route.blocked)return route;
      if(route.special)return unsupported('本关不支持此专用战术。');
      req=route.q;
    }
    req.elite??=2;req.level??=90;
    return {s,req,data:dynamicRuntime(db,s,req,stage),gaps:stage.gaps};
  }
  if(s.id===FIRE){
    if(args.text&&/老干员|经典干员/.test(args.text))return unsupported('此专项用到乌尔比安，不能声称符合老干员限制。');
    const data=fireData(db,s.rev);
    try{return {s,req:fireSettings(data,req),data};}
    catch(e){if(e instanceof TypeError||e instanceof ReferenceError)throw e;return unsupported(e.message);}
  }
  if(req.challenge==='starfire'||req.groundOnly!=null||req.faction!=null||req.fireSignal)return unsupported('当前只在 H7-4 核验全地面深海猎人专项及其画面信号。');
  if(req.strict&&req.challenge==='device')return unsupported('严格摆完挂机不允许手动放置地雷。');
  if(s.id===FROST){
    const data=sceneForTrio(db,s.rev,req);
    try{return {s,req:settingsFrost(data,req),data};}
    catch(e){if(e instanceof TypeError||e instanceof ReferenceError)throw e;return unsupported(e.message);}
  }
  if(req.noModules!=null)return unsupported('无模组专项仅限 H6-2');
  if(req.challenge==='frost')return unsupported('开服三速射手专项仅限 H6-2');
  if(usingStyles(req)||engineFor(req)){
    const route=routeStyle(db,s,req);
    if(route.blocked)return route;
    req=route.q;
    if(route.special){
      if(args.text&&/老干员|经典干员/.test(args.text))return unsupported('专项名单含新干员，请明确指定干员。');
      return {s,req,data:route.special};
    }
  }
  if(s.id===H8){
    if(req.challenge&&!['rescue','maneuver'].includes(req.challenge)||req.strict||req.core||req.supportStars||req.devices||req.bench||req.maxDevices)
      return unsupported('当前 H8-4 专项需要手动开技，可指定无撤退、换位和再部署次数，目标为平民无伤。');
    if(args.text&&/(?:老干员|经典干员)/.test(args.text))return unsupported('H8-4 需要新干员，老干员限定尚未适配。');
    if((req.elite??2)!==2||(req.skillLevel??10)<7||req.trust===false||req.allowManualEquipped===false)
      return unsupported('本专项支持精二满信赖、技能 7 级至专三，含手动技能。');
    const data=dataH8(db,s.rev);
    return {s,req:settingsH(data,{...req,challenge:'rescue'}),data};
  }
  if(req.challenge==='rescue')return unsupported('平民救援仅适用于 H8-4。');
  if(args.plan?.some(a=>a.casts||a.retire||a.deployAfter))return unsupported('多次开技和血条锚点仅在 H8-4 实现。');
  const maneuver=req.requireMove||req.minRedeploys!=null||req.strict===false||req.prefer==='show'&&s.id!==PATRIOT_ID&&!req.strict&&!req.noRetreat;
  if(!req.challenge&&maneuver)req.challenge='maneuver';
  if(!['relay','maneuver'].includes(req.challenge)&&(req.minRedeploys>0||req.requireMove))return unsupported('该打法尚未接入换位搜索。');
  if(!['relay','maneuver'].includes(req.challenge)){delete req.noRetreat;delete req.maxRedeploys;delete req.minRedeploys;delete req.requireMove;}
  if(s.id===PATRIOT_ID){
    if(req.challenge&&!['idle','device'].includes(req.challenge))return {blocked:{state:'unsupported',stageId:s.id,code:s.code,rev:s.rev,
      note:'7-18 目前支持深海猎人挂机与关卡装置打法。其他挑战尚未适配。',solutions:[]}};
    ensure(req.strict!==false&&!req.core&&!req.supportStars,'7-18 暂不适配该挑战条件');
    ensure(!args.text||!/(?:老干员|经典干员)/.test(args.text),'7-18 专项包括乌尔比安，请明确限定实际可用名单');
    ensure((req.maxOperators??4)<=12&&(req.minOperators??1)>0&&(req.level??90)<=90&&(req.level??90)>0,'7-18 人数或等级越界');
    const data=fastPatriotData(db,s.rev);
    return {s,req:settings718(data,req),data};
  }
  if(req.challenge==='device'||req.devices||req.maxDevices)return {blocked:{state:'unsupported',stageId:s.id,code:s.code,rev:s.rev,note:'干扰地雷仅用于普通 7-18。',solutions:[]}};
  if(['relay','maneuver'].includes(req.challenge)&&['act56side_01','act47side_01'].includes(s.id))return {blocked:{state:'unsupported',stageId:s.id,code:s.code,
    rev:s.rev,note:'活动特殊地块和友方装置尚未接入换位与自忍判定。',solutions:[]}};
  return {s,req,data:stageRuntime(db,s,req)};
}
function exportHTML(html){
  const dir=personalFolder('generated',join(project,'results','generated'));
  mkdirSync(dir,{recursive:true});
  const filename=contentId(html).slice(0,24)+'.html';
  const path=join(dir,filename);
  if(!existsSync(path)||readFileSync(path,'utf8')!==html){
    const tmp=join(dir,'.'+randomUUID()+'.tmp');
    writeFileSync(tmp,html,{flag:'wx'});renameSync(tmp,path);
  }
  return {file:path,url:'/generated/'+filename};
}
export function exportReplay(db,args){
  const g=getRecord(args.id,args.revision);
  return {id:g.id,revision:g.revision,rev:g.rev,...exportHTML(recordViewer(db,g,args))};
}
const keyOf=p=>p.map(x=>[x.name,x.row,x.col,x.facing,x.earliest??0,x.retreatAt,x.skillAt].join('@')).join('|');
const complete=sol=>sol.eligible&&sol.allPassed&&sol.grid?.held===sol.grid?.total&&!lostCases(sol.sensitivity);
const warning='数学近似，尚未实战。检查是设定场景的结果，不能换算成通关概率。';
function packageSolution(db,s,req,sol,args,source){
  const boss=s.id===PATRIOT_ID;
  const reserves=sol.reserve?.map(u=>u.name).join('、');
  const challenge=({drop:'落地技能',phalanx:'无A组',maneuver:'撤退换位',rescue:'平民无伤',relay:'自忍',solo:'单人',single_core:'单核',device:'关卡装置'})[req.challenge];
  const spec=engineFor(req)?'按绑定的技能、站位与操作轴执行。仅数值推演，实际出怪或技能生效时刻可能不同。':boss?(req.devices?'部署后按装置表操作。'+req.devices.map(m=>m.at+' 秒 '+m.cell).join('、')+'。':'按步骤指定的技能和模组部署，不开手动技能，不放地雷。')+(reserves?'只编队不部署的干员为'+reserves+'。':'')+
    (complete(sol)?'':'部分模拟场景失败，先核对时序。'):req.challenge==='maneuver'?'按操作顺序执行。返场干员沿用首次练度，等冷却和费用满足后再次部署。':req.challenge==='relay'?'依次部署、开技和撤退。场上最多一人，全程不得受伤。按操作轴执行。':
    req.challenge==='single_core'?'一位精二六星核心，辅助最高 '+(req.supportStars??3)+' 星精一 55，携带一技能，不手动开启。':null;
  const notes=args.notes??(req.fieldKits&&!['relay','maneuver'].includes(req.challenge)?'按阵容页的技能和模组依次部署。无需手动开技或使用装置。':spec)??(complete(sol)?'按时间依次部署，携带一技能，不点技能或装置。':'模型存在失败场景。请先核对部署窗口、漏怪和倒下记录。');
  const title=args.title??(s.code+' · '+(usingStyles(req)&&req.styles?.length?req.styles.map(k=>styleNames[k]??k).join(' / '):challenge??(boss?sol.main.used+' 人 '+sol.plan.length+' 步':new Set(sol.plan.map(p=>p.name)).size+' 人'))+' · '+[...new Set(sol.plan.map(p=>p.name))].join(' / '));
  const rules=usingStyles(req)?rulesFor(req).ids.map(k=>styleNames[k]):[];
  const tags=[...new Set([modeNames[s.mode],challenge??'摆完挂机',...rules,complete(sol)?'模拟通过':'需复核'])];
  const rec=buildRecord(db,s,{request:req,title,source,notes,context:args.context,tags:args.tags??tags.slice(0,24)},args.scene?.dynamic?{...sol,model:DYNAMIC}:sol);
  const saved=args.save?storeRecord(rec,args.prior):null;
  return {title,notes,source,kind:rec.kind,robust:complete(sol),summary:rec.summary,steps:rec.steps,
    ...(args.includePlan?{plan:rec.plan,request:req,record:rec}:{}),
    ...(sol.main.showHeadline?{headline:sol.main.showHeadline}:{}),firstLeak:sol.main.firstLeak,failedGrid:sol.grid.cases.filter(x=>!x.ok).slice(0,3),
    saved:saved?{id:saved.id,revision:saved.revision,duplicate:!!saved.duplicate,url:canReplay(saved)?'/replay/'+saved.id+'/'+saved.revision:null}:null};
}
function runFire(db,s,request,d,args,manual){
  const q=manual?request:{...request,fireSignal:request.fireSignal??focusSignal};
  const base={stageId:s.id,code:s.code,name:s.name,model:d.model,rev:d.rev,total:96,rendered:false,request:q};
  let plan=manual?args.plan:null;
  if(!manual){
    const layout=blueprint();
    if(q.onlyCells?.length&&layout.some(o=>!q.onlyCells.includes(o.cell)))return {...base,state:'not_found',solutions:[],note:'限定格不包含当前快搜位置，请用 hunt 搜索其他组合。'};
    try{plan=resolveSignal(d,q,layout,q.fireSignal);}
    catch(e){if(e instanceof TypeError||e instanceof ReferenceError)throw e;return {...base,state:'unsupported',solutions:[],note:e.message};}
    if(!plan){
      const x=fireRun(d,q,layout,{signal:q.fireSignal});
      return {...base,state:'not_found',solutions:[],diagnosis:{leaks:x.leaks,first:x.leaked[0],casualties:x.casualties,kills:x.kills},
        note:'按指定条件复算没有零漏零倒下，未提高潜能。可使用 hunt 在专项范围内继续搜索。'};
    }
  }
  const sim=validateFire(d,q,plan),state=!sim.eligible?'failed':sim.allPassed?'candidate':'fragile';
  const info=packageSolution(db,s,q,sim,{...args,title:args.title??fireTitle,notes:args.notes??describeFire(q),
    tags:args.tags??[...fireTags,...(sim.allPassed?[]:['需复核'])]},'H7-4 · '+d.model+' · '+(q.fireSignal?'按画面指令':'指定时间'));
  const item={...info,plan,headline:sim.headline,request:q};
  const replay=args.exportReplay&&sim.eligible?exportHTML(mobilePage(db,{id:'fire-preview',revision:1,kind:'simulation',title:info.title,request:q,plan,steps:sim.main.steps,rev:d.rev,stageId:s.id,model:d.model,summary:info.summary},null,{fresh:true})):null;
  return {...base,state,...(replay?{replay,rendered:true}:{}),warning:warning+' 归溟幽灵鲨触发替身即判失格。计算按指定潜能和模组，画面信号以当前技力和敌方走位为准。',
    ...(manual?{...item,checks:sim.checks}:{solutions:[item],search:{screened:1,checked:1,screenPass:1,stressRuns:sim.checks.length+sim.grid.total,rendered:0}})};
}
function runTrio(db,s,req,d,args,manual=false){
  const {results,search}=(d.noModules?solveClassic:firstFrost)(d,req,{...args,manual:manual?args.plan:null});
  const solutions=results.map(result=>{
    const info=packageSolution(db,s,req,result,{...args,title:args.title??(d.noModules?classicTitle:frostTitle),notes:args.notes??(d.noModules?classicNotes(d):tierNotes(d)+(lostCases(result.sensitivity)?' 同一配置的追加测试曾漏怪。请留意第 3 行右侧出口。':'')),
      tags:args.tags??[...(d.noModules?classicTags:frostTags),...(complete(result)?[]:['需复核'])]},manual?'同排三速射手指定轴复算':'同排三速射手 · '+d.model);
    return {...info,headline:result.headline,request:req,plan:result.plan,...(manual?{checks:result.checks}:{})};
  });
  const state=!solutions.length?'not_found':!solutions[0].summary.eligible?'failed':solutions[0].robust?'candidate':'fragile';
  const replay=args.exportReplay&&d.noModules&&solutions[0]?.summary.eligible?
    exportHTML(frostPage(d,{...solutions[0],rev:s.rev,model:d.model})):null;
  return {stageId:s.id,code:s.code,name:s.name,rev:s.rev,model:d.model,state,request:req,total:36,rendered:!!replay,...(replay?{replay}:{}),
    warning:warning+(d.noModules?' 三人不带模组，蓝毒二技能手动释放。详见 summary.actions。':' 选定后用 export_replay 生成带模组的手机回放。')+
      (solutions.length?'':'本轮未找到满足约束的结果。'),...(manual?solutions[0]:{solutions,search})};
}
function runCategory(db,s,req,g,args,manual){
  const {results,search}=runSpecial(g,args,manual);
  const solutions=results.map(result=>{
    const pack=packageSolution(db,s,req,result,args,'流派约束搜索 · '+specialModel);
    return {...pack,request:req,plan:result.plan,...(manual?{checks:result.checks,diagnostic:result.main.fail}:{})};
  });
  const state=!solutions.length?'not_found':!solutions[0].summary.eligible?'failed':solutions[0].robust?'candidate':'fragile';
  return {stageId:s.id,code:s.code,name:s.name,rev:s.rev,model:specialModel,state,request:req,total:g.c.total,rendered:false,
    warning:!solutions.length?'已测试组合中没有找到满足限制的解。':warning+' 该专项仅输出数值操作轴，未生成回放。',
    ...(manual?solutions[0]:{solutions,search})};
}
function runRescue(db,s,req,data,args,{manual=false,stored=[],fast=true,n=1}={}){
  let batch;
  if(manual)batch={results:[{result:validateH(data,req,planH(args.plan),{n:32})}]};
  else{
    if(fast&&!args.includePlan&&stored.length&&!usingStyles(req))batch=reuseH(data,req,stored,n,args.gate);
    if(!batch||batch.results.length<n){
      batch=searchH(data,req,{budget:args.budget??(fast?18:180),finalists:args.finalists??(fast?Math.max(n,2):Math.max(n,6)),solutions:n,fast,gate:args.gate});
      batch.search.libraryAttempts=stored.length;
    }
  }
  const cards=[];
  const solutions=batch.results.map(({g,result:r,family},idx)=>{
    const source=g?'已复算基准，沿用同版本压力检查 · '+g.id+' v'+g.revision:
      (manual?'指定操作轴复算':'换位与开技搜索')+' · '+data.model;
    const custom=['title','notes','tags','context'].some(k=>args[k]!=null)||args.prior;
    const defaults={title:g?.title??('H8-4 · '+r.main.used+' 人 · '+r.main.movements+' 次换位'),
      notes:g?.notes??'按操作表执行。第一、二次火雨均以黑蛇血条归零作为计时起点。只计平民无伤、无人倒下、零漏怪。'};
    const item=g&&!custom?{title:g.title,notes:g.notes,source,kind:g.kind,robust:r.allPassed,summary:g.summary,
      steps:g.steps,firstLeak:null,failedGrid:[],saved:args.save?{id:g.id,revision:g.revision,duplicate:true,url:'/replay/'+g.id+'/'+g.revision}:null}:
      packageSolution(db,s,req,r,{...defaults,...args},source);
    const origin=g?{id:g.id,revision:g.revision}:undefined;
    if(r.eligible&&args.exportReplay)cards.push(cardH({id:g?.id??'plan-'+(idx+1),...item,request:req,plan:r.plan},r));
    return {...item,...(r.main.showHeadline?{headline:r.main.showHeadline}:{}),origin,family,request:req,plan:r.plan,...(manual?{checks:r.checks}:{})};
  });
  const state=!solutions.length?'not_found':!solutions[0].summary.eligible?'failed':solutions[0].robust?'candidate':'fragile';
  const response={stageId:s.id,code:s.code,name:s.name,topic:s.topic,model:data.model,rev:data.rev,state,request:req,
    operatorPool:Object.values(data.pool).map(o=>o.name),total:39,civilians:12,
    warning:state==='not_found'?'当前站位、换位和技能窗口内未找到解，不代表无解。':
      warning+' 关卡共 51 个目标。39 敌人、12 平民分开计数。触发能量聚合体的路线不予通过，结束时间延伸至平民撤离。',
    ...(manual?solutions[0]:{solutions,search:batch.search})};
  if(cards.length)response.replay=exportHTML(pageH(data,cards));
  return response;
}
function runPatriot(db,s,req,data,args,manual){
  const batch=manual?null:search718(data,req,args);
  const out=manual?[{plan:args.plan,request:req,result:validate718(data,req,args.plan)}]:batch.results;
  const cards=[];
  const solutions=out.map(({plan,request,result,recipe},i)=>{
    const source=(manual?'手工布局复算':recipe?'布局复算 '+recipe:'关卡路线搜索')+' · '+data.model;
    const r=packageSolution(db,s,request,result,args,source);
    if(result.eligible&&args.exportReplay)cards.push(card718(data,{...r,request,plan,variant:'方案 '+(i+1)+' · '+result.main.used+' 人'},result));
    return {...r,request,bench:result.reserve,...(manual?{checks:result.checks}:{})};
  });
  const state=!solutions.length?'not_found':!solutions[0].summary.eligible?'failed':solutions[0].robust?'candidate':'fragile';
  const response={stageId:s.id,code:s.code,name:s.name,model:data.model,rev:data.rev,state,request:req,
    operatorPool:Object.keys(data.pool),total:45,warning:state==='not_found'?'本次在深海猎人专项搜索范围内未找到解，不代表无解。':warning,
    ...(manual?solutions[0]:{solutions,search:batch.search})};
  if(cards.length)response.replay=exportHTML(page718(data,cards));
  return response;
}
function fromLibrary(db,s,data,req,args,stored,n){
  const {picked,ctx,pool,attempts}=reuse(s,data,req,stored,n,args.gate);
  if(picked.length<n)return null;
  const boss=s.id===PATRIOT_ID;
  const solutions=picked.map(({g,request,result})=>{
    const source='已复算基准，沿用同版本压力检查 · '+g.id+' v'+g.revision;
    const custom=['title','notes','tags','context'].some(k=>args[k]!=null);
    const sol=custom?packageSolution(db,s,request,result,args,source):{
      title:g.title,notes:g.notes,source,kind:g.kind,robust:true,summary:g.summary,steps:g.steps,
      firstLeak:null,failedGrid:[],saved:args.save?{id:g.id,revision:g.revision,duplicate:true,url:'/replay/'+g.id+'/'+g.revision}:null};
    const sensitivity=boss?publication(data,g)?.sensitivity:null;
    return {...sol,...(result.main.showHeadline?{headline:result.main.showHeadline}:{}),request,origin:{id:g.id,revision:g.revision},...(boss?{bench:result.reserve}:{}),
      ...(sensitivity?{archivedSensitivity:sensitivity}:{})};
  });
  const search={effort:'fast',cacheHit:true,screened:0,checked:attempts,libraryAttempts:stored.length,
    stressRuns:0,reusedTests:picked.reduce((v,x)=>v+x.result.checkCount+x.result.grid.total,0)};
  const output={state:'candidate',stageId:s.id,code:s.code,name:s.name,topic:s.topic,rev:s.rev,model:boss?data.model:model,
    total:solutions[0].summary.total,request:req,search,solutions,warning,
    ...(boss?{operatorPool:Object.keys(data.pool)}:{counts:ctx.counts,availableCount:pool.ops.length,unmodeled:pool.excluded})};
  if(args.exportReplay){
    const cards=picked.map(({g,request,result},i)=>{
      const item={...g,title:solutions[i].title,notes:solutions[i].notes,request};
      return boss?card718(data,item,result):{title:item.title,description:item.notes,request,solution:result};
    });
    output.replay=exportHTML(boss?page718(data,cards):viewer(data,ctx.s,cards,{request:req}));
  }
  return output;
}
export function compute(db,args){
  const start=performance.now();
  const fast=args.effort==='fast'||(args.effort!=='deep'&&args.budget==null&&args.finalists==null);
  const parsed=args.text?parseRequest(args.text):{...args.request};
  const show=parsed.prefer==='show'||parsed.objective==='show';
  if(parsed.objective==='show'){parsed.prefer='show';delete parsed.objective;}
  const context=scope(db,args,parsed);
  const {blocked,s,req,data}=context;
  if(blocked)return blocked;
  const selection=show&&s.id!==FROST&&s.id!==FIRE?makeShowGate(s,req,data):null;
  const raw=computeInternal(db,selection?{...args,gate:selection.gate}:args,fast,context);
  const result=selection?selection.finish(raw):raw;
  if(result.search)result.search={effort:fast?'fast':'deep',cacheHit:false,...result.search,elapsedMs:Math.round(performance.now()-start)};
  return result;
}
function computeInternal(db,args,fast,{s,req,data}){
  if(s.id===FIRE)return runFire(db,s,req,data,args,false);
  if(s.id===FROST&&!data?.stages?.[0]?.dynamic)return runTrio(db,s,req,data,args);
  if(engineFor(req))return runCategory(db,s,req,data,args,false);
  const n=args.solutions??1;
  const stored=args.useLibrary===false||data?.stages?.[0]?.dynamic?[]:skipFailed(allGuides().filter(g=>g.stageId===s.id&&g.kind==='simulation'&&
    (g.request?.challenge??'idle')===(req.challenge??'idle')),personal('trials'),s.rev);
  if(s.id===H8)return runRescue(db,s,req,data,args,{stored,fast,n});
  if(fast&&!args.includePlan&&stored.length&&!usingStyles(req)){
    const hit=fromLibrary(db,s,data,req,args,stored,n);
    if(hit)return hit;
  }
  if(s.id===PATRIOT_ID)return runPatriot(db,s,req,data,{...args,solutions:n,
    budget:args.budget??(fast?48:360),finalists:args.finalists??(fast?Math.max(2,n):7),fast},false);
  const relay=['maneuver','relay'].includes(req.challenge);
  const res=solve(data,req,{budget:args.budget??(fast?relay?180:120:1000),finalists:args.finalists??(fast?Math.max(relay?6:3,n):18),solutions:n,useLanes:args.useLanes,gate:args.gate,seeds:stored.map(g=>g.plan)});
  const seen=new Set(),candidates=[];
  function add(x,source){
    const k=keyOf(x.plan);
    if(!x.eligible||seen.has(k)||args.gate&&!args.gate(x.main,x.plan))return;
    seen.add(k);
    x.grid=stress(data,req,x.plan);
    candidates.push({x,source});
  }
  for(const x of res.solutions){
    const g=stored.find(v=>keyOf(v.plan)===keyOf(x.plan));
    add(x,g?'存档复算 · '+g.id+' v'+g.revision:'约束搜索 · '+model);
  }
  let attempted=0;
  if(args.useLibrary!==false&&!(fast&&candidates.some(a=>complete(a.x)))){
    for(const g of stored){
      if(attempted>=16)break;
      attempted++;
      if(seen.has(keyOf(g.plan)))continue;
      let x;
      // Stored layouts are just starting points. Re-run every current constraint and scenario.
      try{x=replay(data,req,g.plan,!!args.gate);}catch{continue;}
      add(x,'存档复算 · '+g.id+' v'+g.revision);
    }
  }
  const ranked=candidates.sort((a,b)=>compareSolutions(a.x,b.x,res.request));
  const viable=ranked.some(a=>complete(a.x))?ranked.filter(a=>complete(a.x)):ranked;
  const chosen=viable.slice(0,n);
  const compiled=data.stages[0].dynamic;
  const solutions=chosen.map(({x,source})=>packageSolution(db,s,res.request,x,args,compiled?'关卡数据搜索 · '+DYNAMIC:source));
  if(compiled&&args.useLanes)for(const [i,{x}] of chosen.entries())solutions[i].gridChecks=x.grid.cases.map(c=>({ok:c.ok,off:!!c.settings.skipSkills}));
  const output={state:!chosen.length?'not_found':complete(chosen[0].x)?'candidate':'fragile',stageId:s.id,topic:s.topic,...res.stage,
    rev:s.rev,model:compiled?DYNAMIC:model,request:res.request,search:{...res.search,libraryAttempts:attempted,candidates:ranked.length},
    availableCount:res.available.length,unmodeled:res.skipped,solutions,
    warning:chosen.length?warning:'在本次预算内未找到满足约束的解，不能据此断言无解。'};
  if(args.exportReplay&&chosen.length){
    const cards=chosen.map(({x},i)=>({title:solutions[i].title,description:solutions[i].notes,request:res.request,solution:x}));
    output.replay=exportHTML(viewer(data,data.stages[0],cards,{request:res.request,search:res.search}));
  }
  return output;
}
export function evaluate(db,args){
  const {blocked,s,req,data}=scope(db,args);
  if(blocked)return blocked;
  if(s.id===FIRE)return runFire(db,s,req,data,args,true);
  if(s.id===FROST)return runTrio(db,s,req,data,args,true);
  if(engineFor(req))return runCategory(db,s,req,data,args,true);
  if(s.id===H8)return runRescue(db,s,req,data,args,{manual:true});
  if(s.id===PATRIOT_ID)return runPatriot(db,s,req,data,args,true);
  if(!['maneuver','relay'].includes(req.challenge))ensure(!args.plan.some(a=>a.retreatAt!=null||a.skillAt!=null),'手动操作需选择支持的挑战');
  const plan=args.plan.map(({name,cell,facing,earliest,skillId,retreatAt,skillAt})=>{
    const {col,screenRow}=decodeCell(cell);
    return {name,col,row:data.stages[0].grid.length-1-screenRow,facing,...(earliest!=null?{earliest}:{}),...(skillId?{skillId}:{}),
      ...(retreatAt!=null?{retreatAt}:{}),...(skillAt!=null?{skillAt}:{})};
  });
  const x=replay(data,req,plan);
  x.grid=stress(data,req,plan);
  const report=packageSolution(db,s,req,x,args,'指定布局复算 · '+model);
  const out={state:!x.eligible?'failed':complete(x)?'candidate':'fragile',stageId:s.id,rev:s.rev,model,request:req,
    ...report,checks:x.checks,warning};
  if(args.exportReplay&&x.eligible)out.replay=exportHTML(viewer(data,data.stages[0],[{title:report.title,description:report.notes,request:req,solution:x}],{request:req}));
  return out;
}
export function batch(db,args){
  const rev=version(db,args.ref),targets=args.stages;
  ensure(!args.request?.stage,'批量计算请在 stages 里填关卡，request 仅放共用限制');
  ensure((!!targets)!==(!!args.group),'请指定 stages 或 group 其中一项');
  let selected,offset=args.offset??0,total;
  if(targets){
    ensure(targets.length>0&&new Set(targets).size===targets.length,'关卡列表不能重复或为空');
    total=targets.length;
    selected=targets.slice(offset,offset+(args.limit??12));
  }else{
    const list=findStages(db,{ref:rev,group:args.group,kind:'battle',difficulty:args.difficulty??'NORMAL',
      environment:args.environment,offset,limit:args.limit??12});
    total=list.total;selected=list.items.map(x=>x.id);
  }
  const counts={},items=[];
  for(const stage of selected){
    try{
      const args1={stage,ref:rev,difficulty:args.difficulty,environment:args.environment,request:args.request??{},
        effort:args.effort,budget:args.budget,finalists:args.finalists,solutions:1,useLibrary:args.useLibrary,
        save:args.save,exportReplay:args.exportReplay,tags:args.tags};
      const t=compute(db,args1);
      const sol=t.solutions[0];
      const item={stageId:t.stageId,code:t.code,name:t.name,state:t.state,flags:t.flags,
        note:t.note??t.warning,terrains:t.terrains,search:t.search,replay:t.replay};
      if(sol)Object.assign(item,{summary:sol.summary,headline:sol.headline,saved:sol.saved,source:sol.source,steps:sol.steps.map(
        p=>({name:p.name,at:p.at,cell:p.cell,facing:p.facing,elite:p.elite,level:p.level,skill:p.skillName,skillLevel:p.skillLevel,
          ...(p.module?{module:p.module,gear:p.gear,potential:p.potential,trust:p.trust}:{})}))});
      items.push(item);
    }catch(e){
      items.push({stage,state:'error',message:e.message,candidates:e.candidates});
    }
  }
  for(const x of items)counts[x.state]=(counts[x.state]??0)+1;
  return {rev,total,offset,counts,items,next:offset+selected.length<total?offset+selected.length:null,
    note:'每关独立按相同约束计算。candidate 通过本轮全部检查，fragile 表示有失败场景，unsupported 需要补规则，not_found 只表示本轮未找到。'};
}
export function reviewBatch(db,args){
  const ref=version(db,args.ref);
  const guideSet=listGuides(db,{ref,history:false,needsReview:!args.all,stage:args.stage,limit:args.limit??12,offset:args.offset??0});
  ensure(!(args.save&&args.offset),'写入后列表会变化。请从第一页开始复核。');
  const items=[];
  for(const c of guideSet.items){
    const out={id:c.id,revision:c.revision,stageId:c.stageId,code:c.stage,freshness:c.freshness};
    if(c.kind==='guide'||c.freshness.state==='missing'){
      items.push({...out,state:'manual_review'});continue;
    }
    try{
      const z=verifyRecord(db,getRecord(c.id,c.revision),{ref,save:!!args.save});
      items.push({...out,state:!z.actual.eligible?'failed':z.actual.checks[0]===z.actual.checks[1]&&z.actual.grid[0]===z.actual.grid[1]&&(!z.actual.sensitivity||z.actual.sensitivity.held===z.actual.sensitivity.total)?'candidate':'fragile',
        saved:z.saved,previous:z.previous,actual:z.actual});
    }catch(e){items.push({...out,state:'error',message:e.message});}
  }
  return {ref,matchedBefore:guideSet.total,offset:guideSet.offset,items,remaining:listGuides(db,{ref,needsReview:true,limit:1,stage:args.stage}).total};
}
