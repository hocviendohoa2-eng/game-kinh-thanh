/**
 * 3D Artifact Showcase & Progression (Tủ Trưng Bày Bảo Vật & Huy Hiệu) for giaoduc.html
 * Uses Three.js r128 to render 20 detailed 3D Biblical artifacts (David's slingshot,
 * Ark of the Covenant, oil lamp, brass trumpet, golden harp, etc.) on illuminated museum
 * pedestals with overhead spotlights, 360° inspection, and progression tracking.
 */
(function () {
  'use strict';

  const PROGRESS_KEY = 'aslc_edu_artifacts_unlocked_v1';

  function loadUnlockedSet() {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      return new Set(raw ? JSON.parse(raw) : []);
    } catch (_) {
      return new Set();
    }
  }

  function markUnlocked(href) {
    try {
      const set = loadUnlockedSet();
      set.add(href);
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(Array.from(set)));
    } catch (_) {}
  }

  // =========================================================
  // PROCEDURAL PBR MATERIALS FOR MUSEUM ARTIFACTS
  // =========================================================
  function makeCanvasTex(size, drawFn) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    drawFn(ctx, size);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function makeMarbleTex(baseHex, veinHex) {
    return makeCanvasTex(256, (ctx, s) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = veinHex;
      for (let i = 0; i < 18; i++) {
        ctx.globalAlpha = 0.14 + (i % 4) * 0.05;
        ctx.lineWidth = 1 + (i % 3);
        ctx.beginPath();
        let x = (i * 37) % s;
        let y = 0;
        ctx.moveTo(x, y);
        for (let step = 1; step <= 8; step++) {
          x += Math.sin(step * 1.4 + i) * 24;
          y = (step / 8) * s;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    });
  }

  function createMaterials() {
    const darkMarble = makeMarbleTex('#141a2b', '#38466b');
    const lightMarble = makeMarbleTex('#e5e0d5', '#b8b0a0');

    return {
      marbleDark: new THREE.MeshStandardMaterial({ map: darkMarble, roughness: 0.25, metalness: 0.18 }),
      marbleLight: new THREE.MeshStandardMaterial({ map: lightMarble, roughness: 0.35, metalness: 0.08 }),
      gold: new THREE.MeshStandardMaterial({
        color: 0xffcf56,
        roughness: 0.22,
        metalness: 0.9,
        emissive: 0x3b2600,
        emissiveIntensity: 0.22
      }),
      bronze: new THREE.MeshStandardMaterial({
        color: 0xcd8c46,
        roughness: 0.28,
        metalness: 0.85,
        emissive: 0x261404,
        emissiveIntensity: 0.18
      }),
      silver: new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.2,
        metalness: 0.92
      }),
      wood: new THREE.MeshStandardMaterial({ color: 0x7c4a24, roughness: 0.68, metalness: 0.05 }),
      darkWood: new THREE.MeshStandardMaterial({ color: 0x472812, roughness: 0.72, metalness: 0.05 }),
      leather: new THREE.MeshStandardMaterial({ color: 0x5c3317, roughness: 0.78, metalness: 0.05 }),
      stone: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72, metalness: 0.08 }),
      crystalBlue: new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.15,
        metalness: 0.25,
        transparent: true,
        opacity: 0.88
      }),
      ruby: new THREE.MeshStandardMaterial({
        color: 0xe11d48,
        roughness: 0.15,
        metalness: 0.3,
        emissive: 0x52081b,
        emissiveIntensity: 0.35
      }),
      emerald: new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        roughness: 0.32,
        metalness: 0.15
      }),
      glowGold: new THREE.MeshStandardMaterial({
        color: 0xffe89e,
        emissive: 0xffbe3b,
        emissiveIntensity: 0.95,
        roughness: 0.18
      }),
      ivory: new THREE.MeshStandardMaterial({ color: 0xf8f3e8, roughness: 0.48, metalness: 0.05 }),
      rope: new THREE.MeshStandardMaterial({ color: 0xd6b88d, roughness: 0.85, metalness: 0.02 })
    };
  }

  // =========================================================
  // 20 SHARP 3D ARTIFACT BUILDERS (REPLACING SIMPLE EMOJIS)
  // =========================================================
  const ARTIFACT_BUILDERS = {
    // 1. Bảy Ngày Sáng Tạo: Quả Địa Cầu Pha Lê & Vòng Nhật Thực Vàng
    '7ngayST.html'(m) {
      const g = new THREE.Group();
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.68, 28, 28), m.crystalBlue);
      globe.position.y = 0.95;
      globe.castShadow = true;
      g.add(globe);

      const land1 = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 14), m.emerald);
      land1.scale.set(1.2, 0.7, 0.45);
      land1.position.set(0.24, 1.06, 0.52);
      g.add(land1);

      const meridian = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.045, 12, 36), m.gold);
      meridian.position.y = 0.95;
      meridian.rotation.y = 0.4;
      g.add(meridian);

      const sun = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), m.glowGold);
      sun.position.set(0.95, 1.35, 0.15);
      g.add(sun);
      return g;
    },

    // 2. David & Goliath: Chiếc Ná Của Đa-vít & 5 Viên Đá Cuội
    'david.html'(m) {
      const g = new THREE.Group();
      // Y-shaped carved wooden handle + forks
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.85, 12), m.wood);
      handle.position.y = 0.48;
      handle.castShadow = true;
      g.add(handle);

      [-1, 1].forEach((side) => {
        const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.65, 10), m.wood);
        fork.position.set(side * 0.24, 1.05, 0);
        fork.rotation.z = -side * 0.48;
        fork.castShadow = true;
        g.add(fork);

        // Taut leather/rope band
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.52, 8), m.rope);
        band.position.set(side * 0.22, 1.28, -0.22);
        band.rotation.x = 0.82;
        band.rotation.z = side * 0.35;
        g.add(band);
      });

      // Leather pouch holding a glowing smooth stone
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.08), m.leather);
      pouch.position.set(0, 1.18, -0.42);
      g.add(pouch);

      const mainStone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 1), m.glowGold);
      mainStone.position.set(0, 1.2, -0.35);
      g.add(mainStone);

      // 4 smooth river stones on base
      [[-0.36, 0.1, 0.28], [-0.15, 0.09, 0.36], [0.22, 0.1, 0.32], [0.38, 0.09, 0.18]].forEach((p) => {
        const st = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), m.stone);
        st.scale.set(1.2, 0.75, 1.0);
        st.position.set(p[0], p[1], p[2]);
        g.add(st);
      });
      return g;
    },

    // 3. Hành Trình Giô-na: La Bàn Đồng Cổ & Cá Voi Bạc
    'giona.html'(m) {
      const g = new THREE.Group();
      const compassRing = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.08, 14, 32), m.bronze);
      compassRing.position.y = 0.85;
      compassRing.castShadow = true;
      g.add(compassRing);

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 16), m.crystalBlue);
      body.scale.set(1.45, 0.82, 0.85);
      body.position.set(0, 0.85, 0);
      body.castShadow = true;
      g.add(body);

      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.42, 4), m.crystalBlue);
      tail.rotation.z = Math.PI / 3;
      tail.scale.set(0.45, 1, 1.4);
      tail.position.set(-0.65, 1.02, 0);
      g.add(tail);
      return g;
    },

    // 4. Vườn Địa Đàng: Cây Sự Thật Vàng & Trái Ngọc
    'vuon.html'(m) {
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 1.05, 12), m.bronze);
      trunk.position.y = 0.52;
      trunk.castShadow = true;
      g.add(trunk);

      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 1), m.emerald);
      crown.position.y = 1.25;
      crown.castShadow = true;
      g.add(crown);

      [[-0.32, 1.18, 0.42], [0.28, 1.38, 0.36], [0, 1.02, -0.45]].forEach((p) => {
        const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 12), m.glowGold);
        fruit.position.set(p[0], p[1], p[2]);
        g.add(fruit);
      });
      return g;
    },

    // 5. Con Tàu Nô-ê: Mô Hình Tàu Gỗ & Cầu Vồng Vàng
    'noe.html'(m) {
      const g = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.38, 0.62), m.wood);
      hull.position.y = 0.32;
      hull.castShadow = true;
      g.add(hull);

      const bow = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.45, 4), m.wood);
      bow.rotation.z = -Math.PI / 2;
      bow.rotation.x = Math.PI / 4;
      bow.position.set(0.86, 0.34, 0);
      g.add(bow);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.34, 0.46), m.darkWood);
      cabin.position.y = 0.68;
      g.add(cabin);

      const rainbow = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.045, 10, 32, Math.PI), m.gold);
      rainbow.position.set(0, 0.45, -0.2);
      g.add(rainbow);
      return g;
    },

    // 6. Tháp Babel: Tháp Bậc Thang Cổ
    'babel.html'(m) {
      const g = new THREE.Group();
      [
        { rB: 0.85, rT: 0.72, h: 0.32, y: 0.16 },
        { rB: 0.66, rT: 0.54, h: 0.32, y: 0.48 },
        { rB: 0.48, rT: 0.38, h: 0.32, y: 0.8 },
        { rB: 0.32, rT: 0.22, h: 0.34, y: 1.13 }
      ].forEach((t, i) => {
        const tier = new THREE.Mesh(new THREE.CylinderGeometry(t.rT, t.rB, t.h, 8), i % 2 === 0 ? m.bronze : m.gold);
        tier.position.y = t.y;
        tier.castShadow = true;
        g.add(tier);
      });
      return g;
    },

    // 7. Áp-ra-ham & Lời Hứa: Ngôi Sao Giao Ước Vàng
    'apraham.html'(m) {
      const g = new THREE.Group();
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.24, 0.55, 12), m.bronze);
      stand.position.y = 0.28;
      g.add(stand);

      const starA = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), m.glowGold);
      starA.position.y = 0.98;
      starA.castShadow = true;
      g.add(starA);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.035, 10, 32), m.gold);
      ring.position.y = 0.98;
      ring.rotation.x = 0.5;
      g.add(ring);
      return g;
    },

    // 8. Người Gieo Giống: Bó Lúa Mì Vàng
    'gieogiong.html'(m) {
      const g = new THREE.Group();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const r = i === 0 ? 0 : 0.28;
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.05, 8), m.gold);
        stalk.position.set(Math.cos(a) * r, 0.54, Math.sin(a) * r);
        stalk.rotation.z = -Math.cos(a) * 0.14;
        stalk.rotation.x = Math.sin(a) * 0.14;
        stalk.castShadow = true;
        g.add(stalk);

        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), m.glowGold);
        ear.scale.set(0.65, 1.9, 0.65);
        ear.position.set(Math.cos(a) * r * 1.45, 1.12, Math.sin(a) * r * 1.45);
        g.add(ear);
      }
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 8, 20), m.ruby);
      tie.rotation.x = Math.PI / 2;
      tie.position.y = 0.45;
      g.add(tie);
      return g;
    },

    // 9. 5 Bánh & 2 Cá: Đĩa Bạc 5 Bánh & 2 Cá
    'banhca.html'(m) {
      const g = new THREE.Group();
      const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.52, 0.22, 24), m.bronze);
      platter.position.y = 0.16;
      platter.castShadow = true;
      g.add(platter);

      [[-0.28, 0.34, 0.12], [0.24, 0.34, 0.16], [0, 0.36, -0.2], [-0.14, 0.46, -0.02], [0.18, 0.46, -0.04]].forEach((p) => {
        const loaf = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), m.gold);
        loaf.scale.set(1.3, 0.7, 0.85);
        loaf.position.set(p[0], p[1], p[2]);
        g.add(loaf);
      });

      [-0.28, 0.28].forEach((x, idx) => {
        const fish = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), m.silver);
        fish.scale.set(1.8, 0.65, 0.5);
        fish.position.set(x, 0.64, 0.16);
        fish.rotation.y = idx === 0 ? 0.35 : -0.35;
        g.add(fish);
      });
      return g;
    },

    // 10. Vượt Biển Đỏ: Cây Gậy Môi-se & Sóng Pha Lê
    'rebien.html'(m) {
      const g = new THREE.Group();
      const waveL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.95, 1.15), m.crystalBlue);
      waveL.position.set(-0.46, 0.48, 0);
      waveL.rotation.z = -0.14;
      g.add(waveL);

      const waveR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.95, 1.15), m.crystalBlue);
      waveR.position.set(0.46, 0.48, 0);
      waveR.rotation.z = 0.14;
      g.add(waveR);

      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.4, 10), m.gold);
      staff.position.y = 0.72;
      staff.castShadow = true;
      g.add(staff);

      const crook = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 10, 16, Math.PI), m.gold);
      crook.position.set(0.16, 1.42, 0);
      g.add(crook);
      return g;
    },

    // 11. 10 Tai Họa: Chiếc Rương Giao Ước (Ark of the Covenant)
    '10taihoa.html'(m) {
      const g = new THREE.Group();
      // Gold-plated chest
      const chest = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.62, 0.68), m.gold);
      chest.position.y = 0.42;
      chest.castShadow = true;
      g.add(chest);

      // Ornate lid rim
      const lid = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.1, 0.76), m.bronze);
      lid.position.y = 0.76;
      g.add(lid);

      // Carrying poles
      [-0.36, 0.36].forEach((z) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.75, 10), m.wood);
        pole.rotation.z = Math.PI / 2;
        pole.position.set(0, 0.25, z);
        g.add(pole);
      });

      // Golden winged crest on lid
      [-0.28, 0.28].forEach((x) => {
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 4), m.glowGold);
        wing.position.set(x, 0.96, 0);
        wing.rotation.z = x < 0 ? -0.55 : 0.55;
        g.add(wing);
      });
      return g;
    },

    // 12. Tường Thành Giê-ri-cô: Chiếc Kèn Đồng (Brass Trumpet)
    'tuongthanh.html'(m) {
      const g = new THREE.Group();
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.22, 0.45, 12), m.darkWood);
      stand.position.y = 0.22;
      g.add(stand);

      const horn = new THREE.Group();
      horn.position.set(0, 0.78, 0);
      horn.rotation.z = 0.32;

      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 1.05, 16), m.bronze);
      tube.rotation.z = Math.PI / 2;
      tube.position.x = -0.15;
      tube.castShadow = true;
      horn.add(tube);

      const bell = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.48, 20, 1, true), m.gold);
      bell.rotation.z = Math.PI / 2;
      bell.position.x = 0.48;
      bell.castShadow = true;
      horn.add(bell);

      const mouthpiece = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 12), m.gold);
      mouthpiece.rotation.z = -Math.PI / 2;
      mouthpiece.position.x = -0.72;
      horn.add(mouthpiece);

      g.add(horn);
      return g;
    },

    // 13. Người Chăn Chiên: Huy Hiệu Chiên Con & Gậy Vàng
    'nguoichan.html'(m) {
      const g = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.14, 24), m.gold);
      disc.rotation.x = Math.PI / 2;
      disc.position.y = 0.82;
      disc.castShadow = true;
      g.add(disc);

      const sheepBody = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12), m.ivory);
      sheepBody.scale.set(1.25, 0.9, 0.7);
      sheepBody.position.set(-0.05, 0.82, 0.1);
      g.add(sheepBody);

      const sheepHead = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), m.darkWood);
      sheepHead.position.set(0.24, 0.9, 0.12);
      g.add(sheepHead);
      return g;
    },

    // 14. Ngôi Nhà Trên Vầng Đá: Ngôi Nhà Đá Hoa Cương
    'xaynha.html'(m) {
      const g = new THREE.Group();
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), m.stone);
      rock.scale.set(1.25, 0.68, 1.1);
      rock.position.y = 0.34;
      rock.castShadow = true;
      g.add(rock);

      const house = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.5, 0.66), m.ivory);
      house.position.y = 0.88;
      house.castShadow = true;
      g.add(house);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.44, 4), m.ruby);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 1.34;
      g.add(roof);
      return g;
    },

    // 15. Bước Đi Trên Mặt Nước: Vòng Sóng & Tượng Vàng
    'ditren.html'(m) {
      const g = new THREE.Group();
      const ripple = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.05, 10, 28), m.crystalBlue);
      ripple.rotation.x = Math.PI / 2;
      ripple.position.y = 0.12;
      g.add(ripple);

      const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 0.92, 14), m.ivory);
      robe.position.y = 0.62;
      robe.castShadow = true;
      g.add(robe);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), m.gold);
      head.position.y = 1.22;
      g.add(head);
      return g;
    },

    // 16. Đa-vít Gảy Đàn Hạc: Cây Đàn Hạc Vàng
    'davitdan.html'(m) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.34), m.darkWood);
      base.position.y = 0.1;
      g.add(base);

      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.25, 12), m.gold);
      pillar.position.set(-0.36, 0.72, 0);
      pillar.castShadow = true;
      g.add(pillar);

      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.075, 12, 24, Math.PI * 1.05), m.gold);
      arch.position.set(0.14, 0.88, 0);
      arch.rotation.z = -0.2;
      g.add(arch);

      [-0.18, 0, 0.18, 0.36].forEach((sx, i) => {
        const h = 1.05 - i * 0.12;
        const str = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, h, 8), m.silver);
        str.position.set(sx, h / 2 + 0.12, 0);
        g.add(str);
      });
      return g;
    },

    // 17. Người Sa-ma-ri: Cây Đèn Dầu Cổ (Ancient Oil Lamp)
    'nguoisamari.html'(m) {
      const g = new THREE.Group();
      // Pedestal foot
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.34, 0.24, 18), m.bronze);
      foot.position.y = 0.12;
      g.add(foot);

      // Lamp body (flattened sphere)
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 16), m.gold);
      body.scale.set(1.35, 0.65, 0.9);
      body.position.y = 0.44;
      body.castShadow = true;
      g.add(body);

      // Spout (vòi đèn)
      const spout = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.62, 14), m.gold);
      spout.rotation.z = -Math.PI / 2.4;
      spout.position.set(0.62, 0.56, 0);
      g.add(spout);

      // Handle loop (quai đèn)
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 10, 20, Math.PI * 1.3), m.bronze);
      handle.position.set(-0.56, 0.58, 0);
      handle.rotation.z = 0.5;
      g.add(handle);

      // Glowing flame at spout tip
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 10), m.glowGold);
      flame.position.set(0.88, 0.78, 0);
      g.add(flame);
      return g;
    },

    // 18. Hành Trình Giáng Sinh: Ngôi Sao Bết-lê-hem Vàng
    'giangsinh.html'(m) {
      const g = new THREE.Group();
      const star1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), m.glowGold);
      star1.position.y = 0.95;
      star1.castShadow = true;
      g.add(star1);

      const star2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), m.gold);
      star2.position.y = 0.95;
      star2.rotation.y = Math.PI / 4;
      star2.rotation.z = Math.PI / 4;
      g.add(star2);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.24, 0.45, 12), m.bronze);
      base.position.y = 0.22;
      g.add(base);
      return g;
    },

    // 19. Người Con Hoang Đàng: Chiếc Nhẫn Vàng & Đệm Nhung
    'conhoang.html'(m) {
      const g = new THREE.Group();
      const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 0.22, 18), m.ruby);
      cushion.position.y = 0.12;
      g.add(cushion);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.1, 16, 32), m.gold);
      ring.position.y = 0.68;
      ring.castShadow = true;
      g.add(ring);

      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), m.glowGold);
      gem.position.y = 1.12;
      g.add(gem);
      return g;
    },

    // 20. Thương Khó & Phục Sinh: Thánh Giá Vinh Quang & Vòng Triều Thiên
    'tk&ps.html'(m) {
      const g = new THREE.Group();
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.35, 0.16), m.gold);
      crossV.position.y = 0.72;
      crossV.castShadow = true;
      g.add(crossV);

      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.16, 0.16), m.gold);
      crossH.position.y = 1.04;
      crossH.castShadow = true;
      g.add(crossH);

      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.04, 12, 32), m.glowGold);
      halo.position.y = 1.04;
      g.add(halo);
      return g;
    }
  };

  // =========================================================
  // MAIN INITIALIZATION
  // =========================================================
  window.addEventListener('DOMContentLoaded', () => {
    const hubRoot = document.getElementById('showcaseHubContainer');
    const gridEl = document.getElementById('educationGamesGrid');
    if (!hubRoot || !gridEl) return;

    const games = Array.from(gridEl.querySelectorAll('.compact-game-card')).map((card) => ({
      href: card.getAttribute('href') || '',
      title: (card.querySelector('h3')?.textContent || '').trim(),
      emoji: (card.querySelector('.compact-emoji')?.textContent || '📖').trim()
    }));

    if (typeof THREE === 'undefined') {
      hubRoot.classList.add('hidden');
      gridEl.classList.remove('hidden');
      return;
    }

    const isMobile = window.innerWidth <= 900 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !isMobile, powerPreference: 'high-performance' });
    } catch (e) {
      hubRoot.classList.add('hidden');
      gridEl.classList.remove('hidden');
      return;
    }

    // View mode toggle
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

    // Renderer, Scene, Camera
    const canvasHost = document.getElementById('showcaseCanvasHost');
    const width = canvasHost.clientWidth || window.innerWidth;
    const height = canvasHost.clientHeight || window.innerHeight;

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    canvasHost.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090d18);
    scene.fog = new THREE.FogExp2(0x090d18, 0.024);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);

    // Museum Ambient & Key Lighting
    const hemi = new THREE.HemisphereLight(0xffe8c2, 0x111827, 0.65);
    scene.add(hemi);

    const keyDir = new THREE.DirectionalLight(0xfff1d6, 0.85);
    keyDir.position.set(6, 12, 8);
    keyDir.castShadow = true;
    scene.add(keyDir);

    const materials = createMaterials();

    // Gallery Marble Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 40),
      new THREE.MeshStandardMaterial({ color: 0x0f1524, roughness: 0.22, metalness: 0.45 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    scene.add(floor);

    // Overhead Museum Spotlight Cone (đèn chiếu từ trên xuống)
    const beamGradTex = makeCanvasTex(128, (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0.0, 'rgba(255, 240, 190, 0.0)');
      grad.addColorStop(0.3, 'rgba(255, 228, 150, 0.28)');
      grad.addColorStop(0.85, 'rgba(255, 215, 115, 0.55)');
      grad.addColorStop(1.0, 'rgba(255, 215, 115, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
    });

    const overheadLightGroup = new THREE.Group();
    const lightConeMat = new THREE.MeshBasicMaterial({
      map: beamGradTex,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const lightCone = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.85, 8.5, 32, 1, true), lightConeMat);
    lightCone.position.y = 5.4;
    overheadLightGroup.add(lightCone);

    const fixture = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.35, 16), materials.bronze);
    fixture.position.y = 9.5;
    overheadLightGroup.add(fixture);

    const spotPoint = new THREE.PointLight(0xffe49e, 2.2, 12, 1.5);
    spotPoint.position.set(0, 4.6, 0.6);
    overheadLightGroup.add(spotPoint);
    scene.add(overheadLightGroup);

    // Build 20 Display Pedestals & Sharp 3D Artifacts
    const unlockedSet = loadUnlockedSet();
    const spacing = 5.2;
    const nodes = [];
    const interactiveMeshes = [];

    games.forEach((game, idx) => {
      const px = (idx - (games.length - 1) / 2) * spacing;
      const cluster = new THREE.Group();
      cluster.position.set(px, 0, 0);

      // Stepped Museum Pedestal
      const baseFoot = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.58, 0.28, 24), materials.marbleDark);
      baseFoot.position.y = 0.14;
      baseFoot.receiveShadow = true;
      cluster.add(baseFoot);

      const column = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.2, 1.05, 24), materials.marbleDark);
      column.position.y = 0.8;
      column.castShadow = true;
      column.receiveShadow = true;
      cluster.add(column);

      const topTrim = new THREE.Mesh(new THREE.CylinderGeometry(1.24, 1.24, 0.08, 24), materials.gold);
      topTrim.position.y = 1.36;
      cluster.add(topTrim);

      const topPlate = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.06, 24), materials.marbleLight);
      topPlate.position.y = 1.43;
      topPlate.receiveShadow = true;
      cluster.add(topPlate);

      // Glowing Progression Ring on Pedestal Top
      const isUnlocked = unlockedSet.has(game.href);
      const ringMat = new THREE.MeshBasicMaterial({
        color: isUnlocked ? 0xffd166 : 0x60a5fa,
        transparent: true,
        opacity: isUnlocked ? 0.8 : 0.25,
        side: THREE.DoubleSide
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.02, 1.16, 32), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 1.47;
      cluster.add(ring);

      // Sharp 3D Artifact
      const builder = ARTIFACT_BUILDERS[game.href] || ARTIFACT_BUILDERS['7ngayST.html'];
      const artifact = builder(materials);
      artifact.position.y = 1.52;
      cluster.add(artifact);

      // Generous Hit Cylinder
      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 1.4, 3.4, 12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.y = 1.75;
      hitMesh.userData.idx = idx;
      cluster.add(hitMesh);
      interactiveMeshes.push(hitMesh);

      scene.add(cluster);
      nodes.push({
        index: idx,
        game,
        unlocked: isUnlocked,
        cluster,
        artifact,
        ringMat,
        baseX: px
      });
    });

    // Update Progression Counter Badge
    const progBadge = document.getElementById('showcaseProgressBadge');
    if (progBadge) {
      progBadge.textContent = `🏆 Bảo vật đã mở: ${unlockedSet.size}/${games.length}`;
    }

    // =========================================================
    // CAMERA, 360° ARTIFACT INSPECTION & NAVIGATION
    // =========================================================
    let activeIdx = 0;
    let focusX = nodes[0].baseX;
    let desiredFocusX = focusX;
    let camYaw = 0;
    let desiredYaw = 0;
    let camPitch = 0.26;
    let desiredPitch = 0.26;
    let camDist = 5.6;
    let desiredDist = 5.6;

    const infoNum = document.getElementById('showcaseInfoNum');
    const infoTitle = document.getElementById('showcaseInfoTitle');
    const infoStatus = document.getElementById('showcaseInfoStatus');
    const playBtn = document.getElementById('showcasePlayBtn');
    const dockStrip = document.getElementById('showcaseDockStrip');
    const dockBtns = [];

    function focusArtifact(idx) {
      activeIdx = Math.max(0, Math.min(games.length - 1, idx));
      desiredFocusX = nodes[activeIdx].baseX;
      const node = nodes[activeIdx];
      if (infoNum) infoNum.textContent = `BẢO VẬT ${activeIdx + 1}/${games.length}`;
      if (infoTitle) infoTitle.textContent = node.game.title;
      if (infoStatus) {
        infoStatus.textContent = node.unlocked ? '🏆 Đã sưu tầm huy hiệu' : '✨ Bấm để khám phá & mở khóa';
        infoStatus.classList.toggle('unlocked', node.unlocked);
      }
      dockBtns.forEach((b, i) => b.classList.toggle('active', i === activeIdx));
      const activeBtn = dockBtns[activeIdx];
      if (activeBtn) activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }

    function launchActiveGame() {
      const node = nodes[activeIdx];
      if (!node) return;
      markUnlocked(node.game.href);
      window.location.href = node.game.href;
    }

    if (playBtn) playBtn.addEventListener('click', launchActiveGame);

    // Bottom Dock Chips
    games.forEach((g, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'showcase-chip';
      const unlocked = unlockedSet.has(g.href);
      btn.innerHTML = `<span>${unlocked ? '🏆' : `#${idx + 1}`}</span><span>${g.title}</span>`;
      btn.addEventListener('click', () => {
        if (activeIdx === idx) launchActiveGame();
        else focusArtifact(idx);
      });
      dockStrip.appendChild(btn);
      dockBtns.push(btn);
    });

    document.getElementById('showcaseLeftBtn')?.addEventListener('click', () => focusArtifact(activeIdx - 1));
    document.getElementById('showcaseRightBtn')?.addEventListener('click', () => focusArtifact(activeIdx + 1));
    document.getElementById('showcasePrevBtn')?.addEventListener('click', () => focusArtifact(activeIdx - 1));
    document.getElementById('showcaseNextBtn')?.addEventListener('click', () => focusArtifact(activeIdx + 1));

    // Pointer Drag (360° rotation around pedestal) & Click
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const domEl = renderer.domElement;
    let isDragging = false;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;
    let hoveredIdx = -1;

    function updatePointer(clientX, clientY) {
      const rect = domEl.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    }

    domEl.addEventListener('pointerdown', (e) => {
      isDragging = true;
      downX = lastX = e.clientX;
      downY = lastY = e.clientY;
      domEl.style.cursor = 'grabbing';
      try {
        domEl.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    domEl.addEventListener('pointermove', (e) => {
      updatePointer(e.clientX, e.clientY);
      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        desiredYaw -= dx * 0.008;
        desiredPitch = THREE.MathUtils.clamp(desiredPitch + dy * 0.005, 0.08, 0.95);
        return;
      }
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      hoveredIdx = hits.length > 0 ? hits[0].object.userData.idx : -1;
      domEl.style.cursor = hoveredIdx >= 0 ? 'pointer' : 'grab';
    });

    function endDrag(e, allowClick) {
      if (!isDragging) return;
      isDragging = false;
      domEl.style.cursor = hoveredIdx >= 0 ? 'pointer' : 'grab';
      if (allowClick && Math.hypot(e.clientX - downX, e.clientY - downY) < 8) {
        updatePointer(e.clientX, e.clientY);
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(interactiveMeshes, false);
        if (hits.length > 0) {
          const idx = hits[0].object.userData.idx;
          if (idx === activeIdx) {
            launchActiveGame();
          } else {
            focusArtifact(idx);
          }
        }
      }
    }

    domEl.addEventListener('pointerup', (e) => endDrag(e, true));
    domEl.addEventListener('pointercancel', (e) => endDrag(e, false));

    let wheelLock = 0;
    domEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      const now = performance.now();
      if (now - wheelLock < 95) return;
      wheelLock = now;
      if (e.deltaY > 0 || e.deltaX > 0) focusArtifact(activeIdx + 1);
      else focusArtifact(activeIdx - 1);
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (hubRoot.classList.contains('hidden')) return;
      if (e.key === 'ArrowRight') focusArtifact(activeIdx + 1);
      if (e.key === 'ArrowLeft') focusArtifact(activeIdx - 1);
      if (e.key === 'Enter') launchActiveGame();
    });

    function onResize() {
      if (hubRoot.classList.contains('hidden')) return;
      const w = canvasHost.clientWidth || window.innerWidth;
      const h = canvasHost.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      desiredDist = w < 640 ? 7.2 : 5.6;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener('resize', onResize);
    onResize();
    focusArtifact(0);

    // Animation Loop
    const clock = new THREE.Clock();
    function animate() {
      requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      focusX += (desiredFocusX - focusX) * 0.1;
      camYaw += (desiredYaw - camYaw) * 0.1;
      camPitch += (desiredPitch - camPitch) * 0.1;
      camDist += (desiredDist - camDist) * 0.1;

      const target = new THREE.Vector3(focusX, 1.95, 0);
      camera.position.set(
        target.x + camDist * Math.cos(camPitch) * Math.sin(camYaw),
        target.y + camDist * Math.sin(camPitch),
        target.z + camDist * Math.cos(camPitch) * Math.cos(camYaw)
      );
      camera.lookAt(target);

      // Overhead spotlight follows active pedestal
      overheadLightGroup.position.x = focusX;
      const pulse = 0.88 + Math.sin(t * 2.5) * 0.12;
      lightConeMat.opacity = 0.44 * pulse;
      spotPoint.intensity = 2.1 * pulse;

      // Rotate & float 3D artifacts gently
      nodes.forEach((node) => {
        const isActive = node.index === activeIdx;
        const isHover = node.index === hoveredIdx;
        node.artifact.rotation.y = t * (isActive ? 0.65 : 0.25) + node.index;
        node.artifact.position.y = 1.52 + Math.sin(t * 2.0 + node.index) * (isActive ? 0.08 : 0.03);
        const s = isHover ? 1.12 : isActive ? 1.06 : 0.94;
        node.artifact.scale.lerp(new THREE.Vector3(s, s, s), 0.12);
        node.ringMat.opacity = isActive ? 0.88 * pulse : node.unlocked ? 0.55 : 0.2;
      });

      renderer.render(scene, camera);
    }

    animate();
  });
})();
