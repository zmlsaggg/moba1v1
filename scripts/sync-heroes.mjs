import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const OUTPUT = new URL("../data/heroes.json", import.meta.url);
const ITEMS_OUTPUT = new URL("../data/game-items.json", import.meta.url);
const sources = [];
const heroes = [];
const itemSources = [];
const gameItems = [];
const itemSyncFailures = new Set();
let hokSkillTranslations = {};
let previousHeroLore = new Map();

async function json(url) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { headers: { "user-agent": "HeroVersusRosterSync/0.2 (+https://github.com/zmlsaggg/mobaherocomp)" }, signal: AbortSignal.timeout(10000) });
      if (!response.ok) {
        const error = new Error(`${response.status} ${response.statusText} from ${url}`);
        if (response.status < 500 && response.status !== 429) throw error;
        lastError = error;
      } else return await response.json();
    } catch (error) {
      lastError = error;
      if (error?.message?.startsWith("4")) throw error;
    }
    await new Promise(resolve => setTimeout(resolve, 600 * (attempt + 1)));
  }
  throw lastError;
}

async function text(url) {
  const response = await fetch(url, { headers: { "user-agent": "HeroVersusRosterSync/0.2", "accept-language": "zh-CN,zh;q=0.9,en;q=0.7" }, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} from ${url}`);
  const buffer = new Uint8Array(await response.arrayBuffer());
  const declared = response.headers.get("content-type")?.match(/charset=([\w-]+)/i)?.[1];
  const encoding = declared || (url.includes("pvp.qq.com") ? "gbk" : "utf-8");
  return new TextDecoder(encoding).decode(buffer);
}

async function mapLimit(items, limit, mapper) {
  const output = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      try { output[index] = await mapper(items[index], index); }
      catch (error) { output[index] = null; console.warn("Record skipped:", error?.message || error); }
    }
  }));
  return output;
}

const asArray = value => Array.isArray(value) ? value : [];
const absoluteAsset = (base,value) => {
  if(!value)return undefined;
  const asset=String(value).trim();
  if(/^https?:\/\//i.test(asset))return asset;
  if(asset.startsWith("//"))return "https:"+asset;
  try{return new URL(asset,base.endsWith("/")?base:base+"/").href;}
  catch{return base+(asset.startsWith("/")?"":"/")+asset;}
};
function extractTencentLore(html) {
  const plain = cleanText(String(html || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " "));
  const headings = [...plain.matchAll(/英雄故事/gu)].map(match => match.index ?? -1).filter(index => index >= 0);
  for (const index of headings.reverse()) {
    const end = plain.indexOf("历史上的TA", index + 4);
    if (end < 0) continue;
    const story = cleanText(plain.slice(index + 4, end));
    if (story.length > 100) return story.slice(0, 3600);
  }
  return "";
}
function extractMlbbLore(html) {
  const plain = cleanText(String(html || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " "));
  const headings = [...plain.matchAll(/Lore/gi)].map(match => match.index ?? -1).filter(index => index >= 0);
  for (const index of headings.reverse()) {
    const storyIndex = plain.indexOf("Story", index + 4);
    if (storyIndex < 0 || storyIndex - index > 90) continue;
    const end = plain.indexOf("Skills", storyIndex + 5);
    const story = cleanText(plain.slice(storyIndex + 5, end > storyIndex ? end : storyIndex + 2600));
    if (story.length > 100) return story.slice(0, 4200);
  }
  return "";
}
const hasCjk = value => /[\u3400-\u9FFF]/u.test(String(value || ""));
const cleanText = value => String(value ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&apos;/g, "'").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code))).replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16))).replace(/\s+/g, " ").trim();

async function syncDota() {
  const url = "https://api.opendota.com/api/heroStats";
  const [rows, heroAbilities, abilityConstants, heroLore, itemConstants, itemFeed] = await Promise.all([
    json(url),
    json("https://api.opendota.com/api/constants/hero_abilities").catch(() => ({})),
    json("https://api.opendota.com/api/constants/abilities").catch(() => ({})),
    json("https://api.opendota.com/api/constants/hero_lore").catch(() => ({})),
    json("https://api.opendota.com/api/constants/items").catch(() => ({})),
    json("https://www.dota2.com/datafeed/itemlist?language=english").catch(() => null)
  ]);
  const mapped = rows.map(h => {
    const short = h.name.replace(/^npc_dota_hero_/, "");
    const avgAttack = ((Number(h.base_attack_min)||45) + (Number(h.base_attack_max)||55)) / 2;
    const health = (Number(h.base_health) || 120) + (Number(h.base_str) || 20) * 22;
    const keys = asArray(heroAbilities[h.name]?.abilities).filter(key => key && key !== "generic_hidden" && !key.startsWith("special_bonus"));
    const abilityDetails = [...new Set(keys)].slice(0, 6).map(key => {
      const meta = abilityConstants[key] || {};
      const name = meta.dname || meta.name || key.replace(/^[a-z0-9]+_/, "").replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
      const rawDamageType=String(meta.dmg_type||meta.damage_type||"").toLowerCase();
      const damageType=rawDamageType.includes("pure")||rawDamageType==="4"?"pure":rawDamageType.includes("magical")||rawDamageType.includes("magic")||rawDamageType==="2"?"magical":rawDamageType.includes("physical")||rawDamageType==="1"?"physical":undefined;
      return { id:key, name, kind:(/PASSIVE/i.test(String(meta.behavior||""))||/passive/i.test(cleanText(meta.desc||""))?"passive":"active"), icon: `https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/abilities/${key}.png`, description:cleanText(meta.desc || meta.dname || ""), cooldown:Number(String(meta.cd || "").split(" ")[0]) || undefined, damageType, source:"OpenDota constants" };
    });
    return {
      id: `dota2:${short}`, name: h.localized_name || h.name, lore:typeof heroLore[short]==="string"?heroLore[short]:heroLore[short]?.bio_loc||heroLore[short]?.lore||"", loreSource:"OpenDota hero_lore constants",
      game:"dota2",gameLabel:"Dota 2",title:h.localized_name||h.name,
      image:h.img? `https://cdn.cloudflare.steamstatic.com${h.img.split("?")[0]}`:undefined,
      battleImage:undefined,
      battleVideo:`https://cdn.cloudflare.steamstatic.com/apps/dota2/videos/dota_react/heroes/renders/${short}.webm`,
      roles:h.roles||[],attackType:String(h.attack_type).toLowerCase()==="ranged"?"ranged":"melee",
      stats:{health,attack:avgAttack,armor:((Number(h.base_armor)||0)+(Number(h.base_agi)||0)/6)*6,speed:Number(h.move_speed)||300,range:Number(h.attack_range)||150,attackRate:Number(h.attack_rate)||1.7},
      abilities:abilityDetails.filter(a=>a.kind==="active").map(a=>a.name),abilityDetails,
      source:"OpenDota",sourceUrl:url
    };
  });
  heroes.push(...mapped);
  const items = Object.entries(itemConstants || {}).map(([key,item]) => ({
    id:`dota2:${key}`,game:"dota2",name:item.dname||item.name||key.replace(/^item_/,"").replace(/_/g," ").replace(/\b\w/g,c=>c.toUpperCase()),
    kind:"item",category:item.qual||"Equipment",cost:Number(item.cost)||0,stats:asArray(item.attrib).map(value=>cleanText(typeof value==="string"?value:[value?.header||value?.name,value?.value||value?.footer].filter(Boolean).join(" "))).filter(value=>value&&!/^[+-]?\d+(?:\.\d+)?$/.test(value)),
    icon:`https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/items/${key.replace(/^item_/,"")}.png`,
    description:cleanText(item.desc||item.notes||""),tags:[item.qual,item.dmg_type].filter(Boolean),source:"OpenDota item constants"
  }));
  const feedItems = itemFeed?.result?.data?.itemabilities || itemFeed?.data?.itemabilities || [];
  if (!items.length) for (const feed of feedItems) items.push({id:`dota2:${String(feed.name||"").replace(/^item_/,"")}`,game:"dota2",name:feed.name_english_loc||feed.name_loc||feed.name,kind:"item",category:Number(feed.neutral_item_tier)>=0?"Neutral":"Equipment",cost:0,icon:`https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/items/${String(feed.name||"").replace(/^item_/,"")}.png`,description:"",source:"Valve Dota item data feed"});
  if (!items.length) { itemSyncFailures.add("dota2"); console.warn("Dota item catalog empty; preserving previous item snapshot."); }
  const feedByName = new Map(feedItems.map(item=>[item.name, item]));
  for(const item of items){const feed=feedByName.get(`item_${item.id.split(":")[1]}`);if(feed){item.name=feed.name_english_loc||feed.name_loc||item.name;item.neutralTier=Number(feed.neutral_item_tier);}}
  gameItems.push(...items);
  sources.push({id:"opendota",label:"OpenDota + Valve Dota data feed",status:"live · abilities and item catalog",count:mapped.length,url});
  itemSources.push({game:"dota2",label:"OpenDota constants + Valve item list",count:items.length,url:"https://www.dota2.com/datafeed/itemlist?language=english"});
  console.log(`Dota 2: ${mapped.length} heroes, ${items.length} items, ${mapped.reduce((n,h)=>n+h.abilityDetails.length,0)} named abilities`);
}

async function syncLeague() {
  const versions = await json("https://ddragon.leagueoflegends.com/api/versions.json");
  const version = versions[0];
  const base = `https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/`;
  const [payload, itemPayload] = await Promise.all([json(base+"champion.json"),json(base+"item.json")]);
  const rows = Object.values(payload.data);
  const details = await mapLimit(rows,12,async h=>{
    try { const d=await json(base+`champion/${h.id}.json`); return d.data?.[h.id] || h; }
    catch { return h; }
  });
  const mapped = details.filter(Boolean).map(h=>{
    const abilityDetails=[
      ...(h.passive?.name?[{id:h.passive.image?.full||h.id+"_passive",name:h.passive.name,kind:"passive",icon:`https://ddragon.leagueoflegends.com/cdn/${version}/img/passive/${h.passive.image?.full||""}`,description:cleanText(h.passive.description),source:"Riot Data Dragon"}]:[]),
      ...asArray(h.spells).map((spell,index)=>({id:spell.id||`${h.id}-${index}`,name:spell.name,kind:"active",icon:`https://ddragon.leagueoflegends.com/cdn/${version}/img/spell/${spell.image?.full||""}`,description:cleanText(spell.description),cooldown:Number(spell.cooldown?.[0])||undefined,source:"Riot Data Dragon"}))
    ];
    return {
      id:`lol:${h.id}`,name:h.name,game:"lol",gameLabel:"League of Legends",title:h.title,
      image:`https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${h.image.full}`,
      battleImage:"https://ddragon.leagueoflegends.com/cdn/img/champion/centered/"+h.id+"_0.jpg",roles:h.tags||[],attackType:Number(h.stats.attackrange)>250?"ranged":"melee",
      stats:{health:Number(h.stats.hp)||600,attack:Number(h.stats.attackdamage)||55,armor:Number(h.stats.armor)||25,speed:Number(h.stats.movespeed)||330,range:Number(h.stats.attackrange)||175,attackRate:Number(h.stats.attackspeed)||.65},
      abilities:abilityDetails.filter(a=>a.kind==="active").map(a=>a.name),abilityDetails,
      source:"Riot Data Dragon",sourceUrl:"https://developer.riotgames.com/docs/lol#data-dragon",updatedAt:version,description:h.blurb,lore:h.lore||h.blurb||"",loreSource:"Riot Data Dragon champion lore"
    };
  });
  heroes.push(...mapped);
  const items=Object.entries(itemPayload.data||{}).filter(([id,item])=>item.maps?.["11"]&&item.gold?.purchasable!==false&&item.inStore!==false).map(([id,item])=>({
    id:`lol:${id}`,game:"lol",name:item.name,kind:"item",category:(item.tags||[])[0]||"Equipment",
    cost:Number(item.gold?.total)||0,icon:`https://ddragon.leagueoflegends.com/cdn/${version}/img/item/${id}.png`,
    description:cleanText(item.description),stats:Object.entries(item.stats||{}).filter(([,value])=>Number(value)!==0).map(([key,value])=>key.replace(/Mod$/,"").replace(/([a-z])([A-Z])/g,"$1 $2")+": "+value),tags:item.tags||[],source:"Riot Data Dragon"
  })).filter(item=>item.cost>0);
  if (!items.length) { itemSyncFailures.add("lol"); console.warn("Riot item catalog empty; preserving previous item snapshot."); }
  gameItems.push(...items);
  sources.push({id:"riot",label:"Riot Data Dragon",status:`live · patch ${version} · champion spell detail`,count:mapped.length,url:base+"champion.json"});
  itemSources.push({game:"lol",label:"Riot Data Dragon item catalog",count:items.length,url:base+"item.json"});
  console.log(`League: ${mapped.length} champions, ${items.length} items`);
}

async function syncMlbb() {
  const base="https://mlbbdex.com";
  const url=base+"/api/v1/heroes";
  const payload=await json(url),rows=payload.data||[];
  // Fetch static item data first; the API serves cached English item records.
  const itemUrl=base+"/api/v1/items?locale=en";
  let itemRows=[];
  try { const itemPayload=await json(itemUrl); itemRows=Array.isArray(itemPayload.data)?itemPayload.data:Object.values(itemPayload.data||{}); }
  catch(error) { itemSyncFailures.add("mlbb"); console.warn("MLBB item feed unavailable; preserving previous catalog:",error.message); }
  const items=itemRows.map(item=>({
    id:"mlbb:"+(item.slug||item.id||item.name),game:"mlbb",name:item.name,kind:"item",category:item.category||"Equipment",
    cost:Number(item.price?.gold ?? item.price ?? item.cost ?? item.total_price)||0,
    icon:(item.icon||item.iconUrl||item.image||item.imageUrl)?((item.icon||item.iconUrl||item.image||item.imageUrl).startsWith("http")?(item.icon||item.iconUrl||item.image||item.imageUrl):(item.icon||item.iconUrl||item.image||item.imageUrl).startsWith("//")?"https:"+(item.icon||item.iconUrl||item.image||item.imageUrl):base+(item.icon||item.iconUrl||item.image||item.imageUrl)):undefined,
    description:cleanText([item.summary,item.bonus,item.passive,item.active].filter(Boolean).join(" · ")),stats:[...asArray(item.stats).map(value=>cleanText(typeof value==="string"?value:value?.name||value?.value||"")),...[item.summary,item.bonus,item.passive,item.active].flatMap(value=>String(value||"").split(/[·;|\n]+/).map(cleanText))].filter(Boolean),
    tags:[item.category].filter(Boolean),source:"MLBBDex / Mobile Legends Wiki (CC BY-SA attribution)"
  })).filter(item=>item.name);
  if (!items.length) { itemSyncFailures.add("mlbb"); console.warn("MLBB item catalog empty; preserving previous catalog."); }
  const details=await mapLimit(rows,10,async h=>{
    let detail=null,lore=previousHeroLore.get("mlbb:"+h.slug)||"";
    try { detail=await json(base+"/api/v1/heroes/"+h.slug); } catch {}
    if(!lore) try { lore=extractMlbbLore(await text(base+"/en/heroes/"+h.slug)); } catch {}
    return {row:h,detail,lore};
  });
  const mapped=details.filter(Boolean).map(({row:h,detail,lore})=>{
    const d=detail?.data||detail||h;
    const ratings=h.ratings||d.ratings||{};
    const durability=Number(ratings.durability)||5,offense=Number(ratings.offense)||5;
    const portrait=absoluteAsset(base,d.images?.portrait)||base+"/visuels/heros/"+h.slug+"/portrait.webp";
    const artwork=Object.values(d.illustrations||{})[0]||Object.values(d.images?.skins||{})[0]||d.images?.splash;
    const abilityDetails=asArray(d.skills).map((skill,index)=>({
      id:"mlbb:"+h.slug+":skill:"+index,name:skill.name||"Skill "+(index+1),
      kind:index===0?"passive":"active",description:cleanText(skill.description||""),cooldown:Number(skill.cooldown?.[0]||skill.cooldown)||undefined,
      icon:skill.icon?(skill.icon.startsWith("http")?skill.icon:base+skill.icon):undefined,source:"MLBBDex / Mobile Legends Wiki"
    }));
    return {
      id:"mlbb:"+h.slug,name:d.name||h.name,game:"mlbb",gameLabel:"Mobile Legends: Bang Bang",
      title:d.title||h.title||h.name,image:portrait,battleImage:absoluteAsset(base,artwork)||portrait,roles:d.roles||h.roles||[],attackType:/ranged|hybrid/i.test(d.attackType||"")?"ranged":"melee",
      stats:{health:450+durability*80,attack:35+offense*10,armor:15+durability*3,speed:Number(d.stats?.movement_spd)||260,range:180,attackRate:1.65},
      abilities:abilityDetails.filter(a=>a.kind==="active").map(a=>a.name),abilityDetails,
      source:"MLBBDex / Mobile Legends Wiki",sourceUrl:base+"/en/heroes/"+h.slug,description:(d.specialties||h.specialties||[]).join(" · "),lore:cleanText(lore||d.lore||d.story||d.bio||""),loreSource:(lore||d.lore||d.story||d.bio)?"MLBBDex Lore (Mobile Legends Wiki, CC BY-SA)":undefined
    };
  });
  heroes.push(...mapped);
  gameItems.push(...items);
  sources.push({id:"mlbbdex",label:"MLBBDex hero profiles",status:"live · detailed skills and profile data",count:mapped.length,url});
  itemSources.push({game:"mlbb",label:"MLBBDex item catalog",count:items.length,url:itemUrl});
  console.log("MLBB: "+mapped.length+" heroes, "+items.length+" items");
}
function extractTencentSkills(html) {
  // Search the entire decoded page instead of trusting the first heading occurrence:
  // Tencent pages repeat section labels in navigation and hidden templates.
  const source=html.replace(/<script[\s\S]*?<\/script>/gi," ").replace(/<style[\s\S]*?<\/style>/gi," ");
  const normalized=cleanText(source.replace(/<[^>]+>/g," "));
  const matches=[...normalized.matchAll(/([^\s]{2,32})\s*冷却值\s*[:：]\s*([0-9./-]+)/gu)];
  return matches.slice(0,5).map((match,index)=>({
    id:"hok-skill-"+index,
    name:match[1].trim(),
    nativeName:match[1].trim(),
    description:normalized.slice((match.index||0)+match[0].length,(matches[index+1]?.index||normalized.length)).slice(0,500),
    cooldown:Number(match[2].split("/")[0])||undefined,
    kind:index===0?"passive":"active",
    source:"Tencent official hero detail"
  })).filter(skill=>skill.name);
}

async function translateHokNames(values) {
  const unique=[...new Set(values.map(value=>String(value||"").trim()).filter(hasCjk))];
  const missing=unique.filter(value=>!hokSkillTranslations[value]);
  const translated=await mapLimit(missing,3,async value=>{
    try {
      const endpoint="https://translate.googleapis.com/translate_a/single?client=gtx&sl=zh-CN&tl=en&dt=t&q="+encodeURIComponent(value);
      const payload=await json(endpoint);
      const result=Array.isArray(payload?.[0])?payload[0].map(piece=>String(piece?.[0]||"")).join(""):"";
      const cleaned=cleanText(result);
      return [value,cleaned&&!hasCjk(cleaned)?cleaned:""];
    } catch(error) {
      console.warn("HoK translation unavailable:",value,error?.message||error);
      return [value,""];
    }
  });
  for(const [source,target] of translated) if(target) hokSkillTranslations[source]=target;
  console.log("HoK skill/item translations: "+Object.keys(hokSkillTranslations).length+" cached");
  return Object.fromEntries(unique.map(value=>[value,hokSkillTranslations[value]||""]));
}

async function syncHonorOfKings() {
  const url="https://pvp.qq.com/web201605/js/herolist.json";
  const rows=await json(url);
  const names=JSON.parse(await readFile(new URL("../data/hok-name-map.json",import.meta.url),"utf8"));
  const battleArt=JSON.parse(await readFile(new URL("../data/hok-battle-art.json",import.meta.url),"utf8"));

  // One bulk mirror request contains the full Chinese-keyed hero map and its skill arrays.
  // This avoids 140 per-hero requests to an API that currently returns 503 for that route.
  let bulkHeroes={};
  try {
    const bulkPayload=await json("https://qing762.is-a.dev/api/wangzhe");
    bulkHeroes=bulkPayload.main||bulkPayload.data?.main||bulkPayload.data||bulkPayload||{};
  } catch(error) {
    console.warn("HoK bulk skills feed unavailable; falling back to Tencent pages:",error?.message||error);
  }

  const details=await mapLimit(rows,12,async h=>{
    const officialUrl="https://pvp.qq.com/web201605/herodetail/"+h.id_name+".shtml";
    const source=bulkHeroes[h.cname]||Object.values(bulkHeroes).find(record=>record?.name===h.cname);
    let skillRows=asArray(source?.skill||source?.skills);
    let skills=skillRows.map((skill,index)=>({
      id:"hok-skill-"+index,
      name:skill.skillName||skill.name||"",
      nativeName:skill.skillName||skill.name||"",
      description:cleanText(skill.skillDesc||skill.description||""),
      cooldown:Number(skill.cooldown?.[0]||skill.cooldown)||undefined,
      icon:skill.skillImg||skill.icon||undefined,
      kind:index===0?"passive":"active",
      source:"Tencent official data via qing762 bulk mirror"
    })).filter(skill=>skill.name);
    let officialHtml="",lore=previousHeroLore.get("hok:"+Number(h.ename))||"";
    if(!lore) {
      try { officialHtml=await text(officialUrl); lore=extractTencentLore(officialHtml); }
      catch(error) { console.warn("HoK Tencent detail page unavailable:",h.id_name,error?.message||error); }
    }
    if(!skills.length&&officialHtml) skills=extractTencentSkills(officialHtml);
    return {hero:h,skills,officialUrl,lore};
  });

  const itemUrl="https://pvp.qq.com/web201605/js/item.json";
  let itemRows=[];
  try {
    const payload=await json(itemUrl);
    itemRows=Array.isArray(payload)?payload:Array.isArray(payload.item)?payload.item:Array.isArray(payload.data)?payload.data:Object.values(payload.data||payload);
  } catch(error) { console.warn("HoK item feed unavailable:",error.message); }

  const translations=await translateHokNames([
    ...details.flatMap(record=>record.skills.map(skill=>skill.nativeName||skill.name)),
    ...details.map(record=>String(record.lore||"").slice(0,700)),
    ...itemRows.flatMap(item=>[item.item_name||item.name,item.des1,item.des2])
  ]);
  const mapped=details.map(({hero:h,skills,officialUrl,lore})=>{
    const id=Number(h.ename),nativeName=String(h.cname||"").trim();
    const romanized=String(h.id_name||"").replace(/[_-]+/g," ").replace(/\b[a-z]/g,c=>c.toUpperCase()).trim();
    const name=names[String(id)]||romanized||("Hero "+(id||"")).trim();
    const image=h.iconUrl||(id?"https://game.gtimg.cn/images/yxzj/img201606/heroimg/"+id+"/"+id+".jpg":undefined);
    const roleNames={"1":"Fighter","2":"Mage","3":"Tank","4":"Assassin","5":"Marksman","6":"Support"};
    const roles=[h.hero_type,h.new_type].filter(Boolean).map(value=>roleNames[String(value)]||String(value));
    const loreSnippet=String(lore||"").slice(0,700);
    const translatedLore=translations[loreSnippet]||hokSkillTranslations[loreSnippet]||"";
    const abilityDetails=skills.map((skill,index)=>{
      const native=skill.nativeName||skill.name;
      const translated=translations[native]||hokSkillTranslations[native];
      return {...skill,id:"hok:"+id+":skill:"+index,name:translated||("Skill "+(index+1)),nativeName:native};
    });
    return {id:"hok:"+id,name,nativeName,game:"hok",gameLabel:"Honor of Kings",title:roles.join(" / ")||"Hero",image,battleImage:"https://game.gtimg.cn/images/yxzj/img201606/skin/hero-info/"+id+"/"+id+"-bigskin-1.jpg",roles,
      attackType:roles.some(role=>["Mage","Marksman","Support"].includes(role))?"ranged":"melee",
      stats:{health:700,attack:58,armor:28,speed:330,range:170,attackRate:1.65},
      abilities:abilityDetails.filter(skill=>skill.kind==="active").map(skill=>skill.name),abilityDetails,
      source:"Tencent official hero catalog + bulk skill dataset",sourceUrl:officialUrl,description:h.skin_name||"",lore:translatedLore,nativeLore:lore,loreSource:lore?"Tencent official hero story · translated synopsis":undefined};
  });
  heroes.push(...mapped);
  const items=itemRows.map(item=>{
    const nativeName=String(item.item_name||item.name||"").trim();
    const itemId=item.item_id||item.id;
    return {id:"hok:"+itemId,game:"hok",name:translations[nativeName]||hokSkillTranslations[nativeName]||("HoK Item "+itemId),nativeName,kind:"item",
      category:String(item.item_type||"Equipment"),cost:Number(item.total_price||item.price)||0,
      icon:"https://game.gtimg.cn/images/yxzj/img201606/itemimg/"+itemId+".jpg",
      description:translations[item.des1||item.des2]||cleanText(item.des1||item.des2||""),stats:[translations[item.des1||item.des2]||cleanText(item.des1||item.des2||"")].filter(Boolean),tags:[item.item_type].filter(Boolean),source:"Tencent official item catalog"};
  }).filter(item=>item.nativeName);
  if(!items.length) { itemSyncFailures.add("hok"); console.warn("HoK item catalog empty; preserving previous catalog."); }
  gameItems.push(...items);
  sources.push({id:"hok-tencent",label:"Tencent official hero list + bulk skill dataset",status:"live · English names, original names and real parsed skills",count:mapped.length,url});
  itemSources.push({game:"hok",label:"Tencent official item catalog",count:items.length,url:itemUrl});
  console.log("Honor of Kings: "+mapped.length+" heroes, "+items.length+" items, "+mapped.reduce((n,h)=>n+h.abilityDetails.length,0)+" parsed skills");
}
function pageUrlPlaceholder(slug){return `https://pvp.qq.com/web201605/herodetail/${slug}.shtml`;}

async function syncBrawlStars() {
  const url="https://api.brawlapi.com/v1/brawlers";
  const payload=await json(url),rows=(payload.list||[]).filter(h=>h.released!==false);
  const mapped=rows.map(h=>{
    const className=h.class?.name||"Fighter",lower=className.toLowerCase(),tank=/tank/.test(lower),support=/support|controller/.test(lower),assassin=/assassin/.test(lower),ranged=/marksman|artillery/.test(lower);
    const starPowers=(h.starPowers||[]).filter(x=>x.released!==false),gadgets=(h.gadgets||[]).filter(x=>x.released!==false);
    const abilityDetails=[
      ...starPowers.map(x=>({id:String(x.id),name:x.name,kind:"star-power",icon:x.imageUrl,description:cleanText(x.description),source:"BrawlAPI / Brawlify"})),
      ...gadgets.map(x=>({id:String(x.id),name:x.name,kind:"gadget",icon:x.imageUrl,description:cleanText(x.description),source:"BrawlAPI / Brawlify"}))
    ];
    const image=h.imageUrl2||h.imageUrl;
    return {id:`brawl-stars:${h.id}`,name:h.name,game:"brawl-stars",gameLabel:"Brawl Stars",title:h.rarity?.name?`${h.rarity.name} · ${className}`:className,
      image,battleImage:"https://cdn.brawlify.com/brawlers/model/"+h.id+".png",roles:[className,h.rarity?.name].filter(Boolean),attackType:ranged||support?"ranged":"melee",
      stats:{health:tank?900:support?650:600,attack:assassin?72:ranged?58:62,armor:tank?38:20,speed:300,range:ranged?500:180,attackRate:1.45},
      abilities:gadgets.map(x=>x.name).filter(Boolean),abilityDetails,source:"BrawlAPI / Brawlify",sourceUrl:h.link||url,description:h.description||"",lore:h.description||"",loreSource:"BrawlAPI / Brawlify brawler bio"};
  });
  heroes.push(...mapped);
  for(const h of rows){
    for(const gadget of h.gadgets||[])gameItems.push({id:`brawl-stars:gadget:${gadget.id}`,game:"brawl-stars",name:gadget.name,kind:"gadget",category:"Gadget",icon:gadget.imageUrl,description:cleanText(gadget.description),source:"BrawlAPI / Brawlify"});
    for(const star of h.starPowers||[])gameItems.push({id:`brawl-stars:star-power:${star.id}`,game:"brawl-stars",name:star.name,kind:"star-power",category:"Star Power",icon:star.imageUrl,description:cleanText(star.description),source:"BrawlAPI / Brawlify"});
  }
  if (!gameItems.some(item=>item.game==="brawl-stars")) { itemSyncFailures.add("brawl-stars"); console.warn("BrawlAPI returned no gadgets or Star Powers; preserving previous catalog."); }
  sources.push({id:"brawlapi",label:"BrawlAPI / Brawlify",status:"live · gadgets and star powers included",count:mapped.length,url});
  itemSources.push({game:"brawl-stars",label:"BrawlAPI gadgets and star powers",count:gameItems.filter(x=>x.game==="brawl-stars").length,url});
  console.log(`Brawl Stars: ${mapped.length} brawlers, ${gameItems.filter(x=>x.game==="brawl-stars").length} loadout abilities`);
}

async function syncArenaOfValor() {
  const base="https://raw.githubusercontent.com/MLuc24/lien-quan-data/main/data/";
  const [rows,itemRows,aliases]=await Promise.all([
    json(base+"heroes.json"),json(base+"items.json"),json(base+"name-aliases.json").catch(()=>({en:{}}))
  ]);
  const roleMap={"Sát thủ":"Assassin","Đấu sĩ":"Fighter","Pháp sư":"Mage","Xạ thủ":"Marksman","Trợ thủ":"Support","Đỡ đòn":"Tank"};
  const mapped=asArray(rows).map(h=>{
    const skills=asArray(h.skills);
    const abilityDetails=skills.map((skill,index)=>({
      id:"aov:"+h.slug+":skill:"+skill.slot,
      name:skill.name||skill.slotLabel||"Ability "+(index+1),
      nativeName:skill.name,
      kind:skill.slot==="passive"?"passive":"active",
      icon:skill.icon,
      description:cleanText(skill.description||""),
      source:"lien-quan-data · Garena / Arena of Valor Wiki"
    }));
    const stat=id=>Number(String(asArray(h.stats).find(x=>x.id===id)?.value||"").replace(/[^d.]/g,""))||0;
    const ranged=/ranged|tầm xa/i.test(String(h.stats?.find?.(x=>x.id==="attackrange")?.value||""))||stat("attackrange")>250;
    const englishAlias=aliases?.en?.[h.slug];
    const lore=asArray(h.lore).filter(Boolean).join("\\n\\n");
    const portrait=h.portrait||h.skins?.[0]?.thumb;
    return {
      id:"aov:"+h.slug,name:englishAlias||h.name,nativeName:h.name,game:"aov",gameLabel:"Arena of Valor",
      title:h.title||h.faction||h.name,image:portrait,battleImage:h.skins?.[0]?.splash||portrait,
      roles:asArray(h.classes).map(x=>roleMap[x]||x),attackType:ranged?"ranged":"melee",
      stats:{health:stat("maxhp")||620,attack:stat("attackdamage")||58,armor:stat("armor")||25,speed:stat("movementspeed")||340,range:ranged?480:170,attackRate:1.55},
      abilities:abilityDetails.filter(a=>a.kind==="active").map(a=>a.name),abilityDetails,
      source:"lien-quan-data (Garena + Arena of Valor Wiki)",sourceUrl:h.sources?.garena||"https://github.com/MLuc24/lien-quan-data",
      description:asArray(h.tags).join(" · "),lore,loreSource:lore?"Arena of Valor Wiki · CC BY-SA 3.0":undefined
    };
  }).filter(h=>h.id&&h.name);
  const items=asArray(itemRows).map(item=>({
    id:"aov:"+item.slug,game:"aov",name:item.name,nativeName:item.name,kind:"item",category:item.group||item.tier||"Equipment",
    cost:Number(item.gold)||0,icon:item.icon,stats:asArray(item.stats).map(cleanText),
    description:asArray(item.passives).map(cleanText).join(" "),
    tags:[item.group,item.tier].filter(Boolean),source:"lien-quan-data · Garena / Arena of Valor Wiki"
  }));
  if(mapped.length<90||items.length<50)throw new Error("Arena of Valor snapshot unexpectedly incomplete ("+mapped.length+" heroes, "+items.length+" items).");
  heroes.push(...mapped);gameItems.push(...items);
  const url="https://github.com/MLuc24/lien-quan-data";
  sources.push({id:"aov-data",label:"Arena of Valor · lien-quan-data",status:"weekly snapshot · heroes, skills, skins and English lore",count:mapped.length,url});
  itemSources.push({game:"aov",label:"Arena of Valor item catalog",count:items.length,url});
  console.log("Arena of Valor: "+mapped.length+" heroes, "+items.length+" items");
}

async function syncSmite2() {
  const base="https://raw.githubusercontent.com/rearview-1/smite-2-calculator-and-optimizer/master/data/";
  const [godCatalog,itemCatalog,wikiHtml]=await Promise.all([
    json(base+"gods-catalog.json"),json(base+"items-catalog.json"),
    text("https://wiki.smite2.com/w/List_of_gods").catch(()=> "")
  ]);
  const wikiMeta=new Map();
  for(const row of wikiHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)){
    const cells=[...row[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(match=>match[1]);
    if(cells.length<4)continue;
    const name=cleanText(cells[0]);
    if(!name||name.toLowerCase()==="god")continue;
    const image=cells[0].match(/<img[^>]+src=["']([^"']+)["']/i)?.[1];
    wikiMeta.set(name.toLowerCase(),{pantheon:cleanText(cells[1]),attackType:cleanText(cells[2]),role:cleanText(cells[3]),image:absoluteAsset("https://wiki.smite2.com",image)});
  }
  const smiteArt={
    achilles:"T AchillesS2 Default.png",agni:"T AgniS2 Default.png",amaterasu:"T AmaterasuS2 Default.png",aphrodite:"T AphroditeS2 Default.png",artemis:"T ArtemisS2 Default.png",awilix:"T AwilixS2 Default.png",baronsamedi:"T BaronSamediS2 Default.png",cabrakan:"T CabrakanS2 Default.png",cerberus:"T CerberusS2 Default.png",danzaburou:"T DanzaburouS2 Default.png",geb:"T GebS2 Default.png",guanyu:"T GuanYuS2 Default.png",hercules:"T HerculesS2 Default.png",huamulan:"T HuaMulanS2 Default.png",izanami:"T IzanamiS2 Default.png",kali:"T KaliS2 Default.png",khepri:"T KhepriS2 Default.png",medusa:"T MedusaS2 Default.png",merlin:"T MerlinS2 Default.png",nemesis:"T NemesisS2 Default.png",nuwa:"T NuWaS2 Default.png",pele:"T PeleS2 Default.png",poseidon:"T PoseidonS2 Default.png",rama:"T RamaS2 Default.png",ra:"T RaS2 Default.png",sobek:"T SobekS2 Default.png",susano:"T SusanoS2 Default.png",thor:"T ThorS2 Default.png",ullr:"T UllrS2 Default.png",yemoja:"T YemojaS2 Default.png",
    anhur:"SkinArt AnhurS2 Default.jpg",anubis:"SkinArt AnubisS2 Default.jpg",ares:"SkinArt AresS2 Default.jpg",athena:"SkinArt AthenaS2 Default.jpg",bacchus:"SkinArt BacchusS2 Default.jpg",bellona:"SkinArt BellonaS2 Default.jpg",cernunnos:"SkinArt CernunnosS2 Default.jpg",chaac:"SkinArt ChaacS2 Default.jpg",cupid:"SkinArt CupidS2 Default.png",fenrir:"SkinArt FenrirS2 Default.jpg",hades:"SkinArt HadesS2 Default.jpg",hunbatz:"SkinArt HunBatzS2 Default.png",jingwei:"SkinArt Jing WeiS2 Default.jpg",kukulkan:"SkinArt KukulkanS2 Default.jpg",loki:"SkinArt LokiS2 Default.jpg",neith:"SkinArt NeithS2 Default.jpg",odin:"SkinArt OdinS2 Default.jpg",sol:"SkinArt SolS2 Default.jpg",thanatos:"SkinArt ThanatosS2 Default.jpg",themorrigan:"SkinArt The MorriganS2 Default.jpg",vulcan:"SkinArt VulcanS2 Default.png",ymir:"SkinArt YmirS2 Default.jpg",zeus:"SkinArt ZeusS2 Default.jpg"
  };
  const smiteRoles={
    achilles:"Warrior",amaterasu:"Warrior",bellona:"Warrior",chaac:"Warrior",gilgamesh:"Warrior",guanyu:"Warrior",hercules:"Warrior",mulan:"Warrior",mordred:"Warrior",odin:"Warrior",osiris:"Warrior",sunwukong:"Warrior",
    ares:"Guardian",artio:"Guardian",athena:"Guardian",atlas:"Guardian",bacchus:"Guardian",cabrakan:"Guardian",cerberus:"Guardian",charon:"Guardian",ganesha:"Guardian",geb:"Guardian",jormungandr:"Guardian",khepri:"Guardian",sobek:"Guardian",sylvanus:"Guardian",yemoja:"Guardian",ymir:"Guardian",
    aladdin:"Assassin",awilix:"Assassin",daji:"Assassin",fenrir:"Assassin",kali:"Assassin",loki:"Assassin",mercury:"Assassin",nezha:"Assassin",nemesis:"Assassin",pele:"Assassin",ratatoskr:"Assassin",susano:"Assassin",thanatos:"Assassin",thor:"Assassin",tsukuyomi:"Assassin",
    anhur:"Hunter",apollo:"Hunter",artemis:"Hunter",cernunnos:"Hunter",chiron:"Hunter",cupid:"Hunter",danzaburou:"Hunter",houyi:"Hunter",ishtar:"Hunter",izanami:"Hunter",jingwei:"Hunter",medusa:"Hunter",neith:"Hunter",nut:"Hunter",rama:"Hunter",ullr:"Hunter",xbalanque:"Hunter",bari:"Hunter",
    agni:"Mage",anubis:"Mage",aphrodite:"Mage",baronsamedi:"Mage",discordia:"Mage",eset:"Mage",hades:"Mage",hecate:"Mage",janus:"Mage",kukulkan:"Mage",merlin:"Mage",morganlefay:"Mage",nuwa:"Mage",poseidon:"Mage",ra:"Mage",scylla:"Mage",sol:"Mage",vulcan:"Mage",zeus:"Mage"
  };
  const smiteRanged=new Set("agni anhur anubis aphrodite apollo artemis artio baronsamedi cernunnos charon chiron chronos cupid danzaburou discordia eset houyi ishtar izanami janus jingwei kukulkan merlin morganlefay neith nuwa nut poseidon bari ra rama scylla sol ullr vulcan xbalanque yemoja zeus".split(" "));
  const godRows=Object.values(godCatalog||{});
  const godPageData=await mapLimit(godRows,8,async god=>{
    const slug=String(god.god||"").toLowerCase().replace(/_/g,"-").replace(/\s+/g,"-");
    const html=await text("https://smite2randomizer.com/gods/"+slug).catch(()=> "");
    let image="";
    for(const tag of html.matchAll(/<img\b[^>]*>/gi)){
      const attrs=tag[0],alt=attrs.match(/\balt=["']([^"']+)["']/i)?.[1]||"";
      if(alt.toLowerCase().includes(String(god.god||"").replace(/_/g," ").toLowerCase())){
        image=attrs.match(/\bsrc=["']([^"']+)["']/i)?.[1]||"";if(image)break;
      }
    }
    if(!image)image=html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1]||"";
    return [String(god.god||"").toLowerCase().replace(/[^a-z0-9]/g,""),absoluteAsset("https://smite2randomizer.com",image)];
  });
  const smitePageImages=new Map(godPageData.filter(([key,image])=>image).map(([key,image])=>[key,image]));
  const atLevelOne=value=>{
    const keys=value?.keys||[];
    return Number(keys.find(x=>Number(x.t)===1)?.v??keys[0]?.v)||0;
  };
  const mapped=godRows.map(g=>{
    const stats=g.stats||{},meta=wikiMeta.get(String(g.god||"").toLowerCase())||{};
    const godKey=String(g.god||"").toLowerCase().replace(/[^a-z0-9]/g,"");
    const portrait=meta.image||smitePageImages.get(godKey)||(smiteArt[godKey]?"https://smite.fandom.com/wiki/Special:FilePath/"+encodeURIComponent(smiteArt[godKey]):undefined);
    const abilityDetails=[
      ...(g.passive?.name?[{id:"smite2:"+g.god+":passive",name:g.passive.name,kind:"passive",description:cleanText(g.passive.description||""),icon:absoluteAsset("https://wiki.smite2.com",g.passive.icon||g.passive.iconUrl||g.passive.image||g.passive.imageUrl),source:"SMITE 2 data catalog"}]:[]),
      ...Object.entries(g.abilities||{}).map(([slot,ability])=>({
        id:"smite2:"+g.god+":"+slot,name:ability.name||slot,kind:"active",
        description:cleanText(ability.description||""),
        icon:absoluteAsset("https://wiki.smite2.com",ability.icon||ability.iconUrl||ability.image||ability.imageUrl),
        damageType:/pure|true/i.test(String(ability.damageType||ability.damage_type||""))?"pure":/magic/i.test(String(ability.damageType||ability.damage_type||""))?"magical":/phys/i.test(String(ability.damageType||ability.damage_type||""))?"physical":undefined,
        source:"SMITE 2 data catalog"
      }))
    ];
    const health=atLevelOne(stats.MaxHealth)||650,attack=atLevelOne(stats.InhandPower)||55;
    const physical=atLevelOne(stats.PhysicalProtection)||20,magical=atLevelOne(stats.MagicalProtection)||20;
    const speed=atLevelOne(stats.MovementSpeed)||350,attackRate=atLevelOne(stats.BaseAttackSpeed)||1;
    const ranged=meta.attackType? /ranged/i.test(meta.attackType):smiteRanged.has(godKey);
    const damageTypes=Object.values(g.abilities||{}).map(a=>a.damageType).filter(Boolean);
    const roles=[meta.role||smiteRoles[godKey]||"God",meta.pantheon||"Mythology",...(damageTypes.includes("magical")?["Magical"]:["Physical"])];
    return {
      id:"smite2:"+String(g.god||"").toLowerCase().replace(/[^a-z0-9]+/g,"-"),
      name:g.god,game:"smite2",gameLabel:"SMITE 2",title:meta.pantheon||"SMITE 2",image:portrait,battleImage:portrait,
      roles,attackType:ranged?"ranged":"melee",
      stats:{health:health,attack:attack,armor:physical,magicResist:magical,speed:speed,range:ranged?500:175,attackRate:attackRate||1.6},
      abilities:abilityDetails.filter(a=>a.kind==="active").map(a=>a.name),abilityDetails,
      source:"SMITE 2 community data catalog + SMITE 2 Wiki",sourceUrl:"https://wiki.smite2.com/w/"+encodeURIComponent(g.god||"")
    };
  }).filter(h=>h.name);
  const items=Object.values(itemCatalog||{}).map(item=>({
    id:"smite2:"+String(item.internalKey||item.displayName).toLowerCase().replace(/[^a-z0-9]+/g,"-"),
    game:"smite2",name:item.displayName||item.internalKey,kind:"item",category:item.tier||asArray(item.categories).join(" · ")||"Equipment",
    cost:Number(item.cost)||0,description:cleanText(item.passive||item.passiveRaw||item.description||item.tooltip||""),
    icon:absoluteAsset("https://wiki.smite2.com",item.icon||item.iconUrl||item.image||item.imageUrl||item.imagePath),
    stats:asArray(item.statTags).concat(asArray(item.keywords)),tags:asArray(item.categories),source:"SMITE 2 community item catalog"
  }));
  if(mapped.length<60||items.length<180)throw new Error("SMITE 2 snapshot unexpectedly incomplete ("+mapped.length+" gods, "+items.length+" items).");
  heroes.push(...mapped);gameItems.push(...items);
  const url="https://github.com/rearview-1/smite-2-calculator-and-optimizer";
  sources.push({id:"smite2-catalog",label:"SMITE 2 Codex + community data catalog",status:"weekly snapshot · god kits, level-one stats and portraits",count:mapped.length,url});
  itemSources.push({game:"smite2",label:"SMITE 2 item catalog",count:items.length,url});
  console.log("SMITE 2: "+mapped.length+" gods, "+items.length+" items");
}

async function main() {
  const old=JSON.parse(await readFile(OUTPUT,"utf8").catch(()=>"{\"heroes\":[],\"sources\":[]}"));
  previousHeroLore=new Map((old.heroes||[]).filter(hero=>hero.lore).map(hero=>[hero.id,cleanText(hero.lore)]));
  const oldItems=JSON.parse(await readFile(ITEMS_OUTPUT,"utf8").catch(()=>"{\"items\":[],\"sources\":[]}"));
  hokSkillTranslations=JSON.parse(await readFile(new URL("../data/hok-skill-translation-cache.json",import.meta.url),"utf8").catch(()=>"{}"));
  const results=await Promise.allSettled([syncDota(),syncLeague(),syncMlbb(),syncHonorOfKings(),syncBrawlStars(),syncSmite2(),syncArenaOfValor()]);
  const failedGames=new Set(results.map((result,index)=>result.status==="rejected"?["dota2","lol","mlbb","hok","brawl-stars","smite2","aov"][index]:null).filter(Boolean));
  for(const failure of results.filter(r=>r.status==="rejected"))console.warn("Source unavailable; preserving previous data:",failure.reason?.message||failure.reason);
  const oldHeroesById=new Map((old.heroes||[]).map(hero=>[hero.id,hero]));
  const refreshedHeroes=heroes.map(hero=>{
    const previous=oldHeroesById.get(hero.id);
    if(!previous)return hero;
    return {
      ...previous,
      ...hero,
      battleImage:hero.battleImage||previous.battleImage,
      battleVideo:hero.battleVideo||previous.battleVideo,
      description:hero.description||previous.description,
      lore:hero.lore||previous.lore||"",
      nativeLore:hero.nativeLore||previous.nativeLore,
      loreSource:hero.loreSource||previous.loreSource,
      abilities:hero.abilities?.length?hero.abilities:(previous.abilities||[]),
      abilityDetails:hero.abilityDetails?.length?hero.abilityDetails:(previous.abilityDetails||[])
    };
  });
  const syncedGames=new Set(refreshedHeroes.map(h=>h.game));
  const preservedHeroes=(old.heroes||[]).filter(h=>!syncedGames.has(h.game));
  const heroPayload={generatedAt:new Date().toISOString(),sources:[...sources,...(old.sources||[]).filter(s=>!sources.some(n=>n.id===s.id))],heroes:[...refreshedHeroes,...preservedHeroes]};
  const failedItemGames=new Set([...failedGames,...itemSyncFailures]);
  const preservedItems=(oldItems.items||[]).filter(item=>failedItemGames.has(item.game));
  const itemPayload={generatedAt:new Date().toISOString(),sources:[...itemSources,...(oldItems.sources||[]).filter(s=>failedItemGames.has(s.game))],items:[...new Map([...gameItems,...preservedItems].map(item=>[item.id,item])).values()]};
  await mkdir(dirname(new URL(OUTPUT).pathname),{recursive:true});
  await Promise.all([writeFile(OUTPUT,JSON.stringify(heroPayload,null,2)+"\n"),writeFile(ITEMS_OUTPUT,JSON.stringify(itemPayload,null,2)+"\n"),writeFile(new URL("../data/hok-skill-translation-cache.json",import.meta.url),JSON.stringify(hokSkillTranslations,null,2)+"\n")]);
  console.log(`Saved ${heroPayload.heroes.length} heroes and ${itemPayload.items.length} game items.`);
}
main().catch(error=>{console.error(error);process.exitCode=1;});
