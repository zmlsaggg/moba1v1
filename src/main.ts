import dataset from "../data/heroes.json";
import type { Hero, HeroAbility, HeroDataset, GameItemDataset, GameId, GameItem } from "./types";
import { ARENA_MAPS, DEFAULT_ARENA_MAP, ARENA_OBSTACLES, Duel, recommendStartingItems, type Fighter } from "./engine";
import "./style.css";

const data = dataset as HeroDataset;
let itemData:GameItemDataset={generatedAt:"",sources:[],items:[]};
const gameItems:GameItem[]=[];
let gameItemsLoaded=false;
let gameItemsPromise:Promise<void>|null=null;
function ensureGameItems(){
  if(gameItemsLoaded)return Promise.resolve();
  if(gameItemsPromise)return gameItemsPromise;
  gameItemsPromise=import("../data/game-items.json").then(module=>{
    itemData=module.default as GameItemDataset;gameItems.push(...(itemData.items||[]));gameItemsLoaded=true;
    if(document.getElementById("item-grid")){renderItemFilters();renderItemDatabase();}
    if(document.getElementById("ranked-shop"))renderRankedShop();
    if(activeView==="arena")renderArenaShop();
  }).catch(error=>{gameItemsLoaded=true;console.warn("Item catalog could not be loaded:",error);if(document.getElementById("item-grid"))renderItemDatabase();if(document.getElementById("ranked-shop"))renderRankedShop();if(activeView==="arena")renderArenaShop();});
  return gameItemsPromise;
}
const app = document.querySelector<HTMLDivElement>("#app")!;
const games: { id: GameId | "all"; label: string }[] = [
  { id: "all", label: "All universes" }, { id: "dota2", label: "Dota 2" }, { id: "lol", label: "League" },
  { id: "mlbb", label: "MLBB" }, { id: "hok", label: "Honor of Kings" }, { id: "brawl-stars", label: "Brawl Stars" }, { id: "smite2", label: "SMITE 2" }, { id: "aov", label: "Arena of Valor" }, { id: "custom", label: "Custom" }
];
let heroes: Hero[] = [...data.heroes];
let leftId = heroes[0]?.id || "";
let rightId = heroes[6]?.id || heroes[1]?.id || "";
let activeSide: "left" | "right" = "left";
let query = "";
let gameFilter: GameId | "all" = "all";
let duel: Duel | null = null;
let arenaMatchStarted=false;
let lastFrame = 0;
let animation = 0;
let duelStartLoadPending=false;
let activeView: "arena" | "ranked" | "items" | "heroes" = "ranked";
let selectedItemId = "";
let selectedDatabaseHeroId = heroes[0]?.id || "";
let itemQuery = "";
let itemVisibleLimit = 80;
const ITEM_PAGE_SIZE = 80;
const PREMATCH_ITEM_LIMIT=3;
let rankedStartingBuild:GameItem[]=[];
let arenaStartingBuilds:{left:GameItem[];right:GameItem[]}={left:[],right:[]};
let rankedShopSearch="";
let arenaShopSearch="";
let arenaShopSide:"left"|"right"="left";
let itemGameFilter: GameId | "all" = "all";
let databaseHeroQuery = "";
let databaseHeroFilter: GameId | "all" = "all";
let rankedQueue: "cross" | "discipline" = "cross";
let rankedDiscipline: GameId = "dota2";
let rankedChosenHeroId = "";
let rankedOpponentId = "";
let rankedSession: { queueKey:string; opponentRating:number; settled:boolean; active:boolean } | null = null;
let rankedPhase:"idle"|"searching"|"map"|"pick"|"opponent"="idle";
let rankedDraftToken=0;
let selectedMapId=DEFAULT_ARENA_MAP.id;
let rankedMapId=DEFAULT_ARENA_MAP.id;
const rankStorageKey = "hero-versus-ranked-v1";
const rankIntegrityKey = rankStorageKey+":integrity";
const rankNameStorageKey = rankStorageKey+":display-name";
const rankPlayerIdStorageKey = rankStorageKey+":local-player-id";
interface RankedProfile { ratings: Record<string,number>; wins: Record<string,number>; losses: Record<string,number>; played: Record<string,number> }
interface RankedMatchResult { won:boolean; delta:number; rating:number; queueKey:string; opponentName:string; }
let lastRankedResult:RankedMatchResult|null=null;
let leaderboardQueueKey="cross";
let leaderboardLimit:10|100=10;
function loadRankDisplayName(){try{return(localStorage.getItem(rankNameStorageKey)||"PLAYER").replace(/[\u0000-\u001f]/g,"").trim().slice(0,18)||"PLAYER";}catch{return"PLAYER";}}
function loadRankPlayerId(){
  try{let id=localStorage.getItem(rankPlayerIdStorageKey);if(!id){id=window.crypto?.randomUUID?.()||("local-"+Math.random().toString(36).slice(2)+Date.now().toString(36));localStorage.setItem(rankPlayerIdStorageKey,id);}return id;}catch{return"local-browser";}
}
let rankDisplayName=loadRankDisplayName();
let rankPlayerId=loadRankPlayerId();
let rankProfile: RankedProfile = loadRankProfile();
function loadRankProfile(): RankedProfile {
  const empty: RankedProfile = { ratings:{}, wins:{}, losses:{}, played:{} };
  try {
    const raw=localStorage.getItem(rankStorageKey);
    if(!raw)return empty;
    const checksum=localStorage.getItem(rankIntegrityKey);
    if(!checksum||checksum!==hashText("moba1v1:"+raw).toString(16)){
      localStorage.removeItem(rankStorageKey);localStorage.removeItem(rankIntegrityKey);
      return empty;
    }
    const parsed=JSON.parse(raw);
    const safe=(source:Record<string,unknown>,fallback:number,min:number,max:number)=>Object.fromEntries(Object.entries(source||{}).filter(([,v])=>Number.isFinite(Number(v))).map(([k,v])=>[k,Math.max(min,Math.min(max,Math.round(Number(v))))]));
    return {ratings:safe(parsed.ratings,1000,0,10000),wins:safe(parsed.wins,0,0,1000000),losses:safe(parsed.losses,0,0,1000000),played:safe(parsed.played,0,0,1000000)};
  } catch { return empty; }
}
function saveRankProfile() {
  try {
    const raw=JSON.stringify(rankProfile);
    localStorage.setItem(rankStorageKey,raw);
    localStorage.setItem(rankIntegrityKey,hashText("moba1v1:"+raw).toString(16));
  } catch { /* browser storage may be disabled */ }
}
function queueKey() { return rankedQueue === "cross" ? "cross" : "discipline:"+rankedDiscipline; }
function queueLabel(key:string) { return key === "cross" ? "Cross-Universe" : games.find(g=>g.id===key.replace("discipline:",""))?.label || "Discipline"; }
function queueGame(key:string):GameId|undefined{return key==="cross"?undefined:key.replace("discipline:","") as GameId;}
function currentMap(){return ARENA_MAPS.find(map=>map.id===selectedMapId)||DEFAULT_ARENA_MAP;}
function currentMapBounds():[number,number]{const size=currentMap().size;return size==="compact"?[.2,.8]:size==="wide"?[.05,.95]:[.1,.9];}
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
function rankTier(rating:number,game?:GameId) {
  const ladders:Partial<Record<GameId,{name:string;at:number}[]>>={
    dota2:[{name:"Herald",at:0},{name:"Guardian",at:700},{name:"Crusader",at:900},{name:"Archon",at:1100},{name:"Legend",at:1300},{name:"Ancient",at:1500},{name:"Divine",at:1700},{name:"Immortal",at:1900}],
    lol:[{name:"Iron",at:0},{name:"Bronze",at:850},{name:"Silver",at:1000},{name:"Gold",at:1150},{name:"Platinum",at:1300},{name:"Emerald",at:1450},{name:"Diamond",at:1600},{name:"Master",at:1750},{name:"Grandmaster",at:1900},{name:"Challenger",at:2050}],
    mlbb:[{name:"Warrior",at:0},{name:"Elite",at:800},{name:"Master",at:950},{name:"Grandmaster",at:1100},{name:"Epic",at:1250},{name:"Legend",at:1400},{name:"Mythic",at:1550},{name:"Mythical Honor",at:1700},{name:"Mythical Glory",at:1850},{name:"Mythical Immortal",at:2000}],
    hok:[{name:"Bronze",at:0},{name:"Silver",at:850},{name:"Gold",at:1000},{name:"Platinum",at:1150},{name:"Diamond",at:1300},{name:"Master",at:1450},{name:"Grandmaster",at:1600},{name:"King",at:1750},{name:"Mythic",at:1900}],
    "brawl-stars":[{name:"Bronze",at:0},{name:"Silver",at:900},{name:"Gold",at:1100},{name:"Diamond",at:1300},{name:"Mythic",at:1500},{name:"Legendary",at:1700},{name:"Masters",at:1900}],
    smite2:[{name:"Clay",at:0},{name:"Amber",at:200},{name:"Bronze",at:900},{name:"Silver",at:1400},{name:"Gold",at:2000},{name:"Platinum",at:2600},{name:"Diamond",at:3200},{name:"Obsidian",at:3800},{name:"Master",at:4400},{name:"Demigod",at:5000},{name:"Deity",at:5500}],
    aov:[{name:"Bronze",at:0},{name:"Silver",at:800},{name:"Gold",at:1000},{name:"Platinum",at:1200},{name:"Diamond",at:1400},{name:"Veteran",at:1600},{name:"Master",at:1800},{name:"Conqueror",at:2000},{name:"Legendary",at:2200},{name:"Eternal Legend",at:2400}]
  };
  if(game){const ladder=ladders[game];if(ladder)return [...ladder].reverse().find(rank=>rating>=rank.at)?.name||ladder[0].name;}
  return rating>=1900?"GRANDMASTER":rating>=1700?"MASTER":rating>=1500?"DIAMOND":rating>=1300?"PLATINUM":rating>=1100?"GOLD":rating>=900?"SILVER":"BRONZE";
}
function queueRating(key=queueKey()) { return rankProfile.ratings[key] ?? (key==="discipline:smite2"?0:1000); }
function pickRandom<T>(pool:T[]):T | undefined { return pool.length ? pool[Math.floor(Math.random()*pool.length)] : undefined; }

const getHero = (id: string) => heroes.find(h => h.id === id) || heroes[0];
const escapeHtml = (value: string | number | null | undefined) => String(value ?? "").replace(/[&<>"\']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]!));
const gameClass = (game: string) => game.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const numberFormat = (value:number) => new Intl.NumberFormat("en-US").format(Math.round(value));
const assetInitials = (label:string) => label.trim().split(/\s+/).slice(0,2).map(part=>part.slice(0,1)).join("").toUpperCase() || "?";
function assetImageMarkup(url:string|undefined,label:string,className="",fallbackUrl?:string){
  const fallback=fallbackUrl&&fallbackUrl!==url?` data-fallback-src="${escapeHtml(fallbackUrl)}"`:"";
  return url?`<img class="${className}" data-fallback-image${fallback} src="${escapeHtml(url)}" alt="${escapeHtml(label)}" loading="lazy" decoding="async"/>`:"";
}
function assetFallbackMarkup(label:string,url?:string){
  return `<b class="asset-fallback ${url?"":"visible"}">${escapeHtml(assetInitials(label))}</b>`;
}
function abilityArtMarkup(ability:HeroAbility,hero:Hero,className:string,marker=""){
  const portrait=hero.image||hero.battleImage,art=ability.icon||portrait;
  return `<span class="${className} asset-frame">${assetImageMarkup(art,ability.name,"",ability.icon?portrait:undefined)}${assetFallbackMarkup(ability.name,art)}${marker?`<i class="skill-image-mark">${escapeHtml(marker)}</i>`:""}</span>`;
}
document.addEventListener("error",event=>{
  const image=event.target;
  if(image instanceof HTMLImageElement&&image.hasAttribute("data-fallback-image")){
    const fallbackUrl=image.dataset.fallbackSrc;
    if(fallbackUrl){image.dataset.fallbackSrc="";image.src=fallbackUrl;return;}
    const fallback=image.parentElement?.querySelector<HTMLElement>(".asset-fallback");
    image.remove();fallback?.classList.add("visible");
  }
},true);
function switchView(view: typeof activeView,userInitiated=false) {
  if(view==="arena"&&rankedSession?.settled&&!userInitiated){switchView("ranked");return;}
  if(view==="arena"&&rankedSession&&(!rankedSession.active||rankedSession.settled)){rankedSession=null;rankedPhase="idle";resetDuel();}
  activeView=view;
  document.querySelectorAll<HTMLElement>(".tab-panel").forEach(panel=>panel.classList.toggle("active",panel.id==="tab-"+view));
  document.querySelectorAll<HTMLButtonElement>(".primary-tab").forEach(button=>button.classList.toggle("active",button.dataset.view===view));
  if(view==="arena") { renderSelection();void ensureGameItems();renderArenaShop(); }
  if(view==="ranked") { renderRanked(); }
  if(view==="items") { void ensureGameItems();renderItemDatabase(); }
  if(view==="heroes") { renderHeroDatabase(); }
  window.scrollTo({top:0,behavior:"smooth"});
}

app.innerHTML = `
  <header class="topbar"><a class="brand" href="#"><span class="brand-mark">1V1</span><span>MOBA <span class="brand-accent">1V1</span></span></a><div class="top-meta"><button class="text-btn" id="sources-open">SOURCES & DATA ↗</button></div></header>
  <main>
    <nav class="primary-tabs" aria-label="Main sections"><button class="primary-tab active" data-view="ranked">RANKED SOLO</button><button class="primary-tab" data-view="items">ITEM DATABASE</button><button class="primary-tab" data-view="arena">ARENA LAB</button><button class="primary-tab" data-view="heroes">HERO DATABASE</button></nav>
    <section id="tab-arena" class="tab-panel active">
    <section class="intro"><div><h1>CHOOSE.<br/><em>FIGHT. WIN.</em></h1></div><div class="intro-stat"><strong id="hero-count">—</strong><span>HEROES IN DATABASE</span><div class="stat-line"></div><strong>1v1</strong></div></section>
    <section class="draft-layout">
      <aside class="picker-panel"><div class="section-head"><div><h2>CHOOSE YOUR FIGHTERS</h2></div><span class="count-pill" id="visible-count">0 HEROES</span></div>
        <div class="side-tabs"><button class="side-tab active" data-side="left">BLUE SIDE <span>01</span></button><button class="side-tab" data-side="right">RED SIDE <span>02</span></button></div>
        <div class="search-wrap"><span>⌕</span><input id="hero-search" placeholder="Search heroes, roles, universe..." autocomplete="off"/><kbd>/</kbd></div>
        <div class="game-filters" id="game-filters"></div>
        <div class="hero-grid" id="hero-grid"></div>
        <div class="import-row"><label for="hero-import">＋ IMPORT HERO JSON</label><input id="hero-import" type="file" accept=".json,application/json" hidden/><span>Bring in another universe</span></div>
      </aside>
      <section class="arena-panel">
        <div class="arena-head"><div><h2>THE MIDDLE LANE</h2></div><label class="map-select-wrap"><span>MAP</span><select id="arena-map-select"></select></label></div>
        <div class="arena-wrap"><canvas id="arena" width="1000" height="640" aria-label="Multi-biome 2D combat arena with two fighters"></canvas><div class="arena-overlay"><span id="arena-clock">00:00</span></div><div class="arena-result" id="arena-result"></div></div>
        <div class="versus-strip"><div class="versus-player blue"><div class="player-avatar" id="left-avatar"></div><div class="player-data"><small>BLUE SIDE · PLAYER 01</small><strong id="left-name">Select a hero</strong><span id="left-sub">Awaiting champion</span></div><div class="player-hp"><div class="hp-label"><span>HP</span><b id="left-hp">—</b></div><div class="hp-track"><i id="left-hp-bar"></i></div></div></div><div class="versus-symbol">VS</div><div class="versus-player red"><div class="player-avatar" id="right-avatar"></div><div class="player-data"><small>RED SIDE · PLAYER 02</small><strong id="right-name">Select a hero</strong><span id="right-sub">Awaiting champion</span></div><div class="player-hp"><div class="hp-label"><span>HP</span><b id="right-hp">—</b></div><div class="hp-track"><i id="right-hp-bar"></i></div></div></div></div>
        <div class="skill-hud"><div class="skill-side blue"><small>BLUE · REAL ABILITIES</small><div id="left-skills" class="skill-buttons"></div><div id="left-passives" class="passive-list"></div></div><div class="skill-side red"><small>RED · REAL ABILITIES</small><div id="right-skills" class="skill-buttons"></div><div id="right-passives" class="passive-list"></div></div></div><div class="loadout-hud"><div class="loadout-side blue"><small>BLUE · MATCH INVENTORY</small><div id="left-build" class="loadout-slots"></div></div><div class="loadout-side red"><small>RED · MATCH INVENTORY</small><div id="right-build" class="loadout-slots"></div></div></div><div id="arena-shop" class="prematch-shop arena-prematch-shop" hidden></div><div id="damage-breakdown" class="damage-breakdown"></div><div class="battle-controls"><div class="control-hint"><span class="keycap">SPACE</span> START / PAUSE <span class="control-sep">·</span> <span class="keycap">R</span> RESET</div><div class="control-buttons"><button class="btn-reset" id="reset-btn">↺ RESET</button><button class="btn-start" id="start-btn">▶ START DUEL</button></div></div>
        <div class="battle-feed"><div class="feed-title"><span class="eyebrow">COMBAT LOG</span><span id="battle-status">READY TO FIGHT</span></div><div id="battle-events" class="event-list"><span class="empty-feed">The arena is quiet. Pick your fighters.</span></div></div>
      </section>
    </section>
    <section class="stat-section"><div class="section-head"><div><h2>THE NUMBERS</h2></div><span class="muted">CROSS-GAME COMBAT PROFILE</span></div><div class="compare-grid" id="compare-grid"></div></section>
    </section>
    <section id="tab-ranked" class="tab-panel">
      <div class="page-heading"><div><h1>RANKED <em>1V1</em></h1></div></div>
      <div class="ranked-layout">
        <section class="ranked-main">
          <div id="ranked-result-card" class="ranked-result-card" hidden></div>
          <div class="queue-switch"><button id="queue-cross" class="queue-card active"><span>01</span><b>CROSS-UNIVERSE</b><small>Any hero · any universe</small></button><button id="queue-discipline" class="queue-card"><span>02</span><b>DISCIPLINE LADDER</b><small>One game universe only</small></button></div>
          <div class="discipline-row" id="discipline-row"><label for="ranked-discipline">DISCIPLINE</label><select id="ranked-discipline"><option value="dota2">Dota 2</option><option value="lol">League of Legends</option><option value="mlbb">Mobile Legends: Bang Bang</option><option value="hok">Honor of Kings</option><option value="brawl-stars">Brawl Stars</option><option value="smite2">SMITE 2</option><option value="aov">Arena of Valor</option></select></div>
          <div class="ranked-matchmaking"><button id="find-ranked-game" class="btn-start find-ranked-game">⌕ FIND GAME</button><div id="ranked-map-stage" class="ranked-map-stage"><span>MAP SELECTION</span><b>Find a match to roll the arena.</b></div></div><div class="rank-hero-pick" id="ranked-hero-pick"><div class="section-head"><div><h2>CHOOSE YOUR HERO</h2></div><span class="count-pill" id="ranked-hero-count">— HEROES</span></div>
            <div class="search-wrap"><span>⌕</span><input id="ranked-search" placeholder="Search heroes..." autocomplete="off"/></div><div class="ranked-hero-grid" id="ranked-hero-grid"></div>
          </div>
          <div id="ranked-match-preview" class="ranked-match-preview"><span>OPPONENT PICK</span><b>Choose your hero to reveal the opponent.</b></div>
          <div id="ranked-shop" class="prematch-shop ranked-prematch-shop" hidden></div>
          <button id="ranked-fight" class="btn-start ranked-fight" disabled>▶ ENTER ARENA</button>
        </section>
        <aside class="ranked-sidebar"><div id="ranked-current" class="rank-current"></div><div class="rank-boards" id="rank-boards"></div><section id="rank-leaderboard" class="local-leaderboard"></section></aside>
      </div>
    </section>
    <section id="tab-items" class="tab-panel">
      <div class="page-heading"><div><h1>ITEM <em>DATABASE</em></h1><p>Browse equipment, gadgets and upgrades from every supported universe.</p></div><strong class="database-count" id="item-total">— ITEMS</strong></div>
      <div class="database-toolbar"><div class="search-wrap"><span>⌕</span><input id="item-search" placeholder="Search items, effects, stats..." autocomplete="off"/></div><div class="database-filters" id="item-filters"></div></div>
      <div class="database-layout"><div id="item-grid" class="database-grid"></div><aside id="item-detail" class="database-detail"><div class="detail-empty">Select an item to inspect its stats.</div></aside></div>
    </section>
    <section id="tab-heroes" class="tab-panel">
      <div class="page-heading"><div><h1>HERO <em>DATABASE</em></h1><p>Stories, combat profiles and abilities across all universes.</p></div><strong class="database-count" id="database-hero-total">— HEROES</strong></div>
      <div class="database-toolbar"><div class="search-wrap"><span>⌕</span><input id="database-hero-search" placeholder="Search heroes, lore, roles..." autocomplete="off"/></div><div class="database-filters" id="hero-db-filters"></div></div>
      <div class="database-layout"><div id="hero-db-grid" class="database-grid hero-database-grid"></div><aside id="hero-db-detail" class="database-detail"><div class="detail-empty">Select a hero to read their story and choose them.</div></aside></div>
    </section>
    <footer><span>MOBA 1V1 <b>© 2026</b></span><span id="data-updated">DATA SNAPSHOT</span></footer>
  </main>
  <dialog id="sources-dialog"><div class="dialog-head"><div><span class="eyebrow">ROSTER PIPELINE</span><h2>DATA SOURCES</h2></div><button id="dialog-close">✕</button></div><div id="source-list"></div><p class="dialog-note">Rosters and portraits sync from the listed public sources. Character artwork and trademarks belong to their respective publishers.</p><a class="source-link" href="https://github.com/zmlsaggg/mobaherocomp" target="_blank" rel="noreferrer">VIEW SOURCE CODE ↗</a></dialog>
`;

const grid = document.querySelector<HTMLDivElement>("#hero-grid")!;
const canvas = document.querySelector<HTMLCanvasElement>("#arena")!;
const ctx = canvas.getContext("2d")!;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const dotaRenderCache = new Map<string, { video: HTMLVideoElement; frame: HTMLCanvasElement; frameCtx: CanvasRenderingContext2D; failed: boolean }>();
const battleArtCache = new Map<string, { image: HTMLImageElement; failed: boolean }>();
function ensureBattleArt(hero:Hero) {
  if (hero.game==="dota2" && hero.battleVideo) { ensureDotaRender(hero); return; }
  if (!hero.battleImage && !hero.image) return;
  if (battleArtCache.has(hero.id)) return;
  const image=new Image();
  const state={image,failed:false};
  battleArtCache.set(hero.id,state);
  image.onload=()=>drawArena();
  image.onerror=()=>{
    if(hero.image && hero.image!==hero.battleImage){image.onerror=()=>{state.failed=true;drawArena();};image.src=hero.image;}
    else {state.failed=true;drawArena();}
  };
  image.src=hero.battleImage || hero.image || "";
}
function syncSelectedBattleArts(selected:Hero[]) {
  const keep=new Set(selected.map(hero=>hero.id));
  for(const [id,state] of battleArtCache){if(!keep.has(id)){state.image.src="";battleArtCache.delete(id);}}
  for(const [id,state] of dotaRenderCache){if(!keep.has(id)){state.video.pause();state.video.removeAttribute("src");state.video.load();dotaRenderCache.delete(id);}}
  for(const hero of selected) ensureBattleArt(hero);
}
function getBattleArt(hero:Hero):HTMLImageElement|null {
  const state=battleArtCache.get(hero.id);
  return state&&!state.failed&&state.image.complete&&state.image.naturalWidth>0?state.image:null;
}

let arenaIdleAnimation = 0;
function ensureDotaRender(hero: Hero) {
  if (hero.game !== "dota2" || !hero.battleVideo) return;
  if (dotaRenderCache.has(hero.id)) return;
  const video = document.createElement("video");
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = "none";
  const frame = document.createElement("canvas");
  frame.width = 56; frame.height = 84;
  const frameCtx = frame.getContext("2d");
  if (!frameCtx) return;
  const state = { video, frame, frameCtx, failed: false };
  dotaRenderCache.set(hero.id, state);
  video.addEventListener("loadeddata", () => {
    if (state.failed) return;
    video.play().then(() => { startArenaIdleAnimation(); drawArena(); }).catch(() => { state.failed = true; drawArena(); });
  }, { once: true });
  video.addEventListener("error", () => { state.failed = true; drawArena(); }, { once: true });
  video.src = hero.battleVideo;
  video.preload = "auto";
  video.load();
}

function drawDotaPixelFrame(hero: Hero): HTMLCanvasElement | null {
  const state = dotaRenderCache.get(hero.id);
  if (!state || state.failed || state.video.readyState < 2 || !state.video.videoWidth || !state.video.videoHeight) return null;
  const video = state.video, targetAspect = state.frame.width / state.frame.height;
  let sx = 0, sy = 0, sw = video.videoWidth, sh = video.videoHeight;
  const aspect = sw / sh;
  if (aspect > targetAspect) { sw = sh * targetAspect; sx = (video.videoWidth - sw) / 2; }
  else { sh = sw / targetAspect; sy = (video.videoHeight - sh) / 2; }
  state.frameCtx.clearRect(0, 0, state.frame.width, state.frame.height);
  state.frameCtx.imageSmoothingEnabled = true;
  state.frameCtx.drawImage(video, sx, sy, sw, sh, 0, 0, state.frame.width, state.frame.height);
  return state.frame;
}
function idleArenaFrame() {
  drawArena();
  const activeVideo = [...dotaRenderCache.values()].some(state => !state.failed && !state.video.paused && state.video.readyState >= 2);
  if (duel?.running || !activeVideo) { arenaIdleAnimation = 0; return; }
  arenaIdleAnimation = requestAnimationFrame(idleArenaFrame);
}
function startArenaIdleAnimation() {
  const activeVideo = [...dotaRenderCache.values()].some(state => !state.failed && !state.video.paused && state.video.readyState >= 2);
  if (!duel?.running && activeVideo && !arenaIdleAnimation) arenaIdleAnimation = requestAnimationFrame(idleArenaFrame);
}
function stopArenaIdleAnimation() {
  if (arenaIdleAnimation) cancelAnimationFrame(arenaIdleAnimation);
  arenaIdleAnimation = 0;
}

function setActiveSide(side: "left" | "right") {
  activeSide = side;
  document.querySelectorAll<HTMLButtonElement>(".side-tab").forEach(button => button.classList.toggle("active", button.dataset.side === side));
}

function renderFilters() {
  $("game-filters").innerHTML = games.map(g => `<button class="game-filter ${gameFilter === g.id ? "selected" : ""}" data-game="${g.id}">${g.label}</button>`).join("");
  $("game-filters").querySelectorAll<HTMLButtonElement>("[data-game]").forEach(b => b.addEventListener("click", () => { gameFilter = b.dataset.game as GameId | "all"; renderFilters(); renderGrid(); }));
}

function renderGrid() {
  const filtered = heroes.filter(h => (gameFilter === "all" || h.game === gameFilter) && (h.name + " " + (h.nativeName || "") + " " + h.title + " " + h.roles.join(" ") + " " + h.gameLabel).toLowerCase().includes(query.toLowerCase()));
  $("visible-count").textContent = `${filtered.length} HEROES`;
  grid.innerHTML = filtered.map(h => {
    const chosen = h.id === leftId ? "chosen-left" : h.id === rightId ? "chosen-right" : "";
    const role = h.roles[0] || "Hero";
    return `<button class="hero-card ${chosen}" data-hero="${escapeHtml(h.id)}" title="${escapeHtml(h.name)} · ${escapeHtml(h.gameLabel)}"><span class="card-image">${h.image ? `<img src="${escapeHtml(h.image)}" loading="lazy" alt="" onerror="this.style.display='none'"/>` : ""}<span class="image-fallback">${escapeHtml(h.name.slice(0,2).toUpperCase())}</span><i class="pick-indicator">${h.id === leftId ? "1" : h.id === rightId ? "2" : "+"}</i></span><span class="card-name">${escapeHtml(h.name)}</span><span class="card-meta">${escapeHtml(h.gameLabel)} · ${escapeHtml(role)}</span></button>`;
  }).join("") || '<div class="no-results">No heroes found in this filter.</div>';
  grid.querySelectorAll<HTMLButtonElement>("[data-hero]").forEach(b => b.addEventListener("click", () => {
    if(rankedSession)return;
    const id = b.dataset.hero!;
    rankedChosenHeroId="";rankedOpponentId="";
    if ((activeSide === "left" && id === rightId) || (activeSide === "right" && id === leftId)) return;
    const pickingSide=activeSide;
    arenaStartingBuilds={...arenaStartingBuilds,[pickingSide]:[]};
    if (activeSide === "left") { leftId = id; setActiveSide("right"); }
    else { rightId = id; setActiveSide("left"); }
    arenaShopSide=activeSide;
    resetDuel(); renderGrid(); renderSelection();renderArenaShop();
  }));
}

function renderSelection() {
  const a = getHero(leftId), b = getHero(rightId);
  syncSelectedBattleArts([a,b].filter(Boolean));
  for (const [side, h] of [["left",a],["right",b]] as const) {
    const avatar = $(side + "-avatar");
    avatar.innerHTML = h?.image ? `<img src="${escapeHtml(h.image)}" alt="" onerror="this.remove()"/>` : `<span class="avatar-fallback">${escapeHtml((h?.name||"?").slice(0,2).toUpperCase())}</span>`;
    $(side + "-name").textContent = h?.name || "Select a hero";
    $(side + "-sub").textContent = h ? `${h.gameLabel} · ${h.title}` : "Awaiting champion";
  }
  $("hero-count").textContent = String(heroes.length).padStart(3,"0");
  renderCompare();
  drawArena();
  startArenaIdleAnimation();
}

function renderCompare() {
  const a = getHero(leftId), b = getHero(rightId);
  if (!a || !b) return;
  const rows: [string,keyof Hero["stats"],number][] = [["Health","health",1000],["Attack","attack",100],["Armor","armor",50],["Move speed","speed",500],["Attack range","range",700]];
  $("compare-grid").innerHTML = `<div class="compare-head"><span>STAT</span><b class="blue-text">${escapeHtml(a.name)}</b><b class="red-text">${escapeHtml(b.name)}</b></div>` + rows.map(([label,key,max]) => {
    const av = a.stats[key]??0, bv = b.stats[key]??0;
    return `<div class="compare-row"><span>${label}</span><div class="compare-value"><b class="blue-text">${av}</b><div class="mini-track"><i class="blue-fill" style="width:${Math.min(100,av/max*100)}%"></i></div></div><div class="compare-value"><b class="red-text">${bv}</b><div class="mini-track"><i class="red-fill" style="width:${Math.min(100,bv/max*100)}%"></i></div></div></div>`;
  }).join("") + '<p class="normalization-note">Cross-game stats are a prototype conversion, not an official balance model. The same normalized rules are applied to both fighters.</p>';
}

function rankedQueueKeys(){return["cross",...games.filter(game=>game.id!=="all"&&game.id!=="custom").map(game=>"discipline:"+game.id)];}
function renderRankedResult(){
  const card=$("ranked-result-card");
  if(!lastRankedResult){card.hidden=true;card.innerHTML="";return;}
  const result=lastRankedResult;
  card.hidden=false;card.className="ranked-result-card "+(result.won?"won":"lost");
  card.innerHTML=`<div class="ranked-result-kicker">${result.won?"RANKED VICTORY":"RANKED DEFEAT"} <span>· ${escapeHtml(queueLabel(result.queueKey))}</span></div><div class="ranked-result-main"><div><strong>${result.won?"YOU WON":"YOU LOST"}</strong><small>VS ${escapeHtml(result.opponentName)}</small></div><div class="ranked-result-mmr"><b>${result.delta>=0?"+":""}${result.delta}</b><small>MMR</small></div></div><div class="ranked-result-footer"><span>${rankTier(result.rating,queueGame(result.queueKey))} · ${result.rating} TOTAL</span><button id="ranked-new-match" class="btn-start">⌕ NEW RANKED MATCH</button></div>`;
  $("ranked-new-match").addEventListener("click",()=>void findRankedGame());
}
function renderLeaderboard(){
  const keys=rankedQueueKeys();
  if(!keys.includes(leaderboardQueueKey))leaderboardQueueKey="cross";
  const activeKey=leaderboardQueueKey,played=rankProfile.played[activeKey]||0;
  const entries=played>0?[{id:rankPlayerId,name:rankDisplayName,rating:queueRating(activeKey),wins:rankProfile.wins[activeKey]||0,losses:rankProfile.losses[activeKey]||0,played}]:[];
  entries.sort((a,b)=>b.rating-a.rating||b.wins-a.wins||a.name.localeCompare(b.name));
  const shown=entries.slice(0,leaderboardLimit);
  const rows=shown.map((entry,index)=>`<div class="leaderboard-entry"><span class="leaderboard-place">#${index+1}</span><div class="leaderboard-player"><b>${escapeHtml(entry.name)} <i>YOU</i></b><small>${entry.wins}W · ${entry.losses}L · ${entry.played} MATCHES</small></div><strong>${entry.rating}</strong></div>`).join("");
  $("rank-leaderboard").innerHTML=`<div class="leaderboard-heading"><div><span class="eyebrow">LOCAL LADDER</span><h2>LEADERBOARD</h2></div><small>THIS BROWSER</small></div><label class="leaderboard-name-field"><span>DISPLAY NAME</span><input id="rank-display-name" maxlength="18" value="${escapeHtml(rankDisplayName)}" autocomplete="nickname"/></label><div class="leaderboard-controls"><select id="leaderboard-queue">${keys.map(key=>`<option value="${escapeHtml(key)}" ${key===activeKey?"selected":""}>${escapeHtml(queueLabel(key))}</option>`).join("")}</select><div><button data-rank-limit="10" class="${leaderboardLimit===10?"selected":""}">TOP 10</button><button data-rank-limit="100" class="${leaderboardLimit===100?"selected":""}">TOP 100</button></div></div>${rows?`<div class="leaderboard-list">${rows}</div>`:`<div class="leaderboard-empty"><span>NO PLAYERS YET</span><b>SET THE FIRST RECORD</b><small>Finish a ranked match to enter this ladder.</small></div>`}<p class="leaderboard-note">Rating is calculated from completed matches; there is no editable MMR field. Local-only data is not a global or cheat-proof online ranking.</p>`;
  $("leaderboard-queue").addEventListener("change",event=>{leaderboardQueueKey=(event.target as HTMLSelectElement).value;leaderboardLimit=10;renderLeaderboard();});
  $("rank-display-name").addEventListener("change",event=>{
    rankDisplayName=(event.target as HTMLInputElement).value.replace(/[\u0000-\u001f]/g,"").trim().slice(0,18)||"PLAYER";
    try{localStorage.setItem(rankNameStorageKey,rankDisplayName);}catch{/* browser storage may be disabled */}
    renderLeaderboard();
  });
  $("rank-leaderboard").querySelectorAll<HTMLButtonElement>("[data-rank-limit]").forEach(button=>button.addEventListener("click",()=>{leaderboardLimit=Number(button.dataset.rankLimit)===100?100:10;renderLeaderboard();}));
}
function renderRanked() {
  const key=queueKey(),rating=queueRating(key),wins=rankProfile.wins[key]||0,losses=rankProfile.losses[key]||0,played=rankProfile.played[key]||0;
  const activeMatch=Boolean(rankedSession?.active&&!rankedSession.settled);
  $<HTMLButtonElement>("queue-cross").disabled=activeMatch;
  $<HTMLButtonElement>("queue-discipline").disabled=activeMatch;
  $<HTMLSelectElement>("ranked-discipline").disabled=activeMatch;
  const findButton=$<HTMLButtonElement>("find-ranked-game");
  if(activeMatch){findButton.disabled=true;findButton.textContent="MATCH IN PROGRESS";}
  else if(["searching","map","opponent"].includes(rankedPhase)){findButton.disabled=true;findButton.textContent=rankedPhase==="searching"?"SEARCHING…":rankedPhase==="map"?"ROLLING MAP…":"REVEALING OPPONENT…";}
  else{findButton.disabled=false;findButton.textContent=rankedPhase==="pick"||rankedChosenHeroId?"↻ FIND ANOTHER GAME":"⌕ FIND GAME";}
  $("queue-cross").classList.toggle("active",rankedQueue==="cross");
  $("queue-discipline").classList.toggle("active",rankedQueue==="discipline");
  $("discipline-row").classList.toggle("visible",rankedQueue==="discipline");
  ($("ranked-discipline") as HTMLSelectElement).value=rankedDiscipline;
  $("ranked-current").innerHTML=`<div class="rank-current-head"><span>${escapeHtml(queueLabel(key))} LADDER</span><b>${rating} MMR</b></div><div class="rank-emblem">${rankTier(rating,queueGame(key))}</div><div class="rank-progress"><i style="width:${Math.max(0,Math.min(100,(rating%200)/2))}%"></i></div><div class="rank-record"><span>${wins} WINS</span><span>${losses} LOSSES</span><span>${played} MATCHES</span></div>`;
  $("rank-boards").innerHTML=`<div class="rank-board-title">YOUR LADDERS</div>`+rankedQueueKeys().map(itemKey=>`<div class="rank-board-row ${itemKey===key?"current":""}"><span>${escapeHtml(queueLabel(itemKey))}</span><b>${queueRating(itemKey)}</b><small>${rankTier(queueRating(itemKey),queueGame(itemKey))}</small></div>`).join("");
  renderRankedResult();renderLeaderboard();
  renderRankedHeroGrid();
  renderRankedPreview();renderRankedShop();
  if(activeMatch)renderRankedMapStage("MATCH IN PROGRESS","Finish this ranked game to update your rating.");
  else if(lastRankedResult)renderRankedMapStage("MATCH COMPLETE","Queue again for a new ranked result.");
  else if(!rankedChosenHeroId&&rankedPhase==="idle")renderRankedMapStage("MAP SELECTION","Find a match to roll the arena.");
}

function renderRankedHeroGrid() {
  const q=(($("ranked-search") as HTMLInputElement)?.value||"").toLowerCase();
  const pool=heroes.filter(hero=>(rankedQueue==="cross"||hero.game===rankedDiscipline)&&(`${hero.name} ${hero.title} ${hero.gameLabel} ${hero.roles.join(" ")}`).toLowerCase().includes(q));
  $("ranked-hero-count").textContent=pool.length+" HEROES";
  $("ranked-hero-grid").hidden=rankedPhase!=="pick";
  $("ranked-hero-grid").innerHTML=pool.map(hero=>`<button class="ranked-hero-card ${rankedChosenHeroId===hero.id?"selected":""}" data-ranked-hero="${escapeHtml(hero.id)}"><span class="ranked-card-art asset-frame">${assetImageMarkup(hero.image,hero.name)}${assetFallbackMarkup(hero.name,hero.image)}<i>${escapeHtml(hero.gameLabel)}</i></span><b>${escapeHtml(hero.name)}</b><small>${escapeHtml(hero.roles.slice(0,2).join(" · ")||hero.title)}</small></button>`).join("")||`<div class="no-results">No heroes in this queue.</div>`;
  $("ranked-hero-grid").querySelectorAll<HTMLButtonElement>("[data-ranked-hero]").forEach(button=>button.addEventListener("click",()=>pickRankedHero(button.dataset.rankedHero!)));
}

function renderRankedMapStage(title:string,detail:string,rolling=false){
  const map=ARENA_MAPS.find(item=>item.id===rankedMapId)||DEFAULT_ARENA_MAP;
  $("ranked-map-stage").classList.toggle("rolling",rolling);
  if(rolling){
    const labels=[...ARENA_MAPS,...ARENA_MAPS,...ARENA_MAPS].map(item=>"<div class='map-reel-card'><i class='map-thumb "+item.biome+"'></i><b>"+escapeHtml(item.name)+"</b></div>").join("");
    $("ranked-map-stage").innerHTML="<span>"+escapeHtml(title)+"</span><div class='map-reel-window'><div class='map-reel-track'>"+labels+"</div></div><small>"+escapeHtml(detail)+"</small>";
  }else $("ranked-map-stage").innerHTML="<span>"+escapeHtml(title)+"</span><div class='map-stage-result'><i class='map-thumb "+map.biome+"'></i><b>"+escapeHtml(map.name)+"</b></div><small>"+escapeHtml(map.subtitle)+" · "+map.size.toUpperCase()+" ARENA</small>";
}
async function findRankedGame(){
  if(rankedSession?.active&&!rankedSession.settled)return;
  if(["searching","map","opponent"].includes(rankedPhase))return;
  const token=++rankedDraftToken;
  lastRankedResult=null;renderRankedResult();
  rankedChosenHeroId="";rankedOpponentId="";rankedStartingBuild=[];rankedShopSearch="";rankedSession=null;rankedPhase="searching";
  $("find-ranked-game").setAttribute("disabled","true");$("find-ranked-game").textContent="SEARCHING…";
  $<HTMLButtonElement>("ranked-fight").disabled=true;
  $("ranked-hero-grid").hidden=true;$("ranked-match-preview").innerHTML="";
  renderRankedMapStage("SEARCHING FOR MATCH","Finding a suitable opponent…");
  await wait(1250);
  if(token!==rankedDraftToken)return;
  rankedMapId=pickRandom(ARENA_MAPS)?.id||DEFAULT_ARENA_MAP.id;
  rankedPhase="map";renderRankedMapStage("ROLLING MAP","Arena selection",true);
  const track=$("ranked-map-stage").querySelector<HTMLElement>(".map-reel-track");
  if(track){const target=ARENA_MAPS.findIndex(map=>map.id===rankedMapId);track.style.transform="translateY(-"+((ARENA_MAPS.length+target)*46)+"px)";}
  await wait(1550);
  if(token!==rankedDraftToken)return;
  rankedPhase="pick";selectedMapId=rankedMapId;
  renderRankedMapStage("MAP LOCKED","Choose your fighter");
  $("find-ranked-game").removeAttribute("disabled");$("find-ranked-game").textContent="↻ FIND ANOTHER GAME";
  renderRankedHeroGrid();renderRankedPreview();
}
function pickRankedHero(heroId:string) {
  if(rankedSession?.active&&!rankedSession.settled)return;
  if(rankedPhase!=="pick")return;
  const player=heroes.find(hero=>hero.id===heroId);
  if(!player)return;
  const pool=heroes.filter(hero=>hero.id!==heroId&&(rankedQueue==="cross"||hero.game===rankedDiscipline));
  if(!pool.length)return;
  rankedChosenHeroId=player.id;rankedOpponentId="";rankedStartingBuild=[];rankedShopSearch="";
  leftId=player.id;activeSide="left";rankedPhase="opponent";
  renderRankedHeroGrid();renderRankedPreview();
  void (async()=>{
    const preview=$("ranked-match-preview");
    preview.classList.add("opponent-rolling");
    const token=rankedDraftToken,start=Date.now();let index=0;
    while(Date.now()-start<1250){
      if(token!==rankedDraftToken)return;
      const candidate=pool[index++%pool.length];
      preview.innerHTML="<span>OPPONENT PICK</span><div class='opponent-reel-card'>"+(candidate.image?"<img src='"+escapeHtml(candidate.image)+"' alt=''/>":"<i class='opponent-reel-fallback'>"+escapeHtml(candidate.name.slice(0,2).toUpperCase())+"</i>")+"<b>"+escapeHtml(candidate.name)+"</b><small>"+escapeHtml(candidate.gameLabel)+"</small></div>";
      await wait(95);
    }
    if(token!==rankedDraftToken)return;
    const opponent=pickRandom(pool)!;
    rankedOpponentId=opponent.id;rightId=opponent.id;activeSide="left";rankedPhase="idle";
    const key=queueKey(),current=queueRating(key),opponentRating=Math.max(key==="discipline:smite2"?0:100,Math.min(10000,current+Math.round(Math.random()*200-100)));
    resetDuel();rankedSession={queueKey:key,opponentRating,settled:false,active:false};$<HTMLButtonElement>("reset-btn").disabled=true;
    renderGrid();renderSelection();renderRanked();
    $("ranked-match-preview").classList.remove("opponent-rolling");
    $("ranked-fight").removeAttribute("disabled");
  })();
}
function renderRankedPreview() {
  const player=heroes.find(hero=>hero.id===rankedChosenHeroId),opponent=heroes.find(hero=>hero.id===rankedOpponentId);
  if(rankedSession?.active&&!rankedSession.settled){
    $("ranked-match-preview").innerHTML="<span>RANKED MATCH IN PROGRESS</span><b>Finish this game in the arena to submit your result.</b>";
    $("ranked-fight").setAttribute("disabled","true");return;
  }
  if(!player||!opponent||rankedSession?.settled){
    $("ranked-match-preview").innerHTML=rankedSession?.settled
      ? "<span>MATCH COMPLETE</span><b>Start a new ranked match to draft another opponent.</b>"
      : rankedPhase==="opponent"
        ? "<span>OPPONENT PICK</span><div class='opponent-reel-card'><b>?</b><small>Rolling opponent…</small></div>"
        : "<span>OPPONENT PICK</span><b>Find a game, then choose your hero.</b>";
    $("ranked-fight").setAttribute("disabled","true");return;
  }
  $("ranked-match-preview").innerHTML="<div class='ranked-preview-player blue'><span class='ranked-preview-art asset-frame'>"+assetImageMarkup(player.image,player.name)+assetFallbackMarkup(player.name,player.image)+"</span><b>"+escapeHtml(player.name)+"</b><span>"+escapeHtml(player.gameLabel)+"</span></div><strong>VS</strong><div class='ranked-preview-player red'><small>RANDOM OPPONENT</small><span class='ranked-preview-art asset-frame'>"+assetImageMarkup(opponent.image,opponent.name)+assetFallbackMarkup(opponent.name,opponent.image)+"</span><b>"+escapeHtml(opponent.name)+"</b><span>"+escapeHtml(opponent.gameLabel)+"</span></div>";
  $("ranked-fight").removeAttribute("disabled");
}

function settleRankedMatch() {
  if(!rankedSession||rankedSession.settled||!duel?.finished||!duel.winner)return;
  rankedSession.settled=true;
  const key=rankedSession.queueKey,before=queueRating(key),expected=1/(1+Math.pow(10,(rankedSession.opponentRating-before)/400));
  const won=duel.winner.side==="left",delta=Math.round(32*((won?1:0)-expected)),after=Math.max(key==="discipline:smite2"?0:100,Math.min(10000,before+delta));
  rankProfile.ratings[key]=after;rankProfile.played[key]=(rankProfile.played[key]||0)+1;
  if(won)rankProfile.wins[key]=(rankProfile.wins[key]||0)+1;else rankProfile.losses[key]=(rankProfile.losses[key]||0)+1;
  lastRankedResult={won,delta,rating:after,queueKey:key,opponentName:getHero(rankedOpponentId)?.name||"Rival"};
  saveRankProfile();
  $("battle-status").textContent=`RANKED ${won?"VICTORY":"DEFEAT"} · ${delta>=0?"+":""}${delta} MMR`;
  renderRanked();
}

function renderItemFilters() {
  const options=[{id:"all",label:"All"} ,...games.filter(game=>game.id!=="all").map(game=>({id:game.id,label:game.label}))];
  $("item-filters").innerHTML=options.map(option=>`<button class="database-filter ${itemGameFilter===option.id?"selected":""}" data-item-game="${option.id}">${escapeHtml(option.label)}</button>`).join("");
  $("item-filters").querySelectorAll<HTMLButtonElement>("[data-item-game]").forEach(button=>button.addEventListener("click",()=>{itemGameFilter=button.dataset.itemGame as GameId|"all";itemVisibleLimit=ITEM_PAGE_SIZE;renderItemFilters();renderItemDatabase();}));
}

function renderItemDatabase() {
  if(!gameItemsLoaded){$("item-total").textContent="LOADING ITEM CATALOG";$("item-grid").innerHTML=`<div class="no-results">Loading equipment from the local data snapshot…</div>`;return;}
  const filtered=gameItems.filter(item=>(itemGameFilter==="all"||item.game===itemGameFilter)&&(`${item.name} ${item.nativeName||""} ${item.description||""} ${(item.stats||[]).join(" ")} ${(item.tags||[]).join(" ")}`).toLowerCase().includes(itemQuery.toLowerCase()));
  if(!selectedItemId||!filtered.some(item=>item.id===selectedItemId))selectedItemId=filtered[0]?.id||"";
  $("item-total").textContent=gameItems.length+" ITEMS · "+filtered.length+" SHOWN BY FILTER";
  const visible=filtered.slice(0,itemVisibleLimit);
  const cards=visible.map(item=>`<button class="database-card ${selectedItemId===item.id?"selected":""}" data-item-id="${escapeHtml(item.id)}"><span class="database-card-icon asset-frame">${assetImageMarkup(item.icon,item.name)}${assetFallbackMarkup(item.name,item.icon)}</span><span class="database-card-copy"><b>${escapeHtml(item.name)}</b><small>${escapeHtml(item.game)} · ${escapeHtml(item.category||item.kind)}</small></span><i>${item.cost?numberFormat(item.cost):item.kind.toUpperCase()}</i></button>`).join("");
  const more=filtered.length>visible.length?`<button class="database-load-more" data-load-items>LOAD NEXT ${ITEM_PAGE_SIZE} · ${filtered.length-visible.length} REMAINING</button>`:"";
  $("item-grid").innerHTML=cards+more||`<div class="no-results">No items match this search.</div>`;
  $("item-grid").querySelectorAll<HTMLButtonElement>("[data-item-id]").forEach(button=>button.addEventListener("click",()=>{selectedItemId=button.dataset.itemId!;renderItemDatabase();renderItemDetail();}));
  $("item-grid").querySelector<HTMLButtonElement>("[data-load-items]")?.addEventListener("click",()=>{itemVisibleLimit+=ITEM_PAGE_SIZE;renderItemDatabase();});
  renderItemDetail();
}

function renderItemDetail() {
  const item=gameItems.find(entry=>entry.id===selectedItemId);
  if(!item){$("item-detail").innerHTML=`<div class="detail-empty">Select an item to inspect its stats.</div>`;return;}
  const stats=item.stats?.length?item.stats:(item.description?[item.description]:[]);
  $("item-detail").innerHTML=`<div class="detail-art item-detail-art asset-frame">${assetImageMarkup(item.icon,item.name)}${assetFallbackMarkup(item.name,item.icon)}</div><span class="eyebrow">${escapeHtml(item.game)} · ${escapeHtml(item.category||item.kind)}</span><h2>${escapeHtml(item.name)}</h2>${item.nativeName?`<small class="native-name">${escapeHtml(item.nativeName)}</small>`:""}<div class="detail-cost">${item.cost?numberFormat(item.cost)+" GOLD":"NO SHOP PRICE"}</div><h3>STATS & EFFECTS</h3><div class="detail-stat-list">${stats.map(stat=>`<div>${escapeHtml(stat)}</div>`).join("")||`<div>No stat lines in the source feed.</div>`}</div><p>${escapeHtml(item.description||"No additional description supplied.")}</p><small class="detail-source">SOURCE · ${escapeHtml(item.source||"Unknown")}</small>`;
}

function shopBudget(items:GameItem[]):number|null{
  const costs=items.map(item=>Number(item.cost)||0).filter(cost=>cost>0).sort((a,b)=>a-b);
  return costs.length?Math.round(costs[Math.floor(costs.length/2)]*2.5):null;
}
function renderPurchaseShop(host:HTMLElement,hero:Hero,selected:GameItem[],search:string,canEdit:boolean,onBuy:(item:GameItem)=>void,onRemove:(id:string)=>void,onSearch:(value:string)=>void,scopeLabel:string){
  const products=gameItems.filter(item=>item.game===hero.game&&item.kind==="item").sort((a,b)=>(Number(a.cost)||0)-(Number(b.cost)||0)||a.name.localeCompare(b.name));
  const budget=shopBudget(products),spent=selected.reduce((total,item)=>total+Math.max(0,Number(item.cost)||0),0),remaining=budget===null?null:Math.max(0,budget-spent);
  const available=products.filter(item=>!selected.some(owned=>owned.id===item.id));
  const selectedMarkup=selected.length?selected.map(item=>`<div class="shop-selected-item"><span class="shop-item-art asset-frame">${assetImageMarkup(item.icon,item.name)}${assetFallbackMarkup(item.name,item.icon)}</span><span class="shop-item-copy"><b>${escapeHtml(item.name)}</b><small>${item.cost?numberFormat(item.cost)+" CREDITS":"PRICE N/A"}</small></span><button type="button" data-shop-remove="${escapeHtml(item.id)}" aria-label="Remove ${escapeHtml(item.name)}" ${canEdit?"":"disabled"}>×</button></div>`).join(""):`<div class="shop-empty-build">No items purchased yet. Your build is optional.</div>`;
  const cards=available.map(item=>{
    const cost=Math.max(0,Number(item.cost)||0),overBudget=remaining!==null&&cost>remaining;
    const text=[item.name,item.category,item.description,...(item.stats||[]),...(item.tags||[])].join(" ").toLowerCase();
    return `<article class="shop-item-card" data-shop-search="${escapeHtml(text)}"><span class="shop-item-art asset-frame">${assetImageMarkup(item.icon,item.name)}${assetFallbackMarkup(item.name,item.icon)}</span><span class="shop-item-copy"><b>${escapeHtml(item.name)}</b><small>${escapeHtml(item.category||item.kind)} · ${item.cost?numberFormat(item.cost)+" CREDITS":"PRICE N/A"}</small><small class="shop-item-description">${escapeHtml((item.stats||[]).slice(0,2).join(" · ")||item.description||"No stat summary supplied.")}</small></span><button type="button" data-shop-buy="${escapeHtml(item.id)}" ${canEdit&&selected.length<PREMATCH_ITEM_LIMIT&&!overBudget?"":"disabled"}>${overBudget?"OVER BUDGET":"BUY"}</button></article>`;
  }).join("");
  host.innerHTML=`<div class="shop-heading"><div><span class="eyebrow">PRE-MATCH SHOP · ${escapeHtml(scopeLabel)} · ${escapeHtml(hero.gameLabel)}</span><h3>BUILD YOUR LOADOUT</h3><small>${escapeHtml(hero.name)} · choose up to ${PREMATCH_ITEM_LIMIT} starting items. Purchases add normalized combat stats.</small></div><div class="shop-wallet"><b>${remaining===null?PREMATCH_ITEM_LIMIT-selected.length:numberFormat(remaining)}</b><small>${remaining===null?"PICKS LEFT":"CREDITS LEFT"}</small></div></div><div class="shop-build"><div class="shop-build-label"><span>STARTING BUILD</span><b>${selected.length} / ${PREMATCH_ITEM_LIMIT}</b></div><div class="shop-selected-list">${selectedMarkup}</div></div>${products.length?`<div class="shop-catalog-head"><b>AVAILABLE EQUIPMENT</b><span>${products.length} ITEMS · ${budget===null?"PRICE DATA UNAVAILABLE":"SCALED STARTING BUDGET"}</span></div><label class="shop-search"><span>⌕</span><input data-shop-search-input placeholder="Search ${escapeHtml(hero.gameLabel)} items…" value="${escapeHtml(search)}" autocomplete="off"/><kbd>/</kbd></label><div class="shop-catalog">${cards}<div class="shop-no-results" hidden>No matching items.</div></div>`:`<div class="shop-no-items">No purchasable items are listed for ${escapeHtml(hero.gameLabel)} in this data snapshot. You can still enter the match.</div>`}`;
  const searchInput=host.querySelector<HTMLInputElement>("[data-shop-search-input]");
  searchInput?.addEventListener("input",event=>{
    const value=(event.target as HTMLInputElement).value.toLowerCase().trim();onSearch((event.target as HTMLInputElement).value);
    let visible=0;
    host.querySelectorAll<HTMLElement>("[data-shop-search]").forEach(card=>{const match=(card.dataset.shopSearch||"").includes(value);card.hidden=!match;if(match)visible++;});
    const noResults=host.querySelector<HTMLElement>(".shop-no-results");if(noResults)noResults.hidden=visible>0;
  });
  host.querySelectorAll<HTMLButtonElement>("[data-shop-buy]").forEach(button=>button.addEventListener("click",()=>{const item=products.find(product=>product.id===button.dataset.shopBuy);if(item)onBuy(item);}));
  host.querySelectorAll<HTMLButtonElement>("[data-shop-remove]").forEach(button=>button.addEventListener("click",()=>onRemove(button.dataset.shopRemove!)));
}
function renderRankedShop(){
  const host=$("ranked-shop");
  const hero=heroes.find(entry=>entry.id===rankedChosenHeroId);
  const visible=Boolean(hero&&rankedOpponentId&&rankedPhase==="idle"&&!rankedSession?.active&&!rankedSession?.settled&&!lastRankedResult);
  host.hidden=!visible;if(!visible||!hero)return;
  if(!gameItemsLoaded){host.innerHTML=`<div class="shop-loading">Loading the item catalog…</div>`;void ensureGameItems();return;}
  renderPurchaseShop(host,hero,rankedStartingBuild,rankedShopSearch,true,item=>{
    if(rankedStartingBuild.length>=PREMATCH_ITEM_LIMIT||rankedStartingBuild.some(owned=>owned.id===item.id))return;
    const products=gameItems.filter(entry=>entry.game===hero.game&&entry.kind==="item"),budget=shopBudget(products),spent=rankedStartingBuild.reduce((sum,entry)=>sum+Math.max(0,Number(entry.cost)||0),0);
    if(budget!==null&&spent+Math.max(0,Number(item.cost)||0)>budget)return;
    rankedStartingBuild=[...rankedStartingBuild,item];renderRankedShop();
  },id=>{rankedStartingBuild=rankedStartingBuild.filter(item=>item.id!==id);renderRankedShop();},value=>{rankedShopSearch=value;},"PLAYER");
}
function renderArenaShop(){
  const host=$("arena-shop");
  const visible=activeView==="arena"&&!rankedSession?.active;
  host.hidden=!visible;if(!visible)return;
  if(!gameItemsLoaded){host.innerHTML=`<div class="shop-loading">Loading the item catalog…</div>`;void ensureGameItems();return;}
  const side=arenaShopSide,hero=getHero(side==="left"?leftId:rightId),selected=arenaStartingBuilds[side],canEdit=!rankedSession&&!arenaMatchStarted&&!duel?.running;
  renderPurchaseShop(host,hero,selected,arenaShopSearch,canEdit,item=>{
    if(!canEdit||rankedSession||arenaMatchStarted||duel?.running||selected.length>=PREMATCH_ITEM_LIMIT||selected.some(owned=>owned.id===item.id))return;
    const products=gameItems.filter(entry=>entry.game===hero.game&&entry.kind==="item"),budget=shopBudget(products),spent=selected.reduce((sum,entry)=>sum+Math.max(0,Number(entry.cost)||0),0);
    if(budget!==null&&spent+Math.max(0,Number(item.cost)||0)>budget)return;
    arenaStartingBuilds={...arenaStartingBuilds,[side]:[...selected,item]};resetDuel();renderArenaShop();
  },id=>{
    if(!canEdit||rankedSession||arenaMatchStarted||duel?.running)return;
    arenaStartingBuilds={...arenaStartingBuilds,[side]:selected.filter(item=>item.id!==id)};resetDuel();renderArenaShop();
  },value=>{arenaShopSearch=value;},(side==="left"?"BLUE":"RED")+" SIDE");
}

function renderHeroDbFilters() {
  const options=[{id:"all",label:"All universes"},...games.filter(game=>game.id!=="all").map(game=>({id:game.id,label:game.label}))];
  $("hero-db-filters").innerHTML=options.map(option=>`<button class="database-filter ${databaseHeroFilter===option.id?"selected":""}" data-hero-game="${option.id}">${escapeHtml(option.label)}</button>`).join("");
  $("hero-db-filters").querySelectorAll<HTMLButtonElement>("[data-hero-game]").forEach(button=>button.addEventListener("click",()=>{databaseHeroFilter=button.dataset.heroGame as GameId|"all";renderHeroDbFilters();renderHeroDatabase();}));
}

function renderHeroDatabase() {
  const filtered=heroes.filter(hero=>(databaseHeroFilter==="all"||hero.game===databaseHeroFilter)&&(`${hero.name} ${hero.nativeName||""} ${hero.title} ${hero.gameLabel} ${hero.roles.join(" ")} ${hero.lore||""} ${hero.description||""}`).toLowerCase().includes(databaseHeroQuery.toLowerCase()));
  if(!filtered.some(hero=>hero.id===selectedDatabaseHeroId))selectedDatabaseHeroId=filtered[0]?.id||"";
  $("database-hero-total").textContent=heroes.length+" HEROES";
  $("hero-db-grid").innerHTML=filtered.map(hero=>`<button class="database-card hero-database-card ${selectedDatabaseHeroId===hero.id?"selected":""}" data-db-hero="${escapeHtml(hero.id)}"><span class="database-card-icon">${hero.image?`<img src="${escapeHtml(hero.image)}" alt="" loading="lazy"/>`:""}</span><span class="database-card-copy"><b>${escapeHtml(hero.name)}</b><small>${escapeHtml(hero.gameLabel)} · ${escapeHtml(hero.roles.slice(0,2).join(" / ")||hero.title)}</small></span><i>OPEN</i></button>`).join("")||`<div class="no-results">No heroes match this search.</div>`;
  $("hero-db-grid").querySelectorAll<HTMLButtonElement>("[data-db-hero]").forEach(button=>button.addEventListener("click",()=>{selectedDatabaseHeroId=button.dataset.dbHero!;renderHeroDatabase();renderHeroDetail();}));
  renderHeroDetail();
}

function renderHeroDetail() {
  const hero=heroes.find(entry=>entry.id===selectedDatabaseHeroId);
  if(!hero){$("hero-db-detail").innerHTML=`<div class="detail-empty">Select a hero to read their story and choose them.</div>`;return;}
  const art=hero.battleImage||hero.image,lore=hero.lore||hero.description||"No lore or biography is available from the current source.";
  const abilities=hero.abilityDetails||[];
  $("hero-db-detail").innerHTML=`<div class="hero-detail-art">${art?`<img src="${escapeHtml(art)}" alt=""/>`:""}</div><span class="eyebrow">${escapeHtml(hero.gameLabel)} · ${escapeHtml(hero.roles.join(" / "))}</span><h2>${escapeHtml(hero.name)}</h2><p class="hero-detail-title">${escapeHtml(hero.title)}</p><h3>LORE / BIO</h3><p class="hero-lore">${escapeHtml(lore)}</p>${hero.nativeLore?`<details class="native-lore"><summary>ORIGINAL SOURCE TEXT</summary><p>${escapeHtml(hero.nativeLore)}</p></details>`:""}${hero.loreSource?`<small class="detail-source">LORE · ${escapeHtml(hero.loreSource)}</small>`:""}<div class="hero-stat-grid">${Object.entries(hero.stats).map(([label,value])=>`<div><small>${escapeHtml(label)}</small><b>${numberFormat(value)}</b></div>`).join("")}</div><h3>ABILITIES</h3><div class="hero-ability-list">${abilities.map(ability=>`<div class="hero-ability-row">${abilityArtMarkup(ability,hero,"hero-ability-icon")}<span><b>${escapeHtml(ability.name)}</b><small>${escapeHtml(ability.kind)} · ${escapeHtml(ability.description||"")}</small></span></div>`).join("")||`<p>No verified ability data.</p>`}</div><small class="detail-source">DATA · ${escapeHtml(hero.source)}</small><div class="hero-detail-actions"><button id="hero-db-pick">PICK IN ARENA</button><button id="hero-db-ranked">USE IN RANKED</button></div>`;
  $("hero-db-pick").addEventListener("click",()=>pickHeroForArena(hero.id));
  $("hero-db-ranked").addEventListener("click",()=>{if(rankedSession?.active&&!rankedSession.settled)return;if(hero.game==="custom")rankedQueue="cross";else if(rankedQueue==="discipline")rankedDiscipline=hero.game;switchView("ranked");pickRankedHero(hero.id);});
}

function pickHeroForArena(heroId:string) {
  if(rankedSession?.active&&!rankedSession.settled)return;
  if(heroId===rightId&&activeSide==="left"){const temp=leftId;leftId=rightId;rightId=temp;activeSide="right";setActiveSide("right");}
  else if(heroId===leftId&&activeSide==="right"){const temp=leftId;leftId=rightId;rightId=temp;activeSide="left";setActiveSide("left");}
  else if(activeSide==="left"){leftId=heroId;activeSide="right";setActiveSide("right");}else{rightId=heroId;activeSide="left";setActiveSide("left");}
  rankedSession=null;rankedChosenHeroId="";rankedOpponentId="";arenaStartingBuilds={left:[],right:[]};arenaShopSide=activeSide;
  resetDuel();renderGrid();renderSelection();switchView("arena",true);
}

function resetDuel(forceRankedStart=false) {
  if(rankedSession?.settled||(rankedSession?.active&&!forceRankedStart))return;
  if(!rankedSession?.active)arenaMatchStarted=false;
  if (animation) cancelAnimationFrame(animation);
  stopArenaIdleAnimation();
  const isRanked=Boolean(rankedSession?.active),startingItems=isRanked?{left:rankedStartingBuild,right:recommendStartingItems(getHero(rightId),gameItems,PREMATCH_ITEM_LIMIT,shopBudget(gameItems.filter(item=>item.game===getHero(rightId).game&&item.kind==="item"))??Infinity)}:arenaStartingBuilds;
  duel = new Duel(getHero(leftId), getHero(rightId), gameItems, currentMap().obstacles, currentMapBounds(),currentMap().terrain||[],startingItems);
  $("arena-result").classList.remove("show");
  $("arena-clock").textContent = "00:00";
  $("battle-status").textContent = "READY TO FIGHT";
  $<HTMLButtonElement>("start-btn").disabled=false;$<HTMLButtonElement>("reset-btn").disabled=Boolean(rankedSession);
  $("start-btn").textContent = "▶ START DUEL";
  renderEvents(); updateHealth(); renderSkills(); renderBuilds(); renderDamageBreakdown(); drawArena();
}

function updateHealth() {
  if (!duel) return;
  for (const f of duel.fighters) {
    const side = f.side;
    $(side + "-hp").textContent = `${Math.ceil(f.hp)} / ${f.maxHp}`;
    $(side + "-hp-bar").style.width = `${Math.max(0,f.hp/f.maxHp*100)}%`;
  }
  $("arena-clock").textContent = ` ${String(Math.floor(duel.elapsed/60)).padStart(2,"0")}:${String(Math.floor(duel.elapsed%60)).padStart(2,"0")} `;
}

function renderDamageBreakdown(){
  if(!duel)return;
  $("damage-breakdown").innerHTML=`<div class="damage-breakdown-title">DAMAGE DEALT · BY TYPE</div><div class="damage-breakdown-grid">${duel.fighters.map(fighter=>{
    const values=fighter.damageDealt,total=values.physical+values.magical+values.pure;
    return `<div class="damage-stat-side ${fighter.side}"><div class="damage-stat-name"><b>${escapeHtml(fighter.hero.name)}</b><strong>${numberFormat(total)}</strong></div><div><span>PHYSICAL</span><b>${numberFormat(values.physical)}</b></div><div><span>MAGICAL</span><b>${numberFormat(values.magical)}</b></div><div><span>PURE</span><b>${numberFormat(values.pure)}</b></div></div>`;
  }).join("")}</div>`;
}

function renderSkills() {
  if (!duel) return;
  for (const fighter of duel.fighters) {
    const side = fighter.side;
    const active = (fighter.hero.abilityDetails || []).filter(a => a.kind === "active" || a.kind === "gadget" || a.kind === "hypercharge");
    const passives = (fighter.hero.abilityDetails || []).filter(a => a.kind === "passive" || a.kind === "star-power" || a.kind === "gear");
    const currentIndex = active.length ? (fighter.abilityIndex - 1 + active.length) % active.length : -1;
    $(side + "-skills").innerHTML = active.length ? active.slice(0, 4).map((ability, index) => {
      const cooldown = index === currentIndex && fighter.abilityCooldown > 0 ? Math.max(0, Math.min(100, fighter.abilityCooldown / Math.max(3, ability.cooldown || 7) * 100)) : 0;
      const casting = fighter.action === "cast" && fighter.actionTime > .15 && currentIndex === index;
      const icon = abilityArtMarkup(ability,fighter.hero,"skill-icon",["Q", "W", "E", "R"][index]);
      return `<div class="skill-chip ${casting ? "casting" : ""}" title="${escapeHtml(ability.description || ability.name)}">${icon}<span>${escapeHtml(ability.name)}</span><i style="--cooldown:${cooldown}%"></i></div>`;
    }).join("") : `<div class="no-skill-data">NO VERIFIED ACTIVE SKILL DATA</div>`;
    $(side + "-passives").innerHTML = passives.slice(0, 3).map(ability => `<span class="passive-chip" title="${escapeHtml(ability.description || ability.name)}">${abilityArtMarkup(ability,fighter.hero,"passive-icon")}<small>${escapeHtml(ability.kind === "star-power" ? "STAR" : ability.kind.toUpperCase())}: ${escapeHtml(ability.name)}</small></span>`).join("");
  }
}

function renderBuilds() {
  if (!duel) return;
  for (const fighter of duel.fighters) {
    const slots = fighter.purchasedItems.slice(-6);
    const purchased = slots.map(item => `<div class="item-slot" title="${escapeHtml(item.name)}">${item.icon?`<span class="item-slot-icon asset-frame">${assetImageMarkup(item.icon,item.name)}${assetFallbackMarkup(item.name,item.icon)}</span>`:`<b class="item-slot-letter">${escapeHtml(assetInitials(item.name))}</b>`}<span>${escapeHtml(item.name)}</span></div>`).join("");
    const cubeBuff = fighter.powerCubes ? `<div class="item-slot buff-slot" title="+400 max HP and +10% attack per Power Cube"><b>+${fighter.powerCubes}</b><span>POWER CUBE</span></div>` : "";
    const html = purchased + cubeBuff;
    const gadgetCount = (fighter.hero.abilityDetails || []).filter(a => a.kind === "gadget").length;
    $(fighter.side + "-build").innerHTML = html || (fighter.hero.game === "brawl-stars" && gadgetCount ? `<span class="loadout-empty">${gadgetCount} gadgets available · trigger in match</span>` : `<span class="loadout-empty">No purchases yet</span>`);
  }
}

function renderEvents() {
  if (!duel) return;
  $("battle-events").innerHTML = duel.events.map(e => `<div class="event ${e.side} ${e.kind}">${e.icon?`<span class="event-icon asset-frame">${assetImageMarkup(e.icon,e.text)}${assetFallbackMarkup(e.text,e.icon)}</span>`:""}<time>${String(Math.floor(e.time/60)).padStart(2,"0")}:${String(Math.floor(e.time%60)).padStart(2,"0")}</time><b>${e.kind === "critical" ? "CRIT" : e.kind === "block" ? "GUARD" : e.kind === "ability" ? "SKILL" : e.kind === "purchase" ? "BUY" : e.kind === "gadget" ? "GADGET" : e.kind === "passive" ? "PASSIVE" : e.kind === "buff" ? "PICKUP" : e.kind === "status" ? "STATUS" : e.kind === "system" ? "MATCH" : "HIT"}</b><span>${escapeHtml(e.text)}</span></div>`).join("");
}

function startDuel() {
  if(!gameItemsLoaded){
    if(!duelStartLoadPending){
      duelStartLoadPending=true;
      const startButton=$<HTMLButtonElement>("start-btn");startButton.disabled=true;startButton.textContent="LOADING ITEMS…";
      void ensureGameItems().then(()=>{
        duelStartLoadPending=false;startButton.disabled=false;
        if(activeView==="arena"&&(!rankedSession||rankedSession.active)){resetDuel();startDuel();}
        else startButton.textContent="▶ START DUEL";
      });
    }
    return;
  }
  if(rankedSession&&(!rankedSession.active||rankedSession.settled))return;
  if (!duel) resetDuel();
  if (duel!.finished) {if(rankedSession)return;resetDuel();}
  duel!.running = !duel!.running;
  if(duel!.running&&!rankedSession)arenaMatchStarted=true;
  $("start-btn").textContent = rankedSession?"Ⅱ "+(duel!.running?"PAUSE RANKED":"RESUME RANKED"):duel!.running ? "Ⅱ PAUSE DUEL" : "▶ RESUME DUEL";
  $("battle-status").textContent = duel!.running ? (rankedSession?"RANKED MATCH IN PROGRESS":"FIGHT IN PROGRESS") : "PAUSED";
  if (duel!.running) { lastFrame = performance.now(); animation = requestAnimationFrame(tick); }
  else { if (animation) cancelAnimationFrame(animation); startArenaIdleAnimation(); }
  renderArenaShop();
}

function tick(now: number) {
  if (!duel?.running) return;
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  duel.step(dt);
  updateHealth(); renderEvents(); renderSkills(); renderBuilds(); renderDamageBreakdown(); drawArena();
  if (duel.finished) {
    const rankedMatch=Boolean(rankedSession?.active&&!rankedSession.settled),won=duel.winner?.side==="left";
    $("battle-status").textContent = rankedMatch?`RANKED ${won?"VICTORY":"DEFEAT"}`:"DUEL COMPLETE";
    $("start-btn").textContent = rankedMatch?"RANKED MATCH COMPLETE":"↻ FIGHT AGAIN";
    if(rankedMatch){
      settleRankedMatch();
      const result=lastRankedResult;
      $("arena-result").innerHTML=`<span class="${won?"result-victory":"result-defeat"}">${won?"VICTORY":"DEFEAT"}</span><strong>${won?"YOU WON":"YOU LOST"}</strong><small>${result?`${result.delta>=0?"+":""}${result.delta} MMR · ${result.rating} TOTAL`:"RANKED MATCH COMPLETE"}</small>`;
      $<HTMLButtonElement>("start-btn").disabled=true;$<HTMLButtonElement>("reset-btn").disabled=true;
    }else{
      arenaMatchStarted=false;
      $("arena-result").innerHTML = `<span class="result-victory">VICTOR</span><strong>${escapeHtml(duel.winner?.hero.name || "—")}</strong><small>CLAIMED THE MID</small>`;
    }
    $("arena-result").classList.add("show");
    startArenaIdleAnimation();
    if(rankedMatch)switchView("ranked");else renderArenaShop();
    return;
  }
  animation = requestAnimationFrame(tick);
}

function polygon(points: [number,number][], fill: string, stroke?: string) {
  ctx.beginPath(); points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y)); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 3; ctx.stroke(); }
}
function laneY(x:number, depth:number) {
  const map=currentMap(),top=map.size==="compact"?338:map.size==="wide"?294:315,bottom=map.size==="compact"?610:map.size==="wide"?635:630;
  const edge=top-50*(1-Math.abs(x-.5)*2);
  return edge+(bottom-edge)*depth;
}
function hashText(value:string){let hash=2166136261;for(let i=0;i<value.length;i++){hash^=value.charCodeAt(i);hash=Math.imul(hash,16777619);}return hash>>>0;}
function drawFighter(f: Fighter, idx: number,isClone=false,cloneOpacity=.46) {
  const worldX=f.x*1000,floor=laneY(f.x,f.depth),blue=f.side==="left",facing=blue?1:-1,drawOpacity=isClone?Math.max(.04,cloneOpacity):1;
  const t=duel?.elapsed||0,walk=f.action==="walk"&&duel?.running;
  const walkPhase=t*11+(idx?Math.PI:0),bob=walk?Math.abs(Math.sin(walkPhase))*3:Math.sin(t*2.7+idx)*1.5;
  const progress=Math.max(0,Math.min(1,1-f.actionTime/(f.action==="cast"?.55:f.action==="attack"?.3:.4)));
  const swing=f.action==="attack"?Math.sin(progress*Math.PI):0;
  const recoil=f.action==="hit"?-facing*(4+Math.sin(progress*Math.PI*2)*2):0;
  const hash=hashText(f.hero.id),game=f.hero.game,roles=f.hero.roles.join(" ").toLowerCase();
  const isTank=/tank|durable|initiator/.test(roles),isMage=/mage|support|nuker/.test(roles),isAssassin=/assassin|escape/.test(roles),isRanged=f.hero.attackType==="ranged";
  const palettes:Record<string,string[]>={dota2:["#7861a8","#c5a5e8","#253047"],lol:["#4c8b9b","#b2d8d2","#273f59"],mlbb:["#9a654b","#e6bd84","#29374b"],hok:["#9b7950","#e7d19a","#283a4b"],"brawl-stars":["#bf8740","#f0ca73","#573b46"],custom:["#788a83","#c8d6ca","#293c44"]};
  const palette=palettes[game]||palettes.custom,armor=palette[hash%palette.length],trim=palette[(hash>>>4)%palette.length],dark=palette[2];
  const skin=["#d9aa81","#b87957","#edc59d","#926149"][(hash>>>8)%4],hair=["#211e26","#392a24","#c7b9a2","#7d4930","#d3c7ac"][(hash>>>12)%5];
  const px=game==="brawl-stars"?3.5:4;
  const p=(x:number,y:number,w:number,h:number,color:string)=>{ctx.fillStyle=color;ctx.fillRect(x*px,y*px,w*px,h*px);};
  ctx.save();ctx.translate(worldX+recoil,floor+bob);ctx.globalAlpha=drawOpacity;
  // Pixel contact shadow and side-colored ground marker.
  ctx.fillStyle="rgba(5,9,12,.52)";ctx.beginPath();ctx.ellipse(0,5,isTank?39:31,9,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle=blue?"rgba(96,190,239,.65)":"rgba(236,120,128,.65)";ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,7,33,8,0,0,Math.PI*2);ctx.stroke();
  const dotaFrame = f.hero.game === "dota2" ? drawDotaPixelFrame(f.hero) : null;
  const battleArt = dotaFrame ? null : getBattleArt(f.hero);
  if (dotaFrame) {
    // The Valve looping hero render is reduced to a 56×84 pixel buffer and enlarged without smoothing.
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(dotaFrame, -54, -160, 108, 160); ctx.restore();
  } else if (battleArt) {
    const ratio=battleArt.naturalWidth/Math.max(1,battleArt.naturalHeight);
    const maxHeight=game==="brawl-stars"?188:184, maxWidth=game==="mlbb"?148:142;
    let drawHeight=maxHeight,drawWidth=drawHeight*ratio;
    if(drawWidth>maxWidth){drawWidth=maxWidth;drawHeight=drawWidth/Math.max(.1,ratio);}
    ctx.save();
    ctx.translate(facing*swing*5,-swing*2);
    ctx.rotate(f.action==="attack"?facing*swing*.035:walk?Math.sin(walkPhase)*.012:0);
    ctx.scale(facing,1);
    ctx.imageSmoothingEnabled=true;
    ctx.globalAlpha=drawOpacity*(f.flash>0?.78:1);
    ctx.drawImage(battleArt,-drawWidth/2,-drawHeight-2,drawWidth,drawHeight);
    ctx.restore();
  } else {
    // Do not fabricate generic pixel fighters; render the source-backed hero artwork when it loads.
  }
  const statusColors:Record<string,string>={stun:"#ffe17b",freeze:"#8deaff",burn:"#ff7548",poison:"#8bd66d",shield:"#7ddcff",silence:"#c7a2ff",slow:"#b6a0e8",root:"#9cbd68",regen:"#82f0ad",vulnerable:"#ff9a9a"};
  if(!isClone)f.statuses.forEach((status,index)=>{
    const color=statusColors[status.id]||"#fff",angle=t*2+index*Math.PI*.72,rx=29+index*3,ry=-64+Math.sin(t*4+index)*5;
    ctx.save();ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=3;ctx.globalAlpha=.9;
    ctx.beginPath();ctx.arc(Math.cos(angle)*rx,ry+Math.sin(angle)*7,5,0,Math.PI*2);ctx.fill();
    ctx.font="bold 10px DM Mono,monospace";ctx.textAlign="center";ctx.lineWidth=3;ctx.strokeStyle="#10171d";ctx.strokeText(status.label+" "+status.remaining.toFixed(1)+"s",0,-188-index*13);ctx.fillStyle=color;ctx.fillText(status.label+" "+status.remaining.toFixed(1)+"s",0,-188-index*13);
    ctx.restore();
  });
  // Action frames: attack slash, casting particles, guard shield and hit flash.
  if(f.action==="attack"){ctx.save();ctx.translate(facing*24,-73);ctx.rotate(facing*(.3+swing*.7));ctx.strokeStyle="#fff0b6";ctx.lineWidth=5;ctx.globalAlpha=.9*swing;ctx.beginPath();ctx.arc(0,0,31,-1.2,.95);ctx.stroke();ctx.restore();}
  if(f.action==="cast"){ctx.fillStyle="#b6e8ff";ctx.globalAlpha=.75;for(let i=0;i<5;i++){const ang=t*7+i*Math.PI*2/5;ctx.fillRect(Math.cos(ang)*28,-58+Math.sin(ang)*32,4,4);}ctx.globalAlpha=1;}
  if(f.action==="block"){ctx.strokeStyle="#9defff";ctx.lineWidth=3;ctx.beginPath();ctx.arc(facing*24,-48,24,-1.2,1.2);ctx.stroke();}
  if(f.action==="victory"){ctx.strokeStyle="#f1d28c";ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,-61,42,0,Math.PI*2);ctx.stroke();}
  ctx.fillStyle=blue?"#9ddfff":"#ffb1b1";ctx.font="bold 13px DM Mono, monospace";ctx.textAlign="center";ctx.textBaseline="alphabetic";
  const label=f.hero.name.length>18?f.hero.name.slice(0,17)+"…":f.hero.name;const artOffset=(battleArt||dotaFrame)?50:0;if(!isClone)ctx.fillText(label,0,-144-artOffset);
  if(!isClone&&f.popupTime>0&&f.popupText){const age=1-f.popupTime/.88,color=f.popupKind==="critical"?"#ffe17b":f.popupKind==="block"?"#9defff":f.popupKind==="ability"?"#d9b8ff":"#f2eee2";ctx.save();ctx.globalAlpha=Math.min(1,f.popupTime/.2);ctx.fillStyle=color;ctx.strokeStyle="#091014";ctx.lineWidth=4;ctx.font=f.popupKind==="critical"?"900 19px Barlow Condensed, sans-serif":"800 16px Barlow Condensed, sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.strokeText(f.popupText,0,-166-artOffset-age*30);ctx.fillText(f.popupText,0,-166-artOffset-age*30);ctx.restore();}
  ctx.restore();
}
function drawArenaObstacle(obstacle: typeof ARENA_OBSTACLES[number]) {
  const center=(obstacle.x1+obstacle.x2)/2,left=obstacle.x1*1000,right=obstacle.x2*1000;
  const backY=laneY(center,obstacle.d1),frontY=laneY(center,obstacle.d2),width=right-left;
  const height=obstacle.kind==="pillar"?58:obstacle.kind==="rock"?36:43,depth=Math.max(14,frontY-backY),top=frontY-height;
  const map=currentMap();
  ctx.save();
  ctx.fillStyle="rgba(4,9,11,.42)";ctx.beginPath();ctx.ellipse((left+right)/2,frontY+5,width*.82,10,0,0,Math.PI*2);ctx.fill();
  if(obstacle.kind==="crate"){
    polygon([[left,top-depth],[right,top-depth],[right,top],[left,top]],"#9a805e","#3b3429");
    polygon([[left,top],[right,top],[right,frontY],[left,frontY]],"#71563e","#362c22");
    polygon([[right-5,top-depth],[right,top-depth],[right,frontY],[right-5,frontY]],"#493b2e");
    ctx.strokeStyle="rgba(36,27,19,.72)";ctx.lineWidth=3;
    for(let row=1;row<4;row++){const y=top+height*row/4;ctx.beginPath();ctx.moveTo(left+3,y);ctx.lineTo(right-4,y);ctx.stroke();}
    ctx.strokeStyle="rgba(226,190,130,.6)";ctx.lineWidth=2;ctx.strokeRect(left+6,top+5,width-12,height-10);
    ctx.beginPath();ctx.moveTo(left+8,top+8);ctx.lineTo(right-9,frontY-8);ctx.moveTo(right-9,top+8);ctx.lineTo(left+8,frontY-8);ctx.stroke();
  }else if(obstacle.kind==="pillar"){
    polygon([[left,top-depth],[right,top-depth],[right,top],[left,top]],"#9aa493","#39443c");
    polygon([[left,top],[right,top],[right,frontY],[left,frontY]],"#69776b","#344139");
    polygon([[right-7,top-depth],[right,top-depth],[right,frontY],[right-7,frontY]],"#44534a");
    ctx.fillStyle="#bac0a8";ctx.fillRect(left-4,top-5,width+8,8);ctx.fillStyle="#425148";ctx.fillRect(left-3,frontY-6,width+6,8);
    ctx.strokeStyle=map.accent+"88";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(left+width*.28,top+5);ctx.lineTo(left+width*.28,frontY-9);ctx.stroke();
  }else{
    const points:[[number,number],[number,number],[number,number],[number,number],[number,number],[number,number]]=[[left,frontY-7],[left+width*.1,top+height*.45],[left+width*.34,top+2],[left+width*.68,top+height*.14],[right,top+height*.66],[right-width*.13,frontY]];
    polygon(points,"#59665e","#2b3833");
    polygon([[left+width*.1,top+height*.45],[left+width*.34,top+2],[left+width*.68,top+height*.14],[left+width*.52,top+height*.53],[left+width*.26,top+height*.7]],"#89948a");
    polygon([[left+width*.52,top+height*.53],[right,top+height*.66],[right-width*.13,frontY],[left+width*.43,frontY-4]],"#3c4a43");
    ctx.strokeStyle="rgba(202,220,200,.32)";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(left+width*.18,top+height*.5);ctx.lineTo(left+width*.3,top+height*.31);ctx.lineTo(left+width*.4,top+height*.55);ctx.stroke();
  }
  ctx.restore();
}
function drawArenaTerrain(terrain:NonNullable<ReturnType<typeof currentMap>["terrain"]>){
  const elapsed=duel?.elapsed||0;
  for(const zone of terrain){
    const x=(zone.x1+zone.x2)/2*1000,left=zone.x1*1000,right=zone.x2*1000;
    const top=laneY((zone.x1+zone.x2)/2,zone.d1),bottom=laneY((zone.x1+zone.x2)/2,zone.d2);
    const palette=zone.kind==="quicksand"?{fill:"rgba(181,126,65,.46)",edge:"#f3c37e"}:zone.kind==="ice"?{fill:"rgba(123,222,245,.32)",edge:"#b7f4ff"}:{fill:"rgba(35,79,51,.72)",edge:"#9cce7d"};
    ctx.save();ctx.fillStyle=palette.fill;ctx.strokeStyle=palette.edge;ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(x,(top+bottom)/2,(right-left)*.55,Math.max(14,(bottom-top)*.68),0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=.72;ctx.stroke();ctx.globalAlpha=.55;
    for(let i=0;i<4;i++){
      const wave=(elapsed*18+i*23)%(Math.max(20,(right-left)*.75));
      ctx.beginPath();ctx.ellipse(x,top+(bottom-top)*(.27+i*.15),Math.max(5,wave),3,0,0,Math.PI*2);ctx.stroke();
    }
    ctx.globalAlpha=.85;ctx.fillStyle="#f3f1df";ctx.font="bold 9px DM Mono,monospace";ctx.textAlign="center";ctx.fillText(zone.label,x,(top+bottom)/2+4);
    ctx.restore();
  }
}
function drawCombatZones(){
  if(!duel)return;
  for(const zone of duel.zones){
    const x=zone.x*1000,y=laneY(zone.x,zone.depth),progress=1-zone.remaining/zone.duration,alpha=.22+.18*(.5+.5*Math.sin((duel.elapsed+zone.id)*5));
    const colors:Record<string,string>={fire:"#ff7548",ice:"#8deaff",poison:"#8bd66d",lightning:"#f5e58b",shield:"#7ddcff",arcane:"#c9a1ff",root:"#9cbd68",heal:"#82f0ad",impact:"#f6d69a",projectile:"#f4e3a1",explosion:"#ffb16e",wave:"#9be5e1",beam:"#d6b8ff",summon:"#c2f0d2",trap:"#e6c77e"};
    ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle=colors[zone.kind]||"#fff";ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=3;
    ctx.beginPath();ctx.ellipse(x,y-5,zone.radius*1000*(.88+progress*.12),zone.radius*125,0,0,Math.PI*2);ctx.fill();
    ctx.globalAlpha=Math.min(.9,alpha*2.6);ctx.beginPath();ctx.ellipse(x,y-5,zone.radius*1000*(.7+progress*.3),zone.radius*95,0,0,Math.PI*2);ctx.stroke();
    ctx.globalAlpha=.85;ctx.font="bold 8px DM Mono,monospace";ctx.textAlign="center";ctx.fillText(zone.label.slice(0,18).toUpperCase(),x,y+8);ctx.restore();
  }
}
function drawCombatVisuals(){
 if(!duel)return;
 for(const effect of duel.visualEffects){
  const x=effect.x*1000,y=laneY(effect.x,effect.depth)-24,progress=1-effect.remaining/effect.duration,alpha=Math.max(0,effect.remaining/effect.duration);
  ctx.save();ctx.globalAlpha=alpha;ctx.lineWidth=4;
  const colors:Record<string,string>={fire:"#ff7548",ice:"#8deaff",poison:"#8bd66d",lightning:"#f5e58b",shield:"#7ddcff",arcane:"#c9a1ff",root:"#9cbd68",heal:"#82f0ad",impact:"#f6d69a",projectile:"#f4e3a1",explosion:"#ffb16e",wave:"#9be5e1",beam:"#d6b8ff",summon:"#c2f0d2",trap:"#e6c77e"};
  ctx.strokeStyle=colors[effect.kind]||"#fff";ctx.fillStyle=ctx.strokeStyle;
  const radius=18+progress*34;
  if(effect.kind==="shield"){ctx.beginPath();ctx.ellipse(x,y-42,30+progress*5,54+progress*5,0,0,Math.PI*2);ctx.stroke();}
  else if(effect.kind==="ice"){ctx.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4;ctx.moveTo(x,y-35);ctx.lineTo(x+Math.cos(a)*radius,y-35+Math.sin(a)*radius);}ctx.stroke();}
  else if(effect.kind==="root"){for(let i=0;i<4;i++){ctx.beginPath();ctx.moveTo(x-20+i*12,y);ctx.quadraticCurveTo(x-32+i*12,y-35,x-18+i*12,y-48);ctx.stroke();}}
  else if(effect.kind==="fire"||effect.kind==="poison"||effect.kind==="heal"){for(let i=0;i<7;i++){const a=progress*5+i*Math.PI*2/7;ctx.beginPath();ctx.arc(x+Math.cos(a)*radius*.55,y-35+Math.sin(a)*radius,3+((i%3)*1.5),0,Math.PI*2);ctx.fill();}}
  else if(effect.kind==="projectile"){
   const startX=(effect.sourceX??effect.x)*1000,startY=laneY(effect.sourceX??effect.x,effect.sourceDepth??effect.depth)-76;
   const targetX=x,targetY=laneY(effect.x,effect.depth)-64,px=startX+(targetX-startX)*progress,py=startY+(targetY-startY)*progress;
   ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(startX,startY);ctx.lineTo(px,py);ctx.stroke();ctx.beginPath();ctx.arc(px,py,5+Math.sin(progress*Math.PI)*2,0,Math.PI*2);ctx.fill();
   ctx.globalAlpha=alpha*.35;ctx.beginPath();ctx.arc(px,py,12+progress*4,0,Math.PI*2);ctx.stroke();
  }
  else if(effect.kind==="explosion"){ctx.beginPath();ctx.arc(x,y-46,radius,0,Math.PI*2);ctx.stroke();for(let i=0;i<12;i++){const a=i*Math.PI/6;ctx.beginPath();ctx.moveTo(x+Math.cos(a)*radius*.55,y-46+Math.sin(a)*radius*.55);ctx.lineTo(x+Math.cos(a)*(radius+16),y-46+Math.sin(a)*(radius+16));ctx.stroke();}}
  else if(effect.kind==="wave"){ctx.beginPath();ctx.ellipse(x,y-15,radius*1.35,radius*.38,0,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.ellipse(x,y-15,radius*.72,radius*.22,0,0,Math.PI*2);ctx.stroke();}
  else if(effect.kind==="beam"){ctx.lineWidth=9;ctx.beginPath();ctx.moveTo(x,y-12);ctx.lineTo(x,y-126);ctx.stroke();ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-13,y-12);ctx.lineTo(x-13,y-126);ctx.moveTo(x+13,y-12);ctx.lineTo(x+13,y-126);ctx.stroke();}
  else if(effect.kind==="summon"){ctx.beginPath();ctx.arc(x,y-52,14+progress*5,0,Math.PI*2);ctx.stroke();ctx.fillRect(x-7,y-56,4,4);ctx.fillRect(x+4,y-56,4,4);}
  else if(effect.kind==="trap"){ctx.beginPath();ctx.ellipse(x,y+3,radius*1.1,radius*.28,0,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.moveTo(x-radius,y-3);ctx.lineTo(x+radius,y-3);ctx.stroke();}
  else {ctx.beginPath();ctx.arc(x,y-42,radius,0,Math.PI*2);ctx.stroke();}
  if(progress<.7){ctx.font="bold 11px DM Mono,monospace";ctx.textAlign="center";ctx.fillText(effect.label.slice(0,22),x,y-94-progress*12);}
  ctx.restore();
 }
}
function drawArena() {
  const w=1000,h=640,map=currentMap(),biome=map.biome;
  ctx.imageSmoothingEnabled=true;ctx.clearRect(0,0,w,h);
  const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,map.sky[0]);sky.addColorStop(.58,map.sky[1]);sky.addColorStop(1,map.sky[2]);ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  if(biome==="ice"){
    for(let i=0;i<9;i++){const x=i*145-45,peak=105+(i%3)*35;polygon([[x,270],[x+70,peak],[x+145,270]],i%2?"#789bad":"#587f96");polygon([[x+70,peak],[x+96,peak+47],[x+81,peak+36],[x+70,peak+54],[x+57,peak+35],[x+43,peak+48]],"#e2f5f5");}
    for(let i=0;i<18;i++){const x=i*61;polygon([[x,270],[x+26,172+(i%4)*13],[x+53,270]],"#214b5c");}
  }else if(biome==="volcano"){
    polygon([[0,278],[160,230],[285,90],[410,246],[545,278]],"#34272a");polygon([[490,278],[660,80],[815,258],[1000,278]],"#392427");
    ctx.fillStyle="#ff8a42";ctx.beginPath();ctx.ellipse(664,126,37,9,0,0,Math.PI*2);ctx.fill();ctx.fillStyle="#e65d34";ctx.fillRect(655,129,18,83);
    for(let i=0;i<12;i++){const x=i*91+20;ctx.fillStyle=i%2?"#3e2d2b":"#4d302a";ctx.beginPath();ctx.arc(x,255+(i%3)*7,24+(i%4)*5,Math.PI,0);ctx.fill();}
  }else if(biome==="desert"){
    for(let i=0;i<5;i++){ctx.fillStyle=i%2?"#9c674b":"#b77a4f";ctx.beginPath();ctx.ellipse(i*260-30,260-i%2*20,210,68,0,Math.PI,Math.PI*2);ctx.fill();}
    polygon([[110,270],[190,150],[270,270]],"#79513d");polygon([[640,270],[760,125],[880,270]],"#875b40");
    for(const x of [70,910]){ctx.fillStyle="#38634c";ctx.fillRect(x,204,13,70);ctx.fillRect(x-14,218,14,9);ctx.fillRect(x+12,231,14,9);}
  }else if(biome==="ocean"){
    for(let i=0;i<15;i++){const x=i*78;ctx.strokeStyle="rgba(129,239,222,.16)";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,70+i%4*32);ctx.bezierCurveTo(x+20,50,x+48,90,x+70,67);ctx.stroke();}
    for(const x of [90,910]){ctx.fillStyle="#285e67";ctx.fillRect(x-12,145,24,128);ctx.fillStyle="#65aaa0";ctx.fillRect(x-25,140,50,12);ctx.fillRect(x-19,164,38,7);}
    for(let i=0;i<8;i++){const x=i*140+20;ctx.fillStyle="#2b7774";ctx.beginPath();ctx.arc(x,260,32,Math.PI,0);ctx.fill();}
  }else if(biome==="night"){
    for(let i=0;i<24;i++){const x=i*44,width=25+(i%3)*7,height=75+(i*37%105);ctx.fillStyle=i%2?"#171f3b":"#20274a";ctx.fillRect(x,270-height,width,height);for(let y=285-height;y<260;y+=18){ctx.fillStyle=i%3?"#8b8cf0":"#4fc4ce";ctx.fillRect(x+6,y,4,6);ctx.fillRect(x+16,y,4,6);}}
    ctx.strokeStyle="rgba(145,137,255,.55)";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,240);ctx.lineTo(1000,240);ctx.stroke();
  }else{
    for(let i=0;i<30;i++){const x=i*38;ctx.fillStyle=i%2?"#1b302c":"#203a31";ctx.fillRect(x,175+(i%4)*8,30,95);ctx.fillStyle="#2e4a3b";ctx.fillRect(x+5,158+(i%3)*7,21,30);}
  }
  const top=map.size==="compact"?338:map.size==="wide"?294:315;
  polygon([[0,640],[0,top],[500,top-50],[1000,top],[1000,640]],map.ground,map.groundEdge);
  polygon([[0,640],[0,600],[500,558],[1000,600],[1000,640]],map.groundEdge);
  polygon([[0,top],[500,top-50],[1000,top],[1000,top+34],[500,top-12],[0,top+34]],"rgba(255,255,255,.16)");
  for(let row=0;row<7;row++)for(let col=0;col<13;col++){
    const x=col*85-20+row*7,y=340+row*43;
    ctx.strokeStyle=biome==="ocean"?"rgba(9,43,56,.3)":"rgba(20,30,34,.2)";ctx.lineWidth=1.5;ctx.strokeRect(x,y,82,40);
    if((row+col)%3===0){ctx.fillStyle="rgba(255,255,255,.07)";ctx.fillRect(x+5,y+5,30,4);}
  }
  if(map.terrain?.length)drawArenaTerrain(map.terrain);
  ctx.strokeStyle=map.accent+"66";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(500,top-2);ctx.lineTo(500,630);ctx.stroke();
  ctx.strokeStyle=map.accent+"99";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(500,468,94,34,0,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.ellipse(500,468,55,20,0,0,Math.PI*2);ctx.stroke();
  if(biome==="volcano"){ctx.strokeStyle="#ff7a3d";ctx.lineWidth=7;ctx.globalAlpha=.55;ctx.beginPath();ctx.moveTo(30,595);ctx.bezierCurveTo(180,560,150,620,320,590);ctx.moveTo(690,590);ctx.bezierCurveTo(810,560,850,620,970,582);ctx.stroke();ctx.globalAlpha=1;}
  if(biome==="ice"){ctx.strokeStyle="rgba(226,251,255,.65)";ctx.lineWidth=2;for(let i=0;i<12;i++){const x=i*91+20;ctx.beginPath();ctx.moveTo(x,390+i%4*39);ctx.lineTo(x+18,410+i%4*39);ctx.lineTo(x+9,424+i%4*39);ctx.stroke();}}
  if(biome==="desert"){for(let i=0;i<18;i++){const x=i*59;ctx.fillStyle="rgba(255,231,176,.25)";ctx.beginPath();ctx.ellipse(x,330+i%4*7,28,5,0,0,Math.PI*2);ctx.fill();}}
  if(biome==="ocean"){for(let i=0;i<22;i++){const x=i*47+12;ctx.fillStyle="rgba(139,246,225,.35)";ctx.beginPath();ctx.arc(x,330+i%5*7,2+i%3,0,Math.PI*2);ctx.fill();}}
  if(biome==="night"){ctx.strokeStyle="rgba(153,146,255,.5)";ctx.lineWidth=2;for(let i=0;i<12;i++){ctx.beginPath();ctx.moveTo(i*90,310);ctx.lineTo(i*90+40,295);ctx.stroke();}}
  drawCombatZones();
  const layers:{depth:number;draw:()=>void}[]=map.obstacles.map(obstacle=>({depth:(obstacle.d1+obstacle.d2)/2,draw:()=>drawArenaObstacle(obstacle)}));
  if(duel){
    duel.clones.forEach(clone=>{
      const source=duel!.fighters.find(fighter=>fighter.side===clone.side);if(!source)return;
      const ghost:Fighter={...source,x:clone.x,depth:clone.depth,action:"idle",actionTime:0,statuses:[],popupText:"",popupTime:0};
      const index=duel!.fighters.indexOf(source);
      layers.push({depth:clone.depth-.002,draw:()=>drawFighter(ghost,index,true,.46*clone.remaining/clone.duration)});
    });
    duel.fighters.forEach((fighter,index)=>layers.push({depth:fighter.depth,draw:()=>drawFighter(fighter,index)}));
  }
  layers.sort((a,b)=>a.depth-b.depth);for(const layer of layers)layer.draw();drawCombatVisuals();
  ctx.fillStyle="rgba(8,15,19,.78)";ctx.fillRect(370,18,260,42);ctx.strokeStyle=map.accent+"88";ctx.strokeRect(370,18,260,42);
  ctx.fillStyle="#f1e7d0";ctx.font="bold 14px monospace";ctx.textAlign="center";ctx.fillText(map.name.toUpperCase(),500,44);
}
function showSources() {
  if(!gameItemsLoaded){void ensureGameItems().then(showSources);return;}
  $("source-list").innerHTML = data.sources.map(s => `<div class="source-row"><div><b>${escapeHtml(s.label)}</b><small>${escapeHtml(s.status)}</small></div><span>${s.count} HEROES</span><a href="${escapeHtml(s.url)}" target="_blank" rel="noreferrer">↗</a></div>`).join("") + (itemData.sources || []).map(s => `<div class="source-row"><div><b>${escapeHtml(s.label)}</b><small>Match items and loadout data</small></div><span>${s.count} ITEMS</span><a href="${escapeHtml(s.url)}" target="_blank" rel="noreferrer">↗</a></div>`).join("") + `<div class="source-row planned"><div><b>Community JSON import</b><small>Local custom roster · works now</small></div><span>READY</span><span>＋</span></div>`;
  ($("sources-dialog") as HTMLDialogElement).showModal();
}

document.querySelectorAll<HTMLButtonElement>(".primary-tab").forEach(button=>button.addEventListener("click",()=>switchView(button.dataset.view as typeof activeView,true)));
$("queue-cross").addEventListener("click",()=>{if(rankedSession?.active&&!rankedSession.settled)return;rankedQueue="cross";rankedChosenHeroId="";rankedOpponentId="";rankedStartingBuild=[];rankedShopSearch="";rankedSession=null;lastRankedResult=null;rankedPhase="idle";rankedDraftToken++;$("find-ranked-game").removeAttribute("disabled");$("find-ranked-game").textContent="⌕ FIND GAME";$("ranked-hero-grid").hidden=true;renderRanked();});
$("queue-discipline").addEventListener("click",()=>{if(rankedSession?.active&&!rankedSession.settled)return;rankedQueue="discipline";rankedChosenHeroId="";rankedOpponentId="";rankedStartingBuild=[];rankedShopSearch="";rankedSession=null;lastRankedResult=null;rankedPhase="idle";rankedDraftToken++;$("find-ranked-game").removeAttribute("disabled");$("find-ranked-game").textContent="⌕ FIND GAME";$("ranked-hero-grid").hidden=true;renderRanked();});
$("ranked-discipline").addEventListener("change",event=>{if(rankedSession?.active&&!rankedSession.settled)return;rankedDiscipline=(event.target as HTMLSelectElement).value as GameId;rankedChosenHeroId="";rankedOpponentId="";rankedStartingBuild=[];rankedShopSearch="";rankedSession=null;lastRankedResult=null;rankedPhase="idle";rankedDraftToken++;$("find-ranked-game").removeAttribute("disabled");$("find-ranked-game").textContent="⌕ FIND GAME";$("ranked-hero-grid").hidden=true;renderRanked();});
$("ranked-search").addEventListener("input",()=>renderRankedHeroGrid());
$("find-ranked-game").addEventListener("click",()=>void findRankedGame());
$("ranked-fight").addEventListener("click",()=>void(async()=>{
  const session=rankedSession;
  if(!session||session.active||session.settled||!rankedChosenHeroId||!rankedOpponentId)return;
  $<HTMLButtonElement>("ranked-fight").disabled=true;
  await ensureGameItems();
  if(rankedSession!==session||session.active||session.settled)return;
  session.active=true;selectedMapId=rankedMapId;rankedPhase="idle";($("arena-map-select") as HTMLSelectElement).value=selectedMapId;
  switchView("arena");resetDuel(true);startDuel();
})());
$("item-search").addEventListener("input",event=>{itemQuery=(event.target as HTMLInputElement).value;itemVisibleLimit=ITEM_PAGE_SIZE;renderItemDatabase();});
$("database-hero-search").addEventListener("input",event=>{databaseHeroQuery=(event.target as HTMLInputElement).value;renderHeroDatabase();});
$("hero-search").addEventListener("input", e => { query = (e.target as HTMLInputElement).value; renderGrid(); });
document.querySelectorAll<HTMLButtonElement>(".side-tab").forEach(b => b.addEventListener("click", () => { setActiveSide(b.dataset.side as "left" | "right");arenaShopSide=activeSide;renderArenaShop(); }));
$("start-btn").addEventListener("click", startDuel);
$("reset-btn").addEventListener("click",()=>{if(!rankedSession){resetDuel();renderArenaShop();}});
$("sources-open").addEventListener("click", showSources);
$("dialog-close").addEventListener("click", () => ($("sources-dialog") as HTMLDialogElement).close());
$("hero-import").addEventListener("change", async e => {
  const file = (e.target as HTMLInputElement).files?.[0]; if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const incoming: Hero[] = Array.isArray(parsed) ? parsed : Array.isArray(parsed.heroes) ? parsed.heroes : [parsed];
    const valid = incoming.filter(h => h && typeof h.id==="string" && typeof h.name==="string" && h.stats && Number(h.stats.health)>0 && Number(h.stats.attack)>0);
    if (!valid.length) throw new Error("No valid heroes found. Expected a hero object or { heroes: [...] }.");
    for(const h of valid){h.game ??= "custom";h.gameLabel ??= "Custom";h.title ??= h.name;h.roles ??= ["Custom"];h.attackType ??= "melee";h.abilities ??= [];h.source ??= "User import";h.sourceUrl ??= "local JSON";h.stats.armor ??= 0;h.stats.speed ??= 300;h.stats.range ??= 150;h.stats.attackRate ??= 1.5;}
    for (const h of valid) { h.abilityDetails ??= []; }
    heroes = [...heroes.filter(h=>!valid.some(n=>n.id===h.id)),...valid];
    gameFilter = "all"; renderFilters(); renderGrid(); renderSelection();
    alert(`Imported ${valid.length} hero(es).`);
  } catch(err){alert(err instanceof Error ? err.message : "Could not read hero JSON.");}
  (e.target as HTMLInputElement).value = "";
});
window.addEventListener("keydown", e => {
  if (e.key === "/" && !["INPUT","TEXTAREA"].includes((e.target as HTMLElement).tagName)) {e.preventDefault();$("hero-search").focus();}
  if (e.code === "Space" && !["INPUT","TEXTAREA","BUTTON"].includes((e.target as HTMLElement).tagName)) {e.preventDefault();startDuel();}
  if (e.key.toLowerCase() === "r" && !rankedSession && !["INPUT","TEXTAREA"].includes((e.target as HTMLElement).tagName)) resetDuel();
});

if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load",()=>navigator.serviceWorker.register("/moba1v1/sw.js").catch(()=>undefined),{once:true});
}
$("arena-map-select").innerHTML=ARENA_MAPS.map(map=>`<option value="${map.id}">${map.name}</option>`).join("");
($("arena-map-select") as HTMLSelectElement).value=selectedMapId;
$("arena-map-select").addEventListener("change",event=>{if(rankedSession){($("arena-map-select") as HTMLSelectElement).value=rankedMapId;return;}selectedMapId=(event.target as HTMLSelectElement).value;resetDuel();});
renderFilters(); renderGrid(); renderSelection(); resetDuel(); drawArena(); renderItemFilters(); renderHeroDbFilters(); renderItemDatabase(); renderHeroDatabase(); renderRanked(); switchView("ranked");
$("data-updated").textContent = "DATA UPDATED · " + new Date(data.generatedAt).toLocaleDateString();
