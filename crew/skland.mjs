import {randomUUID,randomBytes,createHmac} from 'node:crypto';
import {join} from 'node:path';
import {ensure} from '../catalog/source.mjs';
import {openDB} from '../catalog/db.mjs';
import {qrModel} from '../scripts/share.mjs';
import {home,loadJSON,putJSON} from './home.mjs';
import {parseBox,rosterBook} from './format.mjs';
import {saveBox,findRole,boxSummary} from './store.mjs';

function accountKey(role){
  const path=join(home(),'device.json');
  let local=loadJSON(path);
  if(!local){local={salt:randomBytes(32).toString('hex')};putJSON(path,local)}
  return createHmac('sha256',local.salt).update('arknights/'+role.channel+'/'+role.uid).digest('hex');
}
// Use the upstream client in memory. Never expose scan codes, credentials,
// account tokens, complete player info or UID to the UI or AI.
export async function sdk(){
  const {createClient}=await import('skland-kit');
  const client=createClient({timeout:14000});
  const {hypergryph:auth,player}=client.collections;
  return {
    start:()=>auth.generateScanLoginUrl(),
    async check(scanId){
      let result;
      try{result=await auth.getScanStatus(scanId)}
      catch(e){
        const msg=String(e.cause?.msg??'');
        if(/未扫码|等待扫码|等待扫描/.test(msg))return {state:'waiting'};
        if(/已扫码|待确认|已扫描|等待确认/.test(msg))return {state:'scanned'};
        if(/取消|过期|失效|超时/.test(msg))return {state:'expired'};
        throw Error('连接森空岛失败，请稍后重试');
      }
      if(!result?.scanCode)return {state:result?.scanStatus==='SCANNED'?'scanned':'waiting'};
      const token=await auth.getOAuthTokenByScanCode(result.scanCode);
      const grant=await auth.grantAuthorizeCode(token);
      ensure(grant?.code,'扫码授权无效');
      const session=await client.signIn(grant.code);
      ensure(session?.cred&&session?.token,'请重新登录');
      return {state:'authorized',bindings:await player.getBinding()};
    },
    async player(uid){return player.getInfo({uid})},
    async end(){await client.storage.clear();await client.storage.dispose()}
  };
}
const rolesOf=bindings=>(bindings?.list??[]).filter(a=>a.appCode==='arknights').flatMap(a=>a.bindingList??[])
  .filter(r=>!r.isDelete&&/^\d{1,22}$/.test(String(r.uid??'')))
  .map(r=>({key:randomUUID(),uid:String(r.uid),channel:String(r.channelMasterId??r.channelName??''),
    label:String(r.nickName||'博士').replace(/[<>\x00-\x1f]/g,'').slice(0,25),
    server:/bilibili|哔哩|B服/i.test(String(r.channelName??''))||String(r.channelMasterId)==='2'?'B服':r.isOfficial?'官服':'个人',
    tail:String(r.uid).slice(-3)}));
const secureTime=(p,ms)=>new Promise((resolve,reject)=>{
  const t=setTimeout(()=>reject(Error('连接超时')),ms);t.unref?.();
  Promise.resolve(p).then(resolve,reject).finally(()=>clearTimeout(t));
});
export function createLogin({connect=sdk,clock=Date.now,open=openDB}={}){
  let current=null,busy=false;
  const closed=async s=>{if(!s)return;clearTimeout(s.timer);if(s===current)current=null;try{await s.client?.end()}catch{}};
  const expire=(s,ms)=>{
    clearTimeout(s.timer);s.expires=clock()+ms;
    s.timer=setTimeout(()=>void closed(s),ms);s.timer.unref();
  };
  const active=s=>s===current&&clock()<s.expires;
  const reply=s=>({id:s.id,state:s.state,expires:s.expires,
    ...(s.state==='choose'?{roles:s.roles.map(({key,label,server,tail})=>({key,label,server,tail}))}:{})});
  const session=id=>{
    ensure(current&&id===current.id&&active(current),'登录已结束，请重新扫码');
    return current;
  };
  return {
    stop:()=>closed(current),
    async call(action,args={}){
      if(action==='cancel'){
        if(current&&args.id===current.id)await closed(current);
        return {state:'closed'};
      }
      ensure(!busy,'上一步正在处理。');busy=true;
      try{
        if(action==='start'){
          await closed(current);
          const s={id:randomUUID(),state:'waiting',client:null,next:0};current=s;expire(s,130000);
          try{
            s.client=await connect();
            const {scanId,scanUrl}=await secureTime(s.client.start(),24000);
            const url=new URL(scanUrl);
            ensure(active(s)&&url.protocol==='hypergryph:'&&url.hostname==='scan_login'&&typeof scanId==='string'&&scanId.length>0&&
              url.searchParams.get('scanId')===scanId&&scanUrl.length<512,'登录链接无效');
            s.scanId=scanId;
            const qr=qrModel(scanUrl);ensure(qr,'生成二维码失败');
            return {...reply(s),qr};
          }catch{await closed(s);throw Error('森空岛暂时无法生成二维码。请检查网络及依赖，也可使用文件导入。')}
        }
        const s=session(args.id);
        if(action==='poll'){
          if(!['waiting','scanned'].includes(s.state)||clock()<s.next)return reply(s);
          s.next=clock()+1800;
          try{
            const status=await secureTime(s.client.check(s.scanId),45000);
            ensure(active(s),'会话已过期');
            if(status.state==='expired'){await closed(s);return {state:'expired'}}
            if(status.state==='authorized'){
              s.scanId=null;s.roles=rolesOf(status.bindings);s.state='choose';expire(s,4*60000);
              if(!s.roles.length){await closed(s);return {state:'unbound'}}
            }else s.state=status.state==='scanned'?'scanned':'waiting';
            return reply(s);
          }catch{await closed(s);throw Error('未能完成扫码授权。请确保已在森空岛绑定角色，或改用干员表。')}
        }
        if(action==='select'&&s.state==='choose'){
          const role=s.roles.find(t=>t.key===args.role);ensure(role,'请选择本次登录绑定的角色');
          let info;
          try{info=await secureTime(s.client.player(role.uid),23000)}
          catch{await closed(s);throw Error('读取干员时连接失败，请重新扫码或改用文件。')}
          if(!active(s)||!Array.isArray(info?.chars)||info.status?.uid!=null&&String(info.status.uid)!==role.uid){
            await closed(s);throw Error('返回的角色数据不一致或没有干员，原档案已保留');
          }
          // Release the upstream session before previewing or writing.
          await s.client.end().catch(()=>{});s.client=null;
          const db=open();
          try{
            const data=parseBox(rosterBook(db),info.chars,{remote:true});
            const account=accountKey(role),prev=findRole(account);
            s.pending={data,account,server:role.server,old:prev?boxSummary(prev):null,label:role.label||'博士'};
            s.roles=[];s.state='preview';expire(s,5*60000);
            return {...reply(s),...data,...{server:role.server,old:s.pending.old,label:s.pending.label}};
          }catch(e){await closed(s);throw e}finally{db.close()}
        }
        if(action==='save'&&s.state==='preview'){
          const {data,account,server,old,label}=s.pending;
          ensure(!data.skipped.length||args.acceptPartial===true,'存在未识别的干员，请先确认导入范围');
          const db=open();
          try{
            ensure(active(s),'会话已结束');
            ensure(!(!old&&findRole(account)),'此角色已有档案，请刷新');
            const profile=saveBox(db,{id:old?.id,revision:old?.revision,label:args.label||old?.label||label,server,operators:data.operators,
              mode:data.skipped.length&&old?'merge':'replace'},{source:'skland',account});
            await closed(s);return {state:'saved',profile};
          }finally{db.close()}
        }
        throw Error('登录步骤不匹配，请重新扫码。');
      }finally{busy=false}
    }
  };
}
