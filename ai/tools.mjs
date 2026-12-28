import {findReference,referenceDetail,sections} from '../catalog/browser.mjs';
import {rehearsal} from '../guideplay/tracks.mjs';
import {activeId,runAs,hasScope,scopeId} from '../crew/home.mjs';
import {rosterView,listBoxes} from '../crew/store.mjs';
import {prepareView,presets,stageMenu} from '../crew/constraints.mjs';
import {solveCrew} from '../crew/solve.mjs';
import {directory} from '../library/directory.mjs';
import {gallery} from '../showcase/catalog.mjs';
import {changeShelf} from '../showcase/collection.mjs';
import {challengeTargets} from '../showcase/targets.mjs';
import {categories,inspectStyles} from '../styles/api.mjs';
import {hunt,huntRead,retain} from '../showcase/select.mjs';
import {shortlist} from '../showcase/shortlist.mjs';
import {openDB,version} from '../catalog/db.mjs';
import {inspectClient} from '../catalog/client.mjs';
import {syncRemote,delta} from '../catalog/sync.mjs';
import {compare} from '../catalog/compare.mjs';
import {spawnTimeline} from '../catalog/timeline.mjs';
import {findStages,getStage,findEntities,entityDetail,entityTypes,modes,stageEnemies} from '../catalog/query.mjs';
import {saveGuide,getRecord,listGuides,viewRecord,verifyRecord,recordTrial} from '../library/archive.mjs';
import {ensure} from '../catalog/source.mjs';
import {compute,evaluate,exportReplay,overview,batch,reviewBatch} from './operations.mjs';

const str=(description='',maxLength=256)=>({type:'string',maxLength,...(description?{description}:{})});
const choice=(...values)=>({type:'string',enum:values});
const int=(minimum=0,maximum=1e7)=>({type:'integer',minimum,maximum});
const bool={type:'boolean'},seconds={type:'number',minimum:0,maximum:86400};
const list=(items,maxItems=100)=>({type:'array',items,maxItems});
const obj=(properties,required=[],additionalProperties=false)=>({type:'object',properties,required,additionalProperties});
const ref=str('已导入的 7–40 位 Git 提交号，缺省使用当前版本',40);
const paging={offset:int(),limit:int(1,100)},id=str('攻略 ID',96),revision=int(1);
const stage=str('唯一关卡 ID、代号或精确名称。歧义时需提供唯一 ID，如 act56side_01');
const scope={ref,mode:str('玩法，如 activity、main、rogue、sandbox'),group:str('活动、章节或主题 ID'),topic:str('活动或主题中文关键字'),
  difficulty:str('例如 NORMAL、FOUR_STAR'),environment:str('环境代号，区分主线标准、磨难等环境')};
const kind=choice(...entityTypes),tags=list(str('',64),24);
const training={elite:int(0,2),level:int(1,90),skillLevel:int(1,10)};
const perPerson={...training,skill:int(1,3),module:choice('none','X1','X2','X3','Y1','Y2','Y3','D3'),trust:bool,potential:int(1,6)};
const request=obj({stage,...training,maxOperators:int(1,12),minOperators:int(1,12),maxCost:int(0,999),maxRarity:int(1,6),minRarity:int(1,6),
  challenge:choice('idle','solo','single_core','relay','device','rescue','maneuver','drop','phalanx','frost','starfire'),
  groundOnly:bool,faction:choice('abyssal'),fireSignal:obj({hits:int(1,8),atGate:bool,react:{type:'number',minimum:0,maximum:4},ready:{type:'number',minimum:0,maximum:4}},['hits','atGate','react','ready']),
  styles:list(str('可叠加的流派，见 styles 工具',48),24),maxSlots:int(1,12),minTiles:int(1,36),maxTiles:int(1,36),
  maxActions:int(1,360),maxStars:int(1,72),maxTime:seconds,maxSecondsOnField:seconds,maxAttacksPerDeploy:int(0,9999),
  onlyClasses:list(choice('WARRIOR','CASTER','TANK','SUPPORT','MEDIC','SPECIAL','SNIPER','PIONEER'),8),
  noBasicBy:list(str(),12),onlySkillBy:list(str(),12),onlyCells:list(str('',8),36),objective:choice('show','fast_clear','low_stars','few_actions'),
  minRedeploys:int(0,35),maxRedeploys:int(0,35),requireMove:bool,noRetreat:bool,noModules:bool,core:str('指定一位精二六星核心'),supportStars:int(1,4),
  devices:list(obj({cell:str('仅普通 7-18，干扰地雷所在格'),at:seconds},['cell','at']),15),maxDevices:int(1,15),
  finishBy:int(0,600),maxLeaks:int(0,0),strict:bool,noDeaths:bool,allowManualEquipped:bool,
  allow:list(str()),exclude:list(str()),required:list(str()),banClasses:list(str()),training:obj({},[],obj(perPerson)),
  bench:list(str('只编队不部署，计入人数。仅 7-18 使用'),3),trust:bool,
  prefer:choice('safe','early','low','few','show'),label:str()});
const title=str('标题',180),notes=str('正文、机制、操作或注意事项',24000);
const context={type:'object',description:'作为攻略元数据保留的玩法条件，例如藏品、词条、天气。不改变计算约束。',additionalProperties:true};
const prior=obj({id,revision},['id','revision']);
const trigger={after:choice('start','boss','first','return','open','second'),at:seconds};
const plan=list(obj({name:str(),cell:str('从左上角 A1 开始编号'),facing:choice('N','S','E','W'),earliest:seconds,skillId:str(),skillAt:seconds,retreatAt:seconds,
  casts:list(obj({...trigger,stop:seconds},['at']),10),retire:obj(trigger,['at']),deployAfter:obj(trigger,['at'])},['name','cell','facing']),36);
const manualSteps=list(obj({name:str(),operatorId:str(),at:seconds,action:choice('deploy','redeploy','skill','stop','retreat','device','wait','note','select','shop'),
  cell:str(),facing:choice('N','S','E','W'),skill:int(1,3),memo:str('',1200),...training,skillLevel:int(1,10),potential:int(1,6),module:str()}),200);
const simArgs={stage,...scope,request,text:str('严格中文短句，例如 H8-4，最多5人，至少2次再部署，必须换位',2000),
  save:{...bool,description:'为 true 时保存，不覆盖旧记录。默认 false。'},exportReplay:{...bool,description:'在项目中导出可拖动的单文件回放。默认 false。'},title,notes,context,tags};
const registry=new Map();
function define(name,description,properties,required,fn,options={}){
  const {write=false,network=false,idempotent=true}=options;
  const tool={name,description,inputSchema:obj(properties,required),
    annotations:{readOnlyHint:!write,destructiveHint:false,idempotentHint:idempotent,openWorldHint:network}};
  registry.set(name,{tool,fn,network});
}
define('rehearsal','只在选定操作轴后获取跟打画面、出怪位置、技能信号。H7-4 按部署顺序提供三人潜能。',{id,revision,potential:list(int(1,6),3)},['id'],rehearsal);
define('challenge_targets','查询高难关及首领，优先绝境首领关。battle 表示可以选关，先用 plan_check 检查模型缺口。',{ref,query:str(),mode:str(),adapted:bool,bossOnly:bool,hardOnly:bool,...paging},[],challengeTargets);
define('guide_directory','当前档案的攻略目录。按玩法、章节或活动、关卡分组，搜索关卡、首领、干员和标签，独立于求解。',{ref,mode:str(),group:str(),query:str(),mine:bool,saved:bool},[],directory);
define('gallery','浏览精选与高难存档。tags 是核验标签交集，query 也搜个人标签。',{ref,scope:choice('priority','featured','saved','hidden','all','mine'),stage,query:str(),tags,bossOnly:bool,...paging},[],gallery);
define('shelf_set','为当前攻略版本保存收藏、隐藏状态与个人标签。个人标签不影响流派认证。',{id,revision,saved:bool,hidden:bool,labels:list(str('',24),12),index:int(0,1e8)},['id'],changeShelf,{write:true});
define('shortlist','从已保存的高难方案中复算核心，先按少人、自忍、全狙击等整局条件筛选，再取一条。指定 stage 可检查普通关。默认要求当前模型可核验无随机依赖。',
  {ref,stage,topics:list(str('如 自忍、全狙击、忍宗、少人、单人、零模组。同一列表取交集。',32),16),job:choice('WARRIOR','CASTER','TANK','SUPPORT','MEDIC','SPECIAL','SNIPER','PIONEER'),
    fewMax:int(1,12),noRng:bool},[],shortlist);
define('styles','列出忍宗、自闭、自忍、孤岛、无A组等流派、严格计数口径、组合语法和专用池。',{},[],categories);
define('style_check','复算已保存的攻略，逐项检查流派、伤害来源、职业、出手、累计格数和实际部署位。仅数值。',{id,revision,
  text:str('例如 忍宗，逻各斯零普攻'),styles:list(str(),24),noBasicBy:list(str(),12),onlySkillBy:list(str(),12)},['id'],
  (db,args)=>{ensure(!(args.text&&(args.styles||args.noBasicBy||args.onlySkillBy)),'请选择一种规则输入方式');return inspectStyles(db,getRecord(args.id,args.revision),args);});
define('catalog_search','全库检索关卡、干员、技能、模组、敌人和活动。支持用首领名找关卡，用技能或阵营找干员。',{kind:choice(...sections),query:str(),ref,...paging,mode:str(),group:str(),job:str(),rarity:int(1,6),category:str(),level:str(),levelType:str(),boss:bool,map:bool,battle:bool,support:choice('approximate','compile','reference','metadata','story')},[],findReference);
define('catalog_detail','同一版本的关卡或干员详情，包括地图、敌人、技能全等级、模组、潜能、精英化与基建信息。',{kind:choice(...sections),id:str(),ref,offset:int()},['kind','id'],referenceDetail);
define('status','查看本地快照、版本差异摘要、在库数量、活动、能模拟的 ID 和待复核数。未联网。',{ref},[],overview);
define('client_version','只读本机安装与热更新清单。B 服目录不存在时另标对照安装，可核验已适配关卡的场景文件。仅检查资源，不推断通关结论。',{ref,verifyScenes:bool},[],inspectClient);
define('check','向国服社区数据源查询当前提交，记录最近检查时间，不切换版本。',{},[],()=>syncRemote({check:true}),{write:true,network:true});
define('sync','按需拉取国服数据。dryRun 可预估差异。仅校验并建索引成功后才启用新版本，保留历史。',{dryRun:bool,forceArchive:bool},[],
  (_,a)=>syncRemote(a),{write:true,network:true});
define('diff','比较本地两个快照。默认比较当前与上次导入。',{from:ref,to:ref,kind:choice('file','stage',...entityTypes),...paging},[],delta);
define('compare','输入唯一 ID，按字段说明关卡、敌人、干员等版本变化。from 默认取上次导入，to 默认激活版本。',{id:str(),from:ref,to:ref,kind:choice('stage',...entityTypes),...paging},['id'],compare);
define('modes','列出玩法及可记录的玩法条件。adapted 是内置专用模型。可通过 catalog_search 的 battle 查询能进入求解流程的作战。',{ref},[],(db,a)=>({rev:version(db,a.ref),items:modes(db,a.ref)}));
define('stages','查询活动新关、主线或其他关卡。返回唯一 id。adapted=true 仅列出预先适配的地图。其他作战按关卡数据自动构建模拟。',
  {...scope,query:str(),adapted:bool,hasMap:bool,kind:choice('battle','story','metadata','unresolved','map','replacement','submap'),...paging},[],findStages);
define('stage_detail','查看单关地图、波次、路径、机制、敌人。使用唯一 ID 避免同名歧义。',{...scope,stage,view:choice('brief','map','waves','routes','mechanics','all'),...paging},['stage'],getStage);
define('stage_enemies','按关卡解析敌人等级和本关属性覆盖，包含只在关内定义的敌人、技能及参数。词条和动态技能另计。',{...scope,stage,id:str('本关敌人引用 ID'),...paging},['stage'],stageEnemies);
define('spawn_timeline','按波次预览表内生成时间、路线起终点和路径节点。wave 从 1 开始。未模拟战斗，隐藏和随机对象单独标记。',{...scope,stage,wave:int(1,2000),offset:int(),limit:int(1,600)},['stage'],spawnTimeline);
define('entities','搜索干员、敌人、技能、模组、活动、集成战略道具及特殊地形。modeled 仅对干员生效。',
  {ref,kind,query:str(),owner:str(),rarity:int(1,6),category:str(),modeled:bool,...paging},[],findEntities);
define('entity_detail','通过资料 ID 或精确名称查询详情。活动返回关联关卡。',{ref,kind,id:str('资料 ID 或名称'),...paging},['id'],entityDetail);
define('solve','可用 styles 复合挑战或中文，例如 H7-4，深海猎人，全地面，三人。H7-4 优先按画面触发，明确列出潜能。H6-2 适配三名开服速射手同排忍宗。零模组用蓝毒二技能，支持按需导出回放。三步用一技能，只做数值计算。H8-4 支持平民无伤、手动多次开技、撤退与同人再部署。普通关换位（maneuver）、自忍和 H8-4 可传 minRedeploys、maxRedeploys、requireMove。默认快速出一解，effort=deep 扩大搜索。可用 text 如 SK-1，自忍，观赏优先 或 1-7，能天使单核。单人、单核默认精二60，单核辅助最高三星精一55。自忍限高台输出接力。普通 7-18 用深海猎人挂机，或传 7-18，最多2人，允许地雷。支持 bench、training 按人设置 skill、skillLevel、module、potential、trust。结果是模拟预测。',
  {...simArgs,effort:choice('fast','deep'),budget:int(1,20000),finalists:int(1,128),solutions:int(1,6),useLibrary:bool},[],compute,{write:true});
const batchId=str('批次编号，battle-、frost-、fire- 或 zero- 后接 16 位十六进制字符',23);
const selection={run:batchId,profile:choice('stable','precision','no_rolls'),key:str('可选终审方案编号，默认取首位通过者',18)};
define('hunt','先筛少人、单职业或全局自限，再看操作。默认优先 H7-4 爱国者深海三人。H6-2 搜开服三速射手同排忍宗，可要求零模组。H8-4 枚举多种战术。profile=precision 接受紧时机但排除观测到的随机依赖，no_rolls 枚举逻各斯零普攻方案，stable 要求所有压力场景通过。只算数值，不生成回放。默认返回一个优胜候选，硬约束写在 text 或 request。大批次建议通过 CLI 调用。',
  {stage,ref,profile:choice('stable','precision','no_rolls'),fewMax:int(1,12),useLibrary:bool,samples:int(64,8192),text:str('例如 H8-4，最多5人，至少2次再部署，平民无伤',2000),request,budget:int(1,500000),workers:int(1,12),seed:int(0,2147483647),
    finalists:int(1,80),trials:int(1,1024),top:int(1,12),force:bool},[],hunt,{write:true});
define('hunt_read','读取纯计算批次进度，或已完成的一个候选及其证据和完整操作轴。',selection,['run'],huntRead);
define('hunt_save','使用原版数据复核并保留一份入选攻略，默认保存冠军。不会生成回放。',selection,['run'],retain,{write:true});
define('solve_batch','按同一组限制计算一个活动 group 或不重复的关卡列表 stages，单页最多 12 关。默认每关只取一解。未支持关卡列出缺少的机制。',
  {ref,group:str(),stages:list(stage,100),difficulty:str(),environment:str(),request,tags,offset:int(),limit:int(1,12),
    effort:choice('fast','deep'),budget:int(1,5000),finalists:int(1,50),save:bool,exportReplay:bool,useLibrary:bool},[],batch,{write:true});
define('revalidate_batch','复核需要检查的攻略，默认只读。all=true 包含未变的存档。save=true 新增修订，保留原记录。',
  {ref,stage,limit:int(1,24),offset:int(),all:bool,save:bool},[],reviewBatch,{write:true});
define('simulate','指定有序部署步骤，复算费用、漏怪、倒下和压力场景。earliest 为最早部署秒数，自忍可传 skillAt、retreatAt 绝对秒数。H8-4 可用 casts、retire、deployAfter，以 start、boss、first、return、open、second 为锚点。再部署用同名新步骤。',{...simArgs,plan,prior},['plan'],evaluate,{write:true});
define('guide_list','按关卡、干员、玩法、正文、标签、版本状态和实战状态搜索存档。',{ref,stage,id,query:str(),tag:str(),mode:str(),history:bool,mine:bool,needsReview:bool,
  kind:choice('simulation','negative','guide'),freshness:choice('current','same-inputs','revalidated','review','missing'),
  playtest:choice('unverified','passed','failed','inconclusive'),...paging},[],listGuides);
define('guide_read','读取一份攻略、约束、步骤、校验及实战记录。',{ref,id,revision},['id'],(db,a)=>viewRecord(db,getRecord(a.id,a.revision),{full:true,ref:a.ref}));
define('guide_save','存文字或分步攻略，可记录任意玩法 context。修订需传 prior，保留旧版本。不会标记为实战通过。',
  {...scope,stage,title,notes,source:str('',1024),tags,context,steps:manualSteps,prior},['stage','title'],
  (db,a)=>viewRecord(db,saveGuide(db,a),{full:true}),{write:true});
define('record_trial','仅在玩家明确提供实战反馈后追加。不可将模拟结果伪作实测。默认记录当前数据版本。',
  {id,revision,ref,result:choice('passed','failed','inconclusive'),note:str('玩家的实战描述',8000),at:seconds,kills:int(),leaks:int(),evidence:str('',1600)},
  ['id','revision','result','note'],recordTrial,{write:true,idempotent:false});
define('revalidate','以指定版本或当前激活版本重新计算。original=true 使用原数据。save=true 可追加攻略修订。',{id,revision,ref,original:bool,save:bool},['id'],
  (db,a)=>{ensure(!(a.original&&a.ref),'不能同时指定 original 与 ref');return verifyRecord(db,getRecord(a.id,a.revision),{ref:a.original?undefined:version(db,a.ref),save:a.save});},{write:true});
define('export_replay','将模拟攻略导出到固定目录。H7-4 支持按部署顺序指定三人潜能并导出手机离线跟打。',{id,revision,potential:list(int(1,6),3)},['id'],exportReplay,{write:true});
const crewRequest={
  stage,ref,source:choice('personal','example'),preset:choice(...presets.map(x=>x.id)),revision,
  idea:str('严格短句，例如 最多3人，必带克洛丝，禁用医疗',600),prefer:choice('auto','safe','few','low','show','early'),
  maxOperators:int(1,12),maxRarity:int(1,6),maxActions:int(1,90),allow:list(str('',48),100),required:list(str('',48),12),
  exclude:list(str('',48),100),locked:bool,core:str('',48),onlyClasses:list(choice('WARRIOR','CASTER','TANK','SUPPORT','MEDIC','SPECIAL','SNIPER','PIONEER'),8),
  noRng:bool,noManual:bool,noModules:bool,noRetreat:bool,approximate:bool,assumption:choice('confirmed','minimum','standard','specialized')
};
define('player_status','当前本机档案的来源、练度更新时间、数量和版本。不返回账号或登录信息。',{},[],()=>{
  const id=scopeId();if(!id)return {active:false,count:0};
  const {count,unknownTrust,unknownSkills,updated,revision,ref,source,server}=listBoxes().players.find(x=>x.id===id)??{};
  return {active:!!count,count,unknownTrust,unknownSkills,updated,revision,ref,source,server};
});
define('player_operators','只读当前玩家已导入的干员练度。按姓名或干员 ID 筛选。',{query:str('',48),...paging},[],(_,args)=>{
  const {items,total}=rosterView({id:scopeId(),...args});return {total,items};
});
define('plan_options','按关卡 ID 取本次可用的打法和技能。省略 stage 时返回内置模型的选项。',{ref,stage},[],(db,a)=>({stages:stageMenu(db,a.ref,a.stage),presets}));
define('plan_check','把个人练度、出战、禁用及玩法合并预检。不使用默认阵容替代缺少的干员。',crewRequest,['stage'],prepareView);
define('plan_solve','使用当前玩家档案解一关并核实流派。示例练度必须显式指定 source=example。locked 锁定 allow 整队。选定后再回放。',{...crewRequest,effort:choice('fast','deep'),budget:int(1,20000),save:bool},['stage'],solveCrew,{write:true});
export const tools=[...registry.values()].map(v=>v.tool);
function validate(schema,v,key='arguments',depth=0){
  ensure(depth<14,key+' 嵌套过深');
  if(schema.type==='object'){
    ensure(v&&typeof v==='object'&&!Array.isArray(v),key+' 应为对象');
    for(const k of schema.required??[])ensure(Object.hasOwn(v,k),'缺少 '+key+'.'+k);
    for(const [k,x] of Object.entries(v)){
      ensure(!['__proto__','prototype','constructor'].includes(k),'不支持字段 '+k);
      const child=Object.hasOwn(schema.properties??{},k)?schema.properties[k]:schema.additionalProperties;
      ensure(child,'不支持字段 '+key+'.'+k);
      if(child!==true)validate(child,x,key+'.'+k,depth+1);
    }
  }else if(schema.type==='array'){
    ensure(Array.isArray(v)&&v.length<=schema.maxItems,key+' 列表无效或超长');
    v.forEach((x,i)=>validate(schema.items,x,key+'['+i+']',depth+1));
  }else if(['number','integer'].includes(schema.type)){
    ensure((schema.type==='integer'?Number.isSafeInteger(v):Number.isFinite(v))&&v>=schema.minimum&&v<=schema.maximum,key+' 超出允许范围 '+schema.minimum+'–'+schema.maximum);
  }else{
    ensure(typeof v===schema.type&&(!schema.maxLength||v.length<=schema.maxLength),key+' 类型错误或太长');
    if(schema.enum)ensure(schema.enum.includes(v),key+' 应为 '+schema.enum.join(' / '));
  }
}
export function description(name){
  const spec=registry.get(name);ensure(spec,'未知工具 '+name);return spec.tool;
}
export async function call(name,args={}){
  if(!hasScope())return runAs(activeId(),()=>call(name,args));
  const spec=registry.get(name);
  ensure(spec,'未知工具 '+name);
  ensure(JSON.stringify(args).length<=256*1024,'请求过长');
  validate(spec.tool.inputSchema,args);
  if(spec.network)return spec.fn(null,args);
  const db=openDB();
  try{return await spec.fn(db,args);}finally{db.close();}
}
export function failure(e){
  return {error:e.message||String(e),code:e.code??'INVALID_INPUT',...(e.candidates?{candidates:e.candidates}:{}),
    ...(e.cause?.code?{reason:e.cause.code}:{})};
}
