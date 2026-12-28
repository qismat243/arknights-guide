// This optional local-network server has one unguessable endpoint and no
// database, write routes or filesystem access. The hub remains loopback-only.
import {createServer} from 'node:http';
import {networkInterfaces} from 'node:os';
import {randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
import {ensure} from '../catalog/source.mjs';
const localIp=s=>/^(10\.|192\.168\.|172\.(?:1[6-9]|2[0-9]|3[01])\.)/.test(s);
export function lanOptions(){
  return Object.entries(networkInterfaces()).flatMap(([name,ips])=>ips.filter(x=>!x.internal&&x.family==='IPv4'&&localIp(x.address))
    .map(x=>({name,address:x.address,virtual:/Virtual|WSL|Loopback|VMware|vEthernet|Docker|Tailscale|VPN/i.test(name)})))
    .sort((a,b)=>Number(a.virtual)-Number(b.virtual)||Number(!/WLAN|Wi-Fi|无线/i.test(a.name))-Number(!/WLAN|Wi-Fi|无线/i.test(b.name)));
}
export function qrModel(raw){
  // Reuse the QR implementation bundled with an existing npm installation.
  // A plain address remains usable on machines with a stand-alone Node binary.
  const load=createRequire(import.meta.url);
  for(const path of ['qrcode-terminal/vendor/QRCode',join(dirname(process.execPath),'node_modules','npm','node_modules','qrcode-terminal','vendor','QRCode')]){
    try{
      const QR=load(path),q=new QR(-1,0);q.addData(raw);q.make();
      return Array.from({length:q.getModuleCount()},(_,i)=>Array.from({length:q.getModuleCount()},(_,j)=>q.isDark(i,j)?'1':'0').join(''));
    }catch{}
  }
  return null;
}
export async function openTransfer(body,address,minutes=10,stage='H7-4'){
  ensure(/^[A-Z0-9-]{2,28}$/.test(stage),'无效的关卡编号');
  ensure((address==='127.0.0.1'||lanOptions().some(a=>a.address===address&&!a.virtual))&&typeof body==='string'&&Buffer.byteLength(body)<=12*1024*1024,'请选择本机可信的无线或有线网卡');
  const token=randomBytes(20).toString('base64url'),path='/'+token+'/'+stage+'.html';
  let port,expires=Date.now()+minutes*60000;
  const send=createServer((req,res)=>{
    const ok=['GET','HEAD'].includes(req.method)&&req.headers.host===address+':'+port&&req.url===path&&Date.now()<expires;
    const data=ok?body:'Not found';
    res.writeHead(ok?200:404,{'Content-Type':(ok?'text/html':'text/plain')+'; charset=utf-8','Content-Length':Buffer.byteLength(data),
      'X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"});
    res.end(req.method==='HEAD'?undefined:data);
  });
  send.headersTimeout=5000;send.requestTimeout=8000;send.keepAliveTimeout=2500;send.maxConnections=8;
  await new Promise((resolve,reject)=>{send.once('error',reject);send.listen(0,address,resolve)});
  port=send.address().port;
  const url='http://'+address+':'+port+path;
  const stop=()=>{if(send.listening){send.close();send.closeAllConnections()}};
  const timer=setTimeout(stop,minutes*60000);timer.unref();send.once('close',()=>clearTimeout(timer));
  return {url,expires,qr:qrModel(url),stop,open:()=>send.listening};
}
