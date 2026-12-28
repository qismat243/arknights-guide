// Model output is data only. Never execute model text, accept coordinates,
// mutate a roster, publish a guide, or certify a battle based on a completion.
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {existsSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,join,delimiter} from 'node:path';
import {ensure} from '../catalog/source.mjs';
import {presets} from '../crew/constraints.mjs';
import {resolveAdapterOptions,DeepSeekAdapter,PUBLIC_BASE_URL} from '@deepseek-ai/dsh-llm-deepseek';

const defaults={deepseek:'deepseek-flash',codex:'',compatible:''};
const label={deepseek:'DeepSeek Harness',codex:'Codex CLI',compatible:'兼容接口'};
export function locateCodex(){
  const configured=process.env.ARK_CODEX_BIN;
  if(configured&&isAbsolute(configured)&&existsSync(configured))return {command:configured,leading:[]};
  for(const folder of (process.env.PATH??'').split(delimiter)){
    if(!isAbsolute(folder))continue;
    const bin=join(folder,process.platform==='win32'?'codex.exe':'codex');
    if(existsSync(bin))return {command:bin,leading:[]};
    const js=join(folder,'node_modules','@openai','codex','bin','codex.js');
    if(existsSync(js))return {command:process.execPath,leading:[js]};
  }
  return null;
}
const presetKeys=presets.map(t=>t.id);
const objective=['safe','few','early','low','show'];
const safeNames=Array.from({length:12},(_,i)=>i+1);
const lens=v=>({type:'string',enum:v});
const spec={type:'object',additionalProperties:false,properties:{
  strategies:{type:'array',minItems:1,maxItems:3,items:{type:'object',additionalProperties:false,properties:{
    preset:lens(presetKeys),prefer:lens(objective),maxOperators:{type:['integer','null'],minimum:1,maximum:12},
    required:{type:'array',items:{type:'string'},maxItems:12},exclude:{type:'array',items:{type:'string'},maxItems:12},
    extras:{type:'string'},reason:{type:'string'}
  },required:['preset','prefer','maxOperators','required','exclude','extras','reason']}},
  missing:{type:'array',items:{type:'string'},maxItems:6}
},required:['strategies','missing']};
const instructions='你是明日方舟战术规划师。只把玩家的想法分解成一至三条可独立求解的严格约束。你没有战斗结果。不声称通关或实测，不输出坐标或秒数。用户给出的硬条件优先，禁止放宽。不要索取凭据，不调用工具，不读写文件。摆完挂机是每人只部署一次且全程无手动技能、装置、撤退。自忍是同时只占一部署位且全部友方无伤无规避。忍宗允许普攻。单核是一位六星带低星。名单中的名字必须来自用户输入。不认识的条件列入 missing。extras 只写用户要求的补充约束，如“禁用医疗，最多4步，零漏怪，禁装置”，没有则为空。不重复关卡或预设。reason 用不超过 60 字的简体中文说明为什么尝试该策略。不返回 Markdown，只输出 JSON。';
function inputPrompt(task){
  return JSON.stringify({task,allowedPresets:presets,output:spec});
}
export function validateAdvice(raw,task){
  ensure(typeof raw==='string'&&raw.length<16000,'建议超长');
  const clean=raw.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
  let value;try{value=JSON.parse(clean)}catch{throw Error('模型答复格式不正确，已放弃本次建议')}
  const check=(x,fields)=>ensure(x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>fields.includes(k)),'模型输出包含未知字段');
  check(value,['strategies','missing']);
  ensure(Array.isArray(value.strategies)&&value.strategies.length>0&&value.strategies.length<=3&&Array.isArray(value.missing)&&value.missing.length<=6,'模型没有提供可核验的建议');
  const short=(s,n)=>{ensure(typeof s==='string'&&s.length<=n&&!/[<>\x00-\x1f]|https?:|bearer |\bsk-[A-Za-z0-9_-]{8}/i.test(s),'模型返回了无效文本');return s.trim()};
  return {missing:value.missing.map(s=>short(s,90)),strategies:value.strategies.map(s=>{
    check(s,spec.properties.strategies.items.required);
    ensure(presetKeys.includes(s.preset)&&objective.includes(s.prefer)&&(s.maxOperators==null||safeNames.includes(s.maxOperators)),'模型返回了未知预设');
    const names=k=>{
      ensure(Array.isArray(k)&&k.length<=12,'模型名单无效');
      return [...new Set(k.map(n=>{n=short(n,32);ensure(n&&task.idea.includes(n),'模型添加了未指定的干员');return n}))];
    };
    return {preset:s.preset,prefer:s.prefer,maxOperators:s.maxOperators??null,required:names(s.required),exclude:names(s.exclude),extras:short(s.extras,260),reason:short(s.reason,180)};
  })};
}
export async function harnessText({model,key,prompt,signal,base=PUBLIC_BASE_URL}){
  const conn=resolveAdapterOptions({baseURL:base,maxTokens:1300,thinking:'disabled',streamIdleTimeoutMs:40000});
  const ephemeral=randomUUID();
  const modelClient=new DeepSeekAdapter({
    options:()=>conn,resolveAuth:async()=>({headers:{'x-api-key':key}}),resolveUserId:()=>ephemeral,
    prepareExtensions:async()=>({fields:{},accept:async()=>{}})
  });
  let answer='';
  for await(const chunk of modelClient.stream({provider:'deepseek-official',model,system:instructions,
    messages:[{role:'user',content:[{type:'text',text:prompt}]}],tools:[],signal})){
    if(chunk.type==='text-delta')answer+=chunk.text;
    ensure(chunk.type!=='tool-call-delta'&&answer.length<16000,'不允许模型调用工具');
  }
  return answer;
}
function cliText({prompt,model,signal}){
  const launcher=locateCodex();
  ensure(launcher,'未检测到 Codex CLI。可以使用 MCP 或改用自配 Key。');
  const dir=mkdtempSync(join(tmpdir(),'ark-plan-'));
  return new Promise((resolve,reject)=>{
    const args=[...launcher.leading,'exec','--ephemeral','--ignore-user-config','--skip-git-repo-check','--sandbox','read-only',
      '-c','approval_policy="never"','--color','never',...(model?['--model',model]:[]),'-'];
    const env={};
    for(const k of ['PATH','PATHEXT','SystemRoot','SystemDrive','ComSpec','LOCALAPPDATA','APPDATA','HOME','USERPROFILE','TMP','TEMP','TMPDIR','LANG','CODEX_HOME','HTTPS_PROXY','HTTP_PROXY','NO_PROXY','SSL_CERT_FILE'])if(process.env[k])env[k]=process.env[k];
    const cp=spawn(launcher.command,args,{cwd:dir,stdio:['pipe','pipe','pipe'],env,windowsHide:true,shell:false,signal});
    let out='',settled=false;
    const finish=(err,v)=>{if(settled)return;settled=true;err?reject(err):resolve(v)};
    cp.stdout.setEncoding('utf8');
    cp.stdout.on('data',x=>{out+=x;if(out.length>20000){cp.kill();finish(Error('答复过长'))}});
    cp.stderr.resume();cp.stdin.on('error',()=>{});
    cp.on('error',()=>finish(Error('Codex 无法启动')));
    cp.on('close',code=>finish(code===0?null:Error('请确认 Codex CLI 已登录'),out));
    cp.stdin.end(instructions+'\n'+prompt);
  }).finally(()=>{try{rmSync(dir,{recursive:true,force:true})}catch{}});
}
function compatibleEndpoint(){
  const host=process.env.ARK_MODEL_BASE_URL;
  if(!host)return null;
  const url=new URL(host);
  ensure(!url.username&&!url.password&&!url.hash&&!url.search&&(url.protocol==='https:'||url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)),'模型地址必须使用 HTTPS 或本机地址');
  url.pathname=url.pathname.replace(/\/+$/,'')+'/chat/completions';
  return url;
}
async function compatibleText({key,model,prompt,signal}){
  const url=compatibleEndpoint();
  ensure(url&&model,'请配置兼容接口根地址和模型');
  const r=await fetch(url,{method:'POST',redirect:'error',signal,
    headers:{'content-type':'application/json',...(key?{authorization:'Bearer '+key}:{})},
    body:JSON.stringify({model,messages:[{role:'system',content:instructions},{role:'user',content:prompt}],max_tokens:1300,response_format:{type:'json_object'}})});
  ensure(r.ok,'模型连接失败');
  const chunks=[];let n=0;for await(const chunk of r.body){n+=chunk.length;ensure(n<300000,'回复过长');chunks.push(chunk)}
  return JSON.parse(Buffer.concat(chunks).toString('utf8')).choices?.[0]?.message?.content;
}
export function modelAccess({drivers={deepseek:harnessText,compatible:compatibleText,codex:cliText}}={}){
  const keys=new Map();let busy=false;
  const available=()=>({
    deepseek:{name:label.deepseek,ready:!!(keys.get('deepseek')||process.env.DEEPSEEK_API_KEY),model:process.env.ARK_DEEPSEEK_MODEL||defaults.deepseek},
    compatible:{name:label.compatible,ready:!!process.env.ARK_MODEL_BASE_URL,model:process.env.ARK_MODEL_NAME||'',host:compatibleEndpoint()?.host},
    codex:{name:label.codex,ready:!!locateCodex(),model:''}
  });
  return async(action,args={})=>{
    if(action==='status')return available();
    const provider=args.provider;
    ensure(Object.hasOwn(label,provider),'无效的模型来源');
    if(action==='key'){
      ensure(provider!=='codex','Codex 使用自己的登录状态');
      const value=args.value?.trim();
      ensure(typeof value==='string'&&value.length<=2048&&!/[\s\x00-\x1f]/.test(value),'密钥格式错误');
      if(value)keys.set(provider,value);else keys.delete(provider);
      return available();
    }
    ensure(action==='advise'&&!busy,'已有模型请求在运行，或请求参数无效');
    const status=available()[provider];
    ensure(status.ready,'模型未配置，请先设置 Key 或使用本机规则');
    const model=args.model?.trim()||status.model;
    ensure(!model&&provider==='codex'||/^[a-zA-Z0-9][\w.:/-]{0,99}$/.test(model),'模型名有误');
    const idea=String(args.idea??'').trim();
    ensure(idea&&idea.length<=480&&!/[\x00-\x08]|\bsk-[a-z0-9_-]{10}|bearer\s|access_token|\bcred=|password\s*[:=]/i.test(idea),'请输入战术想法，不要输入任何密码或凭据');
    ensure(typeof args.stage==='string'&&/^[a-zA-Z0-9_#-]{2,72}$/.test(args.stage),'关卡编号无效');
    const task={stage:args.stage,preset:presetKeys.includes(args.preset)?args.preset:'open',idea};
    const key=keys.get(provider)??process.env[provider==='deepseek'?'DEEPSEEK_API_KEY':'ARK_MODEL_API_KEY'];
    busy=true;
    try{
      let raw;
      try{raw=await drivers[provider]({model,key:provider==='codex'?undefined:key,prompt:inputPrompt(task),signal:AbortSignal.timeout(90000)})}
      catch{throw Error(label[provider]+' 暂时没有返回建议。请检查登录、网络、模型或密钥。原有条件已经保留。')}
      return {...validateAdvice(raw,task),provider,model};
    }finally{busy=false}
  };
}
