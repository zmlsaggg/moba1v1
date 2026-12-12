import type { Hero } from "./types";

export interface Fighter {
  hero: Hero;
  hp: number;
  maxHp: number;
  x: number;
  side: "left" | "right";
  attackCooldown: number;
  abilityCooldown: number;
  flash: number;
  wins: number;
}

export interface BattleEvent { time: number; text: string; side: "left" | "right" | "system"; }

export class Duel {
  fighters: [Fighter, Fighter];
  events: BattleEvent[] = [];
  elapsed = 0;
  running = false;
  finished = false;
  winner: Fighter | null = null;
  private lastAbility = [0, 0];

  constructor(left: Hero, right: Hero) {
    this.fighters = [
      { hero: left, hp: left.stats.health, maxHp: left.stats.health, x: 0.34, side: "left", attackCooldown: 0.8, abilityCooldown: 3.2, flash: 0, wins: 0 },
      { hero: right, hp: right.stats.health, maxHp: right.stats.health, x: 0.66, side: "right", attackCooldown: 1.1, abilityCooldown: 4.2, flash: 0, wins: 0 }
    ];
    this.log("The gates open. First blood wins.", "system");
  }

  private log(text: string, side: BattleEvent["side"]) {
    this.events.unshift({ time: this.elapsed, text, side });
    this.events = this.events.slice(0, 8);
  }

  step(dt: number) {
    if (!this.running || this.finished) return;
    this.elapsed += dt;
    const [a, b] = this.fighters;
    for (let i = 0; i < 2; i++) {
      const f = this.fighters[i], target = this.fighters[1 - i];
      f.attackCooldown -= dt;
      f.abilityCooldown -= dt;
      f.flash = Math.max(0, f.flash - dt);
      const distance = Math.abs(target.x - f.x);
      const reach = f.hero.attackType === "melee" ? 0.14 : 0.27;
      if (distance > reach) {
        f.x += (target.x > f.x ? 1 : -1) * Math.min(distance - reach, dt * (0.035 + f.hero.stats.speed / 16000));
      } else if (f.attackCooldown <= 0) {
        const armorFactor = 100 / (100 + Math.max(0, target.hero.stats.armor) * 0.8);
        const damage = Math.max(9, f.hero.stats.attack * (0.72 + Math.random() * 0.22) * armorFactor);
        target.hp = Math.max(0, target.hp - damage);
        target.flash = 0.18;
        f.attackCooldown = Math.max(0.55, f.hero.stats.attackRate);
        this.log(`${f.hero.name} hits ${target.hero.name} for ${Math.round(damage)}`, f.side);
      }
      if (f.abilityCooldown <= 0 && target.hp > 0) {
        const ability = f.hero.abilities[Math.floor(Math.random() * Math.max(1, f.hero.abilities.length))] || "Signature move";
        const damage = Math.max(20, f.hero.stats.attack * (1.45 + Math.random() * 0.35));
        target.hp = Math.max(0, target.hp - damage);
        target.flash = 0.32;
        f.abilityCooldown = 7 + Math.random() * 2;
        this.log(`${f.hero.name} casts ${ability} · ${Math.round(damage)} damage`, f.side);
      }
    }
    if (a.hp <= 0 || b.hp <= 0) {
      this.finished = true;
      this.running = false;
      this.winner = a.hp > b.hp ? a : b;
      this.log(`${this.winner.hero.name} wins the duel!`, "system");
    }
    if (this.elapsed >= 90 && !this.finished) {
      this.finished = true;
      this.running = false;
      this.winner = a.hp / a.maxHp >= b.hp / b.maxHp ? a : b;
      this.log(`Time limit — ${this.winner.hero.name} wins on remaining health.`, "system");
    }
  }

  start() { if (!this.finished) this.running = true; }
  pause() { this.running = false; }
}