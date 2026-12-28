import {readFile,mkdir,writeFile,mkdtemp} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import {loadData} from '../src/load.js';
import {parseRequest} from '../src/request.js';
import {solve,stress} from '../solver.js';
import {viewer} from '../src/viewer.js';
import {guideSVG,gridLandmark,trainingLabel,skillLabel} from '../src/diagram.js';
import {arrows} from '../src/stage.js';

const help='用法  npm run solve:offline -- "1-7，最多4人，老干员，零漏怪" 或 node scripts/solve.mjs requests/1-7.json [--deep]';
async function main(){
  const argv=process.argv.slice(2);
  if(argv.includes('--help')){console.log(help);return;}
  const deep=argv.includes('--deep');
  const args=argv.filter(a=>a!=='--deep');
  if(args.length>1||args[0]?.startsWith('--'))throw Error(help);
  const arg=args[0]??'1-7，最多4人，老干员，零漏怪';
  const request=/\.json$/i.test(arg)?JSON.parse((await readFile(resolve(arg),'utf8')).replace(/^\uFEFF/,'')):parseRequest(arg);
  const db=loadData();
  console.log('快照',db.meta.commit.slice(0,8),'· 目标零漏怪。');
  const a=solve(db,request,deep?{budget:5200,finalists:88,solutions:5}:{budget:120,finalists:3,solutions:1});
  console.log('搜索',a.stage.code,a.stage.name,'·',a.available.length,'名干员，初筛',a.search.screened,'组，逐帧近似复核',a.search.checked,'组。');
  if(a.skipped.length)console.log('未纳入模型的干员',a.skipped.join('、'));
  const s=db.stages.find(s=>s.code===a.stage.code);
  for(const sol of a.solutions)sol.grid=stress(db,a.request,sol.plan);
  a.solutions.sort((x,y)=>Number(y.allPassed)-Number(x.allPassed)||y.grid.held-x.grid.held);
  const base=fileURLToPath(new URL('../results/runs/',import.meta.url));
  await mkdir(base,{recursive:true});
  const folder=await mkdtemp(join(base,s.code+'-'+new Date().toISOString().replace(/\D/g,'').slice(0,14)+'-'));
  const cards=[];
  for(const [i,sol] of a.solutions.entries()){
    const title='方案 '+(i+1)+' · '+sol.plan.length+' 人';
    const r=sol.main;
    console.log('\n'+title,'· 击杀',r.kills+'/'+r.total,'漏怪',r.leaks,'倒下',r.casualties.length,
      '· 专项检查',sol.held+'/'+sol.checks.length,'交叉测试',sol.grid.held+'/'+sol.grid.total);
    if(r.actions)for(const a of r.actions)console.log(a.at+' 秒',({deploy:'部署',skill:'开技',retreat:'撤退'})[a.action],a.name,a.cell,arrows[a.facing]??'',trainingLabel(r.steps[a.index]));
    else for(const p of r.steps)console.log(p.n,p.name,trainingLabel(p),p.cell,arrows[p.facing],gridLandmark(s,p),
      p.cost+' 费，约 '+p.at+' 秒',skillLabel(p),p.skillType==='AUTO'?p.skillName+' '+p.skillLevel+' 级':'');
    if(!sol.allPassed||sol.grid.held<sol.grid.total)console.log('基准过关，部分压力场景不满足条件。');
    const description=sol.allPassed&&sol.grid.held===sol.grid.total?'满足基准和本轮全部压力条件。':'基准满足约束，部分压力测试未通过。';
    cards.push({title,description,solution:sol});
    if(!r.actions)await writeFile(join(folder,'plan-'+(i+1)+'.svg'),guideSVG(s,sol,{commit:a.source}));
  }
  await writeFile(join(folder,'result.json'),JSON.stringify(a,null,2)+'\n');
  await writeFile(join(folder,'index.html'),viewer(db,s,cards,a));
  console.log('\n'+a.warning);
  if(!a.solutions.length){
    if(a.search.closest)console.log('最接近的粗筛记录',a.search.closest);
    process.exitCode=2;
  }
  console.log('离线结果',join(folder,'index.html'));
}
main().catch(error=>{console.error('求解已停止。'+error.message);process.exitCode=1;});
