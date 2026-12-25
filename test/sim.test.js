const test = require('node:test');
const assert = require('node:assert');
const { Sim, CROPS, ANIMALS, ITEMS, UPGRADES } = require('../js/sim.js');

// fester Zufall, damit die Tests immer gleich laufen
function rng(seed = 1) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }
const game = (patch = {}) => { const g = new Sim(null, rng()); Object.assign(g.s, patch); g.s.rainIn = 1e9; return g; };
const run = (g, sec) => { for (let i = 0; i < sec; i++) g.step(1); };

test('Mais säen, wachsen lassen, ernten', () => {
  const g = game();
  assert.ok(g.sow(0, 'mais'));
  assert.equal(g.harvest(0), false, 'unreif');
  run(g, CROPS.mais.time + 1);
  assert.ok(g.harvest(0));
  assert.equal(g.have('mais'), 5);
  assert.equal(g.s.fields[0].crop, null);
});

test('gesperrtes Getreide und leere Kasse werden abgelehnt', () => {
  const g = game();
  assert.equal(g.sow(0, 'roggen'), false);
  g.s.money = 0;
  assert.equal(g.sow(0, 'weizen'), false);
  assert.equal(g.s.money, 0);
  assert.equal(g.sow(3, 'weizen'), false, 'Feld gehört noch nicht dazu');
});

test('volles Silo lässt die Ernte auf dem Feld', () => {
  const g = game();
  g.sow(0, 'weizen'); run(g, 20);
  g.s.store = { mais: 58 };
  assert.equal(g.harvest(0), false);
  assert.equal(g.s.fields[0].crop, 'weizen');
});

test('jedes Tier frisst sein Getreide und liefert sein Produkt', () => {
  for (const a in ANIMALS) {
    const g = game({ level: 9, money: 1e5 });
    g.buyAnimal(a); g.buyAnimal(a);
    assert.equal(g.feed(a), false, 'ohne Futter');
    g.s.store = { [ANIMALS[a].feed]: 10 };
    assert.ok(g.feed(a));
    assert.equal(g.have(ANIMALS[a].feed), 10 - 2 * ANIMALS[a].eats);
    run(g, ANIMALS[a].time + 1);
    assert.ok(g.collect(a));
    assert.equal(g.have(ANIMALS[a].gives), 2);
  }
});

test('Fische: Wels nur mit der besten Angel', () => {
  const seen = (rod) => { const g = game(); g.s.up.rod = rod; const s = new Set(); for (let i = 0; i < 3000; i++) s.add(g.rollFish().id); return s; };
  assert.ok(!seen(0).has('wels'));
  assert.equal(seen(3).size, 6);
  const g = game();
  assert.ok(g.landFish({ id: 'karpfen', kg: 5 }));
  assert.deepEqual(g.s.album.karpfen, { n: 1, max: 5 });
});

test('Verkauf bringt Geld und drückt den Preis', () => {
  const g = game({ quest: 99 });
  g.s.store = { milch: 30 };
  const p = g.price('milch'), m = g.s.money;
  assert.ok(g.sell('milch', 30));
  assert.equal(g.s.money, m + 30 * p);
  assert.ok(g.price('milch') < p);
  assert.equal(g.sell('milch', 1), false);
});

test('Auftrag liefern', () => {
  const g = game({ quest: 99 });
  const o = g.s.orders[0];
  assert.equal(g.deliver(o.id), false);
  for (const [id, n] of o.want) g.s.store[id] = (g.s.store[id] || 0) + n;
  const m = g.s.money;
  assert.ok(g.deliver(o.id));
  assert.ok(g.s.money >= m + o.pay);
  assert.equal(g.s.orders.length, 3);
});

test('Automatik erntet, sät nach und versorgt Tiere, auch beim Nachholen', () => {
  const g = game({ level: 9, money: 5000 });
  g.s.up = { silo: 4, rod: 0, water: 0, tractor: 3, helper: 1 };
  g.buyAnimal('huhn');
  g.sow(0, 'weizen');
  const r = g.catchUp(600);
  assert.equal(r.seconds, 600);
  assert.ok(g.have('weizen') > 50);
  assert.ok(g.have('ei') >= 7);
  assert.ok(g.s.fields[0].crop === 'weizen');
});

test('Spielstand übersteht Speichern, kaputte Daten werden repariert', () => {
  const g = game(); g.sow(1, 'mais'); run(g, 5);
  const copy = new Sim(JSON.parse(JSON.stringify(g.s)), rng());
  assert.deepEqual(copy.s, g.s);
  const now = Date.now();
  assert.equal(new Sim({ ...copy.s, saved: now }, rng()).s.saved, now, 'Zeitstempel bleibt genau');
  const bad = new Sim({ v: 1, money: 'x', owned: 99, fields: [{ crop: 'gibtsnicht' }], orders: [{ want: [['nix', 1]] }], pens: null }, rng());
  assert.equal(bad.s.money, 60);
  assert.equal(bad.s.owned, 9);
  assert.equal(bad.s.orders.length, 3);
});

test('ein einfacher Spieler kommt voran', () => {
  const g = new Sim(null, rng(7));
  const at = {};
  for (let t = 0; t < 3600; t++) {
    g.step(1);
    if (t % 3) continue;
    const s = g.s;
    g.harvestAll();
    for (const a in ANIMALS) { g.collect(a); if (g.penState(a) === 'hungry' && g.canFeed(a)) g.feed(a); }
    for (const o of [...s.orders]) if (g.canDeliver(o)) g.deliver(o.id);
    const keep = {}; for (const a in ANIMALS) keep[ANIMALS[a].feed] = ANIMALS[a].eats * s.pens[a].n;
    for (const id of Object.keys(s.store)) if (g.have(id) > (keep[id] || 0) + 10) g.sell(id, g.have(id) - (keep[id] || 0));
    // baut abwechselnd an, was freigeschaltet ist
    const crops = Object.keys(CROPS).filter((c) => CROPS[c].level <= s.level);
    for (let i = 0; i < s.owned; i++) if (!s.fields[i].crop) g.sow(i, crops[(i + (t / 3)) % crops.length | 0]);
    if (s.money > g.nextField() + 60 && s.owned < 9) g.buyField();
    for (const a in ANIMALS) if (ANIMALS[a].level <= s.level && s.pens[a].n < 6 && s.money > g.animalCost(a) + 80) g.buyAnimal(a);
    for (const u in UPGRADES) if (UPGRADES[u].level <= s.level && s.money > UPGRADES[u].costs[s.up[u]] + 100) g.upgrade(u);
    at[s.level] ??= t;
    assert.ok(s.money >= 0 && g.used <= g.cap);
  }
  console.log('Stufe erreicht nach Sekunden:', JSON.stringify(at), 'verdient', Math.round(g.s.stats.earned));
  assert.ok(g.s.level >= 7);
});
