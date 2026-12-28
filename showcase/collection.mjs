import {archiveRoot,personal,writeEntry,getRecord} from '../library/archive.mjs';
import {contentId,ensure} from '../catalog/source.mjs';
import {randomUUID} from 'node:crypto';
const stamp=x=>x.id+'@'+x.revision;
export function assertShelf(a,guide){
  const {digest,...v}=a;
  ensure(a.format==='ark-shelf/1'&&contentId(v)===digest,'收藏记录校验失败');
  ensure(typeof a.event==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(a.event)&&
    typeof a.at==='string'&&Number.isFinite(Date.parse(a.at))&&Number.isSafeInteger(a.index)&&a.index>0,'收藏事件无效');
  ensure(typeof a.saved==='boolean'&&typeof a.hidden==='boolean'&&Array.isArray(a.labels)&&a.labels.length<=12&&
    a.labels.every(t=>typeof t==='string'&&t.length>0&&t.length<=24&&t.trim()===t),'收藏状态或标签无效');
  if(guide!==undefined)ensure(guide&&a.id===guide.id&&a.revision===guide.revision&&a.guideDigest===guide.digest,'收藏引用的攻略版本不同');
}
export function libraryState(){
  const all=personal('shelf').sort((a,b)=>a.index-b.index||a.at.localeCompare(b.at));
  const current=new Map();
  for(const a of all){
    assertShelf(a);
    current.set(stamp(a),a);
  }
  return current;
}
export function changeShelf(db,args){
  const g=getRecord(args.id,args.revision),prev=libraryState().get(stamp(g));
  const next={
    format:'ark-shelf/1',id:g.id,revision:g.revision,guideDigest:g.digest,index:(prev?.index??0)+1,
    saved:args.saved??prev?.saved??false,hidden:args.hidden??prev?.hidden??false,
    labels:[...new Set((args.labels??prev?.labels??[]).map(v=>v.trim()).filter(Boolean))],
    at:new Date().toISOString(),event:randomUUID()
  };
  ensure(next.labels.length<=12&&next.labels.every(s=>s.length<=24),'单条最多 12 个个人标签，每个不超过 24 字');
  if(args.index!=null)ensure((prev?.index??0)===args.index,'收藏已变化，请先刷新');
  const e={...next,digest:contentId(next)};
  assertShelf(e,g);
  writeEntry(archiveRoot()+'/shelf','s-'+e.event,e);
  return e;
}
