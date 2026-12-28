// Re-run both sides of the topic filter using independent, disposable data.
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {call} from '../ai/tools.mjs';
import {topicVersion} from '../showcase/headline.js';

const file=p=>new URL('../'+p,import.meta.url);
const read=p=>JSON.parse(readFileSync(file(p),'utf8'));
const verify=process.argv.includes('--verify');
const usingCache=process.argv.includes('--from-cache')&&!verify;
const dir=mkdtempSync(join(tmpdir(),'ark-topic-check-'));
if(!usingCache)process.env.ARK_SHOWCASE=join(dir,'runs');
process.env.ARK_LIBRARY=join(dir,'library');
process.env.ARK_HOME=join(dir,'profiles');
try{
  const runs=[];
  for(const input of ['requests/H8-4-precision.json','requests/H6-2-hunt.json','requests/H6-2-classic-hunt.json']){
    const args=read(input);
    const r=await call('hunt',{...args,force:!usingCache});
    if(usingCache)assert(r.alreadyRanked,'找不到匹配的历史结果');
    else assert(!r.alreadyRanked);
    const {cores,...stats}=r.stats;
    assert(!r.rendered&&stats.rendered===0);
    if(r.stage==='H8-4'){
      assert(stats.generated===args.budget&&stats.coarsePass>0);
      assert.equal(r.state,'no_headline');
      assert.equal(stats.themeCoarse,0);
      assert.equal(stats.causalTested+stats.compared+stats.verified,0);
      assert.equal(r.winner,null);
    }else{
      const proof=read(input.includes('classic')?'results/H6-2-classic-audit.json':'results/H6-2-audit.json');
      assert.equal(r.stage,'H6-2');
      assert.equal(r.run,proof.run);
      assert.equal(r.winner.key,proof.item);
      assert(!r.winner.usedPreset&&stats.seeded===0);
      assert.equal(stats.generated,stats.gridAvailable);
      assert.equal(stats.shortlisted,1);
      assert.equal(r.winner.extra.held,proof.checks.holdout.held);
      assert.equal(r.winner.needsReview,true);
      const x=await call('hunt_read',{run:r.run});
      assert.deepEqual(x.item.plan,proof.plan);
      assert.deepEqual(x.item.headline,proof.headline);
      assert.deepEqual(x.item.proof,proof.controls);
      if(input.includes('classic'))assert.deepEqual(x.item.actions,proof.actions);
    }
    runs.push({input,stage:r.stage,ref:r.ref,run:r.run,state:r.state,stats,winner:r.winner?.key??null});
    console.log(r.stage,r.state,r.run,stats.generated,stats.coarsePass,stats.shortlisted,r.elapsedMs+' ms');
  }
  const path='results/selection-05.json';
  const doc={topicVersion,runs,rendered:false,playtest:'unverified',
    note:'三批输入相互独立。H8-4 测试混编高光能否绕过筛选。H6-2 固定三人、技能和同一排，穷举指定离散网格，再局部细调。未搜索所有阵容。'};
  if(verify)assert.deepEqual(doc,read(path));
  else writeFileSync(file(path),JSON.stringify(doc,null,2)+'\n');
  const fire=read('requests/H7-4-hunt.json'),proof=read('results/H7-4-audit.json');
  const current=read('catalog.lock.json').active;
  for(const ref of new Set([fire.ref,current])){
    const r=await call('hunt',{...fire,ref,force:!usingCache});
    const x=await call('hunt_read',{run:r.run});
    assert.equal(r.winner.key,proof.key);
    assert.deepEqual(x.item.plan,proof.plan);assert.deepEqual(x.item.actions,proof.actions);
    assert.deepEqual([r.stats.generated,r.stats.legal,r.stats.coarsePass,r.stats.timing,r.stats.timingPass,r.stats.shortlisted,r.stats.rendered],
      [4800,4800,17,72,63,1,0]);
    assert(!r.rendered&&x.item.needsReview&&r.winner.signal.hits===3);
    console.log(r.stage,r.run,ref.slice(0,8),r.stats.generated,r.stats.coarsePass,r.stats.timingPass,r.stats.shortlisted,r.elapsedMs+' ms');
  }
}finally{
  rmSync(dir,{recursive:true,force:true});
}
