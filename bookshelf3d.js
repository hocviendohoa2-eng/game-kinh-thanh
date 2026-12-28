/**
 * Interactive 3D Classic Library & Bookshelf (Sảnh Thư Viện Cổ Điển 3D) for ketnoi.html
 * Uses Three.js r128 to render a warm wooden bookshelf where each game is a 3D book
 * with its title printed on the spine. Hovering pulls the book forward with golden light;
 * clicking opens the book full-screen and launches the game.
 */
(function () {
  'use strict';

  const BOOK_PALETTES = [
    { cover: '#8b2635', accent: '#ffd166' }, // Deep Crimson
    { cover: '#1d4e6b', accent: '#ffd166' }, // Royal Navy
    { cover: '#235c3f', accent: '#ffe08a' }, // Forest Emerald
    { cover: '#7a4b1e', accent: '#ffd166' }, // Antique Amber
    { cover: '#4b2d69', accent: '#ffe08a' }, // Imperial Plum
    { cover: '#1c5e63', accent: '#ffd166' }, // Deep Teal
    { cover: '#6e2323', accent: '#ffe08a' }, // Burgundy
    { cover: '#3f5922', accent: '#ffd166' }, // Olive Sage
    { cover: '#243c73', accent: '#ffe08a' }, // Sapphire
    { cover: '#6b3e26', accent: '#ffd166' }  // Mahogany Bronze
  ];

  // =========================================================
  // PROCEDURAL TEXTURES (WOOD, SPINE, COVER, PAGES, LIGHT)
  // =========================================================
  function makeCanvasTex(w, h, drawFn) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    drawFn(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function makeWoodTexture(baseHex, streakHex) {
    const tex = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 240; i++) {
        const y = (i / 240) * h;
        ctx.fillStyle = i % 2 === 0 ? streakHex : 'rgba(255,210,160,0.06)';
        ctx.globalAlpha = 0.14 + (i % 5) * 0.03;
        ctx.fillRect(0, y, w, 1.5 + (i % 3));
      }
      ctx.globalAlpha = 1;
    });
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    return tex;
  }

  function wrapLines(ctx, text, maxWidth) {
    const words = text.split(/\s+/);
    const lines = [];
    let current = '';
    words.forEach((word) => {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    });
    if (current) lines.push(current);
    return lines;
  }

  function makeSpineTexture(game, palette, index) {
    return makeCanvasTex(256, 768, (ctx, w, h) => {
      // Leather spine background
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#140c08');
      grad.addColorStop(0.16, palette.cover);
      grad.addColorStop(0.5, palette.cover);
      grad.addColorStop(0.84, palette.cover);
      grad.addColorStop(1, '#140c08');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Gold foil horizontal bands
      ctx.fillStyle = palette.accent;
      [48, 66, 130, h - 130, h - 66, h - 48].forEach((y) => {
        ctx.fillRect(16, y, w - 32, 6);
      });

      // Chapter number at top
      ctx.fillStyle = palette.accent;
      ctx.font = '700 26px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`#${String(index + 1).padStart(2, '0')}`, w / 2, 98);

      // Emoji emblem at bottom
      ctx.font = '56px sans-serif';
      ctx.fillText(game.emoji, w / 2, h - 98);

      // Vertical rotated title along the spine
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = '#fff8e6';
      ctx.font = '800 32px "Be Vietnam Pro", sans-serif';
      const lines = wrapLines(ctx, game.title, 420);
      const lineH = 38;
      const startY = -((lines.length - 1) * lineH) / 2;
      lines.forEach((line, i) => {
        ctx.fillText(line, 0, startY + i * lineH);
      });
      ctx.restore();
    });
  }

  function makeCoverTexture(game, palette) {
    return makeCanvasTex(512, 768, (ctx, w, h) => {
      ctx.fillStyle = palette.cover;
      ctx.fillRect(0, 0, w, h);

      // Subtle vignette
      const grad = ctx.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, 420);
      grad.addColorStop(0, 'rgba(255,255,255,0.08)');
      grad.addColorStop(1, 'rgba(0,0,0,0.38)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Ornate gold border
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 8;
      ctx.strokeRect(28, 28, w - 56, h - 56);
      ctx.lineWidth = 2;
      ctx.strokeRect(44, 44, w - 88, h - 88);

      // Emoji emblem
      ctx.font = '120px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(game.emoji, w / 2, 230);

      // Title
      ctx.fillStyle = '#fff8e6';
      ctx.font = '800 42px "Playfair Display", "Be Vietnam Pro", serif';
      const lines = wrapLines(ctx, game.title, w - 120);
      lines.forEach((line, i) => {
        ctx.fillText(line, w / 2, 430 + i * 54);
      });

      // Subtitle
      ctx.fillStyle = palette.accent;
      ctx.font = '600 22px "Be Vietnam Pro", sans-serif';
      ctx.fillText('ÁNH SÁNG LỜI CHÚA', w / 2, h - 105);
    });
  }

  // =========================================================
  // BUILD DECORATIVE PROPS (SCROLLS & CANDLE LANTERN)
  // =========================================================
  function buildScrollProp(parchmentMat, woodMat) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.95, 14), parchmentMat);
    body.rotation.z = Math.PI / 2;
    body.castShadow = true;
    g.add(body);
    [-0.52, 0.52].forEach((x) => {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 10), woodMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = x;
      g.add(cap);
    });
    return g;
  }

  function buildCandleProp(goldMat, flameMat) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.14, 14), goldMat);
    base.position.y = 0.07;
    g.add(base);
    const candle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.1, 0.52, 12),
      new THREE.MeshStandardMaterial({ color: 0xfaf0d7, roughness: 0.7 })
    );
    candle.position.y = 0.38;
    g.add(candle);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 8), flameMat);
    flame.position.y = 0.72;
    g.add(flame);
    return g;
  }

  // =========================================================
  // MAIN INITIALIZATION
  // =========================================================
  window.addEventListener('DOMContentLoaded', () => {
    const hubRoot = document.getElementById('bookshelfHubContainer');
    const gridEl = document.getElementById('connectGamesGrid');
    if (!hubRoot || !gridEl) return;

    // Collect 10 games from #connectGamesGrid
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

    // Setup Renderer, Scene, Camera
    const canvasHost = document.getElementById('bookshelfCanvasHost');
    const width = canvasHost.clientWidth || window.innerWidth;
    const height = canvasHost.clientHeight || window.innerHeight;

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    canvasHost.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x110c0a);
    scene.fog = new THREE.FogExp2(0x130d09, 0.025);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);

    // Warm Classic Library Lighting
    const hemiLight = new THREE.HemisphereLight(0xffe7bd, 0x2b1810, 0.72);
    scene.add(hemiLight);

    const mainLight = new THREE.DirectionalLight(0xffdfb0, 1.15);
    mainLight.position.set(4, 9, 10);
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
    mainLight.shadow.bias = -0.0005;
    scene.add(mainLight);

    const warmFillL = new THREE.PointLight(0xffb85c, 0.85, 16);
    warmFillL.position.set(-5.8, 2.2, 3.8);
    scene.add(warmFillL);

    const warmFillR = new THREE.PointLight(0xffb85c, 0.85, 16);
    warmFillR.position.set(5.8, 2.2, 3.8);
    scene.add(warmFillR);

    // Shared Wood & Material Palette
    const woodTex = makeWoodTexture('#4a2917', '#2b160b');
    const darkWoodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.72, metalness: 0.06 });
    const trimWoodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x3b1f10, roughness: 0.65, metalness: 0.08 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.25, metalness: 0.85 });
    const pageMat = new THREE.MeshStandardMaterial({ color: 0xf7eed7, roughness: 0.85, metalness: 0.02 });
    const parchmentMat = new THREE.MeshStandardMaterial({ color: 0xe8d5ad, roughness: 0.82, metalness: 0.02 });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd56b });

    // =========================================================
    // BUILD CLASSIC WOODEN BOOKSHELF
    // =========================================================
    const shelfGroup = new THREE.Group();
    const shelfW = 9.6;
    const shelfH = 6.2;
    const shelfD = 1.65;

    // Back panel
    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(shelfW, shelfH, 0.16), trimWoodMat);
    backPanel.position.set(0, 0, -shelfD / 2);
    backPanel.receiveShadow = true;
    shelfGroup.add(backPanel);

    // Side pillars
    [-shelfW / 2, shelfW / 2].forEach((x) => {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.38, shelfH + 0.3, shelfD + 0.15), darkWoodMat);
      side.position.set(x, 0, 0);
      side.castShadow = true;
      side.receiveShadow = true;
      shelfGroup.add(side);
    });

    // Top crown & bottom plinth
    const crown = new THREE.Mesh(new THREE.BoxGeometry(shelfW + 0.85, 0.42, shelfD + 0.45), trimWoodMat);
    crown.position.set(0, shelfH / 2 + 0.2, 0.08);
    crown.castShadow = true;
    shelfGroup.add(crown);

    const crownTrim = new THREE.Mesh(new THREE.BoxGeometry(shelfW + 0.6, 0.08, shelfD + 0.35), goldMat);
    crownTrim.position.set(0, shelfH / 2 - 0.02, 0.12);
    shelfGroup.add(crownTrim);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(shelfW + 0.7, 0.45, shelfD + 0.35), trimWoodMat);
    plinth.position.set(0, -shelfH / 2 - 0.15, 0.06);
    plinth.receiveShadow = true;
    shelfGroup.add(plinth);

    // 2 Shelf boards (Upper shelf at y = 0.25, Lower shelf at y = -2.45)
    const upperShelfY = 0.22;
    const lowerShelfY = -2.52;
    [upperShelfY, lowerShelfY].forEach((sy) => {
      const board = new THREE.Mesh(new THREE.BoxGeometry(shelfW, 0.24, shelfD + 0.12), darkWoodMat);
      board.position.set(0, sy - 0.12, 0.04);
      board.castShadow = true;
      board.receiveShadow = true;
      shelfGroup.add(board);
    });

    // Decorative props on shelves (scrolls & candles)
    const candleL = buildCandleProp(goldMat, flameMat);
    candleL.position.set(-4.15, upperShelfY, 0.25);
    shelfGroup.add(candleL);

    const scrollR = buildScrollProp(parchmentMat, darkWoodMat);
    scrollR.position.set(3.95, lowerShelfY + 0.16, 0.22);
    scrollR.rotation.y = 0.25;
    shelfGroup.add(scrollR);

    scene.add(shelfGroup);

    // =========================================================
    // BUILD 10 INTERACTIVE 3D BOOKS (5 PER SHELF)
    // =========================================================
    const bookNodes = [];
    const interactiveMeshes = [];

    const bookW = 0.64; // Spine thickness
    const bookH = 2.08;
    const bookD = 1.28;
    const perShelf = 5;
    const spacing = 1.48;

    games.forEach((game, idx) => {
      const row = Math.floor(idx / perShelf); // 0 = upper, 1 = lower
      const col = idx % perShelf;
      const baseX = (col - (perShelf - 1) / 2) * spacing;
      const baseY = (row === 0 ? upperShelfY : lowerShelfY) + bookH / 2;
      const baseZ = 0.05;

      const palette = BOOK_PALETTES[idx % BOOK_PALETTES.length];
      const spineTex = makeSpineTexture(game, palette, idx);
      const coverTex = makeCoverTexture(game, palette);

      const coverSolidMat = new THREE.MeshStandardMaterial({
        color: palette.cover,
        roughness: 0.48,
        metalness: 0.14
      });
      const spineMat = new THREE.MeshStandardMaterial({
        map: spineTex,
        roughness: 0.44,
        metalness: 0.16,
        emissive: new THREE.Color(palette.accent),
        emissiveIntensity: 0.0
      });
      const frontCoverMat = new THREE.MeshStandardMaterial({
        map: coverTex,
        roughness: 0.42,
        metalness: 0.16
      });

      const bookGroup = new THREE.Group();
      bookGroup.position.set(baseX, baseY, baseZ);

      // Inner pages block
      const pages = new THREE.Mesh(
        new THREE.BoxGeometry(bookW - 0.12, bookH - 0.12, bookD - 0.08),
        pageMat
      );
      pages.position.z = -0.02;
      pages.castShadow = true;
      bookGroup.add(pages);

      // Spine facing the viewer (+Z)
      const spineMesh = new THREE.Mesh(
        new THREE.BoxGeometry(bookW, bookH, 0.08),
        [coverSolidMat, coverSolidMat, coverSolidMat, coverSolidMat, spineMat, coverSolidMat]
      );
      spineMesh.position.z = bookD / 2 - 0.04;
      spineMesh.castShadow = true;
      bookGroup.add(spineMesh);

      // Back cover (right side, -X or +X pivot for opening animation)
      const backCover = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, bookH, bookD),
        coverSolidMat
      );
      backCover.position.set(bookW / 2 - 0.03, 0, 0);
      backCover.castShadow = true;
      bookGroup.add(backCover);

      // Front cover hinged at the spine edge so it can swing open!
      const frontPivot = new THREE.Group();
      frontPivot.position.set(-bookW / 2 + 0.03, 0, bookD / 2 - 0.04);
      const frontCover = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, bookH, bookD),
        [frontCoverMat, frontCoverMat, coverSolidMat, coverSolidMat, coverSolidMat, coverSolidMat]
      );
      frontCover.position.set(0, 0, -bookD / 2 + 0.04);
      frontCover.castShadow = true;
      frontPivot.add(frontCover);
      bookGroup.add(frontPivot);

      // Generous hit box for effortless hover & click
      const hitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(bookW + 0.25, bookH + 0.15, bookD + 0.35),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.userData.bookIndex = idx;
      bookGroup.add(hitMesh);
      interactiveMeshes.push(hitMesh);

      scene.add(bookGroup);
      bookNodes.push({
        index: idx,
        game,
        group: bookGroup,
        frontPivot,
        spineMat,
        basePos: new THREE.Vector3(baseX, baseY, baseZ),
        pullProgress: 0
      });
    });

    // =========================================================
    // GOLDEN UPWARD HOVER LIGHT EFFECT (Ánh sáng vàng hắt lên)
    // =========================================================
    const glowTex = makeCanvasTex(128, 128, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0.0, 'rgba(255, 215, 100, 0.72)');
      grad.addColorStop(0.55, 'rgba(255, 224, 130, 0.22)');
      grad.addColorStop(1.0, 'rgba(255, 224, 130, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    });

    const hoverLightGroup = new THREE.Group();
    const upwardBeamMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const upwardBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.45, 2.6, 24, 1, true),
      upwardBeamMat
    );
    upwardBeam.position.y = 0.25;
    hoverLightGroup.add(upwardBeam);

    const hoverSpotLight = new THREE.PointLight(0xffcf5c, 0, 5.5, 1.5);
    hoverSpotLight.position.set(0, -0.85, 1.1);
    hoverLightGroup.add(hoverSpotLight);
    scene.add(hoverLightGroup);

    // Floating warm dust motes
    const moteCount = 90;
    const moteGeo = new THREE.BufferGeometry();
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 12;
      motePos[i * 3 + 1] = (Math.random() - 0.5) * 7;
      motePos[i * 3 + 2] = 0.5 + Math.random() * 4.5;
    }
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({ color: 0xffe49e, size: 0.055, transparent: true, opacity: 0.55 });
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);

    // =========================================================
    // CAMERA, HOVER, AND FULL-SCREEN BOOK OPENING ANIMATION
    // =========================================================
    let camYaw = 0;
    let desiredYaw = 0;
    let camPitch = 0.06;
    let desiredPitch = 0.06;
    let camDist = 9.2;
    let desiredDist = 9.2;

    let hoveredIdx = -1;
    let openingNode = null;
    let openAnimTime = 0;
    let isDragging = false;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const domEl = renderer.domElement;
    const tooltipEl = document.getElementById('bookshelfTooltip');
    const tooltipNum = document.getElementById('bookshelfTooltipNum');
    const tooltipEmoji = document.getElementById('bookshelfTooltipEmoji');
    const tooltipTitle = document.getElementById('bookshelfTooltipTitle');
    const openOverlay = document.getElementById('bookOpenOverlay');

    function updatePointer(clientX, clientY) {
      const rect = domEl.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    }

    function triggerBookOpen(node) {
      if (!node || openingNode) return;
      openingNode = node;
      openAnimTime = 0;
      if (tooltipEl) tooltipEl.classList.add('hidden');
      if (openOverlay) openOverlay.classList.add('active');
      setTimeout(() => {
        window.location.href = node.game.href;
      }, 650);
    }

    domEl.addEventListener('pointerdown', (e) => {
      if (openingNode) return;
      isDragging = true;
      downX = lastX = e.clientX;
      downY = lastY = e.clientY;
      domEl.setPointerCapture(e.pointerId);
    });

    domEl.addEventListener('pointermove', (e) => {
      if (openingNode) return;
      updatePointer(e.clientX, e.clientY);

      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        desiredYaw -= dx * 0.006;
        desiredPitch = THREE.MathUtils.clamp(desiredPitch + dy * 0.004, -0.35, 0.55);
        return;
      }

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      hoveredIdx = hits.length > 0 ? hits[0].object.userData.bookIndex : -1;
      domEl.style.cursor = hoveredIdx >= 0 ? 'pointer' : 'grab';
      updateDockHover();
    });

    domEl.addEventListener('pointerup', (e) => {
      if (!isDragging || openingNode) return;
      isDragging = false;
      const moveDist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (moveDist < 6) {
        updatePointer(e.clientX, e.clientY);
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(interactiveMeshes, false);
        if (hits.length > 0) {
          const idx = hits[0].object.userData.bookIndex;
          triggerBookOpen(bookNodes[idx]);
        }
      }
    });

    domEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      desiredDist = THREE.MathUtils.clamp(desiredDist + e.deltaY * 0.006, 6.2, 12.5);
    }, { passive: false });

    // Bottom quick-select dock wiring
    const dockStrip = document.getElementById('bookshelfDockStrip');
    const dockBtns = [];
    games.forEach((g, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bookshelf-chip';
      btn.innerHTML = `<span>${g.emoji}</span><span>${g.title}</span>`;
      btn.addEventListener('mouseenter', () => {
        if (!openingNode) {
          hoveredIdx = idx;
          updateDockHover();
        }
      });
      btn.addEventListener('mouseleave', () => {
        if (!openingNode && hoveredIdx === idx) {
          hoveredIdx = -1;
          updateDockHover();
        }
      });
      btn.addEventListener('click', () => triggerBookOpen(bookNodes[idx]));
      dockStrip.appendChild(btn);
      dockBtns.push(btn);
    });

    function updateDockHover() {
      dockBtns.forEach((b, i) => b.classList.toggle('active', i === hoveredIdx));
    }

    // Resize handler
    function onResize() {
      if (hubRoot.classList.contains('hidden')) return;
      const w = canvasHost.clientWidth || window.innerWidth;
      const h = canvasHost.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener('resize', onResize);

    // Animation Loop
    const clock = new THREE.Clock();
    const projVec = new THREE.Vector3();

    function animate() {
      requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      // Smooth camera orbit
      camYaw += (desiredYaw - camYaw) * 0.1;
      camPitch += (desiredPitch - camPitch) * 0.1;
      camDist += (desiredDist - camDist) * 0.1;

      const targetCenter = new THREE.Vector3(0, -0.25, 0);
      camera.position.set(
        targetCenter.x + camDist * Math.cos(camPitch) * Math.sin(camYaw),
        targetCenter.y + camDist * Math.sin(camPitch),
        targetCenter.z + camDist * Math.cos(camPitch) * Math.cos(camYaw)
      );
      camera.lookAt(targetCenter);

      // Gentle mote drift
      motes.position.y = Math.sin(t * 0.4) * 0.18;

      // Book hover pull-out & golden upward light
      let targetLightIdx = hoveredIdx;
      bookNodes.forEach((node) => {
        if (openingNode === node) return;
        const isHover = node.index === hoveredIdx;
        const targetPull = isHover ? 1 : 0;
        node.pullProgress += (targetPull - node.pullProgress) * 0.16;

        node.group.position.z = node.basePos.z + node.pullProgress * 0.72;
        node.group.position.y = node.basePos.y + node.pullProgress * 0.08;
        node.group.rotation.x = -node.pullProgress * 0.08;
        node.spineMat.emissiveIntensity = node.pullProgress * 0.28;
      });

      if (targetLightIdx >= 0 && !openingNode) {
        const node = bookNodes[targetLightIdx];
        hoverLightGroup.position.lerp(
          new THREE.Vector3(node.basePos.x, node.basePos.y, node.basePos.z + 0.75),
          0.22
        );
        const pulse = 0.85 + Math.sin(t * 4.2) * 0.15;
        upwardBeamMat.opacity = 0.48 * pulse;
        hoverSpotLight.intensity = 2.2 * pulse;

        if (tooltipEl) {
          projVec.copy(node.group.position).add(new THREE.Vector3(0, 1.32, 0.5));
          projVec.project(camera);
          const w = canvasHost.clientWidth;
          const h = canvasHost.clientHeight;
          tooltipEl.style.left = `${(projVec.x * 0.5 + 0.5) * w}px`;
          tooltipEl.style.top = `${Math.max(115, (-projVec.y * 0.5 + 0.5) * h)}px`;
          tooltipNum.textContent = `Quyển ${targetLightIdx + 1}/${games.length}`;
          tooltipEmoji.textContent = node.game.emoji;
          tooltipTitle.textContent = node.game.title;
          tooltipEl.classList.remove('hidden');
        }
      } else {
        upwardBeamMat.opacity *= 0.82;
        hoverSpotLight.intensity *= 0.82;
        if (tooltipEl) tooltipEl.classList.add('hidden');
      }

      // Full-screen Book Opening Sequence
      if (openingNode) {
        openAnimTime += dt;
        const p = Math.min(openAnimTime / 0.58, 1);
        const ease = 1 - Math.pow(1 - p, 3);

        // Fly book to front-center of camera & scale up
        const destPos = camera.position.clone().add(
          new THREE.Vector3(0, 0, -2.5).applyQuaternion(camera.quaternion)
        );
        openingNode.group.position.lerp(destPos, 0.22);
        openingNode.group.rotation.y = THREE.MathUtils.lerp(openingNode.group.rotation.y, 0.25, 0.18);
        openingNode.group.rotation.x = THREE.MathUtils.lerp(openingNode.group.rotation.x, 0, 0.18);
        const s = 1 + ease * 1.9;
        openingNode.group.scale.set(s, s, s);
        // Swing open front cover
        openingNode.frontPivot.rotation.y = -ease * Math.PI * 0.85;
      }

      renderer.render(scene, camera);
    }

    animate();
  });
})();
