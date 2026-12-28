/**
 * Interactive 3D Diorama Hub (Sảnh Thế Giới 3D Thu Nhỏ) for giaoduc.html
 * Uses Three.js r128 to render a scenic floating island & winding journey path
 * with 20 miniature 3D Bible story dioramas that users can orbit, pan, and click to play.
 */
(function () {
  'use strict';

  const JOURNEY_ORDER = [
    '7ngayST.html',
    'vuon.html',
    'noe.html',
    'babel.html',
    'apraham.html',
    '10taihoa.html',
    'rebien.html',
    'tuongthanh.html',
    'david.html',
    'davitdan.html',
    'giona.html',
    'giangsinh.html',
    'gieogiong.html',
    'banhca.html',
    'nguoichan.html',
    'xaynha.html',
    'ditren.html',
    'nguoisamari.html',
    'conhoang.html',
    'tk&ps.html'
  ];

  // =========================================================
  // PROCEDURAL TEXTURES & SHARED MATERIALS
  // =========================================================
  function makeCanvasTexture(size, drawFn, repeatX = 1, repeatY = 1) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    drawFn(ctx, size);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    return tex;
  }

  function makeNoiseTex(baseHex, accentHex, grain = 10, streakX = false, rep = 1) {
    return makeCanvasTexture(128, (ctx, s) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 360; i++) {
        const x = (Math.sin(i * 12.9898) * 0.5 + 0.5) * s;
        const y = (Math.cos(i * 78.233) * 0.5 + 0.5) * s;
        const w = streakX ? 14 + (i % 20) : 2 + (i % grain);
        const h = streakX ? 1.5 + (i % 3) : 2 + (i % grain);
        ctx.fillStyle = i % 2 === 0 ? accentHex : 'rgba(255,255,255,0.08)';
        ctx.globalAlpha = 0.14 + (i % 4) * 0.04;
        ctx.fillRect(x, y, w, h);
      }
      ctx.globalAlpha = 1;
    }, rep, rep);
  }

  function createMaterials() {
    const grassTex = makeNoiseTex('#3f823b', '#265923', 8, false, 6);
    const woodTex = makeNoiseTex('#8c562c', '#4f2c11', 6, true, 1);
    const stoneTex = makeNoiseTex('#8f8b82', '#56524b', 9, false, 1);
    const sandTex = makeNoiseTex('#d7ab6e', '#a87b42', 8, false, 2);
    const waterTex = makeNoiseTex('#187cb0', '#63d2f2', 14, true, 4);

    return {
      grass: new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.88, metalness: 0.02 }),
      earth: new THREE.MeshStandardMaterial({ color: 0x5d4029, roughness: 0.94, metalness: 0.02 }),
      rockDark: new THREE.MeshStandardMaterial({ map: stoneTex, color: 0x6c6862, roughness: 0.88, metalness: 0.05 }),
      stone: new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.8, metalness: 0.05 }),
      sand: new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.85, metalness: 0.02 }),
      pathGold: new THREE.MeshStandardMaterial({ color: 0xe6be7a, roughness: 0.65, metalness: 0.12 }),
      wood: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.72, metalness: 0.04 }),
      darkWood: new THREE.MeshStandardMaterial({ map: woodTex, color: 0x5c361a, roughness: 0.78, metalness: 0.04 }),
      water: new THREE.MeshStandardMaterial({
        map: waterTex,
        color: 0x2299dd,
        roughness: 0.18,
        metalness: 0.18,
        transparent: true,
        opacity: 0.88
      }),
      gold: new THREE.MeshStandardMaterial({
        color: 0xffd166,
        roughness: 0.25,
        metalness: 0.85,
        emissive: 0x442b00,
        emissiveIntensity: 0.25
      }),
      glowGold: new THREE.MeshStandardMaterial({
        color: 0xffe494,
        emissive: 0xffbe3b,
        emissiveIntensity: 0.85,
        roughness: 0.2
      }),
      ivory: new THREE.MeshStandardMaterial({ color: 0xf7f2e7, roughness: 0.55, metalness: 0.05 }),
      crimson: new THREE.MeshStandardMaterial({ color: 0xc93b3b, roughness: 0.55, metalness: 0.05 }),
      royalBlue: new THREE.MeshStandardMaterial({ color: 0x2a66c9, roughness: 0.45, metalness: 0.1 }),
      leaf: new THREE.MeshStandardMaterial({ color: 0x358c44, roughness: 0.75, metalness: 0.02 }),
      leafBright: new THREE.MeshStandardMaterial({ color: 0x5bb85d, roughness: 0.7, metalness: 0.02 }),
      skin: new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.65, metalness: 0.02 }),
      silver: new THREE.MeshStandardMaterial({ color: 0xdbe3ec, roughness: 0.28, metalness: 0.82 }),
      terracotta: new THREE.MeshStandardMaterial({ color: 0xc86442, roughness: 0.72, metalness: 0.04 }),
      cloud: new THREE.MeshStandardMaterial({ color: 0xf5f7ff, roughness: 0.95, metalness: 0.0, transparent: true, opacity: 0.85 })
    };
  }

  // =========================================================
  // 20 MINIATURE 3D DIORAMA BUILDERS
  // =========================================================
  function buildTree(m, scale = 1, bright = false) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * scale, 0.16 * scale, 0.75 * scale, 7), m.darkWood);
    trunk.position.y = 0.37 * scale;
    trunk.castShadow = true;
    g.add(trunk);

    const crownMat = bright ? m.leafBright : m.leaf;
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.55 * scale, 0.9 * scale, 8), crownMat);
    c1.position.y = 0.95 * scale;
    c1.castShadow = true;
    g.add(c1);

    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.42 * scale, 0.7 * scale, 8), crownMat);
    c2.position.y = 1.38 * scale;
    c2.castShadow = true;
    g.add(c2);
    return g;
  }

  const DIORAMA_BUILDERS = {
    '7ngayST.html'(m) {
      const g = new THREE.Group();
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.82, 24, 24), m.royalBlue);
      globe.position.y = 1.25;
      globe.castShadow = true;
      g.add(globe);

      // Continents
      const land1 = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 12), m.leafBright);
      land1.scale.set(1.2, 0.7, 0.5);
      land1.position.set(0.28, 1.38, 0.62);
      g.add(land1);
      const land2 = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 12), m.leafBright);
      land2.scale.set(0.9, 1.1, 0.45);
      land2.position.set(-0.45, 1.12, 0.56);
      g.add(land2);

      // Orbiting sun & moon
      const orbit = new THREE.Group();
      orbit.position.y = 1.25;
      const sun = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 14), m.glowGold);
      sun.position.set(1.25, 0.35, 0);
      orbit.add(sun);
      const moon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), m.ivory);
      moon.position.set(-1.18, -0.25, 0.25);
      orbit.add(moon);
      g.add(orbit);
      g.userData.spinTarget = orbit;
      return g;
    },

    'vuon.html'(m) {
      const g = new THREE.Group();
      const pond = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.08, 20), m.water);
      pond.position.set(0.2, 0.05, 0.25);
      g.add(pond);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.3, 10), m.wood);
      trunk.position.set(-0.15, 0.65, -0.1);
      trunk.castShadow = true;
      g.add(trunk);

      const canopy1 = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 14), m.leafBright);
      canopy1.position.set(-0.15, 1.55, -0.1);
      canopy1.castShadow = true;
      g.add(canopy1);

      const canopy2 = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 12), m.leaf);
      canopy2.position.set(0.32, 1.35, 0.15);
      canopy2.castShadow = true;
      g.add(canopy2);

      // Golden fruits
      [[-0.4, 1.45, 0.45], [0.15, 1.75, 0.38], [0.45, 1.35, -0.2]].forEach((p) => {
        const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), m.glowGold);
        fruit.position.set(p[0], p[1], p[2]);
        g.add(fruit);
      });
      return g;
    },

    'noe.html'(m) {
      const g = new THREE.Group();
      const sea = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.12, 24), m.water);
      sea.position.y = 0.06;
      g.add(sea);

      const boat = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.55, 0.85), m.wood);
      hull.position.y = 0.4;
      hull.castShadow = true;
      boat.add(hull);

      const bow = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.6, 4), m.wood);
      bow.rotation.z = -Math.PI / 2;
      bow.rotation.x = Math.PI / 4;
      bow.position.set(1.15, 0.42, 0);
      boat.add(bow);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.48, 0.62), m.darkWood);
      cabin.position.y = 0.88;
      cabin.castShadow = true;
      boat.add(cabin);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.42, 4), m.terracotta);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.25, 1, 0.85);
      roof.position.y = 1.3;
      boat.add(roof);
      g.add(boat);
      g.userData.rockTarget = boat;

      // Rainbow arch
      const rainbowColors = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4];
      rainbowColors.forEach((col, i) => {
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(1.25 - i * 0.1, 0.045, 8, 28, Math.PI),
          new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.22, roughness: 0.4 })
        );
        arc.position.set(0, 0.55, -0.45);
        g.add(arc);
      });
      return g;
    },

    'babel.html'(m) {
      const g = new THREE.Group();
      const tiers = [
        { rB: 1.15, rT: 1.0, h: 0.42, y: 0.21 },
        { rB: 0.92, rT: 0.78, h: 0.42, y: 0.63 },
        { rB: 0.68, rT: 0.55, h: 0.42, y: 1.05 },
        { rB: 0.46, rT: 0.35, h: 0.44, y: 1.48 }
      ];
      tiers.forEach((t, idx) => {
        const tier = new THREE.Mesh(
          new THREE.CylinderGeometry(t.rT, t.rB, t.h, 8),
          idx % 2 === 0 ? m.sand : m.terracotta
        );
        tier.position.y = t.y;
        tier.castShadow = true;
        tier.receiveShadow = true;
        g.add(tier);
      });

      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.35, 8), m.gold);
      crown.position.y = 1.85;
      g.add(crown);

      // Cloud ring near top
      const cloudRing = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const cl = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), m.cloud);
        cl.scale.set(1.5, 0.7, 1.1);
        cl.position.set(Math.cos(a) * 0.75, 1.68, Math.sin(a) * 0.75);
        cloudRing.add(cl);
      }
      g.add(cloudRing);
      g.userData.spinTarget = cloudRing;
      return g;
    },

    'apraham.html'(m) {
      const g = new THREE.Group();
      const tent = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.05, 5), m.ivory);
      tent.position.set(-0.2, 0.52, 0.15);
      tent.castShadow = true;
      g.add(tent);

      const fireBase = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.12, 8), m.stone);
      fireBase.position.set(0.65, 0.06, 0.35);
      g.add(fireBase);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 7), m.glowGold);
      flame.position.set(0.65, 0.28, 0.35);
      g.add(flame);

      // Canopy of stars
      const stars = new THREE.Group();
      [
        [0, 2.05, 0], [-0.65, 1.78, 0.3], [0.68, 1.82, -0.2],
        [-0.3, 1.88, -0.5], [0.35, 1.95, 0.45]
      ].forEach((p, idx) => {
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(idx === 0 ? 0.24 : 0.13, 0), m.glowGold);
        star.position.set(p[0], p[1], p[2]);
        stars.add(star);
      });
      g.add(stars);
      g.userData.spinTarget = stars;
      return g;
    },

    '10taihoa.html'(m) {
      const g = new THREE.Group();
      const pyr = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.35, 4), m.sand);
      pyr.rotation.y = Math.PI / 4;
      pyr.position.set(-0.2, 0.68, -0.1);
      pyr.castShadow = true;
      g.add(pyr);

      const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.18, 1.25, 4), m.gold);
      obelisk.position.set(0.75, 0.62, 0.25);
      obelisk.castShadow = true;
      g.add(obelisk);

      // Scroll
      const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.72, 12), m.ivory);
      scroll.rotation.z = Math.PI / 2;
      scroll.position.set(0.25, 0.18, 0.72);
      g.add(scroll);
      return g;
    },

    'rebien.html'(m) {
      const g = new THREE.Group();
      const sandPath = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 2.1), m.sand);
      sandPath.position.y = 0.06;
      g.add(sandPath);

      const waveL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.15, 2.0), m.water);
      waveL.position.set(-0.72, 0.6, 0);
      waveL.rotation.z = -0.12;
      waveL.castShadow = true;
      g.add(waveL);

      const waveR = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.15, 2.0), m.water);
      waveR.position.set(0.72, 0.6, 0);
      waveR.rotation.z = 0.12;
      waveR.castShadow = true;
      g.add(waveR);

      // Foam crests
      [-0.65, 0.65].forEach((x) => {
        const foam = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.18, 2.02), m.ivory);
        foam.position.set(x, 1.18, 0);
        g.add(foam);
      });
      return g;
    },

    'tuongthanh.html'(m) {
      const g = new THREE.Group();
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 1.1), m.stone);
      wall.position.y = 0.48;
      wall.castShadow = true;
      g.add(wall);

      [[-0.72, -0.52], [0.72, -0.52], [-0.72, 0.52], [0.72, 0.52]].forEach(([x, z]) => {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 1.35, 8), m.stone);
        tower.position.set(x, 0.68, z);
        tower.castShadow = true;
        g.add(tower);
      });

      // Golden trumpet floating above
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.9, 14, 1, true), m.glowGold);
      horn.rotation.z = -Math.PI / 2.6;
      horn.position.set(0, 1.65, 0.2);
      g.add(horn);
      g.userData.bobTarget = horn;
      return g;
    },

    'david.html'(m) {
      const g = new THREE.Group();
      // Goliath shield & spear
      const shield = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.35, 0.14), m.rockDark);
      shield.position.set(-0.42, 0.72, -0.15);
      shield.rotation.y = 0.3;
      shield.castShadow = true;
      g.add(shield);

      const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.9, 8), m.silver);
      spear.position.set(-0.78, 0.95, -0.2);
      spear.rotation.z = -0.12;
      g.add(spear);

      // David small figure + glowing stone
      const davidBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.72, 10), m.royalBlue);
      davidBody.position.set(0.55, 0.36, 0.35);
      davidBody.castShadow = true;
      g.add(davidBody);

      const davidHead = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), m.skin);
      davidHead.position.set(0.55, 0.85, 0.35);
      g.add(davidHead);

      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), m.glowGold);
      stone.position.set(0.18, 1.25, 0.2);
      g.add(stone);
      g.userData.bobTarget = stone;
      return g;
    },

    'davitdan.html'(m) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 0.42), m.darkWood);
      base.position.y = 0.11;
      g.add(base);

      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.45, 10), m.gold);
      pillar.position.set(-0.45, 0.85, 0);
      pillar.castShadow = true;
      g.add(pillar);

      const curve = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.09, 10, 22, Math.PI * 1.05), m.gold);
      curve.position.set(0.15, 1.02, 0);
      curve.rotation.z = -0.2;
      g.add(curve);

      [-0.22, 0, 0.22, 0.44].forEach((sx, i) => {
        const h = 1.22 - i * 0.12;
        const str = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, h, 6), m.silver);
        str.position.set(sx, h / 2 + 0.14, 0);
        g.add(str);
      });
      return g;
    },

    'giona.html'(m) {
      const g = new THREE.Group();
      const sea = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.12, 22), m.water);
      sea.position.y = 0.06;
      g.add(sea);

      const whale = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 14), m.royalBlue);
      body.scale.set(1.45, 0.85, 0.9);
      body.position.set(0, 0.58, 0);
      body.castShadow = true;
      whale.add(body);

      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.55, 4), m.royalBlue);
      tail.rotation.z = Math.PI / 3;
      tail.scale.set(0.5, 1, 1.5);
      tail.position.set(-1.02, 0.85, 0);
      whale.add(tail);

      const spout = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 10), m.ivory);
      spout.rotation.x = Math.PI;
      spout.position.set(0.35, 1.35, 0);
      whale.add(spout);

      g.add(whale);
      g.userData.rockTarget = whale;
      return g;
    },

    'giangsinh.html'(m) {
      const g = new THREE.Group();
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 0.15), m.wood);
      back.position.set(0, 0.45, -0.45);
      back.castShadow = true;
      g.add(back);

      const roofL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 1.15), m.darkWood);
      roofL.position.set(-0.4, 1.05, 0);
      roofL.rotation.z = 0.52;
      roofL.castShadow = true;
      g.add(roofL);

      const roofR = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 1.15), m.darkWood);
      roofR.position.set(0.4, 1.05, 0);
      roofR.rotation.z = -0.52;
      roofR.castShadow = true;
      g.add(roofR);

      const manger = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.25, 0.36), m.sand);
      manger.position.set(0, 0.15, 0.12);
      g.add(manger);

      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), m.glowGold);
      star.position.set(0, 1.85, 0);
      g.add(star);
      g.userData.spinTarget = star;
      return g;
    },

    'gieogiong.html'(m) {
      const g = new THREE.Group();
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.2, 0.18, 16), m.earth);
      soil.position.y = 0.09;
      g.add(soil);

      const stalks = new THREE.Group();
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const r = i === 0 ? 0 : 0.62;
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.95 + (i % 3) * 0.15, 6), m.gold);
        stalk.position.set(Math.cos(a) * r, 0.6, Math.sin(a) * r);
        stalk.castShadow = true;
        stalks.add(stalk);

        const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), m.glowGold);
        head.scale.set(0.7, 1.7, 0.7);
        head.position.set(Math.cos(a) * r, 1.15 + (i % 3) * 0.15, Math.sin(a) * r);
        stalks.add(head);
      }
      g.add(stalks);
      return g;
    },

    'banhca.html'(m) {
      const g = new THREE.Group();
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.65, 0.55, 14), m.wood);
      basket.position.y = 0.28;
      basket.castShadow = true;
      g.add(basket);

      // 5 loaves
      [[-0.32, 0.62, 0.15], [0.28, 0.64, 0.2], [0, 0.68, -0.2], [-0.18, 0.78, -0.02], [0.22, 0.78, -0.05]].forEach((p) => {
        const loaf = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), m.sand);
        loaf.scale.set(1.3, 0.72, 0.9);
        loaf.position.set(p[0], p[1], p[2]);
        g.add(loaf);
      });

      // 2 fish
      [-0.35, 0.35].forEach((x, idx) => {
        const fish = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), m.silver);
        fish.scale.set(1.8, 0.7, 0.55);
        fish.position.set(x, 0.98, 0.22);
        fish.rotation.y = idx === 0 ? 0.35 : -0.35;
        g.add(fish);
      });
      return g;
    },

    'nguoichan.html'(m) {
      const g = new THREE.Group();
      const hill = new THREE.Mesh(new THREE.SphereGeometry(1.15, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), m.grass);
      hill.scale.set(1.1, 0.45, 1.1);
      hill.position.y = 0.02;
      g.add(hill);

      // Sheep
      [[-0.35, 0.42, 0.25], [0.42, 0.38, -0.2]].forEach((p) => {
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), m.ivory);
        body.scale.set(1.25, 0.9, 0.95);
        body.position.set(p[0], p[1], p[2]);
        body.castShadow = true;
        g.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), m.rockDark);
        head.position.set(p[0] + 0.3, p[1] + 0.1, p[2]);
        g.add(head);
      });

      // Shepherd's crook
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.4, 8), m.wood);
      staff.position.set(0.05, 0.95, 0);
      g.add(staff);
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 8, 14, Math.PI), m.wood);
      hook.position.set(0.25, 1.65, 0);
      g.add(hook);
      return g;
    },

    'xaynha.html'(m) {
      const g = new THREE.Group();
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), m.rockDark);
      rock.scale.set(1.25, 0.72, 1.15);
      rock.position.y = 0.38;
      rock.castShadow = true;
      g.add(rock);

      const house = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.65, 0.88), m.ivory);
      house.position.y = 1.12;
      house.castShadow = true;
      g.add(house);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.56, 4), m.crimson);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 1.72;
      roof.castShadow = true;
      g.add(roof);
      return g;
    },

    'ditren.html'(m) {
      const g = new THREE.Group();
      const sea = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.12, 22), m.water);
      sea.position.y = 0.06;
      g.add(sea);

      const ripple = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.04, 8, 24), m.glowGold);
      ripple.rotation.x = Math.PI / 2;
      ripple.position.y = 0.14;
      g.add(ripple);

      const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 1.05, 12), m.ivory);
      robe.position.y = 0.68;
      robe.castShadow = true;
      g.add(robe);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), m.skin);
      head.position.y = 1.38;
      g.add(head);

      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.03, 8, 20), m.glowGold);
      halo.position.set(0, 1.56, -0.08);
      g.add(halo);
      return g;
    },

    'nguoisamari.html'(m) {
      const g = new THREE.Group();
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.22, 24), m.gold);
      coin.rotation.x = Math.PI / 2;
      coin.position.y = 0.95;
      coin.castShadow = true;
      g.add(coin);

      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.24, 24), m.ivory);
      face.rotation.x = Math.PI / 2;
      face.position.y = 0.95;
      g.add(face);

      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.82, 0.28), m.crimson);
      crossV.position.y = 0.95;
      g.add(crossV);

      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.24, 0.28), m.crimson);
      crossH.position.y = 0.95;
      g.add(crossH);
      g.userData.bobTarget = coin;
      return g;
    },

    'conhoang.html'(m) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.82, 0.95), m.ivory);
      body.position.y = 0.42;
      body.castShadow = true;
      g.add(body);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.62, 4), m.terracotta);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 1.12;
      roof.castShadow = true;
      g.add(roof);

      const doorway = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.56, 0.12), m.glowGold);
      doorway.position.set(0, 0.28, 0.48);
      g.add(doorway);
      return g;
    },

    'tk&ps.html'(m) {
      const g = new THREE.Group();
      const hill = new THREE.Mesh(new THREE.SphereGeometry(1.1, 14, 12, 0, Math.PI * 2, 0, Math.PI / 2), m.earth);
      hill.scale.set(1.15, 0.48, 1.05);
      hill.position.y = 0.02;
      g.add(hill);

      // Cross
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.55, 0.16), m.darkWood);
      crossV.position.set(-0.25, 1.05, -0.1);
      crossV.castShadow = true;
      g.add(crossV);

      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.16, 0.16), m.darkWood);
      crossH.position.set(-0.25, 1.45, -0.1);
      crossH.castShadow = true;
      g.add(crossH);

      // Empty tomb & rolled stone with radiant light
      const tomb = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.42, 12), m.glowGold);
      tomb.rotation.x = Math.PI / 2;
      tomb.position.set(0.45, 0.35, 0.28);
      g.add(tomb);

      const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 14), m.stone);
      stone.rotation.x = Math.PI / 2;
      stone.position.set(0.92, 0.35, 0.42);
      g.add(stone);
      return g;
    }
  };

  // =========================================================
  // MAIN INITIALIZATION
  // =========================================================
  window.addEventListener('DOMContentLoaded', () => {
    const hubRoot = document.getElementById('dioramaHubContainer');
    const gridEl = document.getElementById('educationGamesGrid');
    if (!hubRoot || !gridEl) return;

    // 1. Collect all games from the existing DOM grid (single source of truth)
    const rawCards = Array.from(gridEl.querySelectorAll('.compact-game-card'));
    const cardMap = new Map();
    rawCards.forEach((card) => {
      const href = card.getAttribute('href') || '';
      const title = (card.querySelector('h3')?.textContent || '').trim();
      const emoji = (card.querySelector('.compact-emoji')?.textContent || '📖').trim();
      cardMap.set(href, { href, title, emoji });
    });

    const games = [];
    JOURNEY_ORDER.forEach((href) => {
      if (cardMap.has(href)) {
        games.push(cardMap.get(href));
        cardMap.delete(href);
      }
    });
    cardMap.forEach((item) => games.push(item));

    // Check WebGL availability
    if (typeof THREE === 'undefined') {
      fallbackToGrid();
      return;
    }

    const isMobile = window.innerWidth <= 900 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !isMobile, powerPreference: 'high-performance' });
    } catch (e) {
      fallbackToGrid();
      return;
    }

    // View mode toggle wiring
    const btnMode3D = document.getElementById('viewMode3DBtn');
    const btnModeGrid = document.getElementById('viewModeGridBtn');
    const btnModeGridFull = document.getElementById('viewModeGridFullBtn');

    function enter3DMode() {
      hubRoot.classList.remove('hidden');
      gridEl.classList.add('hidden');
      if (btnMode3D) btnMode3D.classList.add('active');
      if (btnModeGrid) btnModeGrid.classList.remove('active');
      onResize();
    }

    function enterGridMode() {
      hubRoot.classList.add('hidden');
      gridEl.classList.remove('hidden');
      if (btnModeGrid) btnModeGrid.classList.add('active');
      if (btnMode3D) btnMode3D.classList.remove('active');
    }

    if (btnMode3D) btnMode3D.addEventListener('click', enter3DMode);
    if (btnModeGrid) btnModeGrid.addEventListener('click', enterGridMode);
    if (btnModeGridFull) btnModeGridFull.addEventListener('click', enterGridMode);

    function fallbackToGrid() {
      enterGridMode();
    }

    // 2. Setup Three.js Scene, Camera, Renderer
    const canvasHost = document.getElementById('dioramaCanvasHost');
    const width = canvasHost.clientWidth || 960;
    const height = canvasHost.clientHeight || 560;

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    canvasHost.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1224);
    scene.fog = new THREE.FogExp2(0x0d1730, 0.0085);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 220);

    // Lighting
    const hemiLight = new THREE.HemisphereLight(0xdceeff, 0x3b2c1a, 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff1d6, 1.35);
    sunLight.position.set(18, 34, 22);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 110;
    const d = 62;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x6fb8ff, 0.45);
    rimLight.position.set(-22, 16, -24);
    scene.add(rimLight);

    const materials = createMaterials();

    // 3. Starry Sky + Ambient Sea
    const starGeo = new THREE.BufferGeometry();
    const starCount = 450;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 65 + Math.random() * 45;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.45;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = 10 + r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xffe8a3, size: 0.42, transparent: true, opacity: 0.82 });
    scene.add(new THREE.Points(starGeo, starMat));

    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 360, 24, 24),
      new THREE.MeshStandardMaterial({
        color: 0x0d2847,
        roughness: 0.25,
        metalness: 0.35
      })
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -2.4;
    ocean.receiveShadow = true;
    scene.add(ocean);

    // 4. Large Sculpted Island Continent & Spacious Winding Journey Path
    function getIslandHeight(x, z) {
      const nx = x / 48;
      const nz = z / 30;
      const angle = Math.atan2(nz, nx);
      const coastWobble =
        0.12 * Math.sin(angle * 3 + 0.5) +
        0.07 * Math.cos(angle * 5 - 1.1) +
        0.04 * Math.sin(angle * 8);
      const dist = Math.hypot(nx, nz) - coastWobble;

      if (dist > 1.06) return -3.2;
      const edgeFade = THREE.MathUtils.clamp((1.06 - dist) / 0.24, 0, 1);
      const smoothEdge = edgeFade * edgeFade * (3 - 2 * edgeFade);
      const hills =
        0.75 * Math.sin(x * 0.09) * Math.cos(z * 0.11) +
        0.45 * Math.cos(x * 0.16 + z * 0.12);
      return -2.8 + smoothEdge * (3.0 + hills * 0.55);
    }

    const terrainGeo = new THREE.PlaneGeometry(112, 76, 84, 58);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);
    const cGrass = new THREE.Color(0x458b3f);
    const cHighGrass = new THREE.Color(0x559e49);
    const cSand = new THREE.Color(0xd7b377);
    const cCliff = new THREE.Color(0x5b442d);
    const tmpColor = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const vy = getIslandHeight(vx, vz);
      posAttr.setY(i, vy);

      if (vy < -1.1) {
        tmpColor.copy(cCliff);
      } else if (vy < -0.15) {
        tmpColor.copy(cSand);
      } else if (vy > 0.55) {
        tmpColor.copy(cHighGrass);
      } else {
        tmpColor.copy(cGrass);
      }
      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.02
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    terrainMesh.castShadow = true;
    scene.add(terrainMesh);

    // Spacious S-curve journey path across the large continent
    const pathPoints = [];
    const total = games.length;
    for (let i = 0; i < total; i++) {
      const t = i / Math.max(1, total - 1);
      const x = -39 + t * 78;
      const z = Math.sin(t * Math.PI * 2.2) * 16.5;
      const y = Math.max(0.15, getIslandHeight(x, z) + 0.08);
      pathPoints.push(new THREE.Vector3(x, y, z));
    }

    const journeyCurve = new THREE.CatmullRomCurve3(pathPoints);

    // Golden cobblestone path tube
    const pathGeo = new THREE.TubeGeometry(journeyCurve, 160, 0.72, 8, false);
    const pathMesh = new THREE.Mesh(pathGeo, materials.pathGold);
    pathMesh.scale.set(1, 0.14, 1);
    pathMesh.position.y = 0.04;
    pathMesh.receiveShadow = true;
    scene.add(pathMesh);

    // Scenic groves, boulders & ponds scattered across the large open landmass (avoiding path)
    for (let i = 0; i < 64; i++) {
      const angle = i * 2.39996; // Golden angle distribution
      const rad = 8 + Math.sqrt(i / 64) * 34;
      const tx = Math.cos(angle) * rad * 1.15;
      const tz = Math.sin(angle) * rad * 0.72;
      const ty = getIslandHeight(tx, tz);
      if (ty < 0.05) continue;

      let tooCloseToPath = false;
      for (let j = 0; j < pathPoints.length; j++) {
        if (Math.hypot(tx - pathPoints[j].x, tz - pathPoints[j].z) < 4.4) {
          tooCloseToPath = true;
          break;
        }
      }
      if (tooCloseToPath) continue;

      if (i % 7 === 0) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65 + (i % 3) * 0.25, 0), materials.rockDark);
        rock.scale.set(1.2, 0.7, 1.0);
        rock.position.set(tx, ty + 0.25, tz);
        rock.castShadow = true;
        rock.receiveShadow = true;
        scene.add(rock);
      } else {
        const tree = buildTree(materials, 0.8 + (i % 3) * 0.22, i % 3 === 0);
        tree.position.set(tx, ty - 0.05, tz);
        scene.add(tree);
      }
    }

    // Floating clouds around the continent
    const clouds = [];
    for (let i = 0; i < 14; i++) {
      const cg = new THREE.Group();
      for (let j = 0; j < 3; j++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(1.1 - j * 0.2, 10, 10), materials.cloud);
        puff.scale.set(1.6, 0.65, 1.15);
        puff.position.set((j - 1) * 1.05, (j % 2) * 0.2, 0);
        cg.add(puff);
      }
      cg.position.set(-46 + i * 7.2, 6.2 + (i % 3) * 1.8, (i % 2 === 0 ? 1 : -1) * (16 + (i % 4) * 4.5));
      cg.userData.baseX = cg.position.x;
      cg.userData.speed = 0.25 + (i % 3) * 0.12;
      scene.add(cg);
      clouds.push(cg);
    }

    // 5. Place the 20 Miniature 3D Diorama Clusters
    const dioramaNodes = [];
    const interactiveMeshes = [];

    games.forEach((game, idx) => {
      const pt = pathPoints[idx];
      const cluster = new THREE.Group();
      cluster.position.set(pt.x, pt.y, pt.z);

      // Pedestal
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.72, 0.26, 20), materials.stone);
      pedestal.position.y = 0.08;
      pedestal.receiveShadow = true;
      pedestal.castShadow = true;
      cluster.add(pedestal);

      // Glowing selection ring
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.62, 1.84, 32), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.22;
      cluster.add(ring);

      // Diorama sculpture
      const builder = DIORAMA_BUILDERS[game.href] || DIORAMA_BUILDERS['7ngayST.html'];
      const model = builder(materials);
      model.position.y = 0.2;
      cluster.add(model);

      // Invisible generous hit cylinder for smooth clicking & hovering
      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.75, 1.75, 2.6, 12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.y = 1.25;
      hitMesh.userData.dioramaIndex = idx;
      cluster.add(hitMesh);
      interactiveMeshes.push(hitMesh);

      scene.add(cluster);
      dioramaNodes.push({
        index: idx,
        game,
        cluster,
        model,
        ring,
        ringMat,
        worldPos: pt.clone()
      });
    });

    // 5b. Heavenly Sky Light Beam (Ánh sáng nhẹ từ trời chiếu xuống)
    const beamGradTex = makeCanvasTexture(128, (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0.0, 'rgba(255, 244, 200, 0.0)');
      grad.addColorStop(0.35, 'rgba(255, 236, 170, 0.25)');
      grad.addColorStop(0.8, 'rgba(255, 224, 130, 0.55)');
      grad.addColorStop(1.0, 'rgba(255, 215, 110, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
    });

    const skyBeamGroup = new THREE.Group();

    const outerBeamMat = new THREE.MeshBasicMaterial({
      map: beamGradTex,
      color: 0xffe699,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const outerBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 2.05, 13.5, 32, 1, true),
      outerBeamMat
    );
    outerBeam.position.y = 6.9;
    skyBeamGroup.add(outerBeam);

    const innerBeamMat = new THREE.MeshBasicMaterial({
      map: beamGradTex,
      color: 0xfff6d6,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const innerBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 1.02, 13.5, 24, 1, true),
      innerBeamMat
    );
    innerBeam.position.y = 6.9;
    skyBeamGroup.add(innerBeam);

    const haloTex = makeCanvasTexture(128, (ctx, s) => {
      const r = s / 2;
      const g = ctx.createRadialGradient(r, r, 0, r, r, r);
      g.addColorStop(0.0, 'rgba(255, 235, 165, 0.75)');
      g.addColorStop(0.55, 'rgba(255, 215, 110, 0.28)');
      g.addColorStop(1.0, 'rgba(255, 215, 110, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    });
    const groundHaloMat = new THREE.MeshBasicMaterial({
      map: haloTex,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const groundHalo = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), groundHaloMat);
    groundHalo.rotation.x = -Math.PI / 2;
    groundHalo.position.y = 0.24;
    skyBeamGroup.add(groundHalo);

    const skySpotLight = new THREE.PointLight(0xffe599, 1.45, 9.5, 1.6);
    skySpotLight.position.set(0, 3.8, 0);
    skyBeamGroup.add(skySpotLight);

    skyBeamGroup.position.copy(pathPoints[0]);
    scene.add(skyBeamGroup);

    // 6. Camera Orbit + Path Glide Controller
    let targetFocus = pathPoints[0].clone().add(new THREE.Vector3(0, 0.8, 0));
    let desiredFocus = targetFocus.clone();
    let camYaw = 0.15;
    let desiredYaw = 0.15;
    let camPitch = 0.56;
    let desiredPitch = 0.56;
    let camDist = 13.5;
    let desiredDist = 13.5;
    let activeIndex = 0;
    let isOverviewMode = false;

    function focusOnStory(idx, zoomClose = true) {
      isOverviewMode = false;
      activeIndex = Math.max(0, Math.min(games.length - 1, idx));
      const p = pathPoints[activeIndex];
      desiredFocus.set(p.x, p.y + 0.85, p.z);
      if (zoomClose) {
        const isMobile = window.innerWidth < 768;
        desiredDist = isMobile ? 14.5 : 11.5;
        desiredPitch = 0.52;
      }
      updateDockActiveState();
    }

    function syncNearestStoryToFocus() {
      let bestIdx = activeIndex;
      let bestDist = Infinity;
      for (let i = 0; i < pathPoints.length; i++) {
        const dx = pathPoints[i].x - desiredFocus.x;
        const dz = pathPoints[i].z - desiredFocus.z;
        const d = dx * dx + dz * dz;
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      if (bestIdx !== activeIndex) {
        activeIndex = bestIdx;
        updateDockActiveState();
      }
    }

    function showOverview() {
      isOverviewMode = true;
      desiredFocus.set(0, 0.8, 0);
      desiredDist = 68;
      desiredPitch = 0.72;
      desiredYaw = 0.08;
    }

    // Pointer / Touch Drag & Raycast
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.2);
    const planeHit = new THREE.Vector3();
    let isDragging = false;
    let dragMode = 'pan'; // 'pan' (default left/right glide) or 'orbit' (right-click/Alt)
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;
    let holdStartTime = 0;
    let holdDir = 0; // -1 = left, +1 = right, 0 = none
    let didHoldMove = false;
    let hoveredIdx = -1;
    let pinchDist = 0;

    const domEl = renderer.domElement;

    function updatePointerNDC(clientX, clientY) {
      const rect = domEl.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    }

    domEl.addEventListener('contextmenu', (e) => e.preventDefault());

    domEl.addEventListener('pointerdown', (e) => {
      updatePointerNDC(e.clientX, e.clientY);
      isDragging = true;
      dragMode = (e.button === 2 || e.shiftKey) ? 'pan' : 'orbit';
      downX = lastX = e.clientX;
      downY = lastY = e.clientY;
      holdStartTime = performance.now();
      holdDir = pointer.x >= 0.18 ? 1 : pointer.x <= -0.18 ? -1 : 0;
      didHoldMove = false;
      domEl.style.cursor = 'grabbing';
      try {
        domEl.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    domEl.addEventListener('pointermove', (e) => {
      updatePointerNDC(e.clientX, e.clientY);

      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;

        if (dragMode === 'pan') {
          isOverviewMode = false;
          const panSpeed = desiredDist * 0.0024;
          const right = new THREE.Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw));
          const forward = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));
          desiredFocus.addScaledVector(right, -dx * panSpeed);
          desiredFocus.addScaledVector(forward, -dy * panSpeed);
          desiredFocus.x = THREE.MathUtils.clamp(desiredFocus.x, -44, 44);
          desiredFocus.z = THREE.MathUtils.clamp(desiredFocus.z, -24, 24);
          syncNearestStoryToFocus();
        } else {
          // Drag to rotate 360° freely around the island / monument (desktop + mobile)
          desiredYaw -= dx * 0.007;
          desiredPitch = THREE.MathUtils.clamp(desiredPitch + dy * 0.0055, 0.18, 1.32);
        }
        return;
      }

      // Hover raycast
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      hoveredIdx = hits.length > 0 ? hits[0].object.userData.dioramaIndex : -1;
      domEl.style.cursor = hoveredIdx >= 0 ? 'pointer' : 'grab';
    });

    function endPointerDrag(e, allowClick) {
      if (!isDragging) return;
      isDragging = false;
      holdDir = 0;
      domEl.style.cursor = hoveredIdx >= 0 ? 'pointer' : 'grab';
      if (!allowClick || didHoldMove) return;

      const moveDist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (moveDist < 8) {
        updatePointerNDC(e.clientX, e.clientY);
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(interactiveMeshes, false);
        if (hits.length > 0) {
          const idx = hits[0].object.userData.dioramaIndex;
          const node = dioramaNodes[idx];
          if (node) {
            window.location.href = node.game.href;
          }
          return;
        }

        // Clicked on empty space / island / water: move to clicked station or step forward/backward
        let movedToStation = false;
        if (raycaster.ray.intersectPlane(groundPlane, planeHit)) {
          let bestIdx = -1;
          let bestDist = Infinity;
          for (let i = 0; i < pathPoints.length; i++) {
            const d = planeHit.distanceTo(pathPoints[i]);
            if (d < bestDist) {
              bestDist = d;
              bestIdx = i;
            }
          }
          if (bestIdx >= 0 && bestIdx !== activeIndex && bestDist < 5.2) {
            focusOnStory(bestIdx, true);
            movedToStation = true;
          }
        }

        if (!movedToStation) {
          if (pointer.x >= 0) {
            focusOnStory(activeIndex + 1, true);
          } else {
            focusOnStory(activeIndex - 1, true);
          }
        }
      }
    }

    domEl.addEventListener('pointerup', (e) => endPointerDrag(e, true));
    domEl.addEventListener('pointercancel', (e) => endPointerDrag(e, false));

    domEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      desiredDist = THREE.MathUtils.clamp(desiredDist + e.deltaY * 0.022, 6.5, 82);
    }, { passive: false });

    // Touch pinch-to-zoom
    domEl.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        pinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
      }
    }, { passive: true });

    domEl.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2) {
        const dNow = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        desiredDist = THREE.MathUtils.clamp(desiredDist - (dNow - pinchDist) * 0.04, 6.5, 52);
        pinchDist = dNow;
      }
    }, { passive: true });

    // Keyboard navigation
    window.addEventListener('keydown', (e) => {
      if (hubRoot.classList.contains('hidden')) return;
      if (e.key === 'ArrowRight') focusOnStory(activeIndex + 1);
      if (e.key === 'ArrowLeft') focusOnStory(activeIndex - 1);
    });

    // 7. Build Bottom Story Quick-Jump Dock & Hover Tooltip
    const tooltipEl = document.getElementById('dioramaTooltip');
    const tooltipNum = document.getElementById('dioramaTooltipNum');
    const tooltipTitle = document.getElementById('dioramaTooltipTitle');
    const tooltipEmoji = document.getElementById('dioramaTooltipEmoji');

    const dockStrip = document.getElementById('dioramaStoryStrip');
    const dockButtons = [];
    games.forEach((g, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'diorama-chip';
      btn.title = `${idx + 1}. ${g.title}`;
      btn.innerHTML = `<span class="chip-emoji">${g.emoji}</span><span class="chip-name">${g.title}</span>`;
      btn.addEventListener('click', () => {
        if (activeIndex === idx && desiredDist < 14) {
          window.location.href = g.href;
        } else {
          focusOnStory(idx);
        }
      });
      dockStrip.appendChild(btn);
      dockButtons.push(btn);
    });

    function updateDockActiveState() {
      dockButtons.forEach((b, i) => {
        b.classList.toggle('active', i === activeIndex);
      });
      const activeBtn = dockButtons[activeIndex];
      if (activeBtn) {
        activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }

    document.getElementById('dioramaPrevBtn')?.addEventListener('click', () => focusOnStory(activeIndex - 1));
    document.getElementById('dioramaNextBtn')?.addEventListener('click', () => focusOnStory(activeIndex + 1));
    document.getElementById('dioramaOverviewBtn')?.addEventListener('click', showOverview);

    // Floating Left/Right Map Navigation Buttons (Click = step, Hold = smooth glide)
    let edgeHoldDir = 0;
    let edgeHoldStart = 0;
    let edgeDidGlide = false;

    function bindEdgeButton(btn, dir) {
      if (!btn) return;
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        edgeHoldDir = dir;
        edgeHoldStart = performance.now();
        edgeDidGlide = false;
      });
      const stopEdge = (e) => {
        if (edgeHoldDir !== dir) return;
        const wasGlide = edgeDidGlide;
        edgeHoldDir = 0;
        if (!wasGlide && e.type === 'pointerup') {
          focusOnStory(activeIndex + dir);
        }
      };
      btn.addEventListener('pointerup', stopEdge);
      btn.addEventListener('pointerleave', stopEdge);
      btn.addEventListener('pointercancel', stopEdge);
    }

    bindEdgeButton(document.getElementById('dioramaEdgeLeftBtn'), -1);
    bindEdgeButton(document.getElementById('dioramaEdgeRightBtn'), 1);

    // Start focused gently on the first chapter
    focusOnStory(0, true);
    targetFocus.copy(desiredFocus);

    // 8. Resize Handler
    function onResize() {
      if (hubRoot.classList.contains('hidden')) return;
      const w = canvasHost.clientWidth || 960;
      const h = canvasHost.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener('resize', onResize);

    // 9. Animation Loop
    const clock = new THREE.Clock();
    const projVec = new THREE.Vector3();

    function animate() {
      requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      // Edge button press-and-hold smooth map glide
      if (edgeHoldDir !== 0 && performance.now() - edgeHoldStart > 220) {
        edgeDidGlide = true;
        isOverviewMode = false;
        const right = new THREE.Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw));
        desiredFocus.addScaledVector(right, edgeHoldDir * 17 * dt);
        desiredFocus.x = THREE.MathUtils.clamp(desiredFocus.x, -36, 36);
        desiredFocus.z = THREE.MathUtils.clamp(desiredFocus.z, -10, 10);
        syncNearestStoryToFocus();
      }

      // Press-and-hold on left/right side of screen to glide continuously along the camera's right axis
      if (isDragging && holdDir !== 0 && dragMode === 'orbit') {
        const dragMoved = Math.hypot(lastX - downX, lastY - downY);
        if (dragMoved < 10 && performance.now() - holdStartTime > 220) {
          didHoldMove = true;
          isOverviewMode = false;
          const right = new THREE.Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw));
          desiredFocus.addScaledVector(right, holdDir * 16 * dt);
          desiredFocus.x = THREE.MathUtils.clamp(desiredFocus.x, -44, 44);
          desiredFocus.z = THREE.MathUtils.clamp(desiredFocus.z, -24, 24);
          syncNearestStoryToFocus();
        }
      }

      // Smooth camera interpolation
      targetFocus.lerp(desiredFocus, 0.085);
      camYaw += (desiredYaw - camYaw) * 0.085;
      camPitch += (desiredPitch - camPitch) * 0.085;
      camDist += (desiredDist - camDist) * 0.085;

      const cx = targetFocus.x + camDist * Math.cos(camPitch) * Math.sin(camYaw);
      const cy = targetFocus.y + camDist * Math.sin(camPitch);
      const cz = targetFocus.z + camDist * Math.cos(camPitch) * Math.cos(camYaw);
      camera.position.set(cx, cy, cz);
      camera.lookAt(targetFocus);

      // Drift clouds
      clouds.forEach((c) => {
        c.position.x = c.userData.baseX + Math.sin(t * 0.15 * c.userData.speed) * 2.2;
      });

      // Animate dioramas (bobbing, spinning, hover & active selection scale)
      const beamTargetIdx = hoveredIdx >= 0 ? hoveredIdx : activeIndex;
      const beamNode = dioramaNodes[beamTargetIdx];
      if (beamNode) {
        skyBeamGroup.position.lerp(beamNode.worldPos, 0.14);
        const pulse = 0.88 + Math.sin(t * 2.4) * 0.12;
        outerBeamMat.opacity = 0.46 * pulse;
        innerBeamMat.opacity = 0.36 * pulse;
        groundHaloMat.opacity = 0.76 * pulse;
        skySpotLight.intensity = 1.6 * pulse;
      }

      dioramaNodes.forEach((node) => {
        const isHovered = node.index === hoveredIdx;
        const isActive = node.index === activeIndex;
        const targetScale = isHovered ? 1.15 : isActive ? 1.10 : 1.0;
        node.model.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.14);
        node.ringMat.opacity = isHovered ? 0.95 : isActive ? 0.78 + Math.sin(t * 2.4) * 0.12 : 0.2;

        if (node.model.userData.spinTarget) {
          node.model.userData.spinTarget.rotation.y = t * 0.55 + node.index;
        }
        if (node.model.userData.bobTarget) {
          if (!node.model.userData.bobBaseY) {
            node.model.userData.bobBaseY = node.model.userData.bobTarget.position.y;
          }
          node.model.userData.bobTarget.position.y =
            node.model.userData.bobBaseY + Math.sin(t * 2.1 + node.index) * 0.08;
        }
        if (node.model.userData.rockTarget) {
          node.model.userData.rockTarget.rotation.z = Math.sin(t * 1.6 + node.index) * 0.06;
        }
      });

      // Update floating 2D tooltip above hovered or selected 3D diorama
      const tooltipIdx = hoveredIdx >= 0 ? hoveredIdx : (!isOverviewMode ? activeIndex : -1);
      if (tooltipIdx >= 0 && tooltipEl) {
        const node = dioramaNodes[tooltipIdx];
        projVec.copy(node.worldPos).add(new THREE.Vector3(0, 2.55, 0));
        projVec.project(camera);
        if (projVec.z < 1) {
          const w = canvasHost.clientWidth;
          const h = canvasHost.clientHeight;
          const sx = (projVec.x * 0.5 + 0.5) * w;
          const sy = (-projVec.y * 0.5 + 0.5) * h;
          tooltipEl.style.left = `${sx}px`;
          tooltipEl.style.top = `${sy}px`;
          tooltipNum.textContent = `Chặng ${tooltipIdx + 1}/${games.length}`;
          tooltipEmoji.textContent = node.game.emoji;
          tooltipTitle.textContent = node.game.title;
          tooltipEl.classList.remove('hidden');
        } else {
          tooltipEl.classList.add('hidden');
        }
      } else if (tooltipEl) {
        tooltipEl.classList.add('hidden');
      }

      renderer.render(scene, camera);
    }

    animate();
  });
})();
