/* Start, Spielstand und Zeitschleife */
(function () {
  'use strict';
  const KEY = 'farm-tycoon-v1';
  let blocked = false, wiped = false;
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  const saved = load();
  const sim = new Farm.Sim(saved);
  const konto = window.GamesKonto; // fehlt ohne Internet, dann bleibt alles im Browser
  const save = () => {
    if (wiped || (konto && konto.ruht)) return;
    sim.s.saved = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(sim.s)); blocked = false; if (konto) konto.gespeichert(); } catch { blocked = true; }
  };
  let world;
  try { world = new World(document.getElementById('view'), sim); } catch (err) {
    console.error(err);
    document.getElementById('news').innerHTML = '<div>Dieser Browser kann die 3D-Ansicht nicht starten. Bitte probiere einen aktuellen Browser mit WebGL.</div>';
    return;
  }
  const player = new Player(sim, world);
  world.crowd.player = player;
  const fishing = new Fishing(sim, world, player);
  const ui = new UI(sim, world, player, fishing, () => {
    if (konto && konto.ruht) return;
    // Den leeren Hof wie jeden Spielstand speichern: So ersetzt er beim Neuladen auch den im Konto
    const fresh = new Farm.Sim().s;
    fresh.sound = sim.s.sound; fresh.saved = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(fresh)); if (konto) konto.gespeichert(); } catch { /* war nie gespeichert */ }
    wiped = true;
    location.reload();
  });
  Sound.on = sim.s.sound;
  sim.on((e) => world.react(e));

  const away = (sec) => {
    const r = sim.catchUp(sec);
    ui.shownMoney = sim.s.money;
    if (sec > 120 && fishing.stage === 'off') ui.welcome(r);
  };
  if (saved && sim.s.saved) away((Date.now() - sim.s.saved) / 1000);
  save();
  if (blocked) ui.news('Dieser Browser speichert hier nichts. Dein Hof geht beim Schließen verloren.', false, 7000);

  if (!sim.s.stats.got_weizen) ui.news(matchMedia('(pointer: coarse)').matches ? 'Zieh mit dem Daumen, um zu laufen. Folge dem gelben Pfeil.' : 'Lauf mit WASD, den Pfeiltasten oder gezogener Maus. Folge dem gelben Pfeil.', false, 8000);

  if (konto) konto.spiel({
    id: 'farm-tycoon', schluessel: KEY, leerlauf: 60000,
    beschreibe: (s) => `${Math.floor(s.money).toLocaleString('de-DE')} Münzen`,
    lohnt: (s) => s.stats.earned > 0 || s.quest > 0,
    beiAenderung: () => ui.refresh(true),
  });

  let last = Date.now(), tick = 0, saveT = 0;
  function frame() {
    const now = Date.now(), gone = Math.max(0, (now - last) / 1000);
    last = now;
    if (gone > 5) away(gone); else for (let t = gone; t > 0; t -= 0.1) sim.step(Math.min(0.1, t));
    const dt = Math.min(gone, 0.1);
    fishing.update(dt);
    ui.control();
    player.update(dt, player.questSpot());
    world.update(dt);
    ui.placeMarks();
    ui.countMoney(dt);
    if ((tick += dt) > 0.25) { tick = 0; ui.refresh(); }
    if ((saveT += gone) > 5) { saveT = 0; save(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  addEventListener('resize', () => world.resize());
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  window.game = { sim, world, player, ui, fishing };
})();
