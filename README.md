# HERO VERSUS

**One lane. Every universe.** A cross-game 1v1 hero duel simulator.

Pick two characters from different MOBA universes and let them fight on a shared neutral mid lane. The prototype now has a playable draft, source-backed hero art, a 2D lane with obstacle-aware movement, action reactions, a bot skill HUD, matchup stats, and a source-aware roster pipeline.

## MVP features

- Hero picker with search, universe filters, and Blue / Red side selection.
- Dota 2, League of Legends, Mobile Legends: Bang Bang, Honor of Kings, and Brawl Stars roster adapters.
- Arena fighters use a dedicated `battleImage` asset separate from the picker thumbnail: Dota full-hero renders, League loading-screen art, MLBB hero portraits, official HoK hero artwork, and Brawl Stars borderless character renders. The rig adds movement, attack slashes, guard shields, hit recoil, and ability effects; it is still not native per-hero skeletal animation or sprite sheets.
- 2D lane navigation with shared obstacle/collision geometry, so bots route around rocks, crates, and pillars instead of walking through them.
- Start, pause, reset, health bars, visible ability slots/cooldowns, typed combat feed (hit, skill, critical, guard), and winner detection.
- Cross-game stat comparison using a shared prototype combat model.
- Import additional heroes through a JSON file (`{ "heroes": [...] }` or a single hero object).
- Scheduled roster refresh through GitHub Actions.

## Data pipeline

| Universe | Provider | Data |
| --- | --- | --- |
| Dota 2 | [OpenDota](https://api.opendota.com/api/heroStats) | Hero roster, base attributes, roles, attack type, movement and range |
| League of Legends | [Riot Data Dragon](https://developer.riotgames.com/docs/lol#data-dragon) | Champion roster, portrait, role tags, base stats and ability names |
| MLBB | [MLBBDex API](https://mlbbdex.com/en/api-doc) | Hero catalogue, roles, lanes, stats, skills and portrait artwork (community wiki; CC BY-SA attribution retained) |
| Honor of Kings | [Tencent official hero catalogue](https://pvp.qq.com/web201605/js/herolist.json) + [official global English hero records](https://world.honorofkings.com/zlkdatasys/yuzhouzhan/hero/detail/en/) + Tencent portrait CDN | Hero metadata, English display names, preserved Chinese native names, roles and portraits |
| Brawl Stars | [BrawlAPI](https://brawlapi.com/) + [Brawlify CDN](https://github.com/Brawlify/CDN) | Brawlers, classes, rarity, descriptions, abilities and borderless PNG portraits |

Run `npm run sync:heroes` to refresh supported rosters. The workflow also runs weekly. `image` remains the compact picker portrait; `battleImage` is used in the arena and falls back to `image` when a larger render is unavailable. HoK display names are resolved from a committed English name map, with `id_name` romanization as fallback; original Chinese names remain in `nativeName` for search and provenance. Source names, links, generated timestamps and portrait URLs are stored with the dataset. Brawl Stars combat attributes are provisional class-based estimates because the public roster feed does not expose a directly comparable MOBA stat sheet. HoK ratings are mapped into the prototype's shared scale; they are not official base stats.

## Run locally

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
```

## Hero JSON format

```json
{
  "heroes": [{
    "id": "custom:hero-id",
    "name": "Example Hero",
    "game": "custom",
    "gameLabel": "Custom Universe",
    "title": "The Example",
    "roles": ["Fighter"],
    "attackType": "melee",
    "stats": { "health": 650, "attack": 58, "armor": 28, "speed": 320, "range": 160, "attackRate": 1.5 },
    "abilities": ["Signature move"],
    "source": "Community import",
    "sourceUrl": "https://example.com"
  }]
}
```

## Important

This is an experimental fan-made simulator, not an official balance comparison. Game stats differ in meaning and scale; the current conversion and combat logic are deliberately simple MVP rules, not a claim that one game's heroes are objectively stronger. Publisher artwork, names, and trademarks remain the property of their respective owners. Hero Versus is not affiliated with Riot Games, Valve, Supercell, Moonton, or Tencent.
