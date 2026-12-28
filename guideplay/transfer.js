// Loaded only from the local portal, never from a shared document.
export async function copyToPhone(container,potential,guide){
  const token=document.querySelector('meta[name="ark-local"]').content;
  const request=async(action,params={})=>{
    const r=await fetch('/api/transfer',{method:'POST',headers:{'content-type':'application/json','x-ark-local':token},body:JSON.stringify({action,...params})});
    const x=await r.json();if(!r.ok)throw Error(x.error||'无法打开手机传输');return x;
  };
  const info=await request('list');
  const dialog=document.createElement('dialog');dialog.className='share-box';dialog.setAttribute('aria-label','手机打开');
  dialog.innerHTML='<div class="statrow"><h2>手机打开</h2><button class="icon" id="done" aria-label="关闭手机分享">×</button></div>'+
    '<p>只会提供当前选中的跟打文件，<b>10 分钟后失效</b>。同一网络下知道完整链接的人可以读取，管理库与个人记录不会共享。</p>'+
    '<div id="options"><label>选择可信的本地网络<select id="address"></select></label><button class="solid" id="start">仅分享本条，显示二维码</button></div>'+
    '<div id="live" hidden><p id="current-levels"></p><div id="qr"></div><p id="code"></p><button class="bordered" id="end">立即停止分享</button></div>'+
    '<div class="subtle" id="share-note"></div>';
  dialog.querySelector('h2').textContent='手机打开 '+guide.stage;
  container.append(dialog);const find=id=>dialog.querySelector('#'+id),notes=find('share-note');
  const available=info.interfaces.filter(t=>!t.virtual);
  for(const o of available){const opt=document.createElement('option');opt.value=o.address;opt.textContent=o.name+' · '+o.address;find('address').append(opt)}
  const hint='手机与电脑连同一可信网络。若扫码失败，请下载单文件发到手机，用浏览器打开。无须关闭防火墙。';
  notes.textContent=available.length?hint:'没有可用的局域网地址。可用下载按钮把攻略发到手机。';
  find('options').hidden=!available.length;let timer;
  const show=x=>{
    if(!dialog.isConnected)return;
    clearTimeout(timer);find('options').hidden=true;find('live').hidden=false;find('code').textContent=x.url;
    const same=x.id===guide.id&&x.revision===guide.revision&&String(x.potential??'')===String(potential??'');
    find('current-levels').textContent=same?'正在分享 '+guide.stage+(x.potential?' · '+x.potential.join(' / ')+' 潜':''):'正在分享另一份操作轴或练度。请先停止分享再重新生成。';
    find('qr').replaceChildren();
    if(!same){find('code').textContent='';notes.textContent=hint;return;}
    if(x.qr){
      const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),size=x.qr.length+8;
      svg.setAttribute('viewBox','0 0 '+size+' '+size);svg.setAttribute('shape-rendering','crispEdges');
      const p=document.createElementNS(ns,'path');let parts='';
      x.qr.forEach((a,i)=>[...a].forEach((s,j)=>{if(s==='1')parts+='M'+(j+4)+' '+(i+4)+'h1v1h-1z'}));
      p.setAttribute('d',parts);p.setAttribute('fill','#000');svg.append(p);find('qr').replaceChildren(svg);
    }
    notes.textContent=(x.qr?'可扫码在浏览器里打开。':'请复制上方链接到手机浏览器。')+new Date(x.expires).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})+' 自动停止。'+hint;
    timer=setTimeout(()=>{find('live').hidden=true;find('options').hidden=!available.length;notes.textContent='已过期。'+hint},Math.max(0,x.expires-Date.now()));
  };
  if(info.open)show(info.open);
  find('start').onclick=async()=>{
    find('start').disabled=true;
    try{show(await request('start',{address:find('address').value,potential,id:guide.id,revision:guide.revision}))}catch(e){notes.textContent=e.message}finally{find('start').disabled=false}
  };
  find('end').onclick=async()=>{
    try{await request('stop');clearTimeout(timer);find('live').hidden=true;find('options').hidden=!available.length;notes.textContent='已停止。'+hint}catch(e){notes.textContent=e.message}
  };
  find('done').onclick=()=>dialog.close();
  dialog.onclose=()=>{clearTimeout(timer);dialog.remove()};dialog.showModal();
}
