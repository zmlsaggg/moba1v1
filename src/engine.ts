import type { Hero } from "./types";
export type CombatKind = "hit" | "ability" | "critical" | "block" | "system";
export interface ArenaObstacle { id:string; x1:number; x2:number; d1:number; d2:number; kind:"crate"|"rock"|"pillar"; }
export const ARENA_OBSTACLES:ArenaObstacle[] = [
  {id:"west-ruin",x1:.405,x2:.455,d1:.38,d2:.57,kind:"rock"},
  {id:"east-crate",x1:.555,x2:.615,d1:.54,d2:.72,kind:"crate"},
  {id:"north-pillar",x1:.265,x2:.305,d1:.27,d2:.43,kind:"pillar"},
  {id:"south-crate",x1:.735,x2:.785,d1:.72,d2:.86,kind:"crate"}
];
export interface NavTarget {x:number;depth:number;obstacleId:string}
export interface Fighter { hero:Hero; hp:number; maxHp:number; x:number; depth:number; navTarget?:NavTarget; side:"left"|"right"; attackCooldown:number; abilityCooldown:number; blockCooldown:number; flash:number; recoil:number; action:"idle"|"walk"|"attack"|"cast"|"block"|"hit"|"victory"; actionTime:number; lastDamage:number; lastBlocked:number; popupText:string; popupTime:number; popupKind:"hit"|"critical"|"block"|"ability"|"none"; }
export interface BattleEvent {time:number;text:string;side:"left"|"right"|"system";kind:CombatKind;amount?:number}
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const pick=<T,>(items:T[],fallback:T):T=>items.length?items[Math.floor(Math.random()*items.length)]:fallback;
const metric=(ax:number,ay:number,bx:number,by:number)=>Math.hypot(bx-ax,(by-ay)*.68);
function segmentHitsRect(ax:number,ay:number,bx:number,by:number,r:ArenaObstacle,pad:number){
  const minX=r.x1-pad,maxX=r.x2+pad,minY=r.d1-pad,maxY=r.d2+pad,dx=bx-ax,dy=by-ay;
  let t0=0,t1=1;
  const clip=(p:number,q:number)=>{if(Math.abs(p)<1e-9)return q>=0;const t=q/p;if(p<0){if(t>t1)return false;if(t>t0)t0=t;}else{if(t<t0)return false;if(t<t1)t1=t;}return true;};
  return clip(-dx,ax-minX)&&clip(dx,maxX-ax)&&clip(-dy,ay-minY)&&clip(dy,maxY-ay);
}
function pointBlocked(x:number,depth:number,pad:number){return ARENA_OBSTACLES.some(o=>x>=o.x1-pad&&x<=o.x2+pad&&depth>=o.d1-pad&&depth<=o.d2+pad);}
function chooseDetour(f:Fighter,target:Fighter,o:ArenaObstacle):NavTarget{
  const pad=.048;
  const corners=[{x:o.x1-pad,depth:o.d1-pad},{x:o.x1-pad,depth:o.d2+pad},{x:o.x2+pad,depth:o.d1-pad},{x:o.x2+pad,depth:o.d2+pad}];
  const valid=corners.filter(p=>p.x>.06&&p.x<.94&&p.depth>.12&&p.depth<.9&&!pointBlocked(p.x,p.depth,.012)&&!segmentHitsRect(p.x,p.depth,target.x,target.depth,o,.004));
  valid.sort((a,b)=>metric(f.x,f.depth,a.x,a.depth)+metric(a.x,a.depth,target.x,target.depth)-metric(f.x,f.depth,b.x,b.depth)-metric(b.x,b.depth,target.x,target.depth));
  const best=valid[0]||corners.sort((a,b)=>metric(f.x,f.depth,a.x,a.depth)-metric(f.x,f.depth,b.x,b.depth))[0];
  return {x:clamp(best.x,.07,.93),depth:clamp(best.depth,.14,.88),obstacleId:o.id};
}
export class Duel {
 fighters:[Fighter,Fighter];events:BattleEvent[]=[];elapsed=0;running=false;finished=false;winner:Fighter|null=null;
 constructor(left:Hero,right:Hero){this.fighters=[{hero:left,hp:left.stats.health,maxHp:left.stats.health,x:.19,depth:.61,side:"left",attackCooldown:.7,abilityCooldown:4,blockCooldown:0,flash:0,recoil:0,action:"idle",actionTime:0,lastDamage:0,lastBlocked:0,popupText:"",popupTime:0,popupKind:"none"},{hero:right,hp:right.stats.health,maxHp:right.stats.health,x:.81,depth:.61,side:"right",attackCooldown:1.1,abilityCooldown:6,blockCooldown:0,flash:0,recoil:0,action:"idle",actionTime:0,lastDamage:0,lastBlocked:0,popupText:"",popupTime:0,popupKind:"none"}];this.log("THE BELL RINGS — FIGHT!","system","system");}
 private log(text:string,side:BattleEvent["side"],kind:CombatKind,amount?:number){this.events.unshift({time:this.elapsed,text,side,kind,amount});this.events=this.events.slice(0,12);}
 private damage(attacker:Fighter,target:Fighter,base:number,kind:"hit"|"ability"){
  const raw=base*(.88+Math.random()*.24),critical=kind==="hit"&&Math.random()<.14,amount=Math.max(1,raw*(critical?1.75:1)*100/(100+Math.max(0,target.hero.stats.armor)*.8));
  if(target.blockCooldown<=0&&Math.random()<.19){const blocked=Math.round(amount*.72),dealt=amount-blocked;target.lastBlocked=blocked;target.popupText="BLOCK";target.popupTime=.82;target.popupKind="block";target.blockCooldown=2.2;target.action="block";target.actionTime=.42;target.hp=Math.max(0,target.hp-dealt);if(dealt>0)target.lastDamage=dealt;this.log(target.hero.name+" PERFECT GUARD · "+blocked+" damage blocked",target.side,"block",blocked);return;}
  target.hp=Math.max(0,target.hp-amount);target.lastDamage=Math.round(amount);target.popupText=(critical?"CRIT ":"")+("-"+Math.round(amount));target.popupTime=.88;target.popupKind=critical?"critical":kind;target.flash=.28;target.recoil=.035;target.action="hit";target.actionTime=.24;
  if(critical)this.log("CRITICAL! "+attacker.hero.name+" lands "+Math.round(amount)+" damage",attacker.side,"critical",Math.round(amount));else this.log(attacker.hero.name+" hits "+target.hero.name+" · "+Math.round(amount)+" damage",attacker.side,kind,Math.round(amount));
 }
 private move(f:Fighter,target:Fighter,dt:number,speed:number){
  let goalX=target.x,goalDepth=target.depth;
  const blocking=ARENA_OBSTACLES.find(o=>segmentHitsRect(f.x,f.depth,target.x,target.depth,o,.035));
  if(blocking){if(!f.navTarget||f.navTarget.obstacleId!==blocking.id)f.navTarget=chooseDetour(f,target,blocking);goalX=f.navTarget.x;goalDepth=f.navTarget.depth;if(metric(f.x,f.depth,goalX,goalDepth)<.025){f.navTarget=undefined;goalX=target.x;goalDepth=target.depth;}}else f.navTarget=undefined;
  const dx=goalX-f.x,dy=(goalDepth-f.depth)*.68,distance=Math.hypot(dx,dy);if(distance<1e-5)return;
  const step=Math.min(distance,dt*.205*speed),nx=f.x+dx/distance*step,nd=f.depth+(dy/distance*step)/.68;
  if(!pointBlocked(nx,nd,.025)){f.x=clamp(nx,.07,.93);f.depth=clamp(nd,.14,.88);}else{f.navTarget=undefined;}
 }
 step(dt:number){
  if(!this.running||this.finished)return;this.elapsed+=dt;const [a,b]=this.fighters;
  for(let i=0;i<2;i++){
   const f=this.fighters[i],target=this.fighters[1-i];f.attackCooldown-=dt;f.abilityCooldown-=dt;f.blockCooldown-=dt;f.flash=Math.max(0,f.flash-dt);f.recoil=Math.max(0,f.recoil-dt*.12);f.popupTime=Math.max(0,f.popupTime-dt);f.actionTime=Math.max(0,f.actionTime-dt);
   if(f.actionTime===0&&["attack","cast","block","hit"].includes(f.action))f.action="idle";
   let distance=metric(f.x,f.depth,target.x,target.depth);const reach=f.hero.attackType==="melee"?.115:.245;
   if(distance>reach){this.move(f,target,dt,clamp(f.hero.stats.speed/360,.55,1.35));if(f.action==="idle")f.action="walk";}
   else if(distance<reach*.58){const away=target.x-f.x;f.x=clamp(f.x-Math.sign(away)*dt*.025,.07,.93);}
   distance=metric(f.x,f.depth,target.x,target.depth);
   if(f.attackCooldown<=0&&distance<=reach+.025&&target.hp>0){f.action="attack";f.actionTime=.28;this.damage(f,target,f.hero.stats.attack*(.72+Math.random()*.2),"hit");f.attackCooldown=clamp(f.hero.stats.attackRate,.62,1.8);}
   const abilityReach=f.hero.attackType==="melee"?.29:.43;
   if(f.abilityCooldown<=0&&distance<=abilityReach&&target.hp>0){const ability=String(pick(f.hero.abilities,"Signature move"));const dx=target.x-f.x;f.x=clamp(f.x+Math.sign(dx)*.025,.07,.93);f.action="cast";f.actionTime=.55;f.popupText=ability.toUpperCase().slice(0,16);f.popupTime=.72;f.popupKind="ability";this.damage(f,target,f.hero.stats.attack*(1.35+Math.random()*.55),"ability");f.abilityCooldown=7+Math.random()*2.5;this.log(f.hero.name+" casts "+ability.toUpperCase(),f.side,"ability");}
  }
  if(a.hp<=0||b.hp<=0){this.finished=true;this.running=false;this.winner=a.hp>b.hp?a:b;this.winner.action="victory";this.log(this.winner.hero.name+" TAKES THE WIN!","system","system");}
  else if(this.elapsed>=90){this.finished=true;this.running=false;this.winner=a.hp/a.maxHp>=b.hp/b.maxHp?a:b;this.winner.action="victory";this.log("TIME — "+this.winner.hero.name+" wins on remaining health.","system","system");}
 }
 start(){if(!this.finished)this.running=true;}
 pause(){this.running=false;}
}