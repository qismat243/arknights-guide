import {openDB} from '../catalog/db.mjs';
import {inspectClient} from '../catalog/client.mjs';
const db=openDB();
try{
  const r=await inspectClient(db,{verifyScenes:true},process.argv[2]);
  console.log('国服数据源',r.upstream,'· 安装基线',r.install??'未找到','· 本机热更新',r.hotUpdate??'未找到');
  if(r.channel==='other')console.log('参考安装来自另一启动器，B 服未核对。');
  if(r.available){
    console.log(r.exact?'完整标记相同':r.dateMatches?'日期相同，完整标记不同':'资源日期不一致或未知');
    const labels={matches:'与当前清单一致',absent:'未找到独立文件',base_only:'只与安装基线一致',not_listed:'无同名清单项',unreadable:'无法读取',differs:'校验值不同'};
    for(const s of r.scenes.items)console.log(s.code,labels[s.state]);
    console.log('与当前清单相符的场景',r.scenes.matches+'/'+r.scenes.total);
  }
  console.log(r.note);
}finally{db.close();}
