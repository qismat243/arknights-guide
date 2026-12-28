// Rebuild the published challenges independently of the search budget.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {loadData} from '../src/load.js';
import {openDB,revStats} from '../catalog/db.mjs';
import {oneStage} from '../catalog/query.mjs';
import {buildRecord} from '../library/archive.mjs';
import {prepareStage} from '../src/stage.js';
import {roster} from '../src/roster.js';
import {replay,stress} from '../solver.js';
import {simulate} from '../battle-sim.js';
import {viewer} from '../src/viewer.js';
import {moveControls} from '../src/playback.js';
import {verifyPublished} from './check-published.mjs';

const root=new URL('../',import.meta.url);
const path=f=>new URL(f,root);
const read=f=>readFileSync(path(f),'utf8').replaceAll('\r\n','\n');
const db=openDB(),d=loadData(),rev=d.meta.commit;
const items=JSON.parse(read('requests/challenges.json'));
const cards=[],records=[],audit=[];
const version=revStats(db,rev);
assert.equal(d.meta.manifest,version.digest);
try{
  for(const item of items){
    const {request:q,plan,id}=item;
    const ctx=prepareStage(d,q.stage),s=oneStage(db,{stage:ctx.s.id,ref:rev});
    const x=replay(d,q,plan);x.grid=stress(d,q,plan);
    assert(x.eligible&&x.main.perfect,id+' 基准未通过');
    assert.equal(x.allPassed&&x.grid.held===x.grid.total,!item.tags.includes('需复核'),id+' 需重查稳定性');
    const {ops}=roster(d,ctx.s,q);
    const ablations=[];
    if(q.challenge==='relay'){
      assert.equal(x.main.damageEvents,0);assert.equal(x.main.peakSlots,1);
      assert(x.main.units.every(u=>u.kills>0),'每一棒需有击杀');
      if(x.main.actions.some(a=>a.action==='redeploy')){
        const absent=simulate(ctx,ops,plan.slice(0,-1));
        const original=simulate(ctx,ops,plan.map((p,i)=>i!==plan.length-1?p:{...p,row:plan[0].row,col:plan[0].col,facing:plan[0].facing}));
        ablations.push({mode:'取消再部署',kills:absent.kills,leaks:absent.leaks},{mode:'回原格',kills:original.kills,leaks:original.leaks});
        if(id==='example-sk1-return'){assert.equal(absent.leaks,5);assert(original.perfect);}
      }
      for(const [i,a] of plan.entries()){
        if(a.skillAt==null)continue;
        const drop=plan.map((p,j)=>i===j?Object.fromEntries(Object.entries(p).filter(([k])=>k!=='skillAt')):p);
        const z=simulate(ctx,ops,drop,{trace:true});
        const onTime=[];
        for(let at=a.earliest??0;at<(a.retreatAt??x.main.time);at++){
          const test=plan.map((p,j)=>i===j?{...p,skillAt:at}:p);
          try{
            const r=simulate(ctx,ops,test);
            if(r.perfect&&r.damageEvents===0&&r.peakSlots===1)onTime.push(at);
          }catch(e){if(!/技力不足/.test(e.message))throw e;}
        }
        ablations.push({mode:'不按技能',name:a.name,kills:z.kills,leaks:z.leaks,time:z.time,split:z.units.map(u=>u.kills),onTime});
        if(id==='example-08-relay'){
          assert.equal(z.leaks,15);assert.deepEqual(onTime,Array.from({length:10},(_,j)=>59+j));
        }
      }
    }
    if(q.challenge==='maneuver'){
      assert(x.main.peakSlots>1);
      assert(x.main.units.every(u=>u.kills>0),'换位前后都要有实际贡献');
      for(const alt of moveControls(plan)){
        const z=simulate(ctx,ops,alt.plan);
        ablations.push({mode:alt.name,kills:z.kills,leaks:z.leaks,firstLeak:z.firstLeak,down:z.casualties});
      }
      if(id==='example-26-motion')assert.deepEqual(ablations.map(a=>a.leaks),[3,4,12]);
      if(id==='example-26-pair')assert.deepEqual(ablations.map(a=>a.leaks),[4,4,27]);
    }
    if(q.challenge==='single_core'){
      const core=x.main.steps.find(p=>p.name===q.core);
      assert(core);assert.equal(core.elite,2);
      for(const k of [true,false]){
        const subset=plan.filter(p=>(p.name===q.core)===k);
        const z=simulate(ctx,ops,subset);
        ablations.push({mode:k?'只留核心':'只留辅助',kills:z.kills,leaks:z.leaks,time:z.time});
      }
      if(id==='example-17-core'){
        const alt=stress(d,{...q,level:60},plan);
        assert.equal(alt.held,94);
        ablations.push({mode:'核心降至精二 60',held:alt.held,total:alt.total});
      }
    }
    const rec=buildRecord(db,s,{...item,source:'国服社区快照 · 挑战模拟，未实测'},x);
    records.push({...rec,id,revision:1,saved:version.built});
    cards.push({id,title:item.title,description:item.notes,request:q,solution:x});
    audit.push({id,summary:rec.summary,units:x.main.units,checks:x.checks,grid:x.grid,ablations});
    console.log(id,x.main.kills+'/'+ctx.total,rec.summary.checks.join('/'),rec.summary.grid.join('/'),x.main.units.map(u=>u.kills).join(' + '));
  }
}finally{db.close();}
const files=new Map([['library/challenges.json',JSON.stringify(records,null,2)+'\n'],
  ['results/challenges-audit.json',JSON.stringify({rev,model:d.meta.model,audit},null,2)+'\n']]);
for(const [title,ids] of Object.entries({
  '2-6-maneuver':['26-pair','26-motion'],
  'challenges':['26-pair','26-motion','sk1-return','sk1-relay','sk1-pair','17-solo','17-core','17-core-3','08-relay'],
  '1-7-solo':['17-solo','17-savage'],'SK-1-solo':['sk1-solo'],
  '1-7-core':['17-core','17-core-3'],'SK-1-relay':['sk1-return','sk1-relay','sk1-pair'],'0-8-relay':['08-relay']
})){
  const picked=ids.map(id=>cards.find(x=>x.id==='example-'+id));
  const s=d.stages.find(t=>t.code===picked[0].request.stage);
  if(process.argv.includes('--verify')&&!process.argv.includes('--check-renderer')){
    verifyPublished('results/'+title+'.html',rev,picked);continue;
  }
  files.set('results/'+title+'.html',viewer(d,s,picked,{t:['challenges','2-6-maneuver'].includes(title)?102:title==='SK-1-relay'?90:undefined}));
}
for(const [filename,body] of files){
  if(!process.argv.includes('--verify'))writeFileSync(path(filename),body);
  else if(filename==='library/challenges.json'){
    const normalize=s=>JSON.parse(s).map(({saved,...rest})=>rest);
    assert.deepEqual(normalize(read(filename)),normalize(body));
  }else assert(read(filename).trim()===body.trim(),'发布内容已变 '+filename);
}
