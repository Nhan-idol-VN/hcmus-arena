import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configModule } from './config.mjs';

const built = process.argv.includes('--built');
const root = resolve(fileURLToPath(new URL(built ? '../dist/' : '../public/',import.meta.url)));
const config = built ? null : configModule(process.env);
const types = {'.json':'application/json; charset=utf-8','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const port = Number(process.env.PORT || 3000);
createServer(async(req,res)=>{
  try {
    if(req.url==='/api/check-ac'){
      const {default:handler}=await import('../api/check-ac.mjs');
      res.status=code=>{res.statusCode=code;return res;};
      res.json=body=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(body));};
      await handler(req,res);return;
    }
    const path = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file = resolve(root,'.'+(path==='/'?'/index.html':path));
    if (!file.startsWith(root+sep)) throw Error('Invalid path');
    const body = path==='/config.js' && !built ? config : await readFile(file);
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','X-Content-Type-Options':'nosniff'});
    res.end(body);
  } catch {
    res.writeHead(404);res.end('Not found');
  }
}).listen(port,'127.0.0.1',()=>console.log('Arena: http://127.0.0.1:'+port));
