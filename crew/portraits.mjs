// Optional private roster art from the player's own sheets. Do not expose
// filesystem names. The web client only selects a numbered JPEG for its profile.
import {existsSync,readFileSync,statSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {localPath,loadJSON,putJSON} from './home.mjs';
import {ensure,sha256} from '../catalog/source.mjs';

const max=48,limit=8*1024*1024;
const folder=id=>localPath(id,'sheets');
const file=id=>join(folder(id),'regions.json');
const valid=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
function list(id){
  if(!id||!existsSync(file(id)))return [];
  const arr=loadJSON(file(id),[]);return Array.isArray(arr)&&arr.length<=max?arr:[];
}
export function portraitIndex(id){
  const out={};
  for(const [index,{digest,regions}] of list(id).entries()){
    if(!valid(digest)||!Array.isArray(regions))continue;
    for(const [key,x,y,w,h]of regions){
      if(!/^char_[a-zA-Z0-9_]+$/.test(key)||![x,y,w,h].every(n=>Number.isFinite(n)&&n>=0&&n<=1)||w<.01||h<.01||x+w>1.0001||y+h>1.0001)continue;
      out[key]=[index,x,y,w,h];
    }
  }
  return out;
}
export function readSheet(id,index){
  ensure(id&&Number.isInteger(index)&&index>=0&&index<max,'请先选择本机档案');
  const digest=list(id)[index]?.digest;
  ensure(valid(digest),'该档案没有这张图');
  const path=join(folder(id),digest+'.jpg');
  ensure(statSync(path).size<=limit,'图片过大');
  const bytes=readFileSync(path);
  ensure(sha256(bytes)===digest&&bytes[0]===255&&bytes[1]===216,'图片已变更');
  return bytes;
}
// Local CLI only. File paths are never accepted through HTTP or MCP.
export function saveSheets(profile,sheets){
  const ids=new Set(profile.operators.map(x=>x.id)),seen=new Set();
  ensure(Array.isArray(sheets)&&sheets.length&&sheets.length<=max,'图片数量应在 1 到 48 张内');
  const manifest=sheets.map(({path,regions})=>{
    ensure(/\.jpe?g$/i.test(path)&&statSync(path).isFile()&&statSync(path).size<=limit,'需要 8 MB 内的本机 JPEG 文件');
    const bytes=readFileSync(path);
    ensure(bytes[0]===255&&bytes[1]===216&&bytes[2]===255,'无法读取 JPEG');
    ensure(Array.isArray(regions)&&regions.length,'缺少图中位置');
    for(const region of regions){
      const [key,x,y,w,h]=region;
      ensure(region.length===5&&ids.has(key)&&!seen.has(key),'头像没有对应干员或映射重复');
      ensure([x,y,w,h].every(n=>Number.isFinite(n)&&n>=0&&n<=1)&&w>=.01&&h>=.01&&x+w<=1.0001&&y+h<=1.0001,'头像区域超出图片边界');
      seen.add(key);
    }
    return {path,digest:sha256(bytes),regions};
  });
  const old=list(profile.id);
  mkdirSync(folder(profile.id),{recursive:true,mode:0o700});
  for(const {digest,path}of manifest){
    const bytes=readFileSync(path);ensure(sha256(bytes)===digest,'保存期间文件已变更');
    const dest=join(folder(profile.id),digest+'.jpg');
    if(!existsSync(dest))writeFileSync(dest,bytes,{flag:'wx',mode:0o600});
  }
  putJSON(file(profile.id),manifest.map(({digest,regions})=>({digest,regions})));
  clean(profile.id,old.filter(v=>!manifest.some(m=>m.digest===v.digest)));
  return seen.size;
}
function clean(id,sheets){
  for(const s of sheets)if(valid(s.digest))rmSync(join(folder(id),s.digest+'.jpg'),{force:true});
}
export function forgetSheets(id){
  clean(id,list(id));rmSync(file(id),{force:true});
}
