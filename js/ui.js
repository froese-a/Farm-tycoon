/* Anzeigen, Fenster und Eingaben */
(function () {
  'use strict';
  const { CROPS, ANIMALS, FISH, ITEMS, UPGRADES, QUESTS, YIELD, PEN_MAX, xpFor } = Farm;
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => Math.floor(n).toLocaleString('de-DE');
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const dur = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} Std. ${Math.floor((s % 3600) / 60)} Min.` : s >= 60 ? `${Math.floor(s / 60)} Min.${Math.floor(s % 60) ? ` ${Math.floor(s % 60)} Sek.` : ''}` : `${Math.ceil(s)} Sek.`);
  const coin = (n) => `${icon('muenze')}${fmt(n)}`;
  const put = (el, html) => { if (el._h !== html) { el._h = html; el.innerHTML = html; } };

  class UI {
    constructor(sim, world, fishing, onReset) {
      Object.assign(this, { sim, world, fishing, onReset, tab: null, pen: null, down: false, sureReset: false, shownMoney: sim.s.money });
      this.buildMarks();
      this.bindStage();
      document.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (b) this.act(b.dataset.act, b.dataset.arg, b.dataset.n);
      });
      document.addEventListener('pointerdown', () => { this.down = true; Sound.start(); }, true);
      for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => setTimeout(() => (this.down = false), 60), true);
      addEventListener('keydown', (e) => this.key(e));
      sim.on((e) => this.react(e));
      this.refresh();
    }

    // ---- Befehle ----
    act(a, arg, n) {
      const g = this.sim;
      if (a !== 'reset') this.sureReset = false;
      if (a === 'open') this.tab === arg ? this.close() : this.open(arg);
      if (a === 'close') this.close();
      if (a === 'seed') { const c = CROPS[arg]; if (c.level > g.s.level) g.fail(`${c.name} gibt es ab Stufe ${c.level}.`); else g.s.seed = arg; }
      if (a === 'all') this.all();
      if (a === 'fish') { this.close(); this.fishing.open(); }
      if (a === 'fishEnd') this.fishing.close();
      if (a === 'sell') g.sell(arg, n === 'all' ? Infinity : +n);
      if (a === 'deliver') g.deliver(+arg);
      if (a === 'skip') g.skipOrder(+arg);
      if (a === 'upgrade') g.upgrade(arg);
      if (a === 'field') g.buyField();
      if (a === 'animal') g.buyAnimal(arg);
      if (a === 'feed') g.feed(arg);
      if (a === 'collect') g.collect(arg);
      if (a === 'sound') { g.s.sound = Sound.on = !g.s.sound; Sound.play('collect'); }
      if (a === 'reset') { if (this.sureReset) return this.onReset(); this.sureReset = true; }
      this.refresh(true);
    }
    all() {
      const g = this.sim, ripe = g.s.fields.some((f, i) => i < g.s.owned && f.crop && f.g >= 1);
      if (ripe) g.harvestAll(); else g.sowAll();
    }
    tap(hit) {
      const g = this.sim, s = g.s;
      if (!hit) return this.close();
      if (hit.type === 'field') {
        const f = s.fields[hit.i];
        if (hit.i >= s.owned) { if (hit.i === s.owned) g.buyField(); else g.fail('Kaufe zuerst das Feld mit dem Preisschild.'); }
        else if (!f.crop) g.sow(hit.i);
        else if (f.g >= 1) g.harvest(hit.i);
        else this.news(`${CROPS[f.crop].name}: noch ${dur(g.fieldLeft(hit.i))} bis zur Ernte`);
      }
      if (hit.type === 'pen') {
        const st = g.penState(hit.a);
        if (st === 'ready') g.collect(hit.a);
        else if (st === 'hungry' && g.canFeed(hit.a)) g.feed(hit.a);
        else this.open('gehege', hit.a);
      }
      if (hit.type === 'pond') this.act('fish');
      if (hit.type === 'market') this.open('markt');
      if (hit.type === 'orders') this.open('auftraege');
      if (hit.type === 'build') this.open('ausbau');
      this.refresh(true);
    }
    key(e) {
      if (this.fishing.stage !== 'off') { if (e.key === 'Escape') this.fishing.close(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const move = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
      if (e.key === 'Escape') this.close();
      else if (move && !e.target.closest('#sheet, #seeds')) { this.world.panBy(...move); e.preventDefault(); }
      else if (e.key === '+') this.world.zoomBy(0.85);
      else if (e.key === '-') this.world.zoomBy(1.18);
      else if (/^[1-5]$/.test(e.key)) this.act('seed', Object.keys(CROPS)[e.key - 1]);
    }
    bindStage() {
      const stage = $('stage'), touch = new Map();
      let moved = 0, start = null, gap = 0;
      stage.addEventListener('pointerdown', (e) => {
        if (this.fishing.stage !== 'off' || (e.button && e.pointerType === 'mouse')) return;
        touch.set(e.pointerId, [e.clientX, e.clientY]);
        stage.setPointerCapture(e.pointerId);
        if (touch.size === 1) { moved = 0; start = e.target.closest('.mark'); } else { moved = 99; gap = 0; }
      });
      stage.addEventListener('pointermove', (e) => {
        const p = touch.get(e.pointerId);
        if (!p) return;
        const dx = e.clientX - p[0], dy = e.clientY - p[1];
        p[0] = e.clientX; p[1] = e.clientY;
        moved += Math.abs(dx) + Math.abs(dy);
        if (moved > 9) this.world.panBy(dx / touch.size, dy / touch.size);
        if (touch.size === 2) {
          const [a, b] = [...touch.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
          if (gap && d) this.world.zoomBy(gap / d);
          gap = d;
        }
      });
      const end = (e) => {
        if (!touch.delete(e.pointerId) || e.type === 'pointercancel' || touch.size || moved > 9) return;
        this.tap(start ? start._hit : this.world.pick(e.clientX, e.clientY));
      };
      stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
      stage.addEventListener('wheel', (e) => { e.preventDefault(); if (this.fishing.stage === 'off') this.world.zoomBy(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022)); }, { passive: false });
      // Tastatur und Bedienhilfen: Klick ohne Zeiger
      stage.addEventListener('click', (e) => { const m = e.target.closest('.mark'); if (m && e.detail === 0) this.tap(m._hit); });
    }

    // ---- Schilder in der Landschaft ----
    buildMarks() {
      const add = (hit, pos, y) => {
        const el = document.createElement('button');
        el._hit = hit; el._pos = pos.clone().setY(y); el.className = 'mark';
        $('marks').append(el);
        return el;
      };
      this.fieldMarks = Array.from({ length: 9 }, (_, i) => add({ type: 'field', i }, World.fieldPos(i), 1.6));
      this.penMarks = {};
      for (const a in ANIMALS) this.penMarks[a] = add({ type: 'pen', a }, this.world.place(a), 2.6);
    }
    mark(el, cls, html, label) {
      el.hidden = !cls;
      if (!cls) return;
      if (el.className !== 'mark ' + cls) el.className = 'mark ' + cls;
      put(el, `<span>${html}</span>`);
      if (el._l !== label) { el._l = label; el.setAttribute('aria-label', label); }
    }
    marks() {
      const g = this.sim, s = g.s;
      this.fieldMarks.forEach((el, i) => {
        const f = s.fields[i], no = `Feld ${i + 1}`;
        if (i > s.owned) this.mark(el, '');
        else if (i === s.owned) this.mark(el, s.money < g.nextField() ? 'buy poor' : 'buy', coin(g.nextField()), `Feld kaufen für ${g.nextField()}`);
        else if (!f.crop) this.mark(el, 'idle', icon('plus'), `${no}: ${CROPS[s.seed].name} säen`);
        else if (f.g >= 1) this.mark(el, 'ready', icon(f.crop), `${no}: ${CROPS[f.crop].name} ernten`);
        else this.mark(el, 'grow', `<i style="width:${Math.round(f.g * 20) * 5}%"></i>`, `${no}: ${CROPS[f.crop].name} wächst`);
      });
      for (const a in ANIMALS) {
        const el = this.penMarks[a], d = ANIMALS[a], p = s.pens[a], st = g.penState(a);
        if (d.level > s.level) this.mark(el, 'buy poor', `&nbsp;Stufe ${d.level}`, `${d.plural} ab Stufe ${d.level}`);
        else if (st === 'empty') this.mark(el, s.money < d.cost ? 'buy poor' : 'buy', coin(d.cost), `Erstes Tier kaufen: ${d.name}`);
        else if (st === 'ready') this.mark(el, 'ready', icon(d.gives), `${ITEMS[d.gives].name} einsammeln`);
        else if (st === 'hungry') this.mark(el, 'need', icon(d.feed), `${d.plural} mit ${CROPS[d.feed].name} füttern`);
        else this.mark(el, 'grow', `<i style="width:${Math.round((p.t / d.time) * 20) * 5}%"></i>`, `${d.plural} sind satt`);
      }
    }
    placeMarks() {
      const o = {}, k = Math.max(0.72, Math.min(1.15, 52 / this.world.view.dist * Math.min(1, this.world.h / 640)));
      for (const el of [...this.fieldMarks, ...Object.values(this.penMarks)]) {
        if (el.hidden) continue;
        this.world.project(el._pos, o);
        el.style.transform = `translate(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px) translate(-50%,-50%) scale(${k.toFixed(3)})`;
      }
    }
    float(pos, html) {
      const o = this.world.project(pos, {}), el = document.createElement('div');
      el.className = 'float'; el.style.left = o.x + 'px'; el.style.top = o.y - 20 + 'px'; el.innerHTML = html;
      $('floats').append(el);
      setTimeout(() => el.remove(), 1250);
    }
    news(html, good = false, ms = 2600) {
      const box = $('news'), el = document.createElement('div');
      if (good) el.className = 'good'; else box.querySelectorAll(':scope > div:not(.good)').forEach((x) => x.remove());
      el.innerHTML = html;
      box.append(el);
      while (box.children.length > 2) box.firstChild.remove();
      setTimeout(() => el.remove(), ms);
    }
    react(e) {
      const at = (v, y = 2) => v.clone().setY(y);
      if (['sow', 'harvest', 'collect', 'feed', 'sell', 'deliver', 'upgrade', 'level', 'fish', 'fail'].includes(e.type)) Sound.play(e.type);
      if (e.type === 'field' || e.type === 'animal') Sound.play('upgrade');
      if (e.type === 'harvest') this.float(at(World.fieldPos(e.field)), `+${e.n}${icon(e.item)}`);
      if (e.type === 'collect') this.float(at(this.world.place(e.animal)), `+${e.n}${icon(e.item)}`);
      if (e.type === 'sell') this.float(at(this.world.place('stall'), 3), `+${coin(e.sum)}`);
      if (e.type === 'sell' && this.tab) this.news(`${e.n} ${ITEMS[e.item].name} verkauft für ${fmt(e.sum)}`);
      if (e.type === 'deliver') this.news(`<b>Auftrag geliefert</b>${esc(e.who)} zahlt ${fmt(e.sum)}`, true);
      if (e.type === 'fail') this.news(esc(e.text));
      if (e.type === 'level') this.news(`<b>Stufe ${e.level} erreicht</b>${e.news.length ? `Neu: ${e.news.join(', ')}. ` : ''}${e.bonus} Münzen geschenkt`, true, 5000);
      if (e.type === 'quest') this.news(`<b>Ziel geschafft</b>${esc(e.text)}: ${fmt(e.money)} Münzen`, true, 4000);
      if (e.type === 'rain' && e.on) this.news('Es regnet. Das Getreide wächst jetzt schneller.');
    }

    // ---- Kopf, Fuß, Fenster ----
    refresh(now = false) {
      const g = this.sim, s = g.s;
      this.marks();
      const text = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
      text('levelNo', String(s.level)); text('storeNo', `${g.used}/${g.cap}`);
      $('xpBar').style.width = Math.min(100, (s.xp / xpFor(s.level)) * 100) + '%';
      $('storeBar').style.width = Math.min(100, (g.used / g.cap) * 100) + '%';
      $('storage').classList.toggle('full', g.free < YIELD);
      const q = g.questProgress();
      $('quest').hidden = !q;
      const open = s.orders.filter((o) => g.canDeliver(o)).length;
      $('orderDot').hidden = !open; text('orderDot', String(open));
      document.querySelectorAll('#nav [data-arg]').forEach((b) => b.classList.toggle('on', b.dataset.arg === this.tab));
      if (this.down && !now) return; // nichts unter dem Finger austauschen
      if (q) put($('quest'), `${iconSpan('ziel')}<span>${q.text}${q.goal > 1 ? ` (${fmt(q.have)}/${fmt(q.goal)})` : ''}<b>+${fmt(q.money)}</b></span>`);
      this.keepFocus($('seeds'), Object.entries(CROPS).map(([id, c], i) => {
        const lock = c.level > s.level;
        return `<button class="seed${lock ? ' locked' : ''}" role="radio" aria-checked="${s.seed === id}" data-act="seed" data-arg="${id}" title="Wächst ${dur(c.time)}, Taste ${i + 1}">${iconSpan(id)}${c.name}<small>${lock ? `Stufe ${c.level}` : coin(c.seed)}</small></button>`;
      }).join(''));
      const ripe = s.fields.some((f, i) => i < s.owned && f.crop && f.g >= 1), empty = s.fields.some((f, i) => i < s.owned && !f.crop);
      $('all').hidden = !s.up.tractor || !(ripe || empty);
      put($('all'), `${icon('traktor')}${ripe ? 'Alles ernten' : 'Alles säen'}`);
      if (this.tab) this.keepFocus($('sheetBody'), this[this.tab]());
    }
    keepFocus(el, html) {
      if (el._h === html) return;
      const f = el.contains(document.activeElement) ? document.activeElement.dataset : null, top = el.scrollTop;
      put(el, html);
      el.scrollTop = top;
      if (f && f.act) { const b = [...el.querySelectorAll('[data-act]')].find((x) => x.dataset.act === f.act && x.dataset.arg === f.arg && x.dataset.n === f.n); if (b) b.focus({ preventScroll: true }); }
    }
    countMoney(dt) {
      const m = this.sim.s.money, d = m - this.shownMoney;
      this.shownMoney = Math.abs(d) < 1 ? m : this.shownMoney + d * Math.min(1, dt * 10);
      const t = fmt(this.shownMoney + 0.5);
      if ($('moneyNo').textContent !== t) $('moneyNo').textContent = t;
    }
    open(tab, pen = null) {
      this.tab = tab; this.pen = pen;
      $('sheetTitle').textContent = { markt: 'Markt', auftraege: 'Aufträge', ausbau: 'Ausbau', buch: 'Hofbuch', gehege: pen && ANIMALS[pen].plural, zurueck: 'Willkommen zurück' }[tab];
      const re = $('sheet').hidden;
      $('sheet').hidden = false;
      this.refresh(true);
      $('sheetBody').scrollTop = 0;
      if (re) { this.before = document.activeElement; document.querySelector('#sheet .head button').focus({ preventScroll: true }); }
    }
    close() {
      if (!this.tab) return;
      this.tab = null;
      $('sheet').hidden = true;
      if (this.before && this.before.isConnected) this.before.focus({ preventScroll: true });
      this.refresh(true);
    }
    buy(act, arg, cost, label = '') {
      const ok = this.sim.s.money >= cost;
      return `<button class="btn${ok ? '' : ' no'}" data-act="${act}" data-arg="${arg}" aria-label="${label} für ${fmt(cost)}">${coin(cost)}</button>`;
    }
    markt() {
      const g = this.sim, ids = Object.keys(ITEMS).filter((i) => g.have(i));
      const feeds = Object.values(ANIMALS).reduce((m, a, i) => { const n = g.s.pens[Object.keys(ANIMALS)[i]].n; if (n) m[a.feed] = n * a.eats; return m; }, {});
      const row = (id) => {
        const p = g.price(id), pc = Math.round((g.s.market[id] - 1) * 100), n = g.have(id);
        const trend = pc > 3 ? `<span class="up">+${pc} %</span>` : pc < -3 ? `<span class="down">−${-pc} %</span>` : 'normal';
        return `<div class="item">${iconSpan(id)}<div><strong>${n} ${ITEMS[id].name}</strong><small>Preis ${p}, ${trend}${feeds[id] ? `<br>Futter pro Runde: ${feeds[id]}` : ''}</small></div>
          <button class="btn light" data-act="sell" data-arg="${id}" data-n="1" aria-label="1 ${ITEMS[id].name} verkaufen">1</button><button class="btn" data-act="sell" data-arg="${id}" data-n="all" aria-label="Alle ${ITEMS[id].name} verkaufen">Alle ${coin(p * n)}</button></div>`;
      };
      const none = Object.keys(ITEMS).filter((i) => !g.have(i) && (g.s.stats['got_' + i] || 0));
      return `<p>Preise ändern sich laufend. Wer viel auf einmal verkauft, drückt den Preis, danach erholt er sich wieder.</p>
        ${ids.length ? ids.map(row).join('') : '<h3>Dein Silo ist leer</h3><p>Ernte Getreide, sammle bei den Tieren ein oder geh angeln.</p>'}
        ${none.length ? `<h3>Gerade nicht auf Lager</h3>${none.map((id) => { const pc = Math.round((g.s.market[id] - 1) * 100); return `<div class="item">${iconSpan(id)}<div><strong>${ITEMS[id].name}</strong><small>Preis ${g.price(id)}, ${pc > 3 ? `<span class="up">+${pc} %</span>` : pc < -3 ? `<span class="down">−${-pc} %</span>` : 'normal'}</small></div></div>`; }).join('')}` : ''}`;
    }
    auftraege() {
      const g = this.sim, wait = Math.ceil(g.s.orderT);
      return `<p>Aufträge bringen mehr als der Markt und viel Erfahrung.</p>` + g.s.orders.map((o) => {
        const ok = g.canDeliver(o);
        return `<div class="order"><h3>${esc(o.who)}</h3><div class="want">${o.want.map(([id, n]) => `<span class="${g.have(id) >= n ? 'ok' : ''}">${icon(id)}${g.have(id)}/${n} ${ITEMS[id].name}</span>`).join('')}</div>
          <div class="row"><button class="btn${ok ? '' : ' no'}" data-act="deliver" data-arg="${o.id}">Liefern ${coin(o.pay)}</button><button class="btn light" data-act="skip" data-arg="${o.id}">${wait ? `Ablehnen (${wait})` : 'Ablehnen'}</button></div></div>`;
      }).join('');
    }
    ausbau() {
      const g = this.sim, s = g.s, next = g.nextField();
      const up = (u) => {
        const d = UPGRADES[u], l = s.up[u], full = l >= d.costs.length, lock = d.level > s.level;
        return `<div class="item">${iconSpan(u)}<div><strong>${d.name}${l ? ` ${l}` : ''}</strong><small>Jetzt: ${d.info(l)}${full ? '' : `<br>Neu: ${d.info(l + 1)}`}</small></div>${full ? '<span class="up">Fertig</span>' : lock ? `<span class="btn no">Stufe ${d.level}</span>` : this.buy('upgrade', u, d.costs[l], `${d.name} ausbauen`)}</div>`;
      };
      const animal = (a) => {
        const d = ANIMALS[a], n = s.pens[a].n, lock = d.level > s.level;
        return `<div class="item">${iconSpan(a)}<div><strong>${d.plural} ${n}/${PEN_MAX}</strong><small>${CROPS[d.feed].name} wird zu ${ITEMS[d.gives].name}</small></div>${n >= PEN_MAX ? '<span class="up">Voll</span>' : lock ? `<span class="btn no">Stufe ${d.level}</span>` : this.buy('animal', a, g.animalCost(a), `${d.name} kaufen`)}</div>`;
      };
      return `<h3>Land und Technik</h3><div class="item">${iconSpan('feld')}<div><strong>Felder ${s.owned}/9</strong><small>Jedes Feld bringt ${YIELD} Getreide pro Ernte</small></div>${next === null ? '<span class="up">Fertig</span>' : this.buy('field', '', next, 'Feld kaufen')}</div>
        ${Object.keys(UPGRADES).map(up).join('')}<h3>Tiere</h3>${Object.keys(ANIMALS).map(animal).join('')}`;
    }
    gehege() {
      const a = this.pen, g = this.sim, d = ANIMALS[a], p = g.s.pens[a], st = g.penState(a), lock = d.level > g.s.level, need = d.eats * p.n;
      const say = lock ? `Ab Stufe ${d.level}` : { empty: 'Noch keine Tiere', ready: `${p.ready} ${ITEMS[d.gives].name} fertig`, hungry: 'Haben Hunger', busy: `Noch ${dur(d.time - p.t)}` }[st];
      const full = p.n >= PEN_MAX;
      return `<div class="pen">${iconSpan(a)}<div><b>${say}</b><br>${p.n} von ${PEN_MAX} Plätzen belegt</div></div>
        <div class="item">${iconSpan(d.feed)}<div><strong>Futter: ${d.eats} ${CROPS[d.feed].name} pro Tier</strong><small>Du hast ${g.have(d.feed)}${need ? `, gebraucht werden ${need}` : ''}</small></div>${st === 'hungry' ? `<button class="btn${g.canFeed(a) ? '' : ' no'}" data-act="feed" data-arg="${a}">Füttern</button>` : ''}</div>
        <div class="item">${iconSpan(d.gives)}<div><strong>Bringt 1 ${ITEMS[d.gives].name} pro Tier</strong><small>Alle ${dur(d.time)}, Preis zurzeit ${g.price(d.gives)}</small></div>${st === 'ready' ? `<button class="btn" data-act="collect" data-arg="${a}">Sammeln</button>` : ''}</div>
        <div class="item">${iconSpan(a)}<div><strong>${d.name} kaufen</strong><small>Jedes weitere Tier wird teurer</small></div>${lock ? `<span class="btn no">Stufe ${d.level}</span>` : full ? '<span class="up">Voll</span>' : this.buy('animal', a, g.animalCost(a), `${d.name} kaufen`)}</div>`;
    }
    buch() {
      const g = this.sim, s = g.s, q = g.questProgress(), n = (k) => fmt(s.stats[k] || 0);
      return `<h3>${q ? `Ziel ${s.quest + 1} von ${QUESTS.length}` : 'Alle Ziele geschafft'}</h3><p>${q ? `${q.text} (${fmt(q.have)}/${fmt(q.goal)}). Belohnung: ${fmt(q.money)} Münzen` : 'Dein Hof ist der schönste weit und breit.'}</p>
        <h3>Fischalbum</h3><div class="album">${Object.keys(FISH).map((f) => { const a = s.album[f]; return `<div class="${a ? '' : 'unseen'}">${icon(f)}${a ? FISH[f].name : 'Unbekannt'}<small>${a ? `${fmt(a.n)}-mal, bis ${a.max.toLocaleString('de-DE')} kg` : FISH[f].rod ? `ab Angel ${FISH[f].rod}` : 'noch nicht gefangen'}</small></div>`; }).join('')}</div>
        <h3>Dein Hof in Zahlen</h3><p>Münzen verdient: ${n('earned')}<br>Ernten: ${n('harvests')}<br>Aufträge geliefert: ${n('orders')}<br>Fische gefangen: ${n('fish')}</p>
        <h3>So geht es</h3><p>Saatgut unten wählen und auf ein freies Feld tippen. Reife Felder und Gehege tragen ein gelbes Schild. Ziehen verschiebt den Hof, zwei Finger oder das Mausrad zoomen. Dein Hof wächst bis zu 8 Stunden weiter, wenn das Spiel zu ist.</p>
        <h3>Einstellungen</h3><div class="row"><button class="btn light" data-act="sound">Ton ist ${s.sound ? 'an' : 'aus'}</button><button class="btn ${this.sureReset ? 'warn' : 'light'}" data-act="reset">${this.sureReset ? 'Wirklich alles löschen?' : 'Neu anfangen'}</button></div>`;
    }
    zurueck() {
      const r = this.away, items = Object.entries(r.gained);
      return `<p>Du warst ${dur(r.seconds)} weg. So lange hat dein Hof weitergearbeitet.</p>${items.map(([id, n]) => `<div class="item">${iconSpan(id)}<div><strong>+${fmt(n)} ${ITEMS[id].name}</strong></div></div>`).join('')}<p></p><button class="btn" data-act="close">An die Arbeit</button>`;
    }
    welcome(r) { this.away = r; this.open('zurueck'); }
  }
  window.UI = UI;
})();
