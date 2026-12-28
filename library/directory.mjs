// Fast, read-only index over the latest revision of each guide. Opening
// the directory does not execute a battle or load replay geometry.
import {version,modeNames} from '../catalog/db.mjs';
import {allGuides} from './archive.mjs';
import {libraryState} from '../showcase/collection.mjs';
import {targetIndex} from '../showcase/targets.mjs';
import {validStamp} from './fast.mjs';

const unique=a=>[...new Set(a.filter(Boolean))];
const order=['hard','main','activity','daily','promote','campaign','crisis','rogue','memory','legion','sandbox'];
const standard=s=>String(s??'').normalize('NFKC').toLowerCase().replaceAll('－','-').trim();
const difficulty=g=>g.difficulty==='FOUR_STAR'?'突袭':g.difficulty==='SIX_STAR'?'险地':
  g.mode!=='hard'&&g.environment==='TOUGH'?'磨难':g.environment==='NORMAL'?'标准':'';
const number=id=>+(id.match(/\d+/)?.[0]??999);
export function directory(db,opts={}){
  const ref=version(db,opts.ref),shelf=libraryState(),targets=targetIndex(db,ref);
  const tree=new Map(),rows=new Map(),words=standard(opts.query).split(/\s+/).filter(Boolean);
  const compare=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
  let count=0,personal=0,favorites=0;
  for(const g of allGuides()){
    const entry=shelf.get(g.id+'@'+g.revision);
    if(!validStamp(g)||entry?.hidden||entry&&g.digest!==entry.guideDigest)continue;
    const mine=!g.id.startsWith('example-')||g.revision>1;
    const draft=!!g.summary?.provisional;
    const tag=unique([...(g.tags??[]),...entry?.labels??[],...g.context?.verified??[]]);
    const team=unique([...g.steps.map(v=>v.name),...g.summary?.reserve?.map(v=>v.name)??[]]);
    const target=targets.get(g.stageId),boss=target?.bosses??[];
    const mode=g.mode||'other',title=modeNames[mode]??'其他',level=difficulty(g);
    const terms=standard([g.stage,g.stageId,g.name,g.topic,title,level,g.title,...boss,...team,...tag].join(' '));
    if(words.some(w=>/^[a-z]*\d*-(?:[a-z]+-)?\d+$/i.test(w)?standard(g.stage)!==w:!terms.includes(w)))continue;
    if(opts.mode&&mode!==opts.mode||opts.group&&g.group!==opts.group||opts.mine&&!mine||opts.saved&&!entry?.saved)continue;
    const key=g.group||g.topic||mode;
    if(!tree.has(mode))tree.set(mode,{id:mode,title,groups:new Map(),stages:0,count:0});
    const group=tree.get(mode);
    if(!group.groups.has(key))group.groups.set(key,{id:key,title:g.topic||title,stages:[],count:0});
    const part=group.groups.get(key);
    let item=rows.get(g.stageId);
    if(!item){
      item={id:g.stageId,code:g.stage,name:g.name,level,bosses:boss,plans:[],current:!!target?.battle};
      rows.set(g.stageId,item);part.stages.push(item);group.stages++;
    }
    item.plans.push({id:g.id,revision:g.revision,title:g.title,operators:team,tags:tag,mine,saved:!!entry?.saved,draft});
    count++;group.count++;part.count++;
    if(mine)personal++;if(entry?.saved)favorites++;
  }
  const weight=k=>order.includes(k)?order.indexOf(k):100;
  const sections=[...tree.values()].sort((a,b)=>weight(a.id)-weight(b.id)||compare.compare(a.title,b.title)).map(a=>{
    const chapter=['main','hard'].includes(a.id);
    const groups=[...a.groups.values()].sort((x,y)=>chapter?number(x.id)-number(y.id)||compare.compare(x.id,y.id):0);
    for(const b of groups)b.stages.sort((x,y)=>compare.compare(x.code,y.code)||Number(!!x.level)-Number(!!y.level)||compare.compare(x.id,y.id));
    return {...a,groups};
  });
  return {ref,count,stages:rows.size,personal,favorites,sections};
}
