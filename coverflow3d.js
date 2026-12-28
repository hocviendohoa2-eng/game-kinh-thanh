/**
 * 3D Coverflow Carousel (Băng Chuyền Nổi 3D) for giaoduc.html
 * Displays all 20 educational Bible story games in a 3D curved coverflow arc.
 * Center card is enlarged and crisp; side cards scale down and tilt inward.
 * Supports mouse wheel, horizontal drag/swipe, arrow buttons, and a playful Web Audio card-flip sound.
 */
(function () {
  'use strict';

  const CARD_THEMES = [
    ['#1d4ed8', '#38bdf8', '#ffd166'], // Royal Blue -> Sky
    ['#0f766e', '#2dd4bf', '#ffe08a'], // Teal -> Mint
    ['#b45309', '#f59e0b', '#fff3c4'], // Amber -> Gold
    ['#6d28d9', '#a78bfa', '#ffd166'], // Violet -> Lavender
    ['#be123c', '#fb7185', '#ffe08a']  // Rose -> Coral
  ];

  // =========================================================
  // WEB AUDIO SYNTHESIZED CARD-FLIP SOUND (Tiếng lật thẻ vui tai)
  // =========================================================
  let audioCtx = null;
  let soundEnabled = true;

  function ensureAudioCtx() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playCardFlipSound() {
    if (!soundEnabled) return;
    const ctx = ensureAudioCtx();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 1. Soft crisp paper-whoosh noise burst
    const dur = 0.075;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.sin((i / data.length) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.25;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(2800, now + dur);
    filter.Q.value = 1.8;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.32, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + dur);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);

    // 2. Cheerful marimba-like pop tone
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.065);

    oscGain.gain.setValueAtTime(0.14, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  // =========================================================
  // PROCEDURAL HIGH-DPI 3D CARD TEXTURE
  // =========================================================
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

  function makeCardTexture(game, idx, total) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 680;
    const ctx = c.getContext('2d');
    const [c1, c2, accent] = CARD_THEMES[idx % CARD_THEMES.length];

    // Rounded card background
    ctx.fillStyle = '#0c1326';
    ctx.fillRect(0, 0, c.width, c.height);

    // Top artwork gradient banner
    const grad = ctx.createLinearGradient(0, 0, c.width, 430);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(18, 18, c.width - 36, 405);

    // Subtle radial spotlight inside banner
    const rad = ctx.createRadialGradient(c.width / 2, 220, 20, c.width / 2, 220, 230);
    rad.addColorStop(0, 'rgba(255,255,255,0.28)');
    rad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(18, 18, c.width - 36, 405);

    // Chapter badge pill
    ctx.fillStyle = 'rgba(10, 16, 34, 0.72)';
    ctx.beginPath();
    ctx.roundRect(166, 38, 180, 42, 21);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.font = '800 21px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`CHẶNG ${idx + 1}/${total}`, c.width / 2, 59);

    // Big Emoji
    ctx.font = '164px sans-serif';
    ctx.fillText(game.emoji, c.width / 2, 245);

    // Bottom title area
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 36px "Be Vietnam Pro", sans-serif';
    const lines = wrapLines(ctx, game.title, c.width - 72);
    const lineH = 44;
    const startY = 505 - ((lines.length - 1) * lineH) / 2;
    lines.forEach((line, i) => {
      ctx.fillText(line, c.width / 2, startY + i * lineH);
    });

    // Bottom CTA pill
    ctx.fillStyle = 'rgba(255, 209, 102, 0.16)';
    ctx.beginPath();
    ctx.roundRect(126, 588, 260, 48, 24);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = '700 22px "Be Vietnam Pro", sans-serif';
    ctx.fillText('Bấm để vào game →', c.width / 2, 612);

    // Outer gold/glass border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, c.width - 16, c.height - 16);

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }

  // =========================================================
  // MAIN INITIALIZATION
  // =========================================================
  window.addEventListener('DOMContentLoaded', () => {
    const hubRoot = document.getElementById('coverflowHubContainer');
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

    // Sound mute/unmute button
    const soundBtn = document.getElementById('coverflowSoundBtn');
    if (soundBtn) {
      soundBtn.addEventListener('click', () => {
        soundEnabled = !soundEnabled;
        soundBtn.textContent = soundEnabled ? '🔊 Âm thanh: Bật' : '🔇 Âm thanh: Tắt';
        if (soundEnabled) playCardFlipSound();
      });
    }

    // Setup Renderer, Scene, Camera
    const canvasHost = document.getElementById('coverflowCanvasHost');
    const width = canvasHost.clientWidth || window.innerWidth;
    const height = canvasHost.clientHeight || window.innerHeight;

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    canvasHost.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090f20);
    scene.fog = new THREE.FogExp2(0x090f20, 0.032);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 80);
    camera.position.set(0, 0.45, 9.6);
    camera.lookAt(0, 0, 0);

    // Lighting
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.75);
    scene.add(ambient);

    const centerSpot = new THREE.PointLight(0xffe599, 1.5, 18);
    centerSpot.position.set(0, 3.2, 5.5);
    scene.add(centerSpot);

    const rimL = new THREE.PointLight(0x38bdf8, 0.9, 20);
    rimL.position.set(-7, 1.5, 3);
    scene.add(rimL);

    const rimR = new THREE.PointLight(0xf59e0b, 0.8, 20);
    rimR.position.set(7, 1.5, 3);
    scene.add(rimR);

    // Glossy stage floor with subtle grid/reflection feel
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(50, 24),
      new THREE.MeshStandardMaterial({
        color: 0x0d162e,
        roughness: 0.25,
        metalness: 0.55
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.35;
    scene.add(floor);

    // Subtle floating star particles
    const starCount = 160;
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 34;
      starPos[i * 3 + 1] = (Math.random() - 0.3) * 14;
      starPos[i * 3 + 2] = -2 - Math.random() * 14;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xffe49e, size: 0.09, transparent: true, opacity: 0.7 })
    );
    scene.add(stars);

    // Build 20 3D Coverflow Cards
    const cardGeo = new THREE.BoxGeometry(2.6, 3.45, 0.1);
    const sideMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 });
    const cardNodes = [];
    const interactiveMeshes = [];

    games.forEach((game, idx) => {
      const tex = makeCardTexture(game, idx, games.length);
      const frontMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.32,
        metalness: 0.08,
        transparent: true,
        opacity: 1
      });

      const cardMesh = new THREE.Mesh(cardGeo, [
        sideMat, sideMat, sideMat, sideMat, frontMat, sideMat
      ]);
      cardMesh.userData.cardIndex = idx;

      // Golden glow frame behind center card
      const glowMat = new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide
      });
      const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.86, 3.72), glowMat);
      glowPlane.position.z = -0.07;
      cardMesh.add(glowPlane);

      scene.add(cardMesh);
      interactiveMeshes.push(cardMesh);
      cardNodes.push({
        index: idx,
        game,
        mesh: cardMesh,
        frontMat,
        glowMat
      });
    });

    // =========================================================
    // COVERFLOW SCROLL, SWIPE, WHEEL & SOUND LOGIC
    // =========================================================
    let scrollPos = 0;
    let targetPos = 0;
    let lastSoundIndex = 0;
    let isDragging = false;
    let downX = 0;
    let lastX = 0;
    let wheelLockTime = 0;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const domEl = renderer.domElement;
    const dockStrip = document.getElementById('coverflowDockStrip');
    const dockBtns = [];

    function selectCard(idx, withSound = true) {
      const clamped = Math.max(0, Math.min(games.length - 1, idx));
      if (clamped !== lastSoundIndex && withSound) {
        playCardFlipSound();
        lastSoundIndex = clamped;
      }
      targetPos = clamped;
      updateDockActive(clamped);
    }

    function updateDockActive(activeIdx) {
      dockBtns.forEach((b, i) => b.classList.toggle('active', i === activeIdx));
      const activeBtn = dockBtns[activeIdx];
      if (activeBtn) {
        activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }

    // Build bottom story strip
    games.forEach((g, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'coverflow-chip';
      btn.innerHTML = `<span>${g.emoji}</span><span>${g.title}</span>`;
      btn.addEventListener('click', () => {
        if (Math.round(targetPos) === idx) {
          window.location.href = g.href;
        } else {
          selectCard(idx, true);
        }
      });
      dockStrip.appendChild(btn);
      dockBtns.push(btn);
    });
    updateDockActive(0);

    // Edge & dock buttons
    document.getElementById('coverflowLeftBtn')?.addEventListener('click', () => selectCard(Math.round(targetPos) - 1, true));
    document.getElementById('coverflowRightBtn')?.addEventListener('click', () => selectCard(Math.round(targetPos) + 1, true));
    document.getElementById('coverflowPrevBtn')?.addEventListener('click', () => selectCard(Math.round(targetPos) - 1, true));
    document.getElementById('coverflowNextBtn')?.addEventListener('click', () => selectCard(Math.round(targetPos) + 1, true));

    // Wheel scroll -> step cards with playful flip sound
    domEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      const now = performance.now();
      if (now - wheelLockTime < 85) return;
      wheelLockTime = now;
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (delta > 0) selectCard(Math.round(targetPos) + 1, true);
      else if (delta < 0) selectCard(Math.round(targetPos) - 1, true);
    }, { passive: false });

    // Pointer drag / swipe horizontally
    function updatePointer(clientX, clientY) {
      const rect = domEl.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    }

    domEl.addEventListener('pointerdown', (e) => {
      ensureAudioCtx();
      isDragging = true;
      downX = lastX = e.clientX;
      domEl.style.cursor = 'grabbing';
      try {
        domEl.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    domEl.addEventListener('pointermove', (e) => {
      updatePointer(e.clientX, e.clientY);
      if (isDragging) {
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        targetPos = THREE.MathUtils.clamp(targetPos - dx * 0.0085, 0, games.length - 1);
        const nearest = Math.round(targetPos);
        if (nearest !== lastSoundIndex) {
          playCardFlipSound();
          lastSoundIndex = nearest;
          updateDockActive(nearest);
        }
        return;
      }

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      domEl.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    });

    function endDrag(e, allowClick) {
      if (!isDragging) return;
      isDragging = false;
      domEl.style.cursor = 'grab';

      const moved = Math.hypot(e.clientX - downX, 0);
      if (allowClick && moved < 8) {
        updatePointer(e.clientX, e.clientY);
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(interactiveMeshes, false);
        if (hits.length > 0) {
          const hitIdx = hits[0].object.userData.cardIndex;
          const centerIdx = Math.round(targetPos);
          if (hitIdx === centerIdx) {
            window.location.href = games[hitIdx].href;
          } else {
            selectCard(hitIdx, true);
          }
          return;
        }
      }

      // Snap cleanly to nearest card
      selectCard(Math.round(targetPos), false);
    }

    domEl.addEventListener('pointerup', (e) => endDrag(e, true));
    domEl.addEventListener('pointercancel', (e) => endDrag(e, false));

    // Keyboard navigation
    window.addEventListener('keydown', (e) => {
      if (hubRoot.classList.contains('hidden')) return;
      if (e.key === 'ArrowRight') selectCard(Math.round(targetPos) + 1, true);
      if (e.key === 'ArrowLeft') selectCard(Math.round(targetPos) - 1, true);
      if (e.key === 'Enter') {
        const idx = Math.round(targetPos);
        if (games[idx]) window.location.href = games[idx].href;
      }
    });

    // Responsive Resize
    function onResize() {
      if (hubRoot.classList.contains('hidden')) return;
      const w = canvasHost.clientWidth || window.innerWidth;
      const h = canvasHost.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.position.z = w < 640 ? 11.4 : 9.4;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener('resize', onResize);
    onResize();

    // Animation Loop
    const clock = new THREE.Clock();
    function animate() {
      requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      scrollPos += (targetPos - scrollPos) * 0.14;
      stars.rotation.y = Math.sin(t * 0.08) * 0.05;

      cardNodes.forEach((node) => {
        const d = node.index - scrollPos;
        const absD = Math.abs(d);

        // Curved Coverflow Arc
        const spreadX = d * 2.75 - Math.sign(d) * Math.min(absD, 3) * 0.12;
        const arcZ = -absD * 1.18 + (absD < 0.6 ? (1 - absD / 0.6) * 1.65 : 0);
        const tiltY = -Math.sign(d) * Math.min(0.68, absD * 0.28);
        const scale = Math.max(0.54, 1.18 - absD * 0.16);
        const opacity = absD > 4.6 ? 0 : THREE.MathUtils.clamp(1.15 - absD * 0.2, 0.18, 1);

        node.mesh.position.set(spreadX, Math.sin(t * 1.5 + node.index) * 0.04, arcZ);
        node.mesh.rotation.y = tiltY;
        node.mesh.scale.set(scale, scale, scale);
        node.frontMat.opacity = opacity;
        node.mesh.visible = opacity > 0.02;

        // Golden glow on the centered card
        const centerFactor = Math.max(0, 1 - absD * 1.5);
        node.glowMat.opacity = centerFactor * (0.42 + Math.sin(t * 3) * 0.1);
      });

      renderer.render(scene, camera);
    }

    animate();
  });
})();
