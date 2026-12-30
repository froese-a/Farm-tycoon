const test = require('node:test');
const assert = require('node:assert');
const { Sim, CROPS, ANIMALS, KINDS, MAP, UPGRADES, BUILDS, SHELF } = require('../js/sim.js');

// fester Zufall, damit die Tests immer gleich laufen
function rng(seed = 1) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }
const game = (seed) => { const g = new Sim(null, rng(seed)); g.s.rainIn = 1e9; return g; };
const run = (g, sec, at) => { for (let i = 0; i < sec * 10; i++) { g.step(0.1); if (at) g.act(at[0], at[1], 0.1); } };
const all = (g) => { for (const b in BUILDS) g.finish(b); };

test('ins Weizenfeld laufen erntet in den Korb, bis er voll ist', () => {
  const g = game();
  run(g, 2, MAP.fieldPos(0));
  assert.equal(g.s.carry.filter((i) => i === 'weizen').length, 8);
  run(g, 14, MAP.fieldPos(0));
  assert.equal(g.s.carry.length, g.cap);
});

test('Ware in den Laden, Kunde kauft, Kasse, Geld einsammeln', () => {
  const g = game();
  g.s.carry = Array(8).fill('weizen');
  run(g, 2, [MAP.STANDS.weizen[0], 9]);
  assert.equal(g.s.carry.length, 0);
  run(g, 40);
  assert.ok(!g.s.stats.served, 'ohne Kassierer wartet die Schlange');
  assert.ok(g.line().length > 0);
  run(g, 10, [MAP.DESK[0], 10.8]);
  assert.ok(g.s.stats.served >= 1);
  const m = g.s.money, c = g.s.cash;
  assert.ok(c > 0);
  g.act(...MAP.CASH, 0.1);
  assert.ok(g.s.money >= m + c && g.s.cash === 0);
});

test('Bauplatz: Geld fließt beim Draufstehen, auch in Raten', () => {
  const g = game();
  g.s.money = 10;
  run(g, 1, MAP.fieldPos(1));
  assert.equal(g.s.money, 0);
  assert.equal(g.s.paid.field1, 10);
  g.s.money = 100;
  run(g, 2, MAP.fieldPos(1));
  assert.ok(g.s.built.field1);
  assert.ok(g.s.money >= 110 - BUILDS.field1.cost);
});

test('neues Land: erst gesperrt, nach dem Kauf begehbar und bebaubar', () => {
  const g = game();
  for (const [a, x, z] of [['west', -36.5, 3], ['east', 30, 6], ['south', 0, 27]]) {
    assert.equal(g.owns(x, z), false);
    g.finish(BUILDS['area_' + a].need);
    const pad = g.pads().find((p) => p.id === 'area_' + a);
    assert.ok(pad && g.owns(pad.x, pad.z), 'Kaufplatz ist erreichbar');
    g.act(0, 0, 0.1, false); g.s.money = pad.cost; run(g, 2, [pad.x, pad.z]);
    assert.ok(g.owns(x, z));
  }
  for (const b in BUILDS) if (!g.s.built[b]) g.finish(b);
  for (const p of g.pads()) assert.ok(g.owns(p.x, p.z), p.id);
  assert.equal(g.kinds().length, KINDS.length);
});

test('Neuland lässt sich ohne Ende kaufen, bringt Felder und höhere Preise', () => {
  const g = game();
  assert.ok(!g.pads().some((p) => p.id === 'land'));
  for (const b in BUILDS) if (!g.s.built[b]) g.finish(b);
  let last = 0;
  for (let n = 1; n <= 60; n++) {
    const pad = g.pads().find((p) => p.id === 'land'), z = MAP.landEnd(n) - 1;
    assert.ok(pad.cost > last && !g.owns(0, z)); last = pad.cost;
    g.act(0, 0, 0.1, false); g.s.money = pad.cost; run(g, 2, [pad.x, pad.z]);
    assert.equal(g.s.land, n); assert.ok(g.owns(0, z) && !g.owns(0, z + 2));
  }
  assert.equal(g.price('weizen'), 48);
  g.s.fields.forEach((f, i) => assert.equal(MAP.fieldAt(...MAP.fieldPos(i)), i));
  const i = g.s.fields.length - 1; g.s.fields[i] = { g: 1, n: 8 }; g.s.carry = [];
  run(g, 1, MAP.fieldPos(i)); assert.equal(g.s.carry.length, 8);
  const again = new Sim(JSON.parse(JSON.stringify(g.s)));
  assert.equal(again.s.land, 60); assert.equal(again.s.fields.length, g.s.fields.length); assert.equal(again.s.quest, g.s.quest);
  assert.ok(again.questInfo().text);
});

test('mit mehr Land kommen weitere Kassen mit eigener Schlange und eigenem Geld dazu', () => {
  const g = game(); let news = 0; g.on((e) => { if (e.type === 'till') news++; });
  assert.equal(g.tills, 1);
  for (const b in BUILDS) if (!g.s.built[b]) g.finish(b);
  assert.equal(g.tills, 1, 'ohne Kassierer bleibt es bei einer');
  g.finish('up_clerk'); assert.equal(g.tills, 4);
  for (let i = 0; i < 5; i++) g.finish('land');
  assert.equal(g.tills, 6); assert.equal(news, 3);
  for (let i = 0; i < 6000; i++) { if (i % 50 === 0) for (const k of KINDS) if (k !== 'fisch') g.s.stands[k] = { [k]: 16 }; g.step(0.1); }
  assert.ok(g.s.cash > 0 && g.s.tills.every((n) => n > 0), JSON.stringify(g.s.tills));
  const again = new Sim(JSON.parse(JSON.stringify(g.s)));
  assert.deepEqual(again.s.tills, g.s.tills);
  const all = g.allCash, m = g.s.money;
  for (const t of MAP.TILLS) g.act(...t.cash, 0.01, false);
  assert.equal(g.allCash, 0); assert.ok(g.s.money >= m + all);
});

test('jede Tierart frisst ihr Getreide und liefert ihr Produkt', () => {
  for (const a in ANIMALS) {
    const g = game(); g.finish('pen_' + a);
    g.s.carry = Array(4).fill(ANIMALS[a].feed);
    run(g, 60, MAP.gate(a));
    assert.equal(g.s.pens[a].food, 0);
    assert.equal(g.s.carry.filter((i) => i === ANIMALS[a].gives).length, 4);
  }
});

test('Fische: Wels nur mit der besten Angel, voller Korb lehnt ab', () => {
  const seen = (rod) => { const g = game(); g.s.up.rod = rod; const s = new Set(); for (let i = 0; i < 3000; i++) s.add(g.rollFish().id); return s; };
  assert.ok(!seen(0).has('wels'));
  assert.equal(seen(3).size, 6);
  const g = game(); g.finish('dock');
  assert.ok(g.landFish({ id: 'karpfen', kg: 5 }));
  run(g, 1, [MAP.STANDS.fisch[0], 15]);
  assert.equal(g.stock('fisch'), 1);
  g.s.carry = Array(10).fill('mais');
  assert.equal(g.landFish({ id: 'karpfen', kg: 5 }), false);
});

test('Lieferwagen nimmt nur, was bestellt ist', () => {
  const g = game();
  g.s.order = { want: [['mais', 2, 0]], pay: 50 };
  g.s.carry = ['mais', 'mais', 'mais', 'weizen'];
  run(g, 1, MAP.LOAD);
  assert.deepEqual(g.s.carry, ['mais', 'weizen']);
  assert.equal(g.s.stats.orders, 1);
});

test('Drüberlaufen kostet nichts, und nach einem Kauf muss man erst weitergehen', () => {
  const g = game(); g.s.money = 5000;
  for (let i = 0; i < 30; i++) g.act(...MAP.fieldPos(1), 0.1, false);
  assert.equal(g.s.money, 5000);
  const at = UPGRADES.basket.at; g.finish('field1');
  const m = g.s.money;
  for (let i = 0; i < 60; i++) g.act(...at, 0.1, true);
  assert.equal(g.s.up.basket, 1); assert.equal(g.s.money, m - UPGRADES.basket.costs[0]);
  g.act(...at, 0.1, false);
  for (let i = 0; i < 30; i++) g.act(...at, 0.1, true);
  assert.equal(g.s.up.basket, 2);
});

test('mit vollem Personal läuft der Hof allein, auch beim Nachholen', () => {
  const g = game(); all(g);
  Object.assign(g.s.up, { tractor: 2, tractor2: 2, helper: 2, clerk: 1 });
  const sold = new Set(), take = g.unshelve.bind(g);
  g.unshelve = (k) => { const i = take(k); sold.add(i); return i; };
  const r = g.catchUp(3600);
  assert.ok(r.served > 300, 'bedient: ' + r.served);
  for (const k of KINDS) if (k !== 'fisch') assert.ok(sold.has(k), k);
  for (const k of KINDS) assert.ok(g.stock(k) <= SHELF);
  // auch in kleinen Zeitschritten
  const h = game(); all(h); Object.assign(h.s.up, { tractor: 1, tractor2: 1, helper: 1, clerk: 1 });
  run(h, 600);
  assert.ok(h.s.stats.served > 60 && h.stock('ei') + h.stock('milch') + h.s.cash > 500);
});

test('Spielstand übersteht Speichern, alte und kaputte Stände werden übernommen', () => {
  const g = game(); g.finish('field1'); run(g, 5, MAP.fieldPos(0)); g.s.saved = Date.now();
  assert.deepEqual(new Sim(JSON.parse(JSON.stringify(g.s)), rng()).s, g.s);
  const old = new Sim({ v: 1, money: 500, owned: 5, pens: { huhn: { n: 3 } }, store: { mais: 10 }, up: { silo: 2, tractor: 1 }, stats: { fish: 4 }, album: { hecht: { n: 1, max: 9 } } }, rng()).s;
  assert.ok(old.built.field4 && old.built.pen_huhn && old.built.dock && !old.built.field5);
  assert.equal(old.pens.huhn.n, 3); assert.ok(old.money >= 560); assert.equal(old.album.hecht.max, 9);
  assert.equal(new Sim({ ...g.s, quest: 17, foxIn: 50 }, rng()).s.quest, 16);
  assert.equal(new Sim({ ...g.s, quest: 17 }, rng()).s.quest, 17);
  const bad = new Sim({ v: 2, money: 'x', fields: [{ g: 9 }], carry: ['nix'], stands: { mais: { wels: 3, mais: 99 } }, order: { want: [] }, pens: null }, rng()).s;
  assert.equal(bad.money, 0); assert.deepEqual(bad.carry, []); assert.deepEqual(bad.stands.mais, { mais: 16 }); assert.equal(bad.order, null);
});

test('ein einfacher Spieler kommt voran', () => {
  const g = new Sim(null, rng(7)), at = {};
  let p = [-8, 9], job = 0;
  const near = (q, r = 0.3) => Math.hypot(p[0] - q[0], p[1] - q[1]) < r;
  const plan = () => {
    const s = g.s, left = (k) => s.carry.includes(k);
    const pad = g.pads().sort((a, b) => a.left - b.left)[0];
    if (s.cash > 30) return MAP.CASH;
    if (pad && s.money >= pad.left) return [pad.x, pad.z];
    if (g.line().length > 2 && !s.up.clerk) return [MAP.DESK[0], 10.8];
    for (const a in ANIMALS) if (s.pens[a].n && ((left(ANIMALS[a].feed) && s.pens[a].food < 4) || (s.pens[a].out > 4 && g.free > 4))) return MAP.gate(a);
    const k = s.carry.find((c) => g.stock(c) < SHELF);
    if (k && g.free < 4) return [MAP.STANDS[k][0], 12];
    let best = null, v = 0;
    s.fields.forEach((f, i) => { const c = require('../js/sim.js').FIELD_CROPS[i], n = CROPS[c].base * (SHELF - g.stock(c)); if (f.g >= 1 && s.built['field' + i] && n > v && g.free) { v = n; best = MAP.fieldPos(i); } });
    return best || (k ? [MAP.STANDS[k][0], 12] : s.carry.length ? MAP.SILO_SPOT : [MAP.DESK[0], 10.8]);
  };
  let goal = plan();
  for (let t = 0; t < 3600; t += 0.1) {
    g.step(0.1);
    const d = Math.hypot(goal[0] - p[0], goal[1] - p[1]), l = Math.min(d, g.speed * 0.08);
    if (d > 0.1) p = [p[0] + ((goal[0] - p[0]) / d) * l, p[1] + ((goal[1] - p[1]) / d) * l];
    g.act(p[0], p[1], 0.1, d < 0.2);
    if (near(goal) && (job += 0.1) > 1) { job = 0; goal = plan(); }
    for (const b in { ...g.s.built }) at[b] ??= Math.round(t);
    for (const u in g.s.up) if (g.s.up[u]) at[u + g.s.up[u]] ??= Math.round(t);
    assert.ok(g.s.money >= 0 && g.s.carry.length <= g.cap);
  }
  console.log(JSON.stringify(at), 'verdient', Math.round(g.s.stats.earned), 'Kunden', g.s.stats.served, 'Ziel', g.s.quest);
  assert.ok(at.pen_huhn < 420 && at.pen_kuh < 1500 && at.pen_schaf);
});
