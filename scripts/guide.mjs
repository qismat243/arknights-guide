import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {model} from '../catalog/db.mjs';
import {loadData} from '../src/load.js';
import {replay,stress} from '../solver.js';
import {guideSVG} from '../src/diagram.js';
import {collectedViewer} from './collection.mjs';
import {prepareStage} from '../src/stage.js';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';

const root=new URL('../',import.meta.url);
const read=async name=>JSON.parse((await readFile(new URL('requests/'+name+'.json',root),'utf8')).replace(/^\uFEFF/,''));
const db=loadData(),ctx=prepareStage(db,'1-7');
const plans=await read('replay-1-7');
const info={
  low:['四人 · 全三星','推荐先试这一套。两名狙击分守上下两路，米格鲁卡住汇合点，史都华德补法术伤害。'],
  three:['三人 · 全朝右','三人都朝右。能天使和杰西卡带一技能，蛇屠箱负责阻挡，不开技能。'],
  auto:['四人 · 不带手动技能','黑角没有技能，其余三人都带自动触发的一技能。']
};
const out=[],cards=[];
for (const [variant,[title,description]] of Object.entries(info)){
  const req=await read('1-7-'+variant);
  const a=replay(db,req,plans[variant]);
  a.grid=stress(db,req,plans[variant]);
  if(!a.eligible||!a.allPassed||a.grid.held!==a.grid.total)
    throw Error(title+' 未通过复算，旧图保留，不以新版本覆盖。请重新求解。');
  assert.equal(a.main.total,41,'本关出怪数已变，请重新校准');
  cards.push({variant,title,description,request:req,solution:a});
  const svg=guideSVG(ctx.s,a,{variant,commit:db.meta.commit});
  out.push(['results/1-7-'+variant+'.svg',svg]);
  console.log(title,'击杀',a.main.kills,'漏怪',a.main.leaks,'专项检查',a.held+'/'+a.checks.length,'交叉测试',a.grid.held+'/'+a.grid.total);
}
const audit={format:'idle-curated/2',source:db.meta.commit,model,stage:ctx.s.code,
  counts:ctx.counts,notes:'按固定候选复核。来自模型估算，尚未在客户端验证。',cards};
out.push(['results/1-7-audit.json',JSON.stringify(audit,null,2)+'\n']);
out.push(['index.html',collectedViewer(db,ctx.s,cards)]);
if(process.argv.includes('--png')){
  const require=createRequire(import.meta.url);
  let sharp;
  try{sharp=require('sharp');}catch{throw Error('生成 PNG 需可选库 sharp。可去掉 --png，仅生成 HTML、SVG 和报告。');}
  for(const [name,body] of [...out])if(name.endsWith('.svg')){
    out.push([name.replace('.svg','.png'),await sharp(Buffer.from(body)).png().toBuffer()]);
  }
}
await mkdir(new URL('results/',root),{recursive:true});
for (const [name,body] of out)await writeFile(new URL(name,root),body);
console.log('已生成离线动态回放 index.html 和 results/ 下的报告。');
