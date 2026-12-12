import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const OUTPUT = new URL("../data/heroes.json", import.meta.url);
const sources = [];
const heroes = [];

async function json(url) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { headers: { "user-agent": "HeroVersusRosterSync/0.1 (+https://github.com/zmlsaggg/mobaherocomp)" } });
      if (!response.ok) {
        const error = new Error(`${response.status} ${response.statusText} from ${url}`);
        if (response.status < 500 && response.status !== 429) throw error;
        lastError = error;
      } else {
        return await response.json();
      }
    } catch (error) {
      lastError = error;
    }
    await new Promise(resolve => setTimeout(resolve, 700 * (attempt + 1)));
  }
  throw lastError;
}

async function mapLimit(items, limit, mapper) {
  const output = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      output[index] = await mapper(items[index], index);
    }
  }));
  return output;
}

async function syncDota() {
  const url = "https://api.opendota.com/api/heroStats";
  const rows = await json(url);
  const mapped = rows.map(h => {
    const avgAttack = ((Number(h.base_attack_min)||45) + (Number(h.base_attack_max)||55)) / 2;
    const health = (Number(h.base_health) || 120) + (Number(h.base_str) || 20) * 22;
    const attackRate = Number(h.attack_rate) || 1.7;
    return {
      id: `dota2:${h.name.replace(/^npc_dota_hero_/, "")}`, name: h.localized_name || h.name,
      game: "dota2", gameLabel: "Dota 2", title: h.localized_name || h.name,
      image: h.img ? `https://cdn.cloudflare.steamstatic.com${h.img.split("?")[0]}` : undefined,
      battleImage: `https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/${h.name.replace(/^npc_dota_hero_/, "")}_full.png`,
      roles: h.roles || [], attackType: String(h.attack_type).toLowerCase() === "ranged" ? "ranged" : "melee",
      stats: { health, attack: avgAttack, armor: ((Number(h.base_armor)||0) + (Number(h.base_agi)||0)/6) * 6, speed: Number(h.move_speed)||300, range: Number(h.attack_range)||150, attackRate },
      abilities: [], source: "OpenDota", sourceUrl: url
    };
  });
  heroes.push(...mapped);
  sources.push({ id:"opendota",label:"OpenDota",status:"live · fetched during build",count:mapped.length,url });
  console.log(`OpenDota: ${mapped.length} heroes`);
}

async function syncLeague() {
  const versions = await json("https://ddragon.leagueoflegends.com/api/versions.json");
  const version = versions[0];
  const url = `https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion.json`;
  const payload = await json(url);
  const mapped = Object.values(payload.data).map((h) => ({
    id: `lol:${h.id}`, name: h.name, game:"lol", gameLabel:"League of Legends", title:h.title,
    image:`https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${h.image.full}`,
    battleImage:`https://ddragon.leagueoflegends.com/cdn/img/champion/loading/${h.id}_0.jpg`,
    roles:h.tags || [], attackType:Number(h.stats.attackrange)>250?"ranged":"melee",
    stats:{
      health:Number(h.stats.hp)||600, attack:Number(h.stats.attackdamage)||55,
      armor:Number(h.stats.armor)||25, speed:Number(h.stats.movespeed)||330,
      range:Number(h.stats.attackrange)||175, attackRate:1.6
    },
    abilities:[...(h.spells||[]).map(s=>s.name),h.passive?.name].filter(Boolean),
    source:"Riot Data Dragon",sourceUrl:"https://developer.riotgames.com/docs/lol#data-dragon",updatedAt:version,
    description:h.blurb
  }));
  heroes.push(...mapped);
  sources.push({id:"riot",label:"Riot Data Dragon",status:`live · patch ${version}`,count:mapped.length,url});
  console.log(`League: ${mapped.length} champions (patch ${version})`);
}


async function syncMlbb() {
  const base = "https://mlbbdex.com";
  const url = base + "/api/v1/heroes";
  const payload = await json(url);
  const rows = payload.data || [];
  const mapped = rows.map(h => {
    const ratings = h.ratings || {};
    const durability = Number(ratings.durability) || 5;
    const offense = Number(ratings.offense) || 5;
    const portrait = `${base}/visuels/heros/${h.slug}/portrait.webp`;
    return {
      id: `mlbb:${h.slug}`, name: h.name, game: "mlbb", gameLabel: "Mobile Legends: Bang Bang",
      title: h.title || h.name, image: portrait, battleImage: portrait,
      roles: h.roles || [], attackType: "melee",
      stats: { health: 450 + durability * 80, attack: 35 + offense * 10, armor: 15 + durability * 3, speed: 260, range: 180, attackRate: 1.65 },
      abilities: h.skills || [],
      source: "MLBBDex / Mobile Legends Wiki", sourceUrl: `${base}/en/hero/${h.slug}`,
      description: (h.specialties || []).join(" · ")
    };
  });
  heroes.push(...mapped);
  sources.push({ id:"mlbbdex", label:"MLBBDex", status:"live · community wiki data + portrait CDN", count:mapped.length, url });
  console.log(`MLBB: ${mapped.length} heroes`);
}

async function syncHonorOfKings() {
  const url = "https://pvp.qq.com/web201605/js/herolist.json";
  const rows = await json(url);
  const names = JSON.parse(await readFile(new URL("../data/hok-name-map.json", import.meta.url), "utf8"));
  const battleArt = JSON.parse(await readFile(new URL("../data/hok-battle-art.json", import.meta.url), "utf8"));
  const mapped = rows.map(h => {
    const id = Number(h.ename);
    const nativeName = String(h.cname || "").trim();
    const romanized = String(h.id_name || "").replace(/[_-]+/g, " ").replace(/\b[a-z]/g, c => c.toUpperCase()).trim();
    const name = names[String(id)] || romanized || `Hero ${id || ""}`.trim();
    const image = h.iconUrl || (id ? `https://game.gtimg.cn/images/yxzj/img201606/heroimg/${id}/${id}.jpg` : undefined);
    const roleNames = { "1":"Fighter", "2":"Mage", "3":"Tank", "4":"Assassin", "5":"Marksman", "6":"Support" };
    const roles = [h.hero_type, h.new_type].filter(Boolean).map(value => roleNames[String(value)] || String(value));
    const attackType = roles.some(role => ["Mage", "Marksman", "Support"].includes(role)) ? "ranged" : "melee";
    return {
      id: `hok:${id || encodeURIComponent(nativeName)}`, name, nativeName,
      battleImage: battleArt[String(id)] || image,
      game: "hok", gameLabel: "Honor of Kings", title: roles.join(" / ") || "Hero",
      image, roles, attackType,
      stats: { health: 700, attack: 58, armor: 28, speed: 330, range: 170, attackRate: 1.65 },
      abilities: [], source: "Tencent / Honor of Kings official hero catalogue", sourceUrl: url,
      description: h.skin_name || ""
    };
  });
  heroes.push(...mapped);
  sources.push({ id:"hok-tencent", label:"Tencent Honor of Kings official catalogue", status:"live · official JSON + CDN portraits", count:mapped.length, url });
  console.log(`Honor of Kings: ${mapped.length} heroes`);
}

async function syncBrawlStars() {
  const url = "https://api.brawlapi.com/v1/brawlers";
  const payload = await json(url);
  const rows = (payload.list || []).filter(h => h.released !== false);
  const mapped = rows.map(h => {
    const className = h.class?.name || "Fighter";
    const classLower = className.toLowerCase();
    const tank = /tank/.test(classLower);
    const support = /support|controller/.test(classLower);
    const assassin = /assassin/.test(classLower);
    const ranged = /marksman|artillery/.test(classLower);
    return {
      id: `brawl-stars:${h.id}`, name: h.name, game: "brawl-stars", gameLabel: "Brawl Stars",
      title: h.rarity?.name ? `${h.rarity.name} · ${className}` : className,
      image: h.imageUrl2 || h.imageUrl, battleImage: h.imageUrl2 || h.imageUrl, roles: [className, h.rarity?.name].filter(Boolean),
      attackType: ranged || support ? "ranged" : "melee",
      stats: { health: tank ? 900 : support ? 650 : 600, attack: assassin ? 72 : ranged ? 58 : 62, armor: tank ? 38 : 20, speed: 300, range: ranged ? 500 : 180, attackRate: 1.45 },
      abilities: [...(h.starPowers || []), ...(h.gadgets || [])].map(x => x.name).filter(Boolean).slice(0, 8),
      source: "BrawlAPI / Brawlify", sourceUrl: h.link || url,
      description: h.description || ""
    };
  });
  heroes.push(...mapped);
  sources.push({ id:"brawlapi", label:"BrawlAPI / Brawlify CDN", status:"live · game data mirror", count:mapped.length, url });
  console.log(`Brawl Stars: ${mapped.length} brawlers`);
}

async function main() {
  const results = await Promise.allSettled([syncDota(),syncLeague(),syncMlbb(),syncHonorOfKings(),syncBrawlStars()]);
  const failures = results.filter(r=>r.status==="rejected");
  if (!heroes.length) {
    const old = JSON.parse(await readFile(OUTPUT,"utf8"));
    throw new Error("All roster sources failed; keeping existing dataset. " + failures.map(f=>f.reason).join("; "));
  }
  for(const failure of failures) console.warn("Source unavailable:",failure.reason?.message||failure.reason);
  const old = JSON.parse(await readFile(OUTPUT,"utf8").catch(()=>"{\"heroes\":[]}"));
  const syncedGames = new Set(heroes.map(h=>h.game));
  const preserved = (old.heroes||[]).filter(h=>!syncedGames.has(h.game));
  const payload = { generatedAt:new Date().toISOString(), sources:[...sources,...(old.sources||[]).filter(s=>!sources.some(n=>n.id===s.id))], heroes:[...heroes,...preserved] };
  await mkdir(dirname(new URL(OUTPUT).pathname),{recursive:true});
  await writeFile(OUTPUT,JSON.stringify(payload,null,2)+"\n");
  console.log(`Saved ${payload.heroes.length} heroes from ${payload.sources.length} sources.`);
}

main().catch(error=>{console.error(error);process.exitCode=1;});
