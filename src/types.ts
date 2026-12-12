export type GameId = "dota2" | "lol" | "brawl-stars" | "mlbb" | "hok" | "custom";

export interface Hero {
  id: string;
  name: string;
  nativeName?: string;
  game: GameId;
  gameLabel: string;
  title: string;
  image?: string;
  battleImage?: string;
  roles: string[];
  attackType: "melee" | "ranged";
  stats: {
    health: number;
    attack: number;
    armor: number;
    speed: number;
    range: number;
    attackRate: number;
  };
  abilities: string[];
  source: string;
  sourceUrl: string;
  updatedAt?: string;
  description?: string;
}

export interface HeroDataset {
  generatedAt: string;
  sources: { id: string; label: string; status: string; count: number; url: string }[];
  heroes: Hero[];
}