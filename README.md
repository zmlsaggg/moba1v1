# MOBA 1v1

A cross-game 1v1 fighting simulator. Ranked Solo is the default landing page; Arena Lab is the manual test environment.

Pick two characters from different MOBA universes and let them fight on a shared neutral mid lane. The prototype now has a playable draft, source-backed hero art, a 2D lane with obstacle-aware movement, action reactions, a bot skill HUD, matchup stats, and a source-aware roster pipeline.

## MVP features

- Four main tabs: Arena (existing manual matchup), Play Ranked, Item Database, and Hero Database.
- Hero picker with search, universe filters, and Blue / Red side selection; the encyclopedia can also send a hero directly to the arena or ranked queue.
- Ranked 1v1 queues: Cross-Universe (random opponent from any universe) and separate discipline ladders (Dota 2, League, MLBB, HoK, Brawl Stars). A player picks one hero; the opponent is picked randomly from the eligible pool.
- Dota 2, League of Legends, Mobile Legends: Bang Bang, Honor of Kings, and Brawl Stars roster adapters.
- The arena uses real character artwork instead of the generic pixel-person fallback: Dota 2 uses Valve looping hero-render WEBM; League uses Riot Data Dragon loading artwork; MLBB uses MLBBDex skin illustrations/artwork; Honor of Kings uses Tencent hero skin artwork; Brawl Stars uses Brawlify's documented full-body model PNGs. Images keep their source proportions and receive lightweight movement/attack/cast/hit/guard effects in the arena. If a render URL fails, the picker portrait is used as a fallback.
- 2D lane navigation with shared obstacle/collision geometry, so bots route around rocks, crates, and pillars instead of walking through them.
- Start, pause, reset, health bars, verified hero skill names/icons/cooldowns, passives, item purchase events, Brawl Stars gadget activations, inventory slots, typed combat feed and winner detection.
- Ability-description-driven combat statuses (stun, freeze, burn, poison, shield, silence, slow, root, regeneration and vulnerability) with duration, stacking, damage/healing ticks, gameplay restrictions and visible on-character indicators.
- Source-backed hero art is loaded only for the two selected fighters; a service worker caches successfully loaded image assets for repeat visits. Large Dota render videos remain selected-only and are not precached.
- Searchable item archive with icon, description, item effects/stat lines and source attribution.
- Hero encyclopedia with artwork, lore/bio, stats and verified abilities; heroes can be picked from the encyclopedia.
- Separate ELO-like ratings and records for the Cross-Universe queue and each discipline queue. The prototype stores ratings in this browser; it is not an online/global leaderboard. Ranked Solo is the default landing page; Arena Lab is the third navigation tab.
- Cross-game stat comparison using a shared prototype combat model.
- Import additional heroes through a JSON file (`{ "heroes": [...] }` or a single hero object).
- Scheduled roster refresh through GitHub Actions.

## Data pipeline

| Universe | Provider | Data |
| --- | --- | --- |
| Dota 2 | [OpenDota hero constants](https://api.opendota.com/api/constants/hero_abilities), [Valve hero data](https://www.dota2.com/datafeed/herodata?language=english&hero_id=1), [Valve item feed](https://www.dota2.com/datafeed/itemlist?language=english) | Roster, skill mapping, item names and item metadata |
| League of Legends | [Riot Data Dragon](https://developer.riotgames.com/docs/lol#data-dragon) | Champion profiles/lore, loading artwork, real Q/W/E/R/passive names and icons, patch item catalog |
| MLBB | [MLBBDex API](https://mlbbdex.com/en/api-doc) | Hero profiles, stories/lore, skins and illustrations, skill details, item stats and ranked hero meta (community wiki; CC BY-SA attribution retained) |
| Honor of Kings | [Tencent hero catalogue](https://pvp.qq.com/web201605/js/herolist.json), [official hero pages](https://pvp.qq.com/web201605/herodetail/lianpo.shtml), Tencent item catalog | English display names, preserved Chinese native names, parsed skill text and item names |
| Brawl Stars | [BrawlAPI](https://brawlapi.com/) + [Brawlify CDN](https://github.com/Brawlify/CDN) | Brawler gadget and Star Power names, descriptions and icons; no classic shop item purchases |

Run `npm run sync:heroes` to refresh supported rosters, artwork URLs, hero lore, and `data/game-items.json`. The workflow also runs weekly. Compact source portraits are used in picker cards; the selected arena fighters load their larger artwork on demand. Dota hero render videos are fetched only for selected heroes, not preloaded for all 128 Dota records. HoK display names are resolved from a committed English name map, with `id_name` romanization as fallback; original Chinese names remain in `nativeName` for search and provenance. Source names, links, generated timestamps and portrait URLs are stored with the dataset. Brawl Stars combat attributes are provisional class-based estimates because the public roster feed does not expose a directly comparable MOBA stat sheet. HoK ratings are mapped into the prototype's shared scale; they are not official base stats.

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

This is an experimental fan-made simulator, not an official balance comparison. Purchase/gadget notifications are simulated match presentation events, not live game telemetry or real purchases. Game stats differ in meaning and scale; the current conversion and combat logic are deliberately simple MVP rules, not a claim that one game's heroes are objectively stronger. Publisher artwork, names, and trademarks remain the property of their respective owners. MOBA 1v1 is not affiliated with Riot Games, Valve, Supercell, Moonton, or Tencent.
