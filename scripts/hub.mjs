import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {lanOptions,openTransfer} from './share.mjs';
import {tools,call,failure} from '../ai/tools.mjs';
import {listBoxes} from '../crew/store.mjs';
import {readSheet} from '../crew/portraits.mjs';
import {createLogin} from '../crew/skland.mjs';
import {activeId,runAs,personalFolder} from '../crew/home.mjs';
import {join} from 'node:path';
import {project,openDB} from '../catalog/db.mjs';
import {recordUpdate,updateState} from '../crew/control.mjs';
import {modelAccess} from '../ai/tactics.mjs';

const allowed=new Set(tools.map(x=>x.name));
const intensive=new Set(['catalog_detail','plan_solve','plan_check','plan_options','mobile','account','guide_directory','gallery','challenge_targets','rehearsal','shortlist','hunt','hunt_save','solve','simulate','solve_batch','revalidate_batch','render','revalidate','export_replay','sync','check','entity_detail','client_version','stage_enemies','compare']);
function runTask(name,args,profile=activeId()){
  if(!intensive.has(name))return runAs(profile,()=>call(name,args));
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('hub-worker.mjs',import.meta.url),{workerData:{name,args,profile},execArgv:[]});
    worker.once('message',({ok,value,error})=>ok?resolve(value):reject(Object.assign(Error(error.error),error)));
    worker.once('error',reject);
    worker.once('exit',code=>{if(code)reject(Error('后台任务退出 '+code));});
  });
}
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
  'Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'SAMEORIGIN'};
const shellCSP="default-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-ancestors 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:";
const playerCSP="default-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'self'; form-action 'none'; script-src 'unsafe-inline'; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:";
const asset=new Map([['/app.js',['hub/app.js','text/javascript']],['/theme.css',['hub/theme.css','text/css']],['/logo.svg',['hub/logo.svg','image/svg+xml']]]);
for(const name of ['layout.css','directory.js','directory.css','shell.js','stage-select.js','database.js','database.css','data-detail.js','maps.js','motion.js','portrait.js','flow.js','flow.css','effects.js','link.js','atlas.js','pocket.js','portal.js','practice.js','portal.css','practice.css'])asset.set('/'+name,['hub/'+name,name.endsWith('.css')?'text/css':'text/javascript']);
asset.set('/transfer.js',['guideplay/transfer.js','text/javascript']);
const read=file=>readFile(new URL('../'+file,import.meta.url),'utf8');
export function createHub({networks=lanOptions,login=createLogin(),ai=modelAccess(),refresh=false}={}){
  const token=randomBytes(24).toString('hex');
  let running=0,updating=false,transfer=null,sending=false;
  async function syncData(name='check',args={}){
    if(updating)throw Error('资料正在同步，请稍后再试。');
    updating=true;
    try{const res=await runTask(name,args,null);recordUpdate(true);return res}
    catch(err){recordUpdate(false,'上次没有完成同步，继续使用已校验的本机版本。');throw err}
    finally{updating=false}
  }
  function refreshIfDue(){
    if(updating)return;
    let db;
    try{
      db=openDB();const p=updateState(db);
      if(p.due)void syncData(p.mode).catch(()=>{});
    }catch{/* first-launch setup owns initialization */}
    finally{db?.close()}
  }
  const server=createServer(async(req,res)=>{
    const origin='http://127.0.0.1:'+server.address().port,method=req.method;
    const send=(code,type,body,player=false)=>{
      if(res.headersSent)return;
      res.writeHead(code,{...headers,'Content-Type':type+'; charset=utf-8','Content-Security-Policy':player?playerCSP:shellCSP,'Content-Length':Buffer.byteLength(body)});
      res.end(method==='HEAD'?undefined:body);
    };
    const json=(code,x)=>send(code,'application/json',JSON.stringify(x));
    const text=(code,body)=>send(code,'text/plain',body);
    const owner=activeId();
    const task=async(name,args)=>{
      const sync=['sync','check'].includes(name);
      if(sync&&updating)throw Error('正在检查或同步，请稍后再试');
      if(running>=4)throw Error('已有多个任务进行中，请稍后重试');
      running++;
      try{return sync?await syncData(name,args):await runTask(name,args,owner)}finally{running--}
    };
    try{
      if('http://'+req.headers.host!==origin||req.headers.origin&&req.headers.origin!==origin)return text(403,'只允许本机同源访问');
      const url=new URL(req.url,origin);
      if(url.origin!==origin)return text(403,'无效地址');
      const p=url.pathname;
      if(method==='POST'&&['/api/call','/api/transfer','/api/login','/api/crew','/api/ai','/api/track'].includes(p)){
        if(req.headers.origin!==origin||req.headers['x-ark-local']!==token||req.headers['content-type']?.split(';')[0]!=='application/json')return text(403,'请刷新本地页面后重试');
        const chunks=[];let length=0;
        for await(const c of req){length+=c.length;if(length>(p==='/api/crew'?6*1024*1024:256*1024))return text(413,'请求过长');chunks.push(c);}
        let body;
        try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return json(400,{error:'请求 JSON 格式不正确'})}
        if(!body||typeof body!=='object'||Array.isArray(body))return json(400,{error:'请求格式不正确'});
        if(activeId()!==owner||body.expectedProfile!==undefined&&body.expectedProfile!==(owner??'guest'))return json(409,{error:'已切换档案，请刷新后再试。'});
        if(p==='/api/login'){
          const result=await login.call(body.action,body);
          if(result.state==='saved')transfer?.stop();
          return json(200,result);
        }
        if(p==='/api/ai')return json(200,await ai(body.action,body));
        if(p==='/api/crew'){
          if(body.action==='sheet'){
            if(!owner||body.expectedProfile!==owner)return json(409,{error:'请刷新档案'});
            const content=readSheet(owner,body.index);
            res.writeHead(200,{...headers,'Content-Length':content.length,'Content-Type':'image/jpeg','Content-Security-Policy':"default-src 'none'"});
            return res.end(content);
          }
          if(body.action==='accounts')return json(200,listBoxes());
          if(body.action==='updating')return json(200,{updating});
          if(body.action==='installExamples'){
            if(updating)throw Error('正在更新资料，请稍候。');
            updating=true;
            try{return json(200,await task('account',{action:body.action,body:{}}))}
            finally{updating=false}
          }
          const result=await task('account',{action:body.action,body});
          if(['choose','forget','store','undo'].includes(body.action))transfer?.stop();
          if(body.action==='info'||body.action==='versions')result.syncing=updating;
          return json(200,result);
        }
        if(p==='/api/track'){
          const x=await task('mobile',{id:body.id,revision:body.revision,potential:body.potential??undefined});
          res.setHeader('Content-Disposition','attachment; filename="'+x.code+'-practice.html"');
          return send(200,'text/html',x.body,true);
        }
        if(p==='/api/transfer'){
          const {action,address,potential,id='example-h74-hunters',revision=1}=body;
          const describe=()=>transfer?.open()&&transfer.owner===owner?{url:transfer.url,expires:transfer.expires,qr:transfer.qr,potential:transfer.potential,id:transfer.id,revision:transfer.revision}:null;
          if(action==='list')return json(200,{interfaces:networks(),open:describe()});
          if(sending)throw Error('分享正在启动，请稍后重试');
          if(action==='stop'){transfer?.stop();transfer=null;return json(200,{stopped:true})}
          if(action!=='start'||!networks().some(a=>a.address===address&&!a.virtual))return json(400,{error:'选择本机可信的局域网网卡'});
          sending=true;
          try{
            const page=await task('mobile',{id,revision,potential:potential??undefined});
            if(activeId()!==owner)throw Error('已切换档案，请重新选择要分享的攻略。');
            transfer?.stop();transfer=await openTransfer(page.body,address,10,page.code);
            Object.assign(transfer,{potential:potential??null,owner,id,revision});
            if(!server.listening||activeId()!==owner)transfer.stop();
            return json(200,describe());
          }finally{sending=false}
        }
        const {name,args={}}=body;
        if(!allowed.has(name))return json(400,{error:'不支持该操作'});
        return json(200,await task(name,args));
      }
      if(!['GET','HEAD'].includes(method))return text(405,'请求方式不支持');
      if(p==='/connect')return send(200,'text/html',(await read('hub/link.html')).replace('%%TOKEN%%',token));
      if(p==='/'||p==='/index.html')return send(200,'text/html',(await read('hub/home.html')).replace('%%TOKEN%%',token));
      if(p==='/manage')return send(200,'text/html',(await read('hub/index.html')).replace('%%TOKEN%%',token));
      if(asset.has(p)){const [file,type]=asset.get(p);return send(200,type,await read(file));}
      if(p==='/player'||p==='/player/ds-1')return send(200,'text/html',await read(p==='/player'?'index.html':'results/DS-1.html'),true);
      if(p==='/player/ur-1')return send(200,'text/html',await read('results/UR-1.html'),true);
      if(p==='/player/h8-4')return send(200,'text/html',await read('results/H8-4.html'),true);
      if(p==='/player/7-18')return send(200,'text/html',await read('results/7-18.html'),true);
      if(p==='/player/challenges')return send(200,'text/html',await read('results/challenges.html'),true);
      if(/^\/generated\/[a-f0-9]{24}\.html$/.test(p))return send(200,'text/html',await runAs(owner,()=>readFile(join(personalFolder('generated',join(project,'results','generated')),p.slice(11)),'utf8')),true);
      const m=p.match(/^\/replay\/([a-z0-9][a-z0-9_-]{0,95})(?:\/([1-9]\d{0,7}))?$/);
      if(m)return send(200,'text/html',await task('render',{id:m[1],revision:m[2]?Number(m[2]):undefined}),true);
      text(404,'找不到页面');
    }catch(err){
      if(method==='POST')json(400,failure(err));
      else text(err.code==='ENOENT'?404:400,err.code==='ENOENT'?'找不到文件':err.message);
    }
  });
  let timer;
  if(refresh)server.once('listening',()=>{
    refreshIfDue();
    timer=setInterval(refreshIfDue,30*60*1000);timer.unref();
  });
  server.on('close',()=>{clearInterval(timer);transfer?.stop();void login.stop()});
  return server;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.ARK_PORT??4174);
  const server=createHub({refresh:!process.argv.includes('--offline')});
  if(process.argv.includes('--temporary')){
    // A preview launched without a visible console closes after two idle hours.
    let expiry;
    const renew=()=>{
      clearTimeout(expiry);
      expiry=setTimeout(()=>server.close(),2*60*60*1000);
      expiry.unref();
    };
    server.on('request',renew);server.once('listening',renew);server.once('close',()=>clearTimeout(expiry));
  }
  const open=process.platform==='win32'&&process.argv.includes('--open');
  const suffix=process.argv.includes('--phone')?'#watch/example-h74-hunters/1/phone':process.argv.includes('--plan')?'#plan':'';
  const show=url=>execFile(resolve(process.env.SystemRoot,'explorer.exe'),[url+suffix],{windowsHide:true},()=>{});
  server.on('error',async e=>{
    if(open&&e.code==='EADDRINUSE'){
      const url='http://127.0.0.1:'+port+'/';
      try{
        const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(2000)});
        if(response.ok&&(await response.text()).includes('name="ark-local"')){show(url);return;}
      }catch{}
    }
    console.error(e.code==='EADDRINUSE'?'本地端口已在使用，请检查现有服务或设置 ARK_PORT。':e.message);process.exitCode=1;
  });
  server.listen(port,'127.0.0.1',()=>{
    const url='http://127.0.0.1:'+server.address().port+'/';
    console.log('攻略库 '+url+'  ，按 Ctrl+C 停止');
    if(open)show(url);
  });
}
