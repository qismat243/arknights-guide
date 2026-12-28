import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadData} from '../src/load.js';
import {roster,training,profiles} from '../src/roster.js';
import {prepareStage,timeline,rangeCells,tileAt,tileFits,label,cellId,walk} from '../src/stage.js';
import {parseRequest} from '../src/request.js';
import {recording,frameAt,parseTime,clockText} from '../src/playback.js';
import {simulate,physical,arts,naturalSchedule,planUnits} from '../battle-sim.js';
import {replay,solve,stress} from '../solver.js';
import {validateSnapshot,enemyRecord,normalLevel} from '../scripts/normalize.mjs';
import {stressGrid} from '../src/checks.js';
import {viewer} from '../src/viewer.js';

const read=f=>JSON.parse(readFileSync(new URL('../'+f,import.meta.url),'utf8'));
const db=loadData(),ctx=prepareStage(db,'1-7'),s=ctx.s,plans=read('requests/replay-1-7.json');
const {ops}=roster(db,s,{}),get=n=>ops.find(o=>o.name===n);
const step=(name,row,col,facing)=>({name,row,col,facing});
test('数据清单与版本完整，所有模型可实例化',()=>{
  assert.equal(db.operators.length,db.meta.operatorCount);
  assert.equal(db.meta.commit.length,40);
  assert.deepEqual(db.meta.stageCodes,db.stages.map(x=>x.code));
  assert.equal(ops.length,Object.keys(profiles).length);
  assert.equal(validateSnapshot(db),true);
  const copy=structuredClone(db);
  copy.enemies=copy.enemies.filter(x=>x.id!==ctx.events[0].id);
  assert.throws(()=>validateSnapshot(copy),/模板/);
  assert.throws(()=>prepareStage(copy,'1-7'),/缺失/);
  assert.throws(()=>normalLevel({a:{code:'1-7',difficulty:'NORMAL',levelId:'A'},b:{code:'1-7',difficulty:'NORMAL',levelId:'B'}},'1-7'),/歧义/);
});
test('敌人高等级继承，零值覆盖生效',()=>{
  const val=v=>({m_value:v,m_defined:true});
  const row=enemyRecord({Key:'a',Value:[
    {level:1,enemyData:{attributes:{def:val(0),moveSpeed:{m_defined:false,m_value:0}}}},
    {level:0,enemyData:{name:val('test'),attributes:{def:val(4),moveSpeed:val(1.1)}}}
  ]});
  assert.equal(row.levels[1].attributes.def,0);assert.equal(row.levels[1].attributes.moveSpeed,1.1);assert.equal(row.levels[1].name,'test');
});
test('1-7 普通共 41 个敌人、6 种、60750 生命，最后一批原始时间为 118 秒',()=>{
  assert.deepEqual(ctx.counts,{'源石虫·α':23,'暴徒':4,'士兵':7,'鸡尾酒投掷者':4,'持盾刀兵':1,'拾荒者':2});
  assert.equal(ctx.events.reduce((n,e)=>n+e.enemy.maxHp,0),60750);
  assert.equal(ctx.total,41);assert.equal(ctx.events[0].rawTime,6);assert.equal(ctx.events.at(-1).rawTime,118);
  assert.equal(timeline(s).at(-1).time,120.2);
  assert.equal(ctx.events[0].enemy.moveSpeed*s.options.moveMultiplier,.5);
  assert.equal(ctx.events.find(x=>x.enemy.name==='鸡尾酒投掷者').enemy.radius,1.75);
  assert.equal(new Set(ctx.events.map(x=>x.path.map(p=>p.id).join())).size,4);
  for(const e of ctx.events){
    assert.equal(tileAt(s,e.path[0].row,e.path[0].col).tileKey,'tile_start');
    assert.equal(label(s,e.path.at(-1)),'A4');
    assert.ok(e.path.some(p=>label(s,p)==='C4'));
    assert.ok(e.path.every(p=>tileAt(s,p.row,p.col).passableMask==='ALL'));
  }
  assert.equal(prepareStage(db,'1-1').total,33);
});
test('拒算不支持的关卡、地形、随机与断路',()=>{
  assert.throws(()=>prepareStage(db,'2-10'),/仅导入/);
  assert.throws(()=>prepareStage(db,'4-4'),/未下载/);
  assert.throws(()=>walk(s,{row:0,col:0},{row:3,col:0}),/不可通行/);
  const edited=structuredClone(s);edited.waves[0].fragments[1].actions[0].randomType='RANDOM';
  assert.throws(()=>timeline(edited),/分支/);
  const clipped=structuredClone(db);
  clipped.stages.find(x=>x.code==='1-7').extra.push('unknown');
  assert.throws(()=>prepareStage(clipped,'1-7'),/未建模/);
});
test('从地图左上角数坐标，基准朝右和四向旋转一致',()=>{
  assert.equal(label(s,{row:6,col:0}),'A1');
  assert.equal(label(s,s.devices[0]),'D4');
  assert(!tileFits(s,get('米格鲁'),3,3));
  assert(tileFits(s,get('米格鲁'),3,2));
  assert(!tileFits(s,get('克洛丝'),3,2));
  assert(tileFits(s,get('克洛丝'),4,1));
  for(const [dir,y,x] of [['E',3,3],['W',3,1],['N',4,2],['S',2,2]]){
    const m=rangeCells(s,db.ranges['1-1'],3,2,dir);
    assert.equal(m.size,2);assert.ok(m.has(cellId(s,y,x)));
  }
});
test('精英、天赋、技能等级和部署费用按所选练度计算',()=>{
  const beginner=training(db.operators.find(o=>o.name==='克洛丝'),{elite:0,level:1,skillLevel:7});
  assert.equal(beginner.stats.atk,154);assert.equal(beginner.skill.level,4);
  assert.equal(get('克洛丝').stats.atk,343);assert.equal(get('克洛丝').skill.sp,4);assert.equal(get('克洛丝').skill.params.times,2);
  assert.equal(get('米格鲁').stats.block,3);assert.equal(get('芬').stats.cost,10);
  assert.equal(get('黑角').level,30);assert.equal(get('黑角').elite,0);assert.equal(get('黑角').skill,null);
  assert.equal(physical(100,180),5);assert.equal(arts(100,20),80);
  assert.deepEqual(naturalSchedule(s,plans.low.map(p=>get(p.name))),[1,12,30,48]);
  assert.deepEqual(naturalSchedule(s,planUnits(ctx,ops,plans.low.map((p,i)=>({...p,earliest:[3,4,42,48][i]})))),[3,12,42,48]);
});
test('中文短句能提取实际条件，歧义、越界、冲突都显式报错',()=>{
  assert.deepEqual(parseRequest('1-7，最多 4 人，老干员，零漏怪'),{stage:'1-7',maxOperators:4,maxLeaks:0});
  const q=parseRequest('普通1-7，最多四人，四星及以下，精一40级，技能七级，禁用克洛丝、医疗，必带米格鲁，50秒内摆完，摆完挂机');
  assert.deepEqual(q.banClasses,['MEDIC']);assert.deepEqual(q.required,['米格鲁']);assert.equal(q.skillLevel,7);
  assert.equal(q.maxRarity,4);assert.equal(q.finishBy,50);
  assert.throws(()=>parseRequest('1-7，最多三人，最多四人'),/冲突/);
  assert.throws(()=>parseRequest('1-7，给我最牛的'),/未识别/);
  assert.throws(()=>roster(db,s,{free:true}),/无法识别/);
  assert.throws(()=>roster(db,s,{level:0}),/等级/);
  assert.throws(()=>roster(db,s,{required:['芬'],exclude:['芬']}),/冲突/);
  assert.throws(()=>roster(db,s,{training:{'不存在':{level:4}}}),/未知干员/);
  assert.throws(()=>roster(db,s,{elite:1,training:{'芬':{elite:2}}}),/超过/);
  const custom=roster(db,s,parseRequest('1-7，必带能天使精二40级，米格鲁精一30级，部署后挂机'));
  assert.equal(custom.ops.find(o=>o.name==='能天使').elite,2);
  assert.equal(custom.ops.find(o=>o.name==='杰西卡').elite,1);
  assert.equal(custom.ops.find(o=>o.name==='米格鲁').level,30);
  assert.throws(()=>roster(db,s,{maxOperators:1,required:['芬','克洛丝']}),/超过/);
  assert.throws(()=>roster(db,s,{required:['米格鲁'],allowManualEquipped:false}),/冲突/);
  assert.throws(()=>roster(db,s,{maxLeaks:1}),/零漏怪/);
});
test('拒绝越界、重复、隐含操作、技能错配与超过预算的计划',()=>{
  const x=plans.low[0];
  assert.throws(()=>simulate(ctx,ops,[x,x]),/重复干员/);
  assert.throws(()=>simulate(ctx,ops,[x,{...x,name:'安德切尔'}]),/重复站位/);
  assert.throws(()=>simulate(ctx,ops,[{...x,row:8}]),/非法/);
  assert.throws(()=>simulate(ctx,ops,[{...x,facing:'north'}]),/朝向/);
  assert.throws(()=>simulate(ctx,ops,[{...x,skillId:'wrong'}]),/不支持/);
  assert.throws(()=>simulate(ctx,ops,[{...x,activate:true}]),/仅允许部署/);
  assert.throws(()=>replay(db,{stage:'1-7',maxCost:57},plans.low),/总费用/);
  assert.throws(()=>replay(db,{stage:'1-7',finishBy:47},plans.low),/摆完时间/);
  assert.throws(()=>replay(db,{stage:'1-7',maxOperators:3},plans.low),/人数/);
  assert.throws(()=>replay(db,{stage:'1-7',required:['芬']},plans.low),/必带/);
});
test('空队、纯医疗与显著晚放不会得到零漏怪的假阳性',()=>{
  const empty=simulate(ctx,ops,[]);assert.equal(empty.leaks,41);assert.equal(empty.lives,0);
  assert.equal(empty.kills,0);assert(!empty.perfect);assert(empty.firstLeak>29&&empty.firstLeak<30);
  const medic=simulate(ctx,ops,[step('安赛尔',4,1,'E')]);assert.equal(medic.kills,0);
  const late=simulate(ctx,ops,plans.low,{delay:25});assert.equal(late.leaks,2);assert.equal(late.lives,8);
  assert.equal(late.kills,39);assert(!late.perfect);
  assert.equal(simulate(ctx,ops,plans.low,{delay:5}).perfect,true);
});
test('压力网格有 96 个不同参数组合',()=>{
  assert.equal(new Set(stressGrid().map(x=>JSON.stringify(x))).size,96);
});
for(const [key,plan] of Object.entries(plans))test('复算 '+key+' 的战果、伤害守恒、自动技能、部署顺序与逐帧守恒',()=>{
  const q=read('requests/1-7-'+key+'.json'),a=replay(db,q,plan),r=a.main;
  assert(a.allPassed&&a.eligible);assert.deepEqual(r.casualties,[]);assert.equal(r.kills,41);
  assert.equal(r.leaks,0);assert.equal(r.lives,10);assert.equal(r.remaining,0);
  assert.deepEqual(r.steps.map(p=>p.at),{low:[1,12,30,48],three:[4,16,37],auto:[1,15,29,47]}[key]);
  assert.equal(new Set(r.resultEnemies.map(e=>e.n)).size,41);
  assert.equal(r.units.reduce((n,x)=>n+x.kills,0),41);
  assert(Math.abs(r.units.reduce((n,x)=>n+x.damage,0)-60750)<=2);
  assert.equal(a.manualActions,0);
  assert.equal(a.held,18+plan.length);
  for(const [i,x] of r.steps.entries()){
    assert(x.dp>=x.cost);if(x.skillType!=='AUTO')assert.equal(r.units[i].casts,0);
    else assert(r.units[i].casts>0);
  }
  const m=recording(db,q,plan);
  assert.equal(frameAt(m,999).kills,41);assert.equal(frameAt(m,0).dp,10);
  assert(m.track.hits.length>50);
  let last=0;
  for(const f of m.track.frames){
    assert(f.kills>=last && f.dp>=0 && f.dp<=99);last=f.kills;
    assert.equal(f.spawned,f.kills+f.leaks+f.foes.length);
    f.allies.forEach((u,i)=>{if(u)assert(u[1]>=0&&u[1]<=m.units[i].stats.block);});
    for(const e of f.foes)assert(e[1]>=0&&e[1]<11&&e[2]>=0&&e[2]<7&&e[3]>0);
  }
  const g=stress(db,q,plan);assert.equal(g.held,96);assert.equal(g.total,96);
});
test('跳到 00:30、01:26、结算、再回拨均指向同一帧',()=>{
  const m=recording(db,{stage:'1-7'},plans.low);
  const f=frameAt(m,86);assert.equal(f.kills,17);assert.equal(f.foes.length,12);
  assert.equal(frameAt(m,29.99).allies.filter(Boolean).length,2);
  assert.equal(frameAt(m,30).allies.filter(Boolean).length,3);
  assert.equal(frameAt(m,48).dp,0);assert.equal(frameAt(m,-3).tick,0);
  assert.equal(frameAt(m,m.duration).kills,41);assert.equal(frameAt(m,parseTime('1:26')),f);
  assert.equal(parseTime('80'),80);assert.equal(parseTime('01：20'),80);assert.equal(parseTime('80.5秒'),80.5);
  assert.equal(clockText(86),'01:26');assert(Number.isNaN(parseTime('1:60')));assert(Number.isNaN(parseTime('abc')));
});
test('换名单，限制星级、必带、禁用及摆完时间后独立搜索并复算',()=>{
  const q=parseRequest('1-7，最多4人，老干员，零漏怪，禁用克洛丝，必带史都华德，四星及以下，50秒内摆完');
  const a=solve(db,q,{budget:370,finalists:6});
  assert(a.solutions.length&&a.search.screened<=370);
  for(const x of a.solutions){
    assert(x.eligible&&x.main.perfect&&x.plan.length<=4&&x.main.steps.at(-1).at<=50);
    assert(Math.max(...x.stars)<=4&&x.plan.some(p=>p.name==='史都华德')&&!x.plan.some(p=>p.name==='克洛丝'));
    assert.deepEqual(replay(db,q,x.plan).main,x.main);
  }
  assert.match(viewer(db,s,a.solutions.map(solution=>({title:'方案',solution})),a),/id="scrubber"/);
});
test('搜索失败返回空集合，不能把近似失败记录包装成方案',()=>{
  for(const q of [{stage:'1-7',allow:['芬']},{stage:'1-7',maxCost:2},{stage:'1-7',finishBy:1,required:['米格鲁']}]){
    const a=solve(db,q,{budget:40,finalists:2});assert.deepEqual(a.solutions,[]);
    assert.match(viewer(db,s,[],a),/未找到/);
  }
});
