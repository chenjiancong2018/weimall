// 仅用于课堂。本进程完全隔离于磁盘业务库。
import express from 'express';
import bcrypt from 'bcryptjs';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';
process.env.WEIMALL_DB=':memory:';
process.env.JWT_SECRET=randomBytes(32).toString('hex');
const {initSchema,seed}=await import('../src/schema.js');
const {run,UPLOAD_DIR}=await import('../src/db.js');
const {startExpiryWorker}=await import('../src/orderLifecycle.js');
const {default:front}=await import('../src/routes/front.js');
const {default:admin}=await import('../src/routes/admin.js');
const {limitLogin}=await import('../src/rateLimit.js');
initSchema();seed();startExpiryWorker();
const hash=bcrypt.hashSync('Campus88',10);
for(const role of ['operator','support'])run('INSERT INTO admins(username,password_hash,role) VALUES(?,?,?)',role,hash,role);
const id=run("INSERT INTO users(username,password_hash) VALUES('student',?)",hash).lastId;
run("INSERT INTO users(username,password_hash) VALUES('visitor',?)",hash);
const address=run("INSERT INTO addresses(user_id,name,phone,province,city,district,detail,is_default) VALUES(?,'演示同学','13800000000','广东省','深圳市','南山区','教学楼一层',1)",id).lastId;
for(const [kind,title,goods,team] of [['team','双人一起购',1,2],['flash','每日秒杀',2,1],['limited','限量好物',3,1]]){
  run("INSERT INTO deals(title,kind,goods_id,price,capacity,team,starts,ends) SELECT ?,?,id,CAST(price*0.8 AS INTEGER),6,?,?,? FROM goods WHERE id=?",title,kind,team,Date.now()-10000,Date.now()+86400000,goods);
}
for(const [site,port] of [['web',18781],['admin',18780]]){
  const root=fileURLToPath(new URL('../../'+site+'/dist/',import.meta.url));
  if(!existsSync(root+'index.html'))throw Error('请先构建 '+site);
  const app=express();
  app.use(express.json());
  app.use('/uploads',express.static(UPLOAD_DIR));
  app.post(['/api/admin/login','/api/auth/login'],limitLogin);
  app.use('/api',front);
  app.use('/api/admin',admin);
  app.use('/api',(req,res)=>res.status(404).json({code:404,message:'接口不存在'}));
  app.use(express.static(root));
  app.get(/.*/,(req,res)=>res.sendFile(root+'index.html'));
  await new Promise((resolve,reject)=>app.listen(port,'127.0.0.1',resolve).once('error',reject));
}
async function post(path,data,token=''){
 const response=await fetch('http://127.0.0.1:18781/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(data)});
 const result=await response.json();
 if(result.code!==0) throw Error(path+' '+result.message);
 return result.data;
}
const buyer=(await post('auth/login',{username:'student',password:'Campus88'})).token;
const boss=(await post('admin/login',{username:'cjc',password:'123456'})).token;
for(const g of [4,5,6]){
 const o=await post('orders',{items:[{goods_id:g,quantity:1}],address_id:address},buyer);
 await post('orders/'+o.id+'/pay',{},buyer);
 if(g===6)continue;
 await post('admin/orders/'+o.id+'/ship',{carrier:'校园快递',number:'DEMO100'+g},boss);
 if(g===4)await post('orders/'+o.id+'/receive',{},buyer);
}
console.log('课堂演示已就绪 · 前台 http://127.0.0.1:18781 · 后台 http://127.0.0.1:18780 · Ctrl+C 退出');
