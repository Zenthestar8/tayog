import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd();const types={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.md':'text/plain'};
http.createServer(async(req,res)=>{try{const decoded=decodeURIComponent(new URL(req.url,'http://localhost').pathname);const name=path.resolve(root,'.'+decoded);if(name!==root&&!name.startsWith(root+path.sep)){res.writeHead(403).end();return;}const file=(await stat(name)).isDirectory()?path.join(name,'index.html'):name;res.writeHead(200,{'Content-Type':types[path.extname(file)]??'application/octet-stream','Cache-Control':'no-store'});res.end(await readFile(file));}catch{res.writeHead(404).end('Not found');}}).listen(4173,'127.0.0.1',()=>console.log('Local: http://127.0.0.1:4173'));
