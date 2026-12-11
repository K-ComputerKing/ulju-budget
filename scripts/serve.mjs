import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, extname, sep } from 'node:path';
const root = resolve(fileURLToPath(new URL('../',import.meta.url)),process.argv[2] || '.');
const port = Number(process.env.PORT || 8080);
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'};
createServer((req,res)=>{
  try {
    const url = new URL(req.url,'http://localhost');
    let path = resolve(root,'.'+decodeURIComponent(url.pathname));
    if (path !== root && !path.startsWith(root+sep)) {res.writeHead(403).end(); return;}
    if (statSync(path).isDirectory()) path=resolve(path,'index.html');
    if (!statSync(path).isFile()) {res.writeHead(404).end();return;}
    res.writeHead(200,{'Content-Type':types[extname(path)] || 'application/octet-stream','Cache-Control':'no-cache'});
    createReadStream(path).pipe(res);
  } catch {res.writeHead(404).end('Not found');}
}).listen(port,'127.0.0.1',()=>console.log(`http://127.0.0.1:${port}/`));
