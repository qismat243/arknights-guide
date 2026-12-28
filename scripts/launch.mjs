// Prepare a source checkout or run the self-contained Windows package.
import {readFileSync,existsSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
process.chdir(root);
const wants=s=>process.argv.includes(s);
const read=p=>JSON.parse(readFileSync(join(root,p),'utf8'));
const run=(file,...args)=>{
  const child=spawnSync(process.execPath,[file,...args],{cwd:root,stdio:'inherit'});
  if(child.error)throw child.error;
  if(child.status!==0)throw Error('准备步骤没有完成，重新启动可继续。');
};
function depsReady(){
  const lock=read('package-lock.json');
  return Object.entries(lock.packages).every(([path,pkg])=>{
    if(!path||pkg.optional||pkg.dev)return true;
    try{return read(join(path,'package.json')).version===pkg.version}catch{return false}
  });
}
function install(){
  const bin=dirname(process.execPath);
  const npm=[process.env.npm_execpath,join(bin,'node_modules/npm/bin/npm-cli.js'),join(bin,'../lib/node_modules/npm/bin/npm-cli.js')].find(p=>p&&existsSync(p));
  if(!npm)throw Error('找不到 npm。请安装带 npm 的 Node.js 24 后运行 npm ci --ignore-scripts。');
  console.log('首次启动，按锁定版本从 npm 安装组件…');
  run(npm,'ci','--ignore-scripts','--no-audit','--no-fund','--omit=dev');
  if(!depsReady())throw Error('依赖与锁定版本不同，请重新解压后再试。');
}
try{
  if(Number(process.versions.node.split('.')[0])<24)throw Error('本机需要 Node.js 24 或更新版本。');
  if(!depsReady()){
    if(wants('--offline'))throw Error('离线启动缺少依赖。请先运行 npm ci --ignore-scripts。');
    install();
  }
  const {openDB,store,version,revStats}=await import('../catalog/db.mjs');
  const lock=read('catalog.lock.json');
  const inspect=()=>{
    if(!existsSync(join(store,'catalog.sqlite')))return {active:null};
    const db=openDB();
    try{
      const active=db.prepare("SELECT value FROM kv WHERE key='active'").get()?.value;
      if(!active)return {active:null};
      if(!revStats(db,version(db)))throw Error('当前快照不可用，请用 npm run restore:data 修复。');
      const example=db.prepare('SELECT digest FROM versions WHERE rev=?').get(lock.examples)?.digest;
      return {active,example:example===lock.versions.find(v=>v.rev===lock.examples).manifest};
    }finally{db.close()}
  };
  let status=inspect();
  if(!status.active&&!wants('--offline')){
    console.log('第一次运行需要联网导入国服资料。导入时请保留本窗口。');
    run(join(root,'scripts/restore-data.mjs'),'--current');
    status=inspect();
  }
  if(!status.active)throw Error('缺少关卡资料，请联网启动一次。');
  console.log('本机资料 '+status.active.slice(0,10)+'　程序版本 '+read('package.json').version);
  if(!status.example&&!wants('--offline')&&!wants('--current')){
    console.log('正在补充历史示例所需的版本。');
    try{run(join(root,'scripts/restore-data.mjs'),'--quick');status=inspect()}
    catch{console.warn('未完成示例数据导入。已保留当前可用的关卡资料。')}
  }
  if(!status.example)console.log('首次加载历史示例还需要配套版本。可在设置中补充，当前关卡可直接试算。');
  if(!wants('--prepare')){
    const flags=['--open','--phone','--offline','--temporary','--plan'].filter(wants);
    if(!flags.includes('--phone'))flags.push('--plan');
    const child=spawnSync(process.execPath,[join(root,'scripts/hub.mjs'),...flags],{cwd:root,stdio:'inherit'});
    process.exitCode=child.status??1;
  }
}catch(e){
  console.error('启动未完成。'+e.message);
  console.error('可直接打开 H7-4-手机跟打.html 体验回放。详细步骤见 README.md。');
  process.exitCode=1;
}
