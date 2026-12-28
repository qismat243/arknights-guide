// A compact evidence packet for the selected route. No replay is
// constructed or exported. The same inputs can later drive the player.
import {layoutH,runH} from '../erebus/core.js';
import {individualH,gridH,variationsH} from '../erebus/checks.js';
import {dataH8} from '../erebus/data.mjs';
import {assessZero,zeroScore,zeroVersion} from './zero.mjs';
import {readZero} from './enum.mjs';
import {measure} from './metrics.mjs';
import {rngPool} from './pool.mjs';
import {seeds,opposite} from './rng.mjs';
import {packTests} from './precision.mjs';
import {ensure} from '../catalog/source.mjs';
import {digest,indexOf} from './generate.mjs';
import {join} from 'node:path';
import {folder} from './sweep.mjs';
import {existsSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {randomUUID} from 'node:crypto';

export const resultPath=id=>{
  ensure(/^zero-[0-9a-f]{16}$/.test(id),'批次编号错误');
  return join(folder(),id,'pick.json');
};
export function readPick(run){
  const file=resultPath(run);
  if(!existsSync(file))return null;
  const {hash,...obj}=JSON.parse(readFileSync(file,'utf8'));
  ensure(digest(obj)===hash&&obj.run===run&&(!obj.winner||indexOf(obj.winner.p)===obj.winner.key),'入选结果校验失败');
  return obj;
}
function contrast(d,request,p){
  const variants=[
    ['塔露拉第二次仍在原格',a=>{a[4].cell=a[0].cell;}],
    ['星熊第二次仍在原格',a=>{a[5].cell=a[3].cell;a[5].facing=a[3].facing;}],
    ['星熊第一次就去顶路',a=>{a[3].cell=a[5].cell;a[3].facing=a[5].facing;}],
    ['塔露拉第三次仍在上次位置',a=>{a[7].cell=a[4].cell;a[7].facing=a[4].facing;}],
    ['取消塔露拉第三次入场',a=>{a.pop();}],
    ['塔露拉第二次入场后留场并照常开技',a=>{delete a[4].retire;a[4].casts.push(...a.pop().casts);}],
    ['取消星熊最后一次开技',a=>{a[5].casts=[];}],
    ['取消逻各斯第二次开技',a=>{a[6].casts.pop();}]
  ];
  return variants.map(([name,edit])=>{
    const plan=structuredClone(p);edit(plan);
    const z=runH(d,layoutH(d,plan,{...request,minRedeploys:0,requireMove:false}),{trace:true,measure:true,includeBonus:true,proc:'all'});
    const m=measure(z);
    return {name,pass:z.eligible,leaks:z.leaks,civHit:z.civHit,deadCiv:z.deadCiv,down:z.deaths.map(x=>x.name),branch:z.stats.remnant,
      active:m.active,burst:m.burst.value,cleared:z.stats.swallowed,first:z.events.find(e=>['漏怪','平民受伤','倒下','召唤分支'].includes(e.key))};
  });
}
function headline(d,q,entry){
  const {p}=entry,tm=layoutH(d,p,q),z=runH(d,tm,{trace:true,measure:true,includeBonus:true,proc:'all'});
  const metrics=measure(z);
  const support=z.details.filter(a=>a.code==='L');
  const attackCount=support.reduce((v,m)=>v+m.attacks,0);
  ensure(z.eligible&&z.rolls===0&&attackCount===0,'随机天赋仍存在触发机会');
  const r=assessZero(d,q,p);
  ensure(!r.failure&&entry.score===zeroScore(r),'入选结果的数值已变');
  return {...entry,metrics,detail:z.details,actions:z.actions,phases:z.phases,low:z.lowInfo,rolls:z.rolls,attacks:attackCount,
    kills:z.kills,civilians:z.evacuated,injured:z.civHit,dead:z.deadCiv,leaks:z.leaks,losses:z.deaths.length,branch:z.stats.remnant,
    clear:z.rain.map(v=>({wave:v.phase,clean:v.clean,blocked:v.blocked,civil:v.civil,pass:v.pass})),
    last:z.logs.filter(e=>e.key==='命中黑蛇'&&e.phase===2).slice(-4),
    moments:z.events.filter(e=>['阻挡黑蛇','第一条血归零','第二条血归零','清除火球','无敌结束','狂暴阶段'].includes(e.key)),
    training:tm.filter(x=>x.pass===1).map(x=>({name:x.name,level:x.level,gear:x.gear,skill:x.number,sl:x.sl})),
    controls:contrast(d,q,p)};
}
function timing(d,q,p){
  const times=[];
  for(const [i,n] of [[4,0],[5,0],[6,0],[7,0],[6,1]]){
    const a=p[i].casts[n],hits=[];
    for(let value=Math.max(0,a.at-7);value<=a.at+9;value++){
      const temp=structuredClone(p);temp[i].casts[n].at=value;
      const z=runH(d,layoutH(d,temp,q),{stopLoss:true,measure:true,includeBonus:true,proc:'all'});
      if(z.eligible)hits.push({requested:value,late:z.stats.castDelay,cleared:z.stats.swallowed,attacks:z.details[6].attacks,finisher:measure(z).finisher});
    }
    times.push({unit:p[i].name,cell:p[i].cell,after:a.after,planned:a.at,tested:[Math.max(0,a.at-7),a.at+9],passed:hits.map(x=>x.requested),
      sameShow:hits.filter(a=>!a.attacks&&a.finisher===d.pool.T.name&&a.cleared===100).map(x=>x.requested)});
  }
  return times;
}
const checkZero=(d,q,p,options)=>{
  const tm=layoutH(d,p,q),z=runH(d,tm,{...options,measure:true,includeBonus:true,proc:'all',stopLoss:true});
  return z.eligible&&z.details[6].attacks===0&&z.stats.swallowed===100&&measure(z).finisher===d.pool.T.name;
};
export async function selectZero(db,{run,seed=120517,samples=256,workers=5,force=false}){
  const r=readZero(run),d=dataH8(db,r.input.rev),q=r.input.request;
  ensure(r.input.digest===d.digest&&r.input.version===zeroVersion,'此批次不属于当前规则，需重跑');
  const saved=force?null:readPick(run);
  if(saved&&saved.scene===d.digest&&saved.seed===seed&&saved.samples===samples)return saved;
  const start=performance.now(),pool=rngPool(d,q,workers);
  const rejects=[];
  let winner=null;
  try{
    const checks=individualH(),extreme=opposite();
    for(const entry of r.winners){
      const {p,id}=entry;
      const score=assessZero(d,q,p,60);
      if(score.failure||!checkZero(d,q,p,{raw:true})||!checkZero(d,q,p,{talRadius:.5})){
        rejects.push({id,why:'步长或触碰判定变化时高光未复现'});continue;
      }
      const main=runH(d,layoutH(d,p,q),{trace:true,measure:true});
      if(!main.eligible||main.details[6].attacks>0||main.rolls>0||main.stats.castDelay>.1){
        rejects.push({id,why:'基准或操作窗口不符合'});continue;
      }
      const risk=await packTests(pool,p,[{includeBonus:false},...extreme,...seeds(samples,seed)]);
      if(risk.passed!==risk.total||risk.bonus[1]!==0){
        rejects.push({id,why:'随机校验未过'});continue;
      }
      // Test a nearby blocking boundary independently. Only these runs
      // may see Logos attack the boss. Reject any observed RNG dependency.
      const boundary=await packTests(pool,p,[{includeBonus:false},...extreme,...seeds(64,seed+812)]
        .map(o=>({...o,blockRadius:.45})),8);
      if(boundary.passed!==boundary.total){rejects.push({id,why:'贴身阻挡下存在随机分支失败'});continue;}
      winner=headline(d,q,entry);
      const fixed=await packTests(pool,p,checks.map(([_,v])=>v),4);
      const grid=await packTests(pool,p,gridH(),6);
      const jitter=await packTests(pool,p,variationsH(164,seed+33),8);
      const changes=timing(d,q,p);
      winner.tests={off:true,sixty:score,risk,boundary,fixed,issues:fixed.failed.map(v=>checks[v.index][0]),grid,jitter,changes};
      break;
    }
    const body={run,model:d.model,scene:d.digest,ref:d.rev,request:q,seed,samples,
      stats:r.counters,rendered:false,elapsedMs:Math.round(performance.now()-start),excluded:rejects.length,shortReasons:rejects.slice(0,10),
      state:winner?'precision_candidate':'not_found',winner};
    const file=resultPath(run),temp=file+'.'+randomUUID()+'.tmp';writeFileSync(temp,JSON.stringify({...body,hash:digest(body)},null,2)+'\n');renameSync(temp,file);
    return body;
  }finally{await pool.close();}
}
