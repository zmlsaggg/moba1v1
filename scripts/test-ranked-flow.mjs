import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { build } from "esbuild";
import { JSDOM } from "jsdom";

const testHooks = `
(window).__MOBA1V1_TEST__ = {
  state() {
    return {
      view: activeView,
      rankedSession: rankedSession ? { active: rankedSession.active, settled: rankedSession.settled } : null,
      duel: duel ? {
        running: duel.running,
        finished: duel.finished,
        fighters: duel.fighters.map(fighter => ({ hero: fighter.hero.name, image: fighter.hero.image, side: fighter.side, items: fighter.purchasedItems.map(item => item.id) }))
      } : null
    };
  },
  finishRanked(won) {
    if (!duel || !rankedSession?.active) throw new Error("No active Ranked duel to finish");
    duel.running = true;
    duel.finished = true;
    duel.winner = duel.fighters[won ? 0 : 1];
    tick(performance.now() + 16);
  },
  attemptStaleArenaReturn() { switchView("arena"); }
};
`;

const bundle = await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "es2020",
  write: false,
  plugins: [{
    name: "moba1v1-test-hooks",
    setup(builder) {
      builder.onLoad({ filter: /[/\\]src[/\\]main\.ts$/ }, async args => ({
        contents: (await readFile(args.path, "utf8")) + testHooks,
        loader: "ts",
        resolveDir: dirname(args.path)
      }));
      builder.onLoad({ filter: /\.css$/ }, () => ({ contents: "", loader: "js" }));
    }
  }]
});

const dom = new JSDOM("<!doctype html><html><body><div id=\"app\"></div></body></html>", {
  url: "http://localhost/moba1v1/",
  runScripts: "outside-only",
  pretendToBeVisual: true
});
const { window } = dom;
let virtualTime = 1000;
let frameTime = 1000;
let nextFrameId = 0;
const frameQueue = [];
const nativeWindowTimeout = window.setTimeout.bind(window);
window.setTimeout = (callback, delay = 0, ...args) => nativeWindowTimeout(() => {
  virtualTime += Math.max(1, Number(delay) || 0);
  callback(...args);
}, 1);
Object.defineProperty(window.Date, "now", { configurable: true, value: () => virtualTime });
Object.defineProperty(window.performance, "now", { configurable: true, value: () => frameTime });
window.requestAnimationFrame = callback => {
  const id = ++nextFrameId;
  frameQueue.push({ id, callback });
  return id;
};
window.cancelAnimationFrame = id => {
  const index = frameQueue.findIndex(frame => frame.id === id);
  if (index >= 0) frameQueue.splice(index, 1);
};
window.scrollTo = () => {};
window.HTMLMediaElement.prototype.load = () => {};
window.HTMLMediaElement.prototype.play = () => Promise.resolve();
window.HTMLMediaElement.prototype.pause = () => {};
const gradient = { addColorStop() {} };
const canvasContext = new Proxy({
  createLinearGradient: () => gradient,
  createRadialGradient: () => gradient
}, {
  get(target, key) { return key in target ? target[key] : () => {}; },
  set(target, key, value) { target[key] = value; return true; }
});
window.HTMLCanvasElement.prototype.getContext = () => canvasContext;

try {
  window.eval(bundle.outputFiles[0].text);
  const test = window.__MOBA1V1_TEST__;
  const wait = ms => new Promise(resolve => nativeWindowTimeout(resolve, ms));
  const waitUntil = async (condition, message, timeout = 5000) => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (condition()) return;
      await wait(10);
    }
    assert.fail(message);
  };
  const byId = id => window.document.getElementById(id);
  const click = selector => {
    const element = window.document.querySelector(selector);
    assert.ok(element, `Missing control: ${selector}`);
    element.click();
    return element;
  };
  const assertView = view => {
    assert.equal(test.state().view, view);
    assert.equal(byId(`tab-${view}`).classList.contains("active"), true);
  };

  // Arena Lab: a pre-match purchase is carried into the Duel and appears in its starting inventory.
  click('.primary-tab[data-view="arena"]');
  await wait(10);
  click('.game-filter[data-game="smite2"]');
  const arenaHero = window.document.querySelector("#hero-grid [data-hero]");
  assert.ok(arenaHero, "Expected a SMITE 2 hero in the Arena Lab grid");
  arenaHero.click();
  const fallbackSkillArt = window.document.querySelector("#left-skills .skill-icon img");
  assert.ok(fallbackSkillArt, "A skill without source icon data did not receive hero-art fallback");
  assert.equal(fallbackSkillArt.getAttribute("src"), test.state().duel.fighters[0].image, "Missing skill art did not use the selected hero portrait");
  const fallbackPassiveArt = window.document.querySelector("#left-passives .passive-icon img");
  assert.ok(fallbackPassiveArt, "Passive skills without source icons did not receive hero-art fallback");
  click('.side-tab[data-side="left"]');
  await wait(20);
  const arenaItemIds = [];
  let arenaBuy = window.document.querySelector('#arena-shop [data-shop-buy]:not(:disabled)');
  assert.ok(arenaBuy, "Expected a free-pick item in the Arena Lab loadout");
  arenaItemIds.push(arenaBuy.dataset.shopBuy);
  arenaBuy.click();
  click("#start-btn");
  assert.equal(window.document.querySelector('#arena-shop [data-shop-buy]:not(:disabled)'), null, "Arena Lab shop stayed editable after a match started");
  click("#start-btn");
  assert.equal(window.document.querySelector('#arena-shop [data-shop-buy]:not(:disabled)'), null, "Pausing a started match re-enabled pre-match purchases");
  click("#reset-btn");
  for (let count = 1; count < 3; count++) {
    arenaBuy = window.document.querySelector('#arena-shop [data-shop-buy]:not(:disabled)');
    assert.ok(arenaBuy, "Expected a free-pick item in the Arena Lab loadout");
    arenaItemIds.push(arenaBuy.dataset.shopBuy);
    arenaBuy.click();
  }
  assert.equal(window.document.querySelector('#arena-shop [data-shop-buy]:not(:disabled)'), null, "Shop allowed more than three starting items");
  for (const id of arenaItemIds) assert.ok(test.state().duel.fighters[0].items.includes(id), `Arena Lab purchase ${id} was not applied to the starting Duel`);

  click('.game-filter[data-game="dota2"]');
  const iconHero = window.document.querySelector("#hero-grid [data-hero]");
  assert.ok(iconHero, "Expected a Dota hero for broken-icon fallback coverage");
  iconHero.click();
  const brokenSkillIcon = window.document.querySelector("#left-skills .skill-icon img");
  assert.ok(brokenSkillIcon?.dataset.fallbackSrc, "Ability image did not retain hero art as a network-error fallback");
  const fallbackPortrait = test.state().duel.fighters[0].image;
  brokenSkillIcon.dispatchEvent(new window.Event("error"));
  assert.equal(brokenSkillIcon.getAttribute("src"), fallbackPortrait, "Broken ability URL did not fall back to hero art");

  click('.primary-tab[data-view="ranked"]');

  async function draftRankedMatch(buyItem) {
    click("#find-ranked-game");
    await waitUntil(() => !byId("ranked-hero-grid").hidden, "Ranked hero pick did not open");
    const search = byId("ranked-search");
    search.value = "Dota";
    search.dispatchEvent(new window.Event("input", { bubbles: true }));
    const hero = window.document.querySelector("#ranked-hero-grid [data-ranked-hero]");
    assert.ok(hero, "Expected a Dota hero for the Ranked smoke test");
    hero.click();
    await waitUntil(() => byId("ranked-fight").disabled === false, "Opponent draft did not complete");
    let chosenItemId = "";
    if (buyItem) {
      const item = window.document.querySelector('#ranked-shop [data-shop-buy]:not(:disabled)');
      assert.ok(item, "Expected the Ranked pre-match shop to contain a buyable item");
      chosenItemId = item.dataset.shopBuy;
      item.click();
      assert.equal(byId("ranked-shop").querySelectorAll(".shop-selected-item").length, 1, "Ranked build did not record the purchase");
    }
    click("#ranked-fight");
    await wait(10);
    assertView("arena");
    assert.equal(test.state().rankedSession?.active, true, "Ranked match did not become active");
    if (chosenItemId) assert.ok(test.state().duel.fighters[0].items.includes(chosenItemId), "Ranked purchase was not applied to the player fighter");
  }

  async function verifyCompletion(won) {
    await draftRankedMatch(won);
    test.finishRanked(won);
    assertView("ranked");
    assert.equal(test.state().rankedSession?.settled, true, "Ranked session did not settle");
    assert.equal(byId("ranked-result-card").classList.contains(won ? "won" : "lost"), true, "Ranked result card does not match the outcome");
    test.attemptStaleArenaReturn();
    assertView("ranked");
    // Drain any animation frame that was queued before completion and ensure it cannot navigate back.
    for (let count = 0; frameQueue.length && count < 20; count++) {
      const frame = frameQueue.shift();
      frameTime += 16;
      frame.callback(frameTime);
    }
    assertView("ranked");
  }

  await verifyCompletion(true);
  await verifyCompletion(false);
  click('.primary-tab[data-view="arena"]');
  assertView("arena");
  console.log("Smoke test passed: missing/broken skill art falls back to hero imagery; pre-match purchases apply and stop after match start; both Ranked outcomes return to Ranked; stale Arena navigation is blocked while manual Arena navigation still works.");
} finally {
  dom.window.close();
}
