# MOBA 1v1

A cross-game 1v1 fighting simulator. Ranked Solo is the default landing page; Arena Lab is the manual test environment.

Pick two characters from different MOBA universes and let them fight on a shared neutral mid lane. The prototype now has a playable draft, source-backed hero art, a 2D lane with obstacle-aware movement, action reactions, a bot skill HUD, matchup stats, and a source-aware roster pipeline.

## MVP features

- Four main tabs: Ranked Solo, Item Database, Arena Lab (manual matchup sandbox), and Hero Database.
- Hero picker with search, universe filters, and Blue / Red side selection; the encyclopedia can also send a hero directly to the arena or ranked queue.
- Ranked 1v1 queues: Cross-Universe (random opponent from any universe) and separate discipline ladders (Dota 2, League, MLBB, HoK, Brawl Stars, SMITE 2, Arena of Valor). A player picks one hero; the opponent is picked randomly from the eligible pool.
- Dota 2, League of Legends, Mobile Legends: Bang Bang, Honor of Kings, Brawl Stars, SMITE 2, and Arena of Valor roster adapters.
- The arena uses source artwork where the provider exposes it: Dota 2 uses Valve looping hero-render WEBM; League uses Riot Data Dragon loading artwork; MLBB uses MLBBDex skin illustrations/artwork; Honor of Kings uses Tencent hero skin artwork; Brawl Stars uses Brawlify full-body model PNGs; Arena of Valor uses Garena hero/skin artwork; SMITE 2 imports available community-wiki god artwork. Some SMITE 2 gods may still need manual art coverage. Images keep their source proportions and receive lightweight movement/attack/cast/hit/guard effects in the arena. If a render URL fails, the picker portrait is used as a fallback.
- Seven distinct arenas across forest, frozen mountain, glacier temple, volcano, desert, underwater ruins and neon city themes; each has its own palette, scenery, arena footprint and collision obstacles.
- Ranked map roulette and hero reveal sequence: short match search, animated map reel, player pick, then animated random opponent reveal. Arena Lab has a manual map selector.
- 2D lane navigation with map-specific obstacle/collision geometry: crates, rocks and pillars block movement and direct attacks, while swamp/quicksand patches visibly slow movement.
- Start, pause, reset, health bars, hero skills/icons/cooldowns, passives, pre-match loadouts, Brawl Stars gadget activations, inventory slots, typed combat feed and winner detection. Skill art uses the source icon where available and falls back to the selected hero's artwork when the source omits or breaks an ability image. Ranked games return immediately to the Ranked page when the result settles, show the rating change there, and offer a fresh queue instead of replay.
- Optional pre-match shops in Ranked and Arena Lab let each side buy up to three items for a game-scaled starting budget. Selected items apply their normalized combat bonuses at match start; Ranked opponents receive an automatically suggested build. Catalogs without price data use a three-pick loadout, and universes without shop equipment can still enter without a build.
- Ability-description-driven effects include status damage, shields, knockback, visible short-lived clones, traveling projectile effects and persistent area zones. Ranked and Arena Lab summaries split dealt damage into physical, magical and pure damage; ability data provides exact types where the source publishes them and otherwise uses description/role inference.
- Items grant modest, parsed attack, health, armor and movement/attack-speed bonuses rather than being log-only. The item database is paginated and code-split; absent/broken third-party item icons fall back to generated initials, and the service worker keeps a larger local image cache. The checked-in SMITE 2 item catalog has no icon URLs, so those entries use initials rather than guessed or broken links; the sync adapter will consume icon fields if its source adds them.
- Source-backed hero art is loaded only for the two selected fighters; a service worker caches successfully loaded image assets for repeat visits. Large Dota render videos remain selected-only and are not precached.
- Searchable item archive with icon/fallback, description, item effects/stat lines and source attribution.
- Hero encyclopedia with artwork, lore/bio, stats and verified abilities; heroes can be picked from the encyclopedia.
- Separate ELO-like ratings and records for the Cross-Universe queue and each discipline queue, plus top-10/top-100 selectors and an optional display name. Ratings are updated only by completed matches (there is no editable MMR field) and stored in this browser. This frontend-only board is local, not global or cheat-proof: a server-side account/rating service is required for cross-device players and real anti-tamper protection. Ranked Solo is the default landing page; Arena Lab is the third navigation tab.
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
| SMITE 2 | [SMITE 2 community god/item catalog](https://github.com/rearview-1/smite-2-calculator-and-optimizer), [SMITE 2 Codex](https://smite2randomizer.com/gods), [SMITE 2 Wiki](https://wiki.smite2.com/w/List_of_gods), [SMITE community artwork category](https://smite.fandom.com/wiki/Category:God_skin_artwork_(SMITE_2)) | God ability descriptions and level-one stat curves, item catalog, available god artwork |
| Arena of Valor | [lien-quan-data](https://github.com/MLuc24/lien-quan-data) (Garena + Arena of Valor Wiki) | Hero portraits, skins, English lore, Vietnamese skill names/descriptions, item catalog |

Run `npm run sync:heroes` to refresh supported rosters, artwork URLs, hero lore, and `data/game-items.json`. The workflow also runs weekly. Compact source portraits are used in picker cards; the selected arena fighters load their larger artwork on demand. Dota hero render videos are fetched only for selected heroes, not preloaded for all 128 Dota records. HoK display names are resolved from a committed English name map, with `id_name` romanization as fallback; original Chinese names remain in `nativeName` for search and provenance. Source names, links, generated timestamps and portrait URLs are stored with the dataset. Brawl Stars combat attributes are provisional class-based estimates because the public roster feed does not expose a directly comparable MOBA stat sheet. HoK ratings are mapped into the prototype's shared scale; they are not official base stats.

## Run locally

```bash
npm install
npm run dev
```

Regression checks and production build:

```bash
npm test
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

This is an experimental fan-made simulator, not an official balance comparison. Pre-match purchases and gadget notifications are local prototype loadouts, not live game telemetry or purchases in the original games. Game stats differ in meaning and scale; the current conversion and combat logic are deliberately simple MVP rules, not a claim that one game's heroes are objectively stronger. Publisher artwork, names, and trademarks remain the property of their respective owners. Arena of Valor wiki-derived text is CC BY-SA 3.0 and requires attribution/share-alike; game data and artwork remain Garena/TiMi property. SMITE 2 artwork is Hi-Rez property; the community-wiki skin artwork is hotlinked, not rehosted, and its wiki category is CC BY-NC-SA unless otherwise noted. SMITE 1's official Hi-Rez API requires developer credentials, so this adapter currently targets SMITE 2's public static catalog instead. MOBA 1v1 is not affiliated with Riot Games, Valve, Supercell, Moonton, Tencent/Garena, or Hi-Rez.
