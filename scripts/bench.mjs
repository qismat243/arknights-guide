// Reproducible timing. Isolate private guides and measure complete API calls,
// including opening SQLite. Pure numerical timing, no player export.
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir,cpus} from 'node:os';
import {spawnSync} from 'node:child_process';
import {call} from '../ai/tools.mjs';
import {model,project} from '../catalog/db.mjs';
import {PATRIOT_MODEL} from '../patriot/data.mjs';
import assert from 'node:assert/strict';
process.env.ARK_LIBRARY=mkdtempSync(join(tmpdir(),'ark-speed-'));
process.env.ARK_HOME=join(process.env.ARK_LIBRARY,'profiles');
const lock=JSON.parse(readFileSync(join(project,'catalog.lock.json'),'utf8')),ref=lock.examples??lock.active;
const fastOnly=process.argv.includes('--quick');
const cases=[
  '7-18，最多3人，少人优先','1-7，最多4人，三星及以下',
  '7-18，最多2人，允许地雷','SK-1，自忍，观赏优先','1-7，单人','1-7，能天使单核，最多3人'
];
const rows=[];
for(const [i,text] of cases.entries()){
  for(const mode of ['cached','fresh',...(!fastOnly&&i<2?['deep']:[]),'cli']){
    const params={text,ref,solutions:1,exportReplay:false,save:mode==='cli',effort:mode==='deep'?'deep':'fast',useLibrary:mode!=='fresh'};
    const samples=[];
    const repeats=fastOnly?1:mode==='cli'||mode==='deep'?3:5;
    for(let k=0;k<repeats;k++){
      const start=performance.now();
      let out;
      if(mode==='cli'){
        const p=spawnSync(process.execPath,['ai/cli.mjs','solve','--stdin'],{
          input:JSON.stringify(params),cwd:project,encoding:'utf8',timeout:60000,windowsHide:true});
        assert.equal(p.status,0,p.stderr||p.stdout);out=JSON.parse(p.stdout);
      }else out=await call('solve',params);
      const ms=Math.round((performance.now()-start)*10)/10;
      assert.equal(out.state,'candidate',mode+' '+text);
      assert.equal(out.search.cacheHit,mode==='cli'||mode==='cached');
      assert.equal(out.solutions[0].summary.leaks,0);
      const a=out.solutions[0];
      assert.equal(out.replay,undefined);
      samples.push({ms,screened:out.search.screened,checked:out.search.checked,kills:a.summary.kills,checks:a.summary.checks,
        grid:a.summary.grid,source:a.origin?.id??a.title});
    }
    const sorted=samples.map(s=>s.ms).sort((a,b)=>a-b);
    const median=sorted[Math.floor(sorted.length/2)];
    rows.push({text,mode,median,range:[sorted[0],sorted.at(-1)],samples});
    console.log(text,mode,median+' ms',sorted.join(' / '),samples[0].source);
  }
}
const report={ref,model,patriot:PATRIOT_MODEL,node:process.version,cpu:cpus()[0].model.trim(),unit:'ms',
 scope:'本地串行测试。cached 与 fresh 各 5 次，deep 与独立 Node CLI 各 3 次。接口包含打开数据库、候选计算，不导出 HTML，CLI 包含进程启动和存档去重。未计网络、页面打开、聊天等待或新增机制开发。fresh 关闭攻略复用。deep 使用较大预算和存档种子，重新跑压力场景。',rows};
if(!fastOnly&&process.argv.includes('--save'))writeFileSync(join(project,'results','bench-headless.json'),JSON.stringify(report,null,2)+'\n');
