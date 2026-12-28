import {readdirSync,existsSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {contentId,ensure} from '../catalog/source.mjs';
import {activeId,chooseProfile,home,loadJSON,localPath,putJSON,validProfile} from './home.mjs';
import {rosterBook,parseBox} from './format.mjs';
import {forgetSheets} from './portraits.mjs';
import {xlsxRows} from './xlsx.mjs';

const file=id=>localPath(id,'box.json');
export const readBox=(id=activeId())=>{
  ensure(validProfile(id),'请先登录或导入干员。');
  const value=loadJSON(file(id));ensure(value,'在本机找不到该档案');
  const {digest,...body}=value;
  ensure(body.id===id&&body.schema===1&&digest===contentId(body),'练度档案校验未通过，已停止使用');
  return value;
};
export const boxSummary=({id,label,server,source,updated,revision,operators,ref})=>({
  id,label,server,source,revision,updated,ref,count:operators.length,unknownTrust:operators.filter(o=>o.trust==null).length,unknownSkills:operators.filter(o=>o.skillLevel==null).length
});
export function listBoxes(){
  const path=join(home(),'players');
  const players=[],broken=[];
  if(existsSync(path))for(const e of readdirSync(path,{withFileTypes:true})){
    if(e.isDirectory()&&validProfile(e.name)&&existsSync(file(e.name))){
      try{players.push(boxSummary(readBox(e.name)))}catch{broken.push(e.name)}
    }
  }
  return {active:activeId(),players:players.sort((a,b)=>b.updated.localeCompare(a.updated)),broken:broken.length};
}
export function rosterView({id=activeId(),query='',offset=0,limit=50}={}){
  const data=readBox(id);
  const ops=data.operators.filter(o=>o.name.includes(query)||o.id===query);
  return {profile:boxSummary(data),total:ops.length,items:ops.slice(offset,offset+limit)};
}
export function preview(db,{format='json',data,assumeTrust=false}={}){
  if(format==='xlsx')data=xlsxRows(Buffer.from(data,'base64'));
  return parseBox(rosterBook(db),data,{assumeTrust});
}
export function saveBox(db,{id,label,server,revision,operators,mode='replace',activate=true},origin={}){
  const existed=!!id;
  const fresh=existed?readBox(id):null;
  if(fresh)ensure(revision===fresh.revision,'档案已更新，请刷新后重试');
  ensure(['replace','merge'].includes(mode),'请选择覆盖或合并');
  const previous=fresh?.operators??[],book=rosterBook(db);
  const result=parseBox(book,operators);
  ensure(!result.skipped.length,'存在无效行，请先检查导入预览。');
  const merged=new Map((mode==='merge'?previous:[]).map(o=>[o.id,o]));
  for(const o of result.operators)merged.set(o.id,o);
  const rows=[...merged.values()].sort((a,b)=>a.id.localeCompare(b.id));
  const title=String(label??fresh?.label??'我的干员').trim();
  ensure(title.length>0&&title.length<=35&&!/[\x00-\x1f<>]/.test(title),'档案名需要 1 至 35 个可显示字符');
  const channel=server??fresh?.server??'个人';
  ensure(['B服','官服','个人'].includes(channel),'无法识别此服务器');
  if(origin.account&&fresh)ensure(origin.account===fresh.account,'同步的角色与目标档案不一致');
  if(fresh?.account)ensure(channel===fresh.server,'已绑定角色不能修改渠道。');
  id??='p-'+randomBytes(10).toString('hex');
  const account=origin.account??fresh?.account??null;
  const content={schema:1,id,label:title,server:channel,source:origin.source??'file',account,ref:book.rev,operators:rows};
  const key=contentId(content);
  if(fresh?.key===key){if(activate)chooseProfile(id);return {...boxSummary(fresh),unchanged:true};}
  const payload={...content,key,updated:new Date().toISOString(),revision:(fresh?.revision??0)+1};
  const parent=localPath(id);mkdirSync(parent,{recursive:true,mode:0o700});
  const lock=join(parent,'editing.lock');
  try{writeFileSync(lock,String(process.pid),{mode:0o600,flag:'wx'})}catch{throw Error('该档案正在更新，请稍后重试')}
  try{
    if(existed){
      ensure(readBox(id).digest===fresh.digest,'档案已更新，请刷新后重试');
      putJSON(join(parent,'previous.json'),fresh);
    }else ensure(!existsSync(file(id)),'档案冲突，请重试');
    putJSON(file(id),{...payload,digest:contentId(payload)});
  }finally{rmSync(lock,{force:true})}
  if(activate)chooseProfile(id);
  return boxSummary(payload);
}
export function revertBox(id,revision){
  const current=readBox(id),prev=loadJSON(localPath(id,'previous.json'));
  ensure(revision===current.revision&&prev&&prev.id===id,'没有可还原的上次导入，或练度已经改变');
  const {digest,...p}=prev;
  ensure(contentId(p)===digest,'旧版练度摘要不符');
  const restored={...p,revision:revision+1,updated:new Date().toISOString()};
  putJSON(localPath(id,'previous.json'),current);putJSON(file(id),{...restored,digest:contentId(restored)});
  return boxSummary(restored);
}
export function findRole(key){
  for(const p of listBoxes().players){const b=readBox(p.id);if(b.account===key)return b}
  return null;
}
export function forgetBox(id,revision){
  ensure(readBox(id).revision===revision,'档案已更新，请刷新重试');
  if(activeId()===id)chooseProfile(null);
  // Replays and trials stay in the local archive.
  forgetSheets(id);
  rmSync(localPath(id,'previous.json'),{force:true});rmSync(file(id));
  return listBoxes();
}
