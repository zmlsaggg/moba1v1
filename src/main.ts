import dataset from "../data/heroes.json";
import gameItemDataset from "../data/game-items.json";
import type { Hero, HeroDataset, GameItemDataset, GameId } from "./types";
import { ARENA_MAPS, DEFAULT_ARENA_MAP, ARENA_OBSTACLES, Duel, type Fighter } from "./engine";
import "./style.css";

const data = dataset as HeroDataset;
const itemData = gameItemDataset as GameItemDataset;
const gameItems = itemData.items || [];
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
let lastFrame = 0;
let animation = 0;
let activeView: "arena" | "ranked" | "items" | "heroes" = "ranked";
let selectedItemId = "";
let selectedDatabaseHeroId = heroes[0]?.id || "";
let itemQuery = "";
let itemGameFilter: GameId | "all" = "all";
let databaseHeroQuery = "";
let databaseHeroFilter: GameId | "all" = "all";
let rankedQueue: "cross" | "discipline" = "cross";
let rankedDiscipline: GameId = "dota2";
let rankedChosenHeroId = "";
let rankedOpponentId = "";
let rankedSession: { queueKey:string; opponentRating:number; settled:boolean } | null = null;
let rankedPhase:"idle"|"searching"|"map"|"pick"|"opponent"="idle";
let rankedDraftToken=0;
let selectedMapId=DEFAULT_ARENA_MAP.id;
let rankedMapId=DEFAULT_ARENA_MAP.id;
const rankStorageKey = "hero-versus-ranked-v1";
const rankIntegrityKey = rankStorageKey+":integrity";
interface RankedProfile { ratings: Record<string,number>; wins: Record<string,number>; losses: Record<string,number>; played: Record<string,number> }
let rankProfile: RankedProfile = loadRankProfile();
function loadRankProfile(): RankedProfile {
  const empty: RankedProfile = { ratings:{}, wins:{}, losses:{}, played:{} };
  try {
    const raw=localStorage.getItem(rankStorageKey);
    if(!raw)return empty;
    const checksum=localStorage.getItem(rankIntegrityKey);
    if(checksum&&checksum!==hashText("moba1v1:"+raw).toString(16)){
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
    smite2:[{name:"Clay",at:0},{name:"Amber",at:200},{name:"Bronze",at:800},{name:"Silver",at:1400},{name:"Gold",at:2000},{name:"Platinum",at:2600},{name:"Diamond",at:3200},{name:"Obsidian",at:3800},{name:"Master",at:4400},{name:"Demigod",at:5000},{name:"Deity",at:5500}],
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
function switchView(view: typeof activeView) {
  activeView=view;
  document.querySelectorAll<HTMLElement>(".tab-panel").forEach(panel=>panel.classList.toggle("active",panel.id==="tab-"+view));
  document.querySelectorAll<HTMLButtonElement>(".primary-tab").forEach(button=>button.classList.toggle("active",button.dataset.view===view));
  if(view==="arena") { renderSelection(); }
  if(view==="ranked") { renderRanked(); }
  if(view==="items") { renderItemDatabase(); }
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
        <div class="skill-hud"><div class="skill-side blue"><small>BLUE · REAL ABILITIES</small><div id="left-skills" class="skill-buttons"></div><div id="left-passives" class="passive-list"></div></div><div class="skill-side red"><small>RED · REAL ABILITIES</small><div id="right-skills" class="skill-buttons"></div><div id="right-passives" class="passive-list"></div></div></div><div class="loadout-hud"><div class="loadout-side blue"><small>BLUE · MATCH INVENTORY</small><div id="left-build" class="loadout-slots"></div></div><div class="loadout-side red"><small>RED · MATCH INVENTORY</small><div id="right-build" class="loadout-slots"></div></div></div><div class="battle-controls"><div class="control-hint"><span class="keycap">SPACE</span> START / PAUSE <span class="control-sep">·</span> <span class="keycap">R</span> RESET</div><div class="control-buttons"><button class="btn-reset" id="reset-btn">↺ RESET</button><button class="btn-start" id="start-btn">▶ START DUEL</button></div></div>
        <div class="battle-feed"><div class="feed-title"><span class="eyebrow">COMBAT LOG</span><span id="battle-status">READY TO FIGHT</span></div><div id="battle-events" class="event-list"><span class="empty-feed">The arena is quiet. Pick your fighters.</span></div></div>
      </section>
    </section>
    <section class="stat-section"><div class="section-head"><div><h2>THE NUMBERS</h2></div><span class="muted">CROSS-GAME COMBAT PROFILE</span></div><div class="compare-grid" id="compare-grid"></div></section>
    </section>
    <section id="tab-ranked" class="tab-panel">
      <div class="page-heading"><div><h1>RANKED <em>1V1</em></h1></div></div>
      <div class="ranked-layout">
        <section class="ranked-main">
          <div class="queue-switch"><button id="queue-cross" class="queue-card active"><span>01</span><b>CROSS-UNIVERSE</b><small>Any hero · any universe</small></button><button id="queue-discipline" class="queue-card"><span>02</span><b>DISCIPLINE LADDER</b><small>One game universe only</small></button></div>
          <div class="discipline-row" id="discipline-row"><label for="ranked-discipline">DISCIPLINE</label><select id="ranked-discipline"><option value="dota2">Dota 2</option><option value="lol">League of Legends</option><option value="mlbb">Mobile Legends: Bang Bang</option><option value="hok">Honor of Kings</option><option value="brawl-stars">Brawl Stars</option><option value="smite2">SMITE 2</option><option value="aov">Arena of Valor</option></select></div>
          <div class="ranked-matchmaking"><button id="find-ranked-game" class="btn-start find-ranked-game">⌕ FIND GAME</button><div id="ranked-map-stage" class="ranked-map-stage"><span>MAP SELECTION</span><b>Find a match to roll the arena.</b></div></div><div class="rank-hero-pick" id="ranked-hero-pick"><div class="section-head"><div><h2>CHOOSE YOUR HERO</h2></div><span class="count-pill" id="ranked-hero-count">— HEROES</span></div>
            <div class="search-wrap"><span>⌕</span><input id="ranked-search" placeholder="Search heroes..." autocomplete="off"/></div><div class="ranked-hero-grid" id="ranked-hero-grid"></div>
          </div>
          <div id="ranked-match-preview" class="ranked-match-preview"><span>OPPONENT PICK</span><b>Choose your hero to reveal the opponent.</b></div>
          <button id="ranked-fight" class="btn-start ranked-fight" disabled>▶ ENTER ARENA</button>
        </section>
        <aside class="ranked-sidebar"><div id="ranked-current" class="rank-current"></div><div class="rank-boards" id="rank-boards"></div></aside>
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
    const id = b.dataset.hero!;
    rankedSession=null;rankedChosenHeroId="";rankedOpponentId="";
    if ((activeSide === "left" && id === rightId) || (activeSide === "right" && id === leftId)) return;
    if (activeSide === "left") { leftId = id; setActiveSide("right"); }
    else { rightId = id; setActiveSide("left"); }
    resetDuel(); renderGrid(); renderSelection();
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
  const rows: [string,keyof Hero["stats"],number][] = [["Health","health",1000],["Attack","attack",100],["Armor","armor",50],["Movement","speed",500],["Attack range","range",700]];
  $("compare-grid").innerHTML = `<div class="compare-head"><span>STAT</span><b class="blue-text">${escapeHtml(a.name)}</b><b class="red-text">${escapeHtml(b.name)}</b></div>` + rows.map(([label,key,max]) => {
    const av = a.stats[key], bv = b.stats[key];
    return `<div class="compare-row"><span>${label}</span><div class="compare-value"><b class="blue-text">${av}</b><div class="mini-track"><i class="blue-fill" style="width:${Math.min(100,av/max*100)}%"></i></div></div><div class="compare-value"><b class="red-text">${bv}</b><div class="mini-track"><i class="red-fill" style="width:${Math.min(100,bv/max*100)}%"></i></div></div></div>`;
  }).join("") + '<p class="normalization-note">Cross-game stats are a prototype conversion, not an official balance model. The same normalized rules are applied to both fighters.</p>';
}

function renderRanked() {
  const key=queueKey(),rating=queueRating(key),wins=rankProfile.wins[key]||0,losses=rankProfile.losses[key]||0,played=rankProfile.played[key]||0;
  $("queue-cross").classList.toggle("active",rankedQueue==="cross");
  $("queue-discipline").classList.toggle("active",rankedQueue==="discipline");
  $("discipline-row").classList.toggle("visible",rankedQueue==="discipline");
  ($("ranked-discipline") as HTMLSelectElement).value=rankedDiscipline;
  $("ranked-current").innerHTML=`<div class="rank-current-head"><span>${escapeHtml(queueLabel(key))} LADDER</span><b>${rating} MMR</b></div><div class="rank-emblem">${rankTier(rating,queueGame(key))}</div><div class="rank-progress"><i style="width:${Math.max(0,Math.min(100,(rating%200)/2))}%"></i></div><div class="rank-record"><span>${wins} WINS</span><span>${losses} LOSSES</span><span>${played} MATCHES</span></div>`;
  const keys=["cross",...games.filter(g=>g.id!=="all"&&g.id!=="custom").map(g=>"discipline:"+g.id)];
  $("rank-boards").innerHTML=`<div class="rank-board-title">YOUR LADDERS</div>`+keys.map(itemKey=>`<div class="rank-board-row ${itemKey===key?"current":""}"><span>${escapeHtml(queueLabel(itemKey))}</span><b>${queueRating(itemKey)}</b><small>${rankTier(queueRating(itemKey),queueGame(itemKey))}</small></div>`).join("");
  renderRankedHeroGrid();
  renderRankedPreview();
}

function renderRankedHeroGrid() {
  const q=(($("ranked-search") as HTMLInputElement)?.value||"").toLowerCase();
  const pool=heroes.filter(hero=>(rankedQueue==="cross"||hero.game===rankedDiscipline)&&(`${hero.name} ${hero.title} ${hero.gameLabel} ${hero.roles.join(" ")}`).toLowerCase().includes(q));
  $("ranked-hero-count").textContent=pool.length+" HEROES";
  $("ranked-hero-grid").hidden=rankedPhase!=="pick";
  $("ranked-hero-grid").innerHTML=pool.map(hero=>`<button class="ranked-hero-card ${rankedChosenHeroId===hero.id?"selected":""}" data-ranked-hero="${escapeHtml(hero.id)}"><span class="ranked-card-art">${hero.image?`<img src="${escapeHtml(hero.image)}" alt="" loading="lazy"/>`:""}<i>${escapeHtml(hero.gameLabel)}</i></span><b>${escapeHtml(hero.name)}</b><small>${escapeHtml(hero.roles.slice(0,2).join(" · ")||hero.title)}</small></button>`).join("")||`<div class="no-results">No heroes in this queue.</div>`;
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
  if(["searching","map","opponent"].includes(rankedPhase))return;
  const token=++rankedDraftToken;
  rankedChosenHeroId="";rankedOpponentId="";rankedSession=null;rankedPhase="searching";
  $("find-ranked-game").setAttribute("disabled","true");$("find-ranked-game").textContent="SEARCHING…";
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
  if(rankedPhase!=="pick")return;
  const player=heroes.find(hero=>hero.id===heroId);
  if(!player)return;
  const pool=heroes.filter(hero=>hero.id!==heroId&&(rankedQueue==="cross"||hero.game===rankedDiscipline));
  if(!pool.length)return;
  rankedChosenHeroId=player.id;rankedOpponentId="";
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
    const opponent=pickRandom(pool)!;
    rankedOpponentId=opponent.id;rightId=opponent.id;activeSide="left";
    const key=queueKey(),current=queueRating(key),opponentRating=Math.max(key==="discipline:smite2"?0:100,Math.min(10000,current+Math.round(Math.random()*200-100)));
    resetDuel();rankedSession={queueKey:key,opponentRating,settled:false};
    renderGrid();renderSelection();renderRanked();
    $("ranked-match-preview").classList.remove("opponent-rolling");
    $("ranked-fight").removeAttribute("disabled");
  })();
}
function renderRankedPreview() {
  const player=heroes.find(hero=>hero.id===rankedChosenHeroId),opponent=heroes.find(hero=>hero.id===rankedOpponentId);
  if(!player||!opponent){
    $("ranked-match-preview").innerHTML=rankedPhase==="opponent"
      ? "<span>OPPONENT PICK</span><div class='opponent-reel-card'><b>?</b><small>Rolling opponent…</small></div>"
      : "<span>OPPONENT PICK</span><b>Find a game, then choose your hero.</b>";
    $("ranked-fight").setAttribute("disabled","true");return;
  }
  $("ranked-match-preview").innerHTML="<div class='ranked-preview-player blue'>"+(player.image?"<img src='"+escapeHtml(player.image)+"' alt=''/>":"")+"<b>"+escapeHtml(player.name)+"</b><span>"+escapeHtml(player.gameLabel)+"</span></div><strong>VS</strong><div class='ranked-preview-player red'><small>RANDOM OPPONENT</small>"+(opponent.image?"<img src='"+escapeHtml(opponent.image)+"' alt=''/>":"")+"<b>"+escapeHtml(opponent.name)+"</b><span>"+escapeHtml(opponent.gameLabel)+"</span></div>";
  $("ranked-fight").removeAttribute("disabled");
}

function settleRankedMatch() {
  if(!rankedSession||rankedSession.settled||!duel?.finished||!duel.winner)return;
  rankedSession.settled=true;
  const key=rankedSession.queueKey,before=queueRating(key),expected=1/(1+Math.pow(10,(rankedSession.opponentRating-before)/400));
  const won=duel.winner.side==="left",delta=Math.round(32*((won?1:0)-expected)),after=Math.max(key==="discipline:smite2"?0:100,Math.min(10000,before+delta));
  rankProfile.ratings[key]=after;rankProfile.played[key]=(rankProfile.played[key]||0)+1;
  if(won)rankProfile.wins[key]=(rankProfile.wins[key]||0)+1;else rankProfile.losses[key]=(rankProfile.losses[key]||0)+1;
  saveRankProfile();
  $("battle-status").textContent=`RANKED ${won?"VICTORY":"DEFEAT"} · ${delta>=0?"+":""}${delta} MMR`;
  $("arena-result").innerHTML+=`<small class="rank-result">${won?"+" : ""}${delta} MMR · ${rankTier(after,queueGame(key))} · ${after} TOTAL</small>`;
  renderRanked();
}

function renderItemFilters() {
  const options=[{id:"all",label:"All"} ,...games.filter(game=>game.id!=="all").map(game=>({id:game.id,label:game.label}))];
  $("item-filters").innerHTML=options.map(option=>`<button class="database-filter ${itemGameFilter===option.id?"selected":""}" data-item-game="${option.id}">${escapeHtml(option.label)}</button>`).join("");
  $("item-filters").querySelectorAll<HTMLButtonElement>("[data-item-game]").forEach(button=>button.addEventListener("click",()=>{itemGameFilter=button.dataset.itemGame as GameId|"all";renderItemFilters();renderItemDatabase();}));
}

function renderItemDatabase() {
  const filtered=gameItems.filter(item=>(itemGameFilter==="all"||item.game===itemGameFilter)&&(`${item.name} ${item.nativeName||""} ${item.description||""} ${(item.stats||[]).join(" ")} ${(item.tags||[]).join(" ")}`).toLowerCase().includes(itemQuery.toLowerCase()));
  if(!selectedItemId||!filtered.some(item=>item.id===selectedItemId))selectedItemId=filtered[0]?.id||"";
  $("item-total").textContent=gameItems.length+" ITEMS";
  $("item-grid").innerHTML=filtered.map(item=>`<button class="database-card ${selectedItemId===item.id?"selected":""}" data-item-id="${escapeHtml(item.id)}"><span class="database-card-icon">${item.icon?`<img src="${escapeHtml(item.icon)}" alt="" loading="lazy"/>`:`<b>${escapeHtml(item.name.slice(0,2).toUpperCase())}</b>`}</span><span class="database-card-copy"><b>${escapeHtml(item.name)}</b><small>${escapeHtml(item.game)} · ${escapeHtml(item.category||item.kind)}</small></span><i>${item.cost?numberFormat(item.cost):item.kind.toUpperCase()}</i></button>`).join("")||`<div class="no-results">No items match this search.</div>`;
  $("item-grid").querySelectorAll<HTMLButtonElement>("[data-item-id]").forEach(button=>button.addEventListener("click",()=>{selectedItemId=button.dataset.itemId!;renderItemDatabase();renderItemDetail();}));
  renderItemDetail();
}

function renderItemDetail() {
  const item=gameItems.find(entry=>entry.id===selectedItemId);
  if(!item){$("item-detail").innerHTML=`<div class="detail-empty">Select an item to inspect its stats.</div>`;return;}
  const stats=item.stats?.length?item.stats:(item.description?[item.description]:[]);
  $("item-detail").innerHTML=`<div class="detail-art item-detail-art">${item.icon?`<img src="${escapeHtml(item.icon)}" alt=""/>`:""}</div><span class="eyebrow">${escapeHtml(item.game)} · ${escapeHtml(item.category||item.kind)}</span><h2>${escapeHtml(item.name)}</h2>${item.nativeName?`<small class="native-name">${escapeHtml(item.nativeName)}</small>`:""}<div class="detail-cost">${item.cost?numberFormat(item.cost)+" GOLD":"NO SHOP PRICE"}</div><h3>STATS & EFFECTS</h3><div class="detail-stat-list">${stats.map(stat=>`<div>${escapeHtml(stat)}</div>`).join("")||`<div>No stat lines in the source feed.</div>`}</div><p>${escapeHtml(item.description||"No additional description supplied.")}</p><small class="detail-source">SOURCE · ${escapeHtml(item.source||"Unknown")}</small>`;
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
  $("hero-db-detail").innerHTML=`<div class="hero-detail-art">${art?`<img src="${escapeHtml(art)}" alt=""/>`:""}</div><span class="eyebrow">${escapeHtml(hero.gameLabel)} · ${escapeHtml(hero.roles.join(" / "))}</span><h2>${escapeHtml(hero.name)}</h2><p class="hero-detail-title">${escapeHtml(hero.title)}</p><h3>LORE / BIO</h3><p class="hero-lore">${escapeHtml(lore)}</p>${hero.nativeLore?`<details class="native-lore"><summary>ORIGINAL SOURCE TEXT</summary><p>${escapeHtml(hero.nativeLore)}</p></details>`:""}${hero.loreSource?`<small class="detail-source">LORE · ${escapeHtml(hero.loreSource)}</small>`:""}<div class="hero-stat-grid">${Object.entries(hero.stats).map(([label,value])=>`<div><small>${escapeHtml(label)}</small><b>${numberFormat(value)}</b></div>`).join("")}</div><h3>ABILITIES</h3><div class="hero-ability-list">${abilities.map(ability=>`<div class="hero-ability-row">${ability.icon?`<img src="${escapeHtml(ability.icon)}" alt=""/>`:""}<span><b>${escapeHtml(ability.name)}</b><small>${escapeHtml(ability.kind)} · ${escapeHtml(ability.description||"")}</small></span></div>`).join("")||`<p>No verified ability data.</p>`}</div><small class="detail-source">DATA · ${escapeHtml(hero.source)}</small><div class="hero-detail-actions"><button id="hero-db-pick">PICK IN ARENA</button><button id="hero-db-ranked">USE IN RANKED</button></div>`;
  $("hero-db-pick").addEventListener("click",()=>pickHeroForArena(hero.id));
  $("hero-db-ranked").addEventListener("click",()=>{if(hero.game==="custom")rankedQueue="cross";else if(rankedQueue==="discipline")rankedDiscipline=hero.game;switchView("ranked");pickRankedHero(hero.id);});
}

function pickHeroForArena(heroId:string) {
  if(heroId===rightId&&activeSide==="left"){const temp=leftId;leftId=rightId;rightId=temp;activeSide="right";setActiveSide("right");}
  else if(heroId===leftId&&activeSide==="right"){const temp=leftId;leftId=rightId;rightId=temp;activeSide="left";setActiveSide("left");}
  else if(activeSide==="left"){leftId=heroId;activeSide="right";setActiveSide("right");}else{rightId=heroId;activeSide="left";setActiveSide("left");}
  rankedSession=null;rankedChosenHeroId="";rankedOpponentId="";
  resetDuel();renderGrid();renderSelection();switchView("arena");
}

function resetDuel() {
  if (animation) cancelAnimationFrame(animation);
  stopArenaIdleAnimation();
  duel = new Duel(getHero(leftId), getHero(rightId), gameItems, currentMap().obstacles, currentMapBounds());
  $("arena-result").classList.remove("show");
  $("arena-clock").textContent = "00:00";
  $("battle-status").textContent = "READY TO FIGHT";
  $("start-btn").textContent = "▶ START DUEL";
  renderEvents(); updateHealth(); renderSkills(); renderBuilds(); drawArena();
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
      const icon = ability.icon ? `<img src="${escapeHtml(ability.icon)}" alt="" loading="lazy"/>` : `<b>${["Q", "W", "E", "R"][index]}</b>`;
      return `<div class="skill-chip ${casting ? "casting" : ""}" title="${escapeHtml(ability.description || ability.name)}">${icon}<span>${escapeHtml(ability.name)}</span><i style="--cooldown:${cooldown}%"></i></div>`;
    }).join("") : `<div class="no-skill-data">NO VERIFIED ACTIVE SKILL DATA</div>`;
    $(side + "-passives").innerHTML = passives.slice(0, 3).map(ability => `<span title="${escapeHtml(ability.description || ability.name)}">${escapeHtml(ability.kind === "star-power" ? "STAR" : ability.kind.toUpperCase())}: ${escapeHtml(ability.name)}</span>`).join("");
  }
}

function renderBuilds() {
  if (!duel) return;
  for (const fighter of duel.fighters) {
    const slots = fighter.purchasedItems.slice(-6);
    const purchased = slots.map(item => `<div class="item-slot" title="${escapeHtml(item.name)}">${item.icon ? `<img src="${escapeHtml(item.icon)}" alt="" loading="lazy"/>` : `<b>${escapeHtml(item.name.slice(0, 2).toUpperCase())}</b>`}<span>${escapeHtml(item.name)}</span></div>`).join("");
    const cubeBuff = fighter.powerCubes ? `<div class="item-slot buff-slot" title="+400 max HP and +10% attack per Power Cube"><b>+${fighter.powerCubes}</b><span>POWER CUBE</span></div>` : "";
    const html = purchased + cubeBuff;
    const gadgetCount = (fighter.hero.abilityDetails || []).filter(a => a.kind === "gadget").length;
    $(fighter.side + "-build").innerHTML = html || (fighter.hero.game === "brawl-stars" && gadgetCount ? `<span class="loadout-empty">${gadgetCount} gadgets available · trigger in match</span>` : `<span class="loadout-empty">No purchases yet</span>`);
  }
}

function renderEvents() {
  if (!duel) return;
  $("battle-events").innerHTML = duel.events.map(e => `<div class="event ${e.side} ${e.kind}">${e.icon ? `<img class="event-icon" src="${escapeHtml(e.icon)}" alt="" loading="lazy"/>` : ""}<time>${String(Math.floor(e.time/60)).padStart(2,"0")}:${String(Math.floor(e.time%60)).padStart(2,"0")}</time><b>${e.kind === "critical" ? "CRIT" : e.kind === "block" ? "GUARD" : e.kind === "ability" ? "SKILL" : e.kind === "purchase" ? "BUY" : e.kind === "gadget" ? "GADGET" : e.kind === "passive" ? "PASSIVE" : e.kind === "buff" ? "PICKUP" : e.kind === "status" ? "STATUS" : e.kind === "system" ? "MATCH" : "HIT"}</b><span>${escapeHtml(e.text)}</span></div>`).join("");
}

function startDuel() {
  if (!duel) resetDuel();
  if (duel!.finished) resetDuel();
  duel!.running = !duel!.running;
  $("start-btn").textContent = duel!.running ? "Ⅱ PAUSE DUEL" : "▶ RESUME DUEL";
  $("battle-status").textContent = duel!.running ? "FIGHT IN PROGRESS" : "PAUSED";
  if (duel!.running) { lastFrame = performance.now(); animation = requestAnimationFrame(tick); }
  else { if (animation) cancelAnimationFrame(animation); startArenaIdleAnimation(); }
}

function tick(now: number) {
  if (!duel?.running) return;
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  duel.step(dt);
  updateHealth(); renderEvents(); renderSkills(); renderBuilds(); drawArena();
  if (duel.finished) {
    $("battle-status").textContent = "DUEL COMPLETE";
    $("start-btn").textContent = "↻ FIGHT AGAIN";
    $("arena-result").innerHTML = `<span>VICTOR</span><strong>${escapeHtml(duel.winner?.hero.name || "—")}</strong><small>CLAIMED THE MID</small>`;
    $("arena-result").classList.add("show");
    settleRankedMatch();
    startArenaIdleAnimation();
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
function drawFighter(f: Fighter, idx: number) {
  const worldX=f.x*1000,floor=laneY(f.x,f.depth),blue=f.side==="left",facing=blue?1:-1;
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
  ctx.save();ctx.translate(worldX+recoil,floor+bob);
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
    ctx.globalAlpha=f.flash>0?.78:1;
    ctx.drawImage(battleArt,-drawWidth/2,-drawHeight-2,drawWidth,drawHeight);
    ctx.restore();
  } else {
    // Do not fabricate generic pixel fighters; render the source-backed hero artwork when it loads.
  }
  const statusColors:Record<string,string>={stun:"#ffe17b",freeze:"#8deaff",burn:"#ff7548",poison:"#8bd66d",shield:"#7ddcff",silence:"#c7a2ff",slow:"#b6a0e8",root:"#9cbd68",regen:"#82f0ad",vulnerable:"#ff9a9a"};
  f.statuses.forEach((status,index)=>{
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
  const label=f.hero.name.length>18?f.hero.name.slice(0,17)+"…":f.hero.name;const artOffset=(battleArt||dotaFrame)?50:0;ctx.fillText(label,0,-144-artOffset);
  if(f.popupTime>0&&f.popupText){const age=1-f.popupTime/.88,color=f.popupKind==="critical"?"#ffe17b":f.popupKind==="block"?"#9defff":f.popupKind==="ability"?"#d9b8ff":"#f2eee2";ctx.save();ctx.globalAlpha=Math.min(1,f.popupTime/.2);ctx.fillStyle=color;ctx.strokeStyle="#091014";ctx.lineWidth=4;ctx.font=f.popupKind==="critical"?"900 19px Barlow Condensed, sans-serif":"800 16px Barlow Condensed, sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.strokeText(f.popupText,0,-166-artOffset-age*30);ctx.fillText(f.popupText,0,-166-artOffset-age*30);ctx.restore();}
  ctx.restore();
}
function drawArenaObstacle(obstacle: typeof ARENA_OBSTACLES[number]) {
  const center=(obstacle.x1+obstacle.x2)/2, left=obstacle.x1*1000, right=obstacle.x2*1000;
  const backY=laneY(center,obstacle.d1), frontY=laneY(center,obstacle.d2);
  const width=right-left, height=obstacle.kind==="pillar"?52:obstacle.kind==="rock"?34:39;
  const depth=Math.max(12,frontY-backY);
  ctx.fillStyle="rgba(5,10,12,.34)";ctx.beginPath();ctx.ellipse((left+right)/2,frontY+5,width*.72,9,0,0,Math.PI*2);ctx.fill();
  const top=frontY-height;
  ctx.fillStyle=obstacle.kind==="rock"?"#4a5550":obstacle.kind==="pillar"?"#53635b":"#685b49";
  ctx.fillRect(left,top,width,height);
  polygon([[left,top-depth],[right,top-depth],[right,top],[left,top]],obstacle.kind==="rock"?"#718077":obstacle.kind==="pillar"?"#879184":"#a08a69","#26342f");
  polygon([[right-5,top],[right,top-depth],[right,frontY-depth],[right-5,frontY]],obstacle.kind==="rock"?"#313f3a":"#3f493f");
  ctx.strokeStyle="rgba(18,27,25,.55)";ctx.lineWidth=2;ctx.strokeRect(left+4,top+4,width-8,height-8);
  if(obstacle.kind==="crate"){ctx.strokeStyle="rgba(35,29,22,.55)";ctx.beginPath();ctx.moveTo(left+7,top+7);ctx.lineTo(right-7,frontY-7);ctx.moveTo(right-7,top+7);ctx.lineTo(left+7,frontY-7);ctx.stroke();}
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
  else if(effect.kind==="projectile"){const px=x+Math.sin(progress*Math.PI*2)*radius,py=y-58-progress*34;ctx.beginPath();ctx.moveTo(px-13,py+7);ctx.lineTo(px+9,py-7);ctx.lineTo(px+4,py+3);ctx.lineTo(px-13,py+7);ctx.fill();}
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
  ctx.strokeStyle=map.accent+"66";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(500,top-2);ctx.lineTo(500,630);ctx.stroke();
  ctx.strokeStyle=map.accent+"99";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(500,468,94,34,0,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.ellipse(500,468,55,20,0,0,Math.PI*2);ctx.stroke();
  if(biome==="volcano"){ctx.strokeStyle="#ff7a3d";ctx.lineWidth=7;ctx.globalAlpha=.55;ctx.beginPath();ctx.moveTo(30,595);ctx.bezierCurveTo(180,560,150,620,320,590);ctx.moveTo(690,590);ctx.bezierCurveTo(810,560,850,620,970,582);ctx.stroke();ctx.globalAlpha=1;}
  if(biome==="ice"){ctx.strokeStyle="rgba(226,251,255,.65)";ctx.lineWidth=2;for(let i=0;i<12;i++){const x=i*91+20;ctx.beginPath();ctx.moveTo(x,390+i%4*39);ctx.lineTo(x+18,410+i%4*39);ctx.lineTo(x+9,424+i%4*39);ctx.stroke();}}
  if(biome==="desert"){for(let i=0;i<18;i++){const x=i*59;ctx.fillStyle="rgba(255,231,176,.25)";ctx.beginPath();ctx.ellipse(x,330+i%4*7,28,5,0,0,Math.PI*2);ctx.fill();}}
  if(biome==="ocean"){for(let i=0;i<22;i++){const x=i*47+12;ctx.fillStyle="rgba(139,246,225,.35)";ctx.beginPath();ctx.arc(x,330+i%5*7,2+i%3,0,Math.PI*2);ctx.fill();}}
  if(biome==="night"){ctx.strokeStyle="rgba(153,146,255,.5)";ctx.lineWidth=2;for(let i=0;i<12;i++){ctx.beginPath();ctx.moveTo(i*90,310);ctx.lineTo(i*90+40,295);ctx.stroke();}}
  const layers:{depth:number;draw:()=>void}[]=map.obstacles.map(obstacle=>({depth:(obstacle.d1+obstacle.d2)/2,draw:()=>drawArenaObstacle(obstacle)}));
  if(duel)duel.fighters.forEach((fighter,index)=>layers.push({depth:fighter.depth,draw:()=>drawFighter(fighter,index)}));
  layers.sort((a,b)=>a.depth-b.depth);for(const layer of layers)layer.draw();drawCombatVisuals();
  ctx.fillStyle="rgba(8,15,19,.78)";ctx.fillRect(370,18,260,42);ctx.strokeStyle=map.accent+"88";ctx.strokeRect(370,18,260,42);
  ctx.fillStyle="#f1e7d0";ctx.font="bold 14px monospace";ctx.textAlign="center";ctx.fillText(map.name.toUpperCase(),500,44);
}
function showSources() {
  $("source-list").innerHTML = data.sources.map(s => `<div class="source-row"><div><b>${escapeHtml(s.label)}</b><small>${escapeHtml(s.status)}</small></div><span>${s.count} HEROES</span><a href="${escapeHtml(s.url)}" target="_blank" rel="noreferrer">↗</a></div>`).join("") + (itemData.sources || []).map(s => `<div class="source-row"><div><b>${escapeHtml(s.label)}</b><small>Match items and loadout data</small></div><span>${s.count} ITEMS</span><a href="${escapeHtml(s.url)}" target="_blank" rel="noreferrer">↗</a></div>`).join("") + `<div class="source-row planned"><div><b>Community JSON import</b><small>Local custom roster · works now</small></div><span>READY</span><span>＋</span></div>`;
  ($("sources-dialog") as HTMLDialogElement).showModal();
}

document.querySelectorAll<HTMLButtonElement>(".primary-tab").forEach(button=>button.addEventListener("click",()=>switchView(button.dataset.view as typeof activeView)));
$("queue-cross").addEventListener("click",()=>{rankedQueue="cross";rankedChosenHeroId="";rankedOpponentId="";rankedSession=null;rankedPhase="idle";rankedDraftToken++;$("find-ranked-game").removeAttribute("disabled");$("find-ranked-game").textContent="⌕ FIND GAME";$("ranked-hero-grid").hidden=true;renderRanked();});
$("queue-discipline").addEventListener("click",()=>{rankedQueue="discipline";rankedChosenHeroId="";rankedOpponentId="";rankedSession=null;rankedPhase="idle";$("ranked-hero-grid").hidden=true;renderRanked();});
$("ranked-discipline").addEventListener("change",event=>{rankedDiscipline=(event.target as HTMLSelectElement).value as GameId;rankedChosenHeroId="";rankedOpponentId="";rankedSession=null;rankedPhase="idle";$("ranked-hero-grid").hidden=true;renderRanked();});
$("ranked-search").addEventListener("input",()=>renderRankedHeroGrid());
$("find-ranked-game").addEventListener("click",()=>void findRankedGame());
$("ranked-fight").addEventListener("click",()=>{if(!rankedSession||!rankedChosenHeroId||!rankedOpponentId)return;selectedMapId=rankedMapId;rankedPhase="idle";($("arena-map-select") as HTMLSelectElement).value=selectedMapId;switchView("arena");resetDuel();startDuel();});
$("item-search").addEventListener("input",event=>{itemQuery=(event.target as HTMLInputElement).value;renderItemDatabase();});
$("database-hero-search").addEventListener("input",event=>{databaseHeroQuery=(event.target as HTMLInputElement).value;renderHeroDatabase();});
$("hero-search").addEventListener("input", e => { query = (e.target as HTMLInputElement).value; renderGrid(); });
document.querySelectorAll<HTMLButtonElement>(".side-tab").forEach(b => b.addEventListener("click", () => { setActiveSide(b.dataset.side as "left" | "right"); }));
$("start-btn").addEventListener("click", startDuel);
$("reset-btn").addEventListener("click", resetDuel);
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
  if (e.key.toLowerCase() === "r" && !["INPUT","TEXTAREA"].includes((e.target as HTMLElement).tagName)) resetDuel();
});

if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load",()=>navigator.serviceWorker.register("/moba1v1/sw.js").catch(()=>undefined),{once:true});
}
$("arena-map-select").innerHTML=ARENA_MAPS.map(map=>`<option value="${map.id}">${map.name}</option>`).join("");
($("arena-map-select") as HTMLSelectElement).value=selectedMapId;
$("arena-map-select").addEventListener("change",event=>{selectedMapId=(event.target as HTMLSelectElement).value;resetDuel();});
renderFilters(); renderGrid(); renderSelection(); resetDuel(); drawArena(); renderItemFilters(); renderHeroDbFilters(); renderItemDatabase(); renderHeroDatabase(); renderRanked(); switchView("ranked");
$("data-updated").textContent = "DATA UPDATED · " + new Date(data.generatedAt).toLocaleDateString();
