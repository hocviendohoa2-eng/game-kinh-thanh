/**
 * ==========================================================================
 * ÁNH SÁNG LỜI CHÚA — WEB GAME TIN LÀNH
 * - Interactive Bedside Lamp with Physics Pull-Cord (drag & click to pull)
 * - Simple Registration (Họ tên, Số ĐT, Email) with validation & CSV export
 * - 2 Game Folders: "Game Kết Nối" & "Game Giáo Dục" with 6 playable games
 * ==========================================================================
 */

(function () {
  'use strict';

  // ========================================================================
  // 1. STATE & STORAGE KEYS
  // ========================================================================
  const STORAGE_KEYS = {
    MEMBERS: 'tinlanh_registered_members_v1',
    CURRENT_USER: 'tinlanh_current_user_v1',
  };

  const state = {
    isLampOn: true,
    currentUser: null,
    registeredMembers: [],
    activeFolder: 'connect', // 'connect' | 'education'
    // Pull cord physics state
    cord: {
      baseX: 244,
      anchorY: 138,
      length: 124,
      restHandleY: 262,
      currentX: 244,
      currentY: 262,
      isDragging: false,
      startPointerY: 0,
      startPointerX: 0,
      pullThreshold: 28, // px pulled down required to toggle switch
      maxPull: 85,
      animFrame: null,
    },
    // Articulated lamp joints & manual head rotation state (steady, no auto-rocking)
    lamp: {
      base: { x: 154, y: 443 },
      L1: 199,
      L2: 147,
      mid: { x: 114, y: 248 },
      head: { x: 190, y: 122 },
      headAngle: 0,
      draggingJoint: null, // 'mid' | 'head' | null
    },
    charadesTimer: null,
  };

  // ========================================================================
  // 2. WEB AUDIO SYNTHESIZER (Mechanical Pull-Cord Click & Game Chimes)
  // ========================================================================
  let audioCtx = null;

  function getAudioCtx() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playLampSwitchSound(turningOn) {
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;

      const now = ctx.currentTime;
      // Part 1: Crisp mechanical pull-chain click ("Tách")
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(turningOn ? 620 : 480, now);
      osc1.frequency.exponentialRampToValueAtTime(140, now + 0.045);

      gain1.gain.setValueAtTime(0.32, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.05);

      // Part 2: Release spring click ("Kịch")
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(turningOn ? 980 : 390, now + 0.055);
      osc2.frequency.exponentialRampToValueAtTime(turningOn ? 1240 : 210, now + 0.11);

      gain2.gain.setValueAtTime(0.22, now + 0.055);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.055);
      osc2.stop(now + 0.125);
    } catch (_) {
      // Ignore audio errors if browser blocks autoplay
    }
  }

  function playSuccessChime() {
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = ctx.currentTime + idx * 0.08;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.16, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.26);
      });
    } catch (_) {}
  }

  // ========================================================================
  // 3. DOM ELEMENTS
  // ========================================================================
  const dom = {
    body: document.body,
    lampStatusLabel: document.getElementById('lampStatusLabel'),
    quickPullBtn: document.getElementById('quickPullBtn'),
    hubMiniPullBtn: document.getElementById('hubMiniPullBtn'),
    backToLampScreenBtn: document.getElementById('backToLampScreenBtn'),
    brandHomeBtn: document.getElementById('brandHomeBtn'),

    // SVG Pull Cord & Articulated Lamp elements
    svg: document.getElementById('bedsideLampSvg'),
    lampHaloGlow: document.getElementById('lampHaloGlow'),
    tableLightReflection: document.getElementById('tableLightReflection'),
    upperArmLine: document.getElementById('upperArmLine'),
    lowerArmLine: document.getElementById('lowerArmLine'),
    lowerArmHighlight: document.getElementById('lowerArmHighlight'),
    midJointHandle: document.getElementById('midJointHandle'),
    lampHeadGroup: document.getElementById('lampHeadGroup'),
    cordSocketDot: document.getElementById('cordSocketDot'),
    cordLine: document.getElementById('cordLine'),
    cordInnerThread: document.getElementById('cordInnerThread'),
    cordHandle: document.getElementById('cordHandle'),
    lampHintText: document.getElementById('lampHintText'),

    // Views
    lampRegistrationScreen: document.getElementById('lampRegistrationScreen'),
    gameHubScreen: document.getElementById('gameHubScreen'),

    // Auth Tabs & Login / Registration Forms
    loginTabBtn: document.getElementById('loginTabBtn'),
    registerTabBtn: document.getElementById('registerTabBtn'),
    loginForm: document.getElementById('loginForm'),
    loginUsernameInput: document.getElementById('loginUsernameInput'),
    loginPasswordInput: document.getElementById('loginPasswordInput'),
    loginUsernameError: document.getElementById('loginUsernameError'),
    loginPasswordError: document.getElementById('loginPasswordError'),
    registrationForm: document.getElementById('registrationForm'),
    fullNameInput: document.getElementById('fullNameInput'),
    phoneInput: document.getElementById('phoneInput'),
    emailInput: document.getElementById('emailInput'),
    passwordInput: document.getElementById('passwordInput'),
    fullNameError: document.getElementById('fullNameError'),
    phoneError: document.getElementById('phoneError'),
    emailError: document.getElementById('emailError'),
    passwordError: document.getElementById('passwordError'),
    returningUserBar: document.getElementById('returningUserBar'),
    returningUserName: document.getElementById('returningUserName'),
    continueAsReturningBtn: document.getElementById('continueAsReturningBtn'),

    // User & Members UI
    currentUserBadge: document.getElementById('currentUserBadge'),
    userAvatarInitial: document.getElementById('userAvatarInitial'),
    userNameDisplay: document.getElementById('userNameDisplay'),
    userPhoneDisplay: document.getElementById('userPhoneDisplay'),
    switchUserBtn: document.getElementById('switchUserBtn'),
    registeredCountBadge: document.getElementById('registeredCountBadge'),
    hubWelcomeName: document.getElementById('hubWelcomeName'),

    // Folders UI
    folderConnectCard: document.getElementById('folderConnectCard'),
    folderEducationCard: document.getElementById('folderEducationCard'),
    tabBtnConnect: document.getElementById('tabBtnConnect'),
    tabBtnEducation: document.getElementById('tabBtnEducation'),
    activeFolderBreadcrumb: document.getElementById('activeFolderBreadcrumb'),
    connectGamesGrid: document.getElementById('connectGamesGrid'),
    educationGamesGrid: document.getElementById('educationGamesGrid'),

    // Modals
    gameModalBackdrop: document.getElementById('gameModalBackdrop'),
    gameModalFolderTag: document.getElementById('gameModalFolderTag'),
    gameModalTitle: document.getElementById('gameModalTitle'),
    gameModalBody: document.getElementById('gameModalBody'),
    closeGameModalBtn: document.getElementById('closeGameModalBtn'),

    membersModalBackdrop: document.getElementById('membersModalBackdrop'),
    openMembersModalBtn: document.getElementById('openMembersModalBtn'),
    closeMembersModalBtn: document.getElementById('closeMembersModalBtn'),
    membersTableBody: document.getElementById('membersTableBody'),
    exportCsvBtn: document.getElementById('exportCsvBtn'),
    clearMembersBtn: document.getElementById('clearMembersBtn'),

    toastContainer: document.getElementById('toastContainer'),
  };

  // ========================================================================
  // 4. TOAST HELPER
  // ========================================================================
  function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast-item';
    toast.textContent = message;
    dom.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 3400);
  }

  // ========================================================================
  // 5. INTERACTIVE PULL-CORD PHYSICS & ARTICULATED LAMP CONTROLLER
  // ========================================================================
  function setLampState(turnOn, announce = true) {
    state.isLampOn = Boolean(turnOn);
    if (dom.loginTabBtn) dom.loginTabBtn.setAttribute('aria-selected', String(!state.isLampOn));
    if (dom.registerTabBtn) dom.registerTabBtn.setAttribute('aria-selected', String(state.isLampOn));

    if (state.isLampOn) {
      dom.body.classList.remove('lamp-off');
      dom.body.classList.add('lamp-on');
      dom.body.setAttribute('data-lamp', 'on');
      if (dom.lampStatusLabel) dom.lampStatusLabel.textContent = 'Đèn đang SÁNG (Đăng Ký)';
      if (dom.lampHintText) {
        dom.lampHintText.innerHTML =
          '✨ <strong>Đèn đã bật sáng!</strong> Hãy điền mục Đăng Ký bên cạnh để vào Game (Kéo dây lần nữa nếu muốn tắt đèn để Đăng Nhập).';
      }
      if (announce) {
        showToast('💡 Đã giật dây BẬT đèn ngủ! Mời bạn đăng ký tài khoản.');
      }
      // Gently focus first empty field without scrolling the page
      if (dom.lampRegistrationScreen && !dom.lampRegistrationScreen.classList.contains('hidden')) {
        setTimeout(() => {
          if (dom.fullNameInput && !dom.fullNameInput.value) {
            dom.fullNameInput.focus({ preventScroll: true });
          }
        }, 350);
      }
    } else {
      dom.body.classList.remove('lamp-on');
      dom.body.classList.add('lamp-off');
      dom.body.setAttribute('data-lamp', 'off');
      if (dom.lampStatusLabel) dom.lampStatusLabel.textContent = 'Đèn đang TẮT (Đăng Nhập)';
      if (dom.lampHintText) {
        dom.lampHintText.innerHTML =
          '🌙 <strong>Đèn đang tắt!</strong> Nhập mục Đăng Nhập bên cạnh hoặc kéo dây bật đèn để <strong>Đăng Ký</strong>.';
      }
      if (announce) {
        showToast('🌙 Đã giật dây TẮT đèn ngủ! Chuyển sang chế độ Đăng Nhập.');
      }
      if (dom.lampRegistrationScreen && !dom.lampRegistrationScreen.classList.contains('hidden')) {
        setTimeout(() => {
          if (dom.loginUsernameInput && !dom.loginUsernameInput.value) {
            dom.loginUsernameInput.focus({ preventScroll: true });
          }
        }, 350);
      }
    }
    playLampSwitchSound(state.isLampOn);
  }

  function createLampController(els) {
    if (!els || !els.svg) return null;

    const cord = {
      baseX: 244,
      anchorY: 138,
      length: 124,
      restHandleY: 262,
      currentX: 244,
      currentY: 262,
      isDragging: false,
      startPointerY: 0,
      startPointerX: 0,
      pullThreshold: 28,
      maxPull: 85,
      animFrame: null,
    };

    const lamp = {
      base: { x: 154, y: 443 },
      L1: 199,
      L2: 147,
      mid: { x: 114, y: 248 },
      head: { x: 190, y: 122 },
      headAngle: 0,
      targetHeadAngle: 0,
      headAnimFrame: null,
      draggingJoint: null,
    };

    function updateCordSvgGeometry(x, y) {
      if (!els.cordLine || !els.cordInnerThread || !els.cordHandle) return;
      if (els.cordSocketDot) {
        els.cordSocketDot.setAttribute('cx', String(cord.baseX));
        els.cordSocketDot.setAttribute('cy', String(cord.anchorY));
      }
      els.cordLine.setAttribute('x1', String(cord.baseX));
      els.cordLine.setAttribute('y1', String(cord.anchorY));
      els.cordLine.setAttribute('x2', String(x));
      els.cordLine.setAttribute('y2', String(y));
      els.cordInnerThread.setAttribute('x1', String(cord.baseX));
      els.cordInnerThread.setAttribute('y1', String(cord.anchorY));
      els.cordInnerThread.setAttribute('x2', String(x));
      els.cordInnerThread.setAttribute('y2', String(y));
      els.cordHandle.setAttribute('transform', `translate(${x}, ${y})`);
    }

    function triggerCordPullAnimation(shouldToggleAfterPull = true, startFromCurrent = false) {
      if (cord.animFrame) {
        cancelAnimationFrame(cord.animFrame);
      }

      let phase = startFromCurrent ? 'rebound' : 'pullDown';
      let startTime = performance.now();
      const pullDuration = 135;
      const reboundDuration = 520;
      const releaseX = cord.currentX;
      const releaseY = cord.currentY;
      let toggled = false;

      function step(now) {
        const restX = cord.baseX;
        const restY = cord.restHandleY;
        const yankY = restY + 54;

        if (phase === 'pullDown') {
          const t = Math.min(1, (now - startTime) / pullDuration);
          const easeOut = 1 - Math.pow(1 - t, 2);
          cord.currentY = restY + (yankY - restY) * easeOut;
          cord.currentX = restX;
          updateCordSvgGeometry(cord.currentX, cord.currentY);

          if (t >= 1) {
            if (shouldToggleAfterPull && !toggled) {
              toggled = true;
              setLampState(!state.isLampOn);
            }
            phase = 'rebound';
            startTime = now;
          }
          cord.animFrame = requestAnimationFrame(step);
        } else {
          const elapsed = now - startTime;
          const t = Math.min(1, elapsed / reboundDuration);
          const startY = startFromCurrent ? releaseY : yankY;
          const startX = startFromCurrent ? releaseX : restX;

          const decay = Math.exp(-6 * t);
          const cosine = Math.cos(17 * t);
          const swingSin = Math.sin(12 * t);

          cord.currentY = restY + (startY - restY) * decay * cosine;
          cord.currentX = restX + (startX - restX) * decay * cosine + 6 * decay * swingSin;

          updateCordSvgGeometry(cord.currentX, cord.currentY);

          if (t < 1) {
            cord.animFrame = requestAnimationFrame(step);
          } else {
            cord.currentX = restX;
            cord.currentY = restY;
            updateCordSvgGeometry(restX, restY);
            cord.animFrame = null;
          }
        }
      }

      cord.animFrame = requestAnimationFrame(step);
    }

    function clientToSvgCoords(clientX, clientY) {
      const svg = els.svg;
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const ctm = svg.getScreenCTM();
      if (ctm) {
        const transformed = pt.matrixTransform(ctm.inverse());
        return { x: transformed.x, y: transformed.y };
      }
      const rect = svg.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * 420,
        y: ((clientY - rect.top) / rect.height) * 500,
      };
    }

    function solveHeadIK(targetX, targetY) {
      const { base, L1, L2 } = lamp;
      const clampedX = Math.max(70, Math.min(310, targetX));
      const clampedY = Math.max(60, Math.min(330, targetY));

      const dx = clampedX - base.x;
      const dy = clampedY - base.y;
      let dist = Math.hypot(dx, dy);

      const minReach = Math.abs(L1 - L2) + 25;
      const maxReach = L1 + L2 - 14;
      if (dist < minReach) dist = minReach;
      if (dist > maxReach) dist = maxReach;

      const angleToTarget = Math.atan2(dy, dx);
      const hx = base.x + Math.cos(angleToTarget) * dist;
      const hy = base.y + Math.sin(angleToTarget) * dist;

      const cosAngle1 = (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist);
      const angle1 = Math.acos(Math.max(-1, Math.min(1, cosAngle1)));
      const elbowAngle = angleToTarget - angle1;

      lamp.head.x = hx;
      lamp.head.y = hy;
      lamp.mid.x = base.x + Math.cos(elbowAngle) * L1;
      lamp.mid.y = base.y + Math.sin(elbowAngle) * L1;
    }

    function moveMiddleJoint(targetX, targetY) {
      const { base, L1, L2 } = lamp;
      const dx = targetX - base.x;
      const dy = Math.min(-35, targetY - base.y);
      const angle = Math.atan2(dy, dx);

      const mx = base.x + Math.cos(angle) * L1;
      const my = base.y + Math.sin(angle) * L1;

      const hdx = lamp.head.x - mx;
      const hdy = lamp.head.y - my;
      const hAngle = Math.atan2(hdy, hdx);

      lamp.mid.x = mx;
      lamp.mid.y = my;
      lamp.head.x = Math.max(65, Math.min(320, mx + Math.cos(hAngle) * L2));
      lamp.head.y = Math.max(55, Math.min(330, my + Math.sin(hAngle) * L2));
    }

    function renderLampPose() {
      const { base, mid, head, headAngle } = lamp;

      if (els.lowerArmLine) {
        els.lowerArmLine.setAttribute('x1', String(base.x));
        els.lowerArmLine.setAttribute('y1', String(base.y));
        els.lowerArmLine.setAttribute('x2', String(mid.x));
        els.lowerArmLine.setAttribute('y2', String(mid.y));
      }
      if (els.lowerArmHighlight) {
        els.lowerArmHighlight.setAttribute('x1', String(base.x - 3));
        els.lowerArmHighlight.setAttribute('y1', String(base.y - 2));
        els.lowerArmHighlight.setAttribute('x2', String(mid.x - 2));
        els.lowerArmHighlight.setAttribute('y2', String(mid.y + 2));
      }
      if (els.upperArmLine) {
        els.upperArmLine.setAttribute('x1', String(mid.x));
        els.upperArmLine.setAttribute('y1', String(mid.y));
        els.upperArmLine.setAttribute('x2', String(head.x));
        els.upperArmLine.setAttribute('y2', String(head.y));
      }
      if (els.midJointHandle) {
        els.midJointHandle.setAttribute('transform', `translate(${mid.x}, ${mid.y})`);
      }
      if (els.lampHeadGroup) {
        els.lampHeadGroup.setAttribute(
          'transform',
          `translate(${head.x}, ${head.y}) rotate(${headAngle.toFixed(1)})`
        );
      }

      const totalRad = ((headAngle + 18) * Math.PI) / 180;
      const socketX = head.x + 48 * Math.cos(totalRad) - 46 * Math.sin(totalRad);
      const socketY = head.y + 48 * Math.sin(totalRad) + 46 * Math.cos(totalRad);

      cord.baseX = socketX;
      cord.anchorY = socketY;
      cord.restHandleY = socketY + cord.length;

      if (!cord.isDragging && !cord.animFrame) {
        cord.currentX = socketX;
        cord.currentY = cord.restHandleY;
        updateCordSvgGeometry(cord.currentX, cord.currentY);
      } else if (cord.isDragging) {
        updateCordSvgGeometry(cord.currentX, cord.currentY);
      }

      if (els.tableLightReflection) {
        const beamFloorX = socketX - Math.sin(totalRad) * 185;
        els.tableLightReflection.setAttribute('cx', String(Math.max(90, Math.min(350, beamFloorX))));
      }
      if (els.lampHaloGlow) {
        const haloX = els.isMirrored ? 420 - socketX : socketX;
        const haloLeftPct = (haloX / 420) * 100;
        const haloTopPct = ((socketY - 40) / 500) * 100;
        els.lampHaloGlow.style.left = `${haloLeftPct.toFixed(1)}%`;
        els.lampHaloGlow.style.top = `${Math.max(4, haloTopPct).toFixed(1)}%`;
      }
    }

    if (els.cordHandle) {
      let pointerMovedDistance = 0;

      els.cordHandle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (cord.animFrame) {
          cancelAnimationFrame(cord.animFrame);
          cord.animFrame = null;
        }
        cord.isDragging = true;
        cord.startPointerY = e.clientY;
        cord.startPointerX = e.clientX;
        pointerMovedDistance = 0;
        els.cordHandle.setPointerCapture(e.pointerId);
      });

      els.cordHandle.addEventListener('pointermove', (e) => {
        if (!cord.isDragging) return;
        const dy = e.clientY - cord.startPointerY;
        const dx = e.clientX - cord.startPointerX;
        pointerMovedDistance = Math.hypot(dx, dy);

        const clampedDy = Math.max(-12, Math.min(cord.maxPull, dy * 0.75));
        const rawDx = els.isMirrored ? -dx : dx;
        const clampedDx = Math.max(-28, Math.min(28, rawDx * 0.45));

        cord.currentY = cord.restHandleY + clampedDy;
        cord.currentX = cord.baseX + clampedDx;
        updateCordSvgGeometry(cord.currentX, cord.currentY);
      });

      const finishCordDrag = (e) => {
        if (!cord.isDragging) return;
        cord.isDragging = false;
        try {
          els.cordHandle.releasePointerCapture(e.pointerId);
        } catch (_) {}

        const pulledDownBy = cord.currentY - cord.restHandleY;

        if (pointerMovedDistance < 8) {
          triggerCordPullAnimation(true, false);
        } else if (pulledDownBy >= cord.pullThreshold) {
          setLampState(!state.isLampOn);
          triggerCordPullAnimation(false, true);
        } else {
          if (pulledDownBy > 10) {
            setLampState(!state.isLampOn);
          }
          triggerCordPullAnimation(false, true);
        }
      };

      els.cordHandle.addEventListener('pointerup', finishCordDrag);
      els.cordHandle.addEventListener('pointercancel', finishCordDrag);

      els.cordHandle.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          triggerCordPullAnimation(true, false);
        }
      });
    }

    function animateHeadToTarget() {
      const diff = lamp.targetHeadAngle - lamp.headAngle;
      if (Math.abs(diff) < 0.08) {
        lamp.headAngle = lamp.targetHeadAngle;
        lamp.headAnimFrame = null;
        renderLampPose();
        return;
      }
      lamp.headAngle += diff * 0.1;
      renderLampPose();
      lamp.headAnimFrame = requestAnimationFrame(animateHeadToTarget);
    }

    function lookAtPointer(clientX, clientY) {
      if (cord.isDragging || lamp.draggingJoint) return;
      const rect = els.svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const pt = clientToSvgCoords(clientX, clientY);
      const dx = pt.x - lamp.head.x;
      const dy = pt.y - lamp.head.y;
      if (Math.hypot(dx, dy) < 2) return;

      const pointerAngleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
      let desiredAngle = pointerAngleDeg - 108;
      while (desiredAngle > 180) desiredAngle -= 360;
      while (desiredAngle < -180) desiredAngle += 360;

      lamp.targetHeadAngle = Math.max(-45, Math.min(25, desiredAngle));
      if (!lamp.headAnimFrame) {
        lamp.headAnimFrame = requestAnimationFrame(animateHeadToTarget);
      }
    }

    window.addEventListener('pointermove', (e) => {
      lookAtPointer(e.clientX, e.clientY);
    });

    if (els.midJointHandle) {
      els.midJointHandle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        lamp.draggingJoint = 'mid';
        els.midJointHandle.setPointerCapture(e.pointerId);
      });

      els.midJointHandle.addEventListener('pointermove', (e) => {
        if (lamp.draggingJoint !== 'mid') return;
        const pt = clientToSvgCoords(e.clientX, e.clientY);
        moveMiddleJoint(pt.x, pt.y);
        renderLampPose();
      });

      const endMidDrag = (e) => {
        if (lamp.draggingJoint !== 'mid') return;
        lamp.draggingJoint = null;
        try {
          els.midJointHandle.releasePointerCapture(e.pointerId);
        } catch (_) {}
      };
      els.midJointHandle.addEventListener('pointerup', endMidDrag);
      els.midJointHandle.addEventListener('pointercancel', endMidDrag);
    }

    if (els.lampHeadGroup) {
      let headDragOffset = { x: 0, y: 0 };

      els.lampHeadGroup.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        lamp.draggingJoint = 'head';
        const pt = clientToSvgCoords(e.clientX, e.clientY);
        headDragOffset = {
          x: pt.x - lamp.head.x,
          y: pt.y - lamp.head.y,
        };
        els.lampHeadGroup.setPointerCapture(e.pointerId);
      });

      els.lampHeadGroup.addEventListener('pointermove', (e) => {
        if (lamp.draggingJoint !== 'head') return;
        const pt = clientToSvgCoords(e.clientX, e.clientY);
        solveHeadIK(pt.x - headDragOffset.x, pt.y - headDragOffset.y);
        renderLampPose();
      });

      const endHeadDrag = (e) => {
        if (lamp.draggingJoint !== 'head') return;
        lamp.draggingJoint = null;
        try {
          els.lampHeadGroup.releasePointerCapture(e.pointerId);
        } catch (_) {}
      };
      els.lampHeadGroup.addEventListener('pointerup', endHeadDrag);
      els.lampHeadGroup.addEventListener('pointercancel', endHeadDrag);
    }

    renderLampPose();

    return {
      yankCord: () => triggerCordPullAnimation(true, false),
      renderPose: renderLampPose,
    };
  }

  let mainLampController = null;
  let hubLampController = null;

  function initLamps() {
    mainLampController = createLampController({
      svg: dom.svg,
      lampHaloGlow: dom.lampHaloGlow,
      tableLightReflection: dom.tableLightReflection,
      upperArmLine: dom.upperArmLine,
      lowerArmLine: dom.lowerArmLine,
      lowerArmHighlight: dom.lowerArmHighlight,
      midJointHandle: dom.midJointHandle,
      lampHeadGroup: dom.lampHeadGroup,
      cordSocketDot: dom.cordSocketDot,
      cordLine: dom.cordLine,
      cordInnerThread: dom.cordInnerThread,
      cordHandle: dom.cordHandle,
    });

    hubLampController = createLampController({
      isMirrored: true,
      svg: document.getElementById('hubBedsideLampSvg'),
      lampHaloGlow: document.getElementById('hubLampHaloGlow'),
      tableLightReflection: document.getElementById('hubTableLightReflection'),
      upperArmLine: document.getElementById('hubUpperArmLine'),
      lowerArmLine: document.getElementById('hubLowerArmLine'),
      lowerArmHighlight: document.getElementById('hubLowerArmHighlight'),
      midJointHandle: document.getElementById('hubMidJointHandle'),
      lampHeadGroup: document.getElementById('hubLampHeadGroup'),
      cordSocketDot: document.getElementById('hubCordSocketDot'),
      cordLine: document.getElementById('hubCordLine'),
      cordInnerThread: document.getElementById('hubCordInnerThread'),
      cordHandle: document.getElementById('hubCordHandle'),
    });

    if (dom.quickPullBtn) {
      dom.quickPullBtn.addEventListener('click', () => mainLampController && mainLampController.yankCord());
    }
    if (dom.hubMiniPullBtn) {
      dom.hubMiniPullBtn.addEventListener('click', () => {
        if (hubLampController) {
          hubLampController.yankCord();
        } else if (mainLampController) {
          mainLampController.yankCord();
        } else {
          setLampState(!state.isLampOn);
        }
      });
    }
  }

  // ========================================================================
  // 6. REGISTRATION, LOGIN & SUPABASE / LOCAL STORAGE SYNC
  // ========================================================================
  function getSupabaseConfig() {
    const cfg = (typeof window !== 'undefined' && window.SUPABASE_CONFIG) || {};
    return {
      url: String(cfg.url || '').trim().replace(/\/+$/, ''),
      anonKey: String(cfg.anonKey || '').trim(),
      table: String(cfg.table || 'members').trim() || 'members',
    };
  }

  function isSupabaseConfigured() {
    const cfg = getSupabaseConfig();
    return Boolean(cfg.url && cfg.anonKey);
  }

  function hashPasswordFnv(password) {
    const text = String(password || '');
    let h = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `fnv_${(h >>> 0).toString(16)}`;
  }

  async function hashPassword(password) {
    const text = String(password || '');
    if (window.crypto && window.crypto.subtle && typeof TextEncoder !== 'undefined') {
      const data = new TextEncoder().encode(text);
      const digest = await window.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
    return hashPasswordFnv(text);
  }

  async function supabaseRequest(path, options = {}) {
    const cfg = getSupabaseConfig();
    const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
      ...options,
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${cfg.anonKey}`,
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    if (!res.ok) {
      let errBody = null;
      try {
        errBody = await res.json();
      } catch (_) {}
      const err = new Error((errBody && (errBody.message || errBody.error)) || `HTTP ${res.status}`);
      err.status = res.status;
      err.code = errBody && errBody.code;
      throw err;
    }
    if (res.status === 204) return null;
    return res.json();
  }

  async function syncMembersFromSupabase() {
    if (!isSupabaseConfigured()) return;
    try {
      const cfg = getSupabaseConfig();
      const rows = await supabaseRequest(
        `${encodeURIComponent(cfg.table)}?select=id,username,phone,email,registered_at,is_active,role,last_login_at&order=created_at.desc`,
        { method: 'GET' }
      );
      if (Array.isArray(rows)) {
        state.registeredMembers = rows.map((r) => ({
          id: r.id,
          fullName: r.username,
          phone: r.phone,
          email: r.email,
          registeredAt: r.registered_at || '',
          isActive: r.is_active !== false,
          role: r.role || 'user',
          lastLoginAt: r.last_login_at || '',
        }));
        saveStoredData();
      }
    } catch (_) {
      // Giữ dữ liệu localStorage nếu chưa kết nối được Supabase
    }
  }

  function loadStoredData() {
    try {
      const rawMembers = localStorage.getItem(STORAGE_KEYS.MEMBERS);
      if (rawMembers) {
        const parsed = JSON.parse(rawMembers);
        if (Array.isArray(parsed)) state.registeredMembers = parsed;
      }
      const rawCurrent = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
      if (rawCurrent) {
        state.currentUser = JSON.parse(rawCurrent);
      }
    } catch (_) {
      state.registeredMembers = [];
      state.currentUser = null;
    }
    updateMembersUI();
    syncMembersFromSupabase();
  }

  function saveStoredData() {
    try {
      localStorage.setItem(STORAGE_KEYS.MEMBERS, JSON.stringify(state.registeredMembers));
      if (state.currentUser) {
        localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(state.currentUser));
      } else {
        localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
      }
    } catch (_) {}
    updateMembersUI();
  }

  function updateMembersUI() {
    if (dom.registeredCountBadge) {
      dom.registeredCountBadge.textContent = String(state.registeredMembers.length);
    }

    if (state.currentUser) {
      const initial = (state.currentUser.fullName || 'A').trim().charAt(0).toUpperCase();
      if (dom.userAvatarInitial) dom.userAvatarInitial.textContent = initial;
      if (dom.userNameDisplay) dom.userNameDisplay.textContent = state.currentUser.fullName;
      if (dom.userPhoneDisplay) dom.userPhoneDisplay.textContent = state.currentUser.phone;
      if (dom.currentUserBadge) dom.currentUserBadge.classList.remove('hidden');
      if (dom.hubWelcomeName) dom.hubWelcomeName.textContent = state.currentUser.fullName;

      // Show returning user quick bar on registration screen
      if (dom.returningUserName) dom.returningUserName.textContent = state.currentUser.fullName;
      if (dom.returningUserBar && dom.gameHubScreen && dom.gameHubScreen.classList.contains('hidden')) {
        dom.returningUserBar.classList.remove('hidden');
      }
    } else {
      if (dom.currentUserBadge) dom.currentUserBadge.classList.add('hidden');
      if (dom.returningUserBar) dom.returningUserBar.classList.add('hidden');
    }

    renderMembersTable();
  }

  function validateRegistration(fullName, phone, email, password) {
    let valid = true;
    dom.fullNameError.textContent = '';
    dom.phoneError.textContent = '';
    dom.emailError.textContent = '';
    if (dom.passwordError) dom.passwordError.textContent = '';

    if (!fullName || fullName.trim().length < 2) {
      dom.fullNameError.textContent = 'Vui lòng nhập Tên Đăng Nhập (ít nhất 2 ký tự).';
      valid = false;
    } else {
      const exists = state.registeredMembers.some(
        (m) => (m.fullName || '').trim().toLowerCase() === fullName.trim().toLowerCase()
      );
      if (exists) {
        dom.fullNameError.textContent = 'Tên đăng nhập này đã tồn tại. Vui lòng chọn tên khác hoặc chuyển sang Đăng Nhập.';
        valid = false;
      }
    }

    const cleanedPhone = phone.replace(/[\s.-]/g, '');
    const phoneRegex = /^(\+84|0)\d{8,10}$/;
    if (!cleanedPhone || !phoneRegex.test(cleanedPhone)) {
      dom.phoneError.textContent = 'Vui lòng nhập Số điện thoại hợp lệ (9–11 chữ số, bắt đầu bằng 0 hoặc +84).';
      valid = false;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email.trim())) {
      dom.emailError.textContent = 'Vui lòng nhập địa chỉ Email hợp lệ (ví dụ: ten@gmail.com).';
      valid = false;
    }

    if (!password || password.length < 4) {
      if (dom.passwordError) {
        dom.passwordError.textContent = 'Vui lòng nhập Mật khẩu (ít nhất 4 ký tự).';
      }
      valid = false;
    }

    return valid;
  }

  function enterGameHub() {
    if (!state.isLampOn) {
      setLampState(true, false);
    }
    dom.lampRegistrationScreen.classList.add('hidden');
    dom.gameHubScreen.classList.remove('hidden');
    if (dom.returningUserBar) dom.returningUserBar.classList.add('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function showLampRegistrationScreen() {
    dom.gameHubScreen.classList.add('hidden');
    dom.lampRegistrationScreen.classList.remove('hidden');
    if (dom.returningUserBar && state.currentUser) {
      dom.returningUserBar.classList.remove('hidden');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function initRegistrationHandlers() {
    document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-toggle-password');
        const input = targetId ? document.getElementById(targetId) : null;
        if (!input) return;
        const isHidden = input.type === 'password';
        input.type = isHidden ? 'text' : 'password';
        btn.setAttribute('aria-pressed', String(isHidden));
        btn.setAttribute('aria-label', isHidden ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
        const openIcon = btn.querySelector('.icon-eye-open');
        const offIcon = btn.querySelector('.icon-eye-off');
        if (openIcon) openIcon.classList.toggle('hidden', isHidden);
        if (offIcon) offIcon.classList.toggle('hidden', !isHidden);
        input.focus({ preventScroll: true });
      });
    });

    if (dom.loginTabBtn) {
      dom.loginTabBtn.addEventListener('click', () => {
        if (state.isLampOn) {
          if (mainLampController) mainLampController.yankCord();
          else setLampState(false);
        }
      });
    }

    if (dom.registerTabBtn) {
      dom.registerTabBtn.addEventListener('click', () => {
        if (!state.isLampOn) {
          if (mainLampController) mainLampController.yankCord();
          else setLampState(true);
        }
      });
    }

    if (dom.loginForm) {
      dom.loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (dom.loginUsernameError) dom.loginUsernameError.textContent = '';
        if (dom.loginPasswordError) dom.loginPasswordError.textContent = '';

        const username = dom.loginUsernameInput ? dom.loginUsernameInput.value.trim() : '';
        const password = dom.loginPasswordInput ? dom.loginPasswordInput.value : '';

        let valid = true;
        if (!username) {
          if (dom.loginUsernameError) dom.loginUsernameError.textContent = 'Vui lòng nhập Tên Đăng Nhập.';
          valid = false;
        }
        if (!password) {
          if (dom.loginPasswordError) dom.loginPasswordError.textContent = 'Vui lòng nhập Mật Khẩu.';
          valid = false;
        }
        if (!valid) return;

        const submitBtn = document.getElementById('submitLoginBtn');
        if (submitBtn) submitBtn.disabled = true;

        try {
          const passwordHash = await hashPassword(password);
          const legacyFnvHash = hashPasswordFnv(password);
          let matchedMember = null;
          let matchedViaLegacyFnv = false;

          if (isSupabaseConfigured()) {
            try {
              const cfg = getSupabaseConfig();
              const safeUser = encodeURIComponent(username);
              const rows = await supabaseRequest(
                `${encodeURIComponent(cfg.table)}?username=ilike.${safeUser}&select=id,username,phone,email,password_hash,registered_at,is_active,role,last_login_at&limit=5`,
                { method: 'GET' }
              );
              const row = Array.isArray(rows)
                ? rows.find((r) => (r.username || '').trim().toLowerCase() === username.toLowerCase())
                : null;
              if (row && (row.password_hash === passwordHash || row.password_hash === legacyFnvHash)) {
                matchedViaLegacyFnv = row.password_hash === legacyFnvHash && passwordHash !== legacyFnvHash;
                matchedMember = {
                  id: row.id,
                  fullName: row.username,
                  phone: row.phone,
                  email: row.email,
                  passwordHash: matchedViaLegacyFnv ? passwordHash : row.password_hash,
                  registeredAt: row.registered_at || '',
                  isActive: row.is_active !== false,
                  role: row.role || 'user',
                  lastLoginAt: row.last_login_at || '',
                };
              }
            } catch (_) {
              // Fallback xuống localStorage nếu Supabase tạm thời lỗi mạng
            }
          }

          if (!matchedMember) {
            matchedMember = state.registeredMembers.find(
              (m) =>
                (m.fullName || '').trim().toLowerCase() === username.toLowerCase() &&
                ((m.passwordHash && (m.passwordHash === passwordHash || m.passwordHash === legacyFnvHash)) ||
                  m.password === password)
            );
          }

          if (!matchedMember) {
            if (dom.loginPasswordError) {
              dom.loginPasswordError.textContent = 'Tên đăng nhập hoặc mật khẩu không đúng.';
            }
            return;
          }

          if (matchedMember.isActive === false) {
            if (dom.loginPasswordError) {
              dom.loginPasswordError.textContent = 'Tài khoản này đang bị tạm khóa. Vui lòng liên hệ quản trị viên.';
            }
            if (window.GameSync) {
              window.GameSync.logActivity('blocked_access', 'Bị chặn khi đăng nhập', {
                user: matchedMember,
                gameKey: 'index',
                gameTitle: 'Trang chủ đăng nhập',
              });
            }
            return;
          }

          const nowIso = new Date().toISOString();
          matchedMember.lastLoginAt = nowIso;
          state.currentUser = matchedMember;
          saveStoredData();

          if (isSupabaseConfigured() && matchedMember.id && matchedMember.id < 1000000000000) {
            const patchBody = { last_login_at: nowIso };
            if (matchedViaLegacyFnv) {
              patchBody.password_hash = passwordHash;
            }
            supabaseRequest(
              `${encodeURIComponent(getSupabaseConfig().table)}?id=eq.${encodeURIComponent(matchedMember.id)}`,
              {
                method: 'PATCH',
                headers: { Prefer: 'return=minimal' },
                body: JSON.stringify(patchBody),
              }
            ).catch(() => {});
          }
          if (window.GameSync) {
            window.GameSync.logActivity('login', 'Đăng nhập vào sảnh game', {
              user: matchedMember,
              gameKey: 'index',
              gameTitle: 'Trang chủ',
            });
          }

          playSuccessChime();
          showToast(`🎉 Chào mừng ${matchedMember.fullName} quay trở lại!`);
          dom.loginForm.reset();
          enterGameHub();
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    }

    if (!dom.registrationForm) return;

    dom.registrationForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      if (!state.isLampOn) {
        if (mainLampController) mainLampController.yankCord();
        else setLampState(true);
        showToast('💡 Hãy bật đèn ngủ trước khi đăng ký!');
        return;
      }

      const fullName = dom.fullNameInput.value.trim();
      const phone = dom.phoneInput.value.trim();
      const email = dom.emailInput.value.trim();
      const password = dom.passwordInput ? dom.passwordInput.value : '';

      if (!validateRegistration(fullName, phone, email, password)) {
        return;
      }

      const submitBtn = document.getElementById('submitRegBtn');
      if (submitBtn) submitBtn.disabled = true;

      try {
        const passwordHash = await hashPassword(password);
        const registeredAt = new Date().toLocaleString('vi-VN');
        let newMember = {
          id: Date.now(),
          fullName,
          phone,
          email,
          passwordHash,
          registeredAt,
          isActive: true,
          role: 'user',
          lastLoginAt: new Date().toISOString(),
        };

        if (isSupabaseConfigured()) {
          try {
            const cfg = getSupabaseConfig();
            const inserted = await supabaseRequest(encodeURIComponent(cfg.table), {
              method: 'POST',
              headers: { Prefer: 'return=representation' },
              body: JSON.stringify({
                username: fullName,
                phone,
                email,
                password_hash: passwordHash,
                registered_at: registeredAt,
                is_active: true,
                role: 'user',
                last_login_at: newMember.lastLoginAt,
              }),
            });
            if (Array.isArray(inserted) && inserted[0]) {
              newMember.id = inserted[0].id;
            }
          } catch (err) {
            if (err && (err.status === 409 || err.code === '23505')) {
              dom.fullNameError.textContent =
                'Tên đăng nhập này đã tồn tại trên hệ thống. Vui lòng chọn tên khác hoặc chuyển sang Đăng Nhập.';
              return;
            }
          }
        }

        state.currentUser = newMember;
        state.registeredMembers.unshift(newMember);
        saveStoredData();

        if (window.GameSync) {
          window.GameSync.logActivity('register', 'Đăng ký tài khoản mới', {
            user: newMember,
            gameKey: 'index',
            gameTitle: 'Trang chủ',
          });
        }

        playSuccessChime();
        showToast(`🎉 Chào mừng ${fullName}! Đã mở khóa 2 thư mục Game Kết Nối & Game Giáo Dục.`);
        dom.registrationForm.reset();
        enterGameHub();
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });

    dom.continueAsReturningBtn.addEventListener('click', () => {
      if (state.currentUser) {
        enterGameHub();
      }
    });

    dom.currentUserBadge.addEventListener('click', () => {
      if (state.currentUser) {
        enterGameHub();
      }
    });

    if (dom.switchUserBtn) {
      dom.switchUserBtn.addEventListener('click', () => {
        showLampRegistrationScreen();
        dom.fullNameInput.focus();
      });
    }

    dom.backToLampScreenBtn.addEventListener('click', () => {
      showLampRegistrationScreen();
    });

    dom.brandHomeBtn.addEventListener('click', () => {
      if (dom.gameHubScreen.classList.contains('hidden') && state.currentUser) {
        enterGameHub();
      } else {
        showLampRegistrationScreen();
      }
    });
  }

  // ========================================================================
  // 7. ADMIN MANAGEMENT (MEMBERS, ACTIVITY LOGS, USER GAME DATA) & CSV
  // ========================================================================
  let cachedActivityLogs = [];
  let cachedUserGameData = [];

  function formatDateTimeVi(isoOrText) {
    if (!isoOrText) return '—';
    try {
      const d = new Date(isoOrText);
      if (Number.isNaN(d.getTime())) return String(isoOrText);
      return d.toLocaleString('vi-VN');
    } catch (_) {
      return String(isoOrText);
    }
  }

  function renderMembersTable() {
    if (!dom.membersTableBody) return;
    const searchEl = document.getElementById('adminMemberSearchInput');
    const q = searchEl ? searchEl.value.trim().toLowerCase() : '';
    const list = state.registeredMembers.filter((m) => {
      if (!q) return true;
      return (
        (m.fullName || '').toLowerCase().includes(q) ||
        (m.phone || '').toLowerCase().includes(q) ||
        (m.email || '').toLowerCase().includes(q)
      );
    });

    if (list.length === 0) {
      dom.membersTableBody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align:center; padding: 1.5rem; color: var(--text-secondary);">
            ${q ? 'Không tìm thấy thành viên phù hợp.' : 'Chưa có thành viên nào đăng ký.'}
          </td>
        </tr>
      `;
      return;
    }

    dom.membersTableBody.innerHTML = list
      .map((m, idx) => {
        const isActive = m.isActive !== false;
        const role = m.role || 'user';
        return `
        <tr>
          <td>${idx + 1}</td>
          <td><strong>${escapeHtml(m.fullName)}</strong></td>
          <td>${escapeHtml(m.phone)}<br><small style="color:var(--text-secondary);">${escapeHtml(m.email)}</small></td>
          <td><span class="status-pill ${isActive ? 'active' : 'blocked'}">${isActive ? 'Hoạt động' : 'Đã khóa'}</span></td>
          <td><span class="status-pill ${role === 'admin' ? 'role-admin' : 'role-user'}">${role === 'admin' ? 'Admin' : 'Thành viên'}</span></td>
          <td><small>${escapeHtml(formatDateTimeVi(m.lastLoginAt || m.registeredAt))}</small></td>
          <td>
            <div class="row-actions">
              <button type="button" class="mini-action-btn" data-member-action="edit" data-member-id="${escapeHtml(String(m.id))}">Sửa</button>
              <button type="button" class="mini-action-btn ${isActive ? 'warn' : 'success'}" data-member-action="toggle" data-member-id="${escapeHtml(String(m.id))}">${isActive ? 'Khóa' : 'Mở'}</button>
              <button type="button" class="mini-action-btn danger" data-member-action="delete" data-member-id="${escapeHtml(String(m.id))}">Xóa</button>
            </div>
          </td>
        </tr>`;
      })
      .join('');

    const memberSelect = document.getElementById('adminDataMemberFilter');
    if (memberSelect) {
      const prevVal = memberSelect.value;
      memberSelect.innerHTML =
        '<option value="">Tất cả thành viên</option>' +
        state.registeredMembers
          .map((m) => `<option value="${escapeHtml(String(m.id))}">${escapeHtml(m.fullName)}</option>`)
          .join('');
      if (prevVal) memberSelect.value = prevVal;
    }
  }

  function renderActivityLogsTable() {
    const tbody = document.getElementById('activityLogsTableBody');
    if (!tbody) return;
    const searchEl = document.getElementById('adminLogSearchInput');
    const eventEl = document.getElementById('adminLogEventFilter');
    const q = searchEl ? searchEl.value.trim().toLowerCase() : '';
    const evt = eventEl ? eventEl.value : '';

    const labels = {
      login: 'Đăng nhập',
      register: 'Đăng ký',
      enter_game: 'Vào game',
      update_data: 'Cập nhật',
      blocked_access: 'Bị chặn',
    };

    const filtered = cachedActivityLogs.filter((row) => {
      if (evt && row.event_type !== evt) return false;
      if (!q) return true;
      return (
        (row.username || '').toLowerCase().includes(q) ||
        (row.game_key || '').toLowerCase().includes(q) ||
        (row.game_title || '').toLowerCase().includes(q) ||
        (row.detail || '').toLowerCase().includes(q)
      );
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:1.2rem; color:var(--text-secondary);">Chưa có lịch sử hoạt động phù hợp.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map(
        (r) => `
        <tr>
          <td><small>${escapeHtml(formatDateTimeVi(r.created_at))}</small></td>
          <td><strong>${escapeHtml(r.username)}</strong></td>
          <td><span class="status-pill evt-${escapeHtml(r.event_type)}">${escapeHtml(labels[r.event_type] || r.event_type)}</span></td>
          <td>${escapeHtml(r.game_key)}${r.game_title ? `<br><small style="color:var(--text-secondary);">${escapeHtml(r.game_title)}</small>` : ''}</td>
          <td><small>${escapeHtml(r.detail || '—')}</small></td>
        </tr>`
      )
      .join('');
  }

  function renderUserGameDataTable() {
    const tbody = document.getElementById('userGameDataTableBody');
    if (!tbody) return;
    const searchEl = document.getElementById('adminDataSearchInput');
    const q = searchEl ? searchEl.value.trim().toLowerCase() : '';

    const filtered = cachedUserGameData.filter((row) => {
      if (!q) return true;
      return (
        (row.username || '').toLowerCase().includes(q) ||
        (row.game_key || '').toLowerCase().includes(q) ||
        (row.storage_key || '').toLowerCase().includes(q)
      );
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:1.2rem; color:var(--text-secondary);">Chưa có dữ liệu chỉnh sửa nào trên Supabase.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((r, idx) => {
        const previewLen = (r.raw_value || JSON.stringify(r.data_value || '')).length;
        return `
        <tr>
          <td><small>${escapeHtml(formatDateTimeVi(r.updated_at))}</small></td>
          <td><strong>${escapeHtml(r.username)}</strong></td>
          <td>${escapeHtml(r.game_key)}.html</td>
          <td><code>${escapeHtml(r.storage_key)}</code></td>
          <td>
            <button type="button" class="mini-action-btn" data-preview-data-idx="${idx}">Xem (${previewLen} ký tự)</button>
          </td>
        </tr>`;
      })
      .join('');
  }

  async function loadActivityLogs() {
    const tbody = document.getElementById('activityLogsTableBody');
    if (!window.GameSync || !window.GameSync.isConfigured()) {
      if (tbody) tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:1rem;">Chưa cấu hình Supabase.</td></tr>';
      return;
    }
    if (tbody) tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:1rem;">Đang tải lịch sử...</td></tr>';
    try {
      const rows = await window.GameSync.listActivityLogs(200);
      cachedActivityLogs = Array.isArray(rows) ? rows : [];
      renderActivityLogsTable();
    } catch (_) {
      if (tbody) tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:1rem; color:#fca5a5;">Không tải được lịch sử từ Supabase.</td></tr>';
    }
  }

  async function loadUserGameData() {
    const tbody = document.getElementById('userGameDataTableBody');
    const memberSelect = document.getElementById('adminDataMemberFilter');
    const memberId = memberSelect && memberSelect.value ? memberSelect.value : '';
    if (!window.GameSync || !window.GameSync.isConfigured()) {
      if (tbody) tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:1rem;">Chưa cấu hình Supabase.</td></tr>';
      return;
    }
    if (tbody) tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:1rem;">Đang tải dữ liệu chỉnh sửa...</td></tr>';
    try {
      const rows = await window.GameSync.listUserGameData(memberId);
      cachedUserGameData = Array.isArray(rows) ? rows : [];
      renderUserGameDataTable();
    } catch (_) {
      if (tbody) tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:1rem; color:#fca5a5;">Không tải được dữ liệu game từ Supabase.</td></tr>';
    }
  }

  function exportMembersToCsv() {
    if (state.registeredMembers.length === 0) {
      showToast('⚠️ Danh sách đăng ký đang trống.');
      return;
    }
    const headers = ['STT', 'Tên Đăng Nhập', 'Số Điện Thoại', 'Email', 'Trạng Thái', 'Quyền', 'Thời Gian Đăng Ký'];
    const rows = state.registeredMembers.map((m, i) => [
      i + 1,
      `"${(m.fullName || '').replace(/"/g, '""')}"`,
      `"${(m.phone || '').replace(/"/g, '""')}"`,
      `"${(m.email || '').replace(/"/g, '""')}"`,
      `"${m.isActive === false ? 'Đã khóa' : 'Hoạt động'}"`,
      `"${m.role || 'user'}"`,
      `"${(m.registeredAt || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Danh_Sach_Dang_Ky_Game_Tin_Lanh.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('📥 Đã tải xuống file CSV danh sách đăng ký!');
  }

  function initMembersModal() {
    if (!dom.membersModalBackdrop) return;

    const editPanel = document.getElementById('adminEditMemberPanel');
    const editForm = document.getElementById('adminEditMemberForm');
    const cancelEditBtn = document.getElementById('cancelEditMemberBtn');
    const refreshMembersBtn = document.getElementById('refreshMembersBtn');
    const memberSearchInput = document.getElementById('adminMemberSearchInput');
    const refreshLogsBtn = document.getElementById('refreshLogsBtn');
    const logSearchInput = document.getElementById('adminLogSearchInput');
    const logEventFilter = document.getElementById('adminLogEventFilter');
    const refreshUserDataBtn = document.getElementById('refreshUserDataBtn');
    const dataMemberFilter = document.getElementById('adminDataMemberFilter');
    const dataSearchInput = document.getElementById('adminDataSearchInput');
    const previewPanel = document.getElementById('adminDataPreviewPanel');
    const previewTitle = document.getElementById('adminDataPreviewTitle');
    const previewContent = document.getElementById('adminDataPreviewContent');
    const closePreviewBtn = document.getElementById('closeDataPreviewBtn');

    function switchTab(tabName) {
      document.querySelectorAll('.admin-tab-btn').forEach((btn) => {
        const active = btn.getAttribute('data-admin-tab') === tabName;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', String(active));
      });
      const membersTab = document.getElementById('adminTabMembers');
      const logsTab = document.getElementById('adminTabLogs');
      const dataTab = document.getElementById('adminTabData');
      if (membersTab) membersTab.classList.toggle('hidden', tabName !== 'members');
      if (logsTab) logsTab.classList.toggle('hidden', tabName !== 'logs');
      if (dataTab) dataTab.classList.toggle('hidden', tabName !== 'data');
      if (tabName === 'logs') loadActivityLogs();
      if (tabName === 'data') loadUserGameData();
    }

    document.querySelectorAll('.admin-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-admin-tab')));
    });

    if (dom.openMembersModalBtn) {
      dom.openMembersModalBtn.addEventListener('click', async () => {
        dom.membersModalBackdrop.classList.remove('hidden');
        await syncMembersFromSupabase();
        renderMembersTable();
      });
    }

    dom.closeMembersModalBtn.addEventListener('click', () => {
      dom.membersModalBackdrop.classList.add('hidden');
    });

    dom.membersModalBackdrop.addEventListener('click', (e) => {
      if (e.target === dom.membersModalBackdrop) {
        dom.membersModalBackdrop.classList.add('hidden');
      }
    });

    if (refreshMembersBtn) {
      refreshMembersBtn.addEventListener('click', async () => {
        await syncMembersFromSupabase();
        renderMembersTable();
        showToast('🔄 Đã làm mới danh sách thành viên.');
      });
    }
    if (memberSearchInput) memberSearchInput.addEventListener('input', renderMembersTable);
    if (refreshLogsBtn) refreshLogsBtn.addEventListener('click', loadActivityLogs);
    if (logSearchInput) logSearchInput.addEventListener('input', renderActivityLogsTable);
    if (logEventFilter) logEventFilter.addEventListener('change', renderActivityLogsTable);
    if (refreshUserDataBtn) refreshUserDataBtn.addEventListener('click', loadUserGameData);
    if (dataMemberFilter) dataMemberFilter.addEventListener('change', loadUserGameData);
    if (dataSearchInput) dataSearchInput.addEventListener('input', renderUserGameDataTable);
    if (closePreviewBtn && previewPanel) {
      closePreviewBtn.addEventListener('click', () => previewPanel.classList.add('hidden'));
    }

    // Xử lý xem trước dữ liệu game
    const dataTbody = document.getElementById('userGameDataTableBody');
    if (dataTbody) {
      dataTbody.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-preview-data-idx]');
        if (!btn) return;
        const idx = Number(btn.getAttribute('data-preview-data-idx'));
        const row = cachedUserGameData[idx];
        if (!row || !previewPanel || !previewTitle || !previewContent) return;
        previewTitle.textContent = `${row.username} • ${row.game_key}.html • ${row.storage_key}`;
        let formatted = row.raw_value || '';
        if (!formatted && row.data_value !== undefined) {
          formatted = JSON.stringify(row.data_value, null, 2);
        } else {
          try { formatted = JSON.stringify(JSON.parse(formatted), null, 2); } catch (_) {}
        }
        previewContent.textContent = formatted;
        previewPanel.classList.remove('hidden');
      });
    }

    // Xử lý Sửa / Khóa-Mở / Xóa thành viên
    if (dom.membersTableBody) {
      dom.membersTableBody.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-member-action]');
        if (!btn) return;
        const action = btn.getAttribute('data-member-action');
        const idStr = btn.getAttribute('data-member-id');
        const member = state.registeredMembers.find((m) => String(m.id) === idStr);
        if (!member) return;

        if (action === 'edit' && editPanel) {
          document.getElementById('editMemberId').value = String(member.id);
          document.getElementById('editMemberUsername').value = member.fullName || '';
          document.getElementById('editMemberPhone').value = member.phone || '';
          document.getElementById('editMemberEmail').value = member.email || '';
          document.getElementById('editMemberRole').value = member.role || 'user';
          document.getElementById('editMemberActive').value = member.isActive === false ? 'false' : 'true';
          document.getElementById('editMemberNewPassword').value = '';
          editPanel.classList.remove('hidden');
          editPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          return;
        }

        if (action === 'toggle') {
          const nextActive = member.isActive === false;
          if (isSupabaseConfigured() && window.GameSync) {
            try {
              await window.GameSync.updateMember(member.id, { is_active: nextActive });
            } catch (_) {
              showToast('⚠️ Không cập nhật được trạng thái trên Supabase.');
              return;
            }
          }
          member.isActive = nextActive;
          saveStoredData();
          showToast(nextActive ? `✅ Đã mở khóa tài khoản ${member.fullName}.` : `🔒 Đã tạm khóa tài khoản ${member.fullName}.`);
          return;
        }

        if (action === 'delete') {
          if (!confirm(`Bạn có chắc muốn xóa tài khoản "${member.fullName}" và toàn bộ dữ liệu game đã lưu của tài khoản này?`)) return;
          if (isSupabaseConfigured() && window.GameSync) {
            try {
              await window.GameSync.deleteMember(member.id);
            } catch (_) {
              showToast('⚠️ Không xóa được tài khoản trên Supabase.');
              return;
            }
          }
          state.registeredMembers = state.registeredMembers.filter((m) => String(m.id) !== idStr);
          if (state.currentUser && String(state.currentUser.id) === idStr) {
            state.currentUser = null;
          }
          saveStoredData();
          showToast(`🗑️ Đã xóa tài khoản ${member.fullName}.`);
        }
      });
    }

    if (cancelEditBtn && editPanel) {
      cancelEditBtn.addEventListener('click', () => editPanel.classList.add('hidden'));
    }

    if (editForm) {
      editForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const idStr = document.getElementById('editMemberId').value;
        const member = state.registeredMembers.find((m) => String(m.id) === idStr);
        if (!member) return;

        const username = document.getElementById('editMemberUsername').value.trim();
        const phone = document.getElementById('editMemberPhone').value.trim();
        const email = document.getElementById('editMemberEmail').value.trim();
        const role = document.getElementById('editMemberRole').value;
        const isActive = document.getElementById('editMemberActive').value === 'true';
        const newPassword = document.getElementById('editMemberNewPassword').value;

        const payload = { username, phone, email, role, is_active: isActive };
        if (newPassword && newPassword.length >= 4) {
          payload.password_hash = await hashPassword(newPassword);
        }

        if (isSupabaseConfigured() && window.GameSync) {
          try {
            await window.GameSync.updateMember(member.id, payload);
          } catch (_) {
            showToast('⚠️ Lỗi cập nhật thông tin trên Supabase.');
            return;
          }
        }

        member.fullName = username;
        member.phone = phone;
        member.email = email;
        member.role = role;
        member.isActive = isActive;
        if (payload.password_hash) member.passwordHash = payload.password_hash;

        if (state.currentUser && String(state.currentUser.id) === idStr) {
          state.currentUser = Object.assign({}, state.currentUser, member);
        }
        saveStoredData();
        if (editPanel) editPanel.classList.add('hidden');
        showToast(`💾 Đã cập nhật thông tin cho ${username}.`);
      });
    }

    dom.exportCsvBtn.addEventListener('click', exportMembersToCsv);

    dom.clearMembersBtn.addEventListener('click', () => {
      localStorage.removeItem(STORAGE_KEYS.MEMBERS);
      showToast('🗑️ Đã xóa bộ nhớ tạm trình duyệt (dữ liệu trên Supabase vẫn an toàn).');
      syncMembersFromSupabase();
    });
  }

  function initSelfAccountModal() {
    const backdrop = document.getElementById('accountModalBackdrop');
    const openBtn = document.getElementById('openAccountModalBtn');
    const closeBtn = document.getElementById('closeAccountModalBtn');
    const form = document.getElementById('selfAccountForm');
    const usernameInput = document.getElementById('selfUsernameInput');
    const phoneInput = document.getElementById('selfPhoneInput');
    const emailInput = document.getElementById('selfEmailInput');
    const newPassInput = document.getElementById('selfNewPasswordInput');
    const errorEl = document.getElementById('selfAccountError');
    const saveBtn = document.getElementById('selfAccountSaveBtn');
    const logoutBtn = document.getElementById('selfLogoutBtn');
    const activityList = document.getElementById('selfActivityList');

    if (!backdrop || !openBtn) return;

    async function loadMyActivity() {
      if (!activityList) return;
      const me = state.currentUser;
      if (!me || !isSupabaseConfigured() || !me.id || me.id >= 1000000000000) {
        activityList.innerHTML = '<li>Chưa có lịch sử trên Supabase.</li>';
        return;
      }
      activityList.innerHTML = '<li>Đang tải...</li>';
      try {
        const rows = await supabaseRequest(
          `game_activity_logs?member_id=eq.${encodeURIComponent(me.id)}&select=game_key,event_type,detail,created_at&order=created_at.desc&limit=15`,
          { method: 'GET' }
        );
        if (!Array.isArray(rows) || rows.length === 0) {
          activityList.innerHTML = '<li>Chưa có hoạt động nào.</li>';
          return;
        }
        const labels = {
          login: 'Đăng nhập',
          register: 'Đăng ký',
          enter_game: 'Vào game',
          update_data: 'Cập nhật',
          blocked_access: 'Bị chặn',
        };
        activityList.innerHTML = rows
          .map((r) => {
            const label = labels[r.event_type] || r.event_type;
            const game = r.game_key && r.game_key !== 'index' ? ` • ${escapeHtml(r.game_key)}` : '';
            const time = escapeHtml(formatDateTimeVi(r.created_at));
            return `<li><span><strong>${escapeHtml(label)}</strong>${game}</span><small>${time}</small></li>`;
          })
          .join('');
      } catch (_) {
        activityList.innerHTML = '<li>Không tải được lịch sử lúc này.</li>';
      }
    }

    function openModal() {
      const me = state.currentUser;
      if (!me) {
        showLampRegistrationScreen();
        showToast('💡 Vui lòng đăng nhập để quản lý tài khoản của bạn.');
        return;
      }
      if (errorEl) errorEl.textContent = '';
      if (usernameInput) usernameInput.value = me.fullName || '';
      if (phoneInput) phoneInput.value = me.phone || '';
      if (emailInput) emailInput.value = me.email || '';
      if (newPassInput) {
        newPassInput.value = '';
        newPassInput.type = 'password';
      }
      backdrop.classList.remove('hidden');
      loadMyActivity();
    }

    openBtn.addEventListener('click', openModal);
    if (closeBtn) closeBtn.addEventListener('click', () => backdrop.classList.add('hidden'));
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.add('hidden');
    });

    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const me = state.currentUser;
        if (!me) return;
        if (errorEl) errorEl.textContent = '';

        const phone = phoneInput ? phoneInput.value.trim() : '';
        const email = emailInput ? emailInput.value.trim() : '';
        const newPass = newPassInput ? newPassInput.value : '';

        const cleanedPhone = phone.replace(/[\s.-]/g, '');
        if (!/^(\+84|0)\d{8,10}$/.test(cleanedPhone)) {
          if (errorEl) errorEl.textContent = 'Số điện thoại không hợp lệ (9–11 số, bắt đầu bằng 0 hoặc +84).';
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          if (errorEl) errorEl.textContent = 'Địa chỉ Email không hợp lệ.';
          return;
        }
        if (newPass && newPass.length < 4) {
          if (errorEl) errorEl.textContent = 'Mật khẩu mới phải có ít nhất 4 ký tự.';
          return;
        }

        if (saveBtn) saveBtn.disabled = true;
        try {
          const payload = { phone, email };
          let newHash = null;
          if (newPass) {
            newHash = await hashPassword(newPass);
            payload.password_hash = newHash;
          }

          if (isSupabaseConfigured() && me.id && me.id < 1000000000000) {
            await supabaseRequest(
              `${encodeURIComponent(getSupabaseConfig().table)}?id=eq.${encodeURIComponent(me.id)}`,
              {
                method: 'PATCH',
                headers: { Prefer: 'return=minimal' },
                body: JSON.stringify(payload),
              }
            );
          }

          me.phone = phone;
          me.email = email;
          if (newHash) me.passwordHash = newHash;
          state.currentUser = Object.assign({}, me);
          const idx = state.registeredMembers.findIndex((m) => String(m.id) === String(me.id));
          if (idx >= 0) {
            state.registeredMembers[idx] = Object.assign({}, state.registeredMembers[idx], payload);
          }
          saveStoredData();
          if (newPassInput) newPassInput.value = '';
          showToast('💾 Đã cập nhật thông tin tài khoản của bạn!');
          backdrop.classList.add('hidden');
        } catch (_) {
          if (errorEl) errorEl.textContent = 'Không lưu được thay đổi lên Supabase. Vui lòng thử lại.';
        } finally {
          if (saveBtn) saveBtn.disabled = false;
        }
      });
    }

    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        state.currentUser = null;
        saveStoredData();
        backdrop.classList.add('hidden');
        showLampRegistrationScreen();
        showToast('👋 Đã đăng xuất.');
      });
    }
  }

  // ========================================================================
  // 8. TWO GAME FOLDERS NAVIGATION ("GAME KẾT NỐI" & "GAME GIÁO DỤC")
  // ========================================================================
  function openFolderPage(folderKey) {
    const target = folderKey === 'education' ? 'giaoduc.html' : 'ketnoi.html';
    if (window.GameSync && state.currentUser) {
      window.GameSync.logActivity('enter_game', `Mở thư mục ${target}`, {
        gameKey: folderKey === 'education' ? 'giaoduc' : 'ketnoi',
        gameTitle: folderKey === 'education' ? 'Thư mục Game Giáo Dục' : 'Thư mục Game Kết Nối',
      });
    }
    window.location.href = target;
  }

  function initFolderNavigation() {
    if (dom.folderConnectCard) {
      dom.folderConnectCard.addEventListener('click', () => openFolderPage('connect'));
      dom.folderConnectCard.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openFolderPage('connect');
        }
      });
    }
    if (dom.folderEducationCard) {
      dom.folderEducationCard.addEventListener('click', () => openFolderPage('education'));
      dom.folderEducationCard.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openFolderPage('education');
        }
      });
    }

    document.querySelectorAll('[data-open-folder]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const targetFolder = btn.getAttribute('data-open-folder');
        openFolderPage(targetFolder);
      });
    });

    document.querySelectorAll('[data-launch-game]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const gameId = btn.getAttribute('data-launch-game');
        openMiniGameModal(gameId);
      });
    });

    if (dom.closeGameModalBtn) {
      dom.closeGameModalBtn.addEventListener('click', closeMiniGameModal);
    }
    if (dom.gameModalBackdrop) {
      dom.gameModalBackdrop.addEventListener('click', (e) => {
        if (e.target === dom.gameModalBackdrop) {
          closeMiniGameModal();
        }
      });
    }
  }

  function closeMiniGameModal() {
    if (state.charadesTimer) {
      clearInterval(state.charadesTimer);
      state.charadesTimer = null;
    }
    dom.gameModalBackdrop.classList.add('hidden');
    dom.gameModalBody.innerHTML = '';
  }

  // ========================================================================
  // 9. MINI-GAMES ENGINE (3 IN "GAME KẾT NỐI" + 3 IN "GAME GIÁO DỤC")
  // ========================================================================
  function openMiniGameModal(gameId) {
    if (state.charadesTimer) {
      clearInterval(state.charadesTimer);
      state.charadesTimer = null;
    }

    dom.gameModalBackdrop.classList.remove('hidden');

    switch (gameId) {
      case 'wheel':
        dom.gameModalFolderTag.textContent = 'Thư Mục 01 • Game Kết Nối';
        dom.gameModalTitle.textContent = '🎡 Vòng Quay Thông Công';
        renderWheelGame();
        break;
      case 'cards':
        dom.gameModalFolderTag.textContent = 'Thư Mục 01 • Game Kết Nối';
        dom.gameModalTitle.textContent = '💌 Thẻ Kết Nối & Cầu Thay';
        renderBlessingCardsGame();
        break;
      case 'charades':
        dom.gameModalFolderTag.textContent = 'Thư Mục 01 • Game Kết Nối';
        dom.gameModalTitle.textContent = '🎭 Đoán Từ Kinh Thánh Đồng Đội';
        renderCharadesGame();
        break;
      case 'quiz':
        dom.gameModalFolderTag.textContent = 'Thư Mục 02 • Game Giáo Dục';
        dom.gameModalTitle.textContent = '🏆 Hành Trình Kinh Thánh (Trắc Nghiệm)';
        renderBibleQuizGame();
        break;
      case 'memory':
        dom.gameModalFolderTag.textContent = 'Thư Mục 02 • Game Giáo Dục';
        dom.gameModalTitle.textContent = '🧩 Lật Thẻ Ghép Đôi Nhân Vật';
        renderMemoryMatchGame();
        break;
      case 'scramble':
        dom.gameModalFolderTag.textContent = 'Thư Mục 02 • Game Giáo Dục';
        dom.gameModalTitle.textContent = '📜 Xếp Chữ Câu Gốc Vàng';
        renderVerseScrambleGame();
        break;
    }
  }

  // ------------------------------------------------------------------------
  // GAME 1.1 (KẾT NỐI): VÒNG QUAY THÔNG CÔNG
  // ------------------------------------------------------------------------
  const WHEEL_PROMPTS = [
    {
      category: '🌟 Lời Chứng Ơn Phước',
      prompt: 'Hãy chia sẻ 1 điều tốt lành hoặc ơn phước Chúa đã ban cho bạn trong tuần vừa qua!',
    },
    {
      category: '🤝 Làm Quen Kết Nối',
      prompt: 'Hãy bắt tay 2 người ngồi gần bạn nhất, hỏi tên và nói một lời chúc phước cho họ!',
    },
    {
      category: '🎵 Ca Ngợi Chúa',
      prompt: 'Hát 2 câu trong bài Thánh Ca hoặc bài hát tôn vinh Chúa mà bạn yêu thích nhất (cả nhóm có thể hát cùng)!',
    },
    {
      category: '🙏 Cầu Nguyện Chung',
      prompt: 'Chia sẻ 1 nan đề hoặc mục tiêu sắp tới của bạn để người ngồi bên phải cầu nguyện ngắn cho bạn.',
    },
    {
      category: '📖 Câu Gốc Yêu Thích',
      prompt: 'Câu Kinh Thánh hay nhân vật Kinh Thánh nào truyền cảm hứng cho bạn nhiều nhất? Vì sao?',
    },
    {
      category: '😊 Kỷ Niệm Hội Thánh',
      prompt: 'Kể lại lần đầu tiên bạn đến Hội Thánh hoặc một kỷ niệm đáng nhớ nhất với anh chị em trong nhóm!',
    },
    {
      category: '💛 Khích Lệ Nhau',
      prompt: 'Hãy dành một lời khen chân thành cho người đang ngồi đối diện hoặc bên trái bạn!',
    },
    {
      category: '🎁 Thử Thách Đồng Đội',
      prompt: 'Cùng người bên cạnh tạo một dáng chụp ảnh vui vẻ biểu tượng cho "Tình Yêu Thương Cơ Đốc"!',
    },
  ];

  function renderWheelGame() {
    let currentRotation = 0;
    let isSpinning = false;

    dom.gameModalBody.innerHTML = `
      <div class="wheel-arena">
        <p style="color: var(--text-secondary); max-width: 560px;">
          Nhấn nút <strong>Quay Ngay</strong> để chọn ngẫu nhiên một thử thách kết nối hoặc câu hỏi mở lòng cho thành viên trong nhóm!
        </p>
        <div class="wheel-stage">
          <div class="wheel-pointer">🔻</div>
          <div class="wheel-disc" id="wheelDisc">
            <div class="wheel-center-cap">✝</div>
          </div>
        </div>
        <button type="button" class="submit-reg-btn" id="spinWheelBtn" style="min-width: 230px;">
          🎡 Quay Vòng Quay Thông Công
        </button>
        <div class="wheel-result-box" id="wheelResultBox">
          <h3 id="wheelResultCategory">✨ Sẵn sàng kết nối!</h3>
          <p id="wheelResultPrompt">Hãy nhấn nút quay để nhận câu hỏi chia sẻ đầu tiên.</p>
        </div>
      </div>
    `;

    const wheelDisc = document.getElementById('wheelDisc');
    const spinBtn = document.getElementById('spinWheelBtn');
    const catEl = document.getElementById('wheelResultCategory');
    const promptEl = document.getElementById('wheelResultPrompt');

    spinBtn.addEventListener('click', () => {
      if (isSpinning) return;
      isSpinning = true;
      spinBtn.disabled = true;
      catEl.textContent = '⏳ Vòng quay đang xoay...';
      promptEl.textContent = 'Hãy hồi hộp chờ xem thử thách thông công nào sẽ xuất hiện!';

      const extraSpins = 1440 + Math.floor(Math.random() * 1080);
      currentRotation += extraSpins;
      wheelDisc.style.transform = `rotate(${currentRotation}deg)`;

      setTimeout(() => {
        const picked = WHEEL_PROMPTS[Math.floor(Math.random() * WHEEL_PROMPTS.length)];
        catEl.textContent = picked.category;
        promptEl.textContent = picked.prompt;
        playSuccessChime();
        isSpinning = false;
        spinBtn.disabled = false;
      }, 3400);
    });
  }

  // ------------------------------------------------------------------------
  // GAME 1.2 (KẾT NỐI): THẺ KẾT NỐI & CẦU THAY
  // ------------------------------------------------------------------------
  const BLESSING_CARDS = [
    {
      topic: 'Tấm Lòng Biết Ơn',
      question: 'Ai là người đã giúp đỡ hoặc nâng đỡ đức tin của bạn nhiều nhất trong thời gian qua?',
      verse: '“Hãy cảm tạ Đức Giê-hô-va, vì Ngài là thiện; Sự nhân từ Ngài còn đến đời đời.” — Thi Thiên 107:1',
    },
    {
      topic: 'Sự Bình An Trong Chúa',
      question: 'Khi gặp áp lực trong công việc hay học tập, bạn thường làm gì để tìm lại sự bình an trong Chúa?',
      verse: '“Ta để sự bình an lại cho các ngươi; Ta ban sự bình an của Ta cho các ngươi.” — Giăng 14:27',
    },
    {
      topic: 'Cầu Thay Cho Nhau',
      question: 'Nếu Chúa đáp lời một lời cầu nguyện quan trọng nhất của bạn trong tháng này, đó sẽ là điều gì?',
      verse: '“Hãy cầu nguyện cho nhau, hầu cho anh em được lành bệnh.” — Gia-cơ 5:16',
    },
    {
      topic: 'Tình Yêu Thương & Tha Thứ',
      question: 'Theo bạn, điều gì giúp một Hội Thánh hoặc nhóm nhỏ luôn giữ được sự hiệp một và yêu thương?',
      verse: '“Trước hết, hãy có lòng yêu thương sốt sắng đối với nhau.” — I Phi-e-rơ 4:8',
    },
    {
      topic: 'Ước Mơ Phục Vụ',
      question: 'Nếu có cơ hội tham gia một mục vụ mới trong Hội Thánh, bạn muốn thử sức ở lĩnh vực nào nhất?',
      verse: '“Mỗi người trong anh em hãy lấy ơn mình đã được mà giúp lẫn nhau.” — I Phi-e-rơ 4:10',
    },
    {
      topic: 'Ánh Sáng Giữa Đời',
      question: 'Làm thế nào để bạn thể hiện nếp sống Cơ Đốc nhân tích cực tại nơi làm việc hoặc trường học?',
      verse: '“Sự sáng các ngươi hãy soi trước mặt người ta như vậy.” — Ma-thi-ơ 5:16',
    },
  ];

  function renderBlessingCardsGame() {
    let index = 0;

    dom.gameModalBody.innerHTML = `
      <div class="blessing-card-stage">
        <p style="color: var(--text-secondary); max-width: 560px;">
          Mỗi lá thẻ mang một câu hỏi tâm tình Cơ Đốc và một câu gốc Lời Chúa. Hãy rút thẻ và chia sẻ cùng người bạn bên cạnh!
        </p>
        <div class="drawn-blessing-card" id="blessingCardBox">
          <span class="blessing-topic-pill" id="blessingTopic"></span>
          <div class="blessing-question" id="blessingQuestion"></div>
          <div class="blessing-verse" id="blessingVerse"></div>
        </div>
        <div style="display:flex; gap: 0.85rem; flex-wrap: wrap; justify-content: center;">
          <button type="button" class="submit-reg-btn" id="drawNextCardBtn">
            💌 Rút Lá Thẻ Tiếp Theo
          </button>
        </div>
      </div>
    `;

    function showCard(i) {
      const card = BLESSING_CARDS[i % BLESSING_CARDS.length];
      document.getElementById('blessingTopic').textContent = `✨ Chủ đề: ${card.topic} (${(i % BLESSING_CARDS.length) + 1}/${BLESSING_CARDS.length})`;
      document.getElementById('blessingQuestion').textContent = card.question;
      document.getElementById('blessingVerse').textContent = card.verse;
    }

    showCard(index);

    document.getElementById('drawNextCardBtn').addEventListener('click', () => {
      index = (index + 1) % BLESSING_CARDS.length;
      showCard(index);
      playSuccessChime();
    });
  }

  // ------------------------------------------------------------------------
  // GAME 1.3 (KẾT NỐI): ĐOÁN TỪ KINH THÁNH ĐỒNG ĐỘI (CHARADES)
  // ------------------------------------------------------------------------
  const CHARADES_WORDS = [
    { word: 'CON TÀU NÔ-Ê', taboo: 'Không nói: Mưa, Lụt, Nô-ê, Động vật' },
    { word: 'ĐA-VÍT & GÔ-LI-ÁT', taboo: 'Không nói: Khổng lồ, Viên đá, Ná, Đa-vít' },
    { word: 'BIỂN ĐỎ RẼ RA', taboo: 'Không nói: Môi-se, Ai Cập, Nước, Cây gậy' },
    { word: 'CHÚA GIÊ-XU GIÁNG SINH', taboo: 'Không nói: Noel, Máng cỏ, Bết-lê-hem' },
    { word: 'GIÔ-NA TRONG BỤNG CÁ', taboo: 'Không nói: Cá voi, Biển, 3 ngày, Ni-ni-ve' },
    { word: 'VƯỜN Ê-ĐEN', taboo: 'Không nói: A-đam, Ê-va, Trái cấm, Con rắn' },
    { word: 'THÁP BA-BÊN', taboo: 'Không nói: Xây cao, Ngôn ngữ, Trời' },
    { word: 'ĐA-NI-ÊN TRONG HANG SƯ TỬ', taboo: 'Không nói: Sư tử, Cầu nguyện, Vua' },
    { word: 'NGƯỜI SA-MA-RI NHÂN LÀNH', taboo: 'Không nói: Cướp, Băng bó, Quán trọ' },
    { word: 'HÓA BÁNH CHO 5000 NGƯỜI', taboo: 'Không nói: 5 bánh, 2 cá, Giỏ thừa' },
  ];

  function renderCharadesGame() {
    let score = 0;
    let timeLeft = 60;
    let wordIdx = 0;
    const shuffled = [...CHARADES_WORDS].sort(() => Math.random() - 0.5);

    dom.gameModalBody.innerHTML = `
      <div class="charades-stage">
        <div class="charades-hud">
          <div class="hud-box">
            <span>⏱️ Thời Gian</span>
            <strong id="charadesTime">${timeLeft}s</strong>
          </div>
          <div class="hud-box">
            <span>🏆 Điểm Đồng Đội</span>
            <strong id="charadesScore">${score}</strong>
          </div>
        </div>

        <div class="charades-word-card">
          <small style="color: var(--text-secondary);">TỪ KHÓA CẦN DIỄN TẢ:</small>
          <h3 id="charadesWordText">${shuffled[0].word}</h3>
          <p class="taboo-list" id="charadesTabooText">🚫 ${shuffled[0].taboo}</p>
        </div>

        <div style="display:flex; gap: 0.85rem; flex-wrap: wrap; justify-content: center;">
          <button type="button" class="submit-reg-btn" id="charadesCorrectBtn">
            ✅ Đồng Đội Đoán Đúng (+1)
          </button>
          <button type="button" class="pill-btn" id="charadesSkipBtn" style="padding: 0.9rem 1.4rem;">
            ⏭️ Bỏ Qua Từ Này
          </button>
          <button type="button" class="pill-btn" id="charadesResetBtn" style="padding: 0.9rem 1.4rem;">
            🔄 Chơi Lượt Mới (60s)
          </button>
        </div>
      </div>
    `;

    const timeEl = document.getElementById('charadesTime');
    const scoreEl = document.getElementById('charadesScore');
    const wordEl = document.getElementById('charadesWordText');
    const tabooEl = document.getElementById('charadesTabooText');
    const correctBtn = document.getElementById('charadesCorrectBtn');
    const skipBtn = document.getElementById('charadesSkipBtn');
    const resetBtn = document.getElementById('charadesResetBtn');

    function updateWord() {
      const item = shuffled[wordIdx % shuffled.length];
      wordEl.textContent = item.word;
      tabooEl.textContent = `🚫 ${item.taboo}`;
    }

    function startTimer() {
      if (state.charadesTimer) clearInterval(state.charadesTimer);
      state.charadesTimer = setInterval(() => {
        timeLeft--;
        timeEl.textContent = `${timeLeft}s`;
        if (timeLeft <= 0) {
          clearInterval(state.charadesTimer);
          state.charadesTimer = null;
          wordEl.textContent = `🎉 HẾT GIỜ! ĐỘI BẠN ĐẠT ${score} ĐIỂM!`;
          tabooEl.textContent = 'Nhấn "Chơi Lượt Mới" để đội tiếp theo thi đấu.';
          correctBtn.disabled = true;
          skipBtn.disabled = true;
          playSuccessChime();
        }
      }, 1000);
    }

    startTimer();

    correctBtn.addEventListener('click', () => {
      if (timeLeft <= 0) return;
      score++;
      scoreEl.textContent = String(score);
      wordIdx++;
      updateWord();
      playSuccessChime();
    });

    skipBtn.addEventListener('click', () => {
      if (timeLeft <= 0) return;
      wordIdx++;
      updateWord();
    });

    resetBtn.addEventListener('click', () => {
      score = 0;
      timeLeft = 60;
      wordIdx++;
      scoreEl.textContent = '0';
      timeEl.textContent = '60s';
      correctBtn.disabled = false;
      skipBtn.disabled = false;
      updateWord();
      startTimer();
    });
  }

  // ------------------------------------------------------------------------
  // GAME 2.1 (GIÁO DỤC): HÀNH TRÌNH KINH THÁNH (TRẮC NGHIỆM)
  // ------------------------------------------------------------------------
  const BIBLE_QUIZ_QUESTIONS = [
    {
      q: 'Câu 1: Trong Thi Thiên 119:105, Lời Chúa được ví sánh với hình ảnh nào?',
      options: [
        'Ngọn đèn cho chân tôi và ánh sáng cho đường lối tôi',
        'Cây trồng gần dòng nước sanh bông trái theo thì tiết',
        'Vầng đá và đồn lũy bảo vệ đời tôi',
        'Mưa rào tưới mát đồng cỏ xanh tươi',
      ],
      answer: 0,
      explain: 'Thi Thiên 119:105 chép: “Lời Chúa là ngọn đèn cho chân tôi, Ánh sáng cho đường lối tôi.”',
    },
    {
      q: 'Câu 2: Ai là người được Đức Chúa Trời kêu gọi đóng một chiếc tàu lớn để cứu gia đình và các loài vật khỏi cơn nước lụt?',
      options: ['Áp-ra-ham', 'Môi-se', 'Nô-ê', 'Giô-sép'],
      answer: 2,
      explain: 'Sáng Thế Ký đoạn 6–9 ghi lại câu chuyện Nô-ê vâng lời Chúa đóng tàu.',
    },
    {
      q: 'Câu 3: Chúa Giê-xu đã sinh ra tại thành nào theo lời tiên tri trong Kinh Thánh?',
      options: ['Na-xa-rét', 'Bết-lê-hem', 'Giê-ru-sa-lem', 'Ca-bê-na-um'],
      answer: 1,
      explain: 'Ma-thi-ơ 2:1 & Mi-chê 5:2 khẳng định Chúa Giê-xu giáng sinh tại Bết-lê-hem xứ Giu-đê.',
    },
    {
      q: 'Câu 4: Trái của Thánh Linh được chép trong Ga-la-ti 5:22-23 gồm bao nhiêu mỹ đức?',
      options: ['7 mỹ đức', '9 mỹ đức', '10 mỹ đức', '12 mỹ đức'],
      answer: 1,
      explain: 'Ga-la-ti 5:22-23 liệt kê 9 khía cạnh: Yêu thương, vui mừng, bình an, nhịn nhục, nhân từ, hiền lành, trung tín, mềm mại, tiết độ.',
    },
    {
      q: 'Câu 5: Ai đã dùng trành ném đá đánh bại người khổng lồ Gô-li-át nhờ cậy danh Đức Giê-hô-va?',
      options: ['Sau-lơ', 'Sa-lô-môn', 'Đa-vít', 'Sam-sôn'],
      answer: 2,
      explain: 'I Sa-mu-ên 17:45 ghi lại đức tin mạnh mẽ của chàng chăn chiên Đa-vít.',
    },
    {
      q: 'Câu 6: Câu gốc Giăng 3:16 mở đầu bằng chân lý vĩ đại nào?',
      options: [
        'Vì Đức Chúa Trời yêu thương thế gian, đến nỗi đã ban Con một của Ngài...',
        'Ban đầu có Ngôi Lời, Ngôi Lời ở cùng Đức Chúa Trời...',
        'Ta là đường đi, lẽ thật và sự sống...',
        'Đức Giê-hô-va là Đấng chăn giữ tôi, tôi sẽ chẳng thiếu thốn gì...',
      ],
      answer: 0,
      explain: 'Giăng 3:16 là câu Kinh Thánh cốt lõi về tình yêu cứu chuộc của Đức Chúa Trời.',
    },
    {
      q: 'Câu 7: Môi-se đã nhận Mười Điều Răn từ Đức Chúa Trời trên ngọn núi nào?',
      options: ['Núi Cạt-mên', 'Núi Si-na-i', 'Núi Ô-li-ve', 'Núi A-ra-rát'],
      answer: 1,
      explain: 'Xuất Ê-díp-tô Ký 19–20 ghi lại việc Chúa ban Mười Điều Răn cho Môi-se trên núi Si-na-i.',
    },
    {
      q: 'Câu 8: Phép lạ đầu tiên Chúa Giê-xu thực hiện được ghi lại trong Sách Giăng là gì?',
      options: [
        'Làm cho La-xa-rơ sống lại',
        'Đi bộ trên mặt biển Ga-li-lê',
        'Hóa nước thành rượu tại tiệc cưới Ca-na',
        'Chữa lành người mù từ thuở sanh ra',
      ],
      answer: 2,
      explain: 'Giăng 2:1-11 ghi lại phép lạ đầu tiên của Chúa Giê-xu tại tiệc cưới ở Ca-na xứ Ga-li-lê.',
    },
    {
      q: 'Câu 9: Sách cuối cùng trong Kinh Thánh Tân Ước có tên là gì?',
      options: ['Giu-đe', 'Hê-bơ-rơ', 'Công Vụ Các Sứ Đồ', 'Khải Huyền'],
      answer: 3,
      explain: 'Sách Khải Huyền do Sứ đồ Giăng viết là sách cuối cùng của bộ Kinh Thánh.',
    },
    {
      q: 'Câu 10: Theo Phi-líp 4:13, nhờ đâu Cơ Đốc nhân có thể làm được mọi sự?',
      options: [
        'Nhờ sự khôn ngoan riêng của bản thân',
        'Nhờ Đấng ban thêm sức cho tôi',
        'Nhờ của cải vật chất dồi dào',
        'Nhờ may mắn trong cuộc sống',
      ],
      answer: 1,
      explain: 'Phi-líp 4:13 chép: “Tôi làm được mọi sự nhờ Đấng ban thêm sức cho tôi.”',
    },
  ];

  function renderBibleQuizGame() {
    let currentQ = 0;
    let score = 0;
    let answered = false;

    function renderStep() {
      if (currentQ >= BIBLE_QUIZ_QUESTIONS.length) {
        dom.gameModalBody.innerHTML = `
          <div style="text-align:center; padding: 1.5rem;">
            <div style="font-size: 3.5rem; margin-bottom: 0.5rem;">🏆</div>
            <h3 style="font-size: 1.6rem; color: var(--accent-gold); margin-bottom: 0.6rem;">
              Hoàn Thành Hành Trình Kinh Thánh!
            </h3>
            <p style="font-size: 1.1rem; margin-bottom: 1.5rem;">
              Bạn trả lời đúng <strong>${score} / ${BIBLE_QUIZ_QUESTIONS.length}</strong> câu hỏi!
            </p>
            <button type="button" class="submit-reg-btn" id="restartQuizBtn">
              🔄 Chơi Lại Từ Đầu
            </button>
          </div>
        `;
        document.getElementById('restartQuizBtn').addEventListener('click', () => {
          currentQ = 0;
          score = 0;
          renderStep();
        });
        return;
      }

      const item = BIBLE_QUIZ_QUESTIONS[currentQ];
      answered = false;

      dom.gameModalBody.innerHTML = `
        <div class="quiz-stage">
          <div class="quiz-top-meta">
            <span>📖 Tiến độ: <strong>${currentQ + 1} / ${BIBLE_QUIZ_QUESTIONS.length}</strong></span>
            <span>⭐ Điểm số: <strong id="quizScoreVal">${score}</strong></span>
          </div>
          <div class="quiz-question-box">${escapeHtml(item.q)}</div>
          <div class="quiz-options-grid" id="quizOptionsGrid">
            ${item.options
              .map(
                (opt, idx) => `
              <button type="button" class="quiz-option-btn" data-opt-idx="${idx}">
                <strong>${String.fromCharCode(65 + idx)}.</strong> ${escapeHtml(opt)}
              </button>
            `
              )
              .join('')}
          </div>
          <div class="quiz-explanation hidden" id="quizExplainBox"></div>
          <div style="display:flex; justify-content: flex-end;">
            <button type="button" class="submit-reg-btn hidden" id="nextQuizQuestionBtn">
              Câu Tiếp Theo →
            </button>
          </div>
        </div>
      `;

      const optionBtns = dom.gameModalBody.querySelectorAll('.quiz-option-btn');
      const explainBox = document.getElementById('quizExplainBox');
      const nextBtn = document.getElementById('nextQuizQuestionBtn');

      optionBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          if (answered) return;
          answered = true;
          const pickedIdx = Number(btn.getAttribute('data-opt-idx'));

          optionBtns.forEach((b, i) => {
            b.disabled = true;
            if (i === item.answer) b.classList.add('correct');
          });

          if (pickedIdx === item.answer) {
            score++;
            document.getElementById('quizScoreVal').textContent = String(score);
            explainBox.innerHTML = `✅ <strong>Chính xác!</strong> ${escapeHtml(item.explain)}`;
            playSuccessChime();
          } else {
            btn.classList.add('wrong');
            explainBox.innerHTML = `💡 <strong>Giải thích Kinh Thánh:</strong> ${escapeHtml(item.explain)}`;
          }

          explainBox.classList.remove('hidden');
          nextBtn.classList.remove('hidden');
        });
      });

      nextBtn.addEventListener('click', () => {
        currentQ++;
        renderStep();
      });
    }

    renderStep();
  }

  // ------------------------------------------------------------------------
  // GAME 2.2 (GIÁO DỤC): LẬT THẺ GHÉP ĐÔI NHÂN VẬT & SỰ KIỆN KINH THÁNH
  // ------------------------------------------------------------------------
  const MEMORY_PAIRS = [
    { pairId: 1, text: '🛶 Nô-ê', match: '🌈 Chiếc Tàu & Cầu Vồng Giao Ước' },
    { pairId: 2, text: '🌊 Môi-se', match: '📜 Mười Điều Răn & Rẽ Biển Đỏ' },
    { pairId: 3, text: '👑 Đa-vít', match: '🎵 Thi Thiên & Chiến Thắng Gô-li-át' },
    { pairId: 4, text: '🦁 Đa-ni-ên', match: '🙏 Cầu Nguyện Trong Hang Sư Tử' },
    { pairId: 5, text: '🐋 Giô-na', match: '🏙️ Truyền Giảng Tại Thành Ni-ni-ve' },
    { pairId: 6, text: '✉️ Phao-lô', match: '⛪ Các Thư Tín Truyền Giáo Tân Ước' },
  ];

  function renderMemoryMatchGame() {
    const deck = [];
    MEMORY_PAIRS.forEach((p) => {
      deck.push({ id: `${p.pairId}-A`, pairId: p.pairId, label: p.text });
      deck.push({ id: `${p.pairId}-B`, pairId: p.pairId, label: p.match });
    });
    deck.sort(() => Math.random() - 0.5);

    let flippedIndices = [];
    let matchedPairIds = new Set();
    let moves = 0;
    let lockBoard = false;

    dom.gameModalBody.innerHTML = `
      <div>
        <div style="display:flex; justify-content: space-between; align-items:center; flex-wrap: wrap; gap: 0.5rem;">
          <p style="color: var(--text-secondary);">Lật 2 thẻ có <strong>Nhân vật Kinh Thánh</strong> và <strong>Sự kiện tương ứng</strong> để ghép thành cặp đúng!</p>
          <div>Lượt lật: <strong id="memoryMovesCount" style="color: var(--accent-gold);">0</strong> | Cặp đã ghép: <strong id="memoryMatchedCount" style="color:#10b981;">0/6</strong></div>
        </div>
        <div class="memory-grid" id="memoryGridContainer"></div>
      </div>
    `;

    const gridEl = document.getElementById('memoryGridContainer');
    const movesEl = document.getElementById('memoryMovesCount');
    const matchedEl = document.getElementById('memoryMatchedCount');

    function drawBoard() {
      gridEl.innerHTML = deck
        .map((card, idx) => {
          const isMatched = matchedPairIds.has(card.pairId);
          const isFlipped = flippedIndices.includes(idx);
          if (isMatched) {
            return `<button type="button" class="memory-tile matched" disabled>✅<span>${escapeHtml(card.label)}</span></button>`;
          }
          if (isFlipped) {
            return `<button type="button" class="memory-tile flipped" data-idx="${idx}"><span>${escapeHtml(card.label)}</span></button>`;
          }
          return `<button type="button" class="memory-tile face-down" data-idx="${idx}" aria-label="Lật thẻ số ${idx + 1}">✝</button>`;
        })
        .join('');

      gridEl.querySelectorAll('.memory-tile:not([disabled])').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (lockBoard) return;
          const idx = Number(btn.getAttribute('data-idx'));
          if (flippedIndices.includes(idx)) return;

          flippedIndices.push(idx);
          drawBoard();

          if (flippedIndices.length === 2) {
            moves++;
            movesEl.textContent = String(moves);
            const [firstIdx, secondIdx] = flippedIndices;
            if (deck[firstIdx].pairId === deck[secondIdx].pairId) {
              matchedPairIds.add(deck[firstIdx].pairId);
              flippedIndices = [];
              matchedEl.textContent = `${matchedPairIds.size}/${MEMORY_PAIRS.length}`;
              playSuccessChime();
              drawBoard();
              if (matchedPairIds.size === MEMORY_PAIRS.length) {
                showToast(`🎉 Tuyệt vời! Bạn đã ghép đúng cả 6 cặp nhân vật Kinh Thánh sau ${moves} lượt!`);
              }
            } else {
              lockBoard = true;
              setTimeout(() => {
                flippedIndices = [];
                lockBoard = false;
                drawBoard();
              }, 950);
            }
          }
        });
      });
    }

    drawBoard();
  }

  // ------------------------------------------------------------------------
  // GAME 2.3 (GIÁO DỤC): XẾP CHỮ CÂU GỐC VÀNG (VERSE SCRAMBLE)
  // ------------------------------------------------------------------------
  const SCRAMBLE_VERSES = [
    {
      ref: 'Thi Thiên 119:105',
      chunks: ['Lời Chúa', 'là ngọn đèn', 'cho chân tôi,', 'Ánh sáng', 'cho đường lối tôi.'],
    },
    {
      ref: 'Phi-líp 4:13',
      chunks: ['Tôi làm được', 'mọi sự', 'nhờ Đấng', 'ban thêm', 'sức cho tôi.'],
    },
    {
      ref: 'Thi Thiên 23:1',
      chunks: ['Đức Giê-hô-va', 'là Đấng', 'chăn giữ tôi,', 'tôi sẽ chẳng', 'thiếu thốn gì.'],
    },
    {
      ref: 'Châm Ngôn 3:5',
      chunks: ['Hãy hết lòng', 'tin cậy', 'Đức Giê-hô-va,', 'chớ nương cậy', 'nơi sự thông sáng của con.'],
    },
    {
      ref: 'Giăng 14:6',
      chunks: ['Đức Chúa Giê-xu', 'đáp rằng:', 'Ta là đường đi,', 'lẽ thật,', 'và sự sống.'],
    },
  ];

  function renderVerseScrambleGame() {
    let verseIdx = 0;

    function loadVerse() {
      const current = SCRAMBLE_VERSES[verseIdx % SCRAMBLE_VERSES.length];
      let bank = current.chunks.map((text, i) => ({ id: i, text })).sort(() => Math.random() - 0.5);
      let picked = [];

      function updateView() {
        const isComplete = picked.length === current.chunks.length;
        const isCorrect =
          isComplete && picked.every((item, idx) => item.text === current.chunks[idx]);

        dom.gameModalBody.innerHTML = `
          <div class="scramble-stage">
            <div style="display:flex; justify-content: space-between; align-items:center;">
              <span>📜 Địa chỉ Câu Gốc: <strong style="color:var(--accent-gold);">${current.ref}</strong></span>
              <span>Câu ${verseIdx + 1} / ${SCRAMBLE_VERSES.length}</span>
            </div>
            <p style="color: var(--text-secondary); font-size: 0.9rem;">
              Hãy nhấn chọn từng cụm từ bên dưới theo đúng thứ tự để hoàn thành câu gốc Kinh Thánh:
            </p>

            <div class="scramble-target-slot" id="scrambleTargetSlot">
              ${
                picked.length === 0
                  ? '<span style="color: var(--text-secondary); font-size: 0.88rem;">(Nhấn các cụm từ bên dưới để xếp vào đây...)</span>'
                  : picked
                      .map(
                        (p, idx) =>
                          `<button type="button" class="word-chip-btn" data-remove-idx="${idx}">${escapeHtml(p.text)}</button>`
                      )
                      .join('')
              }
            </div>

            <div class="scramble-word-bank" id="scrambleBankSlot">
              ${bank
                .map(
                  (b, idx) =>
                    `<button type="button" class="word-chip-btn" data-pick-idx="${idx}">${escapeHtml(b.text)}</button>`
                )
                .join('')}
            </div>

            ${
              isComplete
                ? isCorrect
                  ? `<div class="quiz-explanation" style="border-color:#10b981; background:rgba(16,185,129,0.2);">
                       🎉 <strong>Chính xác tuyệt đối!</strong> “${current.chunks.join(' ')}” (${current.ref})
                     </div>`
                  : `<div class="quiz-explanation" style="border-color:#ef4444; background:rgba(239,68,68,0.2);">
                       ⚠️ Thứ tự chưa chính xác. Hãy nhấn vào cụm từ ở ô trên để xếp lại nhé!
                     </div>`
                : ''
            }

            <div style="display:flex; gap: 0.75rem; justify-content: flex-end;">
              <button type="button" class="pill-btn" id="resetScrambleBtn">🔄 Xếp Lại Câu Này</button>
              <button type="button" class="submit-reg-btn" id="nextScrambleVerseBtn">Câu Gốc Tiếp Theo →</button>
            </div>
          </div>
        `;

        if (isCorrect) {
          playSuccessChime();
        }

        dom.gameModalBody.querySelectorAll('[data-pick-idx]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-pick-idx'));
            picked.push(bank[idx]);
            bank.splice(idx, 1);
            updateView();
          });
        });

        dom.gameModalBody.querySelectorAll('[data-remove-idx]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-remove-idx'));
            bank.push(picked[idx]);
            picked.splice(idx, 1);
            updateView();
          });
        });

        document.getElementById('resetScrambleBtn').addEventListener('click', loadVerse);
        document.getElementById('nextScrambleVerseBtn').addEventListener('click', () => {
          verseIdx = (verseIdx + 1) % SCRAMBLE_VERSES.length;
          loadVerse();
        });
      }

      updateView();
    }

    loadVerse();
  }

  // ========================================================================
  // 10. UTILITY & BOOTSTRAP
  // ========================================================================
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function init() {
    loadStoredData();
    initLamps();
    initRegistrationHandlers();
    initMembersModal();
    initSelfAccountModal();
    initFolderNavigation();

    if (window.location.hash === '#hub' && state.currentUser && dom.gameHubScreen) {
      enterGameHub();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
