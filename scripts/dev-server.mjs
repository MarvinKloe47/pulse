import {createServer} from 'node:http';
import {readFile,realpath} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {networkInterfaces} from 'node:os';
const args=Object.fromEntries(process.argv.slice(2).map(s=>s.replace(/^--/,'').split('=')));
const port=Number(args.port??5174),host=args.host??'127.0.0.1';
const root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
 try{
  let pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(pathname==='/'){res.writeHead(302,{Location:'/dist/index.html'+new URL(req.url,'http://localhost').search}).end();return;}
  if(pathname==='/dist/')pathname='/dist/index.html';
  if(!/^\/(dist|tests)\//.test(pathname)||pathname.includes('\0')||/(^|[\/\\])(\.|node_modules|.*\.bundle)/.test(pathname)){res.writeHead(403).end();return;}
  const target=await realpath(resolve(root,'.'+pathname));
  if(!target.startsWith(resolve(root)+sep)){res.writeHead(403).end();return;}
  const content=await readFile(target);res.writeHead(200,{'Content-Type':types[extname(target)]??'application/octet-stream'});res.end(req.method==='HEAD'?undefined:content);
 }catch{res.writeHead(404).end('Not found');}
}).listen(port,host,()=>{
 console.log(`Pulse: http://127.0.0.1:${port}/`);
 if(host==='0.0.0.0')for(const values of Object.values(networkInterfaces()))for(const ip of values??[])if(ip.family==='IPv4'&&!ip.internal)console.log(`WLAN/LAN: http://${ip.address}:${port}/`);
});
