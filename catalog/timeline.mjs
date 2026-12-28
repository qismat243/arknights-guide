import {reader,row} from './db.mjs';
import {oneStage,coordinate} from './query.mjs';
import {ensure} from './source.mjs';

const ms=x=>Math.round(Math.max(0,Number.isFinite(x)?x:0)*1000);
const list=v=>Array.isArray(v)?v.filter(Boolean):[];
const nameFor=(db,rev,id)=>row(db,"SELECT name FROM entities WHERE rev=? AND kind='enemy' AND id=?",rev,id)?.name;
function waypoints(route,height){
  if(!route)return null;
  const checkpoints=list(route.checkpoints);
  const points=checkpoints.map(step=>({
    type:step.type,cell:['MOVE','APPEAR_AT_POS',0,5,6].includes(step.type)?coordinate(step.position,height):null,
    ...(step.time?{seconds:step.time}:{})
  }));
  return {start:coordinate(route.startPosition,height),end:coordinate(route.endPosition,height),
    motion:route.motionMode,points,diagonal:!!route.allowDiagonalMove};
}
// Descriptive, per-wave offsets only. Multiple waves can wait for a clear,
// a script, or a timeout. Nothing here claims exact wall clock spawn times.
export function spawnTimeline(db,opts){
  const stage=oneStage(db,opts);
  ensure(stage.hash,'此关没有对应地图');
  const l=reader(db,stage.rev).level(stage.level),waves=list(l.waves);
  const n=opts.wave??1,w=waves[n-1];
  const base={stageId:stage.id,code:stage.code,name:stage.name,rev:stage.rev,wave:n,waveCount:waves.length};
  if(!waves.length)return {...base,total:0,items:[],routes:{},duration:0,note:'本图无常规波次。'};
  ensure(w&&Number.isInteger(n)&&n>=1,'波次序号应在 1 至 '+waves.length+' 之间');
  const names=new Map(list(l.enemyDbRefs).map(r=>[r.id,
    (r.overwrittenData?.name?.m_defined&&r.overwrittenData.name.m_value)||nameFor(db,stage.rev,r.id)||r.id]));
  const events=[],warnings=new Set(),height=l.mapData?.map?.length??0;
  let start=ms(w.preDelay),serial=0;
  if(waves.length>1)warnings.add('各波分别计时，波间等待取决于战况');
  if(Object.keys(l.branches??{}).length)warnings.add('未展开脚本分支');
  for(const [i,f] of list(w.fragments).entries()){
    start+=ms(f.preDelay);let end=start;
    for(const a of list(f.actions)){
      const first=start+ms(a.preDelay),spawn=a.actionType==='SPAWN'||a.actionType===0;
      const group=a.hiddenGroup||a.randomSpawnGroupKey||a.randomSpawnGroupPackKey;
      const conditional=!!(group||a.blockFragment||a.managedByScheduler===false||
        ![undefined,null,'ALWAYS',0].includes(a.randomType)||![undefined,null,'ALWAYS',0].includes(a.refreshType));
      if(conditional)warnings.add('隐藏组、随机组或条件动作可能改变时间和数量');
      if(!spawn){
        if(!['STORY','PREVIEW_CURSOR','DISPLAY_ENEMY_INFO'].includes(a.actionType))warnings.add('特殊动作仅保留名义起始时间');
        end=Math.max(end,first+(a.actionType==='PREVIEW_CURSOR'?300:0));continue;
      }
      const count=Number.isInteger(a.count)&&a.count>=0?a.count:0;
      ensure(count<=10000&&events.length+count<=50000,'本波数量超出预览范围');
      for(let j=0;j<count;j++){
        const when=first+ms(j*a.interval);
        const route=l.routes?.[a.routeIndex];
        events.push({order:serial++,at:when/1000,fragment:i+1,id:a.key??'',name:names.get(a.key)??a.key??'未知',
          route:a.routeIndex,start:coordinate(route?.startPosition,height),end:coordinate(route?.endPosition,height),
          conditional,group:group??null,nonTarget:!!a.isUnharmfulAndAlwaysCountAsKilled});
        end=Math.max(end,when);
      }
    }
    start=end;
  }
  events.sort((a,b)=>a.at-b.at||a.order-b.order);
  const off=opts.offset??0,limit=opts.limit??40;
  ensure(Number.isInteger(off)&&off>=0&&Number.isInteger(limit)&&limit>=1&&limit<=600,'无效时间轴分页');
  const page=events.slice(off,off+limit),routes={};
  for(const x of page)if(Number.isInteger(x.route)&&!Object.hasOwn(routes,x.route))routes[x.route]=waypoints(l.routes?.[x.route],height);
  return {...base,total:events.length,nominalTargets:events.filter(x=>!x.nonTarget).length,
    duration:events.at(-1)?.at??0,offset:off,next:off+page.length<events.length?off+page.length:null,items:page,routes,
    warnings:[...warnings],note:'相对本波开始的表内时间。含有条件的候选动作，未执行路线、召唤、脚本、战斗或清场等待。不能据此断言通关。'};
}
