/* Spielregeln ohne Grafik. Läuft im Browser und in Node (für die Tests). */
(function (root) {
  'use strict';

  // Getreide: time = Wachstum in Sekunden, base = Grundpreis pro Stück
  const CROPS = {
    weizen: { name: 'Weizen', seed: 5, time: 18, base: 4, xp: 2, level: 1 },
    mais: { name: 'Mais', seed: 10, time: 35, base: 9, xp: 4, level: 1 },
    gerste: { name: 'Gerste', seed: 18, time: 60, base: 17, xp: 6, level: 3 },
    hafer: { name: 'Hafer', seed: 30, time: 100, base: 29, xp: 9, level: 4 },
    roggen: { name: 'Roggen', seed: 45, time: 180, base: 52, xp: 15, level: 6 },
  };
  const ANIMALS = {
    huhn: { name: 'Huhn', plural: 'Hühner', cost: 40, feed: 'weizen', eats: 1, time: 60, gives: 'ei', level: 2 },
    kuh: { name: 'Kuh', plural: 'Kühe', cost: 260, feed: 'mais', eats: 2, time: 120, gives: 'milch', level: 3 },
    schaf: { name: 'Schaf', plural: 'Schafe', cost: 420, feed: 'hafer', eats: 2, time: 200, gives: 'wolle', level: 5 },
    schwein: { name: 'Schwein', plural: 'Schweine', cost: 600, feed: 'gerste', eats: 2, time: 180, gives: 'trueffel', level: 7 },
  };
  const PRODUCTS = {
    ei: { name: 'Eier', base: 14, xp: 3 },
    milch: { name: 'Milch', base: 62, xp: 7 },
    wolle: { name: 'Wolle', base: 165, xp: 14 },
    trueffel: { name: 'Trüffel', base: 130, xp: 12 },
  };
  // Fische: chance = Häufigkeit, rod = nötige Angel, speed = Schwierigkeit
  const FISH = {
    rotauge: { name: 'Rotauge', base: 10, xp: 3, chance: 46, rod: 0, speed: 0.55, kg: [0.2, 0.9] },
    karpfen: { name: 'Karpfen', base: 22, xp: 6, chance: 30, rod: 0, speed: 0.7, kg: [1.5, 12] },
    forelle: { name: 'Forelle', base: 38, xp: 9, chance: 18, rod: 0, speed: 1, kg: [0.4, 4] },
    zander: { name: 'Zander', base: 70, xp: 14, chance: 13, rod: 1, speed: 1.15, kg: [1, 9] },
    hecht: { name: 'Hecht', base: 120, xp: 22, chance: 9, rod: 2, speed: 1.4, kg: [2, 16] },
    wels: { name: 'Wels', base: 260, xp: 40, chance: 5, rod: 3, speed: 1.6, kg: [8, 60] },
  };
  const ITEMS = {};
  for (const [set, kind] of [[CROPS, 'crop'], [PRODUCTS, 'product'], [FISH, 'fish']])
    for (const id in set) ITEMS[id] = { id, kind, ...set[id] };

  const YIELD = 5;
  const PEN_MAX = 6;
  const FIELD_COST = [0, 0, 0, 80, 160, 320, 600, 1100, 2000];
  const UPGRADES = {
    silo: { name: 'Silo', level: 1, costs: [150, 500, 1500, 4000], values: [60, 120, 220, 400, 700],
      info: (l) => `Platz für ${UPGRADES.silo.values[l]} Waren` },
    rod: { name: 'Angel', level: 1, costs: [120, 500, 1500],
      info: (l) => ['Haselrute mit Schnur', 'Stabile Rute, lockt Zander', 'Hechtrute, lockt Hechte', 'Profirute, lockt den Wels'][l] },
    water: { name: 'Bewässerung', level: 3, costs: [450, 2200],
      info: (l) => ['Nur Regen gießt die Felder', 'Getreide wächst 25 % schneller', 'Getreide wächst 50 % schneller'][l] },
    tractor: { name: 'Traktor', level: 3, costs: [600, 2500, 6000],
      info: (l) => ['Feld für Feld von Hand', 'Alle Felder mit einem Tipp ernten und säen', 'Erntet reife Felder von selbst', 'Erntet und sät von selbst nach'][l] },
    helper: { name: 'Stallhilfe', level: 5, costs: [3500],
      info: (l) => ['Du versorgst die Tiere selbst', 'Füttert und sammelt von selbst'][l] },
  };

  const QUESTS = [
    { text: 'Säe ein Feld mit Weizen', goal: 1, stat: 'sow_weizen', money: 10 },
    { text: 'Ernte reifes Getreide', goal: 1, stat: 'harvests', money: 15 },
    { text: 'Verkaufe Ware auf dem Markt', goal: 1, stat: 'sales', money: 20 },
    { text: 'Ernte 15 Mais', goal: 15, stat: 'got_mais', money: 40 },
    { text: 'Fange einen Fisch im Teich', goal: 1, stat: 'fish', money: 30 },
    { text: 'Kaufe dein erstes Huhn', goal: 1, stat: 'buy_huhn', money: 30 },
    { text: 'Sammle 3 Eier ein', goal: 3, stat: 'got_ei', money: 40 },
    { text: 'Liefere einen Auftrag aus', goal: 1, stat: 'orders', money: 60 },
    { text: 'Kaufe ein viertes Feld', goal: 1, stat: 'fieldsBought', money: 60 },
    { text: 'Vergrößere das Silo', goal: 1, stat: 'up_silo', money: 80 },
    { text: 'Kaufe eine Kuh', goal: 1, stat: 'buy_kuh', money: 120 },
    { text: 'Fange 10 Fische', goal: 10, stat: 'fish', money: 150 },
    { text: 'Kaufe einen Traktor', goal: 1, stat: 'up_tractor', money: 250 },
    { text: 'Liefere 10 Aufträge aus', goal: 10, stat: 'orders', money: 400 },
    { text: 'Kaufe ein Schaf', goal: 1, stat: 'buy_schaf', money: 300 },
    { text: 'Kaufe ein Schwein', goal: 1, stat: 'buy_schwein', money: 500 },
    { text: 'Fange einen Wels', goal: 1, stat: 'got_wels', money: 1500 },
    { text: 'Bewirtschafte alle 9 Felder', goal: 6, stat: 'fieldsBought', money: 2000 },
    { text: 'Verdiene insgesamt 50.000', goal: 50000, stat: 'earned', money: 10000 },
  ];
  const CUSTOMERS = ['Bäckerei Krume', 'Gasthof zur Linde', 'Dorfladen', 'Mühle am Bach', 'Frau Petersen',
    'Schulküche', 'Fischbude Hansen', 'Wochenmarkt', 'Familie Yılmaz', 'Hofcafé'];

  const xpFor = (level) => Math.round(40 * Math.pow(level, 1.6));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function newState() {
    const s = {
      v: 1, money: 60, xp: 0, level: 1, clock: 60,
      fields: Array.from({ length: 9 }, () => ({ crop: null, g: 0 })), owned: 3,
      pens: {}, store: {}, market: {}, marketT: 0,
      up: { silo: 0, rod: 0, water: 0, tractor: 0, helper: 0 },
      seed: 'weizen', orders: [], orderT: 0, orderId: 1, quest: 0, stats: {}, album: {},
      rain: 0, rainIn: 150, sound: true, saved: 0,
    };
    for (const a in ANIMALS) s.pens[a] = { n: 0, fed: 0, t: 0, ready: 0 };
    for (const i in ITEMS) s.market[i] = 1;
    return s;
  }

  class Sim {
    constructor(state, rng = Math.random) {
      this.rng = rng;
      this.s = Sim.repair(state);
      this.listeners = [];
      this.quiet = false;
      while (this.s.orders.length < 3) this.s.orders.push(this.makeOrder());
    }

    // Alte oder unvollständige Spielstände auf die aktuelle Form bringen
    static repair(raw) {
      const s = newState();
      if (!raw || typeof raw !== 'object' || raw.v !== 1) return s;
      const num = (v, d, max = 1e12) => (Number.isFinite(v) && v >= 0 ? Math.min(v, max) : d);
      for (const k of ['money', 'xp', 'clock', 'marketT', 'orderT', 'orderId', 'rain', 'rainIn']) s[k] = num(raw[k], s[k]);
      s.saved = num(raw.saved, 0, 1e15); // Zeitstempel in Millisekunden
      s.level = Math.max(1, Math.floor(num(raw.level, 1, 999)));
      s.owned = clamp(Math.floor(num(raw.owned, 3)), 3, 9);
      s.quest = Math.floor(num(raw.quest, 0, QUESTS.length));
      if (CROPS[raw.seed]) s.seed = raw.seed;
      s.sound = raw.sound !== false;
      s.fields.forEach((f, i) => {
        const r = raw.fields && raw.fields[i];
        if (r && CROPS[r.crop]) { f.crop = r.crop; f.g = num(r.g, 0, 1); }
      });
      for (const a in ANIMALS) {
        const r = (raw.pens && raw.pens[a]) || {};
        s.pens[a] = { n: Math.floor(num(r.n, 0, PEN_MAX)), fed: Math.floor(num(r.fed, 0, PEN_MAX)), t: num(r.t, 0), ready: Math.floor(num(r.ready, 0, PEN_MAX)) };
      }
      for (const i in ITEMS) {
        const n = Math.floor(num(raw.store && raw.store[i], 0));
        if (n) s.store[i] = n;
        s.market[i] = clamp(num(raw.market && raw.market[i], 1), 0.6, 1.5);
        const a = raw.album && raw.album[i];
        if (a && ITEMS[i].kind === 'fish') s.album[i] = { n: num(a.n, 0), max: num(a.max, 0) };
      }
      for (const u in UPGRADES) s.up[u] = Math.floor(num(raw.up && raw.up[u], 0, UPGRADES[u].costs.length));
      for (const k in raw.stats || {}) s.stats[k] = num(raw.stats[k], 0);
      s.orders = (Array.isArray(raw.orders) ? raw.orders : [])
        .filter((o) => o && Array.isArray(o.want) && o.want.length && o.want.every((w) => ITEMS[w[0]] && w[1] > 0) && o.pay > 0)
        .slice(0, 3)
        .map((o) => ({ id: num(o.id, 0), who: String(o.who || CUSTOMERS[0]), want: o.want.map((w) => [w[0], Math.floor(w[1])]), pay: num(o.pay, 1), xp: num(o.xp, 1) }));
      return s;
    }

    on(fn) { this.listeners.push(fn); }
    emit(type, data = {}) { if (!this.quiet) for (const fn of this.listeners) fn({ type, ...data }); }
    fail(text) { this.emit('fail', { text }); return false; }

    // ---- Abfragen ----
    get cap() { return UPGRADES.silo.values[this.s.up.silo]; }
    get used() { return Object.values(this.s.store).reduce((a, b) => a + b, 0); }
    get free() { return this.cap - this.used; }
    have(id) { return this.s.store[id] || 0; }
    price(id) { return Math.max(1, Math.round(ITEMS[id].base * this.s.market[id])); }
    get growth() { return (1 + 0.25 * this.s.up.water) * (this.s.rain > 0 ? 1.5 : 1); }
    fieldLeft(i) { const f = this.s.fields[i]; return f.crop ? ((1 - f.g) * CROPS[f.crop].time) / this.growth : 0; }
    animalCost(a) { return Math.round((ANIMALS[a].cost * Math.pow(1.25, this.s.pens[a].n)) / 5) * 5; }
    nextField() { return this.s.owned < 9 ? FIELD_COST[this.s.owned] : null; }
    penState(a) {
      const p = this.s.pens[a];
      if (!p.n) return 'empty';
      return p.ready ? 'ready' : p.fed ? 'busy' : 'hungry';
    }
    canFeed(a) { return this.have(ANIMALS[a].feed) >= ANIMALS[a].eats * this.s.pens[a].n; }
    questProgress() {
      const q = QUESTS[this.s.quest];
      return q ? { ...q, have: Math.min(q.goal, Math.floor(this.s.stats[q.stat] || 0)) } : null;
    }

    // ---- Buchhaltung ----
    count(stat, n = 1) { this.s.stats[stat] = (this.s.stats[stat] || 0) + n; this.checkQuest(); }
    earn(n) { this.s.money += n; this.count('earned', n); }
    pay(n) {
      if (this.s.money < n) return this.fail('Dafür reicht das Geld noch nicht.');
      this.s.money -= n;
      return true;
    }
    put(id, n) { this.s.store[id] = this.have(id) + n; this.count('got_' + id, n); }
    take(id, n) { this.s.store[id] -= n; if (!this.s.store[id]) delete this.s.store[id]; }
    addXp(n) {
      this.s.xp += n;
      while (this.s.xp >= xpFor(this.s.level)) {
        this.s.xp -= xpFor(this.s.level);
        this.s.level++;
        const bonus = this.s.level * 20;
        this.s.money += bonus;
        const news = [];
        for (const set of [CROPS, ANIMALS, UPGRADES]) for (const k in set) if (set[k].level === this.s.level) news.push(set[k].plural || set[k].name);
        this.emit('level', { level: this.s.level, bonus, news });
      }
    }
    checkQuest() {
      let q;
      while ((q = QUESTS[this.s.quest]) && (this.s.stats[q.stat] || 0) >= q.goal) {
        this.s.quest++;
        this.s.money += q.money;
        this.emit('quest', { text: q.text, money: q.money });
      }
    }

    // ---- Felder ----
    sow(i, crop = this.s.seed) {
      const f = this.s.fields[i], c = CROPS[crop];
      if (i >= this.s.owned || f.crop) return false;
      if (c.level > this.s.level) return this.fail(`${c.name} gibt es ab Stufe ${c.level}.`);
      if (this.s.money < c.seed) return this.fail(`${c.name}-Saat kostet ${c.seed}. Verkaufe etwas oder geh angeln.`);
      this.s.money -= c.seed;
      f.crop = crop; f.g = 0;
      this.emit('sow', { field: i, crop });
      this.count('sow_' + crop);
      return true;
    }
    harvest(i) {
      const f = this.s.fields[i];
      if (!f.crop || f.g < 1) return false;
      if (this.free < YIELD) return this.fail('Das Silo ist voll. Verkaufe etwas auf dem Markt.');
      const crop = f.crop;
      f.crop = null; f.g = 0;
      this.emit('harvest', { field: i, item: crop, n: YIELD });
      this.put(crop, YIELD);
      this.count('harvests');
      this.addXp(CROPS[crop].xp);
      return true;
    }
    harvestAll() {
      let n = 0;
      for (let i = 0; i < this.s.owned; i++) {
        const f = this.s.fields[i];
        if (f.crop && f.g >= 1) { if (!this.harvest(i)) break; n++; }
      }
      return n;
    }
    sowAll() {
      let n = 0;
      for (let i = 0; i < this.s.owned; i++) if (!this.s.fields[i].crop) { if (!this.sow(i)) break; n++; }
      return n;
    }
    buyField() {
      const cost = this.nextField();
      if (cost === null || !this.pay(cost)) return false;
      this.s.owned++;
      this.emit('field', { field: this.s.owned - 1 });
      this.count('fieldsBought');
      return true;
    }

    // ---- Tiere ----
    buyAnimal(a) {
      const p = this.s.pens[a], d = ANIMALS[a];
      if (d.level > this.s.level) return this.fail(`${d.plural} gibt es ab Stufe ${d.level}.`);
      if (p.n >= PEN_MAX) return this.fail('Dieses Gehege ist voll.');
      if (!this.pay(this.animalCost(a))) return false;
      p.n++;
      this.emit('animal', { animal: a });
      this.count('buy_' + a);
      return true;
    }
    feed(a) {
      const p = this.s.pens[a], d = ANIMALS[a], need = d.eats * p.n;
      if (this.penState(a) !== 'hungry') return false;
      if (!this.canFeed(a)) return this.fail(`${d.plural} brauchen ${need} ${CROPS[d.feed].name}, du hast ${this.have(d.feed)}.`);
      this.take(d.feed, need);
      p.fed = p.n; p.t = 0;
      this.emit('feed', { animal: a });
      return true;
    }
    collect(a) {
      const p = this.s.pens[a], id = ANIMALS[a].gives;
      if (!p.ready) return false;
      if (this.free < p.ready) return this.fail('Das Silo ist voll. Verkaufe etwas auf dem Markt.');
      const n = p.ready;
      p.ready = 0;
      this.emit('collect', { animal: a, item: id, n });
      this.put(id, n);
      this.addXp(PRODUCTS[id].xp * n);
      return true;
    }

    // ---- Angeln ----
    rollFish() {
      const list = Object.keys(FISH).filter((f) => FISH[f].rod <= this.s.up.rod);
      const weight = (f) => FISH[f].chance * (FISH[f].rod ? 1 + 0.5 * (this.s.up.rod - FISH[f].rod) : 1);
      let r = this.rng() * list.reduce((a, f) => a + weight(f), 0), id = list[0];
      for (const f of list) { id = f; r -= weight(f); if (r <= 0) break; }
      const [a, b] = FISH[id].kg, u = this.rng();
      return { id, kg: Math.round((a + (b - a) * u * u) * 10) / 10 };
    }
    landFish({ id, kg }) {
      if (this.free < 1) return this.fail('Das Silo ist voll. Der Fisch darf zurück ins Wasser.');
      const a = this.s.album[id] || (this.s.album[id] = { n: 0, max: 0 });
      const record = kg > a.max;
      a.n++; a.max = Math.max(a.max, kg);
      this.emit('fish', { item: id, n: 1, kg, record });
      this.put(id, 1);
      this.count('fish');
      this.addXp(FISH[id].xp);
      return true;
    }

    // ---- Handel ----
    sell(id, n) {
      n = Math.min(n, this.have(id));
      if (n < 1) return false;
      const sum = n * this.price(id);
      this.take(id, n);
      this.s.market[id] = Math.max(0.6, this.s.market[id] * (1 - 0.006 * n)); // viel Angebot drückt den Preis
      this.emit('sell', { item: id, n, sum });
      this.earn(sum);
      this.count('sales');
      return true;
    }
    available() {
      const l = this.s.level;
      const list = Object.keys(CROPS).filter((c) => CROPS[c].level <= l);
      for (const a in ANIMALS) if (this.s.pens[a].n) list.push(ANIMALS[a].gives);
      if (this.s.stats.fish) for (const f in FISH) if (FISH[f].rod <= this.s.up.rod && FISH[f].chance >= 13) list.push(f);
      return list;
    }
    makeOrder() {
      const pool = this.available(), want = [];
      const kinds = Math.min(pool.length, this.s.level < 3 ? 1 : 1 + Math.floor(this.rng() * 2.4));
      while (want.length < kinds) {
        const id = pool.splice(Math.floor(this.rng() * pool.length), 1)[0], k = ITEMS[id].kind;
        const max = k === 'crop' ? 6 + this.s.level * 2 : k === 'fish' ? 2 : 2 + Math.min(6, this.s.level / 2);
        want.push([id, Math.max(1, Math.round(max * (0.5 + this.rng() * 0.5)))]);
      }
      const worth = want.reduce((a, [id, n]) => a + ITEMS[id].base * n, 0);
      return { id: this.s.orderId++, who: CUSTOMERS[Math.floor(this.rng() * CUSTOMERS.length)], want,
        pay: Math.round(worth * (1.5 + this.rng() * 0.4)) + 5, xp: 6 + Math.round(Math.sqrt(worth) * 1.4) };
    }
    canDeliver(o) { return o.want.every(([id, n]) => this.have(id) >= n); }
    deliver(id) {
      const i = this.s.orders.findIndex((o) => o.id === id), o = this.s.orders[i];
      if (!o) return false;
      if (!this.canDeliver(o)) return this.fail('Für diesen Auftrag fehlt noch Ware.');
      for (const [item, n] of o.want) this.take(item, n);
      this.s.orders[i] = this.makeOrder();
      this.emit('deliver', { sum: o.pay, who: o.who });
      this.earn(o.pay);
      this.count('orders');
      this.addXp(o.xp);
      return true;
    }
    // Ein abgelehnter Auftrag macht sofort Platz, danach ist 45 Sekunden Pause
    skipOrder(id) {
      if (this.s.orderT > 0) return this.fail(`Neue Aufträge gibt es in ${Math.ceil(this.s.orderT)} Sekunden.`);
      const i = this.s.orders.findIndex((o) => o.id === id);
      if (i < 0) return false;
      this.s.orders[i] = this.makeOrder();
      this.s.orderT = 45;
      this.emit('skip');
      return true;
    }
    upgrade(u) {
      const d = UPGRADES[u], l = this.s.up[u];
      if (l >= d.costs.length) return false;
      if (d.level > this.s.level) return this.fail(`${d.name} gibt es ab Stufe ${d.level}.`);
      if (!this.pay(d.costs[l])) return false;
      this.s.up[u]++;
      this.emit('upgrade', { up: u, level: l + 1 });
      this.count('up_' + u);
      return true;
    }

    // ---- Zeit ----
    step(dt) {
      const s = this.s;
      s.clock += dt;
      if (s.rain > 0) { s.rain = Math.max(0, s.rain - dt); if (!s.rain) { s.rainIn = 140 + this.rng() * 160; this.emit('rain', { on: false }); } }
      else if ((s.rainIn -= dt) <= 0) { s.rain = 35 + this.rng() * 25; this.emit('rain', { on: true }); }
      const speed = this.growth;
      for (let i = 0; i < s.owned; i++) {
        const f = s.fields[i];
        if (!f.crop || f.g >= 1) continue;
        f.g = Math.min(1, f.g + (dt * speed) / CROPS[f.crop].time);
        if (f.g >= 1) this.emit('ripe', { field: i });
      }
      for (const a in ANIMALS) {
        const p = s.pens[a];
        if (!p.fed) continue;
        p.t += dt;
        if (p.t >= ANIMALS[a].time) { p.ready = p.fed; p.fed = 0; p.t = 0; this.emit('ready', { animal: a }); }
      }
      if (s.up.tractor >= 2) for (let i = 0; i < s.owned; i++) {
        const f = s.fields[i], crop = f.crop;
        if (crop && f.g >= 1 && this.free >= YIELD) {
          this.harvest(i);
          if (s.up.tractor >= 3 && s.money >= CROPS[crop].seed) this.sow(i, crop);
        }
      }
      if (s.up.helper) for (const a in ANIMALS) {
        const p = s.pens[a];
        if (p.ready && this.free >= p.ready) this.collect(a);
        if (this.penState(a) === 'hungry' && this.canFeed(a)) this.feed(a);
      }
      s.orderT = Math.max(0, s.orderT - dt);
      s.marketT += dt;
      while (s.marketT >= 20) {
        s.marketT -= 20;
        for (const i in ITEMS) s.market[i] = clamp(s.market[i] + (1 - s.market[i]) * 0.12 + (this.rng() - 0.5) * 0.18, 0.6, 1.5);
        this.emit('market');
      }
    }
    // Zeit nachholen, während das Spiel zu war (höchstens 8 Stunden)
    catchUp(seconds) {
      const total = clamp(seconds, 0, 8 * 3600), money = this.s.money, before = { ...this.s.store };
      this.quiet = true;
      for (let t = total; t > 0; t -= 1) this.step(Math.min(1, t));
      this.quiet = false;
      const gained = {};
      for (const i in this.s.store) if (this.have(i) > (before[i] || 0)) gained[i] = this.have(i) - (before[i] || 0);
      return { seconds: total, gained, money: this.s.money - money };
    }
  }

  root.Farm = { Sim, newState, CROPS, ANIMALS, PRODUCTS, FISH, ITEMS, UPGRADES, QUESTS, YIELD, PEN_MAX, xpFor, clamp };
  if (typeof module !== 'undefined') module.exports = root.Farm;
})(typeof window !== 'undefined' ? window : globalThis);
