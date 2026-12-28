// Accounts belong to the OS user. No credentials are stored here.
import {resolve,join} from 'node:path';
import {homedir} from 'node:os';
import {mkdirSync,readFileSync,writeFileSync,renameSync,existsSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {AsyncLocalStorage} from 'node:async_hooks';

export const home=()=>resolve(process.env.ARK_HOME||join(process.platform==='win32'?(process.env.LOCALAPPDATA||homedir()):(process.env.XDG_DATA_HOME||join(homedir(),'.local','share')),'ArknightsGuide'));
export const validProfile=id=>typeof id==='string'&&/^p-[a-f0-9]{20}$/.test(id);
export const localPath=(id,...rest)=>{
  if(!validProfile(id))throw Error('无效的本地档案编号');
  return join(home(),'players',id,...rest);
};
export function loadJSON(file,missing=null){
  if(!existsSync(file))return missing;
  try{return JSON.parse(readFileSync(file,'utf8'));}
  catch{throw Error('本地设置或档案损坏，请先从备份恢复。')}
}
export function putJSON(file,value){
  const dir=resolve(file,'..');
  mkdirSync(dir,{recursive:true,mode:0o700});
  const tmp=join(dir,'.'+randomUUID()+'.tmp');
  try{
    writeFileSync(tmp,JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});
    renameSync(tmp,file);
  }finally{rmSync(tmp,{force:true})}
}
export const activeId=()=>loadJSON(join(home(),'selected.json'))?.id??null;
export function chooseProfile(id){
  if(id!==null&&(!validProfile(id)||!existsSync(localPath(id,'box.json'))))throw Error('该档案尚未导入');
  putJSON(join(home(),'selected.json'),{id});
  return id;
}
const local=new AsyncLocalStorage();
export function runAs(id,fn){
  if(id!=null&&!validProfile(id))throw Error('档案编号错误');
  return local.run({id:id??null},fn);
}
export const scopeId=()=>local.getStore()?.id??null;
export const hasScope=()=>local.getStore()!==undefined;
export const personalFolder=(name,fallback)=>scopeId()?localPath(scopeId(),name):fallback;
