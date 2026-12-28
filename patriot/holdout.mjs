// Previously unseen continuation of the deterministic sweep, disjoint
// from trial numbers 1–1024 and the two regression tests used for search.
import {openDB} from '../catalog/db.mjs';
import {patriotData} from './data.mjs';
import {makeTeam,simulate718} from './engine.js';
import {rollCases} from './checks.js';
import {loadouts} from './guide.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url),lock=JSON.parse(readFileSync(new URL('catalog.lock.json',root))),ref=lock.examples??lock.active;
const db=openDB();
let d;
try{d=patriotData(db,ref);}finally{db.close();}
const rows=[];
for(const item of loadouts().filter(x=>['example-718-device','example-718-device-sl7'].includes(x.id))){
  const team=makeTeam(d,item.plan,item.request);
  const cases=rollCases(3072).slice(1024),failed=[];
  let min=1,worst=null;
  for(const v of cases){
    v.deviceDelay=item.request.devices.map((_,j)=>v.extraDelay[(j+2)%4]-2);
    const z=simulate718(d,team,v);
    if(z.min<min){min=z.min;worst={trial:v.seed+1,low:z.lowHP};}
    if(!z.eligible)failed.push({trial:v.seed+1,leaks:z.leaks,down:z.casualties,first:z.firstLeak});
  }
  rows.push({id:item.id,request:item.request,plan:item.plan,total:cases.length,held:cases.length-failed.length,
    min,worst,failed});
  console.log(item.id,cases.length-failed.length+'/'+cases.length,'最低生命比例',min.toFixed(3));
}
assert.equal(rows.length,2);
const result={rev:ref,model:d.model,digest:d.digest,startTrial:1025,endTrial:3072,
  note:'与前 1024 组序号不重叠，沿用同一近似模型与扰动分布，不是实战统计。',rows};
const file=new URL('results/7-18-holdout.json',root);
if(process.argv.includes('--verify'))assert.deepEqual(result,JSON.parse(readFileSync(file)));
else writeFileSync(file,JSON.stringify(result,null,2)+'\n');
