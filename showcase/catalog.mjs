// The same audit drives discovery and the one-result recommendation.
// Titles, notes, personal tags and the number of actions cannot certify a run.
import {version,reader,project} from '../catalog/db.mjs';
import {ensure,contentId} from '../catalog/source.mjs';
import {allGuides,personal,viewRecord} from '../library/archive.mjs';
import {validStamp} from '../library/fast.mjs';
import {inspectStyles} from '../styles/api.mjs';
import {classifyTeam,classLabel,countLabel} from './headline.js';
import {topicPolicy} from './entry.mjs';
import {targetIndex,stageSketch} from './targets.mjs';
import {libraryState} from './collection.mjs';
import {FIRE} from '../starfire/data.mjs';
import {H8} from '../erebus/data.mjs';
import {FROST} from '../frost/data.mjs';
import {PATRIOT_ID} from '../patriot/data.mjs';
import {join} from 'node:path';
import {readFileSync,existsSync,mkdirSync,writeFileSync,renameSync} from 'node:fs';
import {randomUUID} from 'node:crypto';

const subjects={
  'example-h74-hunters':{title:'深海三人全地面，夹击爱国者',detail:'三人全在地面，投枪找不到高台目标。让爱国者走进两人之间，只手动开两次技能。',moment:'第一条血 · 夹击',at:238.57},
  'example-h62-classic':{title:'开服三狙，零模组同排忍宗',detail:'只用第四行，绕过四名投掷手。两扇蓝门前的组长在一秒内先后倒下。',moment:'两门同时告急',at:220},
  'example-h62-marksmen':{title:'开服三狙，三步同排挂机',detail:'能天使晚落地两费，让第五轮过载赶上下路回头的组长。',moment:'第五轮过载',at:232},
  'example-h84-duet':{title:'双换位守两轮火雨',detail:'塔露拉与斩业星熊换线，12 名平民撤离。保留作机制研究，五人混编未过少人筛选。',moment:'第二轮火雨',at:317.67},
  'example-718-device':{title:'爱国者之死 · 双人四枚地雷',detail:'一潜，干员技能不手动开。还有四枚地雷要摆，适合对照两阶段伤害。',moment:'行军姿态结束',at:119},
  'example-718-duo':{title:'高潜双人 · 两步守爱国者',detail:'两人部署后无须额外输入。数值有失败场景，留作纯挂机对照。',moment:'近身四连击'},
};
const sourceFiles=['catalog/compile.mjs','catalog/enemy.mjs','catalog/runtime.mjs','crew/stats.mjs','src/stage.js','styles/api.mjs','styles/rules.js','styles/parse.mjs','battle-sim.js','src/roster.js','erebus/core.js','frost/checks.mjs',
  'frost/engine.mjs','frost/data.mjs','frost/potential.mjs','erebus/data.mjs','patriot/data.mjs','starfire/data.mjs','starfire/solver.mjs','patriot/engine.js','styles/special.mjs','showcase/catalog.mjs','showcase/headline.js','showcase/targets.mjs','research/precedents.json'];
const code=contentId(sourceFiles.map(p=>readFileSync(join(project,p),'utf8').replaceAll('\r\n','\n')));
function cacheAudit(db,g){
  const stamp=contentId([g.rev,g.digest,code]);
  const root=join(project,'.cache','style-audits'),file=join(root,stamp+'.json');
  if(existsSync(file))try{
    const {data,hash}=JSON.parse(readFileSync(file,'utf8'));
    if(hash===contentId([stamp,data]))return data;
  }catch{}
  const raw=inspectStyles(db,g,{});
  const data=JSON.parse(JSON.stringify({state:raw.state,complete:raw.complete,cleared:raw.cleared,matched:raw.matched,
    facts:raw.facts,stints:raw.stints?.map(({name,job,stars,cell,basics})=>({name,job,stars,cell,basics})),
    controls:raw.controls,unknown:raw.unknown,firstDamage:raw.firstDamage}));
  try{
    mkdirSync(root,{recursive:true});const temp=file+'.'+randomUUID()+'.tmp';
    writeFileSync(temp,JSON.stringify({data,hash:contentId([stamp,data])}));renameSync(temp,file);
  }catch{/* Read-only portable copies can skip the cache. */}
  return data;
}
export const stampGuide=g=>g.id+'@'+g.revision;
const unique=a=>[...new Set(a.filter(Boolean))];
export function qualityFor(g,target,report,team,bench,mapping,fewMax){
  const pass=!!report?.cleared&&report.complete===true&&g.summary?.eligible&&g.summary.perfect;
  const policy=topicPolicy(g.stageId,fewMax);
  const h=classifyTeam({stage:g.stage,team,bench,audit:report,complete:pass,fewMax:policy.fewMax,singleCore:g.request.challenge==='single_core'});
  const topics=h.topics??[],has=id=>topics.some(t=>t.id===id);
  const facts=report.facts??{},m=g.summary??{},ops=report.controls?.counts;
  const noRng=report.matched?.includes('不靠随机')===true;
  const teamAll=[...team,...bench],operators=unique(teamAll.map(o=>o.name)),n=operators.length;
  const deployment=g.steps.filter(t=>['deploy','redeploy'].includes(t.action??'deploy'));
  const plain=pass&&(g.request.fieldKits||g.stageId===FROST&&g.request.noModules===true&&deployment.length===3)&&deployment.length>0&&deployment.every(t=>t.gear==='none'&&!t.module);
  const cells=deployment.map(t=>t.cell);
  const low=pass&&cells.length>0&&cells.every(t=>mapping?.grid[Number(t.slice(1))-1]?.[t.charCodeAt(0)-65]==='m');
  const abyssal=pass&&teamAll.length>0&&teamAll.every(o=>o.faction==='abyssal');
  const sameRow=pass&&n>=2&&cells.length>=2&&new Set(cells.map(c=>c.slice(1))).size===1;
  if(plain)topics.push({id:'no_modules',label:'零模组'});
  if(abyssal)topics.push({id:'abyssal',label:'深海猎人'});
  if(low)topics.push({id:'ground',label:'全地面'});
  const strong=pass&&(has('solo')||has('few')||has('relay')||has('island_ninja')||has('one_slot')||has('ninja')||has('profession')||
    has('low_stars')||has('skills_only')||has('no_basics')||has('no_a_team')||has('one_second')||has('one_hit')||has('single_core'));
  const suitable=pass&&(!target?.comparison||n<=target.comparison||topics.some(t=>['profession','ninja','one_slot','low_stars','single_core','no_a_team','skills_only','no_basics'].includes(t.id)));
  const reason=m.provisional?'未计入全部关键机制，限个人草稿':!pass?'没有可核实的完整通关记录':!target?.eligible?'普通关保留作回归样例':
    !suitable?'同图已有 '+target.comparison+' 人公开先例，当前挑战没有独立突破':!strong?'缺少整局挑战，局部操作只留作研究':
    !noRng?'模型尚未排除随机依赖':g.playtest==='failed'?'此版已有失败反馈':g.playtest==='inconclusive'?'实战反馈待确认':
    g.stale?'关卡或规则版本待复核':null;
  const hasTheme=strong&&suitable;
  const own=g.revision===1&&g.id.startsWith('example-')?subjects[g.id]:null;
  const kinds=unique([m.provisional?'战术草稿':null,target?.eligible?target.type:null,target?.hard?'高难':null,target?.boss?'首领战':null,target?.title,n&&countLabel(n),
    has('few')||has('solo')?'少人':null,...topics.map(t=>t.label),...report.matched??[],
    ...(h.classes?.length===1&&n===1?['全'+classLabel[h.classes[0]]]:[]),
    has('profession')?'单职业':null,has('low_stars')?'低星队':null,plain?'零模组':null,
    sameRow?'同排':null,abyssal?'深海猎人':null,low?'全地面':null,
    ops?.manual>0?'手动开技':null,ops?.retreats?'撤退':null,ops?.redeployments?'再部署':null,
    ops?.devices?'关卡装置':null,bench.length?'带后备':null,pass&&!bench.length?'无后备':null,
    g.stageId===H8&&pass&&m.civHit===0&&m.evacuated===12?'平民无伤':null,
    pass&&m.actions?.some(z=>z.action==='redeploy'&&z.from&&z.from!==z.cell)?'换位':null,
    pass&&report.stints?.some(u=>u.name==='逻各斯')&&report.stints.filter(u=>u.name==='逻各斯').every(u=>u.basics===0)?'逻各斯个人零普攻':null]);
  const automated=report.controls?.idle;
  const risk=!!(g.tags?.includes('需复核')||m.checks&&m.checks[0]!==m.checks[1]||m.grid&&m.grid[0]!==m.grid[1]||
    m.sensitivity&&m.sensitivity.held!==m.sensitivity.total||g.context?.holdout?.passed<g.context?.holdout?.total);
  const extra=m.sensitivity?{held:m.sensitivity.held,total:m.sensitivity.total}:g.stageId===FIRE&&g.id==='example-h74-hunters'?
    {held:g.context.holdout.passed,total:g.context.holdout.total}:null;
  const evidence={checks:m.checks,grid:m.grid,extra,actions:facts.actions??g.steps.length,matched:report.matched??[],
    peak:facts.peak??null,damageEvents:facts.hitsTaken??null,noRng,noRngMeasured:pass,counts:ops,basics:facts.normalStarts,
    mitigations:facts.mitigations,manual:ops?.manual??null,firstDamage:report.firstDamage??null};
  const specific=g.context?.workflow===1?g.title:own?.title??(h.ok?h.title.replace(g.stage+' · ',''):g.title);
  // Compare independent restrictions within one category. A single
  // operator receives no additional bonus for trivially using one slot.
  const restriction=n<=1?4:Math.max(has('island_ninja')?4:0,has('relay')?3:0,has('ninja')?2:0,has('one_slot')?1:0)+
    Number(has('profession')||abyssal)+Number(plain)+Number(has('no_basics')||has('skills_only'))+Number(has('low_stars'));
  return {headline:{...h,ok:hasTheme,title:hasTheme?(g.stageId===FROST&&own||g.stageId===FIRE&&own?g.title:specific.startsWith(g.stage+' ')?specific:g.stage+' · '+specific):null,reason:hasTheme?null:reason},title:specific,operators,n,kinds,
    canFeature:!reason,reason,restriction,manual:ops?.manual??0,automated,needsReview:risk||g.stale,evidence,
    text:own?.detail??'',moment:own?.moment,at:own?.at,policies:policy};
}
export function assessLibrary(db,args={}){
  const ref=version(db,args.ref),index=targetIndex(db,ref);
  const saved=libraryState(),all=allGuides({history:['saved','hidden'].includes(args.scope)}),trials=personal('trials'),people=new Map(),maps=new Map(),errors=[],items=[];
  for(const g of all){
    const target=index.get(g.stageId);
    if(args.stage&&![g.stageId,g.stage].some(k=>k.toLowerCase()===args.stage.toLowerCase()))continue;
    if(g.summary?.provisional&&!['mine','saved','hidden'].includes(args.scope)&&!args.stage)continue;
    if(!args.stage&&!target?.eligible&&!['all','saved','mine','hidden'].includes(args.scope)&&!(args.scope==='priority'&&g.context?.workflow===1))continue;
    const shelf=saved.get(stampGuide(g));
    if(args.scope==='hidden'&&!shelf?.hidden||shelf?.hidden&&args.scope!=='saved'&&args.scope!=='hidden'&&args.scope!=null)continue;
    const info=viewRecord(db,g,{ref},trials),stale=['review','missing'].includes(info.freshness.state);
    if(shelf&&shelf.guideDigest!==g.digest){errors.push({id:g.id,reason:'收藏对应的内容摘要变化'});continue;}
    if(args.scope==='saved'&&!shelf?.saved||args.scope==='mine'&&g.id.startsWith('example-')&&g.revision===1)continue;
    const common={id:g.id,revision:g.revision,stageId:g.stageId,stage:g.stage,name:g.name,ref:g.rev,target,playtest:info.playtest,
      stamp:g.saved,kind:g.kind,personal:g.context?.basis==='personal',usesEstimates:!!g.context?.assumption,skillGrid:g.context?.skillGrid,controlOnly:!!g.summary?.failed?.length&&g.summary.failed.every(t=>['关闭所有技能收益','无技能组合压力'].includes(t)),provisional:!!g.summary?.provisional,title:g.title,operators:info.operators,freshness:info.freshness,needsReview:stale,stale,canReplay:info.canReplay,canFollow:false,
      shelf:{saved:!!shelf?.saved,hidden:!!shelf?.hidden,index:shelf?.index??0,labels:shelf?.labels??[]},
      example:g.id.startsWith('example-')&&g.revision===1};
    if(!validStamp(g)||g.kind!=='simulation'||!g.plan?.length||!info.hasSource){
      items.push({...common,kinds:[target?.title].filter(Boolean),original:g.tags,reason:'只有手记或缺少可复算的操作轴',canFeature:false});continue;
    }
    try{
      if(!people.has(g.rev))people.set(g.rev,reader(db,g.rev).table('character_table'));
      const table=people.get(g.rev),join=o=>{
        const unit=table[o.operatorId??o.id];
        ensure(unit&&unit.name===o.name,'未找到原版干员形态');
        return {name:o.name,job:unit.profession,stars:+unit.rarity.slice(-1),faction:unit.groupId};
      };
      const mid=g.rev+'|'+g.stageId;
      if(!maps.has(mid))maps.set(mid,stageSketch(db,g.stageId,g.rev));
      const diagram=maps.get(mid),report=cacheAudit(db,g);
      const grades=qualityFor({...g,stale,playtest:info.playtest},target,report,g.steps.map(join),(g.summary.reserve??[]).map(join),diagram,args.fewMax);
      const actions=g.summary.actions??g.steps;
      const placements=g.steps.map(({name,cell,facing,at})=>({name,cell,facing,at}));
      items.push({...common,...grades,diagram,placements,canFollow:report.cleared===true&&(!g.summary.headless||[FIRE,FROST,H8,PATRIOT_ID].includes(g.stageId)),
        duration:g.summary.time,finish:report.controls?.lastInput,total:g.summary.total,
        lineup:unique(g.steps.map(o=>o.name)).map(n=>{const a=g.steps.find(v=>v.name===n);return {name:n,operatorId:a.operatorId,potential:a.potential,skill:a.skill??1,skillLevel:a.skillLevel,level:a.level,gear:a.gear};}),
        bench:(g.summary.reserve??[]).map(o=>o.name),
        sequence:contentId([g.stageId,actions.map(a=>[a.name,a.action,a.cell,a.facing,a.at]),g.summary.devices?.map(t=>[t.cell,t.at])]).slice(0,18)});
    }catch(e){
      errors.push({id:g.id,reason:e.message});
      items.push({...common,kinds:[],canFeature:false,reason:'复核未完成'});
    }
  }
  return {items,ref,errors};
}
export const compareCards=(a,b)=>(b.target?.score??0)-(a.target?.score??0)||Number(b.canFeature)-Number(a.canFeature)||
  Number(b.playtest==='passed')-Number(a.playtest==='passed')||(a.n??100)-(b.n??100)||(b.restriction??0)-(a.restriction??0)||
  Number(a.needsReview)-Number(b.needsReview)||(a.evidence?.actions??999)-(b.evidence?.actions??999)||Number(b.example)-Number(a.example)||a.id.localeCompare(b.id);
export function leaders(cards){
  const best=[],seen=new Set(),duplicates=new Set();
  for(const c of cards.filter(c=>c.canFeature&&!c.shelf.hidden).sort(compareCards)){
    const family=c.stageId+'|'+c.operators.slice().sort().join('/')+'|'+c.kinds.filter(t=>['忍宗','自忍','单核','全队零普攻','全狙击','深海猎人'].includes(t)).sort().join('/');
    if(seen.has(family)||duplicates.has(c.sequence))continue;
    seen.add(family);duplicates.add(c.sequence);best.push(c);
  }
  return best;
}
export function gallery(db,args={}){
  const {items,ref,errors}=assessLibrary(db,args);
  const all=items.filter(c=>!c.shelf.hidden||args.scope==='hidden'||args.scope==='saved').filter(c=>{
    const corpus=[c.stage,c.name,c.title,c.target?.topic,...c.target?.bosses??[],...c.kinds,...c.operators,...c.shelf.labels,...c.original??[]].join(' ').toLowerCase();
    return (!args.query||args.query.toLowerCase().trim().split(/\s+/).every(t=>corpus.includes(t)))&&
      (!args.tags||args.tags.every(t=>c.kinds.includes(t)))&&(!args.bossOnly||c.target?.boss);
  });
  const picks=leaders(all);const selected=new Set(picks.map(stampGuide));
  let list=all;
  if(args.scope==='featured')list=picks;
  else if(args.scope==='hidden')list=all.filter(c=>c.shelf.hidden);
  const out=list.map(c=>({...c,featured:selected.has(stampGuide(c))})).sort((a,b)=>Number(b.featured)-Number(a.featured)||compareCards(a,b));
  if(args.scope==='mine')out.sort((a,b)=>String(b.stamp).localeCompare(String(a.stamp)));
  const offset=args.offset??0,limit=args.limit??100;
  return {ref,items:out.slice(offset,offset+limit),total:out.length,offset,errors,picks:picks.map(t=>t.id),
    scope:args.scope??'priority',note:'精选先按高难、首领和整局挑战选题。手工标签、击杀数和观看次数不会增加推荐优先级。模拟和实战分开。'};
}
