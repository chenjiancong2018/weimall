import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
function npm(cwd,args){
 const cmd=process.platform==='win32'?'cmd.exe':'npm';
 const argv=process.platform==='win32'?['/d','/c','npm',...args]:args;
 if(spawnSync(cmd,argv,{cwd,stdio:'inherit'}).status!==0)process.exit(1);
}
for(const dir of ['web','admin','server']){
 if(!existsSync(dir+'/node_modules'))npm(dir,['ci','--no-fund','--no-audit']);
 if(dir!=='server' && (!existsSync(dir+'/dist/index.html')||process.argv.includes('--build')))npm(dir,['run','build']);
}
await import('./server/scripts/classroom.js');
