/**
 * Procedural Realistic PBR 3D Icon Generator (Three.js)
 * Generates procedural wood, stone, parchment, water, foliage, gold, and earth textures
 * with studio environment lighting & soft shadows for all 27 icons in ketnoi.html and giaoduc.html.
 */
(function () {
  // ==========================================
  // PROCEDURAL PBR TEXTURE GENERATORS
  // ==========================================
  function makeCanvasTex(size, drawFn) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    drawFn(ctx, size);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function makeNoiseTex(baseHex, accentHex, grain = 18, streakX = false) {
    return makeCanvasTex(128, (ctx, s) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 420; i++) {
        const x = (Math.sin(i * 12.9898) * 0.5 + 0.5) * s;
        const y = (Math.cos(i * 78.233) * 0.5 + 0.5) * s;
        const w = streakX ? 14 + (i % 24) : 2 + (i % grain);
        const h = streakX ? 1.5 + (i % 3) : 2 + (i % grain);
        ctx.fillStyle = i % 2 === 0 ? accentHex : 'rgba(255,255,255,0.08)';
        ctx.globalAlpha = 0.12 + (i % 5) * 0.04;
        ctx.fillRect(x, y, w, h);
      }
      ctx.globalAlpha = 1;
    });
  }

  function makeStudioEnvMap(renderer) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#fffdf7');
    grad.addColorStop(0.45, '#d8e6f2');
    grad.addColorStop(0.55, '#8c7a66');
    grad.addColorStop(1, '#3b3228');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);
    // Soft studio softboxes
    ctx.fillStyle = 'rgba(255,250,235,0.9)';
    ctx.fillRect(30, 14, 64, 24);
    ctx.fillStyle = 'rgba(210,235,255,0.75)';
    ctx.fillRect(160, 18, 52, 22);
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.encoding = THREE.sRGBEncoding;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromEquirectangular(tex).texture;
    tex.dispose();
    pmrem.dispose();
    return env;
  }

  // Lazy-created shared realistic PBR materials
  let M = null;
  function getMaterials() {
    if (M) return M;
    const woodTex = makeNoiseTex('#8c5a32', '#523117', 6, true);
    const darkWoodTex = makeNoiseTex('#5c381c', '#2e1a0b', 6, true);
    const stoneTex = makeNoiseTex('#8d8980', '#54514b', 10, false);
    const sandStoneTex = makeNoiseTex('#cfa368', '#996d3a', 10, false);
    const grassTex = makeNoiseTex('#3f7d3a', '#245222', 8, false);
    const leafTex = makeNoiseTex('#2f7a3e', '#1b4f26', 9, false);
    const soilTex = makeNoiseTex('#6e472b', '#422816', 9, false);
    const waterTex = makeNoiseTex('#16729c', '#5bc0de', 14, true);
    const paperTex = makeNoiseTex('#f2e6cc', '#d4be92', 8, false);
    const breadTex = makeNoiseTex('#c98636', '#8a5219', 8, false);
    const woolTex = makeNoiseTex('#f4f1ea', '#d6cfc2', 8, false);
    const earthTex = makeCanvasTex(256, (ctx, s) => {
      ctx.fillStyle = '#186399';
      ctx.fillRect(0, 0, s, s);
      // Continents
      ctx.fillStyle = '#3b8c47';
      ctx.beginPath(); ctx.ellipse(75, 110, 42, 28, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(175, 95, 48, 34, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(145, 170, 32, 24, 0.5, 0, Math.PI * 2); ctx.fill();
      // Desert patches
      ctx.fillStyle = '#c8a86b';
      ctx.beginPath(); ctx.ellipse(175, 102, 22, 12, -0.1, 0, Math.PI * 2); ctx.fill();
      // Polar caps
      ctx.fillStyle = '#eef6fb';
      ctx.fillRect(0, 0, s, 16);
      ctx.fillRect(0, s - 16, s, 16);
    });

    M = {
      wood: new THREE.MeshStandardMaterial({ map: woodTex, bumpMap: woodTex, bumpScale: 0.03, roughness: 0.72, metalness: 0.04 }),
      darkWood: new THREE.MeshStandardMaterial({ map: darkWoodTex, bumpMap: darkWoodTex, bumpScale: 0.035, roughness: 0.76, metalness: 0.04 }),
      stone: new THREE.MeshStandardMaterial({ map: stoneTex, bumpMap: stoneTex, bumpScale: 0.05, roughness: 0.86, metalness: 0.05 }),
      sandStone: new THREE.MeshStandardMaterial({ map: sandStoneTex, bumpMap: sandStoneTex, bumpScale: 0.045, roughness: 0.82, metalness: 0.04 }),
      grass: new THREE.MeshStandardMaterial({ map: grassTex, bumpMap: grassTex, bumpScale: 0.04, roughness: 0.84, metalness: 0.02 }),
      leaf: new THREE.MeshStandardMaterial({ map: leafTex, bumpMap: leafTex, bumpScale: 0.035, roughness: 0.72, metalness: 0.02 }),
      soil: new THREE.MeshStandardMaterial({ map: soilTex, bumpMap: soilTex, bumpScale: 0.05, roughness: 0.92, metalness: 0.02 }),
      water: new THREE.MeshStandardMaterial({ map: waterTex, roughness: 0.14, metalness: 0.22, transparent: true, opacity: 0.9 }),
      paper: new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.78, metalness: 0.02 }),
      bread: new THREE.MeshStandardMaterial({ map: breadTex, bumpMap: breadTex, bumpScale: 0.04, roughness: 0.78, metalness: 0.02 }),
      wool: new THREE.MeshStandardMaterial({ map: woolTex, bumpMap: woolTex, bumpScale: 0.05, roughness: 0.9, metalness: 0.0 }),
      earth: new THREE.MeshStandardMaterial({ map: earthTex, roughness: 0.42, metalness: 0.1 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xd9a432, roughness: 0.22, metalness: 0.82 }),
      bronze: new THREE.MeshStandardMaterial({ color: 0xb37436, roughness: 0.3, metalness: 0.74 }),
      silver: new THREE.MeshStandardMaterial({ color: 0xd8dee6, roughness: 0.24, metalness: 0.8 }),
      glass: new THREE.MeshStandardMaterial({ color: 0xcbe9f7, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.65 }),
      terracotta: new THREE.MeshStandardMaterial({ color: 0xb55336, roughness: 0.72, metalness: 0.04 }),
      crimson: new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.32, metalness: 0.08 }),
      ivory: new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.55, metalness: 0.03 }),
      slateBlue: new THREE.MeshStandardMaterial({ color: 0x2b6cb0, roughness: 0.38, metalness: 0.1 }),
      whaleBlue: new THREE.MeshStandardMaterial({ color: 0x25537a, roughness: 0.28, metalness: 0.14 }),
      skin: new THREE.MeshStandardMaterial({ color: 0xe6be9a, roughness: 0.6, metalness: 0.02 }),
      cloud: new THREE.MeshStandardMaterial({ color: 0xf7f9fc, roughness: 0.82, metalness: 0.0 }),
      glowGold: new THREE.MeshStandardMaterial({ color: 0xf7d36a, emissive: 0xd9911e, emissiveIntensity: 0.45, roughness: 0.25, metalness: 0.5 })
    };
    return M;
  }

  function matColor(hex, rough = 0.45, metal = 0.08) {
    return new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal });
  }

  function roundedBox(w, h, d, r, material) {
    const hw = Math.max(0.02, w / 2 - r);
    const hh = Math.max(0.02, h / 2 - r);
    const shape = new THREE.Shape();
    shape.moveTo(-hw, -hh - r);
    shape.lineTo(hw, -hh - r);
    shape.quadraticCurveTo(hw + r, -hh - r, hw + r, -hh);
    shape.lineTo(hw + r, hh);
    shape.quadraticCurveTo(hw + r, hh + r, hw, hh + r);
    shape.lineTo(-hw, hh + r);
    shape.quadraticCurveTo(-hw - r, hh + r, -hw - r, hh);
    shape.lineTo(-hw - r, -hh);
    shape.quadraticCurveTo(-hw - r, -hh - r, -hw, -hh - r);

    const depth = Math.max(0.02, d - r * 2);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: r,
      bevelSize: r,
      bevelSegments: 4,
      curveSegments: 8
    });
    geo.center();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function puffyCloud(x, y, z, s = 1) {
    const m = getMaterials().cloud;
    const g = new THREE.Group();
    const c1 = new THREE.Mesh(new THREE.SphereGeometry(0.32 * s, 16, 14), m);
    const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.24 * s, 14, 12), m);
    c2.position.set(-0.24 * s, -0.05 * s, 0.04 * s);
    const c3 = new THREE.Mesh(new THREE.SphereGeometry(0.22 * s, 14, 12), m);
    c3.position.set(0.24 * s, -0.06 * s, 0.04 * s);
    g.add(c1, c2, c3);
    g.position.set(x, y, z);
    return g;
  }

  function starMesh(outerR, innerR, depth, material) {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 === 0 ? outerR : innerR;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.05,
      bevelSegments: 3
    });
    geo.center();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    return mesh;
  }

  function addRealisticTree(scene, s = 1) {
    const m = getMaterials();
    const g = new THREE.Group();
    const dirt = roundedBox(1.5 * s, 0.55 * s, 1.5 * s, 0.14 * s, m.soil);
    dirt.position.y = 0.25 * s;
    g.add(dirt);
    const grass = roundedBox(1.56 * s, 0.26 * s, 1.56 * s, 0.1 * s, m.grass);
    grass.position.y = 0.54 * s;
    g.add(grass);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * s, 0.3 * s, 0.98 * s, 14), m.darkWood);
    trunk.position.y = 0.98 * s;
    trunk.castShadow = true;
    g.add(trunk);

    [[0, 1.75, 0, 0.86], [-0.55, 1.48, 0.18, 0.62], [0.55, 1.46, 0.18, 0.6], [0, 1.52, -0.38, 0.58]].forEach(([cx, cy, cz, r]) => {
      const c = new THREE.Mesh(new THREE.SphereGeometry(r * s, 18, 16), m.leaf);
      c.position.set(cx * s, cy * s, cz * s);
      c.castShadow = true;
      c.receiveShadow = true;
      g.add(c);
    });
    scene.add(g);
    return g;
  }

  function renderIcon(renderer, envMap, buildFn, camPos = [1.8, 1.8, 4.6], target = [0, 0.55, 0]) {
    const scene = new THREE.Scene();
    scene.environment = envMap;

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
    camera.position.set(camPos[0], camPos[1], camPos[2]);
    camera.lookAt(target[0], target[1], target[2]);

    const hemi = new THREE.HemisphereLight(0xfffaf0, 0x5c4d3c, 0.95);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff5e4, 1.35);
    key.position.set(4.5, 7.5, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xdbeafe, 0.5);
    fill.position.set(-5, 3, 3.5);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(0xfde68a, 0.45);
    rim.position.set(-2, 4, -6);
    scene.add(rim);

    buildFn(scene, getMaterials());

    renderer.clear();
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png');
  }

  const ICONS = {
    // ========================
    // 10 GAME KẾT NỐI
    // ========================
    'caysuthat': {
      cam: [1.5, 1.8, 4.9],
      target: [0, 1.0, 0],
      build(scene, m) {
        addRealisticTree(scene, 0.92);
        const a1 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), m.crimson);
        a1.position.set(-0.48, 1.55, 0.68);
        scene.add(a1);
        const a2 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), m.gold);
        a2.position.set(0.48, 1.52, 0.68);
        scene.add(a2);
        const a3 = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 14), matColor(0x2e8b57, 0.3));
        a3.position.set(0.02, 2.02, 0.65);
        scene.add(a3);
      }
    },

    'timhinh': {
      cam: [1.2, 1.2, 4.8],
      target: [0, 0.35, 0],
      build(scene, m) {
        const c1 = new THREE.Group();
        c1.add(roundedBox(1.3, 1.65, 0.24, 0.12, m.paper));
        const st1 = starMesh(0.4, 0.19, 0.1, m.gold);
        st1.position.z = 0.16;
        c1.add(st1);
        c1.position.set(-0.52, 0.48, 0.18);
        c1.rotation.set(0, 0.15, 0.12);
        scene.add(c1);

        const c2 = new THREE.Group();
        c2.add(roundedBox(1.3, 1.65, 0.24, 0.12, m.ivory));
        const st2 = starMesh(0.4, 0.19, 0.1, m.bronze);
        st2.position.z = 0.16;
        c2.add(st2);
        c2.position.set(0.54, 0.22, -0.15);
        c2.rotation.set(0, -0.15, -0.12);
        scene.add(c2);
      }
    },

    'keoco': {
      cam: [1.2, 1.4, 4.9],
      target: [0, 0.45, 0],
      build(scene, m) {
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3.0, 16), m.sandStone);
        rope.rotation.z = Math.PI / 2;
        rope.position.y = 0.42;
        scene.add(rope);
        const knot = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.08, 10, 18), m.wood);
        knot.position.set(0, 0.42, 0);
        scene.add(knot);
        const flag = roundedBox(0.32, 0.56, 0.12, 0.05, m.crimson);
        flag.position.set(0, 0.08, 0.05);
        scene.add(flag);

        [[-1.08, m.slateBlue], [1.08, m.crimson]].forEach(([px, colMat]) => {
          const body = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 14), colMat);
          body.scale.set(1, 1.2, 1);
          body.position.set(px, 0.42, 0);
          scene.add(body);
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 14), m.skin);
          head.position.set(px, 1.02, 0);
          scene.add(head);
        });
      }
    },

    'ghephinh': {
      cam: [1.3, 1.3, 4.8],
      target: [0, 0.35, 0],
      build(scene, m) {
        [
          [-0.56, 0.88, 0, m.terracotta, 0],
          [0.56, 0.88, 0, m.gold, 0],
          [-0.56, -0.22, 0, m.leaf, 0],
          [0.68, -0.05, 0.32, m.slateBlue, 0.22]
        ].forEach(([tx, ty, tz, matObj, rot]) => {
          const piece = roundedBox(0.98, 0.98, 0.32, 0.12, matObj);
          piece.position.set(tx, ty, tz);
          piece.rotation.z = rot;
          scene.add(piece);
        });
      }
    },

    'tranhKT': {
      cam: [1.1, 1.6, 4.7],
      target: [0, 0.35, 0],
      build(scene, m) {
        const pal = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.22, 0.22, 28), m.wood);
        pal.rotation.x = 0.72;
        pal.position.y = 0.28;
        scene.add(pal);
        [[-0.52, 0.48, 0x2563eb], [0.05, 0.65, 0xd99b26], [0.55, 0.32, 0xb91c1c], [0.35, -0.25, 0x2f7a3e]].forEach(([bx, bz, col]) => {
          const blob = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 12), matColor(col, 0.25));
          blob.scale.y = 0.55;
          blob.position.set(bx, 0.42 - bz * 0.48, bz * 0.72);
          scene.add(blob);
        });
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 1.45, 14), m.darkWood);
        handle.rotation.z = -0.35;
        handle.position.set(-0.25, 0.42, 0.52);
        scene.add(handle);
        const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.22, 14), m.silver);
        ferrule.rotation.z = -0.35;
        ferrule.position.set(-0.02, 1.05, 0.52);
        scene.add(ferrule);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.48, 14), matColor(0x3b2314, 0.7));
        tip.rotation.z = -0.35;
        tip.position.set(0.12, 1.38, 0.52);
        scene.add(tip);
      }
    },

    'matthu': {
      cam: [1.5, 1.6, 4.9],
      target: [0, 0.4, 0],
      build(scene, m) {
        const paper = roundedBox(1.5, 1.35, 0.22, 0.09, m.paper);
        paper.position.set(0, 0.42, 0);
        paper.rotation.x = -0.2;
        scene.add(paper);
        const topRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.75, 16), m.wood);
        topRoll.rotation.z = Math.PI / 2;
        topRoll.position.set(0, 1.08, 0.12);
        scene.add(topRoll);
        [-0.95, 0.95].forEach(rx => {
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), m.gold);
          cap.position.set(rx, 1.08, 0.12);
          scene.add(cap);
        });
        const botRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 1.6, 16), m.paper);
        botRoll.rotation.z = Math.PI / 2;
        botRoll.position.set(0, -0.25, -0.05);
        scene.add(botRoll);
        const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 20), m.crimson);
        seal.rotation.x = Math.PI / 2 - 0.2;
        seal.position.set(0, 0.35, 0.16);
        scene.add(seal);
      }
    },

    'khacbiet': {
      cam: [1.3, 1.4, 4.7],
      target: [0, 0.35, 0],
      build(scene, m) {
        const card = roundedBox(1.4, 1.5, 0.22, 0.12, m.paper);
        card.position.set(-0.38, 0.45, -0.25);
        card.rotation.z = 0.08;
        scene.add(card);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.13, 16, 28), m.silver);
        ring.position.set(0.32, 0.62, 0.32);
        scene.add(ring);
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.1, 24), m.glass);
        lens.rotation.x = Math.PI / 2;
        lens.position.copy(ring.position);
        scene.add(lens);
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.95, 14), m.darkWood);
        handle.rotation.z = 0.68;
        handle.position.set(0.92, -0.08, 0.32);
        scene.add(handle);
      }
    },

    'thap': {
      cam: [1.6, 1.7, 5.0],
      target: [0, 0.9, 0],
      build(scene, m) {
        [[1.75, 0.48, 0.26, m.stone], [1.4, 0.48, 0.76, m.sandStone], [1.05, 0.48, 1.26, m.terracotta]].forEach(([w, h, y, matObj]) => {
          const b = roundedBox(w, h, w, 0.1, matObj);
          b.position.y = y;
          scene.add(b);
        });
        const top = roundedBox(0.76, 0.44, 0.76, 0.09, m.gold);
        top.position.y = 1.92;
        top.rotation.y = 0.28;
        scene.add(top);
        scene.add(puffyCloud(-1.1, 1.65, -0.2, 0.75));
      }
    },

    'tienggoi': {
      cam: [1.4, 1.5, 4.8],
      target: [0, 0.55, 0],
      build(scene, m) {
        const pL = roundedBox(1.1, 0.22, 1.4, 0.07, m.paper);
        pL.position.set(-0.52, 0.18, 0);
        pL.rotation.z = 0.22;
        scene.add(pL);
        const pR = roundedBox(1.1, 0.22, 1.4, 0.07, m.paper);
        pR.position.set(0.52, 0.18, 0);
        pR.rotation.z = -0.22;
        scene.add(pR);

        const vBar = roundedBox(0.3, 1.28, 0.24, 0.07, m.gold);
        vBar.position.set(0, 1.15, 0.05);
        scene.add(vBar);
        const hBar = roundedBox(0.9, 0.3, 0.24, 0.07, m.gold);
        hBar.position.set(0, 1.35, 0.05);
        scene.add(hBar);
      }
    },

    'taodang': {
      cam: [1.2, 1.4, 4.9],
      target: [0, 0.75, 0],
      build(scene, m) {
        // Realistic wooden artist mannequin!
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.35, 18, 16), m.wood);
        head.position.y = 1.82;
        scene.add(head);
        const torso = roundedBox(0.52, 0.85, 0.36, 0.14, m.wood);
        torso.position.y = 1.08;
        scene.add(torso);
        [-1, 1].forEach(dir => {
          const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.78, 12), m.sandStone);
          arm.position.set(dir * 0.56, 1.42, 0);
          arm.rotation.z = dir * -0.95;
          scene.add(arm);
          const joint = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), m.gold);
          joint.position.set(dir * 0.9, 1.66, 0);
          scene.add(joint);

          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.82, 12), m.sandStone);
          leg.position.set(dir * 0.3, 0.32, 0);
          leg.rotation.z = dir * 0.35;
          scene.add(leg);
        });
      }
    },

    // ========================
    // 17 GAME GIÁO DỤC
    // ========================
    '7ngay': {
      cam: [1.4, 1.2, 4.7],
      target: [0, 0.15, 0],
      build(scene, m) {
        const earth = new THREE.Mesh(new THREE.SphereGeometry(1.18, 32, 28), m.earth);
        earth.rotation.y = -0.5;
        scene.add(earth);
        scene.add(puffyCloud(-1.12, -0.22, 0.55, 0.9));
        scene.add(puffyCloud(1.08, 0.32, 0.48, 0.85));
        scene.add(puffyCloud(-0.35, 0.98, 0.42, 0.65));
      }
    },

    'david': {
      cam: [1.4, 1.2, 4.7],
      target: [0, 0.35, 0],
      build(scene, m) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.17, 16, 28), m.bronze);
        rim.position.set(-0.22, 0.35, -0.15);
        scene.add(rim);
        const face = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.22, 24), m.darkWood);
        face.rotation.x = Math.PI / 2;
        face.position.copy(rim.position);
        scene.add(face);
        const boss = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), m.gold);
        boss.position.set(-0.22, 0.35, 0.04);
        scene.add(boss);

        const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 2), m.stone);
        stone.scale.set(1.15, 0.88, 0.95);
        stone.position.set(0.75, 0.58, 0.52);
        scene.add(stone);
      }
    },

    'giona': {
      cam: [1.4, 1.3, 4.8],
      target: [0, 0.35, 0],
      build(scene, m) {
        const whale = new THREE.Group();
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.92, 24, 20), m.whaleBlue);
        body.scale.set(1.38, 0.95, 0.95);
        whale.add(body);
        const belly = new THREE.Mesh(new THREE.SphereGeometry(0.78, 16, 14), m.ivory);
        belly.scale.set(1.25, 0.52, 0.78);
        belly.position.y = -0.34;
        whale.add(belly);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), matColor(0x0f172a, 0.1));
        eye.position.set(0.68, 0.15, 0.65);
        whale.add(eye);
        const tail = roundedBox(0.55, 0.22, 0.9, 0.09, m.whaleBlue);
        tail.position.set(-1.25, 0.22, 0);
        tail.rotation.z = 0.4;
        whale.add(tail);
        whale.position.y = 0.25;
        scene.add(whale);
        scene.add(puffyCloud(0.1, 1.32, 0, 0.75));
      }
    },

    'vuon': {
      cam: [1.5, 1.8, 4.9],
      target: [0, 1.0, 0],
      build(scene, m) {
        addRealisticTree(scene, 0.95);
        [[-0.45, 1.62, 0.7, m.gold], [0.45, 1.55, 0.7, m.crimson], [0, 2.02, 0.72, m.gold]].forEach(([fx, fy, fz, fMat]) => {
          const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), fMat);
          fruit.position.set(fx, fy, fz);
          scene.add(fruit);
        });
      }
    },

    'noe': {
      cam: [1.5, 1.5, 5.0],
      target: [0, 0.6, 0],
      build(scene, m) {
        [0xc93b3b, 0xd99b26, 0x2b7db8].forEach((col, i) => {
          const arc = new THREE.Mesh(new THREE.TorusGeometry(1.25 + i * 0.16, 0.075, 12, 32, Math.PI), matColor(col, 0.35));
          arc.position.set(0, 0.5, -0.45);
          scene.add(arc);
        });
        const hull = roundedBox(2.1, 0.62, 1.05, 0.14, m.darkWood);
        hull.position.y = 0.28;
        scene.add(hull);
        const cabin = roundedBox(1.3, 0.56, 0.8, 0.1, m.wood);
        cabin.position.y = 0.82;
        scene.add(cabin);
        const roof = roundedBox(1.5, 0.24, 0.96, 0.08, m.terracotta);
        roof.position.y = 1.18;
        scene.add(roof);
      }
    },

    'babel': {
      cam: [1.6, 1.7, 5.0],
      target: [0, 0.95, 0],
      build(scene, m) {
        const mats = [m.stone, m.sandStone, m.terracotta, m.sandStone, m.gold];
        for (let i = 0; i < 5; i++) {
          const r = 1.1 - i * 0.17;
          const tier = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.06, r, 0.42, 18), mats[i]);
          tier.position.y = 0.22 + i * 0.38;
          scene.add(tier);
        }
        scene.add(puffyCloud(0.95, 1.65, 0.2, 0.72));
      }
    },

    'apraham': {
      cam: [1.5, 1.5, 4.9],
      target: [0, 0.75, 0],
      build(scene, m) {
        const base = roundedBox(1.8, 0.36, 1.8, 0.12, m.sandStone);
        base.position.y = 0.12;
        scene.add(base);
        const tent = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.05, 4), m.terracotta);
        tent.rotation.y = Math.PI / 4;
        tent.position.y = 0.72;
        scene.add(tent);
        const star = starMesh(0.52, 0.24, 0.15, m.glowGold);
        star.position.set(0, 1.65, 0);
        scene.add(star);
      }
    },

    'gieogiong': {
      cam: [1.4, 1.6, 4.8],
      target: [0, 0.75, 0],
      build(scene, m) {
        const dirt = roundedBox(1.55, 0.72, 1.55, 0.16, m.soil);
        dirt.position.y = 0.32;
        scene.add(dirt);
        const grass = roundedBox(1.62, 0.3, 1.62, 0.12, m.grass);
        grass.position.y = 0.72;
        scene.add(grass);
        [-0.4, 0, 0.4].forEach((wx, i) => {
          const h = i === 1 ? 1.1 : 0.85;
          const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, h, 10), matColor(0xb8860b, 0.65));
          stalk.position.set(wx, 0.85 + h / 2, 0);
          scene.add(stalk);
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 12), m.gold);
          head.scale.set(0.68, 1.65, 0.68);
          head.position.set(wx, 0.92 + h, 0);
          scene.add(head);
        });
      }
    },

    'banhca': {
      cam: [1.4, 1.8, 4.7],
      target: [0, 0.55, 0],
      build(scene, m) {
        const basket = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 0.8, 0.72, 20), m.wood);
        basket.position.y = 0.36;
        scene.add(basket);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.12, 12, 24), m.darkWood);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = 0.72;
        scene.add(rim);
        [[-0.38, 0.82, 0.14], [0.38, 0.82, 0.14], [0, 0.96, -0.14]].forEach(([bx, by, bz]) => {
          const loaf = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), m.bread);
          loaf.scale.set(1.2, 0.7, 0.9);
          loaf.position.set(bx, by, bz);
          scene.add(loaf);
        });
        [-0.5, 0.5].forEach(fx => {
          const fish = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12), m.silver);
          fish.scale.set(1.5, 0.68, 0.55);
          fish.position.set(fx, 0.52, 0.92);
          scene.add(fish);
        });
      }
    },

    'rebien': {
      cam: [1.3, 1.5, 4.9],
      target: [0, 0.65, 0],
      build(scene, m) {
        const path = roundedBox(1.1, 0.28, 2.0, 0.1, m.sandStone);
        path.position.y = 0.14;
        scene.add(path);
        [-0.95, 0.95].forEach(wx => {
          const wall = roundedBox(0.76, 1.55, 1.8, 0.18, m.water);
          wall.position.set(wx, 0.78, 0);
          scene.add(wall);
        });
        const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.55, 12), m.darkWood);
        staff.position.set(0, 0.88, 0.35);
        scene.add(staff);
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 14), m.glowGold);
        orb.position.set(0, 1.72, 0.35);
        scene.add(orb);
      }
    },

    '10taihoa': {
      cam: [1.5, 1.5, 4.9],
      target: [0, 0.65, 0],
      build(scene, m) {
        const base = roundedBox(2.0, 0.32, 1.6, 0.12, m.crimson);
        base.position.y = 0.12;
        scene.add(base);
        const pyr = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.35, 4), m.sandStone);
        pyr.rotation.y = Math.PI / 4;
        pyr.position.set(-0.2, 0.88, -0.1);
        scene.add(pyr);
        const bolt = roundedBox(0.26, 0.95, 0.18, 0.07, m.glowGold);
        bolt.position.set(0.82, 1.25, 0.35);
        bolt.rotation.z = -0.25;
        scene.add(bolt);
      }
    },

    'tuongthanh': {
      cam: [1.5, 1.5, 4.9],
      target: [0, 0.65, 0],
      build(scene, m) {
        const w1 = roundedBox(0.92, 1.3, 0.75, 0.1, m.stone);
        w1.position.set(-0.72, 0.65, -0.1);
        scene.add(w1);
        const w2 = roundedBox(0.92, 1.15, 0.75, 0.1, m.stone);
        w2.position.set(0.72, 0.58, -0.1);
        w2.rotation.z = -0.18;
        scene.add(w2);
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.35, 16), m.gold);
        horn.rotation.z = -Math.PI / 2.4;
        horn.position.set(0, 1.38, 0.5);
        scene.add(horn);
      }
    },

    'nguoichan': {
      cam: [1.4, 1.3, 4.7],
      target: [0, 0.55, 0],
      build(scene, m) {
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.68, 20, 16), m.wool);
        body.scale.set(1.25, 0.95, 0.95);
        body.position.set(0.25, 0.62, 0);
        scene.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.31, 16, 14), matColor(0x2b2927, 0.7));
        head.position.set(0.98, 0.82, 0);
        scene.add(head);
        const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.75, 12), m.wood);
        staff.position.set(-0.92, 0.9, 0.25);
        scene.add(staff);
        const hook = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.08, 10, 18, Math.PI), m.wood);
        hook.position.set(-0.68, 1.78, 0.25);
        scene.add(hook);
      }
    },

    'xaynha': {
      cam: [1.6, 1.5, 4.9],
      target: [0, 0.8, 0],
      build(scene, m) {
        const base = roundedBox(1.75, 0.48, 1.65, 0.14, m.stone);
        base.position.y = 0.22;
        scene.add(base);
        const walls = roundedBox(1.35, 0.95, 1.25, 0.12, m.ivory);
        walls.position.y = 0.88;
        scene.add(walls);
        const door = roundedBox(0.38, 0.58, 0.12, 0.05, m.wood);
        door.position.set(0, 0.7, 0.64);
        scene.add(door);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.18, 0.85, 4), m.terracotta);
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 1.68;
        scene.add(roof);
        const chimney = roundedBox(0.28, 0.45, 0.28, 0.05, m.stone);
        chimney.position.set(0.45, 1.78, -0.2);
        scene.add(chimney);
        scene.add(puffyCloud(0.45, 2.18, -0.2, 0.45));
      }
    },

    'ditren': {
      cam: [1.3, 1.5, 4.7],
      target: [0, 0.6, 0],
      build(scene, m) {
        const water = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.28, 28), m.water);
        scene.add(water);
        const ripple = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 10, 24), m.glowGold);
        ripple.rotation.x = Math.PI / 2;
        ripple.position.y = 0.16;
        scene.add(ripple);
        const fig = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 1.08, 16), m.ivory);
        fig.position.y = 0.68;
        scene.add(fig);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 14), m.skin);
        head.position.y = 1.42;
        scene.add(head);
      }
    },

    'davitdan': {
      cam: [1.3, 1.3, 4.7],
      target: [0, 0.72, 0],
      build(scene, m) {
        const base = roundedBox(1.45, 0.3, 0.5, 0.09, m.darkWood);
        base.position.y = 0.15;
        scene.add(base);
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.75, 14), m.gold);
        pillar.position.set(-0.55, 0.98, 0);
        scene.add(pillar);
        const curve = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.11, 12, 24, Math.PI * 1.05), m.gold);
        curve.position.set(0.18, 1.22, 0);
        curve.rotation.z = -0.2;
        scene.add(curve);
        [-0.25, 0, 0.25, 0.5].forEach((sx, i) => {
          const h = 1.5 - i * 0.15;
          const str = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, h, 8), m.silver);
          str.position.set(sx, h / 2 + 0.15, 0);
          scene.add(str);
        });
      }
    },

    'nguoisamari': {
      cam: [1.2, 1.1, 4.7],
      target: [0, 0.35, 0],
      build(scene, m) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.18, 16, 32), m.gold);
        rim.position.y = 0.35;
        scene.add(rim);
        const face = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.26, 28), m.ivory);
        face.rotation.x = Math.PI / 2;
        face.position.y = 0.35;
        scene.add(face);
        const barV = roundedBox(0.36, 1.12, 0.28, 0.07, m.crimson);
        barV.position.set(0, 0.35, 0.12);
        scene.add(barV);
        const barH = roundedBox(1.12, 0.36, 0.28, 0.07, m.crimson);
        barH.position.set(0, 0.35, 0.12);
        scene.add(barH);
      }
    }
  };

  window.addEventListener('DOMContentLoaded', () => {
    if (typeof THREE === 'undefined') return;
    const size = 256;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setSize(size, size);
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    const envMap = makeStudioEnvMap(renderer);

    document.querySelectorAll('img[data-3d-icon]').forEach((img) => {
      const key = img.getAttribute('data-3d-icon');
      const cfg = ICONS[key];
      if (!cfg) return;
      try {
        img.src = renderIcon(renderer, envMap, cfg.build, cfg.cam, cfg.target);
      } catch (e) {
        console.warn('3D icon render failed for', key, e);
      }
    });

    envMap.dispose();
    renderer.dispose();
  });
})();
