const $=id=>document.getElementById(id),body=$('body'),footer=$('actions'),hint=$('status');
const token=document.querySelector('meta[name="ark-local"]').content;
let session='',timer,clock,pending=false,partial=false;
const request=async(action,args={})=>{
  const response=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json','X-Ark-Local':token},body:JSON.stringify({action,id:session,...args})});
  const v=await response.json();if(!response.ok)throw Error(v.error||'登录暂不可用');return v;
};
function el(tag,text,css=''){const x=document.createElement(tag);x.textContent=text;x.className=css;return x}
function button(label,fn,css='solid'){
  const x=el('button',label,css);x.type='button';
  x.onclick=async()=>{if(pending)return;pending=true;x.disabled=true;try{await fn()}catch(e){failed(e.message)}finally{pending=false;x.disabled=false}};
  return x;
}
function reset(stage=1){
  clearTimeout(timer);clearInterval(clock);body.replaceChildren();footer.replaceChildren();
  document.querySelectorAll('.phase').forEach((s,i)=>{s.classList.toggle('on',i<stage);if(i===stage-1)s.setAttribute('aria-current','step');else s.removeAttribute('aria-current')});
}
const cancel=()=>{if(session)request('cancel').catch(()=>{});session='';};
function startPage(msg='森空岛登录'){
  reset();hint.textContent=msg;
  body.append(el('p','只扫描自己生成的登录码，并在手机上确认授权对象为森空岛。'));
  const start=button('生成森空岛登录码',startLogin);start.id='start';footer.append(start);
}
function failed(msg){cancel();startPage(msg||'登录失败，请重试')}
function showQr(mat){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
  const size=mat.length+8;svg.setAttribute('viewBox','0 0 '+size+' '+size);svg.setAttribute('shape-rendering','crispEdges');
  let path='';mat.forEach((a,i)=>[...a].forEach((v,j)=>{if(v==='1')path+='M'+(j+4)+' '+(i+4)+'h1v1h-1z'}));
  p.setAttribute('fill','#000');p.setAttribute('d',path);svg.append(p);
  const qr=el('div','','qr');qr.append(svg);body.append(qr);
}
function setFooter(label,fn){
  const bar=el('div','','row-line');bar.append(button('取消登录',()=>{cancel();startPage()},'bordered'),button(label,fn));footer.append(bar);
}
async function startLogin(){
  cancel();reset();hint.textContent='正在请求二维码…';
  const v=await request('start');session=v.id;hint.textContent='打开森空岛 App 扫码，在手机上确认登录';
  showQr(v.qr);const note=el('p','','sub');body.append(note);
  const tick=()=>{let left=Math.max(0,Math.ceil((v.expires-Date.now())/1000));note.textContent='仅限本机使用 · '+left+' 秒后失效。请勿截图或转发。';if(!left)failed('二维码已过期，请重新生成')};
  tick();clock=setInterval(tick,1000);setFooter('更新二维码',startLogin);timer=setTimeout(poll,2500);
}
async function poll(){
  const id=session;
  try{
    const v=await request('poll');if(id!==session)return;
    if(v.state==='unbound')return failed('没有已绑定的明日方舟角色，请先在森空岛绑定 B 服。');
    if(v.state==='expired')return failed('二维码失效或登录取消。');
    if(v.state==='choose'){
      reset(2);hint.textContent='选择要同步的角色';
      for(const r of v.roles.sort((a,b)=>Number(b.server==='B服')-Number(a.server==='B服'))){
        const item=button('',async()=>{reset(2);hint.textContent='正在读取所选角色的干员…';showPreview(await request('select',{role:r.key}))},'role');
        item.append(el('b',r.label),el('small',r.server+' · 尾号 '+r.tail));body.append(item);
      }
      setFooter('重新扫码',startLogin);return;
    }
    if(v.state==='scanned')hint.textContent='已扫码，请在手机上确认';
    timer=setTimeout(poll,2500);
  }catch(e){if(id===session)failed(e.message)}
}
function showPreview(v){
  reset(3);partial=!!v.skipped.length;
  hint.textContent=v.server+' · '+v.label+'　核对干员';
  body.append(el('b',String(v.operators.length),'ok'),el('span',' 名干员'));
  const desc=v.old?'更新本机已有练度，保留前一版供还原。':'确认后在本机建立独立档案。';
  body.append(el('p',desc+(v.unknownTrust?'其中 '+v.unknownTrust+' 人信赖未知。':'')));
  if(partial)body.append(el('p','有 '+v.skipped.length+' 行不能识别。本次只合并有效行，不会清空旧练度。'+v.skipped[0].reason));
  const list=el('div','');list.id='list';
  for(const op of v.operators){const line=el('div','','slot');line.append(el('b',op.name),el('span','精'+op.elite+' · Lv.'+op.level+' · '+op.potential+' 潜'));list.append(line)}
  body.append(list);
  setFooter(partial?'合并有效行':'确认导入',async()=>{
    const x=await request('save',{acceptPartial:partial});session='';reset(3);
    hint.textContent='导入成功 · '+x.profile.server;body.append(el('p',x.profile.count+' 名干员已经保存在这台电脑。登录授权已释放。'));
    const a=el('a','按我的练度生成攻略','solid');a.href='/#plan';const b=el('a','查看我的干员','bordered');b.href='/#crew';
    const bar=el('div','','row-line');bar.append(b,a);footer.append(bar);
  });
}
startPage();
window.addEventListener('pagehide',()=>{if(session)fetch('/api/login',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json','X-Ark-Local':token},body:JSON.stringify({action:'cancel',id:session})}).catch(()=>{})});
