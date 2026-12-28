import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {openDB,version,revStats} from '../catalog/db.mjs';
import {oneStage} from '../catalog/query.mjs';
import {buildRecord} from '../library/archive.mjs';
import {patriotData} from './data.mjs';
import {makeTeam,simulate718} from './engine.js';
import {validate718} from './checks.js';
import {page718,loadouts,card718} from './guide.mjs';
import {diagram718} from './card.mjs';
import {createRequire} from 'node:module';

const root=new URL('../',import.meta.url);
const encode=v=>JSON.stringify(v,null,2)+'\n';
export function assemble718(db,ref){
  const stage=oneStage(db,{stage:'main_07-16',ref});
  const d=patriotData(db,stage.rev);
  const cards=[],records=[],audits=[],evidence=[];
  const source='国服社区快照 · 7-18 深海猎人专项模拟，未经实战';
  const requests=loadouts();
  for(const item of requests){
    const x=validate718(d,item.request,item.plan,{trials:item.request.devices?1024:256,adversarial:true});
    assert.equal(x.eligible,true,item.id+' 基准未通过');
    assert.equal(x.main.damage1,45000);assert.equal(x.main.damage2,45000);
    assert.equal(x.main.outcomes.length,45);
    assert.equal(x.main.steps.length,item.plan.length);
    const tested=x.allPassed&&x.grid.held===x.grid.total&&x.sensitivity.held===x.sensitivity.total;
    assert.equal(tested,!item.tags.includes('需复核'),item.id+' 复核状态改变，先核对数据和规则');
    const g=buildRecord(db,stage,{...item,source},x);
    const saved=revStats(db,stage.rev).built;
    records.push({...g,id:item.id,revision:1,saved});
    const card=card718(d,item,x);cards.push(card);
    evidence.push({id:item.id,digest:g.digest,input:d.digest,variant:card.variant,sensitivity:card.sensitivity,test:card.test});
    const {main,checks,grid,sensitivity,extremes}=x;
    const tm=makeTeam(d,item.plan,item.request),delays=[];
    for(let delay=0;delay<=10;delay++){
      const r=simulate718(d,tm,{delay});
      delays.push({delay,ok:r.eligible,kills:r.kills,leaks:r.leaks,firstLeak:r.firstLeak,down:r.casualties});
    }
    const timing=[];
    if(item.request.devices){
      for(let t=73;t<=108;t++){
        const q=structuredClone(item.request);q.devices.at(-1).at=t;
        const z=simulate718(d,makeTeam(d,item.plan,q));
        timing.push({at:t,kills:z.kills,leaks:z.leaks,down:z.casualties,ok:z.eligible,first:z.phases.first,low:z.minHpFraction,trigger:z.devices.at(-1)?.trigger});
      }
    }
    audits.push({id:item.id,title:item.title,request:item.request,plan:item.plan,bench:x.reserve,main,checks,grid,sensitivity,extremes,delays,...(timing.length?{timing}:{})});
    console.log(item.id,x.main.kills+'/'+x.main.total,card.checks.join('/'),card.grid.join('/'),
      x.sensitivity.held+'/'+x.sensitivity.total,'最低',x.main.minHpFraction,'首领退场',x.main.phases.end);
  }
  const report={source,model:d.model,rev:d.rev,digest:d.digest,stageId:d.stageId,config:d.config,grid:d.grid,
    timing:'相对波次计时，第二波等待上一波结束且首领第一阶段倒下。跨帧与技能动作采用近似值。',audits};
  return [['patriot/snapshot.json',JSON.stringify({manifest:revStats(db,d.rev).digest,data:d})+'\n'],
    ['patriot/evidence.json',encode(evidence)],
    ['results/7-18.html',page718(d,cards)],['results/7-18-duo.html',page718(d,cards.filter(c=>c.request.devices))],
    ['results/7-18.svg',diagram718(d,cards[0])],
    ['results/7-18-audit.json',encode(report)],['patriot/records.json',encode(records)]];
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const db=openDB();
  try{
    const lock=JSON.parse(readFileSync(new URL('catalog.lock.json',root),'utf8'));
    const ref=version(db,process.argv.includes('--active')?undefined:lock.examples??lock.active);
    const files=assemble718(db,ref);
    if(process.argv.includes('--verify')){
      for(const [f,body] of files){
        const current=readFileSync(new URL(f,root),'utf8').replace(/\r\n/g,'\n');
        if(f==='patriot/records.json'){
          const content=s=>JSON.parse(s).map(({saved,...g})=>g);
          assert.deepEqual(content(current),content(body),'存档与仿真不一致');
        }else assert(current===body,'7-18 复算结果不一致 '+f);
      }
      console.log('7-18 专项存档、时序和页面与源码一致。');
    }else{
      for(const [f,body] of files)writeFileSync(new URL(f,root),body);
      if(process.argv.includes('--png')){
        const sharp=createRequire(import.meta.url)('sharp');
        const file=files.find(([k])=>k.endsWith('.svg'));
        await sharp(Buffer.from(file[1])).png().toFile(fileURLToPath(new URL('results/7-18.png',root)));
      }
    }
  }finally{db.close();}
}
