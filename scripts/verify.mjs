import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {loadData} from '../src/load.js';
import {prepareStage} from '../src/stage.js';
import {roster} from '../src/roster.js';
import {simulate} from '../battle-sim.js';
import {replay,stress} from '../solver.js';
import {guideSVG} from '../src/diagram.js';
import {collectedViewer} from './collection.mjs';
import {verifyPublished} from './check-published.mjs';
const text=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const json=name=>JSON.parse(text(name));
const db=loadData(),ctx=prepareStage(db,'1-7'),jobs=json('requests/replay-1-7.json');
const audit=json('results/1-7-audit.json');
assert.equal(audit.source,db.meta.commit,'数据已更新，请复核预置方案');
assert.deepEqual(audit.counts,ctx.counts);assert.equal(audit.cards.length,3);
const eq=(a,b,msg)=>assert(JSON.stringify(a)===JSON.stringify(b),msg);
for (const c of audit.cards){
  const req=json('requests/1-7-'+c.variant+'.json'),plan=jobs[c.variant];
  assert.deepEqual(req,c.request);
  const result=replay(db,req,plan);
  result.grid=stress(db,req,plan);
  eq(c.solution,result,c.title+' 与当前求解器的结果不一致，需重新生成攻略');
  assert(result.eligible&&result.allPassed&&result.grid.held===result.grid.total);
  assert.equal(text('results/1-7-'+c.variant+'.svg').trim(),
    guideSVG(ctx.s,result,{commit:audit.source,variant:c.variant}).trim());
  // Cost sensitivity, without inventing accompanying changes to attack or defense.
  const {ops}=roster(db,ctx.s,req);
  const cnt=3**plan.length;let ok=0;
  for(let i=0;i<cnt;i++){
    const pool=ops.map(o=>{
      const j=plan.findIndex(x=>o.name===x.name);
      return j<0?o:{...o,stats:{...o.stats,cost:o.stats.cost-Math.floor(i/(3**j))%3}};
    });
    const r=simulate(ctx,pool,plan);
    if(r.perfect&&r.casualties.length===0)ok++;
  }
  assert.equal(ok,cnt,c.title+' 在费用扰动下有失败记录');
  console.log(c.title,'复核一致，专项',result.held,'交叉',result.grid.held,'费用组合',ok+'/'+cnt);
}
const html=text('index.html');
verifyPublished('index.html',db.meta.commit,audit.cards);
if(process.argv.includes('--check-renderer'))assert.equal(html.trim(),collectedViewer(db,ctx.s,audit.cards).trim(),'回放与源码或快照不一致，请运行 npm run guide');
assert(html.includes('id="scrubber"')&&html.includes('id="kill-grid"')&&html.includes('id="adjust-form"'));
assert(!/<script[^>]*\ssrc=|<link[^>]*rel="stylesheet"/i.test(html),'离线回放不应使用外部依赖');
console.log('已核对页面、每轮模拟和布阵图。快照',db.meta.commit);
