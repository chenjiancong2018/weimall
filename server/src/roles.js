import {all,get,run} from './db.js';
import {ok,fail} from './middleware.js';
import bcrypt from 'bcryptjs';

const pages={
  owner:['home','operations','goods','categories','marketing','banners','users','orders','staff','profile'],
  operator:['home','operations','goods','categories','marketing','banners','profile'],
  support:['orders','profile']
};
const sections={dashboard:'home',deals:'marketing',audience:'marketing',storefront:'banners',upload:'goods',refunds:'orders',avatar:'profile'};
export function permissions(r){
  r.use((req,res,next)=>{
    const {role}=get('SELECT role FROM admins WHERE id=?',req.auth.id);
    const area=req.path.split('/')[1].toLowerCase();
    const section=Object.hasOwn(sections,area)?sections[area]:area;
    if(!Object.hasOwn(pages,role)||!pages[role].includes(section))return fail(res,'无此操作权限',403,403);
    req.pages=pages[role];
    next();
  });
  r.get('/staff',(req,res)=>ok(res,all('SELECT id,username,role FROM admins ORDER BY id')));
  r.post('/staff',(req,res)=>{
    const {username,password,role}=req.body||{};
    if(!['operator','support'].includes(role)||typeof username!=='string'||!username.trim()||username.length>30||
      typeof password!=='string'||password.trim().length<8||Buffer.byteLength(password)>72)return fail(res,'请输入账号、角色及至少八位密码');
    if(get('SELECT id FROM admins WHERE username=?',username.trim()))return fail(res,'账号已存在');
    run('INSERT INTO admins(username,password_hash,role) VALUES(?,?,?)',username.trim(),bcrypt.hashSync(password,10),role);
    return ok(res,null);
  });
  r.put('/staff/:id',(req,res)=>{
    const role=req.body?.role;
    if(!['operator','support','blocked'].includes(role))return fail(res,'角色无效');
    const change=run("UPDATE admins SET role=?,session_version=session_version+1 WHERE id=? AND role!='owner' AND role<>?",role,req.params.id,role);
    return change.changes?ok(res,null):fail(res,'账号受保护或未变更');
  });
}
