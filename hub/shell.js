import {esc,icon} from './atlas.js';
const paths={
  plan:'M12 2 22 12 12 22 2 12Z M12 7v10M7 12h10',
  library:'M3 6h18v14H3zM6 3h12 M10 10l5 3-5 3z',
  archive:'M4 6c0-4 16-4 16 0v12c0 4-16 4-16 0z M4 6c0 4 16 4 16 0M4 12c0 4 16 4 16 0',
  settings:'M3 7h4m4 0h10M3 17h11m4 0h3M7 4h4v6H7ZM14 14h4v6h-4Z',
  person:'M8 8a4 4 0 1 0 8 0 4 4 0 1 0 -8 0M4 20c0-8 16-8 16 0',
  swap:'M3 7h17l-4-4M21 17H4l4 4',
  down:'M6 9l6 6 6-6'
};
export const glyph=(k,n=20)=>paths[k]?'<svg width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>':icon(k,n);
const $=id=>document.getElementById(id);
const all=k=>document.querySelectorAll(k);
const token=document.querySelector('meta[name=ark-local]').content;
export async function player(action='accounts',scope={}){
  const r=await fetch('/api/crew',{method:'POST',headers:{'content-type':'application/json','x-ark-local':token},body:JSON.stringify({...scope,action})});
  const data=await r.json();
  if(!r.ok||data.error)throw Error(data.error??'账号读取失败');
  return data;
}
export function shell({switchTo,toast}){
  const rail=$('rail'),dialog=$('accountPanel');
  for(const el of all('[data-icon]'))el.insertAdjacentHTML('afterbegin',glyph(el.dataset.icon,el.tagName==='SPAN'?18:20));
  let current;
  const syncProfile=d=>{
    current=d;const profile=d.players.find(v=>v.id===d.active);
    $('playerName').textContent=profile?.label??'本机访客';
    $('playerDetail').textContent=profile?profile.server+'  /  '+profile.count+' 名干员':'登录或导入';
    $('accountLink').title=profile?.label??'个人信息';
    $('accountLink').classList.toggle('identified',!!profile);
  };
  const closeMenu=()=>{
    rail.classList.remove('expanded');$('veil').hidden=true;
    $('menu').setAttribute('aria-expanded','false');document.body.classList.remove('nav-exposed');
  };
  $('menu').onclick=()=>{rail.classList.add('expanded');$('veil').hidden=false;$('menu').setAttribute('aria-expanded','true');document.body.classList.add('nav-exposed');rail.querySelector('a').focus()};
  $('veil').onclick=closeMenu;
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&rail.classList.contains('expanded')){closeMenu();$('menu').focus()}});
  rail.addEventListener('click',ev=>{if(ev.target.closest('a'))closeMenu()});
  document.addEventListener('click',ev=>{if(!ev.target.closest('.collection-menu'))document.querySelector('.collection-menu').open=false});
  const openAccount=async()=>{
    closeMenu();
    dialog.innerHTML='<div class="panel-cap"><h2 id="profileTitle">切换账号</h2><button class="icon" data-close aria-label="关闭">'+icon('close')+'</button></div><div class="accounts"></div><div class="account-actions"><a href="/connect" class="bordered">森空岛扫码</a><a class="solid" href="#crew/import">导入账号</a></div>';
    if(!dialog.open)dialog.showModal();
    const body=dialog.querySelector('.accounts');
    body.textContent='读取账号…';
    try{
      const data=await player();
      syncProfile(data);
      const options=[...data.players,{id:'',label:'本机访客'}];
      body.innerHTML=options.map(v=>'<button class="profile-choice" data-pick="'+esc(v.id)+'" '+(v.id===(data.active??'')?'aria-current="true" disabled':'')+'><span class="profile-icon">'+glyph('person')+'</span><span><b>'+esc(v.label)+'</b><small>'+esc(v.id?v.server+'　'+v.count+' 名干员':'使用示例练度')+'</small></span>'+(v.id===(data.active??'')?icon('check'):'')+'</button>').join('')+
        '<a class="link" href="#crew">个人信息与练度 '+icon('next',14)+'</a>';
    }catch(e){body.textContent=e.message}
  };
  dialog.addEventListener('click',async e=>{
    const b=e.target.closest('[data-pick]');
    if(!b){if(e.target.closest('a,[data-close]')||e.target===dialog)dialog.close();return}
    b.disabled=true;
    try{
      const d=await player('choose',{id:b.dataset.pick||null,expectedProfile:current.active??'guest'});
      syncProfile(d);dialog.close();await switchTo(d);
    }catch(err){b.disabled=false;toast(err.message)}
  });
  $('switchProfile').onclick=openAccount;
  for(const b of all('[data-open-account]'))b.onclick=openAccount;
  function show(name){
    closeMenu();dialog.close();document.querySelector('.collection-menu').open=false;
    const list=['home','directory','featured','all','hidden','mine','saved','boss','rules','stage','tag'].includes(name);
    const selected=list?'home':name;
    $('mast').hidden=!list;
    document.body.dataset.view=name;
    for(const a of all('#nav a,#navSettings,#accountLink,#collections a')){
      const match=a.closest('#collections')?(name==='stage'?'directory':name==='featured'?'home':name):a.id==='accountLink'?'crew'===selected?'crew':'':selected;
      if(a.hash==='#'+match)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    }
    if(!list)document.querySelector('.collection-menu').open=false;
    $('collections').hidden=['rules','boss'].includes(name);
    $('mast').querySelector('h1').textContent=({rules:'流派规则',boss:'高难选题',hidden:'已隐藏'})[name]??'攻略库';
  }
  return {show,openAccount,syncProfile,refresh:async()=>syncProfile(await player()),revision:()=>current?.players?.find(o=>o.id===current.active)?.revision,id:()=>current===undefined?undefined:current.active??'guest'};
}
