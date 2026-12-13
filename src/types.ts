export type GameId = "dota2" | "lol" | "brawl-stars" | "mlbb" | "hok" | "smite2" | "aov" | "custom";

export type AbilityKind = "active" | "passive" | "gadget" | "star-power" | "hypercharge" | "gear";
export type DamageType = "physical" | "magical" | "pure";

export interface HeroAbility {
  id: string;
  name: string;
  nativeName?: string;
  kind: AbilityKind;
  icon?: string;
  description?: string;
  cooldown?: number;
  damageType?: DamageType;
  source?: string;
}

export interface GameItem {
  id: string;
  game: GameId;
  name: string;
  nativeName?: string;
  kind: "item" | "gadget" | "star-power" | "hypercharge" | "gear";
  category?: string;
  cost?: number;
  icon?: string;
  description?: string;
  stats?: string[];
  tags?: string[];
  source?: string;
}

export interface Hero {
  id: string;
  name: string;
  nativeName?: string;
  game: GameId;
  gameLabel: string;
  title: string;
  image?: string;
  battleImage?: string;
  battleVideo?: string;
  roles: string[];
  attackType: "melee" | "ranged";
  stats: {
    health: number;
    attack: number;
    armor: number;
    magicResist?: number;
    speed: number;
    range: number;
    attackRate: number;
  };
  abilities: string[];
  abilityDetails?: HeroAbility[];
  source: string;
  sourceUrl: string;
  updatedAt?: string;
  description?: string;
  lore?: string;
  nativeLore?: string;
  loreSource?: string;
}

export interface HeroDataset {
  generatedAt: string;
  sources: { id: string; label: string; status: string; count: number; url: string }[];
  heroes: Hero[];
}

export interface GameItemDataset {
  generatedAt: string;
  sources: { game: GameId; label: string; count: number; url: string; status?: string }[];
  items: GameItem[];
}
