// Read text and numeric cells only. Never evaluate formulas, macros, links or paths.
import {inflateRawSync} from 'node:zlib';
import {SaxesParser} from 'saxes';
import {ensure} from '../catalog/source.mjs';
import {sheetRows} from './format.mjs';

function archive(bytes){
  ensure(Buffer.isBuffer(bytes)&&bytes.length>=22&&bytes.length<=4*1024*1024,'仅支持不超过 4 MB 的标准 XLSX');
  const u16=p=>bytes.readUInt16LE(p),u32=p=>bytes.readUInt32LE(p);
  let end=bytes.length-22;
  while(end>=Math.max(0,bytes.length-65557)&&!(u32(end)===0x06054b50&&end+22+u16(end+20)===bytes.length))end--;
  ensure(end>=0&&u32(end)===0x06054b50&&u16(end+4)===0&&u16(end+6)===0,'XLSX 目录不完整');
  const entries=new Map(),n=u16(end+10);
  let index=u32(end+16),budget=0;
  ensure(n<=240&&index+u32(end+12)===end,'表格文件过多或目录异常');
  for(let i=0;i<n;i++){
    ensure(index+46<=end&&u32(index)===0x02014b50,'XLSX 条目损坏');
    const len=u16(index+28),name=bytes.subarray(index+46,index+46+len).toString('utf8');
    if(/^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(name)){
      const size=u32(index+24),compressed=u32(index+20),ptr=u32(index+42),kind=u16(index+10);
      ensure(!entries.has(name)&&size<=6*1024*1024&&(budget+=size)<=12*1024*1024&&!(u16(index+8)&1)&&[0,8].includes(kind),'表格加密、重复或内容过大');
      entries.set(name,()=>{
        ensure(ptr+30<end&&u32(ptr)===0x04034b50,'压缩数据损坏');
        const start=ptr+30+u16(ptr+26)+u16(ptr+28);
        ensure(start+compressed<=end,'压缩数据越界');
        const data=bytes.subarray(start,start+compressed),raw=kind===8?inflateRawSync(data,{maxOutputLength:size+1}):data;
        ensure(raw.length===size,'表格大小不符');
        return raw.toString('utf8');
      });
    }
    index+=46+len+u16(index+30)+u16(index+32);
  }
  ensure(index===end,'文件目录异常');
  return entries;
}
function xml(value,open,text,close){
  const p=new SaxesParser();let depth=0;
  p.on('doctype',()=>{throw Error('XLSX 不能包含文档实体')});
  p.on('opentag',tag=>{ensure(++depth<60,'表格嵌套过深');open(tag.name.split(':').at(-1),tag.attributes)});
  p.on('text',text);p.on('closetag',tag=>{depth--;close(tag.name.split(':').at(-1))});
  p.write(value).close();
}
export function xlsxRows(bytes){
  try{
    const entries=archive(bytes),shared=[];let line='',inText=false;
    const strings=entries.get('xl/sharedStrings.xml');
    if(strings)xml(strings(),k=>{if(k==='si')line='';inText=k==='t'},s=>{if(inText)line+=s},k=>{
      if(k==='si'){ensure(shared.length<90000,'数据量过大');shared.push(line)}
      if(k==='t')inText=false;
    });
    for(const [key,read]of entries){
      if(!key.includes('/sheet'))continue;
      const rows=[];let row,idx=0,mode,value,on=false,formula=false;
      xml(read(),(k,a)=>{
        if(k==='row'){row=[];idx=0}
        if(k==='c'){
          const label=/^([A-Z]+)\d+$/.exec(a.r??'')?.[1];
          if(label)idx=[...label].reduce((v,c)=>v*26+c.charCodeAt(0)-64,0)-1;
          ensure(idx>=0&&idx<70&&row,'列数过多');mode=a.t;value='';formula=false;
        }
        if(k==='f')formula=true;
        if(k==='v'||k==='t')on=true;
      },s=>{if(on)value+=s},k=>{
        if(k==='v'||k==='t')on=false;
        if(k==='c'){
          ensure(!formula,'请先将公式转为数值');row[idx++]=mode==='s'?shared[Number(value)]??'':value;
        }
        if(k==='row'){ensure(rows.length<1500,'行数过多');rows.push(Array.from(row,v=>v??''));row=null}
      });
      if(rows.some(vals=>vals.includes('等级')&&vals.some(v=>['干员名称','干员名','干员','干员ID'].includes(v))))return sheetRows(rows);
    }
    throw Error('没有干员表');
  }catch{throw Error('无法读取 XLSX。请确认是未加密且不含公式的「干员练度表」，或另存为 UTF-8 CSV。')}
}
