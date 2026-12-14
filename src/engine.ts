import type { DamageType, GameItem, Hero, HeroAbility } from "./types";

export type CombatKind = "hit" | "ability" | "critical" | "block" | "system" | "purchase" | "gadget" | "passive" | "buff" | "status";
export interface ArenaObstacle { id:string; x1:number; x2:number; d1:number; d2:number; kind:"crate"|"rock"|"pillar"; }
export interface ArenaTerrain { id:string; x1:number; x2:number; d1:number; d2:number; kind:"mire"|"quicksand"|"ice"; label:string; speedMultiplier:number; }
export interface ArenaMap { id:string; name:string; biome:"forest"|"ice"|"volcano"|"desert"|"ocean"|"night"; size:"compact"|"standard"|"wide"; subtitle:string; sky:[string,string,string]; ground:string; groundEdge:string; accent:string; obstacles:ArenaObstacle[]; terrain?:ArenaTerrain[]; }
export const ARENA_MAPS:ArenaMap[]=[
 {id:"verdant-crossroads",name:"Verdant Crossroads",biome:"forest",size:"standard",subtitle:"Ancient jungle ruins",sky:["#14242a","#29433b","#172329"],ground:"#697666",groundEdge:"#45564b",accent:"#83c9ad",obstacles:[
  {id:"west-ruin",x1:.405,x2:.455,d1:.38,d2:.57,kind:"rock"},{id:"east-crate",x1:.555,x2:.615,d1:.54,d2:.72,kind:"crate"},{id:"north-pillar",x1:.265,x2:.305,d1:.27,d2:.43,kind:"pillar"},{id:"south-crate",x1:.735,x2:.785,d1:.72,d2:.86,kind:"crate"},{id:"fallen-log",x1:.15,x2:.235,d1:.52,d2:.62,kind:"rock"},{id:"vine-crate",x1:.79,x2:.845,d1:.34,d2:.47,kind:"crate"},{id:"moss-boulder",x1:.47,x2:.525,d1:.84,d2:.9,kind:"rock"}],terrain:[
  {id:"west-mire",x1:.12,x2:.31,d1:.68,d2:.84,kind:"mire",label:"MIRE",speedMultiplier:.58},{id:"east-mire",x1:.69,x2:.87,d1:.52,d2:.68,kind:"mire",label:"MIRE",speedMultiplier:.62}]},
 {id:"frostbound-pass",name:"Frostbound Pass",biome:"ice",size:"wide",subtitle:"Frozen mountain stronghold",sky:["#8bb6ca","#527f96","#213e53"],ground:"#9abac1",groundEdge:"#557987",accent:"#d4f7ff",obstacles:[
  {id:"ice-spire-west",x1:.22,x2:.28,d1:.38,d2:.54,kind:"pillar"},{id:"ice-boulder",x1:.43,x2:.49,d1:.62,d2:.76,kind:"rock"},{id:"frozen-crate",x1:.68,x2:.75,d1:.3,d2:.46,kind:"crate"},{id:"ice-spire-east",x1:.82,x2:.87,d1:.66,d2:.82,kind:"pillar"},{id:"split-ice-west",x1:.13,x2:.19,d1:.75,d2:.84,kind:"rock"},{id:"watch-crate",x1:.57,x2:.625,d1:.77,d2:.87,kind:"crate"},{id:"frosted-pillar",x1:.34,x2:.38,d1:.25,d2:.4,kind:"pillar"}]},
 {id:"glacier-sanctum",name:"Glacier Sanctum",biome:"ice",size:"compact",subtitle:"Blue ice cathedral",sky:["#557f9d","#244a6a","#10283e"],ground:"#80aab8",groundEdge:"#355d73",accent:"#b7f5ff",obstacles:[
  {id:"sanctum-west",x1:.31,x2:.37,d1:.34,d2:.63,kind:"pillar"},{id:"sanctum-east",x1:.63,x2:.69,d1:.34,d2:.63,kind:"pillar"},{id:"ice-shard",x1:.47,x2:.53,d1:.72,d2:.84,kind:"rock"},{id:"altar-crate",x1:.23,x2:.28,d1:.68,d2:.8,kind:"crate"},{id:"broken-spire",x1:.72,x2:.77,d1:.68,d2:.81,kind:"rock"}]},
 {id:"ashen-caldera",name:"Ashen Caldera",biome:"volcano",size:"wide",subtitle:"Volcanic battlefield",sky:["#351b20","#6c3025","#171519"],ground:"#4d4541",groundEdge:"#272427",accent:"#ff9a54",obstacles:[
  {id:"lava-rock-west",x1:.18,x2:.26,d1:.58,d2:.73,kind:"rock"},{id:"obsidian-pillar",x1:.4,x2:.46,d1:.29,d2:.46,kind:"pillar"},{id:"lava-rock-east",x1:.64,x2:.72,d1:.62,d2:.78,kind:"rock"},{id:"ash-crate",x1:.79,x2:.84,d1:.34,d2:.48,kind:"crate"},{id:"basalt-spine",x1:.3,x2:.36,d1:.75,d2:.85,kind:"rock"},{id:"charred-pillar",x1:.55,x2:.6,d1:.43,d2:.58,kind:"pillar"},{id:"broken-barricade",x1:.84,x2:.89,d1:.72,d2:.82,kind:"crate"}]},
 {id:"sunscorch-dunes",name:"Sunscorch Dunes",biome:"desert",size:"wide",subtitle:"Lost city in the sands",sky:["#e5a56a","#bd7048","#603c35"],ground:"#c49a63",groundEdge:"#79563e",accent:"#ffe0a0",obstacles:[
  {id:"broken-obelisk",x1:.25,x2:.31,d1:.29,d2:.46,kind:"pillar"},{id:"buried-ruin",x1:.45,x2:.53,d1:.62,d2:.78,kind:"rock"},{id:"sandstone-crate",x1:.7,x2:.77,d1:.36,d2:.51,kind:"crate"},{id:"sunken-column",x1:.12,x2:.17,d1:.59,d2:.72,kind:"pillar"},{id:"buried-cart",x1:.82,x2:.88,d1:.64,d2:.76,kind:"crate"}],terrain:[
  {id:"quick-sand",x1:.34,x2:.43,d1:.62,d2:.79,kind:"quicksand",label:"QUICKSAND",speedMultiplier:.7}]},
 {id:"sunken-temple",name:"Sunken Temple",biome:"ocean",size:"compact",subtitle:"Tidal ruins beneath the sea",sky:["#1a6074","#16485a","#102b3c"],ground:"#477f7c",groundEdge:"#28545a",accent:"#8af0dc",obstacles:[
  {id:"coral-west",x1:.2,x2:.27,d1:.42,d2:.59,kind:"rock"},{id:"temple-pillar",x1:.47,x2:.53,d1:.28,d2:.48,kind:"pillar"},{id:"coral-east",x1:.72,x2:.79,d1:.58,d2:.74,kind:"rock"},{id:"coral-arch",x1:.3,x2:.35,d1:.72,d2:.84,kind:"pillar"},{id:"shell-crate",x1:.81,x2:.86,d1:.38,d2:.51,kind:"crate"}]},
 {id:"neon-afterdark",name:"Neon Afterdark",biome:"night",size:"standard",subtitle:"Rain-soaked city arena",sky:["#111a35","#25244b","#111624"],ground:"#343e58",groundEdge:"#20273e",accent:"#9c9bff",obstacles:[
  {id:"neon-west",x1:.3,x2:.36,d1:.32,d2:.49,kind:"crate"},{id:"holo-pillar",x1:.57,x2:.63,d1:.59,d2:.77,kind:"pillar"},{id:"street-block",x1:.78,x2:.84,d1:.3,d2:.45,kind:"rock"},{id:"street-crate",x1:.17,x2:.225,d1:.72,d2:.82,kind:"crate"},{id:"rain-pillar",x1:.43,x2:.475,d1:.77,d2:.87,kind:"pillar"}]}
];
export const DEFAULT_ARENA_MAP=ARENA_MAPS[0];

export const ARENA_OBSTACLES:ArenaObstacle[]=DEFAULT_ARENA_MAP.obstacles;
export interface NavTarget{x:number;depth:number;obstacleId:string}
export type StatusId = "stun"|"freeze"|"burn"|"poison"|"shield"|"silence"|"slow"|"root"|"regen"|"vulnerable";
export interface CombatStatus { id:StatusId; label:string; remaining:number; duration:number; potency:number; stacks:number; source:string; tickTimer:number; }
export type VisualEffectKind = "fire"|"ice"|"poison"|"lightning"|"shield"|"arcane"|"root"|"heal"|"impact"|"projectile"|"explosion"|"wave"|"beam"|"summon"|"trap";
export interface CombatVisualEffect { id:number; kind:VisualEffectKind; x:number; depth:number; sourceX?:number; sourceDepth?:number; remaining:number; duration:number; side:"left"|"right"; label:string; }
export interface CombatClone { id:number; side:"left"|"right"; x:number; depth:number; remaining:number; duration:number; }
export interface CombatZone { id:number; side:"left"|"right"; x:number; depth:number; remaining:number; duration:number; tickTimer:number; radius:number; potency:number; damageType:DamageType; kind:VisualEffectKind; label:string; }
export interface DamageBreakdown { physical:number; magical:number; pure:number; }
export interface Fighter {
  hero:Hero;hp:number;maxHp:number;x:number;depth:number;navTarget?:NavTarget;side:"left"|"right";terrainZone?:string;
  attackCooldown:number;abilityCooldown:number;abilityIndex:number;blockCooldown:number;flash:number;recoil:number;
  damageDealt:DamageBreakdown;damageTaken:DamageBreakdown;
  action:"idle"|"walk"|"attack"|"cast"|"block"|"hit"|"victory";actionTime:number;
  lastDamage:number;lastBlocked:number;popupText:string;popupTime:number;popupKind:"hit"|"critical"|"block"|"ability"|"none";
  purchasedItems:GameItem[];lastPurchaseAt:number;purchaseCount:number;lastGadgetAt:number;gadgetCount:number;powerCubes:number;lastPowerCubeAt:number;statuses:CombatStatus[];
}
export interface BattleEvent{time:number;text:string;side:"left"|"right"|"system";kind:CombatKind;amount?:number;icon?:string;itemId?:string}
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const metric=(ax:number,ay:number,bx:number,by:number)=>Math.hypot(bx-ax,(by-ay)*.68);
function segmentHitsRect(ax:number,ay:number,bx:number,by:number,r:ArenaObstacle,pad:number){
 const minX=r.x1-pad,maxX=r.x2+pad,minY=r.d1-pad,maxY=r.d2+pad,dx=bx-ax,dy=by-ay;let t0=0,t1=1;
 const clip=(p:number,q:number)=>{if(Math.abs(p)<1e-9)return q>=0;const t=q/p;if(p<0){if(t>t1)return false;if(t>t0)t0=t;}else{if(t<t0)return false;if(t<t1)t1=t;}return true;};
 return clip(-dx,ax-minX)&&clip(dx,maxX-ax)&&clip(-dy,ay-minY)&&clip(dy,maxY-ay);
}
function pointBlocked(x:number,depth:number,pad:number,obstacles:ArenaObstacle[]=ARENA_OBSTACLES){return obstacles.some(o=>x>=o.x1-pad&&x<=o.x2+pad&&depth>=o.d1-pad&&depth<=o.d2+pad);}
function chooseDetour(f:Fighter,target:Fighter,o:ArenaObstacle,obstacles:ArenaObstacle[]=ARENA_OBSTACLES,bounds:[number,number]=[.07,.93]):NavTarget{
 const pad=.048,corners=[{x:o.x1-pad,depth:o.d1-pad},{x:o.x1-pad,depth:o.d2+pad},{x:o.x2+pad,depth:o.d1-pad},{x:o.x2+pad,depth:o.d2+pad}];
 const valid=corners.filter(p=>p.x>bounds[0]&&p.x<bounds[1]&&p.depth>.12&&p.depth<.9&&!pointBlocked(p.x,p.depth,.012,obstacles));
 valid.sort((a,b)=>metric(f.x,f.depth,a.x,a.depth)+metric(a.x,a.depth,target.x,target.depth)-metric(f.x,f.depth,b.x,b.depth)-metric(b.x,b.depth,target.x,target.depth));
 const best=valid[0]||corners.sort((a,b)=>metric(f.x,f.depth,a.x,a.depth)-metric(f.x,f.depth,b.x,b.depth))[0];
 return{x:clamp(best.x,bounds[0],bounds[1]),depth:clamp(best.depth,.14,.88),obstacleId:o.id};
}
const activeAbilities=(hero:Hero)=> (hero.abilityDetails||[]).filter(a=>a.kind==="active"||a.kind==="hypercharge");
const passiveAbilities=(hero:Hero)=>(hero.abilityDetails||[]).filter(a=>a.kind==="passive"||a.kind==="star-power"||a.kind==="gear");
interface ItemBonuses { attackFlat:number; health:number; armor:number; speedPercent:number; attackSpeedPercent:number; }
function numberFrom(text:string,patterns:RegExp[]):number{
 for(const pattern of patterns){const match=text.match(pattern);if(match){const value=Number(match[1].replace(/,/g,""));if(Number.isFinite(value))return Math.max(0,value);}}
 return 0;
}
function itemBonuses(item:GameItem):ItemBonuses{
 const text=[item.name,item.category,...(item.stats||[]),item.description,...(item.tags||[])].join(" ").toLowerCase();
 const rawHealth=numberFrom(text,[/\b(?:flat\s+)?(?:hppool|health|hp)\s*[:=]\s*\+?([\d,.]+)/i,/\+?\s*([\d,.]+)\s*(?:bonus\s+)?(?:maximum\s+)?(?:health|hp)\b/i]);
 const rawAttack=numberFrom(text,[/\b(?:flat\s+)?(?:physicalpower|magicalpower|attackdamage|abilitypower|physical\s+power|magical\s+power|physical\s+attack|magical\s+attack|attack\s+damage|attack\s+power)\s*[:=]\s*\+?([\d,.]+)/i,/\+?\s*([\d,.]+)\s*(?:physical|magical|ability)\s+(?:attack|power|damage)\b/i]);
 const rawArmor=numberFrom(text,[/\b(?:flat\s+)?(?:armor|physicalprotection|magicalprotection|defense|protection)\s*[:=]\s*\+?([\d,.]+)/i,/\+?\s*([\d,.]+)\s*(?:physical\s+|magical\s+)?(?:armor|defense|protection)\b/i]);
 const rawMove=numberFrom(text,[/\b(?:flat\s+)?(?:movementspeed|movement\s+speed|move\s+speed)\s*[:=]\s*\+?([\d,.]+)/i,/\+?\s*([\d,.]+)\s*(?:movement\s+speed|move\s+speed)\b/i]);
 const speedPercent=numberFrom(text,[/\+?\s*([\d.]+)\s*%\s*(?:bonus\s+)?(?:movement|move)\s+speed\b/i]);
 const attackSpeedPercent=numberFrom(text,[/\+?\s*([\d.]+)\s*%\s*(?:bonus\s+)?attack\s+speed\b/i]);
 const bonuses:ItemBonuses={attackFlat:Math.min(18,rawAttack*.2),health:Math.min(220,rawHealth*.24),armor:Math.min(14,rawArmor*.26),speedPercent:Math.min(.2,speedPercent/100+rawMove/500),attackSpeedPercent:Math.min(.35,attackSpeedPercent/100)};
 if(!rawHealth&&/health|maxhealth|hp\b|regen|lifesteal|healing/.test(text))bonuses.health+=45;
 if(!rawAttack&&/physicalpower|magicalpower|strength|attack|damage|power/.test(text))bonuses.attackFlat+=6;
 if(!rawArmor&&/protection|defense|armor|dampening|tank/.test(text))bonuses.armor+=3;
 if(!rawMove&&!speedPercent&&/movement|boots|dash|blink|speed/.test(text))bonuses.speedPercent+=.035;
 if(!rawHealth&&!rawAttack&&!rawArmor&&!rawMove&&!speedPercent&&!attackSpeedPercent&&bonuses.attackFlat===0)bonuses.attackFlat=5;
 return bonuses;
}
function itemScore(item:GameItem,hero:Hero){
 const name=item.name.toLowerCase(),roles=hero.roles.join(" ").toLowerCase(),text=[name,item.category,...(item.stats||[]),item.description,...(item.tags||[])].join(" ").toLowerCase();
 let score=Math.max(0,Math.min(18,(item.cost||0)/600));
 if(hero.game==="dota2"){
  if(/blink dagger/.test(name)&&/initiator|disabler/.test(roles))score+=100;
  if(/force staff|glimmer cape/.test(name)&&/support|disabler/.test(roles))score+=65;
  if(/blade mail|vanguard|crimson guard/.test(name)&&/durable|tank|initiator/.test(roles))score+=55;
  if(/maelstrom|desolator|crystalys|battle fury|monkey king bar/.test(name)&&/carry|damage/.test(roles))score+=60;
  if(/power treads|phase boots|arcane boots/.test(name))score+=35;
 } else if(hero.game==="lol"){
  if(/boots|blade|lost chapter|b.f. sword|pickaxe|tear/.test(name))score+=25;
  if(/mythic|legendary/.test(item.category||""))score+=10;
 } else if(hero.game==="mlbb"){
  if(/boots|blade|crystal|orb|armor|immortality/.test(name))score+=20;
 } else if(hero.game==="hok"){
  if(/boots|sword|blade|armor|staff|scepter/.test(name))score+=20;
 }
 if(/physicalpower|magicalpower|attack damage|physical attack|magical power|damage|strength|crit/.test(text))score+=/carry|damage|marksman|hunter|assassin|mage|nuker/.test(roles)?22:10;
 if(/health|maxhealth|hp\b|armor|protection|defense|shield|dampening/.test(text))score+=/tank|durable|guardian|warrior|initiator/.test(roles)?20:8;
 if(/movement|boots|dash|speed/.test(text))score+=12;
 return score;
}

export function recommendStartingItems(hero:Hero,items:GameItem[],limit=3,budget=Infinity):GameItem[]{
 const candidates=items.filter(item=>item.game===hero.game&&item.kind==="item").sort((a,b)=>itemScore(b,hero)-itemScore(a,hero));
 const selected:GameItem[]=[];let remaining=budget;
 for(const item of candidates){
  if(selected.length>=limit)break;
  const cost=Math.max(0,Number(item.cost)||0);
  if(cost>remaining)continue;
  selected.push(item);remaining-=cost;
 }
 return selected;
}

export class Duel{
 fighters:[Fighter,Fighter];events:BattleEvent[]=[];visualEffects:CombatVisualEffect[]=[];clones:CombatClone[]=[];zones:CombatZone[]=[];elapsed=0;running=false;finished=false;winner:Fighter|null=null; private visualId=0;
 private readonly items:GameItem[];
 private readonly terrain:ArenaTerrain[];
 readonly obstacles:ArenaObstacle[];
 readonly bounds:[number,number];
 constructor(left:Hero,right:Hero,items:GameItem[]=[],obstacles:ArenaObstacle[]=ARENA_OBSTACLES,bounds:[number,number]=[.07,.93],terrain:ArenaTerrain[]=[],startingItems:{left?:GameItem[];right?:GameItem[]}={}){
  this.items=items;this.obstacles=obstacles;this.bounds=bounds;this.terrain=terrain;
  this.fighters=[
   {hero:left,hp:left.stats.health,maxHp:left.stats.health,x:bounds[0]+(bounds[1]-bounds[0])*.15,depth:.61,side:"left",attackCooldown:.7,abilityCooldown:2.4,abilityIndex:0,blockCooldown:0,flash:0,recoil:0,action:"idle",actionTime:0,lastDamage:0,lastBlocked:0,popupText:"",popupTime:0,popupKind:"none",damageDealt:{physical:0,magical:0,pure:0},damageTaken:{physical:0,magical:0,pure:0},purchasedItems:[],lastPurchaseAt:-1,purchaseCount:0,lastGadgetAt:-1,gadgetCount:0,powerCubes:0,lastPowerCubeAt:-1,statuses:[]},
   {hero:right,hp:right.stats.health,maxHp:right.stats.health,x:bounds[1]-(bounds[1]-bounds[0])*.15,depth:.61,side:"right",attackCooldown:1.1,abilityCooldown:4.2,abilityIndex:0,blockCooldown:0,flash:0,recoil:0,action:"idle",actionTime:0,lastDamage:0,lastBlocked:0,popupText:"",popupTime:0,popupKind:"none",damageDealt:{physical:0,magical:0,pure:0},damageTaken:{physical:0,magical:0,pure:0},purchasedItems:[],lastPurchaseAt:-1,purchaseCount:0,lastGadgetAt:-1,gadgetCount:0,powerCubes:0,lastPowerCubeAt:-1,statuses:[]}
  ];
  for(const fighter of this.fighters){
   const initial=(startingItems[fighter.side]||[]).filter((item,index,all)=>item.game===fighter.hero.game&&all.findIndex(other=>other.id===item.id)===index).slice(0,3);
   fighter.purchasedItems.push(...initial);fighter.purchaseCount=initial.length;this.refreshMaxHealth(fighter);
   for(const item of initial)this.log(fighter.hero.name+" starts with "+item.name,fighter.side,"purchase",item.cost,item.icon,item.id);
  }
  this.log("THE BELL RINGS — FIGHT!","system","system");
  for(const f of this.fighters){
   for(const passive of passiveAbilities(f.hero).slice(0,2)){
    this.log(f.hero.name+" passive active: "+passive.name,f.side,"passive",undefined,passive.icon);
    const passiveText=(passive.name+" "+(passive.description||"")).toLowerCase();
    if(/counterspell|anti.magic shell|shield|barrier|absorb/.test(passiveText))this.applyStatus(f,"shield","SHIELDED",5,Math.max(1,f.hero.stats.health*.1),passive.name);
   }
  }
 }
 private log(text:string,side:BattleEvent["side"],kind:CombatKind,amount?:number,icon?:string,itemId?:string){
  this.events.unshift({time:this.elapsed,text,side,kind,amount,icon,itemId});this.events=this.events.slice(0,24);
 }
 private addVisual(target:Fighter,kind:VisualEffectKind,label:string,source?:Fighter){
  this.visualEffects.push({id:++this.visualId,kind,x:target.x,depth:target.depth,sourceX:source?.x,sourceDepth:source?.depth,remaining:1.15,duration:1.15,side:target.side,label});
  if(this.visualEffects.length>32)this.visualEffects.shift();
 }
 private itemStats(f:Fighter):ItemBonuses{
  return f.purchasedItems.reduce<ItemBonuses>((total,item)=>{const bonus=itemBonuses(item);return{attackFlat:total.attackFlat+bonus.attackFlat,health:total.health+bonus.health,armor:total.armor+bonus.armor,speedPercent:total.speedPercent+bonus.speedPercent,attackSpeedPercent:total.attackSpeedPercent+bonus.attackSpeedPercent};},{attackFlat:0,health:0,armor:0,speedPercent:0,attackSpeedPercent:0});
 }
 private attackPower(f:Fighter){return Math.max(1,f.hero.stats.attack+this.itemStats(f).attackFlat);}
 private refreshMaxHealth(f:Fighter){
  const previous=f.maxHp,next=f.hero.stats.health+this.itemStats(f).health+f.powerCubes*400;
  f.maxHp=next;if(next>previous)f.hp=Math.min(next,f.hp+(next-previous));else f.hp=Math.min(f.hp,next);
 }
 private hasLineOfSight(from:Fighter,to:Fighter){return !this.obstacles.some(obstacle=>segmentHitsRect(from.x,from.depth,to.x,to.depth,obstacle,.01));}
 private damageTypeFor(f:Fighter,ability?:HeroAbility):DamageType{
  if(ability?.damageType)return ability.damageType;
  const text=(ability?.name||"")+" "+(ability?.description||"");
  if(/true damage|pure damage|ignores? (?:all )?(?:armor|protection)/i.test(text))return "pure";
  if(/physical damage|physical power/i.test(text))return "physical";
  if(/magic(?:al)? damage|magic(?:al)? power|spell damage/i.test(text))return "magical";
  if(ability&&/mage|magical|caster|nuker/i.test(f.hero.roles.join(" ")))return "magical";
  return "physical";
 }
 private spawnClones(f:Fighter,text:string){
  const count=Math.max(2,Math.min(5,Number(text.match(/\b([2-5])\s+(?:clones?|illusions?|copies)\b/i)?.[1])||3));
  const offsets=[[-.055,-.035],[.055,.035],[-.035,.06],[.035,-.06],[.08,0]];let spawned=0;
  for(let i=0;i<count;i++){
   const [dx,dd]=offsets[i],x=clamp(f.x+dx,this.bounds[0],this.bounds[1]),depth=clamp(f.depth+dd,.14,.88);
   if(pointBlocked(x,depth,.02,this.obstacles))continue;
   this.clones.push({id:++this.visualId,side:f.side,x,depth,remaining:2.8,duration:2.8});spawned++;
  }
  this.clones=this.clones.slice(-12);
  if(spawned)this.log(f.hero.name+" creates "+spawned+" afterimages",f.side,"gadget");
 }
 private pushBack(attacker:Fighter,target:Fighter){
  const dx=target.x-attacker.x,dd=target.depth-attacker.depth,length=Math.hypot(dx,dd)||1,steps=5;
  for(let i=0;i<steps;i++){
   const nextX=clamp(target.x+(dx/length)*.018,this.bounds[0],this.bounds[1]),nextDepth=clamp(target.depth+(dd/length)*.012,.14,.88);
   if(pointBlocked(nextX,nextDepth,.025,this.obstacles))break;
   target.x=nextX;target.depth=nextDepth;
  }
  target.navTarget=undefined;target.recoil=.06;target.action="hit";target.actionTime=.28;
  this.addVisual(target,"wave","KNOCKBACK",attacker);this.log(attacker.hero.name+" knocks "+target.hero.name+" back",attacker.side,"ability");
 }
 private addZone(attacker:Fighter,target:Fighter,kind:VisualEffectKind,label:string,damageType:DamageType){
  this.zones.push({id:++this.visualId,side:attacker.side,x:target.x,depth:target.depth,remaining:3.4,duration:3.4,tickTimer:.35,radius:.125,potency:Math.max(3,this.attackPower(attacker)*.1),damageType,kind,label});
  this.zones=this.zones.slice(-8);
 }
 private terrainAt(f:Fighter){return this.terrain.find(zone=>f.x>=zone.x1&&f.x<=zone.x2&&f.depth>=zone.d1&&f.depth<=zone.d2);}
 private applyStatus(target:Fighter,id:StatusId,label:string,duration:number,potency=1,source="Ability"){
  const existing=target.statuses.find(status=>status.id===id);
  if(existing){existing.remaining=Math.max(existing.remaining,duration);existing.duration=Math.max(existing.duration,duration);existing.potency=Math.max(existing.potency,potency);existing.stacks=Math.min(5,existing.stacks+1);}
  else target.statuses.push({id,label,remaining:duration,duration,potency,stacks:1,source,tickTimer:.5});
  target.popupText=label.toUpperCase();target.popupTime=1.05;target.popupKind="ability";
  this.addVisual(target,id==="burn"?"fire":id==="freeze"?"ice":id==="poison"?"poison":id==="shield"?"shield":id==="stun"?"lightning":id==="root"?"root":id==="regen"?"heal":"arcane",label);
  this.log(target.hero.name+" affected by "+label+" · "+duration.toFixed(1)+"s",target.side,"status",undefined);
 }
 private resolveAbilityEffects(attacker:Fighter,target:Fighter,ability:HeroAbility){
  const text=(ability.name+" "+(ability.description||"")).toLowerCase();
  const apply=(id:StatusId,label:string,duration:number,potency=1)=>this.applyStatus(target,id,label,duration,potency,ability.name);
  const visual:VisualEffectKind=/projectile|missile|arrow|bolt|throws?|fires? a|launch/.test(text)?"projectile":
    /explod|detonat|burst|blasts?|area damage/.test(text)?"explosion":
    /shockwave|\bwave\b|slam|quake|pulse|ground (?:slam|pound|smash)/.test(text)?"wave":
    /beam|laser|ray|channel|continuous stream/.test(text)?"beam":
    /summon|summons|clone|illusion|replica|spirit|pet|companion/.test(text)?"summon":
    /trap|mine|place.*device|sets? a snare/.test(text)?"trap":
    /dash|blink|teleport|leap|charge/.test(text)?"lightning":"arcane";
  const damageType=this.damageTypeFor(attacker,ability);
  this.addVisual(target,visual,ability.name,attacker);
  if(/clone|illusion|replica|duplicate|\bcopy\b|copies itself/.test(text))this.spawnClones(attacker,text);
  if(/\b(?:knock(?:s|ed)?|push(?:es|ed)?|repel(?:s|led)?|shove(?:s|d)?)\b.{0,56}\b(?:back|away|backward)\b|\bknockback\b|击飞|击退/.test(text))this.pushBack(attacker,target);
  if(/(?:creates?|leaves?|places?|summons?) .{0,48}(?:zone|field|pool|storm|trap|area)|(?:area|radius|zone).{0,55}(?:damage|burn|poison|slow|heal)|(?:damage|burn|poison|slow|heal).{0,55}(?:over time|for \d+(?:\.\d+)? seconds|in an? area)|lingering|burning ground|poison cloud/.test(text))this.addZone(attacker,target,visual,ability.name,damageType);
  if(/freeze|frozen|frost|ice|chill|冰冻|冻结/.test(text))apply("freeze","FROZEN",2.4);
  else if(/stun|stunned|daze|knock.?down|眩晕/.test(text))apply("stun","STUNNED",1.65);
  else if(/burn|burning|ignite|fire damage|flame|灼烧|燃烧/.test(text))apply("burn","BURNING",4,Math.max(3,this.attackPower(attacker)*.07));
  else if(/poison|venom|toxin|中毒/.test(text))apply("poison","POISONED",4,Math.max(2,this.attackPower(attacker)*.055));
  else if(/shield|barrier|absorb|counterspell|护盾|护甲|免伤/.test(text)){this.applyStatus(attacker,"shield","SHIELDED",4,Math.max(1,attacker.hero.stats.health*.12),ability.name);}
  else if(/damage block|damage reduction/.test(text))apply("shield","SHIELDED",3,Math.max(1,attacker.hero.stats.health*.08));
  else if(/silence|mute|unable to cast|沉默/.test(text))apply("silence","SILENCED",2.2);
  else if(/root|snare|immobiliz|entangle|定身|禁锢/.test(text))apply("root","ROOTED",2);
  else if(/slow|slows|movement speed reduction|cripple|减速/.test(text))apply("slow","SLOWED",3);
  else if(/heal|healing|restore health|regenerat|治疗|回复生命|回血/.test(text))this.applyStatus(attacker,"regen","REGENERATING",3,Math.max(3,attacker.hero.stats.health*.035),ability.name);
  else if(/armor reduction|expose|vulnerab|amplif.*damage/.test(text))apply("vulnerable","VULNERABLE",3);
  else this.addVisual(target,/projectile|missile|arrow|bolt/.test(text)?"impact":"arcane",ability.name,attacker);
  if(/dash|blink|teleport|leap|charge/.test(text)){attacker.x=clamp(attacker.x+(attacker.side==="left"?.055:-.055),this.bounds[0],this.bounds[1]);this.addVisual(attacker,"lightning","DASH",attacker);}
 }
 private damage(attacker:Fighter,target:Fighter,base:number,kind:"hit"|"ability",damageType:DamageType="physical"){
  if(target.hp<=0)return;
  if(kind==="hit"&&attacker.hero.attackType==="ranged")this.addVisual(target,"projectile","BASIC ATTACK",attacker);
  const raw=base*(1+attacker.powerCubes*.1)*(.88+Math.random()*.24),critical=kind==="hit"&&Math.random()<.14;
  const vulnerability=target.statuses.some(status=>status.id==="vulnerable")?1.3:1;
  const targetArmor=Math.max(0,target.hero.stats.armor+this.itemStats(target).armor);
  const resistance=damageType==="pure"?0:damageType==="physical"?targetArmor*.8:Math.max(0,target.hero.stats.magicResist??targetArmor*.45)*.65;
  const amount=Math.max(1,raw*(critical?1.75:1)*vulnerability*100/(100+resistance));
  const applyDamage=(requested:number)=>{
   const dealt=Math.min(target.hp,Math.max(0,requested));target.hp=Math.max(0,target.hp-dealt);
   attacker.damageDealt[damageType]+=dealt;target.damageTaken[damageType]+=dealt;target.lastDamage=Math.round(dealt);
   return dealt;
  };
  if(target.blockCooldown<=0&&Math.random()<.19){
   const blocked=Math.round(amount*.72),dealt=applyDamage(amount-blocked);target.lastBlocked=blocked;target.popupText="BLOCK";target.popupTime=.82;target.popupKind="block";
   target.blockCooldown=2.2;target.action="block";target.actionTime=.42;
   this.log(target.hero.name+" guarded · "+blocked+" "+damageType+" damage blocked",target.side,"block",blocked);return;
  }
  const shield=target.statuses.find(status=>status.id==="shield"&&status.remaining>0);
  let dealt=amount;
  if(shield){const absorbed=Math.min(shield.potency,amount);shield.potency-=absorbed;dealt-=absorbed;target.lastBlocked=Math.round(absorbed);if(shield.potency<=0)target.statuses=target.statuses.filter(status=>status!==shield);this.log(target.hero.name+" shield absorbed "+Math.round(absorbed)+" damage",target.side,"block",Math.round(absorbed));}
  const actual=applyDamage(dealt);
  target.popupText=(critical?"CRIT ":"")+("-"+Math.round(amount));target.popupTime=.88;target.popupKind=critical?"critical":kind;target.flash=.28;target.recoil=.035;target.action="hit";target.actionTime=.24;
  if(critical)this.log("CRITICAL! "+attacker.hero.name+" lands "+Math.round(actual)+" "+damageType+" damage",attacker.side,"critical",Math.round(actual));
  else this.log(attacker.hero.name+" hits "+target.hero.name+" · "+Math.round(actual)+" "+damageType+" damage",attacker.side,kind,Math.round(actual));
 }
 private move(f:Fighter,target:Fighter,dt:number,speed:number){
  let goalX=target.x,goalDepth=target.depth;
  const blocking=this.obstacles.find(o=>segmentHitsRect(f.x,f.depth,target.x,target.depth,o,.035));
  if(blocking){if(!f.navTarget||f.navTarget.obstacleId!==blocking.id)f.navTarget=chooseDetour(f,target,blocking,this.obstacles,this.bounds);goalX=f.navTarget.x;goalDepth=f.navTarget.depth;
   if(metric(f.x,f.depth,goalX,goalDepth)<.025){f.navTarget=undefined;goalX=target.x;goalDepth=target.depth;}
  }else f.navTarget=undefined;
  const dx=goalX-f.x,dy=(goalDepth-f.depth)*.68,distance=Math.hypot(dx,dy);if(distance<1e-5)return;
  const step=Math.min(distance,dt*.205*speed),nx=f.x+dx/distance*step,nd=f.depth+(dy/distance*step)/.68;
  if(!pointBlocked(nx,nd,.025,this.obstacles)){f.x=clamp(nx,this.bounds[0],this.bounds[1]);f.depth=clamp(nd,.14,.88);}else f.navTarget=undefined;
 }
 private maybePurchase(f:Fighter){
  if(f.hero.game==="brawl-stars"||f.purchaseCount>=3||this.elapsed<12||this.elapsed-f.lastPurchaseAt<16)return;
  const candidates=this.items.filter(item=>item.game===f.hero.game&&item.kind==="item"&&!f.purchasedItems.some(x=>x.id===item.id));
  if(!candidates.length)return;
  const item=[...candidates].sort((a,b)=>itemScore(b,f.hero)-itemScore(a,f.hero))[0];
  f.purchasedItems.push(item);f.lastPurchaseAt=this.elapsed;f.purchaseCount++;this.refreshMaxHealth(f);
  this.log(f.hero.name+" purchased "+item.name+" · loadout stats improved",f.side,"purchase",item.cost,item.icon,item.id);
 }
 private maybeGadget(f:Fighter,target:Fighter){
  if(f.hero.game!=="brawl-stars"||f.gadgetCount>=2||this.elapsed<15||this.elapsed-f.lastGadgetAt<20)return;
  const gadget=(f.hero.abilityDetails||[]).filter(a=>a.kind==="gadget");
  if(!gadget.length)return;
  const selected=gadget[f.gadgetCount%gadget.length];f.gadgetCount++;f.abilityIndex=f.gadgetCount;f.lastGadgetAt=this.elapsed;
  this.resolveAbilityEffects(f,target,selected);f.action="cast";f.actionTime=.42;f.popupText=selected.name.toUpperCase().slice(0,16);f.popupTime=.85;f.popupKind="ability";
  this.log(f.hero.name+" activates gadget: "+selected.name,f.side,"gadget",undefined,selected.icon);
 }
 private maybePowerCube(f:Fighter){
  if(f.hero.game!=="brawl-stars"||f.powerCubes>=5||this.elapsed<12||this.elapsed-f.lastPowerCubeAt<17)return;
  f.powerCubes++;f.lastPowerCubeAt=this.elapsed;
  this.refreshMaxHealth(f);
  f.popupText="POWER CUBE +1";f.popupTime=1.05;f.popupKind="ability";
  this.log(f.hero.name+" picked up a Power Cube · +400 max HP · +10% attack (stack "+f.powerCubes+")",f.side,"buff",f.powerCubes);
 }
 private castAbility(f:Fighter,target:Fighter){
  const abilities=activeAbilities(f.hero);
  if(!abilities.length||f.abilityCooldown>0||target.hp<=0||f.statuses.some(status=>status.id==="silence"||status.id==="stun"||status.id==="freeze"))return;
  const ability=abilities[f.abilityIndex%abilities.length];f.abilityIndex++;
  const dx=target.x-f.x;f.x=clamp(f.x+Math.sign(dx)*.025,this.bounds[0],this.bounds[1]);
  f.action="cast";f.actionTime=.55;f.popupText=ability.name.toUpperCase().slice(0,16);f.popupTime=.72;f.popupKind="ability";
  const cooldown=Number(ability.cooldown)||7;f.abilityCooldown=Math.max(3,Math.min(24,cooldown));
  this.resolveAbilityEffects(f,target,ability);
  this.damage(f,target,this.attackPower(f)*(1.25+Math.random()*.35),"ability",this.damageTypeFor(f,ability));
  this.log(f.hero.name+" casts "+ability.name,f.side,"ability",undefined,ability.icon);
 }
 step(dt:number){
  if(!this.running||this.finished)return;this.elapsed+=dt;const[a,b]=this.fighters;
  this.visualEffects=this.visualEffects.map(effect=>({...effect,remaining:effect.remaining-dt})).filter(effect=>effect.remaining>0);
  this.clones=this.clones.map(clone=>({...clone,remaining:clone.remaining-dt})).filter(clone=>clone.remaining>0);
  for(const zone of [...this.zones]){
   zone.remaining-=dt;zone.tickTimer-=dt;
   if(zone.tickTimer<=0&&zone.remaining>0){
    zone.tickTimer=.72;
    const source=this.fighters.find(f=>f.side===zone.side),target=this.fighters.find(f=>f.side!==zone.side);
    if(source&&target&&target.hp>0&&metric(zone.x,zone.depth,target.x,target.depth)<=zone.radius)this.damage(source,target,zone.potency,"ability",zone.damageType);
   }
  }
  this.zones=this.zones.filter(zone=>zone.remaining>0);
  for(let i=0;i<2;i++){
   const f=this.fighters[i],target=this.fighters[1-i];
   f.attackCooldown-=dt;f.abilityCooldown-=dt;f.blockCooldown-=dt;f.flash=Math.max(0,f.flash-dt);
   for(const status of [...f.statuses]){
    status.remaining-=dt;
    if(status.id==="burn"||status.id==="poison"||status.id==="regen"){
     status.tickTimer-=dt;
     if(status.tickTimer<=0){
      status.tickTimer=.5;
      if(status.id==="regen")f.hp=Math.min(f.maxHp,f.hp+status.potency*status.stacks);
      else{
       const before=f.hp;f.hp=Math.max(0,f.hp-status.potency*status.stacks);const dealt=before-f.hp,source=this.fighters.find(other=>other.side!==f.side);
       if(source){source.damageDealt.magical+=dealt;f.damageTaken.magical+=dealt;}
       f.lastDamage=Math.round(dealt);this.log(f.hero.name+" takes "+Math.round(dealt)+" "+status.id+" magic damage",f.side,"status");
      }
     }
    }
    if(status.remaining<=0)this.log(f.hero.name+" is no longer "+status.label.toLowerCase(),f.side,"status");
   }
   f.statuses=f.statuses.filter(status=>status.remaining>0&&status.potency>0);
   f.recoil=Math.max(0,f.recoil-dt*.12);f.popupTime=Math.max(0,f.popupTime-dt);f.actionTime=Math.max(0,f.actionTime-dt);
   if(f.actionTime===0&&["attack","cast","block","hit"].includes(f.action))f.action="idle";
   this.maybePurchase(f);this.maybeGadget(f,target);this.maybePowerCube(f);
   const disabled=f.statuses.some(status=>["stun","freeze"].includes(status.id));
   const movementDisabled=disabled||f.statuses.some(status=>status.id==="root");
   const terrain=this.terrainAt(f);
   if(terrain?.id!==f.terrainZone){
    f.terrainZone=terrain?.id;
    if(terrain){f.popupText=terrain.label+" SLOWED";f.popupTime=.9;f.popupKind="ability";this.log(f.hero.name+" enters "+terrain.label.toLowerCase()+" · movement slowed",f.side,"status");}
   }
   let distance=metric(f.x,f.depth,target.x,target.depth),reach=f.hero.attackType==="melee"?.115:.245;
   let visible=this.hasLineOfSight(f,target);
   if((distance>reach||!visible)&&!movementDisabled){
    const statusSlow=f.statuses.some(status=>status.id==="slow")?.48:1;
    const itemSpeed=1+this.itemStats(f).speedPercent;
    this.move(f,target,dt,clamp(f.hero.stats.speed/360*itemSpeed,.45,1.65)*statusSlow*(terrain?.speedMultiplier||1));
    if(f.action==="idle")f.action="walk";
   }else if(distance<reach*.58&&visible&&!movementDisabled){const away=target.x-f.x;f.x=clamp(f.x-Math.sign(away)*dt*.025,this.bounds[0],this.bounds[1]);}
   distance=metric(f.x,f.depth,target.x,target.depth);visible=this.hasLineOfSight(f,target);
   if(!disabled&&f.attackCooldown<=0&&distance<=reach+.025&&visible&&target.hp>0){
    f.action="attack";f.actionTime=.28;this.damage(f,target,this.attackPower(f)*(.72+Math.random()*.2),"hit","physical");
    f.attackCooldown=clamp(f.hero.stats.attackRate/(1+this.itemStats(f).attackSpeedPercent),.45,1.8);
   }
   const abilityReach=f.hero.attackType==="melee"?.29:.43;
   if(distance<=abilityReach&&visible)this.castAbility(f,target);
  }
  if(a.hp<=0||b.hp<=0){this.finished=true;this.running=false;this.winner=a.hp>b.hp?a:b;this.winner.action="victory";this.log(this.winner.hero.name+" TAKES THE WIN!","system","system");}
  else if(this.elapsed>=90){this.finished=true;this.running=false;this.winner=a.hp/a.maxHp>=b.hp/b.maxHp?a:b;this.winner.action="victory";this.log("TIME — "+this.winner.hero.name+" wins on remaining health.","system","system");}
 }
 start(){if(!this.finished)this.running=true;}
 pause(){this.running=false;}
}
