import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';

// The player is one file. Do not expose local source, .git or raw data.
const file=new URL('../index.html',import.meta.url);
const server=createServer(async (req,res)=>{
  try{
    if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
    const path=new URL(req.url,'http://127.0.0.1').pathname;
    if(!['/','/index.html'].includes(path))return res.writeHead(404).end();
    const html=await readFile(file);
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff','Content-Length':html.length});
    res.end(req.method==='HEAD'?undefined:html);
  }catch{res.writeHead(400).end();}
});
server.listen(Number(process.env.PORT??4173),'127.0.0.1',()=>{
  console.log('打开 http://127.0.0.1:'+server.address().port+' ，按 Ctrl+C 停止。');
});
