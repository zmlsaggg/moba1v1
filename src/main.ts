import dataset from "../data/heroes.json";
import type { Hero, HeroDataset, GameId } from "./types";
import { ARENA_OBSTACLES, Duel, type Fighter } from "./engine";
import "./style.css";

const data = dataset as HeroDataset;
const app = document.querySelector<HTMLDivElement>("#app")!;
const games: { id: GameId | "all"; label: string }[] = [
  { id: "all", label: "All universes" }, { id: "dota2", label: "Dota 2" }, { id: "lol", label: "League" },
  { id: "mlbb", label: "MLBB" }, { id: "hok", label: "Honor of Kings" }, { id: "brawl-stars", label: "Brawl Stars" }, { id: "custom", label: "Custom" }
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

const getHero = (id: string) => heroes.find(h => h.id === id) || heroes[0];
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]!));
const gameClass = (game: string) => game.toLowerCase().replace(/[^a-z0-9]+/g, "-");

app.innerHTML = `
  <header class="topbar"><a class="brand" href="#"><span class="brand-mark">HV</span><span>HERO<span class="brand-accent">VERSUS</span><small>CROSS-UNIVERSE DUEL SIMULATOR</small></span></a><div class="top-meta"><span class="live-dot"></span> LIVE ROSTER<button class="text-btn" id="sources-open">SOURCES & DATA ↗</button></div></header>
  <main>
    <section class="intro"><div><div class="eyebrow">CROSS-UNIVERSE FIGHTING LEAGUE</div><h1>CHOOSE.<br/><em>FIGHT. WIN.</em></h1><p>Two champions. One arena. One winner.</p></div><div class="intro-stat"><strong id="hero-count">—</strong><span>HEROES IN DATABASE</span><div class="stat-line"></div><strong>1v1</strong><span>NEUTRAL MID DUEL</span></div></section>
    <section class="draft-layout">
      <aside class="picker-panel"><div class="section-head"><div><span class="eyebrow">01 / THE DRAFT</span><h2>CHOOSE YOUR FIGHTERS</h2></div><span class="count-pill" id="visible-count">0 HEROES</span></div>
        <div class="side-tabs"><button class="side-tab active" data-side="left">BLUE SIDE <span>01</span></button><button class="side-tab" data-side="right">RED SIDE <span>02</span></button></div>
        <div class="search-wrap"><span>⌕</span><input id="hero-search" placeholder="Search heroes, roles, universe..." autocomplete="off"/><kbd>/</kbd></div>
        <div class="game-filters" id="game-filters"></div>
        <div class="hero-grid" id="hero-grid"></div>
        <div class="import-row"><label for="hero-import">＋ IMPORT HERO JSON</label><input id="hero-import" type="file" accept=".json,application/json" hidden/><span>Bring in another universe</span></div>
      </aside>
      <section class="arena-panel">
        <div class="arena-head"><div><span class="eyebrow">02 / THE SHOWDOWN</span><h2>THE MIDDLE LANE</h2></div><span class="arena-tag">ARENA // 01 <i></i></span></div>
        <div class="arena-wrap"><canvas id="arena" width="1000" height="560" aria-label="Pixel-art mid lane arena with two standing fighters"></canvas><div class="arena-overlay"><span>NEUTRAL TERRITORY</span><span id="arena-clock">00:00</span></div><div class="arena-result" id="arena-result"></div></div>
        <div class="versus-strip"><div class="versus-player blue"><div class="player-avatar" id="left-avatar"></div><div class="player-data"><small>BLUE SIDE · PLAYER 01</small><strong id="left-name">Select a hero</strong><span id="left-sub">Awaiting champion</span></div><div class="player-hp"><div class="hp-label"><span>HP</span><b id="left-hp">—</b></div><div class="hp-track"><i id="left-hp-bar"></i></div></div></div><div class="versus-symbol">VS</div><div class="versus-player red"><div class="player-avatar" id="right-avatar"></div><div class="player-data"><small>RED SIDE · PLAYER 02</small><strong id="right-name">Select a hero</strong><span id="right-sub">Awaiting champion</span></div><div class="player-hp"><div class="hp-label"><span>HP</span><b id="right-hp">—</b></div><div class="hp-track"><i id="right-hp-bar"></i></div></div></div></div>
        <div class="skill-hud"><div class="skill-side blue"><small>BLUE · BOT SKILLS</small><div id="left-skills" class="skill-buttons"></div></div><div class="skill-side red"><small>RED · BOT SKILLS</small><div id="right-skills" class="skill-buttons"></div></div></div><div class="battle-controls"><div class="control-hint"><span class="keycap">SPACE</span> START / PAUSE <span class="control-sep">·</span> <span class="keycap">R</span> RESET</div><div class="control-buttons"><button class="btn-reset" id="reset-btn">↺ RESET</button><button class="btn-start" id="start-btn">▶ START DUEL</button></div></div>
        <div class="battle-feed"><div class="feed-title"><span class="eyebrow">COMBAT LOG</span><span id="battle-status">READY TO FIGHT</span></div><div id="battle-events" class="event-list"><span class="empty-feed">The arena is quiet. Pick your fighters.</span></div></div>
      </section>
    </section>
    <section class="stat-section"><div class="section-head"><div><span class="eyebrow">03 / MATCHUP INTEL</span><h2>THE NUMBERS</h2></div><span class="muted">CROSS-GAME COMBAT PROFILE</span></div><div class="compare-grid" id="compare-grid"></div></section>
    <footer><span>HERO VERSUS <b>© 2026</b></span><span>FAN-MADE CROSSOVER EXPERIMENT · NOT AFFILIATED WITH GAME PUBLISHERS</span><span id="data-updated">DATA SNAPSHOT</span></footer>
  </main>
  <dialog id="sources-dialog"><div class="dialog-head"><div><span class="eyebrow">ROSTER PIPELINE</span><h2>DATA SOURCES</h2></div><button id="dialog-close">✕</button></div><div id="source-list"></div><p class="dialog-note">Rosters and portraits sync from the listed public sources. Character artwork and trademarks belong to their respective publishers.</p><a class="source-link" href="https://github.com/zmlsaggg/mobaherocomp" target="_blank" rel="noreferrer">VIEW SOURCE CODE ↗</a></dialog>
`;

const grid = document.querySelector<HTMLDivElement>("#hero-grid")!;
const canvas = document.querySelector<HTMLCanvasElement>("#arena")!;
const ctx = canvas.getContext("2d")!;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const portraitCache = new Map<string, HTMLImageElement>();
function getHeroPortrait(hero: Hero): HTMLImageElement | null {
  const source = hero.battleImage || hero.image;
  if (!source) return null;
  let image = portraitCache.get(source);
  if (!image) {
    const created = new Image();
    created.decoding = "async";
    created.onload = () => drawArena();
    created.onerror = () => {
      // If the high-resolution arena asset is missing, fall back to the known picker portrait.
      if (hero.image && hero.image !== source) {
        created.onerror = () => { portraitCache.delete(source); drawArena(); };
        created.src = hero.image;
      } else {
        portraitCache.delete(source);
        drawArena();
      }
    };
    created.src = source;
    portraitCache.set(source, created);
    image = created;
  }
  return image.complete && image.naturalWidth > 0 ? image : null;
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
    if ((activeSide === "left" && id === rightId) || (activeSide === "right" && id === leftId)) return;
    if (activeSide === "left") { leftId = id; setActiveSide("right"); }
    else { rightId = id; setActiveSide("left"); }
    resetDuel(); renderGrid(); renderSelection();
  }));
}

function renderSelection() {
  const a = getHero(leftId), b = getHero(rightId);
  for (const [side, h] of [["left",a],["right",b]] as const) {
    const avatar = $(side + "-avatar");
    avatar.innerHTML = h?.image ? `<img src="${escapeHtml(h.image)}" alt="" onerror="this.remove()"/>` : "";
    $(side + "-name").textContent = h?.name || "Select a hero";
    $(side + "-sub").textContent = h ? `${h.gameLabel} · ${h.title}` : "Awaiting champion";
  }
  $("hero-count").textContent = String(heroes.length).padStart(3,"0");
  renderCompare();
  drawArena();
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

function resetDuel() {
  if (animation) cancelAnimationFrame(animation);
  duel = new Duel(getHero(leftId), getHero(rightId));
  $("arena-result").classList.remove("show");
  $("arena-clock").textContent = "00:00";
  $("battle-status").textContent = "READY TO FIGHT";
  $("start-btn").textContent = "▶ START DUEL";
  renderEvents(); updateHealth(); renderSkills(); drawArena();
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
    const node = $(fighter.side + "-skills");
    const abilities = fighter.hero.abilities.filter(Boolean).slice(0, 4);
    const labels = abilities.length ? abilities : ["Signature ability"];
    node.innerHTML = labels.map((ability, index) => {
      const active = fighter.action === "cast" && fighter.actionTime > .2 && index === 0;
      const cooldown = Math.max(0, Math.min(100, (1 - fighter.abilityCooldown / 9) * 100));
      return `<div class="skill-chip ${active ? "casting" : ""}" title="${escapeHtml(ability)}"><b>${["Q", "W", "E", "R"][index]}</b><span>${escapeHtml(ability)}</span><i style="--cooldown:${cooldown}%"></i></div>`;
    }).join("");
  }
}
function renderEvents() {
  if (!duel) return;
  $("battle-events").innerHTML = duel.events.map(e => `<div class="event ${e.side} ${e.kind}"><time>${String(Math.floor(e.time/60)).padStart(2,"0")}:${String(Math.floor(e.time%60)).padStart(2,"0")}</time><b>${e.kind === "critical" ? "CRIT" : e.kind === "block" ? "GUARD" : e.kind === "ability" ? "SKILL" : e.kind === "system" ? "MATCH" : "HIT"}</b><span>${escapeHtml(e.text)}</span></div>`).join("");
}

function startDuel() {
  if (!duel) resetDuel();
  if (duel!.finished) resetDuel();
  duel!.running = !duel!.running;
  $("start-btn").textContent = duel!.running ? "Ⅱ PAUSE DUEL" : "▶ RESUME DUEL";
  $("battle-status").textContent = duel!.running ? "FIGHT IN PROGRESS" : "PAUSED";
  if (duel!.running) { lastFrame = performance.now(); animation = requestAnimationFrame(tick); }
  else if (animation) cancelAnimationFrame(animation);
}

function tick(now: number) {
  if (!duel?.running) return;
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  duel.step(dt);
  updateHealth(); renderEvents(); renderSkills(); drawArena();
  if (duel.finished) {
    $("battle-status").textContent = "DUEL COMPLETE";
    $("start-btn").textContent = "↻ FIGHT AGAIN";
    $("arena-result").innerHTML = `<span>VICTOR</span><strong>${escapeHtml(duel.winner?.hero.name || "—")}</strong><small>CLAIMED THE MID</small>`;
    $("arena-result").classList.add("show");
    return;
  }
  animation = requestAnimationFrame(tick);
}

function polygon(points: [number,number][], fill: string, stroke?: string) {
  ctx.beginPath(); points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y)); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 3; ctx.stroke(); }
}
function laneY(x:number, depth:number) {
  const edge = 315 - 50 * (1 - Math.abs(x - .5) * 2);
  return edge + (560 - edge) * depth;
}
function drawFighter(f: Fighter, idx: number) {
  const x = f.x * 1000;
  const floor = laneY(f.x, f.depth) + Math.sin(x / 130) * 2;
  const blue = f.side === "left";
  const accent = blue ? "#69c8ff" : "#ff8589";
  const facing = blue ? 1 : -1;
  const actionDuration = f.action === "attack" ? .28 : f.action === "cast" ? .55 : f.action === "block" ? .42 : f.action === "hit" ? .24 : .35;
  const progress = Math.max(0, Math.min(1, 1 - f.actionTime / actionDuration));
  const walk = f.action === "walk" && duel?.running;
  const bob = walk ? Math.sin((duel?.elapsed || 0) * 13 + idx) * 4 : Math.sin((duel?.elapsed || 0) * 3 + idx) * 1.8;
  const lunge = f.action === "attack" ? facing * Math.sin(progress * Math.PI) * 24 : f.action === "cast" ? facing * Math.sin(progress * Math.PI) * 13 : 0;
  const recoil = f.action === "hit" ? -facing * (5 + Math.sin(progress * Math.PI * 3) * 3) : 0;
  const tilt = f.action === "attack" ? facing * .12 * Math.sin(progress * Math.PI) : f.action === "hit" ? -facing * .09 : walk ? facing * .025 * Math.sin((duel?.elapsed || 0) * 13 + idx) : 0;
  const art = getHeroPortrait(f.hero);

  ctx.save();
  ctx.translate(x + lunge + recoil, floor + bob);
  ctx.rotate(tilt);
  ctx.fillStyle = "rgba(5,10,14,.48)";
  ctx.beginPath(); ctx.ellipse(0, 5, f.action === "cast" ? 48 : 40, 12, 0, 0, Math.PI * 2); ctx.fill();
  const aura = ctx.createRadialGradient(0, -72, 10, 0, -72, 94);
  aura.addColorStop(0, blue ? "rgba(67,174,235,.22)" : "rgba(235,92,110,.22)");
  aura.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = aura; ctx.beginPath(); ctx.ellipse(0, -75, 78, 94, 0, 0, Math.PI * 2); ctx.fill();
  if (f.action === "cast") {
    ctx.strokeStyle = accent; ctx.globalAlpha = .45 + Math.sin(progress * Math.PI) * .45; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, -77, 54 + progress * 12, 73 + progress * 9, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
  }
  const frameX = -78, frameY = -232, frameW = 156, frameH = 216;
  ctx.fillStyle = "rgba(9,17,22,.92)"; ctx.fillRect(frameX - 5, frameY - 5, frameW + 10, frameH + 10);
  ctx.strokeStyle = accent; ctx.lineWidth = 2; ctx.globalAlpha = .9; ctx.strokeRect(frameX - 5, frameY - 5, frameW + 10, frameH + 10); ctx.globalAlpha = 1;
  ctx.save(); ctx.beginPath(); ctx.rect(frameX, frameY, frameW, frameH); ctx.clip();
  const panel = ctx.createLinearGradient(0, frameY, 0, 0);
  panel.addColorStop(0, blue ? "#18384b" : "#4b252d"); panel.addColorStop(1, "#10191e");
  ctx.fillStyle = panel; ctx.fillRect(frameX, frameY, frameW, frameH);
  if (art) {
    const scale = Math.min((frameW - 8) / art.naturalWidth, (frameH - 8) / art.naturalHeight);
    const drawW = art.naturalWidth * scale, drawH = art.naturalHeight * scale;
    ctx.drawImage(art, -drawW / 2, frameY + (frameH - drawH) / 2, drawW, drawH);
  } else {
    ctx.fillStyle = accent; ctx.globalAlpha = .18; ctx.beginPath(); ctx.arc(0, frameY + 68, 42, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = "#f3eee1"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = "900 38px Barlow Condensed, sans-serif"; ctx.fillText(f.hero.name.slice(0, 2).toUpperCase(), 0, frameY + 72);
  }
  if (f.flash > 0) { ctx.fillStyle = "rgba(255,255,255," + Math.min(.58, f.flash * 2.2) + ")"; ctx.fillRect(frameX, frameY, frameW, frameH); }
  ctx.restore();
  if (f.action === "attack") {
    ctx.save(); ctx.translate(facing * 28, -86); ctx.strokeStyle = "#fff1bd"; ctx.lineWidth = 5; ctx.globalAlpha = Math.sin(progress * Math.PI) * .9;
    ctx.beginPath(); ctx.arc(0, 0, 52, facing > 0 ? -.95 : Math.PI - .95, facing > 0 ? .65 : Math.PI + .65); ctx.stroke(); ctx.restore();
  }
  if (f.action === "block") {
    ctx.fillStyle = "rgba(113,220,239,.16)"; ctx.strokeStyle = "#91e8f4"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(facing * 36, -145); ctx.lineTo(facing * 70, -125); ctx.lineTo(facing * 67, -54); ctx.lineTo(facing * 36, -31); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  if (f.action === "victory") {
    ctx.strokeStyle = "#f1d28c"; ctx.lineWidth = 3; ctx.globalAlpha = .8; ctx.beginPath(); ctx.ellipse(0, -88, 72, 86, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
  }
  ctx.fillStyle = accent; ctx.font = "bold 13px DM Mono, monospace"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  const label = f.hero.name.length > 18 ? f.hero.name.slice(0, 17) + "…" : f.hero.name;
  ctx.fillText(label, 0, -244);
  if(f.popupTime>0&&f.popupText){
    const age=1-f.popupTime/.88;
    const color=f.popupKind==="critical"?"#ffe17b":f.popupKind==="block"?"#9defff":f.popupKind==="ability"?"#d9b8ff":"#f2eee2";
    ctx.save();ctx.globalAlpha=Math.min(1,f.popupTime/.2);ctx.fillStyle=color;ctx.strokeStyle="#091014";ctx.lineWidth=4;
    ctx.font=f.popupKind==="critical"?"900 19px Barlow Condensed, sans-serif":"800 16px Barlow Condensed, sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
    const textY=frameY-8-age*34;ctx.strokeText(f.popupText,0,textY);ctx.fillText(f.popupText,0,textY);ctx.restore();
  }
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
function drawArena() {
  const w = 1000, h = 560;
  ctx.clearRect(0,0,w,h);
  const sky = ctx.createLinearGradient(0,0,0,h); sky.addColorStop(0,"#17242b"); sky.addColorStop(.55,"#283a38"); sky.addColorStop(1,"#172329"); ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  // Distant tree line and stone ruins.
  for(let i=0;i<30;i++){const x=i*38;ctx.fillStyle=i%2?"#1b302c":"#203a31";ctx.fillRect(x,175+(i%4)*8,30,95);ctx.fillStyle="#2e4a3b";ctx.fillRect(x+5,158+(i%3)*7,21,30);}
  ctx.fillStyle="#43534a";ctx.fillRect(0,248,w,22);ctx.fillStyle="#596456";ctx.fillRect(0,264,w,8);
  // Isometric lane: wide stone plane with a visible top surface and bevelled edges.
  polygon([[0,560],[0,315],[500,265],[1000,315],[1000,560]],"#6c7668","#a0a58a");
  polygon([[0,560],[0,520],[500,478],[1000,520],[1000,560]],"#4c5c51");
  polygon([[0,315],[500,265],[1000,315],[1000,350],[500,303],[0,350]],"#89917a");
  // Stone tiles.
  for(let row=0;row<5;row++)for(let col=0;col<13;col++){const x=col*85-20+row*7,y=340+row*43;ctx.strokeStyle="rgba(30,43,38,.22)";ctx.lineWidth=2;ctx.strokeRect(x,y,82,40);if((row+col)%3===0){ctx.fillStyle="rgba(205,197,158,.08)";ctx.fillRect(x+5,y+5,30,4);}}
  // Lane markings and rune circle.
  ctx.strokeStyle="rgba(210,205,163,.22)";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(500,310);ctx.lineTo(500,550);ctx.stroke();
  ctx.strokeStyle="rgba(103,201,187,.5)";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(500,416,72,26,0,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.ellipse(500,416,43,15,0,0,Math.PI*2);ctx.stroke();
  // Tower ruins at the ends.
  for(const x of [70,930]){ctx.fillStyle="#3d4945";ctx.fillRect(x-25,250,50,70);ctx.fillStyle="#8b927d";ctx.fillRect(x-34,245,68,14);ctx.fillStyle="#c1b88f";ctx.fillRect(x-11,222,22,25);ctx.fillStyle="#273631";ctx.fillRect(x-8,260,16,40);}
  // Grass and shrubs frame the playable strip.
  for(let i=0;i<34;i++){const x=i*31;ctx.fillStyle=i%2?"#304e39":"#3e6343";ctx.fillRect(x,303+(i%3)*7,12,9);ctx.fillRect(x+5,294+(i%4)*6,8,12);}
  // Draw fighters and collidable scenery in back-to-front depth order.
  const layers: { depth:number; draw:()=>void }[] = ARENA_OBSTACLES.map(obstacle=>({
    depth:(obstacle.d1+obstacle.d2)/2,
    draw:()=>drawArenaObstacle(obstacle)
  }));
  if(duel){
    duel.fighters.forEach((fighter,index)=>layers.push({depth:fighter.depth,draw:()=>drawFighter(fighter,index)}));
  }
  layers.sort((a,b)=>a.depth-b.depth);
  for(const layer of layers)layer.draw();

  // Top HUD plaque.
  ctx.fillStyle="rgba(8,15,19,.78)";ctx.fillRect(370,18,260,42);ctx.strokeStyle="rgba(199,180,123,.5)";ctx.strokeRect(370,18,260,42);
  ctx.fillStyle="#d9c99c";ctx.font="bold 14px monospace";ctx.textAlign="center";ctx.fillText("THE CROSSROADS",500,44);
}

function showSources() {
  $("source-list").innerHTML = data.sources.map(s => `<div class="source-row"><div><b>${escapeHtml(s.label)}</b><small>${escapeHtml(s.status)}</small></div><span>${s.count} HEROES</span><a href="${escapeHtml(s.url)}" target="_blank" rel="noreferrer">↗</a></div>`).join("") + `<div class="source-row planned"><div><b>Community JSON import</b><small>Local custom roster · works now</small></div><span>READY</span><span>＋</span></div>`;
  ($("sources-dialog") as HTMLDialogElement).showModal();
}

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
    for(const h of valid){h.game ??= "custom";h.gameLabel ??= "Custom";h.title ??= h.name;h.roles ??= ["Custom"];h.attackType ??= "melee";h.abilities ??= ["Signature ability"];h.source ??= "User import";h.sourceUrl ??= "local JSON";h.stats.armor ??= 0;h.stats.speed ??= 300;h.stats.range ??= 150;h.stats.attackRate ??= 1.5;}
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

renderFilters(); renderGrid(); renderSelection(); resetDuel(); drawArena();
$("data-updated").textContent = "DATA UPDATED · " + new Date(data.generatedAt).toLocaleDateString();


  // Top HUD plaque.
  ctx.fillStyle="rgba(8,15,19,.78)";ctx.fillRect(370,18,260,42);ctx.strokeStyle="rgba(199,180,123,.5)";ctx.strokeRect(370,18,260,42);
  ctx.fillStyle="#d9c99c";ctx.font="bold 14px monospace";ctx.textAlign="center";ctx.fillText("THE CROSSROADS",500,44);
}

function showSources() {
  $("source-list").innerHTML = data.sources.map(s => `<div class="source-row"><div><b>${escapeHtml(s.label)}</b><small>${escapeHtml(s.status)}</small></div><span>${s.count} HEROES</span><a href="${escapeHtml(s.url)}" target="_blank" rel="noreferrer">↗</a></div>`).join("") + `<div class="source-row planned"><div><b>Community JSON import</b><small>Local custom roster · works now</small></div><span>READY</span><span>＋</span></div>`;
  ($("sources-dialog") as HTMLDialogElement).showModal();
}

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
    for(const h of valid){h.game ??= "custom";h.gameLabel ??= "Custom";h.title ??= h.name;h.roles ??= ["Custom"];h.attackType ??= "melee";h.abilities ??= ["Signature ability"];h.source ??= "User import";h.sourceUrl ??= "local JSON";h.stats.armor ??= 0;h.stats.speed ??= 300;h.stats.range ??= 150;h.stats.attackRate ??= 1.5;}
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

renderFilters(); renderGrid(); renderSelection(); resetDuel(); drawArena();
$("data-updated").textContent = "DATA UPDATED · " + new Date(data.generatedAt).toLocaleDateString();
