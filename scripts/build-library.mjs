import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {openDB,project,version,revStats} from '../catalog/db.mjs';
import {oneStage} from '../catalog/query.mjs';
import {makeRuntime} from '../catalog/runtime.mjs';
import {ensure} from '../catalog/source.mjs';
import {replay,stress} from '../solver.js';
import {buildRecord} from '../library/archive.mjs';
import {viewer} from '../src/viewer.js';
import {guideSVG} from '../src/diagram.js';

const read=file=>JSON.parse(readFileSync(join(project,file),'utf8'));
const inputs=read('requests/collection.json');
const db=openDB(),rev=version(db,process.argv[2]??read('data/source-status.json').commit);
const data=makeRuntime(db,rev),v=revStats(db,rev);
const records=[],featured={'DS-1':[],'UR-1':[]};
for(const item of inputs){
  const {id,title,notes,request,stageId,plan}=item,s=oneStage(db,{stage:stageId,ref:rev});
  ensure(!records.some(g=>g.id===id),'重复示例 ID');
  const sim=replay(data,request,plan);
  sim.grid=stress(data,request,plan);
  const body=buildRecord(db,s,{...item,source:'本地模拟，尚未实战'},sim);
  const {checks,grid,kills,total,leaks}=body.summary;
  console.log(id,kills+'/'+total,'漏',leaks,checks.join('/'),grid.join('/'));
  ensure(sim.eligible&&sim.main.resolved,'未通过基础复算 '+id);
  ensure(item.tags.includes('需复核')!==!!(sim.allPassed&&sim.grid.held===sim.grid.total),'压力测试结果已变，需复核标记 '+id);
  records.push({...body,id,revision:1,saved:v.built});
  if(featured[s.code])featured[s.code].push({title,description:notes,request,solution:sim});
}
db.close();
const outputs=[['library/examples.json',JSON.stringify(records,null,2)+'\n']];
for(const [code,cards] of Object.entries(featured)){
  const s=data.stages.find(s=>s.code===code);
  outputs.push(['results/'+code+'.html',viewer(data,s,cards,{request:cards[0].request})],
    ['results/'+code+'.svg',guideSVG(s,cards[0].solution,{commit:rev})]);
}
for(const [file,value] of outputs)writeFileSync(join(project,file),value);
