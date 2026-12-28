import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openDB,store,project} from '../catalog/db.mjs';
import {readPins,pinnedCatalog} from '../catalog/pinned.mjs';
import {parseBox,rosterBook} from '../crew/format.mjs';
import {saveBox,readBox,listBoxes,revertBox,forgetBox} from '../crew/store.mjs';
import {createLogin} from '../crew/skland.mjs';
import {chooseProfile,activeId,localPath,runAs} from '../crew/home.mjs';
import {portraitIndex,saveSheets,readSheet} from '../crew/portraits.mjs';
import {modelAccess,validateAdvice} from '../ai/tactics.mjs';
import {getRecord} from '../library/archive.mjs';
import {rehearsal} from '../guideplay/tracks.mjs';
import {publishTrack} from '../guideplay/shareable.mjs';
import {call} from '../ai/tools.mjs';
import {createHub} from '../scripts/hub.mjs';
import {xlsxRows} from '../crew/xlsx.mjs';
import {updateChoice,updateState} from '../crew/control.mjs';
import {sceneForTrio} from '../frost/potential.mjs';
import {classicPreset} from '../frost/classic.mjs';
import {compileFrost,prepareFrost} from '../frost/engine.mjs';

const tmp=mkdtempSync(join(tmpdir(),'ark-sandbox-'));
process.env.ARK_HOME=join(tmp,'players');
process.env.ARK_LIBRARY=join(tmp,'guest');
process.env.ARK_SHOWCASE=join(tmp,'runs');
const db=existsSync(join(store,'catalog.sqlite'))?openDB():null;
const use=db?test:test.skip;
after(()=>{db?.close();rmSync(tmp,{recursive:true,force:true,maxRetries:3})});
const row=(name,more={})=>({name,level:80,elite:2,potential:1,trust:100,skillLevel:7,...more});
const sample=[row('白金',{level:65}),row('能天使',{level:90}),row('蓝毒')];
const scan=sample.map(o=>({...o,skillLevel:null,trust:null,observed:true,unconfirmed:true}));
const save=(ops,label='合成测试档案')=>saveBox(db,{label,server:'B服',operators:ops});

test('三个数据版本的文件清单都能从差量锁复原，错误的行提前拒绝',()=>{
  const lock=pinnedCatalog(),pins=readPins(lock);
  for(const a of lock.versions){
    assert.equal(pins.get(a.rev).digest,a.manifest);
    assert.equal(pins.get(a.rev).files.length,a.files);
  }
  let s=readFileSync(join(project,'catalog','files.lock'),'utf8');
  assert.throws(()=>readPins(lock,s.replace(/(\n[0-9a-f]{40} )\d+ /,'$1-2 ')),/长度/);
});
test('模型仅接收必要条件，拒绝多余字段、额外人选及伪造战斗结论',async()=>{
  const data={strategies:[{preset:'snipers',prefer:'few',required:['白金'],exclude:[],extras:'零漏怪',maxOperators:3,reason:'同排清理两路'}],missing:[]};
  const task={provider:'deepseek',stage:'H6-2',idea:'全狙击，带白金',nickname:'测试昵称',operators:sample};
  let prompt;
  const invoke=modelAccess({drivers:{deepseek:async x=>{prompt=x.prompt;return JSON.stringify(data)}}});
  const info=await invoke('key',{provider:'deepseek',value:'fixture-only'});
  assert(!JSON.stringify(info).includes('fixture-only'));
  const plan=await invoke('advise',task);assert.equal(plan.strategies[0].preset,'snipers');
  for(const value of ['测试昵称','fixture-only','蓝毒','能天使'])assert(!prompt.includes(value));
  assert.throws(()=>validateAdvice(JSON.stringify({...data,kills:36}),task),/未知字段/);
  data.strategies[0].required=['蓝毒'];assert.throws(()=>validateAdvice(JSON.stringify(data),task),/未指定/);
  await assert.rejects(invoke('advise',{...task,idea:'password=fixture'}),/凭据/);
});

use('截图导入区分携带的技能和技能等级，原始形态不代表未解锁模组',()=>{
  const b=rosterBook(db);
  const csv='截图序号,干员名称,精英化等级,等级,潜能等级,截图显示技能,截图显示模组分支,通用技能等级,信赖\r\n1,能天使,2,80,1,S3,原始,,\r\n1,逻各斯,2,85,3,S3,Δ,,';
  const a=parseBox(b,csv);assert.equal(a.operators.length,2);assert.equal(a.unknownSkills,2);
  assert.equal(a.operators.find(t=>t.name==='逻各斯').shownModule,'D');
  assert(a.operators.every(t=>t.observed&&t.unconfirmed&&t.shownSkill===3&&!Object.keys(t.modules).length));
  assert.deepEqual(parseBox(b,JSON.stringify(a)).operators,a.operators);
  const clean=parseBox(b,{own_opers:[{...sample[0],ignored:'discard-me'},{name:'未招募',own:false},sample[0],row('能天使',{level:99}),row('蓝毒',{elite:0,level:1,shownSkill:2})]});
  assert.equal(clean.absent,1);assert.equal(clean.skipped.length,3);assert.equal(clean.operators.length,1);
  assert(!JSON.stringify(clean).includes('discard-me'));
  assert.throws(()=>xlsxRows(Buffer.from('invalid')),/XLSX/);
});
use('隔离本机档案、修订和访客，不让旧标签页覆盖新数据',async()=>{
  const p=save([sample[0]]),q=save([sample[2]]);
  const res=await Promise.all([p,q].map(x=>runAs(x.id,()=>call('player_operators',{}))));
  assert.deepEqual(res.map(x=>x.items[0].name),['白金','蓝毒']);
  const newer=saveBox(db,{id:p.id,revision:1,mode:'merge',operators:[sample[2]],activate:false});
  assert.equal(newer.count,2);assert.equal(activeId(),q.id);
  assert.throws(()=>saveBox(db,{id:p.id,revision:1,operators:sample}),/已更新/);
  assert.equal(revertBox(p.id,2).count,1);
  assert.equal(await runAs(null,async()=>(await call('player_status')).active),false);
  chooseProfile(null);assert.equal((await call('player_status')).active,false);
  await assert.rejects(call('plan_check',{stage:'H7-4'}),/导入/);
  assert.throws(()=>chooseProfile('../outside'));
});
use('个人截图只限本档案，移除档案时删除私有副本且保留源文件',()=>{
  const p=save([sample[0]]),id=readBox().operators[0].id,path=join(tmp,'portrait.jpg');
  writeFileSync(path,Buffer.from([255,216,255,0,1,255,217]));
  assert.throws(()=>saveSheets(readBox(),[{path,regions:[[id,.8,0,.4,.2]]}]),/边界/);
  assert.equal(saveSheets(readBox(),[{path,regions:[[id,.1,.1,.2,.2]]}]),1);
  assert.equal(portraitIndex(p.id)[id][0],0);assert.equal(readSheet(p.id,0).length,7);
  const other=save([sample[2]]);
  assert.throws(()=>readSheet(other.id,0),/没有/);assert.throws(()=>readSheet(p.id,-1));
  forgetBox(p.id,1);assert.throws(()=>readSheet(p.id,0));assert(existsSync(path));
});

use('扫码走模拟 B 服角色，预览时已销毁会话，不保存完整账号或凭据',async()=>{
  const account='34000382716',nickname='模拟角色',apiRow={charId:'char_103_angel',level:78,evolvePhase:2,potentialRank:2,mainSkillLvl:7,favorPercent:104,skills:[{id:'skchr_angel_3',specializeLevel:2}]};
  let ended=0;
  const connect=async()=>({
    start:async()=>({scanId:'fixture',scanUrl:'hypergryph://scan_login?scanId=fixture'}),
    check:async()=>({state:'authorized',bindings:{list:[{appCode:'arknights',bindingList:[{uid:account,channelMasterId:'2',nickName:nickname,channelName:'bilibili'}]}]}}),
    player:async uid=>({status:{uid},chars:[apiRow],secret:'only-in-session'}),
    end:async()=>{ended++}
  });
  const auth=createLogin({connect});
  const first=await auth.call('start');assert(first.qr.length);assert(!first.scanUrl);
  const step=await auth.call('poll',first);assert.equal(step.roles.length,1);assert.equal(step.roles[0].server,'B服');
  assert(!JSON.stringify(step).includes(account));
  await assert.rejects(auth.call('select',{id:first.id,role:'bad-key'}));
  const view=await auth.call('select',{id:first.id,role:step.roles[0].key});
  assert.equal(ended,1);assert.equal(view.operators[0].potential,3);assert.equal(view.operators[0].mastery[2],2);
  const saved=await auth.call('save',{id:first.id});assert.equal(saved.state,'saved');
  const raw=readFileSync(localPath(saved.profile.id,'box.json'),'utf8');
  assert(!raw.includes(account)&&!raw.includes('only-in-session'));
  await assert.rejects(auth.call('save',{id:first.id}),/已结束/);await auth.stop();
});

use('未知项只影响本轮推演，缺失模组、冲突条件和非法部署不会通过',async()=>{
  save(scan);
  const a=readBox(),base={stage:'H6-2',preset:'snipers',noModules:true,source:'personal'};
  assert.equal((await call('plan_check',base)).ready,false);
  assert.equal((await call('plan_check',{...base,assumption:'standard'})).ready,true);
  assert.equal((await call('plan_check',{...base,stage:'H7-4',preset:'open',noModules:false,assumption:'specialized'})).ready,false);
  assert.equal(a.digest,readBox().digest);
  await assert.rejects(call('plan_check',{...base,allow:['蓝毒'],locked:true,exclude:['蓝毒']}));
  await assert.rejects(call('plan_check',{...base,required:['塞雷娅']}),/未拥有/);
  await assert.rejects(call('plan_check',{...base,idea:'1-7，自忍'}),/关卡/);
  await assert.rejects(call('plan_check',{...base,preset:'idle',idea:'同排'}),/手动/);
  assert.equal((await call('plan_check',{...base,preset:'idle',assumption:'standard'})).ready,true);
  const d=sceneForTrio(db,undefined,{noModules:true,training:{蓝毒:{level:55,skillLevel:7}}});
  assert.equal(d.pool.B.level,55);assert.equal(d.pool.B.cycle,76);assert(d.pool.B.atk<610);
  assert.throws(()=>prepareFrost(compileFrost(d,{roster:'BEP'}),classicPreset),/技能未就绪/);
  assert.throws(()=>sceneForTrio(db,undefined,{noModules:true,training:{白金:{level:81}}}),/等级/);
});

use('只保存核验通过的五步，手机可单独播放，其他干员及个人标识不会导出',async()=>{
  const first=save([row('白金',{skillLevel:null,trust:null}),row('能天使',{level:90,skillLevel:null,trust:null}),row('蓝毒',{shownSkill:1,skillLevel:null,trust:null}),row('银灰')]);
  const req={stage:'H6-2',assumption:'specialized',preset:'snipers',locked:true,allow:sample.map(o=>o.name),save:true};
  const solved=await call('plan_solve',req);
  assert(solved.saved,solved.note);assert.equal(solved.actions.length,5);assert.equal(solved.kills,36);
  assert.equal(solved.rendered,false);assert.equal(solved.state,'fragile');assert.equal(solved.estimates.length,3);
  const {id,revision}=solved.saved;
  runAs(first.id,()=>{
    const guide=getRecord(id,revision);assert.equal(Object.keys(guide.request.training).length,3);
    const data=rehearsal(db,{id,revision});assert(data.frames.length>500&&data.hits.length>50&&data.estimateText);
    assert(data.prepare.some(t=>t.includes('蓝毒')));
    const html=publishTrack(db,{id,revision}).body;
    for(const text of [id,first.id,first.label,'银灰','/api/crew'])assert(!html.includes(text));
    assert(html.includes('毒液散射')&&html.includes('战斗进度'));
  });
  assert.equal(readBox().operators.find(t=>t.name==='蓝毒').skillLevel,null);
  const next=save([sample[0]]);
  runAs(next.id,()=>assert.throws(()=>getRecord(id,revision)));
  assert.equal((await call('guide_list',{mine:true})).total,0);
});

use('服务只接受本机同源、绑定档案的求解请求和当前会话的图片',async()=>{
  save(sample);
  const server=createHub({networks:()=>[]});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{
    const origin='http://127.0.0.1:'+server.address().port;
    const page=await (await fetch(origin)).text();
    const token=page.match(/name="ark-local" content="([^"]+)"/)[1];
    const callWeb=(path,data,expect=origin)=>fetch(origin+path,{method:'POST',headers:{origin:expect,'X-Ark-Local':token,'Content-Type':'application/json'},body:JSON.stringify(data)});
    assert.equal((await callWeb('/api/call',{name:'player_status'},'https://invalid.example')).status,403);
    assert.equal((await callWeb('/api/crew',{action:'sheet',index:0})).status,409);
    const mismatch=await callWeb('/api/call',{name:'plan_check',args:{stage:'H6-2'},expectedProfile:'guest'});
    assert.equal(mismatch.status,409);
    assert.equal((await (await callWeb('/api/crew',{action:'info'})).json()).profile.count,3);
    assert.equal((await fetch(origin+'/crew/portraits.mjs')).status,404);
    updateChoice({mode:'manual',hours:12});assert.equal(updateState(db).due,false);
    assert.throws(()=>updateChoice({mode:'sync',hours:1}));assert(listBoxes().players.length>1);
  }finally{await new Promise(resolve=>server.close(resolve))}
});
