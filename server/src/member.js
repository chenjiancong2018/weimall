import {get,run} from './db.js';
import {atomicWrite} from './orderLifecycle.js';

const tiers = [
  {name:'青芽会员', min:0, reward:10},
  {name:'银叶会员', min:100, reward:12},
  {name:'金叶会员', min:500, reward:15},
  {name:'黑金会员', min:2000, reward:20}
];
export function member(uid) {
  const {days,today}=get("SELECT COUNT(DISTINCT date(created_at)) days, MAX(date(created_at)=date('now','localtime')) today FROM checkins WHERE user_id=?",uid);
  const spent=get("SELECT COALESCE(SUM(MAX(0,total-discount)),0) n FROM orders WHERE user_id=? AND status IN ('comment','done')",uid).n;
  const growth=days*10+Math.floor(spent/100);
  const level=tiers.findLast(t=>growth>=t.min);
  return {days,today:!!today,spent,growth,level,next:tiers.find(t=>growth<t.min)||null,tiers};
}
export function signIn(uid){
  return atomicWrite(()=>{
    const m=member(uid);
    if(m.today) return null;
    const points=m.level.reward;
    run('INSERT INTO checkins(user_id,points) VALUES(?,?)',uid,points);
    run('INSERT INTO points(user_id,title,amount) VALUES(?,?,?)',uid,'签到得积分',points);
    run('UPDATE users SET points=points+? WHERE id=?',points,uid);
    return {points};
  });
}
