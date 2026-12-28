// Public CN data only. Read ZIP members in memory: no archive paths are extracted.
import {createHash} from 'node:crypto';
import {inflateRawSync} from 'node:zlib';
import {readFileSync,mkdtempSync,statSync,existsSync,unlinkSync,rmdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {setTimeout as sleep} from 'node:timers/promises';

export const repo='Kengxxiao/ArknightsGameData', prefix='zh_CN/gamedata/';
export const api='https://api.github.com/repos/'+repo;
export const sha256=b=>createHash('sha256').update(b).digest('hex');
export const gitId=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
export const contentId=x=>sha256(JSON.stringify(x));
export const parse=b=>JSON.parse(b.toString('utf8').replace(/^\uFEFF/,''));
export const ensure=(v,msg)=>{if(!v)throw Error(msg);};
export const commitOK=id=>typeof id==='string'&&/^[a-f0-9]{40}$/.test(id);
const excel=new Set(('character_table char_patch_table char_meta_table char_master_table skill_table range_table stage_table zone_table activity_table '+
  'battle_equip_table uniequip_table uniequip_data enemy_handbook_table gamedata_const campaign_table climb_tower_table crisis_table crisis_v2_table '+
  'roguelike_table roguelike_topic_table sandbox_table sandbox_perm_table handbook_info_table special_operator_table tech_buff_table token_table favor_table').split(' '));
export const supportedPath=p=>typeof p==='string'&&/^[A-Za-z0-9_.\/-]+$/.test(p)&&!p.includes('..')&&(
  p==='excel/data_version.txt'||p==='levels/enemydata/enemy_database.json'||p==='levels/levels_meta.json'||
  /^levels\/(?:obt|activities)\/[\w/-]+\.json$/.test(p)||
  (/^excel\/\w+\.json$/.test(p)&&excel.has(p.slice(6,-5)))||
  /^levelscripts\/formal\/[\w-]+\.json$/.test(p)||/^battle\/[\w-]+\.json$/.test(p)||p==='buff_table.json'
);
export const levelFile=p=>/^levels\/[^.]+\/level_[^/]+\.json$/.test(p);
export const required=['excel/data_version.txt','levels/enemydata/enemy_database.json',
  ...[...excel].map(k=>'excel/'+k+'.json')];
export function manifest(raw){
  ensure(raw.truncated===false && commitOK(raw.sha)&&Array.isArray(raw.tree),'上游文件树不完整或被截断，当前版本未替换');
  const files=[];
  for(const row of raw.tree){
    if(row.type!=='blob'||!row.path.startsWith(prefix))continue;
    const p=row.path.slice(prefix.length);
    if(!supportedPath(p))continue;
    ensure(commitOK(row.sha)&&Number.isInteger(row.size)&&row.size>=0&&row.size<=128*1024*1024,'上游资源描述异常 '+p);
    files.push({path:p,sha:row.sha,size:row.size});
  }
  const paths=new Set(files.map(r=>r.path));
  ensure(files.length===paths.size&&files.some(r=>levelFile(r.path)),'清单缺关卡或路径重复');
  for(const p of required)ensure(paths.has(p),'上游缺少必要表 '+p);
  files.sort((a,b)=>a.path<b.path?-1:a.path===b.path?0:1);
  return {commit:raw.sha,files,digest:contentId(files)};
}
export const referenceKinds=['item_table','building_data','handbook_team_table'];
const isReference=path=>referenceKinds.some(k=>path==='excel/'+k+'.json');
export function archiveReader(input,commit){
  ensure(commitOK(commit),'应指定完整的国服提交号');
  const data=Buffer.isBuffer(input)?input:readFileSync(input);
  const u16=i=>data.readUInt16LE(i),u32=i=>data.readUInt32LE(i);
  let at=data.length-22;
  for(;at>=Math.max(0,data.length-65557);at--)if(u32(at)===0x06054b50 && at+22+u16(at+20)===data.length)break;
  ensure(at>=0&&u32(at)===0x06054b50&&u16(at+4)===0&&u16(at+6)===0,'ZIP 不完整或不支持分卷');
  const n=u16(at+10);let pos=u32(at+16);
  ensure(n<65535&&pos+u32(at+12)===at,'需要普通 ZIP 中央目录');
  const start='ArknightsGameData-'+commit+'/'+prefix, index=new Map();
  for(let i=0;i<n;i++){
    ensure(u32(pos)===0x02014b50,'ZIP 目录记录无效');
    const nameLen=u16(pos+28);
    const path=data.subarray(pos+46,pos+46+nameLen).toString('utf8');
    if(path.startsWith(start)&&(supportedPath(path.slice(start.length))||isReference(path.slice(start.length)))){
      const rel=path.slice(start.length);
      ensure(!index.has(rel),'ZIP 包含同名条目 '+rel);
      index.set(rel,{offset:u32(pos+42),method:u16(pos+10),compressed:u32(pos+20),size:u32(pos+24)});
    }
    pos+=46+nameLen+u16(pos+30)+u16(pos+32);
  }
  ensure(pos===at&&index.size,'ZIP 与所选提交或目录不匹配');
  return {size:[...index.keys()].filter(supportedPath).length,read(row){
    const entry=index.get(row.path);
    ensure(entry&&entry.size===row.size&&entry.size<=128*1024*1024,'ZIP 缺少文件或长度不符 '+row.path);
    const {offset,method,compressed,size}=entry;
    ensure(u32(offset)===0x04034b50&&[0,8].includes(method),'ZIP 条目类型不支持');
    const begin=offset+30+u16(offset+26)+u16(offset+28);
    ensure(begin+compressed<=at,'压缩文件内容不完整');
    const packed=data.subarray(begin,begin+compressed);
    const raw=method===8?inflateRawSync(packed,{maxOutputLength:size+1}):packed;
    ensure(raw.length===size&&gitId(raw)===row.sha,'Git 对象校验失败 '+row.path);
    return {raw,packed:method===8?packed:null};
  }};
}
const execute=promisify(execFile);
async function windowsContent(url,limit,timeout){
  const dir=mkdtempSync(join(tmpdir(),'ak-cn-')),file=join(dir,'download.bin');
  const options={env:{...process.env,ARK_URL:url,ARK_OUTPUT:file,ARK_SECONDS:String(Math.ceil(timeout/1000))},windowsHide:true,timeout:timeout+5000,maxBuffer:4096};
  // The command is constant. Only fixed GitHub endpoints assembled in this module reach it.
  const args=['-NoProfile','-NonInteractive','-NoLogo','-Command',
    "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; Invoke-WebRequest -UseBasicParsing -Uri $env:ARK_URL -TimeoutSec ([int]$env:ARK_SECONDS) -OutFile $env:ARK_OUTPUT"];
  try{
    try{await execute('pwsh.exe',args,options);}
    catch(e){
      if(e.code!=='ENOENT')throw e;
      await execute(join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),args,options);
    }
    ensure(statSync(file).size<=limit,'下载文件超出限制');
    return readFileSync(file);
  }finally{if(existsSync(file))unlinkSync(file);rmdirSync(dir);}
}
async function content(url,options){
  ensure(url.startsWith('https://raw.githubusercontent.com/'+repo+'/')||url.startsWith('https://codeload.github.com/'+repo+'/zip/'),'非许可来源');
  if(process.platform==='win32'&&process.env.ARK_TRANSPORT!=='node'){
    try{return await windowsContent(url,options.limit,options.timeout);}
    catch(e){if(process.env.ARK_TRANSPORT==='powershell'||/超出限制/.test(e.message))throw e;}
  }
  return (await getRemote(url,options)).body;
}
export async function getRemote(url,{etag,limit=128*1024*1024,timeout=120000,attempts=3}={}){
  const headers={'User-Agent':'Arknights-Guide-Research/0.3','Accept':'application/vnd.github+json'};
  if(etag)headers['If-None-Match']=etag;
  for(let attempt=0;attempt<attempts;attempt++){
    try{
      const res=await fetch(url,{headers,signal:AbortSignal.timeout(timeout),redirect:'follow'});
      if(res.status===304)return {notModified:true,etag};
      if(res.status===429||res.status===403){
        const reset=Number(res.headers.get('x-ratelimit-reset')??0);
        const e=Error('GitHub 暂不可用或限流 HTTP '+res.status+(reset?'，重试时间不早于 '+new Date(reset*1000).toISOString():'')+'。保留本地版本');
        e.code='UPSTREAM_LIMIT';throw e;
      }
      if(!res.ok){const e=Error('上游返回 HTTP '+res.status+' '+new URL(url).pathname);e.noRetry=res.status<500;throw e;}
      // The gzip frame for a short text file can exceed its decoded length.
      const wireLimit=res.headers.get('content-encoding')?limit+Math.ceil(limit/100)+1024:limit;
      ensure(Number(res.headers.get('content-length')??0)<=wireLimit,'上游响应过大');
      const chunks=[];let len=0;
      for await(const b of res.body){len+=b.length;ensure(len<=limit,'上游响应超过限制');chunks.push(b);}
      return {body:Buffer.concat(chunks),etag:res.headers.get('etag')??null};
    }catch(e){
      if(attempt>=attempts-1||e.code==='UPSTREAM_LIMIT'||e.noRetry)throw e;
      await sleep(1000*(2**attempt));
    }
  }
}
// GitHub's public upload-pack advertisement works with the Windows system
// proxy. It requires neither the Git program nor a logged-in account.
export function advertisedMaster(bytes){
  const text=bytes.toString('latin1');
  const match=/(?:^|\n)[a-f\d]{4}([a-f\d]{40}) refs\/heads\/master(?:\x00|\r?\n)/i.exec(text);
  const commit=match?.[1]?.toLowerCase();
  ensure(text.startsWith('001e# service=git-upload-pack')&&commitOK(commit),'无法解析国服 Git 分支公告');
  return commit;
}
export async function remoteHead(etag,{systemProxy=false}={}){
  if(systemProxy&&process.platform==='win32'&&process.env.ARK_TRANSPORT!=='node'){
    try{
      const bytes=await windowsContent('https://github.com/'+repo+'.git/info/refs?service=git-upload-pack',1024*1024,16000);
      return {commit:advertisedMaster(bytes),etag:null};
    }catch(e){
      if(/\b(403|429)\b/.test(String(e.stderr))){const err=Error('GitHub 限流或暂不可用，保留当前版本');err.code='UPSTREAM_LIMIT';throw err;}
      if(process.env.ARK_TRANSPORT==='powershell'||/超出限制/.test(e.message))throw e;
    }
  }
  const res=await getRemote(api+'/git/ref/heads/master',{etag,limit:1024*1024,timeout:20000});
  if(res.notModified)return res;
  const commit=parse(res.body).object?.sha;
  ensure(commitOK(commit),'未识别的仓库版本');
  return {commit,etag:res.etag};
}
export async function remoteTree(commit){
  ensure(commitOK(commit),'提交号格式不正确');
  const url=api+'/git/trees/'+commit+'?recursive=1',limit=24*1024*1024;
  let body;
  if(process.platform==='win32'&&process.env.ARK_TRANSPORT!=='node'){
    try{body=await windowsContent(url,limit,55000);}
    catch(e){
      if(/\b(403|429)\b/.test(String(e.stderr))){const err=Error('GitHub 限流或暂不可用，保留当前版本');err.code='UPSTREAM_LIMIT';throw err;}
      if(process.env.ARK_TRANSPORT==='powershell'||/超出限制/.test(e.message))throw e;
    }
  }
  body??=(await getRemote(url,{limit})).body;
  const raw=parse(body),x=manifest(raw);
  x.references=Object.fromEntries(raw.tree.filter(o=>o.type==='blob'&&o.path.startsWith(prefix)&&isReference(o.path.slice(prefix.length))).map(o=>
    [o.path.split('/').at(-1).slice(0,-5),{sha:o.sha,size:o.size}]));
  ensure(x.commit===commit,'文件树与提交不一致');
  return x;
}
export async function remoteMetadata(commit){
  ensure(commitOK(commit),'提交号格式不正确');
  const {body}=await getRemote(api+'/git/commits/'+commit,{limit:2*1024*1024,timeout:15000});
  const meta=parse(body);
  ensure(meta.sha===commit,'提交信息与清单不匹配');
  return {date:meta.committer?.date??meta.author?.date??null,
    dataVersion:meta.message?.match(/\bData:\s*([\d-]+)/)?.[1]??null};
}
export async function remoteZip(commit){
  ensure(commitOK(commit),'提交号格式不正确');
  return archiveReader(await content('https://codeload.github.com/'+repo+'/zip/'+commit,{limit:256*1024*1024,timeout:420000,attempts:2}),commit);
}
export async function remoteReference(commit,key,pin){
  ensure(commitOK(commit)&&referenceKinds.includes(key)&&commitOK(pin.sha)&&Number.isSafeInteger(pin.size)&&pin.size>0&&pin.size<32*1024*1024,'不支持的资料来源');
  const data=await content('https://raw.githubusercontent.com/'+repo+'/'+commit+'/'+prefix+'excel/'+key+'.json',{limit:pin.size,timeout:25000,attempts:2});
  ensure(gitId(data)===pin.sha,'资料表校验失败 '+key);
  return data;
}
export async function remoteFile(commit,row){
  ensure(commitOK(commit)&&supportedPath(row.path),'非数据仓库文件');
  const body=await content('https://raw.githubusercontent.com/'+repo+'/'+commit+'/'+prefix+row.path,{limit:row.size+1,timeout:row.size>1e6?45000:16000,attempts:1});
  ensure(body.length===row.size&&gitId(body)===row.sha,'下载文件校验失败 '+row.path);
  return {raw:body};
}
