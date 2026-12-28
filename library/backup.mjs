import {readFileSync,writeFileSync,statSync,mkdirSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {model,project,rows} from '../catalog/db.mjs';
import {ensure,contentId,commitOK} from '../catalog/source.mjs';
import {archiveRoot,allGuides,personal,writeEntry} from './archive.mjs';
import {assertShelf} from '../showcase/collection.mjs';
const key=(g)=>g.id+'-v'+g.revision;
const read=path=>JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''));
const extension='ark-guides/1';
import {personalFolder} from '../crew/home.mjs';
const destination=()=>personalFolder('backups',resolve(process.env.ARK_BACKUPS??join(project,'backups')));
function checkGuide(g){
  ensure(g?.format===1&&['guide','simulation','negative'].includes(g.kind),'不支持该攻略记录格式');
  ensure(/^(g-[a-f0-9]{20}|example-[a-z0-9-]{1,75})$/.test(g.id)&&Number.isSafeInteger(g.revision)&&g.revision>=1&&g.revision<1e8,'非法攻略编号');
  ensure(commitOK(g.rev)&&typeof g.stageId==='string'&&typeof g.stage==='string'&&typeof g.saved==='string'&&Number.isFinite(Date.parse(g.saved)),'缺少版本或关卡信息');
  ensure([g.title,g.notes,g.source].every(x=>typeof x==='string')&&Array.isArray(g.tags)&&g.tags.every(x=>typeof x==='string')&&
    g.context&&g.request&&Array.isArray(g.steps)&&g.dependency?.stamps,'攻略字段不完整');
  if(g.plan)ensure(Array.isArray(g.plan)&&g.plan.length<=36&&g.summary?.checks&&g.summary?.grid,'模拟记录不完整');
  if(g.revision>1)ensure(g.parent?.id===g.id&&g.parent.revision===g.revision-1,'版本链不连续');
  const {digest,id,revision,saved,parent,...body}=g;
  ensure(contentId(body)===digest,'攻略校验失败 '+key(g));
}
function checkTrial(t,versions){
  ensure(t?.type==='user_report'&&/^t-[a-f0-9-]{36}$/.test(t.trial)&&commitOK(t.rev)&&typeof t.recorded==='string','实战记录格式错误');
  ensure(versions.has(key(t))&&['passed','failed','inconclusive'].includes(t.result)&&typeof t.note==='string','实战记录缺少关联攻略或结论');
}
export function backup(){
  const guides=personal('guides'),trials=personal('trials'),shelf=personal('shelf');
  const references=new Set([...guides,...trials,...shelf].filter(g=>g.id.startsWith('example-')).map(g=>g.id));
  const deps=allGuides({history:true}).filter(g=>g.revision===1&&references.has(g.id));
  const body={format:extension,version:model,created:new Date().toISOString(),guides,trials,shelf,
    references:deps.map(g=>({id:g.id,digest:g.digest})),revisions:[...new Set(guides.concat(trials,deps).map(g=>g.rev))]};
  const digest=contentId(body),file=join(destination(),'guides-'+body.created.replace(/\D/g,'')+'-'+digest.slice(0,8)+'.json');
  mkdirSync(destination(),{recursive:true});
  writeFileSync(file,JSON.stringify({...body,digest},null,2)+'\n',{flag:'wx'});
  return {file,guides:guides.length,trials:trials.length,shelf:shelf.length,revisions:body.revisions,digest};
}
export function restore(db,path,{preview=false}={}){
  ensure(typeof path==='string'&&path.trim(),'请指定备份 JSON 文件');
  const src=resolve(path);
  ensure(existsSync(src)&&statSync(src).isFile()&&statSync(src).size<=128*1024*1024,'备份不存在或过大');
  const {digest,...body}=read(src);
  ensure(body.format===extension&&contentId(body)===digest,'备份格式或摘要不匹配');
  const {guides,trials,references,shelf=[]}=body;
  ensure([guides,trials,references,shelf].every(Array.isArray),'无效列表');
  const versions=new Map(allGuides({history:true}).map(g=>[key(g),g]));
  const oldTrials=new Map(personal('trials').map(t=>[t.trial,t]));
  const pending=[],needed=new Set();
  for(const d of references){
    const g=versions.get(d.id+'-v1');
    let compatible=g?.digest===d.digest;
    if(!compatible&&g&&['0.3.0','0.4.0'].includes(body.version)&&g.model===model){
      const {digest,id,revision,saved,parent,...payload}=g;
      compatible=contentId({...payload,model:body.version})===d.digest;
    }
    ensure(compatible,'引用的示例攻略不同，保留原库 '+d.id);
  }
  for(const g of guides.sort((a,b)=>a.revision-b.revision)){
    checkGuide(g);
    const name=key(g);
    if(g.revision===1)ensure(g.id==='g-'+g.digest.slice(0,20),'新攻略 ID 与摘要不一致');
    else ensure(versions.get(key(g.parent))?.stageId===g.stageId,'缺失前一版攻略 '+name);
    needed.add(g.rev);
    if(versions.has(name)){ensure(versions.get(name).digest===g.digest,'攻略版本冲突 '+name);continue;}
    versions.set(name,g);
    pending.push(['guides',name,g]);
  }
  for(const t of trials){
    checkTrial(t,versions);needed.add(t.rev);
    if(oldTrials.has(t.trial)){ensure(contentId(t)===contentId(oldTrials.get(t.trial)),'反馈版本冲突');continue;}
    oldTrials.set(t.trial,t);pending.push(['trials',t.trial,t]);
  }
  const oldShelf=new Map(personal('shelf').map(t=>[t.event,t]));
  const existing=new Map([...oldShelf.values()].map(t=>[key(t)+'-'+t.index,t.event]));
  for(const entry of shelf){
    const g=versions.get(key(entry));
    assertShelf(entry,g??null);needed.add(g.rev);
    const index=key(entry)+'-'+entry.index;
    if(oldShelf.has(entry.event)){ensure(oldShelf.get(entry.event).digest===entry.digest,'收藏事件冲突');continue;}
    ensure(!existing.has(index),'收藏版本冲突 '+index);
    existing.set(index,entry.event);oldShelf.set(entry.event,entry);
    pending.push(['shelf','s-'+entry.event,entry]);
  }
  const have=new Set(rows(db,'SELECT rev FROM versions').map(x=>x.rev));
  const missingData=[...needed].filter(x=>!have.has(x));
  if(!preview)for(const [sub,name,record]of pending)writeEntry(join(archiveRoot(),sub),name,record);
  const total=guides.length+trials.length+shelf.length;
  return {preview,total,duplicates:total-pending.length,
    added:preview?0:pending.length,planned:pending.length,missingData,
    note:missingData.length?'历史版本未安装，可先查看记录，按提交号补齐数据后再回放。':'已检查版本链及内容摘要。'};
}
