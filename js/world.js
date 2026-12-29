/* Der Hof in 3D: Aufbau der Szene, Kamera, Tageslicht, Regen, Bewegung. */
(function () {
  'use strict';
  const T = THREE, M = Models, { CROPS, ANIMALS, MAP, FIELD_CROPS, cropOf, YIELD, clamp } = Farm;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let seedN = 11;
  const rnd = () => ((seedN = (seedN * 16807) % 2147483647) / 2147483647); // Landschaft immer gleich

  const FIELD = 5.2;
  const fieldPos = (i) => { const [x, z] = MAP.fieldPos(i); return new T.Vector3(x, 0, z); };
  const { PENS, PEN_W, PEN_D, POND, TRUCK } = MAP, ROAD_Z = 18.6;
  const APPLES = [[-21, -13.5, 1], [-20.6, -2.6, 1.05], [-20.5, -8, 0.95], [20, -13.5, 1], [22.6, -17, 1]];
  const PLANTS = { weizen: 9, mais: 6, gerste: 9, hafer: 8, roggen: 9, apfel: 3, kuerbis: 5, honig: 3, sonnenblume: 6, traube: 4 }; // Pflanzen pro Reihe
  const STAYS = { apfel: 1, honig: 1, traube: 1 }; // bleiben nach der Ernte stehen, nur die Früchte verschwinden

  const LAND = MAP.LAND, TILE = 110, SLOTS = 14; // so viele Streifen Neuland werden höchstens gleichzeitig gezeigt

  class World {
    constructor(canvas, sim) {
      this.sim = sim;
      this.canvas = canvas;
      this.time = 0;
      this.uTime = { value: 0 };
      this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = T.PCFShadowMap;
      this.renderer.toneMapping = T.NoToneMapping;
      this.scene = new T.Scene();
      this.scene.background = new T.Color('#a9dcee');
      this.scene.fog = new T.Fog('#a9dcee', 85, 170);
      this.camera = new T.PerspectiveCamera(28, 1, 5, 400);
      this.view = { x: 1, z: 2, dist: 62, yaw: 0.34 };
      this.goal = { ...this.view };
      this.mat = new T.MeshLambertMaterial({ vertexColors: true });
      this.flat = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
      this.buildLight(); this.buildLand(); this.buildFields(); this.buildYard(); this.buildPens(); this.buildPond(); this.buildFx();
      this.crowd = new Crowd(this, sim);
      this.resize();
      this.frameAll();
    }
    mesh(geo, x = 0, y = 0, z = 0, ry = 0, cast = true) {
      const m = new T.Mesh(geo, this.mat);
      m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = cast; m.receiveShadow = true;
      this.scene.add(m);
      return m;
    }
    instances(geo, spots, cast = true) {
      const m = new T.InstancedMesh(geo, this.mat, spots.length), o = new T.Object3D();
      spots.forEach(([x, z, s, y = 0], i) => { o.position.set(x, y, z); o.rotation.y = rnd() * 6.3; o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
      m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false;
      this.scene.add(m);
      return m;
    }

    buildLight() {
      this.hemi = new T.HemisphereLight('#dff3ff', '#8fae62', 1.9);
      this.sun = new T.DirectionalLight('#fff0cf', 2.6);
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048);
      Object.assign(this.sun.shadow.camera, { left: -34, right: 34, top: 30, bottom: -30, near: 10, far: 130 });
      this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
      this.scene.add(this.hemi, this.sun, this.sun.target);
    }
    buildLand() {
      // Wiese mit leichten Farbflecken
      const g = new T.CircleGeometry(150, 72, 0).rotateX(-Math.PI / 2);
      const ring = new T.PlaneGeometry(120, 110, 60, 55).rotateX(-Math.PI / 2).toNonIndexed();
      const paint = (geo, base) => {
        const p = geo.attributes.position, a = new Float32Array(p.count * 3), c = new T.Color();
        for (let i = 0; i < p.count; i += 3) {
          const x = p.getX(i), z = p.getZ(i), n = Math.sin(x * 0.19) * Math.cos(z * 0.22848) + Math.sin(x * 0.07 + z * 0.11424); // wiederholt sich alle 110 Einheiten nahtlos
          c.set(base).offsetHSL(n * 0.008, 0, n * 0.013 + (rnd() - 0.5) * 0.008);
          for (let k = 0; k < 3; k++) a.set([c.r, c.g, c.b], (i + k) * 3);
        }
        geo.setAttribute('color', new T.BufferAttribute(a, 3));
        return geo;
      };
      this.far = this.mesh(paint(g.toNonIndexed(), '#7fbe4b'), 0, -0.05, 0, 0, false);
      this.meadow = paint(ring, '#7fbe4b');
      this.mesh(this.meadow, 0, 0, -4, 0, false);
      // Hügel am Horizont
      for (const [x, z, w, h, c] of [[-60, -78, 46, 13, '#73b049'], [-8, -92, 58, 17, '#68a548'], [52, -80, 48, 13, '#78b54c'], [-95, -45, 40, 12, '#68a548'], [96, -40, 42, 12, '#6cab49']])
        this.mesh(M.part(new T.SphereGeometry(1, 28, 14), c, { s: [w, h, w * 0.6] }), x, -2, z, 0, false);
      // Straße und Wege
      const path = (x, z, w, d, c, y = 0.03) => this.mesh(M.part(M.box, c, { s: [w, 0.04, d] }), x, y, z, 0, false);
      path(0, ROAD_Z, 260, 3.6, '#8d8a86', 0.02);
      for (let x = -120; x < 120; x += 5) path(x, ROAD_Z, 2, 0.16, '#f4eee0', 0.05);
      path(3.4, 3.6, 2.4, 26.6, '#d9b983', 0.03);
      path(-4, -11.2, 16, 2.6, '#d9b983', 0.035);
      path(5, 7.3, 3.4, 1.6, '#d9b983', 0.032);
      // Bäume und Blumen
      const free = (x, z) => !(x > -21 && x < 25 && z > -19 && z < 21.5);
      const spots = { laub: [], tanne: [], apfel: APPLES }, wild = { west: { laub: [], tanne: [] }, east: { laub: [], tanne: [] } };
      for (let i = 0; i < 230; i++) {
        const a = rnd() * 6.283, r = 27 + rnd() * 62, x = Math.cos(a) * r, z = Math.sin(a) * r * 0.9 - 6;
        if (!free(x, z) || Math.abs(z - ROAD_Z) < 4 || (z > 21 && z < 60 && Math.abs(x) < 46)) continue;
        // Bäume auf noch nicht gekauftem Land werden beim Kauf gerodet
        const inside = Object.keys(wild).find((a) => { const [x0, x1, z0, z1] = MAP.AREAS[a].box; return x > x0 - 2 && x < x1 + 2 && z > z0 - 1 && z < z1 + 1; });
        if (z >= 60 && Math.abs(x) < 46) continue; // hier entsteht Neuland
        (inside ? wild[inside] : spots)[rnd() < 0.5 ? 'laub' : 'tanne'].push([x, z, 0.8 + rnd() * 0.7]);
      }
      for (const k in spots) this.instances(M.tree(k), spots[k]);
      this.areas = { west: [], east: [], south: [] };
      for (const a in wild) {
        const [x0, x1, z0, z1] = MAP.AREAS[a].box;
        for (let i = 0; i < 9; i++) { const z = z0 + 1 + rnd() * 32; wild[a][i % 2 ? 'laub' : 'tanne'].push([x0 + 3 + rnd() * (x1 - x0 - 5), z, 0.8 + rnd() * 0.5]); }
        for (const k in wild[a]) if (wild[a][k].length) this.areas[a].push(this.instances(M.tree(k), wild[a][k]));
      }
      this.areas.west.push(this.mesh(M.border(33), -22.6, 0, -1.5, Math.PI / 2));
      this.areas.east.push(this.mesh(M.border(33), 24.2, 0, -1.5, Math.PI / 2));
      this.areas.south.push(this.mesh(M.border(55), -2.7, 0, 21.4));
      // Wege, die erst mit dem Kauf erscheinen
      const later = (a, x, z, w, d) => { const m = path(x, z, w, d, '#d9b983', 0.028); m.userData.own = true; this.areas[a].push(m); };
      later('west', -28.6, 12.2, 2.4, 9.4); later('west', -33, -0.6, 1.5, 12); later('east', 14.6, 7.4, 20, 1.5); later('east', 33.5, 7.4, 18, 1.5); later('south', -28.6, 22.4, 2.4, 4); later('south', -9, 23.4, 41, 1.6);
      // Neuland: Weg in der Mitte, Zaun am Ende, zwei Wiesenstücke mit Bäumen, die mit der Kamera weiterwandern
      this.lane = path(LAND.lane, 0, 1.5, 1, '#d9b983', 0.028);
      this.edge = this.mesh(M.border(55), -2.7, 0, 33);
      this.tiles = [0, 1].map(() => {
        const g = new T.Group(), ground = new T.Mesh(this.meadow, this.mat); ground.receiveShadow = true; g.add(ground);
        for (const k of ['laub', 'tanne']) {
          const spots = Array.from({ length: 26 }, (_, i) => [(i % 2 ? 31 : -36) + (i % 2 ? 1 : -1) * Math.random() * 24, (Math.random() - 0.5) * (TILE - 4), 0.8 + Math.random() * 0.6]), m = this.instances(M.tree(k), spots);
          g.add(m);
        }
        this.scene.add(g); return g;
      });
      const flowers = { '#ffffff': [], '#ffd23c': [], '#f27ba5': [] }, tufts = [];
      for (let i = 0; i < 420; i++) {
        const x = -22 + rnd() * 54, z = -17 + rnd() * 33;
        if ((x > -18.2 && x < 4.9 && z > -11 && z < 8) || (x > 4 && x < 22.6 && z > -11 && z < 6) || Math.hypot(x - POND[0], (z - POND[1]) * 1.6) < 8.2 || z < -10 || (z > 8.4 && x < 3) || Math.abs(x - 3.4) < 1.6) continue;
        if (i % 3) tufts.push([x, z, 0.7 + rnd() * 0.6]); else flowers[Object.keys(flowers)[i % 9 / 3]].push([x, z, 0.8 + rnd() * 0.5]);
      }
      this.instances(M.merge([-0.3, 0, 0.3].map((k) => M.part(M.blade, '#69a83c', { p: [k * 0.4, 0.16, k * 0.2], r: [0, 0, -k], s: [0.05, 0.36, 0.03] }))), tufts, false);
      for (const c in flowers) this.instances(M.merge([M.part(M.tube, '#4b8f35', { p: [0, 0.12, 0], s: [0.02, 0.24, 0.02] }), M.part(M.ball, c, { p: [0, 0.27, 0], s: [0.11, 0.05, 0.11] }), M.part(M.ball, '#f5a623', { p: [0, 0.31, 0], s: 0.04 })]), flowers[c], false);
    }
    buildFields() {
      this.plantGeo = {};
      for (const c in CROPS) this.plantGeo[c] = M.plants[c]();
      const soil = (color, ridge) => {
        const o = [M.part(M.box, color, { p: [0, 0.05, 0], s: [FIELD, 0.12, FIELD] })];
        for (let i = 0; i < 9; i++) o.push(M.part(M.box, ridge, { p: [0, 0.13, -FIELD / 2 + 0.3 + (i * (FIELD - 0.6)) / 8], s: [FIELD - 0.2, 0.1, 0.26] }));
        return M.merge(o);
      };
      const soilGeo = soil('#7a4e30', '#8f5d39');
      const wild = [M.part(M.box, '#94b551', { p: [0, 0.02, 0], s: [FIELD, 0.06, FIELD] })];
      for (let i = 0; i < 34; i++) wild.push(M.part(M.blade, i % 3 ? '#7da043' : '#a9bf5c', { p: [(rnd() - 0.5) * 4.8, 0.25, (rnd() - 0.5) * 4.8], r: [rnd() * 0.4, rnd() * 6, rnd() * 0.4], s: [0.09, 0.4 + rnd() * 0.4, 0.05] }));
      for (let i = 0; i < 5; i++) wild.push(M.part(M.ball, '#a9a79d', { p: [(rnd() - 0.5) * 4.4, 0.12, (rnd() - 0.5) * 4.4], s: [0.3, 0.2, 0.26] }));
      wild.push(M.part(M.box, '#7b5638', { p: [0, 0.6, 0], s: [0.14, 1.2, 0.14] }), M.part(M.box, '#c98d55', { p: [0, 1.15, 0.09], s: [1.5, 0.75, 0.1] }));
      const wildGeo = M.merge(wild), lawn = M.part(M.box, '#8fc957', { p: [0, 0.05, 0], s: [FIELD, 0.12, FIELD] });
      this.soils = { soil: soilGeo, lawn };
      const slot = (i) => { const p = fieldPos(i); return { i, pos: p, soil: this.mesh(STAYS[cropOf(i)] ? lawn : soilGeo, p.x, 0, p.z), wild: null, crop: null, shown: -1, plants: null }; };
      this.fields = FIELD_CROPS.map((_, i) => { const f = slot(i); f.wild = this.mesh(wildGeo, f.pos.x, 0, f.pos.z); return f; });
      // Felder auf dem Neuland teilen sich feste Plätze, weil immer nur ein Teil davon zu sehen ist
      this.strips = Array.from({ length: SLOTS * LAND.row }, (_, j) => slot(FIELD_CROPS.length + j));
    }
    cropMaterial(stiff) {
      const m = new T.MeshLambertMaterial({ vertexColors: true }), ripe = { value: 0 };
      m.onBeforeCompile = (s) => {
        s.uniforms.uRipe = ripe; s.uniforms.uSoft = { value: stiff ? 0.006 : 0.07 }; s.uniforms.uTime = this.uTime;
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec3 color2; uniform float uRipe; uniform float uTime; uniform float uSoft;')
          .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = mix(color, color2, uRipe);')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            float bend = position.y * position.y * uSoft;
            vec2 at = instanceMatrix[3].xz;
            transformed.x += sin(uTime * 1.6 + at.x * 0.7 + at.y * 0.35) * bend;
            transformed.z += cos(uTime * 1.2 + at.x * 0.4) * bend * 0.6;`);
      };
      m.customProgramCacheKey = () => 'pflanze';
      m.userData.ripe = ripe;
      return m;
    }
    syncLand() {
      const n = this.sim.s.land, south = !!this.sim.s.built.area_south, end = MAP.landEnd(n), z = this.view.z;
      const first = clamp(Math.floor((z - LAND.z) / LAND.depth) - (SLOTS >> 1) + 1, 0, Math.max(0, n - SLOTS));
      this.strips.forEach((f, j) => {
        const strip = Math.floor(j / LAND.row), k = first + ((strip - first) % SLOTS + SLOTS) % SLOTS, i = FIELD_CROPS.length + k * LAND.row + (j % LAND.row);
        if (f.i !== i) {
          f.i = i; f.pos = fieldPos(i); f.shown = -1;
          f.soil.position.set(f.pos.x, 0, f.pos.z); f.soil.geometry = this.soils[STAYS[cropOf(i)] ? 'lawn' : 'soil'];
          if (f.plants) f.plants.boundingSphere.center.set(f.pos.x, 1, f.pos.z);
        }
        this.syncField(f);
        if (f.plants) f.plants.castShadow = Math.hypot(f.pos.x - this.view.x, f.pos.z - z) < 25; // weit weg fallen fehlende Schatten nicht auf
      });
      this.edge.visible = south; this.edge.position.z = end + 0.1;
      this.lane.visible = n > 0; this.lane.scale.z = end - 24; this.lane.position.z = (end + 24) / 2;
      this.far.position.z = Math.max(0, z);
      const at = (z + 4) / TILE + 0.5, t = Math.floor(at), near = Math.max(1, t), other = near > 1 && at - t < 0.5 ? near - 1 : near + 1;
      for (const k of [near, other]) this.tiles[k % 2].position.z = -4 + TILE * k;
    }
    syncField(f) {
      const i = f.i, mine = this.sim.hasField(i), s = this.sim.s.fields[i], kind = mine ? cropOf(i) : null;
      f.soil.visible = mine; if (f.wild) f.wild.visible = !mine && this.sim.owns(f.pos.x, f.pos.z);
      if (f.crop !== kind) {
        if (f.plants) { this.scene.remove(f.plants); f.plants.material.dispose(); f.plants.dispose(); f.plants = null; }
        f.crop = kind; f.shown = -1;
        if (kind) {
          const n = PLANTS[kind];
          f.plants = new T.InstancedMesh(this.plantGeo[kind], this.cropMaterial(STAYS[kind]), n * n);
          f.plants.castShadow = f.plants.receiveShadow = true; f.plants.boundingSphere = new T.Sphere(new T.Vector3(f.pos.x, 1, f.pos.z), 5); // Felder außerhalb des Bildes werden nicht gezeichnet
          f.jitter = Array.from({ length: n * n }, () => [Math.random() - 0.5, Math.random() - 0.5, Math.random() * 6.3, 0.85 + Math.random() * 0.3]);
          this.scene.add(f.plants);
        }
      }
      const stays = STAYS[kind];
      if (stays && f.plants) f.plants.material.userData.ripe.value = s.g < 1 ? clamp((s.g - 0.6) / 0.4, 0, 1) : s.n / YIELD;
      if (f.plants && !stays) f.plants.count = s.g < 1 ? f.jitter.length : Math.ceil((f.jitter.length * s.n) / YIELD);
      if (!f.plants || (Math.abs(s.g - f.shown) < 0.02 && !(s.g === 1 && f.shown < 1))) return;
      f.shown = s.g;
      const n = PLANTS[kind], o = new T.Object3D();
      const h = stays ? 1 : 0.12 + 0.88 * Math.min(1, s.g * 1.15), w = stays ? 1 : 0.35 + 0.65 * Math.min(1, s.g * 1.4), pad = stays ? 0.6 : 0, step = (FIELD - 0.7 - pad * 2) / (n - 1), loose = stays ? 0.08 : 0.35;
      f.jitter.forEach(([jx, jz, r, k], j) => {
        o.position.set(f.pos.x - FIELD / 2 + 0.35 + pad + (j % n) * step + jx * step * loose, 0.12, f.pos.z - FIELD / 2 + 0.35 + pad + Math.floor(j / n) * step + jz * step * loose);
        o.rotation.y = kind === 'traube' || kind === 'honig' || kind === 'sonnenblume' ? (r - 3) * 0.06 : r; o.scale.set(w * 1.15, h * k, w * 1.15); o.updateMatrix();
        f.plants.setMatrixAt(j, o.matrix);
      });
      f.plants.instanceMatrix.needsUpdate = true;
      if (!stays) f.plants.material.userData.ripe.value = clamp((s.g - 0.6) / 0.4, 0, 1);
    }
    buildYard() {
      this.mesh(M.barn(), -12.5, 0, -15.5, 0.05);
      this.silo = this.mesh(M.silo(1), -6.4, 0, -15.6);
      this.mesh(M.house(), 1.2, 0, -16, 0.02);
      this.glow = new T.MeshLambertMaterial({ color: '#8fc3d6', emissive: '#ffcf6b', emissiveIntensity: 0 });
      const win = new T.Mesh(M.houseWindows(), this.glow);
      win.position.set(1.2, 0, -16); win.rotation.y = 0.02; this.scene.add(win);
      this.mesh(M.mill(), 13, 0, -16);
      this.sails = this.mesh(M.millSails(), 13, 5.2, -14.2);
      const hay = M.merge([M.part(new T.CylinderGeometry(0.75, 0.75, 1.1, 14), '#e2b74c', { r: [0, 0, Math.PI / 2], p: [0, 0.75, 0] }), M.part(new T.CylinderGeometry(0.4, 0.4, 1.12, 12), '#c99a36', { r: [0, 0, Math.PI / 2], p: [0, 0.75, 0] })]);
      for (const [x, z, r] of [[-17.8, -13, 0.4], [-18.6, -11.4, 1]]) this.mesh(hay, x, 0, z, r);
      this.truck = this.mesh(M.truck(), TRUCK[0], 0, TRUCK[1], 0);
      this.truckT = -1;
      this.tractor = this.mesh(M.tractor(), 3.4, 0, -9, Math.PI / 2);
      this.tractor2 = this.mesh(M.tractor('#2a63a8', '#1f4c82'), -26, 0, 7.4);

      // Rauch aus dem Schornstein
      this.smoke = Array.from({ length: 5 }, (_, i) => {
        const m = new T.Mesh(M.ball, new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false }));
        m.userData.k = i / 5; this.scene.add(m); return m;
      });
    }
    buildPens() {
      const roofs = { huhn: '#d23a2e', kuh: '#2a7fa8', schaf: '#ffc928', schwein: '#e07b92', ziege: '#3aa8a0' };
      this.pens = {};
      for (const a in PENS) {
        const [x, z] = PENS[a], g = new T.Group();
        g.position.set(x, 0, z); this.scene.add(g);
        const add = (geo, px = 0, pz = 0) => { const m = new T.Mesh(geo, this.mat); m.position.set(px, 0, pz); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
        add(M.part(M.box, a === 'schwein' ? '#a9784d' : '#a5cc62', { p: [0, 0.02, 0], s: [PEN_W, 0.08, PEN_D] }));
        add(M.fence(PEN_W, PEN_D)); add(M.shed(roofs[a]), -1.9, -2.2); add(M.trough(), 2.1, -2.6);
        const food = add(M.part(M.box, { weizen: '#f4c63d', mais: '#ffc21f', gerste: '#e6c877', hafer: '#f3e3b3', apfel: '#e0322b' }[ANIMALS[a].feed], { p: [0, 0.44, 0], s: [1.6, 0.1, 0.42] }), 2.1, -2.6);
        this.pens[a] = { group: g, food, geo: M.animals[a](), list: [] };
      }
    }
    syncPens() {
      for (const a in this.pens) {
        const p = this.pens[a], s = this.sim.s.pens[a];
        p.group.visible = this.sim.owns(...PENS[a]);
        while (p.list.length < s.n) {
          const m = new T.Mesh(p.geo, this.mat);
          m.castShadow = true;
          m.position.set((Math.random() - 0.5) * 5, 0, Math.random() * 3 - 0.6);
          m.rotation.y = Math.random() * 6.3;
          p.group.add(m);
          p.list.push({ m, wait: Math.random() * 3, to: null, hop: 0, born: this.time });
        }
      }
    }
    buildPond() {
      const [x, z] = POND, blob = (r, y, color, mat) => {
        const pts = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * 6.283, k = r * (1 + 0.07 * Math.sin(a * 3 + 1) + 0.04 * Math.sin(a * 5)); return new T.Vector2(Math.cos(a) * k, Math.sin(a) * k * 0.56); });
        const m = new T.Mesh(M.part(new T.ShapeGeometry(new T.Shape(pts)).rotateX(-Math.PI / 2), color), mat || this.mat);
        m.position.set(x, y, z); m.receiveShadow = true; this.scene.add(m); return m;
      };
      blob(7.1, 0.05, '#dcc48c'); blob(6.5, 0.08, '#57b8cf'); blob(5.2, 0.1, '#3fa3c2'); blob(3.6, 0.12, '#3391b4');
      this.dock = this.mesh(M.dock(), x - 2.6, -0.05, z - 4.4, 0.15);
      const reeds = [];
      for (let i = 0; i < 26; i++) { const a = 0.2 + rnd() * 2.7 + (i % 4 ? 0 : 3); if (Math.sin(a) < -0.6 && Math.cos(a) < 0.2) continue; reeds.push([x + Math.cos(a) * 6.5, z + Math.sin(a) * 3.6, 0.8 + rnd() * 0.5]); }
      this.instances(M.merge([[0, 0], [0.16, 0.1], [-0.12, 0.13]].flatMap(([px, pz], i) => [M.part(M.tube, '#4f8f3c', { p: [px, 0.6, pz], s: [0.025, 1.2 + i * 0.1, 0.025] }), M.part(M.tube, '#7a4a2a', { p: [px, 1.15 + i * 0.05, pz], s: [0.06, 0.3, 0.06] })])), reeds);
      const pads = [[2.9, 1.2], [3.6, 0.5], [2.3, 1.9], [-3.8, 1.3], [-3.2, 1.9]].map(([a, b]) => [x + a, z + b, 0.8 + rnd() * 0.5, 0.15]);
      this.instances(M.merge([M.part(new T.CylinderGeometry(0.42, 0.42, 0.04, 12, 1, false, 0.4, 5.5), '#4f9b45'), M.part(M.ball, '#ffd9e6', { p: [0.1, 0.1, 0.05], s: [0.13, 0.1, 0.13] })]), pads, false);
      const fishMat = new T.MeshBasicMaterial({ color: '#1d5f78', transparent: true, opacity: 0.55, depthWrite: false }), geo = M.fish();
      this.fish = Array.from({ length: 6 }, (_, i) => { const m = new T.Mesh(geo, fishMat); m.scale.setScalar(0.8 + (i % 3) * 0.35); m.userData = { a: i * 1.3, r: 0.4 + (i % 3) * 0.22, v: (i % 2 ? 1 : -1) * (0.16 + i * 0.02) }; this.scene.add(m); return m; });
      this.rings = Array.from({ length: 4 }, (_, i) => {
        const m = new T.Mesh(new T.RingGeometry(0.9, 1, 28).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#e8fbff', transparent: true, depthWrite: false }));
        m.userData = { k: i / 4, x: 0, z: 0 }; this.scene.add(m); return m;
      });
      this.bobber = this.mesh(M.merge([M.part(M.ball, '#e0322b', { p: [0, 0.12, 0], s: 0.16 }), M.part(M.ball, '#ffffff', { p: [0, 0, 0], s: 0.15 }), M.part(M.tube, '#ffffff', { p: [0, 0.32, 0], s: [0.025, 0.2, 0.025] })]), x - 0.6, 0.15, z + 0.4);
      this.bobber.visible = false; this.bite = false;
    }
    buildFx() {
      this.chips = new T.InstancedMesh(new T.BoxGeometry(0.17, 0.17, 0.17), new T.MeshLambertMaterial(), 160);
      this.chips.frustumCulled = false; this.chips.count = 160;
      this.bits = Array.from({ length: 160 }, () => ({ life: 0, p: new T.Vector3(), v: new T.Vector3() }));
      const o = new T.Object3D(); o.scale.setScalar(0); o.updateMatrix();
      for (let i = 0; i < 160; i++) { this.chips.setMatrixAt(i, o.matrix); this.chips.setColorAt(i, new T.Color('#fff')); }
      this.scene.add(this.chips); this.bitI = 0;
      const n = 700, a = new Float32Array(n * 6);
      for (let i = 0; i < n; i++) { const x = -40 + Math.random() * 80, y = Math.random() * 26, z = -34 + Math.random() * 66; a.set([x, y, z, x + 0.12, y + 0.9, z], i * 6); }
      this.rain = new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(a, 3)), new T.LineBasicMaterial({ color: '#d6f0ff', transparent: true, opacity: 0.55 }));
      this.rain.visible = false; this.rain.frustumCulled = false; this.scene.add(this.rain);
      this.wet = 0;
      const clouds = [];
      for (let i = 0; i < 8; i++) clouds.push([-85 + i * 25, -72 - (i % 3) * 7, 1.6 + rnd(), 21 + rnd() * 6]);
      this.cloudMat = new T.MeshBasicMaterial({ color: '#ffffff', fog: false });
      this.clouds = this.instances(M.merge([[0, 0, 0, 2], [2, -0.3, 0.3, 1.5], [-2, -0.35, 0, 1.4], [0.8, 0.9, 0, 1.4]].map(([x, y, z, s]) => M.part(M.smooth, '#ffffff', { p: [x, y, z], s: [s, s * 0.7, s] }))), clouds, false);
      this.clouds.material = this.cloudMat; this.clouds.receiveShadow = false;
    }
    burst(pos, colors, n = 18) {
      const c = new T.Color();
      for (let i = 0; i < n; i++) {
        const j = (this.bitI = (this.bitI + 1) % 160), b = this.bits[j];
        b.life = 1;
        b.p.set(pos.x + (Math.random() - 0.5) * 3.6, 0.7 + Math.random() * 0.6, pos.z + (Math.random() - 0.5) * 3.6);
        b.v.set((Math.random() - 0.5) * 3, 4 + Math.random() * 3.5, (Math.random() - 0.5) * 3);
        this.chips.setColorAt(j, c.set(colors[i % colors.length]));
      }
      this.chips.instanceColor.needsUpdate = true;
    }
    react(e) {
      const pal = { weizen: ['#f4c63d', '#dcab3a'], mais: ['#ffc21f', '#68a83c'], gerste: ['#e6c877', '#f3dd9d'], hafer: ['#f3e3b3', '#d9c489'], roggen: ['#c8904a', '#b98a4a'], apfel: ['#e0322b', '#4b9a3c'], kuerbis: ['#f08a1d', '#4f9b45'], honig: ['#ffd23c', '#f5a623'], sonnenblume: ['#ffc91f', '#5b3a1e'], traube: ['#6d3fa0', '#5fae3c'] };
      if (e.type === 'cut') this.burst(fieldPos(e.field), pal[cropOf(e.field)]);
      if (e.type === 'fish') this.burst({ x: POND[0], z: POND[1] }, ['#d6f0ff', '#57b8cf'], 22);
      if (e.type === 'built' && e.id === 'land') {
        this.peek = 2.6;
        for (let i = 0; i < 6; i++) this.burst(fieldPos(this.sim.s.fields.length - 1 - i), ['#ffc928', '#ffffff', '#7fbe4b'], 16);
      }
      if (e.type === 'built') { const p = this.crowd.list.find((q) => q.id === e.id); if (p) this.burst(p, ['#ffc928', '#ffffff', '#d23a2e'], 34); }
      if (e.type === 'deliver' && this.truckT < 0) this.truckT = 0;
    }

    // ---- Kamera ----
    resize() {
      const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
      this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.w = w; this.h = h;
    }
    frameAll() { this.goal.dist = this.w / this.h < 0.9 ? 45 : 40; this.view.dist = this.goal.dist; }
    // Kamera bleibt bei der Spielfigur
    follow(x, z, now = false) {
      const b = this.sim.s.built;
      Object.assign(this.goal, { x: clamp(x, b.area_west ? -39 : -20, b.area_east ? 41 : 21), z: clamp(z + (this.w / this.h < 0.9 ? 1.5 : 0.6), -14, b.area_south ? MAP.landEnd(this.sim.s.land) - 2 : 19) });
      if (this.peek > 0) Object.assign(this.goal, { x: -4, z: MAP.landEnd(this.sim.s.land) - 4 }); // kurz das neue Land zeigen
      if (now) Object.assign(this.view, this.goal);
    }
    zoomBy(f) { this.goal.dist = clamp(this.goal.dist * f, 26, 82); }
    lookAt(x, z, dist) { Object.assign(this.goal, { x, z, dist }); }
    project(v, out) { const p = this.v || (this.v = new T.Vector3()); p.copy(v).project(this.camera); out.x = (p.x * 0.5 + 0.5) * this.w; out.y = (-p.y * 0.5 + 0.5) * this.h; return out; }
    fieldAt(x, z) { return MAP.fieldAt(x, z); }
    // Punkt am Boden unter dem Finger
    ground(px, py) {
      const ray = this.ray || (this.ray = new T.Raycaster());
      ray.setFromCamera(new T.Vector2((px / this.w) * 2 - 1, -(py / this.h) * 2 + 1), this.camera);
      return ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), new T.Vector3());
    }

    // ---- Bild für Bild ----
    update(dt) {
      const s = this.sim.s, t = (this.time += dt);
      if (!calm) this.uTime.value = t;
      this.peek = Math.max(0, (this.peek || 0) - dt);
      for (const f of this.fields) this.syncField(f);
      this.syncLand();
      for (const a in this.areas) for (const m of this.areas[a]) m.visible = !!s.built['area_' + a] === !!m.userData.own;
      this.syncPens(); this.dock.visible = !!s.built.dock;
      const v = this.view, g = this.goal, k = calm ? 1 : 1 - Math.exp(-dt * 9);
      for (const n of ['x', 'z', 'dist', 'yaw']) v[n] += (g[n] - v[n]) * k;
      const pitch = 0.72, flat = Math.cos(pitch) * v.dist;
      this.camera.position.set(v.x + Math.sin(v.yaw) * flat, Math.sin(pitch) * v.dist, v.z + Math.cos(v.yaw) * flat);
      this.camera.lookAt(v.x, 0, v.z);
      this.camera.updateMatrixWorld();
      this.light(s.clock);
      this.sails.rotation.z -= dt * (calm ? 0 : 0.5 + this.wet * 0.9);
      this.moveAnimals(dt); this.moveTruck(dt); this.crowd.update(dt); this.moveWater(dt);

      const o = this.o || (this.o = new T.Object3D());
      let any = false;
      this.bits.forEach((b, i) => {
        if (b.life <= 0) return;
        any = true;
        b.life -= dt * 1.1; b.v.y -= 13 * dt; b.p.addScaledVector(b.v, dt);
        if (b.p.y < 0.1) { b.p.y = 0.1; b.v.multiplyScalar(0.3); }
        o.position.copy(b.p); o.rotation.set(b.p.x * 3, b.p.y * 4, 0); o.scale.setScalar(Math.max(0, Math.min(1, b.life * 2))); o.updateMatrix();
        this.chips.setMatrixAt(i, o.matrix);
      });
      if (any) this.chips.instanceMatrix.needsUpdate = true;
      this.smoke.forEach((m) => {
        const q = calm ? m.userData.k : (m.userData.k = (m.userData.k + dt * 0.13) % 1);
        m.position.set(2.7 + q * 1.8 + Math.sin(q * 7) * 0.2, 5.9 + q * 3.4, -16.7); m.scale.setScalar(0.22 + q * 0.6); m.material.opacity = 0.55 * (1 - q);
      });
      this.wet += ((s.rain > 0 ? 1 : 0) - this.wet) * Math.min(1, dt * 0.8);
      this.rain.visible = this.wet > 0.05;
      this.rain.material.opacity = 0.55 * this.wet;
      if (!calm) this.rain.position.y = -((t * 24) % 26) * 0.5;
      this.rain.position.x = this.view.x; this.rain.position.z = this.view.z;
      this.renderer.render(this.scene, this.camera);
    }
    light(clock) {
      // Ein Tag dauert 6 Minuten, davon ist es rund 1,5 Minuten dämmrig bis dunkel
      const day = (clock / 360) % 1, h = Math.sin(day * Math.PI * 2 + 0.35), sun = clamp(h * 1.6 + 0.75, 0, 1), dusk = clamp(1 - Math.abs(h + 0.22) * 3.2, 0, 1), gray = this.wet;
      const c = this.c || (this.c = { day: new T.Color('#a9dcee'), night: new T.Color('#3a568a'), dusk: new T.Color('#f3b183'), rain: new T.Color('#8fb0bd'), sunDay: new T.Color('#fff0cf'), sunDusk: new T.Color('#ff9d5c'), moon: new T.Color('#8fb0ff'), white: new T.Color('#ffffff'), hemiDay: new T.Color('#dff3ff'), hemiNight: new T.Color('#86a4e6') });
      const sky = this.scene.background.copy(c.night).lerp(c.day, sun).lerp(c.dusk, dusk * 0.6).lerp(c.rain, gray * 0.55 * sun);
      this.scene.fog.color.copy(sky);
      this.sun.color.copy(c.moon).lerp(c.sunDay, sun).lerp(c.sunDusk, dusk * 0.65);
      this.sun.intensity = (0.7 + 1.9 * sun) * (1 - gray * 0.5);
      this.hemi.color.copy(c.hemiNight).lerp(c.hemiDay, sun);
      this.hemi.intensity = 1.75 + 0.15 * sun;
      // Licht wandert in groben Schritten mit, damit die Schatten nicht flimmern
      const sx = Math.round(this.view.x / 8) * 8, sz = Math.round(this.view.z / 8) * 8;
      this.sun.target.position.set(sx, 0, sz);
      this.sun.position.set(sx - 24 + 18 * Math.sin(day * 6.283), 40, sz + 20);
      this.glow.emissiveIntensity = 1 - sun;
      this.cloudMat.color.copy(sky).lerp(c.white, 0.35 + 0.45 * sun * (1 - gray * 0.6));
    }
    moveAnimals(dt) {
      for (const a in this.pens) {
        const chick = a === 'huhn', v = chick ? 1.3 : 0.75;
        for (const x of this.pens[a].list) {
          const m = x.m, age = Math.min(1, (this.time - x.born) * 2.2);
          m.scale.setScalar(age);
          x.hop = Math.max(0, x.hop - dt * 1.4);
          let y = Math.abs(Math.sin(x.hop * 9)) * 0.5 * x.hop, tilt = 0;
          if (x.to && !calm) {
            const dx = x.to[0] - m.position.x, dz = x.to[1] - m.position.z, d = Math.hypot(dx, dz);
            if (d < 0.12) { x.to = null; x.wait = 1.5 + Math.random() * 5; }
            else {
              let turn = Math.atan2(-dz, dx) - m.rotation.y;
              turn = Math.atan2(Math.sin(turn), Math.cos(turn));
              m.rotation.y += turn * Math.min(1, dt * 5);
              m.position.x += (dx / d) * v * dt; m.position.z += (dz / d) * v * dt;
              y += Math.abs(Math.sin(this.time * (chick ? 13 : 8) + x.born)) * (chick ? 0.09 : 0.06);
            }
          } else if ((x.wait -= dt) < 0) x.to = [(Math.random() - 0.5) * (PEN_W - 2.4), -0.6 + Math.random() * (PEN_D / 2 - 0.6)];
          else if (!calm) tilt = Math.max(0, Math.sin(this.time * (chick ? 5 : 1.4) + x.born * 7)) * (chick ? 0.45 : 0.08);
          m.position.y = 0.05 + y; m.rotation.z = -tilt;
        }
      }
    }
    moveTruck(dt) { // Lieferwagen fährt nach rechts weg und kommt von links wieder
      if (this.truckT < 0) return;
      const q = (this.truckT += dt), x0 = TRUCK[0];
      this.truck.position.x = q < 3 ? x0 + q * q * 7 : x0 - Math.pow(Math.max(0, 6 - q), 2) * 7;
      if (q >= 6) { this.truckT = -1; this.truck.position.x = x0; }
    }
    moveWater(dt) {
      const [x, z] = POND, t = calm ? 0 : this.time;
      for (const m of this.fish) {
        const u = m.userData, a = u.a + t * u.v, dir = Math.sign(u.v);
        m.position.set(x + Math.cos(a) * 5.4 * u.r, 0.15, z + Math.sin(a) * 2.9 * u.r);
        m.rotation.y = Math.atan2(-Math.cos(a) * 2.9 * dir, -Math.sin(a) * 5.4 * dir) + Math.sin(t * 6 + u.a) * 0.12;
      }
      this.rings.forEach((m, i) => {
        const u = m.userData, on = this.bobber.visible && i < 2;
        u.k += dt * (on && this.bite ? 1.6 : 0.4);
        if (u.k > 1) { u.k = 0; u.x = (Math.random() - 0.5) * 6; u.z = (Math.random() - 0.5) * 3; }
        const r = u.k * (on ? 1 : 0.8) + 0.05;
        m.position.set(on ? this.bobber.position.x : x + u.x, 0.17, on ? this.bobber.position.z : z + u.z);
        m.scale.set(r, 1, r); m.material.opacity = calm ? 0 : 0.7 * (1 - u.k);
      });
      if (this.bobber.visible) this.bobber.position.y = this.bite ? 0.02 + Math.sin(this.time * 22) * 0.1 : 0.17 + Math.sin(this.time * 2.4) * 0.04;
    }
  }
  window.World = World;
  World.APPLES = APPLES;
})();
