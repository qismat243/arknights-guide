import {openDB} from '../catalog/db.mjs';
import {oneStage} from '../catalog/query.mjs';
import {stageRuntime} from '../catalog/runtime.mjs';
import {prepareStage} from '../src/stage.js';
import {laneOps} from './lanes.mjs';
import {runFastLanes} from './draw.mjs';
import {folder} from '../showcase/sweep.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const db=openDB();
try{
  const [pot='1',n='20000',lo='3',hi='4',seed='183710',stage='7-4']=process.argv.slice(2);
  if(stage!=='7-4'||!/^\d+$/.test(seed)||!/^\d+$/.test(n)||+n<1||+n>500000||+seed>2147483647||
     ![1,6].includes(+pot)||![+lo,+hi].every(n=>Number.isInteger(n)&&n>=1&&n<=5)||+lo>+hi)
    throw Error('仅用于普通 7-4 的一潜或满潜计算实验，请确认预算、人数和种子范围');
  const s=oneStage(db,{stage}),ctx=prepareStage(stageRuntime(db,s,{}),s.code),pool=laneOps(db,s.rev,+pot);
  const dir=folder();mkdirSync(dir,{recursive:true});
  const out=join(dir,'lanes-'+stage+'-'+pot+'-'+n+'-'+seed);
  const input={budget:+n,maxOperators:+hi,minOperators:+lo,seed:+seed,onlyClasses:['SNIPER']};
  const r=await runFastLanes(ctx,pool,{...input,keep:120,progress:s=>writeFileSync(out+'-progress.json',JSON.stringify(s))});
  writeFileSync(out+'.json',JSON.stringify({input,stage,rev:s.rev,pot,stats:r.stats,top:r.top,best:r.best}));
  console.log(r.stats,r.top.slice(0,3).map(a=>[a.team,a.time,a.margin,a.plan.map(p=>p.code+p.cell+p.facing+'@'+p.at+'/'+p.times.join('/')).join()]));
}finally{db.close();}
